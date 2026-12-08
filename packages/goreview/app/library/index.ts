/** Released standalone readers only; the reference timeline is retired from this screen. */
import { h } from '../dom';
import type { View } from '../screens/view';
import catalogue from './data/standalone-readers.json';
import './readers.css';

const pictures: Record<string, string> = {
  'gl-moses': new URL('./art/gl-moses.webp', import.meta.url).href,
  'gl-euclid': new URL('./art/gl-euclid.webp', import.meta.url).href,
};
export function forgetLibrary(): void { /* No account or navigation state belongs to this catalogue. */ }
export function mountLibrary(host: HTMLElement, view: View, _params: readonly string[]): void {
  if (!view.alive()) return;
  const root = h('div', { class: 'reader-library' },
    h('nav', { class: 'reader-destinations', 'aria-label': 'Go destinations' },
      h('a', { href: 'https://rookie2401.github.io/go-v0/app/' }, 'GoLearn'),
      h('a', { href: '#/review' }, 'GoReview'),
      h('a', { href: '#/library', 'aria-current': 'page' }, 'The Great Library')),
    h('h1', {}, 'The Great Library'), h('p', {}, 'Open a standalone reader.'));
  for (const [group, title] of [['biblia', 'Biblia'], ['classics', 'Classical works']]) {
    const section = h('section', { 'aria-label': title }, h('h2', {}, title));
    const grid = h('div', { class: 'reader-grid' });
    for (const reader of catalogue.readers.filter((item) => item.group === group)) {
      const image = catalogue.images[reader.image as keyof typeof catalogue.images];
      grid.append(h('article', { class: 'reader-card', 'data-reader': reader.id },
        h('a', { class: 'reader-open', href: reader.url },
          h('img', { src: pictures[reader.image], alt: image.alt, loading: 'lazy', width: image.width, height: image.height }),
          h('span', { class: 'reader-label' }, h('h3', {}, reader.title), h('span', {}, reader.edition), h('span', { class: 'reader-action' }, 'Open reader →'))),
        h('details', { class: 'reader-credit' }, h('summary', {}, 'Artwork credit'),
          h('p', {}, image.credit), h('a', { href: image.source, rel: 'noopener noreferrer', target: '_blank' }, 'Image source'))));
    }
    section.append(grid); root.append(section);
  }
  host.append(root);
}
