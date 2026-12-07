/**
 * The Great Library's tile on the GoLearn home (screens/home.ts), beside GoReview's: a door wearing the picture at the Library's head.
 * (Until 2026-12-07 it stood on the GoReview home, beside the decks; the owner: "The Great Library should not be nested inside GoReview.")
 * It is a link (not a button of the home, whose buttons start sessions), and the Library itself is fetched only when it is opened.
 *
 * The copy of GoReview inside the browser extension has no Library: its build swaps this file for library/absent.ts, whose tile is `null`.
 */
import { h } from '../dom';
import { icon } from '../icons';

/** This build has the Library, and so the GoLearn home that leads to it (app.ts). */
export const HAS_LIBRARY = true;

export const LIBRARY_MOTTO = 'The great works of civilization, united through language.';

export function libraryTile(doc: Document): HTMLElement | null {
  const tile = h('a', { class: 'library-tile', id: 'entry-library', href: '#/library' },
    h('span', { class: 'library-tile-label' },
      h('span', { class: 'library-tile-kicker' }, 'A timeline of authors and their works'),
      h('span', { class: 'library-tile-title' }, 'The Great Library'),
      h('span', { class: 'library-tile-caption' }, LIBRARY_MOTTO)),
    icon(doc, 'arrow'));
  tile.style.setProperty('--library-tile-image', `url("${new URL('./art/gl-moses.webp', import.meta.url).href}")`);
  return h('section', { class: 'library-entry', 'data-entry': 'library', 'aria-label': 'The Great Library' }, tile);
}
