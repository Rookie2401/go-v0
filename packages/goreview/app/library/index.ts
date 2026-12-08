/**
 * The Great Library: the screen. A port of GoLearn Ecclesia's timeline (components/library.tsx, GreatLibrary) from React to this app's
 * plain DOM: the same line with its dots, the same picture behind the page, and the same camera. Choosing a name zooms into it (the name
 * itself flies from its row to the head of its page, and the line docks at the left with the date and dot beside it); the works are one
 * screen to the right, one work a screen further; going back runs the same journey in reverse and sets the reader down where they stood.
 *
 * What the Library adds to Ecclesia's screen: filters that change what stands on the line, the row in the middle of the page choosing the
 * picture as the page scrolls, and a third screen for a work. What it leaves out: any reader. A work's page says where it can be read.
 *
 * The screen is one place with an address for every state (logic.ts, viewOf): the shell hands over changes of the address (view.onParams)
 * instead of drawing the screen again, so nothing is reloaded between the timeline, an entry, its shelf and a work.
 */
import './library.css';
import { append, h } from '../dom';
import type { View } from '../screens/view';
import { createArtwork } from './artwork';
import { dropFrame, nextFrame } from './frames';
import { loadCatalogue, loadShelves, pictureUrl } from './data';
import { glyph } from './glyphs';
import {
  NO_FILTERS, OVERVIEW, dateText, filterChoices, isFiltered, isLongDate, languageName, matches, neighboursWithPictures, parentOf, routeOf, rowNote,
  sameView, settle, viewOf, type Filters, type LibraryView,
} from './logic';
import { createMenu, menuGroup } from './menu';
import type { Catalogue, Entity, Shelves } from './model';
import { SHELF_STEP, creditNodes, profilePanel, shelfPanel, waitingPanel, wordNodes, workPanel, type Panel, type ShelfPanel, type ShelfState } from './panels';

/** What the Library remembers while the app stays open, so coming back to it is coming back to the same place. */
interface Memory { scrollY: number; filters: Filters; searchOpen: boolean; shelves: Map<string, ShelfState> }
const memory: Memory = { scrollY: 0, filters: { ...NO_FILTERS }, searchOpen: false, shelves: new Map() };
/** For tests: a Library that remembers nothing. */
export function forgetLibrary(): void {
  memory.scrollY = 0;
  memory.filters = { ...NO_FILTERS };
  memory.searchOpen = false;
  memory.shelves.clear();
}

const MOTTO = 'The great works of civilization, united through language.';
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const CAMERA_EASE = 'cubic-bezier(.4,0,.2,1)';
const ZOOM_MS = 980;
const SLIDE_MS = 880;

type Stage = 'overview' | 'profile' | 'shelf' | 'work';

interface Row { entity: Entity; article: HTMLElement; button: HTMLButtonElement; label: HTMLElement; marker: HTMLElement }
interface PeriodEls { id: string; name: string; el: HTMLElement; rows: Row[] }
interface TitleReading { bounds: DOMRect; fontSize: number; color: string; words: DOMRect[] }

// ── reading the page (Ecclesia's own measures) ───────────────────────────────────────────────────────────────────────

function wordBounds(word: Element): DOMRect {
  const range = word.ownerDocument.createRange();
  range.selectNodeContents(word);
  return range.getBoundingClientRect();
}

function readTitle(label: Element, toViewport: (rect: DOMRect) => DOMRect = (rect) => rect): TitleReading {
  const style = getComputedStyle(label);
  return {
    bounds: toViewport(label.getBoundingClientRect()),
    fontSize: parseFloat(style.fontSize),
    color: style.color,
    words: Array.from(label.children, (word) => toViewport(wordBounds(word))),
  };
}

/** A word wider than the title's column would break in the middle, and no longer be the shape that left the timeline: shrink the title just enough for its widest word. */
function fitTitleWords(title: HTMLElement): void {
  title.style.fontSize = '';
  const available = title.clientWidth - 1;
  if (available <= 0 || !title.children.length) return;
  title.style.whiteSpace = 'nowrap';
  const widest = Math.max(...Array.from(title.children, (word) => wordBounds(word).width));
  title.style.whiteSpace = '';
  if (widest > available) title.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(title).fontSize) * (available / widest) * 100) / 100}px`;
}

/** The first printed line of a name: the line the timeline's dot stands beside. */
function firstLine(name: Element): DOMRect {
  const range = name.ownerDocument.createRange();
  range.selectNodeContents(name.firstElementChild ?? name);
  return range.getClientRects()[0] ?? range.getBoundingClientRect();
}

// ── the screen ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Draw the Library into `host`. `params` are the parts of the address after `library`. */
export function mountLibrary(host: HTMLElement, view: View, params: readonly string[]): void {
  const root = h('div', { class: 'gl', 'data-inside': 'false' });
  host.append(root);
  let latest = params;
  let live: ((params: readonly string[]) => void) | undefined;
  view.onParams?.((next) => { latest = next; live?.(next); });

  const open = (): void => {
    root.replaceChildren(h('p', { class: 'gl-wait gl-opening', role: 'status' }, 'Opening the Library…'));
    loadCatalogue().then(
      (catalogue) => {
        if (!view.alive()) return;
        root.replaceChildren();
        live = build(root, catalogue, view, latest);
      },
      () => {
        if (!view.alive()) return;
        root.replaceChildren(h('p', { class: 'gl-wait gl-opening', role: 'alert' },
          'The Library’s catalogue could not be fetched.',
          h('button', { type: 'button', class: 'gl-retry', onclick: open }, 'Try again')));
      },
    );
  };
  open();
}

function build(root: HTMLElement, catalogue: Catalogue, view: View, initialParams: readonly string[]): (params: readonly string[]) => void {
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  const entities = catalogue.entities;
  const byId = new Map(entities.map((e) => [e.id, e]));
  const filters = memory.filters;

  // The camera needs to read where words stand and to run timed animations; where a browser (or a test page) offers neither, every change is at once.
  const camera = typeof root.animate === 'function' && typeof doc.createRange === 'function' && typeof doc.createRange().getBoundingClientRect === 'function';
  const reduced = (): boolean => (typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)').matches : false);
  const moves = (): boolean => camera && !reduced();

  let current: LibraryView = OVERVIEW;
  let displayed: Entity | undefined;
  let aimed: string | undefined;
  let opener: HTMLElement | undefined;
  let zoomStart: TitleReading | undefined;
  let flight: { cancel(): void } | undefined;
  let profile: (Panel & { explore?: HTMLElement }) | undefined;
  let shelf: ShelfPanel | undefined;
  let shelfFor: string | undefined;
  let workFor: string | undefined;
  let workTitle: HTMLElement | undefined;
  let shelves: Shelves | undefined;
  let shelvesFailed = false;
  let selectedRow: Row | undefined;
  let focusedRow: Row | undefined;
  let visible: Entity[] = entities;
  let scrollFrame = 0;
  let instantFrame = 0;
  let quietUntil = 0;
  let hovered: string | undefined;
  const trail: string[] = [];
  const disposers: (() => void)[] = [];
  const listen = <T extends EventTarget>(target: T, type: string, fn: (event: Event) => void, options?: AddEventListenerOptions): void => {
    target.addEventListener(type, fn, options);
    disposers.push(() => target.removeEventListener(type, fn, options));
  };

  // ── the picture, the line ──
  const caption = h('p', { class: 'gl-caption gl-credit' });
  const art = createArtwork(doc, win, catalogue.images, pictureUrl, catalogue.defaultImage, (id) => {
    // the Library's own picture is credited at the head of the page, under the Scriptures: not a second time in the corner
    const image = id === catalogue.defaultImage ? undefined : catalogue.images[id];
    caption.replaceChildren();
    if (image) append(caption, creditNodes(image));
  });
  const sliceDate = h('span', { class: 'gl-date gl-slice-date' });
  const sliceMarker = h('span', { class: 'gl-marker gl-slice-marker', 'aria-hidden': 'true' });
  const pin = h('span', { class: 'gl-pin' }, sliceDate, sliceMarker);
  const slice = h('button', { type: 'button', class: 'gl-slice', title: 'Back to the timeline', inert: true }, pin) as HTMLButtonElement;
  const spine = h('div', { class: 'gl-spine' }, slice);

  // ── the heading and its search ──
  const searchInput = h('input', { id: 'gl-search', type: 'search', placeholder: 'Find a work or an author', 'aria-label': 'Search the Library', tabindex: -1, autocomplete: 'off' }) as HTMLInputElement;
  const searchField = h('label', { class: 'gl-search-field', for: 'gl-search', 'aria-hidden': 'true' }, glyph(doc, 'search', 15), searchInput);
  const searchToggle = h('button', { type: 'button', class: 'gl-search-toggle', 'aria-label': 'Search the Library', 'aria-expanded': 'false', 'aria-controls': 'gl-search' },
    glyph(doc, 'search', 16), glyph(doc, 'close', 16)) as HTMLButtonElement;
  const searchDock = h('div', { class: 'gl-search-dock', 'data-open': 'false' }, searchField, searchToggle);
  const heading = h('header', { class: 'gl-heading' },
    h('h1', { class: 'gl-title' }, 'The Great Library'),
    h('p', { class: 'gl-motto' }, MOTTO),
    searchDock);

  function setSearch(open: boolean, focus: boolean): void {
    memory.searchOpen = open;
    searchDock.setAttribute('data-open', String(open));
    searchToggle.setAttribute('aria-expanded', String(open));
    searchToggle.setAttribute('aria-label', open ? 'Close the search' : 'Search the Library');
    searchInput.tabIndex = open ? 0 : -1;
    if (open) searchField.removeAttribute('aria-hidden'); else searchField.setAttribute('aria-hidden', 'true');
    if (!open && filters.query) { filters.query = ''; searchInput.value = ''; applyFilters(); }
    if (focus) (open ? searchInput : searchToggle).focus({ preventScroll: true });
  }
  searchToggle.addEventListener('click', () => setSearch(!memory.searchOpen, true));
  searchInput.addEventListener('input', () => { filters.query = searchInput.value; applyFilters(); });
  heading.addEventListener('keydown', (event) => {
    if (!memory.searchOpen || event.key !== 'Escape') return;
    event.preventDefault();
    setSearch(false, true);
  });

  // ── Holy Scripture, at the head (as on Ecclesia's timeline) ──
  const scriptureEntities = catalogue.scripture.map((id) => byId.get(id)).filter((e): e is Entity => !!e);
  const scripture = h('section', { class: 'gl-scripture', 'aria-labelledby': 'gl-scripture-heading' },
    h('h2', { id: 'gl-scripture-heading' }, 'Holy Scripture'),
    h('p', { class: 'gl-scripture-caption' }, catalogue.scriptureCaption ?? `The Scriptures in ${NUMBER_WORDS[scriptureEntities.length] ?? scriptureEntities.length} traditions`),
    h('div', { class: 'gl-scripture-editions' }, ...scriptureEntities.map((entity) => {
      // (the picture at the head is credited under the cards, below)
      const card = h('button', { type: 'button', 'data-entity': entity.id },
        glyph(doc, 'book', 17),
        h('strong', {}, entity.name.replace(/^The /, '')),
        h('span', {}, entity.languages.map((l) => languageName(catalogue, l)).join(' · ')));
      card.addEventListener('click', () => {
        opener = card;
        zoomStart = undefined;
        navigate({ entity: entity.id, panel: entity.works ? 'shelf' : 'profile' });
      });
      return card;
    })));
  if (!scriptureEntities.length) scripture.hidden = true;
  const headImage = catalogue.images[catalogue.defaultImage];
  if (headImage) scripture.append(h('span', { class: 'gl-credit gl-head-credit' }, ...creditNodes(headImage)));

  // ── the filters: what stands on the line ──
  const menus = menuGroup();
  const choices = filterChoices(catalogue);
  const nameOf = (list: readonly { id: string; name: string }[], id: string, all: string): string => list.find((x) => x.id === id)?.name ?? all;
  const disciplineMenu = createMenu(doc, win, menus, {
    wrapper: 'gl-filter', trigger: 'gl-filter-trigger', caption: 'Discipline', value: nameOf(choices.disciplines, filters.discipline, 'All'),
    label: 'Show one discipline', role: 'menuitemradio',
    options: () => [{ id: '', name: 'All disciplines', current: !filters.discipline }, ...choices.disciplines.map((d) => ({ ...d, current: d.id === filters.discipline }))],
    onSelect(id) { filters.discipline = id; applyFilters(); disciplineMenu.trigger.focus({ preventScroll: true }); },
  });
  const languageMenu = createMenu(doc, win, menus, {
    wrapper: 'gl-filter', trigger: 'gl-filter-trigger', caption: 'Language', value: nameOf(choices.languages, filters.language, 'All'),
    label: 'Show one language', role: 'menuitemradio',
    options: () => [{ id: '', name: 'All languages', current: !filters.language }, ...choices.languages.map((l) => ({ ...l, current: l.id === filters.language }))],
    onSelect(id) { filters.language = id; applyFilters(); languageMenu.trigger.focus({ preventScroll: true }); },
  });
  const clearFilters = h('button', { type: 'button', class: 'gl-filter-clear' }, 'Show everything') as HTMLButtonElement;
  const filterCount = h('p', { class: 'gl-filter-count', role: 'status', 'aria-live': 'polite' });
  const filtersEl = h('div', { class: 'gl-filters', role: 'group', 'aria-label': 'What the timeline shows' }, disciplineMenu.el, languageMenu.el, clearFilters, filterCount);
  clearFilters.addEventListener('click', () => {
    filters.discipline = '';
    filters.language = '';
    filters.query = '';
    searchInput.value = '';
    if (memory.searchOpen) setSearch(false, false);
    applyFilters();
    disciplineMenu.trigger.focus({ preventScroll: true });
  });

  // ── the line: the ages and their rows ──
  const rows = new Map<string, Row>();
  const kindWord = (entity: Entity): string => (entity.kind === 'event' ? (entity.origin === 'ecclesia' ? 'a council' : 'an event')
    : entity.kind === 'work' ? 'a text' : entity.kind === 'collection' ? 'a textual tradition' : entity.kind === 'bible' ? 'a Bible' : '');
  const periods: PeriodEls[] = catalogue.periods.map((period) => {
    const mine = entities.filter((e) => e.period === period.id);
    const periodRows = mine.map((entity): Row => {
      const marker = h('span', { class: 'gl-marker gl-row-marker', 'aria-hidden': 'true' });
      const label = h('span', { 'data-gl-label': '' }, ...wordNodes(entity.name));
      const button = h('button', { type: 'button', class: 'gl-name', id: `gl-entry-${entity.id}`, 'aria-label': kindWord(entity) ? `${entity.name} (${kindWord(entity)})` : entity.name },
        marker,
        entity.kind === 'event' ? glyph(doc, 'temple', 16, 'gl-kind-icon') : entity.kind === 'work' ? glyph(doc, 'scroll', 16, 'gl-kind-icon') : entity.kind === 'collection' || entity.kind === 'bible' ? glyph(doc, 'books', 16, 'gl-kind-icon') : null,
        label,
        glyph(doc, 'forward', 15, 'gl-entry-arrow')) as HTMLButtonElement;
      const note = rowNote(entity, catalogue);
      const article = h('article', { class: 'gl-row', 'data-kind': entity.kind, 'data-entity': entity.id, 'data-selected': 'false' },
        h('span', { class: 'gl-date gl-row-date', 'data-long': String(isLongDate(entity.dates)) }, dateText(entity.dates)),
        h('div', { class: 'gl-row-body' }, button, note ? h('p', { class: 'gl-row-note' }, note) : null));
      const row = { entity, article, button, label, marker };
      rows.set(entity.id, row);
      return row;
    });
    const menu = createMenu(doc, win, menus, {
      wrapper: 'gl-era-control', trigger: 'gl-era-trigger', value: period.name, label: 'Jump to an age', role: 'menuitem',
      options: () => periods.filter((p) => !p.el.hidden).map((p) => ({ id: p.id, name: p.name, current: p.id === period.id })),
      onSelect: jumpToPeriod,
    });
    const el = h('section', { class: 'gl-period', id: `gl-period-${period.id}`, 'aria-label': period.name },
      h('div', { class: 'gl-cap', 'data-period-heading': '' }, menu.el),
      h('div', { class: 'gl-rows' }, ...periodRows.map((r) => r.article)));
    if (!periodRows.length) el.hidden = true;
    return { id: period.id, name: period.name, el, rows: periodRows };
  });
  const anchor = h('span', { class: 'gl-chronicle-spine', 'aria-hidden': 'true' });
  const noMatches = h('p', { class: 'gl-no-matches', hidden: true }, 'Nothing on the timeline matches.');
  const chronicle = h('section', { class: 'gl-chronicle', 'aria-label': 'The timeline, in order of time' },
    anchor, noMatches, ...periods.map((p) => p.el));
  const overview = h('div', { class: 'gl-content' }, heading, scripture, filtersEl, chronicle);

  // ── inside: three screens side by side ──
  const profileSection = h('section', { class: 'gl-panel gl-profile-panel', inert: true });
  const shelfSection = h('section', { class: 'gl-panel', inert: true });
  const workSection = h('section', { class: 'gl-panel', inert: true });
  const track = h('div', { class: 'gl-track', 'data-panel': 'profile' }, h('div', { class: 'gl-rail', 'aria-hidden': 'true' }), profileSection, shelfSection, workSection);
  const viewport = h('div', { class: 'gl-viewport' }, track);
  const gallery = h('div', { class: 'gl-gallery', inert: true }, viewport);

  root.append(art.el, h('div', { class: 'gl-veil', 'aria-hidden': 'true' }), spine, overview, gallery, caption);

  // ── measures ──
  const topbar = doc.querySelector<HTMLElement>('.topbar');
  let nav = 56;
  const measureNav = (): void => {
    const height = topbar?.getBoundingClientRect().height;
    if (!height) return;
    nav = Math.round(height * 100) / 100;
    root.style.setProperty('--gl-nav-height', `${nav}px`);
  };

  /** Where a box of the overview will rest once the camera has zoomed back out. */
  function overviewRest(): (rect: DOMRect) => DOMRect {
    const scene = overview.getBoundingClientRect();
    const base = root.getBoundingClientRect();
    const scale = scene.width / parseFloat(getComputedStyle(overview).width) || 1;
    const left = base.left + overview.offsetLeft;
    const top = base.top + overview.offsetTop;
    return (rect) => new DOMRect(left + (rect.left - scene.left) / scale, top + (rect.top - scene.top) / scale, rect.width / scale, rect.height / scale);
  }

  // Layout offsets are whole pixels; the part of a pixel they drop is kept from the last exact reading, so the line stays through the middle of the dots.
  let lost = 0;
  function placeSpine(): void {
    let x = 0;
    let y = 0;
    for (let node: HTMLElement | null = anchor; node && node !== root; node = node.offsetParent as HTMLElement | null) {
      x += node.offsetLeft;
      y += node.offsetTop;
    }
    const bounds = root.getBoundingClientRect();
    if (getComputedStyle(overview).transform === 'none') lost = anchor.getBoundingClientRect().left - (x + bounds.left);
    // The line ends at the cap: once an age is pinned, the line starts at that cap's lower bar, never above it.
    const cap = chronicle.querySelector<HTMLElement>('.gl-period:not([hidden]) > [data-period-heading]');
    const capFloor = cap ? (parseFloat(getComputedStyle(cap).top) || 0) + cap.offsetHeight : 0;
    const top = Math.max(capFloor, y + bounds.top);
    const height = Math.max(0, Math.min(win.innerHeight, y + bounds.top + anchor.offsetHeight) - top);
    spine.style.setProperty('--overview-spine-x', `${x + bounds.left + lost}px`);
    spine.style.setProperty('--overview-spine-top', `${top}px`);
    spine.style.setProperty('--overview-spine-height', `${height}px`);
  }

  const stop = (el: Element): void => { if (typeof el.getAnimations === 'function') for (const a of el.getAnimations()) a.cancel(); };

  /** The line travels between its place on the timeline and its dock at the left; with the works it leaves the screen with the author's page. */
  function setStage(stage: Stage, animate: boolean): void {
    const previous = spine.dataset.stage;
    if (previous === stage) return;
    const { left, top, height } = spine.getBoundingClientRect();
    const pinTop = getComputedStyle(pin).top;
    stop(spine);
    stop(pin);
    delete spine.dataset.moving;
    spine.dataset.stage = stage;
    if (!previous || !animate) return;
    const motion = { duration: previous !== 'overview' && stage !== 'overview' ? SLIDE_MS : ZOOM_MS, easing: CAMERA_EASE };
    // The end keyframe is the live pose, so a resize or a scroll during the journey is followed.
    spine.dataset.moving = 'true';
    const travel = spine.animate([{ left: `${left}px`, top: `${top}px`, height: `${height}px`, offset: 0 }], motion);
    travel.onfinish = () => { delete spine.dataset.moving; };
    pin.animate([{ top: pinTop, offset: 0 }], motion);
  }

  /** Inside, the date and dot dock beside the first line of the name, as they stand on the timeline. */
  function dockPin(): void {
    const stage = spine.dataset.stage;
    if (!camera || !displayed || !stage || stage === 'overview' || stage === 'work') return;
    const title = stage === 'shelf' ? shelf?.title : profile?.title;
    // While the words are in flight their boxes are not where the name rests.
    if (!title || title.getAnimations({ subtree: true }).length) return;
    const line = firstLine(title);
    if (!line.height) return;
    // How far down its line the dot sits is read from this entry's own row.
    let share = .36;
    const row = rows.get(displayed.id);
    if (row && !row.article.hidden) {
      const rowLine = firstLine(row.label);
      const marker = row.marker.getBoundingClientRect();
      if (rowLine.height) share = (marker.top + marker.height / 2 - rowLine.top) / rowLine.height;
    }
    const spineTop = nav + 24;
    // The dot's edges fall on whole pixels, so it stays sharp.
    const half = sliceMarker.getBoundingClientRect().height / 2;
    const dot = Math.round(Math.min(Math.max(line.top + line.height * share, spineTop + 12), win.innerHeight - 36) - half) + half;
    spine.style.setProperty('--spine-dock-pin', `${dot - spineTop}px`);
  }

  // ── the camera ──
  function cancelFlight(): void {
    flight?.cancel();
    flight = undefined;
  }
  function cancelScroll(): void {
    if (scrollFrame) dropFrame(win, scrollFrame);
    scrollFrame = 0;
  }
  /** A change with no journey (an address opened directly, a step through history to another entry): nothing is seen to move. */
  function instantly(): void {
    root.setAttribute('data-instant', '');
    if (instantFrame) dropFrame(win, instantFrame);
    instantFrame = nextFrame(win, () => {
      instantFrame = nextFrame(win, () => { instantFrame = 0; root.removeAttribute('data-instant'); });
    });
  }
  const offScreen = (bounds: DOMRect): boolean => bounds.top < nav + 14 || bounds.bottom > win.innerHeight - 16;

  /** Point the camera at an entry's row without a click on it: read the row where it rests, bringing it into view first. */
  function aim(entity: Entity): TitleReading | undefined {
    const row = rows.get(entity.id);
    if (!row || row.article.hidden) return undefined;
    let origin = readTitle(row.label, overviewRest());
    if (offScreen(origin.bounds)) {
      win.scrollBy({ top: origin.bounds.top + (origin.bounds.height - win.innerHeight) / 2, behavior: 'instant' });
      origin = readTitle(row.label, overviewRest());
      // the timeline now stands at this entry's row (they came by a Scripture card or a link): that row is where they return to
      opener = row.button;
    }
    const base = root.getBoundingClientRect();
    overview.style.transformOrigin = `${origin.bounds.left - base.left - overview.offsetLeft}px ${origin.bounds.top - base.top - overview.offsetTop}px`;
    return origin;
  }

  /** The timeline zooms so that the row's name lands on the page's name, and by as much as the name grows. */
  function setZoom(origin: TitleReading | undefined): void {
    const title = profile?.title;
    if (!origin || !title) {
      overview.style.transformOrigin = '';
      overview.style.removeProperty('--zoom-pan-x');
      overview.style.removeProperty('--zoom-pan-y');
      overview.style.removeProperty('--zoom-scale');
      return;
    }
    profileSection.scrollTop = 0;
    // where the author's page stands once the camera is on it (it may still be one screen away)
    const away = track.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
    const target = title.getBoundingClientRect();
    overview.style.setProperty('--zoom-pan-x', `${target.left - away - origin.bounds.left}px`);
    overview.style.setProperty('--zoom-pan-y', `${target.top - origin.bounds.top}px`);
    const growth = parseFloat(getComputedStyle(title).fontSize) / origin.fontSize;
    if (growth > 0 && Number.isFinite(growth)) overview.style.setProperty('--zoom-scale', String(growth));
  }

  /** The name flies word by word between its row and the head of its page; `home` is the row it returns to. */
  function fly(origin: TitleReading, home?: Row): void {
    const title = profile?.title;
    if (!title) return;
    const titleStyle = getComputedStyle(title);
    const scale = origin.fontSize / parseFloat(titleStyle.fontSize);
    const words = Array.from(title.children, (element) => ({ element, glyphs: wordBounds(element) }));
    const firstWord = words[0]?.glyphs;
    const firstSource = origin.words[0];
    if (!firstWord || !firstSource) { if (home) arriveHome(home); return; }

    const animations = words.flatMap(({ element, glyphs }, index) => {
      const source = origin.words[index];
      if (!source || !glyphs.width) return [];
      const box = element.getBoundingClientRect();
      const scaleX = source.width / glyphs.width;
      const place = (left: number, top: number, progress: number): string => {
        const width = scaleX + (1 - scaleX) * progress;
        const height = scale + (1 - scale) * progress;
        const x = left - box.left - (glyphs.left - box.left) * width;
        const y = top - box.top - (glyphs.top - box.top) * height;
        return `translate(${x}px, ${y}px) scale(${width}, ${height})`;
      };
      const frames: Keyframe[] = [{ transform: place(source.left, source.top, 0), color: origin.color }];
      const oldLine = source.top - firstSource.top;
      const newLine = glyphs.top - firstWord.top;
      if (Math.abs(newLine - oldLine) > origin.fontSize) {
        // A word that changes line leaves its row before crossing its neighbours.
        const progress = .4;
        const drops = newLine > oldLine;
        const firstX = firstSource.left + (firstWord.left - firstSource.left) * progress;
        const firstY = firstSource.top + (firstWord.top - firstSource.top) * progress;
        const oldGap = source.left - firstSource.left;
        const newGap = glyphs.left - firstWord.left;
        frames.push({ offset: progress, transform: place(firstX + oldGap + (newGap - oldGap) * (drops ? .15 : .8), firstY + (drops ? newLine : oldLine), progress) });
      }
      frames.push({ transform: 'translate(0, 0) scale(1)', color: titleStyle.color });
      return [element.animate(frames, { duration: ZOOM_MS, direction: home ? 'reverse' : 'normal', easing: home ? 'cubic-bezier(.8,0,.6,1)' : CAMERA_EASE })];
    });

    const clearReturn = (): void => {
      root.removeAttribute('data-title-returning');
      home?.label.removeAttribute('data-title-returning');
    };
    if (home) {
      if (!animations.length) { arriveHome(home); return; }
      root.setAttribute('data-title-returning', '');
      home.label.setAttribute('data-title-returning', '');
      const held = doc.activeElement;
      animations[0]!.onfinish = () => {
        clearReturn();
        flight = undefined;
        if (doc.activeElement === held || doc.activeElement === doc.body) home.button.focus({ preventScroll: true });
      };
    }
    flight = { cancel() { clearReturn(); for (const a of animations) a.cancel(); } };
  }

  /** Back on the timeline without a flight: the reader is set down where they left, on what they had opened. */
  function arriveHome(row: Row | undefined): void {
    const from = opener && opener.isConnected ? opener : undefined;
    if (from && from !== row?.button) { from.focus({ preventScroll: true }); return; }
    // the row is not on the line (a filter hides it, and they came by a link): they are set down at the filters, which say why
    if (!row || row.article.hidden) { (clearFilters.hidden ? disciplineMenu.trigger : clearFilters).focus({ preventScroll: true }); return; }
    const bounds = row.button.getBoundingClientRect();
    if (camera && (bounds.top < nav + 14 || bounds.bottom > win.innerHeight)) row.button.scrollIntoView({ block: 'center', behavior: 'instant' });
    row.button.focus({ preventScroll: true });
  }

  function openEntry(entity: Entity, button: HTMLButtonElement): void {
    cancelScroll();
    const row = rows.get(entity.id);
    opener = button;
    zoomStart = undefined;
    if (camera && row) {
      const bounds = row.label.getBoundingClientRect();
      const scene = overview.getBoundingClientRect();
      overview.style.transformOrigin = `${bounds.left - scene.left}px ${bounds.top - scene.top}px`;
      zoomStart = readTitle(row.label);
      const marker = row.marker.getBoundingClientRect();
      spine.style.setProperty('--spine-start-pin', `${marker.top + marker.height / 2 - spine.getBoundingClientRect().top}px`);
    }
    preview(entity);
    navigate({ entity: entity.id, panel: 'profile' });
  }

  // ── what is shown ──
  /**
   * The picture behind the page. A pointer passing over an entry that has no picture changes nothing; but the entry the page has come to
   * rest on, or has opened, must not stand before somebody else's portrait: it gets the Library's own picture (`settled`).
   */
  function preview(entity: Entity | undefined, settled = false): void {
    if (!entity) return;
    if (!entity.image) { if (settled) art.show(catalogue.defaultImage); return; }
    art.show(entity.image);
    art.preload(neighboursWithPictures(visible, visible.indexOf(entity)));
  }

  function showEntity(entity: Entity): void {
    displayed = entity;
    aimed = undefined;
    profile = profilePanel(doc, entity, catalogue, { openShelf: () => navigate({ entity: entity.id, panel: 'shelf' }) });
    profileSection.replaceChildren(profile.el);
    profileSection.scrollTop = 0;
    shelfSection.replaceChildren();
    workSection.replaceChildren();
    shelf = undefined;
    shelfFor = undefined;
    workFor = undefined;
    workTitle = undefined;
    sliceDate.textContent = dateText(entity.dates);
    sliceDate.setAttribute('data-long', String(isLongDate(entity.dates)));
    slice.setAttribute('data-kind', entity.kind);
    slice.setAttribute('aria-label', `${entity.dates} · ${entity.name}. Back to the timeline`);
  }

  const shelfState = (entity: Entity): ShelfState => {
    let state = memory.shelves.get(entity.id);
    if (!state) { state = { readableOnly: false, shown: SHELF_STEP }; memory.shelves.set(entity.id, state); }
    return state;
  };

  function fetchShelves(): void {
    shelvesFailed = false;
    loadShelves().then(
      (data) => { shelves = data; if (view.alive()) fillInside(); },
      () => { shelvesFailed = true; if (view.alive()) fillInside(); },
    );
  }

  function drawShelf(entity: Entity, redraw = false): void {
    if (shelfFor === entity.id && !redraw) return;
    if (!shelves) {
      shelf = undefined;
      shelfFor = undefined;
      const waiting = waitingPanel(doc, 'gl-shelf', entity, shelvesFailed ? 'failed' : 'loading', { back, retry: () => { fetchShelves(); fillInside(); } });
      shelfSection.replaceChildren(waiting.el);
      return;
    }
    shelf = shelfPanel(doc, entity, shelves.shelves[entity.id] ?? [], catalogue, shelfState(entity), {
      back,
      openWork: (work) => navigate({ entity: entity.id, panel: 'work', work: work.id }),
    });
    shelfFor = entity.id;
    shelfSection.replaceChildren(shelf.el);
    shelfSection.scrollTop = 0;
  }

  function drawWork(entity: Entity, workId: string): void {
    if (workFor === workId) return;
    workSection.scrollTop = 0;
    if (!shelves) {
      workFor = undefined;
      const waiting = waitingPanel(doc, 'gl-work', entity, shelvesFailed ? 'failed' : 'loading', { back, retry: () => { fetchShelves(); fillInside(); } });
      workTitle = waiting.title;
      workSection.replaceChildren(waiting.el);
      return;
    }
    const works = shelves.shelves[entity.id] ?? [];
    const index = works.findIndex((w) => w.id === workId);
    if (index < 0) return;
    const panel = workPanel(doc, entity, works[index]!, index, catalogue, {
      back,
      showReadable: () => { shelfState(entity).readableOnly = true; drawShelf(entity, true); back(); },
    });
    workFor = workId;
    workTitle = panel.title;
    workSection.replaceChildren(panel.el);
  }

  /** The shelves have arrived (or failed) while a shelf or a work was waiting for them. */
  function fillInside(): void {
    if (!displayed || current.panel === 'overview' || current.panel === 'profile') return;
    const entity = displayed;
    const held = doc.activeElement;
    const within = held ? shelfSection.contains(held) || workSection.contains(held) : false;
    if (current.panel === 'work' && shelves && !(shelves.shelves[entity.id] ?? []).some((w) => w.id === current.work)) {
      // an address for a work the shelf does not hold: the shelf itself
      applyView({ entity: entity.id, panel: 'shelf' }, 'instant', true);
      return;
    }
    if (shelfFor !== entity.id) drawShelf(entity, true);
    if (current.panel === 'work' && current.work && workFor !== current.work) drawWork(entity, current.work);
    dockPin();
    if (within || held === doc.body) (current.panel === 'work' ? workTitle : shelf?.title)?.focus({ preventScroll: true });
  }

  // ── the address ──
  function noteRoute(route: string): void {
    if (trail[trail.length - 1] === route) return;
    if (trail.length >= 2 && trail[trail.length - 2] === route) trail.pop();
    else trail.push(route);
  }

  function navigate(next: LibraryView): void {
    const settled = settle(next, catalogue);
    const hash = `#/${routeOf(settled)}`;
    if (win.location.hash !== hash) win.location.hash = hash;
    applyView(settled, 'animate');
  }

  /** One step back: a work to its shelf, a shelf to its entry, an entry to the timeline. Through the browser's history where that is the same step. */
  function back(): void {
    if (current.panel === 'overview') return;
    const parent = parentOf(current);
    if (trail.length >= 2 && trail[trail.length - 2] === routeOf(parent)) win.history.back();
    else navigate(parent);
  }

  function applyView(wanted: LibraryView, mode: 'animate' | 'instant', rewrite = false): void {
    let next = settle(wanted, catalogue);
    if (next.panel === 'work' && shelves && !(shelves.shelves[next.entity!] ?? []).some((w) => w.id === next.work)) next = { entity: next.entity, panel: 'shelf' };
    const route = routeOf(next);
    if ((rewrite || !sameView(next, wanted)) && win.location.hash !== `#/${route}`) win.history.replaceState(win.history.state, '', `#/${route}`);
    const prev = current;
    if (sameView(prev, next)) return;
    current = next;
    noteRoute(route);
    cancelFlight();
    cancelScroll();
    menus.closeAll();

    const entity = next.entity ? byId.get(next.entity) : undefined;
    const inside = !!entity;
    const wasInside = prev.panel !== 'overview';
    const changed = !!entity && displayed?.id !== entity.id;
    // from one entry straight to another there is no journey to show
    const animate = mode === 'animate' && moves() && !(changed && wasInside);
    if (!animate) instantly();
    if (inside !== wasInside) { quietUntil = win.performance.now() + ZOOM_MS + 200; aimed = undefined; }
    if (inside && !wasInside) memory.scrollY = win.scrollY;

    if (entity) {
      if (changed) showEntity(entity);
      if (next.panel !== 'profile') drawShelf(entity);
      if (next.panel === 'work' && next.work) drawWork(entity, next.work);
      if (next.panel !== 'profile' && !shelves) fetchShelves();
      if (!wasInside && track.getAttribute('data-panel') !== next.panel) {
        // the gallery is still out of sight: it is set to the screen wanted without being seen to slide there
        track.style.transition = 'none';
        track.setAttribute('data-panel', next.panel);
        void track.offsetWidth;
        track.style.transition = '';
      }
      track.setAttribute('data-panel', next.panel);
    }
    root.setAttribute('data-inside', String(inside));
    overview.toggleAttribute('inert', inside);
    gallery.toggleAttribute('inert', !inside);
    profileSection.toggleAttribute('inert', next.panel !== 'profile');
    shelfSection.toggleAttribute('inert', next.panel !== 'shelf');
    workSection.toggleAttribute('inert', next.panel !== 'work');
    slice.toggleAttribute('inert', next.panel !== 'profile');
    art.pan(next.panel === 'shelf' ? 1 : next.panel === 'work' ? 2 : 0);
    selectedRow?.article.setAttribute('data-selected', 'false');
    selectedRow = entity ? rows.get(entity.id) : undefined;
    selectedRow?.article.setAttribute('data-selected', 'true');
    if (entity) art.show(entity.image ?? catalogue.defaultImage);

    setStage(inside ? (next.panel as Stage) : 'overview', animate);

    if (entity) {
      if (camera && profile && (changed || !wasInside)) fitTitleWords(profile.title);
      dockPin();
      if (camera && next.panel === 'profile' && aimed !== entity.id) {
        const clicked = !wasInside ? zoomStart : undefined;
        const origin = clicked ?? aim(entity);
        setZoom(origin);
        aimed = entity.id;
        if (clicked && animate) fly(clicked);
      } else if (camera && !wasInside && next.panel !== 'profile') {
        // straight to a shelf (a Scripture card): no name to follow, the timeline simply draws near
        setZoom(undefined);
      }
      zoomStart = undefined;
      // focus goes where the reader now is: forward to the head of the screen, back to what they had opened
      const stepBack = wasInside && !changed;
      let target: HTMLElement | null | undefined;
      if (next.panel === 'work') target = workTitle;
      else if (next.panel === 'shelf') {
        const left = stepBack && prev.panel === 'work' && prev.work ? shelf?.rowOf(prev.work) : undefined;
        target = left ?? shelf?.title ?? shelfSection.querySelector<HTMLElement>('h1');
      } else target = stepBack && prev.panel !== 'profile' ? profile?.explore ?? profile?.title : profile?.title;
      target?.focus({ preventScroll: true });
    } else {
      const row = displayed ? rows.get(displayed.id) : undefined;
      if (animate && prev.panel === 'profile' && row && !row.article.hidden) {
        // The date and dot fly home with the name: they land where this row's dot rests on the line.
        let origin = readTitle(row.label, overviewRest());
        if (offScreen(origin.bounds)) {
          win.scrollBy({ top: origin.bounds.top + (origin.bounds.height - win.innerHeight) / 2, behavior: 'instant' });
          origin = readTitle(row.label, overviewRest());
        }
        placeSpine();
        const dot = overviewRest()(row.marker.getBoundingClientRect());
        const lineTop = parseFloat(spine.style.getPropertyValue('--overview-spine-top')) || 0;
        spine.style.setProperty('--spine-start-pin', `${dot.top + dot.height / 2 - lineTop}px`);
        fly(origin, row);
      } else {
        arriveHome(row);
      }
      opener = undefined;
    }
  }

  // ── filters ──
  function applyFilters(): void {
    let shown = 0;
    const list: Entity[] = [];
    for (const period of periods) {
      let any = false;
      for (const row of period.rows) {
        const ok = matches(row.entity, filters);
        row.article.hidden = !ok;
        if (ok) { any = true; shown += 1; list.push(row.entity); }
      }
      period.el.hidden = !any;
    }
    visible = list;
    noMatches.hidden = shown > 0;
    anchor.hidden = shown === 0;
    const filtered = isFiltered(filters);
    disciplineMenu.setValue(nameOf(choices.disciplines, filters.discipline, 'All'), !!filters.discipline);
    languageMenu.setValue(nameOf(choices.languages, filters.language, 'All'), !!filters.language);
    clearFilters.hidden = !filtered;
    filterCount.hidden = !filtered;
    filterCount.textContent = filtered ? `${shown} of ${entities.length} entries` : '';
    placeSpine();
  }

  function jumpToPeriod(id: string): void {
    cancelScroll();
    const target = periods.find((p) => p.id === id)?.el;
    if (!target || target.hidden) return;
    const scroll = (): void => {
      scrollFrame = 0;
      const start = win.scrollY;
      // The age lands exactly where it pins, so it arrives at the top of its own stretch of the line.
      const cap = target.querySelector<HTMLElement>('[data-period-heading]');
      const pinnedAt = cap ? parseFloat(getComputedStyle(cap).top) : NaN;
      const destination = Math.max(0, target.getBoundingClientRect().top + start - (Number.isFinite(pinnedAt) ? pinnedAt : nav + 12));
      const arrive = (): void => { target.querySelector<HTMLElement>('[data-era-trigger]')?.focus({ preventScroll: true }); };
      const distance = destination - start;
      if (!moves() || Math.abs(distance) < 2) {
        win.scrollTo({ top: destination, behavior: 'instant' });
        arrive();
        return;
      }
      const duration = Math.min(1050, Math.max(430, Math.abs(distance) * .24));
      let began = 0;
      const step = (now: number): void => {
        if (!began) began = now;
        const progress = Math.min(1, (now - began) / duration);
        const eased = progress < .5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        win.scrollTo({ top: start + distance * eased, behavior: 'instant' });
        if (progress < 1) scrollFrame = nextFrame(win, step);
        else { scrollFrame = 0; arrive(); }
      };
      scrollFrame = nextFrame(win, step);
    };
    scrollFrame = nextFrame(win, () => { scrollFrame = nextFrame(win, scroll); });
  }

  // ── what the reader does on the timeline ──
  const rowOf = (target: EventTarget | null): Row | undefined => {
    const button = target instanceof Element ? target.closest('.gl-name') : null;
    return button ? rows.get(button.id.slice('gl-entry-'.length)) : undefined;
  };
  chronicle.addEventListener('click', (event) => {
    const row = rowOf(event.target);
    if (row) openEntry(row.entity, row.button);
  });
  // A picture follows the pointer only when the pointer itself moves: rows passing beneath a resting pointer are the page scrolling.
  chronicle.addEventListener('pointermove', (event) => {
    if ((event as PointerEvent).pointerType === 'touch') return;
    const row = rowOf(event.target);
    if (!row || row.entity.id === hovered) return;
    hovered = row.entity.id;
    preview(row.entity);
  });
  chronicle.addEventListener('pointerleave', () => { hovered = undefined; });
  chronicle.addEventListener('focusin', (event) => { preview(rowOf(event.target)?.entity); });
  slice.addEventListener('click', back);

  // The row that stands in the middle of the page chooses the picture (a row is tall and its name stands at its top, so the line that
  // chooses is a little below the middle); at the head of the page the picture is the Library's own.
  if (typeof IntersectionObserver !== 'undefined') {
    const watcher = new IntersectionObserver((entries) => {
      if (current.panel !== 'overview' || win.performance.now() < quietUntil) return;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const row = rows.get(entry.target.getAttribute('data-entity') ?? '');
        focusedRow?.article.removeAttribute('data-focus');
        focusedRow = row;
        if (row) { row.article.setAttribute('data-focus', 'true'); preview(row.entity, true); }
        else art.show(catalogue.defaultImage);
      }
    }, { rootMargin: '-52% 0px -47% 0px' });
    for (const row of rows.values()) watcher.observe(row.article);
    watcher.observe(heading);
    watcher.observe(scripture);
    disposers.push(() => watcher.disconnect());
  }

  // ── keys, touch, the window ──
  listen(win, 'keydown', (e) => {
    const event = e as KeyboardEvent;
    if (current.panel === 'overview') return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'Escape') return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    back();
  });
  let swipe: { x: number; y: number } | undefined;
  root.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    swipe = current.panel !== 'overview' && event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : undefined;
  }, { passive: true });
  root.addEventListener('touchcancel', () => { swipe = undefined; });
  root.addEventListener('touchend', (event) => {
    const start = swipe;
    swipe = undefined;
    const touch = event.changedTouches[0];
    if (!start || !touch || event.touches.length > 0) return;
    const across = Math.abs(start.x - touch.clientX);
    if (across > 58 && across > Math.abs(touch.clientY - start.y) * 1.5) back();
  });
  listen(win, 'scroll', placeSpine, { passive: true });
  listen(win, 'resize', () => {
    measureNav();
    placeSpine();
    if (current.panel === 'overview' || !camera) return;
    const title = profile?.title;
    if (title && !title.getAnimations({ subtree: true }).length) fitTitleWords(title);
    dockPin();
  });
  gallery.addEventListener('scroll', dockPin, { capture: true, passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    const sizes = new ResizeObserver(() => { measureNav(); placeSpine(); });
    sizes.observe(overview);
    sizes.observe(anchor);
    if (topbar) sizes.observe(topbar);
    disposers.push(() => sizes.disconnect());
  }

  view.onDispose(() => {
    if (current.panel === 'overview') memory.scrollY = win.scrollY;
    cancelFlight();
    cancelScroll();
    if (instantFrame) dropFrame(win, instantFrame);
    menus.closeAll();
    art.destroy();
    stop(spine);
    stop(pin);
    for (const d of disposers) d();
  });

  // ── the first sight ──
  measureNav();
  searchInput.value = filters.query;
  if (memory.searchOpen || filters.query) setSearch(true, false);
  applyFilters();
  setStage('overview', false);
  art.show(catalogue.defaultImage);
  const first = settle(viewOf(initialParams), catalogue);
  noteRoute(routeOf(first));
  if (first.panel === 'overview') {
    if (memory.scrollY > 0) win.scrollTo({ top: memory.scrollY, behavior: 'instant' });
    placeSpine();
  } else {
    applyView(viewOf(initialParams), 'instant');
  }
  // the shelves are fetched once the timeline stands, so a shelf seldom has to wait
  const idle = win.setTimeout(() => { if (!shelves) fetchShelves(); }, 1200);
  disposers.push(() => win.clearTimeout(idle));

  return (params) => applyView(viewOf(params), 'animate');
}
