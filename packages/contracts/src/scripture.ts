// Scripture tables shared by scripture/data (which provides them) and scripture/ref (which
// is handed them by its composition root). See docs/04-data-model.md.
import type { BookId, LangCode } from './ids.ts';

export interface BookInfo {
  id: BookId;
  /** English display name, e.g. "1 Corinthians". */
  name: string;
  /** Chapters in the canonical (KJV) scheme. */
  chapters: number;
  /**
   * The bare name is also a common first name or English word ("John", "Mark", "Job"), so a bare
   * "john three" with nothing else around it is weak evidence of a citation.
   */
  ambiguousName?: boolean;
}

/** A row of `book_alias`: one way of naming a book, lowercase words separated by single spaces. */
export interface BookAlias {
  alias: string;
  book: BookId;
  lang: LangCode;
  /**
   * name: the usual name. variant: singular, plural or alternative name ("psalm", "song of songs").
   * misheard: a misspelling or ASR mis-hearing ("phillipians", "romance"); scored like a fuzzy match.
   * abbrev: a written abbreviation ("Rom", "1 Jn"); only trusted before a written "C:V".
   */
  kind: 'name' | 'variant' | 'misheard' | 'abbrev';
  /** For numbered books (1 Corinthians): the alias is the base name and needs this number before it. */
  ordinal?: 1 | 2 | 3;
}

/** A versification scheme: the number of verses in each chapter of each book. */
export interface VersificationScheme {
  id: string;
  verses: Readonly<Partial<Record<BookId, readonly number[]>>>;
}

/** A row of `verse_map`: a verse of a non-canonical scheme and its canonical verse (null = none). */
export interface VerseMapRow {
  scheme: string;
  book: BookId;
  chapter: number;
  verse: number;
  canonical: { book: BookId; chapter: number; verse: number } | null;
}
