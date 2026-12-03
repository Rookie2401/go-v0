// Is every dictionary file the Pages site serves also in the Language Store? Reads only; changes nothing.
//
//   node scripts/store-pages-check.mjs --store <folder of the local Language Store> [--ref origin/gh-pages] [--folder dict] [--in-store dict]
//   (--folder app/dict --in-store dict compares the setup page's old own copy on Pages with the Store's dict/)
//
// Run it (after `git fetch origin gh-pages`) before the Pages copy of dict/ is removed: the owner's condition for removing it is that the
// transfer is confirmed (2026-12-02). The local Store is the one `scripts/store-remote-verify.mjs` checks against Hugging Face file for
// file, so the two together say: what Pages serves, Hugging Face serves.
//
// For every file under <ref>:<folder>/ the Store must hold
//   - the same bytes at the same path (compared by git blob id, so nothing is checked out), or
//   - the same bytes once inflated, at <path>.gz (the Store keeps the whole-record files of a dictionary gzipped: the hosted form), or
//   - for a manifest.json only: another manifest (the Store's is the hosted form's own, or a later build's). These are listed to be read.
// Any other file ends the run with exit code 1 and its name.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const STORE = opt('store');
const REF = opt('ref', 'origin/gh-pages');
const FOLDER = opt('folder', 'dict').replace(/^\/+|\/+$/g, '');
/** the Store folder the Pages folder is compared with (the same name unless told otherwise) */
const IN_STORE = opt('in-store', FOLDER).replace(/^\/+|\/+$/g, '');
if (!STORE || !fs.existsSync(path.join(STORE, IN_STORE))) { console.error(`Give --store <folder>: a Language Store with ${IN_STORE}/ inside.`); process.exit(2); }

const git = (args) => execFileSync('git', ['-c', 'core.quotepath=off', ...args], { maxBuffer: 1024 * 1024 * 1024 });
const commit = git(['rev-parse', REF]).toString('utf8').trim();
const listing = git(['ls-tree', '-r', '-l', commit, '--', FOLDER]).toString('utf8');
const pages = new Map();
for (const line of listing.split('\n')) {
  if (!line) continue;
  const tab = line.indexOf('\t');
  const [, , blob, size] = line.slice(0, tab).split(/\s+/);
  pages.set(line.slice(tab + 1), { blob, size: Number(size) });
}
if (!pages.size) { console.log(`${REF} (${commit.slice(0, 12)}) has no ${FOLDER}/: nothing to compare.`); process.exit(0); }

const blobId = (buf) => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const rows = new Map();
const row = (lang) => { let r = rows.get(lang); if (!r) { r = { pages: 0, bytes: 0, same: 0, inflated: 0, manifests: [], missing: [], different: [] }; rows.set(lang, r); } return r; };

for (const [p, meta] of pages) {
  const rel = p.slice(FOLDER.length + 1);
  const r = row(rel.split('/')[0] ?? '');
  r.pages += 1; r.bytes += meta.size;
  const local = path.join(STORE, IN_STORE, rel);
  if (fs.existsSync(local)) {
    if (blobId(fs.readFileSync(local)) === meta.blob) r.same += 1;
    else if (path.basename(p) === 'manifest.json') r.manifests.push(p);
    else r.different.push(p);
    continue;
  }
  if (fs.existsSync(local + '.gz')) {
    let plain;
    try { plain = zlib.gunzipSync(fs.readFileSync(local + '.gz')); } catch { plain = undefined; }
    if (plain && blobId(plain) === meta.blob) r.inflated += 1; else r.different.push(`${p} (the Store's .gz inflates to other bytes)`);
    continue;
  }
  r.missing.push(p);
}

const walk = (dir, rel = '') => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(dir, rel ? `${rel}/${e.name}` : e.name) : [rel ? `${rel}/${e.name}` : e.name]));
const storeFiles = walk(path.join(STORE, IN_STORE));

const total = { pages: 0, bytes: 0, same: 0, inflated: 0, manifests: 0, missing: 0, different: 0 };
for (const [lang, r] of [...rows].sort(([a], [b]) => a.localeCompare(b))) {
  total.pages += r.pages; total.bytes += r.bytes; total.same += r.same; total.inflated += r.inflated;
  total.manifests += r.manifests.length; total.missing += r.missing.length; total.different += r.different.length;
  console.log(`${lang}: on Pages ${r.pages}; in the Store with the same bytes ${r.same}, the same once inflated ${r.inflated}, another manifest ${r.manifests.length}, different ${r.different.length}, absent ${r.missing.length}`);
  for (const m of r.manifests) console.log(`   manifest differs (read it): ${m}`);
  for (const m of r.different.slice(0, 20)) console.log(`   DIFFERENT: ${m}`);
  for (const m of r.missing.slice(0, 20)) console.log(`   ABSENT FROM THE STORE: ${m}`);
}
console.log(`${REF} at ${commit.slice(0, 12)}, ${FOLDER}/: ${total.pages} files, ${(total.bytes / 1048576).toFixed(0)} MB. The Store's ${IN_STORE}/ has ${storeFiles.length} files.`);
console.log(`Same bytes ${total.same}; the same once inflated ${total.inflated}; manifests that differ ${total.manifests}; different ${total.different}; absent ${total.missing}.`);
if (total.different || total.missing) { console.log('NOT CONFIRMED: the files named above are on Pages and not in the Store.'); process.exit(1); }
console.log('CONFIRMED: every file on Pages is in the Store (the manifests listed above are the only files that are not the same bytes).');
