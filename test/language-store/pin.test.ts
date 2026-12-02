// The Language Store's address is written in several places that cannot import one another (a JSON config an extension page fetches,
// a build script, a workflow). They must all name the SAME pinned revision: an application that read `main`, or two parts reading two
// revisions, would mix versions of a dictionary. packages/language-packs/language-store.json is the one place the pin is changed;
// this test fails until every other place follows it. (docs/ecosystem/LANGUAGE-STORE-COPY.md)
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain .mjs build script, without types
import { STORE_ASSET_BASE } from '../../scripts/extension-store-package.mjs';

const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8');
const pin = JSON.parse(read('packages/language-packs/language-store.json')) as { repository: string; revision: string; base: string };

describe('the Language Store pin', () => {
  it('names an exact revision, never a branch, and its address is built from the repository and that revision', () => {
    expect(pin.revision).toMatch(/^[0-9a-f]{40}$/);
    expect(pin.repository).toMatch(/^[\w.-]+\/[\w.-]+$/);
    expect(pin.base).toBe(`https://huggingface.co/datasets/${pin.repository}/resolve/${pin.revision}/`);
  });

  it('is the hosted dictionary address of the GoLearn extension', () => {
    const config = JSON.parse(read('packages/golearn-extension/app/config.json')) as { dictionaryFallbackUrl?: string; assetBaseUrl?: string };
    expect(config.dictionaryFallbackUrl).toBe(pin.base);
    // the extension's own folder stays the first place looked in: the Store is the hosted fallback, not a replacement for what is bundled
    expect(config.assetBaseUrl).toBe('./');
  });

  it('is where GoReview inside the store package reads its dictionaries', () => {
    expect(STORE_ASSET_BASE).toBe(pin.base);
  });

  it('is where the hosted GoReview reads its dictionaries, when the web build ships none of its own', () => {
    const workflow = read('.github/workflows/publish-web.yml');
    const step = workflow.split(/\n\s*- name: /u).find((s) => /vite build -c packages\/goreview\/app\/vite\.config\.ts --mode review/u.test(s));
    expect(step).toBeDefined();
    const env = new Map([...step!.matchAll(/^\s+(GOREVIEW_[A-Z_]+):\s*(.*)$/gmu)].map((m) => [m[1]!, m[2]!.replace(/^'(.*)'$/u, '$1').trim()]));
    if (env.get('GOREVIEW_DICT') !== '') return; // a build that bundles its dictionaries reads them from ./
    expect(env.get('GOREVIEW_ASSET_BASE')).toBe(pin.base);
  });

  it('is an address the applications accept as a hosted dictionary location', async () => {
    const { cleanFallbackUrl } = await import('../../packages/golearn-extension/src/background/gloss');
    expect(cleanFallbackUrl(pin.base)).toBe(pin.base);
  }, 120_000); // the import compiles the extension's whole background (every analyser): more than the 20-second default on a cold run
});
