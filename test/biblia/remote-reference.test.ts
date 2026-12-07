import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { remoteReferencePath, remoteReferenceSource, Texts } from '../../packages/biblia/src/data';

const BASE = 'https://huggingface.co/datasets/GoLearn/language-store/resolve/51d635c90349e8bcc4996c2c292bdce326b7ea9e/';

// The Bible text is generated and untracked (packages/biblia/public/data): the cases that read it are left out where it is absent (CI).
const HAS_TEXT = fs.existsSync('packages/biblia/public/data/he/Gen.json');

describe('native Biblia remote reference assets', () => {
  it('maps only scripture and lexicon paths into the pinned store layout', () => {
    expect(remoteReferencePath('data/canon.json')).toBe('scripture/canon.json');
    expect(remoteReferencePath('data/he/Gen.json')).toBe('scripture/he/Gen.json');
    expect(remoteReferencePath('data/el/John.json')).toBe('scripture/el/John.json');
    expect(remoteReferencePath('lexicon/he/biblical-index.json')).toBe('lexicon/he/biblical-index.json');
    expect(() => remoteReferencePath('data/hi/Mat.json')).toThrow('Unsupported remote');
  });

  it.skipIf(!HAS_TEXT)('fetches a requested Hebrew book from HF on demand without credentials or local fallback', async () => {
    const expected = await readFile('packages/biblia/public/data/he/Gen.json', 'utf8');
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`${BASE}scripture/he/Gen.json`);
      expect(init?.method).toBe('GET');
      expect(init?.credentials).toBe('omit');
      return new Response(expected, { status: 200 });
    }) as typeof fetch;
    const src = remoteReferenceSource({ baseUrl: BASE, fetcher });
    const book = await src.fetchJson('data/he/Gen.json') as { book: string; chapters: Array<{ verses: unknown[] }> };
    expect(book.book).toBe('Gen');
    expect(book.chapters[0]?.verses.length).toBeGreaterThan(0);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('surfaces missing or invalid remote data instead of silently substituting bundled content', async () => {
    const missing = remoteReferenceSource({ baseUrl: BASE, fetcher: vi.fn(async () => new Response('missing', { status: 404 })) as typeof fetch });
    await expect(missing.fetchJson('data/he/Gen.json')).rejects.toThrow('Reference data is unavailable (404)');
    const invalid = remoteReferenceSource({ baseUrl: BASE, fetcher: vi.fn(async () => new Response('{', { status: 200 })) as typeof fetch });
    await expect(invalid.fetchJson('data/he/Gen.json')).rejects.toThrow('Reference data is invalid');
    const offline = remoteReferenceSource({ baseUrl: BASE, fetcher: vi.fn(async () => { throw new TypeError('offline'); }) as typeof fetch });
    await expect(offline.fetchJson('data/he/Gen.json')).rejects.toThrow('unavailable offline');
  });

  it('invalidates a cached book whose JSON is valid but whose Bible shape is wrong', async () => {
    const fetcher = Object.assign(vi.fn(async () => new Response('{"book":"Exod","chapters":[]}', { status: 200 })), { invalidate: vi.fn(async () => {}) });
    const source = remoteReferenceSource({ baseUrl: BASE, fetcher: fetcher as typeof fetch & { invalidate: (input: RequestInfo | URL) => Promise<void> } });
    await expect(new Texts(source).loadBook('he', 'Gen')).rejects.toThrow('not a book file');
    expect(fetcher.invalidate).toHaveBeenCalledWith(new URL(`${BASE}scripture/he/Gen.json`));
  });
});
