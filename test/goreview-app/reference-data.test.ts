import { describe, expect, it, vi } from 'vitest';
import type { KeyValueArea } from '../../packages/repository-sync/src';
import { createPublicReferenceFetch, parseFrenchStringTable, parseQuotedStringExport } from '../../packages/goreview/app/referenceData';

const BASE = 'https://huggingface.co/datasets/GoLearn/language-store/resolve/51d635c90349e8bcc4996c2c292bdce326b7ea9e/';

function memoryArea(): KeyValueArea {
  const rows = new Map<string, unknown>();
  return {
    async get(keys) {
      const wanted = keys === undefined ? [...rows.keys()] : Array.isArray(keys) ? keys : [keys];
      const found: Record<string, unknown> = {};
      for (const key of wanted) { if (typeof key !== 'string') continue; const value = rows.get(key); if (value !== undefined) found[key] = value; }
      return found;
    },
    async set(values) { for (const [key, value] of Object.entries(values)) rows.set(key, value); },
    async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) rows.delete(key); },
    async list(prefix) { return [...rows.keys()].filter((key) => key.startsWith(prefix)).sort(); },
  };
}

const noCacheStorage = { async open() { throw new Error('CacheStorage unavailable'); } } as unknown as CacheStorage;

describe('public reference data fetch/cache', () => {
  it('is lazy, GET-only, unauthenticated, persistent across instances, and retryable after an offline miss', async () => {
    const area = memoryArea();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    let online = true;
    const body = JSON.stringify({ schema: 1, id: 'oshb-tanakh', codes: 'oshb', period: 'he-bib', built: 'today',
      source: { label: 'test source', licence: 'CC0', url: 'https://example.test' },
      shards: { alef: { file: 'א.json.gz', bytes: 10, keys: 1 } } });
    const network = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); calls.push({ url, init });
      if (!online) throw new TypeError('offline');
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const first = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area, cacheStorage: noCacheStorage });
    expect(network).not.toHaveBeenCalled();
    const path = 'lexicon/he/biblical/manifest.json';
    expect(await (await first(path)).json()).toEqual(JSON.parse(body));
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init).toMatchObject({ method: 'GET', credentials: 'omit', mode: 'cors' });
    expect(calls[0]?.init?.headers).toBeUndefined();

    const reopened = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area, cacheStorage: noCacheStorage });
    online = false;
    expect(await (await reopened(path)).json()).toEqual(JSON.parse(body));
    expect(calls).toHaveLength(1);
    await expect(reopened('scripture/he/Exod.json')).rejects.toThrow('network unavailable');
    expect(calls).toHaveLength(2);
    online = true;
    expect(await (await reopened('scripture/he/Exod.json')).json()).toEqual(JSON.parse(body));
    expect(calls).toHaveLength(3);
  });

  it('rejects requests outside the pinned root and non-GET/body requests before network access', async () => {
    const network = vi.fn(async () => new Response('{}')) as typeof fetch;
    const get = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, cacheStorage: noCacheStorage });
    await expect(get('../other/file.json')).rejects.toThrow('stay under');
    await expect(get('lexicon/he/manifest.json', { method: 'POST' })).rejects.toThrow('only supports GET');
    await expect(get('lexicon/he/manifest.json', { body: 'private' } as RequestInit)).rejects.toThrow('cannot include a body');
    expect(network).not.toHaveBeenCalled();
    expect(() => createPublicReferenceFetch({ baseUrl: 'https://huggingface.co/datasets/GoLearn/language-store/resolve/main/', fetch: network })).toThrow('40-character revision');
  });

  it('does not cache invalid JSON or gzip and asks again on retry', async () => {
    const area = memoryArea();
    let jsonAttempts = 0;
    const network = vi.fn(async (input: RequestInfo | URL) => String(input).endsWith('.json')
      ? new Response(++jsonAttempts === 1 ? '{' : '{"ok":true}', { status: 200 })
      : new Response(new Uint8Array([0x1f, 0x8b, 0x00]), { status: 200 })) as typeof fetch;
    const get = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area, cacheStorage: noCacheStorage });
    const json = 'dict/he/other.json';
    await expect(get(json)).rejects.toThrow('JSON is invalid');
    expect(await (await get(json)).json()).toEqual({ ok: true });
    const gzip = 'lexicon/he/biblical/s-00.jsonl.gz';
    await expect(get(gzip)).rejects.toThrow('gzip file is invalid');
    await expect(get(gzip)).rejects.toThrow('gzip file is invalid');
    expect(network).toHaveBeenCalledTimes(4);
  });

  it('does not cache valid JSON with an invalid index schema and recovers on retry', async () => {
    const area = memoryArea();
    let requests = 0;
    const valid = JSON.stringify({ schema: 1, id: 'oshb-tanakh', codes: 'oshb', period: 'he-bib', built: 'today',
      source: { label: 'test source', licence: 'CC0', url: 'https://example.test' },
      shards: { alef: { file: 'א.json.gz', bytes: 10, keys: 1 } } });
    const network = vi.fn(async () => new Response(++requests === 1 ? '{"schema":1}' : valid, { status: 200 })) as typeof fetch;
    const get = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area, cacheStorage: noCacheStorage });
    const path = 'lexicon/he/biblical/manifest.json';
    await expect(get(path)).rejects.toThrow('lexicon manifest is invalid');
    expect(await (await get(path)).json()).toEqual(JSON.parse(valid));
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('removes an older cached malformed manifest and refetches instead of reusing it', async () => {
    const area = memoryArea();
    const valid = JSON.stringify({ schema: 1, id: 'oshb-tanakh', codes: 'oshb', period: 'he-bib', built: 'today',
      source: { label: 'test source', licence: 'CC0', url: 'https://example.test' },
      shards: { alef: { file: 'א.json.gz', bytes: 10, keys: 1 } } });
    const network = vi.fn(async () => new Response(valid, { status: 200 })) as typeof fetch;
    const path = 'lexicon/he/biblical/manifest.json';
    const first = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area, cacheStorage: noCacheStorage });
    await first(path);
    const key = (await area.list('goreview:public-reference:v1:'))[0]!;
    const stored = (await area.get(key))[key] as { body: string };
    await area.set({ [key]: { ...stored, body: btoa('{"schema":1}') } });
    const reopened = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area, cacheStorage: noCacheStorage });
    expect(await (await reopened(path)).json()).toEqual(JSON.parse(valid));
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('validates dictionary manifest shape before caching the response', async () => {
    const valid = JSON.stringify({ schema: 3, id: 'dict-he', lang: 'he', attribution: 'test', licence: 'CC0', entries: 0,
      builtAt: 'today', hasFrequency: false, buckets: 256, shards: 0, labelSets: [], shardFiles: [] });
    let requests = 0;
    const network = vi.fn(async () => new Response(++requests === 1 ? '{"schema":3}' : valid, { status: 200 })) as typeof fetch;
    const get = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area: memoryArea(), cacheStorage: noCacheStorage });
    const path = 'dict/he/manifest.json';
    await expect(get(path)).rejects.toThrow('dictionary manifest is invalid');
    expect(await (await get(path)).json()).toEqual(JSON.parse(valid));
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('does not cache a lexicon shard whose ID or prefix disagrees with its validated manifest', async () => {
    const manifest = JSON.stringify({ schema: 1, id: 'oshb-tanakh', codes: 'oshb', period: 'he-bib', built: 'today',
      source: { label: 'test source', licence: 'CC0', url: 'https://example.test' },
      shards: { 'א': { file: 'א.json.gz', bytes: 10, keys: 1 } } });
    let shardRequests = 0;
    const network = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/manifest.json')) return new Response(manifest, { status: 200 });
      const shard = shardRequests++ === 0 ? { id: 'wrong-id', shard: 'א' } : { id: 'oshb-tanakh', shard: 'א' };
      return new Response(JSON.stringify(shard), { status: 200, headers: { 'content-encoding': 'gzip' } });
    }) as typeof fetch;
    const get = createPublicReferenceFetch({ baseUrl: BASE, fetch: network, area: memoryArea(), cacheStorage: noCacheStorage });
    await get('lexicon/he/biblical/manifest.json');
    const path = 'lexicon/he/biblical/א.json.gz';
    await expect(get(path)).rejects.toThrow('lexicon shard is invalid');
    expect(await (await get(path)).json()).toEqual({ id: 'oshb-tanakh', shard: 'א' });
    expect(shardRequests).toBe(2);
  });

  it('safely parses generated language source string exports without evaluating TypeScript', () => {
    expect(parseQuotedStringExport('export const WORDS = "one\\ntwo";', 'WORDS')).toBe('one\ntwo');
    const french = `export const FR_FULL = { NOUN: ["a/m", "b/f"].join('\\n'), VERB: ["avoir"].join('\\n'), ADJ: ["beau"].join('\\n'), ADV: ["bien"].join('\\n'), PROPN: ["Paris"].join('\\n'), INTJ: ["ah"].join('\\n'), };`;
    expect(parseFrenchStringTable(french)).toEqual({ NOUN: 'a/m\nb/f', VERB: 'avoir', ADJ: 'beau', ADV: 'bien', PROPN: 'Paris', INTJ: 'ah' });
  });
});
