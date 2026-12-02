// Step 1 of the grammar tables in the Language Store: each analyser's own files, copied unchanged.
//
//   npx vite-node --config scripts/vite.config.ts scripts/store-grammar-snapshot.mts -- --out C:/Users/CJWal/dev/language-store [--commit <sha>] [--langs sq,de]
//
// Writes <out>/grammar/<lang>/source/ (the files at their repository paths, and SOURCE.json: path, bytes, sha256, the commit),
// <out>/grammar/<lang>/RIGHTS.md (what the pack's manifest states), <out>/grammar/checksums/<lang>.sha256,
// <out>/grammar/catalogue.json and <out>/grammar/THIRD-PARTY-NOTICES.md. A language's data files, if the data export
// (scripts/store-grammar.mts) has already written some, are left as they are. Nothing outside <out>/grammar is written.
//
// --commit must be the commit the working tree's analyser files are at; the script refuses if any of the files it copies
// differs from that commit (so SOURCE.json never names a commit the bytes are not from).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { LANGS, ROOT, sourcesFor, writeCatalogue, writeChecksums, writeRights, writeSource } from './store-grammar/sources.mts';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const out = arg('out');
if (!out || !fs.existsSync(out)) throw new Error('--out <the language-store folder> is required and must exist');
const commit = arg('commit') ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
const langs = (arg('langs') ?? LANGS.join(',')).split(',').map((s) => s.trim()).filter(Boolean);

// the bytes copied must be the commit's: no local edit, no file the commit does not have
const all = [...new Set(langs.flatMap((l) => sourcesFor(l)))];
const changed = execFileSync('git', ['diff', '--name-only', commit, '--', ...all], { cwd: ROOT, maxBuffer: 1 << 26 }).toString().split('\n').filter(Boolean);
const tracked = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', commit], { cwd: ROOT, maxBuffer: 1 << 28 }).toString().split('\n').filter(Boolean));
const untracked = all.filter((f) => !tracked.has(f));
if (changed.length || untracked.length) {
  for (const f of changed) console.error(`differs from ${commit.slice(0, 9)}: ${f}`);
  for (const f of untracked) console.error(`not in ${commit.slice(0, 9)}: ${f}`);
  throw new Error('The working tree is not the commit named; nothing was written.');
}

let files = 0;
let bytes = 0;
for (const lang of langs) {
  const dir = path.join(out, 'grammar', lang);
  fs.mkdirSync(dir, { recursive: true });
  const written = writeSource(lang, dir, commit);
  writeRights(lang, dir, commit);
  writeChecksums(lang, out);
  files += written.length;
  bytes += written.reduce((n, f) => n + f.bytes, 0);
  console.log(`${lang}: ${written.length} files, ${(written.reduce((n, f) => n + f.bytes, 0) / 1024).toFixed(0)} KB`);
}
const listed = writeCatalogue(out);
console.log(`grammar snapshot at ${commit.slice(0, 9)}: ${langs.length} languages, ${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MB; catalogue lists ${listed.join(' ')}`);
