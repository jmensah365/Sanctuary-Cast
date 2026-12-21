// The explicit reference parser: tokens -> book match -> grammar -> validation -> canonical refs.
// See docs/06-transcription-and-scripture.md ("Layer 1"). Pure: tables are handed in.
import type {
  BookAlias,
  BookId,
  BookInfo,
  VerseMapRow,
  VerseRef,
  VersificationScheme,
} from '@sanctuary-cast/contracts';
import { createBookMatcher, type BookMatch } from './books.ts';
import { readOne, readings, type RunItem } from './numbers.ts';
import { tokenize, type Token } from './tokens.ts';

export type RefPattern =
  | 'book-chapter-verse'
  | 'book-chapter'
  | 'book-verse'
  | 'ordinal-chapter'
  | 'context-verse'
  | 'context-chapter'
  | 'next-verse';

export interface RefHit {
  /** The reference in the canonical (KJV) scheme: for the card, the log and dedupe. */
  ref: VerseRef;
  /** The same reference in the selected translation's scheme. */
  local: VerseRef;
  pattern: RefPattern;
  /** 0..1. Starting values per pattern; calibrated before auto-send ships (docs/09-testing.md). */
  confidence: number;
  /** Resolved from the passage context ("verse 29", "the next verse"). */
  fromContext: boolean;
  /** Token range [start, end) and the source words it covers (inclusive), for word timings. */
  tokenStart: number;
  tokenEnd: number;
  wordStart: number;
  wordEnd: number;
  /**
   * Trailing-edge hold: the reference ends the text, or only number and range words follow it, so
   * a later partial may still change it ("romans eight twenty" may become 8:28). Callers hold a
   * held hit back from partials until a later revision adds another word or about 300 ms pass.
   */
  held: boolean;
}

export interface ParseOptions {
  /** The passage context (canonical), if any: resolves "verse 29", "chapter 5", "the next verse". */
  context?: VerseRef | null;
  /** Per-source-word ASR confidence (0..1), aligned to the text's whitespace-separated words. */
  wordConfidence?: readonly (number | undefined)[];
}

export interface RefParser {
  /** Every reference in the text, in order. Later references see earlier ones as context. */
  parse(text: string, opts?: ParseOptions): RefHit[];
}

export interface RefParserConfig {
  books: readonly BookInfo[];
  aliases: readonly BookAlias[];
  /** The selected translation's versification scheme. */
  scheme: VersificationScheme;
  /** verse_map rows from this scheme to the canonical scheme. */
  verseMap?: readonly VerseMapRow[];
}

/** Starting confidence by pattern (docs/06: full 0.95, context-resolved 0.8, fuzzy book 0.7). */
export const BASE_CONFIDENCE = {
  full: 0.95,
  chapterWord: 0.9,
  bareChapter: 0.75,
  bookVerseAsChapter: 0.6,
  context: 0.8,
  fuzzyCap: 0.7,
  noPrefixCap: 0.45,
  personLikeCap: 0.4,
  perCost: 0.05,
  /** Below this a hit is logged but never shown as a card ("john three is here"). */
  shownMin: 0.5,
} as const;

type El =
  | { k: 'run'; items: RunItem[]; toks: number[] }
  | { k: 'ch' | 'vs' | 'colon' | 'range' | 'and' | 'from'; tok: number };

const KEYWORDS: Record<string, Exclude<El['k'], 'run'>> = {
  chapter: 'ch',
  chapters: 'ch',
  verse: 'vs',
  verses: 'vs',
  vs: 'vs',
  colon: 'colon',
  ':': 'colon',
  to: 'range',
  through: 'range',
  thru: 'range',
  till: 'range',
  until: 'range',
  and: 'and',
  from: 'from',
  starting: 'from',
  beginning: 'from',
  at: 'from',
};

/** Words after a bare "john three" that show it is a person, not a passage ("john three is here"). */
const PERSON_FOLLOWERS = new Set([
  'is',
  'was',
  'will',
  'has',
  'had',
  'are',
  'can',
  'could',
  'would',
  'should',
  'did',
  'does',
  'here',
  'please',
  'come',
  'came',
  'went',
  'and',
  'or',
  'with',
  'who',
]);

/** Tokens that can still extend a reference that ends the text (the trailing-edge hold). */
const EXTENDERS = new Set([
  'and',
  'to',
  'through',
  'thru',
  'verse',
  'verses',
  'chapter',
  ':',
  'from',
  'up',
]);

interface Candidate {
  local: VerseRef;
  cost: number;
  /** Index of the last element used. */
  lastEl: number;
  /** For runs read only in part: the token index the reading stopped at (exclusive). */
  endTok: number;
  pattern: RefPattern;
  /** A second, separate reference ("verses five and nine"). */
  also?: VerseRef;
}

export function createRefParser(cfg: RefParserConfig): RefParser {
  const matcher = createBookMatcher(cfg.aliases);
  const info = new Map<BookId, BookInfo>(cfg.books.map((b) => [b.id, b]));
  const verses = (book: BookId): readonly number[] => cfg.scheme.verses[book] ?? [];
  const toCanon = new Map<string, VerseMapRow['canonical']>(
    (cfg.verseMap ?? [])
      .filter((r) => r.scheme === cfg.scheme.id)
      .map((r) => [`${r.book} ${r.chapter}:${r.verse}`, r.canonical]),
  );

  function valid(r: VerseRef): boolean {
    const counts = verses(r.book);
    const inCh = (ch: number, v: number | undefined): boolean => {
      const n = counts[ch - 1];
      return n !== undefined && (v === undefined || (v >= 1 && v <= n));
    };
    if (r.chapter < 1 || !inCh(r.chapter, r.verse)) return false;
    if (r.end) {
      if (r.verse === undefined || !inCh(r.end.chapter, r.end.verse)) return false;
      if (r.end.chapter < r.chapter || (r.end.chapter === r.chapter && r.end.verse <= r.verse))
        return false;
    }
    return canonical(r) !== null;
  }

  /**
   * The canonical form of a local reference, or null when a verse_map row says a verse it names
   * has no canonical verse (a Hebrew psalm title, for example). Such references are rejected.
   */
  function canonical(r: VerseRef): VerseRef | null {
    if (toCanon.size === 0 || r.verse === undefined) return r;
    type Point = { chapter: number; verse: number; book: BookId };
    const map = (ch: number, v: number): Point | null => {
      const key = `${r.book} ${ch}:${v}`;
      // No row: the verse has the same number in both schemes. A null row: it has none.
      return toCanon.has(key)
        ? (toCanon.get(key) ?? null)
        : { book: r.book, chapter: ch, verse: v };
    };
    const start = map(r.chapter, r.verse);
    if (!start) return null;
    const out: VerseRef = { book: start.book, chapter: start.chapter, verse: start.verse };
    if (r.end) {
      const e = map(r.end.chapter, r.end.verse);
      if (!e || e.book !== start.book) return null;
      out.end = { chapter: e.chapter, verse: e.verse };
    }
    return out;
  }

  /**
   * Skips punctuation between a book name and its numbers: "John: 3:16", and "John. 3:16" or
   * "John! 3:16" when a written C:V follows (so "...in Romans. 5 people came" stays plain text).
   */
  function afterPunctuation(tokens: readonly Token[], j: number): number {
    const t = tokens[j]?.t;
    const next = tokens[j + 1];
    if (t === ':' && next?.num) return j + 1;
    if (t === '|' && next?.digits && tokens[j + 2]?.t === ':' && tokens[j + 3]?.digits)
      return j + 1;
    return j;
  }

  /** Scans the elements of a reference tail (numbers and keywords) from token j. */
  function scanTail(tokens: readonly Token[], j: number): El[] {
    const els: El[] = [];
    let i = j;
    while (i < tokens.length) {
      const tok = tokens[i];
      if (!tok) break;
      if (tok.num && !(tok.num.ordinal && tok.num.cls !== 'N')) {
        const last = els[els.length - 1];
        if (last?.k === 'run') {
          last.items.push(tok.num);
          last.toks.push(i);
        } else els.push({ k: 'run', items: [tok.num], toks: [i] });
        i++;
        continue;
      }
      // "and" inside "one hundred and nineteen"
      const prevRun = els[els.length - 1];
      if (
        tok.t === 'and' &&
        prevRun?.k === 'run' &&
        prevRun.items[prevRun.items.length - 1] !== 'and' &&
        (prevRun.items[prevRun.items.length - 1] as { cls?: string }).cls === 'H' &&
        tokens[i + 1]?.num
      ) {
        prevRun.items.push('and');
        prevRun.toks.push(i);
        i++;
        continue;
      }
      if (tok.t === 'up' && tokens[i + 1]?.t === 'to') {
        i++;
        continue;
      }
      const k = KEYWORDS[tok.t];
      if (!k) break;
      // Soft words ("from", "starting at") count only when a verse or number follows.
      if (k === 'from') {
        let n = i + 1;
        while (tokens[n] && KEYWORDS[tokens[n]?.t ?? ''] === 'from') n++;
        const next = tokens[n];
        if (!next || !(next.num || KEYWORDS[next.t] === 'vs')) break;
      }
      els.push({ k, tok: i });
      i++;
    }
    // Drop trailing keywords: they are not part of the reference (yet).
    while (els.length > 0 && els[els.length - 1]?.k !== 'run') els.pop();
    return els;
  }

  /**
   * Reads the tail elements as a reference in `book`. `fixedChapter` is set for context
   * ("verse 29" in Romans 8). Returns the cheapest valid reading.
   */
  function interpret(
    els: readonly El[],
    book: BookId,
    opts: { fixedChapter?: number; contextChapterOnly?: boolean },
    /** Whether a run may stop early at this token: only where a numbered book begins ("one john"). */
    canStopAt: (tok: number) => boolean,
  ): Candidate | null {
    const single = verses(book).length === 1;
    const out: Candidate[] = [];
    const runAt = (p: number): Extract<El, { k: 'run' }> | null => {
      const e = els[p];
      return e?.k === 'run' ? e : null;
    };
    let p = 0;
    const leadCh = els[p]?.k === 'ch';
    if (leadCh) p++;
    const leadVs = !leadCh && els[p]?.k === 'vs';
    if (leadVs) p++;
    const A = runAt(p);
    if (!A) return null;
    const pA = p;
    p++;
    // Separator between chapter and verse: "verse", ":", "from (verse)", "and verse", ", verse".
    let pB = -1;
    {
      let q = p;
      let sawSep = false;
      while (els[q] && ['vs', 'colon', 'from'].includes(els[q]?.k ?? '')) {
        sawSep = true;
        q++;
      }
      if (!sawSep && els[q]?.k === 'and' && els[q + 1]?.k === 'vs') {
        sawSep = true;
        q += 2;
      }
      if (sawSep && runAt(q)) pB = q;
    }
    const afterB = pB >= 0 ? pB + 1 : p;
    // Range: "to", "through", "and", "-", optionally "chapter" or "verse", then numbers.
    let pC = -1;
    let pD = -1;
    let rangeKind: 'range' | 'and' | null = null;
    let endCh = false;
    {
      const r = els[afterB];
      if (r && (r.k === 'range' || r.k === 'and')) {
        let q = afterB + 1;
        if (els[q]?.k === 'ch') {
          endCh = true;
          q++;
        } else if (els[q]?.k === 'vs') q++;
        if (runAt(q)) {
          rangeKind = r.k;
          pC = q;
          const s = els[q + 1];
          if (s && (s.k === 'vs' || s.k === 'colon') && runAt(q + 2)) pD = q + 2;
        }
      }
    }

    const all = (run: Extract<El, { k: 'run' }>, k: number) =>
      readings(run.items, 0, run.items.length, k);
    /** Readings of a run that may stop early (the rest of the run is left for what follows). */
    const prefixes = (run: Extract<El, { k: 'run' }>, k: number) => {
      const res: { values: number[]; cost: number; endTok: number }[] = [];
      const cls = (x: RunItem | undefined): string =>
        x === undefined ? '' : x === 'and' ? 'and' : x.cls;
      for (let to = run.items.length; to >= 1; to--) {
        // Never stop inside one spoken number ("twenty | two", "hundred | and nineteen").
        const l = cls(run.items[to - 1]);
        const r = cls(run.items[to]);
        if (
          to < run.items.length &&
          ((l === 'D' && r === 'U') || l === 'H' || l === 'and' || r === 'H' || r === 'and')
        )
          continue;
        if (to < run.items.length && !canStopAt(run.toks[to] ?? -1)) continue;
        for (const r of readings(run.items, 0, to, k)) {
          const endTok = (run.toks[to - 1] ?? 0) + 1;
          res.push({ ...r, cost: r.cost + (to < run.items.length ? 2 : 0), endTok });
        }
      }
      return res;
    };
    const lastTok = (run: Extract<El, { k: 'run' }>): number =>
      (run.toks[run.toks.length - 1] ?? 0) + 1;

    // Start: chapter and verse.
    type Start = {
      chapter: number;
      verse?: number;
      cost: number;
      endTok: number;
      lastEl: number;
      pattern: RefPattern;
      partial: boolean;
    };
    const starts: Start[] = [];
    const fixed = opts.fixedChapter;
    const B = pB >= 0 ? runAt(pB) : null;
    if (fixed !== undefined) {
      // Context: "verse N" (leadVs) or, for "chapter N [verse M]", handled by the caller as book tail.
      for (const r of prefixes(A, 1)) {
        starts.push({
          chapter: fixed,
          verse: r.values[0] ?? 0,
          cost: r.cost,
          endTok: r.endTok,
          lastEl: pA,
          pattern: 'context-verse',
          partial: r.endTok < lastTok(A),
        });
      }
    } else if (B) {
      for (const a of all(A, 1))
        for (const b of prefixes(B, 1))
          starts.push({
            chapter: a.values[0] ?? 0,
            verse: b.values[0] ?? 0,
            cost: a.cost + b.cost,
            endTok: b.endTok,
            lastEl: pB,
            pattern: 'book-chapter-verse',
            partial: b.endTok < lastTok(B),
          });
    } else if (leadVs) {
      if (single) {
        for (const r of prefixes(A, 1))
          starts.push({
            chapter: 1,
            verse: r.values[0] ?? 0,
            cost: r.cost,
            endTok: r.endTok,
            lastEl: pA,
            pattern: 'book-verse',
            partial: r.endTok < lastTok(A),
          });
      } else {
        // "the book of acts, verse nineteen" means chapter 19; "genesis verse one twenty six" 1:26.
        for (const r of prefixes(A, 2))
          starts.push({
            chapter: r.values[0] ?? 0,
            verse: r.values[1] ?? 0,
            cost: r.cost + 1,
            endTok: r.endTok,
            lastEl: pA,
            pattern: 'book-verse',
            partial: r.endTok < lastTok(A),
          });
        for (const r of prefixes(A, 1))
          starts.push({
            chapter: r.values[0] ?? 0,
            cost: r.cost + 1,
            endTok: r.endTok,
            lastEl: pA,
            pattern: 'book-verse',
            partial: r.endTok < lastTok(A),
          });
      }
    } else {
      for (const r of prefixes(A, 1)) {
        const v = r.values[0] ?? 0;
        if (single && !leadCh)
          starts.push({
            chapter: 1,
            verse: v,
            cost: r.cost,
            endTok: r.endTok,
            lastEl: pA,
            pattern: 'book-verse',
            partial: r.endTok < lastTok(A),
          });
        else
          starts.push({
            chapter: v,
            cost: r.cost,
            endTok: r.endTok,
            lastEl: pA,
            pattern: opts.contextChapterOnly ? 'context-chapter' : 'book-chapter',
            partial: r.endTok < lastTok(A),
          });
      }
      for (const r of prefixes(A, 2))
        starts.push({
          chapter: r.values[0] ?? 0,
          verse: r.values[1] ?? 0,
          cost: r.cost,
          endTok: r.endTok,
          lastEl: pA,
          pattern: opts.contextChapterOnly ? 'context-chapter' : 'book-chapter-verse',
          partial: r.endTok < lastTok(A),
        });
    }

    const C = pC >= 0 ? runAt(pC) : null;
    const D = pD >= 0 ? runAt(pD) : null;
    for (const s of starts) {
      const base: VerseRef = {
        book,
        chapter: s.chapter,
        ...(s.verse !== undefined ? { verse: s.verse } : {}),
      };
      // Without the range (always possible; costs more if a range was there to be read).
      const dropped = C && !s.partial ? 3 : 0;
      out.push({
        local: base,
        cost: s.cost + dropped,
        lastEl: s.lastEl,
        endTok: s.endTok,
        pattern: s.pattern,
      });
      if (!C || s.partial || s.verse === undefined) continue;
      const v = s.verse;
      const ends: {
        chapter: number;
        verse: number;
        cost: number;
        endTok: number;
        lastEl: number;
      }[] = [];
      if (D) {
        for (const c of all(C, 1))
          for (const d of prefixes(D, 1))
            ends.push({
              chapter: c.values[0] ?? 0,
              verse: d.values[0] ?? 0,
              cost: c.cost + d.cost,
              endTok: d.endTok,
              lastEl: pD,
            });
      } else if (endCh) {
        for (const c of prefixes(C, 1)) {
          const ch = c.values[0] ?? 0;
          ends.push({
            chapter: ch,
            verse: verses(book)[ch - 1] ?? 0,
            cost: c.cost + 1,
            endTok: c.endTok,
            lastEl: pC,
          });
        }
      } else {
        for (const c of prefixes(C, 1))
          ends.push({
            chapter: s.chapter,
            verse: c.values[0] ?? 0,
            cost: c.cost,
            endTok: c.endTok,
            lastEl: pC,
          });
        for (const c of prefixes(C, 2))
          ends.push({
            chapter: c.values[0] ?? 0,
            verse: c.values[1] ?? 0,
            cost: c.cost,
            endTok: c.endTok,
            lastEl: pC,
          });
      }
      for (const e of ends) {
        if (rangeKind === 'and' && e.chapter === s.chapter && e.verse !== v + 1) {
          // "verses five and nine": two separate verses, not a range.
          out.push({
            local: base,
            also: { book, chapter: s.chapter, verse: e.verse },
            cost: s.cost + e.cost,
            lastEl: e.lastEl,
            endTok: e.endTok,
            pattern: s.pattern,
          });
          continue;
        }
        out.push({
          local: { ...base, end: { chapter: e.chapter, verse: e.verse } },
          cost: s.cost + e.cost,
          lastEl: e.lastEl,
          endTok: e.endTok,
          pattern: s.pattern,
        });
      }
    }
    let best: Candidate | null = null;
    for (const c of out) {
      if (!valid(c.local) || (c.also && !valid(c.also))) continue;
      if (!best || c.cost < best.cost || (c.cost === best.cost && c.endTok > best.endTok)) best = c;
    }
    return best;
  }

  return {
    parse(text, opts = {}) {
      const tokens = tokenize(text);
      const hits: RefHit[] = [];
      let ctx: VerseRef | null = opts.context ?? null;

      const finish = (
        local: VerseRef,
        pattern: RefPattern,
        start: number,
        end: number,
        confidence: number,
        fromContext: boolean,
      ): RefHit => {
        const wordStart = tokens[start]?.word ?? 0;
        const wordEnd = tokens[end - 1]?.word ?? wordStart;
        let conf = confidence;
        const ps = (opts.wordConfidence ?? [])
          .slice(wordStart, wordEnd + 1)
          .filter((x): x is number => x !== undefined);
        if (ps.length > 0) {
          const avg = ps.reduce((a, b) => a + b, 0) / ps.length;
          if (avg < 0.8) conf *= avg / 0.8;
        }
        const lastNum = tokens[end - 1]?.num !== undefined;
        const held =
          lastNum && tokens.slice(end).every((t) => t.num !== undefined || EXTENDERS.has(t.t));
        const hit: RefHit = {
          ref: canonical(local) ?? local,
          local,
          pattern,
          confidence: Math.max(0, Math.min(1, Math.round(conf * 1000) / 1000)),
          fromContext,
          tokenStart: start,
          tokenEnd: end,
          wordStart,
          wordEnd,
          held,
        };
        hits.push(hit);
        ctx = hit.ref;
        return hit;
      };

      const confFor = (c: Candidate, m: BookMatch | null, start: number, end: number): number => {
        let conf: number;
        if (c.pattern === 'book-verse' && !(verses(c.local.book).length === 1))
          conf = BASE_CONFIDENCE.bookVerseAsChapter;
        else if (c.local.verse !== undefined) conf = BASE_CONFIDENCE.full;
        else {
          const saidChapter = tokens.slice(start, end).some((t) => t.t === 'chapter');
          conf = saidChapter ? BASE_CONFIDENCE.chapterWord : BASE_CONFIDENCE.bareChapter;
          const b = info.get(c.local.book);
          if (!saidChapter && b?.ambiguousName && PERSON_FOLLOWERS.has(tokens[end]?.t ?? '')) {
            conf = Math.min(conf, BASE_CONFIDENCE.personLikeCap);
          }
        }
        if (m?.fuzzy) conf = Math.min(conf, BASE_CONFIDENCE.fuzzyCap);
        if (m?.noPrefix) conf = Math.min(conf, BASE_CONFIDENCE.noPrefixCap);
        return conf - BASE_CONFIDENCE.perCost * c.cost;
      };

      const stopAt = (tok: number): boolean => {
        const bm = matcher.match(tokens, tok);
        return bm !== null && !bm.noPrefix;
      };

      let i = 0;
      while (i < tokens.length) {
        const tok = tokens[i];
        if (!tok) break;
        // 1. A book name followed by numbers.
        const m = matcher.match(tokens, i);
        if (m) {
          const els = scanTail(tokens, afterPunctuation(tokens, m.end));
          const c = els.length > 0 ? interpret(els, m.book, {}, stopAt) : null;
          if (c) {
            finish(c.local, c.pattern, m.start, c.endTok, confFor(c, m, m.start, c.endTok), false);
            if (c.also)
              finish(c.also, c.pattern, m.start, c.endTok, confFor(c, m, m.start, c.endTok), false);
            i = c.endTok;
            continue;
          }
        }
        // 2. "the fifty third chapter of isaiah", "the twenty third psalm".
        const ord = ordinalChapter(tokens, i);
        if (ord) {
          const local: VerseRef = { book: ord.book, chapter: ord.chapter };
          if (valid(local)) {
            finish(local, 'ordinal-chapter', i, ord.end, BASE_CONFIDENCE.chapterWord, false);
            i = ord.end;
            continue;
          }
        }
        // 3. Context: "verse 29", "chapter 5 verse 3", "the next verse".
        if (ctx) {
          const here: VerseRef = ctx;
          if (tok.t === 'chapter' || tok.t === 'chapters') {
            const els = scanTail(tokens, i);
            const c =
              els.length > 0
                ? interpret(els, here.book, { contextChapterOnly: true }, stopAt)
                : null;
            if (c) {
              finish(
                c.local,
                'context-chapter',
                i,
                c.endTok,
                BASE_CONFIDENCE.context - BASE_CONFIDENCE.perCost * c.cost,
                true,
              );
              i = c.endTok;
              continue;
            }
          }
          if (tok.t === 'verse' || tok.t === 'verses') {
            const els = scanTail(tokens, i);
            const c =
              els.length > 0
                ? interpret(
                    els,
                    here.book,
                    { fixedChapter: here.end?.chapter ?? here.chapter },
                    stopAt,
                  )
                : null;
            if (c) {
              finish(
                c.local,
                'context-verse',
                i,
                c.endTok,
                BASE_CONFIDENCE.context - BASE_CONFIDENCE.perCost * c.cost,
                true,
              );
              if (c.also)
                finish(c.also, 'context-verse', i, c.endTok, BASE_CONFIDENCE.context, true);
              i = c.endTok;
              continue;
            }
          }
          const next = nextVerse(tokens, i);
          if (next) {
            const lastVerse = here.end?.verse ?? here.verse;
            const ch = here.end?.chapter ?? here.chapter;
            const local: VerseRef =
              next.unit === 'verse'
                ? { book: here.book, chapter: ch, verse: (lastVerse ?? 0) + 1 }
                : { book: here.book, chapter: ch + 1 };
            if ((next.unit === 'chapter' || lastVerse !== undefined) && valid(local)) {
              finish(local, 'next-verse', i, next.end, BASE_CONFIDENCE.context, true);
              i = next.end;
              continue;
            }
          }
        }
        i = m ? m.end : i + 1;
      }
      return hits;

      function ordinalChapter(
        ts: readonly Token[],
        at: number,
      ): { book: BookId; chapter: number; end: number } | null {
        let j = at;
        if (ts[j]?.t === 'the') j++;
        const items: RunItem[] = [];
        const start = j;
        while (ts[j]?.num || (ts[j]?.t === 'and' && items.length > 0)) {
          const t = ts[j];
          items.push(t?.num ?? 'and');
          j++;
          if (t?.num?.ordinal) break;
        }
        const lastItem = items[items.length - 1];
        if (j === start || lastItem === 'and' || !lastItem?.ordinal) return null;
        const r = readOne(items, 0, items.length);
        const chapter = r?.values[0];
        if (chapter === undefined) return null;
        if (ts[j]?.t === 'psalm' || ts[j]?.t === 'psalms')
          return { book: 'PSA', chapter, end: j + 1 };
        if (ts[j]?.t === 'chapter' && ts[j + 1]?.t === 'of') {
          const bm = matcher.match(ts, j + 2);
          if (bm) return { book: bm.book, chapter, end: bm.end };
        }
        return null;
      }

      function nextVerse(
        ts: readonly Token[],
        at: number,
      ): { unit: 'verse' | 'chapter'; end: number } | null {
        let j = at;
        if (ts[j]?.t === 'the') j++;
        if (ts[j]?.t === 'very') j++;
        if (ts[j]?.t !== 'next' && ts[j]?.t !== 'following') return null;
        const unit = ts[j + 1]?.t;
        if (unit === 'verse' || unit === 'chapter') return { unit, end: j + 2 };
        return null;
      }
    },
  };
}
