/**
 * The two legal texts as pages: the Privacy Policy is a section at the foot of #/privacy (`policySection`), and #/terms shows the
 * Terms of Use. Both are the texts in docs/legal: the Privacy Policy is in force (2026-12-08); the Terms are still a draft, marked “not in force” in their own first lines.
 */
import type { AppContext } from '../context';
import { h } from '../dom';
import { PRIVACY_POLICY_MD, TERMS_MD_TEXT, renderMarkdown } from '../legal';
import type { View } from './view';

/** The Privacy Policy as a section for the Privacy screen. */
export function policySection(): HTMLElement {
  return h('section', { class: 'card legal', id: 'privacy-policy', 'aria-label': 'Privacy Policy' }, renderMarkdown(PRIVACY_POLICY_MD, 2));
}

export function render(el: HTMLElement, _ctx: AppContext, _view: View): void {
  el.append(
    h('section', { class: 'card legal', id: 'terms-text', 'aria-label': 'Terms of Use (draft)' }, renderMarkdown(TERMS_MD_TEXT, 2)),
    // the way back to Settings is above the heading, where every page under Settings has it (app.ts)
    h('p', { class: 'foot-links' }, h('a', { href: '#/privacy', id: 'terms-privacy-link' }, 'Read the Privacy Policy')));
}
