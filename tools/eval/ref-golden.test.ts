// Golden tests for scripture/ref on the step 1 fixtures (step 2 "done when": 95%+ of the phrase
// list parses correctly, under 5 ms per segment). Run `pnpm eval:ref` for the full report.
import { loadFixtures } from '@sanctuary-cast/test-fixtures';
import { describe, expect, it } from 'vitest';
import { evaluate, formatReport } from './ref-eval.ts';

const { fixtures, errors } = loadFixtures();
const report = evaluate(fixtures);
const why = formatReport(report).join('\n');

describe('scripture/ref on the fixture corpus', () => {
  it('loads the fixtures', () => expect(errors).toEqual([]));

  it('parses at least 95% of the phrase list', () => {
    expect(report.phrases.correct / report.phrases.total, why).toBeGreaterThanOrEqual(0.95);
  });

  it('meets 95% in every phrase category with 10 or more phrases', () => {
    for (const [category, [ok, n]] of Object.entries(report.phrases.byCategory)) {
      if (n >= 10) expect(ok / n, `${category}\n${why}`).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('never shows a wrong provisional reference in the growing partials', () => {
    expect(report.partials.failures, why).toEqual([]);
  });

  it('finds nothing in the text negatives (and does find the gated real citations)', () => {
    expect(report.negatives.failures, why).toEqual([]);
  });

  it('reads at least 85% of the labelled sermon citations exactly', () => {
    expect(report.labels.correct / report.labels.total, why).toBeGreaterThanOrEqual(0.85);
  });

  it('finds at least 80% of the labelled citations in the machine transcripts', () => {
    expect(report.asr.found / report.asr.labels, why).toBeGreaterThanOrEqual(0.8);
  });

  it('parses a segment in under 5 ms', () => {
    expect(report.timing.p99Ms, why).toBeLessThan(5);
  });
});
