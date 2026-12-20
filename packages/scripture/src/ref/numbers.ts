// Spoken numbers to values. A run of number words can be read more than one way
// ("twenty three" is 23 or 20 then 3; "one fifty six" is 150 then 6), so this module lists the
// readings with a cost, and the grammar keeps the cheapest one that names a real verse.
import type { NumPrim } from './tokens.ts';

/** A number primitive, or the "and" inside "one hundred and nineteen". */
export type RunItem = NumPrim | 'and';

export interface Reading {
  values: number[];
  /** 0 for the natural reading; +1 for each compact hundred ("one nineteen") or split "twenty | three". */
  cost: number;
}

const isCls = (x: RunItem | undefined, cls: string): x is NumPrim =>
  x !== undefined && x !== 'and' && x.cls === cls;

/** Reads items[from..to) as exactly one number, or returns null. */
export function readOne(items: readonly RunItem[], from: number, to: number): Reading | null {
  const xs = items.slice(from, to);
  const [a, b, c] = xs;
  const n = xs.length;
  if (n === 0 || a === undefined || a === 'and') return null;
  const one = (v: number, cost = 0): Reading => ({ values: [v], cost });
  // A written number stands alone.
  if (a.cls === 'N') return n === 1 ? one(a.value) : null;
  if (n === 1) return a.cls === 'U' || a.cls === 'T' || a.cls === 'D' ? one(a.value) : null;
  // twenty three
  if (n === 2 && isCls(a, 'D') && isCls(b, 'U')) return one(a.value + b.value);
  // [one] hundred [and] (nineteen | twenty [one] | five)
  const hAt = isCls(a, 'H') ? 0 : isCls(a, 'U') && isCls(b, 'H') ? 1 : -1;
  if (hAt >= 0) {
    const base = hAt === 0 ? 100 : a.value * 100;
    let rest = xs.slice(hAt + 1);
    if (rest[0] === 'and') rest = rest.slice(1);
    if (rest.length === 0) return xs[xs.length - 1] === 'and' ? null : one(base);
    const tail = readOne(rest, 0, rest.length);
    return tail && tail.cost === 0 && (tail.values[0] ?? 100) < 100
      ? one(base + (tail.values[0] ?? 0))
      : null;
  }
  // Compact hundreds, as in "psalm one nineteen", "one twenty one", "one oh five".
  if (isCls(a, 'U')) {
    if (n === 2 && (isCls(b, 'T') || isCls(b, 'D'))) return one(a.value * 100 + b.value, 1);
    if (n === 3 && isCls(b, 'D') && isCls(c, 'U')) return one(a.value * 100 + b.value + c.value, 1);
    if (n === 3 && isCls(b, 'Z') && isCls(c, 'U')) return one(a.value * 100 + c.value, 1);
  }
  return null;
}

/**
 * Every way to read items[from..to) as exactly `k` numbers (k = 1 or 2 in practice).
 * Splitting "twenty | three" costs 1, because "twenty three" is the natural reading.
 */
export function readings(
  items: readonly RunItem[],
  from: number,
  to: number,
  k: number,
): Reading[] {
  if (k === 1) {
    const r = readOne(items, from, to);
    return r ? [r] : [];
  }
  const out: Reading[] = [];
  for (let cut = from + 1; cut < to; cut++) {
    const head = readOne(items, from, cut);
    if (!head) continue;
    const left = items[cut - 1];
    const right = items[cut];
    const split = isCls(left, 'D') && isCls(right, 'U') ? 1 : 0;
    for (const tail of readings(items, cut, to, k - 1)) {
      out.push({ values: [...head.values, ...tail.values], cost: head.cost + tail.cost + split });
    }
  }
  return out;
}
