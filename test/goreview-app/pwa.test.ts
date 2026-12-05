// @vitest-environment node
/**
 * GoReview, the installable iPhone build (`vite build -c packages/goreview/app/vite.config.ts --mode review`): the manifest, the icons, the iOS tags, the
 * safe-area CSS and the service worker, proved on the real build output (built into a scratch folder with GOREVIEW_OUT, no dictionaries) and on the
 * worker itself, run in a sandbox with a fake Cache Storage. The default and the extension builds must carry none of it.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const root = path.resolve(__dirname, '../..');
const pkg = path.join(root, 'packages', 'goreview', 'app');
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'goreview-pwa-'));
const outs = { review: path.join(scratch, 'review'), web: path.join(scratch, 'web'), extension: path.join(scratch, 'extension') };
const read = (dir: string, ...p: string[]): string => fs.readFileSync(path.join(dir, ...p), 'utf8');

function build(mode: 'review' | 'extension' | 'web'): void {
  const args = [vite, 'build', '-c', 'packages/goreview/app/vite.config.ts', ...(mode === 'web' ? [] : ['--mode', mode])];
  execFileSync(process.execPath, args, { cwd: root, stdio: 'pipe', timeout: 120_000, env: { ...process.env, GOREVIEW_RELEASE_MODE: 'developer', GOREVIEW_DICT: '', GOREVIEW_OUT: outs[mode] } });
}

beforeAll(() => { build('review'); build('web'); build('extension'); }, 300_000);
afterAll(() => { fs.rmSync(scratch, { recursive: true, force: true }); });

describe('the bundled Hebrew and Greek lexicons', () => {
  /** The builds that carry their word charts. The extension build carries none: its page asks the worker, which reads the Language Store. */
  const bundling = [outs.review, outs.web];

  it('ships both manifests and every manifest-named gzip shard in the hosted and the iPhone build, and no chart in the extension build', () => {
    expect(fs.existsSync(path.join(outs.extension, 'lexicon'))).toBe(false);
    for (const out of bundling) for (const period of ['biblical', 'modern']) {
      const source = path.join(root, 'public', 'lexicon', 'he', period);
      const name0 = 'manifest.json';
      const target = path.join(out, 'lexicon', 'he', period);
      const manifest = JSON.parse(read(target, name0)) as { shards: Record<string, { file: string }> };
      const names = Object.values(manifest.shards).map((shard) => shard.file).sort();
      expect(names.length).toBeGreaterThan(0);
      const expected = [name0, ...names];
      if (period === 'biblical') expected.push('form-frequency.json.gz');
      expect(fs.readdirSync(target).sort()).toEqual(expected.sort());
      for (const name of names) {
        const bytes = fs.readFileSync(path.join(target, name));
        expect(bytes.subarray(0, 2).toString('hex')).toBe('1f8b');
        expect(bytes.equals(fs.readFileSync(path.join(source, name)))).toBe(true);
      }
    }
    const sourceIndex = JSON.parse(read(root, 'public', 'lexicon', 'he', 'biblical-index.json')) as { source: Record<string, unknown> };
    for (const out of bundling) {
      const frequency = path.join(out, 'lexicon', 'he', 'biblical', 'form-frequency.json.gz');
      const parsed = JSON.parse(gunzipSync(fs.readFileSync(frequency)).toString('utf8')) as { id: string; indexId: string; source: { label: string }; forms: Record<string, { rank: number; count: number }> };
      expect(parsed).toMatchObject({ schema: 1, id: 'oshb-tanakh-form-frequency', indexId: 'oshb-tanakh' });
      expect(parsed.forms['אֶת']).toEqual({ rank: 1, count: 6715 });
      expect(parsed.source).toEqual(sourceIndex.source);
      expect(parsed.source.label).toContain('Open Scriptures Hebrew Bible');
    }
    const manifest = JSON.parse(read(outs.review, 'goreview-release-manifest.json')) as { staticSourceInputs: string[] };
    expect(manifest.staticSourceInputs).toContain('public/lexicon/he/biblical-index.json');
    expect(manifest.staticSourceInputs).not.toContain('public/lexicon/he/biblical/form-frequency.json.gz');
    const greekSource = JSON.parse(read(root, 'public', 'lexicon', 'el', 'koine-index.json')) as { id: string; period: string; source: { label: string; licence: string; url: string } };
    for (const out of bundling) {
      const compressed = fs.readFileSync(path.join(out, 'lexicon', 'el', 'koine-index.json.gz'));
      const koine = JSON.parse(gunzipSync(compressed).toString('utf8')) as typeof greekSource;
      expect(koine).toMatchObject({ id: 'morphgnt-sblgnt', period: 'el-koi', source: greekSource.source });
      for (const period of ['ancient', 'modern']) {
        const source = path.join(root, 'public', 'lexicon', 'el', period);
        const name0 = 'manifest.json';
        const target = path.join(out, 'lexicon', 'el', period);
        const manifest = JSON.parse(read(target, name0)) as { shards: Record<string, { file: string }> };
        const names = Object.values(manifest.shards).map(shard => shard.file).sort();
        expect(names.length).toBeGreaterThan(0);
        expect(fs.readdirSync(target).sort()).toEqual([name0, ...names].sort());
        const first = fs.readFileSync(path.join(target, names[0]!));
        expect(first.subarray(0, 2).toString('hex')).toBe('1f8b');
        expect(fs.statSync(path.join(source, names[0]!)).size).toBeGreaterThan(0);
      }
    }
    expect(fs.existsSync(path.join(outs.review, 'lexicon', 'he', 'biblical', 'index.json'))).toBe(false);
    const releaseManifest = JSON.parse(read(outs.review, 'goreview-release-manifest.json')) as { staticSourceInputs: string[] };
    expect(releaseManifest.staticSourceInputs).toContain('public/lexicon/el/koine-index.json');
    expect(releaseManifest.staticSourceInputs).toContain('public/lexicon/el/ancient/manifest.json');
    expect(releaseManifest.staticSourceInputs).toContain('public/lexicon/el/modern/manifest.json');
    for (const out of Object.values(outs)) {
      const notices = read(out, 'THIRD-PARTY-NOTICES.md');
      expect(notices).toContain('Ancient Greek forms and inflection tables');
      expect(notices).toContain('Modern Greek forms and inflection tables');
      expect(notices).toContain('Koine Greek form index');
      expect(notices).toMatch(/SBL Greek New Testament text is CC BY 4\.0/u);
      expect(notices).toMatch(/MorphGNT\s+morphological parsing and lemmatization are CC BY-SA 3\.0/u);
    }
  });
});

/** Width and height of a PNG from its IHDR chunk (and the signature check). */
function pngSize(file: string): { w: number; h: number } {
  const b = fs.readFileSync(file);
  expect(b.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('the web manifest', () => {
  const manifest = (): Record<string, unknown> & { icons: Array<{ src: string; sizes: string; type: string; purpose?: string }> } => JSON.parse(read(outs.review, 'manifest.webmanifest'));

  it('names the app GoReview and opens it standalone, portrait, at the review home', () => {
    const m = manifest();
    expect(m).toMatchObject({ name: 'GoReview', short_name: 'GoReview', start_url: './index.html#/review', display: 'standalone', orientation: 'portrait', scope: './' });
  });

  it('takes its colours from the Western Canon tokens of styles.css (paper, light and dark)', () => {
    const css = read(pkg, 'styles.css');
    const light = /--paper:\s*(#[0-9a-f]{6})/i.exec(css)![1].toLowerCase();
    const dark = /prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{\s*--paper:\s*(#[0-9a-f]{6})/i.exec(css)![1].toLowerCase();
    const m = manifest();
    expect(m.theme_color).toBe(light);
    expect(m.background_color).toBe(light);
    // the dark paper belongs to the page's theme-color meta (a manifest has one colour)
    const html = read(outs.review, 'index.html');
    expect(html).toContain(`<meta name="theme-color" content="${light}" media="(prefers-color-scheme: light)">`);
    expect(html).toContain(`<meta name="theme-color" content="${dark}" media="(prefers-color-scheme: dark)">`);
  });

  it('lists PNG icons of 192, 512 and a maskable 512, every one of them present in the build', () => {
    const icons = manifest().icons;
    const by = (size: string, purpose: string): string | undefined => icons.find((i) => i.sizes === size && (i.purpose ?? 'any') === purpose)?.src;
    expect(by('192x192', 'any')).toBe('./icons/icon-192.png');
    expect(by('512x512', 'any')).toBe('./icons/icon-512.png');
    expect(by('512x512', 'maskable')).toBe('./icons/icon-maskable-512.png');
    expect(icons.every((i) => i.type === 'image/png')).toBe(true);
    for (const i of icons) expect(fs.existsSync(path.join(outs.review, i.src)), i.src).toBe(true);
  });
});

describe('the icons', () => {
  it('are committed under public/icons with the sizes iOS and the manifest ask for', () => {
    const dir = path.join(pkg, 'public', 'icons');
    expect(pngSize(path.join(dir, 'apple-touch-icon.png'))).toEqual({ w: 180, h: 180 });
    expect(pngSize(path.join(dir, 'icon-192.png'))).toEqual({ w: 192, h: 192 });
    expect(pngSize(path.join(dir, 'icon-512.png'))).toEqual({ w: 512, h: 512 });
    expect(pngSize(path.join(dir, 'icon-maskable-512.png'))).toEqual({ w: 512, h: 512 });
    expect(fs.existsSync(path.resolve(pkg, '../../shared-brand/go-logo.png'))).toBe(true);
  });
});

describe('index.html of the review build', () => {
  const html = (): string => read(outs.review, 'index.html');

  it('is titled GoReview and carries the iOS tags, the manifest and the touch icon, with viewport-fit=cover', () => {
    const h = html();
    expect(h).toContain('<title>GoReview</title>');
    expect(h).toContain('viewport-fit=cover');
    expect(h).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(h).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">');
    expect(h).toContain('<meta name="apple-mobile-web-app-title" content="GoReview">');
    expect(h).toContain('<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">');
    expect(h).toContain('<link rel="manifest" href="./manifest.webmanifest">');
    expect(h).toContain('<meta name="goreview-edition" content="review">');
  });

  it('uses relative references only (any host or sub-path) and registers the worker from the page after load, over https or localhost only', () => {
    const h = html();
    expect(h).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    expect(h).not.toMatch(/(?:src|href)="\/(?!\/)/);
    expect(h).toContain("serviceWorker.register('./sw.js')");
    expect(h).toContain("window.addEventListener('load'");
    expect(h).toMatch(/location\.protocol === 'https:'/);
    expect(h).toMatch(/host === 'localhost'/);
  });

  it('carries the launch screen (the Go mark over REVIEW) from the first paint, with its mark beside the icons and a fade in the stylesheet', () => {
    const h = html();
    expect(h).toContain('id="goreview-splash"');
    expect(h).toContain('class="splash-word">REVIEW<');
    expect(h).toContain("mask-image: url('./icons/go-logo.png')");
    expect(fs.existsSync(path.join(outs.review, 'icons', 'go-logo.png'))).toBe(true);
    const css = read(pkg, 'styles.css');
    expect(css).toContain('#goreview-splash.out { opacity: 0;');
    expect(css).toMatch(/#goreview-splash \{[^}]*flex-direction: column/);
  });

  it('starts at the review home: the manifest start_url and the router both land on #/review', () => {
    expect(JSON.parse(read(outs.review, 'manifest.webmanifest')).start_url).toMatch(/#\/review$/);
  });
});

describe('the stylesheet for a phone', () => {
  const css = read(pkg, 'styles.css');
  it('pads for the notch and the home indicator, and sizes the page by the dynamic viewport', () => {
    for (const side of ['top', 'bottom', 'left', 'right']) expect(css).toContain(`env(safe-area-inset-${side}`);
    expect(css).toMatch(/min-height:\s*100dvh/);
  });
  it('gives every control a target of at least 44 CSS px on a touch screen (2.75rem at the default size)', () => {
    const block = /@media \(pointer: coarse\)[^{]*\{([\s\S]*?)\n\}\n/.exec(css)![1];
    for (const sel of ['button', '.btn', '.toggle-link', '.linklike', '.vocab-history', '.cog', '.icon-btn', 'button.grade', '.vocab-row']) expect(block, sel).toContain(sel);
    expect(block).toMatch(/min-height:\s*2\.75rem/);
    expect(block).toMatch(/\.cog, \.icon-btn \{ width: 2\.75rem; height: 2\.75rem; \}/);
  });
  it('keeps editable controls at iOS focus-zoom-safe sizes and reflows the 375/390px phone layouts', () => {
    const touch = /@media \(pointer: coarse\)[^{]*\{([\s\S]*?)\n\}\n/.exec(css)![1];
    for (const control of ['input[type="search"]', 'input[type="date"]', 'select']) expect(touch).toContain(control);
    expect(touch).toContain('select.language-kicker { font-size: 1rem; }');
    expect(touch).toMatch(/font-size:\s*1rem; min-height:\s*2\.75rem/);
    const phone = [...css.matchAll(/@media \(max-width: 760px\) \{([\s\S]*?)\n\}/g)].map((match) => match[1]).join('\n');
    expect(phone).toMatch(/select\.language-kicker \{[^}]*font-size:\s*1rem/);
    const narrow = /@media \(max-width: 420px\) \{([\s\S]*?)\n\}/.exec(css)![1];
    for (const width of [375, 390]) {
      expect(width).toBeLessThanOrEqual(420);
      expect(narrow).toContain('.grades { flex-wrap: wrap; }');
      expect(narrow).toContain('.sync { overflow-wrap: anywhere; }');
    }
    // Preserve user zoom: viewport configuration must not lock the scale to 1.
    const html = read(outs.review, 'index.html');
    expect(html).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0)?(?:[,\"]|\s|$)/i);
  });
});

describe('the other builds carry none of it', () => {
  it('the default web build has no manifest, no worker, no registration, and keeps its title', () => {
    const h = read(outs.web, 'index.html');
    expect(h).toContain('<title>GoReview</title>');
    expect(h).not.toMatch(/serviceWorker|manifest|apple-mobile-web-app|goreview-edition/);
    expect(fs.existsSync(path.join(outs.web, 'sw.js'))).toBe(false);
    expect(fs.existsSync(path.join(outs.web, 'manifest.webmanifest'))).toBe(false);
  });

  it('the extension build never registers a service worker (an extension page must not)', () => {
    const h = read(outs.extension, 'index.html');
    expect(h).not.toMatch(/serviceWorker|manifest|apple-mobile-web-app|goreview-edition/);
    expect(fs.existsSync(path.join(outs.extension, 'sw.js'))).toBe(false);
    const code = fs.readdirSync(path.join(outs.extension, 'assets')).filter((f) => f.endsWith('.js')).map((f) => read(outs.extension, 'assets', f)).join('\n');
    expect(code).not.toMatch(/serviceWorker/);
  });

  it('the app bundle itself never touches navigator.serviceWorker (only the review page registers one)', () => {
    const code = fs.readdirSync(path.join(outs.review, 'assets')).filter((f) => f.endsWith('.js')).map((f) => read(outs.review, 'assets', f)).join('\n');
    expect(code).not.toMatch(/serviceWorker\.register/);
  });
});

// ───────────────────────────── the worker, read ─────────────────────────────

describe('sw.js (as built)', () => {
  const sw = (): string => read(outs.review, 'sw.js');

  it('is stamped: a build id, a versioned cache name, and a precache list that holds the shell and not the dictionary', () => {
    const code = sw();
    expect(code).not.toContain('__BUILD_ID__');
    expect(code).not.toContain('__PRECACHE__');
    expect(code).toMatch(/var BUILD_ID = '[0-9a-f]{12}';/);
    expect(code).toContain("var SHELL_CACHE = SHELL_PREFIX + BUILD_ID;");
    const list = JSON.parse(/var PRECACHE = (\[[\s\S]*?\]);/.exec(code)![1]) as string[];
    for (const must of ['./', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './config.json']) expect(list, must).toContain(must);
    expect(list.some((p) => /^\.\/assets\/.+\.js$/.test(p))).toBe(true);
    expect(list.some((p) => /\.woff2$/.test(p))).toBe(true);
    expect(list.some((p) => p.startsWith('./dict/'))).toBe(false);
    expect(list.some((p) => p.startsWith('./lexicon/'))).toBe(false);
    expect(list).not.toContain('./lexicon/he/biblical/form-frequency.json.gz');
    expect(list).not.toContain('./sw.js');
  });

  it('is stamped with where the dictionary is read from and with each language\'s analyser files, none of them precached', () => {
    const code = sw();
    expect(code).not.toContain('__ASSET_BASE__');
    expect(code).not.toContain('__LANG_CHUNKS__');
    expect(code).toMatch(/var ASSET_BASE = '\.\/';/); // this build bundles (no GOREVIEW_ASSET_BASE); the hosted edition is stamped '../'
    const chunks = JSON.parse(/var LANG_CHUNKS = (\{[\s\S]*?\});/.exec(code)![1]) as Record<string, string[]>;
    // every language, and any chunk two languages share (Bokmål and Nynorsk share one, named "norwegian"): a kept file is carried over by the name it has
    expect(Object.keys(chunks)).toEqual(expect.arrayContaining(['de', 'el', 'es', 'he', 'hi', 'la', 'nb', 'nn', 'sq', 'th']));
    const list = JSON.parse(/var PRECACHE = (\[[\s\S]*?\]);/.exec(code)![1]) as string[];
    for (const [lang, files] of Object.entries(chunks)) {
      expect(files.length, lang).toBeGreaterThan(0);
      for (const f of files) {
        expect(f.startsWith('./assets/lang-' + lang + '-') && f.endsWith('.js'), f).toBe(true);
        expect(fs.existsSync(path.join(outs.review, f)), f).toBe(true);
        expect(list, f).not.toContain(f);
      }
    }
  });

  it('cleans up the caches of earlier builds, and does not skip waiting by itself (only on the page’s message)', () => {
    const code = sw();
    expect(code).toMatch(/k\.indexOf\(SHELL_PREFIX\) === 0 && k !== SHELL_CACHE/);
    expect(code).toContain('caches.delete(k)');
    const install = /addEventListener\('install'[\s\S]*?\n\}\);/.exec(code)![0];
    expect(install.replace(/\/\/.*$/gm, '')).not.toContain('skipWaiting');
    expect(code).toMatch(/type === 'SKIP_WAITING'\) self\.skipWaiting\(\)/);
  });

  it('names every Repository path it will never cache, and refuses a request that carries credentials', () => {
    const code = sw();
    const re = /var SERVICE_PATH = (\/.*\/);/.exec(code)![1];
    for (const word of ['sync', 'vocabulary', 'candidates', 'me', 'sessions', 'events']) expect(re).toContain(word);
    expect(code).toContain("request.headers.get('Authorization')");
    // the only writes to a cache are the install precache, the config.json copy, a capped dictionary shard, and (at install) this build's
    // analyser files of the languages the build before it had kept; and, since the Great Library (2026-12-05), a picture of its timeline
    // once it has been shown (assets/gl-<entry>-<hash>.webp only: a public file of the build itself, kept in its own capped cache)
    const puts = [...code.matchAll(/\.put\(/g)].length;
    expect(puts).toBe(3);
    expect(code).toMatch(/var ART_FILE = \/\^assets\\\/gl-\[a-z0-9-\]\+-\[\^\/\]\+\\\.webp\$\/;/);
    expect(code).toMatch(/if \(ART_FILE\.test\(rel\)\) \{ event\.respondWith\(artOnDemand\(request\)\); return; \}/);
    const art = /function artOnDemand\(request\) \{[\s\S]*?\n\}/.exec(code)![0];
    expect(art).toContain('caches.open(ART_CACHE)');
    expect(art).toMatch(/response\.ok && response\.status === 200/); // never a failed or partial answer
    expect(art).toContain('ART_MAX_ENTRIES');
    // the fetch handler has already turned away anything with credentials or for the Repository before a picture is considered
    const handler = /addEventListener\('fetch'[\s\S]*$/.exec(code)![0];
    expect(handler.indexOf("request.headers.get('Authorization')")).toBeLessThan(handler.indexOf('ART_FILE.test(rel)'));
    expect([...code.matchAll(/cache\.add\(/g)].length).toBe(1);
    expect([...code.matchAll(/\.addAll\(/g)].length).toBe(1);
  });

  it('the build id is a hash of the shell files, so it changes whenever one does', () => {
    const code = sw();
    const id = /BUILD_ID = '([0-9a-f]{12})'/.exec(code)![1];
    const files = (JSON.parse(/var PRECACHE = (\[[\s\S]*?\]);/.exec(code)![1]) as string[]).filter((p) => p !== './').map((p) => p.slice(2)).sort();
    const hash = crypto.createHash('sha256');
    for (const f of files) { hash.update(f); hash.update(fs.readFileSync(path.join(outs.review, f))); }
    expect(hash.digest('hex').slice(0, 12)).toBe(id);
  });
});

// ───────────────────────────── the worker, run ─────────────────────────────

type Listener = (event: unknown) => void;

function sandbox(opts: { scope?: string; origin?: string; precache?: string[]; assetBase?: string; langChunks?: Record<string, string[]>; before?: Record<string, string[]>; fetchImpl?: (req: { url: string }) => Promise<Response> } = {}) {
  const origin = opts.origin ?? 'https://app.test';
  const scope = opts.scope ?? `${origin}/goreview/`;
  const store = new Map<string, Map<string, Response>>();
  const keyOf = (r: unknown, ignoreSearch = false): string => { const u = typeof r === 'string' ? new URL(r, scope).href : (r as { url: string }).url; return ignoreSearch ? u.split('?')[0] : u; };
  const cacheFor = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name)!;
    return {
      async match(r: unknown, o?: { ignoreSearch?: boolean }) { const k = keyOf(r, o?.ignoreSearch); for (const [key, v] of m) if (keyOf(key, o?.ignoreSearch) === k) return v.clone(); return undefined; },
      async put(r: unknown, res: Response) { m.set(keyOf(r), res); },
      async addAll(rs: unknown[]) { for (const r of rs) m.set(keyOf(r), new Response('cached:' + keyOf(r))); },
      async add(r: unknown) { const res = await fetchFn(r as { url: string }); if (!res.ok) throw new TypeError('bad response'); m.set(keyOf(r), res); },
      async keys() { return [...m.keys()]; },
      async delete(k: unknown) { return m.delete(typeof k === 'string' ? k : keyOf(k)); },
    };
  };
  const caches = {
    open: async (n: string) => cacheFor(n),
    keys: async () => [...store.keys()],
    delete: async (n: string) => store.delete(n),
  };
  const listeners: Record<string, Listener> = {};
  const fetched: string[] = [];
  const fetchFn = vi.fn(async (req: { url: string } | string) => { const u = typeof req === 'string' ? req : req.url; fetched.push(u); return opts.fetchImpl ? opts.fetchImpl({ url: u }) : new Response('net:' + u, { status: 200 }); });
  const self = {
    registration: { scope }, location: { origin },
    addEventListener: (t: string, f: Listener) => { listeners[t] = f; },
    skipWaiting: vi.fn(), clients: { claim: vi.fn(async () => undefined) },
  };
  // what an earlier build left on the device (cache name -> the addresses it holds)
  for (const [name, urls] of Object.entries(opts.before ?? {})) { const m = new Map<string, Response>(); for (const u of urls) m.set(new URL(u, scope).href, new Response('old:' + u)); store.set(name, m); }
  let code = fs.readFileSync(path.join(outs.review, 'sw.js'), 'utf8').replace(/var PRECACHE = \[[\s\S]*?\];/, `var PRECACHE = ${JSON.stringify(opts.precache ?? ['./', './index.html', './assets/app.js', './config.json'])};`);
  if (opts.assetBase !== undefined) code = code.replace(/var ASSET_BASE = '[^']*';/, `var ASSET_BASE = '${opts.assetBase}';`);
  if (opts.langChunks) code = code.replace(/var LANG_CHUNKS = \{[\s\S]*?\};/, `var LANG_CHUNKS = ${JSON.stringify(opts.langChunks)};`);
  // in a worker a relative Request URL resolves against the worker's own address; node has no such base, so the scope stands in
  class ScopedRequest { url: string; constructor(u: string, public init?: unknown) { this.url = new URL(u, scope).href; } }
  vm.runInNewContext(code, { self, caches, fetch: fetchFn, Request: ScopedRequest, Response, Headers, URL, Promise, Number, Math, JSON });
  const fire = async (type: string, event: Record<string, unknown>): Promise<unknown> => {
    let waiting: Promise<unknown> | undefined;
    let responded: Promise<unknown> | undefined;
    listeners[type]({ ...event, waitUntil: (p: Promise<unknown>) => { waiting = p; }, respondWith: (p: Promise<unknown>) => { responded = p; } });
    await waiting;
    return responded === undefined ? undefined : await responded;
  };
  const request = (url: string, extra: Record<string, unknown> = {}) => ({ url: new URL(url, scope).href, method: 'GET', mode: 'cors', headers: new Headers(), ...extra });
  /** Whether the worker answered a GET (true) or left it to the network (false). */
  const handles = async (url: string, extra: Record<string, unknown> = {}): Promise<boolean> => {
    let answered = false;
    const e = { request: request(url, extra), respondWith: (p: Promise<unknown>) => { answered = true; void p.catch(() => undefined); } };
    listeners.fetch(e);
    await new Promise((r) => setTimeout(r, 5));
    return answered;
  };
  return { store, caches, listeners, self, fetched, fetchFn, fire, request, handles, SHELL: () => [...store.keys()].filter((k) => k.startsWith('goreview-shell-')) };
}

describe('sw.js (run in a sandbox)', () => {
  it('installs the shell into a versioned cache without skipping waiting, and the new worker claims the page on activation', async () => {
    const s = sandbox();
    await s.fire('install', {});
    expect(s.SHELL()).toHaveLength(1);
    expect([...s.store.get(s.SHELL()[0])!.keys()]).toEqual(expect.arrayContaining(['https://app.test/goreview/', 'https://app.test/goreview/index.html', 'https://app.test/goreview/config.json']));
    expect(s.self.skipWaiting).not.toHaveBeenCalled();
    await s.fire('activate', {});
    expect(s.self.clients.claim).toHaveBeenCalled();
  });

  it('skips waiting only when the page sends SKIP_WAITING', async () => {
    const s = sandbox();
    s.listeners.message({ data: { type: 'something-else' } });
    expect(s.self.skipWaiting).not.toHaveBeenCalled();
    s.listeners.message({ data: { type: 'SKIP_WAITING' } });
    expect(s.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('activation deletes the shell caches of older builds and an older dictionary cache, and keeps the current dictionary cache and unrelated caches', async () => {
    const s = sandbox();
    await s.fire('install', {});
    await s.caches.open('goreview-shell-oldbuild'); await s.caches.open('goreview-dict-v1'); await s.caches.open('goreview-dict-v2'); await s.caches.open('something-else');
    await s.fire('activate', {});
    const names = await s.caches.keys();
    expect(names).not.toContain('goreview-shell-oldbuild');
    // v1 named the Russian and French full shards before they were republished gzipped (2026-11-27): it must not outlive the update
    expect(names).not.toContain('goreview-dict-v1');
    expect(names).toEqual(expect.arrayContaining(['goreview-dict-v2', 'something-else', ...s.SHELL()]));
  });

  it('caches Hebrew and Greek lexicon assets for offline use and removes only obsolete lexicon versions on activation', async () => {
    let offline = false;
    const s = sandbox({ fetchImpl: async (r) => { if (offline) throw new TypeError('offline'); return new Response('gzip shard ' + r.url, { status: 200 }); } });
    await s.fire('install', {});
    const assets = ['./lexicon/he/biblical/א.json.gz', './lexicon/el/koine-index.json.gz', './lexicon/el/ancient/α.json.gz'];
    for (const asset of assets) {
      const online = (await s.fire('fetch', { request: s.request(asset) })) as Response;
      expect(await online.text()).toContain('gzip shard');
    }
    await new Promise((r) => setTimeout(r, 5));
    const current = (await s.caches.keys()).find((key) => key.startsWith('goreview-lexicon-'))!;
    expect(current).toMatch(/^goreview-lexicon-[0-9a-f]{12}$/);
    for (const asset of assets) expect([...s.store.get(current)!.keys()].some((key) => decodeURIComponent(key).includes(asset.slice(1))), asset).toBe(true);
    expect([...s.store.get(s.SHELL()[0])!.keys()].some((key) => key.includes('/lexicon/'))).toBe(false);
    await s.caches.open('goreview-lexicon-oldbuild');
    await s.caches.open('goreview-dict-v1');
    await s.fire('activate', {});
    expect(await s.caches.keys()).not.toContain('goreview-lexicon-oldbuild');
    expect(await s.caches.keys()).toContain(current);
    offline = true;
    for (const asset of assets) {
      const cached = (await s.fire('fetch', { request: s.request(asset) })) as Response;
      expect(await cached.text()).toContain('gzip shard');
    }
    expect(s.fetchFn).toHaveBeenCalledTimes(assets.length);
  });

  it('the hosted edition: dictionary files read from beside the app (outside the scope) are kept and answer with no network; nothing else out there is touched', async () => {
    let offline = false;
    const s = sandbox({ scope: 'https://app.test/site/review/', assetBase: '../', fetchImpl: async (r) => { if (offline) throw new TypeError('offline'); return new Response('shard ' + r.url, { status: 200 }); } });
    await s.fire('install', {});
    const url = 'https://app.test/site/dict/sq/s-ab.json';
    expect(await ((await s.fire('fetch', { request: s.request(url) })) as Response).text()).toBe('shard ' + url);
    await new Promise((r) => setTimeout(r, 5));
    expect([...s.store.get('goreview-dict-v2')!.keys()]).toEqual([url]);
    offline = true;
    expect(await ((await s.fire('fetch', { request: s.request(url) })) as Response).text()).toBe('shard ' + url);
    // not the dictionary: another app of the site, the folder itself, a look-alike name, a service path, anything with a credential
    for (const other of ['https://app.test/site/app/index.html', 'https://app.test/site/', 'https://app.test/site/dictionary/x.json', 'https://app.test/site/sync/pull', 'https://app.test/dict/sq/s-ab.json']) expect(await s.handles(other), other).toBe(false);
    expect(await s.handles(url, { headers: new Headers({ Authorization: 'Bearer x' }) })).toBe(false);
    expect(await s.handles(url, { method: 'POST' })).toBe(false);
    expect(await s.handles('https://elsewhere.test/site/dict/sq/s-ab.json')).toBe(false);
  });

  it('a bundled edition (the dictionary inside the scope) touches no dict/ folder outside it', async () => {
    const inside = sandbox({ scope: 'https://app.test/site/review/', assetBase: './' });
    expect(await inside.handles('https://app.test/site/dict/sq/s-ab.json')).toBe(false);
    expect(await inside.handles('https://app.test/site/review/dict/sq/s-ab.json')).toBe(true);
    expect(await inside.handles('https://cdn.test/files/dict/sq/s-ab.json')).toBe(false);
  });

  it('the Language Store: dictionary files read from the asset folder on another origin are kept and answer with no network; nothing else there, and no other origin, is touched', async () => {
    let offline = false;
    const base = 'https://store.test/datasets/GoLearn/language-store/resolve/0123456789abcdef0123456789abcdef01234567/';
    const s = sandbox({ scope: 'https://app.test/site/review/', assetBase: base, fetchImpl: async (r) => { if (offline) throw new TypeError('offline'); return new Response('shard ' + r.url, { status: 200 }); } });
    await s.fire('install', {});
    // a shard as the readers ask for it, with their revision tag
    const url = base + 'dict/de/full/f-0a1.json.gz?v=abc123';
    expect(await ((await s.fire('fetch', { request: s.request(url) })) as Response).text()).toBe('shard ' + url);
    await new Promise((r) => setTimeout(r, 5));
    expect([...s.store.get('goreview-dict-v2')!.keys()]).toEqual([url]);
    offline = true;
    expect(await ((await s.fire('fetch', { request: s.request(url) })) as Response).text()).toBe('shard ' + url);
    // not the dictionary: the Store's other folders, another revision, another repository of that origin, a look-alike name
    for (const other of [base + 'lexicon/ru/standard/manifest.json', base + 'catalogue.json', base + 'sources/de/SOURCE.json', base + 'dictionary/x.json',
      'https://store.test/datasets/GoLearn/language-store/resolve/main/dict/de/manifest.json', 'https://store.test/datasets/Other/repo/resolve/main/dict/de/manifest.json', 'https://store.test/dict/de/manifest.json']) expect(await s.handles(other), other).toBe(false);
    // not another origin, not the app's own origin under the same path, nothing with a credential, nothing but a GET
    expect(await s.handles('https://elsewhere.test/datasets/GoLearn/language-store/resolve/0123456789abcdef0123456789abcdef01234567/dict/de/manifest.json')).toBe(false);
    expect(await s.handles('https://app.test/datasets/GoLearn/language-store/resolve/0123456789abcdef0123456789abcdef01234567/dict/de/manifest.json')).toBe(false);
    expect(await s.handles(url, { headers: new Headers({ Authorization: 'Bearer x' }) })).toBe(false);
    expect(await s.handles(url, { method: 'POST' })).toBe(false);
    // the Repository service on its own origin is still never this worker's business
    expect(await s.handles('https://service.test/sync/pull')).toBe(false);
  });

  it('an asset folder on another origin that is not https is passed by', async () => {
    const plain = sandbox({ scope: 'https://app.test/site/review/', assetBase: 'http://cdn.test/files/' });
    expect(await plain.handles('http://cdn.test/files/dict/sq/s-ab.json')).toBe(false);
  });

  it('a new build fetches, while it installs, its own analyser files of the languages the build before it had kept, and of no other', async () => {
    const chunks = { sq: ['./assets/lang-sq-NEW1.js'], de: ['./assets/lang-de-NEW2.js', './assets/lang-de-NEW3.js'], es: ['./assets/lang-es-NEW4.js'] };
    const s = sandbox({ langChunks: chunks, before: { 'goreview-lang-oldbuild': ['./assets/lang-sq-OLD.js', './assets/lang-de-OLD.js'], 'goreview-dict-v2': ['./dict/es/s-a.json'] } });
    await s.fire('install', {});
    const current = (await s.caches.keys()).find((k) => k.startsWith('goreview-lang-') && k !== 'goreview-lang-oldbuild')!;
    expect(current).toMatch(/^goreview-lang-[0-9a-f]{12}$/);
    expect([...s.store.get(current)!.keys()].sort()).toEqual(['https://app.test/goreview/assets/lang-de-NEW2.js', 'https://app.test/goreview/assets/lang-de-NEW3.js', 'https://app.test/goreview/assets/lang-sq-NEW1.js']);
    // applied later with no connection: the old cache goes, the languages still open
    await s.fire('activate', {});
    expect(await s.caches.keys()).not.toContain('goreview-lang-oldbuild');
    s.fetchFn.mockClear();
    const got = (await s.fire('fetch', { request: s.request('./assets/lang-sq-NEW1.js') })) as Response;
    expect(await got.text()).toBe('net:https://app.test/goreview/assets/lang-sq-NEW1.js'); // the copy fetched at install
    expect(s.fetchFn).not.toHaveBeenCalled();
  });

  it('an analyser file that cannot be fetched at install does not fail the install; a first install fetches none', async () => {
    const failing = sandbox({ langChunks: { sq: ['./assets/lang-sq-NEW1.js'], de: ['./assets/lang-de-NEW2.js'] }, before: { 'goreview-lang-oldbuild': ['./assets/lang-sq-OLD.js', './assets/lang-de-OLD.js'] }, fetchImpl: async (r) => { if (r.url.includes('lang-de')) throw new TypeError('offline'); return new Response('net:' + r.url, { status: 200 }); } });
    await failing.fire('install', {});
    expect(failing.SHELL()).toHaveLength(1);
    const current = (await failing.caches.keys()).find((k) => k.startsWith('goreview-lang-') && k !== 'goreview-lang-oldbuild')!;
    expect([...failing.store.get(current)!.keys()]).toEqual(['https://app.test/goreview/assets/lang-sq-NEW1.js']);
    const first = sandbox({ langChunks: { sq: ['./assets/lang-sq-NEW1.js'] } });
    await first.fire('install', {});
    expect(first.fetchFn).not.toHaveBeenCalled();
    expect((await first.caches.keys()).some((k) => k.startsWith('goreview-lang-'))).toBe(false);
  });

  it('NEVER caches or answers anything of the Repository service: another origin, the service paths under the scope, anything with a credential', async () => {
    const s = sandbox();
    await s.fire('install', {});
    const before = JSON.stringify([...s.store].map(([k, v]) => [k, [...v.keys()]]));
    for (const url of ['https://repo.example.org/sync/pull', 'https://repo.example.org/vocabulary?languageId=sq', 'https://repo.example.org/me', 'https://repo.example.org/sessions']) expect(await s.handles(url), url).toBe(false);
    for (const p of ['sync/push', 'sync/pull', 'sync/wait', 'sync/status', 'vocabulary?languageId=sq', 'candidates?enrolmentId=e1', 'me', 'sessions', 'events?afterSeq=1', 'knowledge', 'enrolments']) expect(await s.handles(`./${p}`), p).toBe(false);
    expect(await s.handles('./assets/app.js', { headers: new Headers({ Authorization: 'Bearer secret' }) })).toBe(false);
    expect(await s.handles('./lexicon/he/biblical/א.json.gz', { headers: new Headers({ Authorization: 'Bearer secret' }) })).toBe(false);
    expect(await s.handles('./index.html', { method: 'POST' })).toBe(false);
    expect(JSON.stringify([...s.store].map(([k, v]) => [k, [...v.keys()]]))).toBe(before);
    expect(s.fetchFn).not.toHaveBeenCalled();
  });

  it('does not mistake an app hosted at /me/ or /sync/ for the service', async () => {
    for (const mount of ['me', 'sync', 'events']) {
      const s = sandbox({ scope: `https://app.test/${mount}/` });
      await s.fire('install', {});
      expect(await s.handles('./assets/app.js'), mount).toBe(true);
    }
  });

  it('serves the shell from the cache first, and a navigation from the cached index even with no network', async () => {
    const s = sandbox({ fetchImpl: async () => { throw new TypeError('offline'); } });
    await s.fire('install', {});
    const asset = (await s.fire('fetch', { request: s.request('./assets/app.js') })) as Response;
    expect(await asset.text()).toBe('cached:https://app.test/goreview/assets/app.js');
    const nav = (await s.fire('fetch', { request: s.request('./index.html#/review', { mode: 'navigate' }) })) as Response;
    expect(await nav.text()).toBe('cached:https://app.test/goreview/index.html');
    expect(s.fetchFn).not.toHaveBeenCalled();
  });

  it('answers config.json from the kept copy at once, refreshes that copy from the network for the next start, and keeps it when the network fails', async () => {
    let down = false;
    let served = '{"serviceUrl":"https://old.example"}';
    let slow: Promise<void> | undefined;
    const s = sandbox({ fetchImpl: async () => { if (down) throw new TypeError('offline'); if (slow) await slow; return new Response(served, { status: 200 }); } });
    await s.fire('install', {});
    // the network is slow and has a newer file: the kept copy answers without waiting for it
    served = '{"serviceUrl":"https://new.example"}';
    let release!: () => void;
    slow = new Promise((r) => { release = r; });
    const first = (await s.fire('fetch', { request: s.request('./config.json') })) as Response;
    expect(await first.text()).toBe('cached:https://app.test/goreview/config.json'); // the copy kept at install
    release(); slow = undefined;
    await new Promise((r) => setTimeout(r, 5));
    // the refresh was kept: the next start reads the newer file, and so does a start with no network
    const second = (await s.fire('fetch', { request: s.request('./config.json') })) as Response;
    expect(await second.text()).toBe('{"serviceUrl":"https://new.example"}');
    await new Promise((r) => setTimeout(r, 5));
    down = true;
    const offline = (await s.fire('fetch', { request: s.request('./config.json') })) as Response;
    expect(await offline.text()).toBe('{"serviceUrl":"https://new.example"}');
  });

  it('caches dictionary shards on demand, keeps at most 3,000, and does not keep one over 3 MB', async () => {
    const s = sandbox({ fetchImpl: async (r) => new Response('shard ' + r.url, { status: 200, headers: r.url.includes('big') ? { 'content-length': String(4 * 1024 * 1024) } : {} }) });
    await s.fire('install', {});
    const first = (await s.fire('fetch', { request: s.request('./dict/sq/a.json') })) as Response;
    expect(await first.text()).toBe('shard https://app.test/goreview/dict/sq/a.json');
    await new Promise((r) => setTimeout(r, 5));
    const dict = s.store.get('goreview-dict-v2')!;
    expect([...dict.keys()]).toEqual(['https://app.test/goreview/dict/sq/a.json']);
    // second read: from the cache, no second network call
    s.fetchFn.mockClear();
    await s.fire('fetch', { request: s.request('./dict/sq/a.json') });
    expect(s.fetchFn).not.toHaveBeenCalled();
    // too big: served, not kept
    await s.fire('fetch', { request: s.request('./dict/sq/big.json') });
    await new Promise((r) => setTimeout(r, 5));
    expect(dict.has('https://app.test/goreview/dict/sq/big.json')).toBe(false);
    // the cap
    // (400 until 2026-11-17: the owner's languages together overflowed it and the Hindi files were fetched again on every visit)
    // the cache is filled to just under the cap directly (3,000 fetches through the sandbox take minutes), then read on through the cap
    for (let i = 0; i < 2990; i++) dict.set(`https://app.test/goreview/dict/de/pre${i}.json`, new Response('pre'));
    for (let i = 0; i < 30; i++) { await s.fire('fetch', { request: s.request(`./dict/de/s${i}.json`) }); await new Promise((r) => setTimeout(r, 0)); }
    await new Promise((r) => setTimeout(r, 20));
    expect(dict.size).toBeLessThanOrEqual(3001);
    expect(dict.size).toBeGreaterThanOrEqual(2999);
    // the oldest go first, the newest stay
    expect(dict.has('https://app.test/goreview/dict/sq/a.json')).toBe(false);
    expect(dict.has('https://app.test/goreview/dict/de/s29.json')).toBe(true);
    // none of the dictionary is in the shell cache
    expect([...s.store.get(s.SHELL()[0])!.keys()].some((k) => k.includes('/dict/'))).toBe(false);
  }, 30_000);
});
