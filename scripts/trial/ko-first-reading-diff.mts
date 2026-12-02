/// <reference types="node" />
/**
 * TRIAL: runs the registered Korean adapter (tokenize + analyze, as ko-eval's adapter mode) over the same sentences with two stem lexicons
 * and counts the word tokens whose FIRST confirmed reading (the lemma string, homonym number included, and the shared part of speech: what
 * a learner's history is filed under) differs. Reads only; prints to stdout.
 *   npx vite-node --config scripts/vite.config.ts scripts/trial/ko-first-reading-diff.mts -- <lexicon A> <lexicon B> <conllu> [--cap N] [--core] [--dump <file under tmp-mem>]
 * The compiled core is NOT installed unless --core is given. Unit: the adapter's word tokens (koTokenize, isWord: one per Hangul/Hanja
 * piece of an 어절).
 */
import fs from 'node:fs';
import type { AnalysisCandidate, RawToken } from '../../src/core';
import { installKoreanLexicon, installedKoreanLexicons, koBareLemma, uninstallKoreanLexicon } from '../../src/adapters/korean/index-store';
import { createKoreanShardLoader } from '../../src/adapters/korean/shards';
import { KO_CORE } from '../../src/adapters/korean/generated/core';

const raw = process.argv.slice(2).filter((a) => a !== '--');
const flags = new Set(raw.filter((a) => a === '--core'));
const capAt = raw.indexOf('--cap');
const CAP = capAt >= 0 ? Number(raw[capAt + 1]) : 0;
const dumpAt = raw.indexOf('--dump');
const DUMP = dumpAt >= 0 ? raw[dumpAt + 1] : undefined;
if (DUMP && !DUMP.split('\\').join('/').includes('tmp-mem')) { console.error('--dump must be under a tmp-mem folder'); process.exit(1); }
const pos = raw.filter((a, i) => !a.startsWith('--') && !(capAt >= 0 && i === capAt + 1) && !(dumpAt >= 0 && i === dumpAt + 1));
const [A, B, ...files] = pos;
const mod = await import('../../src/adapters/ko');
const adapter = mod.koAdapter;
uninstallKoreanLexicon('ko-core');
if (flags.has('--core')) installKoreanLexicon(KO_CORE);
const disk = {
  fetchJson: async (p: string): Promise<unknown> => JSON.parse(fs.readFileSync(p, 'utf8')) as unknown,
  fetchBytes: async (p: string): Promise<Uint8Array> => new Uint8Array(fs.readFileSync(decodeURIComponent(p))),
};
let texts: string[] = [];
for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n')) if (line.startsWith('# text = ')) texts.push(line.slice(9).replace(/\r$/, ''));
if (CAP > 0) texts = texts.slice(0, CAP);

type First = string | null;
async function run(base: string): Promise<First[][]> {
  uninstallKoreanLexicon('kaikki-ko-lexicon');
  const loader = await createKoreanShardLoader(disk, { base, maxLoaded: 1000 });
  const out: First[][] = [];
  for (const text of texts) {
    const tokens: RawToken[] = adapter.tokenize(text);
    await loader.ensure(tokens.filter((t) => t.isWord).map((t) => t.normalized));
    const analysed = adapter.analyze(tokens) as Array<{ token: RawToken; candidates: AnalysisCandidate[] }>;
    out.push(analysed.filter((a) => a.token.isWord).map((a) => {
      const c = a.candidates.find((x) => !(x as { unconfirmed?: boolean }).unconfirmed && x.lemma);
      return c ? `${String(c.lemma)}|${c.pos ?? ''}` : null;
    }));
  }
  console.error(`${base}: installed ${installedKoreanLexicons().length} lexicons/shards`);
  return out;
}

const t0 = Date.now();
const a = await run(A);
const b = await run(B);
let tokens = 0, same = 0, bothNone = 0, diff = 0, lostB = 0, gainedB = 0, posOnly = 0, homOnly = 0, lemmaDiff = 0;
const ex = new Map<string, number>();
const gained = new Map<string, number>();
for (let i = 0; i < texts.length; i++) {
  const words = adapter.tokenize(texts[i]).filter((t) => t.isWord);
  for (let j = 0; j < words.length; j++) {
    tokens++;
    const x = a[i][j], y = b[i][j];
    if (x === y) { if (x === null) bothNone++; else same++; continue; }
    if (x === null) { gainedB++; const n = `${words[j].normalized}: no reading → ${y}`; gained.set(n, (gained.get(n) ?? 0) + 1); continue; }
    const note = `${words[j].normalized}: ${x} → ${y ?? 'no reading'}`;
    ex.set(note, (ex.get(note) ?? 0) + 1);
    if (y === null) { lostB++; continue; }
    diff++;
    const [xl, xp] = x.split('|'); const [yl, yp] = y.split('|');
    if (koBareLemma(xl) !== koBareLemma(yl)) lemmaDiff++;
    else if (xp !== yp) posOnly++;
    else homOnly++;
  }
}
const pct = (n: number): string => `${((100 * n) / tokens).toFixed(2)} %`;
console.log(JSON.stringify({ sentences: texts.length, cap: CAP || 'none', core: flags.has('--core'), wordTokens: tokens, sameFirstReading: `${same} (${pct(same)})`, neitherReads: `${bothNone} (${pct(bothNone)})`,
  differentFirstReading: `${diff} (${pct(diff)})`, ofThoseSameHeadwordOtherPartOfSpeech: posOnly, ofThoseSameHeadwordAndPosOtherHomonymNumber: homOnly, ofThoseOtherHeadword: lemmaDiff,
  readByAButNotB: `${lostB} (${pct(lostB)})`, readByBButNotA: `${gainedB} (${pct(gainedB)})`, seconds: Math.round((Date.now() - t0) / 1000) }, null, 1));
if (DUMP) fs.writeFileSync(DUMP, JSON.stringify({ changes: [...ex], gained: [...gained] }));
console.log('commonest changes (A → B):');
for (const [t, n] of [...ex].sort((p, q) => q[1] - p[1]).slice(0, 60)) console.log(`  ${n}× ${t}`);
console.log('commonest gained by B:');
for (const [t, n] of [...gained].sort((p, q) => q[1] - p[1]).slice(0, 15)) console.log(`  ${n}× ${t}`);
