// The Great Library: copy the book lists of Biblia's four translation editions into this repository. Reads only.
//
//   node scripts/great-library/import-bible-editions.mjs --dev <folder holding biblia-spanish-pages, biblia-hindi-pages, biblia-german-pages, biblia-thai-pages>
//
// Each edition is its own standalone application with its own published site (docs/ecosystem/BIBLIA-EDITIONS.md). The Library links a book
// to an edition only when that edition's own list names the book, so this script copies from each published site its list of books (ids,
// names, sections, chapter counts) and the record of the text it holds (title, copyright line, licence), and nothing else: no verse.
// One file per edition under packages/goreview/library-sources/apps/, each with the commit of the site it was taken from.
// scripts/great-library/build.mjs reads them for the entries packages/goreview/library-sources/shown.json names.
//
// It is apart from import-apps.mjs so that adding an edition does not copy the other applications' lists again (their records would
// then move to whatever those applications hold today).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const DEV = opt('dev');
const OUT = opt('out', 'packages/goreview/library-sources/apps');
if (!DEV || !fs.existsSync(DEV)) { console.error('Give --dev <folder>: the folder that holds biblia-spanish-pages, biblia-hindi-pages, biblia-german-pages and biblia-thai-pages.'); process.exit(2); }

const EDITIONS = [
  { name: 'spanish', lang: 'es' },
  { name: 'hindi', lang: 'hi' },
  { name: 'german', lang: 'de' },
  { name: 'thai', lang: 'th' },
];
const about = 'Copied by scripts/great-library/import-bible-editions.mjs from the edition\'s own published site. Do not edit by hand.';
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

for (const { name, lang } of EDITIONS) {
  const dir = path.join(DEV, `biblia-${name}-pages`);
  const git = (...args) => execFileSync('git', ['-C', dir, ...args]).toString('utf8').trim();
  if (git('status', '--porcelain')) { console.error(`${dir} has changes that are not committed: the list would not be the published one.`); process.exit(1); }
  const canon = json(path.join(dir, 'data', lang, 'canon.json'));
  const books = (Array.isArray(canon) ? canon : canon.books).map((b) => ({ id: b.id, lang: b.lang, en: b.en, native: b.native, section: b.section, chapters: b.verses.length }));
  if (books.some((b) => b.lang !== lang)) { console.error(`${name}: a book of the list is not in ${lang}.`); process.exit(1); }
  const t = json(path.join(dir, 'data', lang, 'SOURCES.json')).text;
  const value = {
    about,
    source: { repository: `Rookie2401/biblia-${name}`, path: `data/${lang}/canon.json`, commit: git('rev-parse', 'HEAD') },
    summary: `${books.length} books in ${lang}`,
    route: '#/read/<id>/<chapter>',
    language: lang,
    text: { title: t.title, english: t.english, copyright: t.copyright, notice: t.notice, licence: t.licence, licenceUrl: t.licenceUrl, source: t.source },
    books,
  };
  fs.writeFileSync(path.join(OUT, `biblia-${name}.json`), JSON.stringify(value, null, 1) + '\n');
  console.log(`biblia-${name}: ${value.summary}, ${t.title}`);
}
