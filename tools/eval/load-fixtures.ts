// Loads every fixture and prints counts (step 1 "done when"). Exits 1 if any fixture is invalid.
// Usage: node tools/eval/load-fixtures.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatRef, loadFixtures, type Fixtures } from '@sanctuary-cast/test-fixtures';

const CITATION_TARGET = 200; // docs/09-testing.md: 200+ labelled citations by step 20

export function summarize(f: Fixtures): string[] {
  const tally = <T>(items: T[], key: (t: T) => string): string =>
    Object.entries(
      items.reduce<Record<string, number>>((acc, t) => {
        acc[key(t)] = (acc[key(t)] ?? 0) + 1;
        return acc;
      }, {}),
    )
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(', ') || 'none';
  const minutes = (sec: number): string => `${(sec / 60).toFixed(1)} min`;
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  const labels = f.recordings.flatMap((r) => r.labels);
  const segSec = (kind: string): number =>
    sum(
      f.recordings.flatMap((r) =>
        r.segments.filter((s) => s.kind === kind).map((s) => s.toSec - s.fromSec),
      ),
    );
  const rt = f.recordings.flatMap((r) => (r.referenceTranscript ? [r.referenceTranscript] : []));
  return [
    `Citation phrases:        ${f.phrases.length}  (${tally(f.phrases, (p) => p.category)})`,
    `  distinct references:   ${new Set(f.phrases.map((p) => formatRef(p.expected))).size}`,
    `Growing partials:        ${f.partials.length} sequences, ${sum(f.partials.map((p) => p.revisions.length))} revisions`,
    `Text negatives:          ${f.negatives.length}  (${tally(f.negatives, (n) => `${n.source}/${n.expect}`)})`,
    `Versification:           ${Object.keys(f.versification.chapterCounts).length} books, ${f.versification.mapping.length} mapping cases, ${f.versification.presence.length} presence cases, ${[...f.versification.mapping, ...f.versification.presence].filter((c) => !c.verified).length} still unverified`,
    `Recordings:              ${f.recordings.length}  (${tally(f.recordings, (r) => r.kind)}), ${minutes(sum(f.recordings.map((r) => r.durationSec)))}`,
    `  segments marked:       sermon ${minutes(segSec('sermon'))}, worship ${minutes(segSec('worship'))}, announcements ${minutes(segSec('announcement'))}`,
    `Labelled citations:      ${labels.length} of ${CITATION_TARGET} target  (${tally(labels, (l) => `${l.lang}/${l.kind}`)})`,
    `Reference transcripts:   ${rt.length}, ${minutes(sum(rt.map((t) => t.toSec - t.fromSec)))}`,
    `ASR transcripts:         ${f.recordings.reduce((n, r) => n + r.asrTranscripts.length, 0)}, ${sum(f.recordings.flatMap((r) => r.asrTranscripts.map((a) => a.cues.length)))} cues (machine output, not hand-checked)`,
  ];
}

function main(): number {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const assets = JSON.parse(
    readFileSync(path.join(root, 'tools/fetch-assets/assets.manifest.json'), 'utf8'),
  ) as { assets: { id: string }[] };
  const { fixtures, errors } = loadFixtures({ assetIds: new Set(assets.assets.map((a) => a.id)) });
  for (const line of summarize(fixtures)) console.log(line);
  if (errors.length > 0) {
    console.error(`\n${errors.length} fixture problem(s):`);
    for (const e of errors) console.error(`  ${e}`);
    return 1;
  }
  console.log('\nAll fixtures valid.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
