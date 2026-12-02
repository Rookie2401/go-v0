// TRIAL: compares two Russian charts in the shard format (the live one and a rebuild). Reads only; prints figures and samples.
//   node scripts/trial/chart-compare.mjs <live folder> <rebuilt folder> [<UD .conllu for weighting>] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [A, B, CONLLU] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : undefined;

function load(dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const forms = new Map();   // key → [{ id, code }]
  const lemmas = new Map();  // id → row [head, gloss, pos, lex, count, partners?]
  for (const s of Object.values(manifest.shards)) {
    const raw = fs.readFileSync(path.join(dir, s.file));
    const idx = JSON.parse((raw[0] === 0x1f && raw[1] === 0x8b ? zlib.gunzipSync(raw) : raw).toString('utf8'));
    for (const [id, row] of Object.entries(idx.lemmas)) lemmas.set(id, row);
    for (const [key, rows] of Object.entries(idx.forms)) {
      const list = forms.get(key) ?? [];
      for (const r of rows) list.push({ id: idx.lemmaIds[r[0]], code: idx.codes[r[1]] });
      forms.set(key, list);
    }
  }
  return { manifest, forms, lemmas };
}
/** What a learner's history is filed under: the headword's key and the part of speech (the homograph number is not part of it). */
const identity = (id) => id.split('|').slice(0, 2).join('|');
const pct = (n, d) => (d ? `${((100 * n) / d).toFixed(2)} %` : 'n/a');
const num = (n) => n.toLocaleString('en-US');
const sample = (arr, n = 8) => arr.slice(0, n);

const a = load(A);
const b = load(B);
const out = {};
const say = (k, v) => { out[k] = v; console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };

// ── lexemes
const idA = new Set([...a.lemmas.keys()].map(identity));
const idB = new Set([...b.lemmas.keys()].map(identity));
const onlyA = [...idA].filter((x) => !idB.has(x));
const onlyB = [...idB].filter((x) => !idA.has(x));
say('lexemes (headword + part of speech) in the live chart', num(idA.size));
say('lexemes in the rebuilt chart', num(idB.size));
say('lexemes in both', `${num(idA.size - onlyA.length)} (${pct(idA.size - onlyA.length, idA.size)} of live)`);
say('lexemes only in live', `${num(onlyA.length)}; by part of speech ${JSON.stringify(countBy(onlyA.map((x) => x.split('|')[1])))}; e.g. ${sample(onlyA, 12).join(', ')}`);
say('lexemes only in the rebuild', `${num(onlyB.length)}; by part of speech ${JSON.stringify(countBy(onlyB.map((x) => x.split('|')[1])))}; e.g. ${sample(onlyB, 12).join(', ')}`);
function countBy(xs) { const m = {}; for (const x of xs) m[x] = (m[x] ?? 0) + 1; return Object.fromEntries(Object.entries(m).sort((p, q) => q[1] - p[1])); }

// the same word under another part of speech on the other side (a relabelled lexeme, the case that orphans a history)
const keysOfB = new Map(); for (const x of idB) { const [k, p] = x.split('|'); (keysOfB.get(k) ?? keysOfB.set(k, []).get(k)).push(p); }
const keysOfA = new Map(); for (const x of idA) { const [k, p] = x.split('|'); (keysOfA.get(k) ?? keysOfA.set(k, []).get(k)).push(p); }
const relabelled = onlyA.filter((x) => keysOfB.has(x.split('|')[0])).map((x) => `${x} → ${keysOfB.get(x.split('|')[0]).join('/')}`);
const gone = onlyA.filter((x) => !keysOfB.has(x.split('|')[0]));
say('  of those only in live: the same headword exists in the rebuild under another part of speech', `${num(relabelled.length)}; e.g. ${sample(relabelled, 12).join(', ')}`);
say('  of those only in live: the headword is not in the rebuild at all', `${num(gone.length)}; e.g. ${sample(gone, 12).join(', ')}`);

// headword spelling and lexeme features of the shared lexemes (first entry of each identity on both sides)
const firstRow = (m) => { const r = new Map(); for (const [id, row] of m) { const k = identity(id); if (!r.has(k) || id === k) r.set(k, row); } return r; };
const rowA = firstRow(a.lemmas), rowB = firstRow(b.lemmas);
let headDiff = [], lexDiff = [], glossDiff = 0, countDiff = 0, shared = 0;
for (const [k, ra] of rowA) { const rb = rowB.get(k); if (!rb) continue; shared++; if (ra[0] !== rb[0]) headDiff.push(`${ra[0]} / ${rb[0]}`); if (ra[3] !== rb[3]) lexDiff.push(`${k}: "${ra[3]}" / "${rb[3]}"`); if (ra[1] !== rb[1]) glossDiff++; if (ra[4] !== rb[4]) countDiff++; }
say('shared lexemes whose headword is written differently (stress included)', `${num(headDiff.length)} of ${num(shared)}; e.g. ${sample(headDiff, 8).join(', ')}`);
say('shared lexemes whose own features differ (gender, animacy, aspect …)', `${num(lexDiff.length)} of ${num(shared)} (${pct(lexDiff.length, shared)}); e.g. ${sample(lexDiff, 8).join('; ')}`);
say('shared lexemes whose short gloss differs / whose frequency count differs', `${num(glossDiff)} / ${num(countDiff)}`);

// homograph numbering (за́мок, замо́к): ids with |2, |3
const numbered = (m) => [...m.keys()].filter((id) => id.split('|').length > 2).length;
say('entries that are a second or later homograph (id ends |2, |3 …): live / rebuild', `${num(numbered(a.lemmas))} / ${num(numbered(b.lemmas))}`);

// ── forms
const kA = a.forms, kB = b.forms;
let both = 0, keyOnlyA = [], keyOnlyB = [];
for (const k of kA.keys()) (kB.has(k) ? both++ : keyOnlyA.push(k));
for (const k of kB.keys()) if (!kA.has(k)) keyOnlyB.push(k);
say('written forms (keys): live / rebuild / in both', `${num(kA.size)} / ${num(kB.size)} / ${num(both)} (${pct(both, kA.size)} of live)`);
say('forms only in live', `${num(keyOnlyA.length)}; e.g. ${sample(keyOnlyA, 14).join(', ')}`);
say('forms only in the rebuild', `${num(keyOnlyB.length)}; e.g. ${sample(keyOnlyB, 14).join(', ')}`);

// for a form in both: do the two charts say it belongs to the same lexemes? and with the same labels?
const idsOf = (rows) => new Set(rows.map((r) => identity(r.id)));
const triplesOf = (rows) => new Set(rows.map((r) => `${identity(r.id)}#${r.code}`));
let sameLex = 0, liveMore = 0, rebuildMore = 0, differ = 0, sameAll = 0;
const exDiffer = [], exLiveMore = [], exRebuildMore = [], exLabel = [];
for (const [k, ra] of kA) {
  const rb = kB.get(k); if (!rb) continue;
  const ia = idsOf(ra), ib = idsOf(rb);
  const aInB = [...ia].every((x) => ib.has(x)), bInA = [...ib].every((x) => ia.has(x));
  if (aInB && bInA) { sameLex++; const ta = triplesOf(ra), tb = triplesOf(rb); if (ta.size === tb.size && [...ta].every((x) => tb.has(x))) sameAll++; else if (exLabel.length < 10) exLabel.push(`${k}: live [${[...ta].filter((x) => !tb.has(x)).slice(0, 2).join(' ; ')}] rebuild [${[...tb].filter((x) => !ta.has(x)).slice(0, 2).join(' ; ')}]`); }
  else if (bInA) { liveMore++; if (exLiveMore.length < 10) exLiveMore.push(`${k}: +${[...ia].filter((x) => !ib.has(x)).join(',')}`); }
  else if (aInB) { rebuildMore++; if (exRebuildMore.length < 10) exRebuildMore.push(`${k}: +${[...ib].filter((x) => !ia.has(x)).join(',')}`); }
  else { differ++; if (exDiffer.length < 10) exDiffer.push(`${k}: live ${[...ia].join(',')} / rebuild ${[...ib].join(',')}`); }
}
say('forms in both that both charts give to the SAME lexemes', `${num(sameLex)} (${pct(sameLex, both)})`);
say('  of those, with exactly the same grammatical labels too', `${num(sameAll)} (${pct(sameAll, both)} of forms in both); differing e.g. ${exLabel.slice(0, 4).join(' || ')}`);
say('forms where live knows a lexeme the rebuild does not', `${num(liveMore)} (${pct(liveMore, both)}); e.g. ${exLiveMore.join('; ')}`);
say('forms where the rebuild knows a lexeme live does not', `${num(rebuildMore)} (${pct(rebuildMore, both)}); e.g. ${exRebuildMore.join('; ')}`);
say('forms the two charts give to different lexemes', `${num(differ)} (${pct(differ, both)}); e.g. ${exDiffer.join('; ')}`);

// ── weighted by running text: every word token of a treebank file (used only to count, nothing is copied)
if (CONLLU) {
  const key = (s) => s.toLowerCase().normalize('NFD').replace(/[́̀]/g, '').normalize('NFC');
  const yo = (m) => { const r = new Map(); for (const k of m.keys()) if (k.includes('ё')) { const f = k.replace(/ё/g, 'е'); (r.get(f) ?? r.set(f, []).get(f)).push(k); } return r; };
  const yoA = yo(kA), yoB = yo(kB);
  const read = (m, y, k) => { const rows = [...(m.get(k) ?? [])]; if (!k.includes('ё')) for (const k2 of y.get(k) ?? []) rows.push(...m.get(k2)); return rows; };
  let tokens = 0, inA = 0, inB = 0, same = 0, diff = 0, onlyInA = 0, onlyInB = 0; const ex = new Map();
  for (const line of fs.readFileSync(CONLLU, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const c = line.split('\t');
    if (c.length < 5 || !/^\d+$/.test(c[0]) || ['PUNCT', 'SYM', 'X', 'NUM'].includes(c[3]) || !/[а-яё]/i.test(c[1])) continue;
    tokens++;
    const k = key(c[1]);
    const ra = read(kA, yoA, k), rb = read(kB, yoB, k);
    if (ra.length) inA++; if (rb.length) inB++;
    if (ra.length && !rb.length) { onlyInA++; ex.set(`live only: ${k}`, (ex.get(`live only: ${k}`) ?? 0) + 1); continue; }
    if (!ra.length && rb.length) { onlyInB++; continue; }
    if (!ra.length) continue;
    const ia = idsOf(ra), ib = idsOf(rb);
    if (ia.size === ib.size && [...ia].every((x) => ib.has(x))) same++; else { diff++; const t = `${k}: live ${[...ia].join(',')} / rebuild ${[...ib].join(',')}`; ex.set(t, (ex.get(t) ?? 0) + 1); }
  }
  say(`running text (${path.basename(CONLLU)}): word tokens`, num(tokens));
  say('  tokens the live chart reads / the rebuild reads', `${num(inA)} (${pct(inA, tokens)}) / ${num(inB)} (${pct(inB, tokens)})`);
  say('  tokens both read and give to the same lexemes', `${num(same)} (${pct(same, tokens)} of all tokens)`);
  say('  tokens both read but give to different sets of lexemes', `${num(diff)} (${pct(diff, tokens)})`);
  say('  tokens only live reads / only the rebuild reads', `${num(onlyInA)} (${pct(onlyInA, tokens)}) / ${num(onlyInB)} (${pct(onlyInB, tokens)})`);
  say('  commonest differences in running text', [...ex].sort((p, q) => q[1] - p[1]).slice(0, 25).map(([t, n]) => `${n}× ${t}`));
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
