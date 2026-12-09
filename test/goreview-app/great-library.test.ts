// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mountLibrary } from '../../packages/goreview/app/library/index';
import { createMemoryArea } from '../../packages/repository-sync/src';
import type { Session } from '../../packages/goreview/app/state';
import data from '../../packages/goreview/app/library/data/standalone-readers.json';
import { fontSizes, parseCss } from '../audit/a11y.support';
import { destroyRigs, makeRig } from './helpers';
window.scrollTo = (() => undefined) as typeof window.scrollTo;
afterEach(() => { destroyRigs(); document.body.replaceChildren(); });

const REPO = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/readers.css'), 'utf8');
const source = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/index.ts'), 'utf8');
const SEVEN = [
  'https://rookie2401.github.io/biblia/', 'https://rookie2401.github.io/biblia-spanish/', 'https://rookie2401.github.io/biblia-hindi/',
  'https://rookie2401.github.io/biblia-german/', 'https://rookie2401.github.io/biblia-thai/',
  'https://rookie2401.github.io/homer/', 'https://rookie2401.github.io/euclid-elements/',
];
let onParams: ((p: string[]) => void) | undefined;
const mount = (params: string[] = []): HTMLElement => {
  const host = document.createElement('main'); document.body.append(host); onParams = undefined;
  mountLibrary(host, { alive: () => true, onDispose() {}, onParams: (fn) => { onParams = fn; } }, params);
  return host;
};
const flow = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>('.gl-flow')!;

describe('the illustrated Library timeline', () => {
  it('has three stops in order of time, each a section with its own heading and one large picture', () => {
    const host = mount();
    const stops = [...host.querySelectorAll<HTMLElement>('.gl-stop')];
    expect(stops.map((s) => s.dataset.stop)).toEqual(['bible', 'homer', 'euclid']);
    expect(stops.map((s) => s.querySelector('h2')?.textContent)).toEqual(['The Bible', 'Homer', 'Euclid’s Elements']);
    for (const s of stops) expect(s.querySelector('section')?.getAttribute('aria-labelledby')).toBe(s.querySelector('h2')?.id);
    expect(host.querySelectorAll('h1')).toHaveLength(1);
    expect(host.querySelectorAll('.gl-stage img.gl-art')).toHaveLength(3);
    expect(host.querySelector('ol.gl-stops')).toBeTruthy();
    expect([...host.querySelectorAll('.gl-stop .gl-date')].map((e) => e.textContent)).toEqual([
      'First millennium BC – first century AD', 'Traditionally the eighth century BC', 'About 300 BC']);
  });

  it('links to exactly the seven released readers, five of them under the Bible, and to nothing else but the sibling destinations', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLAnchorElement>('.gl-reader')].map((a) => a.href).sort()).toEqual([...SEVEN].sort());
    expect(host.querySelectorAll('.gl-stop[data-stop="bible"] a')).toHaveLength(0);
    expect(host.querySelectorAll('#gl-editions .gl-reader')).toHaveLength(5);
    expect(host.querySelectorAll('[data-stop="homer"] .gl-reader')).toHaveLength(1);
    expect(host.querySelectorAll('[data-stop="euclid"] .gl-reader')).toHaveLength(1);
    const all = [...host.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.getAttribute('href'));
    expect(all.filter((href) => !SEVEN.includes(href!))).toEqual(['https://rookie2401.github.io/go-v0/app/', '#/review', '#/library']);
    expect([...host.querySelectorAll('nav a')].map((a) => a.textContent)).toEqual(['GoLearn', 'GoReview', 'The Great Library']);
    expect(host.textContent).not.toMatch(/Augustine|Herodotus|Bibliography only|Coming soon|App Store|TestFlight/i);
    expect(data.stops.flatMap((s) => s.readers).map((r) => r.url)).toEqual(SEVEN);
    expect(host.querySelectorAll('.gl-stop a[href]')).toHaveLength(2); // Homer and Euclid; the Bible's five are in the side panel
  });

  it('shows every picture’s credit, source and licence on the screen and gives it real alt text and reserved space', () => {
    const host = mount();
    for (const stop of data.stops) {
      const image = data.images[stop.image as keyof typeof data.images];
      const panel = host.querySelector(`[data-stop="${stop.id}"] .gl-credit`)!;
      expect(panel.textContent).toContain(image.credit);
      expect(panel.textContent).toContain(image.licence);
      expect(panel.textContent).toContain(image.source.replace('https://', ''));
      expect(image.licence).toBe('Public domain');
    }
    for (const img of host.querySelectorAll<HTMLImageElement>('.gl-art')) {
      expect(img.alt.length).toBeGreaterThan(30);
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(500);
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(500);
    }
    for (const name of ['bible', 'homer', 'euclid']) expect(fs.statSync(path.join(REPO, `packages/goreview/app/library/stage/gl-stage-${name}.webp`)).size).toBeGreaterThan(50_000);
  });

  it('starts on the first stop, and focusing a link of another stop brings that stop’s picture into focus (and hides the others from a screen reader)', () => {
    const host = mount();
    const root = host.querySelector<HTMLElement>('.gl')!;
    const current = (): string[] => [...host.querySelectorAll('.gl-art.is-current')].map((i) => i.getAttribute('alt')!.slice(0, 12));
    expect(root.dataset.active).toBe('bible');
    expect(current()).toHaveLength(1);
    host.querySelector<HTMLElement>('[data-reader="euclid"]')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(root.dataset.active).toBe('euclid');
    const arts = [...host.querySelectorAll<HTMLElement>('.gl-art')];
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([false, false, true]);
    expect(arts.map((a) => a.getAttribute('aria-hidden'))).toEqual(['true', 'true', null]);
    host.querySelector<HTMLElement>('[data-reader="homer"]')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([false, true, false]);
  });

  it('keeps the links in a sensible order: Biblia, Homer, Euclid on the timeline; back, then the five editions in the panel', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLElement>('.gl-stops :is(a, button)')].map((a) => a.dataset.reader ?? a.dataset.open)).toEqual(['biblia', 'homer', 'euclid']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-editions :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'biblia', 'biblia-es', 'biblia-hi', 'biblia-de', 'biblia-th']);
    expect(host.querySelectorAll('[tabindex]:not([tabindex="0"]):not(h2)')).toHaveLength(0);
  });

  it('does not render after navigation has disposed the screen', () => {
    const host = document.createElement('main');
    mountLibrary(host, { alive: () => false, onDispose() {} }, []);
    expect(host.childElementCount).toBe(0);
  });

  it('opens through the real mobile shell route', async () => {
    let session: Session | undefined;
    const rig = await makeRig({ mobile: { native: true, platform: 'ios', bridgeAvailable: true, area: createMemoryArea(),
      async getSession() { return session; }, async setSession(value) { session = value; }, async clearSession() { session = undefined; } } });
    expect((await rig.app.ctx.signIn({ email: 'ana@example.org', password: 'correct-horse-battery' })).ok).toBe(true);
    await rig.go('library');
    expect(rig.root.querySelectorAll('.gl-reader')).toHaveLength(7);
    expect(rig.root.querySelectorAll('.gl-item')).toHaveLength(1);
    expect(rig.root.querySelectorAll('.gl-stop')).toHaveLength(3);
    expect(rig.root.querySelector('h1')?.textContent).toBe('The Great Library');
  });
});

describe('the Biblia hierarchy', () => {
  it('shows one button in the Bible stop and keeps the five editions out of reach (inert) until it is opened', () => {
    const host = mount();
    const item = host.querySelector<HTMLButtonElement>('[data-stop="bible"] .gl-item')!;
    expect(host.querySelectorAll('[data-stop="bible"] .gl-readers li')).toHaveLength(1);
    expect(item.tagName).toBe('BUTTON');
    expect(item.textContent).toContain('Biblia');
    expect(item.textContent).toContain('The Bible in the original languages and in four translations');
    expect(item.getAttribute('aria-expanded')).toBe('false');
    expect(item.getAttribute('aria-controls')).toBe('gl-editions');
    expect(host.querySelector('#gl-editions')!.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('.gl-stops')!.hasAttribute('inert')).toBe(false);
    expect(flow(host).dataset.panel).toBe('timeline');
  });
  it('opens the editions on a click: address, aria-expanded, inert sides, focus on the heading, the five in order, the Bible’s picture in focus', () => {
    window.location.hash = '#/library';
    const host = mount();
    host.querySelector<HTMLButtonElement>('.gl-item')!.click();
    expect(window.location.hash).toBe('#/library/biblia');
    expect(flow(host).dataset.panel).toBe('editions');
    expect(host.querySelector('.gl-item')!.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('#gl-editions')!.hasAttribute('inert')).toBe(false);
    for (const part of ['.gl-stops', '.gl-head']) expect(host.querySelector(part)!.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(host.querySelector('#gl-h-editions'));
    expect(host.querySelector('#gl-h-editions')!.textContent).toBe('Biblia');
    expect([...host.querySelectorAll('#gl-editions .gl-reader-title')].map((e) => e.textContent)).toEqual(
      ['Biblia', 'Biblia en español', 'हिंदी बाइबल', 'Bibel auf Deutsch', 'พระคัมภีร์ภาษาไทย']);
    expect([...host.querySelectorAll('#gl-editions .gl-reader-edition')].map((e) => e.textContent)).toEqual([
      'Hebrew Bible and Greek New Testament, in the original languages', 'Reina-Valera 1909', 'Indian Revised Version, 2019', 'Schlachter 1951', 'Open Thai Common Version, 2025']);
    expect(host.querySelector('#gl-editions .gl-date')!.textContent).toBe('First millennium BC – first century AD');
    expect(host.querySelector('.gl')!.getAttribute('data-active')).toBe('bible');
    expect(host.querySelector('.gl-back')!.textContent).toBe('Back to the timeline');
  });
  it('closes on the back control and on Escape, returns focus to the Biblia button and puts the timeline back in reach', () => {
    for (const how of ['back', 'escape', 'escape-outside'] as const) {
      document.body.replaceChildren();
      const host = mount();
      const item = host.querySelector<HTMLButtonElement>('.gl-item')!;
      item.click();
      if (how === 'back') host.querySelector<HTMLButtonElement>('.gl-back')!.click();
      else if (how === 'escape') host.querySelector('#gl-h-editions')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // focus on the shell's top bar, outside the Library's own root: Escape still closes
      else document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(flow(host).dataset.panel, how).toBe('timeline');
      expect(document.activeElement, how).toBe(item);
      expect(item.getAttribute('aria-expanded'), how).toBe('false');
      expect(host.querySelector('#gl-editions')!.hasAttribute('inert'), how).toBe(true);
      expect(host.querySelector('.gl-stops')!.hasAttribute('inert'), how).toBe(false);
    }
  });
  it('follows the address: #/library/biblia opens the editions directly, the browser’s Back (a change of address) closes them, unknown parameters settle on the timeline', () => {
    const host = mount(['biblia']);
    expect(flow(host).dataset.panel).toBe('editions');
    expect(document.activeElement).toBe(host.querySelector('#gl-h-editions'));
    onParams!([]);
    expect(flow(host).dataset.panel).toBe('timeline');
    expect(document.activeElement).toBe(host.querySelector('.gl-item'));
    onParams!(['biblia']);
    expect(flow(host).dataset.panel).toBe('editions');
    onParams!(['augustine', 'works']);
    expect(flow(host).dataset.panel).toBe('timeline');
    expect(mount(['nonsense']).querySelector('.gl-flow')!.getAttribute('data-panel')).toBe('timeline');
  });
  it('slides with transform only and instantly under reduced motion (the transition lives only in prefers-reduced-motion: no-preference)', () => {
    const rules = parseCss(css);
    const slide = rules.filter((r) => /^\.gl-flow$/.test(r.selector) && 'transition' in r.decls);
    expect(slide).toHaveLength(1);
    expect(slide[0]!.decls.transition).toMatch(/^transform /);
    expect(slide[0]!.media.join(' ')).toContain('prefers-reduced-motion: no-preference');
    expect(rules.filter((r) => r.selector === '.gl-flow[data-panel="editions"]').map((r) => r.decls.transform)).toEqual(['translateX(-100%)']);
    expect(css).toMatch(/\.gl\[data-panel="editions"\] \.gl-art \{ transform: translateX\(calc\(-1 \* var\(--art-pan\)\)\)/);
    expect(source).not.toMatch(/\.animate\(|setTimeout|transitionend/);
  });
});

describe('the Library stage stylesheet and script', () => {
  const rules = parseCss(css);
  it('uses no scroll handler or scroll-jacking: the focus stop comes from an IntersectionObserver and from focus', () => {
    expect(source).not.toMatch(/addEventListener\('scroll'|onscroll|requestAnimationFrame|scrollIntoView|scroll-?jack/);
    expect(source).toMatch(/new IntersectionObserver/);
    expect(css).not.toMatch(/scroll-snap|[^r]scroll-behavior/);
  });
  it('moves only opacity, and only for readers who have not asked for reduced motion', () => {
    const motion = rules.filter((r) => 'transition' in r.decls || 'animation' in r.decls);
    expect(motion.length).toBeGreaterThan(0);
    for (const r of motion) {
      expect(r.media.join(' '), r.selector).toContain('prefers-reduced-motion: no-preference');
      // the pictures only fade; the small touches of the old look (a link's colour, the lit dot) change colour, background or glow, never position
      expect(r.decls.transition ?? '', r.selector).toMatch(/^(opacity|color|background|transform) /);
      expect(r.decls.animation).toBeUndefined();
    }
    expect(css).not.toMatch(/transition:[^;]*(all|top|left|height|width|margin)/);
  });
  it('sizes text in relative units, reserves the stage’s height with svh (vh before it) and respects the safe areas', () => {
    expect(fontSizes(rules).filter((u) => u.unit === 'px')).toEqual([]);
    expect(css).toMatch(/height: 100vh; height: 100svh;/);
    expect(css).toMatch(/env\(safe-area-inset-bottom/);
    expect(css).toMatch(/[.]gl-item[)]:focus-visible [{] outline: 3px solid/);
    expect([...css.matchAll(/([^{}]+)\{[^}]*outline:\s*(none|0)\b/g)].map((m) => m[1]!.trim().split('\n').pop())).toEqual(['.gl-works h2:focus']);
  });
  it('keeps every rule to the Library', () => {
    const outside = rules.map((r) => r.selector).filter((s) => !/\.gl(?![a-z])/.test(s) && !/^\.screen\[data-route\^="library"\]/.test(s));
    expect(outside).toEqual([]);
  });
});
