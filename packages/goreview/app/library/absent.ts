/**
 * The Great Library where it is left out: the copy of GoReview inside the browser extension.
 *
 * The Library is part of GoReview on the web and in the GoReview app. The extension does not carry it (its pictures alone are some 21 MB,
 * and the extension was only just relieved of its dictionaries). The extension build swaps this file in for library/tile.ts and
 * library/index.ts (vite.config.ts: withoutLibrary), so no part of the Library, its catalogue, its stylesheet or its pictures can reach
 * that build: there is no tile and no GoLearn home to carry it (HAS_LIBRARY, app.ts), and the address `#/library` says where the Library is.
 */
import { p } from '../dom';

/** No Library, and so no GoLearn home: the page opens on the review (app.ts). */
export const HAS_LIBRARY = false;

export const LIBRARY_MOTTO = 'The great works of civilization, united through language.';

/** No tile. */
export function libraryTile(_doc: Document): HTMLElement | null {
  return null;
}

export function mountLibrary(host: HTMLElement): void {
  host.append(p('The Great Library is part of GoReview on the web and in the GoReview app.'));
}

export function forgetLibrary(): void { /* nothing is remembered */ }
