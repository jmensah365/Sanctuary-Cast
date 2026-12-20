// Loads and validates every fixture in data/. Pure data checks only: whether the parser gets
// them right is for the golden tests (step 2 onward).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_CODES, type LangCode, type VerseRef } from '@sanctuary-cast/contracts';
import { parseCsv } from './csv.ts';
import { parseRef, refProblem } from './refs.ts';

export const DEFAULT_DATA_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../data',
);

export const PHRASE_CATEGORIES = [
  'book-ch-vs',
  'chapter-verse-words',
  'asr-written',
  'abbreviation',
  'range',
  'cross-chapter',
  'whole-chapter',
  'ordinal-book',
  'single-chapter-book',
  'large-number',
  'mid-sentence',
  'context-verse',
  'context-chapter',
  'next-verse',
  'fuzzy-book',
] as const;
export type PhraseCategory = (typeof PHRASE_CATEGORIES)[number];
const CONTEXT_CATEGORIES: readonly string[] = ['context-verse', 'context-chapter', 'next-verse'];

export interface Phrase {
  id: string;
  spoken: string;
  expected: VerseRef;
  context?: VerseRef;
  category: PhraseCategory;
  notes: string;
}

export interface PartialSequence {
  id: string;
  revisions: string[];
  final: VerseRef[];
  mustNotShow: VerseRef[];
  notes?: string;
}

export interface TextNegative {
  id: string;
  text: string;
  source: 'announcement' | 'worship';
  /** none: no detection at all. gated: a real reference, but must not show outside a sermon item (FR-29). */
  expect: 'none' | 'gated';
  notes: string;
}

export interface VersificationMapping {
  id: string;
  scheme: string;
  ref: VerseRef;
  canonical: VerseRef | null;
  verified: boolean;
  notes?: string;
}

export interface VersificationPresence {
  id: string;
  ref: VerseRef;
  present: Record<string, boolean>;
  unknown: string[];
  verified: boolean;
  notes?: string;
}

export const RECORDING_KINDS = ['service', 'sermon', 'worship', 'announcement'] as const;
export const SEGMENT_KINDS = ['sermon', 'worship', 'announcement', 'other'] as const;

export interface Segment {
  kind: (typeof SEGMENT_KINDS)[number];
  fromSec: number;
  toSec: number;
}
export type RecordingKind = (typeof RECORDING_KINDS)[number];
export const LABEL_KINDS = ['explicit', 'context', 'allusion'] as const;

export interface CitationLabel {
  endTime: number;
  spoken: string;
  ref: VerseRef;
  lang: LangCode;
  kind: (typeof LABEL_KINDS)[number];
  notes: string;
}

export interface Recording {
  id: string;
  kind: RecordingKind;
  title: string;
  date: string;
  lang: LangCode | 'mixed';
  durationSec: number;
  assetId: string;
  source?: string;
  /** For kind 'service': where the sermon, worship and announcements are. */
  segments: Segment[];
  labels: CitationLabel[];
  referenceTranscript?: { text: string; fromSec: number; toSec: number };
  /** Machine transcripts of the whole recording (not hand-checked), for tests on real ASR text. */
  asrTranscripts: AsrTranscript[];
}

export interface AsrTranscript {
  engine: string;
  cues: { fromSec: number; toSec: number; text: string }[];
}

export interface Fixtures {
  phrases: Phrase[];
  partials: PartialSequence[];
  negatives: TextNegative[];
  versification: {
    chapterCounts: Record<string, number>;
    mapping: VersificationMapping[];
    presence: VersificationPresence[];
  };
  recordings: Recording[];
}

export interface LoadResult {
  fixtures: Fixtures;
  /** Every problem found, as "file: id: message". Empty when the corpus is valid. */
  errors: string[];
}

export interface LoadOptions {
  dataDir?: string;
  /** Asset ids from tools/fetch-assets/assets.manifest.json; recordings must point at one. */
  assetIds?: ReadonlySet<string>;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStrings = (x: unknown): x is string[] =>
  Array.isArray(x) && x.every((v) => typeof v === 'string');

export function loadFixtures(opts: LoadOptions = {}): LoadResult {
  const dir = opts.dataDir ?? DEFAULT_DATA_DIR;
  const errors: string[] = [];
  const err = (file: string, id: string, msg: string): void => {
    errors.push(`${file}: ${id}: ${msg}`);
  };
  // A missing or unreadable file is an error, never an exception.
  const readText = (file: string): string | null => {
    try {
      return readFileSync(path.join(dir, file), 'utf8');
    } catch (e) {
      err(file, '-', `cannot read: ${(e as NodeJS.ErrnoException).code ?? String(e)}`);
      return null;
    }
  };
  const readJson = (file: string): unknown => {
    const text = readText(file);
    if (text === null) return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch (e) {
      err(file, '-', `invalid JSON: ${(e as Error).message}`);
      return undefined;
    }
  };
  const readCsv = (file: string): Record<string, string>[] => {
    const text = readText(file);
    return text === null ? [] : parseCsv(text);
  };
  // The objects in a top-level array field; anything else is reported and skipped.
  const objects = (file: string, json: unknown, field: string): Obj[] => {
    if (json === undefined) return [];
    const list = isObj(json) ? json[field] : undefined;
    if (!Array.isArray(list)) {
      err(file, '-', `expected an object with a "${field}" array`);
      return [];
    }
    return list.filter((x, i): x is Obj => {
      if (!isObj(x)) err(file, `${field}[${i}]`, 'expected an object');
      return isObj(x);
    });
  };

  // Versification first: its chapter counts validate everything else.
  const vFile = 'versification/kjv-chapters.json';
  const vJson = readJson(vFile);
  const rawCounts = isObj(vJson) ? vJson['chapters'] : undefined;
  const chapterCounts: Record<string, number> = {};
  if (isObj(rawCounts)) {
    for (const [book, n] of Object.entries(rawCounts)) {
      if (Number.isInteger(n) && (n as number) > 0) chapterCounts[book] = n as number;
      else err(vFile, book, 'chapter count must be a positive whole number');
    }
  } else if (vJson !== undefined) err(vFile, '-', 'expected an object with a "chapters" map');
  const total = Object.values(chapterCounts).reduce((a, b) => a + b, 0);
  if (Object.keys(chapterCounts).length !== 66 || total !== 1189) {
    err(
      vFile,
      '-',
      `expected 66 books and 1189 chapters, got ${Object.keys(chapterCounts).length} and ${total}`,
    );
  }

  const ref = (
    file: string,
    id: string,
    s: string,
    counts: Record<string, number> | null = chapterCounts,
  ): VerseRef | null => {
    const r = parseRef(s);
    if (!r) {
      err(file, id, `malformed reference "${s}"`);
      return null;
    }
    const p = refProblem(r, counts ?? undefined);
    if (p) {
      err(file, id, `${s}: ${p}`);
      return null;
    }
    return r;
  };
  const uniqueIds = (file: string, ids: string[]): void => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (!id) err(file, '?', 'missing id');
      else if (seen.has(id)) err(file, id, 'duplicate id');
      seen.add(id);
    }
  };

  // Phrase list.
  const pFile = 'phrases/citation-phrases.csv';
  const phraseRows = readCsv(pFile);
  uniqueIds(
    pFile,
    phraseRows.map((r) => r['id'] ?? ''),
  );
  const phrases: Phrase[] = [];
  for (const r of phraseRows) {
    const id = r['id'] ?? '?';
    const category = r['category'] ?? '';
    if (!(PHRASE_CATEGORIES as readonly string[]).includes(category)) {
      err(pFile, id, `unknown category "${category}"`);
      continue;
    }
    if (!r['spoken']) err(pFile, id, 'empty spoken text');
    const expected = ref(pFile, id, r['expected'] ?? '');
    const needsContext = CONTEXT_CATEGORIES.includes(category);
    const context = r['context'] ? ref(pFile, id, r['context']) : undefined;
    if (needsContext && !r['context']) err(pFile, id, `category ${category} needs a context`);
    if (!needsContext && r['context'])
      err(pFile, id, `category ${category} must not have a context`);
    if (expected && context !== null) {
      phrases.push({
        id,
        spoken: r['spoken'] ?? '',
        expected,
        ...(context ? { context } : {}),
        category: category as PhraseCategory,
        notes: r['notes'] ?? '',
      });
    }
  }

  // Growing partials.
  const gFile = 'partials/growing-partials.json';
  const rawSeq = objects(gFile, readJson(gFile), 'sequences');
  uniqueIds(
    gFile,
    rawSeq.map((s) => String(s['id'] ?? '')),
  );
  const partials: PartialSequence[] = [];
  for (const s of rawSeq) {
    const id = String(s['id']);
    const { revisions, final: rawFinal, mustNotShow: rawMust } = s;
    if (!isStrings(revisions) || revisions.length < 2) {
      err(gFile, id, 'needs at least two revisions (strings)');
      continue;
    }
    if (!isStrings(rawFinal) || !isStrings(rawMust)) {
      err(gFile, id, '"final" and "mustNotShow" must be arrays of references');
      continue;
    }
    const final = rawFinal.map((x) => ref(gFile, id, x));
    const mustNotShow = rawMust.map((x) => ref(gFile, id, x));
    if ([...final, ...mustNotShow].includes(null)) continue;
    partials.push({
      id,
      revisions,
      final: final as VerseRef[],
      mustNotShow: mustNotShow as VerseRef[],
      ...(typeof s['notes'] === 'string' ? { notes: s['notes'] } : {}),
    });
  }

  // Text negatives.
  const nFile = 'negatives/text-negatives.csv';
  const negRows = readCsv(nFile);
  uniqueIds(
    nFile,
    negRows.map((r) => r['id'] ?? ''),
  );
  const negatives: TextNegative[] = [];
  for (const r of negRows) {
    const id = r['id'] ?? '?';
    const source = r['source'];
    const expect = r['expect'];
    if (source !== 'announcement' && source !== 'worship')
      err(nFile, id, `unknown source "${source}"`);
    else if (expect !== 'none' && expect !== 'gated') err(nFile, id, `unknown expect "${expect}"`);
    else if (!r['text']) err(nFile, id, 'empty text');
    else negatives.push({ id, text: r['text'], source, expect, notes: r['notes'] ?? '' });
  }

  // Versification cases. Non-canonical schemes have other chapter counts (Hebrew Joel has 4).
  const cFile = 'versification/cases.json';
  const cJson = readJson(cFile);
  const cases = {
    mapping: objects(cFile, cJson, 'mapping'),
    presence: objects(cFile, cJson, 'presence'),
  };
  uniqueIds(
    cFile,
    [...cases.mapping, ...cases.presence].map((c) => String(c['id'] ?? '')),
  );
  const mapping: VersificationMapping[] = [];
  for (const c of cases.mapping) {
    const id = String(c['id']);
    const r = ref(cFile, id, String(c['ref']), null);
    const canonical = c['canonical'] === null ? null : ref(cFile, id, String(c['canonical']));
    if (r && canonical !== undefined && (c['canonical'] === null || canonical)) {
      mapping.push({
        id,
        scheme: String(c['scheme']),
        ref: r,
        canonical,
        verified: c['verified'] === true,
        ...(typeof c['notes'] === 'string' ? { notes: c['notes'] } : {}),
      });
    }
  }
  const presence: VersificationPresence[] = [];
  for (const c of cases.presence) {
    const id = String(c['id']);
    const r = ref(cFile, id, String(c['ref']));
    const { present, unknown } = c;
    const presentOk = isObj(present) && Object.values(present).every((v) => typeof v === 'boolean');
    if (!presentOk) err(cFile, id, '"present" must map translations to true or false');
    if (!isStrings(unknown)) err(cFile, id, '"unknown" must be an array of translation ids');
    if (r && presentOk && isStrings(unknown)) {
      presence.push({
        id,
        ref: r,
        present: present as Record<string, boolean>,
        unknown,
        verified: c['verified'] === true,
        ...(typeof c['notes'] === 'string' ? { notes: c['notes'] } : {}),
      });
    }
  }

  // Recordings and their labels.
  const mFile = 'recordings/manifest.json';
  const rawRec = objects(mFile, readJson(mFile), 'recordings');
  uniqueIds(
    mFile,
    rawRec.map((r) => String(r['id'] ?? '')),
  );
  const recordings: Recording[] = [];
  for (const r of rawRec) {
    const id = String(r['id']);
    const kind = String(r['kind']);
    const lang = String(r['lang']);
    const assetId = String(r['assetId'] ?? '');
    const durationSec = Number(r['durationSec']);
    if (!(RECORDING_KINDS as readonly string[]).includes(kind)) {
      err(mFile, id, `unknown kind "${kind}"`);
      continue;
    }
    if (!(LANG_CODES as readonly string[]).includes(lang) && lang !== 'mixed') {
      err(mFile, id, `unknown lang "${lang}"`);
      continue;
    }
    if (!(durationSec > 0)) err(mFile, id, 'durationSec must be positive');
    if (opts.assetIds && !opts.assetIds.has(assetId)) {
      err(mFile, id, `assetId "${assetId}" is not in the assets manifest`);
    }
    const labels: CitationLabel[] = [];
    const labelFile = `recordings/labels/${id}.csv`;
    const hasLabels = existsSync(path.join(dir, labelFile));
    const segments: Segment[] = [];
    let lastEnd = 0;
    const rawSegs = r['segments'] ?? [];
    if (!Array.isArray(rawSegs)) err(mFile, id, '"segments" must be an array');
    for (const [i, seg] of (Array.isArray(rawSegs) ? (rawSegs as unknown[]) : []).entries()) {
      const where = `segment ${i + 1}`;
      if (!isObj(seg)) {
        err(mFile, id, `${where}: expected an object`);
        continue;
      }
      const { kind: sk, fromSec, toSec } = seg;
      if (typeof sk !== 'string' || !(SEGMENT_KINDS as readonly string[]).includes(sk))
        err(mFile, id, `${where}: unknown kind "${String(sk)}"`);
      else if (typeof fromSec !== 'number' || typeof toSec !== 'number' || !(toSec > fromSec))
        err(mFile, id, `${where}: toSec must be after fromSec`);
      else if (fromSec < lastEnd)
        err(mFile, id, `${where}: segments must be in order and not overlap`);
      else if (toSec > durationSec) err(mFile, id, `${where}: ends past the end of the recording`);
      else {
        segments.push({ kind: sk as Segment['kind'], fromSec, toSec });
        lastEnd = toSec;
      }
    }
    if (kind !== 'service' && segments.length > 0)
      err(mFile, id, 'only service recordings have segments');
    if (hasLabels && (kind === 'worship' || kind === 'announcement')) {
      err(mFile, id, 'negative recordings (worship, announcement) must not have citation labels');
    } else if (hasLabels) {
      let last = -1;
      for (const [i, l] of readCsv(labelFile).entries()) {
        const row = `row ${i + 2}`;
        const endTime = parseTime(l['end_time'] ?? '');
        const lref = ref(labelFile, row, l['ref'] ?? '');
        const llang = l['lang'] ?? '';
        const lkind = l['kind'] ?? '';
        if (endTime === null) err(labelFile, row, `bad end_time "${l['end_time']}"`);
        else if (endTime < last) err(labelFile, row, 'labels must be in time order');
        else if (endTime > durationSec)
          err(labelFile, row, 'end_time is past the end of the recording');
        if (!(LANG_CODES as readonly string[]).includes(llang))
          err(labelFile, row, `unknown lang "${llang}"`);
        if (!(LABEL_KINDS as readonly string[]).includes(lkind))
          err(labelFile, row, `unknown kind "${lkind}"`);
        if (endTime !== null && lref) {
          last = endTime;
          labels.push({
            endTime,
            spoken: l['spoken'] ?? '',
            ref: lref,
            lang: llang as LangCode,
            kind: lkind as CitationLabel['kind'],
            notes: l['notes'] ?? '',
          });
        }
      }
    } else if (kind === 'sermon') {
      err(mFile, id, `sermon has no labels file ${labelFile}`);
    }
    let referenceTranscript: Recording['referenceTranscript'];
    const rt = r['referenceTranscript'];
    if (rt !== undefined) {
      if (
        !isObj(rt) ||
        typeof rt['file'] !== 'string' ||
        typeof rt['fromSec'] !== 'number' ||
        typeof rt['toSec'] !== 'number'
      ) {
        err(mFile, id, 'referenceTranscript needs file, fromSec and toSec');
      } else if (!(rt['toSec'] > rt['fromSec'])) {
        err(mFile, id, 'reference transcript toSec must be after fromSec');
      } else if (rt['toSec'] > durationSec) {
        err(mFile, id, 'reference transcript ends past the end of the recording');
      } else {
        const text = readText(`recordings/transcripts/${rt['file']}`);
        if (text !== null)
          referenceTranscript = { text, fromSec: rt['fromSec'], toSec: rt['toSec'] };
      }
    }
    const asrTranscripts: AsrTranscript[] = [];
    const rawAsr = r['asrTranscripts'] ?? [];
    if (!Array.isArray(rawAsr)) err(mFile, id, '"asrTranscripts" must be an array');
    for (const a of Array.isArray(rawAsr) ? (rawAsr as unknown[]) : []) {
      if (!isObj(a) || typeof a['file'] !== 'string') {
        err(mFile, id, 'each asrTranscripts entry needs a file');
        continue;
      }
      const aFile = `recordings/asr/${a['file']}`;
      const json = readJson(aFile);
      if (json === undefined) continue;
      const rawCues = isObj(json) ? json['cues'] : undefined;
      const engine = isObj(json) && typeof json['engine'] === 'string' ? json['engine'] : '';
      if (!Array.isArray(rawCues) || !engine) {
        err(aFile, '-', 'expected an object with "engine" and a "cues" array');
        continue;
      }
      const cues: AsrTranscript['cues'] = [];
      let last = 0;
      for (const [i, c] of (rawCues as unknown[]).entries()) {
        const [fromSec, toSec, text] = Array.isArray(c) ? (c as unknown[]) : [];
        if (typeof fromSec !== 'number' || typeof toSec !== 'number' || typeof text !== 'string') {
          err(aFile, `cue ${i + 1}`, 'expected [fromSec, toSec, text]');
        } else if (toSec < fromSec || fromSec < last - 0.01 || toSec > durationSec + 1) {
          err(aFile, `cue ${i + 1}`, 'cues must be in order and within the recording');
        } else {
          cues.push({ fromSec, toSec, text });
          last = fromSec;
        }
      }
      asrTranscripts.push({ engine, cues });
    }
    recordings.push({
      id,
      kind: kind as RecordingKind,
      title: String(r['title'] ?? ''),
      date: String(r['date'] ?? ''),
      lang: lang as Recording['lang'],
      durationSec,
      assetId,
      ...(typeof r['source'] === 'string' ? { source: r['source'] } : {}),
      segments,
      labels,
      ...(referenceTranscript ? { referenceTranscript } : {}),
      asrTranscripts,
    });
  }

  return {
    fixtures: {
      phrases,
      partials,
      negatives,
      versification: { chapterCounts, mapping, presence },
      recordings,
    },
    errors,
  };
}

/** Accepts seconds ("754.2"), "m:ss(.s)" or "h:mm:ss(.s)"; minutes and seconds after a colon are 0-59. */
export function parseTime(s: string): number | null {
  if (!/^\d+(:\d{2}){0,2}(\.\d+)?$/.test(s)) return null;
  const [first = '', ...rest] = s.split(':');
  let total = Number(first);
  for (const part of rest) {
    if (!(Number(part) < 60)) return null;
    total = total * 60 + Number(part);
  }
  return total;
}
