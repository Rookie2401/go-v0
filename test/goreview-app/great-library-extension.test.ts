// @vitest-environment jsdom
/**
 * The Great Library is not part of the extension's copy of GoReview (its pictures alone are some 12 MB, and the extension is a study tool
 * on the device). That build swaps the Library's tile and screen for library/absent.ts (vite.config.ts: withoutLibrary), so nothing of the
 * Library can be bundled. Here: what the stand-in does, that it offers everything the shell asks of the real modules, and that the build
 * is set up to make the swap. That the built extension page carries no Library file is asserted on the build itself
 * (test/goreview-app/extension-build.test.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as absent from '../../packages/goreview/app/library/absent';
import * as tile from '../../packages/goreview/app/library/tile';

const REPO = path.resolve(__dirname, '../..');
const read = (rel: string): string => fs.readFileSync(path.join(REPO, rel), 'utf8');

describe('the Great Library in the extension’s copy of GoReview', () => {
  it('has no tile, and its address says where the Library is', () => {
    expect(absent.libraryTile(document)).toBeNull();
    const host = document.createElement('div');
    absent.mountLibrary(host);
    expect(host.textContent).toBe('The Great Library is part of GoReview on the web and in the GoReview app.');
    expect(host.querySelector('.gl, a, button')).toBeNull();
    expect(() => absent.forgetLibrary()).not.toThrow();
  });

  it('stands in for everything the shell takes from the tile and the screen', () => {
    // what the shell imports from the two modules the build swaps (the tile: screens/home.ts and app.ts; the screen: screens/library.ts)
    const fromTile = /import \{([^}]+)\} from '\.\.\/library\/tile'/.exec(read('packages/goreview/app/screens/home.ts'))![1]!.split(',').map((s) => s.trim());
    // the GoReview home takes nothing from the Library any more (the owner, 2026-12-07: not nested inside GoReview)
    expect(read('packages/goreview/app/screens/review.ts')).not.toMatch(/library\/tile/);
    // the shell asks one thing more of the tile's module: whether there is a Library, and so a GoLearn home that leads to it
    expect(read('packages/goreview/app/app.ts')).toMatch(/import \{ HAS_LIBRARY \} from '\.\/library\/tile'/);
    expect(absent.HAS_LIBRARY).toBe(false);
    expect(tile.HAS_LIBRARY).toBe(true);
    const fromIndex = /const \{([^}]+)\} = await import\('\.\.\/library\/index'\)/.exec(read('packages/goreview/app/screens/library.ts'))![1]!.split(',').map((s) => s.trim());
    for (const name of [...fromTile, ...fromIndex]) expect(typeof (absent as Record<string, unknown>)[name], name).toBe('function');
    expect(absent.LIBRARY_MOTTO).toBe(tile.LIBRARY_MOTTO);
    // and it brings nothing of the Library with it
    const imports = [...read('packages/goreview/app/library/absent.ts').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['../dom']);
  });

  it('is swapped in by the extension build only', () => {
    const config = read('packages/goreview/app/vite.config.ts');
    expect(config).toMatch(/const swapped = \['tile', 'index'\]\.map\(\(name\) => path\.join\(here, 'library', name\)\);/);
    expect(config).toMatch(/plugins: \[\.\.\.\(extension \? \[withoutLibrary\(\)\] : \[leanBuiltins\(\)\]\)/);
  });

  it('is there everywhere else: a link to #/library', () => {
    const el = tile.libraryTile(document)!;
    expect(el.querySelector('a#entry-library')?.getAttribute('href')).toBe('#/library');
  });
});
