/**
 * Safe Web Audio API live synthesizer (Additive + Phase/FM Modulation).
 * Includes soft-clipper WaveShaper, brickwall DynamicsCompressor limiter,
 * hard master gain cap (<= 0.35), smooth parameter ramping, and instant mute.
 */

import { clampFinite, type WaveSystemConfig } from '../physics/waves.ts';

const MAX_MASTER_GAIN = 0.35;

export class TriWaveSynthEngine {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private osc3: OscillatorNode | null = null;
  private gain1: GainNode | null = null;
  private gain2: GainNode | null = null;
  private gain3: GainNode | null = null;
  private fmGain: GainNode | null = null;
  private modBusGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private softClip: WaveShaperNode | null = null;
  private isRunning = false;
  private muted = true;
  private volume = 0.5;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      this.osc1 = this.ctx.createOscillator();
      this.osc2 = this.ctx.createOscillator();
      this.osc3 = this.ctx.createOscillator();
      this.osc1.type = 'sine';
      this.osc2.type = 'sine';
      this.osc3.type = 'sine';

      this.gain1 = this.ctx.createGain();
      this.gain2 = this.ctx.createGain();
      this.gain3 = this.ctx.createGain();
      this.modBusGain = this.ctx.createGain();
      this.fmGain = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();

      // Safety chain: soft-clipper -> brickwall compressor limiter -> destination
      this.softClip = this.ctx.createWaveShaper();
      this.softClip.curve = makeSoftClipCurve(2048);
      this.softClip.oversample = '2x';

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;

      this.gain1.gain.value = 0;
      this.gain2.gain.value = 0;
      this.gain3.gain.value = 0;
      this.modBusGain.gain.value = 0;
      this.fmGain.gain.value = 0;
      this.masterGain.gain.value = 0;

      // Additive audio paths
      this.osc1.connect(this.gain1);
      this.osc2.connect(this.gain2);
      this.osc3.connect(this.gain3);

      // FM modulation path: osc2 -> modBusGain -> fmGain -> osc1.frequency
      this.osc2.connect(this.modBusGain);
      this.modBusGain.connect(this.fmGain);
      this.fmGain.connect(this.osc1.frequency);

      this.gain1.connect(this.softClip);
      this.gain2.connect(this.softClip);
      this.gain3.connect(this.softClip);
      this.softClip.connect(this.limiter);
      this.limiter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.osc1.start();
      this.osc2.start();
      this.osc3.start();
      this.isRunning = true;
    }

    return this.ctx;
  }

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext,
    );
  }

  public async setEnabled(enabled: boolean, config: WaveSystemConfig, volume: number): Promise<boolean> {
    this.volume = clampFinite(volume, 0, 1, 0.5);
    this.muted = !enabled;

    if (!enabled) {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025);
      }
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    this.update(config, this.volume, false);
    return true;
  }

  public panicMute(): void {
    this.muted = true;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0, now);
    }
  }

  public update(config: WaveSystemConfig, volume: number, muted = this.muted): void {
    this.volume = clampFinite(volume, 0, 1, 0.5);
    this.muted = muted;
    if (!this.isRunning || !this.ctx || !this.osc1 || !this.osc2 || !this.osc3) return;
    if (!this.gain1 || !this.gain2 || !this.gain3 || !this.fmGain || !this.modBusGain || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const tc = 0.025;
    const [o1, o2, o3] = config.oscillators;

    const f1 = clampFinite(o1.frequencyHz, 20, 4000, 220);
    const f2 = clampFinite(o2.frequencyHz, 20, 4000, 224);
    const f3 = clampFinite(o3.frequencyHz, 20, 4000, 330);

    this.osc1.frequency.setTargetAtTime(f1, now, tc);
    this.osc2.frequency.setTargetAtTime(f2, now, tc);
    this.osc3.frequency.setTargetAtTime(f3, now, tc);

    const a1 = o1.enabled ? clampFinite(o1.amplitude, 0, 1, 0) : 0;
    const a2 = o2.enabled ? clampFinite(o2.amplitude, 0, 1, 0) : 0;
    const a3 = o3.enabled ? clampFinite(o3.amplitude, 0, 1, 0) : 0;

    // Normalize additive gains so 3 full oscillators never overdrive the limiter harshly.
    const gainScale = 0.45;
    this.gain1.gain.setTargetAtTime(a1 * gainScale, now, tc);
    this.gain3.gain.setTargetAtTime(a3 * gainScale, now, tc);

    if (config.mode === 'fm' && o1.enabled && o2.enabled) {
      // Phase-modulation equivalent frequency deviation deltaF = beta * f_mod
      const beta = clampFinite(config.fmIndex, 0, 12, 0);
      this.gain2.gain.setTargetAtTime(0, now, tc);
      this.modBusGain.gain.setTargetAtTime(a2, now, tc);
      this.fmGain.gain.setTargetAtTime(beta * f2, now, tc);
    } else {
      this.modBusGain.gain.setTargetAtTime(0, now, tc);
      this.fmGain.gain.setTargetAtTime(0, now, tc);
      this.gain2.gain.setTargetAtTime(a2 * gainScale, now, tc);
    }

    const safeMaster = this.muted ? 0 : this.volume * MAX_MASTER_GAIN;
    this.masterGain.gain.setTargetAtTime(safeMaster, now, tc);
  }

  public dispose(): void {
    this.panicMute();
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        /* ignore close errors during teardown */
      });
      this.ctx = null;
    }
    this.osc1 = null;
    this.osc2 = null;
    this.osc3 = null;
    this.gain1 = null;
    this.gain2 = null;
    this.gain3 = null;
    this.fmGain = null;
    this.modBusGain = null;
    this.masterGain = null;
    this.limiter = null;
    this.softClip = null;
    this.isRunning = false;
  }
}

function makeSoftClipCurve(samples: number): Float32Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // Gentle tanh limiter curve preserving linearity near 0.
    curve[i] = Math.tanh(x * 1.15) / Math.tanh(1.15);
  }
  return curve;
}
