// Checks the PUBLISHED Language Store against the local store folder, file by file, without downloading it. Reads only.
//
//   node scripts/store-remote-verify.mjs --repo GoLearn/language-store --revision <commit> --store <language-store>
//
// Asks the Hub for the list of every file at that revision (path, size, and its content id: the SHA-256 for a file the Hub keeps in
// large-file storage, the git blob id for the others) and compares each with the local file: the same set of paths, the same sizes,
// the same content ids. Needs no sign-in for a public repository.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const REPO = opt('repo'), REV = opt('revision'), STORE = opt('store');
if (!REPO || !REV || !STORE) { console.error('needs --repo, --revision, --store'); process.exit(1); }

const remote = new Map();
let url = `https://huggingface.co/api/datasets/${REPO}/tree/${REV}?recursive=true&expand=false&limit=1000`;
let pages = 0;
while (url) {
  const res = await fetch(url);
  if (!res.ok) { console.error(`the Hub answered ${res.status} for the file list`); process.exit(1); }
  for (const e of await res.json()) if (e.type === 'file') remote.set(e.path, { size: e.lfs?.size ?? e.size, sha256: e.lfs?.oid, blob: e.oid });
  pages++;
  const next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') ?? '');
  url = next ? next[1] : undefined;
}
function walk(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (e.name !== '.cache') out.push(...walk(dir, r)); } else if (e.isFile()) out.push(r);
  }
  return out;
}
const local = walk(STORE);
const problems = [];
let viaSha256 = 0, viaBlob = 0, bytes = 0;
for (const rel of local) {
  const r = remote.get(rel);
  if (!r) { problems.push(`local, not published: ${rel}`); continue; }
  const buf = fs.readFileSync(path.join(STORE, rel));
  bytes += buf.length;
  if (r.size !== buf.length) { problems.push(`size differs: ${rel} (published ${r.size}, local ${buf.length})`); continue; }
  if (r.sha256) { if (crypto.createHash('sha256').update(buf).digest('hex') !== r.sha256) problems.push(`content differs (SHA-256): ${rel}`); else viaSha256++; }
  else { const h = crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex'); if (h !== r.blob) problems.push(`content differs (git blob id): ${rel}`); else viaBlob++; }
}
const localSet = new Set(local);
const extra = [...remote.keys()].filter((p) => !localSet.has(p) && p !== '.gitattributes');
for (const p of extra) problems.push(`published, not local: ${p}`);
console.log(`published files ${remote.size} (${pages} pages of the list); local files ${local.length}, ${(bytes / 1073741824).toFixed(2)} GB`);
console.log(`identical: ${viaSha256 + viaBlob} (${viaSha256} by SHA-256, ${viaBlob} by git blob id)`);
for (const p of problems.slice(0, 12)) console.log(`  ${p}`);
console.log(problems.length ? `FAILED: ${problems.length} problems` : 'THE PUBLISHED STORE IS THE LOCAL STORE, file for file');
process.exit(problems.length ? 1 : 0);
