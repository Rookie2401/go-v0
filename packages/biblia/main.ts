/**
 * Entry point: the real environment (fetch, the document, the extension's Repository when this page is an extension page, the GoReview app's account
 * when this page is bundled in the iPhone app, the Repository service named in config.json when this is the standalone web edition) for `createBibliaApp`.
 */
import { createBibliaApp } from './src/app';
import { editionOf, namespacedStorage } from './src/edition';
import { fetchJsonWith } from './src/data';
import { accountRecorder, extensionSend, makeRecorder, noRecorder, type AccountRecorder, type Recorder } from './src/repo';
import { createAccountService, type AccountService } from './src/account';
import { createEventQueue } from './src/queue';
import { createSyncStatus } from './src/syncStatus';
import { createMobileRuntime } from '../goreview/app/mobile';
import { loadConfig } from '../goreview/app/config';
import { createRepositoryApi } from '../repository-service/src/api';
import { withRequestTimeout } from '../repository-service/src/requestTimeout';
import { createBibliaPronouncer, type BibliaSpeechAccount } from './src/audio';
import type { SpeechLike } from '../golisten/src/ports';

/** Inside the GoReview iPhone app (a native Capacitor platform): the app's Repository address (its config.json, one folder up) and its signed-in session, from Keychain. */
async function inApp(): Promise<{ api: ReturnType<typeof createRepositoryApi>; learnerId: string; deviceId: string; speechAccount: () => Promise<BibliaSpeechAccount & { learnerId: string } | undefined> } | undefined> {
  const mobile = createMobileRuntime(window);
  if (!mobile.native) return undefined;
  try {
    const config = await loadConfig((input, init) => globalThis.fetch(new URL(String(input), new URL('../', location.href)).href, init));
    const serviceUrl = config.serviceUrl;
    if (!serviceUrl) return undefined;
    const session = await mobile.getSession(serviceUrl);
    if (!session) return undefined;
    return { api: createRepositoryApi({ baseUrl: serviceUrl, fetch: globalThis.fetch.bind(globalThis), token: session.token }), learnerId: session.learnerId, deviceId: `iphone:${mobile.platform}`,
      speechAccount: async () => { const latest = await mobile.getSession(serviceUrl); return latest ? { serviceUrl, token: latest.token, learnerId: latest.learnerId } : undefined; } };
  } catch { return undefined; }
}

/** The standalone web edition: the build injects <meta name="biblia-edition" content="standalone">; then the page connects to the service in config.json. */
const isStandalone = (): boolean => document.querySelector('meta[name="biblia-edition"]')?.getAttribute('content') === 'standalone';

/** Which edition this build is (vite.config.ts defines it: "hi" for BIBLIA_EDITION=hi, else "original"). */
declare const __BIBLIA_EDITION__: string;
const edition = editionOf(typeof __BIBLIA_EDITION__ === 'string' ? __BIBLIA_EDITION__ : undefined);
/**
 * Whether this build reads Latin (vite.config.ts defines it: true for the Augustine edition, false for Biblia and the translation editions).
 * A constant of the build, so the bundler leaves the Latin analyser and its word list out of every build where it is false.
 */
declare const __BIBLIA_LATIN__: boolean;
/** The reader's name where a message names it: Biblia, or an author edition's own name. */
const appName = edition.wording?.app ?? 'Biblia';

// Biblia: localStorage itself, as always. The Hindi edition: the same storage under its own prefix, so it never touches Biblia's sign-in, queue or settings.
const storage = ((): Storage | undefined => { try { const s = window.localStorage; s.getItem('biblia:probe'); return namespacedStorage(s, edition.storageNamespace); } catch { return undefined; } })();

/** The account (sign-in state, the screen) and its recorder, over the Repository service config.json names. Without an address the page stays a reader and says so. */
/** Until 2026-10-28 a learner could keep another address in place of config.json's under this key (the "Service address" field, 2026-10-25); the field is gone and a kept value is dropped. */
const SERVICE_OVERRIDE_KEY = 'biblia:serviceUrl';

async function standalone(): Promise<{ recorder: AccountRecorder; account: AccountService } | { recorder: Recorder; account?: undefined }> {
  const config = await loadConfig((input, init) => globalThis.fetch(input, init));
  if (!config.serviceUrl) return { recorder: noRecorder(`This copy of ${appName} names no Repository service in its config.json, so it is a reader only and nothing is kept.`) };
  const serviceUrl = config.serviceUrl.replace(/\/+$/, '');
  try { storage?.removeItem(SERVICE_OVERRIDE_KEY); } catch { /* no storage: nothing was kept */ }
  const account = createAccountService({ serviceUrl, ...(storage ? { storage } : {}), fetch: (input, init) => globalThis.fetch(input, init) });
  const recorder = accountRecorder({
    session: () => { const s = account.session(); const api = account.api(); return s && api ? { api, learnerId: s.learnerId, deviceId: s.deviceId } : undefined; },
    queue: createEventQueue(storage),
    ...(storage ? { storage } : {}),
    win: window,
    subscribeSession: (listener) => account.subscribe(listener),
    onAppended: (events) => account.emitAppended(events),
    onAuthExpired: () => account.expire(),
    // an author edition's own name in what the learner is told; Biblia and the translation editions keep "Biblia"
    ...(edition.wording ? { appName } : {}),
  });
  return { recorder, account };
}

const started = (async () => {
  // an author edition in Latin: its analyser, a chunk of that build alone, is installed before the app reads anything; the analyser's full
  // word list (3 MB) is NOT waited for: it loads while the library and the text are already shown, and taps wait for it (app.ts analyserReady)
  let analyserReady: Promise<string | undefined> | undefined;
  if (__BIBLIA_LATIN__) analyserReady = (await import('./src/latin')).installLatin();
  const mobile = createMobileRuntime(window);
  const app = await inApp();
  // The standalone marker wins wherever the GoReview app's session is not present: the hosted web edition, and (2026-10-24) Biblia's own
  // native shell (packages/biblia-ios), which bundles the standalone edition and signs in on its own.
  const own = !app && !extensionSend() && isStandalone() ? await standalone() : undefined;
  const speechAccount = app?.speechAccount ?? (own?.account ? async () => {
    const session = own.account!.session();
    return session ? { serviceUrl: own.account!.serviceUrl, token: session.token, learnerId: session.learnerId } : undefined;
  } : undefined);
  const recorder = own ? own.recorder : app ? makeRecorder(undefined, app, appName) : mobile.native
    ? { ...makeRecorder(undefined, undefined, appName), reason: `Sign in to GoReview (the app this page belongs to) to record what you read; until then ${appName} is a reader only.` }
    : makeRecorder(undefined, undefined, appName);
  // Sync feedback lives with the standalone account.
  const syncStatus = own?.account ? createSyncStatus({ doc: document, account: own.account, recorder: own.recorder, ...(edition.wording ? { appName } : {}) }) : undefined;
  const running = await createBibliaApp({
    win: window, doc: document,
    edition,
    ...(analyserReady ? { analyserReady } : {}),
    source: fetchJsonWith((input, init) => globalThis.fetch(input, init), './'),
    recorder,
    ...(speechAccount ? { createPronouncer: (consent: () => boolean, consentOwner: () => string | undefined) => createBibliaPronouncer({
      speech: (window as unknown as { speechSynthesis?: SpeechLike }).speechSynthesis ?? null,
      account: speechAccount,
      consent,
      consentOwner,
      fetch: withRequestTimeout(globalThis.fetch.bind(globalThis), 30_000),
    }) } : {}),
    ...(own?.account ? { account: own.account } : {}),
    ...(syncStatus ? { syncStatus: syncStatus.element } : {}),
    // the way back to GoReview exists only when this page is bundled INSIDE the GoReview app (not in Biblia's own shell, which has the marker)
    ...(mobile.native && !isStandalone() ? { backUrl: '../index.html#/review' } : {}),
    ...(storage ? { storage } : {}),
    now: () => new Date(),
  });
  if (syncStatus) {
    const destroy = running.destroy.bind(running);
    running.destroy = () => { syncStatus.destroy(); destroy(); };
  }
  // The standalone Biblia bundled in a native shell receives Capacitor resume as a browser-style event.
  // The recorder owns the listener; tie the native bridge subscription to the app lifetime as well.
  if (own?.account && mobile.native) {
    const removeLifecycle = mobile.installLifecycle?.(window);
    if (removeLifecycle) {
      const destroy = running.destroy.bind(running);
      running.destroy = () => { removeLifecycle(); destroy(); };
    }
  }
  // a kept sign-in is confirmed with the service, then what waited in the offline queue is sent
  if (own?.account) void (async () => { await own.account!.start(); await own.recorder.flush?.(); })();
  return running;
})();
started.catch((e) => {
  const el = document.getElementById('app');
  if (el) el.textContent = `${appName} could not start: ${e instanceof Error ? e.message : String(e)}`;
});
// development only: a handle for inspecting the running app (the card's closed shadow root) from the browser console; never in a build
if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) void started.then((app) => { (window as unknown as { __biblia?: unknown }).__biblia = app; });
