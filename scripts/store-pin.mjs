// Records, in the Language Store's catalogue, the published revision each language's data is to be read at.
//
//   node scripts/store-pin.mjs --store <language-store> --repo GoLearn/language-store --revision <commit> [--langs de,es]
//
// An application never reads the Store's `main` for data: it reads catalogue.json from `main`, which names, per language, the exact
// commit to read from (docs/ecosystem/LANGUAGE-STORE.md, "Versions"). After the data has been published and read back, this sets
// `revision` (all languages, or --langs) and the repository's address, and writes the address into README.md. Then catalogue.json and
// README.md are published by themselves; their commit comes after the data's and changes no data.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const STORE = opt('store'), REPO = opt('repo'), REV = opt('revision'), LANGS = opt('langs')?.split(',');
if (!STORE || !REPO || !/^[0-9a-f]{40}$/.test(REV ?? '')) { console.error('needs --store, --repo and --revision (a full 40-character commit)'); process.exit(1); }
const file = path.join(STORE, 'catalogue.json');
const cat = JSON.parse(fs.readFileSync(file, 'utf8'));
cat.repository = REPO;
cat.read = `https://huggingface.co/datasets/${REPO}/resolve/<revision>/<path>`;
let n = 0;
for (const [lang, entry] of Object.entries(cat.languages)) {
  if (LANGS && !LANGS.includes(lang)) continue;
  entry.revision = REV;
  n++;
}
cat.note = 'A copy of the built dictionaries and word charts of the Go V0 project. Read a language\'s files at its revision, never at main.';
fs.writeFileSync(file, `${JSON.stringify(cat, null, 1)}\n`);
const readme = path.join(STORE, 'README.md');
const text = fs.readFileSync(readme, 'utf8');
fs.writeFileSync(readme, text.split('<owner>/<repository>').join(REPO));
console.log(`${n} languages pinned to ${REV} in catalogue.json; README.md names ${REPO}`);
