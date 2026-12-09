/**
 * Biblia: the library (testament → division → book → chapters), the reader (one chapter, every word tappable, the shared GoLearn card) and the
 * settings, over a hash router. Routes: #/ (library) · #/read/<book>/<chapter> · #/settings · #/about · #/sources.
 *
 * Parsing is GoLearn's: Hebrew, Biblical Aramaic and Greek words use their own he / arc / el analyser, in the period the reader declares
 * (he-bib, arc-bib or el-koi); the card is `createCardUI`'s. A translation
 * edition (edition.ts: Hindi, Thai, German, Spanish) reads with that language's analyser, the same one the GoLearn extension uses on web pages
 * in it, with no variety (as GoLearn records a page), so its unit ids are GoLearn's and GoReview takes them in like any other lookup. Every lookup and mark is
 * a Repository event through the Recorder (repo.ts) when one exists. A tap in a verse also records, once per verse per session, one
 * `EncounterRecorded` (surface 'biblia-reading') for the unit ids of the verse's other words, so the Repository learns what was read without a tap.
 *
 * An author edition (edition.ts: Augustine in Latin) reads the same way as a translation edition. Its "verse" is a sentence whose number is the
 * reader's own and is never shown (the edition's section number is shown where it has one); a chapter's printed heading stands above it as a
 * Psalm title does; and the words of the pages come from the edition (`wording`) where Biblia's speak of a Bible.
 */
import { createCardUI, type CardUI } from '../../golearn-extension/src/popup/card';
import type { CardView, EnrichmentView } from '../../golearn-extension/src/popup/view';
import { buildParadigm, selectedCellKeys, structureOf } from '../../golearn-extension/src/content/enrich';
import type { LanguageAdapter, PartOfSpeech } from '../../../src/core';
import type { CardModel } from '../../golearn-extension/src/parser';
import { parseSelection } from '../../golearn-extension/src/parser';
import { hasAnalyser, languageMeta, registerAnalyser } from '../../golearn-extension/src/parser/registry';
import { buildAssistanceEvent, buildEncounterEvent, buildMarkEvent, buildSelectionEvent, type InteractionContext } from '../../golearn-extension/src/store';
import type { ExpandedLayer, LanguageEvidenceInfo } from '../../golearn-extension/src/store';
import type { PopupAnchor } from '../../golearn-extension/src/contract/readerAdapter';
import type { KnowledgeLevel } from '../../repository-contract/src/knowledge-levels';
import { heAdapter } from '../../../src/adapters/he';
import { elAdapter } from '../../../src/adapters/el';
import { arcAdapter } from '../../../src/adapters/arc';
import { consonantal } from '../../../src/adapters/hebrew/text';
import { Canon, isTextLang, numeral, parseCanon, type BibliaLang, type BookInfo } from './canon';
import { adapterFor, hasAdapter } from './adapters';
import { PREFACE_LABEL, withoutMarks } from './author';
import { Texts, greekVerseText, installFullIndexes, languageOfHeToken, verseIsAramaic, type AnyBook, type DataSource, type GrVerse, type HeVerse, type IndexLoad, type OriginalLanguage, type TextVerse } from './data';
import { CHAPTER_WORD, LANGUAGE_NAME, ORIGINAL_EDITION, type Edition, type EditionText } from './edition';
import { APP_VERSION, READER_ID, type Identity, type Recorder } from './repo';
import { renderAccountScreen, renderLegalScreen, type AccountService } from './account';
import { SAMPLE_VERSE } from './sample';
import { createLevels, unitIdsOfSite, type LevelSite } from './levels';
import { bookMark } from './loading';
import { createPlaceStore, watchPlace } from './place';
import type { GoEvent } from '../../repository-contract/src';
import type { Pronouncer } from '../../golearn-extension/src/popup/view';

export interface BibliaDeps {
  win: Window;
  doc: Document;
  source: DataSource;
  recorder: Recorder;
  /** The standalone web edition's account (sign-in state, the screen at #/account); absent in the extension, in the iPhone app and in a plain reader. With it, the chapter on screen carries the learner's knowledge levels while signed in. */
  account?: AccountService;
  createPronouncer?: (consent: () => boolean, consentOwner: () => string | undefined) => Pronouncer;
  /** With the account: the live sync notice (src/syncStatus.ts), shown in the Settings page's Account card and nowhere else (2026-10-27: it used to be a bar above every page). */
  syncStatus?: HTMLElement;
  storage?: Storage;
  /** Which Biblia: the original languages (the default), a translation edition or an author edition (edition.ts). The build chooses it. */
  edition?: Edition;
  /**
   * An edition whose analyser's full word list arrives after the page (Latin: latin.ts): settles when the list has loaded, with a notice for
   * the page when it could not be. The library and the text are shown at once; until this settles no word is looked up (a tap waits for it)
   * and no knowledge level is asked for, so nothing is named from the analyser's seed list alone. Absent: nothing to wait for.
   */
  analyserReady?: Promise<string | undefined>;
  /** Where "GoReview" at the top leads when Biblia is a page of the GoReview app (the iPhone edition); absent elsewhere. */
  backUrl?: string;
  now(): Date;
}

export type HebrewDisplay = 'full' | 'niqqud' | 'consonants';
const POETRY = new Set(['Ps', 'Prov', 'Job', 'Lam', 'Song']);
/** Which levels of the library tree are open (a JSON list of ids), remembered on the device; the two testaments are open until the learner closes them. The original edition's key; another edition keeps its own (`<prefix>home-open`). */
export const HOME_OPEN_KEY = 'biblia:home-open';
export type Theme = 'auto' | 'light' | 'dark';
export type VerseNumberMode = 'native' | 'decimal' | 'hidden';
const verseNumberText = (lang: BibliaLang, verse: number, mode: VerseNumberMode): string =>
  mode === 'native' ? numeral(lang, verse) : mode === 'decimal' ? String(verse) : '';
/** The reading type as the Biblia app shipped it: Hebrew 26 px, Greek 22 px, line height 1.85; a translation edition's own size is its `translation.size`. */
export const READING_DEFAULTS = { hebrewSize: 26, greekSize: 22, lineHeight: 1.85 } as const;
/** Every preference the settings page keeps (`<edition prefix><name>`, e.g. `biblia:theme`); "Reset settings" removes exactly these. */
const PREF_NAMES = ['hebrewDisplay', 'theme', 'hebrewSize', 'greekSize', 'lineHeight', 'verseNumbers', 'levelMarks'] as const;

/** The icon set (the Biblia app's: 24 px grid, 1.6 stroke). Static markup of this file only, never built from data. */
const ICONS = {
  back: '<path d="M15 6l-6 6 6 6" />',
  chevronRight: '<path d="M9 6l6 6-6 6" />',
  settings: '<path d="M4 7h10M18 7h2M4 12h2M10 12h10M4 17h8M16 17h4" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="14" cy="17" r="2" />',
  type: '<path d="M4 19l5-14 5 14M6.5 14h5M15 12l3-6 3 6M16 10h4" />',
  account: '<circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" />',
} as const;
type IconName = keyof typeof ICONS;

type Child = Node | string | null | undefined | false;

/** A chapter that arrives within this long replaces the page directly; a slower one shows the loading mark meanwhile (loading.ts). */
export const LOADING_AFTER_MS = 180;

export interface BibliaApp {
  go(hash: string): Promise<void>;
  readonly route: string;
  /** The open card's shadow root (tests and tooling); undefined when no card is shown. */
  cardRoot(): ShadowRoot | undefined;
  destroy(): void;
}

export async function createBibliaApp(deps: BibliaDeps): Promise<BibliaApp> {
  const { doc, win } = deps;
  const edition = deps.edition ?? ORIGINAL_EDITION;
  /** a translation or author edition's text and language; undefined on Biblia itself */
  const tr: EditionText | undefined = edition.translation ?? edition.author;
  /** an author edition's corpus (Augustine): its units are sentences, its numbers the edition's own; undefined on Biblia and the translation editions */
  const au = edition.author;
  /** the words of the pages: Biblia's own unless the edition brings its own (an author edition) */
  const appName = edition.wording?.app ?? 'Biblia';
  const [unitOne, unitMany] = edition.wording?.unit ?? ['verse', 'verses'];
  /** its reading size: the setting's name (hindiSize, thaiSize …), the slider's id and the custom property (--hindi-font-size …) */
  const trName = tr ? tr.languageName.toLowerCase() : '';
  const sizePref = `${trName}Size`;
  const sizeVar = `--${trName}-font-size`;
  const key = (name: string): string => `${edition.prefix}${name}`;
  const root = doc.getElementById('app') ?? doc.body.appendChild(doc.createElement('div'));
  const h = (tag: string, attrs: Record<string, string | undefined> = {}, ...children: Child[]): HTMLElement => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v);
    for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(typeof c === 'string' ? doc.createTextNode(c) : c);
    return el;
  };
  const pref = <T extends string>(name: string, fallback: T, allowed: readonly T[]): T => {
    try { const v = deps.storage?.getItem(key(name)); return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback; } catch { return fallback; }
  };
  const setPref = (name: string, value: string): void => { try { deps.storage?.setItem(key(name), value); } catch { /* storage blocked */ } };
  const numPref = (name: string, fallback: number, min: number, max: number): number => {
    try { const raw = deps.storage?.getItem(key(name)); const n = raw === null || raw === undefined ? Number.NaN : Number(raw); return Number.isFinite(n) && n >= min && n <= max ? n : fallback; } catch { return fallback; }
  };
  const icon = (name: IconName): SVGElement => {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
    svg.innerHTML = ICONS[name];
    return svg;
  };

  // the analysers: registered with the parser when the parser's language table knows them (the extension's LANGUAGE_META)
  const analyserNotes: string[] = [];
  for (const lang of edition.langs) {
    // an analyser that belongs to one edition's build alone (Latin: adapters.ts) is installed by that build before the app starts
    if (!hasAdapter(lang)) throw new Error(`The ${LANGUAGE_NAME[lang]} analyser is not part of this build, so its text cannot be read.`);
    const adapter = adapterFor(lang);
    if (hasAnalyser(lang)) continue;
    if (languageMeta(lang)) registerAnalyser(lang, adapter);
    else analyserNotes.push(`The GoLearn parser does not list ${LANGUAGE_NAME[lang]} yet, so ${LANGUAGE_NAME[lang]} words cannot be looked up on this build.`);
  }
  if (edition.langs.includes('he') && !hasAnalyser('arc')) registerAnalyser('arc', arcAdapter);
  // a translation edition's analyser carries its own word list (as in the GoLearn extension): the Hebrew / Greek indexes and tables belong to the original edition
  const indexes: IndexLoad = edition.fullIndexes ? await installFullIndexes(deps.source) : { he: false, el: false, notes: [] };
  const canon: Canon = parseCanon(await deps.source.fetchJson(edition.canonPath));
  const texts = new Texts(deps.source);
  const sessionId = `biblia:${deps.now().getTime().toString(36)}`;
  let hebrewDisplay = pref<HebrewDisplay>('hebrewDisplay', 'full', ['full', 'niqqud', 'consonants']);
  // the reading preferences the Biblia app had and this page can honour: theme, type sizes, line spacing, verse numbers, the level marks
  let theme = pref<Theme>('theme', 'auto', ['auto', 'light', 'dark']);
  let hebrewSize = numPref('hebrewSize', READING_DEFAULTS.hebrewSize, 18, 44);
  let greekSize = numPref('greekSize', READING_DEFAULTS.greekSize, 16, 36);
  let textSize = tr ? numPref(sizePref, tr.size, 16, 40) : 0;
  let lineHeight = numPref('lineHeight', READING_DEFAULTS.lineHeight, 1.4, 2.6);
  let verseNumberMode: VerseNumberMode = (() => {
    try {
      const stored = deps.storage?.getItem(key('verseNumbers'));
      const mode = stored === 'on' ? 'native' : stored === 'off' ? 'hidden' : stored;
      if (mode === 'native' || mode === 'decimal' || mode === 'hidden') return mode;
    } catch { /* storage blocked */ }
    return edition.verseNumbers;
  })();
  let levelMarks = pref<'on' | 'off'>('levelMarks', 'on', ['on', 'off']) === 'on';
  const docEl = doc.documentElement;
  /** The preferences as attributes and custom properties of the page, so the stylesheet does the rest and nothing needs re-rendering. */
  function applyPrefs(): void {
    try {
      if (theme === 'auto') docEl.removeAttribute('data-theme'); else docEl.setAttribute('data-theme', theme);
      docEl.setAttribute('data-verse-numbers', verseNumberMode);
      docEl.setAttribute('data-level-marks', levelMarks ? 'on' : 'off');
      docEl.style.setProperty('--reading-font-size', `${hebrewSize}px`);
      docEl.style.setProperty('--greek-font-size', `${greekSize}px`);
      if (tr) docEl.style.setProperty(sizeVar, `${textSize}px`);
      docEl.style.setProperty('--reading-line-height', String(lineHeight));
    } catch { /* a document without styles */ }
  }
  applyPrefs();

  const card: CardUI = createCardUI({ doc, speech: (win as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis ?? null,
    ...(deps.createPronouncer ? { pronouncer: deps.createPronouncer(() => false, () => undefined) } : {}), onDismiss: () => clearSelection() });
  let selectedButton: HTMLElement | undefined;
  let offCardLevel: (() => void) | undefined; // the open card follows its word's level on the page until it closes
  const clearSelection = (): void => { selectedButton?.classList.remove('sel'); selectedButton = undefined; offCardLevel?.(); offCardLevel = undefined; };

  let route = '';
  const account = deps.account;
  const baseNotices: string[] = [...analyserNotes, ...indexes.notes];
  // the word list that arrives after the page (deps.analyserReady): while it is on its way, taps and level marks wait
  let listPending = !!deps.analyserReady;
  const listReady: Promise<void> | undefined = deps.analyserReady?.then((note) => note, (e: unknown) => `The word list could not be loaded (${e instanceof Error ? e.message : String(e)}).`).then((note) => {
    listPending = false;
    if (!note) return;
    baseNotices.push(note);
    if (route === 'library') void render(); else showNotice(note);
  });
  /** Where lookups and marks go, per mode (read live: the standalone edition changes mode when the learner signs in or out). */
  function recordingNotice(): string {
    const mode = deps.recorder.mode;
    if (tr) {
      const ln = tr.languageName;
      if (mode === 'app') return `Your lookups and marks are recorded in your GoReview account, under your ${ln} enrolment; they reach your review on this phone and everywhere you sign in.`;
      if (mode === 'extension') return `Your lookups and marks are recorded in the GoLearn extension’s on-device Repository, under your ${ln} enrolment; GoReview reads them from there.`;
      if (mode === 'account') return `Your lookups and marks are recorded in your GoLearn account${account?.state().email ? ` (${account.state().email})` : ''}, under your ${ln} enrolment, the same one GoLearn uses on ${ln} web pages; GoReview reads them there. The words you have met anywhere are marked on the page by how well you know them.`;
      return deps.recorder.reason ?? 'Nothing is recorded here.';
    }
    if (mode === 'app') return 'Your lookups and marks are recorded in your GoReview account, under a Hebrew, Biblical Aramaic or Greek enrolment for the language of the word; they reach your review on this phone and everywhere you sign in.';
    if (mode === 'extension') return 'Your lookups and marks are recorded in the GoLearn extension’s on-device Repository, under a Hebrew, Biblical Aramaic or Greek enrolment for the language of the word; GoReview reads them from there.';
    if (mode === 'account') return `Your lookups and marks are recorded in your GoLearn account${account?.state().email ? ` (${account.state().email})` : ''}, under a Hebrew, Biblical Aramaic or Greek enrolment for the language of the word; GoReview and the GoLearn extension read them there. The words you have met anywhere are marked on the page by how well you know them.`;
    return deps.recorder.reason ?? 'Nothing is recorded here.';
  }
  const readerNotices = (): string[] => [...baseNotices, ...(deps.recorder.mode === 'none' && deps.recorder.reason ? [deps.recorder.reason] : [])];
  const libraryNotices = (): string[] => [...baseNotices, recordingNotice()];

  // the knowledge levels on the chapter being read: only with an account (the standalone edition), only while signed in
  const levels = account ? createLevels({ win, doc, api: () => account.api(), onAuthExpired: () => account.expire() }) : undefined;
  const siteByEl = new WeakMap<HTMLElement, LevelSite>();
  /** The verses whose words were already recorded as read this session (`lang|book.ch.v`): one exposure event per verse. */
  const verseExposed = new Set<string>();
  const sitesOfView = new WeakMap<HTMLElement, LevelSite[]>();
  const unitsOf = (events: GoEvent[]): string[] => [...new Set(events.flatMap((e) => e.subject?.itemIds ?? []))];
  const offAppended = account?.onAppended((events) => { void levels?.refresh(unitsOf(events)); });
  const offAccount = account?.subscribe(() => {
    const st = account.state();
    if (!st.signedIn) levels?.clear();
    if (route === 'library' || route === 'account' || route === 'settings' || route === 'about') void render();
    else if (!st.signedIn && st.expired) showNotice('Your sign-in has ended, so the levels are no longer shown. Sign in again from the library; what you did since is kept on this device and sent after.');
  });

  // ── the top bars ──
  /** A bar button: a link to a route, with an icon. `current` marks the page being shown. */
  function iconLink(href: string, label: string, name: IconName, opts: { current?: boolean; active?: boolean; title?: string } = {}): HTMLElement {
    return h('a', { href, class: `iconbtn${opts.active ? ' iconbtn--active' : ''}`, 'aria-label': label, title: opts.title ?? label, ...(opts.current ? { 'aria-current': 'page' } : {}) }, icon(name));
  }
  /** The account and settings icons at the right of the home and plain bars (the account only where the edition has one). */
  function barIcons(current?: 'account' | 'settings'): Node[] {
    const out: Node[] = [];
    if (account) {
      const st = account.state();
      out.push(iconLink('#/account', 'Account', 'account', { current: current === 'account', active: st.signedIn, title: st.signedIn ? `Account · ${st.email ?? 'signed in'}` : 'Sign in' }));
    }
    out.push(iconLink('#/settings', 'Settings', 'settings', { current: current === 'settings' }));
    return out;
  }
  /** The library's bar: the BIBLIA wordmark at the left (and the way back to GoReview inside that app), the icons at the right. */
  function homeBar(): HTMLElement {
    return h('header', { class: 'topbar' },
      deps.backUrl ? h('a', { href: deps.backUrl, class: 'textlink back' }, '← GoReview') : null,
      h('a', { href: '#/', class: 'topbar__title', 'aria-label': `${appName}, the library` }, appName),
      h('div', { class: 'topbar__spacer' }), ...barIcons());
  }
  /** The bar of every other page: the back chevron, the title in tracked capitals, the icons. */
  function plainBar(title: string, current?: 'account' | 'settings', back = '#/'): HTMLElement {
    return h('header', { class: 'topbar' },
      iconLink(back, back === '#/' ? 'Library' : 'Back', 'back'),
      h('div', { class: 'topbar__title' }, title),
      h('div', { class: 'topbar__spacer' }), ...barIcons(current));
  }

  // ── library ──
  // where the reader was in each book (src/place.ts): the library continues the newest and each book resumes its own; `last` is still written beside
  const places = createPlaceStore({ storage: deps.storage, key, books: () => canon.books.map((b) => b.id), valid: (id, ch) => canon.validRef(id, ch), now: () => deps.now().getTime() });
  /** `#/read/<id>/<ch>`, with `?v=<unit>` when the place knows it */
  const placeHref = (p: { id: string; ch: number; v?: string }): string => `#/read/${p.id}/${p.ch}${p.v ? `?v=${p.v}` : ''}`;
  const loadOpen = (): Set<string> => {
    try {
      const raw = deps.storage?.getItem(key('home-open'));
      const v: unknown = raw ? JSON.parse(raw) : undefined;
      if (Array.isArray(v)) return new Set(v.filter((x): x is string => typeof x === 'string'));
    } catch { /* unreadable: the default */ }
    return new Set(edition.tree.map((t) => t.id));
  };
  const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  /** A place as the library names it: the chapter and its verse. An author edition's unit number is the reader's own, never a citation: the chapter alone. */
  const placeLabel = (p: { id: string; ch: number; v?: string }): string => `${canon.refLabel(p.id, p.ch)}${p.v && !au ? `:${p.v}` : ''}`;
  /** A chapter in the text's own words: the book's name and the numeral; an author edition names the chapter too ("… · Caput VII"). */
  const nativeChapter = (b: BookInfo, ch: number): string => au ? `${b.native} · ${CHAPTER_WORD[b.lang]} ${numeral(b.lang, ch)}` : `${b.native} ${numeral(b.lang, ch)}`;

  /** The tree, as the Biblia app drew it: testament → division → book → chapters, each level a button head with a chevron over a height-animated collapsible. */
  function renderLibrary(): HTMLElement {
    const last = places.latest();
    const open = loadOpen();
    const remember = (): void => { try { deps.storage?.setItem(key('home-open'), JSON.stringify([...open])); } catch { /* storage blocked */ } };
    function group(id: string, level: 1 | 2 | 3, title: string, native: string, lang: BibliaLang, meta: string, children: Node[], current = false): HTMLElement {
      const isOpen = open.has(id);
      const chev = h('span', { class: `lib__chev${isOpen ? ' lib__chev--open' : ''}`, 'aria-hidden': 'true' }, icon('chevronRight'));
      const head = h('button', { type: 'button', class: 'lib__head', 'aria-expanded': String(isOpen) },
        chev, h('span', { class: 'lib__title' }, title), h('span', { class: `lib__native ${lang}`, lang, dir: 'auto' }, native), h('span', { class: 'lib__meta' }, meta));
      const inner = h('div', { class: 'collapsible__inner' }, h('div', { class: 'lib__children' }, ...children));
      if (!isOpen) inner.setAttribute('inert', '');
      const collapsible = h('div', { class: 'collapsible', 'data-open': String(isOpen) }, inner);
      head.addEventListener('click', () => {
        const now = !open.has(id);
        if (now) open.add(id); else open.delete(id);
        remember();
        head.setAttribute('aria-expanded', String(now));
        collapsible.setAttribute('data-open', String(now));
        chev.classList.toggle('lib__chev--open', now);
        if (now) inner.removeAttribute('inert'); else inner.setAttribute('inert', '');
      });
      return h('div', { class: `lib__group lib__group--${level}${current ? ' lib__group--current' : ''}`, 'data-id': id }, head, collapsible);
    }
    const nav = h('nav', { class: 'lib', 'aria-label': 'Books' });
    for (const t of edition.tree) {
      const divisions = t.divisions.map((d) => {
        const books = canon.booksOf(d).map((b) => {
          const chapters = h('div', { class: 'entrylist', role: 'list', 'aria-label': `${b.en} chapters` });
          const p = places.get(b.id);
          if (p) {
            const ref = placeLabel(p);
            chapters.append(h('a', { href: placeHref(p), role: 'listitem', class: 'entry entry--resume', 'aria-label': `Resume ${ref}` },
              h('span', { class: 'entry__num' }, 'Resume'),
              h('span', { class: 'entry__preview' }, ref)));
          }
          b.verses.forEach((count, i) => {
            const ch = i + 1;
            const at = p?.ch === ch;
            chapters.append(h('a', { href: `#/read/${b.id}/${ch}`, role: 'listitem', class: `entry entry--chapter${at ? ' entry--at' : ''}`, 'aria-label': `${canon.refLabel(b.id, ch)}, ${plural(count, unitOne, unitMany)}` },
              h('span', { class: 'entry__num' }, `Chapter ${ch}`),
              h('span', { class: `entry__native ${b.lang}`, lang: b.lang, dir: 'auto' }, `${CHAPTER_WORD[b.lang]} ${numeral(b.lang, ch)}`),
              h('span', { class: 'entry__preview' }, `${plural(count, unitOne, unitMany)}${at ? ' · reading' : ''}`)));
          });
          return group(b.id, 3, b.en, b.native, b.lang, p ? `at ${p.ch}` : `${b.verses.length} ch`, [chapters], last?.id === b.id);
        });
        return group(d.id, 2, d.title, d.native, t.lang, plural(books.length, 'book', 'books'), books);
      });
      const bookCount = t.divisions.reduce((n, d) => n + canon.booksOf(d).length, 0);
      nav.append(group(t.id, 1, t.title, t.native, t.lang, plural(bookCount, 'book', 'books'), divisions));
    }
    const lastBook = last ? canon.book(last.id) : undefined;
    const resume = last && lastBook
      ? h('a', { class: 'home__continue', href: placeHref(last) },
        h('span', { class: 'home__continue-label' }, 'Continue reading'),
        h('div', { class: 'home__continue-ref' }, placeLabel(last)),
        h('div', { class: 'home__continue-sub', lang: lastBook.lang, dir: 'auto' }, nativeChapter(lastBook, last.ch)))
      : null;
    const page = h('div', { class: 'page home route-fade' },
      h('h1', { class: 'home__title' },
        ...edition.masthead.map((m) => h('span', { class: m.lang === 'el' ? 'gr' : m.lang, lang: m.lang }, m.text)),
        edition.wording?.heading ?? 'Biblia Sacra'),
      h('p', { class: 'home__subtitle' }, edition.subtitle),
      h('div', { class: 'home__rule' }),
      accountLine(), resume, nav,
      h('div', { class: 'home__about' }, ...libraryNotices().map((n) => h('p', {}, n)), sourcesNote()));
    return h('div', {}, homeBar(), page);
  }

  /** Standalone edition only, under the masthead: who is signed in (the account screen has Sign out too), or the way to sign in. */
  function accountLine(): HTMLElement | null {
    if (!account) return null;
    const st = account.state();
    if (!st.signedIn) return h('p', { class: 'accountline', id: 'accountline' }, h('a', { href: '#/account' }, st.expired ? 'Your sign-in ended: sign in again' : 'Sign in to record what you read'));
    const out = h('button', { type: 'button', class: 'linklike', id: 'signout' }, 'Sign out');
    out.addEventListener('click', () => { void account.signOut(); });
    const waiting = deps.recorder.pending?.() ?? 0;
    return h('p', { class: 'accountline', id: 'accountline' }, `Signed in as ${st.email ?? 'your account'}`, st.offline ? ' (the service could not be reached; what you do is kept on this device)' : '', waiting ? ` · ${waiting} waiting to be sent` : '', ' · ', out);
  }

  function sourcesNote(): HTMLElement {
    if (au) {
      // the credit the licence asks for under every chapter (each work's edition, the digital source, the licence), and what the text is
      const licences = [...new Map(au.works.map((w) => [w.licenceUrl, w.licence])).entries()];
      const sources = [...new Map(au.works.map((w) => [w.source.url, w.source.repo])).entries()];
      return h('div', { class: 'sources' },
        `Text: ${au.author}, ${au.works.map((w) => `${w.title} (${w.editionShort})`).join(' and ')}, from the digital editions of ${au.publisher} (`,
        ...sources.flatMap(([url, repo], i) => [i ? ', ' : '', h('a', { href: url, target: '_blank', rel: 'noopener' }, repo)]), '), ',
        ...licences.flatMap(([url, name], i) => [i ? ', ' : '', h('a', { href: url, target: '_blank', rel: 'noopener license' }, name)]), '. ',
        'Corrected OCR of the printed volumes: errors remain. The division into sentences is the reader’s, not the edition’s. ',
        `Every word is read by the Go analyser for ${au.languageName}; nothing here has been reviewed by ${au.reviewer}. `,
        h('a', { href: '#/sources' }, 'Sources and limits'));
    }
    if (edition.translation) {
      const tr = edition.translation;
      const a = tr.attribution;
      return h('div', { class: 'sources' },
        `Text: ${a.title}, ${a.copyright}${a.licenceUrl ? ', ' : '. '}`,
        a.licenceUrl ? h('a', { href: a.licenceUrl, target: '_blank', rel: 'noopener license' }, a.licence) : null, a.licenceUrl ? ', from ' : 'From ',
        h('a', { href: a.source, target: '_blank', rel: 'noopener' }, a.sourceLabel.replace(/ \(.*\)$/, '')), '. ',
        a.notice ? `${a.notice} ` : '',
        'The verse wording is unchanged; the edition’s headings and notes are not shown. ',
        `Every word is read by the Go analyser for ${tr.languageName}; nothing here has been reviewed by a ${tr.languageName} scholar or a native speaker. `,
        h('a', { href: '#/sources' }, 'Sources and limits'));
    }
    return h('div', { class: 'sources' },
      'Texts: Miqra according to the Masorah (CC BY-SA 4.0, via Sefaria) with the Open Scriptures Hebrew Bible morphology (CC BY 4.0); The Greek New Testament: SBL Edition (CC BY 4.0) with MorphGNT (CC BY-SA 3.0). ',
      'Hebrew, Biblical Aramaic and Greek words are read by their respective Go analysers; nothing here has been reviewed by a Hebrew or Aramaic scholar, a classicist or a native speaker. ',
      h('a', { href: '#/sources' }, 'Sources and limits'));
  }

  // ── reader ──
  interface WordRef { lang: BibliaLang | 'arc'; book: string; ch: number; v: number; sentence: string; start: number; end: number; surface: string; varietyId: string; gold?: { lemmaId: string; code: string; source: string };
    /** 'title': a word of the superscription that stands before verse v (a Psalm title), not of the verse itself */
    part?: 'title';
    /** what the page prints for the word when that is more than the word the analyser reads (an author edition's supplement marks: "⟨ill⟩e" for "ille") */
    shown?: string;
    /** the citation the card names for the word when it is not chapter:verse (an author edition: "Confessions 1.1.1") */
    cite?: string }

  /** A Hebrew verse as the learner chose to see it: with everything, without the accents, or as consonants alone. The reader and the sample in Settings share it. */
  const shownHebrew = (t: string): string => hebrewDisplay === 'full' ? t : hebrewDisplay === 'niqqud' ? t.replace(/[֑-ֽֿ֯׀ׅׄ]/g, '') : consonantal(t).replace(/־/g, ' ');
  /** The analyser needs original word boundaries even where the consonants view visually joins maqaf-linked words. */
  const analysisHebrew = (t: string): string => hebrewDisplay === 'consonants' ? consonantal(t.replace(/־/g, ' ')) : shownHebrew(t);

  function renderHebrewVerse(info: BookInfo, ch: number, v: HeVerse, sites: LevelSite[]): HTMLElement {
    const text = shownHebrew(v.t);
    const sentence = analysisHebrew(v.t);
    const aramaic = verseIsAramaic(v, info.id, ch);
    const el = h('span', { class: `verse${aramaic ? ' aramaic' : ''}`, 'data-v': String(v.n) }, h('span', { class: 'vn' }, verseNumberText('he', v.n, verseNumberMode)));
    if (v.absent) { el.append(h('span', { class: 'mark' }, '(absent from this edition)')); return el; }
    // Tokenize the source text before applying the display setting: consonants view removes maqaf, which can visually join two source words.
    // Prefix lengths map each source-token span into the unchanged displayed string so every original token retains its own tap target.
    const toks = heAdapter.tokenize(v.t);
    const shownOffset = (offset: number): number => shownHebrew(v.t.slice(0, offset)).length;
    const analysisOffset = (offset: number): number => analysisHebrew(v.t.slice(0, offset)).length;
    const wordCount = toks.filter((t) => t.isWord).length;
    let wi = 0;
    let displayedAt = 0;
    for (const t of toks) {
      const start = shownOffset(t.start); const end = shownOffset(t.end);
      if (end <= start) continue;
      el.append(doc.createTextNode(text.slice(displayedAt, start)));
      const piece = text.slice(start, end);
      if (t.isWord) {
        const g = wordCount === v.w.length ? v.w[wi] : null;
        wi++;
        const lang: OriginalLanguage = languageOfHeToken(info.id, ch, v.n, g?.[1]);
        const varietyId = lang === 'arc' ? 'arc-bib' : 'he-bib';
        const gold = g ? { lemmaId: g[0].split('/').pop()!.replace(/\+$/, ''), code: g[1], source: 'Open Scriptures morphology' } : undefined;
        el.append(wordButton({ lang, book: info.id, ch, v: v.n, sentence, start: analysisOffset(t.start), end: analysisOffset(t.end), surface: piece, varietyId, ...(gold ? { gold } : {}) }, sites));
      } else el.append(doc.createTextNode(piece));
      displayedAt = end;
    }
    el.append(doc.createTextNode(text.slice(displayedAt)));
    if (v.pe) el.append(h('span', { class: 'mark' }, ' פ '));
    if (v.s) el.append(h('span', { class: 'mark' }, ' ס '));
    return el;
  }
  /** The whitespace between a token's end and the next non-space character (tokens drop whitespace; the text keeps it). */
  const nextStart = (text: string, from: number): number => { let i = from; while (i < text.length && /\s/u.test(text[i])) i++; return i; };

  function renderGreekVerse(info: BookInfo, ch: number, v: GrVerse, sites: LevelSite[]): HTMLElement {
    const text = greekVerseText(v);
    const el = h('span', { class: 'verse', 'data-v': String(v.n) }, h('span', { class: 'vn' }, verseNumberText('el', v.n, verseNumberMode)));
    // MorphGNT's reading of each word, by word order (its printed tokens with letters align one to one with the word tokens)
    const golds = v.w.filter((t) => /\p{L}/u.test(t[0]));
    const toks = elAdapter.tokenize(text);
    const wordCount = toks.filter((t) => t.isWord).length;
    let wi = 0;
    for (const t of toks) {
      const piece = text.slice(t.start, t.end);
      if (t.isWord) {
        const g = wordCount === golds.length ? golds[wi] : undefined;
        wi++;
        const gold = g ? { lemmaId: g[1].normalize('NFC'), code: `${g[2]}|${g[3] ?? ''}`, source: 'MorphGNT' } : undefined;
        el.append(wordButton({ lang: 'el', book: info.id, ch, v: v.n, sentence: text, start: t.start, end: t.end, surface: piece, varietyId: 'el-koi', ...(gold ? { gold } : {}) }, sites));
      } else el.append(doc.createTextNode(piece));
      el.append(doc.createTextNode(text.slice(t.end, nextStart(text, t.end))));
    }
    return el;
  }

  /**
   * The words of a translation's line as buttons (the edition's spacing and punctuation kept between them), cut by the language's analyser.
   * An author edition's supplement marks inside a word ("⟨ill⟩e") are printed as the corpus has them and taken out only for the analyser,
   * which reads the word whole ("ille"); every other edition's text is read as it stands.
   */
  function editionWords(el: HTMLElement, info: BookInfo, ch: number, v: number, text: string, sites: LevelSite[], part?: 'title', cite?: string): void {
    const lang = info.lang;
    const marks = au?.supplementMarks && (text.includes(au.supplementMarks[0]) || text.includes(au.supplementMarks[1])) ? withoutMarks(text, au.supplementMarks) : undefined;
    /** what the analyser reads: the text itself, or the text without the supplement marks */
    const read = marks ? marks.clean : text;
    // A word button is an atomic box to the browser, which may break a line on either side of it: a line could begin with the comma after a
    // word or end with the quotation mark before one. So a word and the punctuation touching it are kept together (span.wg, no break inside);
    // lines break only where the text has a space (or, in Thai, the zero-width space between words).
    let group: Node[] = [];
    const flush = (): void => {
      if (group.length > 1) el.append(h('span', { class: 'wg' }, ...group));
      else if (group.length === 1) el.append(group[0]);
      group = [];
    };
    const between = (s: string): void => {
      if (!s) return;
      const first = s.search(/[\s​]/);
      if (first < 0) { group.push(doc.createTextNode(s)); return; } // "अलग-अलग": the hyphen joins the two words
      let last = s.length - 1;
      while (!/[\s​]/.test(s[last])) last--;
      if (first > 0) group.push(doc.createTextNode(s.slice(0, first)));
      flush();
      el.append(doc.createTextNode(s.slice(first, last + 1)));
      if (last + 1 < s.length) group.push(doc.createTextNode(s.slice(last + 1)));
    };
    let at = 0;
    for (const t of adapterFor(lang).tokenize(read)) {
      if (!t.isWord) continue; // what lies between the words is kept as the text has it
      // where the word stands in the printed text: the same stretch, or, with supplement marks, the stretch with the marks that touch it
      const [from, to] = marks ? marks.shown(t.start, t.end) : [t.start, t.end];
      between(text.slice(at, from));
      const surface = read.slice(t.start, t.end);
      const shown = text.slice(from, to);
      group.push(wordButton({ lang, book: info.id, ch, v, sentence: read, start: t.start, end: t.end, surface, varietyId: '', ...(part ? { part } : {}), ...(shown !== surface ? { shown } : {}), ...(cite ? { cite } : {}) }, sites));
      at = to;
    }
    between(text.slice(at));
    flush();
  }

  /** The number the edition itself prints at a unit of an author edition (a section of the Confessiones), in the numerals the learner chose. */
  const editionNumberText = (lang: BibliaLang, label: string, mode: VerseNumberMode): string =>
    /^\d{1,4}$/.test(label) ? verseNumberText(lang, Number(label), mode) : mode === 'hidden' ? '' : label;

  /**
   * A translation's verse: its superscription first when it has one (a Psalm title, a letter of Psalm 119), then the verse with its number.
   * An author edition's unit is a sentence: the reader's own label first when it has one ("Praefatio": not the edition's text, not tappable),
   * then the chapter's printed heading as the superscription, then the sentence. Its number `n` is the reader's and is not shown: the
   * edition's own number (`s`, a section of the Confessiones) is shown where the unit has one, and nothing where it has none.
   */
  function renderEditionVerse(info: BookInfo, ch: number, v: TextVerse, sites: LevelSite[], cite?: string): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (au && v.h) out.push(h('span', { class: 'reader-label', 'data-label': v.h, title: `A label of ${appName}, not of the edition` }, v.h));
    if (v.d) {
      const title = h('span', { class: 'verse superscription', 'data-v': String(v.n), 'data-part': 'title' });
      editionWords(title, info, ch, v.n, v.d, sites, 'title', cite);
      out.push(title);
    }
    const number = au ? (v.s !== undefined ? h('span', { class: 'vn' }, editionNumberText(info.lang, v.s, verseNumberMode)) : null) : h('span', { class: 'vn' }, verseNumberText(info.lang, v.n, verseNumberMode));
    const el = h('span', { class: 'verse', 'data-v': String(v.n) }, number);
    editionWords(el, info, ch, v.n, v.t, sites, undefined, cite);
    out.push(el);
    return out;
  }

  function wordButton(ref: WordRef, sites: LevelSite[]): HTMLElement {
    const b = h('button', { type: 'button', class: 'word', lang: ref.lang }, ref.shown ?? ref.surface);
    b.addEventListener('click', () => { void lookup(ref, b); });
    // every word's site is kept (it is cheap), levels or not: a tap needs its verse's other words for the exposure event
    const site: LevelSite = { el: b, lang: ref.lang, sentence: ref.sentence, start: ref.start, end: ref.end, surface: ref.surface, varietyId: ref.varietyId, ...(ref.gold ? { gold: { lemmaId: ref.gold.lemmaId, code: ref.gold.code } } : {}) };
    siteByEl.set(b, site);
    if (levels) sites.push(site);
    return b;
  }

  /** The exposure of a verse: one EncounterRecorded, the first time a word of the verse is tapped this session, for the unit ids of the verse's other words. */
  function verseExposure(ref: WordRef, button: HTMLElement, tappedIds: string[], base: { identity: Identity; version: string; sessionId: string; now: Date; language: LanguageEvidenceInfo }): GoEvent | undefined {
    const exposureKey = `${ref.lang}|${ref.varietyId}|${ref.book}.${ref.ch}.${ref.v}${ref.part === 'title' ? '.title' : ''}`;
    if (verseExposed.has(exposureKey)) return undefined;
    const verseEl = button.closest('.verse');
    if (!verseEl) return undefined;
    const sites: LevelSite[] = [];
    for (const w of verseEl.querySelectorAll<HTMLElement>('button.word')) { const s = siteByEl.get(w); if (s && s.lang === ref.lang && s.varietyId === ref.varietyId) sites.push(s); }
    if (!sites.length) return undefined;
    verseExposed.add(exposureKey);
    const readings: NonNullable<Parameters<typeof unitIdsOfSite>[1]> = new Map();
    const own = new Set(tappedIds);
    const ids = new Set<string>();
    for (const s of sites) for (const id of unitIdsOfSite(s, readings)) if (!own.has(id)) ids.add(id);
    if (!ids.size) return undefined;
    return buildEncounterEvent({ languageId: ref.lang, itemIds: [...ids], readerId: READER_ID, identity: base.identity, version: base.version, sessionId: base.sessionId, now: base.now, language: base.language, surface: 'biblia-reading', tokenCount: sites.length, contextKind: 'sentence' });
  }

  /**
   * The deeper sections of the card from the analyser alone: Biblia has no dictionary service, but its form indexes can list the lemma's attested forms and
   * the word's parts. Where a dictionary's senses and origin would go, the card says that none is carried here and where the meanings do come from.
   */
  function localEnrichment(adapter: LanguageAdapter, lang: string, model: CardModel): EnrichmentView {
    const hint = { features: Object.fromEntries(model.features.map((f) => [f.key, f.value])), surface: model.surface };
    const paradigm = model.lemma && model.pos ? buildParadigm(adapter, lang, model.lemma, model.pos as PartOfSpeech, undefined, hint) : undefined;
    return {
      state: 'ready', paradigm, selected: selectedCellKeys(adapter, paradigm, hint.features, model.surface),
      structure: structureOf(undefined, adapter, model.lemma ?? model.surface.trim(), model.pos, model.surface, hint.features, { languageId: lang }),
      noDictionary: `${appName} does not carry full dictionary entries, so no further senses or word history are listed here. The meanings above come from the lexicon data of the analyser, named under "view sources".`,
    };
  }

  async function lookup(ref: WordRef, button: HTMLElement): Promise<void> {
    if (!hasAnalyser(ref.lang)) { showNotice(`The GoLearn parser does not list ${LANGUAGE_NAME[ref.lang]} on this build; nothing can be looked up.`); return; }
    clearSelection();
    selectedButton = button; button.classList.add('sel');
    if (listPending && listReady) {
      // the word list is still arriving: the tap waits for it rather than read the word from the seed list alone (and record it so)
      const waiting = `Loading the ${LANGUAGE_NAME[ref.lang]} word list…`;
      showNotice(waiting);
      await listReady;
      if (noticeEl?.textContent === waiting) noticeEl.setAttribute('hidden', '');
      if (selectedButton !== button || !button.isConnected) return; // another word was tapped meanwhile, or the page was left
    }
    const direction = ref.lang === 'he' || ref.lang === 'arc' ? 'rtl' : 'ltr';
    let model: CardModel;
    try {
      model = parseSelection({ surface: ref.surface, languageId: ref.lang, context: { kind: 'sentence', confidence: 1, sentence: ref.sentence, selStart: ref.start, selEnd: ref.end, direction, ...(ref.varietyId ? { varietyId: ref.varietyId } : {}), references: [`${ref.book}.${ref.ch}.${ref.v}`], ...(ref.gold ? { gold: ref.gold } : {}) } });
    } catch (e) { showNotice(`This word could not be parsed: ${e instanceof Error ? e.message : String(e)}`); return; }
    const r = button.getBoundingClientRect();
    const anchor: PopupAnchor = { rect: { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, viewport: { width: win.innerWidth, height: win.innerHeight }, rtl: direction === 'rtl', source: 'range' };
    const identity = await deps.recorder.identity(ref.lang, ref.varietyId);
    const now = deps.now();
    let ictx: InteractionContext | undefined;
    if (identity) {
      const base = { card: model, readerId: READER_ID, identity, version: APP_VERSION, sessionId, now, direction, language: { languageId: ref.lang, ...(ref.varietyId ? { varietyId: ref.varietyId } : {}), basis: 'override' as const, confidence: 1, source: `biblia:${ref.book}.${ref.ch}.${ref.v}` } };
      const selection = buildSelectionEvent(base);
      ictx = { ...base, selectionEventId: selection.id };
      const events: GoEvent[] = [selection];
      const exposure = verseExposure(ref, button, model.itemIds, base);
      if (exposure) events.push(exposure);
      void deps.recorder.record(events).then((r2) => { if (!r2.ok) showNotice(`Could not record this lookup: ${r2.message ?? 'unknown reason'}.`); else if (r2.message) showNotice(r2.message); });
      const site = siteByEl.get(button);
      if (levels && site) { levels.learn(site, model.itemIds); levels.met(model.itemIds); }
    }
    // the card opens showing how well the word is known (the level the page paints on it: the learner's own mark first, else the service's
    // rows; a word still New is Seen from this tap, which is the only state the tap itself changes) and follows it while open, so the rows
    // fetched after the tap, or a mark made on another device, show on the card without reopening it
    const profileNow = (): Partial<CardView> | undefined => {
      const p = levels?.profileOf(button);
      if (!p) return undefined;
      return { profile: { state: p.level ? 'ready' : 'loading', weak: [], ...(p.level ? { level: p.level } : {}), ...(p.encounters !== undefined ? { encounters: p.encounters } : {}) } };
    };
    offCardLevel?.();
    offCardLevel = levels?.subscribe(() => {
      if (selectedButton !== button) return;
      const p = profileNow();
      if (p) card.update(p);
    });
    card.show(model, anchor, {
      view: {
        languageName: `${LANGUAGE_NAME[ref.lang]} · ${ref.cite ?? `${canon.refLabel(ref.book, ref.ch)}:${ref.v}`}`,
        ...(profileNow() ?? {}),
        // "view sources": the analyser's own sources for this language (the Open Scriptures morphology, MorphGNT, the Wiktionary tables, the rules)
        sources: Object.values(adapterFor(ref.lang).sources ?? {}).map((s) => ({ label: s.label, ...(s.licence ? { licence: s.licence } : {}) })),
        enrichment: localEnrichment(adapterFor(ref.lang), ref.lang, model),
      },
      actions: {
        onLayer: (layer) => { if (ictx) void deps.recorder.record([buildAssistanceEvent({ ...ictx, now: deps.now() }, layer as ExpandedLayer)]).then((r2) => { if (!r2.ok) showNotice(`Could not record this: ${r2.message ?? 'unknown reason'}.`); }); },
        onRate: (mark) => {
          if (!ictx) { showNotice(deps.recorder.reason ?? 'Nothing is recorded here.'); return; }
          const when = deps.now();
          levels?.mark(model.itemIds, mark as KnowledgeLevel, when.toISOString()); // the word is repainted at once, before the service has answered
          void deps.recorder.record([buildMarkEvent({ ...ictx, now: when }, mark as KnowledgeLevel)]).then((r2) => {
            if (!r2.ok) levels?.forget(model.itemIds);
            else if (r2.message) showNotice(r2.message);
            card.update({ rated: r2.ok ? mark : undefined, correction: r2.ok ? { state: 'idle' } : { state: 'error', message: `Could not save that: ${r2.message ?? 'unknown reason'}. Try again.` } });
          });
        },
      },
    });
  }

  let noticeEl: HTMLElement | undefined;
  function showNotice(text: string): void {
    if (!noticeEl) return;
    noticeEl.textContent = text;
    noticeEl.removeAttribute('hidden');
  }

  /** While signed in (standalone edition): what the marks on the words mean. */
  function levelLegend(): HTMLElement | null {
    if (!levels || !account?.state().signedIn) return null;
    const item = (level: string, label: string): HTMLElement => h('span', { class: 'legend-item' }, h('span', { class: 'swatch', 'data-level': level }, edition.swatch), ` ${label}`);
    return h('div', { class: 'legend', id: 'level-legend' }, 'How well you know each word: ', item('new', 'New'), ' · ', item('seen', 'Seen'), ' · ', item('recognized', 'Recognized'), ' · ', item('familiar', 'Familiar'), '; known words carry no mark.');
  }

  async function renderReader(bookId: string, ch: number, v?: string): Promise<HTMLElement> {
    const info = canon.book(bookId);
    if (!info || !canon.validRef(bookId, ch)) {
      return h('div', {}, plainBar(appName), h('div', { class: 'screen' }, h('h1', {}, 'Not found'),
        h('div', { class: 'notice err' }, info ? `${info.en} has ${info.verses.length} chapters; there is no chapter ${ch}.` : `No book called “${bookId}”.`),
        h('p', {}, info ? h('a', { class: 'btn', href: `#/read/${info.id}/1` }, `${info.en} 1`) : null, info ? ' ' : null, h('a', { class: 'btn', href: '#/' }, 'Library'))));
    }
    // arriving records the chapter (and the verse the address names); reading on moves it verse by verse (watchPlace, in render)
    places.save(bookId, ch, v);
    let book: AnyBook;
    try { book = await texts.loadBook(info.lang, bookId); } catch (e) {
      return h('div', {}, plainBar(canon.refLabel(bookId, ch)), h('div', { class: 'screen' }, h('div', { class: 'notice err' }, `The text could not be loaded (${e instanceof Error ? e.message : String(e)}).${au ? '' : ' Run npm run biblia:import to copy the texts from the Biblia app.'}`)));
    }
    const chapter = book.chapters[ch - 1];
    const prev = canon.adjacent(bookId, ch, -1);
    const next = canon.adjacent(bookId, ch, 1);
    /** The reader's footer: PREVIOUS and NEXT with the chapter names; in Hebrew the bar runs right to left, as the text does. */
    const navButton = (dir: 'Previous' | 'Next', to: { book: string; ch: number } | undefined): HTMLElement => {
      const cls = `reader__nav-btn${dir === 'Next' ? ' reader__nav-btn--next' : ''}`;
      const body = [h('span', { class: 'reader__nav-dir' }, dir), h('span', { class: 'reader__nav-cite' }, to ? canon.refLabel(to.book, to.ch) : '')];
      return to ? h('a', { href: `#/read/${to.book}/${to.ch}`, class: cls, rel: dir === 'Next' ? 'next' : 'prev' }, ...body) : h('span', { class: `${cls} is-disabled`, 'aria-disabled': 'true' }, ...body);
    };
    const nav = h('nav', { class: 'reader__nav', 'aria-label': 'Chapters' }, h('div', { class: 'reader__nav-inner', dir: info.lang === 'he' ? 'rtl' : 'ltr' }, navButton('Previous', prev), navButton('Next', next)));
    const sites: LevelSite[] = [];
    const prose = h('div', { class: `prose${POETRY.has(bookId) ? ' poetry' : ''}`, lang: info.lang, dir: info.lang === 'he' ? 'rtl' : 'ltr' });
    const chapterNotes: string[] = [];
    let aramaicVerses = 0;
    if (book.lang === 'he') {
      const verses = (chapter as { verses: HeVerse[] }).verses;
      if (indexes.modernHe) {
        const keys: string[] = [];
        for (const v of verses) for (const t of heAdapter.tokenize(v.t)) if (t.isWord) keys.push(t.normalized);
        const r = await indexes.modernHe.ensure(keys);
        if (r.failed.length) chapterNotes.push(`${r.failed.length} of the Modern Hebrew shards this chapter needs could not be loaded (${r.failed[0][1]}); the Variants tab shows less for those words.`);
      }
      for (const v of verses) { if (verseIsAramaic(v, info.id, ch)) aramaicVerses++; prose.append(renderHebrewVerse(info, ch, v, sites), doc.createTextNode(' ')); if (v.pe) prose.append(h('span', { class: 'para-break', 'aria-hidden': 'true' })); }
    } else if (isTextLang(book.lang)) {
      // the edition's paragraphs as Biblia shows the Masoretic ones: a break before the verse that begins one
      // an author edition: what the card cites for a word is the edition's own reference (book.chapter, with the section where the edition
      // numbers one, or the preface), never the reader's sentence number
      let section: string | undefined;
      let preface = false;
      for (const v of (chapter as { verses: TextVerse[] }).verses) {
        if (v.p) prose.append(h('span', { class: 'para-break', 'aria-hidden': 'true' }));
        // a line the edition begins anew (a line of verse it quotes): the stylesheet keeps the break (white-space: pre-line)
        if (au && v.l) prose.append(doc.createTextNode('\n'));
        if (au) {
          if (v.h !== undefined) { preface = v.h === PREFACE_LABEL; section = undefined; }
          if (v.s !== undefined) section = v.s;
        }
        const cite = au ? (preface && info.cite !== undefined ? `${info.cite}pr` : `${canon.refLabel(bookId, ch)}${section !== undefined ? `.${section}` : ''}`) : undefined;
        prose.append(...renderEditionVerse(info, ch, v, sites, cite), doc.createTextNode(' '));
      }
    } else {
      const verses = (chapter as { verses: GrVerse[] }).verses;
      // the Ancient Greek tables are sharded: fetch the shards this chapter's words live in, so Attic and Homeric readings are on the card
      if (indexes.ancient) {
        const keys: string[] = [];
        for (const v of verses) for (const t of elAdapter.tokenize(greekVerseText(v))) if (t.isWord) keys.push(t.normalized);
        const r = await indexes.ancient.ensure(keys);
        if (r.failed.length) chapterNotes.push(`${r.failed.length} of the Ancient Greek shards this chapter needs could not be loaded (${r.failed[0][1]}); the Variants tab shows less for those words.`);
        if (indexes.modernEl) { const m = await indexes.modernEl.ensure(keys); if (m.failed.length) chapterNotes.push(`${m.failed.length} of the Modern Greek shards this chapter needs could not be loaded (${m.failed[0][1]}).`); }
      }
      for (const v of verses) prose.append(renderGreekVerse(info, ch, v, sites), doc.createTextNode(' '));
    }
    const period = tr && info.lang === tr.lang
      ? tr.readAs
      : info.lang === 'he'
      ? (aramaicVerses ? `Read as Biblical Hebrew; ${aramaicVerses} verse${aramaicVerses === 1 ? '' : 's'} of this chapter are Biblical Aramaic (marked) and are read as Aramaic.` : 'Read as Biblical Hebrew (the Masoretic text, with its cantillation).')
      : `Read as Koine Greek (the Greek New Testament)${indexes.ancient ? `; the Attic and Homeric tables are loaded for this chapter's words (${indexes.ancient.loaded().length} shards in memory)` : ''}.`;
    noticeEl = h('div', { class: 'notice', role: 'status', hidden: '' });
    const chapters = info.verses.length;
    const header = h('header', { class: 'reader__header' },
      h('div', { class: 'reader__header-inner' },
        iconLink('#/', 'Library', 'back'),
        h('div', { class: 'reader__headbtn' },
          h('span', { class: 'reader__crumb' }, `${info.en} · ${ch} / ${chapters}`),
          h('span', { class: `reader__chapter${info.lang === 'he' ? '' : ' reader__chapter--ltr'}`, lang: info.lang, dir: info.lang === 'he' ? 'rtl' : 'ltr' }, nativeChapter(info, ch))),
        h('div', { class: 'topbar__spacer' }),
        iconLink('#/settings', 'Reading settings', 'type')),
      h('div', { class: 'reader__progress' }, h('span', { style: `width:${((ch / chapters) * 100).toFixed(2)}%` })));
    const column = h('div', { class: 'reader__col' },
      h('div', { class: 'reader__title' }, canon.refLabel(bookId, ch)),
      h('div', { class: 'period' }, period), levelLegend(),
      ...[...readerNotices(), ...chapterNotes].map((n) => h('div', { class: 'notice' }, n)),
      prose, noticeEl,
      h('div', { class: 'reader__end' }, sourcesNote()));
    const view = h('div', { class: `reader reader--${info.lang}` }, header, column, nav);
    sitesOfView.set(view, sites);
    return view;
  }

  // ── settings and sources, in GoReview's design: the centred column, the title with its rule, cards with a tracked-capitals kicker ──
  /** A card: a section whose h2 is the kicker. */
  const kickerCard = (id: string, title: string, ...children: Child[]): HTMLElement => h('section', { class: 'card', id, 'aria-labelledby': `${id}-h` }, h('h2', { id: `${id}-h` }, title), ...children);
  const para = (text: string, cls?: string): HTMLElement => h('p', cls ? { class: cls } : {}, text);

  /** A group of pill buttons, one pressed. */
  function pills<T extends string>(label: string, options: ReadonlyArray<readonly [T, string]>, current: T, onPick: (v: T) => void): HTMLElement {
    const wrap = h('div', { class: 'pills', role: 'group', 'aria-label': label });
    const buttons = options.map(([value, text]) => {
      const b = h('button', { type: 'button', class: 'pill', 'aria-pressed': String(value === current), 'data-value': value }, text);
      b.addEventListener('click', () => { onPick(value); for (const x of buttons) x.setAttribute('aria-pressed', String(x === b)); });
      return b;
    });
    wrap.append(...buttons);
    return wrap;
  }
  const labelled = (caption: string, control: HTMLElement): HTMLElement => h('div', { class: 'field' }, h('span', { class: 'cap' }, caption), control);
  function slider(id: string, caption: string, min: number, max: number, step: number, value: number, format: (n: number) => string, onInput: (n: number) => void): HTMLElement {
    const input = h('input', { type: 'range', id, min: String(min), max: String(max), step: String(step), value: String(value), 'aria-valuetext': format(value) }) as HTMLInputElement;
    const out = h('span', { class: 'slider__value', 'aria-hidden': 'true' }, format(value));
    input.addEventListener('input', () => {
      const n = Number(input.value);
      out.textContent = format(n);
      input.setAttribute('aria-valuetext', format(n));
      onInput(n);
    });
    return h('div', { class: 'field field--slider' }, h('label', { class: 'cap', for: id }, caption, out), input);
  }
  function toggle(id: string, text: string, help: string | undefined, checked: boolean, onChange: (on: boolean) => void): HTMLElement {
    const input = h('input', { type: 'checkbox', id, role: 'switch' }) as HTMLInputElement;
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));
    return h('label', { class: 'toggle' }, input, h('span', {}, text, help ? h('span', { class: 'help' }, ` ${help}`) : null));
  }

  /**
   * #/settings, simpler (the owner, 2026-11-25): a live sample of the reading text at the top, then plain groups with no box inside a box.
   *   Text      the reading sizes and the line spacing, as sliders with their values (kept as they were: the owner likes their accessibility), and the theme
   *   Verses    the Hebrew marks (the original edition only) and the verse numbers
   *   the familiarity marks, a switch shown only while signed in (they exist only then)
   *   About Biblia, one row to #/about (offline reading, sources and licences, the legal pages); Reset to defaults, a quiet link
   * Every choice shows in the sample at once, so nothing needs a "takes effect the next time you open a chapter".
   */
  function renderSettings(): HTMLElement {
    // the sample: the first verse of each language this edition reads, set as the reader sets it (the same classes, so the same sizes, spacing and numerals)
    const sample = h('div', { class: 'reader settings-sample', id: 'settings-sample', role: 'group', 'aria-label': 'Sample of the reading text' });
    const paintSample = (): void => {
      sample.replaceChildren(...edition.langs.map((lang) => h('div', { class: 'prose', lang, dir: lang === 'he' ? 'rtl' : 'ltr' },
        h('span', { class: 'verse', 'data-v': '1' }, h('span', { class: 'vn' }, verseNumberText(lang, 1, verseNumberMode)), lang === 'he' ? shownHebrew(SAMPLE_VERSE.he) : SAMPLE_VERSE[lang]))));
    };
    paintSample();

    const group = (id: string, title: string, ...rows: Child[]): HTMLElement =>
      h('section', { class: 'settings-group', id, 'aria-labelledby': `${id}-h` }, h('h2', { id: `${id}-h` }, title), ...rows);
    const row = (...children: Child[]): HTMLElement => h('div', { class: 'settings-row' }, ...children);
    const sliderRow = (...children: Child[]): HTMLElement => h('div', { class: 'settings-row settings-row--slider' }, ...children);

    const text = group('settings-text', 'Text',
      ...(tr
        ? [sliderRow(slider(`set-${trName}-size`, `${tr.languageName} text size`, 16, 40, 1, textSize, (n) => `${n} px`, (n) => { textSize = n; setPref(sizePref, String(n)); applyPrefs(); }))]
        : [sliderRow(slider('set-hebrew-size', 'Hebrew text size', 18, 44, 1, hebrewSize, (n) => `${n} px`, (n) => { hebrewSize = n; setPref('hebrewSize', String(n)); applyPrefs(); })),
          sliderRow(slider('set-greek-size', 'Greek text size', 16, 36, 1, greekSize, (n) => `${n} px`, (n) => { greekSize = n; setPref('greekSize', String(n)); applyPrefs(); }))]),
      sliderRow(slider('set-line-height', 'Line spacing', 1.4, 2.6, 0.05, lineHeight, (n) => n.toFixed(2), (n) => { lineHeight = n; setPref('lineHeight', String(n)); applyPrefs(); })),
      row(labelled('Theme', pills<Theme>('Theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], theme, (v) => { theme = v; setPref('theme', v); applyPrefs(); }))));

    const numbersLabel = edition.wording?.numbers ?? 'Verse numbers';
    const verses = group('settings-verses', edition.wording?.numbersGroup ?? (tr ? 'Verses' : 'Hebrew and verses'),
      tr ? null : row(labelled('Hebrew marks', pills<HebrewDisplay>('Hebrew marks', [['full', 'All'], ['niqqud', 'Vowels'], ['consonants', 'None']], hebrewDisplay, (d) => { hebrewDisplay = d; setPref('hebrewDisplay', d); paintSample(); }))),
      row(labelled(numbersLabel, pills<VerseNumberMode>(numbersLabel, [...(edition.nativeNumeralsLabel ? [['native', edition.nativeNumeralsLabel] as const] : []), ['decimal', '1, 2, 3'], ['hidden', 'None']], verseNumberMode, (mode) => { verseNumberMode = mode; setPref('verseNumbers', mode); applyPrefs(); paintSample(); }))));

    // the marks of how well a word is known exist only with an account and only while signed in: the switch is shown only then
    const marks = account?.state().signedIn
      ? group('settings-marks', 'Your words', row(toggle('set-level-marks', 'Mark words by familiarity', undefined, levelMarks, (on) => { levelMarks = on; setPref('levelMarks', on ? 'on' : 'off'); applyPrefs(); })))
      : null;

    const about = h('a', { class: 'settings-about', id: 'settings-about', href: '#/about' },
      h('span', { class: 'settings-about__copy' },
        h('span', { class: 'settings-about__title' }, `About ${appName}`),
        h('span', { class: 'settings-about__subtitle' }, 'Offline reading, sources and licences')),
      h('span', { class: 'settings-about__arrow' }, icon('chevronRight')));

    const reset = h('button', { type: 'button', class: 'linklike', id: 'settings-reset' }, 'Reset to defaults');
    reset.addEventListener('click', () => {
      for (const name of [...PREF_NAMES, ...(tr ? [sizePref] : [])]) { try { deps.storage?.removeItem(key(name)); } catch { /* storage blocked */ } }
      hebrewDisplay = 'full'; theme = 'auto'; hebrewSize = READING_DEFAULTS.hebrewSize; greekSize = READING_DEFAULTS.greekSize; textSize = tr?.size ?? 0; lineHeight = READING_DEFAULTS.lineHeight; verseNumberMode = edition.verseNumbers; levelMarks = true;
      applyPrefs();
      void render();
    });

    return h('div', { class: 'settings' }, plainBar(appName, 'settings'),
      h('div', { class: 'screen' }, h('h1', {}, 'Settings'), sample, text, verses, marks, about, h('p', { class: 'settings-reset' }, reset)));
  }

  /** #/about: what Settings used to carry in two drop-downs and a footer, on one page: offline reading, the sources and licences, the legal pages. */
  function renderAbout(): HTMLElement {
    const installed = !!doc.querySelector('meta[name="biblia-edition"]');
    const waiting = deps.recorder.pending?.() ?? 0;
    const section = (id: string, title: string, ...children: Child[]): HTMLElement =>
      h('section', { class: 'settings-group', id, 'aria-labelledby': `${id}-h` }, h('h2', { id: `${id}-h` }, title), ...children);
    const offline = section('about-offline', 'Offline reading',
      para(installed
        ? 'This installed edition keeps the app itself after your first visit. Each chapter, lexicon file, and dictionary shard is available offline after you open it once. Chapters you have not opened yet need a connection.'
        : 'This edition loads each chapter from the connection where it was opened. It is not installed for offline use.'),
      para(`Also kept on this device by this page: your place (the ${unitOne} you last read in each book), which parts of the library are open, and your settings${account ? `, and the sign-in${waiting ? `, with ${waiting} lookup${waiting === 1 ? '' : 's'} and mark${waiting === 1 ? '' : 's'} not yet sent` : ''}` : ''}.`, 'muted'));
    const sources = section('about-sources', 'Sources and licences', sourcesNote(),
      para(tr ? `Type: ${tr.typeNote}` : 'Type: EB Garamond (Latin and Greek) and Frank Ruhl Libre (Hebrew), under the SIL Open Font License 1.1, copied with their licences.', 'muted'),
      h('p', { class: 'muted' },
        h('a', { href: './fonts/EB-Garamond-OFL.txt', target: '_blank', rel: 'noopener', id: 'link-ofl-garamond' }, 'EB Garamond licence'),
        ...(tr
          ? (tr.fontLicence ? [' · ', h('a', { href: tr.fontLicence.href, target: '_blank', rel: 'noopener', id: 'link-ofl-edition' }, tr.fontLicence.label)] : [])
          : [' · ', h('a', { href: './fonts/frank-ruhl-libre-OFL.txt', target: '_blank', rel: 'noopener', id: 'link-ofl-frank' }, 'Frank Ruhl Libre licence')])));
    // the sources note above already leads to "Sources and limits"; the foot holds the legal pages, which exist only with an account
    const links = account ? h('nav', { class: 'settings-links', 'aria-label': 'Legal pages' },
      h('a', { href: '#/terms/about' }, 'Terms'), ' · ', h('a', { href: '#/privacy/about' }, 'Privacy')) : null;
    return h('div', { class: 'settings about' }, plainBar(appName, undefined, '#/settings'),
      h('div', { class: 'screen' }, h('h1', {}, 'About'), offline, sources, links));
  }
  function renderSources(): HTMLElement {
    if (au) {
      // an author edition: per work the edition, the digital source with its revision, the licence and the changes; then what the text is, plainly
      const ln = au.languageName;
      return h('div', {}, plainBar(appName), h('div', { class: 'screen' }, h('h1', {}, 'Sources and limits'),
        kickerCard('sources-list', 'Text and analysis',
          h('ul', {},
            ...au.works.map((w) => h('li', { 'data-work': w.id }, `${w.title} — ${w.english}. ${w.edition}. Digital source: `,
              h('a', { href: w.source.url, target: '_blank', rel: 'noopener' }, w.source.repo), ` (${au.publisher}), ${w.source.file}, commit ${w.source.commit}. Licence: `,
              h('a', { href: w.licenceUrl, target: '_blank', rel: 'noopener license' }, w.licence), `. Changes: ${w.changes}`)),
            h('li', { id: 'sources-reader-changes' }, `${au.readerChanges} ${appName}’s text files are shared under the same licence.`),
            h('li', {}, `Every word is read by the Go analyser for ${ln} (adapter-${au.lang}), the same one GoLearn uses on ${ln} web pages, with its word list and rules; lookups and marks go to your ${ln} enrolment, where GoReview finds them.`))),
        kickerCard('sources-limits', 'Limits',
          h('ul', { id: 'sources-facts' }, ...au.facts.map((f) => h('li', {}, f))),
          languageMeta(au.lang)?.experimental ? para(languageMeta(au.lang)!.experimental!) : null,
          para('A word the analyser does not know shows no meaning. No dictionary panel, no search and no vocabulary list (GoReview shows the vocabulary).')),
        kickerCard('sources-type', 'Type',
          para(au.typeNote, 'muted')),
        h('p', {}, h('a', { class: 'btn', href: '#/' }, 'Library'))));
    }
    if (edition.translation) {
      const tr = edition.translation;
      const a = tr.attribution;
      const ln = tr.languageName;
      return h('div', {}, plainBar('Biblia'), h('div', { class: 'screen' }, h('h1', {}, 'Sources and limits'),
        kickerCard('sources-list', 'Text and analysis',
          h('ul', {},
            h('li', {}, `${a.title} — ${a.english}. ${a.copyright}. Licence: `,
              a.licenceUrl ? h('a', { href: a.licenceUrl, target: '_blank', rel: 'noopener license' }, a.licence) : a.licence, '. Source: ',
              h('a', { href: a.source, target: '_blank', rel: 'noopener' }, a.sourceLabel), `, ${a.sourceDate}.`),
            a.notice ? h('li', {}, a.notice) : null,
            h('li', {}, `Changes: ${a.changes}${a.shareAlike ? " Biblia's text files are shared under the same licence." : ''}`),
            h('li', {}, `Every word is read by the Go analyser for ${ln} (adapter-${tr.lang}), the same one GoLearn uses on ${ln} web pages, with its word list and rules; lookups and marks go to your ${ln} enrolment, where GoReview finds them.`))),
        kickerCard('sources-limits', 'Limits',
          // GoLearn's own word on its analyser for this language, when it marks it experimental (Thai and German, 2026-11)
          languageMeta(tr.lang)?.experimental ? para(languageMeta(tr.lang)!.experimental!) : null,
          para(`Nothing here has been reviewed by a ${ln} scholar or a native speaker; a word the analyser does not know shows no meaning. No dictionary panel, no search and no vocabulary list (GoReview shows the vocabulary). The ${ln} names of the library’s divisions were written for this app and await review; the book names are the edition’s own.${edition.id === 'hi' || edition.id === 'th' ? ' The Psalm titles stand before verse 1, as the edition prints them.' : ''}`)),
        kickerCard('sources-type', 'Type',
          para(tr.typeNote, 'muted')),
        h('p', {}, h('a', { class: 'btn', href: '#/' }, 'Library'))));
    }
    return h('div', {}, plainBar('Biblia'), h('div', { class: 'screen' }, h('h1', {}, 'Sources and limits'),
      kickerCard('sources-list', 'Texts and analysis',
        h('ul', {},
          h('li', {}, 'Tanakh text: Miqra according to the Masorah (מקרא על פי המסורה), ed. Dovi, Hebrew Wikisource — CC BY-SA 4.0, via the Sefaria API; morphology: Open Scriptures Hebrew Bible (CC BY 4.0); glosses: BDB, Strong’s, the Open Scriptures lexical index (public domain).'),
          h('li', {}, 'Greek New Testament: The Greek New Testament: SBL Edition (Michael W. Holmes, ed.; SBL / Logos, 2010) — CC BY 4.0; analysis: MorphGNT (CC BY-SA 3.0); glosses: Dodson, Abbott-Smith, Strong’s (public domain); Septuagint counts: lxx-morph.'),
          h('li', {}, 'Both copied from the owner’s Biblia app’s data build (npm run biblia:import). None of that app’s parsing code is used: Hebrew and Greek words are read by adapter-he and adapter-el, and Aramaic words by adapter-arc using the edition’s OSHB language codes; the full Hebrew and Greek indexes (loaded here when built) extend their compiled cores.'))),
      kickerCard('sources-limits', 'Limits',
        para('No dictionary panel yet (BDB / Abbott-Smith entries are not shown); no search, no vocabulary list (GoReview shows the vocabulary); a form the Bible reads two ways shows both, the commoner first; nothing has been reviewed by a Hebrew scholar, a classicist or a native speaker; no voice exists for Biblical Hebrew or Koine Greek.')),
      kickerCard('sources-type', 'Type',
        para('EB Garamond (Latin and Greek) and Frank Ruhl Libre (Hebrew), SIL Open Font License 1.1.', 'muted')),
      h('p', {}, h('a', { class: 'btn', href: '#/' }, 'Library'))));
  }

  // ── router ──
  // The hash rendered last. `go()` renders at once; the browser then fires `hashchange` for the same hash asynchronously, and that second
  // render must not happen: it would replace the page, drop the selection and dismiss a card opened in between.
  let renderedHash = '';
  let stopWatch: () => void = () => {};
  /** True for the first render only: the page being loaded (or reloaded), not a move inside the app. */
  let opening = true;
  async function render(): Promise<void> {
    const hash = win.location.hash || '#/';
    renderedHash = hash;
    stopWatch(); stopWatch = () => {};
    const m = /^#\/?([a-z]*)(?:\/([^/]+))?(?:\/(\d+))?/.exec(hash);
    const id = m?.[1] ?? '';
    try { if (card.isOpen()) card.dismiss('escape'); } catch { /* no card */ }
    clearSelection();
    let view: HTMLElement;
    let readRef: { bookId: string; ch: number; v?: string } | undefined;
    if (id === 'read' && m?.[2]) {
      route = `read/${m[2]}/${m[3] ?? '1'}`;
      // a book not read yet this session has to be fetched: past a moment's wait the open book turns its pages where the chapter will be
      const waiting = win.setTimeout(() => { root.replaceChildren(h('div', {}, plainBar(appName), bookMark(doc, 'Loading the text…'))); }, LOADING_AFTER_MS);
      const bookId = decodeURIComponent(m[2]), ch = Number(m[3] ?? '1');
      // `?v=<n>` after the chapter: the verse to open at, when the chapter has it
      const vq = /[?&]v=(\d{1,4})(?:&|$)/.exec(hash)?.[1];
      const asked = vq !== undefined && canon.validRef(bookId, ch) && Number(vq) >= 1 && Number(vq) <= (canon.book(bookId)?.verses[ch - 1] ?? 0) ? String(Number(vq)) : undefined;
      // a reload, or the page opened again at a chapter's address: back to the verse this book was left at, when that was in this chapter
      // (a chapter opened from inside the app starts at its top, as in Vetus)
      const kept = asked === undefined && opening && canon.validRef(bookId, ch) ? places.get(bookId) : undefined;
      const v = asked ?? (kept?.ch === ch ? kept.v : undefined);
      if (canon.validRef(bookId, ch)) readRef = { bookId, ch, v };
      try { view = await renderReader(bookId, ch, v); } finally { win.clearTimeout(waiting); }
    }
    else if (id === 'settings') { route = 'settings'; view = renderSettings(); }
    else if (id === 'about') { route = 'about'; view = renderAbout(); }
    else if (id === 'sources') { route = 'sources'; view = renderSources(); }
    else if (id === 'account' && account) { route = 'account'; view = renderAccountScreen({ doc, account, topbar: plainBar(appName, 'account'), done: () => { void api.go('#/'); }, syncStatus: deps.syncStatus, ...(edition.wording ? { app: { name: appName } } : {}) }); }
    else if ((id === 'privacy' || id === 'terms') && account) {
      route = id;
      // where the page was opened from decides the way back: About (under Settings), or the account
      const from = m?.[2] === 'about' || m?.[2] === 'settings' ? 'about' : 'account';
      view = renderLegalScreen({ doc, which: id, from, topbar: plainBar(appName, undefined, from === 'about' ? '#/about' : '#/account') });
    }
    else { route = 'library'; view = renderLibrary(); }
    root.replaceChildren(view);
    try { win.scrollTo(0, 0); } catch { /* jsdom has no layout */ }
    if (readRef) {
      const { bookId, ch, v } = readRef;
      const target = v ? view.querySelector<HTMLElement>(`.verse[data-v="${v}"]`) : null;
      if (target) { target.classList.add('is-place-target'); try { target.scrollIntoView({ block: 'center' }); } catch { /* jsdom has no layout */ } }
      stopWatch = watchPlace(win, view.querySelectorAll('.verse[data-v]'), 'data-v', (unit) => places.save(bookId, ch, unit), { skipInitial: !!target });
    }
    if (levels) {
      const sites = sitesOfView.get(view);
      if (id === 'read' && sites && listPending && listReady) {
        // the levels are asked for by unit id, and the unit ids need the whole word list: asked once it has arrived, if this chapter is still shown
        void levels.setChapter(undefined, []);
        const at = route;
        void listReady.then(() => { if (route === at && root.contains(view)) void levels.setChapter(at, sites); });
      } else if (id === 'read' && sites) void levels.setChapter(route, sites);
      else void levels.setChapter(undefined, []);
    }
  }
  const onHash = (): void => { if ((win.location.hash || '#/') !== renderedHash) void render(); };
  win.addEventListener('hashchange', onHash);
  await render();
  opening = false;

  const api: BibliaApp = {
    get route() { return route; },
    async go(hash: string) { win.location.hash = hash.startsWith('#') ? hash : `#/${hash.replace(/^\/+/, '')}`; await render(); },
    cardRoot: () => card.root() ?? undefined,
    destroy() {
      win.removeEventListener('hashchange', onHash);
      stopWatch();
      for (const a of ['data-theme', 'data-verse-numbers', 'data-level-marks']) docEl.removeAttribute(a);
      for (const p of ['--reading-font-size', '--greek-font-size', ...(tr ? [sizeVar] : []), '--reading-line-height']) { try { docEl.style.removeProperty(p); } catch { /* no styles */ } }
      offAppended?.(); offAccount?.(); levels?.destroy(); deps.recorder.destroy?.();
      card.destroy();
    },
  };
  return api;
}
