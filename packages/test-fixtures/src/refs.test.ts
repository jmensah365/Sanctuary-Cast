import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv.ts';
import type { VerseRef } from '@sanctuary-cast/contracts';
import { formatRef, parseRef, refProblem } from './refs.ts';

function mustParse(s: string): VerseRef {
  const r = parseRef(s);
  if (!r) throw new Error(`bad ref ${s}`);
  return r;
}

describe('fixture reference notation', () => {
  it.each([
    ['JHN 3:16', { book: 'JHN', chapter: 3, verse: 16 }],
    ['PSA 23', { book: 'PSA', chapter: 23 }],
    ['1CO 13:4-7', { book: '1CO', chapter: 13, verse: 4, end: { chapter: 13, verse: 7 } }],
    ['JHN 3:16-4:2', { book: 'JHN', chapter: 3, verse: 16, end: { chapter: 4, verse: 2 } }],
  ])('parses and re-formats %s', (s, ref) => {
    expect(parseRef(s)).toEqual(ref);
    expect(formatRef(mustParse(s))).toBe(s);
  });

  it.each(['John 3:16', 'XYZ 1:1', 'JHN', 'JHN 3:', 'JHN 3:16-'])('rejects %s', (s) => {
    expect(parseRef(s)).toBeNull();
  });

  it('flags impossible references', () => {
    const counts = { JHN: 21 };
    expect(refProblem(mustParse('JHN 22:1'), counts)).toMatch(/no chapter 22/);
    expect(refProblem(mustParse('JHN 3:18-16'), counts)).toMatch(/end after/);
    expect(refProblem(mustParse('JHN 3:16-18'), counts)).toBeNull();
  });
});

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, commas and CRLF', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n\r\n')).toEqual([{ a: 'x, y', b: 'say "hi"' }]);
  });
});
