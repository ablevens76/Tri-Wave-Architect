/**
 * Pure, DOM-free 16-bit PCM RIFF/WAVE binary encoder and offline wave renderer.
 */

import { evaluateOscillator, evaluateWaveSystem, type WaveSystemConfig } from '../physics/waves.ts';

export type WavChannels = 1 | 2;

export interface WavRenderOptions {
  sampleRateHz: number;
  durationSec: number;
  channels: WavChannels;
  /** Target peak level in linear scale (default ~ -1 dBFS = 0.891) */
  targetPeak?: number;
  /** Fade-in / fade-out length in milliseconds to eliminate boundary clicks */
  fadeMs?: number;
}

/**
 * Encode normalized floating-point samples in [-1, 1] into a standard
 * 44-byte header 16-bit signed little-endian PCM RIFF/WAVE byte array.
 * For stereo (channels === 2), expects interleaved [L0, R0, L1, R1, ...].
 */
export function encodePcm16Wav(
  interleavedSamples: ArrayLike<number>,
  sampleRateHz: number,
  channels: WavChannels = 1,
): Uint8Array {
  if (!Number.isInteger(sampleRateHz) || sampleRateHz < 8000 || sampleRateHz > 192000) {
    throw new RangeError(`sampleRateHz must be an integer in [8000, 192000], got ${sampleRateHz}`);
  }
  if (channels !== 1 && channels !== 2) {
    throw new RangeError(`channels must be 1 or 2, got ${String(channels)}`);
  }
  if (interleavedSamples.length % channels !== 0) {
    throw new RangeError(
      `Sample count (${interleavedSamples.length}) must be divisible by channels (${channels})`,
    );
  }

  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRateHz * blockAlign;
  const dataByteLength = interleavedSamples.length * bytesPerSample;
  const totalByteLength = 44 + dataByteLength;

  const buffer = new ArrayBuffer(totalByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  // RIFF chunk descriptor
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');

  // fmt subchunk
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (linear PCM)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRateHz, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data subchunk
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < interleavedSamples.length; i++) {
    const raw = interleavedSamples[i] ?? 0;
    const clamped = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
    const pcm = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(offset, Math.max(-32768, Math.min(32767, pcm)), true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Render the 3-oscillator WaveSystemConfig into a peak-normalized, click-free
 * 16-bit PCM WAV byte array. In stereo mode, additive waves pan Osc 1 slightly
 * left, Osc 2 slightly right, and Osc 3 center to emphasize acoustic beating.
 */
export function renderWaveSystemToWav(
  config: WaveSystemConfig,
  options: WavRenderOptions,
): Uint8Array {
  const sampleRateHz = Math.round(options.sampleRateHz);
  const durationSec = Math.max(0.1, Math.min(10, options.durationSec));
  const channels = options.channels;
  const targetPeak = Math.max(0.05, Math.min(0.99, options.targetPeak ?? 0.891));
  const fadeSamples = Math.min(
    Math.floor((sampleRateHz * (options.fadeMs ?? 15)) / 1000),
    Math.floor((sampleRateHz * durationSec) / 4),
  );

  const frameCount = Math.max(1, Math.round(sampleRateHz * durationSec));
  const interleaved = new Float32Array(frameCount * channels);
  const [o1, o2, o3] = config.oscillators;
  let peak = 0;

  for (let i = 0; i < frameCount; i++) {
    const t = i / sampleRateHz;
    let env = 1;
    if (fadeSamples > 0) {
      if (i < fadeSamples) {
        env = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
      } else if (i >= frameCount - fadeSamples) {
        const rem = frameCount - 1 - i;
        env = 0.5 * (1 - Math.cos((Math.PI * rem) / fadeSamples));
      }
    }

    if (channels === 1) {
      const s = evaluateWaveSystem(config, t) * env;
      interleaved[i] = s;
      const absS = Math.abs(s);
      if (absS > peak) peak = absS;
    } else if (config.mode === 'fm') {
      const mono = evaluateWaveSystem(config, t) * env;
      interleaved[i * 2] = mono;
      interleaved[i * 2 + 1] = mono;
      const absM = Math.abs(mono);
      if (absM > peak) peak = absM;
    } else {
      const s1 = evaluateOscillator(o1, t);
      const s2 = evaluateOscillator(o2, t);
      const s3 = evaluateOscillator(o3, t);
      const left = (0.78 * s1 + 0.35 * s2 + 0.65 * s3) * env;
      const right = (0.35 * s1 + 0.78 * s2 + 0.65 * s3) * env;
      interleaved[i * 2] = left;
      interleaved[i * 2 + 1] = right;
      peak = Math.max(peak, Math.abs(left), Math.abs(right));
    }
  }

  if (peak > 1e-9) {
    const gain = targetPeak / peak;
    for (let i = 0; i < interleaved.length; i++) {
      interleaved[i] = (interleaved[i] ?? 0) * gain;
    }
  }

  return encodePcm16Wav(interleaved, sampleRateHz, channels);
}
