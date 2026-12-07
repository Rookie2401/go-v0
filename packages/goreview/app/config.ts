/**
 * Service address and application configuration. The address must be https, or http on a loopback host (development);
 * a learner's password is sent to this address and nowhere else, so a plain-http remote address is refused outright.
 */
import type { ApiResult } from '../../repository-service/src/api';

export const DEFAULT_SERVICE_URL = 'http://127.0.0.1:8790';

export interface AppConfig {
  /** The service address (from config.json next to the app, written by the build). Nothing in the app changes it (2026-10-28: the fields that did are gone). */
  serviceUrl?: string;
  /** The extension's GoReview page, for the hosted copy to point at (it cannot know the extension's id by itself). */
  extensionUrl?: string;
  /** Where audio files for recorded stimuli are served from; relative to the app page, or absolute. */
  assetBaseUrl?: string;
  /** Pinned public language-store root used by the native app for on-demand lexicons and reference files. */
  referenceDataBaseUrl?: string;
  /** Absolute speech proxy endpoint. Relative paths use the current origin, which is wrong for the extension page. */
  speechProxyBase?: string;
  /** Biblia (the Hebrew Bible and the Greek New Testament on GoLearn) when it ships beside this app: a relative page ("./biblia/index.html") or https. */
  bibliaUrl?: string;
  /** The address learners write to; the Help page shows it only when it is set. */
  supportEmail?: string;
}

export type UrlCheck = { ok: true; url: string } | { ok: false; message: string };

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const isLoopback = (host: string): boolean => LOOPBACK.has(host) || host.endsWith('.localhost');

export function validateServiceUrl(input: string): UrlCheck {
  const raw = input.trim();
  if (!raw) return { ok: false, message: 'Enter the service address.' };
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, message: 'That is not a web address (for example https://repository.example.org).' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, message: 'The service address must start with https://.' };
  if (u.username || u.password) return { ok: false, message: 'Do not put a user name or password in the address.' };
  if (u.protocol === 'http:' && !isLoopback(u.hostname)) {
    return { ok: false, message: 'The service address must use https. Plain http is accepted only for localhost (development), because your password travels to this address.' };
  }
  if (u.search || u.hash) return { ok: false, message: 'The service address must not contain a query or a fragment.' };
  return { ok: true, url: u.origin + u.pathname.replace(/\/+$/, '') };
}

/** Speech text may leave the device only through an explicitly configured secure or local proxy. */
export function validateSpeechProxyBase(input: string): UrlCheck {
  const raw = input.trim();
  if (!raw) return { ok: false, message: 'Enter the speech proxy address.' };
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, message: 'The speech proxy must be an absolute https address (or localhost for development).' }; }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && isLoopback(u.hostname))) {
    return { ok: false, message: 'The speech proxy must use https. Plain http is accepted only for localhost (development).' };
  }
  if (u.username || u.password || u.search || u.hash) return { ok: false, message: 'The speech proxy address must not contain credentials, a query or a fragment.' };
  return { ok: true, url: u.origin + u.pathname.replace(/\/+$/, '') };
}

/**
 * Native reference files come from the Language Store at one exact revision: an https dataset address pinned to a 40-character revision, with
 * no credentials, query or fragment. This checks the shape only. Which address it is belongs to the build: config.json is written from
 * packages/language-packs/language-store.json, and packages/goreview-ios/scripts/native-payload.mjs refuses a payload whose address is not
 * that pin. The app's own source names no host (test/audit/conformance.imports.test.ts, charter principle 13).
 */
export function validateReferenceDataBaseUrl(input: string): UrlCheck {
  const raw = input.trim();
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, message: 'Reference data must use the pinned public language store.' }; }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash
    || !/^\/datasets\/[\w.-]+\/[\w.-]+\/resolve\/[a-f0-9]{40}\/?$/i.test(u.pathname)) {
    return { ok: false, message: 'Reference data must use the pinned public GoLearn language store.' };
  }
  return { ok: true, url: `${u.origin}${u.pathname.replace(/\/?$/, '/')}` };
}

/** The values of a parsed config.json that are valid; anything else is left out. */
function sanitizeConfig(j: Record<string, unknown>): AppConfig {
  const out: AppConfig = {};
  if (typeof j.supportEmail === 'string' && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(j.supportEmail)) out.supportEmail = j.supportEmail;
  if (typeof j.serviceUrl === 'string') { const c = validateServiceUrl(j.serviceUrl); if (c.ok) out.serviceUrl = c.url; }
  if (typeof j.assetBaseUrl === 'string' && j.assetBaseUrl) out.assetBaseUrl = j.assetBaseUrl;
  if (typeof j.referenceDataBaseUrl === 'string') { const c = validateReferenceDataBaseUrl(j.referenceDataBaseUrl); if (c.ok) out.referenceDataBaseUrl = c.url; }
  if (typeof j.speechProxyBase === 'string' && j.speechProxyBase) { const c = validateSpeechProxyBase(j.speechProxyBase); if (c.ok) out.speechProxyBase = c.url; }
  if (typeof j.extensionUrl === 'string' && /^(https:|chrome-extension:)/.test(j.extensionUrl)) out.extensionUrl = j.extensionUrl;
  if (typeof j.bibliaUrl === 'string' && /^(\.\/[A-Za-z0-9_./-]+|https:\/\/[^\s]+)$/.test(j.bibliaUrl)) out.bibliaUrl = j.bibliaUrl;
  return out;
}

/** config.json next to the app, and whether it was really read: a failed request, a non-JSON answer (a dev server may return index.html) or a non-object is `ok: false`. */
export async function loadConfigResult(fetchFn: typeof fetch, url = './config.json'): Promise<{ config: AppConfig; ok: boolean }> {
  try {
    const r = await fetchFn(url, { cache: 'no-store' });
    if (!r.ok) return { config: {}, ok: false };
    const j = JSON.parse(await r.text()) as Record<string, unknown>;
    if (!j || typeof j !== 'object') return { config: {}, ok: false };
    return { config: sanitizeConfig(j), ok: true };
  } catch { return { config: {}, ok: false }; }
}

/** config.json next to the app. A missing file, a non-JSON answer (a dev server may return index.html) or bad values give {}. */
export async function loadConfig(fetchFn: typeof fetch, url = './config.json'): Promise<AppConfig> {
  return (await loadConfigResult(fetchFn, url)).config;
}

/** Where the last config.json that was really read is kept (2026-11-10: a failed load must not turn into the development address). */
export const CONFIG_KEY = 'goreview:config';
/** How long a start waits for config.json when a saved copy stands ready (the fetch goes on and refreshes the saved copy). */
export const CONFIG_WAIT_MS = 1_500;

/**
 * The configuration to start with: config.json when it is read, else the last good copy kept in `storage`, else (never read, nothing kept)
 * `source: 'none'` and an empty config, which the caller must treat as a failure in a production build instead of using the development address.
 * With a kept copy the start does not wait longer than `waitMs` for the file.
 */
export async function resolveConfig(fetchFn: typeof fetch, storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, opts: { url?: string; waitMs?: number } = {}):
  Promise<{ config: AppConfig; source: 'file' | 'saved' | 'none' }> {
  const read = (): AppConfig | undefined => {
    try { const raw = storage?.getItem(CONFIG_KEY); if (!raw) return undefined; const j = JSON.parse(raw) as unknown; return j && typeof j === 'object' ? sanitizeConfig(j as Record<string, unknown>) : undefined; }
    catch { return undefined; }
  };
  const saved = read();
  const loading = loadConfigResult(fetchFn, opts.url).then((r) => {
    if (r.ok) { try { storage?.setItem(CONFIG_KEY, JSON.stringify(r.config)); } catch { /* the copy is a convenience */ } }
    return r;
  });
  const first = saved
    ? await Promise.race([loading, new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), opts.waitMs ?? CONFIG_WAIT_MS); })])
    : await loading;
  if (first?.ok) return { config: first.config, source: 'file' };
  return saved ? { config: saved, source: 'saved' } : { config: {}, source: 'none' };
}

/** config.json's address, else the development default. No learner override (2026-10-28: the client cannot change the service address). */
export function resolveServiceUrl(config: AppConfig): string {
  return config.serviceUrl ?? DEFAULT_SERVICE_URL;
}

// ───────────────────────────── plain-language failures ─────────────────────────────

export type Refused = Extract<ApiResult<unknown>, { ok: false }>;

export function explainFailure(r: Refused, mode: 'signin' | 'request' = 'request'): string {
  if (r.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  if (r.status === 403 && r.error === 'email-unverified') return r.message || 'Confirm your email address first: open the link in the email GoLearn sent you, or ask for it again below.';
  if (r.status === 401 || r.status === 403) return mode === 'signin' ? 'That email and password were not accepted.' : 'The service no longer accepts this sign-in. Sign in again.';
  if (r.status === 409) return r.message || 'The item changed elsewhere. Reload it and try again.';
  if (r.status === 400 || r.status === 422) return r.message || 'The service did not accept that request.';
  return r.message || `The service answered ${r.status}.`;
}
