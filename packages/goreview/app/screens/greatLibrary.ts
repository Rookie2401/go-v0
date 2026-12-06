import { button, clear, h, p } from '../dom';
import type { AppContext } from '../context';
import type { View } from './view';
import { libraryCatalogue, libraryKinds, type LibraryEntry } from './greatLibraryCatalogue';
import './greatLibrary.css';

export function render(el: HTMLElement, ctx: AppContext, view: View): void {
  const win = ctx.deps.win;
  const library = h('section', { class: 'great-library', 'aria-label': 'Historical catalogue' });
  const backdrop = h('div', { class: 'gl-backdrop', 'aria-hidden': true });
  const pictures = libraryCatalogue.map((entry) => {
    const photo = entry.artwork;
    const img = h('img', { src: photo.image, alt: '', decoding: 'async' }) as HTMLImageElement;
    img.style.setProperty('--gl-art-position', photo.desktopPosition);
    img.style.setProperty('--gl-art-mobile-position', photo.mobilePosition);
    backdrop.append(img);
    return { img, photo };
  });
  const credit = h('p', { class: 'gl-credit' });
  const rail = h('ol', { class: 'gl-rail', 'aria-label': 'Historical timeline (approximate dates)' });
  const timeline = h('div', { class: 'gl-panel gl-timeline' },
    h('a', { class: 'gl-back', href: '#/review' }, '‹ GoReview'),
    h('p', { class: 'gl-kicker' }, 'A chronology of texts and their readers'),
    rail);
  const detail = h('div', { class: 'gl-panel gl-detail', hidden: true });
  const stage = h('div', { class: 'gl-stage' }, timeline, detail);
  library.append(backdrop, stage, credit);
  el.append(library);

  let active = -1;
  let detailOpen = false;
  let raf = 0;
  let scroll = 0;
  const loaded = new Set<HTMLImageElement>();
  const paintImage = () => {
    const picture = pictures[active];
    if (!picture || !loaded.has(picture.img)) return; // retain the previous image until the next one has decoded
    for (const item of pictures) item?.img.classList.toggle('is-current', item === picture);
    const { photo } = picture;
    clear(credit);
    credit.append(h('a', { href: photo.source, target: '_blank', rel: 'noopener' }, photo.credit),
      ' · ', h('a', { href: photo.licenseUrl, target: '_blank', rel: 'noopener' }, photo.license));
  };
  const activate = (i: number) => {
    if (i === active) return;
    active = i;
    paintImage();
  };
  for (const item of pictures) {
    if (!item) continue;
    const ready = () => {
      if (!view.alive() || !item.img.naturalWidth) return;
      loaded.add(item.img);
      if (pictures[active] === item) paintImage();
    };
    const image = item.img;
    image.addEventListener('load', ready, { once: true });
    if (image.complete) ready();
  }

  function showBookcase(entry: LibraryEntry, index: number, origin: HTMLButtonElement): void {
    scroll = win.scrollY;
    detailOpen = true;
    activate(index);
    const back = button('‹ Timeline', () => {
      detailOpen = false;
      detail.hidden = true;
      timeline.hidden = false;
      timeline.classList.add('gl-return');
      origin.focus({ preventScroll: true });
      win.scrollTo({ top: scroll, behavior: 'instant' });
      activate(index);
    }, { class: 'gl-back' });
    const heading = h('h2', { tabindex: '-1' }, entry.title);
    const books = entry.readers.map((reader) => h('li', { class: 'gl-book' },
      h('h3', {}, reader.title), p(reader.language, 'gl-meta'),
      reader.state === 'web'
        ? h('a', { class: 'gl-launch', href: reader.url, target: '_blank', rel: 'noopener', 'aria-label': `Read ${reader.title} online` }, 'Read online ↗')
        : p(reader.note, 'gl-meta')));
    clear(detail);
    detail.append(back, h('p', { class: 'gl-kicker' }, `${libraryKinds[entry.kind]} · ${entry.date}`),
      heading, h('p', { lang: entry.originalLang, class: 'gl-original' }, entry.original), p(entry.intro, 'gl-intro'),
      h('ul', { class: 'gl-bookcase', 'aria-label': 'Dedicated readers' }, ...books));
    detail.hidden = false;
    timeline.hidden = true;
    timeline.classList.remove('gl-return');
    heading.focus({ preventScroll: true });
    win.scrollTo({ top: Math.min(scroll, library.offsetTop), behavior: 'instant' });
  }

  const rows = libraryCatalogue.map((entry, index) => {
    const pick = button('', () => showBookcase(entry, index, pick), { class: 'gl-pick' });
    pick.append(h('span', { class: 'gl-kind' }, libraryKinds[entry.kind]),
      h('span', { class: 'gl-label' }, entry.title), h('span', { class: 'gl-meta' }, entry.category));
    pick.addEventListener('focus', () => { if (!detailOpen) activate(index); });
    const row = h('li', { class: 'gl-row', 'data-kind': entry.kind },
      h('span', { class: 'gl-date' }, entry.timelineDate ?? entry.date), h('span', { class: 'gl-marker', 'aria-hidden': true }), pick);
    rail.append(row);
    return row;
  });
  const onScroll = () => {
    if (detailOpen || raf) return;
    raf = win.requestAnimationFrame(() => {
      raf = 0;
      if (detailOpen || !view.alive()) return;
      const center = win.innerHeight * .48;
      let at = 0;
      let best = Infinity;
      rows.forEach((row, index) => {
        const { top, height } = row.getBoundingClientRect();
        const distance = Math.abs(top + height / 2 - center);
        if (distance < best) { at = index; best = distance; }
      });
      activate(at);
    });
  };
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', onScroll);
  view.onDispose(() => {
    if (raf) win.cancelAnimationFrame(raf);
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('resize', onScroll);
  });
  activate(0);
}
