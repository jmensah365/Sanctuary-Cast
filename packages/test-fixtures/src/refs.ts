import { isBookId, type VerseRef } from '@sanctuary-cast/contracts';

const REF = /^([1-3]?[A-Z]{2,3}) (\d+)(?::(\d+)(?:-(?:(\d+):)?(\d+))?)?$/;

/**
 * Parses the fixture reference format: `BOOK C`, `BOOK C:V`, `BOOK C:V-V2` or `BOOK C:V-C2:V2`,
 * with USFM book codes (for example `JHN 3:16-4:2`). Returns null when malformed.
 * This is only the fixture notation; the spoken-reference parser is scripture/ref (step 2).
 */
export function parseRef(s: string): VerseRef | null {
  const m = REF.exec(s.trim());
  if (!m) return null;
  const [, book, ch, vs, endCh, endVs] = m;
  if (!book || !isBookId(book) || !ch) return null;
  const ref: VerseRef = { book, chapter: Number(ch) };
  if (vs) ref.verse = Number(vs);
  if (endVs) ref.end = { chapter: endCh ? Number(endCh) : ref.chapter, verse: Number(endVs) };
  return ref;
}

export function formatRef(r: VerseRef): string {
  let s = `${r.book} ${r.chapter}`;
  if (r.verse !== undefined) s += `:${r.verse}`;
  if (r.end)
    s += r.end.chapter === r.chapter ? `-${r.end.verse}` : `-${r.end.chapter}:${r.end.verse}`;
  return s;
}

/** Checks numbers are positive, ranges run forward, and chapters exist when counts are given. */
export function refProblem(r: VerseRef, chapterCounts?: Record<string, number>): string | null {
  const max = chapterCounts?.[r.book];
  if (r.chapter < 1 || (max !== undefined && r.chapter > max)) {
    return `${r.book} has no chapter ${r.chapter}`;
  }
  if (r.verse !== undefined && r.verse < 1) return 'verse must be 1 or more';
  if (r.end) {
    if (r.verse === undefined) return 'a range needs a start verse';
    if (max !== undefined && r.end.chapter > max)
      return `${r.book} has no chapter ${r.end.chapter}`;
    const forward =
      r.end.chapter > r.chapter || (r.end.chapter === r.chapter && r.end.verse > r.verse);
    if (!forward) return 'range must end after it starts';
  }
  return null;
}
