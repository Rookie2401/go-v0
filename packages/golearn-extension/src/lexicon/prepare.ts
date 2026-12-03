/**
 * The full form indexes (word charts) of Greek, Hebrew, Russian, Korean and Arabic: the sharded sets under `lexicon/<lang>/<set>/`
 * (built by npm run lexicon:shard, published in the Language Store) are loaded on demand BEFORE a lookup is parsed, so the card
 * reads the selection with the same sources Biblia has (Attic and Homeric readings, Modern Hebrew and Greek, the whole Tanakh),
 * not the compiled core alone. `prepare(languageId, text)` fetches the shards the text's words live in; a failure is remembered
 * for that set (`unavailable()`), and the lookup goes on with what is installed (the card's Variants rows say "not loaded"); nothing is logged.
 *
 * Where the files are read from. In the extension: the background worker (`remote`, the bridge's `lexiconFile`), which reads them from
 * the Language Store and keeps what it read (background/lexicon.ts). The extension carries no chart of its own (owner, 2026-12-02), and the
 * content script still makes no network call. With no `remote` (a harness page with no `chrome.runtime`; tests): a URL, `/dist/lexicon/…` on
 * the page's origin, or what `runtime.getURL` gives.
 */
import type { ShardLoader, ShardSource } from '../../../../src/adapters/shared/shards';
import { createGreekShardLoader } from '../../../../src/adapters/greek/shards';
import { createHebrewShardLoader } from '../../../../src/adapters/hebrew/shards';
import { createRussianShardLoader } from '../../../../src/adapters/russian/shards';
import type { UrlLoaderApi } from '../analysers/urlLoader';
import { analyserExtras, getAnalyser, setLexiconNotLoaded } from '../parser/registry';
import { dataManifestUrl } from '../../../../src/dict/manifest-name';
import type { LexiconFileReply } from '../protocol';
import { LEXICON_SETS } from './sets';
import { base64ToBytes } from './wire';

export { LEXICON_SETS };

/** The worker's answer for one chart file (the content bridge's `lexiconFile`). */
export type LexiconRemote = (path: string) => Promise<LexiconFileReply | undefined>;
/** Korean's whole stem lexicon is about 1.3 MB gzip in some forty-five shards and a page loads most of it: it may keep more of them than the other sets. */
const MAX_LOADED: Readonly<Record<string, number>> = { ko: 64 };

/**
 * The languages whose word list is loaded BEFORE a scan of Active or Reading Analysis analyses a page (the card has always prepared its own text).
 * Korean: its compiled core holds about a fifth of the lexicon and names other lemmas than the full lexicon does (감자 → 감다), so a scan on the core
 * alone would name one item and the card another, and a page's answer would change after any lookup. Greek, Hebrew and Russian keep loading on the
 * first lookup, as they did, until their own measurement says otherwise (their shard sets are far larger). Arabic IS in the list (the lead's decision): a first scan made with the compiled
 * core alone and never repeated under-credits a page (a core key that is only partial credits no lemma until its shard loads). Its full word list is
 * 179 shards (7.9 MB), so the wait could cost. Measured (rig runs F and H, ar.mjs step E3, 113-word prose page, 2026-11-26): 1,470 ms (run F, after the run's earlier lookups) and 1,100 ms (run H, Active alone on a fresh profile) from switching Active on to the first highlight, with 0 lexicon/ar shard requests before it in both. The request log of run H shows no lexicon/ar request at all, so the 0 is not proof the wait is free: whether the shards were not needed or the requests are not visible to the rig is OPEN (AR-PROVISIONAL; no cold figure on a page with many non-core words).
 */
export const PREPARE_BEFORE_SCAN: ReadonlySet<string> = new Set(['ko', 'ar']);

export function lexiconUrl(chromeApi: UrlLoaderApi | undefined, base: string | undefined, path: string): string {
  return chromeApi?.runtime.getURL ? chromeApi.runtime.getURL(`lexicon/${path}`) : new URL(`/dist/lexicon/${path}`, base).href;
}

export interface LexiconPreparer {
  /** Loads the shards the text's words need for this language; resolves when they are installed (or have failed). */
  prepare(languageId: string, text: string): Promise<{ sets: string[]; failed: string[] }>;
  /** The sets whose manifest could not be read (reported once each). */
  unavailable(): string[];
}

/** A shard source that asks the worker: the file's bytes come back as base64; any failure throws with the worker's reason. */
export function remoteShardSource(remote: LexiconRemote): ShardSource {
  const bytesOf = async (path: string): Promise<Uint8Array> => {
    const r = await remote(path);
    if (!r || !r.ok || typeof r.data !== 'string') throw new Error(`${path}: ${r?.reason ?? 'no answer'}`);
    return base64ToBytes(r.data);
  };
  return {
    async fetchJson(path) { return JSON.parse(new TextDecoder().decode(await bytesOf(path))) as unknown; },
    fetchBytes: bytesOf,
  };
}

export function createLexiconPreparer(chromeApi: UrlLoaderApi | undefined, fetcher: typeof fetch = globalThis.fetch, base: string | undefined = typeof location === 'undefined' ? undefined : location.href, maxLoaded = 48, remote?: LexiconRemote): LexiconPreparer {
  const loaders = new Map<string, Promise<ShardLoader | undefined>>();
  const unavailable = new Set<string>();
  const source: ShardSource = remote ? remoteShardSource(remote) : {
    async fetchJson(path) { const r = await fetcher(dataManifestUrl(lexiconUrl(chromeApi, base, path), undefined, !chromeApi?.runtime.getURL)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); },
    async fetchBytes(path) { const r = await fetcher(dataManifestUrl(lexiconUrl(chromeApi, base, path), undefined, !chromeApi?.runtime.getURL)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); },
  };
  const loaderOf = (set: string): Promise<ShardLoader | undefined> => {
    let p = loaders.get(set);
    if (!p) {
      // the analyser chunk's own factory installs into the chunk's index store; the src factories serve only an analyser registered from src (tests)
      // Korean has NO src factory here on purpose: its loader needs the stem rules (korean/stems.ts, hangul.ts), about 7 KB that would sit in the
      // content script of every page for the sake of tests; the Korean analyser chunk brings its own factory, and tests register it the same way
      const fromChunk = analyserExtras(set.slice(0, 2))?.createShardLoader;
      if (!fromChunk && set.startsWith('ko/')) { unavailable.add(set); p = Promise.resolve(undefined); loaders.set(set, p); return p; }
      const make = fromChunk ?? (set.startsWith('el/') ? createGreekShardLoader : set.startsWith('ru/') ? createRussianShardLoader : createHebrewShardLoader);
      // the content script logs nothing (test/audit/security.bundle.test.ts): a missing set is remembered here and shows on the card as "not loaded"
      p = make(source, { base: set, maxLoaded: Math.max(maxLoaded, MAX_LOADED[set.slice(0, 2)] ?? 0) }).then((l) => l as ShardLoader, () => { unavailable.add(set); return undefined; });
      loaders.set(set, p);
    }
    return p;
  };
  return {
    unavailable: () => [...unavailable],
    async prepare(languageId, text) {
      const sets = LEXICON_SETS[languageId] ?? [];
      const adapter = getAnalyser(languageId);
      if (!sets.length || !adapter || !text) return { sets: [], failed: [] };
      const keys = adapter.tokenize(text).filter((t) => t.isWord).map((t) => t.normalized);
      const failed: string[] = [];
      const used: string[] = [];
      await Promise.all(sets.map(async (set) => {
        const loader = await loaderOf(set);
        if (!loader) { failed.push(set); return; }
        const r = await loader.ensure(keys);
        used.push(set);
        if (r.failed.length) failed.push(`${set}: ${r.failed.length} shard${r.failed.length === 1 ? '' : 's'} (${r.failed[0][1]})`);
      }));
      setLexiconNotLoaded(languageId, failed.length > 0); // the card says "could not be loaded", not "not in the word list"
      return { sets: used, failed };
    },
  };
}
