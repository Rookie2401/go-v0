/// <reference types="node" />
/**
 * Reads the LANGUAGE STORE through the applications' own readers, and compares what they say with what they say from the original
 * folders. Reads only.
 *
 *   npx vite-node --config scripts/vite.config.ts scripts/store-read-check.mts -- --store <folder or https address/> --original <folder>
 *
 * A folder is served from this machine for the length of the run (127.0.0.1, an unused port); an https address is read as it is, so
 * the same check runs against the published Store. For each language with a dictionary, one common word is looked up with the pack
 * runtime (packages/language-packs/src/runtime.ts `createPackRuntime().gloss`), the reader GoLearn and GoReview use; for Russian the
 * word chart is read through its shard loader. The two sides must give the same answers, and the Store side must ask only for paths
 * under dict/ and lexicon/.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createPackRuntime } from '../packages/language-packs/src/runtime';
import { packFor } from '../packages/language-packs/src/registry';
import { lookupRussianForm, resetRussianIndexes } from '../src/adapters/russian/index-store';
import { createRussianShardLoader } from '../src/adapters/russian/shards';

const args = process.argv.slice(2).filter((a) => a !== '--');
const opt = (n: string): string | undefined => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const STORE = opt('store'), ORIGINAL = opt('original');
if (!STORE || !ORIGINAL) { console.error('needs --store and --original'); process.exit(1); }

const WORDS: Array<[lang: string, lemma: string, pos: string]> = [
  ['sq', 'shtëpi', 'NOUN'], ['de', 'Haus', 'NOUN'], ['es', 'casa', 'NOUN'], ['fr', 'maison', 'NOUN'], ['hi', 'घर', 'NOUN'], ['th', 'บ้าน', 'NOUN'],
  ['la', 'domus', 'NOUN'], ['he', 'בית', 'NOUN'], ['nb', 'hus', 'NOUN'], ['nn', 'hus', 'NOUN'], ['ru', 'книга', 'NOUN'], ['ko', '집', 'NOUN'], ['ar', 'بيت', 'NOUN'],
];

/** Serves a folder on 127.0.0.1 and gives its address; an address is passed through. */
async function baseOf(where: string): Promise<{ base: string; close: () => void }> {
  if (/^https?:\/\//.test(where)) return { base: where.endsWith('/') ? where : `${where}/`, close: () => undefined };
  const root = path.resolve(where);
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; res.end('not found'); return; }
    res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  return { base: `http://127.0.0.1:${port}/`, close: () => server.close() };
}

async function read(where: string): Promise<{ answers: Record<string, unknown>; asked: string[] }> {
  const { base, close } = await baseOf(where);
  const asked: string[] = [];
  const counting = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    asked.push(url.startsWith(base) ? url.slice(base.length) : url);
    return fetch(input, init);
  }) as typeof fetch;
  const answers: Record<string, unknown> = {};
  try {
    for (const [lang, lemma, pos] of WORDS) {
      const manifest = packFor(lang);
      if (!manifest) { answers[`${lang}:${lemma}`] = 'no pack'; continue; }
      const runtime = createPackRuntime(manifest, { fetch: counting, baseUrl: base });
      answers[`${lang}:${lemma}`] = (await runtime.gloss(lemma, pos)) ?? null;
      // the whole entry (card level 2): read from full/, whose shards may be stored packed (the manifest says) or plain
      const entry = await runtime.entry(lemma, pos);
      answers[`${lang}:${lemma} (whole entry)`] = entry ? { records: entry.records.length, sha: crypto.createHash('sha256').update(JSON.stringify(entry.records)).digest('hex').slice(0, 16), attribution: entry.attribution } : null;
    }
    // a word chart, through its own loader
    resetRussianIndexes();
    const src = {
      fetchJson: async (p: string): Promise<unknown> => (await counting(`${base}${p}`)).json(),
      fetchBytes: async (p: string): Promise<Uint8Array> => new Uint8Array(await (await counting(`${base}${p}`)).arrayBuffer()),
    };
    const loader = await createRussianShardLoader(src, { base: 'lexicon/ru/standard', maxLoaded: 8 });
    await loader.ensure(['книги', 'читаю']);
    answers['ru chart: книги'] = lookupRussianForm('книги').map((h) => `${h.lemmaId} ${h.code}`).sort();
    answers['ru chart: читаю'] = lookupRussianForm('читаю').map((h) => `${h.lemmaId} ${h.code}`).sort();
    resetRussianIndexes();
  } finally { close(); }
  return { answers, asked };
}

const a = await read(ORIGINAL);
const b = await read(STORE);
let bad = 0;
for (const k of Object.keys(a.answers)) {
  const x = JSON.stringify(a.answers[k]), y = JSON.stringify(b.answers[k]);
  const found = a.answers[k] !== null && a.answers[k] !== 'no pack' && !(Array.isArray(a.answers[k]) && !(a.answers[k] as unknown[]).length);
  const same = x === y;
  // a language with no whole entries (the two Norwegians) answers null on both sides: that is the same answer, not a failure
  if (!same || (!found && !k.endsWith('(whole entry)'))) bad++;
  console.log(`${same ? (found ? 'same ' : 'EMPTY') : 'DIFFER'} ${k}: ${x.slice(0, 110)}`);
}
const outside = b.asked.filter((p) => !/^(dict|lexicon)\//.test(p));
console.log(`requests: original ${a.asked.length}, store ${b.asked.length}; store paths outside dict/ and lexicon/: ${outside.length}${outside.length ? ` (${outside.slice(0, 3).join(', ')})` : ''}`);
// the Store holds the whole-entry shards packed (f-xx.json.gz) where the original folder has them plain: those paths differ by ".gz" only
// (a reader adds "?v=<revision>" to a shard's address, so ".gz" is not always at the end)
const plain = (ps: string[]): string[] => ps.map((p) => p.replace(/\.json\.gz(?=\?|$)/, '.json'));
const pa = plain(a.asked), pb = plain(b.asked);
const samePaths = JSON.stringify(pa) === JSON.stringify(pb);
console.log(`same request paths on both sides (packed or plain apart): ${samePaths}${samePaths ? '' : `; first difference: ${pa.find((p, i) => p !== pb[i])} / ${pb.find((p, i) => p !== pa[i])}`}`);
if (!samePaths) bad++;
if (outside.length) bad++;
console.log(bad ? `FAILED: ${bad}` : 'SAME ANSWERS from the Store as from the original folders');
process.exit(bad ? 1 : 0);
