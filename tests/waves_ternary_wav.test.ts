import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { encodePcm16Wav, renderWaveSystemToWav } from '../src/audio/wavEncoder.ts';
import { formatLabReportMarkdown, generateLabReport } from '../src/physics/presets.ts';
import {
  balancedTernaryToInt,
  intToBalancedTernary,
  quantizeSchmittTrit,
  tAnd,
  tHalfAdder,
  tMul,
  tNot,
  tOr,
  TRIT_VALUES,
} from '../src/physics/ternary.ts';
import {
  approximateRatio,
  computeCarsonBandwidth,
  computeInterferenceMetrics,
  computeWaveformStats,
  createDefaultOscillators,
  sampleWaveSystem,
  type WaveSystemConfig,
} from '../src/physics/waves.ts';

function readAscii(bytes: Uint8Array, offset: number, len: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + len));
}

describe('Wave Superposition, Beats & Interference Metrics', () => {
  it('computes exact beat frequency, carrier, visibility, and coherence ratio', () => {
    const oscs = createDefaultOscillators();
    const beatCfg: WaveSystemConfig = { mode: 'additive', fmIndex: 1, oscillators: oscs };
    const m = computeInterferenceMetrics(beatCfg);
    assert.equal(m.beatFrequencyHz, 4);
    assert.equal(m.carrierFrequencyHz, 222);
    assert.ok(Math.abs((m.michelsonVisibility ?? 0) - 1) < 1e-12);
    assert.ok(Math.abs(m.coherenceRatio - 1) < 1e-12);

    // Unequal amplitudes: A1=0.75, A2=0.25 => V = 2*0.75*0.25 / (0.5625 + 0.0625) = 0.6
    const unequal: WaveSystemConfig = {
      mode: 'additive',
      fmIndex: 1,
      oscillators: [
        { ...oscs[0], frequencyHz: 440, amplitude: 0.75, phaseDeg: 0 },
        { ...oscs[1], frequencyHz: 440, amplitude: 0.25, phaseDeg: 180 },
        { ...oscs[2], enabled: false },
      ],
    };
    const u = computeInterferenceMetrics(unequal);
    assert.ok(Math.abs((u.michelsonVisibility ?? 0) - 0.6) < 1e-12);
    assert.ok(Math.abs(u.coherenceRatio - 0.5) < 1e-12);

    // Pure anti-phase destructive cancellation
    const nullCfg: WaveSystemConfig = {
      mode: 'additive',
      fmIndex: 1,
      oscillators: [
        { ...oscs[0], frequencyHz: 440, amplitude: 0.7, phaseDeg: 0 },
        { ...oscs[1], frequencyHz: 440, amplitude: 0.7, phaseDeg: 180 },
        { ...oscs[2], enabled: false },
      ],
    };
    assert.ok(computeInterferenceMetrics(nullCfg).coherenceRatio < 1e-12);
    const nullSamples = sampleWaveSystem(nullCfg, 512, 8192);
    assert.ok(computeWaveformStats(nullSamples).peak < 1e-6);
  });

  it('computes pure sine crest factor = sqrt(2), rational ratios, and Carson BW', () => {
    const oscs = createDefaultOscillators();
    const single: WaveSystemConfig = {
      mode: 'additive',
      fmIndex: 1,
      oscillators: [
        { ...oscs[0], frequencyHz: 100, amplitude: 0.8, phaseDeg: 0 },
        { ...oscs[1], enabled: false },
        { ...oscs[2], enabled: false },
      ],
    };
    const samples = sampleWaveSystem(single, 800, 8000); // exact 10 periods
    const stats = computeWaveformStats(samples);
    assert.ok(Math.abs(stats.rms - 0.8 / Math.SQRT2) < 1e-4);
    assert.ok(Math.abs(stats.crestFactor - Math.SQRT2) < 1e-3);

    assert.equal(approximateRatio(330, 220), '3:2');
    assert.equal(approximateRatio(440, 330), '4:3');

    const carson = computeCarsonBandwidth(440, 110, 2.5);
    assert.equal(carson.carsonBandwidthHz, 2 * (2.5 + 1) * 110);
  });
});

describe('Balanced Ternary Logic & Schmitt Quantizer', () => {
  it('verifies exhaustive 9-state algebra, De Morgan laws, and half-adder', () => {
    for (const a of TRIT_VALUES) {
      assert.equal(tNot(tNot(a)), a);
      for (const b of TRIT_VALUES) {
        // De Morgan laws in Kleene/Lukasiewicz balanced ternary
        assert.equal(tNot(tAnd(a, b)), tOr(tNot(a), tNot(b)));
        assert.equal(tNot(tOr(a, b)), tAnd(tNot(a), tNot(b)));
        assert.equal(tMul(a, b), a * b || 0);

        // Setun half-adder invariant: 3 * carry + sum === a + b
        const ha = tHalfAdder(a, b);
        assert.equal(3 * ha.carry + ha.sum, a + b);
      }
    }
  });

  it('prevents boundary chatter with Schmitt-trigger hysteresis', () => {
    // Enter +1 at threshold 0.40
    assert.equal(quantizeSchmittTrit(0.41, 0, 0.4, 0.1), 1);
    // Drop to 0.33 (above exit threshold 0.30) -> remains latched at +1
    assert.equal(quantizeSchmittTrit(0.33, 1, 0.4, 0.1), 1);
    // Drop below 0.30 -> transitions cleanly to 0
    assert.equal(quantizeSchmittTrit(0.28, 1, 0.4, 0.1), 0);
  });

  it('round-trips integers across [-300, 300] via balanced ternary', () => {
    for (let n = -300; n <= 300; n++) {
      const trits = intToBalancedTernary(n);
      assert.equal(balancedTernaryToInt(trits), n);
    }
  });
});

describe('16-bit PCM RIFF/WAVE Encoder', () => {
  it('writes spec-compliant 44-byte RIFF/WAVE header and clamps overflow', () => {
    const samples = [0, 0.5, 1.5, -0.5, -1.5, Number.NaN];
    const bytes = encodePcm16Wav(samples, 44100, 1);
    assert.equal(bytes.byteLength, 44 + samples.length * 2);

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    assert.equal(readAscii(bytes, 0, 4), 'RIFF');
    assert.equal(view.getUint32(4, true), 36 + samples.length * 2);
    assert.equal(readAscii(bytes, 8, 4), 'WAVE');
    assert.equal(readAscii(bytes, 12, 4), 'fmt ');
    assert.equal(view.getUint32(16, true), 16);
    assert.equal(view.getUint16(20, true), 1); // PCM
    assert.equal(view.getUint16(22, true), 1); // mono
    assert.equal(view.getUint32(24, true), 44100);
    assert.equal(view.getUint32(28, true), 44100 * 2);
    assert.equal(view.getUint16(32, true), 2);
    assert.equal(view.getUint16(34, true), 16);
    assert.equal(readAscii(bytes, 36, 4), 'data');
    assert.equal(view.getUint32(40, true), samples.length * 2);

    // Clamped sample values without wraparound
    assert.equal(view.getInt16(44 + 2 * 2, true), 32767);
    assert.equal(view.getInt16(44 + 4 * 2, true), -32768);
    assert.equal(view.getInt16(44 + 5 * 2, true), 0);
  });

  it('rejects invalid sample rates and odd stereo buffers', () => {
    assert.throws(() => encodePcm16Wav([0, 0], 1000, 1), RangeError);
    assert.throws(() => encodePcm16Wav([0, 0, 0], 44100, 2), RangeError);
  });

  it('renders normalized stereo WAV from WaveSystemConfig', () => {
    const cfg: WaveSystemConfig = {
      mode: 'additive',
      fmIndex: 1.5,
      oscillators: createDefaultOscillators(),
    };
    const bytes = renderWaveSystemToWav(cfg, {
      sampleRateHz: 16000,
      durationSec: 0.25,
      channels: 2,
      targetPeak: 0.891,
    });
    const expectedFrames = 4000;
    assert.equal(bytes.byteLength, 44 + expectedFrames * 2 * 2);
    assert.equal(readAscii(bytes, 0, 4), 'RIFF');
    assert.equal(readAscii(bytes, 8, 4), 'WAVE');

    // Verify peak is normalized near 0.891 * 32767 (~29195)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let maxAbs = 0;
    for (let i = 44; i < bytes.byteLength; i += 2) {
      const a = Math.abs(view.getInt16(i, true));
      if (a > maxAbs) maxAbs = a;
    }
    assert.ok(maxAbs > 28000 && maxAbs < 30000, `Unexpected peak PCM amplitude: ${maxAbs}`);
  });
});

describe('Offline Physics Lab Report Generator', () => {
  it('generates deterministic diagnostics including Parseval check and zero-mode warning', () => {
    const cfg: WaveSystemConfig = {
      mode: 'additive',
      fmIndex: 1.5,
      oscillators: createDefaultOscillators(),
    };
    const report = generateLabReport({ n: 3, m: 3, sign: -1, material: 'brass' }, 532, 40, cfg, 'hann');
    assert.equal(report.chladni.isDegenerateZero, true);
    assert.ok(report.fftSummary.parsevalRelativeError < 1e-10);
    assert.ok(report.checks.some((c) => c.id === 'chladni-zero' && c.status === 'warn'));
    assert.ok(report.checks.some((c) => c.id === 'parseval' && c.status === 'pass'));

    const md = formatLabReportMarkdown(report);
    assert.ok(md.includes('# Tri-Wave Architect — Offline Physics Lab Report'));
    assert.ok(md.includes('532.0 nm'));
    assert.ok(md.includes('FFT Parseval Error'));
  });
});
