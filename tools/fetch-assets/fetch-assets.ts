// Downloads large assets listed in assets.manifest.json into .assets/ and checks their SHA-256.
// Usage: node tools/fetch-assets/fetch-assets.ts [--verify] [--manifest <file>] [--out <dir>]
//   --verify  only check files already on disk; download nothing.
//   --check   only validate the manifest itself (used in CI, which does not download assets).
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Asset {
  id: string;
  url: string;
  sha256: string;
  dest: string;
}

export interface Manifest {
  assets: Asset[];
}

export type AssetResult =
  | { id: string; status: 'ok' | 'downloaded' }
  | { id: string; status: 'missing' | 'mismatch' | 'failed'; detail: string };

export async function sha256File(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

export function parseManifest(json: unknown): Manifest {
  const assets = (json as { assets?: unknown }).assets;
  if (!Array.isArray(assets)) throw new Error('manifest: "assets" must be an array');
  const seen = new Set<string>();
  for (const a of assets as Partial<Asset>[]) {
    for (const key of ['id', 'url', 'sha256', 'dest'] as const) {
      if (typeof a[key] !== 'string' || a[key] === '') {
        throw new Error(`manifest: asset ${JSON.stringify(a.id)} is missing "${key}"`);
      }
    }
    if (!/^[0-9a-f]{64}$/.test(a.sha256 as string)) {
      throw new Error(`manifest: asset ${a.id} has a malformed sha256`);
    }
    const dest = path.posix.normalize(a.dest as string);
    if (dest.startsWith('..') || path.isAbsolute(dest)) {
      throw new Error(`manifest: asset ${a.id} dest must stay inside the assets folder`);
    }
    if (seen.has(a.id as string)) throw new Error(`manifest: duplicate asset id ${a.id}`);
    seen.add(a.id as string);
  }
  return { assets: assets as Asset[] };
}

export async function fetchAssets(
  manifest: Manifest,
  outDir: string,
  opts: { verifyOnly?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<AssetResult[]> {
  const doFetch = opts.fetchImpl ?? fetch;
  const results: AssetResult[] = [];
  for (const asset of manifest.assets) {
    const target = path.join(outDir, asset.dest);
    if (existsSync(target)) {
      const actual = await sha256File(target);
      if (actual === asset.sha256) {
        results.push({ id: asset.id, status: 'ok' });
        continue;
      }
      if (opts.verifyOnly) {
        results.push({ id: asset.id, status: 'mismatch', detail: `got ${actual}` });
        continue;
      }
    } else if (opts.verifyOnly) {
      results.push({ id: asset.id, status: 'missing', detail: target });
      continue;
    }
    const tmp = `${target}.part`;
    try {
      const res = await doFetch(asset.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(tmp, Buffer.from(await res.arrayBuffer()));
      const actual = await sha256File(tmp);
      if (actual !== asset.sha256) {
        await rm(tmp, { force: true });
        results.push({ id: asset.id, status: 'mismatch', detail: `got ${actual}` });
        continue;
      }
      await rename(tmp, target);
      results.push({ id: asset.id, status: 'downloaded' });
    } catch (err) {
      await rm(tmp, { force: true });
      results.push({ id: asset.id, status: 'failed', detail: String(err) });
    }
  }
  return results;
}

async function main(argv: string[]): Promise<number> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const arg = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const manifestPath = arg('--manifest') ?? path.join(here, 'assets.manifest.json');
  const outDir = arg('--out') ?? path.resolve(here, '../../.assets');
  const manifest = parseManifest(JSON.parse(await readFile(manifestPath, 'utf8')));
  if (argv.includes('--check')) {
    console.log(`manifest ok: ${manifest.assets.length} assets listed`);
    return 0;
  }
  const results = await fetchAssets(manifest, outDir, { verifyOnly: argv.includes('--verify') });
  for (const r of results) {
    console.log(`${r.status.padEnd(10)} ${r.id}${'detail' in r ? `  (${r.detail})` : ''}`);
  }
  const bad = results.filter((r) => r.status !== 'ok' && r.status !== 'downloaded');
  console.log(`${results.length - bad.length}/${results.length} assets ok in ${outDir}`);
  return bad.length === 0 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
