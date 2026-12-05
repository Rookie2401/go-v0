// @vitest-environment node
/**
 * The Great Library's stylesheet (packages/goreview/app/library/library.css) under the house rules the accessibility audit holds
 * GoReview's own stylesheet to (test/audit/a11y.css.test.ts reads styles.css; this sheet is loaded with the Library and is read here).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fontSizes, parseCss } from '../audit/a11y.support';

const REPO = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/library.css'), 'utf8');
const rules = parseCss(css);
const shell = fs.readFileSync(path.join(REPO, 'packages/goreview/app/styles.css'), 'utf8');

describe('the Great Library stylesheet', () => {
  it('sizes all text in relative units: no pixel font size, so the reader’s text-size setting is followed', () => {
    const uses = fontSizes(rules);
    expect(uses.length).toBeGreaterThan(20);
    expect(uses.filter((u) => u.unit === 'px').map((u) => `${u.selector} ${u.value}`)).toEqual([]);
  });

  it('moves nothing for a reader who asked for reduced motion: every transition and animation is inside prefers-reduced-motion: no-preference', () => {
    const motion = rules.filter((r) => 'transition' in r.decls || 'animation' in r.decls || r.decls['scroll-behavior'] === 'smooth');
    expect(motion.length).toBeGreaterThan(5); // the camera and the cross-fade are here
    for (const r of motion) {
      // "none" takes motion away and may stand anywhere
      const off = [r.decls.transition, r.decls.animation].filter((v) => v !== undefined).every((v) => /^none( !important)?$/.test(v!)) && r.decls['scroll-behavior'] !== 'smooth';
      if (!off) expect(r.media.join(' '), r.selector).toContain('prefers-reduced-motion: no-preference');
    }
    // what the camera's styles turn off for reduced motion, the script turns off too (index.ts: moves())
    expect(fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/index.ts'), 'utf8')).toContain("win.matchMedia('(prefers-reduced-motion: reduce)').matches");
  });

  it('keeps GoReview’s focus ring: the outline is taken away only from a heading that a script focused, or moved to another part of the same control', () => {
    const removed = rules.filter((r) => /^(none|0)$/.test(r.decls.outline ?? ''));
    for (const r of removed) {
      const scriptFocusedHeading = /^\.gl \.gl-(profile|shelf|work) h1:focus$/.test(r.selector);
      const movedRing = r.selector === '.gl .gl-slice:focus-visible';
      expect(scriptFocusedHeading || movedRing, r.selector).toBe(true);
    }
    // the control whose own outline is removed draws the same ring on its visible part
    const ring = rules.find((r) => r.selector === '.gl .gl-slice:focus-visible .gl-slice-date');
    expect(ring?.decls.outline).toMatch(/3px solid var\(--focus\)/);
    // and the headings are focusable by script only (tabindex -1 in panels.ts), never a tab stop
    const panels = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/panels.ts'), 'utf8');
    expect(panels).toMatch(/h\('h1', \{[^}]*tabindex: -1/);
  });

  it('keeps every rule to the Library: the only selectors without a .gl name are the two that fit the shell’s screen to it', () => {
    // selectors as written (a comma inside :is(...) does not end one)
    const heads: string[] = [];
    const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of src.matchAll(/(^|[{};])\s*([^{};@]+?)\s*\{/g)) {
      let depth = 0; let start = 0; const head = m[2]!;
      for (let i = 0; i <= head.length; i++) {
        const c = head[i];
        if (c === '(') depth++; else if (c === ')') depth--;
        if (i === head.length || (c === ',' && depth === 0)) { heads.push(head.slice(start, i).trim()); start = i + 1; }
      }
    }
    expect(heads.length).toBeGreaterThan(200);
    const outside = [...new Set(heads)].filter((s) => !/\.gl(?![a-z])/.test(s) && !/^(from|to|\d+%)$/.test(s));
    expect(outside.sort()).toEqual(['.screen[data-route^="library"]', '.screen[data-route^="library"] > .body']);
  });

  it('locks the page on the body, not the root element, so GoReview’s top bar stays at the top while an entry is open', () => {
    expect(css).toContain('body:has(.gl[data-inside="true"]) { overflow-y: hidden; }');
    expect(css).not.toMatch(/html:has\([^{]*\{[^}]*overflow/);
  });

  it('respects the safe areas of a phone and the reader’s larger text', () => {
    expect(css).toMatch(/env\(safe-area-inset-bottom/);
    expect(css).toMatch(/env\(safe-area-inset-left/);
    expect(css).not.toMatch(/user-select:\s*none[^}]*\.gl-(profile|work)-description/);
  });

  it('is dark on the Library’s routes: the shell gives them Ecclesia’s palette, and the home tile lives in the shell’s own stylesheet', () => {
    expect(shell.match(/\[data-route\^="library"\]/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(shell).toMatch(/\.library-tile\b/);
    expect(css).not.toMatch(/\.library-tile\b/);
  });
});
