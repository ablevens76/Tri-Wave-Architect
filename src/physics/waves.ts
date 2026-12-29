/**
 * 3-Oscillator coupled wave superposition, beat-frequency analytics,
 * phasor interference visibility, and FM modulation physics.
 */

export type SynthesisMode = 'additive' | 'fm';

export interface WaveOscillator {
  readonly id: 1 | 2 | 3;
  readonly label: string;
  readonly color: string;
  enabled: boolean;
  frequencyHz: number;
  amplitude: number;
  phaseDeg: number;
  dampingPerSec: number;
}

export interface WaveSystemConfig {
  mode: SynthesisMode;
  /** FM modulation index beta (radians peak deviation) used when mode === 'fm' */
  fmIndex: number;
  /** Coupling enabled: Osc 2 modulates Osc 1 in FM mode */
  oscillators: readonly [WaveOscillator, WaveOscillator, WaveOscillator];
}

export interface InterferenceMetrics {
  /** Number of enabled oscillators */
  activeCount: number;
  /** Analytical beat frequency |f1 - f2| when osc 1 & 2 are enabled (Hz) */
  beatFrequencyHz: number | null;
  /** Carrier average (f1 + f2) / 2 when osc 1 & 2 are enabled (Hz) */
  carrierFrequencyHz: number | null;
  /** Phasor coherent resultant amplitude |sum A_i exp(j*phi_i)| */
  coherentAmplitude: number;
  /** Incoherent scalar sum sum(A_i) */
  incoherentSum: number;
  /** Constructive/destructive efficiency ratio in [0, 1] */
  coherenceRatio: number;
  /** Michelson fringe visibility (I_max - I_min)/(I_max + I_min) for primary active pair */
  michelsonVisibility: number | null;
  /** Approximate integer frequency ratio string (e.g. "3:2") for Lissajous figure */
  lissajousRatioLabel: string;
}

export interface WaveformStats {
  rms: number;
  peak: number;
  crestFactor: number;
  dcOffset: number;
}

export function createDefaultOscillators(): [WaveOscillator, WaveOscillator, WaveOscillator] {
  return [
    {
      id: 1,
      label: 'Osc 1 (Carrier)',
      color: '#22d3ee',
      enabled: true,
      frequencyHz: 220,
      amplitude: 0.7,
      phaseDeg: 0,
      dampingPerSec: 0,
    },
    {
      id: 2,
      label: 'Osc 2 (Interferer / Mod)',
      color: '#f59e0b',
      enabled: true,
      frequencyHz: 224,
      amplitude: 0.7,
      phaseDeg: 0,
      dampingPerSec: 0,
    },
    {
      id: 3,
      label: 'Osc 3 (Harmonic)',
      color: '#a78bfa',
      enabled: false,
      frequencyHz: 330,
      amplitude: 0.45,
      phaseDeg: 0,
      dampingPerSec: 0,
    },
  ];
}

export function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeOscillator(osc: WaveOscillator): WaveOscillator {
  return {
    ...osc,
    frequencyHz: clampFinite(osc.frequencyHz, 20, 4000, 220),
    amplitude: clampFinite(osc.amplitude, 0, 1, 0),
    phaseDeg: clampFinite(osc.phaseDeg, -360, 360, 0),
    dampingPerSec: clampFinite(osc.dampingPerSec, 0, 12, 0),
  };
}

/** Evaluate a single damped sinusoidal oscillator at time t (seconds). */
export function evaluateOscillator(osc: WaveOscillator, tSec: number): number {
  if (!osc.enabled || osc.amplitude <= 0) return 0;
  const f = clampFinite(osc.frequencyHz, 0, 20000, 0);
  const phi = (clampFinite(osc.phaseDeg, -3600, 3600, 0) * Math.PI) / 180;
  const gamma = clampFinite(osc.dampingPerSec, 0, 50, 0);
  const env = gamma > 0 ? Math.exp(-gamma * Math.max(0, tSec)) : 1;
  return osc.amplitude * env * Math.sin(2 * Math.PI * f * tSec + phi);
}

/**
 * Evaluate the full 3-oscillator superposition at time t (seconds).
 * In 'additive' mode: y(t) = w1(t) + w2(t) + w3(t).
 * In 'fm' mode: osc 2 phase-modulates osc 1 with index beta, and osc 3 adds linearly:
 *   y(t) = A1*e^(-g1*t)*sin(2*pi*f1*t + phi1 + beta*w2(t)) + w3(t)
 */
export function evaluateWaveSystem(config: WaveSystemConfig, tSec: number): number {
  const [o1, o2, o3] = config.oscillators;
  if (config.mode === 'fm' && o1.enabled) {
    const f1 = clampFinite(o1.frequencyHz, 0, 20000, 220);
    const phi1 = (clampFinite(o1.phaseDeg, -3600, 3600, 0) * Math.PI) / 180;
    const g1 = clampFinite(o1.dampingPerSec, 0, 50, 0);
    const env1 = g1 > 0 ? Math.exp(-g1 * Math.max(0, tSec)) : 1;
    const beta = clampFinite(config.fmIndex, 0, 12, 0);
    const mod = o2.enabled ? evaluateOscillator(o2, tSec) : 0;
    const carrier = o1.amplitude * env1 * Math.sin(2 * Math.PI * f1 * tSec + phi1 + beta * mod);
    return carrier + evaluateOscillator(o3, tSec);
  }
  return evaluateOscillator(o1, tSec) + evaluateOscillator(o2, tSec) + evaluateOscillator(o3, tSec);
}

/**
 * Generate a Float32Array of time-domain samples starting at startTimeSec.
 */
export function sampleWaveSystem(
  config: WaveSystemConfig,
  sampleCount: number,
  sampleRateHz: number,
  startTimeSec = 0,
): Float32Array {
  const safeCount = Math.max(1, Math.round(sampleCount));
  const safeRate = Math.max(1, sampleRateHz);
  const out = new Float32Array(safeCount);
  const dt = 1 / safeRate;
  for (let i = 0; i < safeCount; i++) {
    out[i] = evaluateWaveSystem(config, startTimeSec + i * dt);
  }
  return out;
}

/** Compute beat envelope magnitude for two additive sine waves of frequencies f1, f2. */
export function beatEnvelopeAmplitude(
  o1: WaveOscillator,
  o2: WaveOscillator,
  tSec: number,
): number {
  if (!o1.enabled && !o2.enabled) return 0;
  if (!o2.enabled) return o1.amplitude * Math.exp(-o1.dampingPerSec * Math.max(0, tSec));
  if (!o1.enabled) return o2.amplitude * Math.exp(-o2.dampingPerSec * Math.max(0, tSec));

  const a1 = o1.amplitude * Math.exp(-o1.dampingPerSec * Math.max(0, tSec));
  const a2 = o2.amplitude * Math.exp(-o2.dampingPerSec * Math.max(0, tSec));
  const dOmega = 2 * Math.PI * (o1.frequencyHz - o2.frequencyHz);
  const dPhi = ((o1.phaseDeg - o2.phaseDeg) * Math.PI) / 180;
  const val = a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(dOmega * tSec + dPhi);
  return Math.sqrt(Math.max(0, val));
}

/** Approximate a positive ratio f1/f2 as a small integer pair (p:q) up to maxDenom. */
export function approximateRatio(f1: number, f2: number, maxDenom = 12): string {
  if (f1 <= 0 || f2 <= 0) return '—';
  const target = f1 / f2;
  let bestP = 1;
  let bestQ = 1;
  let bestErr = Number.POSITIVE_INFINITY;

  for (let q = 1; q <= maxDenom; q++) {
    const p = Math.max(1, Math.round(target * q));
    const err = Math.abs(target - p / q);
    if (err < bestErr - 1e-9) {
      bestErr = err;
      bestP = p;
      bestQ = q;
    }
  }
  const relErr = bestErr / target;
  if (relErr > 0.015) return `${target.toFixed(3)}:1`;
  return `${bestP}:${bestQ}`;
}

/** Compute analytical interference, beat frequency, visibility, and ratio metrics. */
export function computeInterferenceMetrics(config: WaveSystemConfig): InterferenceMetrics {
  const active = config.oscillators.filter((o) => o.enabled && o.amplitude > 0);
  const [o1, o2] = config.oscillators;

  let realSum = 0;
  let imagSum = 0;
  let incoherentSum = 0;

  for (const osc of active) {
    const phi = (osc.phaseDeg * Math.PI) / 180;
    realSum += osc.amplitude * Math.cos(phi);
    imagSum += osc.amplitude * Math.sin(phi);
    incoherentSum += osc.amplitude;
  }

  const coherentAmplitude = Math.hypot(realSum, imagSum);
  const coherenceRatio = incoherentSum > 1e-12 ? coherentAmplitude / incoherentSum : 0;

  const pairActive = o1.enabled && o2.enabled && o1.amplitude > 0 && o2.amplitude > 0;
  const beatFrequencyHz =
    pairActive && config.mode === 'additive' ? Math.abs(o1.frequencyHz - o2.frequencyHz) : null;
  const carrierFrequencyHz =
    pairActive && config.mode === 'additive' ? (o1.frequencyHz + o2.frequencyHz) * 0.5 : null;

  let michelsonVisibility: number | null = null;
  if (pairActive) {
    const iMax = (o1.amplitude + o2.amplitude) ** 2;
    const iMin = (o1.amplitude - o2.amplitude) ** 2;
    michelsonVisibility = iMax + iMin > 1e-12 ? (iMax - iMin) / (iMax + iMin) : 0;
  }

  return {
    activeCount: active.length,
    beatFrequencyHz,
    carrierFrequencyHz,
    coherentAmplitude,
    incoherentSum,
    coherenceRatio,
    michelsonVisibility,
    lissajousRatioLabel: pairActive ? approximateRatio(o1.frequencyHz, o2.frequencyHz) : '—',
  };
}

/** Compute RMS, peak, crest factor, and DC offset of a discrete sample buffer. */
export function computeWaveformStats(samples: ArrayLike<number>): WaveformStats {
  const n = samples.length;
  if (n === 0) {
    return { rms: 0, peak: 0, crestFactor: 0, dcOffset: 0 };
  }
  let sum = 0;
  let sqSum = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i] ?? 0;
    sum += v;
    sqSum += v * v;
    const absV = Math.abs(v);
    if (absV > peak) peak = absV;
  }
  const rms = Math.sqrt(sqSum / n);
  return {
    rms,
    peak,
    crestFactor: rms > 1e-12 ? peak / rms : 0,
    dcOffset: sum / n,
  };
}

/** Compute FM sideband frequencies (carrier +/- k*modulator) up to Carson's bandwidth rule. */
export function computeCarsonBandwidth(
  carrierHz: number,
  modulatorHz: number,
  fmIndex: number,
): { carsonBandwidthHz: number; maxOrder: number; sidebandsHz: number[] } {
  const safeBeta = Math.max(0, fmIndex);
  const maxOrder = Math.max(1, Math.min(8, Math.ceil(safeBeta + 1)));
  const carsonBandwidthHz = 2 * (safeBeta + 1) * modulatorHz;
  const sidebandsHz: number[] = [];
  for (let k = -maxOrder; k <= maxOrder; k++) {
    const f = carrierHz + k * modulatorHz;
    if (f > 0) sidebandsHz.push(f);
  }
  return { carsonBandwidthHz, maxOrder, sidebandsHz };
}
