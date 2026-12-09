/**
 * The Great Library: the timeline as Ecclesia draws it on its Library (components/library.tsx and library-timeline-controls.tsx there).
 * One gold line runs down the middle of the page; each age is a cap on the line, with a menu that jumps between the ages; each stop is one
 * row, its date to the left of the line, a dot on the line and its name to the right (a scroll beside the name of a text). Behind the page
 * stands one picture at a time, in one sticky stage: the stop whose row crosses the middle of the screen (an IntersectionObserver, no
 * scroll handler), the row under the pointer or with focus, and on a stop's own page that stop's.
 *
 * Choosing a name zooms into it, as on Ecclesia: the timeline grows towards the row and fades, the name flies word by word to the head of
 * the stop's own page, and the line docks at the left with the date and dot beside the name. That page gives the stop's age, what it is,
 * its introduction, one link ("Explore his works", "Explore the text", "Explore Biblia") and the picture's credit. The link moves the camera
 * one screen to the right, to the stop's shelf: its books, one row each, each row a link to the reader.
 *
 * Every step has its own address: #/library (the timeline), #/library/<shelf> (a stop's page), #/library/<shelf>/works (its shelf). Back is
 * one step at a time: the shelf's own link, the docked date on a stop's page, Escape, the left arrow, a sideways swipe, or the browser's Back.
 * All motion is CSS transitions (readers.css): the camera only under prefers-reduced-motion: no-preference; with reduced motion every step
 * is a fade, opacity only, and nothing travels.
 */
import { h } from '../dom';
import { glyph } from './glyphs';
import { dateText, isLongDate } from './logic';
import { createMenu, menuGroup, type Menu } from './menu';
import type { View } from '../screens/view';
import catalogue from './data/standalone-readers.json';
import './readers.css';

const pictures: Record<string, string> = {
  bible: new URL('./stage/gl-stage-bible.webp', import.meta.url).href,
  homer: new URL('./stage/gl-stage-homer.webp', import.meta.url).href,
  herodotus: new URL('./stage/gl-stage-herodotus.webp', import.meta.url).href,
  euclid: new URL('./stage/gl-stage-euclid.webp', import.meta.url).href,
  augustine: new URL('./stage/gl-stage-augustine.webp', import.meta.url).href,
};
/** The cloth of the small covers, in turn: Ecclesia's own seven (accentColors in its components/library.tsx). */
const CLOTH = ['#704c3a', '#34473a', '#6d3f3d', '#344958', '#745b37', '#454239', '#523a4b'];
/** Where a stop's dot sits below the top of its date, and half the dot (readers.css --marker-top, --dot): the docked pin is placed by them. */
const PIN_DROP = 8 + 9 / 2;
export function forgetLibrary(): void { /* No account or navigation state belongs to this catalogue. */ }

type Stop = (typeof catalogue.stops)[number];
/** A row of a shelf: a reader, or a work inside one. Without `url` its reader has no public address yet (Herodotus): it is named, not linked, and `held` says why. */
interface Reader { id: string; title: string; edition: string; lang: string; url?: string; held?: string }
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
  const imageOf = (stop: Stop) => catalogue.images[stop.image as keyof typeof catalogue.images];
  const isText = (stop: Stop): boolean => stop.shelf.kind === 'text';

  // ── the picture behind the page ──
  const stage = h('div', { class: 'gl-stage', role: 'group', 'aria-label': 'Artwork for the stop in view' });
  const arts = new Map<string, HTMLElement>();
  stops.forEach((stop, i) => {
    const image = imageOf(stop);
    const img = h('img', {
      class: 'gl-art', 'data-art': stop.image, src: pictures[stop.image], alt: image.alt, width: image.width, height: image.height, decoding: 'async',
      loading: i === 0 ? 'eager' : 'lazy', style: `--pos-d: ${image.focus.desktop}; --pos-m: ${image.focus.mobile}`,
    });
    arts.set(stop.id, img); stage.append(img);
  });
  stage.append(h('div', { class: 'gl-scrim', 'aria-hidden': 'true' }));

  // ── the timeline: the ages as caps on one line, a row for each stop ──
  interface Row { li: HTMLElement; name: HTMLButtonElement; label: HTMLElement; marker: HTMLElement }
  const rows = new Map<string, Row>();
  const ages = new Map<string, { section: HTMLElement; menu: Menu }>();
  const menus = menuGroup();
  const spine = h('span', { class: 'gl-chronicle-spine', 'aria-hidden': 'true' });
  const chronicle = h('section', { class: 'gl-chronicle', 'aria-label': 'The works, in order of time' }, spine);
  for (const era of catalogue.eras) {
    const mine = stops.filter((stop) => stop.era === era.id);
    if (!mine.length) continue;
    const menu = createMenu(doc, win, menus, {
      wrapper: 'gl-era-control', trigger: 'gl-era-trigger', value: era.name, label: 'Jump to an age', role: 'menuitem',
      options: () => catalogue.eras.filter((e) => ages.has(e.id)).map((e) => ({ id: e.id, name: e.name, current: e.id === era.id })),
      onSelect: (id) => jumpTo(id),
    });
    const list = h('ol', { class: 'gl-era-rows' });
    for (const stop of mine) {
      const marker = h('span', { class: 'gl-marker', 'aria-hidden': 'true' });
      const label = h('span', { class: 'gl-name-label' }, ...words(stop.title));
      const name = h('button', { type: 'button', class: 'gl-name', id: `gl-entry-${stop.id}`, 'data-open': stop.shelf.id, 'aria-label': stop.title },
        marker, isText(stop) ? glyph(doc, 'scroll', 16, 'gl-kind') : null, label, glyph(doc, 'forward', 15, 'gl-entry-arrow')) as HTMLButtonElement;
      const li = h('li', { class: 'gl-row', 'data-stop': stop.id, 'data-text': String(isText(stop)) },
        h('span', { class: 'gl-date', 'data-long': String(isLongDate(stop.dates)) }, dateText(stop.dates)),
        h('div', { class: 'gl-row-body' }, name));
      rows.set(stop.id, { li, name, label, marker });
      list.append(li);
    }
    const section = h('section', { class: 'gl-era', id: `gl-era-${era.id}`, 'aria-label': era.name }, h('div', { class: 'gl-cap' }, menu.el), list);
    ages.set(era.id, { section, menu });
    chronicle.append(section);
  }

  const head = h('header', { class: 'gl-head', 'data-stop': stops[0]!.id },
    h('h1', {}, 'The Great Library'));
  const flow = h('div', { class: 'gl-flow' }, head, chronicle);

  // ── a stop's own page: the line docked at the left with its date and dot, then the stop ──
  interface Profile { el: HTMLElement; slice: HTMLButtonElement; pin: HTMLElement; line: HTMLElement; title: HTMLElement; explore: HTMLButtonElement }
  const profiles = new Map<string, Profile>();
  const profileSide = h('div', { class: 'gl-panel gl-panel-profile' });
  for (const stop of stops) {
    const image = imageOf(stop);
    const title = h('h2', { id: `gl-h-${stop.id}`, tabindex: -1 }, ...words(stop.title));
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
      h('p', { class: 'gl-credit' }, `Artwork: ${image.credit}. ${image.licence}. Source: `, h('span', { class: 'gl-source' }, image.source.replace(/^https:\/\//, ''))));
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
  for (const stop of stops) {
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

  const focusOn = (id: string): void => {
    if (root.getAttribute('data-active') === id && arts.get(id)?.classList.contains('is-current')) return;
    root.setAttribute('data-active', id);
    for (const [key, img] of arts) {
      const on = key === id;
      img.classList.toggle('is-current', on);
      if (on) img.removeAttribute('aria-hidden'); else img.setAttribute('aria-hidden', 'true');
    }
  };
  focusOn(stops[0]!.id);
  root.setAttribute('data-ready', '');
  let here: Place | undefined;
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
    const choose = (): void => {
      if (here) return;
      const id = atTop ? stops[0]!.id : middle[middle.length - 1];
      if (id) focusOn(id);
    };
    const watcher = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).dataset.stop!;
        const at = middle.indexOf(id);
        if (at >= 0) middle.splice(at, 1);
        if (e.isIntersecting) middle.push(id);
      }
      choose();
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    for (const r of rows.values()) watcher.observe(r.li);
    const top = new IntersectionObserver((entries) => {
      for (const e of entries) atTop = e.isIntersecting;
      choose();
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
  const same = (a?: Place, b?: Place): boolean => a?.stop === b?.stop && a?.panel === b?.panel;
  const apply = (next: Place | undefined, instant: boolean): void => {
    const before = here;
    if (same(before, next)) return;
    // zooming in from the timeline: where the name, its dot and the line stand before anything moves
    const row = !before && next && !instant && !reduced() ? rows.get(next.stop.id) : undefined;
    const from = row ? {
      words: [...row.label.querySelectorAll('.gl-word')].map((w) => w.getBoundingClientRect()),
      size: parseFloat(win.getComputedStyle(row.name).fontSize) || 0,
      marker: row.marker.getBoundingClientRect(),
      lineX: spine.getBoundingClientRect().left,
    } : undefined;
    if (row && from) {
      // the timeline grows towards the dot of the chosen row
      const box = flow.getBoundingClientRect();
      flow.style.transformOrigin = `${Math.round(from.marker.left - box.left)}px ${Math.round(from.marker.top - box.top)}px`;
      root.setAttribute('data-entering', '');
    }
    if (!before && next) savedY = win.scrollY;
    here = next;
    const panel = next?.panel ?? 'timeline';
    root.toggleAttribute('data-instant', instant);
    if (next) {
      focusOn(next.stop.id);
      for (const [id, p] of profiles) { p.el.hidden = id !== next.stop.id; p.slice.hidden = id !== next.stop.id; }
      for (const [id, s] of shelves) s.el.hidden = id !== next.stop.id;
    }
    root.setAttribute('data-panel', panel);
    for (const [id, r] of rows) r.li.toggleAttribute('data-selected', id === next?.stop.id);
    flow.toggleAttribute('inert', !!next);
    gallery.toggleAttribute('inert', !next);
    profileSide.toggleAttribute('inert', panel !== 'profile');
    shelfSide.toggleAttribute('inert', panel !== 'shelf');
    for (const [id, p] of profiles) p.explore.setAttribute('aria-expanded', String(panel === 'shelf' && id === next?.stop.id));
    const profile = next ? profiles.get(next.stop.id)! : undefined;
    if (profile) {
      if (panel === 'profile' && !(before && before.stop === next!.stop)) profileSide.scrollTop = 0;
      if (panel === 'shelf' && !(before && before.stop === next!.stop)) shelfSide.scrollTop = 0;
      placePin(profile);
    }
    if (profile && from) {
      // each word of the name starts where it stood in its row, at the row's size; the pin and the line start on the timeline
      const scale = from.size / (parseFloat(win.getComputedStyle(profile.title).fontSize) || 1);
      profile.title.querySelectorAll<HTMLElement>('.gl-word').forEach((word, i) => {
        const at = from.words[i];
        if (!at) return;
        const to = word.getBoundingClientRect();
        word.style.transform = `translate(${Math.round(at.left - to.left)}px, ${Math.round(at.top - to.top)}px) scale(${scale.toFixed(4)})`;
      });
      const dot = profile.pin.querySelector('.gl-marker')!.getBoundingClientRect();
      profile.pin.style.transform = `translate(${Math.round(from.marker.left - dot.left)}px, ${Math.round(from.marker.top - dot.top)}px)`;
      profile.line.style.transform = `translateX(${Math.round(from.lineX - profile.line.getBoundingClientRect().left)}px)`;
      // the starting places are drawn once, then everything travels to where it belongs
      void root.offsetWidth;
      root.removeAttribute('data-entering');
      profile.title.querySelectorAll<HTMLElement>('.gl-word').forEach((word) => { word.style.transform = ''; });
      profile.pin.style.transform = '';
      profile.line.style.transform = '';
    }
    // where focus goes: the heading of what has come into view, or, coming back, the control that led away from it
    if (next?.panel === 'profile') {
      if (before?.panel === 'shelf' && before.stop === next.stop) profile!.explore.focus({ preventScroll: true });
      else profile!.title.focus({ preventScroll: true });
    } else if (next?.panel === 'shelf') shelves.get(next.stop.id)!.title.focus({ preventScroll: true });
    else if (before) { win.scrollTo(0, savedY); rows.get(before.stop.id)!.name.focus({ preventScroll: true }); }
  };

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
  for (const stop of stops) {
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

  /** `['homer']` is Homer's page, `['homer', 'works']` his shelf; anything else is the timeline. */
  const wanted = (p: readonly string[]): Place | undefined => {
    const stop = stops.find((s) => s.shelf.id === p[0]);
    if (!stop || p.length > 2) return undefined;
    if (p.length === 1) return { stop, panel: 'profile' };
    return p[1] === 'works' ? { stop, panel: 'shelf' } : undefined;
  };
  view.onParams?.((next) => { const place = wanted(next); pushed = Math.min(pushed, depth(place)); apply(place, false); });
  apply(wanted(params), true);
}
