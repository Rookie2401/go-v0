/**
 * The Great Library: three illustrated stops on a timeline, each with one large picture, and a link to every released standalone reader.
 * The pictures stand in one sticky stage behind the text. Which stop is in focus is told by an IntersectionObserver (no scroll handler) and
 * by keyboard focus; the stage then changes the picture, with an opacity cross-fade that library readers.css turns off for reduced motion.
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
export function forgetLibrary(): void { /* No account or navigation state belongs to this catalogue. */ }

export function mountLibrary(host: HTMLElement, view: View, _params: readonly string[]): void {
  if (!view.alive()) return;
  const stops = catalogue.stops;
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

  type Reader = { id: string; title: string; edition: string; lang: string; url: string };
  const link = (reader: Reader): HTMLElement => h('li', {},
    h('a', { class: 'gl-reader', href: reader.url, lang: reader.lang, 'data-reader': reader.id },
      h('span', { class: 'gl-reader-title' }, reader.title), h('span', { class: 'gl-reader-edition' }, reader.edition),
      h('span', { class: 'gl-reader-go', 'aria-hidden': 'true' }, '→')));
  let opener: HTMLButtonElement | undefined;
  let groupStop: (typeof stops)[number] | undefined;
  const rows = new Map<string, HTMLElement>();
  const list = h('ol', { class: 'gl-stops' });
  stops.forEach((stop) => {
    const image = catalogue.images[stop.image as keyof typeof catalogue.images];
    const group = 'group' in stop ? stop.group : undefined;
    let links: HTMLElement[];
    if (group) {
      // one item stands for the editions: it opens the side panel (below) instead of linking out
      opener = h('button', { type: 'button', class: 'gl-item', 'aria-expanded': 'false', 'aria-controls': 'gl-editions', 'data-open': group.id },
        h('span', { class: 'gl-reader-title' }, group.title), h('span', { class: 'gl-reader-edition' }, group.line),
        h('span', { class: 'gl-reader-go', 'aria-hidden': 'true' }, '→')) as HTMLButtonElement;
      links = [h('li', {}, opener)];
      groupStop = stop;
    } else links = stop.readers.map(link);
    const row = h('li', { class: 'gl-stop', 'data-stop': stop.id },
      h('section', { class: 'gl-panel', 'aria-labelledby': `gl-h-${stop.id}` },
        h('p', { class: 'gl-date' }, stop.dates),
        h('h2', { id: `gl-h-${stop.id}` }, stop.title),
        h('p', { class: 'gl-original', lang: stop.originalLang }, stop.original),
        h('p', { class: 'gl-intro' }, stop.intro),
        h('ul', { class: 'gl-readers', 'aria-label': `Readers: ${stop.title}` }, ...links),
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
  let open = false;
  // the side panel: the works of the one item, off to the right of the timeline (the earlier timeline's shelf panel)
  const group = groupStop && 'group' in groupStop ? groupStop.group : undefined;
  const side = h('div', { class: 'gl-side', id: 'gl-editions', inert: true });
  let sideTitle: HTMLElement | undefined;
  let backButton: HTMLButtonElement | undefined;
  if (group && groupStop) {
    sideTitle = h('h2', { id: 'gl-h-editions', tabindex: -1 }, group.title);
    backButton = h('button', { type: 'button', class: 'gl-back', 'aria-keyshortcuts': 'Escape' }, glyph(document, 'back', 16), group.back) as HTMLButtonElement;
    side.append(h('div', { class: 'gl-side-in' }, backButton,
      h('section', { class: 'gl-works', 'aria-labelledby': 'gl-h-editions' },
        h('p', { class: 'gl-date' }, groupStop.dates), sideTitle, h('p', { class: 'gl-intro' }, groupStop.intro),
        h('ul', { class: 'gl-readers', 'aria-label': 'Editions of the Bible' }, ...groupStop.readers.map(link)))));
  }
  const flow = h('div', { class: 'gl-flow', 'data-panel': 'timeline' }, head, list, side);
  const root = h('div', { class: 'gl', 'data-active': stops[0]!.id }, h('div', { class: 'gl-frame' }, stage, flow));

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

  host.append(root);
  if (typeof IntersectionObserver === 'function') {
    // the stop that crosses the middle band of the screen is the one in focus; it fires on a change, never per frame
    const watcher = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting && !open) focusOn((e.target as HTMLElement).dataset.stop!);
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    for (const el of [head, ...rows.values()]) watcher.observe(el);
    view.onDispose(() => watcher.disconnect());
  }

  // ── the slide: Biblia opens its editions to the side, and the address says so (#/library/biblia) ──
  const win = window;
  let savedY = 0;
  let viaClick = false;
  const apply = (want: boolean, instant: boolean): void => {
    if (!group || !sideTitle || want === open) return;
    open = want;
    flow.toggleAttribute('data-instant', instant);
    if (open) { savedY = win.scrollY; focusOn(groupStop!.id); }
    flow.setAttribute('data-panel', open ? 'editions' : 'timeline');
    root.setAttribute('data-panel', open ? 'editions' : 'timeline');
    side.toggleAttribute('inert', !open);
    for (const part of [head, list]) part.toggleAttribute('inert', open);
    opener?.setAttribute('aria-expanded', String(open));
    if (open) sideTitle.focus({ preventScroll: true });
    else { win.scrollTo(0, savedY); opener?.focus(); }
  };
  const close = (): void => {
    if (!open) return;
    if (viaClick) { viaClick = false; win.history.back(); } else win.location.hash = '#/library';
    apply(false, false);
  };
  const wants = (params: readonly string[]): boolean => !!group && params.length === 1 && params[0] === group.id;
  opener?.addEventListener('click', () => {
    viaClick = true;
    if (win.location.hash !== '#/library/' + group!.id) win.location.hash = '#/library/' + group!.id;
    apply(true, false);
  });
  backButton?.addEventListener('click', close);
  // on the document, not the Library's own root: Escape must also work while focus stands on the shell's top bar
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape' && open && view.alive() && !e.defaultPrevented) { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey);
  view.onDispose(() => document.removeEventListener('keydown', onKey));
  view.onParams?.((next) => { if (!wants(next)) viaClick = false; apply(wants(next), false); });
  apply(wants(_params), true);
}
