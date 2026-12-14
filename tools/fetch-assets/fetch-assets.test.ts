import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fetchAssets, parseManifest } from './fetch-assets.ts';

const body = Buffer.from('in the beginning');
const sha = createHash('sha256').update(body).digest('hex');
const fakeFetch = (async () => new Response(body)) as typeof fetch;
const asset = { id: 'a', url: 'https://example.invalid/a.bin', sha256: sha, dest: 'sub/a.bin' };

describe('fetch-assets', () => {
  it('downloads, checks the hash, then reports ok on the next run', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'assets-'));
    const m = parseManifest({ assets: [asset] });
    expect(await fetchAssets(m, dir, { fetchImpl: fakeFetch })).toEqual([
      { id: 'a', status: 'downloaded' },
    ]);
    expect(await readFile(path.join(dir, 'sub/a.bin'))).toEqual(body);
    expect(await fetchAssets(m, dir, { verifyOnly: true })).toEqual([{ id: 'a', status: 'ok' }]);
  });

  it('rejects a download whose hash does not match and leaves nothing behind', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'assets-'));
    const m = parseManifest({ assets: [{ ...asset, sha256: '0'.repeat(64) }] });
    const [r] = await fetchAssets(m, dir, { fetchImpl: fakeFetch });
    expect(r?.status).toBe('mismatch');
    expect(existsSync(path.join(dir, 'sub/a.bin'))).toBe(false);
    expect(existsSync(path.join(dir, 'sub/a.bin.part'))).toBe(false);
  });

  it('flags a missing or tampered file in verify mode', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'assets-'));
    const m = parseManifest({ assets: [asset] });
    expect((await fetchAssets(m, dir, { verifyOnly: true }))[0]?.status).toBe('missing');
    await fetchAssets(m, dir, { fetchImpl: fakeFetch });
    await writeFile(path.join(dir, 'sub/a.bin'), 'tampered');
    expect((await fetchAssets(m, dir, { verifyOnly: true }))[0]?.status).toBe('mismatch');
  });

  it('rejects bad manifests', () => {
    expect(() => parseManifest({})).toThrow(/assets/);
    expect(() => parseManifest({ assets: [{ ...asset, sha256: 'abc' }] })).toThrow(/sha256/);
    expect(() => parseManifest({ assets: [{ ...asset, dest: '../x' }] })).toThrow(/inside/);
    expect(() => parseManifest({ assets: [asset, asset] })).toThrow(/duplicate/);
  });
});
