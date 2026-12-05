// @vitest-environment node
/**
 * GoReview as a page of the extension carries no word chart (owner, 2026-12-05: "Move the GoReview charts to the hugging face database").
 * Its pack facts read every chart file through the extension's worker (packages/goreview/app/extensionLexicon.ts → `golearn:lexicon-file` →
 * packages/golearn-extension/src/background/lexicon.ts), which reads the Language Store and keeps what it read.
 *
 * Here the whole chain is real except the network: the worker's chart service with an IndexedDB of its own, over a "Store" that serves this
 * repository's public/lexicon exactly as the Language Store lays it out (the Store is a byte-for-byte copy of that folder). So the tests show
 * what the Store's own files give: the sets, the Koine index whole, and the Hebrew form table counted from the whole Biblical index, which
 * must be the table the other builds ship.
 */
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTRACT_VERSION, type GoEvent, type ReviewCandidate, type UnitKnowledge } from '../../packages/repository-contract/src';
import { foldEvents } from '../../packages/repository-engine/src';
import type { RepositoryApi, VocabularyItem } from '../../packages/repository-service/src/api';
import { createDictionaryStore } from '../../packages/golearn-extension/src/background/dictionaryStore';
import { createLexiconService } from '../../packages/golearn-extension/src/background/lexicon';
import { bytesToBase64 } from '../../packages/golearn-extension/src/lexicon/wire';
import { MSG } from '../../packages/golearn-extension/src/platform';
import { createReviewEngine } from '../../packages/goreview/app/engine';
import { base64ToBytes, extensionLexiconSource } from '../../packages/goreview/app/extensionLexicon';
import { buildHebrewFormFrequency } from '../../packages/goreview/app/hebrewFrequency';
import { gzipHebrewFormFrequency } from '../../packages/goreview/app/hebrewFrequencyAssets';
import type { ExtensionApi } from '../../packages/goreview/app/localBinding';
import { packFactsFor } from '../../packages/goreview/app/packFacts';
import { DEFAULT_PREFERENCES } from '../../packages/goreview/app/state';
import { evidenceFor, ratingFor, registry } from '../../packages/goreview/src';
import { formUnitId } from '../../packages/biblia/src/levels';
import { installedGreekIndexes, resetGreekIndexes } from '../../src/adapters/greek/index-store';
import { resetHebrewIndexes } from '../../src/adapters/hebrew/index-store';

const PUBLIC = path.resolve(__dirname, '../../public');
const STORE = 'https://store.example/resolve/abc123/';
const NOW = '2026-10-31T10:00:00.000Z';
const LEARNER = 'he-event-learner';
const ENROLMENT = 'he-event-enrolment';

/** The dictionary side (meanings), as every GoReview test reads it: this repository's public/ folder. */
const dictionaryFetch = (async (input: RequestInfo | URL) => {
  const pathname = decodeURIComponent(new URL(String(input), 'http://assets.local/').pathname);
  if (pathname.startsWith('/lexicon/')) throw new Error(`GoReview asked its own address for a chart: ${pathname}`);
  const file = path.join(PUBLIC, pathname);
  return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('not found', { status: 404 });
}) as unknown as typeof fetch;

/** The extension as GoReview's page sees it: one worker whose chart service reads `STORE`. `online: false` is a device with no connection. */
function extension(opts: { idb?: IDBFactory; online?: boolean } = {}) {
  const asked: string[] = [];
  const messages: Array<{ type?: unknown; path?: unknown }> = [];
  const storeFetch = (async (input: RequestInfo | URL) => {
    const url = decodeURI(String(input));
    if (opts.online === false) throw new TypeError('Failed to fetch');
    if (!url.startsWith(STORE)) return new Response('', { status: 404 });
    const rel = url.slice(STORE.length);
    asked.push(rel);
    const file = path.join(PUBLIC, rel);
    return rel.startsWith('lexicon/') && fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  const idb = opts.idb ?? new IDBFactory();
  const lexicon = createLexiconService({ gloss: { locations: async () => [{ source: 'hosted', base: STORE }] }, fetch: storeFetch, store: createDictionaryStore(idb) });
  const ext: ExtensionApi = {
    runtime: {
      id: 'abcdefghijklmnopabcdefghijklmnop',
      async sendMessage(message: unknown) {
        const m = message as { type?: unknown; path?: unknown };
        messages.push(m);
        return m.type === MSG.lexiconFile ? lexicon.file(m) : undefined;
      },
    },
  };
  return { ext, asked, messages, idb };
}

const unknownCandidate = (unitId: string): ReviewCandidate => ({
  unitId, kind: 'unknown', score: 0, reasons: [], targetDimension: 'readingRecognition',
  eligibility: { eligible: false, status: 'unknown', reason: 'unit is not in the linguistic store' }, cost: 0.2,
});
const apiWithoutCatalogue = (): RepositoryApi => ({
  async units(unitIds: string[]) { return { ok: true, status: 200, data: { units: {}, missing: unitIds } }; },
  async unit() { return { ok: false, status: 404, error: 'not-found', message: 'Unit not found', body: {} }; },
  async listEnrolments() { return { ok: true, status: 200, data: { enrolments: [{ enrolmentId: ENROLMENT, learnerId: LEARNER, languageId: 'he', varietyId: 'he-bib', packId: 'pack:he', packVersion: '1', goals: [{ kind: 'reading' }], startedAt: NOW }] } }; },
} as unknown as RepositoryApi);
const seen = (unitId: string): GoEvent => ({
  id: `biblia-seen-${unitId}`, v: CONTRACT_VERSION, learnerId: LEARNER, enrolmentId: ENROLMENT, languageId: 'he', at: NOW,
  producer: { app: 'golearn-ext', version: '0.1.0', deviceId: 'biblia-device', surface: 'biblia-reading' },
  kind: 'EncounterRecorded', subject: { itemIds: [unitId] },
  payload: { tokenCount: 5, contextKind: 'sentence', contextConfidence: 1, readerId: 'biblia',
    language: { languageId: 'he', varietyId: 'he-bib', basis: 'override', confidence: 1, source: 'biblia:Gen.1.2', override: true } },
  dedupeKey: `biblia:seen:${unitId}`,
});

/** One Hebrew word seen in Biblia, with no catalogue unit: GoReview must find it in the charts, with its frequency, to offer a card. */
async function recoverDarkness(ext: ExtensionApi) {
  const api = apiWithoutCatalogue();
  const darkness = formUnitId('he', 'חֹשֶׁךְ');
  const events = [seen(darkness)];
  const knowledge: UnitKnowledge[] = foldEvents(events, { modelVersion: 'projection@7' });
  const unresolvedVocabulary: VocabularyItem[] = [{ knowledge: knowledge[0]!, surfaceForms: ['חֹשֶׁךְ'], sources: [] }];
  const engine = createReviewEngine({ builders: registry, evidenceFor, ratingFor, now: () => NOW, random: () => 0.5,
    factsFor: packFactsFor({ fetch: dictionaryFetch, baseUrl: 'http://assets.local/', storeLexicon: extensionLexiconSource(ext) }) });
  const prefs = { ...DEFAULT_PREFERENCES('he'), varietyId: 'he-bib' };
  const recovered = await engine.recoverCandidates!({ api, enrolmentId: ENROLMENT, languageId: 'he', varietyId: 'he-bib',
    prefs, events, deck: [], knowledge, unresolvedVocabulary, existingCandidates: [unknownCandidate(darkness)], now: NOW });
  const facts = await engine.factsFor!(darkness, 'he', api);
  return { darkness, recovered, candidate: recovered.candidates.find((row) => row.unitId === darkness), facts, engine, api };
}

afterEach(() => { resetHebrewIndexes((id) => id === 'oshb-tanakh-core'); resetGreekIndexes((id) => id !== 'morphgnt-sblgnt' && !/^kaikki-/.test(id)); });

describe('the chart reader of GoReview\'s page in the extension', () => {
  it('asks the worker for one file by the path after lexicon/, and gives back JSON or bytes', async () => {
    const sent: unknown[] = [];
    const bytes = new TextEncoder().encode('{"schema":1,"id":"m1"}');
    const source = extensionLexiconSource({ runtime: { id: 'x', async sendMessage(m) { sent.push(m); return { ok: true, data: bytesToBase64(bytes) }; } } });
    expect(await source.fetchJson('lexicon/he/biblical/manifest.json')).toEqual({ schema: 1, id: 'm1' });
    expect([...await source.fetchBytes!('lexicon/el/koine-index.json')]).toEqual([...bytes]);
    expect(sent).toEqual([{ type: 'golearn:lexicon-file', path: 'he/biblical/manifest.json' }, { type: 'golearn:lexicon-file', path: 'el/koine-index.json' }]);
    // the name this page sends is the extension's own
    expect(MSG.lexiconFile).toBe('golearn:lexicon-file');
    expect([...base64ToBytes(bytesToBase64(new Uint8Array([0, 255, 31, 139])))]).toEqual([0, 255, 31, 139]);
  });

  it('a file that cannot be had is an error with the worker\'s reason, never an empty chart', async () => {
    const reason = (reply: unknown) => extensionLexiconSource({ runtime: { id: 'x', async sendMessage() { return reply; } } }).fetchBytes!('lexicon/he/biblical/manifest.json');
    await expect(reason({ ok: false, reason: 'offline' })).rejects.toThrow(/lexicon\/he\/biblical\/manifest\.json: offline/);
    await expect(reason({ ok: false, reason: 'missing' })).rejects.toThrow(/missing/);
    await expect(reason(undefined)).rejects.toThrow(/no answer/);
    await expect(reason({ ok: true })).rejects.toThrow(/no answer/);
    const gone = extensionLexiconSource({ runtime: { id: 'x', async sendMessage() { throw new Error('Extension context invalidated.'); } } });
    await expect(gone.fetchJson('lexicon/he/biblical/manifest.json')).rejects.toThrow(/no answer/);
  });
});

/** The charts are generated and untracked (public/lexicon): a checkout without them (GitHub's CI) has no Store to stand in for, so these are left out there. */
const HAS_CHARTS = ['lexicon/he/biblical-index.json', 'lexicon/he/biblical/manifest.json', 'lexicon/el/koine-index.json'].every((p) => fs.existsSync(path.join(PUBLIC, p)));

describe.skipIf(!HAS_CHARTS)('GoReview in the extension builds its cards from the Language Store\'s charts', () => {
  it('Hebrew: the sets come through the worker, and the form table counted from the Store\'s whole index is the one the other builds ship', async () => {
    const world = extension();
    const { recovered, candidate, facts } = await recoverDarkness(world.ext);
    expect(recovered.complete).toBe(true);
    expect(candidate).toMatchObject({ kind: 'form', eligibility: { eligible: true, status: 'provisional' } });
    // the same rank the build's own form-frequency.json.gz gives (test/goreview-app/hebrew-event-only-recovery.test.ts)
    expect(candidate?.reasons).toContainEqual(expect.objectContaining({ rule: 'wordFrequency', detail: 'frequency rank 739' }));
    expect(facts?.glosses.length).toBeGreaterThan(0);
    // only files the Store holds were asked for: the two manifests, shards, and the whole Biblical index once; never a build-derived file
    expect(world.asked).toContain('lexicon/he/biblical/manifest.json');
    expect(world.asked).toContain('lexicon/he/modern/manifest.json');
    expect(world.asked.filter((f) => f === 'lexicon/he/biblical-index.json')).toHaveLength(1);
    expect(world.asked.some((f) => /^lexicon\/he\/biblical\/[^/]+\.json\.gz$/.test(f))).toBe(true);
    expect(world.asked.filter((f) => /form-frequency|index-manifest/.test(f))).toEqual([]);
    expect(new Set(world.asked).size).toBe(world.asked.length);
    expect(world.messages.every((m) => m.type === 'golearn:lexicon-file' && typeof m.path === 'string' && !String(m.path).startsWith('lexicon/'))).toBe(true);
  }, 60_000);

  it('the table counted in the page is, entry for entry, the build\'s table', () => {
    const index = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'lexicon/he/biblical-index.json'), 'utf8'));
    const table = buildHebrewFormFrequency(index);
    expect(table).toMatchObject({ schema: 1, id: 'oshb-tanakh-form-frequency', indexId: 'oshb-tanakh' });
    expect(table.forms['חֹשֶׁךְ']).toMatchObject({ rank: 739 });
    expect(Object.keys(table.forms).length).toBeGreaterThan(40_000);
    // what the web and review builds write as lexicon/he/biblical/form-frequency.json.gz
    const shipped = JSON.parse(gunzipSync(gzipHebrewFormFrequency(index)).toString('utf8'));
    expect(table).toEqual(shipped);
  });

  it('a chart read once is there with no connection: a new worker and a new page build the same card offline', async () => {
    const first = extension();
    const online = await recoverDarkness(first.ext);
    expect(online.candidate?.eligibility.eligible).toBe(true);
    resetHebrewIndexes((id) => id === 'oshb-tanakh-core');
    const again = extension({ idb: first.idb, online: false });
    const offline = await recoverDarkness(again.ext);
    expect(offline.recovered.complete).toBe(true);
    expect(offline.candidate?.reasons).toContainEqual(expect.objectContaining({ rule: 'wordFrequency', detail: 'frequency rank 739' }));
    expect(offline.facts?.glosses).toEqual(online.facts?.glosses);
    expect(again.asked).toEqual([]);
  }, 60_000);

  it('with no connection and nothing kept it builds no card and says the charts could not be read', async () => {
    const world = extension({ online: false });
    const { recovered, candidate, facts, engine, api, darkness } = await recoverDarkness(world.ext);
    expect(facts).toBeUndefined();
    expect(candidate?.eligibility.eligible ?? false).toBe(false);
    expect(recovered.complete).toBe(false);
    const readiness = await engine.exerciseReadiness!({ unitId: darkness, unitKind: 'form', languageId: 'he', varietyId: 'he-bib',
      dimension: 'written-recognition', family: 'written-recognition', api, now: NOW });
    expect(readiness.available).toBe(false);
    // not a wrong card and not "this word has no exercise": a problem that may pass, to be tried again
    expect(readiness.retryable).toBe(true);
  }, 60_000);

  it('Koine Greek: the whole index is read from the Store (it has no gzipped copy there) and credited on the word\'s table', async () => {
    const world = extension();
    resetGreekIndexes((id) => id !== 'morphgnt-sblgnt');
    expect(installedGreekIndexes().some((i) => i.id === 'morphgnt-sblgnt')).toBe(false);
    const facts = packFactsFor({ fetch: dictionaryFetch, baseUrl: 'http://assets.local/', storeLexicon: extensionLexiconSource(world.ext) });
    const table = await facts.paradigm({ languageId: 'el', lemma: 'λόγος', pos: 'NOUN', surface: 'λόγου', features: { Case: 'Gen', Number: 'Sing' }, varietyId: 'el-koi' });
    expect(table?.incomplete).toBe(false);
    expect(installedGreekIndexes().some((i) => i.id === 'morphgnt-sblgnt' && !i.shard)).toBe(true);
    expect(table?.sources.some((s) => /MorphGNT/i.test(s.label))).toBe(true);
    expect(world.asked).toEqual(['lexicon/el/ancient/manifest.json', 'lexicon/el/koine-index.json']);

    // offline with nothing kept: the table says it is incomplete, and nothing is installed
    resetGreekIndexes((id) => id !== 'morphgnt-sblgnt');
    const dark = extension({ online: false });
    const none = packFactsFor({ fetch: dictionaryFetch, baseUrl: 'http://assets.local/', storeLexicon: extensionLexiconSource(dark.ext) });
    const withheld = await none.paradigm({ languageId: 'el', lemma: 'λόγος', pos: 'NOUN', surface: 'λόγου', features: { Case: 'Gen', Number: 'Sing' }, varietyId: 'el-koi' });
    expect(withheld?.incomplete).toBe(true);
    expect(installedGreekIndexes().some((i) => i.id === 'morphgnt-sblgnt')).toBe(false);
  }, 60_000);
});
