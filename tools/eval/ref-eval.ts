// Runs the scripture/ref parser over the step 1 fixtures: the phrase list, growing partials,
// text negatives and the labelled sermon citations. Used by the golden tests and by
// `pnpm eval:ref`, which prints the report (step 2 "done when").
import { BOOKS, BOOK_ALIASES, KJV_SCHEME, VERSE_MAP } from '@sanctuary-cast/scripture/data';
import {
  BASE_CONFIDENCE,
  CONTEXT_EXPIRY_MS,
  createRefParser,
  type RefHit,
} from '@sanctuary-cast/scripture/ref';
import { formatRef, loadFixtures, type Fixtures } from '@sanctuary-cast/test-fixtures';
import type { VerseRef } from '@sanctuary-cast/contracts';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const parser = createRefParser({
  books: BOOKS,
  aliases: BOOK_ALIASES,
  scheme: KJV_SCHEME,
  verseMap: VERSE_MAP,
});

const same = (a: VerseRef | undefined, b: VerseRef): boolean =>
  !!a && formatRef(a) === formatRef(b);
const shown = (h: RefHit): boolean => h.confidence >= BASE_CONFIDENCE.shownMin;

export interface Failure {
  id: string;
  input: string;
  expected: string;
  got: string;
  note?: string;
}

export interface RefReport {
  phrases: {
    total: number;
    correct: number;
    byCategory: Record<string, [number, number]>;
    failures: Failure[];
  };
  partials: { total: number; passed: number; failures: Failure[] };
  negatives: { total: number; passed: number; failures: Failure[] };
  labels: {
    total: number;
    correct: number;
    startOnly: number;
    failures: Failure[];
    skippedAllusions: number;
  };
  /** The whole services' machine transcripts, cue by cue, against the non-allusion labels. */
  asr: {
    labels: number;
    found: number;
    shown: number;
    correctShown: number;
    misses: Failure[];
    extras: Failure[];
  };
  timing: { segments: number; meanMs: number; p99Ms: number; maxMs: number };
}

export function evaluate(f: Fixtures): RefReport {
  // Phrase list: the first hit must be the expected reference.
  const byCategory: Record<string, [number, number]> = {};
  const pFail: Failure[] = [];
  let pOk = 0;
  for (const p of f.phrases) {
    const hits = parser.parse(p.spoken, { context: p.context ?? null });
    const ok = same(hits[0]?.ref, p.expected);
    const c = (byCategory[p.category] ??= [0, 0]);
    c[1]++;
    if (ok) {
      c[0]++;
      pOk++;
    } else {
      pFail.push({
        id: p.id,
        input: p.spoken,
        expected: formatRef(p.expected),
        got: hits.map((h) => formatRef(h.ref)).join(', ') || 'nothing',
        ...(p.notes ? { note: p.notes } : {}),
      });
    }
  }

  // Growing partials: what is shown (not held, confident enough) at each revision, and the final.
  const gFail: Failure[] = [];
  for (const g of f.partials) {
    const bad: string[] = [];
    const wrong = new Set(g.mustNotShow.map(formatRef));
    g.revisions.forEach((text, i) => {
      const isFinal = i === g.revisions.length - 1;
      for (const h of parser.parse(text)) {
        if (!shown(h) || (h.held && !isFinal)) continue;
        if (wrong.has(formatRef(h.ref))) bad.push(`showed ${formatRef(h.ref)} at "${text}"`);
      }
    });
    const last = g.revisions[g.revisions.length - 1] ?? '';
    const finals = parser
      .parse(last)
      .filter(shown)
      .map((h) => formatRef(h.ref));
    const want = g.final.map(formatRef);
    if (finals.join(',') !== want.join(',')) bad.push(`final ${finals.join(', ') || 'nothing'}`);
    if (bad.length > 0)
      gFail.push({
        id: g.id,
        input: g.revisions.join(' / '),
        expected: want.join(', ') || 'nothing',
        got: bad.join('; '),
      });
  }

  // Text negatives: 'none' must show nothing; 'gated' is a real citation the listening gate hides.
  const nFail: Failure[] = [];
  for (const n of f.negatives) {
    const hits = parser.parse(n.text).filter(shown);
    const ok = n.expect === 'none' ? hits.length === 0 : hits.length > 0;
    if (!ok)
      nFail.push({
        id: n.id,
        input: n.text,
        expected: n.expect === 'none' ? 'nothing' : 'a citation',
        got: hits.map((h) => formatRef(h.ref)).join(', ') || 'nothing',
      });
  }

  // Labelled sermon citations: the spoken words, in order, with the parser's own context.
  const lFail: Failure[] = [];
  let lTotal = 0;
  let lOk = 0;
  let lStart = 0;
  let allusions = 0;
  for (const r of f.recordings) {
    let ctx: { ref: VerseRef; at: number } | null = null;
    for (const l of r.labels) {
      if (l.kind === 'allusion') {
        allusions++;
        continue;
      }
      lTotal++;
      const context = ctx && l.endTime - ctx.at <= CONTEXT_EXPIRY_MS / 1000 ? ctx.ref : null;
      const hits = parser.parse(l.spoken, { context });
      const got = hits[0]?.ref;
      if (got) ctx = { ref: hits[hits.length - 1]?.ref ?? got, at: l.endTime };
      if (same(got, l.ref)) lOk++;
      else if (
        got &&
        got.book === l.ref.book &&
        got.chapter === l.ref.chapter &&
        got.verse === l.ref.verse
      )
        lStart++;
      else
        lFail.push({
          id: `${r.id} @${l.endTime}`,
          input: l.spoken,
          expected: formatRef(l.ref),
          got: hits.map((h) => formatRef(h.ref)).join(', ') || 'nothing',
          ...(l.notes ? { note: l.notes } : {}),
        });
    }
  }

  // Real ASR text: run every cue in order (with the parser's own context), merge repeats of the
  // same reference within 15 s, and match hits to labels by reference and time (within 10 s).
  const misses: Failure[] = [];
  const extras: Failure[] = [];
  let aLabels = 0;
  let aFound = 0;
  let aShown = 0;
  let aCorrect = 0;
  for (const r of f.recordings) {
    for (const t of r.asrTranscripts) {
      const hits: { at: number[]; ref: string; text: string; matched: boolean }[] = [];
      let ctx: { ref: VerseRef; at: number } | null = null;
      for (const c of t.cues) {
        const context: VerseRef | null =
          ctx && c.toSec - ctx.at <= CONTEXT_EXPIRY_MS / 1000 ? ctx.ref : null;
        for (const h of parser.parse(c.text, { context })) {
          if (!shown(h)) continue;
          // Cues carry no word times: place the hit by its word position in the cue.
          const words = c.text.split(/\s+/).filter(Boolean).length;
          const at = c.fromSec + ((c.toSec - c.fromSec) * (h.wordEnd + 1)) / Math.max(1, words);
          ctx = { ref: h.ref, at };
          const ref = formatRef(h.ref);
          const prev = hits.findLast((x) => x.ref === ref);
          if (prev && at - (prev.at[prev.at.length - 1] ?? 0) < 15) prev.at.push(at);
          else hits.push({ at: [at], ref, text: c.text, matched: false });
        }
      }
      const labels = r.labels.filter((l) => l.kind !== 'allusion');
      aLabels += labels.length;
      aShown += hits.length;
      for (const l of labels) {
        const want = formatRef(l.ref);
        // A repeated citation is one card, so one hit may stand for several labels.
        const h = hits.find(
          (x) => x.ref === want && x.at.some((at) => Math.abs(at - l.endTime) <= 10),
        );
        if (h) {
          aFound++;
          h.matched = true;
        } else
          misses.push({
            id: `${r.id} @${l.endTime}`,
            input: l.spoken,
            expected: want,
            got: 'not found',
          });
      }
      for (const h of hits) {
        if (h.matched) aCorrect++;
        else
          extras.push({
            id: `${r.id} @${(h.at[0] ?? 0).toFixed(0)}`,
            input: h.text,
            expected: 'no label',
            got: h.ref,
          });
      }
    }
  }

  // Timing: every phrase, partial revision, negative and label as one segment each.
  const texts = [
    ...f.phrases.map((p) => p.spoken),
    ...f.partials.flatMap((g) => g.revisions),
    ...f.negatives.map((n) => n.text),
    ...f.recordings.flatMap((r) => r.labels.map((l) => l.spoken)),
  ];
  for (const t of texts.slice(0, 50)) parser.parse(t); // warm up
  const times = texts.map((t) => {
    const t0 = performance.now();
    parser.parse(t);
    return performance.now() - t0;
  });
  const sorted = [...times].sort((a, b) => a - b);

  return {
    phrases: { total: f.phrases.length, correct: pOk, byCategory, failures: pFail },
    partials: {
      total: f.partials.length,
      passed: f.partials.length - gFail.length,
      failures: gFail,
    },
    negatives: {
      total: f.negatives.length,
      passed: f.negatives.length - nFail.length,
      failures: nFail,
    },
    labels: {
      total: lTotal,
      correct: lOk,
      startOnly: lStart,
      failures: lFail,
      skippedAllusions: allusions,
    },
    asr: { labels: aLabels, found: aFound, shown: aShown, correctShown: aCorrect, misses, extras },
    timing: {
      segments: times.length,
      meanMs: times.reduce((a, b) => a + b, 0) / times.length,
      p99Ms: sorted[Math.floor(sorted.length * 0.99)] ?? 0,
      maxMs: sorted[sorted.length - 1] ?? 0,
    },
  };
}

export function formatReport(r: RefReport): string[] {
  const pct = (a: number, b: number): string => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;
  const fail = (x: Failure): string =>
    `    ${x.id}: "${x.input}" expected ${x.expected}, got ${x.got}${x.note ? `  (${x.note})` : ''}`;
  return [
    `Phrase list:      ${r.phrases.correct}/${r.phrases.total} correct (${pct(r.phrases.correct, r.phrases.total)}; target 95%)`,
    ...Object.entries(r.phrases.byCategory)
      .sort((a, b) => b[1][1] - a[1][1])
      .map(([k, [ok, n]]) => `    ${k.padEnd(22)} ${ok}/${n}`),
    ...(r.phrases.failures.length ? ['  failures:', ...r.phrases.failures.map(fail)] : []),
    `Growing partials: ${r.partials.passed}/${r.partials.total} pass`,
    ...r.partials.failures.map(fail),
    `Text negatives:   ${r.negatives.passed}/${r.negatives.total} pass`,
    ...r.negatives.failures.map(fail),
    `Sermon labels:    ${r.labels.correct}/${r.labels.total} exact, ${r.labels.startOnly} more with the right start verse (${r.labels.skippedAllusions} allusions left for layer 2)`,
    ...r.labels.failures.map(fail),
    `ASR transcripts:  ${r.asr.found}/${r.asr.labels} labelled citations found (${pct(r.asr.found, r.asr.labels)}); ${r.asr.correctShown}/${r.asr.shown} hits match a label (${pct(r.asr.correctShown, r.asr.shown)})`,
    ...(r.asr.misses.length ? ['  missed:', ...r.asr.misses.map(fail)] : []),
    ...(r.asr.extras.length ? ['  not labelled:', ...r.asr.extras.map(fail)] : []),
    `Timing:           ${r.timing.segments} segments, mean ${r.timing.meanMs.toFixed(3)} ms, p99 ${r.timing.p99Ms.toFixed(3)} ms, max ${r.timing.maxMs.toFixed(3)} ms (target under 5 ms)`,
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { fixtures, errors } = loadFixtures();
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(formatReport(evaluate(fixtures)).join('\n'));
}
