/** Public, immutable reference files (language-store at a pinned Hugging Face revision), separate from learner sync. */
import type { KeyValueArea } from '../../repository-sync/src';

const CACHE_NAME = 'goreview-public-reference-v1';
const NATIVE_PREFIX = 'goreview:public-reference:v1:';
const DEFAULT_NATIVE_LIMIT = 32 * 1024 * 1024;
// The shape of a pinned Language Store root: an https dataset address at one exact 40-character revision. The address itself is the build's
// (config.json, written from packages/language-packs/language-store.json and checked against it by packages/goreview-ios/scripts/native-payload.mjs);
// no source of the app names the host (test/audit/conformance.imports.test.ts, charter principle 13).
const PINNED_BASE = /^https:\/\/[a-z0-9.-]+\/datasets\/[\w.-]+\/[\w.-]+\/resolve\/[a-f0-9]{40}\/$/i;
// every language the review build can enrol (leanBuiltins.ts); Arabic was missing, which refused its dictionary on the phone
const LANGUAGE_CODES = new Set<string>(['sq', 'es', 'de', 'hi', 'th', 'nb', 'nn', 'la', 'he', 'el', 'arc', 'ru', 'fr', 'ko', 'ar']);

const nonEmpty = (v: unknown): boolean => typeof v === 'string' && v.length > 0;
const count = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0;
/**
 * Whether a dictionary manifest is whole enough to keep on the device. This guards the cache only: the dictionary reader's own parser
 * (src/dict/format.ts, reached through packFacts.ts, the app's one door into that tree) stays the judge of what is read from it.
 */
function dictionaryManifestLooksWhole(value: unknown, lang: string): boolean {
  return isRecord(value) && (value.schema === 2 || value.schema === 3) && value.lang === lang
    && nonEmpty(value.id) && nonEmpty(value.attribution) && nonEmpty(value.licence) && nonEmpty(value.builtAt)
    && count(value.entries) && count(value.shards) && typeof value.hasFrequency === 'boolean';
}
const validatedLexiconManifests = new Map<string, { id: string; shards: Record<string, { file: string }> }>();

export interface PublicReferenceFetchOptions {
  /** Exact repo/revision root, ending in `/`; relative reference paths are resolved beneath it. */
  baseUrl: string;
  /** Unauthenticated network transport. */
  fetch: typeof fetch;
  /** Native app KeyValueArea, used only if CacheStorage is unavailable. */
  area?: KeyValueArea;
  /** Test seam; defaults to CacheStorage when present. */
  cacheStorage?: CacheStorage;
  /** Bound for fallback entries, including encoded overhead. Defaults to 32 MiB. */
  maxNativeCacheBytes?: number;
  /** Optional path-aware semantic check, run before saving network responses and on cache hits. */
  validate?: (url: URL, response: Response) => Promise<void> | void;
}

export type PublicReferenceFetcher = typeof fetch & { invalidate(input: RequestInfo | URL): Promise<void> };

let configuredFetcher: PublicReferenceFetcher | undefined;

/** Configures the current native reference source before any language adapter is warmed. */
export function configurePublicReferenceData(fetcher?: PublicReferenceFetcher): void { configuredFetcher = fetcher; }
export const publicReferenceDataConfigured = (): boolean => !!configuredFetcher;

/** Fetches a UTF-8 source string through the same pinned, credential-free, persistent cache used by charts and shards. */
export async function fetchPublicReferenceText(path: string): Promise<string> {
  if (!configuredFetcher) throw new Error('Public reference data is not configured for this app.');
  const response = await configuredFetcher(path);
  if (!response.ok) throw new Error(`Public reference source could not be loaded (${response.status}).`);
  return response.text();
}

function skipSpace(source: string, from: number): number { let i = from; while (/\s/u.test(source[i] ?? '')) i++; return i; }

function readJsonString(source: string, from: number): { value: string; next: number } {
  const start = skipSpace(source, from);
  if (source[start] !== '"') throw new Error('The public reference source has an invalid string literal.');
  let escaped = false;
  for (let i = start + 1; i < source.length; i++) {
    const ch = source[i]!;
    if (escaped) escaped = false;
    else if (ch === '\\') escaped = true;
    else if (ch === '"') return { value: JSON.parse(source.slice(start, i + 1)) as string, next: i + 1 };
  }
  throw new Error('The public reference source has an unterminated string literal.');
}

/** Reads one generated TypeScript export whose value is a JSON string literal; it never evaluates source code. */
export function parseQuotedStringExport(source: string, name: string): string {
  const marker = new RegExp(`export\\s+const\\s+${name}\\s*=`).exec(source);
  if (!marker) throw new Error(`The public reference source is missing ${name}.`);
  return readJsonString(source, marker.index + marker[0].length).value;
}

/** Reads the generated French string table (six properties, each an array of JSON string literals joined by newlines). */
export function parseFrenchStringTable(source: string): Record<string, string> {
  const marker = /export\s+const\s+FR_FULL\b[^=]*=\s*\{/u.exec(source);
  if (!marker) throw new Error('The public French reference source is missing FR_FULL.');
  let cursor = marker.index + marker[0].length;
  const result: Record<string, string> = {};
  for (const key of ['NOUN', 'VERB', 'ADJ', 'ADV', 'PROPN', 'INTJ']) {
    cursor = skipSpace(source, cursor);
    if (source[cursor] === ',') cursor = skipSpace(source, cursor + 1);
    const property = new RegExp(`^${key}\\s*:\\s*\\[`).exec(source.slice(cursor));
    if (!property) throw new Error(`The public French reference source is missing ${key}.`);
    cursor += property[0].length;
    const pieces: string[] = [];
    for (;;) {
      cursor = skipSpace(source, cursor);
      if (source[cursor] === ']') { cursor++; break; }
      const literal = readJsonString(source, cursor);
      pieces.push(literal.value);
      cursor = skipSpace(source, literal.next);
      if (source[cursor] === ',') cursor++;
      else if (source[cursor] !== ']') throw new Error(`The public French reference ${key} table is invalid.`);
    }
    const join = /^\.join\(\s*'\\n'\s*\)/u.exec(source.slice(cursor));
    if (!join) throw new Error(`The public French reference ${key} table is incomplete.`);
    cursor += join[0].length;
    result[key] = pieces.join('\n');
    cursor = skipSpace(source, cursor);
    if (source[cursor] === ',') cursor++;
  }
  return result;
}

interface NativeEntry { v: 1; url: string; savedAt: number; status: number; statusText: string; headers: Array<[string, string]>; body: string }

function pinnedRoot(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error('Public reference data needs a pinned Hugging Face dataset URL.'); }
  if (!PINNED_BASE.test(u.href) || u.username || u.password || u.search || u.hash) {
    throw new Error('Public reference data needs an HTTPS Hugging Face dataset URL pinned to a 40-character revision.');
  }
  return u;
}

function resolveReference(root: URL, input: RequestInfo | URL): URL {
  const raw = input instanceof Request ? input.url : input instanceof URL ? input.href : String(input);
  let url: URL;
  try { url = new URL(raw, root); } catch { throw new Error('Invalid public reference URL.'); }
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || url.username || url.password || url.search || url.hash) {
    throw new Error('Public reference requests must stay under the pinned Hugging Face dataset revision.');
  }
  return url;
}

const errorFor = (url: URL, status?: number): Error => new Error(`Public reference data could not be loaded (${url.pathname.slice(url.pathname.lastIndexOf('/') + 1)}${status ? `: HTTP ${status}` : ': network unavailable'}).`);

async function validateBody(url: URL, response: Response): Promise<void> {
  const bytes = new Uint8Array(await response.clone().arrayBuffer());
  if (!bytes.length) throw new Error('The public reference file is empty.');
  if (url.pathname.endsWith('.json') || url.pathname.endsWith('.json.gz')) {
    let parsed: unknown;
    try {
      let body: ArrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      if (url.pathname.endsWith('.gz') && !response.headers.get('content-encoding')?.toLowerCase().includes('gzip')) {
        if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new Error('bad gzip signature');
        if (typeof DecompressionStream === 'undefined') return; // the runtime can validate the file only when the adapter inflates it
        body = await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      }
      parsed = JSON.parse(new TextDecoder().decode(body));
    } catch { throw new Error(url.pathname.endsWith('.gz') ? 'The public reference gzip/JSON file is invalid.' : 'The public reference JSON is invalid.'); }
    validateKnownJsonShape(url, parsed);
  } else if (/\/grammar\/la\/source\/src\/adapters\/latin\/(?:lexicon-full-data|lexicon-ls-data|lexicon-names-data|priors-data)\.ts$/u.test(url.pathname)) {
    const source = new TextDecoder().decode(bytes);
    const name = url.pathname.endsWith('/lexicon-full-data.ts') ? 'FULL_LEXICON'
      : url.pathname.endsWith('/lexicon-ls-data.ts') ? 'LS_LEXICON'
        : url.pathname.endsWith('/lexicon-names-data.ts') ? 'NAMES_LEXICON' : 'FORM_PRIORS';
    parseQuotedStringExport(source, name);
  } else if (/\/grammar\/fr\/source\/src\/adapters\/french\/lexicon-full-data\.ts$/u.test(url.pathname)) {
    parseFrenchStringTable(new TextDecoder().decode(bytes));
  } else if (url.pathname.endsWith('.gz') && !response.headers.get('content-encoding')?.toLowerCase().includes('gzip')) {
    if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new Error('The public reference gzip file is invalid.');
    if (typeof DecompressionStream !== 'undefined') {
      try { await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
      catch { throw new Error('The public reference gzip file is invalid.'); }
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Semantic guards for public index files whose consumers reject malformed JSON after parsing. */
function validateKnownJsonShape(url: URL, value: unknown): void {
  const path = decodeURIComponent(url.pathname);
  const dictManifest = /\/dict\/([a-z]{2,3})\/manifest\.json$/u.exec(path);
  if (dictManifest) {
    const lang = dictManifest[1]!;
    if (!LANGUAGE_CODES.has(lang) || !dictionaryManifestLooksWhole(value, lang)) throw new Error('The public dictionary manifest is invalid.');
    return;
  }
  const lexiconManifest = /\/lexicon\/([a-z]{2,3})\/[^/]+\/manifest\.json$/u.exec(path);
  if (lexiconManifest) {
    if (!isRecord(value) || value.schema !== 1 || typeof value.id !== 'string' || !value.id
      || typeof value.built !== 'string' || !value.built || !isRecord(value.shards) || !Object.keys(value.shards).length
      || !isRecord(value.source) || typeof value.source.label !== 'string' || !value.source.label
      || typeof value.source.licence !== 'string' || !value.source.licence || typeof value.source.url !== 'string' || !value.source.url) {
      throw new Error('The public lexicon manifest is invalid.');
    }
    for (const [prefix, raw] of Object.entries(value.shards)) {
      if (!prefix || !isRecord(raw) || typeof raw.file !== 'string' || !raw.file || raw.file.includes('/') || raw.file.includes('\\')
        || typeof raw.bytes !== 'number' || !Number.isFinite(raw.bytes) || raw.bytes < 0
        || typeof raw.keys !== 'number' || !Number.isInteger(raw.keys) || raw.keys < 0) throw new Error('The public lexicon manifest is invalid.');
    }
    validatedLexiconManifests.set(url.href.slice(0, url.href.lastIndexOf('/')), { id: value.id, shards: value.shards as Record<string, { file: string }> });
    return;
  }
  const lexiconShard = /\/lexicon\/[a-z]{2,3}\/[^/]+\/([^/]+\.(?:json|json\.gz))$/u.exec(path);
  if (lexiconShard && lexiconShard[1] !== 'form-frequency.json.gz' && lexiconShard[1] !== 'form-frequency.json') {
    const manifest = validatedLexiconManifests.get(url.href.slice(0, url.href.lastIndexOf('/')));
    const descriptor = manifest && Object.entries(manifest.shards).find(([, shard]) => shard.file === lexiconShard[1]);
    if (!isRecord(value) || typeof value.id !== 'string' || !value.id || typeof value.shard !== 'string' || !value.shard
      || !manifest || value.id !== manifest.id || !descriptor || value.shard !== descriptor[0]) {
      throw new Error('The public lexicon shard is invalid.');
    }
    return;
  }
  const dictShard = /\/dict\/([a-z]{2,3})\/s-[0-9a-f]{2,4}\.json$/u.exec(path);
  if (dictShard) {
    const lang = dictShard[1]!;
    if (!LANGUAGE_CODES.has(lang) || !isRecord(value) || Object.values(value).some((entries) => !Array.isArray(entries))) {
      throw new Error('The public dictionary shard is invalid.');
    }
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function responseHeaders(response: Response): Array<[string, string]> {
  return [...response.headers.entries()].filter(([key]) => !['content-length', 'content-encoding', 'set-cookie'].includes(key.toLowerCase()));
}

export function createPublicReferenceFetch(opts: PublicReferenceFetchOptions): PublicReferenceFetcher {
  const root = pinnedRoot(opts.baseUrl);
  const cacheStorage = opts.cacheStorage ?? (typeof globalThis.caches === 'undefined' ? undefined : globalThis.caches);
  const area = opts.area;
  const maxNativeBytes = opts.maxNativeCacheBytes ?? DEFAULT_NATIVE_LIMIT;
  const inflight = new Map<string, Promise<Response>>();
  let writes: Promise<unknown> = Promise.resolve();

  const nativeKey = (url: string): string => NATIVE_PREFIX + encodeURIComponent(url);

  async function cachedResponse(url: URL): Promise<Response | undefined> {
    let hit: Response | undefined;
    try {
      const cache = await cacheStorage?.open(CACHE_NAME);
      hit = await cache?.match(url.href);
      if (hit) {
        try { await validateBody(url, hit); await opts.validate?.(url, hit.clone()); return hit; }
        catch { await cache?.delete(url.href); }
      }
    } catch { /* cache failure is a miss; the public network request may still succeed */ }
    if (!hit && area) {
      const key = nativeKey(url.href);
      try {
        const entry = (await area.get(key))[key] as Partial<NativeEntry> | undefined;
        if (entry?.v === 1 && entry.url === url.href && entry.status === 200 && typeof entry.body === 'string' && Array.isArray(entry.headers)) {
          try {
            const bytes = decodeBase64(entry.body);
            const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
            const nativeHit = new Response(body, { status: 200, statusText: entry.statusText, headers: entry.headers });
            await validateBody(url, nativeHit); await opts.validate?.(url, nativeHit.clone()); return nativeHit;
          }
          catch { await area.remove(key); }
        }
      } catch { /* native cache failure is a miss */ }
    }
    return undefined;
  }

  async function persist(url: URL, response: Response): Promise<void> {
    if (cacheStorage) {
      try { const cache = await cacheStorage.open(CACHE_NAME); await cache.put(url.href, response.clone()); return; } catch { /* bounded native fallback */ }
    }
    if (!area) return;
    const bytes = new Uint8Array(await response.clone().arrayBuffer());
    const entry: NativeEntry = { v: 1, url: url.href, savedAt: Date.now(), status: 200, statusText: response.statusText, headers: responseHeaders(response), body: encodeBase64(bytes) };
    const serialized = JSON.stringify(entry);
    const itemBytes = serialized.length * 2;
    if (itemBytes > maxNativeBytes) return;
    const key = nativeKey(url.href);
    const run = writes.then(async () => {
      const keys = (await area.list(NATIVE_PREFIX)).filter((k) => k !== key);
      const values = await area.get(keys);
      const entries = keys.flatMap((k) => {
        const v = values[k] as Partial<NativeEntry> | undefined;
        return v?.v === 1 && typeof v.savedAt === 'number' ? [{ key: k, at: v.savedAt, size: JSON.stringify(v).length * 2 }] : [];
      }).sort((a, b) => a.at - b.at);
      let used = entries.reduce((n, e) => n + e.size, 0);
      const remove: string[] = [];
      while (used + itemBytes > maxNativeBytes && entries.length) { const oldest = entries.shift()!; used -= oldest.size; remove.push(oldest.key); }
      if (remove.length) await area.remove(remove);
      await area.set({ [key]: entry });
    });
    writes = run.catch(() => undefined);
    await run;
  }

  const fetchReference: typeof fetch = async (input, init = {}) => {
    const method = init.method ?? (input instanceof Request ? input.method : 'GET');
    if (method.toUpperCase() !== 'GET') throw new Error('Public reference data only supports GET requests.');
    if (init.body !== undefined || (input instanceof Request && input.body !== null)) throw new Error('Public reference GET requests cannot include a body.');
    const url = resolveReference(root, input);
    const existing = inflight.get(url.href);
    if (existing) return (await existing).clone();
    const job = (async () => {
      const cached = await cachedResponse(url);
      if (cached) return cached;
      let response: Response;
      try {
        response = await opts.fetch(url.href, { method: 'GET', credentials: 'omit', mode: 'cors', cache: 'no-store', redirect: 'follow', signal: init.signal ?? (input instanceof Request ? input.signal : undefined) });
      } catch { throw errorFor(url); }
      if (!response.ok) throw errorFor(url, response.status);
      try { await validateBody(url, response); await opts.validate?.(url, response.clone()); } catch (e) { throw e instanceof Error ? e : errorFor(url); }
      await persist(url, response);
      return response;
    })();
    inflight.set(url.href, job);
    try { return (await job).clone(); }
    finally { inflight.delete(url.href); }
  };
  const publicFetch = fetchReference as PublicReferenceFetcher;
  publicFetch.invalidate = async (input) => {
    const url = resolveReference(root, input);
    try { const cache = await cacheStorage?.open(CACHE_NAME); await cache?.delete(url.href); } catch { /* fall through to native cache */ }
    try { await area?.remove(nativeKey(url.href)); } catch { /* best-effort cache invalidation */ }
  };
  return publicFetch;
}
