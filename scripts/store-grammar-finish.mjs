// After scripts/store-grammar.mts has written grammar/<lang>/ for every language and grammar/catalogue.json (--catalogue):
//
//   node scripts/store-grammar-finish.mjs --out C:/Users/CJWal/dev/language-store
//
//   1. checks every file of grammar/<lang>/ against grammar/checksums/<lang>.sha256 (nothing missing, nothing extra, same bytes),
//      opens every lexemes shard and counts its rows against inventory.json, and reads every row as JSON;
//   2. writes grammar/README.md (what the folder is, the format of each file, a table of the languages);
//   3. adds one line for grammar/ to the layout block of the Store's README.md, and the licence of the project's own work to
//      its "Sources and licences" section, each once.
// Exits 1 and writes nothing when a check fails.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const out = arg('out');
if (!out || !fs.existsSync(path.join(out, 'grammar', 'catalogue.json'))) throw new Error('--out <the language-store folder>, with grammar/catalogue.json in it');
const base = path.join(out, 'grammar');
const posix = (p) => p.split(path.sep).join('/');
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

function listFiles(dir) {
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full); else if (e.isFile()) found.push(posix(path.relative(dir, full)));
    }
  };
  walk(dir);
  return found.sort();
}

const catalogue = JSON.parse(fs.readFileSync(path.join(base, 'catalogue.json'), 'utf8'));
const problems = [];
for (const lang of Object.keys(catalogue.languages)) {
  const dir = path.join(base, lang);
  const sumsFile = path.join(base, 'checksums', `${lang}.sha256`);
  if (!fs.existsSync(sumsFile)) { problems.push(`${lang}: no checksum list`); continue; }
  const listed = new Map(fs.readFileSync(sumsFile, 'utf8').trim().split('\n').map((line) => { const i = line.indexOf('  '); return [line.slice(i + 2), line.slice(0, i)]; }));
  const stored = listFiles(dir).map((f) => `grammar/${lang}/${f}`);
  for (const f of stored) if (!listed.has(f)) problems.push(`${lang}: stored, not listed: ${f}`);
  for (const [f, want] of listed) {
    const full = path.join(out, f);
    if (!fs.existsSync(full)) { problems.push(`${lang}: listed, not stored: ${f}`); continue; }
    if (sha256(fs.readFileSync(full)) !== want) problems.push(`${lang}: changed since it was written: ${f}`);
  }
  // the data export, where it has run for the language (catalogue: data is not null)
  const hasData = fs.existsSync(path.join(dir, 'inventory.json'));
  if (hasData !== (catalogue.languages[lang].data !== null)) problems.push(`${lang}: the catalogue and the folder disagree on whether the data export is there`);
  const inventory = hasData ? JSON.parse(fs.readFileSync(path.join(dir, 'inventory.json'), 'utf8')) : { shards: [], rows: 0 };
  let rows = 0;
  for (const shard of inventory.shards) {
    const text = zlib.gunzipSync(fs.readFileSync(path.join(dir, shard.file))).toString('utf8');
    const lines = text.split('\n').filter(Boolean);
    if (lines.length !== shard.rows) problems.push(`${lang}: ${shard.file} holds ${lines.length} rows, the inventory says ${shard.rows}`);
    for (const line of lines) { const row = JSON.parse(line); if (typeof row.lemma !== 'string' || typeof row.pos !== 'string') problems.push(`${lang}: a row of ${shard.file} has no lemma or part of speech`); }
    rows += lines.length;
  }
  if (rows !== inventory.rows) problems.push(`${lang}: ${rows} rows in the shards, the inventory says ${inventory.rows}`);
  for (const f of [...(hasData ? ['closed.json', 'verify.json', 'mismatches.jsonl.gz'] : []), 'RIGHTS.md', 'source/SOURCE.json']) if (!fs.existsSync(path.join(dir, f))) problems.push(`${lang}: ${f} is missing`);
  const source = JSON.parse(fs.readFileSync(path.join(dir, 'source', 'SOURCE.json'), 'utf8'));
  for (const s of source.files) {
    const full = path.join(dir, 'source', s.path);
    if (!fs.existsSync(full) || sha256(fs.readFileSync(full)) !== s.sha256) problems.push(`${lang}: source/${s.path} is not the file SOURCE.json describes`);
  }
  const described = new Set(source.files.map((s) => `source/${s.path}`));
  for (const f of listFiles(dir)) if (f.startsWith('source/') && f !== 'source/SOURCE.json' && !described.has(f)) problems.push(`${lang}: ${f} is stored but SOURCE.json does not describe it`);
  if (source.commit !== catalogue.languages[lang].commit) problems.push(`${lang}: SOURCE.json and the catalogue name different commits`);
}
if (!catalogue.licence?.ownWork || !catalogue.licence?.others) problems.push('catalogue.json does not carry the licence statement (written by scripts/store-grammar/sources.mts)');
for (const lang of Object.keys(catalogue.languages)) {
  const rights = path.join(base, lang, 'RIGHTS.md');
  if (fs.existsSync(rights) && catalogue.licence?.ownWork && !fs.readFileSync(rights, 'utf8').includes(catalogue.licence.ownWork)) problems.push(`${lang}: RIGHTS.md does not carry the licence statement`);
}
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.error(`NOT READY: ${p}`);
  if (problems.length > 40) console.error(`… and ${problems.length - 40} more`);
  process.exit(1);
}

const langs = Object.keys(catalogue.languages).sort();
const n = (x) => Number(x).toLocaleString('en-US');
const readme = `# Grammar tables

What each language's analyser holds in code. \`source/\` is the analyser's own files, unchanged; for the languages whose row in the
table below has figures, the tables are also written out as data. The applications do not read this folder (they read \`dict/\`
and \`lexicon/\`, and carry their analysers inside them); it is here so that the grammar can be read, compared and corrected
without reading program code. The word charts of Arabic, Greek, Hebrew, Korean and Russian are under \`lexicon/\` and are not
repeated here: for those languages this folder holds what the analyser keeps beside its chart.

## Licence

${catalogue.licence.ownWork}

${catalogue.licence.others} Each language's \`RIGHTS.md\` says which of its files and lists are the project's own and which
come from others. The licence on this dataset's card (CC BY-SA 4.0) is for \`dict/\`, \`lexicon/\`, \`bundles/\` and \`sources/\`.

## One folder per language

\`\`\`
grammar/catalogue.json            the languages, with counts
grammar/checksums/<lang>.sha256   the SHA-256 of every file of grammar/<lang>/
grammar/<lang>/inventory.json     the pack's statement of the language (varieties, features, constructions), the analyser's own
                                  statement of what it supports, and the parts of speech and feature values that occur in the forms
grammar/<lang>/lexemes-NNN.jsonl.gz
                                  one line per word-list entry (gzip, JSON lines)
grammar/<lang>/closed.json        the closed classes (articles, pronouns, prepositions, particles …) as fixed forms
grammar/<lang>/verify.json        the forms checked against the analyser: counts by result
grammar/<lang>/mismatches.jsonl.gz
                                  every form that did not come back as its own word, by name
grammar/<lang>/source/            the analyser's own files, unchanged, at their paths in the repository, and SOURCE.json (path, size,
                                  SHA-256, the commit of Rookie2401/go-v0 they are from)
grammar/THIRD-PARTY-NOTICES.md    the project's notice of what it holds from others, at the same commit
grammar/<lang>/RIGHTS.md          where the data comes from, and its licence
\`\`\`

## A row of lexemes-NNN.jsonl.gz

\`\`\`
{ "lemma": "njeri", "pos": "NOUN", "set": "nouns", "gloss": "person, human being",
  "class": { "gender": "m", "def": "njeriu", "plural": "njerëz" },
  "kind": "noun-declension", "template": "masculine, definite in -i / -u (libri, shoku)",
  "cells": [ ["njeri", "Case=Nom|Definite=Ind|Gender=Masc|Number=Sing"], ["njeriun", "Case=Acc|Definite=Def|Gender=Masc|Number=Sing"], … ] }
\`\`\`

- \`set\` is the list of the analyser the row is from; \`class\` is what that list states about the word, unchanged.
- \`cells\` are the forms the analyser's own rules generate: \`[form, features]\` or \`[form, features, note]\`. Features are
  \`Key=Value\` pairs joined by \`|\`, keys in alphabetical order; a value such as \`Gen,Dat\` means the form serves both.
- \`kind: "none"\` with \`constructions\` is a word that does not inflect. \`"paradigm": null\` means the analyser generates nothing for the row.
- \`listed\` holds forms the list itself states (an irregular table, or attested forms), where it states any.

## The check

Each generated form, each form a list states itself and each lemma is given to the analyser alone, with no sentence around it, and its readings are compared
with the row it came from: \`first\` (the first reading is that lemma and part of speech), \`listed\` (a later reading is),
\`lemma-other-pos\`, \`other-lemma\`, \`unknown\`, and \`phrase-ok\` / \`phrase-miss\` for a form of several words. A form that another
word also spells can rightly give that other word first, so a mismatch is a question for a reader, not yet an error. Nothing was
corrected to make a figure better.

## Languages

| Code | Language | Source files | KB | Word-list rows | Generated forms | Closed-class forms | Forms checked | Agree | Named mismatches |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${langs.map((l) => { const e = catalogue.languages[l]; const d = e.data; return `| \`${l}\` | ${e.name} | ${n(e.source.files)} | ${n(Math.round(e.source.bytes / 1024))} | ${d ? `${n(d.rows)} | ${n(d.generatedForms)} | ${n(d.closedClassForms)} | ${n(d.formsChecked)} | ${d.agreePercent === null ? 'none' : `${d.agreePercent} %`} | ${n(d.mismatches)}` : 'not yet | | | | |'} |`; }).join('\n')}

Three figures are low for reasons that are not errors in a table. Arabic is checked with the analyser's compiled core alone, without
the word chart under \`lexicon/ar\`: most of its \`unknown\` results are headwords of lists whose words live in that chart. An Aramaic
headword that the corpus never spells in its dictionary form is \`unknown\` to an analyser that holds attested forms only. A Thai
headword of several words is read as its parts (\`phrase-miss\`). The same limit holds for Greek, Hebrew, Korean and Russian words
outside their compiled core. Each language's \`inventory.json\` says under \`notes\` what its rows do and do not capture.

A file an analyser's folder holds that is not copied is named, with the reason, under \`leftOut\` in that language's \`source/SOURCE.json\`.

The data is machine-written from hand-written and machine-built tables and, unless a language's own notes say otherwise, has not
been reviewed by a native speaker. For its licence see "Licence" above and each language's RIGHTS.md.
`;
fs.writeFileSync(path.join(base, 'README.md'), readme);

// the Store's own card: one line in its layout block, added once
const cardPath = path.join(out, 'README.md');
if (fs.existsSync(cardPath)) {
  const card = fs.readFileSync(cardPath, 'utf8');
  const anchor = /^sources\/<lang>\/ .*$/m;
  const line = 'grammar/<lang>/           the grammar each analyser holds in code: its own files, and its tables as data where grammar/README.md says so; not read by the applications';
  let next = card;
  if (!next.includes('grammar/<lang>/') && anchor.test(next)) next = next.replace(anchor, (m) => `${m}\n${line}`);
  // the licence of the project's own work: one paragraph at the end of "Sources and licences", added once
  const mark = 'The folder `grammar/` is the exception:';
  const section = /(## Sources and licences\n[\s\S]*?)(\n## )/;
  if (!next.includes(mark) && section.test(next)) next = next.replace(section, (m, body, following) => `${body.replace(/\n+$/, '')}\n\n${mark} ${catalogue.licence.ownWork} ${catalogue.licence.others}\n${following}`);
  if (next !== card) fs.writeFileSync(cardPath, next);
}
console.log(`grammar: ${langs.length} languages verified (${langs.join(' ')}); README.md written`);
