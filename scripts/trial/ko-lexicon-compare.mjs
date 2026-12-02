// TRIAL: compares two Korean stem lexicons (shard folders) entry by entry. Reads only; prints JSON to stdout.
//   node scripts/trial/ko-lexicon-compare.mjs <live folder> <rebuilt folder> [docs/korean]
// Identities: headword + class (tag, and clf for a counter) = a LEXEME; + homonym number = an ENTRY.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [A, B, DOCS = 'docs/korean'] = process.argv.slice(2);
const PRED = new Set(['VV', 'VA', 'VX', 'VCP', 'VCN']);
const stemKey = (e) => (PRED.has(e.tag) && e.lemma.length > 1 && e.lemma.endsWith('다') ? e.lemma.slice(0, -1) : e.lemma);
const cls = (e) => `${e.tag}${e.clf ? '+clf' : ''}`;
const lex = (e) => `${e.lemma}|${cls(e)}`;
const ent = (e) => `${lex(e)}|${e.hom ?? 0}`;

function load(dir) {
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const entries = []; const keys = new Set(); const hanjaKeys = new Set();
  for (const s of Object.values(man.shards)) {
    const l = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, s.file))).toString('utf8'));
    for (const [k, list] of Object.entries(l.entries)) {
      keys.add(k);
      for (const e of list) { if (stemKey(e) === k) entries.push(e); else hanjaKeys.add(k); }
    }
  }
  return { entries, keys, hanjaKeys };
}
const L = load(A); const R = load(B);
const by = (list, f) => { const m = new Map(); for (const e of list) (m.get(f(e)) ?? m.set(f(e), []).get(f(e))).push(e); return m; };
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(2)} %` : '-');
const inc = (m, k, n = 1) => { m[k] = (m[k] ?? 0) + n; };
const maxN = (list) => list.reduce((t, e) => Math.max(t, e.n ?? 0), 0);

function overlap(f, label) {
  const lm = by(L.entries, f); const rm = by(R.entries, f);
  const both = [...lm.keys()].filter((k) => rm.has(k));
  const onlyL = [...lm.keys()].filter((k) => !rm.has(k));
  const onlyR = [...rm.keys()].filter((k) => !lm.has(k));
  const byClass = (ks, m) => { const o = {}; for (const k of ks) inc(o, cls(m.get(k)[0])); return Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1])); };
  const tokens = (ks, m) => ks.reduce((t, k) => t + maxN(m.get(k)), 0);
  const ex = (ks, m) => ks.map((k) => [k, maxN(m.get(k))]).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${k}${n ? ` (n ${n})` : ''}${m.get(k)[0].gloss ? ` "${m.get(k)[0].gloss.slice(0, 30)}"` : ''}${m.get(k)[0].own ? ' [supplement]' : ''}`);
  return {
    label, live: lm.size, rebuild: rm.size, both: both.length, liveAlsoInRebuild: pct(both.length, lm.size), onlyLive: onlyL.length, onlyRebuild: onlyR.length,
    onlyLiveByClass: byClass(onlyL, lm), onlyRebuildByClass: byClass(onlyR, rm), onlyLiveTrainCount: tokens(onlyL, lm), onlyRebuildTrainCount: tokens(onlyR, rm),
    onlyLiveExamples: ex(onlyL, lm), onlyRebuildExamples: ex(onlyR, rm),
  };
}

const out = { liveEntries: L.entries.length, rebuildEntries: R.entries.length };
out.lexemes = overlap(lex, 'headword + class');
out.entries = overlap(ent, 'headword + class + homonym number');
out.headwords = overlap((e) => e.lemma, 'headword only');

// headwords in both whose set of classes differs
{
  const lm = by(L.entries, (e) => e.lemma); const rm = by(R.entries, (e) => e.lemma);
  let both = 0, differ = 0; const ex = [];
  for (const [k, l] of lm) { const r = rm.get(k); if (!r) continue; both++; const a = [...new Set(l.map(cls))].sort().join(','); const b = [...new Set(r.map(cls))].sort().join(','); if (a !== b) { differ++; ex.push([`${k}: ${a} → ${b}`, maxN(l)]); } }
  out.classDiffers = { headwordsInBoth: both, classSetDiffers: differ, pct: pct(differ, both), examples: ex.sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s, n]) => `${s} (n ${n})`) };
}
// lexemes in both: homonym numbering differs (the multiset of numbers)
{
  const lm = by(L.entries, lex); const rm = by(R.entries, lex);
  let both = 0, differ = 0, liveNumbered = 0, rebNumbered = 0; const kinds = {}; const ex = [];
  for (const [k, l] of lm) {
    const r = rm.get(k); if (!r) continue; both++;
    const a = l.map((e) => e.hom ?? 0).sort((x, y) => x - y).join(','); const b = r.map((e) => e.hom ?? 0).sort((x, y) => x - y).join(',');
    if (l.some((e) => e.hom)) liveNumbered++; if (r.some((e) => e.hom)) rebNumbered++;
    if (a !== b) { differ++; const kind = l.length !== r.length ? (l.length > r.length ? 'live has more entries' : 'rebuild has more entries') : l.some((e) => (e.hom ?? 0) >= 50) ? 'live number assigned (>=50) or supplement' : 'same count, other numbers'; inc(kinds, kind); ex.push([`${k}: [${a}] → [${b}]`, maxN(l)]); }
  }
  out.homDiffers = { lexemesInBoth: both, liveNumbered, rebuildNumbered: rebNumbered, numbersDiffer: differ, pct: pct(differ, both), kinds, examples: ex.sort((a, b) => b[1] - a[1]).slice(0, 20).map(([s, n]) => `${s} (n ${n})`) };
}
// entries in both (headword + class + number): fields
{
  const rm = new Map(R.entries.map((e) => [ent(e), e]));
  const f = { both: 0, irrDiffers: 0, irrLiveSetRebuildNot: 0, glossDiffers: 0, glossDiffersCaseSpace: 0, glossLiveOwn: 0, hanjaDiffers: 0, nDiffers: 0, setDiffers: 0, predicatesInBoth: 0 };
  const irrKinds = {}; const setKinds = {}; const gEx = []; const nEx = [];
  for (const e of L.entries) {
    const r = rm.get(ent(e)); if (!r) continue; f.both++;
    if (e.tag === 'VV' || e.tag === 'VA') { f.predicatesInBoth++; if ((e.irr ?? '') !== (r.irr ?? '')) { f.irrDiffers++; if (e.irr && !r.irr) f.irrLiveSetRebuildNot++; inc(irrKinds, `${e.irr ?? 'none'} → ${r.irr ?? 'none'}`); } }
    if ((e.gloss ?? '') !== (r.gloss ?? '')) { f.glossDiffers++; if (e.glossOwn) f.glossLiveOwn++; if ((e.gloss ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') !== (r.gloss ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')) f.glossDiffersCaseSpace++; gEx.push([`${ent(e)}: "${e.gloss ?? ''}" → "${r.gloss ?? ''}"`, e.n ?? 0]); }
    if ((e.hanja ?? '') !== (r.hanja ?? '')) f.hanjaDiffers++;
    if ((e.n ?? 0) !== (r.n ?? 0)) { f.nDiffers++; nEx.push([`${ent(e)}: ${e.n ?? 0} → ${r.n ?? 0}`, e.n ?? 0]); }
    if ((e.set ?? '') !== (r.set ?? '')) { f.setDiffers++; inc(setKinds, `${e.set ?? 'none'} → ${r.set ?? 'none'}`); }
  }
  out.sharedEntryFields = { ...f, irrKinds, setKinds, glossExamples: gEx.sort((a, b) => b[1] - a[1]).slice(0, 15).map((x) => x[0]), nExamples: nEx.sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]) };
}
// keys
const setOv = (a, b) => { let both = 0; for (const k of a) if (b.has(k)) both++; return { live: a.size, rebuild: b.size, both, liveAlsoInRebuild: pct(both, a.size), onlyLive: a.size - both, onlyRebuild: b.size - both }; };
out.keys = setOv(L.keys, R.keys);
out.hanjaKeys = setOv(L.hanjaKeys, R.hanjaKeys);
// live-only fields the general builder does not fill
{
  const c = {}; for (const e of L.entries) for (const k of ['irr', 'pron', 'voice', 'related', 'hada', 'multi', 'bound', 'own', 'glossOwn', 'set', 'hanja', 'gloss', 'n', 'hom', 'clf']) if (e[k] !== undefined) inc(c, k);
  const d = {}; for (const e of R.entries) for (const k of ['irr', 'pron', 'voice', 'related', 'hada', 'multi', 'bound', 'own', 'glossOwn', 'set', 'hanja', 'gloss', 'n', 'hom', 'clf']) if (e[k] !== undefined) inc(d, k);
  out.fieldsFilled = { live: c, rebuild: d };
  const t = {}; for (const e of L.entries) if (e.set) inc(t, e.set); out.liveSetStates = t;
}
// reviewed inputs: what they touch, counted from the files and from this comparison
if (fs.existsSync(path.join(DOCS, 'homonym-decisions.json'))) {
  const dec = JSON.parse(fs.readFileSync(path.join(DOCS, 'homonym-decisions.json'), 'utf8')).sets;
  const ov = JSON.parse(fs.readFileSync(path.join(DOCS, 'gloss-overrides.json'), 'utf8')).entries;
  const posOf = (e) => ({ NNG: 'NOUN', NNB: e.clf ? 'CLF' : 'NOUN', NNP: 'PROPN', NP: 'PRON', NR: 'NUM', VV: 'VERB', VA: 'ADJ', MM: 'DET', MAG: 'ADV', MAJ: 'CONJ', IC: 'INTJ' }[e.tag] ?? e.tag);
  const liveBySet = by(L.entries, (e) => `${e.lemma}|${posOf(e)}`);
  const decEntries = dec.reduce((t, d) => t + (liveBySet.get(`${d.lemma}|${d.pos}`)?.length ?? 0), 0);
  const decStates = {}; for (const d of dec) inc(decStates, d.state);
  const rm = new Map(R.entries.map((e) => [ent(e), e]));
  const ovHit = ov.map((o) => (liveBySet.get(`${o.lemma}|${o.pos}`) ?? []).find((e) => (e.hom ?? 0) === (o.hom ?? 0))).filter(Boolean);
  const ovInRebuild = ovHit.filter((e) => rm.has(ent(e)));
  const ovSameGlossInRebuild = ovInRebuild.filter((e) => rm.get(ent(e)).gloss === e.gloss).length;
  const decMainSets = dec.filter((d) => d.state === 'main');
  const decN = dec.reduce((t, d) => t + maxN(liveBySet.get(`${d.lemma}|${d.pos}`) ?? []), 0);
  out.reviewed = {
    homonymDecisions: { sets: dec.length, states: decStates, liveEntriesInThoseSets: decEntries, mainSets: decMainSets.length, trainCountOfThoseSpellings: decN },
    glossOverrides: { lines: ov.length, own: ov.filter((o) => o.own).length, matchLiveEntry: ovHit.length, ofThoseInRebuild: ovInRebuild.length, rebuildGlossEqualsOverride: ovSameGlossInRebuild },
  };
}
console.log(JSON.stringify(out, null, 1));
