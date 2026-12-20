import { describe, expect, it } from 'vitest';
import { editDistance } from './books.ts';
import { createContextCache } from './context.ts';
import { readings, type RunItem } from './numbers.ts';
import { numberWord, tokenize } from './tokens.ts';

const run = (s: string): RunItem[] =>
  s.split(' ').map((w) => (w === 'and' ? 'and' : (numberWord(w) ?? 'and')));
const read = (s: string, k: number): number[][] =>
  readings(run(s), 0, run(s).length, k).map((r) => r.values);

describe('spoken numbers', () => {
  it('reads one number', () => {
    expect(read('twenty three', 1)).toEqual([[23]]);
    expect(read('one hundred and nineteen', 1)).toEqual([[119]]);
    expect(read('one nineteen', 1)).toEqual([[119]]);
    expect(read('one oh five', 1)).toEqual([[105]]);
    expect(read('one seventy six', 1)).toEqual([[176]]);
    expect(read('seven four', 1)).toEqual([]);
  });

  it('lists the two-number readings, natural ones cheapest', () => {
    const r = readings(run('twenty three'), 0, 2, 2);
    expect(r).toEqual([{ values: [20, 3], cost: 1 }]);
    const best = readings(run('eight twenty eight'), 0, 3, 2).sort((a, b) => a.cost - b.cost)[0];
    expect(best?.values).toEqual([8, 28]);
    expect(read('one fifty six', 2)).toEqual([
      [1, 56],
      [150, 6],
    ]);
  });
});

describe('tokenize', () => {
  it('lowercases, drops filler and splits written references', () => {
    expect(tokenize('Um, Romans 8:28-30. Amen').map((t) => t.t)).toEqual([
      'romans',
      '8',
      ':',
      '28',
      'to',
      '30',
      '|',
      'amen',
    ]);
    expect(tokenize("Daniel's twenty-eight").map((t) => t.t)).toEqual([
      'daniel',
      'twenty',
      'eight',
    ]);
  });

  it('keeps the source word index', () => {
    expect(tokenize('in John 3:16').map((t) => t.word)).toEqual([0, 1, 2, 2, 2]);
  });
});

describe('editDistance', () => {
  it('counts one edit, including a swap of neighbours', () => {
    expect(editDistance('galations', 'galatians')).toBe(1);
    expect(editDistance('jhon', 'john')).toBe(1);
    expect(editDistance('romance', 'romans')).toBe(2);
  });
});

describe('context cache', () => {
  const rom8 = { book: 'ROM', chapter: 8 } as const;
  const jhn3 = { book: 'JHN', chapter: 3 } as const;

  it('expires after 10 minutes', () => {
    const c = createContextCache();
    c.observe({ ref: rom8, locked: false, atMs: 0 });
    expect(c.current(9 * 60_000)).toEqual(rom8);
    expect(c.current(11 * 60_000)).toBeNull();
  });

  it('uses its own proposal until service answers', () => {
    const c = createContextCache();
    c.observe({ ref: rom8, locked: false, atMs: 0 });
    c.propose(jhn3, 1000);
    expect(c.current(1000)).toEqual(jhn3);
    c.observe({ ref: rom8, locked: false, atMs: 2000 });
    expect(c.current(2000)).toEqual(rom8);
  });

  it('ignores proposals while locked, and a locked context does not expire', () => {
    const c = createContextCache();
    c.observe({ ref: rom8, locked: true, atMs: 0 });
    c.propose(jhn3, 1000);
    expect(c.current(60 * 60_000)).toEqual(rom8);
  });
});
