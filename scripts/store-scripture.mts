// The Scripture parsings and Scripture dictionaries of the Language Store.
//
//   npx vite-node --config scripts/vite.config.ts scripts/store-scripture.mts -- --out C:/Users/CJWal/dev/language-store [--biblia C:/Users/CJWal/dev/biblia-v0]
//   npx vite-node --config scripts/vite.config.ts scripts/store-scripture.mts -- --out C:/Users/CJWal/dev/language-store --verify
//
// The owner, 2026-12-02: "Keep the scripture parsings in the hugging face. Keep it accessible for future work with biblia and keep
// it connected to aramaic, (with greek and hebrew given the same treatment)".
//
// Writes <out>/scripture/, laid out as the Biblia reader addresses its data (packages/biblia: data/he/<Book>.json,
// data/el/<Book>.json, data/canon.json), so that a reader can be pointed at this folder:
//   he/<Book>.json     the Hebrew Bible word by word: the Miqra according to the Masorah text with the Open Scriptures reading of each
//                      word (lemma chain, morphology code, segmentation). The Aramaic chapters are in Dan, Ezra, Jer and Gen, their
//                      words marked by a morphology code that begins with A. COPIED UNCHANGED from the Biblia app's build.
//   el/<Book>.json     the Greek New Testament word by word: the SBLGNT token, the MorphGNT lemma, part of speech and parsing. COPIED
//                      UNCHANGED (Biblia calls the folder gr).
//   canon.json         the books: id, language, names, section, verses per chapter (Biblia's table, its "gr" written "el")
//   lex/               the Scripture dictionaries as the Biblia app's build has them: he-<n>.json Hebrew AND Aramaic (Brown-Driver-
//                      Briggs, Strong, the Open Scriptures index), keyed by the Strong number the words carry; gr-<shard>.json Greek
//                      (Abbott-Smith, Dodson, Strong), keyed by the lemma the words carry. COPIED UNCHANGED.
//   conc/              where each lemma occurs (book, chapter, verse, word). COPIED UNCHANGED.
//   ctx/               the Berean Standard Bible's rendering of each word in its place (public domain). COPIED UNCHANGED.
//   arc/words.json     every Aramaic word of Scripture in verse order, as the Go V0 Aramaic analyser holds it (src/adapters/aramaic/
//                      seed.ts), each with its place in he/<Book>.json (chapter, verse, word index) and its dictionary key in lex/
//   links.json         how the three languages are joined, measured: Aramaic words found in he/, word keys found in lex/, and the
//                      Go V0 word charts (lexicon/he/biblical, lexicon/el/koine-index.json) against the same keys
//   SOURCES.json, RIGHTS.md, README.md, catalogue.json, checksums.sha256
//
// Nothing outside <out>/scripture is written, except two lines added once to the Store's README.md. Nothing in Biblia is changed.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ARAMAIC_SEED } from '../src/adapters/aramaic/seed';
import { ROOT } from './store-grammar/sources.mts';

/** The owner has stated no licence for the project's own work, and a Creative Commons grant cannot be taken back: the same rule as
 *  grammar/ (store-grammar/sources.mts), worded for what is the project's own here. */
const CARD_LINE = 'scripture/                the Hebrew Bible, its Aramaic chapters and the Greek New Testament word by word with their parsings, and the Scripture dictionaries (scripture/README.md)';
const CARD_MARK = 'The folder `scripture/` holds data sets that each keep their own licence';
const CARD_PARAGRAPH = `${CARD_MARK} (public domain, CC BY 4.0, CC BY-SA): \`scripture/RIGHTS.md\` names each one and its attribution. The project's own short glosses there are published for reading and checking only, under no licence.`;
const OWN_WORK_LICENCE = "The project's own work in this folder (the short glosses marked curated, the choice of which source supplies a gloss, and the matching of Strong numbers to Greek lemmas) is copied from the public repository Rookie2401/biblia for reading and checking. It is NOT offered under this dataset's CC BY-SA 4.0 licence or under any other licence: all rights stay with the owner until the owner states a licence.";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`);
const sha256 = (data: Buffer | string): string => crypto.createHash('sha256').update(data).digest('hex');
const posix = (p: string): string => p.split(path.sep).join('/');
const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
const n = (x: number): string => x.toLocaleString('en-US');

function listFiles(dir: string): string[] {
  const found: string[] = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full); else if (e.isFile()) found.push(posix(path.relative(dir, full)));
    }
  };
  walk(dir);
  return found.sort();
}

const out = arg('out');
if (!out || !fs.existsSync(out)) throw new Error('--out <the language-store folder> is required');
const base = path.join(out, 'scripture');

type HeTok = [lemma: string, morph: string, seg?: string] | null;
interface HeVerse { n: number; t: string; w: HeTok[] }
interface GrVerse { n: number; w: Array<[printed: string, lemma: string, pos: string, parse?: string]> }
interface Book<V> { book: string; chapters: Array<{ n: number; verses: V[] }> }
interface Canon { id: string; lang: string; en: string; native: string; section: string; verses: number[] }

/** The dictionary key of a Hebrew or Aramaic word: the last part of its lemma chain (a Strong number, with a letter where Open Scriptures split it). */
const stemOf = (chain: string): string => chain.split('/').pop()!.replace(/\+$/, '');
/** A word that is only a prefix with a pronoun suffix (לוֹ, בָּהּ) has a bare letter as its stem and no dictionary entry. */
const isPrefixOnly = (stem: string): boolean => /^[a-z]$/.test(stem);

function readCounts(dir: string): { he: { books: number; chapters: number; verses: number; words: number; unread: number; aramaic: number }; el: { books: number; chapters: number; verses: number; words: number } } {
  const canon = JSON.parse(fs.readFileSync(path.join(dir, 'canon.json'), 'utf8')) as Canon[];
  const he = { books: 0, chapters: 0, verses: 0, words: 0, unread: 0, aramaic: 0 };
  const el = { books: 0, chapters: 0, verses: 0, words: 0 };
  for (const b of canon) {
    if (b.lang === 'he') {
      const book = JSON.parse(fs.readFileSync(path.join(dir, 'he', `${b.id}.json`), 'utf8')) as Book<HeVerse>;
      he.books += 1; he.chapters += book.chapters.length;
      for (const c of book.chapters) for (const v of c.verses) { he.verses += 1; for (const w of v.w) { he.words += 1; if (!w) he.unread += 1; else if (w[1].startsWith('A')) he.aramaic += 1; } }
    } else if (b.lang === 'el') {
      const book = JSON.parse(fs.readFileSync(path.join(dir, 'el', `${b.id}.json`), 'utf8')) as Book<GrVerse>;
      el.books += 1; el.chapters += book.chapters.length;
      for (const c of book.chapters) for (const v of c.verses) { el.verses += 1; el.words += v.w.length; }
    } else throw new Error(`canon.json: ${b.id} has the language ${b.lang}`);
  }
  return { he, el };
}

/** Every file against checksums.sha256, every JSON file parsed, and the counts against catalogue.json. Throws on the first difference. */
function verify(): void {
  const sums = new Map(fs.readFileSync(path.join(base, 'checksums.sha256'), 'utf8').trim().split('\n').map((line) => { const i = line.indexOf('  '); return [line.slice(i + 2), line.slice(0, i)] as const; }));
  const stored = listFiles(base).filter((f) => f !== 'checksums.sha256').map((f) => `scripture/${f}`);
  const problems: string[] = [];
  for (const f of stored) if (!sums.has(f)) problems.push(`stored, not listed: ${f}`);
  for (const [f, want] of sums) {
    const full = path.join(out!, f);
    if (!fs.existsSync(full)) { problems.push(`listed, not stored: ${f}`); continue; }
    const data = fs.readFileSync(full);
    if (sha256(data) !== want) problems.push(`changed since it was written: ${f}`);
    if (f.endsWith('.json')) { try { JSON.parse(data.toString('utf8')); } catch { problems.push(`not JSON: ${f}`); } }
  }
  const catalogue = JSON.parse(fs.readFileSync(path.join(base, 'catalogue.json'), 'utf8')) as { counts: ReturnType<typeof readCounts>; files: number; licence: { ownWork: string } };
  const counts = readCounts(base);
  if (JSON.stringify(counts) !== JSON.stringify(catalogue.counts)) problems.push(`the books hold ${JSON.stringify(counts)}, the catalogue says ${JSON.stringify(catalogue.counts)}`);
  if (catalogue.licence?.ownWork !== OWN_WORK_LICENCE || !fs.readFileSync(path.join(base, 'RIGHTS.md'), 'utf8').includes(OWN_WORK_LICENCE)) problems.push('the statement on the project\'s own work is missing from the catalogue or RIGHTS.md');
  if (problems.length) { for (const p of problems.slice(0, 40)) console.error(`NOT READY: ${p}`); throw new Error(`scripture: ${problems.length} problem(s)`); }
  console.log(`scripture: verified ${sums.size} files; Hebrew Bible ${n(counts.he.books)} books, ${n(counts.he.verses)} verses, ${n(counts.he.words)} words (${n(counts.he.aramaic)} Aramaic, ${n(counts.he.unread)} without a reading); Greek New Testament ${n(counts.el.books)} books, ${n(counts.el.verses)} verses, ${n(counts.el.words)} words`);
}

if (flag('verify')) { verify(); process.exit(0); }

const biblia = arg('biblia') ?? 'C:/Users/CJWal/dev/biblia-v0';
const src = path.join(biblia, 'public', 'data');
for (const need of ['he', 'gr', 'lex', 'conc', 'ctx']) if (!fs.existsSync(path.join(src, need))) throw new Error(`Biblia's built data is not under ${src} (${need} is missing)`);
const bibliaCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: biblia }).toString().trim();
// the data is build output that git ignores: it must at least be the output of unchanged build scripts and inputs
const bibliaDirty = execFileSync('git', ['status', '--porcelain', '--', 'scripts', 'data'], { cwd: biblia }).toString().trim();
if (bibliaDirty) throw new Error(`Biblia's scripts or data inputs differ from its commit ${bibliaCommit}:\n${bibliaDirty}`);
const goCommit = arg('commit') ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
const seedDirty = execFileSync('git', ['status', '--porcelain', '--', 'src/adapters/aramaic'], { cwd: ROOT }).toString().trim();
if (seedDirty) throw new Error(`src/adapters/aramaic differs from the commit: ${seedDirty}`);

fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(base, { recursive: true });
const copyTree = (from: string, to: string): number => {
  let count = 0;
  for (const f of listFiles(from)) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(from, f), path.join(to, f)); count += 1; }
  return count;
};
const copied = { he: copyTree(path.join(src, 'he'), path.join(base, 'he')), el: copyTree(path.join(src, 'gr'), path.join(base, 'el')), lex: copyTree(path.join(src, 'lex'), path.join(base, 'lex')), conc: copyTree(path.join(src, 'conc'), path.join(base, 'conc')), ctx: copyTree(path.join(src, 'ctx'), path.join(base, 'ctx')) };

// the canon, as the Biblia reader of this repository has it (scripts/biblia-import.mts): Biblia's "gr" is the Store's "el"
const canon = (JSON.parse(fs.readFileSync(path.join(biblia, 'src', 'data', 'canon.json'), 'utf8')) as Canon[]).map((b) => ({ ...b, lang: b.lang === 'gr' ? 'el' : b.lang }));
fs.writeFileSync(path.join(base, 'canon.json'), JSON.stringify(canon));

// ---- the dictionaries' keys
const heKeys = new Set<string>();
for (const shard of (JSON.parse(fs.readFileSync(path.join(base, 'lex', 'he-manifest.json'), 'utf8')) as { shards: number[] }).shards) for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(base, 'lex', `he-${shard}.json`), 'utf8')) as object)) heKeys.add(k);
const grKeys = new Set<string>();
for (const shard of (JSON.parse(fs.readFileSync(path.join(base, 'lex', 'gr-manifest.json'), 'utf8')) as { shards: string[] }).shards) for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(base, 'lex', `gr-${shard}.json`), 'utf8')) as object)) grKeys.add(k);

// ---- the Hebrew Bible and the Greek New Testament against their dictionaries
const heBooks = new Map<string, Book<HeVerse>>();
const heLink = { words: 0, withEntry: 0, prefixOnly: 0, unread: 0, keyNotInDictionary: 0, missingKeys: new Map<string, number>() };
const arLink = { words: 0, withEntry: 0, prefixOnly: 0, keyNotInDictionary: 0, missingKeys: new Map<string, number>() };
for (const b of canon.filter((x) => x.lang === 'he')) {
  const book = JSON.parse(fs.readFileSync(path.join(base, 'he', `${b.id}.json`), 'utf8')) as Book<HeVerse>;
  heBooks.set(b.id, book);
  for (const c of book.chapters) for (const v of c.verses) for (const w of v.w) {
    heLink.words += 1;
    if (!w) { heLink.unread += 1; continue; }
    const stem = stemOf(w[0]);
    const tally = w[1].startsWith('A') ? arLink : undefined;
    if (tally) tally.words += 1;
    if (isPrefixOnly(stem)) { heLink.prefixOnly += 1; if (tally) tally.prefixOnly += 1; }
    else if (heKeys.has(stem)) { heLink.withEntry += 1; if (tally) tally.withEntry += 1; }
    else { heLink.keyNotInDictionary += 1; heLink.missingKeys.set(stem, (heLink.missingKeys.get(stem) ?? 0) + 1); if (tally) { tally.keyNotInDictionary += 1; tally.missingKeys.set(stem, (tally.missingKeys.get(stem) ?? 0) + 1); } }
  }
}
const elLink = { words: 0, withEntry: 0, keyNotInDictionary: 0, lemmas: new Set<string>(), missingKeys: new Map<string, number>() };
for (const b of canon.filter((x) => x.lang === 'el')) {
  const book = JSON.parse(fs.readFileSync(path.join(base, 'el', `${b.id}.json`), 'utf8')) as Book<GrVerse>;
  for (const c of book.chapters) for (const v of c.verses) for (const w of v.w) {
    elLink.words += 1; elLink.lemmas.add(w[1]);
    if (grKeys.has(w[1])) elLink.withEntry += 1; else { elLink.keyNotInDictionary += 1; elLink.missingKeys.set(w[1], (elLink.missingKeys.get(w[1]) ?? 0) + 1); }
  }
}

// ---- the Aramaic words of the Go V0 analyser, each given its place in he/<Book>.json
// A verse's seed words and the verse's A-coded words in he/ are two readings of the same Open Scriptures words; they are aligned by
// their lemma chain and morphology code in order (longest common subsequence), so a word one side lacks leaves the rest in step.
function align(a: string[], b: string[]): Array<[number, number]> {
  const m = a.length, k = b.length;
  const t = Array.from({ length: m + 1 }, () => new Uint16Array(k + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < m && j < k;) { if (a[i] === b[j]) { pairs.push([i, j]); i += 1; j += 1; } else if (t[i + 1]![j]! >= t[i]![j + 1]!) i += 1; else j += 1; }
  return pairs;
}
const byVerse = new Map<string, number[]>();
ARAMAIC_SEED.forEach((r, i) => { const list = byVerse.get(r.reference) ?? []; list.push(i); byVerse.set(r.reference, list); });
const place = new Array<number | null>(ARAMAIC_SEED.length).fill(null);
const refParts = new Map<string, { book: string; chapter: number; verse: number }>();
const arcLink = { words: ARAMAIC_SEED.length, verses: byVerse.size, placed: 0, notPlaced: [] as Array<{ reference: string; surface: string; lemmaId: string; morph: string; sourceWordId: string }>, aramaicWordsOfHeWithoutSeedWord: 0, placedWhereHeHasNoReading: 0, withEntry: 0, prefixOnly: 0, keyNotInDictionary: [] as string[] };
for (const [reference, rows] of byVerse) {
  const m = /^(\S+) (\d+):(\d+)[a-z]?$/.exec(reference);
  if (!m) throw new Error(`Aramaic reference not understood: ${reference}`);
  const [, bookId, ch, vs] = m;
  const book = heBooks.get(bookId!);
  const verse = book?.chapters.find((c) => c.n === Number(ch))?.verses.find((v) => v.n === Number(vs));
  if (!verse) throw new Error(`${reference} is not in he/${bookId}.json`);
  refParts.set(reference, { book: bookId!, chapter: Number(ch), verse: Number(vs) });
  const there = verse.w.map((w, i) => ({ w, i })).filter((x) => x.w && x.w[1].startsWith('A'));
  const keyOf = (i: number): string => `${ARAMAIC_SEED[i]!.lemmaId}|${ARAMAIC_SEED[i]!.morph}`;
  // Word for word: the list has the verse's every word and each agrees with he/ wherever he/ has a reading.
  if (rows.length === verse.w.length && verse.w.every((w, i) => w === null || `${w[0]}|${w[1]}` === keyOf(rows[i]!))) {
    rows.forEach((row, i) => { place[row] = i; if (verse.w[i] === null) arcLink.placedWhereHeHasNoReading += 1; });
    continue;
  }
  const pairs = align(rows.map((i) => `${ARAMAIC_SEED[i]!.lemmaId}|${ARAMAIC_SEED[i]!.morph}`), there.map((x) => `${x.w![0]}|${x.w![1]}`));
  for (const [a, b] of pairs) place[rows[a]!] = there[b]!.i;
  arcLink.aramaicWordsOfHeWithoutSeedWord += there.length - pairs.length;
  // A word of the list that found no partner may stand where he/ has no reading at all (`null`). Between two placed neighbours, the
  // list's unplaced words and the verse's unread words are paired in order when there are as many of the one as of the other.
  const bounds: Array<[number, number]> = [[-1, -1], ...pairs.map(([a, b]): [number, number] => [a, there[b]!.i]), [rows.length, verse.w.length]];
  for (let g = 0; g + 1 < bounds.length; g++) {
    const [a0, p0] = bounds[g]!, [a1, p1] = bounds[g + 1]!;
    const loose: number[] = []; for (let a = a0 + 1; a < a1; a++) loose.push(a);
    const unread: number[] = []; for (let p = p0 + 1; p < p1; p++) if (verse.w[p] === null) unread.push(p);
    if (loose.length > 0 && loose.length === unread.length) loose.forEach((a, n) => { place[rows[a]!] = unread[n]!; arcLink.placedWhereHeHasNoReading += 1; });
  }
}
const missingArcKeys = new Set<string>();
const arcRows = ARAMAIC_SEED.map((r, i) => {
  const p = refParts.get(r.reference)!;
  const stem = stemOf(r.lemmaId);
  if (place[i] === null) arcLink.notPlaced.push({ reference: r.reference, surface: r.surface, lemmaId: r.lemmaId, morph: r.morph, sourceWordId: r.sourceWordId }); else arcLink.placed += 1;
  if (isPrefixOnly(stem)) arcLink.prefixOnly += 1; else if (heKeys.has(stem)) arcLink.withEntry += 1; else missingArcKeys.add(stem);
  return [r.reference, p.book, p.chapter, p.verse, place[i], r.surface, r.lemma, r.lemmaId, stem, r.morph, r.seg, r.gloss, r.glossStatus, r.sourceWordId];
});
arcLink.keyNotInDictionary = [...missingArcKeys].sort();
fs.mkdirSync(path.join(base, 'arc'), { recursive: true });
fs.writeFileSync(path.join(base, 'arc', 'words.json'), JSON.stringify({
  schema: 1,
  what: 'Every Aramaic word of Scripture in verse order, as the Go V0 Biblical Aramaic analyser holds it (src/adapters/aramaic/seed.ts), with its place in ../he/<book>.json.',
  repository: 'Rookie2401/go-v0',
  commit: goCommit,
  fields: ['reference', 'book', 'chapter', 'verse', 'wordIndex', 'surface', 'lemma', 'lemmaChain', 'dictionaryKey', 'morph', 'segmentation', 'gloss', 'glossStatus', 'sourceWordId'],
  notes: [
    'wordIndex is the index of the word in the verse\'s `w` array in ../he/<book>.json (and of the word in its text `t`, split at spaces and maqaf); null where the two could not be put in step. Where ../he/ has no reading for a word (`null` in `w`), the row here gives one.',
    'surface is the Westminster Leningrad Codex spelling the Open Scriptures Hebrew Bible distributes; the text `t` in ../he/ is the Miqra according to the Masorah. The two editions can differ in a mark or a letter.',
    'lemmaChain and morph are the Open Scriptures lemma and morphology code; dictionaryKey is the last part of the chain and the key of the entry in ../lex/he-<floor(number / 300)>.json.',
    'gloss is the short English meaning the analyser shows: Strong\'s meaning, or the Open Scriptures Lexical Index definition where Strong gives only a usage list.',
    'sourceWordId is the Open Scriptures word id.',
  ],
  rows: arcRows,
}) + '\n');

// ---- the Go V0 word charts against the same dictionaries
const chartLinks: Record<string, unknown> = {};
const heChart = path.join(out, 'lexicon', 'he', 'biblical-index.json');
if (fs.existsSync(heChart)) {
  const lemmas = Object.keys((JSON.parse(fs.readFileSync(heChart, 'utf8')) as { lemmas: Record<string, unknown> }).lemmas);
  const missing = lemmas.filter((l) => !heKeys.has(l));
  chartLinks['lexicon/he/biblical-index.json'] = { lemmaIds: lemmas.length, inLexHe: lemmas.length - missing.length, notInLexHe: missing.sort() };
}
const elChart = path.join(out, 'lexicon', 'el', 'koine-index.json');
if (fs.existsSync(elChart)) {
  const lemmas = Object.keys((JSON.parse(fs.readFileSync(elChart, 'utf8')) as { lemmas: Record<string, unknown> }).lemmas);
  const missing = lemmas.filter((l) => !grKeys.has(l));
  chartLinks['lexicon/el/koine-index.json'] = { lemmas: lemmas.length, inLexGr: lemmas.length - missing.length, notInLexGr: missing.sort() };
}
const top = (m: Map<string, number>): Array<[string, number]> => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 60);
fs.writeFileSync(path.join(base, 'links.json'), json({
  schema: 1,
  what: 'How the Scripture texts, the Scripture dictionaries, the Aramaic word list and the Go V0 word charts are joined, measured when this folder was written.',
  keys: {
    hebrewAndAramaic: 'A word of he/<Book>.json carries a lemma chain such as "c/b/3390": prefix letters, then a Strong number, with a letter where Open Scriptures split the entry ("1254 a"). The last part is the key of lex/he-<floor(number / 300)>.json and of conc/he-<same>.json. The language of a word is the first letter of its morphology code: H Hebrew, A Aramaic.',
    greek: 'A word of el/<Book>.json carries its MorphGNT lemma, which is the key of lex/gr-<shard>.json and conc/gr-<shard>.json; lex/gr-manifest.json names the shards (the first letter of the lemma without accents, and the first two for the letters it lists under "split").',
    goV0: 'The Go V0 analysers use the same keys: the lemma ids of lexicon/he/biblical and of the Aramaic analyser are these Strong numbers, and the lemmas of lexicon/el/koine-index.json are these MorphGNT lemmas.',
  },
  hebrewBible: { words: heLink.words, withDictionaryEntry: heLink.withEntry, prefixWithPronounOnly: heLink.prefixOnly, withoutReading: heLink.unread, keyNotInDictionary: heLink.keyNotInDictionary, keysNotInDictionary: top(heLink.missingKeys), dictionaryEntries: heKeys.size },
  aramaicWordsOfTheHebrewBible: { words: arLink.words, withDictionaryEntry: arLink.withEntry, prefixWithPronounOnly: arLink.prefixOnly, keyNotInDictionary: arLink.keyNotInDictionary, keysNotInDictionary: top(arLink.missingKeys) },
  greekNewTestament: { words: elLink.words, lemmas: elLink.lemmas.size, withDictionaryEntry: elLink.withEntry, keyNotInDictionary: elLink.keyNotInDictionary, keysNotInDictionary: top(elLink.missingKeys), dictionaryEntries: grKeys.size },
  aramaicWordList: arcLink,
  goV0WordCharts: chartLinks,
}));

// ---- the statements
const read = <T,>(p: string): T => JSON.parse(fs.readFileSync(path.join(base, p), 'utf8')) as T;
const heSources = read<Record<string, unknown>>('he/SOURCES.json');
const elSources = read<Record<string, unknown>>('el/SOURCES.json');
fs.writeFileSync(path.join(base, 'SOURCES.json'), json({
  copiedFrom: { biblia: { repository: 'Rookie2401/biblia', commit: bibliaCommit, what: 'public/data as built by its scripts (build output, not kept in git): he, gr (here el), lex, conc, ctx; src/data/canon.json' }, goV0: { repository: 'Rookie2401/go-v0', commit: goCommit, what: 'src/adapters/aramaic/seed.ts, written out as arc/words.json' } },
  he: heSources,
  el: elSources,
  lexHebrewAndAramaic: read<Record<string, unknown>>('lex/he-SOURCES.json'),
  lexGreek: read<Record<string, unknown>>('lex/gr-SOURCES.json'),
  ctx: read<Record<string, unknown>>('ctx/SOURCES.json'),
  licencesReadAtTheirSources: '2026-12-02; see RIGHTS.md',
}));

const curated = { he: 0, gr: 0 };
for (const row of read<unknown[][]>('lex/he-index.json')) if (row[5] === 'curated') curated.he += 1;
for (const row of read<unknown[][]>('lex/gr-index.json')) if (row[5] === 'curated') curated.gr += 1;

fs.writeFileSync(path.join(base, 'RIGHTS.md'), `# Scripture parsings and Scripture dictionaries: sources and rights

Each data set here keeps its own licence. The licence statements below were read at their sources on 2026-12-02; the address read
is given with each. The files also carry the statements the Biblia app's build wrote (\`he/SOURCES.json\`, \`el/SOURCES.json\`,
\`lex/he-SOURCES.json\`, \`lex/gr-SOURCES.json\`, \`ctx/SOURCES.json\`); where a statement there differs from the source, the source
is quoted here.

## The Hebrew Bible (\`he/\`), with its Aramaic chapters

- Text: Miqra according to the Masorah (MAM), a digital edition of the Tanakh based on the Aleppo Codex and related manuscripts,
  edited at Hebrew Wikisource (User:Dovi), taken through the Sefaria API on 2026-09-20. Sefaria gives its licence as "CC-BY-SA"
  (https://www.sefaria.org/api/texts/versions/Genesis); the Biblia build records it as CC BY-SA 4.0.
- Readings (lemma, morphology, segmentation): Open Scriptures Hebrew Bible. "Lemma and morphology data are licensed under a
  Creative Commons Attribution 4.0 International license"; "The text of the WLC remains in the Public Domain"
  (https://github.com/openscriptures/morphhb). Attribution asked: "Original work of the Open Scriptures Hebrew Bible available at
  https://github.com/openscriptures/morphhb".
- Changes: the Biblia build put each Open Scriptures reading beside the MAM word it belongs to; ${n(heLink.unread)} of ${n(heLink.words)} words
  have no reading. The files adapt a share-alike text: MAM's licence requires that they be passed on under CC BY-SA 4.0, with the attributions above.

## The Greek New Testament (\`el/\`)

- Text: The Greek New Testament: SBL Edition, ed. Michael W. Holmes. "The SBLGNT is licensed under a Creative Commons Attribution
  4.0 International License." "Copyright 2010 by the Society of Biblical Literature and Logos Bible Software."
  (https://github.com/Faithlife/SBLGNT, README and LICENSE). The MorphGNT README still points to an older licence page for the
  text (sblgnt.com/license), which could not be reached on the day; the statement quoted is the text's own repository's.
- Readings: MorphGNT: SBLGNT Edition. "the morphological parsing and lemmatization is made available under a CC-BY-SA License"
  (CC BY-SA 3.0; https://github.com/morphgnt/sblgnt). Cite: Tauber, J. K., ed. (2017) MorphGNT: SBLGNT Edition. Version 6.12
  [Data set]. https://doi.org/10.5281/zenodo.376200
- Changes: the apparatus marks are removed from the printed tokens; MorphGNT's "word" and "normalized" columns are not kept.
  The files adapt MorphGNT: its licence requires that they be passed on under CC BY-SA, with the attributions above.

## The dictionaries (\`lex/\`)

- Hebrew and Aramaic (\`lex/he-*\`): Brown, Driver and Briggs, A Hebrew and English Lexicon of the Old Testament (Oxford, 1906),
  in the public domain. The full entry text is Sefaria's digital copy, which Sefaria marks "Public Domain" for both its BDB and its
  BDB Aramaic (https://www.sefaria.org/api/texts/versions/BDB, .../BDB_Aramaic; its source is a scan held by the National Library
  of Israel). Sefaria's general terms page could not be read on the day. The outline, the Lexical Index and the transcription of
  Strong's Hebrew Dictionary are Open Scriptures' HebrewLexicon: "These files are released under the Creative Commons Attribution
  4.0 International license. The actual text of Brown, Driver, Briggs and Strong's Hebrew dictionary remain in the public domain."
  Credit: the Open Scriptures Hebrew Bible Project (https://github.com/openscriptures/HebrewLexicon).
- Greek (\`lex/gr-*\`): G. Abbott-Smith, A Manual Greek Lexicon of the New Testament (1922): "The lexicon (abbott-smith.tei.xml),
  including the marked up version in this repository, is in the public domain"
  (https://github.com/translatable-exegetical-tools/Abbott-Smith; the Biblia build's own note calls the transcription CC BY-SA 4.0,
  which that source does not say). Dodson Greek Lexicon: "This lexicon, in all of its forms, is in the public domain", with a CC0
  1.0 licence file (https://github.com/biblicalhumanities/Dodson-Greek-Lexicon). Strong's Greek Dictionary (1890), public domain;
  the JSON file used says "Copyright 2009, Open Scriptures. CC-BY-SA" in its header, and its repository states no licence
  (https://github.com/openscriptures/strongs).
- Septuagint counts (\`lxxN\`, \`lxx\`) are numbers only, counted from the lxx-morph data set (data CC BY 4.0,
  https://github.com/OpenScriptorium/lxx-morph); no Septuagint text is here.
- The project's own work in the dictionaries: the ${n(curated.he)} Hebrew and ${n(curated.gr)} Greek short glosses marked \`gs: "curated"\`,
  the choice of which source supplies a gloss, and the matching of Strong numbers to Greek lemmas. ${OWN_WORK_LICENCE}

## The concordance (\`conc/\`)

Positions only (book, chapter, verse, word), computed by the Biblia build from the two texts above.

## The renderings in context (\`ctx/\`)

The Berean Standard Bible's rendering of each word, from its translation tables. "The Berean Bible and Majority Bible texts are
officially placed into the public domain as of April 30, 2023." (https://berean.bible/licensing.htm); its terms page adds that the
files offered for download, the translation tables among them, are dedicated to the public domain (https://berean.bible/terms.htm).
Credit, appreciated and not required: "The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with Bible Hub,
Discovery Bible, OpenBible.com, and the Berean Bible Translation Committee."

## The Aramaic word list (\`arc/words.json\`)

The A-coded words of the Open Scriptures Hebrew Bible (Westminster Leningrad Codex text, public domain; lemma and morphology CC BY
4.0, as above) with meanings from Open Scriptures' HebrewLexicon (Strong's text public domain; transcription and Lexical Index CC
BY 4.0). Selected and joined by the Go V0 project (src/adapters/aramaic, commit ${goCommit.slice(0, 12)}); the word places in \`he/\` were added
by scripts/store-scripture.mts. The selection does not establish independently reviewed grammatical accuracy.

## Not reviewed

Nothing here was reviewed by a scholar for this copy. The sources' own readings are kept as they are, including the ones the Go V0
Aramaic analyser flags as questioned.
`);

const counts = readCounts(base);
const files = listFiles(base);
fs.writeFileSync(path.join(base, 'catalogue.json'), json({
  schema: 1,
  name: 'GoLearn Language Store: Scripture parsings and Scripture dictionaries',
  note: 'The Hebrew Bible (with its Aramaic chapters) and the Greek New Testament word by word with the sources\' own readings, the dictionaries those readings point to, a concordance, the Berean renderings in context, and the Aramaic words as the Go V0 analyser holds them. Laid out as the Biblia reader addresses its data.',
  licence: { ownWork: OWN_WORK_LICENCE, others: 'Each data set keeps its own licence: RIGHTS.md.' },
  card: { layoutLine: CARD_LINE, licenceParagraph: CARD_PARAGRAPH },
  copiedFrom: { biblia: bibliaCommit, goV0: goCommit },
  counts,
  folders: copied,
  dictionaries: { hebrewAndAramaicEntries: heKeys.size, greekEntries: grKeys.size },
  aramaicWordList: { words: arcLink.words, verses: arcLink.verses, placedInHe: arcLink.placed },
}));

const readme = `# Scripture: the parsings and the dictionaries

The Hebrew Bible, with its Aramaic chapters, and the Greek New Testament, word by word, each word with the reading its source
gives it; the dictionaries those readings point to; and the Aramaic words as the Go V0 Biblical Aramaic analyser holds them, each
tied to its place in the Hebrew Bible files. The folder is laid out as the Biblia reader addresses its data (\`data/he/<Book>.json\`,
\`data/el/<Book>.json\`, \`data/canon.json\`), so a reader can be pointed at
\`https://huggingface.co/datasets/<owner>/<repository>/resolve/<revision>/scripture/\` in place of its own \`data/\` folder. Everything
except \`arc/\`, \`links.json\` and the statements is copied unchanged from the Biblia app's build.

| Folder | Files | What |
| --- | ---: | --- |
| \`he/\` | ${copied.he} | the Hebrew Bible: ${n(counts.he.books)} books, ${n(counts.he.verses)} verses, ${n(counts.he.words)} words, ${n(counts.he.aramaic)} of them Aramaic |
| \`el/\` | ${copied.el} | the Greek New Testament: ${n(counts.el.books)} books, ${n(counts.el.verses)} verses, ${n(counts.el.words)} words |
| \`lex/\` | ${copied.lex} | the dictionaries: ${n(heKeys.size)} Hebrew and Aramaic entries (\`he-*\`), ${n(grKeys.size)} Greek entries (\`gr-*\`) |
| \`conc/\` | ${copied.conc} | where each lemma occurs |
| \`ctx/\` | ${copied.ctx} | the Berean Standard Bible's rendering of each word in its place |
| \`arc/words.json\` | 1 | the ${n(arcLink.words)} Aramaic words in verse order, ${n(arcLink.placed)} with their place in \`he/\` |
| \`canon.json\`, \`links.json\`, \`SOURCES.json\`, \`RIGHTS.md\`, \`catalogue.json\`, \`checksums.sha256\` | | the books; how the parts are joined, measured; sources; rights; counts; the SHA-256 of every file |

## A verse of \`he/<Book>.json\`

\`\`\`
{ "book": "Dan", "chapters": [ { "n": 3, "verses": [ { "n": 1,
    "t": "נְבוּכַדְנֶצַּ֣ר מַלְכָּ֗א עֲבַד֙ …",                       the verse as the Miqra according to the Masorah prints it
    "w": [ ["5020","ANp"], ["4430","ANcmsd/Td","מלכ/א"], ["5648","AVqp3ms"], … ] } ] } ] }
\`\`\`

- \`w\` has one entry for each word of \`t\` (split at spaces and at maqaf), in order: \`[lemma chain, morphology code]\` or
  \`[lemma chain, morphology code, segmentation]\`, or \`null\` where the build found no reading (${n(heLink.unread)} words).
- The lemma chain is prefix letters, then a Strong number, with a letter where Open Scriptures split the entry: \`"c/b/3390"\`,
  \`"1254 a"\`. The last part is the dictionary key: the entry is in \`lex/he-<floor(number / 300)>.json\` under that key, and its
  places are in \`conc/he-<same>.json\`.
- **The language of a word is the first letter of its morphology code: \`H\` Hebrew, \`A\` Aramaic.** The Aramaic chapters are
  Daniel 2:4b to 7:28, Ezra 4:8 to 6:18 and 7:12 to 26, Jeremiah 10:11, and two words of Genesis 31:47. Aramaic words point to the
  Aramaic entries of the same dictionary (4430 "king", beside Hebrew 4428).
- A word that is only a prefix with a pronoun (\`"l"\`, \`"b"\`) has no dictionary entry (${n(heLink.prefixOnly)} words).
- Other fields of a verse: \`kq\` (written and read forms), \`pe\` and \`s\` (paragraph marks), \`nun\`, \`note\`, \`absent\`.

## A verse of \`el/<Book>.json\`

\`\`\`
{ "n": 1, "w": [ ["Ἐν","ἐν","P-"], ["ἀρχῇ","ἀρχή","N-","----DSF-"], ["ἦν","εἰμί","V-","3IAI-S--"], … ] }
\`\`\`

Each word is \`[printed token, lemma, part of speech, parsing]\` (MorphGNT's codes; the parsing is left out where it is empty).
The lemma is the dictionary key: \`lex/gr-manifest.json\` names the shard files (the first letter of the lemma without its accents,
and the first two letters for the letters it lists under \`split\`). The lexicon, concordance and \`ctx\` files keep the names the
Biblia build gave them (\`gr-…\`, \`ctx/gr/\`); only the text folder is named \`el\`, as the reader and the rest of the Store name Greek.

## \`arc/words.json\`: the Aramaic words

\`{ fields: [...], rows: [[...], ...] }\`, one row per word in verse order: reference, book, chapter, verse, word index in
\`he/<book>.json\`, the word, its headword, its lemma chain, its dictionary key, its morphology code, its segmentation, a short
meaning, and the Open Scriptures word id. This is what the Go V0 Aramaic analyser reads. ${n(arcLink.placed)} of its ${n(arcLink.words)} words are tied
to a word of \`he/\`; any other is named in \`links.json\`. ${n(arcLink.placedWhereHeHasNoReading)} of them stand where \`he/\` has no reading for the word
(\`null\`), so the row here supplies the reading that file lacks.

## How the parts are joined (\`links.json\`)

- Hebrew Bible: ${n(heLink.withEntry)} of ${n(heLink.words)} words have a dictionary entry; ${n(heLink.prefixOnly)} are a prefix with a pronoun, ${n(heLink.unread)} have no reading, ${n(heLink.keyNotInDictionary)} carry a key the dictionary lacks.
- Its Aramaic words: ${n(arLink.withEntry)} of ${n(arLink.words)} have a dictionary entry; ${n(arLink.prefixOnly)} are a prefix with a pronoun, ${n(arLink.keyNotInDictionary)} carry a key the dictionary lacks.
- Greek New Testament: ${n(elLink.withEntry)} of ${n(elLink.words)} words have a dictionary entry.
- The Go V0 word charts (\`lexicon/he/biblical\`, \`lexicon/el/koine-index.json\`) use the same keys; \`links.json\` gives the counts.

## Rights

\`RIGHTS.md\`. Each data set keeps its own licence (public domain, CC BY 4.0, CC BY-SA); the project's own short glosses carry none.
`;
fs.writeFileSync(path.join(base, 'README.md'), readme);

const all = listFiles(base).filter((f) => f !== 'checksums.sha256');
fs.writeFileSync(path.join(base, 'checksums.sha256'), all.map((f) => `${sha256(fs.readFileSync(path.join(base, f)))}  scripture/${f}`).join('\n') + '\n');

// the Store's own card: one line in its layout block and one paragraph on the licences, each added once
const cardPath = path.join(out, 'README.md');
if (fs.existsSync(cardPath)) {
  const card = fs.readFileSync(cardPath, 'utf8');
  let next = card;
  const anchor = /^sources\/<lang>\/ .*$/m;
  if (!next.includes('scripture/  ') && anchor.test(next)) next = next.replace(anchor, (m) => `${m}\n${CARD_LINE}`);
  const written = new RegExp(`^${CARD_MARK.replace(/[/.]/g, '\\$&')}.*$`, 'm');
  const section = /(## Sources and licences\n[\s\S]*?)(\n## )/;
  if (written.test(next)) next = next.replace(written, () => CARD_PARAGRAPH);
  else if (section.test(next)) next = next.replace(section, (_m, body: string, following: string) => `${body.replace(/\n+$/, '')}\n\n${CARD_PARAGRAPH}\n${following}`);
  if (next !== card) fs.writeFileSync(cardPath, next);
}
console.log(`scripture: ${files.length + 1} files written; Aramaic word list ${arcLink.placed} of ${arcLink.words} placed in he/, ${arcLink.aramaicWordsOfHeWithoutSeedWord} Aramaic words of he/ without a word of the list`);
verify();
