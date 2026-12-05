/**
 * The Great Library's door in the shell. The Library is fetched when it is first opened (its screen and its catalogue are their own
 * parts of the build), so the review home does not carry it. In the extension's copy of GoReview the build puts library/absent.ts in
 * its place, which only says where the Library is.
 */
import type { AppContext } from '../context';
import type { View } from './view';

export async function render(el: HTMLElement, _ctx: AppContext, view: View, params: string[]): Promise<void> {
  const { mountLibrary } = await import('../library/index');
  if (!view.alive()) return;
  mountLibrary(el, view, params);
}
