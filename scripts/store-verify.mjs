// Checks a LANGUAGE STORE folder against the folders it was copied from (scripts/store-build.mjs). Reads only.
//
//   node scripts/store-verify.mjs --store <language-store> --dict <public/dict> --lexicon <public/lexicon>
//
// For every language:
//   1. every file of the source folders is in the store, and nothing else is (counted both ways);
//   2. every stored file has the SHA-256 FILES.sha256 states, and the source file has the same;
//   3. every bundle part has the size and SHA-256 its index states, and every file cut out of a part by the index is, byte for byte,
//      the stored file;
//   4. the catalogue's figures are the store's.
// Exit code 1 on the first kind of failure found, after reporting every language.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const STORE = opt('store'), DICT = opt('dict'), LEX = opt('lexicon');
if (!STORE || !DICT || !LEX) { console.error('needs --store, --dict, --lexicon'); process.exit(1); }
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function walk(dir, rel = '') {
  if (!fs.existsSync(path.join(dir, rel))) return [];
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(dir, r)); else if (e.isFile()) out.push(r);
  }
  return out;
}
const catalogue = JSON.parse(fs.readFileSync(path.join(STORE, 'catalogue.json'), 'utf8'));
let bad = 0, files = 0, bytes = 0, bundled = 0;
for (const [lang, entry] of Object.entries(catalogue.languages)) {
  const problems = [];
  const root = STORE; // every path of a language is given from the Store's root: dict/<lang>/…, lexicon/<lang>/…, bundles/<lang>/…
  const text = fs.readFileSync(path.join(root, entry.checksums), 'utf8');
  if (sha(Buffer.from(text)) !== entry.filesSha256) problems.push('the checksum list is not the one the catalogue names');
  const listed = new Map(text.split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
  // 1. the same set of files as the sources
  const source = new Set([...walk(path.join(DICT, lang)).map((f) => `dict/${lang}/${f}`), ...walk(path.join(LEX, lang)).map((f) => `lexicon/${lang}/${f}`)]);
  const stored = new Set([...walk(root, `dict/${lang}`), ...walk(root, `lexicon/${lang}`)]);
  for (const f of source) if (!listed.has(f)) problems.push(`in the source, not listed: ${f}`);
  for (const f of listed.keys()) if (!source.has(f)) problems.push(`listed, not in the source: ${f}`);
  for (const f of stored) if (!listed.has(f)) problems.push(`stored, not listed: ${f}`);
  // 2. every checksum, on both sides
  let n = 0, b = 0;
  const content = new Map();
  for (const [rel, want] of listed) {
    const here = fs.readFileSync(path.join(root, rel));
    if (sha(here) !== want) problems.push(`stored file differs from its checksum: ${rel}`);
    const srcPath = rel.startsWith('dict/') ? path.join(DICT, rel.slice(5)) : path.join(LEX, rel.slice(8));
    if (fs.existsSync(srcPath) && sha(fs.readFileSync(srcPath)) !== want) problems.push(`source file differs from the store: ${rel}`);
    content.set(rel, want);
    n++; b += here.length;
  }
  if (n !== entry.files || b !== entry.bytes) problems.push(`catalogue says ${entry.files} files / ${entry.bytes} bytes; the store has ${n} / ${b}`);
  // 3. the bundles give back the same files
  let inBundles = 0;
  for (const [set, info] of Object.entries(entry.bundles ?? {})) {
    const idx = JSON.parse(fs.readFileSync(path.join(root, info.index), 'utf8'));
    const parts = idx.parts.map((p) => { const buf = fs.readFileSync(path.join(root, p.file)); if (buf.length !== p.bytes || sha(buf) !== p.sha256) problems.push(`bundle part differs from its index: ${p.file}`); return buf; });
    for (const [rel, part, offset, length] of idx.files) {
      const want = content.get(rel);
      if (!want) { problems.push(`bundle ${set} holds a file that is not listed: ${rel}`); continue; }
      if (sha(parts[part].subarray(offset, offset + length)) !== want) problems.push(`bundle ${set} gives different bytes for ${rel}`);
      inBundles++;
    }
    if (idx.files.length !== info.files) problems.push(`bundle ${set}: the catalogue says ${info.files} files, the index ${idx.files.length}`);
  }
  files += n; bytes += b; bundled += inBundles;
  console.log(`${lang}: ${n} files, ${(b / 1048576).toFixed(0)} MB, ${inBundles} of them also in bundles: ${problems.length ? `${problems.length} PROBLEMS` : 'ok'}`);
  for (const p of problems.slice(0, 8)) console.log(`   ${p}`);
  bad += problems.length;
}
if (files !== catalogue.totals.files || bytes !== catalogue.totals.bytes) { console.log(`catalogue totals ${catalogue.totals.files} / ${catalogue.totals.bytes} differ from ${files} / ${bytes}`); bad++; }
console.log(`${bad ? `FAILED: ${bad} problems` : 'VERIFIED'}: ${Object.keys(catalogue.languages).length} languages, ${files} files, ${(bytes / 1048576).toFixed(0)} MB; ${bundled} files also reachable through bundles`);
process.exit(bad ? 1 : 0);
