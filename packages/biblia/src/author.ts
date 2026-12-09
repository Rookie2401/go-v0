/**
 * Biblia's author editions read an author's works in the language they were written in from a verified corpus (the output of the owner's
 * text pipeline: one folder per work, `work.json` and one `book-NN.json` per book). Pure functions, no file access: the build
 * (vite.config.ts, through author-files.ts) and the tests feed them the files. The first is Augustine in Latin (augustinus.ts).
 *
 * How a work becomes Biblia's books (docs/ecosystem/BIBLIA-AUGUSTINUS.md):
 *   - a Biblia "book" is one liber of a work; a Biblia "chapter" is its caput, so `#/read/Civ01/7` is De civitate Dei 1.7;
 *   - the reading unit (a "verse" in Biblia's code) is the SENTENCE, cut from each section's text by the language's own sentence segmenter
 *     and numbered 1..n within the chapter. That number is the reader's (place-keeping, `?v=`, one exposure event per unit); it is not a
 *     citation and is never shown. What the edition itself numbers (the sections of the Confessiones) is kept as the unit's label `s`, on the
 *     first sentence of each section; a new section begins a paragraph (`p`);
 *   - a chapter's printed heading (the capitulum of De civitate Dei) is the edition's text: it stands before the chapter's first unit as its
 *     superscription (`d`), as a Psalm title does;
 *   - a book's preface (chapter `pr` in the corpus) is shown at the top of chapter 1 under the reader's own label "Praefatio" (`h`), and the
 *     chapter proper then begins under the reader's label "Caput I";
 *   - where the corpus begins a new line (a line of verse the author quotes) the unit that starts there is marked `l`.
 *
 * Nothing is dropped or altered: the units of a section, joined by one space (or by the line break where the corpus has one), must give
 * back the section's text exactly, or the build stops (`sectionUnits`).
 */
import { romanNumeral, type AuthorLang } from './canon';
import type { CanonRow, TextBook, TextChapter, TextVerse } from './usfm';

/** A book file of the corpus: `{ work, book, title, chapters: [ { n, heading, sections: [ { n, ref, text } ] } ] }`. */
export interface CorpusSection { n: string | null; ref: string; text: string }
export interface CorpusChapter { n: string; heading: string | null; sections: CorpusSection[] }
export interface CorpusBook { work: string; book: number; title: string; chapters: CorpusChapter[] }
/** What the build reads of a work's `work.json`: where its text comes from and what was changed, to hold the Sources page to it. */
export interface CorpusWork {
  id: string;
  language: string;
  source: { repo: string; commit: string; file: string; sha256: string; licence: string; licenceUrl: string };
  modifications: string;
  books: Array<{ n: number; file: string }>;
}

/** One work of an author edition: how it sits in the library and what its licence asks to be shown (written beside the data as SOURCES.json too). */
export interface AuthorWork {
  /** its id and folder in the corpus */
  id: string;
  /** the prefix of its Biblia book ids (`Conf01` …) and of its library divisions */
  prefix: string;
  /** the title in the text's own language */
  title: string;
  /** the title in English */
  english: string;
  /** how many books the complete work has */
  books: number;
  /** the library's divisions of the work, as ranges of its books (the author's own parts; one range for a work without any) */
  parts: ReadonlyArray<readonly [from: number, to: number]>;
  /** the printed edition, in full and in a few words */
  edition: string;
  editionShort: string;
  /** the digital text the corpus was made from */
  source: { repo: string; url: string; file: string; commit: string; sha256: string; urn: string };
  licence: string;
  licenceUrl: string;
  /** the corpus's own statement of what it changed in the source (its work.json `modifications`, word for word: the build checks) */
  changes: string;
}

/** The label the reader puts above a book's preface, and the word it puts before a chapter number (canon.ts numerals). */
export const PREFACE_LABEL = 'Praefatio';
export const CHAPTER_LABEL: Record<AuthorLang, string> = { la: 'Caput' };
/** The word for a book of a work, before its number, in the native names of the library. */
export const BOOK_WORD: Record<AuthorLang, { one: string; many: string }> = { la: { one: 'Liber', many: 'Libri' } };

export const authorBookId = (work: AuthorWork, book: number): string => `${work.prefix}${String(book).padStart(2, '0')}`;
/** The canon section (library division) a book of a work belongs to: `<prefix lower-cased><index of its part, from 1>`. */
export const authorPartId = (work: AuthorWork, part: number): string => `${work.prefix.toLowerCase()}${part + 1}`;

export interface SentenceSpan { start: number; end: number }
export type Segmenter = (text: string) => SentenceSpan[];

/**
 * The sentences of one section, exactly as the corpus has them. The segmenter decides where a sentence ends; this function only checks it
 * and gives every character a place:
 *   - a stretch without a letter (the full stop the corpus leaves on a line of its own after a quoted verse) is not a unit: it stays with the
 *     sentence before it (or, at the very beginning, with the one after it);
 *   - between two units the corpus has either one space or one line break (then the later unit is marked `l`); anything else, an overlap, or
 *     text outside every span stops the build;
 *   - finally the units are joined again and compared with the section's text, character for character.
 */
export function sectionUnits(text: string, segment: Segmenter, ref: string): Array<{ t: string; l?: 1 }> {
  const spans: SentenceSpan[] = [];
  for (const s of segment(text)) {
    if (!Number.isInteger(s.start) || !Number.isInteger(s.end) || s.start < 0 || s.end > text.length || s.end <= s.start) throw new Error(`${ref}: the segmenter gave an impossible span ${s.start}–${s.end}`);
    const prev = spans[spans.length - 1];
    if (prev && s.start < prev.end) throw new Error(`${ref}: the segmenter gave overlapping sentences at ${s.start}`);
    if (prev && !/\p{L}/u.test(text.slice(s.start, s.end))) { prev.end = s.end; continue; }
    spans.push({ start: s.start, end: s.end });
  }
  if (spans.length > 1 && !/\p{L}/u.test(text.slice(spans[0].start, spans[0].end))) { spans[1].start = spans[0].start; spans.shift(); }
  if (!spans.length) throw new Error(`${ref}: no sentence in the section`);
  const out = spans.map((s, i): { t: string; l?: 1 } => {
    const gap = text.slice(i ? spans[i - 1].end : 0, s.start);
    const t = text.slice(s.start, s.end);
    if (i === 0) { if (gap !== '') throw new Error(`${ref}: text before the first sentence (${JSON.stringify(gap)})`); return { t }; }
    if (gap === ' ') return { t };
    if (gap === '\n') return { t, l: 1 };
    throw new Error(`${ref}: between two sentences the text has ${JSON.stringify(gap)}, neither one space nor one line break`);
  });
  if (rejoinUnits(out) !== text) throw new Error(`${ref}: the sentences do not join back into the section’s text`);
  return out;
}

/** The units of a section as the corpus wrote it: one space between them, a line break before a unit marked `l`. */
export const rejoinUnits = (units: ReadonlyArray<{ t: string; l?: 1 }>): string => units.map((u, i) => (i === 0 ? '' : u.l ? '\n' : ' ') + u.t).join('');

const fail = (work: AuthorWork, book: CorpusBook, what: string): never => { throw new Error(`${work.title} ${book.book}: ${what}`); };

/**
 * One book of the corpus as a Biblia book. Throws when the file is not the shape the corpus promises: another work's book, a preface that is
 * not the first chapter, chapters not numbered 1, 2, 3 … without a gap, a chapter without text, a section whose `ref` is not
 * book.chapter(.section), or a section whose sentences do not join back into its text.
 */
export function buildAuthorBook(work: AuthorWork, lang: AuthorLang, book: CorpusBook, segment: Segmenter): TextBook {
  if (book.work !== work.id) fail(work, book, `the file is a book of “${book.work}”`);
  if (!Array.isArray(book.chapters) || !book.chapters.length) fail(work, book, 'no chapters');
  const unitsOf = (c: CorpusChapter): TextVerse[] => {
    if (!Array.isArray(c.sections) || !c.sections.length) fail(work, book, `chapter ${c.n} has no text`);
    const out: TextVerse[] = [];
    for (const s of c.sections) {
      const ref = [String(book.book), c.n, ...(s.n === null ? [] : [s.n])].join('.');
      if (s.ref !== ref) fail(work, book, `a section of chapter ${c.n} is called ${s.ref}, not ${ref}`);
      if (typeof s.text !== 'string' || !s.text.trim()) fail(work, book, `${ref} has no text`);
      sectionUnits(s.text, segment, `${work.title} ${ref}`).forEach((u, i) => {
        const v: TextVerse = { n: 0, t: u.t };
        // a new section begins a paragraph and carries the number the edition prints for it; a quoted line of verse begins a line
        if (i === 0) { v.p = 1; if (s.n !== null) v.s = s.n; } else if (u.l) v.l = 1;
        out.push(v);
      });
    }
    if (c.heading !== null) { if (typeof c.heading !== 'string' || !c.heading.trim()) fail(work, book, `chapter ${c.n} has an empty heading`); out[0].d = c.heading as string; }
    return out;
  };
  const preface = book.chapters[0].n === 'pr' ? book.chapters[0] : undefined;
  const numbered = preface ? book.chapters.slice(1) : book.chapters;
  if (!numbered.length) fail(work, book, 'a preface and no chapter');
  const chapters: TextChapter[] = numbered.map((c, i) => {
    if (c.n !== String(i + 1)) fail(work, book, `chapter “${c.n}” stands where chapter ${i + 1} should`);
    let verses = unitsOf(c);
    if (i === 0 && preface) {
      // the preface at the top of chapter 1, each part under the reader's own label
      const pr = unitsOf(preface);
      pr[0].h = PREFACE_LABEL;
      verses[0].h = `${CHAPTER_LABEL[lang]} ${romanNumeral(1)}`;
      verses = [...pr, ...verses];
    }
    delete verses[0].p; // the first unit of a chapter needs no paragraph break before it
    verses.forEach((v, k) => { v.n = k + 1; });
    return { n: i + 1, verses };
  });
  return { book: authorBookId(work, book.book), chapters };
}

export interface AuthorInput { work: CorpusWork; books: CorpusBook[] }
export interface AuthorText { canon: CanonRow<AuthorLang>[]; books: TextBook[]; perWork: Array<{ id: string; books: number; chapters: number; sections: number; units: number }> }

/**
 * Every work of an author edition from its corpus files: the books in library order and the canon rows. Throws when a work is missing, when
 * its `work.json` names another source, revision, licence or statement of changes than the edition shows on its Sources page, when a book is
 * missing (unless `excerpt`: the tests' fixture holds only the opening of each work), or when a book does not convert.
 */
export function buildAuthorText(works: readonly AuthorWork[], lang: AuthorLang, input: ReadonlyMap<string, AuthorInput>, segment: Segmenter, opts: { excerpt?: boolean } = {}): AuthorText {
  const canon: CanonRow<AuthorLang>[] = [];
  const books: TextBook[] = [];
  const perWork: AuthorText['perWork'] = [];
  for (const work of works) {
    const given = input.get(work.id);
    if (!given) throw new Error(`the corpus has no work “${work.id}” (${work.title})`);
    const w = given.work;
    const told: Array<[string, string, string]> = [
      ['id', w.id, work.id], ['language', w.language, lang], ['source repository', w.source.repo, work.source.repo], ['source file', w.source.file, work.source.file],
      ['source commit', w.source.commit, work.source.commit], ['source checksum', w.source.sha256, work.source.sha256],
      ['licence', w.source.licence, work.licence], ['licence link', w.source.licenceUrl, work.licenceUrl], ['statement of changes', w.modifications, work.changes],
    ];
    for (const [what, corpus, edition] of told) if (corpus !== edition) throw new Error(`${work.title}: the corpus’s ${what} is not the one this edition shows on its Sources page (corpus: ${JSON.stringify(corpus)}; edition: ${JSON.stringify(edition)}). Bring packages/biblia/src/augustinus.ts in line with the corpus before building.`);
    const byNumber = new Map(given.books.map((b) => [b.book, b]));
    if (byNumber.size !== given.books.length) throw new Error(`${work.title}: a book number is given twice`);
    const stat = { id: work.id, books: 0, chapters: 0, sections: 0, units: 0 };
    work.parts.forEach(([from, to], part) => {
      for (let n = from; n <= to; n++) {
        const file = byNumber.get(n);
        if (!file) { if (opts.excerpt) continue; throw new Error(`${work.title}: book ${n} is missing from the corpus`); }
        const book = buildAuthorBook(work, lang, file, segment);
        books.push(book);
        canon.push({
          id: book.book, lang, en: `${work.english}, Book ${n}`, native: `${work.title} · ${BOOK_WORD[lang].one} ${romanNumeral(n)}`, section: authorPartId(work, part),
          verses: book.chapters.map((c) => c.verses.length), cite: `${work.english} ${n}.`,
        });
        stat.books++;
        stat.chapters += file.chapters.length;
        stat.sections += file.chapters.reduce((a, c) => a + c.sections.length, 0);
        stat.units += book.chapters.reduce((a, c) => a + c.verses.length, 0);
      }
    });
    const covered = new Set(work.parts.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, k) => from + k)));
    if (covered.size !== work.books || [...covered].some((n) => n < 1 || n > work.books)) throw new Error(`${work.title}: the library’s parts do not cover books 1–${work.books} once each`);
    for (const n of byNumber.keys()) if (!covered.has(n)) throw new Error(`${work.title}: the corpus has a book ${n} the edition does not know`);
    if (!stat.books) throw new Error(`${work.title}: no book of it is in the corpus`);
    perWork.push(stat);
  }
  return { canon, books, perWork };
}

/**
 * Editorial supplement marks inside a word (`⟨ill⟩e`, `⟨V⟩isitabo`: letters lost in the scanned page and supplied by the corpus, which must stay
 * visible) are not letters, so a tokenizer would cut the word at them. For lookup the marks are taken out and each word is mapped back to
 * the stretch of the printed text it stands for, marks included: the page shows `⟨ill⟩e`, the analyser reads `ille`.
 */
export interface UnmarkedText {
  /** the text without the marks: what the analyser reads */
  clean: string;
  /** the stretch of the printed text that the clean stretch [start, end) stands for, with the marks that touch it */
  shown(start: number, end: number): [from: number, to: number];
}
export function withoutMarks(text: string, marks: readonly [open: string, close: string]): UnmarkedText {
  const [open, close] = marks;
  const at: number[] = [];
  let clean = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === open || ch === close) continue;
    at.push(i);
    clean += ch;
  }
  return {
    clean,
    shown(start, end) {
      if (end <= start || start < 0 || end > at.length) return [0, 0];
      let from = at[start];
      let to = at[end - 1] + 1;
      while (from > 0 && text[from - 1] === open) from--;
      while (to < text.length && text[to] === close) to++;
      return [from, to];
    },
  };
}
