/**
 * Iterative Radix-2 Cooley-Tukey FFT, windowing functions,
 * Parseval energy verification, and sub-bin parabolic peak detection.
 */

export type WindowType = 'hann' | 'hamming' | 'blackman' | 'rectangular';

export interface SpectralPeak {
  readonly bin: number;
  readonly frequencyHz: number;
  readonly magnitude: number;
  readonly dbfs: number;
}

export interface SpectrumAnalysis {
  readonly fftSize: number;
  readonly sampleRateHz: number;
  readonly windowType: WindowType;
  readonly coherentGain: number;
  readonly frequenciesHz: Float64Array;
  readonly magnitudes: Float64Array;
  readonly dbfs: Float64Array;
  readonly peaks: SpectralPeak[];
  /** Sum of squared windowed time-domain samples */
  readonly timeEnergy: number;
  /** (1/N) * sum(|X[k]|^2) across all N bins */
  readonly frequencyEnergy: number;
  /** Relative difference |E_time - E_freq| / max(E_time, eps) */
  readonly parsevalRelativeError: number;
  /** True if any active detected peak approaches Nyquist (0.9 * fs/2) */
  readonly nyquistWarning: boolean;
}

export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n >= 2 && (n & (n - 1)) === 0;
}

/**
 * In-place iterative Cooley-Tukey radix-2 complex FFT.
 * Throws RangeError for non-power-of-two lengths or mismatched arrays.
 */
export function fftInPlace(real: Float64Array, imag: Float64Array): void {
  const n = real.length;
  if (n !== imag.length) {
    throw new RangeError(`FFT array length mismatch: real=${n}, imag=${imag.length}`);
  }
  if (!isPowerOfTwo(n)) {
    throw new RangeError(`FFT size must be a power of 2 >= 2 (received ${n})`);
  }

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i] ?? 0;
      const ti = imag[i] ?? 0;
      real[i] = real[j] ?? 0;
      imag[i] = imag[j] ?? 0;
      real[j] = tr;
      imag[j] = ti;
    }
  }

  // Iterative butterfly stages
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angleStep = (-2 * Math.PI) / len;
    const wStepR = Math.cos(angleStep);
    const wStepI = Math.sin(angleStep);

    for (let start = 0; start < n; start += len) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const idxEven = start + k;
        const idxOdd = idxEven + half;

        const oddR = real[idxOdd] ?? 0;
        const oddI = imag[idxOdd] ?? 0;

        const tR = wr * oddR - wi * oddI;
        const tI = wr * oddI + wi * oddR;

        const evenR = real[idxEven] ?? 0;
        const evenI = imag[idxEven] ?? 0;

        real[idxEven] = evenR + tR;
        imag[idxEven] = evenI + tI;
        real[idxOdd] = evenR - tR;
        imag[idxOdd] = evenI - tI;

        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

/**
 * In-place inverse radix-2 FFT using complex conjugation identity:
 * IFFT(X) = conj(FFT(conj(X))) / N
 */
export function ifftInPlace(real: Float64Array, imag: Float64Array): void {
  const n = real.length;
  for (let i = 0; i < n; i++) {
    imag[i] = -(imag[i] ?? 0);
  }
  fftInPlace(real, imag);
  const invN = 1 / n;
  for (let i = 0; i < n; i++) {
    real[i] = (real[i] ?? 0) * invN;
    imag[i] = -(imag[i] ?? 0) * invN;
  }
}

/** Generate analysis window weights and coherent amplitude gain factor. */
export function buildWindow(
  size: number,
  type: WindowType,
): { weights: Float64Array; coherentGain: number } {
  const weights = new Float64Array(size);
  const denom = size > 1 ? size - 1 : 1;
  let sum = 0;

  for (let i = 0; i < size; i++) {
    const r = (2 * Math.PI * i) / denom;
    let w = 1;
    switch (type) {
      case 'hann':
        w = 0.5 * (1 - Math.cos(r));
        break;
      case 'hamming':
        w = 0.54 - 0.46 * Math.cos(r);
        break;
      case 'blackman':
        w = 0.42 - 0.5 * Math.cos(r) + 0.08 * Math.cos(2 * r);
        break;
      case 'rectangular':
      default:
        w = 1;
        break;
    }
    weights[i] = w;
    sum += w;
  }
  return { weights, coherentGain: sum / size };
}

/**
 * Perform full windowed real-input FFT analysis with Parseval theorem check
 * and quadratic (parabolic) sub-bin peak estimation.
 */
export function computeSpectrum(
  samples: ArrayLike<number>,
  sampleRateHz: number,
  windowType: WindowType = 'hann',
  maxPeaks = 6,
): SpectrumAnalysis {
  const n = samples.length;
  if (!isPowerOfTwo(n)) {
    throw new RangeError(`computeSpectrum requires power-of-two sample length (received ${n})`);
  }
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new RangeError(`sampleRateHz must be positive finite (received ${sampleRateHz})`);
  }

  const { weights, coherentGain } = buildWindow(n, windowType);
  const real = new Float64Array(n);
  const imag = new Float64Array(n);
  let timeEnergy = 0;

  for (let i = 0; i < n; i++) {
    const v = (samples[i] ?? 0) * (weights[i] ?? 1);
    real[i] = v;
    timeEnergy += v * v;
  }

  fftInPlace(real, imag);

  let fullBinSqSum = 0;
  for (let k = 0; k < n; k++) {
    const re = real[k] ?? 0;
    const im = imag[k] ?? 0;
    fullBinSqSum += re * re + im * im;
  }
  const frequencyEnergy = fullBinSqSum / n;
  const parsevalRelativeError =
    Math.abs(timeEnergy - frequencyEnergy) / Math.max(timeEnergy, 1e-18);

  const half = n >> 1;
  const frequenciesHz = new Float64Array(half + 1);
  const magnitudes = new Float64Array(half + 1);
  const dbfs = new Float64Array(half + 1);
  const norm = n * Math.max(coherentGain, 1e-12);
  const eps = 1e-12;

  for (let k = 0; k <= half; k++) {
    frequenciesHz[k] = (k * sampleRateHz) / n;
    const rawMag = Math.hypot(real[k] ?? 0, imag[k] ?? 0) / norm;
    const singleSided = k === 0 || k === half ? rawMag : rawMag * 2;
    magnitudes[k] = singleSided;
    dbfs[k] = 20 * Math.log10(Math.max(singleSided, eps));
  }

  // Parabolic peak interpolation on log-magnitude spectrum (excludes DC bin 0).
  const candidatePeaks: SpectralPeak[] = [];
  for (let k = 1; k < half; k++) {
    const prev = magnitudes[k - 1] ?? 0;
    const curr = magnitudes[k] ?? 0;
    const next = magnitudes[k + 1] ?? 0;
    if (curr > prev && curr >= next && curr > 0.01) {
      const alpha = Math.log(Math.max(prev, eps));
      const beta = Math.log(Math.max(curr, eps));
      const gamma = Math.log(Math.max(next, eps));
      const denom = alpha - 2 * beta + gamma;
      const delta = Math.abs(denom) > 1e-12 ? (0.5 * (alpha - gamma)) / denom : 0;
      const clampedDelta = Math.max(-0.5, Math.min(0.5, delta));
      const peakFreq = ((k + clampedDelta) * sampleRateHz) / n;
      const peakMag = Math.exp(beta - 0.25 * (alpha - gamma) * clampedDelta);
      candidatePeaks.push({
        bin: k,
        frequencyHz: peakFreq,
        magnitude: peakMag,
        dbfs: 20 * Math.log10(Math.max(peakMag, eps)),
      });
    }
  }

  candidatePeaks.sort((a, b) => b.magnitude - a.magnitude);
  const peaks = candidatePeaks.slice(0, Math.max(0, maxPeaks));
  const nyquist = sampleRateHz * 0.5;
  const nyquistWarning = peaks.some((p) => p.frequencyHz > nyquist * 0.85);

  return {
    fftSize: n,
    sampleRateHz,
    windowType,
    coherentGain,
    frequenciesHz,
    magnitudes,
    dbfs,
    peaks,
    timeEnergy,
    frequencyEnergy,
    parsevalRelativeError,
    nyquistWarning,
  };
}
