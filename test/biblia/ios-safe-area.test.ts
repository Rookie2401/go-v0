import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('Biblia iOS safe areas', () => {
  it('keeps tracked and staged Capacitor configs aligned with CSS-owned insets', () => {
    const tracked = fs.readFileSync(path.join(root, 'packages/biblia-ios/capacitor.config.ts'), 'utf8');
    const stageBuilder = fs.readFileSync(path.join(root, 'packages/biblia-ios/scripts/build-eas-project.mjs'), 'utf8');

    for (const source of [tracked, stageBuilder]) {
      expect(source).toMatch(/contentInset:\s*['"]never['"]/);
      expect(source).not.toMatch(/contentInset:\s*['"]automatic['"]/);
      expect(source).toContain('zoomEnabled: true');
    }

    const html = fs.readFileSync(path.join(root, 'packages/biblia/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'packages/biblia/styles.css'), 'utf8');
    expect(html).toMatch(/name="viewport"[^>]*viewport-fit=cover/);
    expect(css).toContain('--safe-top: env(safe-area-inset-top');
    expect(css).toContain('--safe-bottom: env(safe-area-inset-bottom');
    expect(css).toMatch(/\.topbar\s*\{[^}]*padding-top:\s*calc\([^}]*var\(--safe-top\)/s);
    expect(css).toMatch(/\.reader__header-inner\s*\{[^}]*var\(--safe-top\)/s);
  });
});
