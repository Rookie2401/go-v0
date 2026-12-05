// @vitest-environment node
/**
 * `vite build -c packages/goreview/app/vite.config.ts --mode extension` writes GoReview as a page of the GoLearn extension, to
 * packages/golearn-extension/dist/review/: relative asset paths (the page is served from chrome-extension://<id>/review/index.html),
 * the fonts as for the web build, no dictionaries and no word charts (read from the Language Store), the extension binding in the script,
 * nothing else of the extension's dist touched.
 *
 * The build runs in a scratch folder shaped like the extension's dist (GOREVIEW_OUT=<scratch>/dist/review) since 2026-12-02: built in
 * the real dist, it emptied dist/review while test/audit/rights.dist, perf.engine and security.bundle were reading it, and those failed in
 * every full run. That the build's own default folder is still dist/review is read from the resolved configuration instead.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfigFromFile } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'goreview-extension-build-'));
const out = path.join(scratch, 'dist', 'review');
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const read = (...p: string[]): string => fs.readFileSync(path.join(out, ...p), 'utf8');
const bundle = (): string => fs.readdirSync(path.join(out, 'assets')).filter((f) => f.endsWith('.js')).map((f) => read('assets', f)).join('\n');

describe('the extension build of GoReview', () => {
  let sibling = false;

  beforeAll(() => {
    // a file beside review/, as the extension's own files are, that this build must leave alone
    const marker = path.join(scratch, 'dist', '.goreview-app-build-test');
    fs.mkdirSync(path.dirname(marker), { recursive: true });
    fs.writeFileSync(marker, 'kept');
    // the build's own defaults: no dictionary list and no asset base from the machine that runs the test
    const env: NodeJS.ProcessEnv = { ...process.env, GOREVIEW_OUT: out };
    delete env.GOREVIEW_DICT;
    delete env.GOREVIEW_ASSET_BASE;
    execFileSync(process.execPath, [vite, 'build', '-c', 'packages/goreview/app/vite.config.ts', '--mode', 'extension'], { cwd: root, stdio: 'pipe', timeout: 120_000, env });
    sibling = fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === 'kept';
    fs.rmSync(marker, { force: true });
  }, 150_000);
  afterAll(() => { fs.rmSync(scratch, { recursive: true, force: true }); });

  it('writes the page, its script and stylesheet, config.json and the licence files to dist/review, with relative references only', () => {
    const html = read('index.html');
    expect(html).toMatch(/<script type="module" crossorigin src="\.\/assets\/[^"]+\.js"><\/script>/);
    expect(html).toMatch(/href="\.\/assets\/[^"]+\.css"/);
    expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    expect(html).not.toMatch(/(?:src|href)="\/(?!\/)/);
    expect(html).toContain('<title>GoReview</title>');
    for (const f of ['config.json', 'THIRD-PARTY-NOTICES.md', 'EB-Garamond-OFL.txt']) expect(fs.existsSync(path.join(out, f)), f).toBe(true);
    expect(JSON.parse(read('config.json'))).toMatchObject({ serviceUrl: expect.stringMatching(/^https?:\/\//) });
  });

  it('carries no dictionary of its own: the exercises read glosses from the Language Store at its pinned revision; the fonts are beside the stylesheet', () => {
    // owner, 2026-12-02: the extension stops carrying its own copy of the dictionaries (1.1 GB) now that the Store is read
    expect(fs.existsSync(path.join(out, 'dict'))).toBe(false);
    const pin = JSON.parse(fs.readFileSync(path.join(root, 'packages', 'language-packs', 'language-store.json'), 'utf8')) as { base: string };
    // never './' here: with no dict/ folder in the build, every meaning would be a 404
    expect(JSON.parse(read('config.json'))).toMatchObject({ assetBaseUrl: pin.base });
    expect(fs.readdirSync(path.join(out, 'assets', 'fonts')).some((f) => f.endsWith('.woff2'))).toBe(true);
    // the whole page is small again: one dictionary slipping back in adds tens to hundreds of MiB
    let bytes = 0;
    const walk = (d: string): void => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else bytes += fs.statSync(f).size; } };
    walk(out);
    expect(bytes).toBeLessThan(150 * 1024 * 1024);
  });

  it('is the app with its extension binding: it reaches the on-device Repository through the worker and needs no eval', () => {
    const code = bundle();
    expect(code).toContain('golearn:local-repo');
    expect(code).toContain('chrome-extension:');
    expect(code).not.toMatch(/\beval\s*\(|new Function\s*\(/);
    expect(code).not.toMatch(/sendBeacon|WebSocket|XMLHttpRequest/);
  });

  it('ships no file named manifest.json: the Chrome Web Store counts every one, so the data indexes carry another name', () => {
    const found: string[] = [];
    const walk = (d: string): void => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name === 'manifest.json') found.push(path.relative(out, f)); } };
    walk(out);
    expect(found).toEqual([]);
  });

  it('carries no word chart of its own: the page asks the extension\'s worker, which reads the Language Store and keeps what it read', () => {
    // owner, 2026-12-05: "Move the GoReview charts to the hugging face database" (909 files, 40.5 MB, were here as lexicon/)
    expect(fs.existsSync(path.join(out, 'lexicon'))).toBe(false);
    const all: string[] = [];
    const walk = (d: string): void => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else all.push(path.relative(out, f).split(path.sep).join('/')); } };
    walk(out);
    expect(all.filter((f) => /\.json\.gz$/.test(f) || /(^|\/)(index-manifest|koine-index)\.json$/.test(f))).toEqual([]);
    const code = bundle();
    // the message the worker answers with a chart file, and the two whole indexes the Store holds in place of the build's derived files
    expect(code).toContain('golearn:lexicon-file');
    expect(code).toContain('lexicon/el/koine-index.json');
    expect(code).toContain('lexicon/he/biblical-index.json');
    // with no dictionary and no chart the page is a few megabytes
    const bytes = all.reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0);
    expect(bytes).toBeLessThan(15 * 1024 * 1024);
  });

  it('carries nothing of the Great Library: no picture, no catalogue, none of its screen or stylesheet (it is part of GoReview on the web and in the app)', () => {
    const assets = fs.readdirSync(path.join(out, 'assets'));
    expect(assets.filter((f) => /^gl-|^library-/.test(f))).toEqual([]); // the Library's files are all named gl-…; its screen's chunk is library-…
    const code = bundle();
    expect(code).not.toMatch(/gl-chronicle|Opening the Library|entry-library/);
    expect(code).toContain('The Great Library is part of GoReview on the web and in the GoReview app.'); // what #/library says there
    const css = assets.filter((f) => f.endsWith('.css')).map((f) => read('assets', f)).join('\n');
    expect(css).not.toMatch(/\.gl-chronicle|\.gl-profile/);
  });

  it('leaves the rest of the extension’s dist alone (only dist/review is emptied)', () => {
    expect(sibling).toBe(true);
  });

  it('builds into packages/golearn-extension/dist/review when no other folder is named', async () => {
    const kept = process.env.GOREVIEW_OUT;
    delete process.env.GOREVIEW_OUT;
    try {
      const loaded = await loadConfigFromFile({ command: 'build', mode: 'extension' }, path.join(root, 'packages', 'goreview', 'app', 'vite.config.ts'), root, 'silent');
      expect(path.resolve(loaded!.config.build!.outDir!)).toBe(path.join(root, 'packages', 'golearn-extension', 'dist', 'review'));
      expect(loaded!.config.build!.emptyOutDir).toBe(true);
    } finally { if (kept !== undefined) process.env.GOREVIEW_OUT = kept; }
  }, 60_000);
});
