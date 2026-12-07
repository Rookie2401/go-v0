/**
 * The GoReview shell: the one active language, GoReview and its settings, the sync
 * indicator and the hash router. The shell holds no review or writing logic: GoReview and GoTell are separate packages
 * rendered into the same main area. No streaks, no points, no badges.
 *
 * An account is optional where the app runs inside the GoLearn extension: it then works on the device (the on-device Repository) and offers
 * the account any time (#/signin). The hosted copy has no such repository and shows #/signin first, explaining that.
 *
 * The header is quiet: the active language (with its variety) and the Settings cog. Decks and vocabulary are reached from the GoReview home; the sync state is spoken for assistive technology and shown only when it needs attention.
 *
 * Live updates (./live.ts) keep the data current while the app is visible, and the "Update ready — reload" link appears when the GoReview build's
 * service worker has a newer version waiting.
 *
 * Routes:  #/review[/deck | /session | /history/<item> | /transfer | /decks | /vocab | /details]   #/vocabulary   #/settings   #/signin
 *           #/setup (choose a language, in GoReview itself; the home opens it when there is none)
 *           #/privacy and #/terms (the legal drafts; open without an account)
 *           #/library[/<entry>[/works[/<work>]]] (the Great Library: one screen that moves between these itself, see View.onParams)
 */
import { append, clear, h, p } from './dom';
import { languageName } from './format';
import { enrolmentName } from './enrolmentName';
import { createContext, type AppContext, type Mode, type SyncView } from './context';
import type { Deps } from './ports';
import * as legalScreen from './screens/legal';
import * as helpScreen from './screens/help';
import * as reviewScreen from './screens/review';
import * as settingsScreen from './screens/settings';
import * as accountScreen from './screens/account';
import * as languagesScreen from './screens/languages';
import * as developerScreen from './screens/developer';
import * as signinScreen from './screens/signin';
import * as libraryScreen from './screens/library';
import * as homeScreen from './screens/home';
import { HAS_LIBRARY } from './library/tile';
import * as setupScreen from './screens/setup';
import { flushTermsAcceptance } from './screens/consent';
import * as tellScreen from './screens/tell';
import * as vocabularyScreen from './screens/vocabulary';
import { createLive, type Live } from './live';
import type { View } from './screens/view';
import { shortDate } from './dom';
import { dismissSplash } from './splash';
import { loadingMark } from './loading';
import { homePhoto, welcomePhoto } from './homePhotos';

export interface RouteDef {
  id: 'review' | 'tell' | 'vocabulary' | 'settings' | 'account' | 'languages' | 'developer' | 'signin' | 'setup' | 'privacy' | 'terms' | 'help' | 'library' | 'home';
  title: string;
  render(el: HTMLElement, ctx: AppContext, view: View, params: string[]): void | Promise<void>;
}

export const ROUTES: readonly RouteDef[] = [
  { id: 'review', title: 'GoReview', render: reviewScreen.render },
  { id: 'tell', title: 'GoTell', render: tellScreen.render },
  { id: 'vocabulary', title: 'My Vocabulary', render: vocabularyScreen.render },
  { id: 'settings', title: 'Settings', render: settingsScreen.render },
  { id: 'account', title: 'Account', render: accountScreen.render },
  { id: 'languages', title: 'Languages', render: languagesScreen.render },
  { id: 'developer', title: 'Developer', render: developerScreen.render },
  { id: 'signin', title: 'Sign in', render: signinScreen.render },
  { id: 'setup', title: 'Choose your language', render: setupScreen.render },
  { id: 'privacy', title: 'Privacy Policy', render: legalScreen.renderPrivacy },
  { id: 'terms', title: 'Terms of use', render: legalScreen.renderTerms },
  { id: 'help', title: 'Help', render: helpScreen.render },
  { id: 'library', title: 'The Great Library', render: libraryScreen.render },
  { id: 'home', title: 'GoLearn', render: homeScreen.render },
];
/**
 * The GoLearn home (the owner, 2026-12-07): GoLearn is the homepage, with two peer destinations, GoReview and the Great Library. A build
 * that has the Library opens on #/home, and the Go mark in the top bar returns there from every screen. The extension's copy has no
 * Library and no such home (and is told apart twice over: its build swaps the Library out, and it runs on the device's own Repository):
 * it opens on the GoReview home, as before, and the Go mark returns to it.
 */
const hasGoLearnHome = (deps: Deps): boolean => HAS_LIBRARY && !deps.local;

/** The Settings cog: a plain SVG (no icon font, nothing fetched), named for assistive technology by the link. */
function cogIcon(doc: Document): Element {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  const circle = doc.createElementNS(ns, 'circle');
  for (const [k, v] of Object.entries({ cx: '12', cy: '12', r: '3' })) circle.setAttribute(k, v);
  const path = doc.createElementNS(ns, 'path');
  path.setAttribute('d', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z');
  svg.append(circle, path);
  return svg;
}

/**
 * The Languages globe (the outline, the equator and one meridian; the same drawing as the GoLearn setup page's, app/barIcons.ts): a plain
 * SVG, named for assistive technology by the link. The tab was the word "Languages" until the owner, 2026-11-26, after GoLearn's bar took
 * the symbol: "Change the language icon in GoReview as well."
 */
function globeIcon(doc: Document): Element {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  const outline = doc.createElementNS(ns, 'circle');
  for (const [k, v] of Object.entries({ cx: '12', cy: '12', r: '9' })) outline.setAttribute(k, v);
  const lines = doc.createElementNS(ns, 'path');
  lines.setAttribute('d', 'M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9z');
  svg.append(outline, lines);
  return svg;
}

/** The Account person (a head over shoulders, the same drawing as Biblia's): a plain SVG, named for assistive technology by the link. */
function personIcon(doc: Document): Element {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  const head = doc.createElementNS(ns, 'circle');
  for (const [k, v] of Object.entries({ cx: '12', cy: '8.5', r: '3.5' })) head.setAttribute(k, v);
  const shoulders = doc.createElementNS(ns, 'path');
  shoulders.setAttribute('d', 'M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6');
  svg.append(head, shoulders);
  return svg;
}

export interface ParsedRoute { id: RouteDef['id']; params: string[]; path: string }

/** `#/review/history/card%3Ax` → { id: 'review', params: ['history', 'card%3Ax'] }; undefined for an unknown route. */
export function parseHash(hash: string, enableGoTell = false): ParsedRoute | undefined {
  const m = /^#\/?([a-z-]*)(?:\/(.*))?$/.exec(hash);
  if (!m) return undefined;
  const def = ROUTES.find((r) => r.id === m[1]);
  if (!def) return undefined;
  if (def.id === 'tell' && !enableGoTell) return { id: 'review', params: [], path: 'review' };
  const params = m[2] ? m[2].split('/').filter(Boolean) : [];
  if (def.id === 'review' && params[0] === 'remediation') return { id: 'review', params: ['deck'], path: 'review/deck' };
  return { id: def.id, params, path: [def.id, ...params].join('/') };
}

export interface AppHandle {
  ctx: AppContext;
  /** The route currently shown, e.g. `review/session`. */
  current(): string;
  go(route: string): Promise<void>;
  /** Resolves when the current screen has finished rendering. */
  ready(): Promise<void>;
  destroy(): void;
}

export function createApp(root: HTMLElement, deps: Deps): AppHandle {
  const win = deps.win;
  let seq = 0;
  let route = '';
  let renderDone: Promise<void> = Promise.resolve();
  let disposers: Array<() => void> = [];
  /** Set by a screen that moves between its own addresses itself (View.onParams); cleared with the screen. */
  let paramsHandler: ((params: string[]) => void) | undefined;
  let destroyed = false;
  const hasHome = hasGoLearnHome(deps);
  const HOME: 'home' | 'review' = hasHome ? 'home' : 'review';

  const langWrap = h('div', { class: 'language' });
  const syncEl = h('p', { id: 'sync-indicator', class: 'sync', role: 'status', 'aria-live': 'polite' });
  const acctEl = h('p', { class: 'account', id: 'account' });
  // the Go mark (the G and the globe, packages/shared-brand) as a silhouette filled with the accent colour: the Western Canon brown on paper, the lighter brown of the dark theme
  const logoUrl = new URL('../../shared-brand/go-logo.png', import.meta.url).href;
  // the top bar carries the Go mark alone (the launch screen showed the full GO / REVIEW wordmark); the link's label says the name
  const brandLink = h('a', { class: 'go-brand', href: `#/${HOME}`, 'aria-label': hasHome ? 'GoLearn home' : 'GoReview home' },
    h('span', { class: 'go-brand-mark', 'aria-hidden': 'true', style: `--go-brand-mask: url("${logoUrl}")` }));
  // the top bar is the same on every screen: the Go mark, the sync line (visually hidden unless it errs), the account and Settings icons
  const header = h('header', { class: 'topbar' }, brandLink, syncEl, acctEl);
  const cog = h('a', { href: '#/settings', id: 'settings-link', class: 'cog', 'aria-label': 'Settings', title: 'Settings' });
  cog.append(cogIcon(deps.doc));
  let settingsReturn = 'review';

  function updateCog(): void {
    const open = route === 'settings';
    cog.setAttribute('href', open ? `#/${settingsReturn}` : '#/settings');
    cog.setAttribute('aria-label', open ? 'Close settings' : 'Settings');
    cog.title = open ? 'Close settings' : 'Settings';
    if (open) cog.setAttribute('aria-current', 'page');
    else cog.removeAttribute('aria-current');
  }
  /**
   * The language switcher lives in ONE element and is shown on the home alone, where the page title used to be (the slot the home's
   * shell renders, #home-language). On every other screen it is off the page (the owner, 2026-10-28: the language is changed from the
   * home; the top bar never carries it), though it is kept filled so the home shows it at once on return.
   */
  function placeLanguage(): void {
    const slot = main.querySelector('#home-language');
    if (slot) { if (langWrap.parentElement !== slot) slot.append(langWrap); }
    else langWrap.remove();
  }
  const main = h('main', { id: 'screen', class: 'screen', tabindex: '-1' });
  clear(root);
  root.append(h('div', { class: 'shell' }, header, main));

  const brand = 'GoReview';
  if (deps.edition === 'review') deps.doc.documentElement.setAttribute('data-edition', 'review');
  let live: Live | undefined;
  const ctx = createContext(deps, { go: (r) => { void go(r); }, changed: () => { void safeRefreshHeader(); live?.kick(); } });

  // ───────────── a newer build is waiting (the GoReview service worker) ─────────────

  /** Built when a worker is waiting (the header carries nothing else until then): a quiet text button in the link style, before the sync line. */
  let updateEl: HTMLElement | undefined;
  const onUpdateClick = (ev: Event): void => {
    ev.preventDefault();
    const apply = (win as unknown as { __goreviewApplyUpdate?: () => boolean }).__goreviewApplyUpdate;
    // the page reloads itself when the new worker takes over; without a worker to tell, a plain reload does it
    if (!(apply && apply())) { try { win.location.reload(); } catch { /* */ } }
  };
  const showUpdate = (): void => {
    if (updateEl || destroyed) return;
    updateEl = h('button', { type: 'button', id: 'update-ready', class: 'linklike update-link' }, 'Update ready — reload');
    updateEl.addEventListener('click', onUpdateClick);
    header.insertBefore(updateEl, syncEl);
  };
  const onUpdateReady = (): void => showUpdate();
  win.addEventListener('goreview:update-ready', onUpdateReady);
  if ((win as unknown as { __goreviewUpdate?: unknown }).__goreviewUpdate) showUpdate();

  // ───────────── live updates ─────────────

  if (deps.live !== false && (deps.autoSync || deps.live)) {
    const lv = deps.live ?? {};
    live = createLive({
      win, doc: deps.doc, fetch: deps.fetch, ...lv,
      auth: async () => { const a = await ctx.api(); return a.session ? { baseUrl: a.baseUrl, token: a.session.token } : undefined; },
      pull: async (reason) => {
        // a live update outdates the cached profile (a language added in GoLearn) before the pull that may bring its first events
        if (reason === 'wait') ctx.invalidateProfile();
        const r = await ctx.syncNow({ force: true });
        return r ? { appended: r.pull?.appended ?? 0, ...(r.pull?.cursor !== undefined ? { cursor: r.pull.cursor } : {}) } : undefined;
      },
      onChanged: () => { void safeRefreshHeader(); },
    });
    live.kick();
  }
  const onResume = (): void => live?.kick();
  const onSuspend = (): void => live?.stop();
  win.addEventListener('resume', onResume);
  win.addEventListener('suspend', onSuspend);

  // ───────────── header ─────────────

  function syncText(v: SyncView, mode: Mode): { text: string; kind: 'ok' | 'info' | 'error' } {
    if (mode === 'none') return { text: 'Not signed in', kind: 'info' };
    if (mode === 'device') return { text: 'On this device only', kind: 'info' };
    if (v.authExpired) return { text: 'Sign in again to sync. Nothing on this device was lost.', kind: 'error' };
    const s = v.status;
    if (!s) return { text: 'Sync not started', kind: 'info' };
    const waiting = s.pending ? `${s.pending} waiting` : 'nothing waiting';
    if (!s.online) return { text: `Offline · ${waiting} on this device`, kind: 'info' };
    if (s.lastError) return { text: `Sync problem: ${s.lastError} · ${waiting} · will retry`, kind: 'error' };
    if (v.syncing) return { text: `Syncing · ${waiting}`, kind: 'info' };
    const last = s.lastPullAt ?? s.lastPushAt;
    return { text: `Online · ${waiting} · ${last ? `last sync ${shortDate(new Date(last).toISOString())}` : 'not synced yet'}`, kind: 'ok' };
  }

  function paintSync(v: SyncView, mode: Mode): void {
    const t = syncText(v, mode);
    syncEl.textContent = t.text;
    syncEl.setAttribute('data-kind', t.kind);
    // quiet unless it needs the learner: the text stays in the page for assistive technology
    syncEl.classList.toggle('sr', t.kind !== 'error');
  }

  async function refreshHeader(): Promise<void> {
    if (destroyed) return;
    const mode = await ctx.mode();
    if (destroyed) return;
    // read first, then replace the switcher in one synchronous step: two header refreshes in flight must not both append to it
    const list = mode !== 'none' ? await ctx.enrolments() : [];
    const id = mode !== 'none' ? await ctx.identity() : undefined;
    if (destroyed) return;
    // an account made here whose first language was chosen elsewhere (GoLearn): its acceptance of the Terms is recorded now (screens/consent.ts)
    if (id) void flushTermsAcceptance(ctx);
    clear(langWrap);
    if (list.length) {
      // a quiet kicker: the language's name only. Choosing, switching and adding a language live on the Languages page
      // (the owner, 2026-11-18: "move the Choose your language from the dropdown to the Your Account option"); the home only says which it is
      const current = list.find((e) => e.enrolmentId === id?.enrolmentId) ?? list[0];
      const tip = id?.chosenBy === 'recent-reading' ? `${languageName(current.languageId)}: the language you read most recently` : `${languageName(current.languageId)}${current.varietyId ? ` (${current.varietyId})` : ''}`;
      langWrap.append(h('span', { id: 'language-name', class: 'language-kicker', title: tip, 'data-enrolment': current.enrolmentId }, enrolmentName(current, list)));
    }
    paintSync(await ctx.syncView(), mode);
    // the account is offered any time, never required
    if (mode !== 'none') {
      // Languages is its own top-right tab alongside Account and Settings.
      const languages = h('a', { href: '#/languages', id: 'header-languages', class: 'cog header-languages', 'aria-label': 'Languages', title: 'Languages', ...(route === 'languages' ? { 'aria-current': 'page' } : {}) });
      languages.append(globeIcon(deps.doc));
      const who = h('a', { href: '#/account', id: 'header-account', class: 'cog', 'aria-label': 'Account', title: 'Account', ...(route === 'account' ? { 'aria-current': 'page' } : {}) });
      who.append(personIcon(deps.doc));
      updateCog();
      acctEl.replaceChildren(languages, who, cog);
    } else clear(acctEl);
  }

  async function safeRefreshHeader(): Promise<void> {
    try { await refreshHeader(); }
    catch {
      if (!destroyed) { syncEl.textContent = 'Account status could not be loaded'; syncEl.setAttribute('data-kind', 'error'); syncEl.classList.remove('sr'); }
    }
  }

  const offSync = ctx.onSync((v) => { void ctx.mode().then((m) => { if (!destroyed) paintSync(v, m); }); });

  // ───────────── routing ─────────────

  async function show(id: RouteDef['id'], params: string[]): Promise<void> {
    const my = ++seq;
    const nextRoute = [id, ...params].join('/');
    if (id === 'settings' && route && route !== 'settings') settingsReturn = route;
    const settingsMotion = route && route !== nextRoute && (id === 'settings' || route === 'settings')
      ? id === 'settings' ? 'enter' : 'leave'
      : undefined;
    delete main.dataset.settingsMotion;
    for (const d of disposers) { try { d(); } catch { /* a screen's cleanup must not stop the next screen */ } }
    disposers = [];
    paramsHandler = undefined;
    clear(main);
    main.setAttribute('data-route', [id, ...params].join('/'));
    delete main.dataset.homePhoto;
    append(main, [loadingMark('Opening GoReview…')]);
    const recovery = (message: string, retry: () => void): HTMLElement => {
      const button = h('button', { type: 'button', class: 'btn primary' }, 'Try again') as HTMLButtonElement;
      button.addEventListener('click', retry);
      return h('section', { class: 'card error', role: 'alert' }, p(message), button);
    };
    let mode: Mode;
    try { mode = await ctx.mode(); }
    catch {
      if (my === seq && !destroyed) {
        clear(main);
        append(main, [h('h1', {}, 'GoReview'), recovery('GoReview could not open your saved account data. Try again.', () => { renderDone = show(id, params); })]);
      }
      return;
    }
    let target: RouteDef['id'] = id;
    let subs = params;
    // the hosted copy needs an account for anything but the sign-in page; inside the extension nothing is behind it
    if (mode === 'none' && target !== 'signin' && target !== 'privacy' && target !== 'terms' && target !== 'help') { target = 'signin'; subs = []; if (win.location.hash !== '#/signin') win.location.hash = '#/signin'; }
    // Setup remains a first-run entry point. Once enrolled, all language
    // additions and choices live on the Languages page, including old #/setup links.
    if (target === 'setup' && (await ctx.enrolments().catch(() => [])).length) {
      target = 'languages'; subs = [];
      if (win.location.hash !== '#/languages') win.location.hash = '#/languages';
    }
    // a build without the Library has no GoLearn home: the address opens the review
    if (target === 'home' && !hasHome) { target = 'review'; subs = []; if (win.location.hash !== '#/review') win.history.replaceState(win.history.state, '', '#/review'); }
    if (my !== seq) return;
    const def = ROUTES.find((r) => r.id === target)!;
    route = [def.id, ...subs].join('/');
    updateCog();
    deps.doc.title = def.id === 'review' ? brand : def.id === 'home' ? def.title : `${brand} — ${def.title}`;
    clear(main);
    main.setAttribute('data-route', route);
    const body = h('div', { class: 'body' });
    const review = def.id === 'review' && mode !== 'none';
    const home = review && subs.length === 0;
    const session = review && subs[0] === 'session';
    // the sign-in page wears the home's hero (the owner, 2026-11-17): the Earth (welcomePhoto), "Welcome" between gold rules, the GoReview title
    const welcome = def.id === 'signin';
    // Account and the language list wear it too (the owner, 2026-11-18: "in line with the design philosophy of the homescreen"): a kicker between
    // gold rules (what the page is for), the title, the photo of the language being reviewed (the Earth when there is none yet)
    const hub = def.id === 'account' || def.id === 'setup' || def.id === 'languages';
    const hubKicker = def.id === 'account' ? 'Your account' : def.id === 'languages' ? 'Your languages' : 'Choose your language';
    const hubTitle = def.id === 'account' ? 'Account' : 'Languages';
    // the GoLearn home wears the same hero as the sign-in page: the Earth and its own name
    const golearn = def.id === 'home' && mode !== 'none';
    const hero = home || session || welcome || hub || golearn
      ? h('div', { class: 'home-hero' },
          home ? h('div', { class: 'home-language', id: 'home-language' }) : null,
          welcome ? h('div', { class: 'home-language', id: 'signin-welcome' }, h('div', { class: 'language' }, h('span', { class: 'language-kicker' }, 'Welcome'))) : null,
          hub ? h('div', { class: 'home-language', id: `${def.id}-kicker` }, h('div', { class: 'language' }, h('span', { class: 'language-kicker' }, hubKicker))) : null,
          h('h1', { class: 'home-title' }, welcome ? brand : hub ? hubTitle : def.title))
      : undefined;
    // the Great Library is its own page from edge to edge and names itself (its heading is the page's h1)
    if (def.id === 'library') main.append(body);
    else main.append(hero ?? h('h1', { class: review ? 'sr' : def.id === 'settings' ? 'settings-title' : undefined }, def.title), body);
    placeLanguage();
    body.append(loadingMark('Loading your saved account data…'));
    let idn: Awaited<ReturnType<AppContext['identity']>>;
    try { idn = await ctx.identity(); }
    catch {
      if (my === seq && !destroyed) {
        clear(body);
        append(body, [recovery('GoReview could not load your saved account data. Try again.', () => { renderDone = show(target, subs); })]);
      }
      return;
    }
    if (my !== seq) return;
    if (idn) main.setAttribute('data-language', idn.varietyId ?? idn.languageId); else main.removeAttribute('data-language');
    const photoLanguage = (session ? ctx.run.active?.ctx.languageId : undefined) ?? idn?.languageId;
    const photo = hero && (welcome || golearn) ? welcomePhoto() : hero && photoLanguage ? homePhoto(photoLanguage) ?? (hub ? welcomePhoto() : undefined) : hero && hub ? welcomePhoto() : undefined;
    if (hero && photo) {
      main.dataset.homePhoto = photo.id;
      hero.style.setProperty('--home-photo-image', `url("${photo.image}")`);
      hero.style.setProperty('--home-photo-mobile-position', photo.mobilePosition);
      hero.style.setProperty('--home-photo-desktop-position', photo.desktopPosition);
      main.append(h('p', { class: 'home-photo-credit' },
        `${photo.place} · `, h('a', { href: photo.source }, `Photo by ${photo.author}`),
        ' · ', h('a', { href: photo.licenseUrl }, photo.license)));
    }
    clear(body);
    const view: View = {
      alive: () => my === seq && !destroyed,
      onDispose: (fn) => { disposers.push(fn); },
      onParams: (fn) => { if (my === seq && !destroyed) paramsHandler = fn; },
    };
    try { await def.render(body, ctx, view, subs); } catch (e) {
      if (view.alive()) { clear(body); append(body, [p(`This screen could not be shown: ${e instanceof Error ? e.message : String(e)}`, 'error')]); }
    }
    if (!view.alive()) return;
    // Animate the one finished destination screen. Capturing both full pages with
    // the View Transition API made mobile WebKit briefly expose two viewports,
    // which read as a bounce and a scale snap while Settings opened or closed.
    if (settingsMotion) main.dataset.settingsMotion = settingsMotion;
    await safeRefreshHeader();
    if (!view.alive()) return;
    // a screen that put focus on a control of its own (the answer box of a session's first item) keeps it; otherwise the screen itself takes focus
    const held = deps.doc.activeElement;
    if (held && held !== main && main.contains(held)) return;
    try { main.focus({ preventScroll: true }); } catch { /* focus is a convenience */ }
  }

  async function go(next: string): Promise<void> {
    const parsed = parseHash(`#/${next.replace(/^#?\/?/, '')}`, deps.enableGoTell);
    const target = parsed ?? { id: 'review' as const, params: [], path: 'review' };
    const wanted = `#/${target.path}`;
    if (win.location.hash !== wanted) win.location.hash = wanted;
    if (route === target.path) return;
    if (handParams(target)) return;
    renderDone = show(target.id, target.params);
    await renderDone;
  }

  /**
   * A screen that is one place with several addresses (View.onParams: the Great Library) takes a change of address within itself:
   * the screen stays, nothing is drawn anew, and it moves between its own states.
   */
  function handParams(r: ParsedRoute): boolean {
    if (!paramsHandler || r.id !== route.split('/')[0]) return false;
    route = r.path;
    main.setAttribute('data-route', route);
    paramsHandler(r.params);
    return true;
  }

  const onHash = (): void => {
    const r = parseHash(win.location.hash, deps.enableGoTell);
    if (!r) return;
    if (win.location.hash !== `#/${r.path}`) win.history.replaceState(win.history.state, '', `#/${r.path}`);
    if (r.path !== route && !handParams(r)) renderDone = show(r.id, r.params);
  };
  win.addEventListener('hashchange', onHash);

  renderDone = (async () => {
    const initial = parseHash(win.location.hash, deps.enableGoTell);
    const open = (await ctx.mode()) !== 'none';
    const first = initial ?? { id: (open ? HOME : 'signin') as RouteDef['id'], params: [], path: open ? HOME : 'signin' };
    if (win.location.hash !== `#/${first.path}`) win.history.replaceState(win.history.state, '', `#/${first.path}`);
    // the launch screen (review build) fades once the first screen is there, whatever that screen is
    try { await show(first.id, first.params); } finally { dismissSplash(deps.doc, win); }
  })();

  return {
    ctx,
    current: () => route,
    go,
    ready: () => renderDone,
    destroy() {
      destroyed = true;
      win.removeEventListener('hashchange', onHash);
      win.removeEventListener('goreview:update-ready', onUpdateReady);
      win.removeEventListener('resume', onResume);
      win.removeEventListener('suspend', onSuspend);
      updateEl?.removeEventListener('click', onUpdateClick);
      live?.destroy();
      offSync();
      for (const d of disposers) { try { d(); } catch { /* */ } }
      disposers = [];
      paramsHandler = undefined;
      ctx.destroy();
      clear(root);
    },
  };
}
