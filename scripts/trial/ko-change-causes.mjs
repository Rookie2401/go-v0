// TRIAL: groups the first-reading changes dumped by ko-first-reading-diff.mts (--dump) by cause, reading both lexicons. Reads only.
//   node scripts/trial/ko-change-causes.mjs <live folder> <rebuilt folder> <dump.json>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [A, B, DUMP] = process.argv.slice(2);
const SUP = /[⁰¹²³⁴-⁹]+$/u;
const bare = (l) => l.replace(SUP, '');
const POS = { NNG: 'NOUN', NNP: 'PROPN', NP: 'PRON', NR: 'NUM', VV: 'VERB', VA: 'ADJ', VX: 'AUX', VCP: 'AUX', VCN: 'AUX', MM: 'DET', MAG: 'ADV', MAJ: 'CONJ', IC: 'INTJ' };
const posOf = (e) => (e.tag === 'NNB' ? (e.clf ? 'CLF' : 'NOUN') : POS[e.tag] ?? e.tag);
function load(dir) {
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const by = new Map();
  for (const s of Object.values(man.shards)) {
    const l = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, s.file))).toString('utf8'));
    for (const list of Object.values(l.entries)) for (const e of list) { const k = e.lemma; if (!by.has(k)) by.set(k, new Set()); by.get(k).add(e); }
  }
  return by;
}
const L = load(A); const R = load(B);
const { changes } = JSON.parse(fs.readFileSync(DUMP, 'utf8'));
const groups = {}; const ex = {};
const add = (g, note, n) => { groups[g] = (groups[g] ?? 0) + n; (ex[g] ??= []).push([note, n]); };
for (const [note, n] of changes) {
  const m = /^(.*?): (.*?)\|(\S*) → (.*)$/.exec(note);
  if (!m) { add('unparsed', note, n); continue; }
  const [, , xl, xp, rest] = m;
  const y = rest === 'no reading' ? null : rest.split('|');
  const le = [...(L.get(bare(xl)) ?? [])].filter((e) => posOf(e) === xp || (xp === 'AUX' && (e.tag === 'VV' || e.tag === 'VA')));
  const re = [...(R.get(bare(xl)) ?? [])];
  const reSame = re.filter((e) => posOf(e) === xp || (xp === 'AUX' && (e.tag === 'VV' || e.tag === 'VA')));
  if (y && bare(y[0]) === bare(xl) && y[1] === xp) { add(`1 homonym number or state (same headword and part of speech): live ${le.some((e) => e.set === 'main' || e.set === 'other') ? 'main/other set' : 'numbered or unnumbered'}`, note, n); continue; }
  if (le.length && le.every((e) => e.own)) { add('2 live reading is a SUPPLEMENT row (reviewed input lexicon-supplement.json)', note, n); continue; }
  if (xp === 'AUX') { add('3 auxiliary reading (morphology tables) lost: the live headword row is filed differently', note, n); continue; }
  const base = bare(xl).replace(/(하다|되다|시키다|받다|히|적)$/, '');
  if (!le.length && base !== bare(xl) && [...(L.get(base) ?? [])].some((e) => e.own)) { add('2b live reading is DERIVED from a supplement row (X하다/X되다 of a supplement noun)', note, n); continue; }
  if (!le.length && base !== bare(xl) && [...(L.get(base) ?? [])].some((e) => e.hada) && ![...(R.get(base) ?? [])].length) { add('5b live reading is derived (X하다) from a noun the rebuild lacks', note, n); continue; }
  if (!le.length) { add('9 live reading not from a shard row (core-only, hand table or fused form)', note, n); continue; }
  if (!reSame.length && re.length) { add(`4 rebuild has the headword only under another class (live ${[...new Set(le.map((e) => e.tag))].join(',')}; rebuild ${[...new Set(re.map((e) => e.tag))].join(',')})`, note, n); continue; }
  if (!re.length) { add('5 headword absent from the rebuild (dropped by a live-only rule, or a form-of entry live keeps)', note, n); continue; }
  if (le.some((e) => e.irr) && reSame.every((e) => !e.irr)) { add('6 conjugation class (irr) missing in the rebuild', note, n); continue; }
  if (y && bare(y[0]) === bare(xl)) { add('7 same headword, the rebuild ranks another class first (counts or class split)', note, n); continue; }
  add('8 other (same rows; another headword wins: counts, glosses or class elsewhere)', note, n);
}
const total = Object.values(groups).reduce((a, b) => a + b, 0);
console.log(`changed or lost tokens: ${total}`);
for (const g of Object.keys(groups).sort()) {
  console.log(`${g}: ${groups[g]} (${((100 * groups[g]) / total).toFixed(1)} %)`);
  for (const [note, n] of ex[g].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`    ${n}× ${note}`);
}
