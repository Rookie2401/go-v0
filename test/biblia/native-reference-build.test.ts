// @vitest-environment node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'biblia-native-reference-build-'));
const out = path.join(scratch, 'biblia');
const pin = JSON.parse(fs.readFileSync(path.join(root, 'packages/language-packs/language-store.json'), 'utf8')) as { base: string };
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

describe('thin native Biblia build', () => {
  beforeAll(() => {
    const env: NodeJS.ProcessEnv = { ...process.env, BIBLIA_OUT: out, BIBLIA_REFERENCE_ASSET_BASE: pin.base };
    execFileSync(process.execPath, [vite, 'build', '-c', 'packages/biblia/vite.config.ts'], { cwd: root, stdio: 'pipe', timeout: 120_000, env });
  }, 150_000);
  afterAll(() => { fs.rmSync(scratch, { recursive: true, force: true }); });

  it('keeps the reader shell and defers scripture and lexicon files to the pinned Store', () => {
    expect(fs.existsSync(path.join(out, 'index.html'))).toBe(true);
    expect(fs.existsSync(path.join(out, 'data'))).toBe(false);
    expect(fs.existsSync(path.join(out, 'lexicon'))).toBe(false);
    const scripts: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (entry.name.endsWith('.js')) scripts.push(fs.readFileSync(file, 'utf8'));
      }
    };
    walk(path.join(out, 'assets'));
    expect(scripts.some((script) => script.includes(pin.base))).toBe(true);
    expect(fs.readdirSync(path.join(out, 'fonts')).some((file) => file.endsWith('.woff2'))).toBe(true);
  });
});
