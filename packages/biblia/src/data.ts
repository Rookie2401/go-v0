/**
 * The texts, exactly as the Biblia app's build has them (packages/biblia/public/data, copied by npm run biblia:import):
 *   Hebrew  { book, chapters: [{ n, verses: [{ n, t, w, kq?, pe?, s?, nun?, note?, absent? }] }] }   t = the verse as MAM prints it; w = one
 *           Open Scriptures reading per maqaf-split content word: [lemma chain, morph code, segmented form?] or null (unaligned)
 *   Greek   { book, chapters: [{ n, verses: [{ n, w: [[printed, lemma, pos, parse?], …] }] }] }   MorphGNT per printed token
 *   a translation edition (Hindi, Thai, German, Spanish)   { book, chapters: [{ n, verses: [{ n, t, p?, d? }] }] }   the edition's wording read from
 *           its publisher's USFM (src/usfm.ts), written by that edition's build
 * The reader shows `t` (Hebrew) or the printed tokens joined by spaces (Greek); the `w` columns are the sources' own readings of those
 * very words, not analysed here (PLAN14 §6: the Go analysers read the text; the full indexes carry the same readings).
 */
import { installHebrewIndex, type HebrewFormIndex } from '../../../src/adapters/hebrew/index-store';
import { installGreekIndex, type GreekFormIndex } from '../../../src/adapters/greek/index-store';
import { createGreekShardLoader, type GreekShardLoader } from '../../../src/adapters/greek/shards';
import { createHebrewShardLoader, type HebrewShardLoader } from '../../../src/adapters/hebrew/shards';
import type { BibliaLang, TranslationLang } from './canon';
import type { TextBook, TextVerse } from './usfm';

export type HiBook = TextBook;
export type HiVerse = TextVerse;
export type { TextBook, TextVerse };

export type HeTok = [lemma: string, morph: string, seg?: string];
export type GrTok = [printed: string, lemma: string, pos: string, parse?: string];
export interface HeVerse { n: number; t: string; w: Array<HeTok | null>; kq?: Array<{ k: string; q: string }>; pe?: 1; s?: 1; nun?: 1; note?: string; absent?: 1 }
export interface GrVerse { n: number; w: GrTok[] }
export interface Chapter<V> { n: number; verses: V[] }
export interface HeBook { book: string; chapters: Chapter<HeVerse>[] }
export interface GrBook { book: string; chapters: Chapter<GrVerse>[] }
export type AnyBook = ({ lang: 'he' } & HeBook) | ({ lang: 'el' } & GrBook) | ({ lang: TranslationLang } & TextBook);

export interface DataSource { fetchJson(path: string): Promise<unknown>; fetchBytes?(path: string): Promise<Uint8Array>; invalidate?(path: string): Promise<void>; remoteReferences?: boolean }

export const fetchJsonWith = (fetcher: typeof fetch, base = './'): DataSource => ({
  async fetchJson(path) {
    const r = await fetcher(`${base}${path}`);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  },
  async fetchBytes(path) {
    const r = await fetcher(`${base}${path}`);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  },
});

export interface RemoteReferenceOptions {
  /** Immutable Hugging Face snapshot URL (ending in a slash). */
  baseUrl: string;
  fetcher: typeof fetch & { invalidate?: (input: RequestInfo | URL) => Promise<void> };
}

/** Maps the original reader's logical paths to the immutable Language Store layout. */
export function remoteReferencePath(path: string): string {
  if (path === 'data/canon.json') return 'scripture/canon.json';
  const book = /^data\/(he|el)\/([A-Za-z0-9_-]+\.json)$/.exec(path);
  if (book) return `scripture/${book[1]}/${book[2]}`;
  if (path.startsWith('lexicon/')) return path;
  throw new Error(`Unsupported remote Biblia reference asset: ${path}`);
}

/** On-demand, cache-first access to public reference assets. No credentials or learner data are sent. */
export function remoteReferenceSource(options: RemoteReferenceOptions): DataSource {
  const base = options.baseUrl.replace(/\/+$/, '') + '/';
  const invalidate = async (path: string): Promise<void> => {
    const remotePath = remoteReferencePath(path);
    await options.fetcher.invalidate?.(new URL(remotePath, base));
  };
  async function bytes(path: string): Promise<Uint8Array> {
    const remotePath = remoteReferencePath(path);
    let response: Response;
    try { response = await options.fetcher(new URL(remotePath, base).href, { method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' } }); }
    catch { throw new Error('Reference data is unavailable offline; connect to the internet and retry.'); }
    if (!response.ok) throw new Error(`Reference data is unavailable (${response.status}); check your connection and retry.`);
    return new Uint8Array(await response.arrayBuffer());
  }
  return {
    async fetchBytes(path) { return bytes(path); },
    async fetchJson(path) {
      const value = new TextDecoder().decode(await bytes(path));
      let parsed: unknown;
      try { parsed = JSON.parse(value) as unknown; } catch {
        await invalidate(path);
        throw new Error(`Reference data is invalid: ${path}. Check your connection and retry.`);
      }
      return parsed;
    },
    invalidate,
    remoteReferences: true,
  };
}

export class Texts {
  private readonly books = new Map<string, Promise<AnyBook>>();
  constructor(private readonly src: DataSource) {}
  loadBook(lang: BibliaLang, id: string): Promise<AnyBook> {
    const key = `${lang}/${id}`;
    let p = this.books.get(key);
    if (!p) {
      p = this.src.fetchJson(`data/${lang}/${id}.json`).then(async (j) => {
        const b = j as { book?: string; chapters?: unknown };
        if (!b || b.book !== id || !Array.isArray(b.chapters)) {
          await this.src.invalidate?.(`data/${lang}/${id}.json`);
          throw new Error(`${key}: not a book file`);
        }
        return { lang, ...(b as HeBook | GrBook | HiBook) } as AnyBook;
      });
      this.books.set(key, p);
      p.catch(() => this.books.delete(key));
    }
    return p;
  }
}

/** The Greek verse as text: the printed tokens joined by spaces (MorphGNT keeps punctuation on the token). */
export const greekVerseText = (v: GrVerse): string => v.w.map((t) => t[0]).join(' ');

export type OriginalLanguage = 'he' | 'arc';

/** Canonical Aramaic intervals are a fallback for an edition token whose morphology is missing. */
export function canonicalAramaicVerse(book: string, chapter: number, verse: number): boolean {
  const id = book.toLowerCase();
  if (id === 'dan') return chapter >= 2 && chapter <= 7 && (chapter > 2 || verse >= 5) && (chapter < 7 || verse <= 28);
  if (id === 'ezr' || id === 'ezra') return (chapter === 4 && verse >= 8) || (chapter === 5) || (chapter === 6 && verse <= 18) || (chapter === 7 && verse >= 12 && verse <= 26);
  return id === 'jer' && chapter === 10 && verse === 11;
}

/** OSHB morphology begins with its language letter (H Hebrew, A Aramaic), followed by slash-separated morpheme codes. */
export function languageOfHeToken(book: string, chapter: number, verse: number, morph?: string | null): OriginalLanguage {
  const language = (morph ?? '')[0];
  if (language === 'A') return 'arc';
  if (language === 'H') return 'he';
  return canonicalAramaicVerse(book, chapter, verse) ? 'arc' : 'he';
}

/** A verse is marked Aramaic if all of its aligned word readings resolve to Aramaic. Mixed verses remain per-token. */
export function verseIsAramaic(v: HeVerse, book = '', chapter = 0): boolean {
  const words = v.w.filter((t): t is HeTok => !!t);
  return words.length > 0 && words.every((t) => languageOfHeToken(book, chapter, v.n, t[1]) === 'arc');
}

export interface IndexLoad {
  he: boolean; el: boolean;
  /** the sharded Ancient Greek tables (Attic, Homeric …), loaded per chapter */ ancient?: GreekShardLoader;
  /** the sharded Modern Greek tables, loaded per chapter (the Modern row of Variants, Modern descendants) */ modernEl?: GreekShardLoader;
  /** the sharded Modern Hebrew tables, loaded per chapter (the Modern row of Variants) */ modernHe?: HebrewShardLoader;
  notes: string[];
}

/** Installs the full Biblical and Koine form indexes (public/lexicon/{he,el}, built locally) so every word of the text has its source's reading; says which could not be loaded. */
export async function installFullIndexes(src: DataSource, onlyLang?: 'he' | 'el', strict = false): Promise<IndexLoad> {
  const out: IndexLoad = { he: false, el: false, notes: [] };
  let heIndex: HebrewFormIndex | undefined;
  let elIndex: GreekFormIndex | undefined;
  if (!onlyLang || onlyLang === 'he') {
    try {
      const index = await src.fetchJson('lexicon/he/biblical-index.json') as HebrewFormIndex;
      if (!index || index.schema !== 1 || typeof index.id !== 'string' || !index.lemmas || !index.forms || !index.consonantal || !index.source) throw new Error('Biblical Hebrew index has an invalid schema.');
      heIndex = index;
      out.modernHe = await createHebrewShardLoader(src, { base: 'lexicon/he/modern', maxLoaded: 24 });
    } catch (e) {
      await Promise.all(['lexicon/he/biblical-index.json', 'lexicon/he/modern/manifest.json'].map((path) => src.invalidate?.(path)));
      out.notes.push(`Biblical Hebrew reference data could not be loaded (${e instanceof Error ? e.message : String(e)}). Check your connection and retry.`);
    }
  }
  if (!onlyLang || onlyLang === 'el') {
    try {
      const index = await src.fetchJson('lexicon/el/koine-index.json') as GreekFormIndex;
      if (!index || index.schema !== 1 || typeof index.id !== 'string' || !index.lemmas || !index.forms || !index.bare || !index.source) throw new Error('Koine Greek index has an invalid schema.');
      elIndex = index;
      out.ancient = await createGreekShardLoader(src, { base: 'lexicon/el/ancient', maxLoaded: 48 });
      out.modernEl = await createGreekShardLoader(src, { base: 'lexicon/el/modern', maxLoaded: 24 });
    } catch (e) {
      await Promise.all(['lexicon/el/koine-index.json', 'lexicon/el/ancient/manifest.json', 'lexicon/el/modern/manifest.json'].map((path) => src.invalidate?.(path)));
      out.notes.push(`Koine Greek reference data could not be loaded (${e instanceof Error ? e.message : String(e)}). Check your connection and retry.`);
    }
  }
  if (strict && out.notes.length) throw new Error(out.notes.join(' '));
  if (heIndex) { installHebrewIndex(heIndex); out.he = true; }
  if (elIndex) { installGreekIndex(elIndex); out.el = true; }
  return out;
}
