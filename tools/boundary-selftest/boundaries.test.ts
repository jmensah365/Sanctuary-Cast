// Proves the module-boundary lint actually fails on forbidden imports (step 0 "done when").
// Each fixture is a tiny fake repo; depcruise runs on it with the real config.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const depcruiseBin = path.join(root, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
const config = path.join(root, '.dependency-cruiser.cjs');

interface Violation {
  from: string;
  to: string;
  rule: { name: string };
}

function cruise(fixture: string): Violation[] {
  const cwd = path.join(here, 'fixtures', fixture);
  let out: string;
  try {
    out = execFileSync(
      process.execPath,
      [depcruiseBin, 'packages', '--config', config, '-T', 'json'],
      {
        cwd,
        encoding: 'utf8',
      },
    );
  } catch (err) {
    // depcruise exits non-zero when it finds violations; the JSON is still on stdout.
    out = (err as { stdout: string }).stdout;
  }
  return (JSON.parse(out) as { summary: { violations: Violation[] } }).summary.violations;
}

describe('module boundary lint', () => {
  it('passes a fixture that follows the rules', () => {
    expect(cruise('good')).toEqual([]);
  });

  it('fails each deliberate cross-module import', () => {
    const found = cruise('bad').map((v) => `${v.rule.name}: ${v.from} -> ${v.to}`);
    const expected = [
      'contracts-has-no-deps: packages/contracts/src/index.ts -> packages/kernel/src/index.ts',
      'kernel-only-contracts: packages/kernel/src/index.ts -> packages/store/src/index.ts',
      'pure-module-only-core: packages/scripture/src/ref/index.ts -> packages/store/src/index.ts',
      'pure-module-no-platform: packages/output/src/model/index.ts -> fs',
      'no-cross-feature-module: packages/service/src/queue/index.ts -> packages/service/src/service/index.ts',
      'no-cross-package-relative: packages/scripture/src/ref/index.ts -> packages/store/src/index.ts',
      'feature-package-only-core: packages/scripture/src/ref/index.ts -> packages/store/src/index.ts',
    ];
    for (const line of expected) expect(found).toContain(line);
  });
});
