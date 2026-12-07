/**
 * #/home: the GoLearn home (the owner, 2026-12-07): "GoLearn is the homepage. It has two peer destinations: GoReview and The Great Library.
 * The Great Library should not be nested inside GoReview."
 *
 * Two doors of one kind, side by side: GoReview (its own home, unchanged, at #/review) and the Great Library (#/library). Each is a link and
 * wears a picture: GoReview the photo of the language being reviewed (the Earth when there is none yet), the Library the picture at its
 * head. The Go mark in the top bar comes back here from every screen.
 *
 * The copy of GoReview inside the browser extension has no Library (library/absent.ts) and no such home: there GoLearn is the extension
 * itself, and the page opens on the review as it always has (app.ts sends #/home to #/review).
 */
import type { AppContext } from '../context';
import { h } from '../dom';
import { homePhoto, welcomePhoto } from '../homePhotos';
import { icon } from '../icons';
import { libraryTile } from '../library/tile';

export async function render(el: HTMLElement, ctx: AppContext): Promise<void> {
  const doc = ctx.deps.doc;
  const idn = await ctx.identity().catch(() => undefined);
  const photo = (idn ? homePhoto(idn.languageId) : undefined) ?? welcomePhoto();
  const review = h('a', { class: 'library-tile', id: 'entry-review', href: '#/review' },
    h('span', { class: 'library-tile-label' },
      h('span', { class: 'library-tile-kicker' }, 'Your decks and your vocabulary'),
      h('span', { class: 'library-tile-title' }, 'GoReview')),
    icon(doc, 'arrow'));
  review.style.setProperty('--library-tile-image', `url("${photo.image}")`);
  el.append(h('nav', { class: 'golearn-home', 'aria-label': 'GoLearn' },
    h('section', { class: 'library-entry', 'data-entry': 'review', 'aria-label': 'GoReview' }, review),
    libraryTile(doc)));
}
