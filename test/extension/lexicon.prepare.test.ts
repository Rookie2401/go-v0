// @vitest-environment node
/**
 * The content script's lexicon preparer (src/lexicon/prepare.ts): before a Hebrew or Greek lookup it fetches the shards the sentence's
 * words live in. In the extension the files come from the background worker (`remote`), which reads them from the Language Store: the
 * extension carries no chart of its own (owner, 2026-12-02) and the content script makes no network call. With no worker (a harness page,
 * these tests' URL rigs) they are read by URL: what runtime.getURL gives, or /dist/lexicon on the page's origin. A set that cannot be had
 * is reported once and the compiled core carries the lookup.
 */
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { elAdapter } from '../../src/adapters/el';
import { resetGreekIndexes, installedGreekIndexes } from '../../src/adapters/greek/index-store';
import { resetHebrewIndexes } from '../../src/adapters/hebrew/index-store';
import { createLexiconPreparer, lexiconUrl } from '../../packages/golearn-extension/src/lexicon/prepare';
import { bytesToBase64 } from '../../packages/golearn-extension/src/lexicon/wire';
import type { LexiconFileReply } from '../../packages/golearn-extension/src/protocol';
import { registerAllAnalysers } from '../support/analysers';

registerAllAnalysers();
afterEach(() => { resetGreekIndexes((id) => id === 'morphgnt-sblgnt-core'); resetHebrewIndexes((id) => id === 'oshb-tanakh-core'); });

describe('where the files are read from', () => {
  it('with a worker to ask, every file is asked of it by path and nothing is fetched by URL', async () => {
    const asked: string[] = [];
    const fetched: string[] = [];
    const fetcher = (async (u: string | URL | Request) => { fetched.push(String(u)); return new Response('', { status: 404 }); }) as unknown as typeof fetch;
    const remote = async (path: string): Promise<LexiconFileReply> => { asked.push(path); return { ok: false, reason: 'offline' }; };
    const prep = createLexiconPreparer({ runtime: { getURL: (p) => `chrome-extension://abc/${p}` } }, fetcher, undefined, undefined, remote);
    const r = await prep.prepare('el', 'λόγος');
    expect(r.failed.sort()).toEqual(['el/ancient', 'el/modern']); // the worker could not reach the Store: the core carries the lookup
    expect(asked.sort()).toEqual(['el/ancient/manifest.json', 'el/modern/manifest.json']);
    expect(fetched).toEqual([]);
  });

  const real = ['el/ancient', 'el/modern'].every((s) => fs.existsSync(`public/lexicon/${s}/manifest.json`));
  it.skipIf(!real)('over the real shards through the worker\'s answers (base64): a Greek sentence gets its Ancient and Modern shards', async () => {
    const asked: string[] = [];
    const remote = async (path: string): Promise<LexiconFileReply> => {
      asked.push(path);
      const file = `public/lexicon/${path}`;
      return fs.existsSync(file) ? { ok: true, data: bytesToBase64(new Uint8Array(fs.readFileSync(file))) } : { ok: false, reason: 'missing' };
    };
    const never = (async () => { throw new Error('the content script must not fetch'); }) as unknown as typeof fetch;
    const prep = createLexiconPreparer({ runtime: { getURL: (p) => `chrome-extension://abc/${p}` } }, never, undefined, undefined, remote);
    const r = await prep.prepare('el', 'Ἐν ἀρχῇ ἦν ὁ λόγος, καὶ ὁ λόγος ἦν πρὸς τὸν θεόν.');
    expect(r.failed).toEqual([]);
    expect(r.sets.sort()).toEqual(['el/ancient', 'el/modern']);
    expect(installedGreekIndexes().some((i) => i.id === 'kaikki-grc-tables')).toBe(true);
    // the manifests by their own name (never the packaged index-manifest.json), then gzip shards
    expect(asked).toContain('el/ancient/manifest.json');
    expect(asked.some((p) => p.includes('index-manifest'))).toBe(false);
    expect(asked.filter((p) => p.endsWith('.json.gz')).length).toBeGreaterThan(0);
    const before = asked.length;
    await prep.prepare('el', 'ὁ λόγος');
    expect(asked.length).toBe(before); // shards already installed are not asked for again
  });

  it('without a worker: runtime.getURL gives the URL; a harness page reads /dist/lexicon on its origin', () => {
    expect(lexiconUrl({ runtime: { getURL: (p) => `chrome-extension://abc/${p}` } }, undefined, 'el/ancient/manifest.json')).toBe('chrome-extension://abc/lexicon/el/ancient/manifest.json');
    expect(lexiconUrl(undefined, 'http://127.0.0.1:5196/harness/active-el.html', 'el/ancient/manifest.json')).toBe('http://127.0.0.1:5196/dist/lexicon/el/ancient/manifest.json');
  });
});

describe('preparing a lookup', () => {
  it('a build without the sets reports them unavailable once and the lookup goes on with the core', async () => {
    const fetcher = (async () => new Response('not found', { status: 404 })) as unknown as typeof fetch;
    const prep = createLexiconPreparer({ runtime: { getURL: (p) => `chrome-extension://abc/${p}` } }, fetcher);
    const r = await prep.prepare('el', 'Ἐν ἀρχῇ ἦν ὁ λόγος');
    expect(r.sets).toEqual([]);
    expect(r.failed.sort()).toEqual(['el/ancient', 'el/modern']);
    expect(prep.unavailable().sort()).toEqual(['el/ancient', 'el/modern']);
    const again = await prep.prepare('el', 'λόγος');
    expect(again.failed.sort()).toEqual(['el/ancient', 'el/modern']); // remembered, not re-fetched
    expect(await prep.prepare('sq', 'libër')).toEqual({ sets: [], failed: [] }); // a language with no sharded index
  });

  const built = ['el/ancient', 'el/modern', 'he/biblical', 'he/modern'].every((s) => fs.existsSync(`public/lexicon/${s}/manifest.json`));
  it.skipIf(!built)('over the real shards: a Greek sentence gets its Ancient and Modern shards, and λόγος then has an Attic reading', async () => {
    const fetcher = (async (url: string | URL | Request) => { const p = String(url).replace('chrome-extension://abc/lexicon/', 'public/lexicon/'); if (!fs.existsSync(p)) return new Response('', { status: 404 }); return new Response(fs.readFileSync(p)); }) as unknown as typeof fetch;
    const prep = createLexiconPreparer({ runtime: { getURL: (p) => `chrome-extension://abc/${p}` } }, fetcher);
    const r = await prep.prepare('el', 'Ἐν ἀρχῇ ἦν ὁ λόγος, καὶ ὁ λόγος ἦν πρὸς τὸν θεόν.');
    expect(r.failed).toEqual([]);
    expect(r.sets.sort()).toEqual(['el/ancient', 'el/modern']);
    expect(installedGreekIndexes().some((i) => i.id === 'kaikki-grc-tables')).toBe(true);
    expect(installedGreekIndexes().some((i) => i.id === 'kaikki-el-tables')).toBe(true);
    const v = elAdapter.variants?.('λόγος', 'NOUN', 'λόγος');
    expect(v?.rows.find((row) => row.varietyId === 'el-att')?.status).toBe('attested');
    expect(v?.rows.find((row) => row.varietyId === 'el-mod')?.status).toBe('attested');
    // a monotonic Modern sentence now reads as Modern
    const m = await prep.prepare('el', 'Ο λόγος είναι ελεύθερος και οι άνθρωποι γράφουν βιβλία.');
    expect(m.failed).toEqual([]);
    const a = elAdapter.analyze(elAdapter.tokenize('Ο λόγος είναι ελεύθερος και οι άνθρωποι γράφουν βιβλία.'));
    expect(a[1].candidates[0]?.notes?.period).toBe('el-mod');
  });
});
