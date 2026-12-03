/**
 * Content script. Injected by the background worker after a user gesture (action popup, context menu, keyboard
 * command), so `activeTab` is what grants access; or, with GoLearn Active switched on (and the optional host permission
 * granted by the learner), registered to run when a page loads. Without Active it reads nothing until the learner makes
 * a lookup happen; with Active it reads the visible text of the page to underline the words the learner has met
 * (content/active.ts). Everything the page can see of it is one fixed-position shadow-DOM host while a card is open;
 * underlines are CSS custom highlights, never elements.
 *
 * It is the UNPRIVILEGED side: no token, no learner id, no storage, no network call. Everything that needs the
 * Repository, the dictionary or a stored setting is a message to the background worker (services.ts).
 */
import { bootStart } from '../boot';
import { createAnalyserLoader } from '../analysers/urlLoader';
import { createLexiconPreparer } from '../lexicon/prepare';
import { createAdapters } from '../adapters';
import { resolveLanguage } from '../language/resolve';
import { createMemoryMetricsStore } from '../metrics';
import { lemmaLookupKeys } from '../../../repository-contract/src/lemma-display';
import { PARSER_LANGUAGES, getAnalyser, hasAnalyser, parseSelection } from '../parser';
import { MSG, getContentChrome, type ContentChromeApi, type LookupMessage } from '../platform';
import { createCardUI, type CardUI } from '../popup/card';
import type { ActivateMessage } from '../protocol';
import { PENDING_IDENTITY, buildEncounterEvent, createMemoryEncounterStore, type Identity } from '../store';
import { createReadingSession } from '../reading/session';
import type { ReadingRequest } from '../reading/protocol';
import { ActiveMode } from './active';
import { LookupController } from './controller';
import { createBridge } from './services';
import { createKeepWarm } from './warm';
import { createGoListenPronouncer } from './voice';
import { createBrowserTranslationProvider, createTranslationEngine } from '../translation/provider';
import { createLocalTranslationProvider } from '../translation/localProvider';
import { migjeniTitleReferenceProvider } from '../translation/referenceProvider';

declare const __GOLEARN_HARNESS__: boolean | undefined;
const GLOBAL_KEY = '__goLearnExtension';

/** The sentence cutter of a loaded language (its own analyser's); a language that is not loaded is cut by the adapter's default. */
const segmenterOf = (languageId: string): ((t: string) => Array<{ start: number; end: number; text: string }>) | undefined => {
  const a = getAnalyser(languageId);
  return a ? (t) => a.segmentSentences(t) : undefined;
};

interface InstalledMarker {
  controller: LookupController; active: ActiveMode; warm?: { dispose(): void };
  /** false once the extension that installed it was reloaded or updated: its messages to the background then go nowhere */
  alive?: () => boolean;
  /** harness build only: the card, so a loopback harness page can read it */ card?: CardUI;
}

/** Whether the extension context a content script runs in still exists (an orphaned script's `runtime.id` is gone, or reading it throws). */
const contextAlive = (chromeApi: ContentChromeApi): boolean => { try { return !!chromeApi.runtime.id; } catch { return false; } };

export async function install(chromeApi: ContentChromeApi | undefined = getContentChrome(), doc: Document = document): Promise<LookupController | undefined> {
  const w = globalThis as unknown as Record<string, InstalledMarker | undefined>;
  const existing = w[GLOBAL_KEY];
  if (existing && (!existing.alive || existing.alive())) return existing.controller; // injected twice (a second gesture, or a gesture on a page Active already runs on): reuse, do not stack listeners
  if (existing) {
    // the GoLearn that installed it was reloaded or updated (2026-11-08: "nothing happens" — a lookup went to the old, orphaned copy,
    // whose messages reach no background): take it down and install afresh
    try { existing.active.stop(); existing.warm?.dispose(); } catch { /* already gone */ }
    try { existing.controller.dispose(); } catch { /* already gone */ }
    delete w[GLOBAL_KEY];
  }
  const bridge = chromeApi ? createBridge(chromeApi) : undefined;
  // events carry a placeholder identity; the background replaces it with the session's (or a local pseudonym)
  const identity: Identity = { ...PENDING_IDENTITY };

  // pronunciation: GoListen's device provider; whether a non-local browser voice may be used is the learner's setting, asked of the background
  const pronouncer = createGoListenPronouncer({
    speech: (globalThis as unknown as { speechSynthesis?: Parameters<typeof createGoListenPronouncer>[0]['speech'] }).speechSynthesis ?? null,
    speechBridge: async (request) => bridge?.speech?.(request),
    refreshConsent: async (lang) => (await bridge?.pronounceInfo(lang))?.remoteConsent === true,
  });

  const holder: { controller?: LookupController } = {};
  const activeSessionId = `active:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
  const ui = createCardUI({ doc, pronouncer, onDismiss: () => holder.controller?.onCardDismissed() });
  const fallbackEvents = bridge ? undefined : createMemoryEncounterStore();
  const adapters = createAdapters(doc);
  const loadAnalyser = createAnalyserLoader(chromeApi);
  // the word charts come from the worker, which reads them from the Language Store; with no extension context (a harness page) from /dist/lexicon on the page's origin
  const lexicon = createLexiconPreparer(chromeApi, undefined, undefined, undefined, bridge?.lexiconFile ? (path) => bridge.lexiconFile!(path) : undefined);
  const controller = new LookupController({
    doc,
    adapters,
    // each language's own sentence cutter; a language without one (yet) is cut by the adapter's Intl.Segmenter default
    segmenterFor: segmenterOf,
    resolveLanguage,
    glossForms: (lemma, pos, languageId) => {
      const a = getAnalyser(languageId);
      if (!a || languageId === 'sq') return []; // the worker carries Albanian
      // a Korean homonym (눈²) is filed in the dictionary under its numbered headword AND the bare one: the numbered key finds that entry alone, and the bare one is deliberately NOT asked for a numbered lemma (it holds every homonym: lemma-display.ts)
      return [...new Set([...lemmaLookupKeys(languageId, lemma).map((k) => a.normalize(k)), ...(a.lemmaVariants?.(lemma, pos as Parameters<NonNullable<typeof a.lemmaVariants>>[1]) ?? []).map((v) => a.normalize(v))])].slice(0, 8);
    },
    loadAnalyser,
    prepareLexicon: (languageId, text) => lexicon.prepare(languageId, text),
    hasAnalyser,
    analyserOf: getAnalyser,
    parse: parseSelection,
    ui,
    store: bridge?.events ?? fallbackEvents!,
    metrics: bridge?.metrics ?? createMemoryMetricsStore(),
    services: bridge,
    translationEngine: createTranslationEngine({ providers: [
      migjeniTitleReferenceProvider,
      ...(bridge?.translateSentence ? [createLocalTranslationProvider((request) => bridge.translateSentence!(request))] : []),
      createBrowserTranslationProvider(),
    ] }),
    analysers: [...PARSER_LANGUAGES],
    identity,
    version: chromeApi?.runtime.getManifest?.().version ?? '0.0.0',
    sessionId: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    moduleLoadMs: performance.now() - bootStart,
  });
  holder.controller = controller;
  // GoLearn Active: reads the page only when the background says the switch is on (below, or on `activate`)
  // its learner-model question goes through the scan's own message (device rows only, honoured only while the switch is on), not the card's
  const active = new ActiveMode({
    doc, controller, adapters, ui, adapterOf: getAnalyser, loadAnalyser, prepareLexicon: (languageId, text) => lexicon.prepare(languageId, text),
    profile: bridge?.activeProfile ? (unitIds, languageId) => bridge.activeProfile!({ unitIds, languageId }) : undefined,
    confirmForms: bridge?.confirmForms ? (forms, languageId) => bridge.confirmForms!({ forms, languageId }) : undefined,
    recordEncounter: bridge?.events.append,
    buildEncounter: (ids, languageId, readerId) => buildEncounterEvent({
      languageId, itemIds: ids, readerId, identity, version: chromeApi?.runtime.getManifest?.().version ?? '0.0.0',
      sessionId: activeSessionId, now: new Date(),
    }),
  });
  // keep the worker warm while this page is read (content/warm.ts); with no extension context there is nothing to keep
  const warm = bridge?.keepWarm ? createKeepWarm({ doc, ping: bridge.keepWarm, activeOn: () => active.isOn, alive: chromeApi ? () => contextAlive(chromeApi) : undefined }) : undefined;
  controller.onRecorded((e) => { if (e.kind === 'SelectionLookedUp') warm?.noteLookup(); });

  // Reading Analysis: nothing is read until the popup starts a run in this tab (src/reading/session.ts)
  const reading = bridge?.readingKnowledge ? createReadingSession({
    doc, adapters, languages: PARSER_LANGUAGES, adapterOf: getAnalyser, loadAnalyser, prepareLexicon: (languageId, text) => lexicon.prepare(languageId, text),
    defaultLanguage: async () => (await bridge.status())?.languageId,
    ...(bridge.confirmForms ? { confirmForms: (forms: string[], languageId: string) => bridge.confirmForms!({ forms, languageId }) } : {}),
    knowledge: (req) => bridge.readingKnowledge!(req),
  }) : undefined;
  doc.defaultView?.addEventListener('pagehide', () => reading?.dispose());

  // the harness build (loopback pages, never shipped) also exposes the card, so a harness page can read what the card says
  w[GLOBAL_KEY] = { controller, active, ...(warm ? { warm } : {}), ...(chromeApi ? { alive: () => contextAlive(chromeApi) } : {}), ...(typeof __GOLEARN_HARNESS__ !== 'undefined' && __GOLEARN_HARNESS__ ? { card: ui } : {}) };

  chromeApi?.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // only this extension's own background may drive the content script
    if (sender?.id !== undefined && chromeApi.runtime.id !== undefined && sender.id !== chromeApi.runtime.id) return;
    const m = message as { type?: string } | undefined;
    switch (m?.type) {
      case MSG.enable: controller.enable(); sendResponse({ ok: true, enabled: true }); return;
      case MSG.disable: controller.disable(); sendResponse({ ok: true, enabled: false }); return;
      case MSG.ping: { const s = active.state; sendResponse({ ok: true, enabled: controller.isEnabled, active: s.on, ...(s.on ? { activeState: s } : {}) }); return; }
      case MSG.lookup: {
        const req = m as LookupMessage;
        void controller.lookup({ trigger: req.trigger, selectionText: req.selectionText, focus: req.focus }).then(
          (o) => sendResponse({ ok: true, status: o.status }),
          () => sendResponse({ ok: false }),
        );
        return true; // async response
      }
      case MSG.activate: {
        const speak = (m as ActivateMessage).speak !== false;
        active.setSpeak(speak);
        void active.start({ speak }).then((s) => sendResponse({ ok: true, ...s }), () => sendResponse({ ok: false }));
        warm?.refresh(); // Active is on from the first line of start(): the page keeps the worker warm and pings at once
        return true;
      }
      case MSG.deactivate: active.stop(); warm?.refresh(); sendResponse({ ok: true }); return;
      case MSG.readingAnalysis: {
        const req = m as ReadingRequest;
        if (!reading || (req.op !== 'start' && req.op !== 'status' && req.op !== 'cancel')) { sendResponse({ ok: false }); return; }
        sendResponse(reading.handle(req)); // a run goes on by itself; the popup asks for its status
        return;
      }
      default: return;
    }
  });

  // registered to run on page load (Active on): ask whether to start; injected on a gesture with Active off: the answer is no
  if (bridge?.active) {
    void bridge.active().then((r) => { if (r?.ok && r.settings.active) { const started = active.start({ speak: r.settings.speakOnClick }); warm?.refresh(); return started; } return undefined; }).catch(() => undefined);
  }
  return controller;
}

if (typeof document !== 'undefined' && typeof (globalThis as { __GOLEARN_NO_AUTOINSTALL?: boolean }).__GOLEARN_NO_AUTOINSTALL === 'undefined') {
  void install().catch(() => { /* never an exception into the page */ });
}
