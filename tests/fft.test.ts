import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildWindow,
  computeSpectrum,
  fftInPlace,
  ifftInPlace,
  isPowerOfTwo,
  type WindowType,
} from '../src/physics/fft.ts';

describe('Cooley-Tukey Radix-2 FFT', () => {
  it('validates power-of-two sizes and rejects invalid inputs', () => {
    assert.equal(isPowerOfTwo(2), true);
    assert.equal(isPowerOfTwo(1024), true);
    assert.equal(isPowerOfTwo(1), false);
    assert.equal(isPowerOfTwo(1000), false);
    assert.equal(isPowerOfTwo(-8), false);

    assert.throws(() => fftInPlace(new Float64Array(6), new Float64Array(6)), RangeError);
    assert.throws(() => fftInPlace(new Float64Array(8), new Float64Array(4)), RangeError);
    assert.throws(() => computeSpectrum(new Float32Array(300), 44100), RangeError);
    assert.throws(() => computeSpectrum(new Float32Array(128), 0), RangeError);
  });

  it('round-trips arbitrary complex signals via IFFT(FFT(x))', () => {
    const n = 256;
    const origR = new Float64Array(n);
    const origI = new Float64Array(n);
    const workR = new Float64Array(n);
    const workI = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const r = Math.sin(0.17 * i) + 0.4 * Math.cos(0.73 * i);
      const im = Math.cos(0.29 * i) - 0.25 * Math.sin(0.61 * i);
      origR[i] = r;
      origI[i] = im;
      workR[i] = r;
      workI[i] = im;
    }

    fftInPlace(workR, workI);
    ifftInPlace(workR, workI);

    for (let i = 0; i < n; i++) {
      assert.ok(Math.abs((workR[i] ?? 0) - (origR[i] ?? 0)) < 1e-11);
      assert.ok(Math.abs((workI[i] ?? 0) - (origI[i] ?? 0)) < 1e-11);
    }
  });

  it('conserves energy per Parseval theorem across all window functions', () => {
    const n = 1024;
    const fs = 8192;
    const samples = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      samples[i] = 0.7 * Math.sin(2 * Math.PI * 315.4 * t) + 0.45 * Math.cos(2 * Math.PI * 1020.8 * t);
    }

    const windows: WindowType[] = ['rectangular', 'hann', 'hamming', 'blackman'];
    for (const win of windows) {
      const spec = computeSpectrum(samples, fs, win);
      assert.ok(
        spec.parsevalRelativeError < 1e-12,
        `Expected Parseval error < 1e-12 for ${win}, got ${spec.parsevalRelativeError}`,
      );
      const { coherentGain } = buildWindow(n, win);
      assert.ok(coherentGain > 0.3 && coherentGain <= 1.0);
    }
  });

  it('recovers non-bin-centered sine frequency with sub-bin parabolic interpolation', () => {
    const n = 2048;
    const fs = 8192; // bin width = 4.0 Hz
    const targetHz = 437.35;
    const samples = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      samples[i] = 0.8 * Math.sin((2 * Math.PI * targetHz * i) / fs);
    }

    const spec = computeSpectrum(samples, fs, 'hann', 3);
    assert.ok(spec.peaks.length >= 1);
    const top = spec.peaks[0]!;
    assert.ok(
      Math.abs(top.frequencyHz - targetHz) < 0.25,
      `Expected peak near ${targetHz} Hz, got ${top.frequencyHz.toFixed(3)} Hz`,
    );
    assert.ok(Math.abs(top.magnitude - 0.8) < 0.03);
    assert.equal(spec.nyquistWarning, false);
  });

  it('flags Nyquist warning when signal approaches fs / 2', () => {
    const n = 512;
    const fs = 4000;
    const samples = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      samples[i] = Math.sin((2 * Math.PI * 1850 * i) / fs);
    }
    const spec = computeSpectrum(samples, fs, 'hann', 2);
    assert.equal(spec.nyquistWarning, true);
  });
});
