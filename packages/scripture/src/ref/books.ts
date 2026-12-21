// Book matching: longest match against book_alias, numbered books with any form of their number,
// and a Damerau-Levenshtein-1 fuzzy match for names of 5+ letters ("galations", "isiah").
import type { BookAlias, BookId } from '@sanctuary-cast/contracts';
import type { Token } from './tokens.ts';

export interface BookMatch {
  book: BookId;
  /** Token range [start, end) of the book name, including its number and "the first book of". */
  start: number;
  end: number;
  /** misheard alias or fuzzy match: scored lower. */
  fuzzy: boolean;
  /** A numbered book named without its number ("corinthians 13"): number 1 assumed, scored low. */
  noPrefix: boolean;
}

interface Entry {
  words: string[];
  book: BookId;
  kind: BookAlias['kind'];
  ordinal: 0 | 1 | 2 | 3;
}

const ORDINAL_PREFIX: Record<string, 1 | 2 | 3> = {
  first: 1,
  '1st': 1,
  one: 1,
  '1': 1,
  i: 1,
  second: 2,
  '2nd': 2,
  two: 2,
  '2': 2,
  ii: 2,
  third: 3,
  '3rd': 3,
  three: 3,
  '3': 3,
  iii: 3,
};

/** Words that may sit between the number and the name: "the first book of corinthians". */
const BOOK_OF = [
  ['book', 'of'],
  ['letter', 'of'],
  ['epistle', 'of'],
  ['letter', 'to', 'the'],
  ['epistle', 'to', 'the'],
  ['letter', 'to'],
  ['epistle', 'to'],
];

/** Common words one edit away from a book name; never fuzzy-matched. */
const NOT_FUZZY = new Set(['number', 'judge', 'notes', 'times', 'hosts', 'titles', 'marked']);

/** Optimal string alignment distance, capped: returns max + 1 once it is exceeded. */
export function editDistance(a: string, b: string, max = 1): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    const row: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        row.push(j);
        continue;
      }
      const up = rows[i - 1] ?? [];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min((up[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (up[j - 1] ?? 0) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, (rows[i - 2]?.[j - 2] ?? 0) + 1);
      }
      row.push(v);
    }
    rows.push(row);
  }
  return rows[a.length]?.[b.length] ?? max + 1;
}

export interface BookMatcher {
  match(tokens: readonly Token[], i: number): BookMatch | null;
}

export function createBookMatcher(aliases: readonly BookAlias[]): BookMatcher {
  const byFirst = new Map<string, Entry[]>();
  const fuzzyPool: Entry[] = [];
  for (const a of aliases) {
    const e: Entry = {
      words: a.alias.split(' '),
      book: a.book,
      kind: a.kind,
      ordinal: a.ordinal ?? 0,
    };
    const first = e.words[0] ?? '';
    const list = byFirst.get(first) ?? [];
    list.push(e);
    byFirst.set(first, list);
    if (e.words.length === 1 && first.length >= 5 && (a.kind === 'name' || a.kind === 'variant')) {
      fuzzyPool.push(e);
    }
  }
  for (const list of byFirst.values()) list.sort((x, y) => y.words.length - x.words.length);

  /** "C:V" written with digits right after position j: the only place abbreviations count. */
  const writtenRefAt = (tokens: readonly Token[], at: number): boolean => {
    // "Rom. 8:28", "Rom: 8:28": one punctuation mark may sit between the abbreviation and C:V.
    const j = tokens[at]?.t === '|' || tokens[at]?.t === ':' ? at + 1 : at;
    return tokens[j]?.digits === true && tokens[j + 1]?.t === ':' && tokens[j + 2]?.digits === true;
  };

  /** Longest alias starting at j for the given ordinal (0 = unnumbered). */
  function aliasAt(
    tokens: readonly Token[],
    j: number,
    ordinal: 0 | 1 | 2 | 3,
  ): (Entry & { end: number }) | null {
    const first = tokens[j]?.t;
    if (first === undefined) return null;
    for (const e of byFirst.get(first) ?? []) {
      if (e.ordinal !== ordinal) continue;
      if (!e.words.every((w, k) => tokens[j + k]?.t === w)) continue;
      const end = j + e.words.length;
      if (e.kind === 'abbrev' && !writtenRefAt(tokens, end)) continue;
      return { ...e, end };
    }
    return null;
  }

  function fuzzyAt(
    tokens: readonly Token[],
    j: number,
    ordinal: 0 | 1 | 2 | 3,
  ): (Entry & { end: number }) | null {
    const w = tokens[j]?.t;
    if (w === undefined || w.length < 5 || NOT_FUZZY.has(w) || !/^[a-z]+$/.test(w)) return null;
    for (const e of fuzzyPool) {
      if (e.ordinal !== ordinal) continue;
      if (editDistance(w, e.words[0] ?? '') <= 1) return { ...e, end: j + 1 };
    }
    return null;
  }

  return {
    match(tokens, i) {
      const t = tokens[i]?.t;
      if (t === undefined) return null;
      // Numbered book: "first corinthians", "1 Cor", "II Timothy", "the second book of kings".
      const n = ORDINAL_PREFIX[t];
      if (n !== undefined) {
        let j = i + 1;
        const via = BOOK_OF.find((ws) => ws.every((w, k) => tokens[j + k]?.t === w));
        if (via) j += via.length;
        const hit = aliasAt(tokens, j, n) ?? fuzzyAt(tokens, j, n);
        if (hit) {
          const fuzzy =
            hit.kind === 'misheard' || (hit.end - j === 1 && hit.words[0] !== tokens[j]?.t);
          return { book: hit.book, start: i, end: hit.end, fuzzy, noPrefix: false };
        }
      }
      // "saint john", "st. matthew"
      const j = t === 'saint' || t === 'st' ? i + (tokens[i + 1]?.t === '|' ? 2 : 1) : i;
      const hit = aliasAt(tokens, j, 0) ?? fuzzyAt(tokens, j, 0);
      if (hit) {
        const fuzzy = hit.kind === 'misheard' || hit.words[0] !== tokens[j]?.t;
        return { book: hit.book, start: i, end: hit.end, fuzzy, noPrefix: false };
      }
      // A numbered book's base name with no number: assume the first, but score it low.
      const base = aliasAt(tokens, j, 1);
      if (base && base.kind === 'name') {
        return { book: base.book, start: i, end: base.end, fuzzy: false, noPrefix: true };
      }
      return null;
    },
  };
}
