/**
 * The pack runtime: what an application does with a manifest once it has one.
 *
 *   createPackRuntime   the analyser, dictionary glosses, grammar explanations and honest coverage notes
 *   installPack         proves a pack works on this device (dictionary reachable, shard readable, every validation case
 *                       run through the real analyser) and records the result; refuses a planned or invalid pack
 *   verifyInstalled     reads that record back
 *
 * Nothing here throws on a missing dictionary or a bad network: an absent gloss is `undefined`, a failed install is
 * `{ ok: false, reason, detail }`.
 */
import type { AnalyzedToken, DictionaryEntry, LanguageAdapter, RawToken, Span } from '../../../src/core';
import { createFetchLexiconSource, createFullRecordSource } from '../../../src/dict';
import type { FullRecord, ShardCacheOptions } from '../../../src/dict';
import { leadWithGloss } from '../../../src/core/word-analysis';
import { isCrossReferenceOnly } from '../../../src/core/review-meaning';
import { runCase, type CaseResult } from './analysis';
import { builtInAdapter } from './builtins';
import { validateManifest, type PackManifest } from './manifest';

// ───────────────────────────── analyser ─────────────────────────────

export interface PackAnalyzer {
  /** e.g. 'adapter-sq@9' for a real adapter; 'intl-tokenize@1' for the fallback. */
  id: string;
  kind: 'adapter' | 'tokenize-only';
  tokenize(sentence: string): RawToken[];
  analyze(tokens: RawToken[]): AnalyzedToken[];
  segmentSentences(text: string): Span[];
  /** The real adapter, when there is one (the fallback has none). */
  adapter?: LanguageAdapter;
  /** What this analyser does not do, in a sentence; present on the fallback. */
  limitation?: string;
}

const FALLBACK_ID = 'intl-tokenize@1';

/** Words and sentences by Intl.Segmenter alone: no lemma, no morphology, no gloss. It says so. */
export function intlAnalyzer(languageId: string): PackAnalyzer {
  const seg = (granularity: 'word' | 'sentence'): Intl.Segmenter => {
    try { return new Intl.Segmenter(languageId, { granularity }); } catch { return new Intl.Segmenter(undefined, { granularity }); }
  };
  return {
    id: FALLBACK_ID,
    kind: 'tokenize-only',
    limitation: 'No analyser for this language is installed: words and sentences are split by the browser’s segmenter only, with no lemma, no morphology and no gloss.',
    tokenize: (sentence) =>
      [...seg('word').segment(sentence)].map((s) => ({
        surface: s.segment, start: s.index, end: s.index + s.segment.length, isWord: s.isWordLike === true, normalized: s.segment.normalize('NFC').toLowerCase(),
      })),
    analyze: (tokens) => tokens.map((token) => ({ token, candidates: [], analyzer: FALLBACK_ID })),
    segmentSentences: (text) => [...seg('sentence').segment(text)].map((s) => ({ start: s.index, end: s.index + s.segment.length, text: s.segment })),
  };
}

function adapterAnalyzer(adapter: LanguageAdapter): PackAnalyzer {
  return {
    id: `adapter-${adapter.lang}@${adapter.version}`,
    kind: 'adapter',
    adapter,
    tokenize: (s) => adapter.tokenize(s),
    analyze: (t) => adapter.analyze(t),
    segmentSentences: (t) => adapter.segmentSentences(t),
  };
}

// The analysers a runtime uses without being handed one come from ./builtins (the extension builds swap that module for a lean one).
export { builtInAdapter };

// ───────────────────────────── helpers ─────────────────────────────

export const joinUrl = (base: string, rel: string): string => `${base.replace(/\/+$/u, '')}/${rel.replace(/^\/+/u, '')}`;

/** The directory that holds `<lang>/manifest.json`, from the manifest's own relative path ('dict/sq/' → 'dict'). */
function dictionaryRoot(m: PackManifest): string | undefined {
  const rel = m.lexical.dictionary?.baseUrl.replace(/\/+$/u, '');
  if (!rel || !rel.endsWith(m.languageId)) return undefined;
  return rel.slice(0, rel.length - m.languageId.length).replace(/\/+$/u, '');
}

// ───────────────────────────── runtime ─────────────────────────────

export interface PackRuntimeDeps {
  fetch: typeof fetch;
  /** Where `dict/` lives: the application's asset base ('/', 'https://example.org/app/'). */
  baseUrl: string;
  /** Shard cache options of the dictionary reader (how many parsed shards to keep …). */
  cache?: ShardCacheOptions;
  /** The analyser for a language this build does not bundle (a planned pack becoming installable). */
  adapter?: LanguageAdapter;
}

export interface GlossSense { gloss: string; pos: string; tags?: string[] }
/** The dictionary form that was looked up is an inflected form of this headword (one hop); `labels` are the dictionary's own labels for the relation, verbatim ('form-of', 'first-person' ...). */
export interface FormOfVia { form: string; lemma: string; labels: string[] }
export interface GlossResult {
  senses: GlossSense[];
  /** Must be shown wherever a gloss is shown. */
  attribution: string;
  frequencyRank?: number;
  /** Present when the senses are the headword's, reached through an inflected-form entry ("form of X"). */
  via?: FormOfVia;
}
export interface EntryResult {
  /** The full lexical records of the word (forms table, etymology, IPA, audio, related words ...), the preferred part of speech first. */
  records: FullRecord[];
  /** Must be shown wherever the records are shown. */
  attribution: string;
  /** Present when the records are the headword's, reached through an inflected-form entry. */
  via?: FormOfVia;
}

export interface PackRuntime {
  readonly manifest: PackManifest;
  analyzer(): PackAnalyzer;
  /** Dictionary senses of a lemma; `pos` is a preference (matching senses first), not a filter. Never throws. */
  gloss(lemma: string, pos?: string, forms?: readonly string[]): Promise<GlossResult | undefined>;
  /** The full lexical records of a lemma (Level 2: forms table, etymology, IPA, audio, related words); `pos` is a preference, not a filter. Never throws. */
  entry(lemma: string, pos?: string, forms?: readonly string[]): Promise<EntryResult | undefined>;
  explainFeature(key: string, value: string): string | undefined;
  explainConstruction(id: string): string | undefined;
  coverageNotes(): string[];
}

const MAX_SENSES = 12;

/** The vocalized headword of a full record: the form the source tags canonical. */
const canonicalOf = (r: FullRecord): string | undefined => r.f?.find((f) => f.t.includes('canonical'))?.f;

export function createPackRuntime(manifest: PackManifest, deps: PackRuntimeDeps): PackRuntime {
  let analyzerCache: PackAnalyzer | undefined;
  const analyzer = (): PackAnalyzer => {
    if (!analyzerCache) {
      const adapter = deps.adapter ?? builtInAdapter(manifest.languageId);
      analyzerCache = adapter ? adapterAnalyzer(adapter) : intlAnalyzer(manifest.languageId);
    }
    return analyzerCache;
  };

  type LangCode = Parameters<typeof createFetchLexiconSource>[0];
  const dictBase = (): string | undefined => {
    const root = dictionaryRoot(manifest);
    if (root === undefined) return undefined;
    return root ? joinUrl(deps.baseUrl, root) : deps.baseUrl.replace(/\/+$/u, '');
  };
  let lexicon: ReturnType<typeof createFetchLexiconSource> | undefined;
  const source = (): ReturnType<typeof createFetchLexiconSource> | undefined => {
    if (lexicon) return lexicon;
    const baseUrl = dictBase();
    if (baseUrl === undefined) return undefined;
    lexicon = createFetchLexiconSource(manifest.languageId as LangCode, { baseUrl, fetch: deps.fetch, ...(deps.cache ? { cache: deps.cache } : {}) });
    return lexicon;
  };
  let fullRecords: ReturnType<typeof createFullRecordSource> | undefined;
  const fullSource = (): ReturnType<typeof createFullRecordSource> | undefined => {
    if (fullRecords) return fullRecords;
    const baseUrl = dictBase();
    if (baseUrl === undefined) return undefined;
    fullRecords = createFullRecordSource(manifest.languageId as LangCode, { baseUrl, fetch: deps.fetch, ...(deps.cache ? { cache: deps.cache } : {}) });
    return fullRecords;
  };

  /** The dictionary forms to ask for: the given ones (an analyser worked them out elsewhere), else the lemma and its variants. */
  const formsFor = (lemma: string, given: readonly string[] | undefined): string[] => {
    const adapter = analyzer().adapter;
    const norm = (x: string): string => (adapter ? adapter.normalize(x) : x.normalize('NFC').toLowerCase());
    return given?.length ? [...new Set(given.map(norm))] : [...new Set([norm(lemma), ...(adapter?.lemmaVariants?.(lemma) ?? []).map(norm)])];
  };

  /** An entry with senses of its own (an inflected form that is also a word keeps them); a form-only entry has none. */
  const hasOwnSenses = (e: DictionaryEntry): boolean => !!(e.senses?.length || e.glosses.length);
  /**
   * The dictionary (Wiktionary) has no auxiliary and no subordinating-conjunction heading, files most determiners as pronouns, and gives a contraction
   * (al, du, im) no part of speech at all. A reading of one of those classes belongs to the dictionary's entry of the class it files such words under:
   * that entry leads, before an unrelated word that is written the same (German wollen "to want" before wollen "woolen"; Spanish si "if" before
   * SI "Sinaloa"). 0 = the reading's own part of speech, 1 = the class the dictionary files it under, 2 = another word class.
   */
  const NEAR_POS: Readonly<Record<string, readonly (string | undefined)[]>> = {
    // an auxiliary is filed as a verb, or (Thai คง "probably", เคย "ever") as an adverb
    AUX: ['VERB', 'ADV'], SCONJ: ['CONJ'], CONJ: ['SCONJ'], DET: ['PRON', 'NUM', undefined], PRON: ['DET'], ADP: [undefined],
    // a particle is filed as an adverb (Hebrew אַל "not", German denn). Not as a pronoun or an adposition too: measured, that puts Albanian të
    // "you" before the particle's own line and Hebrew אֶל "to" before אַל "not"
    PART: ['ADV'],
  };
  const posClass = (pos: string | undefined, entryPos: string | undefined): 0 | 1 | 2 => (entryPos === pos ? 0 : pos && NEAR_POS[pos]?.includes(entryPos) ? 1 : 2);
  /** An entry all of whose senses only point at another entry ("alternative form of mang ein"), or describe a root, says nothing of this word itself. */
  const pointsOnly = (e: { senses?: readonly { gloss: string }[]; glosses?: readonly string[] }): boolean => {
    const lines = e.senses?.length ? e.senses.map((s) => s.gloss) : e.glosses ?? [];
    // a root's entry (Hebrew קדם "Forming words relating to ...") has no part of speech either, and describes no word
    return lines.length > 0 && lines.every((g) => isCrossReferenceOnly(g) || /^forming words /i.test(g.trim()));
  };
  /** The order class of an entry for a reading: a filed-under entry (1) that only points elsewhere does not lead a word with a meaning of its own. */
  type Ordered = { pos?: string; senses?: readonly { gloss: string }[]; glosses?: readonly string[] };
  const orderClass = (pos: string | undefined, e: Ordered): 0 | 1 | 2 => { const c = posClass(pos, e.pos); return c === 1 && pointsOnly(e) ? 2 : c; };
  const byPos = <T extends Ordered>(list: T[], pos: string | undefined): T[] => (pos ? [0, 1, 2].flatMap((n) => list.filter((e) => orderClass(pos, e) === n)) : list);

  /** The senses (and best frequency rank) of the first of `keys` whose entries have any. */
  const sensesFrom = (keys: readonly string[], found: Map<string, DictionaryEntry[]>, pos: string | undefined, lemma?: string): { senses: GlossSense[]; rank?: number } => {
    const senses: GlossSense[] = [];
    let rank: number | undefined;
    for (const form of keys) {
      const own = byPos((found.get(form) ?? []).filter(hasOwnSenses), pos);
      // one key may hold several words written alike (Arabic): where the adapter can say which is this lemma, only that word's senses are shown
      const mine = lemma && analyzer().adapter?.headMatches ? own.filter((e) => analyzer().adapter!.headMatches!(lemma, { ...(e.romanization ? { romanization: e.romanization } : {}) }, e.pos) === true) : [];
      for (const e of mine.length ? mine : own) {
        if (e.frequencyRank !== undefined) rank = rank === undefined ? e.frequencyRank : Math.min(rank, e.frequencyRank);
        const list = e.senses?.length ? e.senses : e.glosses.map((gloss) => ({ gloss }));
        for (const s of list) {
          if (!s.gloss || senses.some((x) => x.gloss === s.gloss && x.pos === (e.pos ?? 'X'))) continue;
          const tags = 'tags' in s && Array.isArray(s.tags) && s.tags.length ? [...s.tags] : undefined;
          senses.push({ gloss: s.gloss, pos: e.pos ?? 'X', ...(tags ? { tags } : {}) });
        }
      }
      if (senses.length) break; // the lemma's own headword wins over a variant spelling
    }
    return { senses, ...(rank !== undefined ? { rank } : {}) };
  };

  const MAX_HOP_LEMMAS = 6;
  /** One hop: the headwords that the looked-up forms are inflected forms of (their form-of relations), relations of the preferred part of speech first. */
  const formOfCandidates = (keys: readonly string[], found: Map<string, DictionaryEntry[]>, pos: string | undefined): FormOfVia[] => {
    const out: FormOfVia[] = [];
    for (const form of keys) {
      for (const e of byPos(found.get(form) ?? [], pos)) {
        for (const r of e.formOf ?? []) {
          if (r.lemma && r.lemma !== form && !out.some((c) => c.lemma === r.lemma)) out.push({ form, lemma: r.lemma, labels: [...r.tags] });
        }
      }
    }
    return out.slice(0, MAX_HOP_LEMMAS);
  };

  const featureOf = (key: string) => manifest.grammar.features.find((f) => f.key === key);

  return {
    manifest,
    analyzer,

    async gloss(lemma, pos, given) {
      try {
        const src = source();
        if (!src || !lemma) return undefined;
        // `given`: the dictionary forms a caller that holds the analyser already worked out (the extension worker has no German, Hindi, Thai or Spanish analyser of its own)
        const forms = formsFor(lemma, given);
        const found = await src.lookup(forms);
        let senses: GlossSense[] = [];
        let rank: number | undefined;
        let via: FormOfVia | undefined;
        // The spelling is a word of its own only in ANOTHER word class, and in the reading's class the dictionary lists it as a form of a headword
        // (German alle, determiner: a form of all, beside the adjective alle "finished"; lieber, adverb: a form of gern, beside the noun Lieber):
        // the reading is that headword's, so its meaning is shown, not the other word's.
        // The same holds one step closer: the dictionary has the spelling as a form in the reading's OWN part of speech and as a word only in the class
        // it files such readings under (Spanish los, determiner: a form of el "the", beside the pronoun los): the determiner is the form of el.
        // `within` = how far from the reading's part of speech an entry may stand (0 = the same, 1 = the class it is filed under).
        const followRelation = async (within: 0 | 1): Promise<void> => {
          if (!pos || senses.length) return;
          if (forms.some((k) => (found.get(k) ?? []).some((e) => hasOwnSenses(e) && orderClass(pos, e) <= within))) return;
          const related = new Map(forms.map((k) => [k, (found.get(k) ?? []).filter((e) => !hasOwnSenses(e) && posClass(pos, e.pos) <= within)] as const));
          // The forms come lemma first, then the word as the page spells it. The first of them that the dictionary lists as a form decides, as the
          // first with senses does in sensesFrom: what the dictionary says of the lemma (Hebrew שוב, verb: a form of שָׁב "to return") is not
          // replaced by what the inflected word on the page happens to spell (שָׁבָה "she returned" is also the headword of "to capture").
          const first = forms.find((k) => (related.get(k) ?? []).some((e) => (e.formOf ?? []).some((r) => r.lemma && r.lemma !== k)));
          const candidates = first ? formOfCandidates([first], related, pos) : [];
          // a relation that names this very spelling (Rauchen, noun: the gerund of rauchen) points at the word of the other class that stands
          // under the same key: that word's meaning is the one shown below, and no other headword (Rauch "smoke") takes its place
          if (!candidates.length || forms.some((k) => (related.get(k) ?? []).some((e) => (e.formOf ?? []).some((r) => r.lemma === k)))) return;
          const headwords = await src.lookup(candidates.map((c) => c.lemma));
          for (const c of candidates) {
            const hit = sensesFrom([c.lemma], headwords, pos, c.lemma);
            // the headword may be of another word class (a gerund names its verb): the relation, not the class, makes it this word's
            if (hit.senses.length) { senses = hit.senses; rank = hit.rank; via = c; return; }
          }
        };
        await followRelation(0);
        await followRelation(1);
        if (!senses.length) ({ senses, rank } = sensesFrom(forms, found, pos, lemma));
        if (!senses.length) {
          // the forms hit only inflected-form entries (or nothing): follow the form-of relation one hop to the headword
          const candidates = formOfCandidates(forms, found, pos);
          if (candidates.length) {
            const headwords = await src.lookup(candidates.map((c) => c.lemma));
            for (const c of candidates) {
              const hit = sensesFrom([c.lemma], headwords, pos, c.lemma);
              if (hit.senses.length) { senses = hit.senses; rank = hit.rank; via = c; break; }
            }
          }
        }
        if (!senses.length) return undefined;
        // a language whose reading gloss is a reviewed choice of the leading sense (Arabic) shows it first and the dictionary's order after it
        const adapter = analyzer().adapter;
        if (adapter?.leadWithReadingGloss) {
          try {
            const head = (via ? via.lemma : lemma);
            const cand = adapter.analyze(adapter.tokenize(head).filter((t) => t.isWord).slice(0, 1))[0]?.candidates.find((c) => c.lemma === head && c.gloss && !c.unconfirmed);
            if (cand?.gloss) senses = leadWithGloss(cand.gloss, senses, (g) => ({ gloss: g, pos: pos ?? senses[0]?.pos ?? 'X' }));
          } catch { /* the dictionary's own order stands */ }
        }
        const info = await src.info();
        if (!info) return undefined;
        try { const f = await src.frequency?.(via ? via.lemma : lemma); if (f) rank = f.rank; } catch { /* no frequency: the rank above, if any, stands */ }
        return {
          senses: senses.slice(0, MAX_SENSES), attribution: info.attribution || manifest.lexical.dictionary?.attribution || '',
          ...(rank !== undefined ? { frequencyRank: rank } : {}), ...(via ? { via } : {}),
        };
      } catch {
        return undefined;
      }
    },

    async entry(lemma, pos, given) {
      try {
        const full = fullSource();
        if (!full || !lemma) return undefined;
        const forms = formsFor(lemma, given);
        let records: FullRecord[] = [];
        let via: FormOfVia | undefined;
        for (const k of forms) { records = await full.lookup(k, pos); if (records.length) break; }
        // one key may hold several words written alike (Arabic): where the adapter can say which is this lemma, that word's records come first and alone
        const headMatches = analyzer().adapter?.headMatches;
        if (headMatches && records.length > 1) {
          const mine = records.filter((r) => headMatches(lemma, { ...(canonicalOf(r) ? { vocalized: canonicalOf(r)! } : {}) }, r.p) === true);
          if (mine.length) records = mine;
        }
        if (!records.length) {
          // an inflected form has no record of its own: follow the Level-1 form-of relation one hop and read the headword's record
          const src = source();
          if (src) {
            for (const c of formOfCandidates(forms, await src.lookup(forms), pos)) {
              records = await full.lookup(c.lemma, pos);
              if (records.length) { via = c; break; }
            }
          }
        }
        if (!records.length) return undefined;
        const info = await full.info();
        if (!info) return undefined;
        return { records, attribution: info.source.attribution || manifest.lexical.dictionary?.attribution || '', ...(via ? { via } : {}) };
      } catch {
        return undefined;
      }
    },

    explainFeature(key, value) {
      const f = featureOf(key);
      if (!f) return undefined;
      const names = String(value).split(',').map((v) => v.trim()).filter(Boolean).map((v) => f.values[v]).filter((n): n is string => !!n);
      const named = names.length ? `${f.label}: ${names.join(' or ')}. ` : `${f.label}. `;
      return `${named}${f.explain}`;
    },

    explainConstruction(id) {
      const c = manifest.grammar.constructions.find((x) => x.id === id);
      return c ? `${c.label}. ${c.explain}` : undefined;
    },

    coverageNotes() {
      const notes: string[] = [];
      if (manifest.status === 'planned') notes.push('This pack is planned and cannot be installed yet.');
      const a = analyzer();
      if (a.kind === 'tokenize-only') notes.push(a.limitation ?? 'Words and sentences are split only.');
      else if (a.adapter) {
        const s = a.adapter.support;
        notes.push(`Analyser ${a.id}: lemmatization ${s.lemmatization}, morphology ${s.morphology}, phrases ${s.phraseDetection}.`);
        notes.push(...s.limitations);
      }
      notes.push(`Review status: ${manifest.rights.reviewStatus}${manifest.rights.reviewStatus === 'reviewed' ? '' : '; no native speaker has checked this pack'}.`);
      const d = manifest.lexical.dictionary;
      notes.push(d ? `Dictionary ${d.id}: ${d.entries.toLocaleString('en')} entries, ${d.licence}. Required attribution: ${d.attribution}` : 'No dictionary is declared for this pack: there are no dictionary glosses.');
      notes.push(manifest.pronunciation.recordings === 'none' ? 'There are no recordings; pronunciation help is written notes only, and any spoken voice is remote and needs your consent and key.' : 'Some recordings are included.');
      for (const v of manifest.varieties.filter((x) => !x.analysed)) notes.push(`${v.label}: not analysed as a variety of its own${v.note ? `. ${v.note}` : '.'}`);
      return notes;
    },
  };
}

// ───────────────────────────── install ─────────────────────────────

export interface PackStorage {
  get(key: string): unknown | Promise<unknown>;
  set(key: string, value: unknown): void | Promise<void>;
}

export interface InstallProgress { step: 'check' | 'dictionary-manifest' | 'sample-shard' | 'validation' | 'record'; index: number; total: number; message: string }

export interface InstallDeps {
  fetch: typeof fetch;
  baseUrl: string;
  storage: PackStorage;
  onProgress?: (p: InstallProgress) => void;
  adapter?: LanguageAdapter;
  /** Clock for tests. */
  now?: () => string;
}

export interface InstallVerified {
  dictionaryManifest: boolean;
  sampleShard: boolean;
  validation: CaseResult[];
  /** 'none-declared' when the pack declares no dictionary (an experimental Norwegian pack): the two dictionary checks above are false because there was nothing to check, not because one failed. Absent otherwise. */
  dictionary?: 'none-declared';
}

export type InstallFailure =
  | 'planned' | 'invalid-manifest' | 'no-analyser' | 'dictionary-unreachable' | 'dictionary-invalid' | 'dictionary-mismatch' | 'shard-unreachable' | 'storage-failed';

export type InstallResult =
  | { ok: true; verified: InstallVerified; installedAt: string; validationFailures: number }
  | { ok: false; reason: InstallFailure; detail: string };

export interface InstalledRecord { version: string; installedAt: string; verified: InstallVerified }

export const installedKey = (packId: string): string => `pack:installed:${packId}`;

async function fetchText(doFetch: typeof fetch, url: string): Promise<{ ok: true; text: string } | { ok: false; detail: string }> {
  try {
    const res = await doFetch(url);
    if (!res.ok) return { ok: false, detail: `${url} answered HTTP ${res.status}` };
    return { ok: true, text: await res.text() };
  } catch (e) {
    return { ok: false, detail: `${url} could not be fetched: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function installPack(manifest: PackManifest, deps: InstallDeps): Promise<InstallResult> {
  const total = 4;
  const say = (step: InstallProgress['step'], index: number, message: string): void => { try { deps.onProgress?.({ step, index, total, message }); } catch { /* a progress listener never stops an install */ } };

  say('check', 0, 'Checking the pack description');
  if (manifest.status !== 'installable') return { ok: false, reason: 'planned', detail: `${manifest.packId} is planned, not installable: ${manifest.rights.provenance[0] ?? 'nothing is built yet'}` };
  const issues = validateManifest(manifest);
  if (issues.length) return { ok: false, reason: 'invalid-manifest', detail: issues.map((i) => `${i.path}: ${i.message}`).join('; ') };
  const adapter = deps.adapter ?? builtInAdapter(manifest.languageId);
  if (!adapter) return { ok: false, reason: 'no-analyser', detail: `no analyser for ${manifest.languageId} is available to this build` };
  const dict = manifest.lexical.dictionary;
  let hasDictionary = false;
  if (dict) {
    const root = dictionaryRoot(manifest);
    if (root === undefined) return { ok: false, reason: 'invalid-manifest', detail: 'lexical.dictionary.baseUrl does not end with the language code' };
    const dictBase = joinUrl(deps.baseUrl, `${root ? `${root}/` : ''}${manifest.languageId}`);

    // 1. the dictionary's own manifest
    say('dictionary-manifest', 1, 'Reading the dictionary description');
    const mres = await fetchText(deps.fetch, `${dictBase}/manifest.json`);
    if (!mres.ok) return { ok: false, reason: 'dictionary-unreachable', detail: mres.detail };
    let dm: Record<string, unknown>;
    try { dm = JSON.parse(mres.text) as Record<string, unknown>; } catch { return { ok: false, reason: 'dictionary-invalid', detail: 'the dictionary manifest is not JSON' }; }
    if (!dm || typeof dm !== 'object') return { ok: false, reason: 'dictionary-invalid', detail: 'the dictionary manifest is not an object' };
    if (dm.lang !== manifest.languageId) return { ok: false, reason: 'dictionary-mismatch', detail: `the dictionary is for ${String(dm.lang)}, not ${manifest.languageId}` };
    if (typeof dm.entries !== 'number' || !(dm.entries > 0)) return { ok: false, reason: 'dictionary-invalid', detail: 'the dictionary manifest states no entries' };
    if (dm.entries !== dict.entries || dm.id !== dict.id) return { ok: false, reason: 'dictionary-mismatch', detail: `the pack expects ${dict.id} with ${dict.entries} entries; the device has ${String(dm.id)} with ${dm.entries}` };

    // 2. one shard, to prove the files are reachable and readable
    say('sample-shard', 2, 'Fetching one dictionary shard');
    const shardFiles = Array.isArray(dm.shardFiles) ? (dm.shardFiles as unknown[]).filter((f): f is string => typeof f === 'string') : [];
    const shardName = shardFiles[0] ?? 's-00.json';
    const sres = await fetchText(deps.fetch, `${dictBase}/${shardName}`);
    if (!sres.ok) return { ok: false, reason: 'shard-unreachable', detail: sres.detail };
    try { JSON.parse(sres.text); } catch { return { ok: false, reason: 'shard-unreachable', detail: `${shardName} is not readable JSON` }; }
    hasDictionary = true;
  } else {
    // A pack with no declared dictionary (experimental Norwegian): there is nothing to fetch, and the record says so rather than claiming a check.
    say('dictionary-manifest', 1, 'This pack declares no dictionary: nothing to read');
    say('sample-shard', 2, 'This pack declares no dictionary: no shard to fetch');
  }

  // 3. every validation case through the real analyser; a failing case is reported, never hidden
  say('validation', 3, `Running ${manifest.validation.length} validation cases`);
  const validation = manifest.validation.map((c) => runCase(adapter, c));
  const verified: InstallVerified = { dictionaryManifest: hasDictionary, sampleShard: hasDictionary, validation, ...(hasDictionary ? {} : { dictionary: 'none-declared' as const }) };

  // 4. the record
  say('record', 4, 'Recording the installation');
  const installedAt = (deps.now ?? (() => new Date().toISOString()))();
  const record: InstalledRecord = { version: manifest.version, installedAt, verified };
  try { await deps.storage.set(installedKey(manifest.packId), record); } catch (e) {
    return { ok: false, reason: 'storage-failed', detail: e instanceof Error ? e.message : String(e) };
  }
  return { ok: true, verified, installedAt, validationFailures: validation.filter((v) => !v.pass).length };
}

export type VerifyResult =
  | { installed: false; detail: string }
  | { installed: true; current: boolean; record: InstalledRecord; validationFailures: number };

/** Reads the installation record back: whether it exists, and whether it is for this version of the pack. */
export async function verifyInstalled(manifest: PackManifest, storage: Pick<PackStorage, 'get'>): Promise<VerifyResult> {
  let raw: unknown;
  try { raw = await storage.get(installedKey(manifest.packId)); } catch (e) { return { installed: false, detail: `storage could not be read: ${e instanceof Error ? e.message : String(e)}` }; }
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = undefined; } }
  if (!raw || typeof raw !== 'object') return { installed: false, detail: 'no installation record' };
  const r = raw as Partial<InstalledRecord>;
  if (typeof r.version !== 'string' || typeof r.installedAt !== 'string' || !r.verified || !Array.isArray(r.verified.validation)) return { installed: false, detail: 'the installation record is malformed' };
  const record = r as InstalledRecord;
  return { installed: true, current: record.version === manifest.version, record, validationFailures: record.verified.validation.filter((v) => !v.pass).length };
}
