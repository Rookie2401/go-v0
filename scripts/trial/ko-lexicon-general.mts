/// <reference types="node" />
/**
 * TRIAL (Korean repeat of the Russian chart trial, 2026-12-01). Not part of the product; writes only where --out says, and --out must be
 * under a `tmp-mem` folder.
 *
 *   npx vite-node --config scripts/vite.config.ts scripts/trial/ko-lexicon-general.mts -- --in <kaikki Korean .jsonl> --priors <UD train .conllu>
 *        --out <folder under tmp-mem> [--date YYYY-MM-DD] [--round2] [--irr-from <live lexicon folder>]
 *
 * A GENERAL stem-lexicon builder: it reads a kaikki.org (Wiktionary) extract and writes the shard format the Korean analyser reads
 * (src/adapters/korean/index-store.ts KoLexicon), using only rules that hold for the extract's structure in any language plus the
 * declared, per-language DATA in LANGUAGE below. It reads NO reviewed input (docs/korean/*.json) and none of src/dict/korean.ts.
 *
 * ROUND 1:
 *   1. An entry with at least one sense that is not "form of" / "alternative of" something (form_of, alt_of, or the tags form-of / alt-of)
 *      is a LEMMA entry. Its headword is the page title (through the format's key function). Its class comes from LANGUAGE.pos (kaikki pos →
 *      class); a pos not in the table is not kept. A headword with a space, or with no letter of the declared script, is not kept.
 *   2. Its key is the format's normalisation of the headword, with the citation ending of its class removed (LANGUAGE.citationEnding).
 *   3. Homonyms: entries of one SET (the format's set key: headword + shared part of speech) are numbered with their own etymology
 *      number; an entry alone in its set has none; entries of a set with the same number are ONE entry (the first; empty fields filled from
 *      the later ones); a set whose entries carry no number stays unnumbered. Every numbered set is 'balanced' (the format's default state).
 *   4. Gloss: the first gloss of the first lemma sense, at most 80 characters (cut at a space, …).
 *   5. Count: the treebank's train split, matched as the live builder matches (LANGUAGE.priors: treebank tag → shared part of speech; a
 *      predicate tag's lemma takes the citation ending; an auxiliary's count goes to the verb or adjective of the same headword, the one with
 *      more of its own; a root takes its headword's count as a noun).
 *   6. Hanja: a form of the entry tagged `hanja` (LANGUAGE.altKeyTag) whose text has a letter of the alternative script is its `hanja`;
 *      when it is wholly in that script it is also an alternative key.
 *   Left at the format's default (absent): irr (conjugation class), pron, voice/base/related, hada, multi, bound, own, glossOwn, MAJ.
 * ROUND 2 (--round2): five more rules, each written after reading round 1's commonest first-reading changes, each stated without Korean
 * grammar (the per-language part is in ROUND2_DATA):
 *   R2a. An affix page's title carries the joining hyphen (-화, -파); the hyphen is not part of the headword.
 *   R2b. A declared Wiktionary sense label on the first lemma sense moves the class (ROUND2_DATA.senseTagClass: `dependent` noun → bound noun).
 *   R2c. A page whose every sense is a form of another page tagged `contraction`, whose target is itself a kept lemma entry, is a lemma entry
 *        of its own, with the target's class (its own pos's class when the target has it) and the gloss "= target: target's gloss".
 *   R2d. Gloss: the most specific gloss of the first lemma sense (the last of `glosses`: kaikki lists a sub-sense's parents first), cut at
 *        its first comma or semicolon outside brackets, at most 80 characters.
 *   R2e. Homonym state: in a numbered set where every entry but one has all its lemma senses labelled with a declared "not current" label
 *        (ROUND2_DATA.notCurrent), the one is 'main' and the others 'other'; otherwise 'balanced'.
 * --irr-from <folder>: copy `irr` from the live lexicon for the same headword + class + homonym number (a measurement of what the
 *   Korean-specific conjugation reading is worth; NOT a general rule).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { koKey } from '../../src/adapters/korean/hangul';
import { koHomonymSetKey, koLexiconShardLetters, koSharedPos, type KoLexEntry, type KoLexicon, type KoTag } from '../../src/adapters/korean/index-store';

// ───────────── the declared, per-language part (data, not logic) ─────────────
const LANGUAGE = {
  id: 'general-ko',
  key: koKey,                                   // the format's normalisation of a written word
  letters: koLexiconShardLetters,               // the format's shard letters
  script: /[가-힣]/u,                   // a headword must have a letter of this script (Hangul syllables)
  altScript: /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2ffff}]/u, // the alternative-key script (Hanja)
  altScriptWhole: /^[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2ffff}]+$/u,
  altKeyTag: 'hanja',
  /** kaikki pos → the format's class (the live reader's table, taken as data; the live reader's further splits are not). */
  pos: { noun: 'NNG', counter: 'NNB', name: 'NNP', pron: 'NP', num: 'NR', verb: 'VV', adj: 'VA', det: 'MM', adv: 'MAG', intj: 'IC', prefix: 'XPN', root: 'XR', suffix: 'XSN' } as Record<string, KoTag>,
  clfPos: new Set(['counter']),
  /** class → the citation ending removed to form the key. */
  citationEnding: { VV: '다', VA: '다' } as Record<string, string>,
  /** treebank (Kaist XPOS) tag → shared part of speech, and which tags are predicates (lemma + citation ending): the live builder's matching. */
  priors: {
    ncn: 'NOUN', ncpa: 'NOUN', ncps: 'NOUN', nq: 'PROPN', nbn: 'NOUN', nbu: 'CLF', npp: 'PRON', npd: 'PRON', nnc: 'NUM', nno: 'NUM', pvg: 'VERB', pvd: 'VERB',
    paa: 'ADJ', pad: 'ADJ', px: 'AUX', mag: 'ADV', mad: 'ADV', maj: 'CONJ', mma: 'DET', mmd: 'DET', ii: 'INTJ', xsn: 'XSN', xsv: 'XSV', xsa: 'XSA', xp: 'XPN',
  } as Record<string, string>,
  predicateTags: new Set(['pvg', 'pvd', 'paa', 'pad', 'px', 'xsv', 'xsa']),
  predicateEnding: '다',
};
/** ROUND 2 data tables (declared, per language). */
const ROUND2_DATA = {
  /** R2b: a sense tag that, when the first lemma sense carries it, moves the entry to another class (Wiktionary's own label). */
  senseTagClass: { NNG: { dependent: 'NNB' } } as Record<string, Record<string, KoTag>>,
  /** R2a: the parts of speech whose page title carries the joining hyphen (Wiktionary convention in every language). */
  affixPos: new Set(['prefix', 'suffix']),
  /** R2c: the sense tag that marks a contraction. */
  contractionTag: 'contraction',
  /** R2e: Wiktionary labels that say a sense is not current. */
  notCurrent: new Set(['obsolete', 'archaic', 'rare', 'dated', 'dialectal']),
};

const args = process.argv.slice(2).filter((a) => a !== '--');
const opt: Record<string, string> = {};
const flags = new Set<string>();
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--round2') { flags.add('round2'); continue; }
  if (!args[i].startsWith('--') || args[i + 1] === undefined) { console.error(`bad argument ${args[i]}`); process.exit(1); }
  opt[args[i].slice(2)] = args[i + 1]; i++;
}
if (!opt.in || !opt.priors || !opt.out) { console.error('needs --in, --priors, --out'); process.exit(1); }
const OUT = path.resolve(opt.out);
if (!OUT.split(path.sep).join('/').includes('tmp-mem')) { console.error(`--out must be under a tmp-mem folder (got ${OUT})`); process.exit(1); }
const TODAY = opt.date ?? '2026-12-01';
const ROUND2 = flags.has('round2');
const started = Date.now();
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// ───────────── counts (treebank train), matched as the live builder matches ─────────────
const priorCount = new Map<string, number>();
{
  const rl = readline.createInterface({ input: fs.createReadStream(opt.priors, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line || line.startsWith('#')) continue;
    const c = line.split('\t');
    if (c.length < 6 || /[-.]/.test(c[0])) continue;
    const lemmas = c[2].split('+'); const tags = c[4].split('+');
    if (lemmas.length !== tags.length) { if (lemmas.length === 1) tags.length = 1; else continue; }
    for (let i = 0; i < tags.length; i++) {
      const p = LANGUAGE.priors[tags[i]];
      if (!p || !lemmas[i]) continue;
      const lemma = LANGUAGE.key(LANGUAGE.predicateTags.has(tags[i]) ? `${lemmas[i]}${LANGUAGE.predicateEnding}` : lemmas[i]);
      const k = `${lemma}\u0000${p}`;
      priorCount.set(k, (priorCount.get(k) ?? 0) + 1);
    }
  }
}

// ───────────── the extract ─────────────
interface Cand { lemma: string; tag: KoTag; clf?: boolean; etym?: number; gloss?: string; hanja?: string; line: number; marked?: boolean }
const stats: Record<string, number> = { lines: 0, lemmaEntries: 0, formOnly: 0, noSenses: 0, posNotInTable: 0, space: 0, noScript: 0, mergedSameEtym: 0, setsNumbered: 0, setsUnnumbered: 0, hanja: 0, r2Affix: 0, r2Dependent: 0, r2Contraction: 0, r2ContractionNoTarget: 0, r2Main: 0 };
/** R2c: contraction pages waiting for their target. */
const contractions: Array<{ lemma: string; pos: string; target: string; etym?: number; line: number }> = [];
/** R2d: the most specific gloss, cut at the first top-level comma or semicolon. */
function cutGloss(g: string): string {
  const t = g.trim();
  let depth = 0; let cut = t.length;
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1); else if ((ch === ',' || ch === ';') && depth === 0) { cut = i; break; } }
  return short80(t.slice(0, cut).trim());
}
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);
const isFormSense = (s: Record<string, unknown>): boolean => (Array.isArray(s.form_of) && s.form_of.length > 0) || (Array.isArray(s.alt_of) && s.alt_of.length > 0) || strs(s.tags).includes('form-of') || strs(s.tags).includes('alt-of');
function short80(g: string): string {
  let s = g.trim();
  if (s.length > 80) { const sp = s.lastIndexOf(' ', 79); s = `${s.slice(0, sp > 20 ? sp : 79).trim()}…`; }
  return s;
}
const cands: Cand[] = [];
{
  const rl = readline.createInterface({ input: fs.createReadStream(opt.in, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const raw of rl) {
    if (!raw.trim()) continue;
    stats.lines++;
    const e = JSON.parse(raw) as Record<string, unknown>;
    if (typeof e.word !== 'string' || typeof e.pos !== 'string') continue;
    const senses = Array.isArray(e.senses) ? e.senses.filter(isObj) : [];
    if (!senses.length) { stats.noSenses++; continue; }
    const live = senses.filter((s) => !isFormSense(s));
    if (!live.length) {
      stats.formOnly++;
      // R2c: a contraction page waits for its target
      if (ROUND2 && LANGUAGE.pos[e.pos] && senses.every((s) => strs(s.tags).includes(ROUND2_DATA.contractionTag))) {
        const t0 = senses[0].form_of ?? senses[0].alt_of;
        const target = Array.isArray(t0) && isObj(t0[0]) && typeof t0[0].word === 'string' ? LANGUAGE.key(t0[0].word.trim()) : undefined;
        const lemma = LANGUAGE.key(e.word.trim());
        if (target && !/\s/.test(lemma) && LANGUAGE.script.test(lemma)) contractions.push({ lemma, pos: e.pos, target, ...(e.etymology_number !== undefined && Number.isInteger(Number(e.etymology_number)) ? { etym: Number(e.etymology_number) } : {}), line: stats.lines });
      }
      continue;
    }
    stats.lemmaEntries++;
    let tag = LANGUAGE.pos[e.pos];
    if (!tag) { stats.posNotInTable++; continue; }
    let word = e.word.trim();
    // R2d: an affix's page title carries the joining hyphen; the hyphen is not part of the word
    if (ROUND2 && ROUND2_DATA.affixPos.has(e.pos) && /^-|-$/.test(word)) { word = word.replace(/^-+|-+$/g, ''); stats.r2Affix++; }
    const lemma = LANGUAGE.key(word);
    if (/\s/.test(lemma)) { stats.space++; continue; }
    if (!LANGUAGE.script.test(lemma)) { stats.noScript++; continue; }
    // R2b: a declared sense tag on the first lemma sense moves the class
    if (ROUND2) { const move = ROUND2_DATA.senseTagClass[tag]; if (move) for (const t of strs(live[0].tags)) if (move[t]) { tag = move[t]; stats.r2Dependent++; break; } }
    const c: Cand = { lemma, tag, line: stats.lines };
    if (LANGUAGE.clfPos.has(e.pos)) c.clf = true;
    if (e.etymology_number !== undefined && e.etymology_number !== null && Number.isInteger(Number(e.etymology_number))) c.etym = Number(e.etymology_number);
    if (ROUND2) {
      const gs = strs(live[0].glosses);
      const g = gs[gs.length - 1];
      if (g && g.trim()) { const cg = cutGloss(g); if (cg) c.gloss = cg; }
      if (live.every((s) => strs(s.tags).some((t) => ROUND2_DATA.notCurrent.has(t)))) c.marked = true;
    } else {
      const g = strs(live[0].glosses)[0];
      if (g && g.trim()) c.gloss = short80(g);
    }
    for (const f of Array.isArray(e.forms) ? e.forms.filter(isObj) : []) {
      if (typeof f.form === 'string' && strs(f.tags).includes(LANGUAGE.altKeyTag) && LANGUAGE.altScript.test(f.form)) { c.hanja = f.form.trim(); stats.hanja++; break; }
    }
    cands.push(c);
  }
}

// R2c: contractions whose target is a kept lemma entry
if (ROUND2) {
  const byLemma = new Map<string, Cand[]>();
  for (const c of cands) (byLemma.get(c.lemma) ?? byLemma.set(c.lemma, []).get(c.lemma)!).push(c);
  for (const k of contractions) {
    const ts = byLemma.get(k.target);
    if (!ts) { stats.r2ContractionNoTarget++; continue; }
    const t = ts.find((x) => x.tag === LANGUAGE.pos[k.pos]) ?? ts[0];
    const c: Cand = { lemma: k.lemma, tag: t.tag, line: k.line, ...(t.clf ? { clf: true } : {}), ...(k.etym !== undefined ? { etym: k.etym } : {}), gloss: short80(`= ${k.target}${t.gloss ? `: ${t.gloss}` : ''}`) };
    cands.push(c);
    stats.r2Contraction++;
  }
}

// ───────────── homonym sets (rule 3) ─────────────
const setKey = (c: Cand): string => koHomonymSetKey({ lemma: c.lemma, tag: c.tag, ...(c.clf ? { clf: true as const } : {}) });
const rows: Cand[] = [];
{
  const byEtym = new Map<string, Cand>();
  for (const c of cands) {
    if (c.etym !== undefined) {
      const k = `${setKey(c)}\u0000${c.etym}`;
      const same = byEtym.get(k);
      if (same) { stats.mergedSameEtym++; if (same.gloss === undefined && c.gloss !== undefined) same.gloss = c.gloss; if (same.hanja === undefined && c.hanja !== undefined) same.hanja = c.hanja; continue; }
      byEtym.set(k, c);
    }
    rows.push(c);
  }
}
const sets = new Map<string, Cand[]>();
for (const r of rows) (sets.get(setKey(r)) ?? sets.set(setKey(r), []).get(setKey(r))!).push(r);
const homOf = new Map<Cand, number>();
const stateOf = new Map<Cand, 'main' | 'other' | 'balanced'>();
for (const g of sets.values()) {
  if (g.length < 2) continue;
  if (g.every((r) => r.etym !== undefined)) {
    stats.setsNumbered++;
    for (const r of g) { homOf.set(r, r.etym!); stateOf.set(r, 'balanced'); }
    // R2e: the only current entry of a set is its main entry
    const current = g.filter((r) => !r.marked);
    if (ROUND2 && current.length === 1) { stats.r2Main++; for (const r of g) stateOf.set(r, r === current[0] ? 'main' : 'other'); }
  } else stats.setsUnnumbered++;
}

// ───────────── entries, counts, keys ─────────────
const posOf = (e: { tag: string; clf?: boolean }): string => koSharedPos({ tag: e.tag as KoTag, ...(e.clf ? { clf: true as const } : {}) }) ?? e.tag;
const spellingCount = new Map<string, number>();
{
  const pos = new Set(rows.map((r) => `${r.lemma}\u0000${posOf(r)}`));
  for (const k of pos) spellingCount.set(k, priorCount.get(k) ?? 0);
  for (const [k, n] of priorCount) {
    const [lemma, p] = k.split('\u0000');
    if (p !== 'AUX') continue;
    const v = `${lemma}\u0000VERB`; const a = `${lemma}\u0000ADJ`;
    const target = pos.has(v) && pos.has(a) ? ((spellingCount.get(a) ?? 0) > (spellingCount.get(v) ?? 0) ? a : v) : pos.has(v) ? v : pos.has(a) ? a : undefined;
    if (target) spellingCount.set(target, (spellingCount.get(target) ?? 0) + n);
  }
}
// --irr-from: the live lexicon's conjugation class, by headword + class + homonym number (measurement only)
const liveIrr = new Map<string, string>();
if (opt['irr-from']) {
  const man = JSON.parse(fs.readFileSync(path.join(opt['irr-from'], 'manifest.json'), 'utf8')) as { shards: Record<string, { file: string }> };
  for (const s of Object.values(man.shards)) {
    const lex = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(opt['irr-from'], s.file))).toString('utf8')) as KoLexicon;
    for (const list of Object.values(lex.entries)) for (const e of list) if (e.irr) { liveIrr.set(`${e.lemma}\u0000${e.tag}\u0000${e.hom ?? 0}`, e.irr); if (!liveIrr.has(`${e.lemma}\u0000${e.tag}\u0000*`)) liveIrr.set(`${e.lemma}\u0000${e.tag}\u0000*`, e.irr); }
  }
}
let irrCopied = 0;
const lexEntries: KoLexEntry[] = [];
for (const r of rows) {
  const e: KoLexEntry = { lemma: r.lemma, tag: r.tag };
  const h = homOf.get(r);
  if (h !== undefined) { e.hom = h; e.set = stateOf.get(r) ?? 'balanced'; }
  if (r.clf) e.clf = true;
  if (liveIrr.size && (r.tag === 'VV' || r.tag === 'VA')) { const irr = liveIrr.get(`${r.lemma}\u0000${r.tag}\u0000${h ?? 0}`) ?? liveIrr.get(`${r.lemma}\u0000${r.tag}\u0000*`); if (irr) { e.irr = irr as KoLexEntry['irr']; irrCopied++; } }
  if (r.gloss) e.gloss = r.gloss;
  if (r.hanja) e.hanja = r.hanja;
  // the format's count rule: an 'other' entry of a set with a main one carries no count (only R2e makes such sets)
  const n = e.set === 'other' ? 0 : r.tag === 'XR' ? priorCount.get(`${r.lemma}\u0000NOUN`) ?? 0 : spellingCount.get(`${r.lemma}\u0000${posOf(r)}`) ?? 0;
  if (n > 0) e.n = n;
  lexEntries.push(e);
}
const stemKey = (e: KoLexEntry): string => { const end = LANGUAGE.citationEnding[e.tag]; return end && e.lemma.length > end.length && e.lemma.endsWith(end) ? e.lemma.slice(0, -end.length) : e.lemma; };
const orderEntries = (a: KoLexEntry, b: KoLexEntry): number => (b.n ?? 0) - (a.n ?? 0) || (a.hom ?? 0) - (b.hom ?? 0) || cmp(a.tag, b.tag) || cmp(a.lemma, b.lemma);
const keyed = new Map<string, KoLexEntry[]>();
const altKeys = new Map<string, KoLexEntry[]>();
const put = (m: Map<string, KoLexEntry[]>, k: string, e: KoLexEntry): void => { (m.get(k) ?? m.set(k, []).get(k)!).push(e); };
for (const e of lexEntries) {
  put(keyed, stemKey(e), e);
  if (e.hanja && LANGUAGE.altScriptWhole.test(e.hanja)) { const hk = LANGUAGE.key(e.hanja); if (hk !== stemKey(e)) { put(keyed, hk, e); put(altKeys, hk, e); } }
}
for (const list of keyed.values()) list.sort(orderEntries);
const keys = [...keyed.keys()].sort(cmp);

// ───────────── shards: the format's own splitting (as the live builder emits it) ─────────────
const SOURCE: KoLexicon['source'] = {
  label: 'Wiktionary Korean entries, via kaikki.org (GENERAL trial builder)', licence: 'CC BY-SA 4.0 (Wiktionary contributors, via kaikki.org)',
  url: 'https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl', sha256: crypto.createHash('sha256').update(fs.readFileSync(opt.in)).digest('hex'),
  note: `TRIAL general builder, ${ROUND2 ? 'round 2' : 'round 1'}${liveIrr.size ? ', irr copied from the live lexicon' : ''}; counts from UD Korean-Kaist train.`,
};
const LIMIT = 600_000; const MAX_PREFIX = 3; const ID = 'kaikki-ko-lexicon';
const mkLex = (shard: string, theKeys: string[]): KoLexicon => { const entries: Record<string, KoLexEntry[]> = {}; for (const k of theKeys) entries[k] = keyed.get(k)!; return { schema: 1, id: ID, shard, source: SOURCE, built: TODAY, entries }; };
interface ShardOut { prefix: string; file: string; plain: number; gz: number; keys: number; buf: Buffer }
const shardOuts: ShardOut[] = [];
const lettersOf = new Map<string, string>(); for (const k of keys) lettersOf.set(k, LANGUAGE.letters(k));
const emit = (prefix: string, ks: string[]): void => { const plain = JSON.stringify(mkLex(prefix, ks)); const buf = zlib.gzipSync(plain, { level: 9 }); shardOuts.push({ prefix, file: `${prefix}.json.gz`, plain: Buffer.byteLength(plain), gz: buf.length, keys: ks.length, buf }); };
function split(prefix: string, ks: string[], depth: number): void {
  if (Buffer.byteLength(JSON.stringify(mkLex(prefix, ks))) <= LIMIT || depth >= MAX_PREFIX) { emit(prefix, ks); return; }
  const own: string[] = []; const kids = new Map<string, string[]>();
  for (const k of ks) { const l = [...lettersOf.get(k)!]; if (l.length <= depth) own.push(k); else { const p = l.slice(0, depth + 1).join(''); (kids.get(p) ?? kids.set(p, []).get(p)!).push(k); } }
  if (own.length) emit(prefix, own);
  for (const p of [...kids.keys()].sort(cmp)) split(p, kids.get(p)!, depth + 1);
}
{
  const noLetter: string[] = []; const first = new Map<string, string[]>();
  for (const k of keys) { const l = lettersOf.get(k)!; if (!l) noLetter.push(k); else { const f = [...l][0]; (first.get(f) ?? first.set(f, []).get(f)!).push(k); } }
  if (noLetter.length) emit('_', noLetter);
  for (const p of [...first.keys()].sort(cmp)) split(p, first.get(p)!, 1);
}
shardOuts.sort((a, b) => cmp(a.prefix, b.prefix));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const o of shardOuts) fs.writeFileSync(path.join(OUT, o.file), o.buf);
const gz = shardOuts.reduce((s, x) => s + x.gz, 0); const plain = shardOuts.reduce((s, x) => s + x.plain, 0);
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({
  schema: 1, id: ID, built: TODAY, source: SOURCE, shards: Object.fromEntries(shardOuts.map((o) => [o.prefix, { file: o.file, bytes: o.gz, keys: o.keys }])),
  stats: { shards: shardOuts.length, keys: keys.length, entries: lexEntries.length, hanjaKeys: altKeys.size, plainBytes: plain, bytes: gz },
}));
console.log(JSON.stringify({ round: ROUND2 ? 2 : 1, irrCopied, ...stats, entries: lexEntries.length, keys: keys.length, hanjaKeys: altKeys.size, shards: shardOuts.length, ms: Date.now() - started }));
