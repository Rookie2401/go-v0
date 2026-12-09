// @vitest-environment jsdom
/**
 * Biblia's Augustine edition (packages/biblia/src/edition.ts, author.ts, augustinus.ts; docs/ecosystem/BIBLIA-AUGUSTINUS.md): the Confessiones and
 * De civitate Dei in Latin, read from the owner's corpus by the same app. The corpus is not in this repository, so these tests read a small
 * excerpt of real corpus text (test/biblia/fixtures/augustinus: Confessiones 1.1–1.2, De civitate Dei 1 preface and chapters 1–7); the tests
 * that need the whole corpus run only where it is present (BIBLIA_AUGUSTINUS_CORPUS, or ../augustinus/corpus beside the repository).
 * Biblia itself and the translation editions keep their own tests (app.test.ts, editions.test.ts, hindi.test.ts): what is asserted of them
 * here is only that the words this edition changes are unchanged there.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBibliaApp, type BibliaApp } from '../../packages/biblia/src/app';
import { AUGUSTINUS_EDITION, AUTHOR_EDITIONS, BUILT_EDITIONS, ORIGINAL_EDITION, SPANISH_EDITION, TRANSLATION_EDITIONS, editionOf, namespacedStorage } from '../../packages/biblia/src/edition';
import { PREFACE_LABEL, buildAuthorBook, buildAuthorText, cutAtFullStops, rejoinUnits, sectionUnits, withoutMarks, workSegmenter, type AuthorInput, type CorpusBook, type Segmenter } from '../../packages/biblia/src/author';
import { SEGMENTERS, corpusDir, loadAuthorText, readAuthorCorpus } from '../../packages/biblia/author-files';
import { installLatin } from '../../packages/biblia/src/latin';
import { adapterFor } from '../../packages/biblia/src/adapters';
import { numeral, parseCanon, romanNumeral } from '../../packages/biblia/src/canon';
import type { DataSource } from '../../packages/biblia/src/data';
import { SIGNED_OUT_REASON, accountRecorder, makeRecorder, signedOutReason, type Recorder } from '../../packages/biblia/src/repo';
import { createEventQueue } from '../../packages/biblia/src/queue';
import { createSyncStatus } from '../../packages/biblia/src/syncStatus';
import { SAMPLE_VERSE } from '../../packages/biblia/src/sample';
import { formUnitId, unitIdsOfSite } from '../../packages/biblia/src/levels';
import { adapter as extensionLatin } from '../../packages/golearn-extension/src/analysers/la';
import { laAdapter } from '../../src/adapters/la';
import type { GoEvent } from '../../packages/repository-contract/src';
import { setBody, stubLayout } from '../extension/dom';

const root = path.resolve(__dirname, '../..');
const FIXTURE = path.join(root, 'test', 'biblia', 'fixtures', 'augustinus');
const author = AUGUSTINUS_EDITION.author!;
const CORPUS = corpusDir(author, root);
const hasCorpus = author.works.every((w) => fs.existsSync(path.join(CORPUS, w.id, 'work.json')));

const raw = readAuthorCorpus(author, FIXTURE);
const fx = loadAuthorText(author, FIXTURE, { excerpt: true });
const rawBook = (work: string): CorpusBook => raw.get(work)!.books[0];
const conf = fx.books.find((b) => b.book === 'Conf01')!;
const civ = fx.books.find((b) => b.book === 'Civ01')!;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** The Augustine texts as the build writes them (data/la/…), from memory. */
const source: DataSource = {
  async fetchJson(p) {
    if (p === 'data/la/canon.json') return fx.canon;
    const m = /^data\/la\/([0-9A-Za-z]+)\.json$/.exec(p);
    if (m) { const b = fx.books.find((x) => x.book === m[1]); if (b) return { lang: 'la', ...b }; }
    throw new Error(`no such file ${p}`);
  },
  async fetchBytes(p) { throw new Error(`no such file ${p}`); },
};
/** A canon of one book and no text: enough for the library, Settings, About and Sources of another edition. */
const oneBook = (lang: string, section: string): DataSource => ({
  async fetchJson(p) { if (p.endsWith('canon.json')) return [{ id: 'Gen', lang, en: 'Genesis', native: 'Genesis', section, verses: [31, 25] }]; throw new Error(`no such file ${p}`); },
  async fetchBytes(p) { throw new Error(`no such file ${p}`); },
});
function fakeRecorder(): Recorder & { events: GoEvent[]; enrolments: string[] } {
  const events: GoEvent[] = [];
  const enrolments: string[] = [];
  return {
    mode: 'extension', events, enrolments,
    async identity(lang, varietyId) { const key = `${lang}|${varietyId ?? ''}`; if (!enrolments.includes(key)) enrolments.push(key); return { learnerId: 'L1', enrolmentId: `enr:${key}`, deviceId: 'D1' }; },
    async record(evs) { events.push(...evs); return { ok: true }; },
  };
}
function memoryStorage(): Storage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map, get length() { return map.size; }, clear: () => map.clear(), key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, String(v)); }, removeItem: (k: string) => { map.delete(k); },
  };
}
const settle = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));
const text = (sel: string): string => document.querySelector(sel)?.textContent ?? '';

// the Latin analyser belongs to this edition's build alone: installed, with its full word list, before the app reads anything (main.ts does the same)
beforeAll(async () => { expect(await installLatin()).toBeUndefined(); }, 120_000);

describe('the corpus as Biblia reads it (the fixture)', () => {
  it('a book is one liber, a chapter its caput: ids, names, the library sections and the citation', () => {
    expect(fx.books.map((b) => b.book)).toEqual(['Conf01', 'Civ01']);
    expect(fx.canon).toEqual([
      { id: 'Conf01', lang: 'la', en: 'Confessions, Book 1', native: 'Confessiones · Liber I', section: 'conf1', verses: conf.chapters.map((c) => c.verses.length), cite: 'Confessions 1.' },
      { id: 'Civ01', lang: 'la', en: 'The City of God, Book 1', native: 'De civitate Dei · Liber I', section: 'civ1', verses: civ.chapters.map((c) => c.verses.length), cite: 'The City of God 1.' },
    ]);
    expect(conf.chapters.map((c) => c.n)).toEqual([1, 2]);
    // the preface is not a chapter of its own: the seven chapters are capita 1–7, so #/read/Civ01/7 is De civitate Dei 1.7
    expect(civ.chapters.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const canon = parseCanon(fx.canon);
    expect(canon.refLabel('Civ01', 7)).toBe('The City of God 1.7');
    expect(canon.refLabel('Conf01', 2)).toBe('Confessions 1.2');
    expect(canon.book('Civ01')!.lang).toBe('la');
  });

  it('the unit is the sentence, numbered 1..n within the chapter: cut by the Latin analyser’s own segmenter, and in the Confessiones at every full stop too', () => {
    expect(SEGMENTERS.la).toBe(laAdapter.segmentSentences);
    for (const b of fx.books) for (const c of b.chapters) expect(c.verses.map((v) => v.n)).toEqual(c.verses.map((_, i) => i + 1));
    // the choice is the work's: Knöll's Confessiones print lower case after a full stop; Hoffmann's De civitate Dei capitalises
    expect(author.works.map((w) => [w.id, w.sentenceCut])).toEqual([['confessiones', 'full-stop'], ['de-civitate-dei', undefined]]);
    const section = rawBook('confessiones').chapters[0].sections[0].text;
    const seg = laAdapter.segmentSentences;
    const cut = cutAtFullStops(seg, author.supplementMarks);
    expect(workSegmenter(author.works[1], seg, author.supplementMarks)).toBe(seg);
    const units = conf.chapters[0].verses.map((v) => v.t);
    expect(units).toEqual(cut(section).map((s) => section.slice(s.start, s.end)));
    // the segmenter alone gives 5 "sentences" for Confessiones 1.1.1, the first of 96 words; the edition's cut gives the printed ones
    expect(seg(section)).toHaveLength(5);
    expect(units).toHaveLength(13);
    expect(units.slice(0, 3)).toEqual([
      'Magnus es, domine, et laudabilis ualde: magna uirtus tua et sapientiae tuae non est numerus.',
      'et laudare te uult homo, aliqua portio creaturae tuae, et homo circumferens mortalitatem suam, circumferens testimonium peccati sui et testimonium, quia superbis resistis: et tamen laudare te uult homo, aliqua portio creaturae tuae.',
      'tu excitas, ut laudare te delectet, quia fecisti nos ad te et inquietum est cor nostrum, donec requiescat in te.',
    ]);
    expect(units[0]).toBe(SAMPLE_VERSE.la);
    // De civitate Dei is cut by the segmenter alone
    for (const c of rawBook('de-civitate-dei').chapters.slice(1)) {
      const t = c.sections[0].text;
      const built = civ.chapters[Number(c.n) - 1].verses.slice(c.n === '1' ? civ.chapters[0].verses.findIndex((v) => v.h === 'Caput I') : 0);
      // (a stretch without a letter stays with the sentence before it, so the units are at most the segmenter's spans)
      expect(built.length).toBeLessThanOrEqual(seg(t).length);
      expect(rejoinUnits(built)).toBe(t);
    }
  });

  it('the full-stop cut: a new sentence after . ? ! and a space before a letter of either case; closing marks stay; initials, numerals and supplements are not cut', () => {
    const seg = laAdapter.segmentSentences;
    const cut = cutAtFullStops(seg, ['⟨', '⟩']);
    const parts = (t: string): string[] => cut(t).map((x) => t.slice(x.start, x.end));
    expect(parts('non est numerus. et laudare te uult homo. Tu excitas.')).toEqual(['non est numerus.', 'et laudare te uult homo.', 'Tu excitas.']);
    // what closes the sentence stays with it
    expect(parts("dixit: 'tolle, lege.' et abiit. (sic est.) nam uidi.")).toEqual(["dixit: 'tolle, lege.'", 'et abiit.', '(sic est.)', 'nam uidi.']);
    // a single letter before the stop (an initial, a stray letter of the OCR), a Roman numeral in capitals, a digit: no cut
    expect(parts('gaudebant s. o nimium errorem')).toEqual(['gaudebant s. o nimium errorem']);
    expect(parts('libro XVII. et sequenti, cap. 3. et alibi')).toEqual(['libro XVII. et sequenti, cap. 3. et alibi']);
    // a word that only looks like a numeral in lower case is a word: "di." and "dici." end a sentence
    expect(parts('quos uocant di. et illi dici. ita est')).toEqual(['quos uocant di.', 'et illi dici.', 'ita est']);
    // not inside supplement marks; no cut where no space follows or no letter
    expect(parts('ille ⟨dixit. et⟩ abiit')).toEqual(['ille ⟨dixit. et⟩ abiit']);
    expect(parts('a.b et 3.14 sunt')).toEqual(['a.b et 3.14 sunt']);
    // every cut gives the text back
    for (const t of ['non est numerus. et laudare te uult homo. Tu excitas.', "dixit: 'tolle, lege.' et abiit. (sic est.) nam uidi."]) expect(rejoinUnits(sectionUnits(t, cut, 'x'))).toBe(t);
  });

  it('the sentences of every section join back into the corpus text, character for character', () => {
    for (const work of author.works) {
      const book = rawBook(work.id);
      const built = fx.books.find((b) => b.book === `${work.prefix}01`)!;
      // every unit of the book in order, cut again into sections at the paragraph marks (and at the reader's "Caput I" after a preface)
      const sections: string[] = [];
      for (const c of built.chapters) {
        let cur: typeof c.verses = [];
        for (const v of c.verses) { if ((v.p || v.h) && cur.length) { sections.push(rejoinUnits(cur)); cur = []; } cur.push(v); }
        sections.push(rejoinUnits(cur));
      }
      expect(sections).toEqual(book.chapters.flatMap((c) => c.sections.map((s) => s.text)));
    }
  });

  it('the Confessiones carry the edition’s section number on the first sentence of each section; De civitate Dei carries none', () => {
    expect(conf.chapters[0].verses.map((v) => v.s)).toEqual(['1', ...conf.chapters[0].verses.slice(1).map(() => undefined)]);
    expect(conf.chapters[1].verses[0].s).toBe('2');
    expect(conf.chapters[1].verses.slice(1).every((v) => v.s === undefined)).toBe(true);
    expect(civ.chapters.every((c) => c.verses.every((v) => v.s === undefined))).toBe(true);
  });

  it('a chapter’s printed heading stands before its first sentence, as a Psalm title does', () => {
    const book = rawBook('de-civitate-dei');
    for (const c of civ.chapters.slice(1)) expect(c.verses[0].d).toBe(book.chapters.find((x) => x.n === String(c.n))!.heading);
    expect(civ.chapters[6].verses[0].d).toMatch(/^Quod in euersione Urbis/);
    expect(civ.chapters[6].verses.slice(1).every((v) => v.d === undefined)).toBe(true);
    expect(conf.chapters.every((c) => c.verses.every((v) => v.d === undefined))).toBe(true); // the Confessiones have no chapter headings
  });

  it('a book’s preface stands at the top of chapter 1 under the reader’s label, and the chapter proper begins under “Caput I”', () => {
    const book = rawBook('de-civitate-dei');
    const [pr, ch1] = book.chapters;
    expect(pr.n).toBe('pr');
    const verses = civ.chapters[0].verses;
    expect(verses[0].h).toBe(PREFACE_LABEL);
    expect(verses[0].d).toBe(pr.heading);
    const at = verses.findIndex((v) => v.h === 'Caput I');
    expect(at).toBeGreaterThan(0);
    expect(verses.filter((v) => v.h).map((v) => v.h)).toEqual(['Praefatio', 'Caput I']);
    expect(verses[at].d).toBe(ch1.heading);
    expect(verses[at].p).toBe(1);
    expect(rejoinUnits(verses.slice(0, at))).toBe(pr.sections[0].text);
    expect(rejoinUnits(verses.slice(at))).toBe(ch1.sections[0].text);
    // a book without a preface has no label at all
    expect(conf.chapters[0].verses.every((v) => v.h === undefined)).toBe(true);
  });

  it('a line of verse the edition quotes keeps its line: the unit is marked, and a full stop left alone on a line stays with its sentence', () => {
    const line = civ.chapters[0].verses.find((v) => v.l)!;
    expect(line.t).toBe('Parcere subiectis et debellare superbos\n.');
    expect(civ.chapters[1].verses.filter((v) => v.l).length).toBeGreaterThan(3); // the lines of Vergil in 1.2
    expect(fx.books.every((b) => b.chapters.every((c) => c.verses.every((v) => /\p{L}/u.test(v.t))))).toBe(true);
  });

  it('a section that cannot be given back exactly stops the build', () => {
    const seg = SEGMENTERS.la;
    const ok = 'Prima sententia est. Secunda sequitur.';
    expect(sectionUnits(ok, seg, 'x').map((u) => u.t)).toEqual(['Prima sententia est.', 'Secunda sequitur.']);
    // a segmenter that drops a character, one that overlaps, one that leaves text out
    const dropping: Segmenter = (t) => seg(t).map((s, i) => (i === 0 ? { start: s.start, end: s.end - 1 } : s));
    expect(() => sectionUnits(ok, dropping, 'x')).toThrow(/neither one space nor one line break/);
    const overlapping: Segmenter = (t) => seg(t).map((s, i) => (i === 1 ? { start: s.start - 3, end: s.end } : s));
    expect(() => sectionUnits(ok, overlapping, 'x')).toThrow(/overlapping/);
    const short: Segmenter = (t) => seg(t).slice(0, 1);
    expect(() => sectionUnits(ok, short, 'x')).toThrow(/do not join back/);
    const late: Segmenter = (t) => seg(t).map((s, i) => (i === 0 ? { start: s.start + 1, end: s.end } : s));
    expect(() => sectionUnits(ok, late, 'x')).toThrow(/before the first sentence/);
    // two spaces between sentences cannot be written back as one
    expect(() => sectionUnits('Prima sententia est.  Secunda sequitur.', seg, 'x')).toThrow(/neither one space nor one line break/);
  });

  it('a book that is not the shape the corpus promises stops the build', () => {
    const work = author.works[1];
    const good = rawBook(work.id);
    expect(() => buildAuthorBook(work, 'la', good, SEGMENTERS.la)).not.toThrow();
    const gap = copy(good); gap.chapters.splice(3, 1); // chapter 3 missing
    expect(() => buildAuthorBook(work, 'la', gap, SEGMENTERS.la)).toThrow(/stands where chapter 3 should/);
    const misplaced = copy(good); misplaced.chapters.push(misplaced.chapters.shift()!); // the preface last
    expect(() => buildAuthorBook(work, 'la', misplaced, SEGMENTERS.la)).toThrow();
    const badRef = copy(good); badRef.chapters[2].sections[0].ref = '1.9';
    expect(() => buildAuthorBook(work, 'la', badRef, SEGMENTERS.la)).toThrow(/is called 1\.9, not 1\.2/);
    const empty = copy(good); empty.chapters[2].sections[0].text = ' ';
    expect(() => buildAuthorBook(work, 'la', empty, SEGMENTERS.la)).toThrow(/has no text/);
    const other = copy(good); other.work = 'confessiones';
    expect(() => buildAuthorBook(work, 'la', other, SEGMENTERS.la)).toThrow(/is a book of/);
  });

  it('a corpus that names another source, revision or statement of changes than the Sources page shows stops the build; so does a missing book or folder', () => {
    const changed = (edit: (w: AuthorInput) => void): Map<string, AuthorInput> => { const m = new Map([...raw].map(([k, v]) => [k, copy(v)])); edit(m.get('confessiones')!); return m; };
    const build = (input: Map<string, AuthorInput>, excerpt = true): unknown => buildAuthorText(author.works, 'la', input, SEGMENTERS.la, { excerpt });
    expect(() => build(raw)).not.toThrow();
    expect(() => build(changed((w) => { w.work.source.commit = '0000000'; }))).toThrow(/source commit is not the one this edition shows/);
    expect(() => build(changed((w) => { w.work.modifications += ' More.'; }))).toThrow(/statement of changes/);
    expect(() => build(changed((w) => { w.work.source.licence = 'CC0'; }))).toThrow(/licence/);
    expect(() => build(new Map([...raw].filter(([k]) => k !== 'confessiones')))).toThrow(/no work “confessiones”/);
    // the whole work is required unless the input is declared an excerpt
    expect(() => build(raw, false)).toThrow(/book 2 is missing from the corpus/);
    expect(() => readAuthorCorpus(author, path.join(FIXTURE, 'nowhere'))).toThrow(/BIBLIA_AUGUSTINUS_CORPUS/);
    expect(corpusDir(author, root, { BIBLIA_AUGUSTINUS_CORPUS: 'some/where' })).toBe(path.resolve(root, 'some/where'));
    expect(corpusDir(author, root, {})).toBe(path.resolve(root, '../augustinus/corpus'));
  });

  it('the sample Settings shows is the corpus’s own opening sentence', () => {
    expect(rawBook('confessiones').chapters[0].sections[0].text.startsWith(SAMPLE_VERSE.la)).toBe(true);
    expect(SAMPLE_VERSE.la.endsWith('non est numerus.')).toBe(true);
  });
});

describe('numerals, the edition and its library tree', () => {
  it('Roman numerals 1 to 60 and beyond, as Latin’s own numerals', () => {
    const want = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX',
      'XXI', 'XXII', 'XXIII', 'XXIV', 'XXV', 'XXVI', 'XXVII', 'XXVIII', 'XXIX', 'XXX', 'XXXI', 'XXXII', 'XXXIII', 'XXXIV', 'XXXV', 'XXXVI', 'XXXVII', 'XXXVIII', 'XXXIX', 'XL',
      'XLI', 'XLII', 'XLIII', 'XLIV', 'XLV', 'XLVI', 'XLVII', 'XLVIII', 'XLIX', 'L', 'LI', 'LII', 'LIII', 'LIV', 'LV', 'LVI', 'LVII', 'LVIII', 'LIX', 'LX'];
    expect(Array.from({ length: 60 }, (_, i) => romanNumeral(i + 1))).toEqual(want);
    expect([90, 99, 400, 1896, 3999].map(romanNumeral)).toEqual(['XC', 'XCIX', 'CD', 'MDCCCXCVI', 'MMMCMXCIX']);
    expect([0, -1, 1.5, 4000].map(romanNumeral)).toEqual(['0', '-1', '1.5', '4000']);
    expect(numeral('la', 54)).toBe('LIV');
    // the other editions' numerals are untouched
    expect(numeral('he', 1)).toBe('א׳');
    expect(numeral('es', 12)).toBe('12');
  });

  it('is an author edition chosen by the build, with its own site, storage and caches; the other editions are not changed by it', () => {
    expect(editionOf('augustinus')).toBe(AUGUSTINUS_EDITION);
    expect(AUTHOR_EDITIONS).toEqual([AUGUSTINUS_EDITION]);
    expect(BUILT_EDITIONS).toEqual([...TRANSLATION_EDITIONS, AUGUSTINUS_EDITION]);
    expect(editionOf('original')).toBe(ORIGINAL_EDITION);
    expect(editionOf(undefined)).toBe(ORIGINAL_EDITION);
    const e = AUGUSTINUS_EDITION;
    expect(e.langs).toEqual(['la']);
    expect(e.site).toMatchObject({ slug: 'augustinus', title: 'Augustinus', appName: 'Augustinus' });
    expect([e.storageNamespace, e.prefix, e.canonPath]).toEqual(['augustinus/', 'augustinus:', 'data/la/canon.json']);
    expect(e.masthead).toEqual([{ text: 'Sancti Aureli Augustini', lang: 'la' }]);
    expect(e.subtitle).toBe('The works of Augustine in Latin with a linguistic apparatus underneath.');
    expect(e.wording).toEqual({ app: 'Augustinus', heading: 'Opera', unit: ['sentence', 'sentences'], numbersGroup: 'Sections', numbers: 'Section numbers' });
    expect([e.verseNumbers, e.nativeNumeralsLabel, e.fullIndexes]).toEqual(['decimal', 'I, II, III', false]);
    expect(e.translation).toBeUndefined();
    expect(e.author).toMatchObject({ lang: 'la', languageName: 'Latin', size: 22, supplementMarks: ['⟨', '⟩'], corpus: { env: 'BIBLIA_AUGUSTINUS_CORPUS', fallback: '../augustinus/corpus' } });
    for (const other of [ORIGINAL_EDITION, ...TRANSLATION_EDITIONS]) { expect(other.author).toBeUndefined(); expect(other.wording).toBeUndefined(); }
    // every edition keeps its own storage and preference keys
    const all = [ORIGINAL_EDITION, ...BUILT_EDITIONS];
    expect(new Set(all.map((x) => x.storageNamespace)).size).toBe(all.length);
    expect(new Set(all.map((x) => x.prefix)).size).toBe(all.length);
    expect(new Set(all.map((x) => x.site.slug)).size).toBe(all.length);
  });

  it('the library tree: each work at the top, De civitate Dei in Augustine’s five parts titled only by their book ranges', () => {
    const [c, d] = AUGUSTINUS_EDITION.tree;
    expect([c.id, c.title, c.native, c.lang]).toEqual(['conf', 'Confessions', 'Confessiones', 'la']);
    expect(c.divisions).toEqual([{ id: 'conf1', title: 'Books 1–13', native: 'Libri I–XIII', sections: ['conf1'] }]);
    expect([d.id, d.title, d.native]).toEqual(['civ', 'The City of God', 'De civitate Dei']);
    expect(d.divisions.map((x) => x.native)).toEqual(['Libri I–V', 'Libri VI–X', 'Libri XI–XIV', 'Libri XV–XVIII', 'Libri XIX–XXII']);
    expect(d.divisions.map((x) => x.title)).toEqual(['Books 1–5', 'Books 6–10', 'Books 11–14', 'Books 15–18', 'Books 19–22']);
    expect(d.divisions.map((x) => x.sections)).toEqual([['civ1'], ['civ2'], ['civ3'], ['civ4'], ['civ5']]);
  });

  it('the analyser is the GoLearn extension’s own Latin analyser, so the units are GoLearn’s and GoReview’s', () => {
    expect(extensionLatin).toBe(laAdapter);
    expect(adapterFor('la')).toBe(laAdapter);
    expect(formUnitId('la', 'Magnus')).toBe(`form:la:${laAdapter.normalize('Magnus')}`);
  });

  it('the print’s spelling: a word with consonantal u has the same lemma unit as its v spelling (the form unit follows the spelling)', () => {
    const ids = (surface: string): string[] => unitIdsOfSite({ el: document.createElement('button'), lang: 'la', sentence: surface, start: 0, end: surface.length, surface, varietyId: '' });
    expect(ids('uult')).toEqual(['form:la:uult', 'lemma:la:volo:VERB']);
    expect(ids('vult')).toEqual(['form:la:vult', 'lemma:la:volo:VERB']);
    expect(ids('ualde')[1]).toBe(ids('valde')[1]);
    expect(ids('ciuitate')[1]).toBe('lemma:la:civitas:NOUN');
    expect(ids('Visitabo')).toEqual(['form:la:visitabo', 'lemma:la:visito:VERB']);
  });

  it('supplement marks are taken out only for the analyser and mapped back to what the page prints', () => {
    const m = withoutMarks('frenauit. ⟨ill⟩e mirabiliter: ⟨V⟩isitabo in', ['⟨', '⟩']);
    expect(m.clean).toBe('frenauit. ille mirabiliter: Visitabo in');
    const words = laAdapter.tokenize(m.clean).filter((t) => t.isWord);
    expect(words.map((t) => m.clean.slice(t.start, t.end))).toEqual(['frenauit', 'ille', 'mirabiliter', 'Visitabo', 'in']);
    const printed = 'frenauit. ⟨ill⟩e mirabiliter: ⟨V⟩isitabo in';
    expect(words.map((t) => { const [a, b] = m.shown(t.start, t.end); return printed.slice(a, b); })).toEqual(['frenauit', '⟨ill⟩e', 'mirabiliter', '⟨V⟩isitabo', 'in']);
    // a word supplied whole keeps both marks
    const whole = withoutMarks('a ⟨bc⟩ d', ['⟨', '⟩']);
    expect(whole.clean).toBe('a bc d');
    expect(whole.shown(2, 4)).toEqual([2, 6]);
  });
});

describe('the Augustine edition of the app', () => {
  let restore: () => void;
  let app: BibliaApp | undefined;
  beforeEach(() => { restore = stubLayout(); setBody('<div id="app"></div>'); window.location.hash = ''; });
  afterEach(() => { app?.destroy(); app = undefined; restore(); });
  const start = async (opts: { recorder?: Recorder; storage?: Storage } = {}): Promise<BibliaApp> =>
    createBibliaApp({ win: window, doc: document, edition: AUGUSTINUS_EDITION, source, recorder: opts.recorder ?? fakeRecorder(), ...(opts.storage ? { storage: opts.storage } : {}), now: () => new Date('2026-12-08T12:00:00Z') });

  it('shows the library as Biblia does, over the works: the masthead over “Opera”, the parts, the chapters as Caput with Roman numerals, sentences counted', async () => {
    app = await start();
    expect(app.route).toBe('library');
    expect(text('.home__title .la')).toBe('Sancti Aureli Augustini');
    expect(text('.home__title')).toBe('Sancti Aureli AugustiniOpera');
    expect(text('.home__subtitle')).toBe('The works of Augustine in Latin with a linguistic apparatus underneath.');
    expect(text('.topbar__title')).toBe('Augustinus');
    const t = document.body.textContent ?? '';
    for (const s of ['Confessions', 'Confessiones', 'The City of God', 'De civitate Dei', 'Libri I–XIII', 'Libri I–V', 'Libri XIX–XXII', 'Confessions, Book 1', 'Confessiones · Liber I', 'De civitate Dei · Liber I']) expect(t).toContain(s);
    expect(text('a[href="#/read/Civ01/7"] .entry__native')).toBe('Caput VII');
    expect(text('a[href="#/read/Civ01/7"] .entry__num')).toBe('Chapter 7');
    expect(text('a[href="#/read/Civ01/7"] .entry__preview')).toBe(`${civ.chapters[6].verses.length} sentences`);
    expect(document.querySelector('a[href="#/read/Civ01/7"]')!.getAttribute('aria-label')).toBe(`The City of God 1.7, ${civ.chapters[6].verses.length} sentences`);
    // the page's words are the edition's: nothing speaks of a Bible or of verses
    expect(t).not.toMatch(/Biblia|\bverses?\b|Bible|scripture|Tanakh|Testament/i);
    expect(text('.sources')).toMatch(/Confessiones \(ed\. Knöll, CSEL 33, 1896\) and De civitate Dei \(ed\. Hoffmann, CSEL 40, 1899–1900\)/);
    expect(text('.sources')).toMatch(/Corrected OCR of the printed volumes: errors remain\. The division into sentences is the reader’s/);
    expect(document.querySelector('.sources a[rel~="license"]')?.getAttribute('href')).toBe('https://creativecommons.org/licenses/by-sa/4.0/');
  });

  it('reads a chapter of the Confessiones: the section number shown on its first sentence, the reader’s own sentence numbers never shown', async () => {
    app = await start();
    await app.go('#/read/Conf01/1');
    const prose = document.querySelector('.reader .prose')!;
    expect([prose.getAttribute('lang'), prose.getAttribute('dir')]).toEqual(['la', 'ltr']);
    const verses = [...prose.querySelectorAll('.verse')];
    const units = conf.chapters[0].verses;
    // the internal numbers are there for place-keeping (data-v) and nowhere on the page
    expect(verses.map((v) => v.getAttribute('data-v'))).toEqual(units.map((u) => String(u.n)));
    expect([...prose.querySelectorAll('.vn')].map((n) => n.textContent)).toEqual(['1']);
    expect(verses[0].querySelector('.vn')!.textContent).toBe('1');
    for (const v of verses.slice(1)) expect(v.querySelector('.vn')).toBeNull();
    // the page reads back as the corpus section: its number, then its text, nothing else
    const section = rawBook('confessiones').chapters[0].sections[0].text;
    expect(prose.textContent!.trim()).toBe(`1${section}`);
    // every word is a button, cut by the Latin analyser
    const first = units[0].t;
    expect([...verses[0].querySelectorAll('button.word')].map((b) => b.textContent)).toEqual(laAdapter.tokenize(first).filter((x) => x.isWord).map((x) => first.slice(x.start, x.end)));
    expect([...prose.querySelectorAll('button.word')].slice(0, 6).map((b) => b.textContent)).toEqual(['Magnus', 'es', 'domine', 'et', 'laudabilis', 'ualde']);
    expect(prose.querySelector('.superscription')).toBeNull();
    expect(prose.querySelector('.reader-label')).toBeNull();
    expect(text('.reader__chapter')).toBe('Confessiones · Liber I · Caput I');
    expect(text('.reader__title')).toBe('Confessions 1.1');
    expect(text('.reader__crumb')).toBe('Confessions, Book 1 · 1 / 2');
    expect(text('.period')).toMatch(/Read as Latin \(the CSEL editions, in the spelling of the print, with consonantal u\)/);
    // the next chapter is the next caput; its section is numbered 2
    expect(document.querySelector('a[rel="next"]')!.getAttribute('href')).toBe('#/read/Conf01/2');
    await app.go('#/read/Conf01/2');
    expect([...document.querySelectorAll('.reader .prose .vn')].map((n) => n.textContent)).toEqual(['2']);
  });

  it('the section numbers follow the Settings choice: Roman numerals, or none', async () => {
    const storage = namespacedStorage(memoryStorage(), AUGUSTINUS_EDITION.storageNamespace);
    storage.setItem('augustinus:verseNumbers', 'native');
    app = await start({ storage });
    await app.go('#/read/Conf01/2');
    expect([...document.querySelectorAll('.reader .prose .vn')].map((n) => n.textContent)).toEqual(['II']);
    expect(document.documentElement.getAttribute('data-verse-numbers')).toBe('native');
  });

  it('reads De civitate Dei 1.7: the chapter’s heading above the text with its words tappable, and no numbers at all', async () => {
    app = await start();
    await app.go('#/read/Civ01/7');
    const prose = document.querySelector('.reader .prose')!;
    const heading = rawBook('de-civitate-dei').chapters.find((c) => c.n === '7')!;
    const title = prose.querySelector('.verse.superscription')!;
    expect(title.textContent).toBe(heading.heading);
    expect(title.getAttribute('data-part')).toBe('title');
    expect(title.querySelectorAll('button.word').length).toBe(laAdapter.tokenize(heading.heading!).filter((x) => x.isWord).length);
    expect(prose.firstElementChild).toBe(title);
    expect(prose.querySelector('.vn')).toBeNull();
    expect(prose.textContent!.trim()).toBe(`${heading.heading}${heading.sections[0].text}`);
    expect(text('.reader__chapter')).toBe('De civitate Dei · Liber I · Caput VII');
    expect(text('.reader__title')).toBe('The City of God 1.7');
    expect(prose.querySelector('.reader-label')).toBeNull();
  });

  it('the supplied letters stay marked on the page, and the word is still looked up whole and recorded under Latin', async () => {
    const rec = fakeRecorder();
    app = await start({ recorder: rec });
    await app.go('#/read/Civ01/7');
    const words = [...document.querySelectorAll<HTMLButtonElement>('.reader .prose button.word')];
    const ille = words.find((b) => b.textContent === '⟨ill⟩e')!;
    const visitabo = words.find((b) => b.textContent === '⟨V⟩isitabo')!;
    expect(ille).toBeDefined();
    expect(visitabo).toBeDefined();
    expect(words.some((b) => b.textContent === 'ill' || b.textContent === 'isitabo')).toBe(false);
    ille.click();
    await settle();
    expect(ille.classList.contains('sel')).toBe(true);
    const card = app.cardRoot()!;
    expect(card.textContent).toContain('Latin · The City of God 1.7');
    expect(card.textContent).toContain('ille');
    // the citation is the edition's (book.chapter): the reader's sentence number does not follow it
    expect(card.textContent).not.toMatch(/The City of God 1\.7[:.]\d/);
    expect(rec.enrolments).toEqual(['la|']);
    expect(rec.events.map((x) => x.kind)).toEqual(['SelectionLookedUp', 'EncounterRecorded']);
    const unit = ille.closest('.verse')!.getAttribute('data-v');
    const [lookup, exposure] = rec.events;
    expect(lookup.languageId).toBe('la');
    expect(lookup.enrolmentId).toBe('enr:la|');
    expect(lookup.subject?.itemIds).toEqual(['lemma:la:ille:PRON']);
    const payload = lookup.payload as { readerId?: string; language?: Record<string, unknown> };
    expect(payload.readerId).toBe('biblia');
    expect(payload.language).toMatchObject({ languageId: 'la', source: `biblia:Civ01.7.${unit}` });
    expect(payload.language && 'varietyId' in payload.language).toBe(false);
    // the sentence is recorded as read once: the other words of the same sentence, by their units
    expect(exposure.languageId).toBe('la');
    expect(exposure.subject?.itemIds).toContain('lemma:la:visito:VERB');
    expect(exposure.subject?.itemIds).not.toContain('lemma:la:ille:PRON');
    card.querySelector<HTMLButtonElement>('button')?.blur();
    visitabo.click();
    await settle();
    expect(rec.events.map((x) => x.kind)).toEqual(['SelectionLookedUp', 'EncounterRecorded', 'SelectionLookedUp']); // the same sentence: no second exposure
    expect(rec.events[2].subject?.itemIds).toEqual(['lemma:la:visito:VERB']);
  });

  it('the card’s meaning is the analyser’s own word list: a word it knows has a meaning, a word it does not know says so', async () => {
    app = await start();
    await app.go('#/read/Conf01/1');
    [...document.querySelectorAll<HTMLButtonElement>('.reader .prose button.word')].find((b) => b.textContent === 'laudabilis')!.click();
    await settle();
    let card = app.cardRoot()!;
    // the meaning row holds the gloss of the analyser's word list (Whitaker's Words), labelled as the lemma's meaning
    expect(card.querySelector('[data-row="meaning"]')?.textContent).toBe('praiseworthy');
    expect(card.textContent).toMatch(/Lemma meaning/);
    expect(card.textContent).not.toMatch(/Not in the word list/);
    // Biblia carries no dictionary entries in any edition: the card says so under its deeper sections, in this reader's name
    expect(card.textContent).not.toMatch(/Biblia does not carry/);
    // OCR debris of the source ("gaudebant!s o nimium", De civitate Dei 1.3) is shown as the corpus has it and has no reading
    await app.go('#/read/Civ01/3');
    [...document.querySelectorAll<HTMLButtonElement>('.reader .prose button.word')].find((b) => b.textContent === 's')!.click();
    await settle();
    card = app.cardRoot()!;
    expect(card.textContent).toMatch(/Not in the word list\.|No meaning given\./);
  });

  it('a word in the Confessiones is cited by book, chapter and section; one in a preface as the preface', async () => {
    const rec = fakeRecorder();
    app = await start({ recorder: rec });
    await app.go('#/read/Conf01/2');
    document.querySelector<HTMLButtonElement>('.verse[data-v="3"] button.word')!.click();
    await settle();
    expect(app.cardRoot()!.textContent).toContain('Latin · Confessions 1.2.2');
    await app.go('#/read/Civ01/1');
    document.querySelector<HTMLButtonElement>('.verse[data-v="2"] button.word')!.click();
    await settle();
    expect(app.cardRoot()!.textContent).toContain('Latin · The City of God 1.pr');
    const after = civ.chapters[0].verses.find((v) => v.h === 'Caput I')!.n;
    document.querySelector<HTMLButtonElement>(`.verse[data-v="${after + 1}"] button.word`)!.click();
    await settle();
    expect(app.cardRoot()!.textContent).toContain('Latin · The City of God 1.1');
    expect(app.cardRoot()!.textContent).not.toContain('1.pr');
  });

  it('book 1 of De civitate Dei opens with its preface under “Praefatio”, then “Caput I” and the chapter’s own heading; a quoted verse keeps its line', async () => {
    app = await start();
    await app.go('#/read/Civ01/1');
    const prose = document.querySelector('.reader .prose')!;
    const [pr, ch1] = rawBook('de-civitate-dei').chapters;
    const labels = [...prose.querySelectorAll('.reader-label')];
    expect(labels.map((l) => l.textContent)).toEqual(['Praefatio', 'Caput I']);
    for (const l of labels) { expect(l.querySelector('button')).toBeNull(); expect(l.getAttribute('title')).toBe('A label of Augustinus, not of the edition'); }
    // in order: the label, the preface's heading, the preface; a break; the label, the chapter's heading, the chapter
    expect(prose.firstElementChild).toBe(labels[0]);
    const titles = [...prose.querySelectorAll('.verse.superscription')];
    expect(titles.map((x) => x.textContent)).toEqual([pr.heading, ch1.heading]);
    expect(labels[0].nextElementSibling).toBe(titles[0]);
    expect(labels[1].previousElementSibling?.classList.contains('para-break')).toBe(true);
    expect(labels[1].nextElementSibling).toBe(titles[1]);
    expect(prose.querySelector('.vn')).toBeNull();
    // the line of Vergil begins on a line of its own: a line break in the text, kept by the stylesheet (white-space: pre-line)
    const line = civ.chapters[0].verses.find((v) => v.l)!;
    const el = prose.querySelector(`.verse[data-v="${line.n}"]`)!;
    expect(el.previousSibling?.textContent).toBe('\n');
    expect(el.textContent).toBe(line.t);
    // with the labels taken out, the page is the two headings and the two texts of the corpus
    const shown = [...prose.childNodes].filter((n) => !(n as Element).classList?.contains('reader-label')).map((n) => n.textContent).join('');
    expect(shown.replace(/[ \n]+/g, ' ').trim()).toBe(`${pr.heading}${pr.sections[0].text} ${ch1.heading}${ch1.sections[0].text}`.replace(/[ \n]+/g, ' '));
  });

  it('keeps the place by chapter and sentence, and names it by the chapter alone', async () => {
    const page = memoryStorage();
    const storage = namespacedStorage(page, AUGUSTINUS_EDITION.storageNamespace);
    app = await start({ storage });
    await app.go('#/read/Civ01/7?v=3');
    expect(document.querySelector('.verse[data-v="3"]')!.classList.contains('is-place-target')).toBe(true);
    expect(JSON.parse(page.getItem('augustinus/augustinus:place:Civ01')!)).toMatchObject({ ch: 7, v: '3' });
    await app.go('#/');
    expect(document.querySelector('.home__continue')!.getAttribute('href')).toBe('#/read/Civ01/7?v=3');
    expect(text('.home__continue-ref')).toBe('The City of God 1.7');
    expect(text('.home__continue-sub')).toBe('De civitate Dei · Liber I · Caput VII');
    expect(text('.entry--resume .entry__preview')).toBe('The City of God 1.7');
    expect([...page.map.keys()].every((k) => k.startsWith('augustinus/augustinus:'))).toBe(true);
  });

  it('Settings, About and Sources speak of sentences and sections, give the credit the licence asks for and say plainly what the text is', async () => {
    const page = memoryStorage();
    app = await start({ storage: namespacedStorage(page, AUGUSTINUS_EDITION.storageNamespace) });
    await app.go('#/settings');
    let t = document.body.textContent ?? '';
    for (const s of ['Latin text size', 'Sections', 'Section numbers', 'I, II, III', '1, 2, 3', 'About Augustinus']) expect(t).toContain(s);
    expect(t).not.toMatch(/Biblia|\bverses?\b|Hebrew|Bible/i);
    expect(text('#settings-sample .verse')).toBe(`1${SAMPLE_VERSE.la}`);
    const slider = document.querySelector('#set-latin-size') as HTMLInputElement;
    expect(slider.value).toBe('22');
    slider.value = '28';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.documentElement.style.getPropertyValue('--latin-font-size')).toBe('28px');
    expect(page.getItem('augustinus/augustinus:latinSize')).toBe('28');
    [...document.querySelectorAll<HTMLButtonElement>('#settings-verses .pill')].find((b) => b.textContent === 'I, II, III')!.click();
    expect(text('#settings-sample .vn')).toBe('I');

    await app.go('#/about');
    t = document.body.textContent ?? '';
    expect(t).toContain('your place (the sentence you last read in each book)');
    expect(t).not.toMatch(/Biblia|\bverses?\b|Bible/i);

    await app.go('#/sources');
    t = document.body.textContent ?? '';
    for (const w of author.works) {
      expect(t).toContain(w.edition);
      expect(t).toContain(w.source.file);
      expect(t).toContain(`commit ${w.source.commit}`);
      expect(t).toContain(`Changes: ${w.changes}`);
    }
    expect([...document.querySelectorAll('a[rel~="license"]')].map((a) => [a.textContent, a.getAttribute('href')])).toEqual(author.works.map(() => ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/']));
    expect(text('#sources-reader-changes')).toBe(`${author.readerChanges} Augustinus’s text files are shared under the same licence.`);
    expect([...document.querySelectorAll('#sources-facts li')].map((li) => li.textContent)).toEqual([...author.facts]);
    expect(t).toMatch(/still contains OCR errors/);
    expect(t).toMatch(/consonantal u/);
    expect(t).toMatch(/⟨ill⟩e, ⟨V⟩isitabo/);
    expect(t).toMatch(/division into sentences is the reader’s and is not part of the edition/);
    expect(t).toMatch(/Nothing here has been reviewed by a Latinist/);
    expect(t).toContain('Clementine-Vulgate orthography'); // GoLearn's own word on its Latin analyser
    expect(t).not.toMatch(/Biblia|\bverses?\b|Bible|SBLGNT|Masoretic/i);
  });

  it('the page is shown before the word list has arrived; a tap made meanwhile waits for it, and nothing is recorded from the seed list alone', async () => {
    const rec = fakeRecorder();
    let arrived: (note: string | undefined) => void = () => undefined;
    const analyserReady = new Promise<string | undefined>((r) => { arrived = r; });
    app = await createBibliaApp({ win: window, doc: document, edition: AUGUSTINUS_EDITION, source, recorder: rec, analyserReady, now: () => new Date('2026-12-08T12:00:00Z') });
    // the library and the chapter are there at once
    expect(app.route).toBe('library');
    await app.go('#/read/Conf01/1');
    const words = [...document.querySelectorAll<HTMLButtonElement>('.reader .prose button.word')];
    expect(words.slice(0, 3).map((b) => b.textContent)).toEqual(['Magnus', 'es', 'domine']);
    words[4].click(); // laudabilis: a word only the full list holds
    await settle();
    expect(app.cardRoot()).toBeUndefined();
    expect(rec.events).toEqual([]);
    expect(words[4].classList.contains('sel')).toBe(true);
    expect(text('.reader .notice[role="status"]')).toBe('Loading the Latin word list…');
    arrived(undefined);
    await settle();
    expect(app.cardRoot()!.textContent).toContain('praiseworthy');
    expect(rec.events.map((x) => x.kind)).toEqual(['SelectionLookedUp', 'EncounterRecorded']);
    expect(rec.events[0].subject?.itemIds).toEqual(['lemma:la:laudabilis:ADJ']);
    expect(document.querySelector('.reader .notice[role="status"]')!.hasAttribute('hidden')).toBe(true);
  });

  it('a word list that could not be loaded is said on the page, and the tap then goes on with what there is', async () => {
    const rec = fakeRecorder();
    let arrived: (note: string | undefined) => void = () => undefined;
    const analyserReady = new Promise<string | undefined>((r) => { arrived = r; });
    app = await createBibliaApp({ win: window, doc: document, edition: AUGUSTINUS_EDITION, source, recorder: rec, analyserReady, now: () => new Date('2026-12-08T12:00:00Z') });
    await app.go('#/read/Conf01/1');
    document.querySelector<HTMLButtonElement>('.reader .prose button.word')!.click();
    await settle();
    expect(rec.events).toEqual([]);
    arrived('The full Latin word list could not be loaded (offline): only the commonest words are read, and the others show no meaning.');
    await settle();
    expect(text('.reader .notice[role="status"]')).toMatch(/full Latin word list could not be loaded/);
    expect(app.cardRoot()).toBeDefined();
    expect(rec.events[0].kind).toBe('SelectionLookedUp');
    await app.go('#/');
    expect(text('.home__about')).toMatch(/full Latin word list could not be loaded/);
  });

  it('refuses to start without the Latin analyser rather than showing a text no word of which can be read', async () => {
    // (the analyser is installed in this file; an edition whose language has none is the case main.ts can never reach)
    const noLatin = { ...AUGUSTINUS_EDITION, langs: ['xx' as 'la'] };
    await expect(createBibliaApp({ win: window, doc: document, edition: noLatin, source, recorder: fakeRecorder(), now: () => new Date() })).rejects.toThrow(/analyser is not part of this build/);
  });
});

describe('what the recorder and the sync notice tell the learner names this reader here and Biblia everywhere else', () => {
  it('the signed-out and no-recorder messages', () => {
    expect(SIGNED_OUT_REASON).toBe('Sign in to record what you read; until you do, Biblia is a reader only.');
    expect(signedOutReason()).toBe(SIGNED_OUT_REASON);
    expect(signedOutReason('Augustinus')).toBe('Sign in to record what you read; until you do, Augustinus is a reader only.');
    const base = { session: () => undefined, queue: createEventQueue(undefined) };
    const biblia = accountRecorder(base);
    const augustinus = accountRecorder({ ...base, appName: 'Augustinus' });
    expect([biblia.mode, biblia.reason]).toEqual(['none', SIGNED_OUT_REASON]);
    expect(augustinus.reason).toBe('Sign in to record what you read; until you do, Augustinus is a reader only.');
    biblia.destroy(); augustinus.destroy();
    // a page that is not an extension page: a reader only, in its own name
    expect(makeRecorder(undefined).reason).toBe('Open Biblia from the GoLearn extension to record what you read: here it is a reader only, and nothing is kept.');
    expect(makeRecorder(undefined, undefined, 'Augustinus').reason).toBe('Open Augustinus from the GoLearn extension to record what you read: here it is a reader only, and nothing is kept.');
  });

  it('a signed-out learner is told so on the page in the reader’s name', async () => {
    const restore = stubLayout();
    setBody('<div id="app"></div>');
    window.location.hash = '';
    const recorder = accountRecorder({ session: () => undefined, queue: createEventQueue(undefined), appName: AUGUSTINUS_EDITION.wording!.app });
    const app = await createBibliaApp({ win: window, doc: document, edition: AUGUSTINUS_EDITION, source, recorder, now: () => new Date('2026-12-08T12:00:00Z') });
    try {
      expect(text('.home__about')).toContain('until you do, Augustinus is a reader only.');
      await app.go('#/read/Conf01/1');
      expect(document.querySelector('.reader')!.textContent).toContain('until you do, Augustinus is a reader only.');
      expect(document.body.textContent).not.toMatch(/Biblia/);
    } finally { app.destroy(); restore(); }
  });

  it('the sync notice', () => {
    const account = { state: () => ({ signedIn: false, expired: true }), subscribe: () => () => undefined };
    const recorder = { status: () => ({ pending: 0, retrying: false }), subscribeStatus: (l: (s: { pending: number; retrying: boolean }) => void) => { l({ pending: 0, retrying: false }); return () => undefined; }, flush: async () => undefined };
    const biblia = createSyncStatus({ doc: document, account, recorder });
    const augustinus = createSyncStatus({ doc: document, account, recorder, appName: 'Augustinus' });
    expect(biblia.element.textContent).toContain('Sign in again to sync your Biblia activity.');
    expect(augustinus.element.textContent).toContain('Sign in again to sync your Augustinus activity.');
    expect(augustinus.element.textContent).not.toContain('Biblia');
    biblia.destroy(); augustinus.destroy();
  });
});

describe('the edition’s stylesheet', () => {
  const css = fs.readFileSync(path.join(root, 'packages', 'biblia', 'editions', 'augustinus', 'edition-augustinus.css'), 'utf8');
  const shared = fs.readFileSync(path.join(root, 'packages', 'biblia', 'styles.css'), 'utf8');

  it('shows the print’s own letters: the face’s Latin localised forms (locl), which draw every u as v, are off wherever Latin stands', () => {
    const rule = /([^{}]+)\{([^{}]*'locl' 0[^{}]*)\}/.exec(css);
    expect(rule).not.toBeNull();
    const selectors = rule![1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((x) => x.trim());
    // by language (the reading text and everything in it, the header line, the Settings sample) and by class (the library's native names, the masthead line)
    for (const sel of [':lang(la)', '.la', "[lang='la']", "[lang='la'] *"]) expect(selectors).toContain(sel);
    expect(rule![2]).toMatch(/font-feature-settings:\s*'kern' 1, 'liga' 1, 'locl' 0;/);
    // the word buttons reset every property (.reader .word { all: unset }): they are named too, above that rule's weight
    expect(selectors).toContain(".reader .prose[lang='la'] .word");
    // Biblia's own stylesheet is not where this is done: it has no Latin rule and no locl
    expect(shared).not.toMatch(/locl|lang='la'|\.la\b/);
  });

  it('keeps the edition’s line breaks (the lines of verse it quotes) in the reading text', () => {
    expect(css).toMatch(/\.reader \.prose\[lang='la'\] \{[^}]*white-space: pre-line;/);
  });
});

describe('the words this edition changes are unchanged on Biblia and on a translation edition', () => {
  let restore: () => void;
  let app: BibliaApp | undefined;
  beforeEach(() => { restore = stubLayout(); setBody('<div id="app"></div>'); window.location.hash = ''; });
  afterEach(() => { app?.destroy(); app = undefined; restore(); });

  it.each([
    { name: 'Biblia', e: ORIGINAL_EDITION, src: oneBook('he', 'Torah'), group: 'Hebrew and verses', subtitle: 'The holy scripture in the original language with a linguistic apparatus underneath.' },
    { name: 'the Spanish edition', e: SPANISH_EDITION, src: oneBook('es', 'Law'), group: 'Verses', subtitle: 'The holy scripture in Spanish with a linguistic apparatus underneath.' },
  ])('$name', async ({ e, src, group, subtitle }) => {
    const page = memoryStorage();
    page.setItem(`${e.storageNamespace}${e.prefix}place:Gen`, JSON.stringify({ ch: 2, v: '4', at: 5 }));
    app = await createBibliaApp({ win: window, doc: document, edition: e, source: src, recorder: fakeRecorder(), storage: namespacedStorage(page, e.storageNamespace), now: () => new Date('2026-12-08T12:00:00Z') });
    expect(text('.home__title')).toMatch(/Biblia Sacra$/);
    expect(text('.home__subtitle')).toBe(subtitle);
    expect(text('.topbar__title')).toBe('Biblia');
    expect(document.querySelector('.topbar__title')!.getAttribute('aria-label')).toBe('Biblia, the library');
    expect(text('a[href="#/read/Gen/1"] .entry__preview')).toBe('31 verses');
    expect(document.querySelector('a[href="#/read/Gen/1"]')!.getAttribute('aria-label')).toBe('Genesis 1, 31 verses');
    // a place is still named chapter:verse
    expect(text('.home__continue-ref')).toBe('Genesis 2:4');
    expect(text('.entry--resume .entry__preview')).toBe('Genesis 2:4');
    expect(text('.home__continue-sub')).toBe(`Genesis ${numeral(e.langs[0], 2)}`);
    await app.go('#/settings');
    const t = document.body.textContent ?? '';
    for (const s of [group, 'Verse numbers', 'About Biblia']) expect(t).toContain(s);
    expect(t).not.toMatch(/Section numbers|Augustinus|I, II, III|Latin/);
    await app.go('#/about');
    expect(document.body.textContent).toContain('your place (the verse you last read in each book)');
    await app.go('#/sources');
    expect(document.body.textContent).not.toMatch(/Augustin|CSEL|sentences/);
  });
});

describe.skipIf(!hasCorpus)('the whole corpus (present on this machine)', () => {
  const whole = hasCorpus ? loadAuthorText(author, CORPUS) : undefined;

  it('converts whole: 13 + 22 books, every section’s sentences joining back into its text, the chapters the capita of each book', () => {
    const { books, canon, perWork } = whole!;
    expect(books.map((b) => b.book)).toEqual([...Array.from({ length: 13 }, (_, i) => `Conf${String(i + 1).padStart(2, '0')}`), ...Array.from({ length: 22 }, (_, i) => `Civ${String(i + 1).padStart(2, '0')}`)]);
    expect(perWork.map((w) => [w.id, w.books, w.sections])).toEqual([['confessiones', 13, 453], ['de-civitate-dei', 22, 666]]);
    // the unit numbers are places a learner keeps and sources of recorded events: once published they must not move (measured 2026-12-08)
    expect(perWork.map((w) => w.units)).toEqual([3485, 10133]);
    // 666 corpus chapters of De civitate Dei are 662 capita and four prefaces
    expect(books.filter((b) => b.book.startsWith('Civ')).reduce((n, b) => n + b.chapters.length, 0)).toBe(662);
    expect(books.filter((b) => b.chapters[0].verses[0].h === PREFACE_LABEL).map((b) => b.book)).toEqual(['Civ01', 'Civ05', 'Civ06', 'Civ07']);
    for (const r of canon) expect(r.verses).toEqual(books.find((b) => b.book === r.id)!.chapters.map((c) => c.verses.length));
    expect(canon.map((r) => r.section)).toEqual([...Array.from({ length: 13 }, () => 'conf1'), ...[5, 5, 4, 4, 4].flatMap((n, i) => Array.from({ length: n }, () => `civ${i + 1}`))]);
    // the fixture is the corpus's own opening
    expect(books.find((b) => b.book === 'Conf01')!.chapters.slice(0, 2)).toEqual(conf.chapters);
    expect(books.find((b) => b.book === 'Civ01')!.chapters.slice(0, 7)).toEqual(civ.chapters);
  });

  it('only De civitate Dei 1.7 carries supplement marks, in one sentence; the Confessiones number every section, De civitate Dei none', () => {
    const marked = whole!.books.flatMap((b) => b.chapters.flatMap((c) => c.verses.filter((v) => /[⟨⟩]/.test(`${v.t}${v.d ?? ''}`)).map(() => `${b.book}.${c.n}`)));
    expect(marked).toEqual(['Civ01.7']);
    const numbered = (prefix: string): number => whole!.books.filter((b) => b.book.startsWith(prefix)).reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.verses.filter((v) => v.s !== undefined).length, 0), 0);
    expect(numbered('Conf')).toBe(453);
    expect(numbered('Civ')).toBe(0);
  });
});

describe('the edition’s build', () => {
  const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'biblia-augustinus-'));
  afterAll(() => { fs.rmSync(scratch, { recursive: true, force: true }); });

  it('stops with a clear message when the corpus is not there', () => {
    let message = '';
    try {
      execFileSync(process.execPath, [vite, 'build', '-c', 'packages/biblia/vite.config.ts', '--mode', 'standalone-augustinus'], {
        cwd: root, stdio: 'pipe', timeout: 120_000, env: { ...process.env, BIBLIA_OUT: path.join(scratch, 'none'), BIBLIA_SERVICE_URL: 'https://repo.golearn-global-languages.com', BIBLIA_EDITION: '', BIBLIA_AUGUSTINUS_CORPUS: path.join(scratch, 'no-corpus-here') },
      });
    } catch (e) { message = String((e as { stderr?: Buffer }).stderr ?? e); }
    expect(message).toMatch(/The corpus of this edition was not found at/);
    expect(message).toMatch(/BIBLIA_AUGUSTINUS_CORPUS/);
    expect(fs.existsSync(path.join(scratch, 'none', 'index.html'))).toBe(false);
  }, 150_000);

  it.skipIf(!hasCorpus)('builds the installable edition: its texts from the corpus, its page, manifest, its own caches, and the Latin analyser as its own chunk', () => {
    const out = path.join(scratch, 'augustinus');
    execFileSync(process.execPath, [vite, 'build', '-c', 'packages/biblia/vite.config.ts', '--mode', 'standalone-augustinus'], {
      cwd: root, stdio: 'pipe', timeout: 240_000, env: { ...process.env, BIBLIA_OUT: out, BIBLIA_SERVICE_URL: 'https://repo.golearn-global-languages.com', BIBLIA_EDITION: '', BIBLIA_AUGUSTINUS_CORPUS: CORPUS },
    });
    const read = (f: string): string => fs.readFileSync(path.join(out, f), 'utf8');
    expect(fs.readdirSync(path.join(out, 'data', 'la')).filter((f) => f.endsWith('.json'))).toHaveLength(35 + 2);
    expect(fs.readdirSync(path.join(out, 'data'))).toEqual(['la']);
    expect(fs.existsSync(path.join(out, 'lexicon'))).toBe(false);
    const canon = JSON.parse(read('data/la/canon.json')) as Array<{ id: string }>;
    expect(canon).toHaveLength(35);
    const civ1 = JSON.parse(read('data/la/Civ01.json')) as { lang: string; book: string; chapters: unknown[] };
    expect([civ1.lang, civ1.book]).toEqual(['la', 'Civ01']);
    expect(civ1.chapters.slice(0, 7)).toEqual(civ.chapters);
    const sources = JSON.parse(read('data/la/SOURCES.json')) as { works: Array<{ title: string; licence: string; licenceUrl: string; shareAlike: boolean; changes: string; source: { commit: string } }>; facts: string[]; readerChanges: string; files: string };
    expect(sources.works.map((w) => [w.title, w.licence, w.licenceUrl, w.shareAlike, w.source.commit])).toEqual(author.works.map((w) => [w.title, 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', true, w.source.commit]));
    expect(sources.works.map((w) => w.changes)).toEqual(author.works.map((w) => w.changes));
    expect(sources.facts).toEqual([...author.facts]);
    expect(sources.readerChanges).toBe(author.readerChanges);
    expect(sources.files).toMatch(/shared under the same licence \(CC BY-SA 4\.0\)/);
    const html = read('index.html');
    expect(html).toContain('<title>Augustinus</title>');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Augustinus">');
    expect(html).toContain('Opening Augustinus…');
    expect(html).toContain('Augustinus needs JavaScript.');
    expect(html).toContain('<link rel="stylesheet" href="./edition-augustinus.css">');
    expect(html).not.toMatch(/Opening Biblia|Biblia needs|edition-hi\.css/);
    expect(read('edition-augustinus.css')).toContain("[lang='la']");
    const m = JSON.parse(read('manifest.webmanifest')) as { name: string; short_name: string; description: string };
    expect([m.name, m.short_name, m.description]).toEqual([AUGUSTINUS_EDITION.site.title, AUGUSTINUS_EDITION.site.appName, AUGUSTINUS_EDITION.site.description]);
    const sw = read('sw.js');
    expect(sw).toContain("var SHELL_PREFIX = 'augustinus-shell-';");
    expect(sw).toContain("var DATA_PREFIX = 'augustinus-data-';");
    expect(fs.readdirSync(path.join(out, 'fonts')).some((f) => f.startsWith('tiro-'))).toBe(false);
    const assets = fs.readdirSync(path.join(out, 'assets')).filter((f) => f.endsWith('.js'));
    // the app, and the Latin analyser with its word lists as chunks of their own, all precached with the shell
    expect(assets.length).toBeGreaterThan(1);
    for (const f of assets) expect(sw).toContain(`./assets/${f}`);
    const js = assets.map((f) => fs.readFileSync(path.join(out, 'assets', f), 'utf8')).join('\n');
    expect(js).toContain('data/la/canon.json');
    expect(js).toContain('Sancti Aureli Augustini');
  }, 300_000);
});
