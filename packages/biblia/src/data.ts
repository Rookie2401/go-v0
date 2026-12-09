/**
 * The texts, exactly as the Biblia app's build has them (packages/biblia/public/data, copied by npm run biblia:import):
 *   Hebrew  { book, chapters: [{ n, verses: [{ n, t, w, kq?, pe?, s?, nun?, note?, absent? }] }] }   t = the verse as MAM prints it; w = one
 *           Open Scriptures reading per maqaf-split content word: [lemma chain, morph code, segmented form?] or null (unaligned)
 *   Greek   { book, chapters: [{ n, verses: [{ n, w: [[printed, lemma, pos, parse?], …] }] }] }   MorphGNT per printed token
 *   a translation edition (Hindi, Thai, German, Spanish)   { book, chapters: [{ n, verses: [{ n, t, p?, d? }] }] }   the edition's wording read from
 *           its publisher's USFM (src/usfm.ts), written by that edition's build
 *   an author edition (Augustine in Latin)   the same shape, each unit a sentence of the corpus with the optional s / l / h of src/usfm.ts,
 *           written by that edition's build from the corpus (src/author.ts)
 * The reader shows `t` (Hebrew) or the printed tokens joined by spaces (Greek); the `w` columns are the sources' own readings of those
 * very words, not analysed here (PLAN14 §6: the Go analysers read the text; the full indexes carry the same readings).
 */
import { installHebrewIndex, type HebrewFormIndex } from '../../../src/adapters/hebrew/index-store';
import { installGreekIndex, type GreekFormIndex } from '../../../src/adapters/greek/index-store';
import { createGreekShardLoader, type GreekShardLoader } from '../../../src/adapters/greek/shards';
import { createHebrewShardLoader, type HebrewShardLoader } from '../../../src/adapters/hebrew/shards';
import type { AuthorLang, BibliaLang, TranslationLang } from './canon';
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
export type AnyBook = ({ lang: 'he' } & HeBook) | ({ lang: 'el' } & GrBook) | ({ lang: TranslationLang | AuthorLang } & TextBook);

export interface DataSource { fetchJson(path: string): Promise<unknown>; fetchBytes?(path: string): Promise<Uint8Array> }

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

export class Texts {
  private readonly books = new Map<string, Promise<AnyBook>>();
  constructor(private readonly src: DataSource) {}
  loadBook(lang: BibliaLang, id: string): Promise<AnyBook> {
    const key = `${lang}/${id}`;
    let p = this.books.get(key);
    if (!p) {
      p = this.src.fetchJson(`data/${lang}/${id}.json`).then((j) => {
        const b = j as { book?: string; chapters?: unknown };
        if (!b || b.book !== id || !Array.isArray(b.chapters)) throw new Error(`${key}: not a book file`);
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
export async function installFullIndexes(src: DataSource): Promise<IndexLoad> {
  const out: IndexLoad = { he: false, el: false, notes: [] };
  try { installHebrewIndex((await src.fetchJson('lexicon/he/biblical-index.json')) as HebrewFormIndex); out.he = true; } catch (e) { out.notes.push(`The full Biblical Hebrew index is not available (${e instanceof Error ? e.message : String(e)}): only the commonest Biblical words are read.`); }
  // the Ancient Greek tables are 130 shards (12 MB gzipped); the reader loads the shards of each chapter's words (src/adapters/greek/shards.ts)
  try { out.ancient = await createGreekShardLoader(src, { base: 'lexicon/el/ancient', maxLoaded: 48 }); } catch (e) { out.notes.push(`The Ancient Greek tables (Attic, Homeric readings for the Variants tab) are not available (${e instanceof Error ? e.message : String(e)}): run npm run el:build-ancient and npm run lexicon:shard.`); }
  try { out.modernEl = await createGreekShardLoader(src, { base: 'lexicon/el/modern', maxLoaded: 24 }); } catch (e) { out.notes.push(`The Modern Greek tables (the Modern row of the Variants tab) are not available (${e instanceof Error ? e.message : String(e)}): run npm run el:build-modern and npm run lexicon:shard.`); }
  try { out.modernHe = await createHebrewShardLoader(src, { base: 'lexicon/he/modern', maxLoaded: 24 }); } catch (e) { out.notes.push(`The Modern Hebrew tables (the Modern row of the Variants tab) are not available (${e instanceof Error ? e.message : String(e)}): run npm run he:build-modern and npm run lexicon:shard.`); }
  try { installGreekIndex((await src.fetchJson('lexicon/el/koine-index.json')) as GreekFormIndex); out.el = true; } catch (e) { out.notes.push(`The full Koine index is not available (${e instanceof Error ? e.message : String(e)}): only the commonest New Testament words are read.`); }
  return out;
}
