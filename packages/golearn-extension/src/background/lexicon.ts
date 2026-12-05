/**
 * The word charts (the sharded form indexes of Greek, Hebrew, Russian, Korean and Arabic: `lexicon/<lang>/<set>/`) read from the
 * Language Store, in the BACKGROUND only (owner, 2026-12-02: the extension carries no dictionary of its own and reads the Store).
 *
 * The content script never fetches a chart file: it asks (`golearn:lexicon-file`, one path such as `el/ancient/manifest.json`) and gets
 * the file's bytes back as base64 text. Where a set is read from is the gloss service's list of locations (the learner's dictionary
 * address when one is set, then the hosted copy named in the extension's own `app/config.json`): the first whose
 * `lexicon/<set>/manifest.json` answers. The path is checked before anything is fetched: a known set, and a file that set's manifest lists.
 *
 * Every file read is kept in the worker's IndexedDB (dictionaryStore.ts) under `lexicon/<set>/<file>`, language `lexicon:<lang>`, with the
 * revision `<location>#<manifest id>`. A kept file is served only while it belongs to the manifest in use, so a chart read once works with
 * no connection, and a new address (a new pinned revision of the Store) or a rebuilt set never mixes old shards with a new manifest:
 * the set's old files are deleted when its manifest is replaced. A set whose location cannot be reached is served from what is kept.
 *
 * GoReview, as a page of the extension, asks the same way (2026-12-05: its own review/lexicon left the package). Besides the sets it reads two
 * whole indexes that lie beside them (`LEXICON_WHOLE_INDEXES`: the Koine Greek index and the Biblical Hebrew index). Each is read from the
 * location of the set it is named with and kept under that set's revision, as `lexicon/<lang>/<file>`.
 */
import type { LexiconFileReply } from '../protocol';
import { LEXICON_WHOLE_INDEXES, parseLexiconPath, type LexiconPath } from '../lexicon/sets';
import { bytesToBase64 } from '../lexicon/wire';
import type { DictionaryStore } from './dictionaryStore';
import type { GlossService } from './gloss';

/** How long one location's set manifest may take before that location counts as unreachable. */
export const LEXICON_PROBE_MS = 4000;
/** How long a whole index (megabytes, not a shard) may take to begin answering. */
export const LEXICON_WHOLE_MS = 60_000;
/** Chart files asked of the network at one time (a Korean or Arabic page asks for dozens at once). */
export const LEXICON_CONCURRENCY = 8;

export interface LexiconServiceOptions {
  /** The gloss service's location list (`locations`). */
  gloss: Pick<GlossService, 'locations'>;
  fetch: typeof fetch;
  /** Where files are kept; absent (no IndexedDB): every file is read from the network. */
  store?: Pick<DictionaryStore, 'entry' | 'write' | 'list' | 'removeFiles'>;
}

interface SetLocation { base: string; id: string; revision: string; manifest: Uint8Array; files: ReadonlySet<string> }
type Failure = { reason: NonNullable<LexiconFileReply['reason']> };
type Located = SetLocation | Failure;

const failed = (l: Located): l is Failure => 'reason' in l;
const slash = (base: string): string => base.replace(/\/+$/, '') + '/';
const fileId = (set: string, name: string): string => `lexicon/${set}/${name}`;
const langKey = (set: string): string => `lexicon:${set.split('/')[0]}`;
/** The kept ids of the whole indexes read with a set. */
const wholeIdsOf = (set: string): string[] => Object.entries(LEXICON_WHOLE_INDEXES).filter(([, s]) => s === set).map(([p]) => `lexicon/${p}`);

/** A set manifest's id and the files it lists; undefined when the bytes are not a shard manifest. */
function readManifest(bytes: Uint8Array): { id: string; files: Set<string> } | undefined {
  try {
    const m = JSON.parse(new TextDecoder().decode(bytes)) as { schema?: unknown; id?: unknown; shards?: unknown };
    if (!m || m.schema !== 1 || typeof m.id !== 'string' || !m.id || !m.shards || typeof m.shards !== 'object') return undefined;
    const files = new Set<string>();
    for (const s of Object.values(m.shards as Record<string, { file?: unknown }>)) if (s && typeof s.file === 'string') files.add(s.file);
    return { id: m.id, files };
  } catch { return undefined; }
}

export function createLexiconService(opts: LexiconServiceOptions) {
  const located = new Map<string, Promise<Located>>();
  const revalidated = new Set<string>();
  const inFlight = new Map<string, Promise<LexiconFileReply>>();
  let running = 0;
  const waiting: Array<() => void> = [];

  /** At most LEXICON_CONCURRENCY requests at once, so a request's own time limit starts when it is sent. */
  async function limited<T>(job: () => Promise<T>): Promise<T> {
    if (running >= LEXICON_CONCURRENCY) await new Promise<void>((resolve) => waiting.push(resolve));
    running += 1;
    try { return await job(); } finally { running -= 1; waiting.shift()?.(); }
  }

  async function fetchManifest(base: string, set: string): Promise<{ bytes: Uint8Array; id: string; files: Set<string> } | 'missing' | 'unreachable'> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const req = opts.fetch(`${base}lexicon/${set}/manifest.json`, { timeoutMs: LEXICON_PROBE_MS } as RequestInit);
      req.catch(() => undefined); // a probe that lost the race must not become an unhandled rejection
      const res = await Promise.race([req, new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), LEXICON_PROBE_MS); })]);
      if (!res) return 'unreachable';
      if (!res.ok) return res.status >= 500 ? 'unreachable' : 'missing';
      const bytes = new Uint8Array(await res.arrayBuffer());
      const read = readManifest(bytes);
      return read ? { bytes, ...read } : 'missing';
    } catch { return 'unreachable'; } finally { if (timer !== undefined) clearTimeout(timer); }
  }

  /** The set's kept manifest and where it came from. */
  async function kept(set: string): Promise<SetLocation | undefined> {
    const row = await opts.store?.entry(fileId(set, 'manifest.json'));
    if (!row) return undefined;
    const cut = row.revision.lastIndexOf('#');
    const read = readManifest(row.bytes);
    if (cut <= 0 || !read || row.revision.slice(cut + 1) !== read.id) return undefined;
    return { base: row.revision.slice(0, cut), id: read.id, revision: row.revision, manifest: row.bytes, files: read.files };
  }

  /** A manifest read from a location becomes the set's manifest: files kept for another revision of the set go, the manifest is kept. */
  async function adopt(set: string, base: string, m: { bytes: Uint8Array; id: string; files: Set<string> }): Promise<SetLocation> {
    const revision = `${base}#${m.id}`;
    if (opts.store) {
      try {
        const prefix = `lexicon/${set}/`;
        const whole = wholeIdsOf(set);
        const stale = (await opts.store.list(langKey(set))).filter((f) => (f.id.startsWith(prefix) || whole.includes(f.id)) && f.revision !== revision).map((f) => f.id);
        if (stale.length) await opts.store.removeFiles(stale);
        await opts.store.write({ id: fileId(set, 'manifest.json'), lang: langKey(set), revision, size: m.bytes.length, bytes: m.bytes });
      } catch { /* nothing kept: the set is read from the network */ }
    }
    return { base, id: m.id, revision, manifest: m.bytes, files: m.files };
  }

  async function search(set: string): Promise<Located> {
    const candidates = (await opts.gloss.locations()).map((c) => slash(c.base));
    const have = await kept(set).catch(() => undefined);
    // what this device already reads the set from, while that is still one of today's locations: no request before the first word
    if (have && candidates.includes(have.base)) { queueMicrotask(() => revalidate(set, have)); return have; }
    let unreachable = false;
    for (const base of candidates) {
      const m = await fetchManifest(base, set);
      if (m === 'missing') continue;
      if (m === 'unreachable') { unreachable = true; continue; }
      revalidated.add(set);
      return adopt(set, base, m);
    }
    // no location answers: what is kept still reads (its location may be gone from the list, or the device is offline)
    if (have) return have;
    if (!candidates.length) return { reason: 'no-location' };
    return { reason: unreachable ? 'offline' : 'missing' };
  }

  /** Once per worker life per set, never awaited by a request: a kept manifest is checked against its location; a rebuilt set replaces it. */
  function revalidate(set: string, was: SetLocation): void {
    if (revalidated.has(set)) return;
    revalidated.add(set);
    void (async () => {
      const m = await fetchManifest(was.base, set);
      if (m === 'missing' || m === 'unreachable' || m.id === was.id) return;
      located.set(set, Promise.resolve(await adopt(set, was.base, m)));
    })().catch(() => undefined);
  }

  function locatedFor(set: string): Promise<Located> {
    let loc = located.get(set);
    if (!loc) {
      const mine = search(set).catch((): Located => ({ reason: 'offline' }));
      loc = mine;
      located.set(set, mine);
      // a failed search is made again on the next request
      void mine.then((l) => { if (failed(l) && located.get(set) === mine) located.delete(set); });
    }
    return loc;
  }

  async function read(at: LexiconPath): Promise<LexiconFileReply> {
    const { set, name, whole } = at;
    const loc = await locatedFor(set);
    if (failed(loc)) return { ok: false, reason: loc.reason };
    if (!whole) {
      if (name === 'manifest.json') return { ok: true, data: bytesToBase64(loc.manifest) };
      if (!loc.files.has(name)) return { ok: false, reason: 'missing' };
    }
    // a whole index lies beside the sets (lexicon/<lang>/<file>); it is read where its set is read and kept under the set's revision
    const under = whole ?? `${set}/${name}`;
    const id = `lexicon/${under}`;
    const row = await opts.store?.entry(id);
    if (row && row.revision === loc.revision) return { ok: true, data: bytesToBase64(row.bytes) };
    let res: Response;
    try { res = await limited(() => opts.fetch(`${loc.base}lexicon/${under}`, whole ? ({ timeoutMs: LEXICON_WHOLE_MS } as RequestInit) : undefined)); } catch { return { ok: false, reason: 'offline' }; }
    if (!res.ok) return { ok: false, reason: res.status >= 500 ? 'offline' : 'missing' };
    let bytes: Uint8Array;
    try { bytes = new Uint8Array(await res.arrayBuffer()); } catch { return { ok: false, reason: 'offline' }; }
    try { await opts.store?.write({ id, lang: langKey(set), revision: loc.revision, size: bytes.length, bytes }); } catch { /* no room: the file is used this once */ }
    return { ok: true, data: bytesToBase64(bytes) };
  }

  /** One chart file for the content script or for GoReview's page. Never throws: every failure is a `reason`. */
  async function file(raw: unknown): Promise<LexiconFileReply> {
    const at = parseLexiconPath((raw as { path?: unknown } | null | undefined)?.path);
    if (!at) return { ok: false, reason: 'bad-request' };
    const key = at.whole ?? `${at.set}/${at.name}`;
    let job = inFlight.get(key);
    if (!job) {
      job = read(at).catch((): LexiconFileReply => ({ ok: false, reason: 'offline' })).finally(() => inFlight.delete(key));
      inFlight.set(key, job);
    }
    return job;
  }

  /** Forget what this worker holds in memory about locations (after the learner deleted the device's data). */
  function reset(): void { located.clear(); revalidated.clear(); }

  return { file, reset };
}

export type LexiconService = ReturnType<typeof createLexiconService>;
