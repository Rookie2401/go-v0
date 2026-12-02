// Gathers the RAW INPUTS of the Language Store's dictionaries and word charts into <store>/sources/<lang>/, so that any of them can
// be rebuilt from the Store alone (docs/ecosystem/LANGUAGE-STORE.md, decision 6; the trials of 2026-12-01 found the inputs spread
// over four projects on one PC).
//
//   node scripts/store-sources-copy.mjs --store <language-store> --dev <C:/Users/…/dev> --dict <public/dict>
//
// Reads the inputs where they are; writes only under <store>/sources/. An extract is stored gzip-compressed: a .gz that is already
// beside the plain file is copied when its unpacked content is the recorded one, otherwise the plain file is compressed (level 9,
// no timestamp, so the same content gives the same bytes). SOURCE.json says, per file: where it came from on this PC, the source's
// address, the SHA-256 of the unpacked content and of the stored file, and whether that is the checksum the built data records.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const STORE = opt('store'), DEV = opt('dev'), DICT = opt('dict');
if (!STORE || !DEV || !DICT) { console.error('needs --store, --dev, --dict'); process.exit(1); }
if (path.basename(path.resolve(STORE)) !== 'language-store') { console.error('--store must be the folder named language-store'); process.exit(1); }
const OUT = path.join(STORE, 'sources');

/** Where each input is on this PC (found by checksum, scripts/store-sources.mjs, 2026-12-01). `plain` is the unpacked extract. */
const EXTRACTS = [
  { lang: 'ar', plain: 'lisan-v0/data/dict/kaikki-arabic.jsonl', url: 'https://kaikki.org/dictionary/Arabic/', feeds: ['dict/ar', 'lexicon/ar/standard'] },
  { lang: 'de', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-German.jsonl', url: 'https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz', feeds: ['dict/de'] },
  { lang: 'el', plain: 'go-v0/data/raw/kaikki-grc/kaikki.org-dictionary-AncientGreek.jsonl', url: 'https://kaikki.org/dictionary/Ancient%20Greek/', feeds: ['lexicon/el/ancient'] },
  { lang: 'el', plain: 'go-v0/data/raw/kaikki-el/kaikki.org-dictionary-Greek.jsonl', url: 'https://kaikki.org/dictionary/Greek/', feeds: ['lexicon/el/modern'] },
  { lang: 'es', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-Spanish.jsonl', url: 'https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl.gz', feeds: ['dict/es'] },
  { lang: 'fr', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-French.jsonl', url: 'https://kaikki.org/dictionary/French/kaikki.org-dictionary-French.jsonl.gz', feeds: ['dict/fr'] },
  { lang: 'he', plain: 'go-v0/data/raw/kaikki-he/kaikki.org-dictionary-Hebrew.jsonl', url: 'https://kaikki.org/dictionary/Hebrew/', feeds: ['dict/he', 'lexicon/he/modern'] },
  { lang: 'hi', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-Hindi.jsonl', url: 'https://kaikki.org/dictionary/Hindi/kaikki.org-dictionary-Hindi.jsonl.gz', feeds: ['dict/hi'] },
  { lang: 'ko', plain: 'go-v0/data/raw/kaikki-ko/kaikki.org-dictionary-Korean.jsonl', url: 'https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl', feeds: ['dict/ko', 'lexicon/ko/standard'] },
  { lang: 'la', plain: 'romance-v0/data/dict/kaikki-la.jsonl', url: 'https://kaikki.org/dictionary/Latin/kaikki.org-dictionary-Latin.jsonl', feeds: ['dict/la'] },
  { lang: 'nb', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-NorwegianBokmal.jsonl', url: 'https://kaikki.org/dictionary/Norwegian%20Bokm%C3%A5l/', feeds: ['dict/nb'] },
  { lang: 'nn', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-NorwegianNynorsk.jsonl', url: 'https://kaikki.org/dictionary/Norwegian%20Nynorsk/', feeds: ['dict/nn'] },
  { lang: 'ru', plain: 'go-v0-russian/data/dictionaries/kaikki.org-dictionary-Russian.jsonl', url: 'https://kaikki.org/dictionary/Russian/kaikki.org-dictionary-Russian.jsonl.gz', feeds: ['dict/ru', 'lexicon/ru/standard'] },
  { lang: 'sq', plain: 'go-v0/data/research/kaikki/kaikki.org-dictionary-Albanian+tables.jsonl', url: 'https://kaikki.org/dictionary/Albanian/kaikki.org-dictionary-Albanian.jsonl.gz', feeds: ['dict/sq'], note: 'The extract with its inflection tables expanded, as the dictionary build read it.' },
  { lang: 'th', plain: 'go-v0/data/dictionaries/kaikki.org-dictionary-Thai.jsonl', url: 'https://kaikki.org/dictionary/Thai/kaikki.org-dictionary-Thai.jsonl.gz', feeds: ['dict/th'] },
];
/** Other inputs a builder reads: small files, copied as they are. */
const EXTRAS = [
  { lang: 'ar', file: 'lisan-v0/data/dict/ar_50k.txt', licence: 'CC BY-SA 4.0 (hermitdave FrequencyWords)', use: 'Word frequencies, for order only (scripts/ar-build-index.mts --freq).' },
  { lang: 'ko', file: 'go-v0/data/raw/ud-ko/ko_kaist-ud-train.conllu', licence: 'CC BY-SA 4.0 (UD Korean-Kaist)', use: 'Counts, train split only (scripts/ko-build-lexicon.mts --priors).' },
  { lang: 'ko', file: 'go-v0/data/raw/ud-ko/LICENSE.txt', use: 'The treebank\'s licence text.' },
  { lang: 'ru', file: 'go-v0-russian/data/raw/ud-ru/ru_gsd-ud-train.conllu', licence: 'CC BY-SA 4.0 (UD Russian-GSD)', use: 'Reading priors, train split only (scripts/ru-build-index.mts --priors).' },
  { lang: 'ru', file: 'go-v0-russian/data/raw/ud-ru/LICENSE-GSD.txt', use: 'The treebank\'s licence text.' },
];

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return undefined; } };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
async function shaOfStream(stream) { const h = crypto.createHash('sha256'); let bytes = 0; for await (const c of stream) { h.update(c); bytes += c.length; } return { sha256: h.digest('hex'), bytes }; }
const shaOfFile = (f) => shaOfStream(fs.createReadStream(f));
const shaUnpacked = (f) => shaOfStream(fs.createReadStream(f).pipe(zlib.createGunzip()));

fs.rmSync(OUT, { recursive: true, force: true });
const perLang = new Map();
let problems = 0;
for (const x of EXTRACTS) {
  const plain = path.join(DEV, x.plain);
  const gz = `${plain}.gz`;
  const recorded = x.feeds.map((f) => (f.startsWith('dict/') ? readJson(path.join(DICT, f.slice(5), 'manifest.json'))?.source?.sha256 : undefined)).find(Boolean);
  const dir = path.join(OUT, x.lang);
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `${path.basename(plain)}.gz`);
  let unpacked, how;
  const gzUnpacked = fs.existsSync(gz) ? await shaUnpacked(gz) : undefined;
  const plainSha = fs.existsSync(plain) ? await shaOfFile(plain) : undefined;
  if (!gzUnpacked && !plainSha) { console.log(`${x.lang}: MISSING ${x.plain}(.gz)`); problems++; continue; }
  // the content wanted: the recorded one when a checksum is recorded, else the plain file's
  const want = recorded ?? plainSha?.sha256 ?? gzUnpacked.sha256;
  if (gzUnpacked && gzUnpacked.sha256 === want) { fs.copyFileSync(gz, dest); unpacked = gzUnpacked; how = 'the .gz beside it, copied'; }
  else if (plainSha && plainSha.sha256 === want) { await pipeline(fs.createReadStream(plain), zlib.createGzip({ level: 9 }), fs.createWriteStream(dest)); unpacked = plainSha; how = 'the plain file, compressed here'; }
  else { console.log(`${x.lang}: NEITHER ${x.plain} nor its .gz has the recorded content ${String(recorded).slice(0, 12)}`); problems++; continue; }
  // the stored file gives the same content back
  const back = await shaUnpacked(dest);
  if (back.sha256 !== unpacked.sha256) { console.log(`${x.lang}: the stored file does not unpack to the same content`); problems++; continue; }
  const stored = await shaOfFile(dest);
  const row = { file: path.basename(dest), feeds: x.feeds, sourceAddress: x.url, foundAt: x.plain, taken: how, unpackedBytes: unpacked.bytes, unpackedSha256: unpacked.sha256, storedBytes: stored.bytes, storedSha256: stored.sha256,
    recordedByTheBuiltData: recorded ? (recorded === unpacked.sha256 ? 'yes: the dictionary manifest records this SHA-256' : 'NO') : 'no checksum is recorded by the built data', ...(x.note ? { note: x.note } : {}) };
  (perLang.get(x.lang) ?? perLang.set(x.lang, { extracts: [], other: [] }).get(x.lang)).extracts.push(row);
  console.log(`${x.lang}: ${row.file} ${(stored.bytes / 1048576).toFixed(0)} MB (unpacked ${(unpacked.bytes / 1048576).toFixed(0)} MB) ${row.recordedByTheBuiltData.slice(0, 3)} | ${how}`);
}
for (const e of EXTRAS) {
  const src = path.join(DEV, e.file);
  if (!fs.existsSync(src)) { console.log(`${e.lang}: MISSING ${e.file}`); problems++; continue; }
  const dir = path.join(OUT, e.lang);
  fs.mkdirSync(dir, { recursive: true });
  const buf = fs.readFileSync(src);
  fs.writeFileSync(path.join(dir, path.basename(src)), buf);
  (perLang.get(e.lang) ?? perLang.set(e.lang, { extracts: [], other: [] }).get(e.lang)).other.push({ file: path.basename(src), foundAt: e.file, bytes: buf.length, sha256: sha(buf), ...(e.licence ? { licence: e.licence } : {}), use: e.use });
}
let total = 0;
for (const [lang, v] of [...perLang].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  fs.writeFileSync(path.join(OUT, lang, 'SOURCE.json'), `${JSON.stringify({ language: lang, gathered: '2026-12-01', ...v }, null, 1)}\n`);
  total += v.extracts.reduce((s, r) => s + r.storedBytes, 0) + v.other.reduce((s, r) => s + r.bytes, 0);
}
console.log(`${problems ? `${problems} PROBLEMS; ` : ''}sources: ${perLang.size} languages, ${(total / 1048576).toFixed(0)} MB → ${OUT}`);
process.exit(problems ? 1 : 0);
