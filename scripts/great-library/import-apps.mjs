// The Great Library: copy the catalogues of the dedicated reading applications into this repository. Reads only.
//
//   node scripts/great-library/import-apps.mjs --dev <folder holding the applications' repositories> --westerncanon <folder holding registry.ts, edition.ts, types.ts> --westerncanon-commit <sha>
//
// Each application of the GoLearn family keeps its own list of what it holds. The Library links a work to an application only when that
// application's own list names the work, so this script copies those lists (titles, authors, languages, the ids its addresses are built from)
// and nothing else: no text of any work. One file per application under packages/goreview/library-sources/apps/, each with the commit it was
// taken from. scripts/great-library/build.mjs joins them to the timeline.
//
//   Biblia          this repository, packages/biblia/public/data/canon.json (39 books of the Hebrew Bible, 27 of the Greek New Testament)
//   Vetus           <dev>/vetus-v0/src/data/canon.json (the Septuagint and the Vulgate)
//   Euclid          <dev>/euclid-elements/public/data/elements.json (the thirteen books; titles and first unit only)
//   Слово           <dev>/slovo-v0/data/corpus-manifest.json
//   Lisān           <dev>/lisan-v0/data/corpus-manifest.json
//   Western Canon   src/library/registry.ts of Rookie2401/westerncanon at a named commit (fetched by hand into a folder; see --westerncanon)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const DEV = opt('dev');
const WC = opt('westerncanon');
const WC_COMMIT = opt('westerncanon-commit');
const OUT = opt('out', 'packages/goreview/library-sources/apps');
if (!DEV || !fs.existsSync(DEV)) { console.error('Give --dev <folder>: the folder that holds vetus-v0, euclid-elements, slovo-v0 and lisan-v0.'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

const head = (dir) => { try { return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD']).toString('utf8').trim(); } catch { return null; } };
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (name, value) => {
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(value, null, 1) + '\n');
  console.log(`${name}: ${value.summary}`);
};
const about = 'Copied by scripts/great-library/import-apps.mjs from the application\'s own catalogue. Do not edit by hand.';

// ── Biblia ──
{
  const file = 'packages/biblia/public/data/canon.json';
  const canon = json(file);
  const books = (Array.isArray(canon) ? canon : canon.books).map((b) => ({ id: b.id, lang: b.lang, en: b.en, native: b.native, section: b.section, chapters: b.verses.length }));
  write('biblia', {
    about, source: { repository: 'Rookie2401/go-v0', path: file, commit: head('.') },
    summary: `${books.length} books (${books.filter((b) => b.lang === 'he').length} Hebrew, ${books.filter((b) => b.lang === 'el').length} Greek)`,
    route: '#/read/<id>/<chapter>',
    books,
  });
}

// ── Vetus ──
{
  const dir = path.join(DEV, 'vetus-v0');
  const canon = json(path.join(dir, 'src', 'data', 'canon.json'));
  const books = (Array.isArray(canon) ? canon : canon.books).map((b) => ({ id: b.id, lang: b.lang, en: b.en, native: b.native, section: b.section, chapters: b.verses.length }));
  write('vetus', {
    about, source: { repository: 'Rookie2401/vetus', path: 'src/data/canon.json', commit: head(dir) },
    summary: `${books.length} books (${books.filter((b) => b.lang === 'gr').length} Greek, ${books.filter((b) => b.lang === 'la').length} Latin)`,
    route: '#/read/<id>/<chapter>',
    books,
  });
}

// ── Euclid's Elements ──
{
  const dir = path.join(DEV, 'euclid-elements');
  const data = json(path.join(dir, 'public', 'data', 'elements.json'));
  const books = data.books.map((b) => ({ id: b.id, number: b.number, roman: b.roman, title: b.title, firstUnit: b.units[0].id, units: b.units.length }));
  write('euclid', {
    about, source: { repository: 'Rookie2401/euclid-elements', path: 'public/data/elements.json', commit: head(dir) },
    summary: `${books.length} books of the Elements, in Greek`,
    route: '#/read/<number>/<firstUnit>',
    language: 'grc',
    books,
  });
}

// ── Слово ──
{
  const dir = path.join(DEV, 'slovo-v0');
  const works = json(path.join(dir, 'data', 'corpus-manifest.json')).works.map((w) => ({ slug: w.slug, author: w.author, title: w.title, year: w.year, level: w.level }));
  write('slovo', {
    about, source: { repository: 'Rookie2401/slovo', path: 'data/corpus-manifest.json', commit: head(dir) },
    summary: `${works.length} works in Russian`,
    route: null,
    language: 'ru',
    works,
  });
}

// ── Lisān ──
{
  const dir = path.join(DEV, 'lisan-v0');
  const works = json(path.join(dir, 'data', 'corpus-manifest.json')).works.map((w) => ({ slug: w.slug, author: w.author || null, title: w.title, titleEn: w.title_en, year: w.year || null, level: w.level, register: w.register ?? null }));
  write('lisan', {
    about, source: { repository: 'Rookie2401/lisan', path: 'data/corpus-manifest.json', commit: head(dir) },
    summary: `${works.length} works in Arabic`,
    route: null,
    language: 'ar',
    works,
  });
}

// ── Western Canon ──
if (WC) {
  if (!WC_COMMIT) { console.error('Give --westerncanon-commit <sha>: the commit of Rookie2401/westerncanon the three files were taken from.'); process.exit(2); }
  const source = fs.readFileSync(path.join(WC, 'registry.ts'), 'utf8')
    // the registry filters by the edition being built (a build-time setting): the Library wants every work, and says itself which edition serves it
    .replace(/import \{ inEdition \} from '\.\/edition\.ts';/, 'const inEdition = () => true;')
    + '\nexport { ALL_AUTHORS, ALL_WORKS };\n';
  if (!source.includes('const inEdition = () => true;')) throw new Error('registry.ts no longer imports inEdition as expected.');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'great-library-wc-'));
  const bundle = path.join(scratch, 'registry.mjs');
  await build({ stdin: { contents: source, loader: 'ts', resolveDir: WC }, bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'silent' });
  const R = await import(pathToFileURL(bundle).href);
  fs.rmSync(scratch, { recursive: true, force: true });
  const authors = R.ALL_AUTHORS.map((a) => ({ id: a.id, name: a.displayName, year: a.sortYear, dates: a.datesLabel ?? null }));
  const works = R.ALL_WORKS.map((w) => ({
    id: w.id, author: w.authorId, title: w.title, commonTitle: w.commonTitle ?? null, group: w.group ?? null, language: w.language,
    meta: w.meta ?? null,
    translator: w.source?.translator ?? null, editor: w.source?.editor ?? null, edition: w.source?.edition ?? null, licence: w.source?.license ?? null,
    // edition.ts: the English site carries every English text; the original-language site every other text and the works written in English
    editions: w.language === 'en' ? (w.source?.translator ? ['en'] : ['en', 'original']) : ['original'],
  }));
  write('westerncanon', {
    about, source: { repository: 'Rookie2401/westerncanon', path: 'src/library/registry.ts', commit: WC_COMMIT },
    summary: `${works.length} texts by ${authors.length} authors`,
    route: '#/work/<id>',
    authors, works,
  });
}
