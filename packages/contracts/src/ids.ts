// Shared identifiers. See docs/03-module-contracts.md.

/** The 66 books of the Protestant canon, as USFM codes, in canonical order. */
export const BOOK_IDS = [
  'GEN',
  'EXO',
  'LEV',
  'NUM',
  'DEU',
  'JOS',
  'JDG',
  'RUT',
  '1SA',
  '2SA',
  '1KI',
  '2KI',
  '1CH',
  '2CH',
  'EZR',
  'NEH',
  'EST',
  'JOB',
  'PSA',
  'PRO',
  'ECC',
  'SNG',
  'ISA',
  'JER',
  'LAM',
  'EZK',
  'DAN',
  'HOS',
  'JOL',
  'AMO',
  'OBA',
  'JON',
  'MIC',
  'NAM',
  'HAB',
  'ZEP',
  'HAG',
  'ZEC',
  'MAL',
  'MAT',
  'MRK',
  'LUK',
  'JHN',
  'ACT',
  'ROM',
  '1CO',
  '2CO',
  'GAL',
  'EPH',
  'PHP',
  'COL',
  '1TH',
  '2TH',
  '1TI',
  '2TI',
  'TIT',
  'PHM',
  'HEB',
  'JAS',
  '1PE',
  '2PE',
  '1JN',
  '2JN',
  '3JN',
  'JUD',
  'REV',
] as const;

export type BookId = (typeof BOOK_IDS)[number];

export function isBookId(s: string): s is BookId {
  return (BOOK_IDS as readonly string[]).includes(s);
}

/**
 * One canonical reference scheme (KJV-style versification) for logs, embeddings and dedupe.
 * A translation's own numbering is mapped to it through verse_map (see docs/04-data-model.md).
 */
export interface VerseRef {
  book: BookId;
  chapter: number;
  /** Absent = whole chapter. */
  verse?: number;
  /** Ranges, including across chapters ("John 3:16 to 4:2"). */
  end?: { chapter: number; verse: number };
}

/** One closed language enum. "Akan" covers all three dialects, so it is not used as a code. */
export const LANG_CODES = ['en', 'twi-asante', 'twi-akuapem', 'fante'] as const;
export type LangCode = (typeof LANG_CODES)[number];
export type SongLang = LangCode | 'mixed';
