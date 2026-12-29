/**
 * Balanced ternary logic {-1, 0, +1} (Setun-style Kleene/Lukasiewicz algebra)
 * and Schmitt-trigger hysteresis quantization bridging continuous interference
 * waveforms to discrete trit states (+1 constructive, 0 null, -1 destructive).
 */

export type Trit = -1 | 0 | 1;

export const TRIT_VALUES: readonly Trit[] = [-1, 0, 1];

export interface HalfAdderResult {
  readonly sum: Trit;
  readonly carry: Trit;
}

export function formatTrit(t: Trit): string {
  if (t === 1) return '+';
  if (t === -1) return '-';
  return '0';
}

export function describeTrit(t: Trit): string {
  if (t === 1) return '+1 (Constructive)';
  if (t === -1) return '-1 (Destructive)';
  return '0 (Null Band)';
}

/**
 * Hysteresis (Schmitt-trigger) ternary quantizer mapping a normalized signal
 * sample in [-1, 1] into {-1, 0, +1} without boundary chatter.
 */
export function quantizeSchmittTrit(
  sample: number,
  prev: Trit,
  threshold = 0.35,
  hysteresis = 0.08,
): Trit {
  const safeVal = Number.isFinite(sample) ? sample : 0;
  const th = Math.max(0.05, Math.min(0.9, threshold));
  const hyst = Math.max(0, Math.min(th * 0.8, hysteresis));
  const lowExit = th - hyst;

  if (prev === 1) {
    if (safeVal < -th) return -1;
    if (safeVal < lowExit) return 0;
    return 1;
  }
  if (prev === -1) {
    if (safeVal > th) return 1;
    if (safeVal > -lowExit) return 0;
    return -1;
  }
  if (safeVal >= th) return 1;
  if (safeVal <= -th) return -1;
  return 0;
}

/** Negation / phase inversion: NOT(a) = -a */
export function tNot(a: Trit): Trit {
  return (a === 0 ? 0 : -a) as Trit;
}

/** Kleene / Lukasiewicz conjunction: AND(a, b) = min(a, b) */
export function tAnd(a: Trit, b: Trit): Trit {
  return Math.min(a, b) as Trit;
}

/** Kleene / Lukasiewicz disjunction: OR(a, b) = max(a, b) */
export function tOr(a: Trit, b: Trit): Trit {
  return Math.max(a, b) as Trit;
}

/** Balanced ternary multiplication (phase product): MUL(a, b) = a * b */
export function tMul(a: Trit, b: Trit): Trit {
  return (a * b === 0 ? 0 : a * b) as Trit;
}

/** Consensus gate: returns shared value when a === b, else 0 (unknown/null). */
export function tCons(a: Trit, b: Trit): Trit {
  return a === b ? a : 0;
}

/** Balanced ternary 1-trit half adder satisfying 3 * carry + sum === a + b. */
export function tHalfAdder(a: Trit, b: Trit): HalfAdderResult {
  const total = a + b;
  if (total === 2) return { sum: -1, carry: 1 };
  if (total === -2) return { sum: 1, carry: -1 };
  return { sum: total as Trit, carry: 0 };
}

/** Convert integer to balanced ternary trit array (most-significant trit first). */
export function intToBalancedTernary(value: number): Trit[] {
  if (!Number.isInteger(value)) {
    throw new RangeError(`Expected integer for balanced ternary conversion, got ${value}`);
  }
  if (value === 0) return [0];
  let n = value;
  const trits: Trit[] = [];
  while (n !== 0) {
    let rem = ((n % 3) + 3) % 3;
    if (rem === 2) {
      rem = -1;
      n = Math.floor((n + 1) / 3);
    } else {
      n = Math.floor((n - rem) / 3);
    }
    trits.push(rem as Trit);
  }
  trits.reverse();
  return trits;
}

/** Convert balanced ternary trit array (MSB first) back to integer. */
export function balancedTernaryToInt(trits: readonly Trit[]): number {
  let acc = 0;
  for (const t of trits) {
    acc = acc * 3 + t;
  }
  return acc;
}
