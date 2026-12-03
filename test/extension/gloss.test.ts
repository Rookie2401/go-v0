// @vitest-environment node
/**
 * Dictionary glosses and grammar explanations: run in the background through the language-pack runtime, shards cached
 * in chrome.storage.local under pack:shard:<id> with the attribution, nothing fetched by a content script.
 */
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { cleanSourceTemplates, createGlossService, createShardFetch, defaultPacks, fillSourceUrl, SHARD_PREFIX } from '../../packages/golearn-extension/src/background/gloss';
import type { SessionManager } from '../../packages/golearn-extension/src/background/session';
import type { StorageArea } from '../../packages/golearn-extension/src/platform';
import type { PackManifest } from '../../packages/language-packs/src/manifest';
import { albanianManifest } from '../../packages/language-packs/src';
import { MSG } from '../../packages/golearn-extension/src/platform';
import { createChromeFake } from './chromeFake';
import { ATTRIBUTION, createRig, fakePacks, SERVICE } from './rig';

/** The course word list, named without an address, is always among the sources of a found entry. */
const COURSE_LIST = { label: expect.stringMatching(/^Course word list \(adapter-sq@\d+\)$/) };
const ask = (rig: ReturnType<typeof createRig>, lemma = 'shtëpi') => rig.content({ type: MSG.gloss, lemma, pos: 'NOUN', languageId: 'sq' });

describe('golearn:gloss', () => {
  it('returns the senses and the attribution, fetching the shard from the asset base in the BACKGROUND and caching it with the attribution', async () => {
    const rig = createRig();
    await rig.signUp();
    await rig.connect();
    const r = await ask(rig);
    expect(r).toEqual({ ok: true, found: true, senses: ['house', 'home'], attribution: ATTRIBUTION, source: 'configured', sources: [COURSE_LIST] });
    expect(rig.log.filter((l) => l.path.includes('/dict/'))).toEqual([{ method: 'GET', path: '/dict/sq/manifest.json', status: 200 }, { method: 'GET', path: '/dict/sq/s-00.json', status: 200 }]);
    await new Promise((res) => setTimeout(res, 20));
    const rows = Object.entries(await rig.fake.local.get(null)).filter(([k]) => k.startsWith(SHARD_PREFIX));
    expect(rows.map(([k]) => k).sort()).toEqual([`${SHARD_PREFIX}dict/sq/manifest`, `${SHARD_PREFIX}dict/sq/s-00`]);
    expect(rows.find(([k]) => k.endsWith('s-00'))![1]).toMatchObject({ text: '{}', attribution: ATTRIBUTION });
  });

  it('works offline once the shard is cached: the second lookup makes no request', async () => {
    const rig = createRig();
    await rig.signUp();
    await rig.connect();
    await ask(rig);
    rig.offline.value = true;
    const n = rig.log.length;
    expect(await ask(rig)).toMatchObject({ ok: true, found: true, senses: ['house', 'home'] });
    expect(rig.log.length).toBe(n);
  });

  it('is an honest "not found" for an unknown lemma, and "offline" when the shard cannot be had', async () => {
    const rig = createRig();
    await rig.signUp();
    await rig.connect();
    expect(await ask(rig, 'flurbozitet')).toMatchObject({ ok: true, found: false, senses: [], reason: 'not-found' });
    const fresh = createRig();
    await fresh.signUp();
    await fresh.connect();
    fresh.offline.value = true;
    expect(await ask(fresh)).toMatchObject({ ok: true, found: false, reason: 'offline', message: 'The dictionary could not be reached.' }); // the real runtime reports an unreadable dictionary as no entry; either way the card gets a calm answer
  });

  it('signed out with no service configured, the meanings still come: from the hosted copy named in the extension\'s config (it carries no dictionary of its own)', async () => {
    const rig = createRig();
    expect(await ask(rig)).toMatchObject({ ok: true, found: true, senses: ['house', 'home'], source: 'hosted' });
    expect(rig.log.filter((l) => l.path.includes('/dict/')).map((l) => l.path)).toEqual(['/pinned/dict/sq/manifest.json', '/pinned/dict/sq/s-00.json']);
  });

  it('takes the shards from the configured asset base when there is one (the Pages site), not from the service', async () => {
    const rig = createRig();
    await rig.signUp();
    await rig.connect();
    await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'https://pages.example/go' });
    expect(await ask(rig)).toMatchObject({ found: true });
    expect(rig.log.filter((l) => l.path.includes('/dict/')).map((l) => l.path)).toEqual(['/go/dict/sq/manifest.json', '/go/dict/sq/s-00.json']);
    expect((await rig.page({ type: MSG.status })).assetBase).toBe('https://pages.example/go');
    const bad = await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'http://pages.example' });
    expect(bad).toMatchObject({ ok: false, error: 'insecure-url' });
  });

  it('refuses a request that is not well-formed, and a language with no installable pack', async () => {
    const rig = createRig();
    await rig.signUp();
    await rig.connect();
    expect((await rig.content({ type: MSG.gloss, lemma: '', languageId: 'sq' })).ok).toBe(false);
    expect((await rig.content({ type: MSG.gloss, lemma: 'x', languageId: '../etc' })).ok).toBe(false);
    expect(await rig.content({ type: MSG.gloss, lemma: 'Haus', languageId: 'de' })).toMatchObject({ ok: true, found: false, reason: 'no-pack' });
  });
});

describe('the shard cache', () => {
  it('serves only URLs under the asset base', async () => {
    const rig = createRig();
    const f = createShardFetch(rig.fake.local, 'https://pages.example/go', (async () => new Response('{}')) as typeof fetch);
    await expect(f('https://evil.example/dict/sq/s-00.json')).rejects.toThrow(/outside the dictionary location/);
    await expect(f('https://pages.example/go-evil/dict/sq/s-00.json')).rejects.toThrow(/outside/);
    const ok = await f('https://pages.example/go/dict/sq/manifest.json');
    expect(ok.ok).toBe(true);
    expect(Object.keys(await rig.fake.local.get(null))).toContain(`${SHARD_PREFIX}dict/sq/manifest`);
  });

  it('does not cache an error answer', async () => {
    const rig = createRig();
    const f = createShardFetch(rig.fake.local, 'https://pages.example', (async () => new Response('nope', { status: 404 })) as typeof fetch);
    expect((await f('https://pages.example/dict/sq/s-ff.json')).status).toBe(404);
    expect(Object.keys(await rig.fake.local.get(null)).filter((k) => k.startsWith(SHARD_PREFIX))).toHaveLength(0);
  });

  it('a gzipped full-2 shard (f-xx.json.gz?v=rev) is stored inflated, as JSON text, and served from the cache the second time', async () => {
    const rig = createRig();
    const body = JSON.stringify({ v: 2, T: [], k: { haus: [{ l: 'Haus' }] } });
    let fetches = 0;
    const f = createShardFetch(rig.fake.local, 'https://pages.example', (async () => { fetches += 1; return new Response(gzipSync(body), { status: 200, headers: { 'content-type': 'application/gzip' } }); }) as typeof fetch);
    const url = 'https://pages.example/dict/de/full/f-1a.json.gz?v=d71ec8d518ef';
    expect(JSON.parse(await (await f(url)).text())).toEqual(JSON.parse(body));
    const key = `${SHARD_PREFIX}dict/de/full/f-1a?v=d71ec8d518ef`;
    const row = (await rig.fake.local.get(key))[key] as { text: string; url: string };
    expect(row.text).toBe(body); // inflated BEFORE storing: never gzip bytes read as text
    expect(row.url).toBe(url);
    expect(JSON.parse(await (await f(url)).text())).toEqual(JSON.parse(body));
    expect(fetches).toBe(1);
    // a plain shard is keyed the same way (without .json), so the two layouts never collide with each other's revisions
    const plain = createShardFetch(rig.fake.local, 'https://pages.example', (async () => new Response(body)) as typeof fetch);
    await plain('https://pages.example/dict/de/full/f-1b.json');
    expect(Object.keys(await rig.fake.local.get(null))).toContain(`${SHARD_PREFIX}dict/de/full/f-1b`);
  });
});

describe('golearn:explain (the pack manifest; no request)', () => {
  it('labels features and explains constructions with the pack\'s own text', async () => {
    const rig = createRig();
    const r = await rig.content({ type: MSG.explain, languageId: 'sq', pos: 'NOUN', features: { Case: 'Acc', Definite: 'Def', Weird: 'x' }, constructionIds: ['definite-accusative-singular', 'not-a-construction'] });
    expect(r).toMatchObject({ ok: true, source: 'pack' });
    expect(r.features.find((f: { key: string }) => f.key === 'Case')).toMatchObject({ label: 'Case', brief: 'accusative' });
    expect(r.features.find((f: { key: string }) => f.key === 'Case').explanation).toMatch(/direct object/);
    expect(r.features.find((f: { key: string }) => f.key === 'Weird')).toEqual({ key: 'Weird', value: 'x', label: 'Weird' });
    expect(r.constructions).toHaveLength(1);
    expect(r.constructions[0]).toMatchObject({ id: 'definite-accusative-singular', title: 'Definite accusative singular' });
    expect(r.constructions[0].brief.endsWith('.')).toBe(true);
    expect(rig.log).toEqual([]);
  });

  it('an unknown language gives nothing, honestly', async () => {
    const rig = createRig();
    expect(await rig.content({ type: MSG.explain, languageId: 'xx', features: { Case: 'Acc' }, constructionIds: [] })).toEqual({ ok: true, features: [], constructions: [], source: 'none' });
  });
});

describe('the real pack provider', () => {
  it('has an installable Albanian pack and no pack for an unknown language', () => {
    expect(defaultPacks.manifest('sq')?.status).toBe('installable');
    expect(defaultPacks.manifest('xx')).toBeUndefined();
    expect(defaultPacks.runtime('xx', { fetch: (async () => new Response('')) as typeof fetch, baseUrl: 'https://x.example' })).toBeUndefined();
  });
});

describe('the dictionary location', () => {
  it('may be the extension\'s own origin (the setup build packages dict/<lang> inside it); http on a non-local host is still refused', async () => {
    const rig = createRig();
    await rig.signUp();
    await rig.connect();
    const own = await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'chrome-extension://test-ext-id/' });
    expect(own).toMatchObject({ ok: true, status: { assetBase: 'chrome-extension://test-ext-id' } });
    expect(await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'chrome-extension://test-ext-id/app' })).toMatchObject({ ok: true });
    expect(await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'chrome-extension://someone-else/' })).toMatchObject({ ok: false, error: 'insecure-url' });
    expect(await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'http://pages.example/go' })).toMatchObject({ ok: false, error: 'insecure-url' });
    await rig.page({ type: MSG.serviceConfig, op: 'set', baseUrl: SERVICE, assetBase: 'chrome-extension://test-ext-id/' });
    expect(await ask(rig)).toMatchObject({ found: true });
    expect(rig.log.filter((l) => l.path.includes('/dict/')).map((l) => l.path)).toEqual(['/dict/sq/manifest.json', '/dict/sq/s-00.json']);
  });
});

describe('settings answer with the stored value and the reason a switch is off', () => {
  it('keepSnippets is returned as stored (false) with why it cannot be turned on', async () => {
    const rig = createRig();
    for (const r of [await rig.page({ type: MSG.settings, op: 'get' }), await rig.page({ type: MSG.settings, op: 'set', patch: { keepSnippets: true } })]) {
      expect(r.settings.keepSnippets).toBe(false);
      expect(r.unavailable.keepSnippets).toMatch(/not implemented in this version/);
    }
  });
});

describe('where the meanings are read from (per language: configured address, then the hosted copy; never the extension\'s own files)', () => {
  const OWN = 'chrome-extension://test-ext-id/app/';
  const HOSTED = 'https://pages.example/go-v0/';
  const CONFIG = JSON.stringify({ serviceUrl: 'http://127.0.0.1:8790', assetBaseUrl: './', dictionaryFallbackUrl: HOSTED });

  /** A worker's gloss service over stub answers: a number is a status, 'throw' is no connection, a string is a body. */
  function make(answers: Record<string, number | 'throw' | string>, opts: { service?: { baseUrl: string; assetBase?: string }; getURL?: boolean; area?: StorageArea } = {}) {
    const fake = createChromeFake();
    const urls: string[] = [];
    const doFetch = (async (input: RequestInfo | URL) => {
      const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      urls.push(u);
      const a = answers[u];
      if (a === 'throw') throw new TypeError('Failed to fetch');
      if (typeof a === 'string') return new Response(a, { status: 200 });
      return new Response('{}', { status: a ?? 404 });
    }) as typeof fetch;
    const session = { getService: async () => opts.service } as unknown as SessionManager;
    const svc = createGlossService({ area: opts.area ?? fake.local, session, fetch: doFetch, packs: fakePacks(), ...(opts.getURL === false ? {} : { getURL: (p: string) => fake.runtime.getURL!(p) }) });
    return { svc, urls, fake };
  }
  const g = (svc: ReturnType<typeof make>['svc'], lemma = 'shtëpi') => svc.glossFor({ lemma, pos: 'NOUN', languageId: 'sq' });

  it('(a) the learner\'s dictionary address is used first when it answers', async () => {
    const { svc, urls } = make({ 'https://mine.example/files/dict/sq/manifest.json': 200, 'https://mine.example/files/dict/sq/s-00.json': 200 }, { service: { baseUrl: 'https://repo.example', assetBase: 'https://mine.example/files' } });
    expect(await g(svc)).toEqual({ ok: true, found: true, senses: ['house', 'home'], attribution: ATTRIBUTION, source: 'configured', sources: [COURSE_LIST] });
    expect(urls.filter((u) => !u.endsWith('config.json'))).toEqual(['https://mine.example/files/dict/sq/manifest.json', 'https://mine.example/files/dict/sq/s-00.json']); // (config.json is read for the source links)
  });

  it('(b) the extension\'s own app/ folder is never a location, even when a dictionary sits there (owner, 2026-12-02)', async () => {
    const { svc, urls } = make({ [`${OWN}dict/sq/manifest.json`]: 200, [`${OWN}dict/sq/s-00.json`]: 200 }, { service: { baseUrl: 'https://repo.example', assetBase: 'https://mine.example/files' } });
    expect(await g(svc)).toMatchObject({ ok: true, found: false, reason: 'no-asset-base' });
    expect(urls[0]).toBe('https://mine.example/files/dict/sq/manifest.json');
    expect(urls.some((u) => u.startsWith(`${OWN}dict/`))).toBe(false);
  });

  it('works with no account and no service at all: the hosted copy', async () => {
    const { svc, urls } = make({ [`${OWN}config.json`]: CONFIG, [`${OWN}dict/sq/manifest.json`]: 200, [`${HOSTED}dict/sq/manifest.json`]: 200, [`${HOSTED}dict/sq/s-00.json`]: 200 });
    expect(await g(svc)).toMatchObject({ ok: true, found: true, source: 'hosted' });
    expect(urls.some((u) => u.startsWith(`${OWN}dict/`))).toBe(false);
  });

  it('the list of locations other readers use (the word charts): the learner\'s address, then the hosted copy', async () => {
    const both = make({ [`${OWN}config.json`]: CONFIG }, { service: { baseUrl: 'https://repo.example', assetBase: 'https://mine.example/files' } });
    expect(await both.svc.locations()).toEqual([{ source: 'configured', base: 'https://mine.example/files' }, { source: 'hosted', base: HOSTED }]);
    expect(await make({ [`${OWN}config.json`]: CONFIG }).svc.locations()).toEqual([{ source: 'hosted', base: HOSTED }]);
    expect(await make({}, { getURL: false }).svc.locations()).toEqual([]);
  });

  it('(c) the hosted copy named in the extension\'s own app/config.json, read once, when the configured address does not have the language', async () => {
    const { svc, urls } = make({ [`${OWN}config.json`]: CONFIG, [`${HOSTED}dict/sq/manifest.json`]: 200, [`${HOSTED}dict/sq/s-00.json`]: 200 });
    expect(await g(svc)).toMatchObject({ ok: true, found: true, source: 'hosted' });
    expect(urls.filter((u) => u === `${OWN}config.json`)).toHaveLength(1);
    const before = urls.length;
    await g(svc, 'tjetër'); // the same language again: location remembered, shard cached, nothing re-checked
    expect(urls.slice(before).filter((u) => u.endsWith('manifest.json') || u.endsWith('config.json'))).toEqual([]);
  });

  it('an address in config.json that is not https (or localhost) is ignored', async () => {
    const bad = JSON.stringify({ dictionaryFallbackUrl: 'http://evil.example/go/' });
    const { svc, urls } = make({ [`${OWN}config.json`]: bad, 'http://evil.example/go/dict/sq/manifest.json': 200 });
    expect(await g(svc)).toMatchObject({ ok: true, found: false, reason: 'no-asset-base' });
    expect(urls.some((u) => u.startsWith('http://evil.example'))).toBe(false);
  });

  it('with no location at all there is nothing to fetch: the honest "no-asset-base"', async () => {
    const { svc, urls } = make({}, { getURL: false });
    expect(await g(svc)).toMatchObject({ ok: true, found: false, reason: 'no-asset-base', message: expect.stringMatching(/No dictionary location is configured/) });
    expect(urls).toEqual([]);
  });

  it('every place tried and none answering: "no-asset-base" when they say 404, "offline" when they cannot be reached', async () => {
    const missing = make({ [`${OWN}config.json`]: CONFIG });
    expect(await g(missing.svc)).toMatchObject({ ok: true, found: false, reason: 'no-asset-base' });
    expect(missing.urls).toEqual([`${OWN}config.json`, `${HOSTED}dict/sq/manifest.json`]);
    const down = make({ [`${OWN}config.json`]: CONFIG, [`${HOSTED}dict/sq/manifest.json`]: 'throw' });
    expect(await g(down.svc)).toMatchObject({ ok: true, found: false, reason: 'offline', message: 'The dictionary could not be reached.' });
    // and a later lookup looks again (a failed search is not remembered)
    down.urls.length = 0;
    await g(down.svc);
    expect(down.urls).toContain(`${HOSTED}dict/sq/manifest.json`);
  });

  it('after a restart with no connection, a dictionary read before is still used from the device, and still says where it came from', async () => {
    const first = make({ [`${OWN}config.json`]: CONFIG, [`${HOSTED}dict/sq/manifest.json`]: 200, [`${HOSTED}dict/sq/s-00.json`]: 200 });
    expect(await g(first.svc)).toMatchObject({ found: true, source: 'hosted' });
    const second = make({ [`${OWN}config.json`]: CONFIG, [`${HOSTED}dict/sq/manifest.json`]: 'throw' }, { area: first.fake.local });
    expect(await g(second.svc)).toMatchObject({ ok: true, found: true, senses: ['house', 'home'], source: 'hosted' });
    expect(second.urls.some((u) => u.endsWith('s-00.json'))).toBe(false); // the shard came from storage
  });

  it('a pack that declares no dictionary location is not probed', async () => {
    const m = { ...albanianManifest(), lexical: { ...albanianManifest().lexical, dictionary: undefined } } as unknown as PackManifest;
    const fake = createChromeFake();
    const urls: string[] = [];
    const svc = createGlossService({
      area: fake.local, session: { getService: async () => undefined } as unknown as SessionManager,
      fetch: (async (u: string) => { urls.push(String(u)); return new Response(String(u).endsWith('config.json') ? CONFIG : '{}'); }) as unknown as typeof fetch,
      packs: { manifest: () => m, runtime: () => ({ manifest: m, gloss: async () => undefined }) }, getURL: (p) => fake.runtime.getURL!(p),
    });
    expect(await g(svc)).toMatchObject({ ok: true, found: false, reason: 'not-found', source: 'hosted' });
    expect(urls.filter((u) => !u.endsWith('config.json'))).toEqual([]);
  });
});

describe('the sources of an entry ("view sources" on the card)', () => {
  const OWN = 'chrome-extension://test-ext-id/app/';
  const CONFIG = JSON.stringify({ sourceLinks: { wiktionary: 'https://en.wiktionary.org/wiki/{lemma}#{language}', kaikki: 'https://kaikki.org/dictionary/{language}/' } });
  function make(config: string | undefined) {
    const fake = createChromeFake();
    const urls: string[] = [];
    const doFetch = (async (input: RequestInfo | URL) => {
      const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      urls.push(u);
      if (u === `${OWN}config.json`) return config === undefined ? new Response('', { status: 404 }) : new Response(config, { status: 200 });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    // the dictionary is at the learner's own address: these configs name no hosted copy, and the extension carries no dictionary
    const session = { getService: async () => ({ baseUrl: 'https://repo.example', assetBase: 'https://mine.example/files' }) } as unknown as SessionManager;
    return { svc: createGlossService({ area: fake.local, session, fetch: doFetch, packs: fakePacks(), getURL: (p: string) => fake.runtime.getURL!(p) }), urls };
  }

  it('a found gloss names Wiktionary (the lemma, the language), kaikki.org and the course word list; the links are built by the worker from config.json', async () => {
    const { svc } = make(CONFIG);
    const r = await svc.glossFor({ lemma: 'shtëpi', pos: 'NOUN', languageId: 'sq' });
    expect(r.sources).toEqual([
      { label: 'Wiktionary: shtëpi (Albanian)', url: 'https://en.wiktionary.org/wiki/sht%C3%ABpi#Albanian', licence: 'CC BY-SA 4.0' },
      { label: 'kaikki.org: Albanian dictionary', url: 'https://kaikki.org/dictionary/Albanian/', licence: 'CC BY-SA 4.0' },
      COURSE_LIST,
    ]);
  });

  it('a reply that found nothing carries no sources', async () => {
    const { svc } = make(CONFIG);
    const miss = await svc.glossFor({ lemma: 'flurbozitet', pos: 'NOUN', languageId: 'sq' });
    expect(miss.found).toBe(false);
    expect(miss.sources).toBeUndefined();
  });

  it('without sourceLinks in the config (or an unreadable one) only the course word list is named: no address is invented', async () => {
    for (const config of [undefined, '{}', 'not json']) {
      const { svc } = make(config);
      const r = await svc.glossFor({ lemma: 'shtëpi', pos: 'NOUN', languageId: 'sq' });
      expect(r.sources, String(config)).toEqual([COURSE_LIST]);
    }
  });

  it('a template that is not a plain https address is ignored (http, javascript:, a credential in the address)', async () => {
    const { svc } = make(JSON.stringify({ sourceLinks: { wiktionary: 'http://en.wiktionary.org/wiki/{lemma}', kaikki: 'javascript:alert({lemma})' } }));
    const r = await svc.glossFor({ lemma: 'shtëpi', pos: 'NOUN', languageId: 'sq' });
    expect(r.sources).toEqual([COURSE_LIST]);
    expect(cleanSourceTemplates({ wiktionary: 'https://user:pw@evil.example/{lemma}', kaikki: 'https://kaikki.org/dictionary/{language}/' })).toEqual({ kaikki: 'https://kaikki.org/dictionary/{language}/' });
    expect(fillSourceUrl('https://user:pw@evil.example/{lemma}', 'x', 'Albanian')).toBeUndefined();
  });

  it('the fill puts the lemma in the path and the language in the fragment (spaces become underscores, as Wiktionary has them), and Norwegian is named as the dictionary names it', () => {
    expect(fillSourceUrl('https://en.wiktionary.org/wiki/{lemma}#{language}', 'i bukur', 'Norwegian Bokmål')).toBe('https://en.wiktionary.org/wiki/i_bukur#Norwegian_Bokm%C3%A5l');
    expect(fillSourceUrl('https://kaikki.org/dictionary/{language}/', 'x', 'Norwegian Bokmål')).toBe('https://kaikki.org/dictionary/Norwegian%20Bokm%C3%A5l/');
    expect(fillSourceUrl(undefined, 'x', 'Albanian')).toBeUndefined();
  });

  it('config.json is read once for all the entries of a session', async () => {
    const { svc, urls } = make(CONFIG);
    await svc.glossFor({ lemma: 'shtëpi', pos: 'NOUN', languageId: 'sq' });
    await svc.glossFor({ lemma: 'shtëpi', pos: 'NOUN', languageId: 'sq' });
    expect(urls.filter((u) => u === `${OWN}config.json`)).toHaveLength(1);
  });
});
