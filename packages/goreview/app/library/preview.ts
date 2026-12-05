/**
 * A development page only (preview.html; no build includes it): the Great Library mounted the way the shell mounts it, with the
 * address handed over the way the shell hands it over (View.onParams), so the screen can be looked at without an account.
 */
import { mountLibrary } from './index';

const main = document.getElementById('screen')!;
const params = (): string[] => window.location.hash.replace(/^#\/?(library)?\/?/, '').split('/').filter(Boolean);
let handler: ((params: string[]) => void) | undefined;

const body = document.createElement('div');
body.className = 'body';
main.setAttribute('data-route', ['library', ...params()].join('/'));
main.append(body);
mountLibrary(body, { alive: () => true, onDispose: () => undefined, onParams: (fn) => { handler = fn; } }, params());
window.addEventListener('hashchange', () => {
  main.setAttribute('data-route', ['library', ...params()].join('/'));
  handler?.(params());
});
