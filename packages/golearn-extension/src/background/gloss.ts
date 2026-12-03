/**
 * Dictionary glosses and grammar explanations through the language-pack runtime, run in the BACKGROUND only.
 *
 * The content script never fetches a shard: it asks (`golearn:gloss`, `golearn:explain`) and renders what comes back as
 * text. Where a language's shards are read from is worked out per language (see `locate`): the learner's dictionary
 * address when one is set, then the hosted copy named in the extension's own `app/config.json` (`dictionaryFallbackUrl`:
 * data, never code; the Language Store at its pinned revision). The extension carries NO dictionary of its own (owner,
 * 2026-12-02): its `app/` folder is not a location. Every shard is kept in `chrome.storage.local` under `pack:shard:<id>` together
 * with the dictionary's required attribution, so a word looked up once works offline and the licence line is never lost.
 */
import { createPackRuntime, type PackRuntime } from '../../../language-packs/src/runtime';
import { packFor } from '../../../language-packs/src/registry';
import type { PackManifest } from '../../../language-packs/src/manifest';
import type { StorageArea } from '../platform';
import { readPrefix } from '../store';
import { displayLemma } from '../../../repository-contract/src/lemma-display';
import {
  cleanText, isLanguageId, languageNameOf, type ConstructionExplanation, type EntryReply, type EntryRequest, type ExplainReply, type ExplainRequest, type FeatureExplanation, type GlossReply, type GlossRequest, type SourceLink, stringRecord,
} from '../protocol';
import type { SessionManager } from './session';
import { bytesToText } from '../../../../src/dict/gzip';
import type { DictionaryStore } from './dictionaryStore';
import { dataManifestUrl } from '../../../../src/dict/manifest-name';

export const SHARD_PREFIX = 'pack:shard:';
const MAX_SHARD_CHARS = 3_000_000;

/** The slice of a pack runtime this module uses (the real one satisfies it; tests pass a fake). */
export type PackRuntimeLike = Pick<PackRuntime, 'gloss'> & { readonly manifest: PackManifest };
export interface PackProvider {
  manifest(languageId: string): PackManifest | undefined;
  runtime(languageId: string, deps: { fetch: typeof fetch; baseUrl: string }): PackRuntimeLike | undefined;
}

/** The real packs: installable ones only. */
export const defaultPacks: PackProvider = {
  manifest: (id) => packFor(id),
  runtime: (id, deps) => { const m = packFor(id); return m && m.status === 'installable' ? createPackRuntime(m, deps) : undefined; },
};

interface ShardRow { text: string; at: number; url: string; attribution?: string }

/** A shard `fetch` that also counts the fetches that failed for reasons of connection (a thrown error, a 5xx): the pack runtime swallows them, so this is how a gloss learns it was offline (audit O-07). */
export type ShardFetch = typeof fetch & {
  failures: number;
  /** Fetch from the network even when the file is cached (and keep what comes back): how a location is checked before it is trusted. */
  network(url: string, init?: { timeoutMs?: number }): Promise<Response>;
};

/** How long one location probe (`dict/<lang>/manifest.json`) may wait before that location counts as unreachable. */
export const LOCATE_PROBE_MS = 4000;

/**
 * A `fetch` that reads a dictionary file from storage first, and stores what it fetches. Only URLs under `base` are served.
 * A `full-2` shard stored gzipped (`f-xx.json.gz`, maybe with the `?v=<rev>` the reader appends) is inflated BEFORE it is stored,
 * so the cache always holds JSON text: a gzip body read as text would be garbage, and the reader's own magic-number check
 * then sees plain JSON on both the first and the later reads. The cache key is the file name without `.json`/`.json.gz`
 * (the `?v=` stays, so a new revision never serves the old shard).
 */
export function createShardFetch(area: StorageArea, base: string, doFetch: typeof fetch, now: () => number = Date.now, offline?: Pick<DictionaryStore, 'read'>): ShardFetch {
  const root = base.replace(/\/+$/, '') + '/';
  const load = async (input: RequestInfo | URL, useCache: boolean, init?: { timeoutMs?: number }): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(root)) throw new Error('refusing to fetch outside the dictionary location');
    const id = url.slice(root.length).replace(/\.json(\.gz)?(?=\?|$)/i, '');
    const key = SHARD_PREFIX + id;
    if (useCache) {
      const hit = (await area.get(key))[key] as ShardRow | undefined;
      if (hit && typeof hit.text === 'string') return new Response(hit.text, { status: 200, headers: { 'content-type': 'application/json' } });
      // the learner's "Download for offline use" copy (IndexedDB), asked only after this miss; what it holds is never copied into chrome.storage
      if (offline) {
        const kept = await offline.read(id);
        if (kept) { try { return new Response(await bytesToText(kept), { status: 200, headers: { 'content-type': 'application/json' } }); } catch { /* unreadable copy: the network answers */ } }
      }
    }
    let res: Response;
    // the cache key above keeps the dictionary's own name; only the request names the packaged file (the extension's own `manifest.json` ships as `index-manifest.json`)
    const wire = dataManifestUrl(url);
    try { res = await (init ? doFetch(wire, init as RequestInit) : doFetch(wire)); } catch (e) { shardFetch.failures += 1; throw e; }
    if (!res.ok) { if (res.status >= 500) shardFetch.failures += 1; return res; }
    const text = await bytesToText(new Uint8Array(await res.arrayBuffer()));
    if (text.length <= MAX_SHARD_CHARS) { try { await area.set({ [key]: { text, at: now(), url } satisfies ShardRow }); } catch { /* storage full: the shard is used this once */ } }
    return new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const shardFetch = ((input: RequestInfo | URL): Promise<Response> => load(input, true)) as ShardFetch;
  shardFetch.network = (url, init) => load(url, false, init);
  shardFetch.failures = 0;
  return shardFetch;
}

/** Where a language's meanings are read from: the learner's dictionary address, or the hosted copy (the Language Store). */
export type DictionarySource = 'configured' | 'hosted';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
/** The hosted copy's address from config.json: https, or http on localhost; anything else is ignored. Returned with a trailing slash. */
export function cleanFallbackUrl(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  try {
    const u = new URL(v.trim());
    const loopback = LOOPBACK_HOSTS.has(u.hostname) || u.hostname.endsWith('.localhost');
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)) return undefined;
    if (u.username || u.password || u.search || u.hash) return undefined;
    return u.origin + u.pathname.replace(/\/+$/, '') + '/';
  } catch { return undefined; }
}

/**
 * The source-link templates of the extension's own app/config.json (`sourceLinks`): data, never code, so the content bundle holds no
 * address. `{lemma}` and `{language}` are filled in per entry; a template that is not a plain https address is ignored.
 */
export interface SourceLinkTemplates { wiktionary?: string; kaikki?: string }
const TEMPLATE_PATTERN = /^https:\/\/[a-z0-9.-]+\/\S*$/i;
export function cleanSourceTemplates(v: unknown): SourceLinkTemplates {
  const out: SourceLinkTemplates = {};
  if (!v || typeof v !== 'object') return out;
  for (const k of ['wiktionary', 'kaikki'] as const) {
    const t = (v as Record<string, unknown>)[k];
    if (typeof t === 'string' && t.length <= 200 && TEMPLATE_PATTERN.test(t)) out[k] = t;
  }
  return out;
}
/** The language's name as Wiktionary and kaikki.org spell it (the section heading and the folder), where it differs from the learner-facing name. */
const DICTIONARY_LANGUAGE_NAME: Record<string, string> = { nb: 'Norwegian Bokmål', nn: 'Norwegian Nynorsk', he: 'Hebrew', el: 'Greek' };
/** A template filled in; undefined unless the result is a plain https address. In a fragment (`#{language}`) the language's spaces become underscores, as Wiktionary's section anchors have them. */
export function fillSourceUrl(template: string | undefined, lemma: string, languageName: string): string | undefined {
  if (!template) return undefined;
  const filled = template
    .replace(/\{lemma\}/g, encodeURIComponent(lemma.replace(/ /g, '_')))
    .replace(/#\{language\}/g, '#' + encodeURIComponent(languageName.replace(/ /g, '_')))
    .replace(/\{language\}/g, encodeURIComponent(languageName));
  try { const u = new URL(filled); return u.protocol === 'https:' && !u.username && !u.password ? u.href : undefined; } catch { return undefined; }
}

const firstSentence = (s: string): string => { const m = /^(.+?[.!?])(\s|$)/u.exec(s); return (m ? m[1] : s).trim(); };

export interface GlossServiceOptions {
  area: StorageArea;
  session: SessionManager;
  fetch: typeof fetch;
  packs?: PackProvider;
  now?: () => number;
  /** `chrome.runtime.getURL`: the extension's own `app/config.json` (addresses only; no dictionary is read from the extension). Absent outside an extension. */
  getURL?: (path: string) => string | undefined;
  /** The files kept for offline use (see dictionaryStore.ts); read only after a chrome.storage miss. Absent: as before. */
  offline?: Pick<DictionaryStore, 'read'>;
}

interface Located { base?: string; source?: DictionarySource; reason?: 'no-asset-base' | 'offline'; message?: string }

export function createGlossService(opts: GlossServiceOptions) {
  const packs = opts.packs ?? defaultPacks;
  const runtimes = new Map<string, PackRuntimeLike>();
  const shardFetches = new Map<string, ShardFetch>();
  /** The location chosen for a language, kept for the worker's lifetime (a failed search is made again next time). */
  const located = new Map<string, Promise<Located>>();
  let configRead: Promise<unknown> | undefined;

  const shardFetchFor = (base: string): ShardFetch => {
    let f = shardFetches.get(`base@${base}`);
    if (!f) { f = createShardFetch(opts.area, base, opts.fetch, opts.now, opts.offline); shardFetches.set(`base@${base}`, f); }
    return f;
  };

  /** The extension's own app/config.json, read ONCE (its addresses are data, never code). */
  function readConfig(): Promise<unknown> {
    configRead ??= (async () => {
      const url = opts.getURL?.('app/config.json');
      if (!url) return undefined;
      try {
        const res = await opts.fetch(url);
        if (!res.ok) return undefined;
        return JSON.parse(await res.text()) as unknown;
      } catch { return undefined; }
    })();
    return configRead;
  }

  /** The hosted copy's address (`dictionaryFallbackUrl`). */
  async function readFallback(): Promise<string | undefined> {
    return cleanFallbackUrl((await readConfig() as { dictionaryFallbackUrl?: unknown } | null | undefined)?.dictionaryFallbackUrl);
  }

  /**
   * Where the information on a card came from, for its "view sources" list: the lemma's Wiktionary page and kaikki.org (the
   * links come from `sourceLinks` in config.json; none is invented when the config has none), and the course word list, named
   * with its analyser id (no address: it is a file of the extension).
   */
  async function sourcesFor(languageId: string, lemma: string): Promise<SourceLink[]> {
    const templates = cleanSourceTemplates((await readConfig() as { sourceLinks?: unknown } | null | undefined)?.sourceLinks);
    const name = DICTIONARY_LANGUAGE_NAME[languageId] ?? languageNameOf(languageId);
    const out: SourceLink[] = [];
    // a page address and its label are a SPELLING: a Korean homonym number (눈²) is identity, not part of the page's name
    lemma = displayLemma(languageId, lemma);
    const wiktionary = fillSourceUrl(templates.wiktionary, lemma, name);
    if (wiktionary) out.push({ label: `Wiktionary: ${lemma} (${name})`, url: wiktionary, licence: 'CC BY-SA 4.0' });
    const kaikki = fillSourceUrl(templates.kaikki, lemma, name);
    if (kaikki) out.push({ label: `kaikki.org: ${name} dictionary`, url: kaikki, licence: 'CC BY-SA 4.0' });
    const analyser = packs.manifest(languageId)?.analyzer?.id;
    if (analyser) out.push({ label: `Course word list (${analyser})` });
    return out;
  }

  /** The candidate locations in order; the hosted one is read lazily, only when the first did not answer. */
  async function* candidates(): AsyncGenerator<{ source: DictionarySource; base: string }> {
    const svc = await opts.session.getService();
    const configured = svc?.assetBase ?? svc?.baseUrl;
    if (configured) yield { source: 'configured', base: configured };
    const hosted = await readFallback();
    if (hosted) yield { source: 'hosted', base: hosted };
  }

  /** Today's locations in order, for readers of other Store folders (the word charts, `background/lexicon.ts`). Nothing is fetched but config.json. */
  async function locations(): Promise<Array<{ source: DictionarySource; base: string }>> {
    const out: Array<{ source: DictionarySource; base: string }> = [];
    for await (const c of candidates()) out.push(c);
    return out;
  }

  /** One location's `dict/<lang>/manifest.json`, from the network (refreshing the stored row), within LOCATE_PROBE_MS. */
  async function probe(c: { base: string }, rel: string): Promise<'ok' | 'missing' | 'unreachable'> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const req = shardFetchFor(c.base).network(`${c.base.replace(/\/+$/, '')}/${rel}/manifest.json`, { timeoutMs: LOCATE_PROBE_MS });
      req.catch(() => undefined); // a probe that lost the race must not become an unhandled rejection
      const deadline = new Promise<'unreachable'>((resolve) => { timer = setTimeout(() => resolve('unreachable'), LOCATE_PROBE_MS); });
      const res = await Promise.race([req, deadline]);
      if (res === 'unreachable') return 'unreachable';
      if (res.ok) return 'ok';
      return res.status >= 500 ? 'unreachable' : 'missing';
    } catch { return 'unreachable'; } finally { if (timer !== undefined) clearTimeout(timer); }
  }

  const dictRel = (manifest: PackManifest): string | undefined => manifest.lexical?.dictionary?.baseUrl?.replace(/^\/+|\/+$/g, '');

  /** The network search: the first location (in order) whose manifest answers 200 within LOCATE_PROBE_MS (a probe that times out counts as unreachable, like a thrown fetch). */
  async function search(manifest: PackManifest): Promise<Located> {
    const rel = dictRel(manifest);
    let any = false;
    let unreachable = false;
    for await (const c of candidates()) {
      any = true;
      if (!rel) return { base: c.base, source: c.source }; // a pack that declares no dictionary has nothing to check
      const r = await probe(c, rel);
      if (r === 'ok') return { base: c.base, source: c.source };
      if (r === 'unreachable') unreachable = true;
    }
    if (!any) return { reason: 'no-asset-base', message: 'No dictionary location is configured. Open GoLearn setup.' };
    if (unreachable) return { reason: 'offline', message: 'The dictionary could not be reached.' };
    return { reason: 'no-asset-base', message: `No dictionary location has ${manifest.languageId}. Open GoLearn setup.` };
  }

  const manifestRow = async (rel: string): Promise<ShardRow | undefined> => {
    const key = `${SHARD_PREFIX}${rel}/manifest`;
    try { const row = (await opts.area.get(key))[key] as ShardRow | undefined; return row && typeof row.url === 'string' ? row : undefined; } catch { return undefined; }
  };

  /** The location this device already used for the language: its stored manifest row remembers the address it came from, and counts only while that address is one of today's candidates. Local reads only. */
  async function remembered(manifest: PackManifest): Promise<Located | undefined> {
    const rel = dictRel(manifest);
    if (!rel) return undefined;
    const row = await manifestRow(rel);
    if (!row) return undefined;
    for await (const c of candidates()) {
      if (row.url.startsWith(c.base.replace(/\/+$/, '') + '/')) return { base: c.base, source: c.source };
    }
    return undefined;
  }

  const revalidated = new Set<string>();
  /**
   * Once per worker life per language, never awaited by a lookup: the same network search as a cold start. If it settles on another
   * location the remembered one is replaced; if the stored manifest row changed (a new dictionary revision) the language's runtimes are
   * dropped so the next lookup reads the new row. A failure or a timeout changes nothing and says nothing.
   */
  function revalidate(languageId: string, manifest: PackManifest, mine: Promise<Located>, was: Located): void {
    if (revalidated.has(languageId)) return;
    revalidated.add(languageId);
    void (async () => {
      try {
        const rel = dictRel(manifest);
        const before = rel ? (await manifestRow(rel))?.text : undefined;
        const found = await search(manifest);
        if (!found.base || located.get(languageId) !== mine) return;
        if (found.base !== was.base) { located.set(languageId, Promise.resolve(found)); return; }
        const after = rel ? (await manifestRow(rel))?.text : undefined;
        if (after !== before) for (const k of [...runtimes.keys()]) if (k.startsWith(`${languageId}@`)) runtimes.delete(k);
      } catch { /* silent: the remembered location stays */ }
    })();
  }

  /** The location of a language's dictionary: a remembered one at once (checked in the background), else searched; kept for the worker's lifetime (a failed search is made again next time). */
  function locatedFor(languageId: string, manifest: PackManifest): Promise<Located> {
    let loc = located.get(languageId);
    if (!loc) {
      const mine: Promise<Located> = remembered(manifest).catch(() => undefined).then((r) => {
        if (!r) { revalidated.add(languageId); return search(manifest); }
        queueMicrotask(() => revalidate(languageId, manifest, mine, r));
        return r;
      });
      loc = mine;
      located.set(languageId, mine);
      const forget = (): void => { if (located.get(languageId) === mine) located.delete(languageId); };
      void mine.then((l) => { if (!l.base) forget(); }, forget);
    }
    return loc;
  }

  /**
   * Where a language's dictionary files are, for readers that fetch their own files from it (the forms index, `background/forms.ts`):
   * the same location order as a gloss (`locate`: the learner's address, then the hosted copy), the same caching shard fetch, and the dictionary folder relative to the location
   * (`dict/de/`, from the pack manifest). An installable pack (experimental ones are installable) that declares a dictionary qualifies.
   */
  async function dictionaryAt(languageId: string): Promise<{ ok: true; base: string; rel: string; source: DictionarySource; fetch: ShardFetch } | { ok: false; reason: 'no-pack' | 'no-asset-base' | 'offline'; message?: string }> {
    const manifest = packs.manifest(languageId);
    const rel = manifest?.lexical?.dictionary?.baseUrl?.replace(/^\/+|\/+$/g, '');
    if (!manifest || manifest.status !== 'installable' || !rel) return { ok: false, reason: 'no-pack' };
    const { base, source, reason, message } = await locatedFor(languageId, manifest);
    if (!base || !source) return { ok: false, reason: reason ?? 'no-asset-base', message };
    return { ok: true, base, rel, source, fetch: shardFetchFor(base) };
  }

  async function runtimeFor(languageId: string): Promise<{ rt?: PackRuntimeLike; reason?: GlossReply['reason']; message?: string; source?: DictionarySource }> {
    const manifest = packs.manifest(languageId);
    if (!manifest || manifest.status !== 'installable') return { reason: 'no-pack' };
    const { base, source, reason, message } = await locatedFor(languageId, manifest);
    if (!base) return { reason, message };
    const cacheKey = `${languageId}@${base}`;
    let rt = runtimes.get(cacheKey);
    if (!rt) {
      const shardFetch = shardFetchFor(base);
      rt = packs.runtime(languageId, { fetch: shardFetch, baseUrl: base });
      if (!rt) return { reason: 'no-pack' };
      shardFetches.set(cacheKey, shardFetch);
      runtimes.set(cacheKey, rt);
    }
    return { rt, source };
  }

  async function stampAttribution(languageId: string, attribution: string): Promise<void> {
    try {
      const patch: Record<string, unknown> = {};
      for (const [k, v] of await readPrefix(opts.area, SHARD_PREFIX, (key) => key.includes(`/${languageId}/`))) {
        const row = v as ShardRow;
        if (row && row.attribution !== attribution) patch[k] = { ...row, attribution };
      }
      if (Object.keys(patch).length) await opts.area.set(patch);
    } catch { /* the attribution also travels with every reply */ }
  }

  async function glossFor(raw: unknown): Promise<GlossReply> {
    const r = (raw ?? {}) as Partial<GlossRequest>;
    const lemma = cleanText(r.lemma, 80);
    if (!lemma || !isLanguageId(r.languageId)) return { ok: false, found: false, senses: [], reason: 'error', message: 'Not a valid gloss request.' };
    const pos = typeof r.pos === 'string' && /^[A-Za-z]{1,8}$/.test(r.pos) ? r.pos : undefined;
    const forms = Array.isArray(r.forms) ? r.forms.map((f) => cleanText(f, 80)).filter((f): f is string => !!f).slice(0, 8) : [];
    const { rt, reason, message, source } = await runtimeFor(r.languageId);
    if (!rt) return { ok: true, found: false, senses: [], reason, message: reason === 'no-pack' ? `No pack with a dictionary is installed for ${r.languageId}.` : message ?? 'No dictionary location is configured. Open GoLearn setup.' };
    const from = source ? { source } : {};
    const counter = [...shardFetches.entries()].find(([k]) => runtimes.get(k) === rt)?.[1];
    const failuresBefore = counter?.failures ?? 0;
    try {
      const g = await rt.gloss(lemma, pos, forms);
      if (!g || !Array.isArray(g.senses) || !g.senses.length) {
        // the runtime swallowed a failed shard fetch: say "offline" (try again) rather than "not in the dictionary"
        if (counter && counter.failures > failuresBefore) return { ok: true, found: false, senses: [], reason: 'offline', message: 'The dictionary could not be reached.', ...from };
        return { ok: true, found: false, senses: [], reason: 'not-found', ...from };
      }
      const senses = [...new Set(g.senses.map((s) => cleanText(s.gloss, 160)).filter((s): s is string => !!s))].slice(0, 6);
      const attribution = cleanText(g.attribution, 200);
      if (attribution) void stampAttribution(r.languageId, attribution);
      const sources = senses.length ? await sourcesFor(r.languageId, lemma) : [];
      return { ok: true, found: senses.length > 0, senses, ...(attribution ? { attribution } : {}), ...(senses.length ? {} : { reason: 'not-found' as const }), ...(sources.length ? { sources } : {}), ...from };
    } catch {
      return { ok: true, found: false, senses: [], reason: 'offline', message: 'The dictionary could not be reached.', ...from };
    }
  }

  /** Feature and construction explanations from the pack manifest (data in the bundle: no fetch needed). */
  function explainFor(raw: unknown): ExplainReply {
    const r = (raw ?? {}) as Partial<ExplainRequest>;
    const none: ExplainReply = { ok: true, features: [], constructions: [], source: 'none' };
    if (!isLanguageId(r.languageId)) return { ...none, ok: false };
    const manifest = packs.manifest(r.languageId);
    if (!manifest) return none;
    const feats = stringRecord(r.features) ?? {};
    const features: FeatureExplanation[] = [];
    for (const [key, value] of Object.entries(feats)) {
      const f = manifest.grammar.features.find((x) => x.key === key);
      if (!f) { features.push({ key, value, label: key }); continue; }
      const rawValues = value.split(',').map((v) => v.trim()).filter(Boolean);
      // French uses Tense=Past/Pres on participles to distinguish past/present participles, not the passé simple/present finite tense.
      // The pack's general Tense glossary has to cover both uses; tailor the short card label to the feature bundle so learners do not
      // see the finite-verb explanation as the name of a participle's form.
      const frenchParticipleTense = r.languageId === 'fr' && (r.pos === 'VERB' || r.pos === 'AUX') && key === 'Tense' && feats.VerbForm === 'Part';
      const names = rawValues.map((v) => frenchParticipleTense
        ? ({ Past: 'past participle', Pres: 'present participle' } as Record<string, string>)[v]
        : f.values[v]).filter((n): n is string => !!n);
      features.push({ key, value, label: f.label, ...(names.length ? { brief: `${names.join(' or ')}` } : {}), explanation: f.explain });
    }
    const ids = Array.isArray(r.constructionIds) ? r.constructionIds.filter((i): i is string => typeof i === 'string' && /^[a-z0-9-]{1,60}$/.test(i)).slice(0, 12) : [];
    const constructions: ConstructionExplanation[] = [];
    for (const id of ids) {
      const c = manifest.grammar.constructions.find((x) => x.id === id);
      if (c) constructions.push({ id, title: c.label, brief: firstSentence(c.explain), explanation: c.explain });
    }
    return { ok: true, features, constructions, source: features.some((f) => f.explanation) || constructions.length ? 'pack' : 'none' };
  }

  /** Whether an installable pack exists for the language (the card says so when it does not). */
  const packAvailable = (languageId: string): boolean => packs.manifest(languageId)?.status === 'installable';

  /**
   * Level 2: the dictionary's full record of a lemma (the `full/` shards: inflection table, etymology, IPA, audio, relations),
   * through the same location resolution as a gloss. A pack runtime without `entry()` (an older build) says so honestly.
   */
  async function entryFor(raw: unknown): Promise<EntryReply> {
    const r = (raw ?? {}) as Partial<EntryRequest>;
    const lemma = cleanText(r.lemma, 80);
    if (!lemma || !isLanguageId(r.languageId)) return { ok: false, found: false, records: [], reason: 'error', message: 'Not a valid entry request.' };
    const pos = typeof r.pos === 'string' && /^[A-Za-z]{1,8}$/.test(r.pos) ? r.pos : undefined;
    const forms = Array.isArray(r.forms) ? r.forms.map((f) => cleanText(f, 80)).filter((f): f is string => !!f).slice(0, 8) : [];
    const { rt, reason, message, source } = await runtimeFor(r.languageId);
    const from = source ? { source } : {};
    if (!rt) return { ok: true, found: false, records: [], reason, message: message ?? (reason === 'no-pack' ? `No pack with a dictionary is installed for ${r.languageId}.` : 'No dictionary location is configured.') };
    const entry = (rt as Partial<PackRuntime>).entry;
    if (typeof entry !== 'function') return { ok: true, found: false, records: [], reason: 'no-full-records', message: 'This build has no full dictionary records.', ...from };
    const counter = [...shardFetches.entries()].find(([k]) => runtimes.get(k) === rt)?.[1];
    const failuresBefore = counter?.failures ?? 0;
    try {
      const got = await entry.call(rt, lemma, pos, forms);
      if (!got || !Array.isArray(got.records) || !got.records.length) {
        // Full-record readers deliberately swallow transport failures. Preserve the distinction
        // between an unavailable dictionary and a successful lookup with no entry.
        if (counter && counter.failures > failuresBefore) return { ok: true, found: false, records: [], reason: 'offline', message: 'The dictionary could not be reached.', ...from };
        return { ok: true, found: false, records: [], reason: 'not-found', ...from };
      }
      const attribution = cleanText(got.attribution, 200);
      const sources = await sourcesFor(r.languageId, lemma);
      return { ok: true, found: true, records: got.records.slice(0, 6), ...(attribution ? { attribution } : {}), ...(sources.length ? { sources } : {}), ...from };
    } catch {
      return { ok: true, found: false, records: [], reason: 'offline', message: 'The dictionary could not be reached.', ...from };
    }
  }

  /** Forget everything this worker holds in memory about locations and parsed dictionaries (after the learner deleted the device's data). */
  function reset(): void { runtimes.clear(); shardFetches.clear(); located.clear(); revalidated.clear(); }

  return { glossFor, entryFor, explainFor, packAvailable, dictionaryAt, locations, reset };
}

export type GlossService = ReturnType<typeof createGlossService>;
