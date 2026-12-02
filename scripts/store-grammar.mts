// The grammar tables of the Language Store: what each analyser holds in code, written out as data.
//
//   npx vite-node --config scripts/vite.config.ts scripts/store-grammar.mts -- --langs sq,de --out C:/Users/CJWal/dev/language-store
//
// Writes, for each language, <out>/grammar/<lang>/:
//   inventory.json        the pack's manifest, the analyser's own support statement, and the parts of speech and feature
//                         values that occur in the generated forms (counted)
//   lexemes-NNN.jsonl.gz  one row per word-list entry: lemma, part of speech, the list it is from, its class data, its meaning,
//                         and every form the analyser's own paradigm() generates, each with its features
//   closed.json           the closed classes (function words) as fixed forms with their features
//   source/               the analyser's table files, verbatim, with SOURCE.json (path, bytes, sha256, the commit)
//   verify.json           the check against the analyser: every generated form is analysed again and should give back its
//                         lemma and part of speech; counts by result
//   mismatches.jsonl.gz   every form that did not, by name. Reported, never corrected here.
//   RIGHTS.md             where the data comes from, and its licence
// and <out>/grammar/checksums/<lang>.sha256 (sha256 of every file of the language's folder).
// Then run with --catalogue to write <out>/grammar/catalogue.json from what is in the folder.
//
// Nothing outside <out>/grammar is written. No analyser or pack file is changed. Deterministic: the same commit gives the same bytes.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { LanguageAdapter, PartOfSpeech } from '../src/core';
import { featureKey } from '../src/core/paradigm';
import { PACKS } from '../packages/language-packs/src';
import { loadBuiltInAdapter } from '../packages/language-packs/src/builtins';
import type { ClosedRow, GrammarProvider, GrammarRow } from './store-grammar/types.mts';

const ROOT = path.resolve(import.meta.dirname, '..');
const ROWS_PER_SHARD = 2000;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

const sha256 = (data: Buffer | string): string => crypto.createHash('sha256').update(data).digest('hex');
const posix = (p: string): string => p.split(path.sep).join('/');
const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
const sortKeys = <T,>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]!]));

function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) out.push(posix(path.relative(dir, full)));
    }
  };
  walk(dir);
  return out;
}

/** The files a provider names: a file as it is, a folder as every tracked-looking file in it (no build output, no tests). */
function sourceFiles(provider: GrammarProvider): string[] {
  const out = new Set<string>();
  for (const s of provider.sources) {
    const full = path.join(ROOT, s);
    if (!fs.existsSync(full)) throw new Error(`${provider.lang}: the source ${s} does not exist`);
    if (fs.statSync(full).isDirectory()) for (const f of listFiles(full)) out.add(posix(path.join(s, f)));
    else out.add(posix(s));
  }
  return [...out].sort();
}

type Result = 'first' | 'listed' | 'lemma-other-pos' | 'other-lemma' | 'unknown' | 'phrase-ok' | 'phrase-miss';

/**
 * A generated form, read again by the analyser on its own, with no sentence around it:
 *   first            the first reading is this lemma and part of speech
 *   listed           a later reading is
 *   lemma-other-pos  the lemma is found, under another part of speech only
 *   other-lemma      readings exist, none with this lemma
 *   unknown          the analyser has no reading for the form
 *   phrase-ok/-miss  the form is several words (a compound tense): some word of it gives the lemma, or none does
 */
function makeChecker(adapter: LanguageAdapter): (form: string, lemmas: readonly string[], pos: PartOfSpeech) => { result: Result; got: string[] } {
  const norm = (s: string): string => adapter.normalize(s);
  const cache = new Map<string, Array<Array<{ lemma?: string; pos?: string }>>>();
  const read = (form: string): Array<Array<{ lemma?: string; pos?: string }>> => {
    let hit = cache.get(form);
    if (!hit) {
      const tokens = adapter.tokenize(form);
      const analysed = adapter.analyze(tokens);
      hit = analysed.filter((a) => a.token.isWord).map((a) => a.candidates.map((c) => ({ lemma: c.lemma, pos: c.pos })));
      cache.set(form, hit);
    }
    return hit;
  };
  return (form, lemmas, pos) => {
    const words = read(form);
    const want = new Set(lemmas.flatMap((l) => [l, norm(l)]));
    const same = (l?: string): boolean => l !== undefined && (want.has(l) || want.has(norm(l)));
    const got = (c: Array<{ lemma?: string; pos?: string }>): string[] => c.slice(0, 3).map((x) => `${x.lemma ?? '?'}/${x.pos ?? '?'}`);
    if (words.length !== 1) {
      const ok = words.some((c) => c.some((x) => same(x.lemma)));
      return { result: ok ? 'phrase-ok' : 'phrase-miss', got: words.flatMap((c) => got(c).slice(0, 1)) };
    }
    const c = words[0]!;
    if (!c.length) return { result: 'unknown', got: [] };
    if (same(c[0]!.lemma) && c[0]!.pos === pos) return { result: 'first', got: got(c) };
    if (c.some((x) => same(x.lemma) && x.pos === pos)) return { result: 'listed', got: got(c) };
    if (c.some((x) => same(x.lemma))) return { result: 'lemma-other-pos', got: got(c) };
    return { result: 'other-lemma', got: got(c) };
  };
}

async function buildLanguage(lang: string, out: string, commit: string): Promise<void> {
  const provider = ((await import(`./store-grammar/${lang}.mts`)) as { default: GrammarProvider }).default;
  if (provider.lang !== lang) throw new Error(`scripts/store-grammar/${lang}.mts names the language ${provider.lang}`);
  const adapter = await loadBuiltInAdapter(lang);
  if (!adapter) throw new Error(`${lang}: no analyser is bundled`);
  const manifest = PACKS[lang];
  const dir = path.join(out, 'grammar', lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'source'), { recursive: true });

  const rows: GrammarRow[] = await provider.lexemes();
  const closed: ClosedRow[] = provider.closed ? await provider.closed() : [];
  const check = makeChecker(adapter);
  // the spellings under which the analyser may give a row's lemma back: the row's own, and any the provider names (a lemma convention)
  const lemmasOf = (row: { lemma: string; pos: PartOfSpeech; set: string; cls?: Record<string, unknown> }): string[] => [row.lemma, ...(provider.analysedLemmas?.(row) ?? [])];
  const sampleEvery = provider.verifySample && rows.length > provider.verifySample ? Math.ceil(rows.length / provider.verifySample) : 1;

  const features: Record<string, Record<string, Record<string, number>>> = {}; // pos -> key -> value -> cells
  const byPos: Record<string, { rows: number; withForms: number; none: number; noParadigm: number; cells: number }> = {};
  const kinds: Record<string, number> = {};
  const results: Record<string, number> = {};
  const resultsByPos: Record<string, Record<string, number>> = {};
  const mismatches: string[] = [];
  const errors: Array<{ lemma: string; pos: string; error: string }> = [];
  const seen = new Map<string, number>();
  let checkedRows = 0;
  let shard: string[] = [];
  let shardNo = 0;
  const shards: Array<{ file: string; rows: number; bytes: number; sha256: string }> = [];
  const flush = (): void => {
    if (!shard.length) return;
    const file = `lexemes-${String(shardNo).padStart(3, '0')}.jsonl.gz`;
    const data = gzipSync(Buffer.from(shard.join('\n') + '\n', 'utf8'), { level: 9 });
    fs.writeFileSync(path.join(dir, file), data);
    shards.push({ file, rows: shard.length, bytes: data.length, sha256: sha256(data) });
    shard = []; shardNo += 1;
  };

  rows.forEach((row, index) => {
    const key = `${row.lemma}\t${row.pos}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    const stats = (byPos[row.pos] ??= { rows: 0, withForms: 0, none: 0, noParadigm: 0, cells: 0 });
    stats.rows += 1;
    let paradigm: ReturnType<NonNullable<LanguageAdapter['paradigm']>>;
    try { paradigm = adapter.paradigm?.(row.lemma, row.pos); }
    catch (e) { errors.push({ lemma: row.lemma, pos: row.pos, error: e instanceof Error ? e.message : String(e) }); paradigm = undefined; }
    const record: Record<string, unknown> = { lemma: row.lemma, pos: row.pos, set: row.set };
    if (row.gloss !== undefined) record.gloss = row.gloss;
    if (row.cls && Object.keys(row.cls).length) record.class = row.cls;
    if (row.listed?.length) record.listed = row.listed.map((l) => (l.features ? [l.form, featureKey(l.features)] : [l.form]));
    if (!paradigm) { stats.noParadigm += 1; record.paradigm = null; kinds['(no paradigm)'] = (kinds['(no paradigm)'] ?? 0) + 1; }
    else {
      kinds[paradigm.kind] = (kinds[paradigm.kind] ?? 0) + 1;
      if (paradigm.cells.length) stats.withForms += 1; else stats.none += 1;
      stats.cells += paradigm.cells.length;
      record.kind = paradigm.kind;
      if (paradigm.template) record.template = paradigm.template;
      if (paradigm.attested) record.attested = true;
      // a cell is [form, features] or [form, features, note]; features are 'Case=Acc|Number=Sing' (keys sorted)
      record.cells = paradigm.cells.map((c) => (c.note ? [c.form, featureKey(c.features), c.note] : [c.form, featureKey(c.features)]));
      if (paradigm.constructions?.length) record.constructions = paradigm.constructions;
      if (paradigm.notes.length) record.notes = paradigm.notes;
      const posFeatures = (features[row.pos] ??= {});
      for (const c of paradigm.cells) for (const [k, v] of Object.entries(c.features)) { const values = (posFeatures[k] ??= {}); values[v] = (values[v] ?? 0) + 1; }
    }
    shard.push(JSON.stringify(record));
    if (shard.length >= ROWS_PER_SHARD) flush();

    if (index % sampleEvery !== 0) return;
    checkedRows += 1;
    const forms = new Map<string, string>(); // form -> features of its first cell
    forms.set(row.lemma, '(the lemma itself)');
    for (const c of paradigm?.cells ?? []) if (c.form && !forms.has(c.form)) forms.set(c.form, featureKey(c.features));
    for (const [form, feats] of forms) {
      let r: { result: Result; got: string[] };
      try { r = check(form, lemmasOf(row), row.pos); }
      catch (e) { errors.push({ lemma: row.lemma, pos: row.pos, error: `analysing ${form}: ${e instanceof Error ? e.message : String(e)}` }); continue; }
      results[r.result] = (results[r.result] ?? 0) + 1;
      const rp = (resultsByPos[row.pos] ??= {});
      rp[r.result] = (rp[r.result] ?? 0) + 1;
      if (r.result !== 'first' && r.result !== 'phrase-ok') mismatches.push(JSON.stringify({ lemma: row.lemma, pos: row.pos, set: row.set, form, features: feats, result: r.result, got: r.got }));
    }
  });
  flush();

  // the closed classes: the analyser must give each form its lemma and part of speech
  const closedResults: Record<string, number> = {};
  const closedOut = closed.map((c) => {
    let r: { result: Result; got: string[] };
    try { r = check(c.form, lemmasOf(c), c.pos); } catch { r = { result: 'unknown', got: [] }; }
    closedResults[r.result] = (closedResults[r.result] ?? 0) + 1;
    if (r.result !== 'first' && r.result !== 'phrase-ok') mismatches.push(JSON.stringify({ lemma: c.lemma, pos: c.pos, set: c.set, form: c.form, features: c.features ? featureKey(c.features) : '(closed class)', result: r.result, got: r.got, closed: true }));
    const o: Record<string, unknown> = { form: c.form, lemma: c.lemma, pos: c.pos, set: c.set };
    if (c.features && Object.keys(c.features).length) o.features = featureKey(c.features);
    if (c.gloss !== undefined) o.gloss = c.gloss;
    return o;
  });
  fs.writeFileSync(path.join(dir, 'closed.json'), json({ schema: 1, language: lang, forms: closedOut.length, rows: closedOut }));

  // the tables, verbatim
  const sources = sourceFiles(provider).map((rel) => {
    const data = fs.readFileSync(path.join(ROOT, rel));
    const dest = path.join(dir, 'source', rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    return { path: rel, bytes: data.length, sha256: sha256(data) };
  });
  fs.writeFileSync(path.join(dir, 'source', 'SOURCE.json'), json({ repository: 'Rookie2401/go-v0', commit, files: sources }));

  const mismatchData = gzipSync(Buffer.from(mismatches.length ? mismatches.join('\n') + '\n' : '', 'utf8'), { level: 9 });
  fs.writeFileSync(path.join(dir, 'mismatches.jsonl.gz'), mismatchData);
  const duplicates = [...seen].filter(([, n]) => n > 1).map(([k, n]) => ({ lemma: k.split('\t')[0], pos: k.split('\t')[1], times: n }));
  const totalForms = Object.values(results).reduce((a, b) => a + b, 0);
  const good = (results.first ?? 0) + (results['phrase-ok'] ?? 0);
  fs.writeFileSync(path.join(dir, 'verify.json'), json({
    schema: 1,
    language: lang,
    analyser: `${adapter.name} ${adapter.version}`,
    commit,
    method: 'Each generated form (and each lemma) is given to the analyser alone, with no sentence, and its readings are compared with the row it was generated from. A form that another word also spells can rightly give that other word first: a mismatch is a question for a reader, not yet an error.',
    rows: rows.length,
    rowsChecked: checkedRows,
    ...(sampleEvery > 1 ? { sampled: `every ${sampleEvery}th row` } : {}),
    formsChecked: totalForms,
    agree: good,
    agreePercent: totalForms ? Number(((good / totalForms) * 100).toFixed(2)) : null,
    results: sortKeys(results),
    resultsByPartOfSpeech: sortKeys(Object.fromEntries(Object.entries(resultsByPos).map(([k, v]) => [k, sortKeys(v)]))),
    closedClasses: { forms: closed.length, results: sortKeys(closedResults) },
    mismatches: mismatches.length,
    duplicateRows: duplicates,
    errors,
  }));

  fs.writeFileSync(path.join(dir, 'inventory.json'), json({
    schema: 1,
    language: lang,
    name: manifest?.identity.name ?? adapter.name,
    nativeName: manifest?.identity.nativeName,
    commit,
    analyser: { name: adapter.name, version: adapter.version, script: adapter.script, support: adapter.support, generatesParadigms: typeof adapter.paradigm === 'function' },
    pack: manifest ? { packId: manifest.packId, version: manifest.version, level: manifest.level ?? manifest.status, varieties: manifest.varieties, analyzer: manifest.analyzer, grammar: manifest.grammar, handLexicon: manifest.lexical.handLexicon, rights: manifest.rights } : null,
    wordLists: sortKeys(rows.reduce<Record<string, number>>((acc, r) => { acc[r.set] = (acc[r.set] ?? 0) + 1; return acc; }, {})),
    rows: rows.length,
    partsOfSpeech: sortKeys(byPos),
    paradigmKinds: sortKeys(kinds),
    // what occurs in the generated forms: part of speech -> feature -> value -> number of cells
    features: sortKeys(Object.fromEntries(Object.entries(features).map(([pos, keys]) => [pos, sortKeys(Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, sortKeys(v)])))]))),
    closedClasses: sortKeys(closed.reduce<Record<string, number>>((acc, r) => { acc[r.pos] = (acc[r.pos] ?? 0) + 1; return acc; }, {})),
    shards,
    notes: provider.notes ?? [],
  }));

  fs.writeFileSync(path.join(dir, 'RIGHTS.md'), [`# Grammar tables: ${manifest?.identity.name ?? lang}`, '', ...provider.rights, '', `Written out from the analyser's own tables in Rookie2401/go-v0 at commit ${commit}. The files under source/ are those tables, unchanged.`, ''].join('\n'));

  const sums = listFiles(dir).map((f) => `${sha256(fs.readFileSync(path.join(dir, f)))}  grammar/${lang}/${f}`);
  fs.mkdirSync(path.join(out, 'grammar', 'checksums'), { recursive: true });
  fs.writeFileSync(path.join(out, 'grammar', 'checksums', `${lang}.sha256`), sums.join('\n') + '\n');
  console.log(`${lang}: ${rows.length} rows, ${Object.values(byPos).reduce((a, b) => a + b.cells, 0)} generated forms, ${closed.length} closed-class forms, ${sources.length} source files; checked ${totalForms} forms, ${totalForms ? ((good / totalForms) * 100).toFixed(2) : '-'} % agree, ${mismatches.length} mismatches, ${errors.length} errors`);
}

/** grammar/catalogue.json: one entry per language folder that is there, read back from its own files. */
function writeCatalogue(out: string): void {
  const base = path.join(out, 'grammar');
  const languages: Record<string, unknown> = {};
  for (const lang of fs.readdirSync(base).sort()) {
    const inv = path.join(base, lang, 'inventory.json');
    if (!fs.existsSync(inv)) continue;
    const i = JSON.parse(fs.readFileSync(inv, 'utf8')) as { name: string; commit: string; rows: number; analyser: { version: string }; shards: unknown[]; partsOfSpeech: Record<string, { cells: number }> };
    const v = JSON.parse(fs.readFileSync(path.join(base, lang, 'verify.json'), 'utf8')) as { formsChecked: number; agreePercent: number | null; mismatches: number; closedClasses: { forms: number } };
    const files = listFiles(path.join(base, lang));
    languages[lang] = {
      name: i.name, commit: i.commit, analyser: i.analyser.version, rows: i.rows,
      generatedForms: Object.values(i.partsOfSpeech).reduce((a, b) => a + b.cells, 0), closedClassForms: v.closedClasses.forms,
      formsChecked: v.formsChecked, agreePercent: v.agreePercent, mismatches: v.mismatches,
      files: files.length, bytes: files.reduce((n, f) => n + fs.statSync(path.join(base, lang, f)).size, 0),
    };
  }
  fs.writeFileSync(path.join(base, 'catalogue.json'), json({
    schema: 1,
    name: 'GoLearn Language Store: grammar tables',
    note: 'What each analyser holds in code, written out as data: word lists with their classes and every generated form, closed classes, the table files verbatim, and a check of the forms against the analyser. The applications do not read this folder; dict/ and lexicon/ are what they read.',
    languages,
  }));
  console.log(`catalogue: ${Object.keys(languages).join(' ')}`);
}

const out = arg('out');
if (!out) throw new Error('--out <the language-store folder> is required');
if (!fs.existsSync(out)) throw new Error(`${out} does not exist`);
const commit = arg('commit') ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
for (const lang of (arg('langs') ?? '').split(',').map((s) => s.trim()).filter(Boolean)) await buildLanguage(lang, out, commit);
if (flag('catalogue')) writeCatalogue(out);
