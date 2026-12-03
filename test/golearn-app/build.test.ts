// @vitest-environment node
/**
 * Checks of the BUILT application (run the two builds first; each block is skipped when its output is absent):
 *   npx vite build -c packages/golearn-extension/app/vite.config.ts --mode options   -> dist/app/
 *   npx vite build -c packages/golearn-extension/app/vite.config.ts --mode web       -> dist-web/
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ext = path.resolve(__dirname, '../../packages/golearn-extension');
const read = (...p: string[]): string => fs.readFileSync(path.join(ext, ...p), 'utf8');
const has = (...p: string[]): boolean => fs.existsSync(path.join(ext, ...p));

describe.skipIf(!has('dist/app/app.js'))('the options-page build (dist/app)', () => {
  const html = (): string => read('dist/app/index.html');
  it('is one classic script, a stylesheet, the page and config.json, with relative references only', () => {
    expect(html()).toContain('<script src="./app.js" defer></script>');
    expect(html()).not.toMatch(/type="module"/);
    expect(html()).toContain('href="./styles.css"');
    expect(html()).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    for (const f of ['app.js', 'styles.css', 'config.json', 'index.html']) expect(has('dist/app', f), f).toBe(true);
    expect(JSON.parse(read('dist/app/config.json'))).toMatchObject({ serviceUrl: expect.stringMatching(/^https?:\/\//) });
  });

  it('ships the brand mark beside the icons and resolves it from the page: a classic script has no import.meta.url (the setup page opened blank, 2026-10-28)', () => {
    expect(has('dist/app/icons/go-logo.png')).toBe(true);
    const code = read('dist/app/app.js');
    expect(code).toContain('icons/go-logo.png');
    expect(code).not.toContain('shared-brand');
  });

  it('the script has no module syntax and no eval, so an extension page with a strict CSP can run it', () => {
    const code = read('dist/app/app.js');
    expect(code).not.toMatch(/^\s*(import|export)\s/m);
    expect(code).not.toMatch(/\beval\s*\(|new Function\s*\(/);
    // two dynamic imports, neither a module graph: the analyser loader's (German, Hindi, Thai and Spanish are the extension's own
    // analysers/<id>.js, read on demand as a web accessible resource, not linked into this script), and src/dict/gzip.ts's import of
    // node:zlib through a variable specifier (full-2 shards, 2026-10-17), which a browser never reaches (DecompressionStream is used)
    // and which a bundler cannot resolve, so it is left as the call it is
    expect(code.match(/\bimport\s*\(/g) ?? []).toHaveLength(2);
    expect(code).toContain('node:zlib');
    expect(code).toContain('analysers/');
    expect(code).not.toContain('adapter-de@');
    // 2026-10-24: 650 -> 760 KB, the same ceiling test/extension/bundle.test.ts keeps for app/app.js; the setup app grew with the
    // Hebrew, Greek and Latin packs' tutorials and catalogue rows (measured 708 KB on the day)
    // 2026-11-08: 760 -> 800 KB, with test/extension/bundle.test.ts (master already measured 779 KB)
    // 2026-11-17: 800 -> 840 KB, the ceiling test/extension/bundle.test.ts has kept since 2026-11-13 (the packs' self-report, 467d2b6c); this
    // duplicate was missed then. Master 985c742b measured 847,520 characters (857,670 bytes). A ceiling again, not a target.
    // 2026-11-19: 840 -> 910 KB with test/extension/bundle.test.ts, for the Russian and French packs (release/ru-fr): their manifests,
    // construction explanations, validation cases and tutorials reach the setup page as every pack's do. Measured 913,357 characters
    // (926,340 bytes) on master 3d92b264 with both packs merged.
    // 2026-11-25: 910 -> 931 KB with test/extension/bundle.test.ts, for the Arabic pack (its manifest, explanations, validation cases and orientation). Measured 953,190 characters.
    // 2026-11-26: 931 -> 983 KB with Korean and Arabic (each pack's manifest, explanations, validation cases and orientation, as in test/extension/bundle.test.ts).
    // Measured 1,005,828 bytes = 982.3 KB on the ko + ar tree.
    // 2026-11-27: 983 -> 1005 KB on the ko + ar tree after the merge of Korean 63205859 (master 7a8ced80): measured 1,028,278 bytes = 1,004.2 KB (Korean alone 988,236).
    expect(code.length).toBeLessThan(1005 * 1024);
  });

  it('carries no dictionary: the installer and the worker read the Language Store named in config.json (owner, 2026-12-02)', () => {
    expect(has('dist/app/dict')).toBe(false);
    const config = JSON.parse(read('dist/app/config.json')) as { dictionaryFallbackUrl?: string };
    expect(config.dictionaryFallbackUrl).toMatch(/^https:\/\/huggingface\.co\/datasets\/GoLearn\/language-store\/resolve\/[0-9a-f]{40}\/$/);
  });
});

describe.skipIf(!has('dist-web/index.html'))('the web build (dist-web)', () => {
  it('ships the brand mark beside the icons (the web build bundles the stylesheet under assets/, so the mark is resolved from the page, not the stylesheet)', () => {
    expect(has('dist-web/icons/go-logo.png')).toBe(true);
  });

  it('is a static site with relative URLs that works from any sub-path', () => {
    const html = read('dist-web/index.html');
    expect(html).toMatch(/src="\.\/assets\/[^"]+\.js"/);
    expect(html).toMatch(/href="\.\/assets\/[^"]+\.css"/);
    expect(html).not.toMatch(/(?:src|href)="\/(?!\/)/);
    expect(has('dist-web/config.json')).toBe(true);
    expect(has('dist-web/dict/sq/manifest.json')).toBe(true);
  });

  it('has no eval, no beacon and no socket; its only default service address is the local development one', () => {
    const assets = fs.readdirSync(path.join(ext, 'dist-web/assets')).filter((f) => f.endsWith('.js'));
    expect(assets.length).toBeGreaterThan(0);
    const all = assets.map((f) => read('dist-web/assets', f)).join('\n');
    expect(all).not.toMatch(/\beval\s*\(|new Function\s*\(/);
    expect(all).not.toMatch(/sendBeacon|WebSocket|XMLHttpRequest/);
    expect(all).toContain('http://127.0.0.1:8790');
  });
});
