/**
 * Measures Biblia's Augustine edition against the real corpus (docs/ecosystem/BIBLIA-AUGUSTINUS.md, "Measured"):
 *
 *   npm run biblia:measure-augustinus            (the corpus from BIBLIA_AUGUSTINUS_CORPUS, default ../augustinus/corpus)
 *   … -- --json <file>                           also writes the figures as JSON
 *
 *   a. analyser coverage: of the word tokens of each work, the share the Latin analyser gives a creditable reading, by the very rule the
 *      GoLearn page scanner uses (`wordsOfText`: a lemma in the word list at or above the parser's confidence floor), read sentence by
 *      sentence as the reader reads them, with the full word list loaded; the commonest tokens WITHOUT a reading; and what the print's
 *      spelling (consonantal u, unassimilated prefixes) does to the unit ids;
 *   b. sentence division: the units per work, how long they are, the longest with their references; every section's sentences are joined
 *      back and compared with the corpus on the way (the build's own check: this script stops if one differs). For comparison only, the
 *      same figures when a full stop before a lower-case word also ends a sentence (the Confessiones print their sentences in lower case).
 *
 * Reads only; writes nothing but the optional JSON. No corpus text is printed beyond single word forms and references.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { laAdapter, loadLatinLexicon } from '../src/adapters/la';
import { latinLookupKeys, latinNormalize } from '../src/dict/latin-normalize';
import { wordsOfText } from '../packages/golearn-extension/src/active/scan';
import { AUGUSTINUS_EDITION } from '../packages/biblia/src/edition';
import { sectionUnits, withoutMarks, type CorpusBook, type Segmenter } from '../packages/biblia/src/author';
import { SEGMENTERS, corpusDir, loadAuthorText, readAuthorCorpus } from '../packages/biblia/author-files';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const author = AUGUSTINUS_EDITION.author!;
const dir = corpusDir(author, repoRoot);
const jsonAt = process.argv.indexOf('--json');
const jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : undefined;

const pct = (a: number, b: number): string => (b ? `${((a / b) * 100).toFixed(2)} %` : 'n/a');
const marks = author.supplementMarks!;
const clean = (t: string): string => (t.includes(marks[0]) || t.includes(marks[1]) ? withoutMarks(t, marks).clean : t);

console.log(`Corpus: ${dir}`);
// the build's own conversion: throws if any section's sentences do not join back into its text
const text = loadAuthorText(author, dir);
const input = readAuthorCorpus(author, dir);
console.log(`Converted: ${text.books.length} books; every section's sentences join back into the corpus text (the build's check passed).`);
for (const w of text.perWork) console.log(`  ${w.id}: ${w.books} books, ${w.chapters} corpus chapters (prefaces included), ${w.sections} sections, ${w.units} units`);

// ── b. sentence division ──
interface UnitLen { ref: string; words: number }
const wordCount = (t: string): number => laAdapter.tokenize(clean(t)).filter((x) => x.isWord).length;
function lengths(segment: Segmenter): Map<string, UnitLen[]> {
  const out = new Map<string, UnitLen[]>();
  for (const work of author.works) {
    const list: UnitLen[] = [];
    for (const book of input.get(work.id)!.books as CorpusBook[]) for (const c of book.chapters) for (const s of c.sections) {
      sectionUnits(s.text, segment, s.ref).forEach((u, i) => list.push({ ref: `${work.title} ${s.ref} (sentence ${i + 1} of the section)`, words: wordCount(u.t) }));
    }
    out.set(work.id, list);
  }
  return out;
}
const quantile = (sorted: number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
function describe(label: string, all: Map<string, UnitLen[]>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  console.log(`\n${label}`);
  for (const work of author.works) {
    const list = all.get(work.id)!;
    const sorted = list.map((u) => u.words).sort((a, b) => a - b);
    const total = sorted.reduce((a, b) => a + b, 0);
    const longest = [...list].sort((a, b) => b.words - a.words).slice(0, 5);
    const over = (n: number): number => sorted.filter((w) => w > n).length;
    console.log(`  ${work.title}: ${list.length} units, ${total} words; mean ${(total / list.length).toFixed(1)}, median ${quantile(sorted, 0.5)}, 90th percentile ${quantile(sorted, 0.9)}, longest ${sorted[sorted.length - 1]} words; over 60 words: ${over(60)}, over 100: ${over(100)}, over 200: ${over(200)}; units with no word: ${sorted.filter((w) => w === 0).length}`);
    for (const u of longest) console.log(`      ${u.words} words — ${u.ref}`);
    out[work.id] = { units: list.length, words: total, mean: total / list.length, median: quantile(sorted, 0.5), p90: quantile(sorted, 0.9), longest: sorted[sorted.length - 1], over60: over(60), over100: over(100), over200: over(200), fiveLongest: longest };
  }
  return out;
}
const own = describe('b. Sentence division by the Latin analyser’s own segmenter (what the edition ships):', lengths(SEGMENTERS.la));
/** For comparison only: the analyser's sentences, each cut again at a full stop that is followed by a space and a lower-case letter. */
const lowerCaseToo: Segmenter = (t) => SEGMENTERS.la(t).flatMap((s) => {
  const out: Array<{ start: number; end: number }> = [];
  let from = s.start;
  const re = /\.(?= \p{Ll})/gu;
  re.lastIndex = s.start;
  for (let m = re.exec(t); m && m.index < s.end; m = re.exec(t)) {
    // not after an abbreviation or a single letter, as the analyser's own rule has it
    const before = /([\p{L}\p{N}]+)$/u.exec(t.slice(from, m.index))?.[1] ?? '';
    if (before.length <= 1) continue;
    out.push({ start: from, end: m.index + 1 });
    from = m.index + 2;
  }
  out.push({ start: from, end: s.end });
  return out;
});
const alt = describe('   For comparison (NOT shipped): a full stop before a lower-case word also ends a sentence:', lengths(lowerCaseToo));

// ── a. analyser coverage ──
await loadLatinLexicon();
interface Cover { tokens: number; known: number; unknown: Map<string, number>; vSpelling: number; vSpellingKnown: number; unassimilated: number }
const UNASSIMILATED = /^(adf|adl|adp|adc|adt|adg|adn|adr|ads|adq|conr|conl|conm|conp|conb|inl|inr|inm|inp|inb|subm|subp|subc|subf|subg|subr|obc|obp|obf|exf)/;
function cover(units: string[]): Cover {
  const c: Cover = { tokens: 0, known: 0, unknown: new Map(), vSpelling: 0, vSpellingKnown: 0, unassimilated: 0 };
  for (const u of units) {
    for (const w of wordsOfText(clean(u), laAdapter, 'la')) {
      c.tokens++;
      const key = latinNormalize(w.surface);
      // an edition that tells u from v would print another form here (the dictionary build's own rule for a consonantal u), so the FORM id differs from that spelling's
      // (latinLookupKeys gives the form itself, then j as i, then a consonantal u as v: a key beyond the first two means a v would be printed)
      const plain = key.replace(/j/g, 'i');
      const differs = !key.includes('v') && latinLookupKeys(w.surface).some((k) => k !== key && k !== plain);
      if (differs) c.vSpelling++;
      if (w.known) {
        c.known++;
        if (differs) c.vSpellingKnown++;
        const lemma = w.ids[1]?.split(':')[2] ?? '';
        if (UNASSIMILATED.test(lemma)) c.unassimilated++;
      } else c.unknown.set(key, (c.unknown.get(key) ?? 0) + 1);
    }
  }
  return c;
}
const byWork = new Map<string, { text: Cover; headings: Cover }>();
const started = Date.now();
for (const work of author.works) {
  const ids = new Set(text.canon.filter((r) => r.section.startsWith(work.prefix.toLowerCase())).map((r) => r.id));
  const units: string[] = [];
  const headings: string[] = [];
  for (const b of text.books) if (ids.has(b.book)) for (const ch of b.chapters) for (const v of ch.verses) { units.push(v.t); if (v.d) headings.push(v.d); }
  byWork.set(work.id, { text: cover(units), headings: cover(headings) });
}
console.log(`\na. Analyser coverage (wordsOfText, full word list loaded; ${((Date.now() - started) / 1000).toFixed(0)} s):`);
const total: Cover = { tokens: 0, known: 0, unknown: new Map(), vSpelling: 0, vSpellingKnown: 0, unassimilated: 0 };
const json: Record<string, unknown> = { corpus: dir, sentences: own, sentencesLowerCaseToo: alt, coverage: {} };
for (const work of author.works) {
  const { text: t, headings: hd } = byWork.get(work.id)!;
  console.log(`  ${work.title}: ${t.known} of ${t.tokens} word tokens have a creditable reading = ${pct(t.known, t.tokens)} (without: ${t.tokens - t.known}, ${t.unknown.size} different forms)`);
  if (hd.tokens) console.log(`      its chapter headings: ${hd.known} of ${hd.tokens} = ${pct(hd.known, hd.tokens)}`);
  console.log(`      tokens a u/v-distinguishing edition would spell otherwise (so the form id differs): ${t.vSpelling} = ${pct(t.vSpelling, t.tokens)}; of those with a creditable lemma (the lemma id is shared): ${t.vSpellingKnown} = ${pct(t.vSpellingKnown, t.vSpelling)}`);
  console.log(`      tokens whose lemma is filed under an unassimilated prefix (adq-, inp-, conl- …): ${t.unassimilated} = ${pct(t.unassimilated, t.tokens)}`);
  (json.coverage as Record<string, unknown>)[work.id] = { tokens: t.tokens, known: t.known, headingTokens: hd.tokens, headingKnown: hd.known, vSpelling: t.vSpelling, vSpellingKnown: t.vSpellingKnown, unassimilatedLemma: t.unassimilated, unknownForms: t.unknown.size };
  for (const part of [t, hd]) {
    total.tokens += part.tokens; total.known += part.known; total.vSpelling += part.vSpelling; total.vSpellingKnown += part.vSpellingKnown; total.unassimilated += part.unassimilated;
    for (const [k, n] of part.unknown) total.unknown.set(k, (total.unknown.get(k) ?? 0) + n);
  }
}
console.log(`  Both works, headings included: ${total.known} of ${total.tokens} = ${pct(total.known, total.tokens)}`);
const top = [...total.unknown.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40);
console.log(`  The 40 commonest tokens without a reading (of ${total.unknown.size} different forms, ${total.tokens - total.known} tokens):`);
console.log(`      ${top.map(([k, n]) => `${k} ${n}`).join(', ')}`);
json.total = { tokens: total.tokens, known: total.known, unknownForms: total.unknown.size, top40Unknown: top };

// the words the brief names, as the page scanner names them
console.log('\n   Named cases (form id; creditable lemma id):');
const cases = ['uult', 'vult', 'ualde', 'valde', 'ciuitate', 'civitate', 'Visitabo', 'uisitabo', 'inpedimento', 'impedimento', 'adquiescere', 'acquiescere', '⟨ill⟩e', 'ille', '⟨V⟩isitabo'];
const named: Record<string, unknown> = {};
for (const c of cases) {
  const marked = withoutMarks(c, marks).clean;
  const raw = wordsOfText(c, laAdapter, 'la').map((w) => w.ids.join(' + ')).join('  |  ');
  const read = wordsOfText(marked, laAdapter, 'la').map((w) => w.ids.join(' + ')).join('  |  ');
  console.log(`      ${c.padEnd(13)} ${marked === c ? read : `as the reader reads it (${marked}): ${read}      [cut at the marks it would be: ${raw}]`}`);
  named[c] = { read, ...(marked === c ? {} : { cutAtMarks: raw }) };
}
json.named = named;
if (jsonOut) { fs.writeFileSync(jsonOut, JSON.stringify(json, null, 2) + '\n'); console.log(`\nWritten: ${jsonOut}`); }
