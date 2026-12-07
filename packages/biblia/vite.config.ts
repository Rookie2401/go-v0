/**
 * Build of Biblia (packages/biblia/README.md).
 *
 *   vite build -c packages/biblia/vite.config.ts                   -> packages/biblia/dist/   a static site with relative URLs: index.html, assets/*.js,
 *          styles.css, data/ (the texts copied by npm run biblia:import), lexicon/he/biblical-index.json and lexicon/el/koine-index.json (the full
 *          form indexes built by npm run he:build-biblical / el:build-koine; left out, with a warning, when they have not been built).
 *   vite build -c packages/biblia/vite.config.ts --mode extension  -> packages/golearn-extension/dist/biblia/   the same app as a page of the GoLearn
 *          extension, where its lookups and marks reach the on-device Repository. Run it AFTER npm run ext:build (that build empties dist/).
 *   vite build -c packages/biblia/vite.config.ts --mode standalone -> packages/biblia/dist-standalone/   the installable web app (docs/ecosystem/BIBLIA-STANDALONE.md):
 *          the same static site plus config.json (the Repository address; BIBLIA_SERVICE_URL sets it in the copy), a web manifest, icons, the iOS meta tags,
 *          the edition marker the app reads (<meta name="biblia-edition" content="standalone">), a service worker (sw.js, stamped with a build id and the
 *          shell's precache list) and its registration, inlined into index.html. The texts and lexicon are not precached: the worker keeps each file once read.
 *   BIBLIA_OUT=<folder> puts any of the builds in that folder instead; BIBLIA_SERVICE_URL=https://repo.example.org sets the standalone edition's service address.
 *   vite -c packages/biblia/vite.config.ts   serves the app for development (port 5199) with the repository's public/lexicon.
 *
 *   --mode <id> / --mode standalone-<id> (or BIBLIA_EDITION=<id>), id one of hi, th, de, es: a translation edition (src/edition.ts;
 *          docs/ecosystem/BIBLIA-EDITIONS.md) into dist-<id>/ or dist-standalone-<id>/: the same app over that Bible, a separate system on its own
 *          site. Its public folder is assembled in packages/biblia/.edition-<id>/ (git-ignored) from public/ without the original texts (data/),
 *          its own manifest (from edition.site), what editions/<id>/ holds (a stylesheet edition-<id>.css with its face, fonts/) and data/<id>/ —
 *          the 66 books, canon.json and SOURCES.json — read from the committed USFM (edition.translation.usfm) by src/usfm.ts at every build
 *          and serve. No lexicon is copied: the language's analyser carries its word list in the bundle, as in the GoLearn extension.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { TRANSLATION_EDITIONS, editionOf, type Edition } from './src/edition';
import { buildEditionText } from './src/usfm';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const INDEXES = [['he', 'biblical-index.json'], ['el', 'koine-index.json']] as const;

/** Development only: serve /lexicon/<lang>/<file> from the repository's public/lexicon. */
function devLexicon(): Plugin {
  return {
    name: 'biblia-lexicon-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/lexicon', (req, res, next) => {
        // <lang>/<file>.json, or the shard folder <lang>/ancient/<prefix>.json[.gz] (the prefix is Greek letters, URL-encoded by the browser)
        const rel = decodeURIComponent((req.url ?? '').split('?')[0].replace(/^\/+/, ''));
        const file = path.join(repoRoot, 'public', 'lexicon', rel);
        if (!/^[a-z]{2}\/([a-z-]+\.json|[a-z]+\/[^/]+\.json(\.gz)?)$/u.test(rel) || !fs.existsSync(file)) return next();
        // a .gz shard is sent as the gzip bytes it is (no Content-Encoding): the loader inflates it itself, as it does in the extension
        res.setHeader('Content-Type', rel.endsWith('.gz') ? 'application/gzip' : 'application/json');
        fs.createReadStream(file).pipe(res);
      });
    },
  };
}

/** Build only: copy the full form indexes beside the texts (Vite's publicDir already copies public/data). */
function copyIndexes(outDir: string): Plugin {
  return {
    name: 'biblia-indexes',
    apply: 'build',
    closeBundle() {
      for (const [lang, file] of INDEXES) {
        const from = path.join(repoRoot, 'public', 'lexicon', lang, file);
        if (!fs.existsSync(from)) { console.warn(`[biblia] ${from} is not built (npm run ${lang === 'he' ? 'he:build-biblical' : 'el:build-koine'}); the reader will fall back to the compiled core`); continue; }
        fs.mkdirSync(path.join(outDir, 'lexicon', lang), { recursive: true });
        fs.copyFileSync(from, path.join(outDir, 'lexicon', lang, file));
      }
      // the sharded tables (npm run lexicon:shard): Ancient Greek (130 gzip shards, 12 MB), Modern Greek (53, 6.4 MB), Modern Hebrew (23, 2.7 MB);
      // the Biblical Hebrew index travels whole above, so its shards are not needed here
      for (const set of ['el/ancient', 'el/modern', 'he/modern']) {
        const shards = path.join(repoRoot, 'public', 'lexicon', set);
        if (fs.existsSync(path.join(shards, 'manifest.json'))) fs.cpSync(shards, path.join(outDir, 'lexicon', set), { recursive: true });
        else console.warn(`[biblia] public/lexicon/${set} is not built (npm run lexicon:shard); the Variants tab will show less for that period`);
      }
    },
  };
}

/** GoReview's thin native reader: retain the fonts/UI but remove all reference corpora from the staged app. */
function thinNativeReferenceFiles(outDir: string): Plugin {
  return { name: 'biblia-thin-native-reference-files', apply: 'build', closeBundle() {
    for (const dir of ['data', 'lexicon']) fs.rmSync(path.join(outDir, dir), { recursive: true, force: true });
  } };
}

function resolveReferenceBase(raw: string | undefined): string {
  if (!raw) return '';
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error(`BIBLIA_REFERENCE_ASSET_BASE is not a URL: ${raw}`); }
  if (u.protocol !== 'https:' || !/^\/datasets\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/resolve\/[a-f0-9]{40}\/$/i.test(u.pathname)
    || u.hostname !== 'huggingface.co' || u.search || u.hash || u.username || u.password) {
    throw new Error('BIBLIA_REFERENCE_ASSET_BASE must be an immutable Hugging Face dataset revision URL without query, fragment, or credentials.');
  }
  return u.href.replace(/\/+$/, '') + '/';
}

// ---- the standalone (installable) edition -------------------------------------------------------------------------------------------------

const pwaSource = path.join(here, 'public');
/** Files of public/ that belong to the standalone edition only: the other builds drop them from their output. */
const PWA_FILES = ['manifest.webmanifest', 'sw.js', 'register.js', 'icons'];

/**
 * BIBLIA_SERVICE_URL (https, or http on localhost / 127.0.0.1; no query, fragment or credentials) replaces config.json's serviceUrl in the
 * copy. A trailing slash is dropped. Anything else throws, so a typo cannot ship. Unset or empty: the source config.json's address.
 */
function resolveServiceUrl(override: string | undefined, fallback: string): string {
  if (!override) return fallback;
  let u: URL;
  try { u = new URL(override); } catch { throw new Error(`BIBLIA_SERVICE_URL is not a URL: ${override}`); }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (!(u.protocol === 'https:' || (u.protocol === 'http:' && local)) || u.search || u.hash || u.username || u.password) {
    throw new Error(`BIBLIA_SERVICE_URL must be an https URL (http only on localhost), with no query, fragment or credentials: ${override}`);
  }
  return u.origin + u.pathname.replace(/\/$/, '');
}

/** Every file under the given top-level folders of the build (relative, forward slashes, sorted). */
function filesUnder(outDir: string, only: (rel: string) => boolean): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      const rel = path.relative(outDir, full).split(path.sep).join('/');
      if (e.isDirectory()) walk(full); else if (only(rel)) out.push(rel);
    }
  };
  if (fs.existsSync(outDir)) walk(outDir);
  return out.sort();
}

const isData = (rel: string): boolean => rel.startsWith('data/') || rel.startsWith('lexicon/');
/** What the worker precaches: every file of the build except the texts and lexicon, the worker itself, the registration source and source maps. */
const shellFiles = (outDir: string): string[] => filesUnder(outDir, (rel) => !isData(rel) && rel !== 'sw.js' && rel !== 'register.js' && !rel.endsWith('.map'));

function hashFiles(outDir: string, files: string[]): string {
  const hash = crypto.createHash('sha256');
  for (const f of files) { hash.update(f); hash.update('\0'); hash.update(fs.readFileSync(path.join(outDir, f))); }
  return hash.digest('hex').slice(0, 12);
}

/** Standalone build only: config.json (with the service address), the manifest and icons, and sw.js stamped with the shell's build id, the data id, the precache list and the
 * prefix of its caches (the Hindi edition's worker keeps its own caches, so the two editions on one site never delete each other's). */
function writeStandalone(outDir: string, pwaSource: string, cachePrefix: string): void {
  const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8')) as { serviceUrl: string; assetBaseUrl: string };
  const serviceUrl = resolveServiceUrl(process.env.BIBLIA_SERVICE_URL, config.serviceUrl);
  if (!process.env.BIBLIA_SERVICE_URL) console.warn(`[biblia] BIBLIA_SERVICE_URL is not set: config.json keeps ${config.serviceUrl}, an address only this computer can reach (set it to the https address of the Repository service to publish)`);
  fs.writeFileSync(path.join(outDir, 'config.json'), JSON.stringify({ ...config, serviceUrl }, null, 2) + '\n');
  fs.copyFileSync(path.join(pwaSource, 'manifest.webmanifest'), path.join(outDir, 'manifest.webmanifest'));
  fs.cpSync(path.join(pwaSource, 'icons'), path.join(outDir, 'icons'), { recursive: true });
  const shell = shellFiles(outDir);
  const buildId = hashFiles(outDir, shell);
  const dataId = hashFiles(outDir, filesUnder(outDir, isData));
  const list = ['./', ...shell.map((f) => './' + f)];
  const worker = fs.readFileSync(path.join(pwaSource, 'sw.js'), 'utf8')
    .split('__BUILD_ID__').join(buildId)
    .split('__DATA_ID__').join(dataId)
    .split('__PRECACHE__').join(JSON.stringify(list, null, 2))
    .split('__CACHE_PREFIX__').join(cachePrefix);
  fs.writeFileSync(path.join(outDir, 'sw.js'), worker);
  // register.js is inlined into index.html; the copy Vite made from public/ is not needed
  fs.rmSync(path.join(outDir, 'register.js'), { force: true });
}

/** Runs after copyIndexes (plugin order), so the lexicon files are already in the output when the data id is computed. */
function standaloneFiles(outDir: string, pwaSource: string, cachePrefix: string): Plugin {
  return { name: 'biblia-standalone-files', apply: 'build', closeBundle() { writeStandalone(outDir, pwaSource, cachePrefix); } };
}

/** The default and extension builds: public/ also holds the standalone edition's files (manifest, worker, icons); they stay out of those outputs. */
function withoutStandaloneFiles(outDir: string): Plugin {
  return { name: 'biblia-no-standalone-files', apply: 'build', closeBundle() { for (const f of PWA_FILES) fs.rmSync(path.join(outDir, f), { recursive: true, force: true }); } };
}

/** Standalone build only: the edition marker the app reads, the manifest and iOS tags, and the worker's registration (inline, runs after load). */
function standaloneHtml(appTitle: string): Plugin {
  const register = fs.readFileSync(path.join(pwaSource, 'register.js'), 'utf8');
  return {
    name: 'biblia-standalone-html',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tags = [
          '<meta name="biblia-edition" content="standalone">',
          '<link rel="manifest" href="./manifest.webmanifest">',
          '<meta name="apple-mobile-web-app-capable" content="yes">',
          '<meta name="mobile-web-app-capable" content="yes">',
          '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
          `<meta name="apple-mobile-web-app-title" content="${appTitle}">`,
          '<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">',
          '<link rel="icon" type="image/svg+xml" href="./icons/icon.svg">',
        ].join('\n');
        // viewport-fit=cover is already in index.html; add it if a later edit drops it
        const withViewport = /<meta name="viewport"[^>]*viewport-fit=cover/.test(html)
          ? html
          : html.replace(/(<meta name="viewport" content=")([^"]*)(")/, (_m, a: string, b: string, c: string) => `${a}${b}, viewport-fit=cover${c}`);
        return withViewport
          .replace('</head>', () => `${tags}\n</head>`)
          .replace('</body>', () => `<script>\n${register}</script>\n</body>`);
      },
    },
  };
}

// ---- the translation editions -----------------------------------------------------------------------------------------------------------

const editionPublic = (e: Edition): string => path.join(here, `.edition-${e.id}`);

/**
 * A translation edition's public folder, assembled afresh: public/ without the original texts, its manifest, what editions/<id>/ holds
 * (stylesheet, face) and its text as Biblia's JSON (data/<id>/<Book>.json, canon.json, SOURCES.json with the attribution, the licence and the
 * changes, as the licence asks). Throws when the USFM is missing or a book does not parse, so a broken text cannot ship.
 */
export function assembleEditionPublic(e: Edition, out: string = editionPublic(e)): { books: number; verses: number } {
  const tr = e.translation;
  if (!tr) throw new Error(`${e.id} is not a translation edition`);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const d of fs.readdirSync(pwaSource, { withFileTypes: true })) {
    if (d.name === 'data' || d.name === 'manifest.webmanifest') continue;
    fs.cpSync(path.join(pwaSource, d.name), path.join(out, d.name), { recursive: true });
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(pwaSource, 'manifest.webmanifest'), 'utf8')) as Record<string, unknown>;
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({ ...manifest, name: e.site.title, short_name: e.site.appName, description: e.site.description }, null, 2) + '\n');
  const own = path.join(here, 'editions', e.id);
  if (fs.existsSync(own)) {
    for (const d of fs.readdirSync(own, { withFileTypes: true })) {
      if (d.isDirectory()) fs.cpSync(path.join(own, d.name), path.join(out, d.name), { recursive: true });
      else if (d.name.endsWith('.css')) fs.copyFileSync(path.join(own, d.name), path.join(out, d.name));
    }
  }
  const dir = path.join(repoRoot, tr.usfm.dir);
  const files = new Map<string, string>();
  for (const f of fs.readdirSync(dir)) {
    const m = tr.usfm.file.exec(f);
    if (m) files.set(m[1], fs.readFileSync(path.join(dir, f), 'utf8'));
  }
  const { canon, books } = buildEditionText(files, tr.lang, tr.usfm.options);
  const data = path.join(out, 'data', tr.lang);
  fs.mkdirSync(data, { recursive: true });
  for (const b of books) fs.writeFileSync(path.join(data, `${b.book}.json`), JSON.stringify({ lang: tr.lang, ...b }));
  fs.writeFileSync(path.join(data, 'canon.json'), JSON.stringify(canon));
  const { shareAlike, ...text } = tr.attribution;
  const filesNote = shareAlike ? `The JSON files of this folder are the verses as Biblia reads them, shared under the same licence (${tr.attribution.licence}).`
    : tr.attribution.licenceUrl ? `The JSON files of this folder are the verses as Biblia reads them, under the licence of the text (${tr.attribution.licence}).`
    : 'The JSON files of this folder are the verses as Biblia reads them; the text is in the public domain.';
  fs.writeFileSync(path.join(data, 'SOURCES.json'), JSON.stringify({ text, files: filesNote }, null, 2) + '\n');
  return { books: books.length, verses: canon.reduce((n, r) => n + r.verses.reduce((a, b) => a + b, 0), 0) };
}

/** A translation edition's page: its name in the tab, and its own stylesheet (when editions/<id>/ has one) after styles.css. */
function editionHtml(e: Edition): Plugin {
  const css = fs.existsSync(path.join(here, 'editions', e.id, `edition-${e.id}.css`));
  return {
    name: 'biblia-edition-html',
    transformIndexHtml: {
      // after Vite's own pass: the stylesheet is a public file, copied as it is, not a module to bundle
      order: 'post',
      handler(html) {
        const titled = html.replace('<title>Biblia</title>', () => `<title>${e.site.title}</title>`);
        // last in <head>, after the bundled styles.css
        return css ? titled.replace('</head>', () => `<link rel="stylesheet" href="./edition-${e.id}.css">\n</head>`) : titled;
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  // --mode <id> / standalone-<id> (the npm scripts) or BIBLIA_EDITION=<id>: a translation edition
  const ids = TRANSLATION_EDITIONS.map((e) => e.id as string);
  const modeId = mode.replace(/^standalone-/, '');
  const id = process.env.BIBLIA_EDITION || (ids.includes(modeId) ? modeId : '');
  if (id && !ids.includes(id)) throw new Error(`BIBLIA_EDITION must be one of ${ids.join(', ')} or unset: ${id}`);
  const edition = id ? editionOf(id) : undefined;
  const standalone = mode === 'standalone' || (mode.startsWith('standalone-') && !!edition);
  const referenceBase = resolveReferenceBase(process.env.BIBLIA_REFERENCE_ASSET_BASE);
  // BIBLIA_OUT=<folder> puts the build there instead (the GoReview iPhone stage builds Biblia into its web/biblia/)
  const outDir = process.env.BIBLIA_OUT ? path.resolve(repoRoot, process.env.BIBLIA_OUT)
    : mode === 'extension' ? path.join(repoRoot, 'packages', 'golearn-extension', 'dist', edition ? `biblia-${edition.id}` : 'biblia')
    : path.join(here, `${standalone ? 'dist-standalone' : 'dist'}${edition ? `-${edition.id}` : ''}`);
  // a bad BIBLIA_SERVICE_URL stops the build before anything is bundled
  if (standalone) resolveServiceUrl(process.env.BIBLIA_SERVICE_URL, '');
  if (edition) {
    const { books, verses } = assembleEditionPublic(edition);
    console.log(`[biblia] ${edition.translation!.languageName} edition: ${books} books, ${verses} verses in ${path.relative(repoRoot, editionPublic(edition))}`);
  }
  const publicDir = edition ? editionPublic(edition) : pwaSource;
  return {
    root: here,
    base: './',
    publicDir,
    define: { __BIBLIA_EDITION__: JSON.stringify(edition ? edition.id : 'original'), __BIBLIA_REFERENCE_ASSET_BASE__: JSON.stringify(referenceBase) },
    plugins: [
      ...(edition ? [editionHtml(edition)] : [devLexicon(), ...(referenceBase ? [] : [copyIndexes(outDir)])]),
      ...(standalone ? [standaloneFiles(outDir, publicDir, edition ? `${edition.site.slug}-` : 'biblia-'), standaloneHtml(edition ? edition.site.appName : 'Biblia')] : [withoutStandaloneFiles(outDir)]),
      ...(referenceBase ? [thinNativeReferenceFiles(outDir)] : []),
    ],
    build: { outDir, emptyOutDir: true, target: 'es2022', sourcemap: false, rollupOptions: { input: path.join(here, 'index.html') } },
    server: { port: 5199, strictPort: true, host: '127.0.0.1', fs: { allow: [repoRoot] } },
  };
});
