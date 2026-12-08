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
afterEach(() => { destroyRigs(); document.body.replaceChildren(); });

const REPO = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/readers.css'), 'utf8');
const source = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/index.ts'), 'utf8');
const SEVEN = [
  'https://rookie2401.github.io/biblia/', 'https://rookie2401.github.io/biblia-spanish/', 'https://rookie2401.github.io/biblia-hindi/',
  'https://rookie2401.github.io/biblia-german/', 'https://rookie2401.github.io/biblia-thai/',
  'https://rookie2401.github.io/homer/', 'https://rookie2401.github.io/euclid-elements/',
];
const mount = (): HTMLElement => { const host = document.createElement('main'); document.body.append(host); mountLibrary(host, { alive: () => true, onDispose() {} }, []); return host; };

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
    expect([...host.querySelectorAll('.gl-date')].map((e) => e.textContent)).toEqual([
      'First millennium BC – first century AD', 'Traditionally the eighth century BC', 'About 300 BC']);
  });

  it('links to exactly the seven released readers, five of them under the Bible, and to nothing else but the sibling destinations', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLAnchorElement>('.gl-reader')].map((a) => a.href)).toEqual(SEVEN);
    expect(host.querySelectorAll('[data-stop="bible"] .gl-reader')).toHaveLength(5);
    expect(host.querySelectorAll('[data-stop="homer"] .gl-reader')).toHaveLength(1);
    expect(host.querySelectorAll('[data-stop="euclid"] .gl-reader')).toHaveLength(1);
    const all = [...host.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.getAttribute('href'));
    expect(all.filter((href) => !SEVEN.includes(href!))).toEqual(['https://rookie2401.github.io/go-v0/app/', '#/review', '#/library']);
    expect([...host.querySelectorAll('nav a')].map((a) => a.textContent)).toEqual(['GoLearn', 'GoReview', 'The Great Library']);
    expect(host.textContent).not.toMatch(/Augustine|Herodotus|Bibliography only|Coming soon|App Store|TestFlight/i);
    expect(data.stops.flatMap((s) => s.readers).map((r) => r.url)).toEqual(SEVEN);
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

  it('keeps the links in reading order for the keyboard: the Bible’s five, then Homer, then Euclid', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLAnchorElement>('.gl-reader')].map((a) => a.dataset.reader)).toEqual(['biblia', 'biblia-es', 'biblia-hi', 'biblia-de', 'biblia-th', 'homer', 'euclid']);
    expect(host.querySelectorAll('[tabindex]:not([tabindex="0"])')).toHaveLength(0);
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
    expect(rig.root.querySelectorAll('.gl-stop')).toHaveLength(3);
    expect(rig.root.querySelector('h1')?.textContent).toBe('The Great Library');
  });
});

describe('the Library stage stylesheet and script', () => {
  const rules = parseCss(css);
  it('uses no scroll handler or scroll-jacking: the focus stop comes from an IntersectionObserver and from focus', () => {
    expect(source).not.toMatch(/addEventListener\('scroll'|onscroll|requestAnimationFrame|scrollTo|scrollIntoView|preventDefault/);
    expect(source).toMatch(/new IntersectionObserver/);
    expect(css).not.toMatch(/scroll-snap|scroll-behavior|overscroll/);
  });
  it('moves only opacity, and only for readers who have not asked for reduced motion', () => {
    const motion = rules.filter((r) => 'transition' in r.decls || 'animation' in r.decls);
    expect(motion.length).toBeGreaterThan(0);
    for (const r of motion) {
      expect(r.media.join(' '), r.selector).toContain('prefers-reduced-motion: no-preference');
      // the pictures only fade; the small touches of the old look (a link's colour, the lit dot) change colour, background or glow, never position
      expect(r.decls.transition ?? '', r.selector).toMatch(/^(opacity|color|background) /);
      expect(r.decls.animation).toBeUndefined();
    }
    expect(css).not.toMatch(/transition:[^;]*(transform|all|top|left|height)/);
  });
  it('sizes text in relative units, reserves the stage’s height with svh (vh before it) and respects the safe areas', () => {
    expect(fontSizes(rules).filter((u) => u.unit === 'px')).toEqual([]);
    expect(css).toMatch(/height: 100vh; height: 100svh;/);
    expect(css).toMatch(/env\(safe-area-inset-bottom/);
    expect(css).toMatch(/\.gl-reader:focus-visible \{ outline: 3px solid/);
    expect(css).not.toMatch(/outline:\s*(none|0)/);
  });
  it('keeps every rule to the Library', () => {
    const outside = rules.map((r) => r.selector).filter((s) => !/\.gl(?![a-z])/.test(s) && !/^\.screen\[data-route\^="library"\]/.test(s));
    expect(outside).toEqual([]);
  });
});
