/**
 * Pack facts for GoReview's exercises, from the language packs: the manifest (validation sentences, features,
 * constructions), the runtime (dictionary glosses fetched lazily from the asset base) and the analyser. A language whose
 * pack is not installable, or has no real analyser, yields no facts, and GoReview then builds nothing for it: it never
 * invents a gloss or a sentence.
 *
 * It is also where a card's "This item" gets its form table (`paradigm`, 2026-11-12): the SAME table GoLearn's word card shows,
 * built by the card's own builder (mirrored in ../src/facts/paradigm-table.ts) from the analyser's cells and the dictionary's inflection
 * table (Wiktionary, via kaikki.org). For Hebrew and Greek the table is read off the form files, so the files a lemma's forms live
 * in are loaded first; nothing is generated that a source does not hold.
 */
import { createFactsProvider, repositoryLookup } from '../src';
import type { AttestedFormLemma } from '../src/facts/provider';
import type { FactsProvider } from '../src';
import type { ReviewFacts } from '../src/facts/review-facts';
import { createPackRuntime, packFor } from '../../language-packs/src';
import type { RepositoryApi } from '../../repository-service/src/api';
import { createHebrewShardLoader } from '../../../src/adapters/hebrew/shards';
import type { HebrewShardLoader } from '../../../src/adapters/hebrew/shards';
import { createGreekShardLoader } from '../../../src/adapters/greek/shards';
import { createRussianShardLoader, type RussianShardLoader } from '../../../src/adapters/russian/shards';
import { displayLemma } from '../../repository-contract/src';
import { createKoreanShardLoader, type KoreanShardLoader } from '../../../src/adapters/korean/shards';
import { createArabicShardLoader, type ArabicShardLoader } from '../../../src/adapters/arabic/shards';
import { installGreekIndex, installedGreekIndexes, type GreekFormIndex } from '../../../src/adapters/greek/index-store';
import { installedHebrewIndexes } from '../../../src/adapters/hebrew/index-store';
import type { GreekShardLoader } from '../../../src/adapters/greek/shards';
import type { ShardSource } from '../../../src/adapters/shared/shards';
export type { ShardSource };
import { builtInAdapter } from '../../language-packs/src/runtime';
import { loadBuiltInAdapter } from '../../language-packs/src/builtins';
import { readShardBytes } from '../../../src/adapters/shared/shards';
// The extension's data-index names (index-manifest.json, ff0bef60): main.ts takes it from here so packFacts.ts stays the GoReview app's one door into src/.
export { withDataManifestNames } from '../../../src/dict/manifest-name';
import { createFormsSource } from '../../../src/dict/forms';
import { featureKey, type Paradigm, type ParadigmCell } from '../../../src/core/paradigm';
import type { PartOfSpeech } from '../../../src/core/model';
import { buildParadigm, formRomanOf, headTest, pickRecord, selectedCellKeys, type LexicalRecord } from '../src/facts/paradigm-table';
import { applyDeckGate, held } from '../src/facts/deck-gate';
import { deckKnownLimit, deckNoFormCards } from '../src/facts/deck-known-limits';
import { deckLeadSenses } from '../src/facts/deck-lead-senses';
import { buildHebrewFormFrequency } from './hebrewFrequency';

export { featureKey };
export type { Paradigm, ParadigmCell };

/** What a card asks for: the lemma and the reading of the form on the card. */
export interface ItemParadigmRequest {
  languageId: string; lemma: string; pos: string; surface: string; features: Record<string, string>; varietyId?: string;
  /** true: also load the form files the rest of a verb's table lives in (a Hebrew verb's prefixed forms sit under other letters). */
  whole?: boolean;
}
export interface ItemParadigm {
  paradigm?: Paradigm;
  /** The cells the card's form occupies (`featureKey` of each). */
  selected: string[];
  /** The dictionary's romanization of a form, by form. */
  formRoman: Record<string, string>;
  /** More form files exist that could add cells (ask again with `whole`). */
  more: boolean;
  /** A form file could not be fetched: the table holds what is on this device. */
  incomplete: boolean;
  /**
   * Where the cells come from. `merged`: the analyser's rules checked against the dictionary's table, each cell marked with who vouches
   * for it. `attested`: read off the form files (Hebrew, Greek), where every cell is a form a source holds and nothing is generated.
   */
  origin: 'merged' | 'attested';
  /** Who to credit for the table (the form files' own sources when the cells are read off them). */
  sources: Array<{ label: string; licence?: string }>;
  /** The pack's names for the features and their values ("Conj" → "Conjugation", "Perf" → "perfect (qatal)"). */
  featureNames: Record<string, { label: string; values: Record<string, string> }>;
}
export type PackFacts = ((languageId: string, api: RepositoryApi) => FactsProvider | undefined) & { paradigm(request: ItemParadigmRequest): Promise<ItemParadigm | undefined> };

/** The letters a Hebrew verb's forms begin with besides its own first letter: the prefix conjugation, the participles, the stems and the infinitive, and the sequential וַ. */
const HEBREW_VERB_LETTERS = ['א', 'ת', 'י', 'נ', 'מ', 'ה', 'ל', 'ו'];
const VERBAL = new Set(['VERB', 'AUX']);
/** The languages whose table is read off form files, not generated by rules (src/adapters/hebrew/paradigm.ts, greek/paradigm.ts). */
const ATTESTED = new Set(['he', 'el']);
/** The table builder's note for "no dictionary table": untrue of a table that IS the sources' own forms. */
const NO_DICTIONARY_TABLE = /^The dictionary has no table for this word/u;
/** "…: A and B and B and B. …": a source named once per form file it was read from is named once. */
const nameOnce = (note: string): string => note.replace(/: ([^.]+?)\. /u, (_all, list: string) => `: ${[...new Set(list.split(' and '))].join(' and ')}. `);

interface HebrewFormFrequencyIndex {
  schema: 1;
  id: 'oshb-tanakh-form-frequency';
  indexId: 'oshb-tanakh';
  source: { label: string; licence: string; url: string; retrieved: string; note: string };
  built: string;
  forms: Record<string, { rank: number; count: number }>;
}

/** How long a failed dictionary read waits before it is asked once more. */
export const SOURCE_RETRY_DELAY_MS = 400;

/**
 * Where the word charts (`lexicon/<lang>/…`) are read.
 *   `lexiconBaseUrl`  an address this build serves them from (the web and review builds: './', their own lexicon/ folder, which also
 *                     holds two files the build derives: the Koine index gzipped and the Hebrew form-frequency table).
 *   `storeLexicon`    a reader of the charts as the Language Store lays them out (the extension's GoReview, which carries none: the
 *                     extension's worker reads the Store and keeps what it read, extensionLexicon.ts). The Store holds the sets and the whole
 *                     indexes, not the build's derived files, so the Koine index is read whole and the Hebrew table is counted here from
 *                     the whole Biblical index. Paths are the same ('lexicon/he/biblical/manifest.json'). It takes the place of the address.
 */
export function packFactsFor(opts: { fetch: typeof fetch; baseUrl: string; lexiconBaseUrl?: string; storeLexicon?: ShardSource; /** false: the facts as the pack gives them, without the deck gate (src/facts/deck-gate.ts); for the deck audit's before-and-after only */ deckGate?: boolean }): PackFacts {
  const runtimes = new Map<string, ReturnType<typeof createPackRuntime>>();
  const formsIndexes = new Map<string, ReturnType<typeof createFormsSource>>();
  const gateFormsIndexes = new Map<string, ReturnType<typeof createFormsSource>>();
  const runtimeSourceFailures = new Map<string, number>();
  const hebrewLoaders = new Map<string, Promise<HebrewShardLoader>>();
  const greekLoaders = new Map<string, Promise<GreekShardLoader>>();
  let russianLoader: Promise<RussianShardLoader> | undefined;
  let koreanLoader: Promise<KoreanShardLoader> | undefined;
  let arabicLoader: Promise<ArabicShardLoader> | undefined;
  let koineIndex: Promise<void> | undefined;
  let hebrewFrequency: Promise<HebrewFormFrequencyIndex> | undefined;
  const lexiconBase = opts.lexiconBaseUrl ?? opts.baseUrl;
  const source: ShardSource = opts.storeLexicon ?? {
    async fetchJson(path) { const r = await opts.fetch(`${lexiconBase}${path}`); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); },
    async fetchBytes(path) { const r = await opts.fetch(`${lexiconBase}${path}`); if (!r.ok) throw new Error(`${path}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); },
  };
  const ensureHebrewKeys = async (keys: string[]): Promise<void> => {
    if (!keys.length) return;
    await Promise.all(['biblical', 'modern'].map(async (period) => {
      const base = `lexicon/he/${period}`;
      let job = hebrewLoaders.get(base);
      if (!job) {
        job = createHebrewShardLoader(source, { base, maxLoaded: 24 });
        hebrewLoaders.set(base, job);
        job.catch(() => { if (hebrewLoaders.get(base) === job) hebrewLoaders.delete(base); });
      }
      const loader = await job;
      // ensure reports per-shard failures and remains retryable; a transient miss must not poison this unit or loader.
      const result = await loader.ensure(keys);
      if (result.failed.length) throw new Error(`${base}: ${result.failed.map((x) => x[1]).join(', ')}`);
    }));
  };
  const ensureGreekKoine = (): Promise<boolean> => {
    if (!koineIndex && installedGreekIndexes().some(index => index.id === 'morphgnt-sblgnt' && !index.shard)) {
      koineIndex = Promise.resolve();
      return Promise.resolve(false);
    }
    if (!koineIndex) {
      koineIndex = source.fetchBytes!(opts.storeLexicon ? 'lexicon/el/koine-index.json' : 'lexicon/el/koine-index.json.gz').then(readShardBytes).then((value) => {
        const index = value as Partial<GreekFormIndex>;
        if (index.schema !== 1 || index.id !== 'morphgnt-sblgnt' || index.codes !== 'morphgnt' || index.period !== 'el-koi'
          || typeof index.built !== 'string' || !index.built || !index.source?.label || !index.source.licence || !index.source.url
          || !index.forms || !index.lemmas || !index.bare)
          throw new Error('Invalid MorphGNT Koine index');
        installGreekIndex(index as GreekFormIndex);
      }).catch((error) => { koineIndex = undefined; throw error; });
      return koineIndex.then(() => true);
    }
    return koineIndex.then(() => false);
  };
  const ensureGreekKeys = async (keys: string[], period: 'ancient' | 'modern'): Promise<boolean> => {
    if (!keys.length) return false;
    const base = `lexicon/el/${period}`;
    let job = greekLoaders.get(base);
    if (!job) {
      job = createGreekShardLoader(source, { base, maxLoaded: 24 });
      greekLoaders.set(base, job);
      job.catch(() => { if (greekLoaders.get(base) === job) greekLoaders.delete(base); });
    }
    const loader = await job;
    let changed = false;
    for (let i = 0; i < keys.length; i += 8) {
      const result = await loader.ensure(keys.slice(i, i + 8));
      if (result.failed.length) throw new Error(`${base}: ${result.failed.map((x) => x[1]).join(', ')}`);
      if (result.loaded.length) changed = true;
    }
    return changed;
  };
  const ensureHebrewFrequency = (): Promise<HebrewFormFrequencyIndex> => {
    if (!hebrewFrequency) {
      // the build's own table, or (from the Store, which holds no derived file) the same table counted from the whole Biblical index
      const table = opts.storeLexicon
        ? source.fetchBytes!('lexicon/he/biblical-index.json').then(readShardBytes).then((index): unknown => buildHebrewFormFrequency(index as Parameters<typeof buildHebrewFormFrequency>[0]))
        : source.fetchBytes!('lexicon/he/biblical/form-frequency.json.gz').then(readShardBytes);
      hebrewFrequency = table
        .then((value) => {
          if (!value || typeof value !== 'object') throw new Error('Invalid OSHB form-frequency index');
          const index = value as Partial<HebrewFormFrequencyIndex>;
          if (index.schema !== 1 || index.id !== 'oshb-tanakh-form-frequency' || index.indexId !== 'oshb-tanakh'
            || !index.source || typeof index.source !== 'object' || typeof index.source.label !== 'string'
            || typeof index.source.licence !== 'string' || typeof index.source.url !== 'string'
            || typeof index.source.retrieved !== 'string' || typeof index.source.note !== 'string'
            || typeof index.built !== 'string' || !index.built
            || !index.forms || typeof index.forms !== 'object' || Array.isArray(index.forms)) throw new Error('Invalid OSHB form-frequency index');
          return index as HebrewFormFrequencyIndex;
        })
        .catch((error) => { hebrewFrequency = undefined; throw error; });
    }
    return hebrewFrequency;
  };
  const hebrewSentencesReady = new Map<string, Promise<void>>();
  const ensureHebrewSentenceSet = (manifest: NonNullable<ReturnType<typeof packFor>>): Promise<void> => {
    let pending = hebrewSentencesReady.get(manifest.version);
    if (!pending) {
      const keys = manifest.validation.flatMap((item) => builtInAdapter('he')!.tokenize(item.sentence ?? item.surface)
        .filter((t) => t.isWord).map((t) => t.normalized));
      pending = ensureHebrewKeys(keys);
      hebrewSentencesReady.set(manifest.version, pending);
      pending.catch(() => { if (hebrewSentencesReady.get(manifest.version) === pending) hebrewSentencesReady.delete(manifest.version); });
    }
    return pending;
  };
  const hebrewUnitKeys = (unitId: string): string[] => {
    if (unitId.startsWith('form:he:')) return builtInAdapter('he')!.tokenize(unitId.slice('form:he:'.length)).filter((t) => t.isWord).map((t) => t.normalized);
    if (unitId.startsWith('lemma:he:')) {
      const body = unitId.slice('lemma:he:'.length);
      const split = body.lastIndexOf(':');
      return builtInAdapter('he')!.tokenize(split < 0 ? body : body.slice(0, split)).filter((t) => t.isWord).map((t) => t.normalized);
    }
    return [];
  };
  const ensureGreekFor = async (unitIds: string[], varietyId?: string): Promise<boolean> => {
    const keys = unitIds.flatMap(greekUnitKeys);
    if (varietyId === 'el-koi') return ensureGreekKoine();
    const body = unitIds.find(id => id.startsWith('form:el:') || id.startsWith('lemma:el:'))?.replace(/^(?:form|lemma):el:/u, '').replace(/:[A-Z]+$/u, '') ?? '';
    const period = varietyId === 'el-mod' ? 'modern' : varietyId === 'el-att' || varietyId === 'el-hom'
      ? 'ancient' : /[\u0313-\u0345]/u.test(body.normalize('NFD')) ? 'ancient' : 'modern';
    return ensureGreekKeys(keys, period);
  };
  /** Russian: the sharded form index (lexicon/ru/standard), loaded for the words about to be read; true when a shard was newly installed. */
  const ensureRussianKeys = async (keys: string[]): Promise<boolean> => {
    if (!keys.length) return false;
    let job = russianLoader;
    if (!job) {
      job = createRussianShardLoader(source, { base: 'lexicon/ru/standard', maxLoaded: 24 });
      russianLoader = job;
      job.catch(() => { if (russianLoader === job) russianLoader = undefined; });
    }
    const loader = await job;
    let changed = false;
    for (let i = 0; i < keys.length; i += 8) {
      const result = await loader.ensure(keys.slice(i, i + 8));
      if (result.failed.length) throw new Error(`lexicon/ru/standard: ${result.failed.map((x) => x[1]).join(', ')}`);
      if (result.loaded.length) changed = true;
    }
    return changed;
  };
  /** Korean: the sharded stem lexicon (lexicon/ko/standard); the loader takes tokens as written and expands them to stems itself. */
  const ensureKoreanKeys = async (keys: string[]): Promise<boolean> => {
    if (!keys.length) return false;
    let job = koreanLoader;
    if (!job) {
      job = createKoreanShardLoader(source, { base: 'lexicon/ko/standard', maxLoaded: 64 });
      koreanLoader = job;
      job.catch(() => { if (koreanLoader === job) koreanLoader = undefined; });
    }
    const loader = await job;
    let changed = false;
    for (let i = 0; i < keys.length; i += 8) {
      const result = await loader.ensure(keys.slice(i, i + 8));
      if (result.failed.length) throw new Error(`lexicon/ko/standard: ${result.failed.map((x) => x[1]).join(', ')}`);
      if (result.loaded.length) changed = true;
    }
    return changed;
  };
  /** The words of a Korean unit id as a person writes them: a homonym number (눈²) is identity, never spelling. */
  const koreanUnitKeys = (unitId: string): string[] => {
    const body = unitId.startsWith('form:ko:') ? unitId.slice('form:ko:'.length)
      : unitId.startsWith('lemma:ko:') ? displayLemma('ko', unitId.slice('lemma:ko:'.length).replace(/:[A-Z]+$/u, '')) : '';
    return body ? builtInAdapter('ko')!.tokenize(body).filter((t) => t.isWord).map((t) => t.normalized) : [];
  };
  const russianUnitKeys = (unitId: string): string[] => {
    const body = unitId.startsWith('form:ru:') ? unitId.slice('form:ru:'.length)
      : unitId.startsWith('lemma:ru:') ? unitId.slice('lemma:ru:'.length).replace(/:[A-Z]+$/u, '') : '';
    return body ? builtInAdapter('ru')!.tokenize(body).filter((t) => t.isWord).map((t) => t.normalized) : [];
  };
  /** Arabic: the sharded form index (lexicon/ar/standard), loaded for the words about to be read; true when a shard was newly installed. */
  const ensureArabicKeys = async (keys: string[]): Promise<boolean> => {
    if (!keys.length) return false;
    let job = arabicLoader;
    if (!job) {
      job = createArabicShardLoader(source, { base: 'lexicon/ar/standard', maxLoaded: 24 });
      arabicLoader = job;
      job.catch(() => { if (arabicLoader === job) arabicLoader = undefined; });
    }
    const loader = await job;
    let changed = false;
    for (let i = 0; i < keys.length; i += 8) {
      const result = await loader.ensure(keys.slice(i, i + 8));
      if (result.failed.length) throw new Error(`lexicon/ar/standard: ${result.failed.map((x) => x[1]).join(', ')}`);
      if (result.loaded.length) changed = true;
    }
    return changed;
  };
  const arabicUnitKeys = (unitId: string): string[] => {
    const body = unitId.startsWith('form:ar:') ? unitId.slice('form:ar:'.length)
      : unitId.startsWith('lemma:ar:') ? unitId.slice('lemma:ar:'.length).replace(/:[A-Z]+$/u, '') : '';
    return body ? builtInAdapter('ar')!.tokenize(body).filter((t) => t.isWord).map((t) => t.normalized) : [];
  };
  const greekUnitKeys = (unitId: string): string[] => {
    if (unitId.startsWith('form:el:')) return builtInAdapter('el')!.tokenize(unitId.slice('form:el:'.length)).filter((t) => t.isWord).map((t) => t.normalized);
    if (unitId.startsWith('lemma:el:')) {
      const body = unitId.slice('lemma:el:'.length);
      const split = body.lastIndexOf(':');
      return builtInAdapter('el')!.tokenize(split < 0 ? body : body.slice(0, split)).filter((t) => t.isWord).map((t) => t.normalized);
    }
    return [];
  };
  type Provider = FactsProvider & { prime(unitIds: string[], varietyId?: string): Promise<void>; clearPrime(): void };
  const providerFor = (languageId: string, api: RepositoryApi, manifest: NonNullable<ReturnType<typeof packFor>>): Provider | undefined => {
    let runtime = runtimes.get(languageId);
    if (!runtime) {
      // A dropped connection or a server error is asked once more before it counts as a failed source (2026-11-17): the candidate
      // recovery of one Hindi visit reads about 130 dictionary files, and any one failure marked the whole recovery incomplete, so
      // on a phone's connection it almost never completed. A 404 is an answer, not a transient failure, and is not asked again.
      const once = async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> => {
        try {
          const response = await opts.fetch(input, init);
          if (response.status < 500) return response;
        } catch { /* asked again below */ }
        await new Promise((resolve) => setTimeout(resolve, SOURCE_RETRY_DELAY_MS));
        return opts.fetch(input, init);
      };
      const trackedFetch: typeof fetch = async (input, init) => {
        try {
          const response = await once(input, init);
          if (!response.ok) runtimeSourceFailures.set(languageId, (runtimeSourceFailures.get(languageId) ?? 0) + 1);
          return response;
        } catch (error) { runtimeSourceFailures.set(languageId, (runtimeSourceFailures.get(languageId) ?? 0) + 1); throw error; }
      };
      runtime = createPackRuntime(manifest, { fetch: trackedFetch, baseUrl: opts.baseUrl });
      runtimes.set(languageId, runtime);
    }
    let attestedFormLemma: ((form: string) => Promise<AttestedFormLemma | undefined>) | undefined;
    if (languageId === 'de') {
      let formIndex = formsIndexes.get(languageId);
      if (!formIndex) {
        const dictionaryPath = manifest.lexical.dictionary?.baseUrl ?? 'dict/de';
        const root = dictionaryPath.replace(/\/?de\/?$/u, '');
        formIndex = createFormsSource('de', { fetch: opts.fetch, base: `${opts.baseUrl.replace(/\/+$/u, '')}${root ? `/${root.replace(/^\/+|\/+$/gu, '')}` : ''}`, throwOnError: true });
        formsIndexes.set(languageId, formIndex);
      }
      attestedFormLemma = async form => {
        const rows = await formIndex!.lookupForms([form]);
        const hits = rows.get(form) ?? [];
        const identities = new Map(hits.map(hit => [`${hit.lemma}\0${hit.pos ?? ''}`, hit]));
        if (identities.size === 1) return [...identities.values()][0];
        if (identities.size > 1) return { status: 'ambiguous', reason: 'The German forms index records several different lemma readings for this form.' };
        return undefined;
      };
    }
    const adapter = runtime.analyzer().adapter;
    if (!adapter) return undefined;
    // one facts provider per target variety: a period (Biblical Hebrew, Koine Greek) reads the pack's sentences in that period and
    // prefers its examples; the plain provider serves a learner with no variety and every language without period varieties
    const unit = repositoryLookup(api);
    const plain = createFactsProvider({ unit, pack: { manifest, runtime, ...(attestedFormLemma ? { attestedFormLemma } : {}) }, adapter,
      sourceFailureCount: () => runtimeSourceFailures.get(languageId) ?? 0 });
    const byVariety = new Map<string, ReturnType<typeof createFactsProvider>>();
    const forVariety = (varietyId?: string): ReturnType<typeof createFactsProvider> => {
      if (!varietyId || adapter.varieties?.[varietyId]?.kind !== 'period') return plain;
      let p = byVariety.get(varietyId);
      if (!p) { p = createFactsProvider({ unit, pack: { manifest, runtime, ...(attestedFormLemma ? { attestedFormLemma } : {}) }, adapter, varietyId,
        sourceFailureCount: () => runtimeSourceFailures.get(languageId) ?? 0 }); byVariety.set(varietyId, p); }
      return p;
    };
    const clearGreekSentenceCaches = (): void => { plain.clearSentenceCache(); byVariety.forEach(provider => provider.clearSentenceCache()); };
    const raw = {
      prime: async (unitIds: string[], varietyId?: string) => {
        if (languageId === 'he' && unitIds.some((id) => id.startsWith('form:he:'))) {
          await ensureHebrewSentenceSet(manifest);
          await ensureHebrewKeys(unitIds.flatMap(hebrewUnitKeys));
          await ensureHebrewFrequency();
        }
        if (languageId === 'el') {
          if (await ensureGreekFor(unitIds, varietyId ?? manifest.varietyId)) clearGreekSentenceCaches();
        }
        if (languageId === 'ru') {
          if (await ensureRussianKeys(unitIds.flatMap(russianUnitKeys))) clearGreekSentenceCaches();
        }
        if (languageId === 'ko') {
          if (await ensureKoreanKeys(unitIds.flatMap(koreanUnitKeys))) clearGreekSentenceCaches();
        }
        if (languageId === 'ar') {
          if (await ensureArabicKeys(unitIds.flatMap(arabicUnitKeys))) clearGreekSentenceCaches();
        }
        // Start the Repository snapshot's consume window after remote pack assets load.
        await plain.prime(unitIds);
      },
      clearPrime: () => plain.clearPrime?.(),
      factsFor: async (unitId, requestedLanguage, varietyId) => {
        if (languageId === 'he' && requestedLanguage === 'he') {
          try {
            // Do every asset operation before entering createFactsProvider: it catches unit/analyser failures by design,
            // so an installation error there could otherwise build and retain a core-only sentence cache.
            await ensureHebrewSentenceSet(manifest);
            await ensureHebrewKeys(hebrewUnitKeys(unitId));
          } catch { return undefined; }
        }
        if (languageId === 'el' && requestedLanguage === 'el') {
          try {
            if (await ensureGreekFor([unitId], varietyId ?? manifest.varietyId)) clearGreekSentenceCaches();
          } catch { return undefined; }
        }
        if (languageId === 'ru' && requestedLanguage === 'ru') {
          try {
            if (await ensureRussianKeys(russianUnitKeys(unitId))) clearGreekSentenceCaches();
          } catch { return undefined; }
        }
        if (languageId === 'ko' && requestedLanguage === 'ko') {
          try {
            if (await ensureKoreanKeys(koreanUnitKeys(unitId))) clearGreekSentenceCaches();
          } catch { return undefined; }
        }
        // Arabic admits NO form card (the deck gate, docs/arabic/DECK.md): a bare form's facts are the provider's `requires-review` answer, which names no lemma and no meaning,
        // so no shard is fetched for it and nothing downstream can pick a lexeme from the bare key.
        if (languageId === 'ar' && requestedLanguage === 'ar' && unitId.startsWith('form:ar:')) return forVariety(varietyId).factsFor(unitId, requestedLanguage, varietyId);
        if (languageId === 'ar' && requestedLanguage === 'ar') {
          try {
            if (await ensureArabicKeys(arabicUnitKeys(unitId))) clearGreekSentenceCaches();
          } catch { return undefined; }
        }
        const facts = await forVariety(varietyId).factsFor(unitId, requestedLanguage, varietyId);
        if (facts && languageId === 'arc' && requestedLanguage === 'arc') {
          const token = adapter.tokenize(facts.unit.label).find(t => t.isWord);
          const analyses = token && adapter.analyze([token], { varietyId: varietyId ?? 'arc-bib' });
          const candidates = analyses?.flatMap(a => a.candidates) ?? [];
          const questioned = candidates.length > 0 && candidates.every(c => c.notes?.reviewStatus === 'requires-review');
          if (questioned) {
            const review = facts as ReviewFacts;
            const { features: _features, pos: _pos, ...unitWithoutMorph } = facts.unit;
            return {
              ...facts,
              unit: { ...unitWithoutMorph, status: 'requires-review' },
              status: 'requires-review',
              relations: facts.relations.filter(r => r.relation !== 'form-of'),
              pos: undefined, features: undefined, constructionIds: [], constructionLabel: undefined, constructionExplanation: undefined,
              featureExplanations: {}, siblingForms: [], morphDescription: undefined, featureDefs: undefined,
              wordAnalysis: review.wordAnalysis ? { ...review.wordAnalysis, grammaticalFeatures: [] } : undefined,
              lexicalRecognition: { status: 'withheld', reason: 'The source audit flagged this occurrence; its morphology needs specialist review.' },
            };
          }
        }
        if (!facts || languageId !== 'he' || requestedLanguage !== 'he' || !unitId.startsWith('form:he:')
          || !facts.unit.provenance.ref?.startsWith('goreview-facts:pack-derived@') || facts.unit.frequency) return facts;
        try {
          const index = await ensureHebrewFrequency();
          // Frequency belongs to the exact Biblical Hebrew form key. Never copy a lemma
          // rank or normalize an unpointed surface into a different attested form.
          const exactForm = unitId.slice('form:he:'.length);
          if (facts.unit.label !== exactForm) return facts;
          const frequency = index.forms[exactForm];
          if (!frequency || !Number.isInteger(frequency.rank) || frequency.rank < 1
            || !Number.isInteger(frequency.count) || frequency.count < 1) return facts;
          return { ...facts, unit: { ...facts.unit, frequency: {
            rank: frequency.rank, source: 'Open Scriptures Hebrew Bible — attested Hebrew form frequency',
          } } };
        } catch { return undefined; }
      },
    } as Provider;
    if (opts.deckGate === false) return raw;
    // THE DECK GATE (src/facts/deck-gate.ts): every lemma and form unit's facts pass it before anything is built from them. It reads the dictionary through the
    // facts' own runtime: the same files, read once (no second request for a shard the facts already hold), and a read that fails counts as a failed source like
    // any other, so the facts are asked again later; meanwhile the gate holds what it could not check.
    const dictionary = runtime;
    // the pack's forms index, where its dictionary has one (a language without one answers nothing): which words a written form is listed under
    const identitiesOf = async (form: string): Promise<Array<{ lemma: string; pos?: string }>> => {
      let index = gateFormsIndexes.get(languageId);
      if (!index) {
        const dictionaryPath = manifest.lexical.dictionary?.baseUrl;
        if (!dictionaryPath) return [];
        const root = dictionaryPath.replace(new RegExp(`/?${languageId}/?$`, 'u'), '');
        index = createFormsSource(languageId as Parameters<typeof createFormsSource>[0], { fetch: opts.fetch, base: `${opts.baseUrl.replace(/\/+$/u, '')}${root ? `/${root.replace(/^\/+|\/+$/gu, '')}` : ''}` });
        gateFormsIndexes.set(languageId, index);
      }
      const rows = await index.lookupForms([form]);
      return (rows.get(form) ?? []).map((hit) => ({ lemma: hit.lemma, ...(hit.pos ? { pos: hit.pos } : {}) }));
    };
    const gated: Provider = {
      prime: raw.prime, clearPrime: raw.clearPrime,
      factsFor: async (unitId, requestedLanguage, varietyId) => {
        const facts = await raw.factsFor(unitId, requestedLanguage, varietyId);
        if (!facts || requestedLanguage !== languageId) return facts;
        // Arabic: its own, stricter gate has already run (src/adapters/arabic/deck.ts marks the reading; the facts provider returns a held unit in this gate's shape). What
        // remains of this gate for Arabic is the known-limits list. Its meaning checks (b) and (e) are not applied: the card's first meaning is the reviewed index lead
        // (Sense Rev / One), which a later "first current sense of the dictionary" must not replace.
        if (languageId === 'ar') {
          const known = deckKnownLimit('ar', unitId);
          return known && facts.status !== 'requires-review' && facts.status !== 'verified' ? held(facts, 'known-limit', known) : facts;
        }
        return applyDeckGate(facts, {
          languageId, varietyId: varietyId ?? manifest.varietyId, gloss: (lemma, pos, forms) => dictionary.gloss(lemma, pos, forms),
          factsOf: (id) => gated.factsFor(id, requestedLanguage, varietyId), known: (id) => deckKnownLimit(languageId, id), lead: (id) => deckLeadSenses(languageId, id, varietyId), formIdentities: identitiesOf, ...(deckNoFormCards(languageId) ? { noFormCards: deckNoFormCards(languageId) } : {}),
        });
      },
    } as Provider;
    return gated;
  };
  // the form table of a card's word. Its dictionary reads go through a runtime of their own: a language with no full records answers
  // 404, which is the normal state there and must not count as a failed source of the facts above.
  const tableRuntimes = new Map<string, ReturnType<typeof createPackRuntime>>();
  const wordKeys = (languageId: string, text: string): string[] => builtInAdapter(languageId)?.tokenize(text).filter((t) => t.isWord).map((t) => t.normalized) ?? [];
  const paradigm = async (request: ItemParadigmRequest): Promise<ItemParadigm | undefined> => {
    const { languageId, lemma, pos, surface, features } = request;
    const manifest = packFor(languageId);
    if (!manifest || manifest.status !== 'installable' || !lemma || !pos) return undefined;
    const adapter = builtInAdapter(languageId) ?? await loadBuiltInAdapter(languageId);
    if (!adapter) return undefined;
    const verbal = VERBAL.has(pos);
    let more = false;
    let incomplete = false;
    if (languageId === 'he') {
      try { await ensureHebrewKeys([...wordKeys('he', lemma), ...wordKeys('he', surface)]); } catch { incomplete = true; }
      if (verbal && request.whole) { try { await ensureHebrewKeys(HEBREW_VERB_LETTERS); } catch { incomplete = true; } }
      else more = verbal;
    }
    if (languageId === 'el') {
      try { await ensureGreekFor([`lemma:el:${lemma}:${pos}`, `form:el:${surface}`], request.varietyId ?? manifest.varietyId); } catch { incomplete = true; }
    }
    let record: LexicalRecord | undefined;
    try {
      let runtime = tableRuntimes.get(languageId);
      if (!runtime) { runtime = createPackRuntime(manifest, { fetch: opts.fetch, baseUrl: opts.baseUrl }); tableRuntimes.set(languageId, runtime); }
      const entry = await runtime.entry(lemma, pos);
      record = pickRecord(entry?.records as LexicalRecord[] | undefined, pos, undefined, headTest(adapter, lemma));
    } catch { /* no dictionary table: the analyser's cells stand alone, and the table says so */ }
    const hint = { features, surface };
    const built = buildParadigm(adapter, languageId, lemma, pos as PartOfSpeech, record, hint);
    const attested = ATTESTED.has(languageId);
    // a stem names the whole table only when the table is of one stem: a Hebrew verb's files hold its Qal, Nif'al and Hif'il forms together
    const stems = new Set((built?.cells ?? []).map((c) => c.features.Binyan).filter(Boolean));
    const table = built && attested
      ? { ...built, ...(stems.size > 1 ? { template: undefined } : {}), notes: built.notes.filter((n) => !NO_DICTIONARY_TABLE.test(n)).map(nameOnce) }
      : built;
    const fileSources = languageId === 'he' ? installedHebrewIndexes().map((i) => i.source) : languageId === 'el' ? installedGreekIndexes().map((i) => i.source) : [];
    const credited = new Map<string, { label: string; licence?: string }>();
    for (const s of attested ? fileSources : (built?.sources ?? [])) if (s?.label && !credited.has(s.label)) credited.set(s.label, { label: s.label, ...(s.licence ? { licence: s.licence } : {}) });
    const featureNames = Object.fromEntries(manifest.grammar.features.map((f) => [f.key, { label: f.label, values: f.values }]));
    return {
      ...(table ? { paradigm: table } : {}), selected: selectedCellKeys(adapter, built, features, surface), formRoman: formRomanOf(record), more, incomplete,
      origin: attested ? 'attested' : 'merged', sources: [...credited.values()], featureNames,
    };
  };
  const provide = (languageId: string, api: RepositoryApi): FactsProvider | undefined => {
    const manifest = packFor(languageId);
    if (!manifest || manifest.status !== 'installable') return undefined;
    // the analyser is already here (the full build links every one; the review build once the language has been used): as always
    if (builtInAdapter(languageId)) return providerFor(languageId, api, manifest);
    // not yet: the provider exists at once, the language's analyser chunk is fetched the first time it is used (once, kept); a failed
    // fetch rejects with AdapterLoadError, which the exercise readiness and session build report as a retryable problem, and the next call tries again
    let built: Provider | undefined;
    let pending: Promise<Provider | undefined> | undefined;
    const ready = (): Promise<Provider | undefined> => {
      if (!pending) {
        pending = loadBuiltInAdapter(languageId).then((adapter) => (adapter ? (built = providerFor(languageId, api, manifest)) : undefined));
        pending.catch(() => { pending = undefined; });
      }
      return pending;
    };
    return {
      prime: async (unitIds: string[], varietyId?: string) => { await (await ready())?.prime(unitIds, varietyId); },
      clearPrime: () => built?.clearPrime(),
      factsFor: async (unitId, requestedLanguage, varietyId) => (await ready())?.factsFor(unitId, requestedLanguage, varietyId),
    } as Provider;
  };
  return Object.assign(provide, { paradigm });
}
