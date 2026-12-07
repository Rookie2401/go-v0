// @vitest-environment node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'goreview-native-reference-build-'));
const out = path.join(scratch, 'review');
const pin = JSON.parse(fs.readFileSync(path.join(root, 'packages/language-packs/language-store.json'), 'utf8')) as { base: string };
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const readJson = (file: string): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(out, file), 'utf8'));
// where this test build is told the Library's pictures are hosted (the real build names the hosted GoReview: packages/goreview-ios/scripts/prepare-web.mjs)
const ART_BASE = 'https://pictures.example/review/assets/';

describe('thin native reference build', () => {
  beforeAll(() => {
    const env: NodeJS.ProcessEnv = { ...process.env, GOREVIEW_OUT: out, GOREVIEW_RELEASE_MODE: 'developer', GOREVIEW_REFERENCE_ASSETS: 'remote', GOREVIEW_LIBRARY_ART_BASE: ART_BASE };
    delete env.GOREVIEW_DICT;
    delete env.GOREVIEW_ASSET_BASE;
    execFileSync(process.execPath, [vite, 'build', '-c', 'packages/goreview/app/vite.config.ts', '--mode', 'review'], { cwd: root, stdio: 'pipe', timeout: 120_000, env });
  }, 150_000);
  afterAll(() => { fs.rmSync(scratch, { recursive: true, force: true }); });

  it('uses the exact immutable Language Store pin and omits local dictionaries and charts', () => {
    expect(readJson('config.json')).toMatchObject({ assetBaseUrl: pin.base, referenceDataBaseUrl: pin.base });
    expect(fs.existsSync(path.join(out, 'dict'))).toBe(false);
    expect(fs.existsSync(path.join(out, 'lexicon'))).toBe(false);
    const manifest = readJson('goreview-release-manifest.json');
    expect(manifest.referenceAssets).toBe('remote');
    expect((manifest.sourceFiles as Array<{ path: string }>).map((file) => file.path)).toContain('packages/language-packs/language-store.json');
    expect((manifest.staticSourceInputs as string[]).some((file) => file.startsWith('public/dict/') || file.startsWith('public/lexicon/'))).toBe(false);
    const compiled = manifest.compiledSourceModules as string[];
    expect(compiled).toContain('packages/goreview/app/nativeLatinLexiconLoad.ts');
    expect(compiled).toContain('packages/goreview/app/nativeFrenchLexiconFull.ts');
    expect(compiled.some((file) => /src\/adapters\/(?:latin\/(?:lexicon-(?:full|ls|names)-data|priors-data)|french\/lexicon-full-data)\.ts$/.test(file))).toBe(false);
    const artifactFiles = manifest.artifactFiles as Array<{ path: string }>;
    expect(artifactFiles.some((file) => /lexicon-(?:full|ls|names)-data|priors-data/.test(file.path))).toBe(false);
    const bytes = artifactFiles.reduce((total, file) => total + fs.statSync(path.join(out, file.path)).size, 0);
    expect(bytes).toBeLessThan(15 * 1024 * 1024);
  });

  it('carries none of the Great Library pictures but the one a home tile wears, and addresses the rest at their hosted copies', () => {
    const assets = fs.readdirSync(path.join(out, 'assets'));
    expect(assets.filter((file) => /^gl-.*\.webp$/.test(file)).map((file) => file.replace(/-[^-]+\.webp$/, ''))).toEqual(['gl-moses']);
    const scripts = assets.filter((file) => file.endsWith('.js')).map((file) => fs.readFileSync(path.join(out, 'assets', file), 'utf8')).join('\n');
    const remote = new Set([...scripts.matchAll(/https:\/\/pictures\.example\/review\/assets\/gl-[A-Za-z0-9_-]+\.webp/g)].map((m) => m[0]));
    const pictures = fs.readdirSync(path.join(root, 'packages/goreview/app/library/art')).filter((file) => file !== 'gl-moses.webp').map((file) => file.replace(/\.webp$/, ''));
    expect(pictures.length).toBeGreaterThan(100);
    // one hosted address for each picture (its name, then the hash the build gave it), and none besides
    expect(remote.size).toBe(pictures.length);
    for (const name of pictures) expect([...remote].some((url) => url.startsWith(`${ART_BASE}${name}-`)), name).toBe(true);
    // the catalogue itself (the records and the shelves) stays in the app
    expect(scripts).toContain('gl-chronicle');
  });
});
