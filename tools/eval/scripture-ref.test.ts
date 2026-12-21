// Rule-by-rule tests for the reference parser, with the real tables.
import type { VerseRef } from '@sanctuary-cast/contracts';
import { BOOKS, BOOK_ALIASES, KJV_SCHEME } from '@sanctuary-cast/scripture/data';
import { createRefParser } from '@sanctuary-cast/scripture/ref';
import { formatRef, parseRef } from '@sanctuary-cast/test-fixtures';
import { describe, expect, it } from 'vitest';
import { parser } from './ref-eval.ts';

const refs = (text: string, context?: string): string[] =>
  parser
    .parse(text, context ? { context: parseRef(context) as VerseRef } : {})
    .map((h) => formatRef(h.ref));
const first = (text: string, context?: string) =>
  parser.parse(text, context ? { context: parseRef(context) as VerseRef } : {})[0];

describe('book names', () => {
  it.each([
    ['john three sixteen', 'JHN 3:16'],
    ['first john one nine', '1JN 1:9'],
    ['1st john four nineteen', '1JN 4:19'],
    ['I John 4:19', '1JN 4:19'],
    ['the second book of kings chapter two verse nine', '2KI 2:9'],
    ['saint john chapter one verse one', 'JHN 1:1'],
    ['St. John 14, verse 12.', 'JHN 14:12'],
    ['the acts of the apostles two thirty eight', 'ACT 2:38'],
    ['song of songs two four', 'SNG 2:4'],
    ['galations five twenty two', 'GAL 5:22'],
    ['duteronomy six five', 'DEU 6:5'],
  ])('%s -> %s', (text, want) => expect(refs(text)).toEqual([want]));

  it('trusts abbreviations only before a written C:V', () => {
    expect(refs('Jon 2:9')).toEqual(['JON 2:9']);
    expect(refs('jon three sixteen')).toEqual(['JHN 3:16']);
    expect(refs('It is 5.30.')).toEqual([]);
    expect(refs('ex two')).toEqual([]);
  });

  it('scores fuzzy and misheard book names lower', () => {
    expect(first('romans eight twenty eight')?.confidence).toBe(0.95);
    expect(first('romance eight twenty eight')?.confidence).toBeLessThanOrEqual(0.7);
    expect(first('isiah forty thirty one')?.confidence).toBeLessThanOrEqual(0.7);
  });
});

describe('punctuation between the book and its numbers', () => {
  it.each(['John. 3:16', 'John! 3:16', 'John: 3:16', 'John, 3:16', 'Rom. 8:28'])('%s', (text) =>
    expect(refs(text).map((r) => r.split(':')[0])).toEqual([
      text.startsWith('Rom') ? 'ROM 8' : 'JHN 3',
    ]),
  );

  it('does not join a book to numbers in the next sentence', () => {
    expect(refs('we will read from Romans. 5 people came forward')).toEqual([]);
  });
});

describe('verse_map', () => {
  // A scheme where Psalm 51's two-verse title is numbered: local 51:1-2 have no canonical verse,
  // and local 51:3 is canonical 51:1.
  const scheme = {
    id: 'hebrew',
    verses: {
      ...KJV_SCHEME.verses,
      PSA: [...(KJV_SCHEME.verses.PSA ?? [])].map((n, i) => (i === 50 ? 21 : n)),
    },
  };
  const p = createRefParser({
    books: BOOKS,
    aliases: BOOK_ALIASES,
    scheme,
    verseMap: [
      { scheme: 'hebrew', book: 'PSA', chapter: 51, verse: 1, canonical: null },
      { scheme: 'hebrew', book: 'PSA', chapter: 51, verse: 2, canonical: null },
      {
        scheme: 'hebrew',
        book: 'PSA',
        chapter: 51,
        verse: 3,
        canonical: { book: 'PSA', chapter: 51, verse: 1 },
      },
      {
        scheme: 'hebrew',
        book: 'PSA',
        chapter: 51,
        verse: 21,
        canonical: { book: 'PSA', chapter: 51, verse: 19 },
      },
    ],
  });
  const one = (text: string) => p.parse(text).map((h) => [formatRef(h.local), formatRef(h.ref)]);

  it('maps local verses to canonical ones', () => {
    expect(one('psalm fifty one three')).toEqual([['PSA 51:3', 'PSA 51:1']]);
    expect(one('psalm fifty one three to twenty one')).toEqual([['PSA 51:3-21', 'PSA 51:1-19']]);
  });

  it('rejects a verse whose verse_map row says it has no canonical verse', () => {
    expect(one('psalm fifty one one')).toEqual([]);
    expect(one('psalm fifty one two to five')).toEqual([]);
  });

  it('keeps verses with no row as they are', () => {
    expect(one('psalm twenty three one')).toEqual([['PSA 23:1', 'PSA 23:1']]);
  });
});

describe('numbers', () => {
  it.each([
    ['psalm twenty three', 'PSA 23'],
    ['psalm one hundred and nineteen verse one hundred and five', 'PSA 119:105'],
    ['psalm one nineteen one oh five', 'PSA 119:105'],
    ['psalm one fifty six', 'PSA 150:6'],
    ['psalms one twenty one one', 'PSA 121:1'],
    ['genesis fifty twenty', 'GEN 50:20'],
    ['the twenty third psalm', 'PSA 23'],
    ['the hundred and nineteenth psalm', 'PSA 119'],
    ['the fifty third chapter of isaiah', 'ISA 53'],
    ['Colossians 1.18', 'COL 1:18'],
    ['Isaiah 7, 14', 'ISA 7:14'],
  ])('%s -> %s', (text, want) => expect(refs(text)).toEqual([want]));

  it('picks the reading that names a real verse', () => {
    // PSA 1 has 6 verses, so "one fifty six" cannot be 1:56.
    expect(refs('psalm one fifty six')).toEqual(['PSA 150:6']);
    // JUD has one chapter, so "jude one twenty four" is 1:24, not verse 124.
    expect(refs('jude one twenty four')).toEqual(['JUD 1:24']);
  });

  it('rejects references that do not exist', () => {
    expect(refs('john twenty two one')).toEqual([]);
    expect(refs('jude chapter two')).toEqual([]);
    expect(refs('1 Timothy 2.50')).toEqual([]);
  });
});

describe('ranges', () => {
  it.each([
    ['john three sixteen to eighteen', 'JHN 3:16-18'],
    ['Psalms 46:1-3', 'PSA 46:1-3'],
    ['john chapter three from verse sixteen to verse eighteen', 'JHN 3:16-18'],
    ['john three sixteen to four two', 'JHN 3:16-4:2'],
    ['matthew chapter five verse one through chapter seven verse twenty nine', 'MAT 5:1-7:29'],
    ['proverbs three five and six', 'PRO 3:5-6'],
    ['galatians five twenty two to twenty three', 'GAL 5:22-23'],
  ])('%s -> %s', (text, want) => expect(refs(text)).toEqual([want]));

  it('reads "and" between verses that are not next to each other as two verses', () => {
    expect(refs('romans eight twenty eight and thirty one')).toEqual(['ROM 8:28', 'ROM 8:31']);
  });
});

describe('several references in one segment', () => {
  it('stops a number run where a numbered book begins', () => {
    expect(refs('john three sixteen one john four eight')).toEqual(['JHN 3:16', '1JN 4:8']);
    expect(refs('Romans 8:28 2 Corinthians 5:17')).toEqual(['ROM 8:28', '2CO 5:17']);
  });
});

describe('single-chapter books', () => {
  it.each([
    ['jude three', 'JUD 1:3'],
    ['jude verse twenty four', 'JUD 1:24'],
    ['third john two', '3JN 1:2'],
    ['jude verses twenty four and twenty five', 'JUD 1:24-25'],
  ])('%s -> %s', (text, want) => expect(refs(text)).toEqual([want]));
});

describe('context', () => {
  it.each([
    ['verse twenty nine', 'ROM 8:28', 'ROM 8:29'],
    ['verses five to seven', 'PHP 4', 'PHP 4:5-7'],
    ['chapter six verse thirty three', 'MAT 5:14', 'MAT 6:33'],
    ['the next verse', 'JHN 3:16', 'JHN 3:17'],
    ['the next verse', 'JHN 3:16-18', 'JHN 3:19'],
  ])('"%s" in %s -> %s', (text, ctx, want) => {
    expect(refs(text, ctx)).toEqual([want]);
    expect(first(text, ctx)?.fromContext).toBe(true);
  });

  it('needs a context for "verse N"', () => {
    expect(refs('verse twenty nine')).toEqual([]);
    expect(refs('the next verse')).toEqual([]);
  });

  it('uses an earlier reference in the same text as the context', () => {
    expect(refs('john fourteen verse thirteen and the counterpart is in verse fourteen')).toEqual([
      'JHN 14:13',
      'JHN 14:14',
    ]);
  });
});

describe('the trailing-edge hold', () => {
  it('holds a reference that only number or range words follow', () => {
    expect(first('romans eight twenty')?.held).toBe(true);
    expect(first('matthew five one to')?.held).toBe(true);
    expect(first('romans eight twenty eight and we know')?.held).toBe(false);
  });
});

describe('words that look like citations', () => {
  it.each([
    'john will lead us in three songs this morning',
    'mark your calendars for the twenty first',
    'the job fair is on the twelfth in the main hall',
    'we have twenty three new members joining us this month',
    'hymn number three hundred and twelve',
  ])('finds nothing in "%s"', (text) => expect(refs(text)).toEqual([]));

  it('keeps a person-like "john three is here" below the card threshold', () => {
    expect(first('john three is here to lead worship')?.confidence).toBeLessThan(0.5);
  });
});

describe('word positions', () => {
  it('reports the source words of the reference, for word timings', () => {
    const h = first('as paul says in romans eight twenty eight we know');
    expect([h?.wordStart, h?.wordEnd]).toEqual([4, 7]);
  });
});
