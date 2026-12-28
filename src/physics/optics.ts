/**
 * Exact electromagnetic optics calculations, Wyman-Sloan-Shirley (2013)
 * analytic CIE 1931 2-deg color matching -> sRGB conversion, and transparent
 * mathematical octave-folding sonification to audible frequency.
 *
 * Scientific honesty note:
 * Electromagnetic waves (transverse photons traveling at c in vacuum) and
 * acoustic waves (longitudinal pressure waves traveling at ~343 m/s in air)
 * are physically distinct phenomena. Downscaling optical frequency by 2^(-k)
 * is a mathematical pitch-sonification mapping — not physical equivalence or
 * a medical/healing property.
 */

/** Exact SI speed of light in vacuum (m/s) */
export const SPEED_OF_LIGHT_M_S = 299_792_458;

/** Exact SI Planck constant (J*s) */
export const PLANCK_CONSTANT_J_S = 6.62607015e-34;

/** Exact SI elementary charge (C) */
export const ELEMENTARY_CHARGE_C = 1.602176634e-19;

/** Reference speed of sound in dry air at 20 deg C (m/s) */
export const SPEED_OF_SOUND_AIR_20C_M_S = 343.2;

export const MIN_VISIBLE_NM = 380;
export const MAX_VISIBLE_NM = 750;
export const DEFAULT_OCTAVE_FOLD = 40;

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly hex: string;
}

export interface CieChromaticity {
  readonly X: number;
  readonly Y: number;
  readonly Z: number;
  readonly x: number;
  readonly y: number;
}

export interface MusicalPitch {
  readonly midiNote: number;
  readonly noteName: string;
  readonly octave: number;
  readonly label: string;
  readonly centsOffset: number;
  readonly equalTemperedHz: number;
}

export interface OpticalFoldResult {
  readonly wavelengthNm: number;
  readonly opticalFrequencyHz: number;
  readonly opticalFrequencyThz: number;
  readonly photonEnergyJ: number;
  readonly photonEnergyEv: number;
  readonly wavenumberCmInv: number;
  readonly octaveFoldFactor: number;
  readonly scaleDivisor: number;
  readonly foldedAudioHz: number;
  readonly acousticWavelengthAirM: number;
  readonly wavelengthRatioAirToLight: number;
  readonly pitch: MusicalPitch;
  readonly cie: CieChromaticity;
  readonly srgb: RgbColor;
  readonly spectralBandLabel: string;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function clampWavelengthNm(nm: number): number {
  if (!Number.isFinite(nm)) return 550;
  return Math.max(MIN_VISIBLE_NM, Math.min(MAX_VISIBLE_NM, nm));
}

export function clampOctaveFold(k: number): number {
  if (!Number.isFinite(k)) return DEFAULT_OCTAVE_FOLD;
  return Math.max(36, Math.min(44, Math.round(k)));
}

/**
 * Multi-lobe piecewise Gaussian fit to the CIE 1931 2-degree standard observer
 * color-matching functions (Wyman, Sloan & Shirley, JCGT 2013).
 */
export function cie1931ColorMatch(wavelengthNm: number): CieChromaticity {
  const w = clampWavelengthNm(wavelengthNm);

  const t1 = (w - 442.0) * (w < 442.0 ? 0.0624 : 0.0374);
  const t2 = (w - 599.8) * (w < 599.8 ? 0.0264 : 0.0323);
  const t3 = (w - 501.1) * (w < 501.1 ? 0.049 : 0.0382);
  const X =
    0.362 * Math.exp(-0.5 * t1 * t1) +
    1.056 * Math.exp(-0.5 * t2 * t2) -
    0.065 * Math.exp(-0.5 * t3 * t3);

  const u1 = (w - 568.8) * (w < 568.8 ? 0.0213 : 0.0247);
  const u2 = (w - 530.9) * (w < 530.9 ? 0.0613 : 0.0322);
  const Y = 0.821 * Math.exp(-0.5 * u1 * u1) + 0.286 * Math.exp(-0.5 * u2 * u2);

  const v1 = (w - 437.0) * (w < 437.0 ? 0.0845 : 0.0278);
  const v2 = (w - 459.0) * (w < 459.0 ? 0.0385 : 0.0725);
  const Z = 1.217 * Math.exp(-0.5 * v1 * v1) + 0.681 * Math.exp(-0.5 * v2 * v2);

  const safeX = Math.max(0, X);
  const safeY = Math.max(0, Y);
  const safeZ = Math.max(0, Z);
  const sum = safeX + safeY + safeZ;

  return {
    X: safeX,
    Y: safeY,
    Z: safeZ,
    x: sum > 1e-12 ? safeX / sum : 0.3127,
    y: sum > 1e-12 ? safeY / sum : 0.329,
  };
}

function linearToSrgbChannel(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function toHexByte(v: number): string {
  return Math.max(0, Math.min(255, Math.round(v)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Convert monochromatic wavelength (nm) to sRGB approximation via CIE 1931 XYZ
 * -> linear sRGB (D65) -> chroma-safe clamp & max-channel normalization -> gamma.
 */
export function wavelengthToSrgb(wavelengthNm: number): RgbColor {
  const { X, Y, Z } = cie1931ColorMatch(wavelengthNm);

  let rLin = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  let gLin = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  let bLin = 0.0557 * X - 0.204 * Y + 1.057 * Z;

  // Clip out-of-gamut negative lobes (spectral locus lies outside sRGB triangle).
  rLin = Math.max(0, rLin);
  gLin = Math.max(0, gLin);
  bLin = Math.max(0, bLin);

  const maxCh = Math.max(rLin, gLin, bLin);
  if (maxCh > 1e-9) {
    rLin /= maxCh;
    gLin /= maxCh;
    bLin /= maxCh;
  }

  // Gentle perceptual falloff only at extreme UV/IR edges (< 410 nm, > 700 nm).
  const w = clampWavelengthNm(wavelengthNm);
  let edgeGain = 1;
  if (w < 410) edgeGain = 0.45 + 0.55 * ((w - 380) / 30);
  else if (w > 700) edgeGain = 0.4 + 0.6 * ((750 - w) / 50);

  const r = Math.round(linearToSrgbChannel(rLin * edgeGain) * 255);
  const g = Math.round(linearToSrgbChannel(gLin * edgeGain) * 255);
  const b = Math.round(linearToSrgbChannel(bLin * edgeGain) * 255);

  return { r, g, b, hex: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}` };
}

/** Find nearest 12-TET musical note (A4 = 440 Hz) and cents deviation. */
export function frequencyToMusicalPitch(freqHz: number): MusicalPitch {
  const safeF = Math.max(1e-3, freqHz);
  const exactMidi = 69 + 12 * Math.log2(safeF / 440);
  const midiNote = Math.round(exactMidi);
  const noteIdx = ((midiNote % 12) + 12) % 12;
  const noteName = NOTE_NAMES[noteIdx] ?? 'A';
  const octave = Math.floor(midiNote / 12) - 1;
  const centsOffset = (exactMidi - midiNote) * 100;
  const equalTemperedHz = 440 * Math.pow(2, (midiNote - 69) / 12);

  return {
    midiNote,
    noteName,
    octave,
    label: `${noteName}${octave}`,
    centsOffset,
    equalTemperedHz,
  };
}

export function spectralBandName(wavelengthNm: number): string {
  const w = clampWavelengthNm(wavelengthNm);
  if (w < 435) return 'Violet';
  if (w < 490) return 'Blue';
  if (w < 515) return 'Cyan';
  if (w < 565) return 'Green';
  if (w < 590) return 'Yellow';
  if (w < 625) return 'Orange';
  return 'Red';
}

/** Full optical-to-acoustic mathematical octave-folding calculation. */
export function computeOpticalFold(
  wavelengthNm: number,
  octaveFoldFactor = DEFAULT_OCTAVE_FOLD,
): OpticalFoldResult {
  const wNm = clampWavelengthNm(wavelengthNm);
  const k = clampOctaveFold(octaveFoldFactor);
  const wMeters = wNm * 1e-9;

  // Use exact integer numerator (c * 1e9) to minimize float64 rounding error.
  const opticalFrequencyHz = (SPEED_OF_LIGHT_M_S * 1e9) / wNm;
  const opticalFrequencyThz = opticalFrequencyHz / 1e12;
  const photonEnergyJ = PLANCK_CONSTANT_J_S * opticalFrequencyHz;
  const photonEnergyEv = photonEnergyJ / ELEMENTARY_CHARGE_C;
  const wavenumberCmInv = 1e7 / wNm;

  const scaleDivisor = Math.pow(2, k);
  const foldedAudioHz = opticalFrequencyHz / scaleDivisor;
  const acousticWavelengthAirM = SPEED_OF_SOUND_AIR_20C_M_S / foldedAudioHz;
  const wavelengthRatioAirToLight = acousticWavelengthAirM / wMeters;

  return {
    wavelengthNm: wNm,
    opticalFrequencyHz,
    opticalFrequencyThz,
    photonEnergyJ,
    photonEnergyEv,
    wavenumberCmInv,
    octaveFoldFactor: k,
    scaleDivisor,
    foldedAudioHz,
    acousticWavelengthAirM,
    wavelengthRatioAirToLight,
    pitch: frequencyToMusicalPitch(foldedAudioHz),
    cie: cie1931ColorMatch(wNm),
    srgb: wavelengthToSrgb(wNm),
    spectralBandLabel: spectralBandName(wNm),
  };
}

export const SPECTRAL_LANDMARKS: readonly { readonly label: string; readonly wavelengthNm: number }[] = [
  { label: 'Violet (405 nm)', wavelengthNm: 405 },
  { label: 'Royal Blue (450 nm)', wavelengthNm: 450 },
  { label: 'Cyan (495 nm)', wavelengthNm: 495 },
  { label: 'Emerald Green (532 nm)', wavelengthNm: 532 },
  { label: 'Sodium Yellow (589 nm)', wavelengthNm: 589 },
  { label: 'Amber-Orange (610 nm)', wavelengthNm: 610 },
  { label: 'He-Ne Red (632.8 nm)', wavelengthNm: 632.8 },
  { label: 'Deep Red (700 nm)', wavelengthNm: 700 },
];
