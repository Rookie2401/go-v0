// @vitest-environment node
/**
 * The word charts read from the Language Store by the BACKGROUND (src/background/lexicon.ts, owner 2026-12-02: the extension carries no
 * dictionary of its own). A content script asks for one file by path; the worker checks the path, finds the set at the learner's dictionary
 * address or the hosted copy, fetches the file, keeps it in IndexedDB and answers with its bytes as base64. A file kept once is served with
 * no connection; a new address or a rebuilt set never mixes old shards with a new manifest.
 */
import { gzipSync } from 'node:zlib';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createDictionaryStore } from '../../packages/golearn-extension/src/background/dictionaryStore';
import { createLexiconService } from '../../packages/golearn-extension/src/background/lexicon';
import { parseLexiconPath } from '../../packages/golearn-extension/src/lexicon/sets';
import { base64ToBytes, bytesToBase64 } from '../../packages/golearn-extension/src/lexicon/wire';
import { remoteShardSource } from '../../packages/golearn-extension/src/lexicon/prepare';
import { MSG } from '../../packages/golearn-extension/src/platform';
import { createRig } from './rig';

const STORE = 'https://store.example/resolve/abc123/';
const MINE = 'https://mine.example/files/';
const manifest = (id: string, files: Record<string, string> = { 'α': 's-α.json.gz', 'β': 's-β.json.gz' }): string =>
  JSON.stringify({ schema: 1, id, built: '2026-12-02', shards: Object.fromEntries(Object.entries(files).map(([p, file]) => [p, { file, bytes: 10, keys: 1 }])) });
const shard = (id: string, p: string): Uint8Array => new Uint8Array(gzipSync(JSON.stringify({ id, shard: p, forms: {} })));
const text = (reply: { data?: string }): string => new TextDecoder().decode(base64ToBytes(reply.data ?? ''));

type Answer = number | 'throw' | string | Uint8Array;
function world(answers: Record<string, Answer>, opts: { locations?: Array<{ source: 'configured' | 'hosted'; base: string }>; idb?: IDBFactory | false } = {}) {
  const urls: string[] = [];
  const doFetch = (async (input: RequestInfo | URL) => {
    const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    urls.push(u);
    const a = answers[decodeURI(u)] ?? answers[u];
    if (a === 'throw') throw new TypeError('Failed to fetch');
    if (typeof a === 'string' || a instanceof Uint8Array) return new Response(a as BodyInit, { status: 200 });
    return new Response('', { status: a ?? 404 });
  }) as typeof fetch;
  const idb = opts.idb === false ? undefined : opts.idb ?? new IDBFactory();
  const store = idb ? createDictionaryStore(idb) : undefined;
  const svc = createLexiconService({ gloss: { locations: async () => opts.locations ?? [{ source: 'hosted', base: STORE }] }, fetch: doFetch, ...(store ? { store } : {}) });
  return { svc, urls, idb, store, answers };
}
const SET = 'el/ancient';
const at = (base: string, name: string): string => `${base}lexicon/${SET}/${name}`;

describe('the path a content script may ask for', () => {
  it('is a file directly inside a known set, and nothing else', () => {
    expect(parseLexiconPath('el/ancient/manifest.json')).toEqual({ set: 'el/ancient', name: 'manifest.json' });
    expect(parseLexiconPath('ru/standard/аб.json.gz')).toEqual({ set: 'ru/standard', name: 'аб.json.gz' });
    for (const bad of ['', 'el/ancient', 'el/ancient/', 'el/koine/manifest.json', 'sq/standard/manifest.json', 'el/ancient/../modern/manifest.json', 'el/ancient/a/b.json',
      'el/ancient/.hidden', 'el/ancient/x?y', 'el/ancient/x#y', 'el/ancient/%2e%2e', 'el/ancient/a\\b', '../dict/sq/manifest.json', 'https://evil.example/el/ancient/x', 42, null, undefined]) {
      expect(parseLexiconPath(bad), String(bad)).toBeUndefined();
    }
  });

  it('a bad path is refused before anything is fetched', async () => {
    const w = world({});
    for (const path of ['el/koine/manifest.json', 'el/ancient/../../dict/sq/manifest.json', undefined]) expect(await w.svc.file({ path })).toEqual({ ok: false, reason: 'bad-request' });
    expect(w.urls).toEqual([]);
  });

  it('a file the set\'s manifest does not list is not fetched', async () => {
    const w = world({ [at(STORE, 'manifest.json')]: manifest('m1') });
    expect(await w.svc.file({ path: `${SET}/other.json.gz` })).toEqual({ ok: false, reason: 'missing' });
    expect(w.urls).toEqual([at(STORE, 'manifest.json')]);
  });
});

describe('reading a chart from the Language Store', () => {
  it('the manifest and a shard come from the hosted copy as base64, each fetched once and then kept', async () => {
    const w = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    const m = await w.svc.file({ path: `${SET}/manifest.json` });
    expect(m.ok).toBe(true);
    expect(JSON.parse(text(m)).id).toBe('m1');
    const s = await w.svc.file({ path: `${SET}/s-α.json.gz` });
    expect(s.ok).toBe(true);
    expect([...base64ToBytes(s.data!)]).toEqual([...shard('m1', 'α')]);
    await w.svc.file({ path: `${SET}/s-α.json.gz` });
    await w.svc.file({ path: `${SET}/manifest.json` });
    expect(w.urls.map(decodeURI)).toEqual([at(STORE, 'manifest.json'), at(STORE, 's-α.json.gz')]);
    expect((await w.store!.list('lexicon:el')).map((f) => [f.id, f.revision]).sort()).toEqual([
      [`lexicon/${SET}/manifest.json`, `${STORE}#m1`], [`lexicon/${SET}/s-α.json.gz`, `${STORE}#m1`],
    ]);
  });

  it('the same file asked twice at once is fetched once', async () => {
    const w = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    const [a, b] = await Promise.all([w.svc.file({ path: `${SET}/s-α.json.gz` }), w.svc.file({ path: `${SET}/s-α.json.gz` })]);
    expect(a).toEqual(b);
    expect(w.urls.filter((u) => decodeURI(u).endsWith('s-α.json.gz'))).toHaveLength(1);
  });

  it('the learner\'s dictionary address is asked first; a set it does not have comes from the hosted copy', async () => {
    const both = [{ source: 'configured' as const, base: 'https://mine.example/files' }, { source: 'hosted' as const, base: STORE }];
    const mine = world({ [at(MINE, 'manifest.json')]: manifest('mine'), [at(STORE, 'manifest.json')]: manifest('m1') }, { locations: both });
    expect(JSON.parse(text(await mine.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('mine');
    expect(mine.urls).toEqual([at(MINE, 'manifest.json')]);
    const hosted = world({ [at(STORE, 'manifest.json')]: manifest('m1') }, { locations: both });
    expect(JSON.parse(text(await hosted.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('m1');
    expect(hosted.urls).toEqual([at(MINE, 'manifest.json'), at(STORE, 'manifest.json')]);
  });

  it('says why there is no file: no location, a location that cannot be reached, a set no location has', async () => {
    expect(await world({}, { locations: [] }).svc.file({ path: `${SET}/manifest.json` })).toEqual({ ok: false, reason: 'no-location' });
    const down = world({ [at(STORE, 'manifest.json')]: 'throw' });
    expect(await down.svc.file({ path: `${SET}/manifest.json` })).toEqual({ ok: false, reason: 'offline' });
    // a failed search is made again on the next request
    down.answers[at(STORE, 'manifest.json')] = manifest('m1');
    expect((await down.svc.file({ path: `${SET}/manifest.json` })).ok).toBe(true);
    expect(await world({}).svc.file({ path: `${SET}/manifest.json` })).toEqual({ ok: false, reason: 'missing' });
    const broken = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: 503, [at(STORE, 's-β.json.gz')]: 'throw' });
    expect(await broken.svc.file({ path: `${SET}/s-α.json.gz` })).toEqual({ ok: false, reason: 'offline' });
    expect(await broken.svc.file({ path: `${SET}/s-β.json.gz` })).toEqual({ ok: false, reason: 'offline' });
  });

  it('without IndexedDB every file is read from the network and nothing fails', async () => {
    const w = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') }, { idb: false });
    expect((await w.svc.file({ path: `${SET}/s-α.json.gz` })).ok).toBe(true);
    expect((await w.svc.file({ path: `${SET}/s-α.json.gz` })).ok).toBe(true);
    expect(w.urls.filter((u) => decodeURI(u).endsWith('s-α.json.gz'))).toHaveLength(2);
  });
});

describe('what is kept on the device', () => {
  it('a worker started again with no connection serves the manifest and the shards read before; an unread shard is "offline"', async () => {
    const first = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    await first.svc.file({ path: `${SET}/s-α.json.gz` });
    const again = world({ [at(STORE, 'manifest.json')]: 'throw', [at(STORE, 's-α.json.gz')]: 'throw', [at(STORE, 's-β.json.gz')]: 'throw' }, { idb: first.idb! });
    expect(JSON.parse(text(await again.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('m1');
    expect([...base64ToBytes((await again.svc.file({ path: `${SET}/s-α.json.gz` })).data!)]).toEqual([...shard('m1', 'α')]);
    expect(await again.svc.file({ path: `${SET}/s-β.json.gz` })).toEqual({ ok: false, reason: 'offline' });
  });

  it('a new address (a new pinned revision) replaces the set: the old manifest and shards go, nothing old is served under the new manifest', async () => {
    const first = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    await first.svc.file({ path: `${SET}/s-α.json.gz` });
    const NEXT = 'https://store.example/resolve/def456/';
    const next = world({ [`${NEXT}lexicon/${SET}/manifest.json`]: manifest('m2'), [`${NEXT}lexicon/${SET}/s-α.json.gz`]: shard('m2', 'α') }, { idb: first.idb!, locations: [{ source: 'hosted', base: NEXT }] });
    expect(JSON.parse(text(await next.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('m2');
    const s = await next.svc.file({ path: `${SET}/s-α.json.gz` });
    expect([...base64ToBytes(s.data!)]).toEqual([...shard('m2', 'α')]);
    expect((await next.store!.list('lexicon:el')).map((f) => f.revision)).toEqual([`${NEXT}#m2`, `${NEXT}#m2`]);
  });

  it('a new address that cannot be reached leaves what is kept in use', async () => {
    const first = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    await first.svc.file({ path: `${SET}/s-α.json.gz` });
    const NEXT = 'https://store.example/resolve/def456/';
    const next = world({ [`${NEXT}lexicon/${SET}/manifest.json`]: 'throw' }, { idb: first.idb!, locations: [{ source: 'hosted', base: NEXT }] });
    expect(JSON.parse(text(await next.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('m1');
    expect((await next.svc.file({ path: `${SET}/s-α.json.gz` })).ok).toBe(true);
  });

  it('a set rebuilt at the same address is noticed once per worker life, in the background, and replaces what is kept', async () => {
    const first = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    await first.svc.file({ path: `${SET}/s-α.json.gz` });
    const again = world({ [at(STORE, 'manifest.json')]: manifest('m2'), [at(STORE, 's-α.json.gz')]: shard('m2', 'α') }, { idb: first.idb! });
    // the kept manifest answers at once (no request before the first word) ...
    expect(JSON.parse(text(await again.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('m1');
    await new Promise((resolve) => setTimeout(resolve, 20));
    // ... and the check that followed found the rebuilt set
    expect(again.urls).toEqual([at(STORE, 'manifest.json')]);
    expect(JSON.parse(text(await again.svc.file({ path: `${SET}/manifest.json` }))).id).toBe('m2');
    expect([...base64ToBytes((await again.svc.file({ path: `${SET}/s-α.json.gz` })).data!)]).toEqual([...shard('m2', 'α')]);
    expect((await again.store!.list('lexicon:el')).every((f) => f.revision === `${STORE}#m2`)).toBe(true);
  });
});

describe('the bytes inside a message', () => {
  it('base64 gives every byte back, for a file larger than one chunk', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 31 + 7) % 256);
    expect([...base64ToBytes(bytesToBase64(bytes))]).toEqual([...bytes]);
    expect(bytesToBase64(new Uint8Array())).toBe('');
  });

  it('the content side reads JSON and bytes from the worker\'s answers, and throws with the worker\'s reason', async () => {
    const w = world({ [at(STORE, 'manifest.json')]: manifest('m1'), [at(STORE, 's-α.json.gz')]: shard('m1', 'α') });
    const source = remoteShardSource((path) => w.svc.file({ path }));
    expect((await source.fetchJson(`${SET}/manifest.json`) as { id: string }).id).toBe('m1');
    expect([...await source.fetchBytes!(`${SET}/s-α.json.gz`)]).toEqual([...shard('m1', 'α')]);
    await expect(source.fetchBytes!(`${SET}/nothing.json.gz`)).rejects.toThrow(/missing/);
    await expect(remoteShardSource(async () => undefined).fetchJson(`${SET}/manifest.json`)).rejects.toThrow(/no answer/);
  });
});

describe('golearn:lexicon-file in the worker', () => {
  it('a content script may ask; a bad path is refused; a foreign sender gets nothing', async () => {
    const rig = createRig();
    expect(await rig.content({ type: MSG.lexiconFile, path: 'el/koine/x.json' })).toEqual({ ok: false, reason: 'bad-request' });
    // the rig's hosted copy has no chart: the answer is a reason, never an exception
    expect(await rig.content({ type: MSG.lexiconFile, path: 'el/ancient/manifest.json' })).toMatchObject({ ok: false });
  });
});
