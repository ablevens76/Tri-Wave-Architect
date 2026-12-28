import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildChladniSvg,
  chladniDisplacement,
  chladniGradient,
  createGrainField,
  createSeededRng,
  estimatePlateFrequencyHz,
  extractNodalSegments,
  isDegenerateZeroMode,
  stepGrainField,
} from '../src/physics/chladni.ts';

describe('2D Chladni Plate Eigenmodes & Vector SVG', () => {
  it('obeys symmetric (+1) and antisymmetric (-1) diagonal nodal laws', () => {
    const pts = [
      [0.13, 0.41],
      [0.27, 0.82],
      [0.64, 0.19],
    ] as const;

    for (const [x, y] of pts) {
      const zp1 = chladniDisplacement(x, y, 2, 5, 1);
      const zp2 = chladniDisplacement(y, x, 2, 5, 1);
      assert.ok(Math.abs(zp1 - zp2) < 1e-12);

      const zm1 = chladniDisplacement(x, y, 2, 5, -1);
      const zm2 = chladniDisplacement(y, x, 2, 5, -1);
      assert.ok(Math.abs(zm1 + zm2) < 1e-12);

      const diag = chladniDisplacement(x, x, 3, 7, -1);
      assert.ok(Math.abs(diag) < 1e-12);
    }
  });

  it('matches analytic gradient against central finite differences', () => {
    const eps = 1e-6;
    const x = 0.37;
    const y = 0.61;
    const grad = chladniGradient(x, y, 3, 5, -1);
    const fdx =
      (chladniDisplacement(x + eps, y, 3, 5, -1) - chladniDisplacement(x - eps, y, 3, 5, -1)) /
      (2 * eps);
    const fdy =
      (chladniDisplacement(x, y + eps, 3, 5, -1) - chladniDisplacement(x, y - eps, 3, 5, -1)) /
      (2 * eps);

    assert.ok(Math.abs(grad.dx - fdx) < 1e-5);
    assert.ok(Math.abs(grad.dy - fdy) < 1e-5);
  });

  it('detects trivial degenerate zero modes cleanly', () => {
    assert.equal(isDegenerateZeroMode(4, 4, -1), true);
    assert.equal(isDegenerateZeroMode(4, 4, 1), false);
    assert.equal(isDegenerateZeroMode(2, 4, -1), false);

    assert.equal(extractNodalSegments(3, 3, -1, 32).length, 0);
    const svg = buildChladniSvg({ n: 3, m: 3, sign: -1, material: 'brass' }, 400, 32);
    assert.ok(svg.includes('<svg'));
    assert.ok(svg.includes('Degenerate zero mode'));
  });

  it('scales Kirchhoff-Love eigenfrequency strictly with (n^2 + m^2)', () => {
    const f12 = estimatePlateFrequencyHz(1, 2, 'brass');
    const f23 = estimatePlateFrequencyHz(2, 3, 'brass');
    const f35 = estimatePlateFrequencyHz(3, 5, 'brass');

    const k1 = f12 / (1 + 4);
    const k2 = f23 / (4 + 9);
    const k3 = f35 / (9 + 25);

    assert.ok(Math.abs(k1 - k2) < 1e-9);
    assert.ok(Math.abs(k2 - k3) < 1e-9);
    assert.ok(f12 > 10 && f12 < 5000);
  });

  it('relaxes sand grains toward Z = 0 nodal lines deterministically', () => {
    const grains = createGrainField(500, 99);
    const rng = createSeededRng(123);
    const initial = stepGrainField(grains, 2, 3, -1, rng, 0, 0).meanAbsZ;

    for (let step = 0; step < 90; step++) {
      stepGrainField(grains, 2, 3, -1, rng, 0.01, 0.004);
    }

    const final = stepGrainField(grains, 2, 3, -1, rng, 0, 0).meanAbsZ;
    assert.ok(final < initial * 0.45, `Expected grains to settle near nodes: initial=${initial}, final=${final}`);
  });

  it('extracts bounded nodal segments and generates valid standalone SVG', () => {
    const segments = extractNodalSegments(2, 3, -1, 48);
    assert.ok(segments.length > 80);
    for (const seg of segments) {
      assert.ok(seg.x1 >= 0 && seg.x1 <= 1 && seg.y1 >= 0 && seg.y1 <= 1);
      assert.ok(seg.x2 >= 0 && seg.x2 <= 1 && seg.y2 >= 0 && seg.y2 <= 1);
    }

    const svg = buildChladniSvg({ n: 2, m: 3, sign: -1, material: 'aluminum' }, 512, 48);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes('<path d="M'));
    assert.ok(svg.endsWith('</svg>'));
  });
});
