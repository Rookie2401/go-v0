/// <reference types="node" />
/**
 * TRIAL (2026-12-01): the general chart builder of scripts/trial/chart-general.mts (Russian) ported to Arabic. Not part of the product;
 * writes only where --out says, and refuses any --out whose path does not contain "tmp-mem".
 *
 *   npx vite-node --config scripts/vite.config.ts scripts/trial/ar-chart-general.mts -- --in <kaikki-arabic.jsonl> --freq <ar_50k.txt>
 *        --out <folder under tmp-mem> [--date YYYY-MM-DD] [--round2] [--no-page-tables]
 *
 * It reads the kaikki.org (Wiktionary) extract and writes a form chart in the shard format the Arabic analyser reads
 * (src/adapters/arabic/index-store.ts), using only rules that hold for the extract's structure in any language. What is Arabic is
 * declared in LANGUAGE below, as data: how a form becomes a key, which letters name a shard, the loose fold, the script test, the
 * vowel packing, the head-form convention (text.ts arHeadForm, which is what a lemma id is made of) and the table of parts of speech.
 *
 * The rules (same numbering as the Russian trial):
 *   1. An entry with at least one sense that is not "form of" / "alternative of" something is a LEMMA entry. (Port note: a sense with no
 *      gloss at all counts only when the entry has an inflection table of its own, because 41,350 "verb form" pages of this extract carry
 *      one empty "no-gloss" sense, no pointer and no table, and would otherwise become lemmas.) Its headword is the canonical
 *      form the source writes (vocalized); its id is "<head-form convention of the headword>|<POS>", "|2", "|3" for further entries of
 *      the same headword and part of speech, numbered by the source's etymology number, then first gloss, then file order.
 *   2. Every row of the lemma entry's own inflection tables (a form with a `source`) is a reading of that form, with the source's
 *      tags, sorted, and the form's own vowels. Head-line forms (no `source`) are not used.
 *   3. A lemma with no row under its own key is read through its headword.
 *   4. A "form of" / "alternative of" sense makes its page a reading of the target lemma (same key, same part of speech), with the
 *      sense's tags, unless the lemma's own table already reads that form.
 *   5. A form page with its own inflection table and ONE target and tag bundle gives its table's rows to the target, each with the
 *      page's tags added. (--no-page-tables leaves rule 5 out.)
 *   6. Lexeme features come from the canonical row's tags through one table of Wiktionary labels (masculine -> Gender=Masc ...).
 *   7. Dropped: "-" cells, forms with a space, with brackets, or with no letter of the script; exact duplicates; empty tag bundles.
 *   count (not numbered in Russian, where the treebank gave it): the summed frequency (order only, ar_50k) of the keys on which this
 *      lemma id is the only one with a row. A shared key adds nothing.
 *   root: the entry's own root template, named in LANGUAGE.rootTemplates (declared data).
 * ROUND 2 (--round2): see the ROUND2 block below; each rule is stated without an Arabic word, and the declared tables are listed.
 * What the live builder (scripts/ar-build-index.mts) does beyond this is NOT done, on purpose: the article strip, the verb-form
 * pages read from head-line text, the multi-head split, reviewed identities and gloss choices, the participle-as-adjective
 * reclassification, gender from the head template, Form/Decl/Reg features, homonym merging by the head convention, lexeme-group counts.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { ARABIC_LETTER, SHADDA, DAGGER_ALIF, arCanon, arHeadForm, arKey, arLoose, arShardLetters, hasTashkil, packVocal, splitVocal } from '../../src/adapters/arabic/text';
import type { ArFormRow, ArLemmaRow, ArabicFormIndex } from '../../src/adapters/arabic/index-store';

// ───────────── the declared, per-language part (data, not logic) ─────────────
const LANGUAGE = {
  id: 'kaikki-ar-tables',
  key: arKey,                        // a written form -> its key (no vowel marks, no tatweel)
  letters: arShardLetters,           // the letters that name a shard (loose fold, Arabic letters only)
  loose: arLoose,                    // what a text may spell loosely
  script: ARABIC_LETTER,
  canon: arCanon,                    // the text normalisation applied before keys and vowels are read
  vowels: packVocal,                 // a form's own vowels, packed
  headForm: arHeadForm,              // the convention a lemma's written head and id follow
  pos: { noun: 'NOUN', name: 'PROPN', verb: 'VERB', adj: 'ADJ', adv: 'ADV', pron: 'PRON', det: 'DET', article: 'DET', prep: 'ADP', conj: 'CONJ', particle: 'PART', num: 'NUM', intj: 'INTJ' } as Record<string, string>,
  rootTemplates: new Set(['ar-root', 'ar-rootbox']),
  rootShape: /^[ء-يٱ](?: [ء-يٱ]){2,4}$/,
  /** ROUND 2, rule 8: the label a definite form carries and the article attached to it (the article, with the assimilation mark of the next letter, is left off when the form is filed). */
  definiteLabel: 'definite',
  article: 'ال',
  /** ROUND 2, rule 9: parts of speech that count as one lexeme group (a head written alike under two of them shares its readings' frequency). */
  posClass: { NOUN: 'N', ADJ: 'N', PROPN: 'N', VERB: 'V' } as Record<string, string>,
  maxPrefix: 3,
  shardLimit: 1_500_000,
};
/** Wiktionary's own labels for a lexeme -> a feature. The same labels in every language's extract. */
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
  if (args[i] === '--no-page-tables' || args[i] === '--round2') { flags.add(args[i].slice(2)); continue; }
  opt[args[i].slice(2)] = args[i + 1]; i++;
}
if (!opt.in || !opt.freq || !opt.out) { console.error('needs --in, --freq, --out'); process.exit(1); }
const OUT = path.resolve(opt.out).split(path.sep).join('/');
if (!OUT.toLowerCase().includes('tmp-mem') || OUT.toLowerCase().includes('/onedrive')) { console.error(`refusing --out ${OUT}: the path must contain tmp-mem and no OneDrive`); process.exit(1); }
const TODAY = opt.date ?? '2026-12-01';
const PAGE_TABLES = !flags.has('no-page-tables');
const ROUND2 = flags.has('round2');
const started = Date.now();

interface Form { form?: unknown; tags?: unknown; source?: unknown }
interface Sense { glosses?: unknown; tags?: unknown; form_of?: unknown; alt_of?: unknown }
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);
const targetsOf = (x: unknown): string[] => (Array.isArray(x) ? x.map((t) => (t && typeof t === 'object' ? (t as { word?: unknown }).word : undefined)).filter((w): w is string => typeof w === 'string' && !!w) : []);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

// ───────────── frequencies (order only) ─────────────
const freq = new Map<string, number>();
for (const line of fs.readFileSync(opt.freq, 'utf8').split(/\r?\n/)) {
  const i = line.lastIndexOf(' ');
  if (i <= 0) continue;
  const n = Number(line.slice(i + 1));
  const w = line.slice(0, i).trim();
  if (!(n > 0) || !LANGUAGE.script.test(w)) continue;
  const k = LANGUAGE.key(w);
  freq.set(k, (freq.get(k) ?? 0) + n);
}

// ───────────── the build ─────────────
const stats: Record<string, number> = { lines: 0, entries: 0, lemmaEntries: 0, formPages: 0, glosslessPages: 0, rowsTable: 0, rowsHeadword: 0, rowsPage: 0, rowsPageTable: 0, pagesWithTableSkipped: 0, dash: 0, noScript: 0, space: 0, bracket: 0, duplicate: 0, emptyCode: 0, unresolved: 0, pageBlockedByTable: 0, otherKind: 0, homonymExtra: 0 };
/** Counters of the round-2 rules (written to the manifest only with --round2, so round 1 stays byte-identical). */
const r2: Record<string, number> = { articleFiled: 0, multiHeadSplit: 0, multiWordHeads: 0, targetAnyPos: 0, targetByVowels: 0, groupCounted: 0 };
const codes: string[] = [];
const codeOf = new Map<string, number>();
const intern = (tags: string[]): number => { const c = [...new Set(tags)].sort().join('|'); let i = codeOf.get(c); if (i === undefined) { i = codes.length; codes.push(c); codeOf.set(c, i); } return i; };
const lemmaIds: string[] = [];
const lemmaRows: ArLemmaRow[] = [];
const idsByKeyPos = new Map<string, number[]>();
const idsByKey = new Map<string, number[]>();
const forms = new Map<string, ArFormRow[]>();
/** key -> the lemmas that have a row of their OWN table under it (rule 4). */
const tableKeys = new Map<string, Set<number>>();

interface Cell { key: string; tags: string[]; vocal: string }
function cellOf(form: string, tags: string[]): Cell | undefined {
  if (form === '-') { stats.dash++; return undefined; }
  const f = LANGUAGE.canon(form);
  if (!LANGUAGE.script.test(f)) { stats.noScript++; return undefined; }
  if (/\s/.test(f)) { stats.space++; return undefined; }
  const key = LANGUAGE.key(f);
  if (/[()[\]]/.test(key)) { stats.bracket++; return undefined; }
  if (ROUND2 && tags.includes(LANGUAGE.definiteLabel)) { const w = withoutArticle(f); if (w) { r2.articleFiled++; return { key: LANGUAGE.key(w), tags, vocal: LANGUAGE.vowels(w) }; } }
  return { key, tags, vocal: LANGUAGE.vowels(f) };
}
/** ROUND 2, rule 8: a form with the definite label and the declared attached article is filed without it (its next letter's assimilation mark goes too). */
function withoutArticle(f: string): string | undefined {
  const sp = splitVocal(f);
  const art = LANGUAGE.key(LANGUAGE.article);
  if (!sp.key.startsWith(art) || sp.key.length < art.length + 2) return undefined;
  const marks = sp.marks.slice(art.length).map((m) => ({ ...m }));
  if (marks[0].shadda) marks[0].shadda = false;
  const key = sp.key.slice(art.length);
  let out = '';
  for (let i = 0; i < key.length; i++) out += key[i] + marks[i].vowel + (marks[i].shadda ? SHADDA : '') + (marks[i].dagger ? DAGGER_ALIF : '');
  return out.normalize('NFC');
}
function addRow(c: Cell, lemma: number): boolean {
  const tags = c.tags.filter((t) => !STRUCTURAL.has(t));
  if (!tags.length) { stats.emptyCode++; return false; }
  const code = intern(tags);
  let rows = forms.get(c.key);
  if (!rows) { rows = []; forms.set(c.key, rows); }
  for (const r of rows) if (r[0] === lemma && r[1] === code && (r[2] ?? '') === c.vocal) { stats.duplicate++; return false; }
  rows.push(c.vocal ? [lemma, code, c.vocal] : [lemma, code]);
  return true;
}
const noteTableKey = (key: string, lemma: number): void => { (tableKeys.get(key) ?? tableKeys.set(key, new Set()).get(key)!).add(lemma); };

interface Ent { pos: string; head: string; headRaw: string; etym: number; glossOld: string; gloss: string; order: number; canonTags: string[]; lex: string; root?: string; table: Cell[]; lemma: number }
interface Page { pos: string; head: string; senses: Array<{ targets: string[]; tags: string[] }>; table: Cell[] }
const ents: Ent[] = [];
const pages: Page[] = [];

/** The source's first gloss cut at its first top-level "," or ";" (commas inside brackets stay), at most 80 characters (only used to order homographs). */
function shortGloss(g: string): string {
  let depth = 0;
  let cut = g.length;
  for (let i = 0; i < g.length; i++) {
    const ch = g[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if ((ch === ',' || ch === ';') && depth === 0) { cut = i; break; }
  }
  let s = g.slice(0, cut).trim();
  if (s.length > 80) { const sp = s.lastIndexOf(' ', 79); s = `${s.slice(0, sp > 20 ? sp : 79).trim()}…`; }
  return s;
}
function rootOf(e: Record<string, unknown>): string | undefined {
  for (const t of list(e.etymology_templates).filter(isObj)) {
    if (!LANGUAGE.rootTemplates.has(String(t.name))) continue;
    const r = isObj(t.args) ? t.args['1'] : undefined;
    if (typeof r === 'string' && LANGUAGE.rootShape.test(r.trim())) return r.trim();
  }
  return undefined;
}

const SOURCE: ArabicFormIndex['source'] = await (async () => {
  const st = fs.statSync(opt.in);
  const sha256 = await new Promise<string>((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(opt.in).on('data', (c) => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
  return {
    label: 'TRIAL: a general rebuild of the Arabic chart from the same Wiktionary extract (kaikki.org)',
    licence: 'CC BY-SA 4.0 (Wiktionary contributors, via kaikki.org)',
    url: 'https://kaikki.org/dictionary/Arabic/',
    lastModified: st.mtime.toISOString().slice(0, 10), retrieved: TODAY, sha256,
    note: `Input ${path.basename(opt.in)}: ${st.size} bytes. Word frequencies (order only) from ar_50k.`,
  };
})();

// ───────────── pass 1: the extract ─────────────
{
  const rl = readline.createInterface({ input: fs.createReadStream(opt.in), crlfDelay: Infinity });
  let order = 0;
  for await (const line of rl) {
    if (!line) continue;
    stats.lines++;
    let e: Record<string, unknown>;
    try { const j = JSON.parse(line); if (!isObj(j)) continue; e = j; } catch { continue; }
    const pos = typeof e.pos === 'string' ? LANGUAGE.pos[e.pos] : undefined;
    if (!pos || typeof e.word !== 'string') { stats.otherKind++; continue; }
    stats.entries++;
    order++;
    const fs_ = list(e.forms).filter(isObj) as Form[];
    const senses = list(e.senses).filter(isObj) as Sense[];
    const canon = fs_.find((f) => strs(f.tags).includes('canonical') && typeof f.form === 'string');
    const title = e.word.normalize('NFC');
    const canonForm = typeof canon?.form === 'string' ? canon.form.normalize('NFC') : undefined;
    const head = canonForm ?? title;
    const table: Cell[] = [];
    for (const f of fs_) {
      if (f.source === undefined || typeof f.form !== 'string') continue;
      const tags = strs(f.tags);
      if (tags.some((t) => NOT_A_CELL.has(t))) continue;
      const c = cellOf(f.form, tags);
      if (c) table.push(c);
    }
    const pointing = senses.map((s) => ({ targets: [...targetsOf(s.form_of), ...targetsOf(s.alt_of)], tags: strs(s.tags).filter((t) => !STRUCTURAL.has(t)) })).filter((s) => s.targets.length);
    const glossed = (s: Sense): boolean => strs(s.glosses).length > 0;
    const isLemma = senses.some((s) => !targetsOf(s.form_of).length && !targetsOf(s.alt_of).length && (glossed(s) || table.length > 0));
    if (pointing.length) pages.push({ pos, head, senses: pointing, table: isLemma ? [] : table });
    if (!isLemma) { if (pointing.length) stats.formPages++; else stats.glosslessPages++; continue; }

    // ROUND 2, rule 10: an entry that lists n headwords (canonical rows) and n inflection tables is n lexemes, each with its own table
    interface Grp { canon?: Form; table: Cell[] }
    let grps: Grp[] = [{ canon, table }];
    if (ROUND2) {
      const heads = fs_.filter((f) => f.source === undefined && strs(f.tags).includes('canonical') && typeof f.form === 'string' && LANGUAGE.script.test(f.form));
      const marks = fs_.filter((f) => f.source !== undefined && strs(f.tags).includes('table-tags')).length;
      if (heads.length >= 2 && marks === heads.length) {
        grps = heads.map((h) => ({ canon: h, table: [] }));
        let hi = -1, seg = -1;
        for (const f of fs_) {
          if (heads.includes(f)) { hi++; continue; }
          if (f.source === undefined || typeof f.form !== 'string') continue;
          const tags = strs(f.tags);
          if (tags.includes('table-tags')) { seg++; continue; }
          if (tags.some((t) => NOT_A_CELL.has(t))) continue;
          const c = cellOf(f.form, tags);
          if (c) grps[Math.min(Math.max(seg, 0), grps.length - 1)].table.push(c);
        }
        void hi;
        r2.multiHeadSplit++;
      }
    }
    for (const g of grps) {
      const gcanonForm = typeof g.canon?.form === 'string' ? g.canon.form.normalize('NFC') : undefined;
      const ghead = g.canon === canon ? head : (gcanonForm ?? title);
      // rules 1, 6, root. ROUND 2, rule 11: a headword may be several words (a table cell may not)
      if (!LANGUAGE.script.test(ghead) || (!ROUND2 && /\s/.test(ghead))) { stats.noScript++; continue; }
      if (ROUND2 && /\s/.test(ghead)) { if (!ghead.split(/\s+/).every((w) => /^[\p{L}\p{M}]+$/u.test(w) && LANGUAGE.script.test(w))) { stats.noScript++; continue; } r2.multiWordHeads++; }
      stats.lemmaEntries++;
      const lex: Record<string, string> = {};
      for (const t of strs(g.canon?.tags)) { const m = LEX[t]; if (m) lex[m[0]] = lex[m[0]] && lex[m[0]] !== m[1] ? [...new Set([...lex[m[0]].split(','), m[1]])].sort().join(',') : m[1]; }
      const glossSense = senses.find((x) => !targetsOf(x.form_of).length && !targetsOf(x.alt_of).length && glossed(x) && !strs(x.tags).includes('no-gloss'));
      const gloss0 = strs(glossSense?.glosses)[0] ?? '';
      const en = Number(e.etymology_number);
      ents.push({
        pos, head: LANGUAGE.headForm(ghead, pos), headRaw: ghead, etym: Number.isFinite(en) ? en : 9999, glossOld: shortGloss(gloss0), gloss: gloss0.length > 60 ? `${gloss0.slice(0, 57)}…` : gloss0, order,
        canonTags: strs(g.canon?.tags).filter((t) => t !== 'canonical'), lex: Object.keys(lex).sort().map((k) => `${k}=${lex[k]}`).join('|'), root: rootOf(e), table: g.table, lemma: -1,
      });
    }
  }
}

// ───────────── lemma ids: "<head>|<POS>", "|2", "|3" for homographs ─────────────
{
  const groups = new Map<string, Ent[]>();
  for (const en of ents) { const g = `${en.head}|${en.pos}`; (groups.get(g) ?? groups.set(g, []).get(g)!).push(en); }
  const cmp = (a: Ent, b: Ent): number => a.etym - b.etym || (a.glossOld < b.glossOld ? -1 : a.glossOld > b.glossOld ? 1 : 0) || a.order - b.order;
  for (const [g, members] of [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    members.sort(cmp);
    members.forEach((m, i) => {
      m.lemma = lemmaIds.length;
      lemmaIds.push(i === 0 ? g : `${g}|${i + 1}`);
      lemmaRows.push(m.root ? [m.head, m.gloss, m.pos, m.lex, 0, m.root] : [m.head, m.gloss, m.pos, m.lex, 0]);
      const base = `${LANGUAGE.key(m.head)}|${m.pos}`;
      (idsByKeyPos.get(base) ?? idsByKeyPos.set(base, []).get(base)!).push(m.lemma);
      (idsByKey.get(LANGUAGE.key(m.head)) ?? idsByKey.set(LANGUAGE.key(m.head), []).get(LANGUAGE.key(m.head))!).push(m.lemma);
      if (i > 0) stats.homonymExtra++;
    });
  }
}

// ───────────── rows: rules 2 and 3 ─────────────
for (const en of ents) {
  for (const c of en.table) if (addRow(c, en.lemma)) { stats.rowsTable++; noteTableKey(c.key, en.lemma); }
  const key = LANGUAGE.key(en.headRaw);
  if (!(forms.get(key) ?? []).some((r) => r[0] === en.lemma)) {
    const c = cellOf(en.headRaw, en.canonTags.length ? en.canonTags : ['canonical']);
    if (c && addRow(c, en.lemma)) { stats.rowsHeadword++; noteTableKey(c.key, en.lemma); }
  }
}

// ───────────── rules 4 and 5: the pages, once every lemma is known ─────────────
/** The lemmas a target word names: same key and part of speech. ROUND 2, rule 12: when none has that part of speech, those of any; and when the target is written with its vowels, the ones whose head it spells. */
function targetLemmas(target: string, pos: string): number[] | undefined {
  const key = LANGUAGE.key(target);
  let ids = idsByKeyPos.get(`${key}|${pos}`);
  if (!ROUND2) return ids;
  if (!ids) { ids = idsByKey.get(key); if (ids) r2.targetAnyPos++; }
  if (ids && ids.length > 1 && hasTashkil(target)) {
    const exact = ids.filter((l) => lemmaRows[l][0] === LANGUAGE.headForm(target, lemmaRows[l][2]));
    if (exact.length && exact.length < ids.length) { ids = exact; r2.targetByVowels++; }
  }
  return ids;
}
for (const p of pages) {
  const own = cellOf(p.head, []);
  if (!own) continue;
  const resolved: Array<{ lemma: number; tags: string[] }> = [];
  for (const s of p.senses) for (const t of s.targets) {
    const ids = targetLemmas(t.normalize('NFC'), p.pos);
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

// ───────────── count: the frequency of the keys only this lemma id has rows on ─────────────
const keys = [...forms.keys()].sort();
let rowTotal = 0;
// ROUND 2, rule 9: the unit of a count is the LEXEME GROUP (one head, parts of speech of one declared class): a key is own to a group when every lemma
// with a row on it is in the group, and every member id carries the group's count
const groupOf = lemmaRows.map((r) => `${r[0]}|${LANGUAGE.posClass[r[2]] ?? r[2]}`);
const groupCount = new Map<string, number>();
for (const k of keys) {
  const rs = forms.get(k)!;
  rowTotal += rs.length;
  const f = freq.get(k) ?? 0;
  if (!f) continue;
  const ls = new Set(rs.map((r) => r[0]));
  if (ROUND2) { const gs = new Set([...ls].map((l) => groupOf[l])); if (gs.size === 1) groupCount.set([...gs][0], (groupCount.get([...gs][0]) ?? 0) + f); }
  else if (ls.size === 1) { const l = [...ls][0]; lemmaRows[l][4] += f; }
}
if (ROUND2) for (let l = 0; l < lemmaRows.length; l++) { lemmaRows[l][4] = groupCount.get(groupOf[l]) ?? 0; if (lemmaRows[l][4]) r2.groupCounted++; }

// ───────────── shards: by prefix of the letters, split while over the limit (same scheme as the live chart) ─────────────
function buildIndex(prefix: string, theKeys: string[]): ArabicFormIndex {
  const lcodes: string[] = []; const lcode = new Map<number, number>();
  const lids: string[] = []; const llemma = new Map<number, number>();
  const lemmas: Record<string, ArLemmaRow> = {};
  const out: Record<string, ArFormRow[]> = {};
  const loose: Record<string, string[]> = {};
  for (const k of theKeys) {
    const rows: ArFormRow[] = [];
    for (const r of forms.get(k)!) {
      let li = llemma.get(r[0]);
      if (li === undefined) { li = lids.length; lids.push(lemmaIds[r[0]]); llemma.set(r[0], li); lemmas[lemmaIds[r[0]]] = lemmaRows[r[0]]; }
      let ci = lcode.get(r[1]);
      if (ci === undefined) { ci = lcodes.length; lcodes.push(codes[r[1]]); lcode.set(r[1], ci); }
      rows.push(r[2] === undefined ? [li, ci] : [li, ci, r[2]]);
    }
    out[k] = rows;
    const lf = LANGUAGE.loose(k);
    if (lf !== k) (loose[lf] ??= []).push(k);
  }
  return { schema: 1, id: LANGUAGE.id, shard: prefix, source: SOURCE, built: TODAY, codes: lcodes, lemmaIds: lids, lemmas, forms: out, loose };
}
interface ShardOut { prefix: string; file: string; gz: number; keys: number; buf: Buffer }
const shardOuts: ShardOut[] = [];
const lettersOf = new Map<string, string>();
for (const k of keys) lettersOf.set(k, LANGUAGE.letters(k));
const fileOf = (prefix: string): string => `${prefix === '_' ? '_' : [...prefix].map((c) => (c.codePointAt(0) as number).toString(16)).join('-')}.json.gz`;
function emitShard(prefix: string, theKeys: string[]): void {
  const idx = buildIndex(prefix, theKeys);
  const buf = zlib.gzipSync(JSON.stringify(idx), { level: 9 });
  shardOuts.push({ prefix, file: fileOf(prefix), gz: buf.length, keys: theKeys.length, buf });
}
function split(prefix: string, theKeys: string[], depth: number): void {
  const size = Buffer.byteLength(JSON.stringify(buildIndex(prefix, theKeys)));
  if (size <= LANGUAGE.shardLimit || depth >= LANGUAGE.maxPrefix) { emitShard(prefix, theKeys); return; }
  const own: string[] = [];
  const kids = new Map<string, string[]>();
  for (const k of theKeys) { const l = lettersOf.get(k)!; if (l.length <= depth) own.push(k); else { const p = l.slice(0, depth + 1); (kids.get(p) ?? kids.set(p, []).get(p)!).push(k); } }
  if (own.length) emitShard(prefix, own);
  for (const p of [...kids.keys()].sort()) split(p, kids.get(p)!, depth + 1);
}
{
  const noLetter: string[] = [];
  const first = new Map<string, string[]>();
  for (const k of keys) { const l = lettersOf.get(k)!; if (!l) noLetter.push(k); else (first.get(l[0]) ?? first.set(l[0], []).get(l[0])!).push(k); }
  if (noLetter.length) emitShard('_', noLetter);
  for (const p of [...first.keys()].sort()) split(p, first.get(p)!, 1);
}
shardOuts.sort((a, b) => (a.prefix < b.prefix ? -1 : a.prefix > b.prefix ? 1 : 0));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const o of shardOuts) fs.writeFileSync(path.join(OUT, o.file), o.buf);
const withRows = new Set<number>();
for (const rs of forms.values()) for (const r of rs) withRows.add(r[0]);
const manifest = {
  schema: 1 as const, id: LANGUAGE.id, built: TODAY, source: SOURCE,
  shards: Object.fromEntries(shardOuts.map((o) => [o.prefix, { file: o.file, bytes: o.gz, keys: o.keys }])),
  stats: { ...stats, ...(ROUND2 ? r2 : {}), shards: shardOuts.length, keys: keys.length, rows: rowTotal, lemmas: withRows.size, lemmaIds: lemmaIds.length, codes: codes.length },
};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest));
console.log(JSON.stringify(manifest.stats));
void ROUND2;
console.log(`wall time ${((Date.now() - started) / 1000).toFixed(1)} s`);
