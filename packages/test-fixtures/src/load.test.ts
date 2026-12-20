import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA_DIR, PHRASE_CATEGORIES, loadFixtures, parseTime } from './load.ts';

describe('the checked-in fixture corpus', () => {
  const { fixtures, errors } = loadFixtures();

  it('is valid', () => {
    expect(errors).toEqual([]);
  });

  it('meets the step 1 minimums', () => {
    expect(fixtures.phrases.length).toBeGreaterThanOrEqual(300);
    const categories = new Set(fixtures.phrases.map((p) => p.category));
    for (const c of PHRASE_CATEGORIES) expect(categories).toContain(c);
    expect(fixtures.partials.length).toBeGreaterThanOrEqual(10);
    expect(fixtures.negatives.length).toBeGreaterThanOrEqual(10);
    expect(fixtures.versification.mapping.length).toBeGreaterThan(0);
  });

  it('has the spec example of a growing partial', () => {
    const g = fixtures.partials.find((p) => p.revisions.includes('romans eight twenty eight'));
    expect(g?.final).toEqual([{ book: 'ROM', chapter: 8, verse: 28 }]);
  });
});

describe('validation', () => {
  function corpusWith(edit: (dir: string) => void): string[] {
    const dir = mkdtempSync(path.join(tmpdir(), 'fixtures-'));
    cpSync(DEFAULT_DATA_DIR, dir, { recursive: true });
    edit(dir);
    return loadFixtures({ dataDir: dir, assetIds: new Set(['sermon-a-wav']) }).errors;
  }

  it('reports bad phrases, missing context and duplicate ids', () => {
    const errors = corpusWith((dir) => {
      writeFileSync(
        path.join(dir, 'phrases/citation-phrases.csv'),
        'id,spoken,expected,context,category,notes\n' +
          'P1,john twenty two one,JHN 22:1,,book-ch-vs,\n' +
          'P2,verse four,JHN 3:4,,context-verse,\n' +
          'P2,john three,JHN 3,,whole-chapter,\n',
      );
    });
    expect(errors.filter((e) => e.startsWith('phrases/'))).toEqual([
      'phrases/citation-phrases.csv: P2: duplicate id',
      'phrases/citation-phrases.csv: P1: JHN 22:1: JHN has no chapter 22',
      'phrases/citation-phrases.csv: P2: category context-verse needs a context',
    ]);
  });

  it('checks recordings against the assets manifest and their labels', () => {
    const errors = corpusWith((dir) => {
      writeFileSync(
        path.join(dir, 'recordings/manifest.json'),
        JSON.stringify({
          recordings: [
            {
              id: 'sermon-a',
              kind: 'sermon',
              title: 't',
              date: '2026-12-13',
              lang: 'en',
              durationSec: 600,
              assetId: 'sermon-a-wav',
            },
            {
              id: 'sermon-b',
              kind: 'sermon',
              title: 't',
              date: '2026-12-13',
              lang: 'en',
              durationSec: 600,
              assetId: 'missing',
            },
            {
              id: 'service-c',
              kind: 'service',
              title: 't',
              date: '2026-12-13',
              lang: 'mixed',
              durationSec: 600,
              assetId: 'sermon-a-wav',
              segments: [
                { kind: 'worship', fromSec: 0, toSec: 300 },
                { kind: 'sermon', fromSec: 200, toSec: 500 },
                { kind: 'sermon', fromSec: 500, toSec: 700 },
              ],
            },
          ],
        }),
      );
      writeFileSync(
        path.join(dir, 'recordings/labels/sermon-a.csv'),
        'end_time,spoken,ref,lang,kind,notes\n' +
          '1:30,john three sixteen,JHN 3:16,en,explicit,\n' +
          '1:00,romans eight,ROM 8,en,explicit,out of order\n' +
          '2:00,yohane ti abiesa,JHN 3,twi-asante,explicit,\n',
      );
    });
    expect(errors).toEqual([
      'recordings/labels/sermon-a.csv: row 3: labels must be in time order',
      'recordings/manifest.json: sermon-b: assetId "missing" is not in the assets manifest',
      'recordings/manifest.json: sermon-b: sermon has no labels file recordings/labels/sermon-b.csv',
      'recordings/manifest.json: service-c: segment 2: segments must be in order and not overlap',
      'recordings/manifest.json: service-c: segment 3: ends past the end of the recording',
    ]);
  });
});

describe('malformed fixtures', () => {
  function errorsWith(edit: (dir: string) => void): string[] {
    const dir = mkdtempSync(path.join(tmpdir(), 'fixtures-'));
    cpSync(DEFAULT_DATA_DIR, dir, { recursive: true });
    edit(dir);
    return loadFixtures({ dataDir: dir }).errors;
  }

  it('reports missing files instead of throwing', () => {
    const errors = errorsWith((dir) => {
      rmSync(path.join(dir, 'versification/kjv-chapters.json'));
      rmSync(path.join(dir, 'phrases/citation-phrases.csv'));
    });
    expect(errors).toContain('versification/kjv-chapters.json: -: cannot read: ENOENT');
    expect(errors).toContain('phrases/citation-phrases.csv: -: cannot read: ENOENT');
  });

  it('reports invalid JSON instead of throwing', () => {
    const errors = errorsWith((dir) =>
      writeFileSync(path.join(dir, 'recordings/manifest.json'), '{"recordings": ['),
    );
    expect(errors.some((e) => e.startsWith('recordings/manifest.json: -: invalid JSON'))).toBe(
      true,
    );
  });

  it('reports wrong shapes instead of throwing', () => {
    const errors = errorsWith((dir) => {
      writeFileSync(
        path.join(dir, 'partials/growing-partials.json'),
        JSON.stringify({
          sequences: [
            { id: 'G1', revisions: ['a', 'b'], final: 'ROM 8:28', mustNotShow: [] },
            { id: 'G2', revisions: ['a', 2] },
            'junk',
          ],
        }),
      );
      writeFileSync(path.join(dir, 'versification/cases.json'), JSON.stringify({ mapping: 3 }));
      writeFileSync(
        path.join(dir, 'recordings/manifest.json'),
        JSON.stringify({
          recordings: [
            null,
            {
              id: 'R1',
              kind: 'service',
              lang: 'en',
              durationSec: 60,
              assetId: 'x',
              segments: [null, { kind: 'sermon', fromSec: 0, toSec: 10 }],
              referenceTranscript: { file: 7 },
            },
          ],
        }),
      );
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        'partials/growing-partials.json: G1: "final" and "mustNotShow" must be arrays of references',
        'partials/growing-partials.json: G2: needs at least two revisions (strings)',
        'partials/growing-partials.json: sequences[2]: expected an object',
        'versification/cases.json: -: expected an object with a "mapping" array',
        'versification/cases.json: -: expected an object with a "presence" array',
        'recordings/manifest.json: recordings[0]: expected an object',
        'recordings/manifest.json: R1: segment 1: expected an object',
        'recordings/manifest.json: R1: referenceTranscript needs file, fromSec and toSec',
      ]),
    );
  });
});

describe('parseTime', () => {
  it.each([
    ['754.2', 754.2],
    ['12:34', 754],
    ['1:02:03.5', 3723.5],
  ])('%s is %d s', (s, n) => expect(parseTime(s)).toBeCloseTo(n));
  it.each(['12m', '12:99', '1:60:60', '1:5', '12:60.5', ''])('rejects "%s"', (s) =>
    expect(parseTime(s)).toBeNull(),
  );
});
