import { BOOK_IDS } from '@sanctuary-cast/contracts';
import { describe, expect, it } from 'vitest';
import { BOOKS, BOOK_ALIASES, KJV_VERSES, SCHEMES, TRANSLATION_SCHEMES } from './index.ts';

describe('book table', () => {
  it('has the 66 books in canonical order', () => {
    expect(BOOKS.map((b) => b.id)).toEqual([...BOOK_IDS]);
  });

  it('has the KJV totals: 1,189 chapters and 31,102 verses', () => {
    const chapters = Object.values(KJV_VERSES).flat();
    expect(chapters.length).toBe(1189);
    expect(chapters.reduce((a, b) => a + b, 0)).toBe(31102);
    expect(KJV_VERSES.PSA[118]).toBe(176);
    expect(KJV_VERSES['3JN']).toEqual([14]);
  });
});

describe('book aliases', () => {
  it('names every book', () => {
    const named = new Set(BOOK_ALIASES.filter((a) => a.kind === 'name').map((a) => a.book));
    expect([...named].sort()).toEqual([...BOOK_IDS].sort());
  });

  it('are lowercase words separated by single spaces', () => {
    for (const a of BOOK_ALIASES) expect(a.alias).toMatch(/^[a-z]+( [a-z]+)*$/);
  });

  it('never give one spoken form to two books', () => {
    const seen = new Map<string, string>();
    for (const a of BOOK_ALIASES) {
      const key = `${a.alias}#${a.ordinal ?? 0}#${a.kind === 'abbrev'}`;
      const other = seen.get(key);
      if (other) expect(other, a.alias).toBe(a.book);
      seen.set(key, a.book);
    }
  });
});

describe('schemes', () => {
  it('maps every shipped translation to a known scheme', () => {
    for (const s of Object.values(TRANSLATION_SCHEMES)) expect(SCHEMES[s]).toBeDefined();
  });
});
