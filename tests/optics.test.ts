import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cie1931ColorMatch,
  computeOpticalFold,
  ELEMENTARY_CHARGE_C,
  frequencyToMusicalPitch,
  PLANCK_CONSTANT_J_S,
  SPEED_OF_LIGHT_M_S,
  wavelengthToSrgb,
} from '../src/physics/optics.ts';

describe('Optical Physics & Octave-Folding Engine', () => {
  it('computes exact electromagnetic frequency and photon energy from SI constants', () => {
    const res = computeOpticalFold(500, 40);
    const expectedFreq = (SPEED_OF_LIGHT_M_S * 1e9) / 500;
    const expectedEv = (PLANCK_CONSTANT_J_S * expectedFreq) / ELEMENTARY_CHARGE_C;

    // Float64 1-ULP at 6e14 Hz is ~0.125 Hz, so verify tight relative accuracy.
    const freqRelErr = Math.abs(res.opticalFrequencyHz - expectedFreq) / expectedFreq;
    assert.ok(freqRelErr < 1e-14, `Expected freq rel error < 1e-14, got ${freqRelErr}`);
    assert.ok(Math.abs(res.opticalFrequencyThz - 599.584916) < 1e-5);
    assert.ok(Math.abs(res.photonEnergyEv - expectedEv) < 1e-12);
    assert.ok(Math.abs(res.photonEnergyEv - 2.4797) < 1e-3);
    assert.ok(Math.abs(res.wavenumberCmInv - 20000) < 1e-6);
  });

  it('folds visible spectrum [380, 750] nm by 2^-40 into audible pitch range', () => {
    const red = computeOpticalFold(750, 40);
    const violet = computeOpticalFold(380, 40);

    assert.equal(red.scaleDivisor, 2 ** 40);
    assert.ok(red.foldedAudioHz > 360 && red.foldedAudioHz < 368);
    assert.ok(violet.foldedAudioHz > 714 && violet.foldedAudioHz < 722);
    assert.ok(violet.foldedAudioHz > red.foldedAudioHz);
    assert.ok(red.wavelengthRatioAirToLight > 1e5);
  });

  it('maps exact frequencies to 12-TET musical notes and cents deviation', () => {
    const a4 = frequencyToMusicalPitch(440);
    assert.equal(a4.label, 'A4');
    assert.equal(a4.midiNote, 69);
    assert.ok(Math.abs(a4.centsOffset) < 1e-6);

    const c4 = frequencyToMusicalPitch(261.625565);
    assert.equal(c4.label, 'C4');
    assert.ok(Math.abs(c4.centsOffset) < 0.05);

    const a5 = frequencyToMusicalPitch(880);
    assert.equal(a5.label, 'A5');
  });

  it('produces physically sensible CIE 1931 -> sRGB colors across spectrum', () => {
    const blue = wavelengthToSrgb(450);
    const green = wavelengthToSrgb(532);
    const red = wavelengthToSrgb(632.8);

    assert.ok(blue.b > blue.r && blue.b > blue.g, `Expected blue-dominant at 450nm, got ${JSON.stringify(blue)}`);
    assert.ok(green.g > green.r && green.g > green.b, `Expected green-dominant at 532nm, got ${JSON.stringify(green)}`);
    assert.ok(red.r > red.g && red.r > red.b, `Expected red-dominant at 632.8nm, got ${JSON.stringify(red)}`);

    for (const c of [blue, green, red]) {
      assert.match(c.hex, /^#[0-9a-f]{6}$/);
      assert.ok(c.r >= 0 && c.r <= 255);
      assert.ok(c.g >= 0 && c.g <= 255);
      assert.ok(c.b >= 0 && c.b <= 255);
    }

    const cie = cie1931ColorMatch(555);
    assert.ok(cie.x >= 0 && cie.x <= 1);
    assert.ok(cie.y >= 0 && cie.y <= 1);
  });

  it('clamps non-finite and out-of-band inputs safely', () => {
    const uv = computeOpticalFold(120, 40);
    assert.equal(uv.wavelengthNm, 380);
    const ir = computeOpticalFold(1550, 40);
    assert.equal(ir.wavelengthNm, 750);
    const bad = computeOpticalFold(Number.NaN, Number.POSITIVE_INFINITY);
    assert.equal(bad.wavelengthNm, 550);
    assert.equal(bad.octaveFoldFactor, 40);
  });
});
