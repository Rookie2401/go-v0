// Finds, on this PC, the raw input each dictionary and word chart of the LANGUAGE STORE was built from, by checksum.
//
//   node scripts/store-sources.mjs --dict <public/dict> --lexicon <public/lexicon> --roots <dir>[,<dir>…] --out <report.json>
//
// Reads only. For every manifest it takes the source's recorded SHA-256 and looks for a file with that checksum under the roots
// (files whose name mentions kaikki, or ending .jsonl / .jsonl.gz / .conllu / .txt above 500 kB). A folder reached twice through a
// junction is read once. The report says, per data set: the recorded source, the file found (or none), and its size.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const DICT = opt('dict'), LEX = opt('lexicon'), ROOTS = (opt('roots') ?? '').split(',').filter(Boolean), OUT = opt('out');
if (!DICT || !LEX || !ROOTS.length || !OUT) { console.error('needs --dict, --lexicon, --roots, --out'); process.exit(1); }

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return undefined; } };
const dirs = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);

// ── what each data set says it was built from
const wanted = [];
for (const lang of dirs(DICT)) {
  const m = readJson(path.join(DICT, lang, 'manifest.json'));
  if (m) wanted.push({ set: `${lang}/dict`, id: m.id, url: m.source?.url, file: m.source?.file, sha256: m.source?.sha256, lastModified: m.source?.lastModified, retrieved: m.source?.retrievedAt });
}
for (const lang of dirs(LEX)) for (const set of dirs(path.join(LEX, lang))) {
  const m = readJson(path.join(LEX, lang, set, 'manifest.json'));
  if (m) wanted.push({ set: `${lang}/lexicon/${set}`, id: m.id, url: m.source?.url, sha256: m.source?.sha256, lastModified: m.source?.lastModified, retrieved: m.source?.retrieved, label: m.source?.label });
}

// ── candidate files under the roots (each real folder once)
const seenDirs = new Set();
const candidates = [];
function scan(dir, depth) {
  let real;
  try { real = fs.realpathSync(dir); } catch { return; }
  if (seenDirs.has(real) || depth > 6) return;
  seenDirs.add(real);
  let entries;
  try { entries = fs.readdirSync(real, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist' || e.name === 'public') continue;
    const p = path.join(real, e.name);
    let st;
    try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory()) scan(p, depth + 1);
    else if (st.isFile() && st.size > 500_000 && (/kaikki/i.test(e.name) || /\.(jsonl|jsonl\.gz|conllu)$/i.test(e.name) || /oshb|morphhb|wlc|strong/i.test(e.name))) candidates.push({ path: p, bytes: st.size });
  }
}
for (const r of ROOTS) scan(r, 0);

function hashFile(p) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(p, 'r');
  const buf = Buffer.allocUnsafe(8 * 1024 * 1024);
  let n;
  while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  fs.closeSync(fd);
  return h.digest('hex');
}
console.log(`${wanted.length} data sets, ${candidates.length} candidate files (${(candidates.reduce((s, c) => s + c.bytes, 0) / 1073741824).toFixed(1)} GB) to hash`);
const byHash = new Map();
for (const c of candidates) { c.sha256 = hashFile(c.path); (byHash.get(c.sha256) ?? byHash.set(c.sha256, []).get(c.sha256)).push(c); }

const report = wanted.map((w) => ({ ...w, found: w.sha256 ? (byHash.get(w.sha256) ?? []).map((c) => ({ path: c.path, bytes: c.bytes })) : [] }));
fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify({ roots: ROOTS, candidates, report }, null, 1)}\n`);
for (const r of report) console.log(`${r.set.padEnd(22)} ${r.sha256 ? r.sha256.slice(0, 12) : 'no checksum'}  ${r.found.length ? r.found.map((f) => f.path).join(' | ') : 'NOT FOUND'}`);
