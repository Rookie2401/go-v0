/// <reference types="node" />
/**
 * TRIAL (the owner, 2026-12-01: "Run the one-day trial on Russian"). Not part of the product; writes only where --out says.
 *
 *   npx vite-node --config scripts/vite.config.ts scripts/trial/chart-general.mts -- --in <kaikki dump .jsonl.gz> --priors <UD train .conllu>
 *        --out <folder> [--date YYYY-MM-DD] [--no-page-tables]
 *
 * A GENERAL chart builder: it reads a kaikki.org (Wiktionary) extract and writes a form chart using only rules that hold for the
 * extract's structure in any language, in the shard format the Russian analyser already reads (so the same analyser can be measured on
 * it). Nothing Russian is decided here beyond what is declared in LANGUAGE below, which is data: how a form becomes a key, which
 * letters name a shard, which letter a text may leave out (ё as е), and the table of parts of speech.
 *
 * The rules (docs/ecosystem/LANGUAGE-STORE.md, Phase 2, "the general builder"):
 *   1. An entry with at least one sense that is not "form of" / "alternative of" something is a LEMMA entry. Its headword is its
 *      canonical form as the source writes it; its id is "<key>|<POS>" (|2, |3 for further entries of the same word and part of speech).
 *   2. Every row of the lemma entry's own inflection tables (a form with a `source`) is a reading of that form, with the source's tags,
 *      sorted. Head-line forms (no `source`: derivations and inflections mixed) are not used.
 *   3. A lemma with no row under its own key is read through its headword.
 *   4. A "form of" / "alternative of" sense makes its page a reading of the target lemma (same key, same part of speech), with the
 *      sense's tags, unless the lemma's own table already reads that form.
 *   5. A form page with its own inflection table and ONE target and tag bundle (a declined participle) gives its table's rows to the
 *      target, each with the page's tags added. (--no-page-tables leaves rule 5 out.)
 *   6. Lexeme features come from the canonical row's tags through one table of Wiktionary labels (masculine → Gender=Masc …).
 *   7. Dropped: "-" cells, forms with a space, with brackets, or with no letter of the script; exact duplicates; empty tag bundles.
 * ROUND 2 (--round2), four more rules, each written after reading round 1's commonest differences and each still stated without a
 * Russian word in it:
 *   8. The page's title is the lemma. The canonical form gives the stress only when it spells the title ("с(о)", "а!" do not).
 *   9. A lemma's headword may be several words (an abbreviation's expansion); a table cell may not.
 *  10. A conjunction the treebank's train split tags as subordinating at least three times, and more often than as coordinating, is a
 *      subordinating conjunction.
 *  11. For the parts of speech declared closed (LANGUAGE.arbitrated), a table row is kept only when no "form of" page of that form
 *      points elsewhere: several entries print one shared table, and the form's own page says whose form it is.
 * Everything the Russian builder does beyond this (scripts/ru-build-index.mts: pre-reform spelling, the pronoun matrix, tables filed
 * under the wrong entry, dated rows, gender collapse, error cells, gender and animacy read from the head line, SCONJ, two-hop pages,
 * head-line comparatives, aspect partners) is NOT done, on purpose: the difference is what the trial measures.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { CYRILLIC_LETTER, packStress, ruKey, ruShardLetters, stressPositions, yoFold, type PackedStress } from '../../src/adapters/russian/text';
import type { RuFormRow, RuLemmaRow, RussianFormIndex } from '../../src/adapters/russian/index-store';

// ───────────── the declared, per-language part (data, not logic) ─────────────
const LANGUAGE = {
  id: 'general-ru-tables',
  key: ruKey,                       // a written form → its key (lower case, stress marks off)
  letters: ruShardLetters,          // the letters that name a shard
  fold: yoFold,                     // what a text may leave out (ё printed as е)
  folded: (k: string): boolean => k.includes('ё'),
  script: CYRILLIC_LETTER,
  pos: { noun: 'NOUN', name: 'PROPN', verb: 'VERB', adj: 'ADJ', adv: 'ADV', pron: 'PRON', det: 'DET', prep: 'ADP', postp: 'ADP', conj: 'CONJ', particle: 'PART', num: 'NUM', intj: 'INTJ' } as Record<string, string>,
  priorPos: { CCONJ: 'CONJ' } as Record<string, string>,
  /** Rule 11: parts of speech whose entries share one printed table. */
  arbitrated: new Set(['PRON']),
};
/** Wiktionary's own labels for a lexeme → a feature. The same labels in every language's extract. */
const LEX: Record<string, [string, string]> = {
  masculine: ['Gender', 'Masc'], feminine: ['Gender', 'Fem'], neuter: ['Gender', 'Neut'],
  animate: ['Animacy', 'Anim'], inanimate: ['Animacy', 'Inan'],
  imperfective: ['Aspect', 'Imp'], perfective: ['Aspect', 'Perf'],
};
const NOT_A_CELL = new Set(['canonical', 'romanization', 'table-tags', 'inflection-template', 'class']);
const STRUCTURAL = new Set(['form-of', 'alt-of']);

const args = process.argv.slice(2).filter((a) => a !== '--');
const opt: Record<string, string> = {};
const flags = new Set<string>();
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--no-page-tables') { flags.add('no-page-tables'); continue; }
  if (args[i] === '--round2') { flags.add('round2'); continue; }
  opt[args[i].slice(2)] = args[i + 1]; i++;
}
if (!opt.in || !opt.priors || !opt.out) { console.error('needs --in, --priors, --out'); process.exit(1); }
const TODAY = opt.date ?? '2026-12-01';
const PAGE_TABLES = !flags.has('no-page-tables');
const ROUND2 = flags.has('round2');
const started = Date.now();

interface Form { form?: unknown; tags?: unknown; source?: unknown }
interface Sense { glosses?: unknown; tags?: unknown; form_of?: unknown; alt_of?: unknown }
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);
const targetsOf = (x: unknown): string[] => (Array.isArray(x) ? x.map((t) => (t && typeof t === 'object' ? (t as { word?: unknown }).word : undefined)).filter((w): w is string => typeof w === 'string' && !!w) : []);

// ───────────── priors: how often a lemma with a part of speech occurs in the treebank's train split ─────────────
const priorCount = new Map<string, number>();
for (const line of fs.readFileSync(opt.priors, 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const c = line.split('\t');
  if (c.length < 5 || !/^\d+$/.test(c[0])) continue;
  const pos = LANGUAGE.priorPos[c[3]] ?? c[3];
  const k = `${LANGUAGE.fold(LANGUAGE.key(c[2]))}|${pos}`;
  priorCount.set(k, (priorCount.get(k) ?? 0) + 1);
}

// ───────────── the build ─────────────
const stats: Record<string, number> = { lines: 0, entries: 0, lemmaEntries: 0, formPages: 0, rowsTable: 0, rowsHeadword: 0, rowsPage: 0, rowsPageTable: 0, pagesWithTableSkipped: 0, dash: 0, noScript: 0, space: 0, bracket: 0, duplicate: 0, emptyCode: 0, unresolved: 0, pageBlockedByTable: 0, otherKind: 0 };
const codes: string[] = [];
const codeOf = new Map<string, number>();
const intern = (tags: string[]): number => { const c = [...new Set(tags)].sort().join('|'); let i = codeOf.get(c); if (i === undefined) { i = codes.length; codes.push(c); codeOf.set(c, i); } return i; };
const lemmaIds: string[] = [];
const lemmaRows: RuLemmaRow[] = [];
const idsByKeyPos = new Map<string, number[]>();
const forms = new Map<string, RuFormRow[]>();
/** key → the lemmas that have a row of their OWN table under it (rule 4). */
const tableKeys = new Map<string, Set<number>>();

interface Cell { key: string; tags: string[]; stress: PackedStress }
function cellOf(form: string, tags: string[]): Cell | undefined {
  if (form === '-') { stats.dash++; return undefined; }
  const f = form.normalize('NFC');
  if (!LANGUAGE.script.test(f)) { stats.noScript++; return undefined; }
  if (/\s/.test(f)) { stats.space++; return undefined; }
  const key = LANGUAGE.key(f);
  if (/[()[\]]/.test(key)) { stats.bracket++; return undefined; }
  return { key, tags, stress: packStress(stressPositions(f)) };
}
function addRow(c: Cell, lemma: number): boolean {
  const tags = c.tags.filter((t) => !STRUCTURAL.has(t));
  if (!tags.length) { stats.emptyCode++; return false; }
  const code = intern(tags);
  let rows = forms.get(c.key);
  if (!rows) { rows = []; forms.set(c.key, rows); }
  for (const r of rows) if (r[0] === lemma && r[1] === code && r[2] === c.stress) { stats.duplicate++; return false; }
  rows.push(c.stress === undefined ? [lemma, code] : [lemma, code, c.stress]);
  return true;
}

interface Page { pos: string; head: string; senses: Array<{ targets: string[]; tags: string[] }>; table: Cell[] }
const pages: Page[] = [];
const deferred: Array<{ lemma: number; key: string; head: string; headTags: string[]; table: Cell[] }> = [];
/** Rule 3: a lemma with no row under its own key is read through its headword. */
function addHeadword(lemma: number, key: string, head: string, headTags: string[]): void {
  if ((forms.get(key) ?? []).some((r) => r[0] === lemma)) return;
  const c = cellOf(head, headTags.length ? headTags : ['canonical']);
  if (c && addRow(c, lemma)) { stats.rowsHeadword++; (tableKeys.get(c.key) ?? tableKeys.set(c.key, new Set()).get(c.key)!).add(lemma); }
}

const rl = readline.createInterface({ input: fs.createReadStream(opt.in).pipe(zlib.createGunzip()), crlfDelay: Infinity });
for await (const line of rl) {
  if (!line) continue;
  stats.lines++;
  let e: { word?: unknown; pos?: unknown; forms?: unknown; senses?: unknown };
  try { e = JSON.parse(line); } catch { continue; }
  let pos = typeof e.pos === 'string' ? LANGUAGE.pos[e.pos] : undefined;
  if (!pos || typeof e.word !== 'string') { stats.otherKind++; continue; }
  if (ROUND2 && pos === 'CONJ') { // rule 10
    const k = LANGUAGE.fold(LANGUAGE.key(e.word.normalize('NFC')));
    const sc = priorCount.get(`${k}|SCONJ`) ?? 0;
    if (sc >= 3 && sc > (priorCount.get(`${k}|CONJ`) ?? 0)) { pos = 'SCONJ'; stats.sconj = (stats.sconj ?? 0) + 1; }
  }
  stats.entries++;
  const fs_ = (Array.isArray(e.forms) ? e.forms : []) as Form[];
  const senses = (Array.isArray(e.senses) ? e.senses : []) as Sense[];
  const canon = fs_.find((f) => strs(f.tags).includes('canonical') && typeof f.form === 'string');
  const title = e.word.normalize('NFC');
  const canonForm = typeof canon?.form === 'string' ? canon.form.normalize('NFC') : undefined;
  // rule 8 (round 2): the canonical form is the headword only when it spells the page's title
  const head = ROUND2 ? (canonForm && LANGUAGE.key(canonForm) === LANGUAGE.key(title) ? canonForm : title) : (canonForm ?? title);
  const table: Cell[] = [];
  for (const f of fs_) {
    if (f.source === undefined || typeof f.form !== 'string') continue;
    const tags = strs(f.tags);
    if (tags.some((t) => NOT_A_CELL.has(t))) continue;
    const c = cellOf(f.form, tags);
    if (c) table.push(c);
  }
  const pointing = senses.map((s) => ({ targets: [...targetsOf(s.form_of), ...targetsOf(s.alt_of)], tags: strs(s.tags).filter((t) => !STRUCTURAL.has(t)) })).filter((s) => s.targets.length);
  const isLemma = senses.some((s) => !targetsOf(s.form_of).length && !targetsOf(s.alt_of).length);
  if (pointing.length) pages.push({ pos, head, senses: pointing, table: isLemma ? [] : table });
  if (!isLemma) { stats.formPages++; continue; }

  // rules 1, 2, 3, 6
  if (!LANGUAGE.script.test(head) || (!ROUND2 && /\s/.test(head))) { stats.noScript++; continue; } // rule 9
  const key = LANGUAGE.key(head);
  stats.lemmaEntries++;
  const base = `${key}|${pos}`;
  const same = idsByKeyPos.get(base) ?? [];
  const id = same.length ? `${base}|${same.length + 1}` : base;
  const lemma = lemmaIds.length;
  lemmaIds.push(id);
  same.push(lemma);
  idsByKeyPos.set(base, same);
  const lex: Record<string, string> = {};
  for (const t of strs(canon?.tags)) { const m = LEX[t]; if (m) lex[m[0]] = lex[m[0]] && lex[m[0]] !== m[1] ? [...new Set([...lex[m[0]].split(','), m[1]])].sort().join(',') : m[1]; }
  const gloss0 = strs(senses[0]?.glosses)[0] ?? '';
  const gloss = gloss0.length > 60 ? `${gloss0.slice(0, 57)}…` : gloss0;
  lemmaRows.push([head, gloss, pos, Object.keys(lex).sort().map((k) => `${k}=${lex[k]}`).join('|'), priorCount.get(`${LANGUAGE.fold(key)}|${pos}`) ?? 0]);
  const headTags = strs(canon?.tags).filter((t) => t !== 'canonical');
  if (ROUND2 && LANGUAGE.arbitrated.has(pos)) { deferred.push({ lemma, key, head, headTags, table }); continue; } // rule 11: decided once the pages are known
  for (const c of table) if (addRow(c, lemma)) { stats.rowsTable++; (tableKeys.get(c.key) ?? tableKeys.set(c.key, new Set()).get(c.key)!).add(lemma); }
  addHeadword(lemma, key, head, headTags);
}

// rule 11: what the form pages of an arbitrated part of speech say each form belongs to
if (deferred.length) {
  const pageSays = new Map<string, Set<number>>();
  for (const p of pages) {
    if (!LANGUAGE.arbitrated.has(p.pos)) continue;
    const own = cellOf(p.head, []);
    if (!own) continue;
    for (const s of p.senses) for (const t of s.targets) for (const l of idsByKeyPos.get(`${LANGUAGE.key(t.normalize('NFC'))}|${p.pos}`) ?? []) (pageSays.get(own.key) ?? pageSays.set(own.key, new Set()).get(own.key)!).add(l);
  }
  for (const d of deferred) {
    for (const c of d.table) {
      const says = pageSays.get(c.key);
      if (c.key !== d.key && says && !says.has(d.lemma)) { stats.arbitratedOut = (stats.arbitratedOut ?? 0) + 1; continue; }
      // a form that is another entry's own headword is that entry's, not this one's
      if (c.key !== d.key && deferred.some((o) => o !== d && o.key === c.key)) { stats.arbitratedOut = (stats.arbitratedOut ?? 0) + 1; continue; }
      if (addRow(c, d.lemma)) { stats.rowsTable++; (tableKeys.get(c.key) ?? tableKeys.set(c.key, new Set()).get(c.key)!).add(d.lemma); }
    }
    addHeadword(d.lemma, d.key, d.head, d.headTags);
  }
}

// rules 4 and 5: the pages, once every lemma is known
for (const p of pages) {
  const own = cellOf(p.head, []);
  if (!own) continue;
  const resolved: Array<{ lemma: number; tags: string[] }> = [];
  for (const s of p.senses) for (const t of s.targets) {
    const ids = idsByKeyPos.get(`${LANGUAGE.key(t.normalize('NFC'))}|${p.pos}`);
    if (!ids) { stats.unresolved++; continue; }
    for (const l of ids) resolved.push({ lemma: l, tags: s.tags });
  }
  for (const r of resolved) {
    if (tableKeys.get(own.key)?.has(r.lemma)) { stats.pageBlockedByTable++; continue; }
    if (addRow({ ...own, tags: r.tags }, r.lemma)) stats.rowsPage++;
  }
  if (p.table.length && PAGE_TABLES) {
    const bundles = new Set(resolved.map((r) => `${r.lemma}#${[...r.tags].sort().join('|')}`));
    if (bundles.size !== 1) { stats.pagesWithTableSkipped++; continue; }
    const r = resolved[0];
    for (const c of p.table) if (addRow({ ...c, tags: [...c.tags, ...r.tags] }, r.lemma)) stats.rowsPageTable++;
  }
}

// ───────────── shards: one per first letter (the loader takes the longest listed prefix; '_' for a key with no letter) ─────────────
const keys = [...forms.keys()].sort();
const byPrefix = new Map<string, string[]>();
for (const k of keys) { const p = LANGUAGE.letters(k).slice(0, 1) || '_'; (byPrefix.get(p) ?? byPrefix.set(p, []).get(p)!).push(k); }
const SOURCE: RussianFormIndex['source'] = {
  label: 'TRIAL: a general rebuild of the Russian chart from the same Wiktionary extract (kaikki.org)',
  licence: 'CC BY-SA 4.0 (Wiktionary contributors, via kaikki.org)',
  url: 'https://kaikki.org/dictionary/Russian/kaikki.org-dictionary-Russian.jsonl.gz',
  sha256: crypto.createHash('sha256').update(fs.readFileSync(opt.in)).digest('hex'),
};
fs.rmSync(opt.out, { recursive: true, force: true });
fs.mkdirSync(opt.out, { recursive: true });
const shards: Record<string, { file: string; bytes: number; keys: number }> = {};
let rowTotal = 0;
const used = new Set<number>();
for (const [prefix, ks] of [...byPrefix].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  const lcodes: string[] = []; const lcode = new Map<number, number>();
  const lids: string[] = []; const llemma = new Map<number, number>();
  const lemmas: Record<string, RuLemmaRow> = {};
  const out: Record<string, RuFormRow[]> = {};
  const yo: Record<string, string[]> = {};
  for (const k of ks) {
    const rows: RuFormRow[] = [];
    for (const r of forms.get(k)!) {
      let li = llemma.get(r[0]);
      if (li === undefined) { li = lids.length; lids.push(lemmaIds[r[0]]); llemma.set(r[0], li); lemmas[lemmaIds[r[0]]] = lemmaRows[r[0]]; used.add(r[0]); }
      let ci = lcode.get(r[1]);
      if (ci === undefined) { ci = lcodes.length; lcodes.push(codes[r[1]]); lcode.set(r[1], ci); }
      rows.push(r[2] === undefined ? [li, ci] : [li, ci, r[2]]);
    }
    rowTotal += rows.length;
    out[k] = rows;
    if (LANGUAGE.folded(k)) (yo[LANGUAGE.fold(k)] ??= []).push(k);
  }
  const idx: RussianFormIndex = { schema: 1, id: LANGUAGE.id, shard: prefix, source: SOURCE, built: TODAY, codes: lcodes, lemmaIds: lids, lemmas, forms: out, yo };
  const buf = zlib.gzipSync(Buffer.from(JSON.stringify(idx)), { level: 9 });
  const file = `${prefix}.json.gz`;
  fs.writeFileSync(path.join(opt.out, file), buf);
  shards[prefix] = { file, bytes: buf.length, keys: ks.length };
}
const manifest = { schema: 1 as const, id: LANGUAGE.id, built: TODAY, source: SOURCE, shards, stats: { ...stats, shards: Object.keys(shards).length, keys: keys.length, rows: rowTotal, lemmas: used.size, lemmaIds: lemmaIds.length, codes: codes.length } };
fs.writeFileSync(path.join(opt.out, 'manifest.json'), JSON.stringify(manifest));
console.log(JSON.stringify(manifest.stats));
console.log(`wall time ${((Date.now() - started) / 1000).toFixed(1)} s`);
