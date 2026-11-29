/**
 * The Chrome Web Store allows one `manifest.json` in a package, so the extension builds ship their data indexes as `index-manifest.json`
 * (src/dict/manifest-name.ts). The decision is made from the URL: the extension's own files are renamed, hosted ones never.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dataManifestUrl, withDataManifestNames } from '../../src/dict/manifest-name';
import { renameDataManifests } from '../../packages/golearn-extension/manifestNames';

const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/';
const HOSTED = 'https://rookie2401.github.io/go-v0/';
const temporary: string[] = [];
afterEach(() => { for (const d of temporary.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('dataManifestUrl', () => {
  it("renames the extension's own data indexes: a chrome-extension address and a relative path", () => {
    expect(dataManifestUrl(`${EXT}app/dict/sq/manifest.json`, true)).toBe(`${EXT}app/dict/sq/index-manifest.json`);
    expect(dataManifestUrl(`${EXT}app/dict/sq/forms/manifest.json`, true)).toBe(`${EXT}app/dict/sq/forms/index-manifest.json`);
    expect(dataManifestUrl(`${EXT}lexicon/ru/standard/manifest.json?x=1`, true)).toBe(`${EXT}lexicon/ru/standard/index-manifest.json?x=1`);
    expect(dataManifestUrl('./lexicon/he/biblical/manifest.json', true)).toBe('./lexicon/he/biblical/index-manifest.json');
    expect(dataManifestUrl('lexicon/he/biblical/manifest.json', true)).toBe('lexicon/he/biblical/index-manifest.json');
  });
  it('never renames a hosted address, in either build', () => {
    for (const build of [true, false]) {
      expect(dataManifestUrl(`${HOSTED}dict/ru/manifest.json`, build)).toBe(`${HOSTED}dict/ru/manifest.json`);
      expect(dataManifestUrl('http://localhost:5198/dict/sq/forms/manifest.json', build)).toBe('http://localhost:5198/dict/sq/forms/manifest.json');
    }
  });
  it("leaves everything alone in a web build, and never touches the extension's own root manifest", () => {
    expect(dataManifestUrl(`${EXT}app/dict/sq/manifest.json`, false)).toBe(`${EXT}app/dict/sq/manifest.json`);
    expect(dataManifestUrl(`${EXT}manifest.json`, true)).toBe(`${EXT}manifest.json`);
    expect(dataManifestUrl('manifest.json', true)).toBe('manifest.json');
    expect(dataManifestUrl('/manifest.json', true)).toBe('/manifest.json');
    expect(dataManifestUrl(`${EXT}app/dict/sq/s-00.json`, true)).toBe(`${EXT}app/dict/sq/s-00.json`);
  });
  it("treats an http address as the package's own only when the caller says so (the harness page)", () => {
    expect(dataManifestUrl('http://localhost:4000/dist/lexicon/ko/standard/manifest.json', true, true)).toBe('http://localhost:4000/dist/lexicon/ko/standard/index-manifest.json');
  });
});

describe('withDataManifestNames', () => {
  it('asks for the packaged name only for the own files of an extension build', async () => {
    const seen: string[] = [];
    const inner = (async (u: RequestInfo | URL) => { seen.push(String(u)); return new Response('{}'); }) as typeof fetch;
    const f = withDataManifestNames(inner, true);
    await f(`${EXT}app/dict/sq/manifest.json`);
    await f(`${HOSTED}dict/de/manifest.json`);
    await f(new URL(`${EXT}lexicon/el/modern/manifest.json`));
    expect(seen).toEqual([`${EXT}app/dict/sq/index-manifest.json`, `${HOSTED}dict/de/manifest.json`, `${EXT}lexicon/el/modern/index-manifest.json`]);
    expect(withDataManifestNames(inner, false)).toBe(inner);
  });
});

describe('the background shard fetch', { timeout: 90_000 }, () => {
  const run = async (flag: boolean | undefined): Promise<{ keys: string[]; seen: string[] }> => {
    vi.resetModules();
    if (flag !== undefined) vi.stubGlobal('__GOLEARN_EXTENSION_BUILD__', flag);
    const { createShardFetch } = await import('../../packages/golearn-extension/src/background/gloss');
    const keys: string[] = [];
    const seen: string[] = [];
    for (const base of [`${EXT}app/`, HOSTED]) {
      const rows = new Map<string, unknown>();
      const area = { get: async (k: string) => ({ [k]: rows.get(k) }), set: async (o: Record<string, unknown>) => { for (const [k, v] of Object.entries(o)) { rows.set(k, v); keys.push(k); } } } as never;
      const doFetch = (async (u: RequestInfo | URL) => { seen.push(String(u)); return new Response('{"id":"x"}'); }) as typeof fetch;
      await createShardFetch(area, base, doFetch)(`${base}dict/sq/manifest.json`);
    }
    return { keys, seen };
  };
  afterEach(() => { vi.unstubAllGlobals(); });
  it("an extension build asks for index-manifest.json at its own folder and manifest.json at a hosted one, and stores under the dictionary's own name either way", async () => {
    const r = await run(true);
    expect(r.seen).toEqual([`${EXT}app/dict/sq/index-manifest.json`, `${HOSTED}dict/sq/manifest.json`]);
    expect(r.keys).toEqual(['pack:shard:dict/sq/manifest', 'pack:shard:dict/sq/manifest']);
  });
  it('a web build asks for manifest.json everywhere', async () => {
    const r = await run(undefined);
    expect(r.seen).toEqual([`${EXT}app/dict/sq/manifest.json`, `${HOSTED}dict/sq/manifest.json`]);
  });
});

describe('renameDataManifests', () => {
  it('renames every manifest.json below a folder and nothing else', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'golearn-rename-'));
    temporary.push(root);
    for (const f of ['sq/manifest.json', 'sq/forms/manifest.json', 'sq/full/manifest.json', 'sq/reverse/manifest.json', 'sq/s-00.json', 'sq/forms/f-00.json']) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.writeFileSync(path.join(root, f), '{}');
    }
    expect(renameDataManifests(root)).toBe(4);
    expect(renameDataManifests(path.join(root, 'absent'))).toBe(0);
    const left: string[] = [];
    const walk = (d: string): void => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else left.push(path.relative(root, p).split(path.sep).join('/')); } };
    walk(root);
    expect(left.sort()).toEqual(['sq/forms/f-00.json', 'sq/forms/index-manifest.json', 'sq/full/index-manifest.json', 'sq/index-manifest.json', 'sq/reverse/index-manifest.json', 'sq/s-00.json']);
  });
});
