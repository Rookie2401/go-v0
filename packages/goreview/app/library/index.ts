/**
 * The Great Library: the timeline as Ecclesia draws it on its Library (components/library.tsx and library-timeline-controls.tsx there).
 * One gold line runs down the middle of the page; each age is a cap on the line, with a menu that jumps between the ages; each stop is one
 * row, its date to the left of the line, a dot on the line and its name to the right (a scroll beside the name of a text). Behind the page
 * stands one picture at a time, in one sticky stage: the stop whose row crosses the middle of the screen (an IntersectionObserver, no
 * scroll handler), the row under the pointer or with focus, and on a stop's own page that stop's. One picture fades over the one before at a
 * time: a picture chosen meanwhile waits its turn, and none fades in before it has loaded.
 *
 * Choosing a name zooms into it, as on Ecclesia: the timeline grows towards the row and fades, the name flies word by word to the head of
 * the stop's own page, and the line docks at the left with the date and dot beside the name. Back to the timeline is the same flight in
 * reverse: the name, dot and line fly home while the timeline shrinks back around them, and the timeline's picture holds until the reader
 * scrolls. A tap during that flight turns it round (the same name) or waits for the landing (another). That page gives the stop's age, what it is,
 * its introduction, one link ("Explore his works", "Explore the text", "Explore Biblia") and the picture's credit. The link moves the camera
 * one screen to the right, to the stop's shelf: its books, one row each, each row a link to the reader.
 *
 * Every step has its own address: #/library (the timeline), #/library/<shelf> (a stop's page), #/library/<shelf>/works (its shelf). Back is
 * one step at a time: the shelf's own link, the docked date on a stop's page, Escape, the left arrow, a sideways swipe, or the browser's Back.
 * All motion is CSS transitions (readers.css). The camera moves for every reader, as Ecclesia's does whatever the motion setting (owner,
 * 2026-12-09); with reduced motion only the small touches keep still and the picture's fade is short, as on Ecclesia.
 */
import { h } from '../dom';
import { glyph } from './glyphs';
import { dateText, isLongDate } from './logic';
import { createMenu, menuGroup, type Menu } from './menu';
import { dropFrame, nextFrame } from './frames';
import type { View } from '../screens/view';
import catalogue from './data/standalone-readers.json';
import './readers.css';

const pictures: Record<string, string> = {
  homer: new URL('./stage/gl-stage-homer.webp', import.meta.url).href,
  herodotus: new URL('./stage/gl-stage-herodotus.webp', import.meta.url).href,
  euclid: new URL('./stage/gl-stage-euclid.webp', import.meta.url).href,
  'greek-new-testament': new URL('./stage/gl-stage-greek-new-testament.webp', import.meta.url).href,
  augustine: new URL('./stage/gl-stage-augustine.webp', import.meta.url).href,
  'masoretic-text': new URL('./stage/gl-stage-masoretic-text.webp', import.meta.url).href,
};
/** The cloth of the small covers, in turn: Ecclesia's own seven (accentColors in its components/library.tsx). */
const CLOTH = ['#704c3a', '#34473a', '#6d3f3d', '#344958', '#745b37', '#454239', '#523a4b'];
/** Where a stop's dot sits below the top of its date, and half the dot (readers.css --marker-top, --dot): the docked pin is placed by them. */
const PIN_DROP = 8 + 9 / 2;
/** readers.css: the camera's zoom (--camera-zoom) and one picture's fade over the one before (--art-fade). */
const ZOOM_MS = 980;
const ART_FADE_MS = 900;
/** Opening a stop, its picture waits until the timeline starts to fade (readers.css: .gl-flow's opacity, delayed .4s), so the two change together. */
const ART_WITH_ZOOM_MS = 300;
export function forgetLibrary(): void { /* No account or navigation state belongs to this catalogue. */ }

type Stop = (typeof catalogue.stops)[number];
/** A row of a shelf: a reader, or a work inside one. Without `url` its reader has no public address yet (Herodotus): it is named, not linked, and `held` says why. */
interface Reader { id: string; title: string; edition: string; lang: string; url?: string; held?: string }
/** The two filters over the timeline, side by side; they work together (owner, 2026-12-09: "two adjacent filters, not either or"). */
type Facet = 'language' | 'discipline';
/** Where the Library stands, besides the timeline: a stop's own page, or its shelf. */
interface Place { stop: Stop; panel: 'profile' | 'shelf' }

/** A name set word by word, so each word can fly from its row to the head of its page. */
const words = (name: string): (HTMLElement | string)[] =>
  name.split(/(\s+)/).filter(Boolean).map((part) => (/^\s+$/.test(part) ? part : h('span', { class: 'gl-word' }, part)));

export function mountLibrary(host: HTMLElement, view: View, params: readonly string[]): void {
  if (!view.alive()) return;
  const doc = host.ownerDocument;
  const win = doc.defaultView ?? window;
  const stops = catalogue.stops;
  /** What stands on a stop's shelf: its works where it names them (Homer's three, Augustine's two, each inside its one reader), otherwise its readers. */
  const booksOf = (stop: Stop): readonly Reader[] => ('works' in stop ? stop.works : undefined) ?? stop.readers;
  /** A stop's picture and its record; a stop with none recorded yet (the Bibles in translation) has none, and stands on the plain stage. */
  const imageOf = (stop: Stop) => (stop.image ? catalogue.images[stop.image as keyof typeof catalogue.images] : undefined);
  /** How a stop stands on the timeline: by default its title, marked as its shelf is (an author round, a text square, with a book);
   *  a stop may name itself otherwise there (Euclid stands as the author, as Homer does, while his page stays the Elements'). */
  const entryOf = (stop: Stop): { name: string; kind: string } =>
    ('entry' in stop && stop.entry) || { name: stop.title, kind: stop.shelf.kind };
  // the dot on the page is the row's dot carried there, so it keeps the row's shape
  const isText = (stop: Stop): boolean => entryOf(stop).kind === 'text';

  // ── the picture behind the page ──
  const stage = h('div', { class: 'gl-stage', role: 'group', 'aria-label': 'Artwork for the stop in view' });
  const arts = new Map<string, HTMLElement>();
  stops.forEach((stop, i) => {
    const image = imageOf(stop);
    // without a picture, a plain layer of the stage's own ground takes the picture's place, so the one before fades away the same way
    const img = image && stop.image ? h('img', {
      class: 'gl-art', 'data-art': stop.image, src: pictures[stop.image], alt: image.alt, width: image.width, height: image.height, decoding: 'async',
      loading: i === 0 ? 'eager' : 'lazy', style: `--pos-d: ${image.focus.desktop}; --pos-m: ${image.focus.mobile}`,
    }) : h('div', { class: 'gl-art gl-art--plain', 'data-art': 'none', 'data-stop': stop.id, 'aria-hidden': 'true' });
    arts.set(stop.id, img); stage.append(img);
  });
  stage.append(h('div', { class: 'gl-scrim', 'aria-hidden': 'true' }));

  const onLine = stops;

  // ── the timeline: a row for each stop on one line, in order of time, under caps on the line for the periods ──
  interface Row { li: HTMLElement; name: HTMLButtonElement; label: HTMLElement; marker: HTMLElement }
  const rows = new Map<string, Row>();
  const ages = new Map<string, { section: HTMLElement; menu: Menu }>();
  const menus = menuGroup();
  const spine = h('span', { class: 'gl-chronicle-spine', 'aria-hidden': 'true' });
  const chronicle = h('section', { class: 'gl-chronicle' }, spine);
  for (const stop of onLine) {
    const marker = h('span', { class: 'gl-marker', 'aria-hidden': 'true' });
    const label = h('span', { class: 'gl-name-label' }, ...words(entryOf(stop).name));
    const name = h('button', { type: 'button', class: 'gl-name', id: `gl-entry-${stop.id}`, 'data-open': stop.shelf.id, 'aria-label': entryOf(stop).name },
      marker, isText(stop) ? glyph(doc, 'scroll', 16, 'gl-kind') : null, label, glyph(doc, 'forward', 15, 'gl-entry-arrow')) as HTMLButtonElement;
    const li = h('li', { class: 'gl-row', 'data-stop': stop.id, 'data-text': String(isText(stop)) },
      h('span', { class: 'gl-date', 'data-long': String(isLongDate(stop.dates)) }, dateText(stop.dates)),
      h('div', { class: 'gl-row-body' }, name));
    rows.set(stop.id, { li, name, label, marker });
  }
  /** The filters: each names its choices and says which a stop has. A stop is shown when it has every choice made. */
  const FACETS: Record<Facet, { caption: string; all: string; label: string; groups: readonly { id: string; name: string }[]; key(stop: Stop): string }> = {
    language: { caption: 'Language', all: 'All languages', label: 'Show the works in one language', groups: catalogue.languages, key: (stop) => stop.originalLang },
    discipline: { caption: 'Discipline', all: 'All disciplines', label: 'Show the works of one discipline', groups: catalogue.disciplines, key: (stop) => stop.discipline },
  };
  const FACET_IDS = Object.keys(FACETS) as Facet[];
  const want: Record<Facet, string> = { language: 'all', discipline: 'all' };
  /** Whether a stop has every choice made (`except` one filter: what the other filter leaves, for that filter's counts). */
  const shows = (stop: Stop, except?: Facet): boolean => FACET_IDS.every((f) => f === except || want[f] === 'all' || FACETS[f].key(stop) === want[f]);
  const nameOf = (f: Facet): string => FACETS[f].groups.find((g) => g.id === want[f])?.name ?? FACETS[f].all;
  const none = h('p', { class: 'gl-none', role: 'status', hidden: true });
  let arriving = 0;
  /** Draws the timeline afresh for the filters: in order of time, under the periods that still hold a stop; the rows are the same, the ones
   *  filtered out hidden. A change asked for fades the timeline in where it stands (readers.css). */
  function lay(asked: boolean): void {
    menus.closeAll();
    ages.clear();
    const sections: HTMLElement[] = [];
    for (const era of catalogue.eras) {
      const mine = onLine.filter((stop) => stop.era === era.id);
      for (const stop of mine) rows.get(stop.id)!.li.hidden = !shows(stop);
      if (!mine.some((stop) => shows(stop))) continue;
      const menu = createMenu(doc, win, menus, {
        wrapper: 'gl-era-control', trigger: 'gl-era-trigger', value: era.name, label: 'Jump to a period', role: 'menuitem',
        options: () => catalogue.eras.filter((g) => ages.has(g.id)).map((g) => ({ id: g.id, name: g.name, current: g.id === era.id })),
        onSelect: (id) => jumpTo(id),
      });
      const section = h('section', { class: 'gl-era', id: `gl-era-${era.id}`, 'aria-label': era.name },
        h('div', { class: 'gl-cap' }, menu.el), h('ol', { class: 'gl-era-rows' }, ...mine.map((stop) => rows.get(stop.id)!.li)));
      ages.set(era.id, { section, menu });
      sections.push(section);
    }
    const lang = want.language === 'all' ? '' : `${nameOf('language')} `;
    none.textContent = want.discipline === 'all' ? `No works in ${nameOf('language')} yet.` : `No ${lang}works in ${nameOf('discipline')} yet.`;
    none.hidden = sections.length > 0;
    chronicle.toggleAttribute('data-empty', !sections.length);
    chronicle.setAttribute('aria-label', 'The works, in order of time');
    // the timeline fades in where it stands (readers.css: opacity only)
    if (asked) { dropFrame(win, arriving); chronicle.setAttribute('data-arranging', ''); }
    chronicle.replaceChildren(spine, ...sections, none);
    if (asked) arriving = nextFrame(win, () => chronicle.removeAttribute('data-arranging'));
  }
  lay(false);
  const filterMenus = {} as Record<Facet, Menu>;
  for (const f of FACET_IDS) {
    const facet = FACETS[f];
    filterMenus[f] = createMenu(doc, win, menus, {
      wrapper: `gl-filter gl-filter-${f}`, trigger: 'gl-filter-trigger', caption: facet.caption, value: facet.all, label: facet.label, role: 'menuitemradio',
      // each choice says how many works it holds among those the other filter leaves
      options: () => [{ id: 'all', name: facet.all, current: want[f] === 'all', count: onLine.filter((s) => shows(s, f)).length },
        ...facet.groups.map((g) => ({ id: g.id, name: g.name, current: want[f] === g.id, count: onLine.filter((s) => shows(s, f) && facet.key(s) === g.id).length }))],
      onSelect: (id) => {
        if (id === want[f]) return;
        want[f] = id;
        lay(true);
        filterMenus[f].setValue(nameOf(f));
        filterMenus[f].trigger.focus({ preventScroll: true });
      },
    });
  }
  /** A stop opened by its address while the filters hide it: the filters are cleared, so its row is there to come back to. */
  const reveal = (stop: Stop): void => {
    if (shows(stop)) return;
    for (const f of FACET_IDS) { want[f] = 'all'; filterMenus[f].setValue(FACETS[f].all); }
    lay(false);
  };
  const firstShown = (): string => (onLine.find((stop) => shows(stop)) ?? onLine[0]!).id;

  const head = h('header', { class: 'gl-head', 'data-stop': stops[0]!.id },
    h('h1', {}, 'The Great Library'),
    h('div', { class: 'gl-filters', role: 'group', 'aria-label': 'Filter the works' }, ...FACET_IDS.map((f) => filterMenus[f].el)));
  const flow = h('div', { class: 'gl-flow' }, head, chronicle);

  // ── a stop's own page: the line docked at the left with its date and dot, then the stop ──
  interface Profile { el: HTMLElement; slice: HTMLButtonElement; pin: HTMLElement; line: HTMLElement; title: HTMLElement; explore: HTMLButtonElement }
  const profiles = new Map<string, Profile>();
  const profileSide = h('div', { class: 'gl-panel gl-panel-profile' });
  for (const stop of onLine) {
    const image = imageOf(stop);
    const title = h('h2', { id: `gl-h-${stop.id}`, tabindex: -1 }, ...words(stop.title));
    // words of the page's name with none in the row to fly from (the row says "Euclid", the page "Euclid's Elements") fade in as the zoom
    // lands, and fade first on the way home (readers.css)
    const inRow = rows.get(stop.id)!.label.querySelectorAll('.gl-word').length;
    title.querySelectorAll<HTMLElement>('.gl-word').forEach((w, i) => { if (i >= inRow) w.setAttribute('data-unmatched', ''); });
    const explore = h('button', { type: 'button', class: 'gl-link', 'aria-expanded': 'false', 'aria-controls': `gl-shelf-${stop.shelf.id}`, 'data-open': stop.shelf.id },
      stop.shelf.open, glyph(doc, 'forward', 17)) as HTMLButtonElement;
    const pin = h('span', { class: 'gl-pin' },
      h('span', { class: 'gl-date', 'data-long': String(isLongDate(stop.dates)) }, dateText(stop.dates)),
      h('span', { class: 'gl-marker' }));
    const line = h('span', { class: 'gl-dock-line' });
    // the docked line, its date and its dot are one control, as on Ecclesia: it leads back to the timeline
    const slice = h('button', { type: 'button', class: 'gl-slice', 'data-stop': stop.id, 'data-text': String(isText(stop)), hidden: true,
      'aria-label': `${stop.dates} · ${stop.title}. Back to timeline`, title: 'Back to timeline' }, line, pin) as HTMLButtonElement;
    const el = h('section', { class: 'gl-profile', id: `gl-profile-${stop.id}`, 'data-stop': stop.id, 'aria-labelledby': title.id, hidden: true },
      h('div', { class: 'gl-profile-title' },
        h('p', { class: 'gl-label' }, stop.label),
        title,
        h('p', { class: 'gl-original', lang: stop.originalLang }, stop.original)),
      h('div', { class: 'gl-profile-description' },
        h('p', { class: 'gl-label' }, stop.about),
        h('p', { class: 'gl-intro' }, stop.intro)),
      h('p', { class: 'gl-explore' }, explore),
      image ? h('p', { class: 'gl-credit' }, `Artwork: ${image.credit}. ${image.licence}. Source: `, h('span', { class: 'gl-source' }, image.source.replace(/^https:\/\//, ''))) : null);
    profiles.set(stop.id, { el, slice, pin, line, title, explore });
    profileSide.append(slice, el);
  }

  // ── the shelves: one for each stop, one screen to the right of its page; only the open one is shown ──
  let bound = 0;
  const book = (reader: Reader): HTMLElement => {
    const parts = [
      // the cover repeats the title beside it, so it is kept from assistive technology
      h('span', { class: 'gl-cover', style: `--cover: ${CLOTH[bound++ % CLOTH.length]}`, 'aria-hidden': 'true' },
        h('span', { class: 'gl-cover-title', lang: reader.lang }, reader.title)),
      h('span', { class: 'gl-list-info' },
        h('span', { class: 'gl-list-title', lang: reader.lang }, reader.title),
        h('span', { class: 'gl-list-facts' }, reader.edition)),
    ];
    // a reader with a public address is one link, the whole row; one without is named and says why it cannot be opened: nothing to press
    return h('li', {}, reader.url
      ? h('a', { class: 'gl-list-row', href: reader.url, 'data-reader': reader.id }, ...parts, h('span', { class: 'gl-list-state' }, 'Read', glyph(doc, 'forward', 14)))
      : h('div', { class: 'gl-list-row gl-list-row--held', 'data-reader': reader.id }, ...parts, h('span', { class: 'gl-list-state' }, reader.held ?? 'Not yet published')));
  };
  const shelves = new Map<string, { el: HTMLElement; title: HTMLElement }>();
  const shelfSide = h('div', { class: 'gl-panel gl-panel-shelf' });
  for (const stop of onLine) {
    const { shelf } = stop;
    const title = h('h2', { id: `gl-h-shelf-${shelf.id}`, tabindex: -1 }, shelf.title);
    const back = h('button', { type: 'button', class: 'gl-link gl-back', 'aria-keyshortcuts': 'ArrowLeft Escape' }, glyph(doc, 'back', 16), shelf.back) as HTMLButtonElement;
    back.addEventListener('click', () => stepBack());
    const el = h('section', { class: 'gl-shelf', id: `gl-shelf-${shelf.id}`, 'data-shelf': shelf.id, 'data-kind': shelf.kind, 'aria-labelledby': title.id, hidden: true },
      back,
      h('p', { class: 'gl-label' }, shelf.label),
      title,
      h('ul', { class: 'gl-list', 'aria-label': shelf.list }, ...booksOf(stop).map(book)));
    shelves.set(stop.id, { el, title });
    shelfSide.append(el);
  }
  const track = h('div', { class: 'gl-track' }, h('div', { class: 'gl-rail', 'aria-hidden': 'true' }), profileSide, shelfSide);
  const gallery = h('div', { class: 'gl-gallery', inert: true }, track);
  const root = h('div', { class: 'gl', 'data-active': stops[0]!.id, 'data-panel': 'timeline' }, h('div', { class: 'gl-frame' }, stage, flow, gallery));

  // ── the picture: one in front and the one it covers behind it, never more (Ecclesia's TimelineArtwork) ──
  // A new picture fades in over the old only once it has loaded, and only once the fade before it has finished: the latest one wanted
  // follows, and those passed over in between are never shown. The old one is taken away only when it is covered. A picture that fails
  // to load leaves the old one in place. `is-current` and data-active say at once which stop the picture belongs to; data-layer is what
  // shows.
  let front = stops[0]!.id;
  let behind: string | undefined;
  let chosen = front;
  let fading = false;
  let fadeTimer = 0;
  const layer = (id: string, state?: 'front' | 'back'): void => {
    const img = arts.get(id)!;
    if (state) img.setAttribute('data-layer', state); else img.removeAttribute('data-layer');
  };
  const loaded = (img: HTMLImageElement): Promise<void> => {
    if (!(img instanceof win.HTMLImageElement)) return Promise.resolve();
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    img.loading = 'eager';
    return typeof img.decode === 'function' ? img.decode() : Promise.resolve();
  };
  const fadeTo = (delayMs: number): void => {
    const id = chosen;
    if (id === front) return;
    const img = arts.get(id) as HTMLImageElement;
    fading = true;
    loaded(img).then(() => {
      if (!view.alive()) return;
      if (behind) layer(behind);
      layer(front, 'back');
      behind = front; front = id;
      img.style.transitionDelay = delayMs ? `${delayMs}ms` : '';
      layer(id, 'front');
      fadeTimer = win.setTimeout(() => {
        if (behind) layer(behind);
        behind = undefined; fading = false; img.style.transitionDelay = '';
        if (chosen !== front) fadeTo(0);
      }, delayMs + ART_FADE_MS + 40);
    }, () => { fading = false; chosen = front; });
  };
  /** `delayMs` holds the fade back (opening a stop); `instant` puts the picture in place at once (an address opened directly). */
  const showPicture = (id: string, delayMs = 0, instant = false): void => {
    chosen = id;
    if (instant) {
      win.clearTimeout(fadeTimer); fading = false; behind = undefined; front = id;
      for (const key of arts.keys()) layer(key, key === id ? 'front' : undefined);
      return;
    }
    if (!fading) fadeTo(delayMs);
  };
  const focusOn = (id: string, delayMs = 0, instant = false): void => {
    if (root.getAttribute('data-active') !== id || !arts.get(id)!.classList.contains('is-current')) {
      root.setAttribute('data-active', id);
      for (const [key, img] of arts) {
        const on = key === id;
        img.classList.toggle('is-current', on);
        if (on && img.tagName === 'IMG') img.removeAttribute('aria-hidden'); else img.setAttribute('aria-hidden', 'true');
      }
    }
    showPicture(id, delayMs, instant);
  };
  focusOn(stops[0]!.id, 0, true);
  view.onDispose(() => win.clearTimeout(fadeTimer));
  root.setAttribute('data-ready', '');
  let here: Place | undefined;
  /** A stop's name on its way home to its row (zooming back out), and a stop chosen meanwhile, opened when it lands. */
  let returning: { stop: Stop; timer: number; queued?: Place } | undefined;
  /** Back on the timeline, the picture stays the stop's that was open until the reader scrolls (as on Ecclesia). */
  let holding = false;
  for (const [id, row] of rows) {
    row.li.addEventListener('focusin', () => focusOn(id));
    // a pointer that rests on a name brings its picture, as on Ecclesia; a finger does not (it scrolls)
    row.name.addEventListener('pointerenter', (e) => { if ((e as PointerEvent).pointerType !== 'touch' && !here) focusOn(id); });
  }
  host.append(root);

  // the shell's own bar stays at the top of the screen: the caps of the ages and a stop's page stand beneath it
  const measureBar = (): void => {
    const bar = doc.querySelector('.topbar');
    root.style.setProperty('--gl-nav', `${bar ? Math.round(bar.getBoundingClientRect().height) : 0}px`);
  };
  measureBar();

  if (typeof IntersectionObserver === 'function') {
    // the row that crosses the middle band of the screen is the one in focus; while the heading is still in the top half of the screen
    // (the top of the page), the first stop is. Both fire on a change, never per frame.
    const middle: string[] = [];
    let atTop = true;
    // nothing is chosen while a stop is open or the camera is on its way back: the zooming rows sweep through the middle band
    const choose = (): void => {
      if (here || returning || holding) return;
      const id = atTop ? firstShown() : middle[middle.length - 1];
      if (id) focusOn(id);
    };
    // back on the timeline, the picture stays the stop's until the rows move under the reader's own scroll (a change reported once the
    // camera is home and settled), then follows them again
    const changed = (): void => {
      if (holding && !returning && !here && performance.now() - heldAt > 250) holding = false;
      choose();
    };
    const watcher = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).dataset.stop!;
        const at = middle.indexOf(id);
        if (at >= 0) middle.splice(at, 1);
        if (e.isIntersecting) middle.push(id);
      }
      changed();
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    for (const r of rows.values()) watcher.observe(r.li);
    const top = new IntersectionObserver((entries) => {
      for (const e of entries) atTop = e.isIntersecting;
      changed();
    }, { rootMargin: '0px 0px -50% 0px', threshold: 0 });
    top.observe(head);
    view.onDispose(() => { watcher.disconnect(); top.disconnect(); });
  }

  const reduced = (): boolean => (typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)').matches : true);
  const nav = (): number => parseFloat(root.style.getPropertyValue('--gl-nav')) || 0;

  /** The age's cap comes to the top of the screen, under the shell's bar; focus stays on the age's menu. */
  function jumpTo(id: string): void {
    const age = ages.get(id);
    if (!age) return;
    win.scrollTo({ top: age.section.getBoundingClientRect().top + win.scrollY - nav(), behavior: reduced() ? 'auto' : 'smooth' });
    age.menu.trigger.focus({ preventScroll: true });
  }

  /** The dot docked beside the first line of the stop's name, wherever the name falls on its page. */
  const placePin = (p: Profile): void => {
    const box = profileSide.getBoundingClientRect();
    const title = p.title.getBoundingClientRect();
    const line = parseFloat(win.getComputedStyle(p.title).lineHeight) || 0;
    p.slice.style.setProperty('--pin-top', `${Math.round(title.top - box.top + profileSide.scrollTop + line / 2 - PIN_DROP)}px`);
  };
  const onResize = (): void => { measureBar(); if (here) placePin(profiles.get(here.stop.id)!); };
  win.addEventListener('resize', onResize);
  view.onDispose(() => win.removeEventListener('resize', onResize));

  // ── the camera ──
  let savedY = 0;
  let heldAt = 0;
  const same = (a?: Place, b?: Place): boolean => a?.stop === b?.stop && a?.panel === b?.panel;
  const matrix = (el: HTMLElement): number[] | undefined => {
    const m = win.getComputedStyle(el).transform.match(/^matrix\(([^)]+)\)$/);
    return m ? m[1]!.split(',').map(Number) : undefined;
  };
  /** Where `probe` stands as `el`'s own layout puts it, without the transform `el` has now. That transform is kept, held in place with no
   *  transition, so whatever moves next starts from where it is drawn (a journey reversed half way does not jump). */
  const unmoved = (el: HTMLElement, probe: HTMLElement = el): DOMRect => {
    const now = win.getComputedStyle(el).transform;
    el.style.transition = 'none';
    el.style.transform = 'none';
    const rect = probe.getBoundingClientRect();
    el.style.transform = now && now !== 'none' ? now : '';
    return rect;
  };
  /** Where a point drawn inside the zoomed timeline stands when the timeline is not zoomed. */
  const flowHome = (): ((x: number, y: number) => { x: number; y: number }) => {
    const m = matrix(flow);
    if (!m) return (x, y) => ({ x, y });
    const [a = 1, , , d = 1, e = 0, f = 0] = m;
    const [ox = 0, oy = 0] = win.getComputedStyle(flow).transformOrigin.split(' ').map((v) => parseFloat(v) || 0);
    const frame = (flow.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const bx = (frame?.left ?? 0) + flow.offsetLeft, by = (frame?.top ?? 0) + flow.offsetTop;
    return (x, y) => ({ x: bx + ox + (x - bx - ox - e) / a, y: by + oy + (y - by - oy - f) / d });
  };
  /** The timeline's zoom (readers.css --zoom-x/-y/-s), as on Ecclesia: it grows by as much as the name grows and travels as far as the
   *  name travels, about the name's first letter, so the rows keep pace with the name instead of growing away from it. */
  const pose = (origin: { x: number; y: number }, target: { x: number; y: number }, growth: number): void => {
    const frame = (flow.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const bx = (frame?.left ?? 0) + flow.offsetLeft, by = (frame?.top ?? 0) + flow.offsetTop;
    flow.style.transformOrigin = `${(origin.x - bx).toFixed(1)}px ${(origin.y - by).toFixed(1)}px`;
    flow.style.setProperty('--zoom-x', `${(target.x - origin.x).toFixed(1)}px`);
    flow.style.setProperty('--zoom-y', `${(target.y - origin.y).toFixed(1)}px`);
    flow.style.setProperty('--zoom-s', growth > 0 && Number.isFinite(growth) ? growth.toFixed(4) : '2.45');
  };
  /** The page's line drawn exactly over the timeline's (`spine`, where it stands in the viewport): moved across and down and cut to the
   *  part of the timeline's line that is in view, so the one line is all the reader sees, travelling and growing to its place, as on
   *  Ecclesia (whose timeline line is itself the line that docks). `at` is where the page's line stands without a transform. */
  const lineOver = (at: { left: number; top: number; bottom: number }, spineAt: { x: number; top: number; bottom: number }): string => {
    const top = Math.max(spineAt.top, at.top), bottom = Math.min(spineAt.bottom, at.bottom), tall = at.bottom - at.top;
    const dx = (spineAt.x - at.left).toFixed(1);
    if (!(tall > 0) || !(bottom - top > 1)) return `translate(${dx}px, 0px)`;
    return `translate(${dx}px, ${(top - at.top).toFixed(1)}px) scaleY(${((bottom - top) / tall).toFixed(4)})`;
  };
  const moversOf = (p: Profile): HTMLElement[] => [...p.title.querySelectorAll<HTMLElement>('.gl-word'), p.pin, p.line];

  /** Zooming back out: the stop's page stays while its name, its date and dot and its line fly home to the row, the timeline shrinking
   *  back around them in step; the rest of the page fades first. The page goes only once the name has landed (`land`). */
  const flyHome = (stop: Stop): void => {
    win.scrollTo(0, savedY);
    const p = profiles.get(stop.id)!;
    const r = rows.get(stop.id)!;
    const words = [...p.title.querySelectorAll<HTMLElement>('.gl-word')];
    const dot = p.pin.querySelector<HTMLElement>('.gl-marker')!;
    // where the page's pieces would stand with the scene back at rest (a shelf sliding back counts as arrived)
    const trackX = matrix(track)?.[4] ?? 0;
    const laid = words.map((w) => unmoved(w));
    const pinAt = unmoved(p.pin, dot);
    const lineAt = unmoved(p.line);
    const home = flowHome();
    const rowWords = [...r.label.querySelectorAll<HTMLElement>('.gl-word')].map((w) => { const b = w.getBoundingClientRect(); return home(b.left, b.top); });
    const m = r.marker.getBoundingClientRect();
    const markerAt = home(m.left, m.top);
    const sp = spine.getBoundingClientRect();
    const spineHome = { x: home(sp.left, sp.top).x, top: home(sp.left, sp.top).y, bottom: home(sp.left, sp.bottom).y };
    const rowSize = parseFloat(win.getComputedStyle(r.name).fontSize) || 1;
    const titleSize = parseFloat(win.getComputedStyle(p.title).fontSize) || 1;
    // a timeline already faded from sight is set to zoom out from this row (an address opened directly has never zoomed)
    if ((parseFloat(win.getComputedStyle(flow).opacity) || 0) < .02 && laid[0] && rowWords[0]) {
      flow.style.transition = 'none';
      pose(rowWords[0], { x: laid[0].left - trackX, y: laid[0].top }, titleSize / rowSize);
    }
    void root.offsetWidth;
    flow.style.transition = '';
    for (const el of moversOf(p)) el.style.transition = '';
    root.setAttribute('data-returning', '');
    const s = (rowSize / titleSize).toFixed(4);
    words.forEach((w, i) => {
      const to = rowWords[i], at = laid[i];
      if (to && at) w.style.transform = `translate(${(to.x - (at.left - trackX)).toFixed(1)}px, ${(to.y - at.top).toFixed(1)}px) scale(${s})`;
    });
    p.pin.style.transform = `translate(${(markerAt.x - (pinAt.left - trackX)).toFixed(1)}px, ${(markerAt.y - pinAt.top).toFixed(1)}px)`;
    p.line.style.transform = lineOver({ left: lineAt.left - trackX, top: lineAt.top, bottom: lineAt.bottom }, spineHome);
    returning = { stop, timer: win.setTimeout(land, ZOOM_MS + 40) };
  };
  /** The name is home: the row takes it back in the same frame as the page goes, and a stop chosen meanwhile opens. */
  function land(): void {
    const was = returning;
    if (!was) return;
    returning = undefined;
    const movers = moversOf(profiles.get(was.stop.id)!);
    gallery.style.transition = 'none';
    root.removeAttribute('data-returning');
    rows.get(was.stop.id)!.li.removeAttribute('data-selected');
    for (const el of movers) { el.style.transition = 'none'; el.style.transform = ''; }
    void root.offsetWidth;
    gallery.style.transition = '';
    for (const el of movers) el.style.transition = '';
    holding = true; heldAt = performance.now();
    if (was.queued) apply(was.queued, false);
    else rows.get(was.stop.id)!.name.focus({ preventScroll: true });
  }
  view.onDispose(() => { if (returning) win.clearTimeout(returning.timer); });

  function apply(next: Place | undefined, instant: boolean): void {
    // on the way home: the same stop chosen again turns the journey round where it is; another waits until the name has landed
    let reversing = false;
    if (returning) {
      if (!next) { returning.queued = undefined; return; }
      if (next.stop !== returning.stop) { returning.queued = next; return; }
      win.clearTimeout(returning.timer);
      const movers = moversOf(profiles.get(returning.stop.id)!);
      for (const el of movers) unmoved(el);
      void root.offsetWidth;
      root.removeAttribute('data-returning');
      returning = undefined;
      for (const el of movers) { el.style.transition = ''; el.style.transform = ''; }
      reversing = true;
    }
    const before = here;
    if (same(before, next)) return;
    if (next) reveal(next.stop);
    // zooming in from the timeline: where the name, its dot and the line stand before anything moves
    const row = !before && next && !instant && !reversing ? rows.get(next.stop.id) : undefined;
    const from = row ? {
      words: [...row.label.querySelectorAll('.gl-word')].map((w) => w.getBoundingClientRect()),
      size: parseFloat(win.getComputedStyle(row.name).fontSize) || 0,
      marker: row.marker.getBoundingClientRect(),
      spine: ((s: DOMRect) => ({ x: s.left, top: s.top, bottom: s.bottom }))(spine.getBoundingClientRect()),
    } : undefined;
    // the timeline holds still at rest until the zoom's starting places are drawn (readers.css: .gl[data-entering] .gl-flow)
    if (from) root.setAttribute('data-entering', '');
    if (!before && next && !reversing) savedY = win.scrollY;
    here = next;
    const panel = next?.panel ?? 'timeline';
    root.toggleAttribute('data-instant', instant);
    if (next) {
      // opening a stop, its picture comes in as the timeline fades, not before
      focusOn(next.stop.id, from ? ART_WITH_ZOOM_MS : 0, instant);
      holding = false;
      for (const [id, p] of profiles) { p.el.hidden = id !== next.stop.id; p.slice.hidden = id !== next.stop.id; }
      for (const [id, s] of shelves) s.el.hidden = id !== next.stop.id;
    }
    const flight = !!before && !next && !instant;
    if (flight) flyHome(before!.stop);
    root.setAttribute('data-panel', panel);
    // the chosen row gives its name to the page; zooming out, it takes the name back only when the name lands
    for (const [id, r] of rows) r.li.toggleAttribute('data-selected', id === (next ?? (flight ? before : undefined))?.stop.id);
    flow.toggleAttribute('inert', !!next);
    gallery.toggleAttribute('inert', !next);
    profileSide.toggleAttribute('inert', panel !== 'profile');
    shelfSide.toggleAttribute('inert', panel !== 'shelf');
    for (const [id, p] of profiles) p.explore.setAttribute('aria-expanded', String(panel === 'shelf' && id === next?.stop.id));
    const profile = next ? profiles.get(next.stop.id)! : undefined;
    if (profile) {
      if (panel === 'profile' && !(before && before.stop === next!.stop) && !reversing) profileSide.scrollTop = 0;
      if (panel === 'shelf' && !(before && before.stop === next!.stop)) shelfSide.scrollTop = 0;
      placePin(profile);
    }
    if (profile && from) {
      // each word of the name starts where it stood in its row, at the row's size; the pin and the line start on the timeline
      const scale = from.size / (parseFloat(win.getComputedStyle(profile.title).fontSize) || 1);
      const titleWords = [...profile.title.querySelectorAll<HTMLElement>('.gl-word')];
      const first = titleWords[0]?.getBoundingClientRect();
      if (first && from.words[0]) pose({ x: from.words[0].left, y: from.words[0].top }, { x: first.left, y: first.top }, 1 / scale);
      titleWords.forEach((word, i) => {
        const at = from.words[i];
        if (!at) return;
        const to = word.getBoundingClientRect();
        word.style.transform = `translate(${(at.left - to.left).toFixed(1)}px, ${(at.top - to.top).toFixed(1)}px) scale(${scale.toFixed(4)})`;
      });
      const dot = profile.pin.querySelector('.gl-marker')!.getBoundingClientRect();
      profile.pin.style.transform = `translate(${Math.round(from.marker.left - dot.left)}px, ${Math.round(from.marker.top - dot.top)}px)`;
      profile.line.style.transform = lineOver(profile.line.getBoundingClientRect(), from.spine);
      // the starting places are drawn once, then everything travels to where it belongs
      void root.offsetWidth;
      root.removeAttribute('data-entering');
      titleWords.forEach((word) => { word.style.transform = ''; });
      profile.pin.style.transform = '';
      profile.line.style.transform = '';
    }
    // where focus goes: the heading of what has come into view, or, coming back, the control that led away from it (zooming out, once
    // the name has landed: a hidden row cannot take focus)
    if (next?.panel === 'profile') {
      if (before?.panel === 'shelf' && before.stop === next.stop) profile!.explore.focus({ preventScroll: true });
      else profile!.title.focus({ preventScroll: true });
    } else if (next?.panel === 'shelf') shelves.get(next.stop.id)!.title.focus({ preventScroll: true });
    else if (before && !flight) {
      win.scrollTo(0, savedY);
      holding = true; heldAt = performance.now();
      rows.get(before.stop.id)!.name.focus({ preventScroll: true });
    }
  }

  // ── the addresses: a click goes forward in the browser's history, a step back goes back in it where it can ──
  const addressOf = (place?: Place): string => (place ? `#/library/${place.stop.shelf.id}${place.panel === 'shelf' ? '/works' : ''}` : '#/library');
  const depth = (place?: Place): number => (!place ? 0 : place.panel === 'profile' ? 1 : 2);
  let pushed = 0;
  const go = (next: Place): void => {
    const address = addressOf(next);
    if (win.location.hash !== address) { win.location.hash = address; pushed++; }
    apply(next, false);
  };
  function stepBack(): void {
    if (!here) return;
    const next: Place | undefined = here.panel === 'shelf' ? { stop: here.stop, panel: 'profile' } : undefined;
    if (pushed > 0) { pushed--; win.history.back(); } else win.location.hash = addressOf(next);
    apply(next, false);
  }
  for (const stop of onLine) {
    rows.get(stop.id)!.name.addEventListener('click', () => go({ stop, panel: 'profile' }));
    const p = profiles.get(stop.id)!;
    p.explore.addEventListener('click', () => go({ stop, panel: 'shelf' }));
    p.slice.addEventListener('click', () => stepBack());
  }
  // on the document, not the Library's own root: the keys must also work while focus stands on the shell's top bar
  const onKey = (e: KeyboardEvent): void => {
    if ((e.key !== 'Escape' && e.key !== 'ArrowLeft') || !here || !view.alive() || e.defaultPrevented) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
    e.preventDefault(); stepBack();
  };
  doc.addEventListener('keydown', onKey);
  view.onDispose(() => doc.removeEventListener('keydown', onKey));
  // a sideways swipe on a stop's page or its shelf steps back, as on Ecclesia (58px, and clearly more across than down)
  let swipe: { x: number; y: number } | undefined;
  root.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    swipe = here && e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : undefined;
  }, { passive: true });
  root.addEventListener('touchcancel', () => { swipe = undefined; }, { passive: true });
  root.addEventListener('touchend', (e) => {
    const start = swipe; swipe = undefined;
    const t = e.changedTouches[0];
    if (!start || !t || e.touches.length > 0) return;
    const across = Math.abs(start.x - t.clientX);
    if (across > 58 && across > Math.abs(t.clientY - start.y) * 1.5) stepBack();
  }, { passive: true });

  /** `['homer']` is Homer's page, `['homer', 'works']` his shelf; anything else is the timeline (the Bible's old `biblia` addresses too:
   *  its traditions now stand on the line, each at its own date). */
  const wanted = (p: readonly string[]): Place | undefined => {
    const stop = onLine.find((s) => s.shelf.id === p[0]);
    if (!stop || p.length > 2) return undefined;
    if (p.length === 1) return { stop, panel: 'profile' };
    return p[1] === 'works' ? { stop, panel: 'shelf' } : undefined;
  };
  view.onParams?.((next) => { const place = wanted(next); pushed = Math.min(pushed, depth(place)); apply(place, false); });
  apply(wanted(params), true);
}
