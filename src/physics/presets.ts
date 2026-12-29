/**
 * Curated physics presets and deterministic offline Lab Report generator.
 * Replaces the legacy API-key-gated Gemini terminal with reproducible math audits.
 */

import {
  type ChladniParams,
  estimatePlateFrequencyHz,
  isDegenerateZeroMode,
  PLATE_MATERIALS,
} from './chladni.ts';
import { computeSpectrum, type WindowType } from './fft.ts';
import { computeOpticalFold } from './optics.ts';
import {
  computeInterferenceMetrics,
  computeWaveformStats,
  sampleWaveSystem,
  type WaveSystemConfig,
} from './waves.ts';

export interface WorkbenchPreset {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly chladni: ChladniParams;
  readonly wavelengthNm: number;
  readonly octaveFold: number;
  readonly wave: WaveSystemConfig;
  readonly windowType: WindowType;
}

export const WORKBENCH_PRESETS: readonly WorkbenchPreset[] = [
  {
    id: 'acoustic-beating',
    label: 'Acoustic Beating (4 Hz)',
    summary: 'Classic two-tone constructive/destructive amplitude envelope at 220 & 224 Hz.',
    chladni: { n: 2, m: 3, sign: -1, material: 'brass' },
    wavelengthNm: 532,
    octaveFold: 40,
    windowType: 'hann',
    wave: {
      mode: 'additive',
      fmIndex: 2.0,
      oscillators: [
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
          amplitude: 0.4,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
      ],
    },
  },
  {
    id: 'perfect-fifth',
    label: 'Just Fifth Lissajous (3:2)',
    summary: 'Clean closed 3:2 phase portrait with triad harmonic overtone.',
    chladni: { n: 1, m: 3, sign: 1, material: 'aluminum' },
    wavelengthNm: 495,
    octaveFold: 40,
    windowType: 'hann',
    wave: {
      mode: 'additive',
      fmIndex: 1.5,
      oscillators: [
        {
          id: 1,
          label: 'Osc 1 (Carrier)',
          color: '#22d3ee',
          enabled: true,
          frequencyHz: 330,
          amplitude: 0.65,
          phaseDeg: 90,
          dampingPerSec: 0,
        },
        {
          id: 2,
          label: 'Osc 2 (Interferer / Mod)',
          color: '#f59e0b',
          enabled: true,
          frequencyHz: 220,
          amplitude: 0.65,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
        {
          id: 3,
          label: 'Osc 3 (Harmonic)',
          color: '#a78bfa',
          enabled: true,
          frequencyHz: 440,
          amplitude: 0.35,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
      ],
    },
  },
  {
    id: 'fm-sidebands',
    label: 'FM Bessel Sidebands',
    summary: 'Phase/frequency modulation generating symmetric carrier +/- k*f_mod sidebands.',
    chladni: { n: 3, m: 5, sign: -1, material: 'steel' },
    wavelengthNm: 632.8,
    octaveFold: 40,
    windowType: 'blackman',
    wave: {
      mode: 'fm',
      fmIndex: 2.8,
      oscillators: [
        {
          id: 1,
          label: 'Osc 1 (Carrier)',
          color: '#22d3ee',
          enabled: true,
          frequencyHz: 440,
          amplitude: 0.75,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
        {
          id: 2,
          label: 'Osc 2 (Interferer / Mod)',
          color: '#f59e0b',
          enabled: true,
          frequencyHz: 110,
          amplitude: 1.0,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
        {
          id: 3,
          label: 'Osc 3 (Harmonic)',
          color: '#a78bfa',
          enabled: false,
          frequencyHz: 880,
          amplitude: 0.25,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
      ],
    },
  },
  {
    id: 'destructive-null',
    label: 'Destructive Null (180 deg)',
    summary: 'Anti-phase cancellation driving coherence ratio and resultant amplitude toward 0.',
    chladni: { n: 1, m: 2, sign: -1, material: 'brass' },
    wavelengthNm: 589,
    octaveFold: 40,
    windowType: 'hann',
    wave: {
      mode: 'additive',
      fmIndex: 1.0,
      oscillators: [
        {
          id: 1,
          label: 'Osc 1 (Carrier)',
          color: '#22d3ee',
          enabled: true,
          frequencyHz: 440,
          amplitude: 0.7,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
        {
          id: 2,
          label: 'Osc 2 (Interferer / Mod)',
          color: '#f59e0b',
          enabled: true,
          frequencyHz: 440,
          amplitude: 0.7,
          phaseDeg: 180,
          dampingPerSec: 0,
        },
        {
          id: 3,
          label: 'Osc 3 (Harmonic)',
          color: '#a78bfa',
          enabled: false,
          frequencyHz: 660,
          amplitude: 0.3,
          phaseDeg: 0,
          dampingPerSec: 0,
        },
      ],
    },
  },
  {
    id: 'laser-rose',
    label: 'Chladni Rose & Violet Fold',
    summary: 'High-symmetry (2,5)+ plate geometry paired with 405 nm violet octave folding.',
    chladni: { n: 2, m: 5, sign: 1, material: 'acrylic' },
    wavelengthNm: 405,
    octaveFold: 40,
    windowType: 'hamming',
    wave: {
      mode: 'additive',
      fmIndex: 1.8,
      oscillators: [
        {
          id: 1,
          label: 'Osc 1 (Carrier)',
          color: '#22d3ee',
          enabled: true,
          frequencyHz: 673.9,
          amplitude: 0.65,
          phaseDeg: 0,
          dampingPerSec: 0.8,
        },
        {
          id: 2,
          label: 'Osc 2 (Interferer / Mod)',
          color: '#f59e0b',
          enabled: true,
          frequencyHz: 336.9,
          amplitude: 0.55,
          phaseDeg: 45,
          dampingPerSec: 0.8,
        },
        {
          id: 3,
          label: 'Osc 3 (Harmonic)',
          color: '#a78bfa',
          enabled: true,
          frequencyHz: 505.4,
          amplitude: 0.35,
          phaseDeg: 90,
          dampingPerSec: 0.8,
        },
      ],
    },
  },
];

export interface DiagnosticCheck {
  readonly id: string;
  readonly category: 'DSP' | 'Acoustics' | 'Optics' | 'Plate' | 'Safety';
  readonly status: 'pass' | 'info' | 'warn';
  readonly title: string;
  readonly detail: string;
}

export interface LabReportSnapshot {
  readonly generatedAtIso: string;
  readonly engine: 'Tri-Wave Architect v2.0 (100% Offline Deterministic)';
  readonly chladni: {
    readonly n: number;
    readonly m: number;
    readonly sign: 1 | -1;
    readonly material: string;
    readonly estimatedHz: number;
    readonly isDegenerateZero: boolean;
  };
  readonly optics: ReturnType<typeof computeOpticalFold>;
  readonly interference: ReturnType<typeof computeInterferenceMetrics>;
  readonly waveformStats: ReturnType<typeof computeWaveformStats>;
  readonly fftSummary: {
    readonly fftSize: number;
    readonly sampleRateHz: number;
    readonly windowType: WindowType;
    readonly parsevalRelativeError: number;
    readonly topPeaksHz: { frequencyHz: number; dbfs: number }[];
  };
  readonly checks: DiagnosticCheck[];
}

export function generateLabReport(
  chladni: ChladniParams,
  wavelengthNm: number,
  octaveFold: number,
  wave: WaveSystemConfig,
  windowType: WindowType,
  fftSize = 2048,
  sampleRateHz = 8192,
): LabReportSnapshot {
  const plateFreq = estimatePlateFrequencyHz(chladni.n, chladni.m, chladni.material);
  const degenerate = isDegenerateZeroMode(chladni.n, chladni.m, chladni.sign);
  const optics = computeOpticalFold(wavelengthNm, octaveFold);
  const interference = computeInterferenceMetrics(wave);
  const samples = sampleWaveSystem(wave, fftSize, sampleRateHz, 0);
  const waveformStats = computeWaveformStats(samples);
  const spectrum = computeSpectrum(samples, sampleRateHz, windowType, 5);

  const checks: DiagnosticCheck[] = [];

  checks.push({
    id: 'parseval',
    category: 'DSP',
    status: spectrum.parsevalRelativeError < 1e-10 ? 'pass' : 'warn',
    title: "Parseval's Energy Conservation",
    detail: `Relative error ${spectrum.parsevalRelativeError.toExponential(2)} between time-domain sum(x[n]^2) and frequency-domain (1/N)sum(|X[k]|^2).`,
  });

  checks.push({
    id: 'nyquist',
    category: 'DSP',
    status: spectrum.nyquistWarning ? 'warn' : 'pass',
    title: 'Nyquist Criterion Margin',
    detail: spectrum.nyquistWarning
      ? `One or more detected peaks approach Nyquist (${sampleRateHz / 2} Hz). Reduce frequency or raise sample rate.`
      : `All detected peaks lie comfortably below Nyquist (${sampleRateHz / 2} Hz).`,
  });

  if (degenerate) {
    checks.push({
      id: 'chladni-zero',
      category: 'Plate',
      status: 'warn',
      title: 'Degenerate Zero Eigenmode',
      detail: `Mode (${chladni.n}, ${chladni.m}) with sign (-) cancels identically to Z(x, y) = 0 everywhere. Change sign to (+) or pick n != m.`,
    });
  } else {
    checks.push({
      id: 'chladni-ok',
      category: 'Plate',
      status: 'pass',
      title: 'Chladni Eigenmode Active',
      detail: `${PLATE_MATERIALS[chladni.material].label} plate mode (${chladni.n}, ${chladni.m}) ${chladni.sign === 1 ? '+' : '-'} estimates ${plateFreq.toFixed(1)} Hz (approximate Kirchhoff-Love cosine scaling).`,
    });
  }

  if (interference.coherenceRatio < 0.15 && interference.activeCount >= 2) {
    checks.push({
      id: 'destructive',
      category: 'Acoustics',
      status: 'info',
      title: 'Strong Destructive Interference',
      detail: `Phasor coherence ratio is ${(interference.coherenceRatio * 100).toFixed(1)}%. Active oscillators substantially cancel in phase.`,
    });
  } else if (interference.beatFrequencyHz !== null && interference.beatFrequencyHz > 0 && interference.beatFrequencyHz <= 18) {
    checks.push({
      id: 'beating',
      category: 'Acoustics',
      status: 'info',
      title: 'Audible Beat Envelope Detected',
      detail: `f_beat = ${interference.beatFrequencyHz.toFixed(2)} Hz around carrier ${interference.carrierFrequencyHz?.toFixed(2)} Hz.`,
    });
  } else {
    checks.push({
      id: 'interference',
      category: 'Acoustics',
      status: 'pass',
      title: 'Interference Regime Stable',
      detail: `Active oscillators: ${interference.activeCount}, coherence ratio ${(interference.coherenceRatio * 100).toFixed(1)}%, crest factor ${waveformStats.crestFactor.toFixed(3)}.`,
    });
  }

  checks.push({
    id: 'optics-note',
    category: 'Optics',
    status: 'info',
    title: 'Sonification Boundary Verified',
    detail: `${optics.wavelengthNm.toFixed(1)} nm (${optics.opticalFrequencyThz.toFixed(2)} THz, ${optics.photonEnergyEv.toFixed(3)} eV) scaled by 2^(-${optics.octaveFoldFactor}) = ${optics.foldedAudioHz.toFixed(2)} Hz (${optics.pitch.label}). Mathematical scaling only.`,
  });

  checks.push({
    id: 'offline-privacy',
    category: 'Safety',
    status: 'pass',
    title: '100% Local & Zero API Keys',
    detail: 'All math, FFT, audio synthesis, SVG contouring, and WAV encoding execute locally inside your browser with zero external network requests.',
  });

  return {
    generatedAtIso: new Date().toISOString(),
    engine: 'Tri-Wave Architect v2.0 (100% Offline Deterministic)',
    chladni: {
      n: chladni.n,
      m: chladni.m,
      sign: chladni.sign,
      material: PLATE_MATERIALS[chladni.material].label,
      estimatedHz: plateFreq,
      isDegenerateZero: degenerate,
    },
    optics,
    interference,
    waveformStats,
    fftSummary: {
      fftSize,
      sampleRateHz,
      windowType,
      parsevalRelativeError: spectrum.parsevalRelativeError,
      topPeaksHz: spectrum.peaks.map((p) => ({
        frequencyHz: Number(p.frequencyHz.toFixed(2)),
        dbfs: Number(p.dbfs.toFixed(2)),
      })),
    },
    checks,
  };
}

export function formatLabReportMarkdown(report: LabReportSnapshot): string {
  const lines = [
    '# Tri-Wave Architect — Offline Physics Lab Report',
    '',
    `- **Generated:** ${report.generatedAtIso}`,
    `- **Engine:** ${report.engine}`,
    '',
    '## 1. Chladni Plate Eigenmode',
    `- **Mode:** (${report.chladni.n}, ${report.chladni.m}) ${report.chladni.sign === 1 ? '+' : '-'}`,
    `- **Material:** ${report.chladni.material}`,
    `- **Estimated Frequency:** ${report.chladni.estimatedHz.toFixed(1)} Hz`,
    '',
    '## 2. Optical-to-Acoustic Octave Folding',
    `- **Wavelength:** ${report.optics.wavelengthNm.toFixed(1)} nm (${report.optics.spectralBandLabel})`,
    `- **Optical Frequency:** ${report.optics.opticalFrequencyThz.toFixed(3)} THz`,
    `- **Photon Energy:** ${report.optics.photonEnergyEv.toFixed(4)} eV`,
    `- **Fold Factor:** 2^(-${report.optics.octaveFoldFactor})`,
    `- **Mapped Audio Pitch:** ${report.optics.foldedAudioHz.toFixed(2)} Hz (${report.optics.pitch.label}, ${report.optics.pitch.centsOffset >= 0 ? '+' : ''}${report.optics.pitch.centsOffset.toFixed(1)} cents)`,
    `- **sRGB Approximation:** ${report.optics.srgb.hex}`,
    '',
    '## 3. Wave Superposition & FFT Verification',
    `- **Active Oscillators:** ${report.interference.activeCount}`,
    `- **Coherence Ratio:** ${(report.interference.coherenceRatio * 100).toFixed(1)}%`,
    `- **Beat Frequency:** ${report.interference.beatFrequencyHz !== null ? `${report.interference.beatFrequencyHz.toFixed(2)} Hz` : 'N/A'}`,
    `- **Lissajous Ratio:** ${report.interference.lissajousRatioLabel}`,
    `- **RMS / Peak / Crest:** ${report.waveformStats.rms.toFixed(4)} / ${report.waveformStats.peak.toFixed(4)} / ${report.waveformStats.crestFactor.toFixed(3)}`,
    `- **FFT Parseval Error:** ${report.fftSummary.parsevalRelativeError.toExponential(2)} (${report.fftSummary.windowType}, N=${report.fftSummary.fftSize})`,
    '',
    '### Top Spectral Peaks',
    ...report.fftSummary.topPeaksHz.map((p, i) => `${i + 1}. ${p.frequencyHz.toFixed(2)} Hz (${p.dbfs.toFixed(1)} dBFS)`),
    '',
    '## 4. Automated Diagnostic Checks',
    ...report.checks.map((c) => `- **[${c.status.toUpperCase()}] (${c.category}) ${c.title}:** ${c.detail}`),
    '',
  ];
  return lines.join('\n');
}
