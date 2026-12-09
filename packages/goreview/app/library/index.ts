/**
 * The Great Library: three illustrated stops on a timeline, each with one large picture, and a link to every released standalone reader.
 * The pictures stand in one sticky stage behind the text. Which stop is in focus is told by an IntersectionObserver (no scroll handler) and
 * by keyboard focus; the stage then changes the picture, with an opacity cross-fade that library readers.css turns off for reduced motion.
 *
 * From a stop to its books the screen moves as Ecclesia's Great Library moves from an author to his works (components/library.tsx there):
 * one link under the stop ("Explore his works"), the camera travels one screen to the right, and the books stand on a shelf, one row each,
 * with a small bound cover, the title, a line of facts and "Read". The way back is the shelf's own link, Escape, the left arrow, a sideways
 * swipe, or the browser's Back, since every shelf has its own address (#/library/<shelf>).
 */
import { h } from '../dom';
import { glyph } from './glyphs';
import type { View } from '../screens/view';
import catalogue from './data/standalone-readers.json';
import './readers.css';

const pictures: Record<string, string> = {
  bible: new URL('./stage/gl-stage-bible.webp', import.meta.url).href,
  homer: new URL('./stage/gl-stage-homer.webp', import.meta.url).href,
  euclid: new URL('./stage/gl-stage-euclid.webp', import.meta.url).href,
};
/** The cloth of the small covers, in turn: Ecclesia's own seven (accentColors in its components/library.tsx). */
const CLOTH = ['#704c3a', '#34473a', '#6d3f3d', '#344958', '#745b37', '#454239', '#523a4b'];
export function forgetLibrary(): void { /* No account or navigation state belongs to this catalogue. */ }

export function mountLibrary(host: HTMLElement, view: View, _params: readonly string[]): void {
  if (!view.alive()) return;
  const stops = catalogue.stops;
  type Stop = (typeof stops)[number];
  type Reader = Stop['readers'][number];
  /** What stands on a stop's shelf: its works where it names them (Homer's three, all inside the one Homer reader), otherwise its readers. */
  const booksOf = (stop: Stop): readonly Reader[] => ('works' in stop ? stop.works : undefined) ?? stop.readers;
  const stage = h('div', { class: 'gl-stage', role: 'group', 'aria-label': 'Artwork for the stop in view' });
  const arts = new Map<string, HTMLElement>();
  stops.forEach((stop, i) => {
    const image = catalogue.images[stop.image as keyof typeof catalogue.images];
    const img = h('img', {
      class: 'gl-art', 'data-art': stop.image, src: pictures[stop.image], alt: image.alt, width: image.width, height: image.height, decoding: 'async',
      loading: i === 0 ? 'eager' : 'lazy', style: `--pos-d: ${image.focus.desktop}; --pos-m: ${image.focus.mobile}`,
    });
    arts.set(stop.id, img); stage.append(img);
  });
  stage.append(h('div', { class: 'gl-scrim', 'aria-hidden': 'true' }));

  // ── the timeline: each stop says what it is and has one link, which opens its shelf ──
  const openers = new Map<string, HTMLButtonElement>();
  const rows = new Map<string, HTMLElement>();
  const list = h('ol', { class: 'gl-stops' });
  stops.forEach((stop) => {
    const image = catalogue.images[stop.image as keyof typeof catalogue.images];
    const opener = h('button', { type: 'button', class: 'gl-link', 'aria-expanded': 'false', 'aria-controls': `gl-shelf-${stop.shelf.id}`, 'data-open': stop.shelf.id },
      stop.shelf.open, glyph(document, 'forward', 17)) as HTMLButtonElement;
    openers.set(stop.id, opener);
    const row = h('li', { class: 'gl-stop', 'data-stop': stop.id },
      h('section', { class: 'gl-panel', 'aria-labelledby': `gl-h-${stop.id}` },
        h('p', { class: 'gl-date' }, stop.dates),
        h('h2', { id: `gl-h-${stop.id}` }, stop.title),
        h('p', { class: 'gl-original', lang: stop.originalLang }, stop.original),
        h('p', { class: 'gl-intro' }, stop.intro),
        h('p', { class: 'gl-explore' }, opener),
        h('p', { class: 'gl-credit' }, `Artwork: ${image.credit}. ${image.licence}. Source: `, h('span', { class: 'gl-source' }, image.source.replace(/^https:\/\//, '')))));
    rows.set(stop.id, row); list.append(row);
  });

  const head = h('header', { class: 'gl-head', 'data-stop': stops[0]!.id },
    h('nav', { class: 'gl-destinations', 'aria-label': 'Go destinations' },
      h('a', { href: 'https://rookie2401.github.io/go-v0/app/' }, 'GoLearn'),
      h('a', { href: '#/review' }, 'GoReview'),
      h('a', { href: '#/library', 'aria-current': 'page' }, 'The Great Library')),
    h('h1', {}, 'The Great Library'),
    h('p', {}, 'Three works, in order of time. Scroll, and the picture follows.'));

  // ── the shelves: one for each stop, off to the right of the timeline; only the open one is shown ──
  let bound = 0;
  const book = (reader: Reader): HTMLElement => h('li', {},
    h('a', { class: 'gl-list-row', href: reader.url, 'data-reader': reader.id },
      // the cover repeats the title beside it, so it is kept from assistive technology
      h('span', { class: 'gl-cover', style: `--cover: ${CLOTH[bound++ % CLOTH.length]}`, 'aria-hidden': 'true' },
        h('span', { class: 'gl-cover-title', lang: reader.lang }, reader.title)),
      h('span', { class: 'gl-list-info' },
        h('span', { class: 'gl-list-title', lang: reader.lang }, reader.title),
        h('span', { class: 'gl-list-facts' }, reader.edition)),
      h('span', { class: 'gl-list-state' }, 'Read', glyph(document, 'forward', 14))));
  const shelves = new Map<string, HTMLElement>();
  const titles = new Map<string, HTMLElement>();
  const backs: HTMLButtonElement[] = [];
  const sideIn = h('div', { class: 'gl-side-in' });
  stops.forEach((stop) => {
    const { shelf } = stop;
    const title = h('h2', { id: `gl-h-shelf-${shelf.id}`, tabindex: -1 }, shelf.title);
    const back = h('button', { type: 'button', class: 'gl-link gl-back', 'aria-keyshortcuts': 'ArrowLeft Escape' }, glyph(document, 'back', 16), shelf.back) as HTMLButtonElement;
    const section = h('section', { class: 'gl-shelf', id: `gl-shelf-${shelf.id}`, 'data-shelf': shelf.id, 'data-kind': shelf.kind, 'aria-labelledby': title.id, hidden: true },
      back,
      h('p', { class: 'gl-label' }, shelf.label),
      title,
      h('ul', { class: 'gl-list', 'aria-label': shelf.list }, ...booksOf(stop).map(book)));
    shelves.set(stop.id, section); titles.set(stop.id, title); backs.push(back); sideIn.append(section);
  });
  const side = h('div', { class: 'gl-side', inert: true }, sideIn);
  const flow = h('div', { class: 'gl-flow', 'data-panel': 'timeline' }, head, list, side);
  const root = h('div', { class: 'gl', 'data-active': stops[0]!.id, 'data-panel': 'timeline' }, h('div', { class: 'gl-frame' }, stage, flow));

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
  for (const [id, row] of rows) row.addEventListener('focusin', () => focusOn(id));

  let open: Stop | undefined;
  host.append(root);
  if (typeof IntersectionObserver === 'function') {
    // the stop that crosses the middle band of the screen is the one in focus; it fires on a change, never per frame
    const watcher = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting && !open) focusOn((e.target as HTMLElement).dataset.stop!);
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    for (const el of [head, ...rows.values()]) watcher.observe(el);
    view.onDispose(() => watcher.disconnect());
  }

  // ── the slide: a stop opens its shelf to the side, and the address says so (#/library/biblia, #/library/homer, #/library/euclid) ──
  const win = window;
  let savedY = 0;
  let viaClick = false;
  const apply = (next: Stop | undefined, instant: boolean): void => {
    if (next === open) return;
    const before = open;
    open = next;
    flow.toggleAttribute('data-instant', instant);
    if (next) {
      if (!before) savedY = win.scrollY;
      focusOn(next.id);
      for (const [id, shelf] of shelves) shelf.hidden = id !== next.id;
      sideIn.scrollTop = 0;
    }
    const panel = next ? 'shelf' : 'timeline';
    flow.setAttribute('data-panel', panel);
    root.setAttribute('data-panel', panel);
    side.toggleAttribute('inert', !next);
    for (const part of [head, list]) part.toggleAttribute('inert', !!next);
    for (const [id, opener] of openers) opener.setAttribute('aria-expanded', String(id === next?.id));
    if (next) titles.get(next.id)!.focus({ preventScroll: true });
    else { win.scrollTo(0, savedY); openers.get(before!.id)!.focus(); }
  };
  const close = (): void => {
    if (!open) return;
    if (viaClick) { viaClick = false; win.history.back(); } else win.location.hash = '#/library';
    apply(undefined, false);
  };
  const wanted = (params: readonly string[]): Stop | undefined => params.length === 1 ? stops.find((stop) => stop.shelf.id === params[0]) : undefined;
  for (const stop of stops) openers.get(stop.id)!.addEventListener('click', () => {
    viaClick = true;
    const address = '#/library/' + stop.shelf.id;
    if (win.location.hash !== address) win.location.hash = address;
    apply(stop, false);
  });
  for (const back of backs) back.addEventListener('click', close);
  // on the document, not the Library's own root: the keys must also work while focus stands on the shell's top bar
  const onKey = (e: KeyboardEvent): void => {
    if ((e.key !== 'Escape' && e.key !== 'ArrowLeft') || !open || !view.alive() || e.defaultPrevented) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
    e.preventDefault(); close();
  };
  document.addEventListener('keydown', onKey);
  view.onDispose(() => document.removeEventListener('keydown', onKey));
  // a sideways swipe on the shelf steps back, as on Ecclesia's shelf (58px, and clearly more across than down)
  let swipe: { x: number; y: number } | undefined;
  root.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    swipe = open && e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : undefined;
  }, { passive: true });
  root.addEventListener('touchcancel', () => { swipe = undefined; }, { passive: true });
  root.addEventListener('touchend', (e) => {
    const start = swipe; swipe = undefined;
    const t = e.changedTouches[0];
    if (!start || !t || e.touches.length > 0) return;
    const across = Math.abs(start.x - t.clientX);
    if (across > 58 && across > Math.abs(t.clientY - start.y) * 1.5) close();
  }, { passive: true });
  view.onParams?.((next) => { if (!wanted(next)) viaClick = false; apply(wanted(next), false); });
  apply(wanted(_params), true);
}
