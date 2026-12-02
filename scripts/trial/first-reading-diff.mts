/// <reference types="node" />
/**
 * TRIAL: runs the Russian analyser over the same sentences with two charts and counts the word tokens whose FIRST confirmed reading
 * (headword and part of speech: what a learner's history is filed under) differs. Reads only.
 *   npx vite-node --config scripts/vite.config.ts scripts/trial/first-reading-diff.mts -- <chart A> <chart B> <conllu> [<conllu> …]
 * The compiled core is NOT installed, so each run reads its chart only.
 */
import fs from 'node:fs';
import type { AnalysisCandidate, RawToken } from '../../src/core';
import { resetRussianIndexes } from '../../src/adapters/russian/index-store';
import { createRussianShardLoader } from '../../src/adapters/russian/shards';
import { ruAnalyze } from '../../src/adapters/russian/sentence';
import { ruKey, ruTokenize } from '../../src/adapters/russian/text';

const [A, B, ...files] = process.argv.slice(2).filter((a) => a !== '--');
const disk = {
  fetchJson: async (p: string): Promise<unknown> => JSON.parse(fs.readFileSync(p, 'utf8')) as unknown,
  fetchBytes: async (p: string): Promise<Uint8Array> => new Uint8Array(fs.readFileSync(p)),
};
const texts: string[] = [];
for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n')) if (line.startsWith('# text = ')) texts.push(line.slice(9));

type First = string | null;
async function run(base: string): Promise<First[][]> {
  resetRussianIndexes();
  const loader = await createRussianShardLoader(disk, { base, maxLoaded: 1000 });
  const out: First[][] = [];
  for (const text of texts) {
    const tokens: RawToken[] = ruTokenize(text);
    await loader.ensure(tokens.filter((t) => t.isWord).map((t) => t.normalized));
    const analysed = (await ruAnalyze(tokens)) as Array<{ token: RawToken; candidates: AnalysisCandidate[] }>;
    out.push(analysed.filter((a) => a.token.isWord).map((a) => {
      const c = a.candidates.find((x) => !(x as { unconfirmed?: boolean }).unconfirmed && x.lemma);
      return c ? `${ruKey(String(c.lemma))}|${c.pos ?? ''}` : null;
    }));
  }
  return out;
}

const a = await run(A);
const b = await run(B);
let tokens = 0, same = 0, bothNone = 0, diff = 0, lostB = 0, gainedB = 0, posOnly = 0, lemmaDiff = 0;
const ex = new Map<string, number>();
for (let i = 0; i < texts.length; i++) {
  const words = ruTokenize(texts[i]).filter((t) => t.isWord);
  for (let j = 0; j < words.length; j++) {
    tokens++;
    const x = a[i][j], y = b[i][j];
    if (x === y) { if (x === null) bothNone++; else same++; continue; }
    if (x === null) { gainedB++; continue; }
    const note = `${words[j].normalized}: ${x} → ${y ?? 'no reading'}`;
    ex.set(note, (ex.get(note) ?? 0) + 1);
    if (y === null) { lostB++; continue; }
    diff++;
    if (x.split('|')[0] === y.split('|')[0]) posOnly++; else lemmaDiff++;
  }
}
const pct = (n: number): string => `${((100 * n) / tokens).toFixed(2)} %`;
console.log(JSON.stringify({ sentences: texts.length, wordTokens: tokens, sameFirstReading: `${same} (${pct(same)})`, neitherReads: `${bothNone} (${pct(bothNone)})`,
  differentFirstReading: `${diff} (${pct(diff)})`, ofThoseSameHeadwordOtherPartOfSpeech: posOnly, ofThoseOtherHeadword: lemmaDiff,
  readByAButNotB: `${lostB} (${pct(lostB)})`, readByBButNotA: `${gainedB} (${pct(gainedB)})` }, null, 1));
console.log('commonest changes:');
for (const [t, n] of [...ex].sort((p, q) => q[1] - p[1]).slice(0, 40)) console.log(`  ${n}× ${t}`);
