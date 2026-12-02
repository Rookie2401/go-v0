// Builds the LANGUAGE STORE tree from the built dictionaries and word charts (docs/ecosystem/LANGUAGE-STORE.md).
//
//   node scripts/store-build.mjs --dict <public/dict> --lexicon <public/lexicon> --out <folder named language-store> [--date YYYY-MM-DD]
//
// The owner, 2026-12-01: "Then copy the languages." This is a COPY: every file of <dict>/<lang>/ and <lexicon>/<lang>/ is written
// byte for byte under <out>/dict/<lang>/ and <out>/lexicon/<lang>/. Nothing is rebuilt, renamed or re-encoded, and the source
// folders are only read. The Store's dict/ and lexicon/ are laid out EXACTLY as public/dict and public/lexicon are, on purpose: the
// applications already read "<base>dict/<lang>/…" and "<base>lexicon/<lang>/<set>/…" from a hosted address, so the Store is read by
// giving them its address and nothing else. Beside the copies it writes, per language:
//   checksums/<lang>.sha256   one line per copied file: "<sha256>  <path from the Store's root>" (sha256sum's format)
//   bundles/<lang>/           the same files packed into a few large ones, for a whole-language download (Hugging Face allows 3,000
//                             file requests per five minutes per address; a dictionary is thousands of small files). <set>.json is
//                             the index: { schema, set, parts: [{ file, bytes, sha256 }], files: [[path, part, offset, length]] };
//                             a part is the plain concatenation of its files in index order. Sets: meanings, forms, full, reverse,
//                             lexicon-<set>. Paths are from the Store's root.
//   rights/<lang>.md          source, licence and attribution of each data set, from its own manifest
// and, at the root, catalogue.json (what the Store holds, with sizes and checksums) and README.md (the dataset card).
// Deterministic: the same inputs and --date give the same bytes. Its own outputs in the folder are replaced; sources/ is left.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const DICT = opt('dict'), LEX = opt('lexicon'), OUT = opt('out');
const DATE = opt('date') ?? new Date().toISOString().slice(0, 10);
const ONLY = opt('only')?.split(',');
const PART_MAX = 48 * 1024 * 1024;
if (!DICT || !LEX || !OUT) { console.error('needs --dict, --lexicon, --out'); process.exit(1); }
const out = path.resolve(OUT);
// the output folder is REPLACED: refuse anything that is not plainly the store's own folder
if (path.basename(out) !== 'language-store' || /onedrive/i.test(out) || out.includes(`${path.sep}go-v0`)) {
  console.error(`--out must be a folder named "language-store", outside the repository and outside OneDrive (got ${out})`); process.exit(1);
}
for (const d of [DICT, LEX]) if (!fs.existsSync(d)) { console.error(`cannot read ${d}`); process.exit(1); }

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const posix = (p) => p.split(path.sep).join('/');
/** Every file under dir, as paths relative to it, in code-point order (stable on every machine). */
function walk(dir, rel = '') {
  const outp = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) outp.push(...walk(dir, r)); else if (e.isFile()) outp.push(r);
  }
  return outp;
}
const dirs = (d) => fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return undefined; } };

const NAMES = { ar: 'Arabic', de: 'German', el: 'Greek', es: 'Spanish', fr: 'French', he: 'Hebrew', hi: 'Hindi', ko: 'Korean', la: 'Latin', nb: 'Norwegian Bokmål', nn: 'Norwegian Nynorsk', ru: 'Russian', sq: 'Albanian', th: 'Thai' };
let languages = [...new Set([...dirs(DICT), ...dirs(LEX)])].sort();
if (ONLY) languages = languages.filter((l) => ONLY.includes(l));

// only this script's own outputs are replaced: sources/ (scripts/store-sources-copy.mjs) and whatever an upload tool keeps in the
// folder stay where they are
for (const own of ['dict', 'lexicon', 'bundles', 'checksums', 'rights', 'catalogue.json', 'README.md']) fs.rmSync(path.join(out, own), { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const catalogue = { schema: 1, name: 'Language Store', built: DATE, note: 'A copy of the built dictionaries and word charts of the Go V0 project. revision is set per language when a copy is published.', languages: {} };
let totalFiles = 0, totalBytes = 0;

for (const lang of languages) {
  const lines = [];           // FILES.sha256
  const sets = new Map();     // bundle set → [{ rel, buf }]
  const entry = { name: NAMES[lang] ?? lang, revision: null, files: 0, bytes: 0 };
  const rights = [`# ${NAMES[lang] ?? lang} (\`${lang}\`): sources and rights`, '', 'Copied unchanged from the Go V0 project\'s built data. Each data set below states its own source and licence, taken from its manifest.', ''];

  const copy = (srcRoot, kind) => {
    if (!fs.existsSync(srcRoot)) return [];
    const files = walk(srcRoot);
    for (const rel of files) {
      const buf = fs.readFileSync(path.join(srcRoot, rel));
      const dest = path.join(out, kind, lang, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      const storeRel = `${kind}/${lang}/${rel}`;
      lines.push(`${sha(buf)}  ${storeRel}`);
      entry.files++; entry.bytes += buf.length;
      // which bundle a file belongs to: by its folder
      const parts = rel.split('/');
      let set;
      if (kind === 'dict') set = parts.length === 1 ? 'meanings' : parts[0];
      else set = parts.length === 1 ? undefined : `lexicon-${parts[0]}`; // a loose index file at the top of lexicon/ is one large file already
      if (set) (sets.get(set) ?? sets.set(set, []).get(set)).push({ rel: storeRel, buf });
    }
    return files;
  };

  // ── the dictionary
  const dictFiles = copy(path.join(DICT, lang), 'dict');
  if (dictFiles.length) {
    const m = readJson(path.join(DICT, lang, 'manifest.json')) ?? {};
    entry.dict = { id: m.id, schema: m.schema, entries: m.entries, licence: m.licence, files: dictFiles.length, hasForms: dictFiles.some((f) => f.startsWith('forms/')), hasFull: dictFiles.some((f) => f.startsWith('full/')), hasReverse: dictFiles.some((f) => f.startsWith('reverse/')) };
    rights.push(`## Dictionary (\`dict/${lang}/\`)`, '', `- Id: \`${m.id ?? '?'}\`, ${m.entries?.toLocaleString('en-US') ?? '?'} entries, built ${m.builtAt ?? '?'}`, `- Licence: ${m.licence ?? '?'}`, `- Attribution: ${m.attribution ?? '?'}`);
    if (m.source) rights.push(`- Source: ${m.source.url ?? '?'}${m.source.lastModified ? `, last modified ${m.source.lastModified}` : ''}${m.source.retrievedAt ? `, retrieved ${m.source.retrievedAt}` : ''}${m.source.sha256 ? `, SHA-256 \`${m.source.sha256}\`` : ''}`);
    rights.push('');
  }

  // ── the word charts
  const lexRoot = path.join(LEX, lang);
  const lexFiles = copy(lexRoot, 'lexicon');
  if (lexFiles.length) {
    entry.lexicon = {};
    rights.push(`## Word charts (\`lexicon/${lang}/\`)`, '');
    for (const set of dirs(lexRoot)) {
      const m = readJson(path.join(lexRoot, set, 'manifest.json')) ?? {};
      const n = lexFiles.filter((f) => f.startsWith(`${set}/`)).length;
      entry.lexicon[set] = { id: m.id, built: m.built, files: n, licence: m.source?.licence };
      rights.push(`- \`${set}/\`: id \`${m.id ?? '?'}\`, built ${m.built ?? '?'}. ${m.source?.label ?? ''}. Licence: ${m.source?.licence ?? '?'}.${m.source?.url ? ` Source: ${m.source.url}` : ''}${m.source?.sha256 ? `, SHA-256 \`${m.source.sha256}\`` : ''}`);
    }
    const loose = lexFiles.filter((f) => !f.includes('/'));
    if (loose.length) {
      entry.lexicon._files = loose;
      // <set>-index.json belongs to the sharded set of that name; an index with no such set (the Koine index of Greek) is a data set of
      // its own and states its own source and licence in its header
      const sets = new Set(dirs(lexRoot));
      const belongs = loose.filter((f) => sets.has(f.replace(/-index\.json$/, '')));
      if (belongs.length) rights.push(`- Whole (unsharded) indexes kept beside them: ${belongs.map((f) => `\`${f}\``).join(', ')}. Same sources and licences as the sharded sets they belong to.`);
      for (const f of loose.filter((x) => !belongs.includes(x))) {
        const m = readJson(path.join(lexRoot, f)) ?? {};
        rights.push(`- \`${f}\` (a whole index with no sharded set): id \`${m.id ?? '?'}\`, built ${m.built ?? '?'}. ${m.source?.label ?? ''}. Licence: ${m.source?.licence ?? '?'}.${m.source?.url ? ` Source: ${m.source.url}` : ''}`);
      }
    }
    rights.push('');
  }

  // ── bundles
  entry.bundles = {};
  for (const [set, items] of [...sets].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const parts = []; const index = [];
    let cur = [], curBytes = 0;
    const flush = () => {
      if (!cur.length) return;
      const buf = Buffer.concat(cur);
      const file = `bundles/${lang}/${set}-${String(parts.length + 1).padStart(3, '0')}.bin`;
      fs.mkdirSync(path.join(out, 'bundles', lang), { recursive: true });
      fs.writeFileSync(path.join(out, file), buf);
      parts.push({ file, bytes: buf.length, sha256: sha(buf) });
      cur = []; curBytes = 0;
    };
    for (const it of items) {
      if (curBytes && curBytes + it.buf.length > PART_MAX) flush();
      index.push([it.rel, parts.length, curBytes, it.buf.length]);
      cur.push(it.buf); curBytes += it.buf.length;
    }
    flush();
    const idx = { schema: 1, language: lang, set, parts, files: index };
    fs.writeFileSync(path.join(out, `bundles/${lang}/${set}.json`), JSON.stringify(idx));
    entry.bundles[set] = { index: `bundles/${lang}/${set}.json`, files: index.length, parts: parts.length, bytes: parts.reduce((s, p) => s + p.bytes, 0) };
  }

  const filesText = `${lines.join('\n')}\n`;
  fs.mkdirSync(path.join(out, 'checksums'), { recursive: true });
  fs.mkdirSync(path.join(out, 'rights'), { recursive: true });
  fs.writeFileSync(path.join(out, 'checksums', `${lang}.sha256`), filesText);
  entry.checksums = `checksums/${lang}.sha256`;
  entry.filesSha256 = sha(Buffer.from(filesText));
  entry.rights = `rights/${lang}.md`;
  fs.writeFileSync(path.join(out, 'rights', `${lang}.md`), `${rights.join('\n')}\n`);
  catalogue.languages[lang] = entry;
  totalFiles += entry.files; totalBytes += entry.bytes;
  console.log(`${lang}: ${entry.files} files, ${(entry.bytes / 1048576).toFixed(0)} MB, bundles ${Object.entries(entry.bundles).map(([s, b]) => `${s}×${b.parts}`).join(' ')}`);
}

catalogue.totals = { languages: languages.length, files: totalFiles, bytes: totalBytes };
fs.writeFileSync(path.join(out, 'catalogue.json'), `${JSON.stringify(catalogue, null, 1)}\n`);

const licences = [...new Set(Object.values(catalogue.languages).flatMap((l) => [l.dict?.licence, ...Object.values(l.lexicon ?? {}).map((s) => s?.licence)]).filter((x) => typeof x === 'string'))].sort();
// grammar/ holds the project's own work beside data from others: its licence statement (written by scripts/store-grammar/sources.mts) is repeated on the card
const grammarCatalogue = path.join(out, 'grammar', 'catalogue.json');
const grammarStatement = fs.existsSync(grammarCatalogue) ? JSON.parse(fs.readFileSync(grammarCatalogue, 'utf8')).licence : undefined;
const grammarLicence = grammarStatement ? `\nThe folder \`grammar/\` is the exception: ${grammarStatement.ownWork} ${grammarStatement.others}\n` : '';
// scripture/ (scripts/store-scripture.mts) holds data sets that each keep their own licence: its catalogue carries the card's two texts
const scriptureCatalogue = path.join(out, 'scripture', 'catalogue.json');
const scriptureCard = fs.existsSync(scriptureCatalogue) ? JSON.parse(fs.readFileSync(scriptureCatalogue, 'utf8')).card : undefined;
const card = `---
license: cc-by-sa-4.0
language: [${languages.join(', ')}]
pretty_name: Language Store
tags: [dictionary, morphology, wiktionary]
---

# Language Store

The built dictionaries and word charts of the Go V0 language-learning project (GoLearn, GoReview), one folder per language. This is a
copy of what the applications read; nothing here was changed for publication. Built ${DATE}: ${languages.length} languages, ${totalFiles.toLocaleString('en-US')} files, ${(totalBytes / 1048576).toFixed(0)} MB.

## Layout

\`\`\`
catalogue.json            what is here, with sizes and checksums; the revision an application should read, per language
dict/<lang>/              the dictionary: manifest.json, meaning files, forms/, full/, reverse/ (where the language has them)
lexicon/<lang>/<set>/     the word chart(s) of the language: manifest.json and its shards
bundles/<lang>/           the same files packed into a few large ones, with an index, for a whole-language download
checksums/<lang>.sha256   the SHA-256 of every file of the language's dict/ and lexicon/
rights/<lang>.md          the source, licence and attribution of each data set
sources/<lang>/           the raw inputs the data was built from, and sources/README.md: how each data set is rebuilt${scriptureCard ? `\n${scriptureCard.layoutLine}` : ''}${fs.existsSync(path.join(out, 'grammar', 'catalogue.json')) ? '\ngrammar/<lang>/           the grammar each analyser holds in code: its own files, and its tables as data where grammar/README.md says so; not read by the applications' : ''}
\`\`\`

## Languages

| Code | Language | Dictionary | Word charts | Files | MB |
| --- | --- | --- | --- | ---: | ---: |
${languages.map((l) => { const e = catalogue.languages[l]; return `| \`${l}\` | ${e.name} | ${e.dict ? `${e.dict.id}, ${e.dict.entries?.toLocaleString('en-US') ?? '?'} entries` : 'none'} | ${e.lexicon ? Object.keys(e.lexicon).filter((k) => k !== '_files').join(', ') : 'none'} | ${e.files.toLocaleString('en-US')} | ${(e.bytes / 1048576).toFixed(0)} |`; }).join('\n')}

## Sources and licences

The dictionaries are built from Wiktionary through the extracts of kaikki.org (CC BY-SA 4.0, Wiktionary contributors). The word charts
are built from the same extracts, except where a language's file under rights/ says otherwise (Biblical Hebrew: Open Scriptures morphology,
CC BY 4.0; text CC BY-SA 4.0; glosses in the public domain). Licences stated by the data sets themselves:

${licences.map((l) => `- ${l}`).join('\n')}

Everything here is offered under CC BY-SA 4.0, with the attribution each language's file under rights/ gives. The data is machine-built and, unless
a language's own notes say otherwise, has not been reviewed by a native speaker.
${grammarLicence}${scriptureCard ? `\n${scriptureCard.licenceParagraph}\n` : ''}
## Reading it

A file is read at \`https://huggingface.co/datasets/<owner>/<repository>/resolve/<revision>/<path>\`. Use an exact revision (a commit),
not \`main\`: \`catalogue.json\` on \`main\` names the revision to use for each language. For a whole language, fetch the bundle parts
and cut them with the index: a part is the plain concatenation of its files.
`;
fs.writeFileSync(path.join(out, 'README.md'), card);
console.log(`total: ${languages.length} languages, ${totalFiles} files, ${(totalBytes / 1048576).toFixed(0)} MB → ${out}`);
