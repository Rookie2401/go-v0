/**
 * Build of the GoLearn extension into packages/golearn-extension/dist/. Three self-contained classic scripts (a
 * content script injected with chrome.scripting cannot import modules, so nothing is split into shared chunks) and the
 * language analysers, one ES module each:
 *
 *   vite build -c packages/golearn-extension/vite.config.ts --mode content      -> dist/content.js (+ manifest.json, action/popup.html)
 *   vite build -c packages/golearn-extension/vite.config.ts --mode background   -> dist/background.js
 *   vite build -c packages/golearn-extension/vite.config.ts --mode action       -> dist/action/popup.js
 *   vite build -c packages/golearn-extension/vite.config.ts --mode analysers    -> dist/analysers/{sq,es,de,hi,th,nb,nn,la}.js (+ shared chunks)
 *   vite build -c packages/golearn-extension/vite.config.ts --mode content-harness -> dist/content.harness.js (NOT part of ext:build; run it after)
 *
 * `npm run ext:build` runs the four in order. `content-harness` is the same content script compiled with `__GOLEARN_HARNESS__` true, which
 * switches on the fixture hook of src/adapters/page.ts (`<html data-fixture-url>` on a loopback host); every other mode defines it false, so
 * the production `content.js` has no such branch (test/extension/bundle.test.ts). The harness pages under harness/ load `/dist/content.harness.js`.
 * The harness build never cleans `dist/` and is not copied into a packaged extension. It also copies the word charts to `dist/lexicon/` for the harness
 * pages, which have no worker to ask; the extension itself carries no chart and no dictionary (owner, 2026-12-02): the worker reads both from the
 * Language Store (src/background/lexicon.ts, gloss.ts).
 *
 * Albanian (the reference language) is bundled into content.js and background.js; the other analysers are separate chunks that the content script imports on demand (the manifest lists
 * `analysers/*.js` under `web_accessible_resources`). The worker cannot `import()` at all, so it never carries them: see
 * `leanBuiltins` below. The sizes are asserted by test/extension/bundle.test.ts.
 *
 * The setup / options page (`app/`, declared as `options_page: app/index.html` in the manifest) has its own build,
 * `app/vite.config.ts`, which writes to `dist/app/`. This config never builds it, and the first (content) build keeps
 * `dist/app/` in place when it clears `dist/`; run the app's build after `ext:build` for a loadable extension.
 *
 * The device-local Repository (packages/repository-local) runs the service's request handler IN the background worker
 * (`createInProcessApi`), so the background build links the real handler. Every other script has no use for it (the API client
 * module imports it only for `createInProcessApi`) and gets an empty stub at build time. The worker also swaps the Spanish
 * adapter for `src/background/esStub.ts` (`leanSpanish`, below): it carries Albanian only.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { renameDataManifests } from './manifestNames.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

const ENTRIES = {
  content: { input: path.join(here, 'src/content/index.ts'), file: 'content.js', name: 'GoLearnContent' },
  background: { input: path.join(here, 'src/background/index.ts'), file: 'background.js', name: 'GoLearnBackground' },
  action: { input: path.join(here, 'action/popup.ts'), file: 'action/popup.js', name: 'GoLearnPopup' },
  /** The content script with the harness fixture hook compiled in (the harness pages only; never shipped). */
  'content-harness': { input: path.join(here, 'src/content/index.ts'), file: 'content.harness.js', name: 'GoLearnContentHarness' },
} as const;

/**
 * The build stamp (the owner runs GoLearn as an unpacked extension: a rebuilt folder changes nothing until the browser reloads it, and nothing said which
 * build was running). The id is the first 12 characters of the commit the build was made from, plus `-dirty` when the working tree differs from it;
 * 'unknown' when git is not there. Exported so test/loading/golearn.update.test.ts can call it.
 */
export function computeBuildId(cwd: string = here): string {
  try {
    const head = execSync('git rev-parse HEAD', { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().slice(0, 12);
    if (!/^[0-9a-f]{12}$/.test(head)) return 'unknown';
    let dirty = false;
    try { dirty = execSync('git status --porcelain', { cwd, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString().trim().length > 0; } catch { /* no status: say nothing about the tree */ }
    return dirty ? `${head}-dirty` : head;
  } catch { return 'unknown'; }
}

/** Read once per process: every mode of one `ext:build` that runs in this process agrees (separate processes agree on the commit; the time may differ by seconds). */
const STAMP = { id: computeBuildId(), builtAt: new Date().toISOString() };
const stampDefine = { __GOLEARN_BUILD_ID__: JSON.stringify(STAMP.id), __GOLEARN_BUILT_AT__: JSON.stringify(STAMP.builtAt) };

/** The worker's build writes dist/build.json, so the file and background.js always carry the same stamp (the worker compares them; see src/background/selfUpdate.ts). */
function writeBuildJson(): Plugin {
  return {
    name: 'golearn-build-json',
    apply: 'build',
    closeBundle() {
      const dist = path.join(here, 'dist');
      fs.mkdirSync(dist, { recursive: true });
      fs.writeFileSync(path.join(dist, 'build.json'), `${JSON.stringify({ id: STAMP.id, builtAt: STAMP.builtAt })}\n`);
    },
  };
}

/** The analysers: one entry per language (`src/analysers/<id>.ts` exports the adapter as `adapter`). */
const ANALYSER_IDS = ['sq', 'es', 'de', 'hi', 'th', 'nb', 'nn', 'la', 'he', 'el', 'arc', 'ru', 'fr', 'ko',
  'ar'] as const;

/** The word-chart sets (src/lexicon/sets.ts). */
const LEXICON_SET_FOLDERS = ['el/ancient', 'el/modern', 'he/biblical', 'he/modern', 'ru/standard', 'ko/standard', 'ar/standard'] as const;

/**
 * The harness build only: the word charts beside `content.harness.js`, where a harness page (no `chrome.runtime`, so no worker) reads them from
 * `/dist/lexicon/` on its own origin. Never part of `ext:build`, and the manifest does not expose the folder.
 */
function copyHarnessLexicon(): Plugin {
  return {
    name: 'golearn-harness-lexicon',
    apply: 'build',
    closeBundle() {
      const dist = path.join(here, 'dist');
      for (const set of LEXICON_SET_FOLDERS) {
        const from = path.join(here, '..', '..', 'public', 'lexicon', set);
        if (fs.existsSync(path.join(from, 'manifest.json'))) {
          fs.rmSync(path.join(dist, 'lexicon', set), { recursive: true, force: true });
          fs.cpSync(from, path.join(dist, 'lexicon', set), { recursive: true });
          // the harness content script asks for a data index by its packaged name (src/dict/manifest-name.ts)
          renameDataManifests(path.join(dist, 'lexicon', set));
        }
        else console.warn(`[golearn] public/lexicon/${set} is not built (npm run lexicon:shard): the harness pages will read ${set.split('/')[0]} with its compiled core only`);
      }
    },
  };
}

/** Copy the static files once, in the first (content) build. */
function copyStatic(): Plugin {
  return {
    name: 'golearn-copy-static',
    apply: 'build',
    closeBundle() {
      const dist = path.join(here, 'dist');
      fs.mkdirSync(path.join(dist, 'action'), { recursive: true });
      fs.copyFileSync(path.join(here, 'manifest.json'), path.join(dist, 'manifest.json'));
      // Optional device-only translation credentials: never a web-accessible asset or a source-controlled file, and only when this build asks for them, so
      // that a build for the store cannot carry them by having been made on a machine that has them (GOLEARN_LOCAL_TRANSLATION=1, or setup-local-translation.ps1).
      const translationConfig = path.join(here, '..', '..', 'data', 'translation.local', 'extension-config.json');
      if (process.env.GOLEARN_LOCAL_TRANSLATION === '1' && fs.existsSync(translationConfig)) fs.copyFileSync(translationConfig, path.join(dist, 'translation.local.json'));
      else fs.rmSync(path.join(dist, 'translation.local.json'), { force: true });
      fs.copyFileSync(path.join(here, 'action/popup.html'), path.join(dist, 'action/popup.html'));
      const notices = path.join(here, '..', '..', 'THIRD-PARTY-NOTICES.md');
      if (fs.existsSync(notices)) fs.copyFileSync(notices, path.join(dist, 'THIRD-PARTY-NOTICES.md'));
      fs.cpSync(path.join(here, 'icons'), path.join(dist, 'icons'), { recursive: true });
      // no word chart and no dictionary is copied: the worker reads them from the Language Store (owner, 2026-12-02)
    },
  };
}

/** Empty `dist/` except `dist/app/` (built by the setup page's own config). */
function cleanDistKeepingApp(): Plugin {
  return {
    name: 'golearn-clean-dist',
    apply: 'build',
    buildStart() {
      const dist = path.join(here, 'dist');
      if (!fs.existsSync(dist)) return;
      for (const name of fs.readdirSync(dist)) if (name !== 'app' && name !== 'review') fs.rmSync(path.join(dist, name), { recursive: true, force: true });
    },
  };
}

/** Empty `dist/analysers/` before the analysers are written (the other modes leave it alone). */
function cleanAnalysers(): Plugin {
  return {
    name: 'golearn-clean-analysers',
    apply: 'build',
    buildStart() { fs.rmSync(path.join(here, 'dist', 'analysers'), { recursive: true, force: true }); },
  };
}

/** The API client module imports the service's request handler only for `createInProcessApi`; the extension talks over `fetch`. */
function stubServiceHandler(mode: string): Plugin {
  return {
    name: 'golearn-stub-service-handler',
    enforce: 'pre',
    resolveId(source, importer) {
      if (mode === 'background') return null; // the worker's device-local Repository needs the real handler
      if (importer && /repository-service[\\/]src[\\/]api\.ts$/.test(importer) && source === './handler') return '\0golearn-stub-handler';
      return null;
    },
    load(id) {
      return id === '\0golearn-stub-handler' ? 'export const handle = () => { throw new Error("the in-process service is not part of the extension"); };' : null;
    },
  };
}

/**
 * The pack runtime (`language-packs/src/runtime.ts`) takes its analysers from `./builtins`, which links in all five adapters.
 * In the extension's scripts that module is swapped for `src/analysers/builtins.ts`: Albanian linked in, every other language
 * read from the parser's analyser registry. Without the swap the background worker (which has no `import()`) would carry
 * German, Hindi and Thai for no reason.
 */
export function leanBuiltins(): Plugin {
  const lean = path.join(here, 'src/analysers/builtins.ts');
  return {
    name: 'golearn-lean-builtins',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && /language-packs[\\/]src[\\/]runtime\.ts$/.test(importer) && source === './builtins') return lean;
      return null;
    },
  };
}

/**
 * The linguistic service's resolver (reached by the worker through the device-local Repository) links the Spanish adapter statically.
 * The worker carries Albanian only, so there `src/adapters/es` is swapped for `src/background/esStub.ts`, which reads the parser's
 * analyser registry at call time.
 */
export function leanSpanish(): Plugin {
  const stub = path.join(here, 'src/background/esStub.ts');
  return {
    name: 'golearn-lean-spanish',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && /repository-linguistics[\\/]src[\\/]resolver\.ts$/.test(importer) && /[\\/]src[\\/]adapters[\\/]es$/.test(source)) return stub;
      return null;
    },
  };
}

/** The same for Biblical Aramaic: its corpus seed stays in dist/analysers/arc.js, and the worker gets `src/background/arcStub.ts`. */
export function leanAramaic(): Plugin {
  const stub = path.join(here, 'src/background/arcStub.ts');
  return {
    name: 'golearn-lean-aramaic',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && /repository-linguistics[\\/]src[\\/]resolver\.ts$/.test(importer) && /[\\/]src[\\/]adapters[\\/]arc$/.test(source)) return stub;
      return null;
    },
  };
}

/** The worker only resolves lexical readings; omit page-only Albanian generation, syntax and production tables. */
export function leanAlbanian(): Plugin {
  const stub = path.join(here, 'src/background/sqStub.ts');
  return {
    name: 'golearn-lean-albanian',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && /[\\/]src[\\/]adapters[\\/]sq$/.test(source)) return stub;
      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
  if (mode === 'analysers') {
    return {
      root: here,
      base: './',
      publicDir: false,
      logLevel: 'warn',
      define: { 'process.env.NODE_ENV': '"production"', __GOLEARN_HARNESS__: 'false', __GOLEARN_EXTENSION_BUILD__: 'true' },
      plugins: [cleanAnalysers()],
      build: {
        outDir: path.join(here, 'dist'),
        emptyOutDir: false,
        copyPublicDir: false,
        sourcemap: false,
        minify: true,
        target: 'chrome110',
        rollupOptions: {
          input: Object.fromEntries(ANALYSER_IDS.map((id) => [id, path.join(here, 'src/analysers', `${id}.ts`)])),
          preserveEntrySignatures: 'exports-only',
          output: { format: 'es', entryFileNames: 'analysers/[name].js', chunkFileNames: 'analysers/shared-[hash].js' },
        },
      },
    };
  }
  const entry = ENTRIES[mode as keyof typeof ENTRIES];
  if (!entry) throw new Error(`mode must be one of: ${[...Object.keys(ENTRIES), 'analysers'].join(', ')}`);
  return {
    root: here,
    base: './',
    publicDir: false,
    logLevel: 'warn',
    // only the harness build has the fixture hook (src/adapters/page.ts); everywhere else the flag is the literal false and the branch is removed
    define: { 'process.env.NODE_ENV': '"production"', __GOLEARN_HARNESS__: mode === 'content-harness' ? 'true' : 'false', __GOLEARN_EXTENSION_BUILD__: 'true', ...stampDefine },
    plugins: [stubServiceHandler(mode), leanBuiltins(), ...(mode === 'background' ? [leanSpanish(), leanAramaic(), leanAlbanian(), writeBuildJson()] : []), ...(mode === 'content' ? [cleanDistKeepingApp(), copyStatic()] : []), ...(mode === 'content-harness' ? [copyHarnessLexicon()] : [])],
    build: {
      outDir: path.join(here, 'dist'),
      emptyOutDir: false,
      copyPublicDir: false,
      modulePreload: false,
      sourcemap: false,
      minify: true,
      target: 'chrome110',
      rollupOptions: {
        input: { [mode]: entry.input },
        // the content script imports analyser chunks with a dynamic import; Vite wraps that in a preload helper that mentions import.meta, which an IIFE
        // cannot have. Rolldown replaces it with {} (the helper only reads it when a chunk has CSS dependencies, and an analyser has none): say nothing about it.
        onwarn(warning, defaultHandler) { if (warning.code === 'EMPTY_IMPORT_META') return; defaultHandler(warning); },
        output: { format: 'iife', name: entry.name, entryFileNames: entry.file },
      },
    },
  };
});
