/**
 * 2D Chladni square-plate eigenmode physics, grain relaxation dynamics,
 * and Marching Squares zero-contour vector SVG exporter.
 *
 * Physical note:
 * For a square plate with completely free edges, the exact biharmonic
 * Kirchhoff-Love eigenvalue problem couples bending modes through Poisson's
 * ratio. The classic nodal superposition used here:
 *
 *   Z(x, y) = cos(n*pi*x)*cos(m*pi*y) + s*cos(m*pi*x)*cos(n*pi*y),  s in {-1, +1}
 *
 * is the standard degenerate-mode cosine approximation that reproduces iconic
 * Chladni nodal geometries cleanly and deterministically.
 */

export type ChladniSign = 1 | -1;

export type PlateMaterialId = 'brass' | 'aluminum' | 'steel' | 'acrylic';

export interface PlateMaterial {
  readonly id: PlateMaterialId;
  readonly label: string;
  /** Young's modulus E (Pa) */
  readonly youngsModulusPa: number;
  /** Mass density rho (kg/m^3) */
  readonly densityKgM3: number;
  /** Poisson's ratio nu (dimensionless) */
  readonly poissonRatio: number;
  /** Typical thickness h (m) */
  readonly thicknessM: number;
  /** Typical square side length L (m) */
  readonly sideLengthM: number;
}

export const PLATE_MATERIALS: Record<PlateMaterialId, PlateMaterial> = {
  brass: {
    id: 'brass',
    label: 'Brass (260 Alloy)',
    youngsModulusPa: 105e9,
    densityKgM3: 8530,
    poissonRatio: 0.34,
    thicknessM: 0.0016,
    sideLengthM: 0.3,
  },
  aluminum: {
    id: 'aluminum',
    label: 'Aluminum (6061)',
    youngsModulusPa: 69e9,
    densityKgM3: 2700,
    poissonRatio: 0.33,
    thicknessM: 0.002,
    sideLengthM: 0.3,
  },
  steel: {
    id: 'steel',
    label: 'Spring Steel',
    youngsModulusPa: 200e9,
    densityKgM3: 7850,
    poissonRatio: 0.3,
    thicknessM: 0.0012,
    sideLengthM: 0.3,
  },
  acrylic: {
    id: 'acrylic',
    label: 'Cast Acrylic (PMMA)',
    youngsModulusPa: 3.1e9,
    densityKgM3: 1180,
    poissonRatio: 0.37,
    thicknessM: 0.003,
    sideLengthM: 0.25,
  },
};

export interface ChladniParams {
  n: number;
  m: number;
  sign: ChladniSign;
  material: PlateMaterialId;
}

export interface ChladniPreset {
  readonly label: string;
  readonly n: number;
  readonly m: number;
  readonly sign: ChladniSign;
  readonly description: string;
}

export const CHLADNI_PRESETS: readonly ChladniPreset[] = [
  { label: 'Diagonal Cross', n: 1, m: 2, sign: -1, description: 'Fundamental antisymmetric mode with main diagonal node' },
  { label: 'Four-Petal Star', n: 1, m: 3, sign: 1, description: 'Classic symmetric cross-and-diamond nodal geometry' },
  { label: 'Butterfly Knot', n: 2, m: 3, sign: -1, description: 'Paired hyperbolic arcs bisected by diagonal zero line' },
  { label: 'Lattice Rose', n: 2, m: 5, sign: 1, description: 'Multi-ring standing wave with corner symmetry' },
  { label: 'Acoustic Web', n: 3, m: 5, sign: -1, description: 'High-order antisymmetric interference weave' },
  { label: 'Cathedral Tile', n: 4, m: 7, sign: 1, description: 'Complex concentric square-plate nodal mesh' },
  { label: 'Harmonic Quilt', n: 5, m: 6, sign: -1, description: 'Dense coupled eigenmode suitable for laser etching' },
];

export interface LineSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface GrainState {
  x: Float32Array;
  y: Float32Array;
  count: number;
  seed: number;
}

export function clampMode(val: number): number {
  if (!Number.isFinite(val)) return 1;
  return Math.max(1, Math.min(12, Math.round(val)));
}

/** True when n === m and sign === -1, causing Z(x, y) === 0 identically everywhere. */
export function isDegenerateZeroMode(n: number, m: number, sign: ChladniSign): boolean {
  return clampMode(n) === clampMode(m) && sign === -1;
}

/** Evaluate normalized Chladni displacement Z(x, y) in [-2, 2] for x, y in [0, 1]. */
export function chladniDisplacement(
  x: number,
  y: number,
  n: number,
  m: number,
  sign: ChladniSign,
): number {
  const nPiX = n * Math.PI * x;
  const mPiY = m * Math.PI * y;
  const mPiX = m * Math.PI * x;
  const nPiY = n * Math.PI * y;
  return Math.cos(nPiX) * Math.cos(mPiY) + sign * Math.cos(mPiX) * Math.cos(nPiY);
}

/** Analytic partial derivatives (dZ/dx, dZ/dy) for grain migration along -grad(Z^2). */
export function chladniGradient(
  x: number,
  y: number,
  n: number,
  m: number,
  sign: ChladniSign,
): { dx: number; dy: number } {
  const nPi = n * Math.PI;
  const mPi = m * Math.PI;
  const cnx = Math.cos(nPi * x);
  const snx = Math.sin(nPi * x);
  const cmy = Math.cos(mPi * y);
  const smy = Math.sin(mPi * y);
  const cmx = Math.cos(mPi * x);
  const smx = Math.sin(mPi * x);
  const cny = Math.cos(nPi * y);
  const sny = Math.sin(nPi * y);

  const dx = -nPi * snx * cmy - sign * mPi * smx * cny;
  const dy = -mPi * cnx * smy - sign * nPi * cmx * sny;
  return { dx, dy };
}

/**
 * Approximate resonant eigenfrequency (Hz) for a square Kirchhoff-Love plate
 * under free-edge cosine scaling:
 *   f(n, m) ~ (pi / (2 L^2)) * sqrt(D / (rho * h)) * (n^2 + m^2)
 * where flexural rigidity D = E * h^3 / (12 * (1 - nu^2)).
 */
export function estimatePlateFrequencyHz(
  n: number,
  m: number,
  materialId: PlateMaterialId,
  sideLengthOverrideM?: number,
): number {
  const mat = PLATE_MATERIALS[materialId];
  const cn = clampMode(n);
  const cm = clampMode(m);
  const L =
    sideLengthOverrideM && Number.isFinite(sideLengthOverrideM) && sideLengthOverrideM > 0.05
      ? Math.min(2.0, sideLengthOverrideM)
      : mat.sideLengthM;
  const D = (mat.youngsModulusPa * mat.thicknessM ** 3) / (12 * (1 - mat.poissonRatio ** 2));
  const massPerArea = mat.densityKgM3 * mat.thicknessM;
  const baseCoeff = (Math.PI / (2 * L * L)) * Math.sqrt(D / massPerArea);
  return baseCoeff * (cn * cn + cm * cm);
}

/**
 * Deterministic Mulberry32 PRNG for reproducible grain layouts and tests.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Allocate and randomly scatter Chladni sand grains on [0, 1]^2. */
export function createGrainField(count: number, seed = 42): GrainState {
  const safeCount = Math.max(1, Math.min(12000, Math.round(count)));
  const x = new Float32Array(safeCount);
  const y = new Float32Array(safeCount);
  const rng = createSeededRng(seed);
  for (let i = 0; i < safeCount; i++) {
    x[i] = 0.02 + rng() * 0.96;
    y[i] = 0.02 + rng() * 0.96;
  }
  return { x, y, count: safeCount, seed };
}

/**
 * Advance Chladni sand grains one vibration relaxation step.
 * Grains migrate down the nodal energy potential Z^2 toward Z = 0 lines,
 * with vibration agitation scaled by local amplitude |Z|.
 */
export function stepGrainField(
  grains: GrainState,
  n: number,
  m: number,
  sign: ChladniSign,
  rng: () => number,
  stepGain = 0.008,
  jitterGain = 0.012,
): { meanAbsZ: number } {
  const cn = clampMode(n);
  const cm = clampMode(m);
  if (isDegenerateZeroMode(cn, cm, sign)) {
    return { meanAbsZ: 0 };
  }

  let absSum = 0;
  const gradScale = 1 / Math.max(1, cn + cm);
  for (let i = 0; i < grains.count; i++) {
    const px = grains.x[i] ?? 0.5;
    const py = grains.y[i] ?? 0.5;
    const z = chladniDisplacement(px, py, cn, cm, sign);
    const absZ = Math.abs(z);
    absSum += absZ;

    const { dx, dy } = chladniGradient(px, py, cn, cm, sign);
    // Normalized negative gradient of Z^2 = -2 * Z * grad(Z)
    const dirX = -z * dx * gradScale;
    const dirY = -z * dy * gradScale;
    const dirLen = Math.hypot(dirX, dirY);

    let nx = px;
    let ny = py;
    if (dirLen > 1e-6) {
      const move = Math.min(stepGain * (0.4 + absZ), stepGain * 1.8);
      nx += (dirX / dirLen) * move;
      ny += (dirY / dirLen) * move;
    }

    // Vibration bounce: grains on antinodes kick vigorously; nodal grains settle.
    const shake = jitterGain * (0.04 + absZ * absZ);
    nx += (rng() - 0.5) * shake;
    ny += (rng() - 0.5) * shake;

    // Reflect gently inside plate bounds.
    if (nx < 0.01) nx = 0.02 - nx;
    if (nx > 0.99) nx = 1.98 - nx;
    if (ny < 0.01) ny = 0.02 - ny;
    if (ny > 0.99) ny = 1.98 - ny;

    grains.x[i] = Math.max(0.005, Math.min(0.995, nx));
    grains.y[i] = Math.max(0.005, Math.min(0.995, ny));
  }

  return { meanAbsZ: absSum / grains.count };
}

function interpolateZero(p1: number, p2: number, v1: number, v2: number): number {
  const denom = v2 - v1;
  if (Math.abs(denom) < 1e-12) return (p1 + p2) * 0.5;
  const t = Math.max(0, Math.min(1, -v1 / denom));
  return p1 + t * (p2 - p1);
}

/**
 * Extract Z(x, y) = 0 nodal contour segments in normalized [0, 1]^2 coordinates
 * using Marching Squares with center-value saddle disambiguation.
 */
export function extractNodalSegments(
  n: number,
  m: number,
  sign: ChladniSign,
  resolution = 80,
): LineSegment[] {
  const cn = clampMode(n);
  const cm = clampMode(m);
  if (isDegenerateZeroMode(cn, cm, sign)) {
    return [];
  }

  const res = Math.max(12, Math.min(200, Math.round(resolution)));
  const stride = res + 1;
  const field = new Float32Array(stride * stride);

  for (let iy = 0; iy <= res; iy++) {
    const y = iy / res;
    for (let ix = 0; ix <= res; ix++) {
      const x = ix / res;
      // Tiny tie-breaker nudges exact-zero vertices slightly off ambiguity without shifting contours.
      const v = chladniDisplacement(x, y, cn, cm, sign);
      field[iy * stride + ix] = v === 0 ? 1e-9 : v;
    }
  }

  const segments: LineSegment[] = [];
  const inv = 1 / res;

  for (let iy = 0; iy < res; iy++) {
    const y0 = iy * inv;
    const y1 = (iy + 1) * inv;
    for (let ix = 0; ix < res; ix++) {
      const x0 = ix * inv;
      const x1 = (ix + 1) * inv;

      const v00 = field[iy * stride + ix] ?? 0; // bottom-left
      const v10 = field[iy * stride + ix + 1] ?? 0; // bottom-right
      const v11 = field[(iy + 1) * stride + ix + 1] ?? 0; // top-right
      const v01 = field[(iy + 1) * stride + ix] ?? 0; // top-left

      const code =
        (v00 > 0 ? 1 : 0) |
        (v10 > 0 ? 2 : 0) |
        (v11 > 0 ? 4 : 0) |
        (v01 > 0 ? 8 : 0);

      if (code === 0 || code === 15) continue;

      // Edge midpoint zero crossings: bottom(0), right(1), top(2), left(3)
      const ex0 = interpolateZero(x0, x1, v00, v10);
      const ey0 = y0;
      const ex1 = x1;
      const ey1 = interpolateZero(y0, y1, v10, v11);
      const ex2 = interpolateZero(x0, x1, v01, v11);
      const ey2 = y1;
      const ex3 = x0;
      const ey3 = interpolateZero(y0, y1, v00, v01);

      const push = (a: number, b: number) => {
        const pts: [number, number][] = [
          [ex0, ey0],
          [ex1, ey1],
          [ex2, ey2],
          [ex3, ey3],
        ];
        const pa = pts[a];
        const pb = pts[b];
        if (!pa || !pb) return;
        segments.push({ x1: pa[0], y1: pa[1], x2: pb[0], y2: pb[1] });
      };

      switch (code) {
        case 1:
        case 14:
          push(0, 3);
          break;
        case 2:
        case 13:
          push(0, 1);
          break;
        case 3:
        case 12:
          push(1, 3);
          break;
        case 4:
        case 11:
          push(1, 2);
          break;
        case 5: {
          const center = chladniDisplacement((x0 + x1) * 0.5, (y0 + y1) * 0.5, cn, cm, sign);
          if (center > 0) {
            push(0, 1);
            push(2, 3);
          } else {
            push(0, 3);
            push(1, 2);
          }
          break;
        }
        case 6:
        case 9:
          push(0, 2);
          break;
        case 7:
        case 8:
          push(2, 3);
          break;
        case 10: {
          const center = chladniDisplacement((x0 + x1) * 0.5, (y0 + y1) * 0.5, cn, cm, sign);
          if (center > 0) {
            push(0, 3);
            push(1, 2);
          } else {
            push(0, 1);
            push(2, 3);
          }
          break;
        }
      }
    }
  }

  return segments;
}

/**
 * Generate a clean, standalone, plotter-/laser-ready vector SVG of Chladni nodal contours.
 */
export function buildChladniSvg(
  params: ChladniParams,
  sizePx = 640,
  resolution = 84,
): string {
  const n = clampMode(params.n);
  const m = clampMode(params.m);
  const sign = params.sign;
  const pad = 44;
  const plot = sizePx - pad * 2;
  const freqHz = estimatePlateFrequencyHz(n, m, params.material);
  const mat = PLATE_MATERIALS[params.material];
  const segments = extractNodalSegments(n, m, sign, resolution);

  const pathCommands = segments
    .map((s) => {
      const x1 = (pad + s.x1 * plot).toFixed(2);
      const y1 = (pad + s.y1 * plot).toFixed(2);
      const x2 = (pad + s.x2 * plot).toFixed(2);
      const y2 = (pad + s.y2 * plot).toFixed(2);
      return `M${x1},${y1}L${x2},${y2}`;
    })
    .join('');

  const signChar = sign === 1 ? '+' : '-';
  const title = `Chladni Eigenmode (${n}, ${m}) ${signChar}`;
  const subtitle = `${mat.label} | est. ${freqHz.toFixed(1)} Hz | ${segments.length} vector segments`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizePx} ${sizePx}" width="${sizePx}" height="${sizePx}" role="img" aria-label="${title}">`,
    `  <title>${title}</title>`,
    `  <desc>Generated by Tri-Wave Architect using Marching Squares zero-contour extraction of cos(${n}*pi*x)cos(${m}*pi*y) ${signChar} cos(${m}*pi*x)cos(${n}*pi*y) = 0.</desc>`,
    `  <rect width="${sizePx}" height="${sizePx}" fill="#050811"/>`,
    `  <rect x="${pad}" y="${pad}" width="${plot}" height="${plot}" fill="#0b1120" stroke="#334155" stroke-width="1.5"/>`,
    pathCommands
      ? `  <path d="${pathCommands}" fill="none" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round"/>`
      : `  <text x="${sizePx / 2}" y="${sizePx / 2}" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="14">Degenerate zero mode (n = m, sign = -)</text>`,
    `  <text x="${pad}" y="26" fill="#e2e8f0" font-family="ui-monospace, monospace" font-size="13" font-weight="600">${title}</text>`,
    `  <text x="${pad}" y="${sizePx - 16}" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="11">${subtitle}</text>`,
    `</svg>`,
  ].join('\n');
}
