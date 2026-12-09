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
/** Homer's three works: three addresses inside the one Homer reader (the owner, 2026-12-08: listed apart, "they will all lead to the same app"). */
const HOMER_WORKS = ['https://rookie2401.github.io/homer/#/read/Iliad/1', 'https://rookie2401.github.io/homer/#/read/Odyssey/1', 'https://rookie2401.github.io/homer/#/read/Hymns/1'];
const SHELVES = ['biblia', 'homer', 'euclid'] as const;
let onParams: ((p: string[]) => void) | undefined;
const mount = (params: string[] = []): HTMLElement => {
  const host = document.createElement('main'); document.body.append(host); onParams = undefined;
  mountLibrary(host, { alive: () => true, onDispose() {}, onParams: (fn) => { onParams = fn; } }, params);
  return host;
};
const flow = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>('.gl-flow')!;
const opener = (host: HTMLElement, shelf: string): HTMLButtonElement => host.querySelector<HTMLButtonElement>(`.gl-stop [data-open="${shelf}"]`)!;
const shelfOf = (host: HTMLElement, shelf: string): HTMLElement => host.querySelector<HTMLElement>(`#gl-shelf-${shelf}`)!;
const shown = (host: HTMLElement): string[] => [...host.querySelectorAll<HTMLElement>('.gl-shelf')].filter((s) => !s.hidden).map((s) => s.dataset.shelf!);
const touch = (type: string, at: { x: number; y: number }[], changed = at): Event =>
  Object.assign(new Event(type, { bubbles: true }), { touches: at.map((p) => ({ clientX: p.x, clientY: p.y })), changedTouches: changed.map((p) => ({ clientX: p.x, clientY: p.y })) });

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

  it('links to exactly the seven released readers, each on its stop’s shelf (Homer’s by its three works), and to nothing else but the sibling destinations', () => {
    const host = mount();
    const rows = [...host.querySelectorAll<HTMLAnchorElement>('.gl-list-row')].map((a) => a.href);
    // every row leads into one of the seven readers, and every reader is reached
    expect([...new Set(rows.map((href) => href.replace(/#.*$/, '')))].sort()).toEqual([...SEVEN].sort());
    expect(rows.filter((href) => href.includes('#'))).toEqual(HOMER_WORKS);
    expect(rows).toHaveLength(9);
    // on the timeline a stop has one link, a button that opens its shelf: no reader is linked from there
    expect(host.querySelectorAll('.gl-stop a[href]')).toHaveLength(0);
    expect(host.querySelectorAll('#gl-shelf-biblia .gl-list-row')).toHaveLength(5);
    expect([...host.querySelectorAll<HTMLAnchorElement>('#gl-shelf-homer .gl-list-row')].map((a) => a.href)).toEqual(HOMER_WORKS);
    expect(host.querySelectorAll('#gl-shelf-euclid .gl-list-row')).toHaveLength(1);
    const all = [...host.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.getAttribute('href'));
    expect(all.filter((href) => !SEVEN.includes(href!) && !HOMER_WORKS.includes(href!))).toEqual(['https://rookie2401.github.io/go-v0/app/', '#/review', '#/library']);
    expect([...host.querySelectorAll('nav a')].map((a) => a.textContent)).toEqual(['GoLearn', 'GoReview', 'The Great Library']);
    expect(host.textContent).not.toMatch(/Augustine|Herodotus|Bibliography only|Download|Coming soon|App Store|TestFlight/i);
    expect(data.stops.flatMap((s) => s.readers).map((r) => r.url)).toEqual(SEVEN);
    // only Homer names works, and each is an address of Homer's own reader
    expect(data.stops.filter((s) => 'works' in s).map((s) => s.id)).toEqual(['homer']);
    expect(data.stops.flatMap((s) => ('works' in s ? s.works : undefined) ?? []).map((w) => w.url)).toEqual(HOMER_WORKS);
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

  it('starts on the first stop, and focusing the link of another stop brings that stop’s picture into focus (and hides the others from a screen reader)', () => {
    const host = mount();
    const root = host.querySelector<HTMLElement>('.gl')!;
    const current = (): string[] => [...host.querySelectorAll('.gl-art.is-current')].map((i) => i.getAttribute('alt')!.slice(0, 12));
    expect(root.dataset.active).toBe('bible');
    expect(current()).toHaveLength(1);
    opener(host, 'euclid').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(root.dataset.active).toBe('euclid');
    const arts = [...host.querySelectorAll<HTMLElement>('.gl-art')];
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([false, false, true]);
    expect(arts.map((a) => a.getAttribute('aria-hidden'))).toEqual(['true', 'true', null]);
    opener(host, 'homer').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([false, true, false]);
  });

  it('keeps the controls in a sensible order: Biblia, Homer, Euclid on the timeline; on a shelf the way back, then its books', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLElement>('.gl-stops :is(a, button)')].map((a) => a.dataset.open)).toEqual(['biblia', 'homer', 'euclid']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-biblia :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'biblia', 'biblia-es', 'biblia-hi', 'biblia-de', 'biblia-th']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-homer :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'homer-iliad', 'homer-odyssey', 'homer-hymns']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-euclid :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'euclid']);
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
    expect(rig.root.querySelectorAll('.gl-list-row')).toHaveLength(9);
    expect(rig.root.querySelectorAll('.gl-stop .gl-link')).toHaveLength(3);
    expect(rig.root.querySelectorAll('.gl-stop')).toHaveLength(3);
    expect(rig.root.querySelector('h1')?.textContent).toBe('The Great Library');
  });
});

describe('from a stop to its books, as Ecclesia goes from an author to his works', () => {
  it('gives every stop one link in Ecclesia’s words and keeps every shelf out of reach (inert, hidden) until one is opened', () => {
    const host = mount();
    expect(SHELVES.map((s) => opener(host, s).textContent)).toEqual(['Explore Biblia', 'Explore his works', 'Explore the text']);
    for (const s of SHELVES) {
      const link = opener(host, s);
      expect(link.tagName).toBe('BUTTON');
      expect(link.getAttribute('aria-expanded')).toBe('false');
      expect(link.getAttribute('aria-controls')).toBe(`gl-shelf-${s}`);
      expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(shelfOf(host, s).hidden).toBe(true);
    }
    expect(host.querySelectorAll('.gl-stop button')).toHaveLength(3);
    expect(host.querySelector('.gl-side')!.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('.gl-stops')!.hasAttribute('inert')).toBe(false);
    expect(flow(host).dataset.panel).toBe('timeline');
  });

  it('opens a shelf on a click: its address, aria-expanded, inert sides, focus on its heading, only that shelf shown, that stop’s picture in focus', () => {
    const words = {
      biblia: { stop: 'bible', back: 'Back to text', label: 'The editions of', title: 'Biblia' },
      homer: { stop: 'homer', back: 'Back to author', label: 'The works of', title: 'Homer' },
      euclid: { stop: 'euclid', back: 'Back to text', label: 'The text', title: 'Euclid’s Elements' },
    };
    for (const s of SHELVES) {
      document.body.replaceChildren();
      window.location.hash = '#/library';
      const host = mount();
      opener(host, s).click();
      expect(window.location.hash).toBe(`#/library/${s}`);
      expect(flow(host).dataset.panel).toBe('shelf');
      expect(host.querySelector('.gl')!.getAttribute('data-panel')).toBe('shelf');
      expect(SHELVES.map((x) => opener(host, x).getAttribute('aria-expanded'))).toEqual(SHELVES.map((x) => String(x === s)));
      expect(host.querySelector('.gl-side')!.hasAttribute('inert')).toBe(false);
      for (const part of ['.gl-stops', '.gl-head']) expect(host.querySelector(part)!.hasAttribute('inert')).toBe(true);
      expect(shown(host)).toEqual([s]);
      const shelf = shelfOf(host, s);
      const heading = shelf.querySelector('h2')!;
      expect(document.activeElement).toBe(heading);
      expect(shelf.getAttribute('aria-labelledby')).toBe(heading.id);
      expect(heading.textContent).toBe(words[s].title);
      expect(shelf.querySelector('.gl-label')!.textContent).toBe(words[s].label);
      expect(shelf.querySelector('.gl-back')!.textContent).toBe(words[s].back);
      expect(shelf.querySelector('.gl-back')!.getAttribute('aria-keyshortcuts')).toBe('ArrowLeft Escape');
      expect(host.querySelector('.gl')!.getAttribute('data-active')).toBe(words[s].stop);
    }
  });

  it('lists the books as Ecclesia lists an author’s works: one row each, a small bound cover, the title, a line of facts, and Read', () => {
    const host = mount(['biblia']);
    const rows = [...shelfOf(host, 'biblia').querySelectorAll<HTMLAnchorElement>('.gl-list > li > a.gl-list-row')];
    expect(rows.map((r) => r.querySelector('.gl-list-title')!.textContent)).toEqual(['Biblia', 'Biblia en español', 'हिंदी बाइबल', 'Bibel auf Deutsch', 'พระคัมภีร์ภาษาไทย']);
    expect(rows.map((r) => r.querySelector('.gl-list-facts')!.textContent)).toEqual([
      'Hebrew Bible and Greek New Testament, in the original languages', 'Reina-Valera 1909', 'Indian Revised Version, 2019', 'Schlachter 1951', 'Open Thai Common Version, 2025']);
    expect(rows.map((r) => r.querySelector('.gl-list-state')!.textContent)).toEqual(['Read', 'Read', 'Read', 'Read', 'Read']);
    // the cover carries the book's own title, is bound in Ecclesia's cloths in turn, and is not read out a second time
    const covers = rows.map((r) => r.querySelector<HTMLElement>('.gl-cover')!);
    expect(covers.map((c) => c.querySelector('.gl-cover-title')!.textContent)).toEqual(rows.map((r) => r.querySelector('.gl-list-title')!.textContent));
    expect(covers.map((c) => c.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true', 'true', 'true']);
    expect(covers.map((c) => c.style.getPropertyValue('--cover'))).toEqual(['#704c3a', '#34473a', '#6d3f3d', '#344958', '#745b37']);
    expect([...host.querySelectorAll<HTMLElement>('.gl-cover')].map((c) => c.style.getPropertyValue('--cover'))).toHaveLength(9);
    expect(new Set([...host.querySelectorAll<HTMLElement>('.gl-cover')].map((c) => c.style.getPropertyValue('--cover'))).size).toBe(7);
    // a title says its own language; "Read" and the facts are English and stay so
    expect(rows.map((r) => r.querySelector('.gl-list-title')!.getAttribute('lang'))).toEqual(['en', 'es', 'hi', 'de', 'th']);
    expect(rows.map((r) => r.getAttribute('lang'))).toEqual([null, null, null, null, null]);
    expect(shelfOf(host, 'biblia').querySelector('.gl-list')!.getAttribute('aria-label')).toBe('Editions of the Bible');
    // Homer's shelf: his three works, in the words the Homer reader itself uses, with what each holds
    const homer = [...shelfOf(host, 'homer').querySelectorAll<HTMLAnchorElement>('.gl-list-row')];
    expect(homer.map((r) => r.querySelector('.gl-list-title')!.textContent)).toEqual(['Iliad', 'Odyssey', 'Homeric Hymns']);
    expect(homer.map((r) => r.querySelector('.gl-list-facts')!.textContent)).toEqual(['Twenty-four books, in Greek', 'Twenty-four books, in Greek', 'Thirty-three hymns, in Greek']);
    expect(shelfOf(host, 'homer').querySelector('.gl-list')!.getAttribute('aria-label')).toBe('Works of Homer');
    // the order within a row is Ecclesia's: cover, the title over its facts, then the action
    expect([...rows[0]!.children].map((c) => c.className)).toEqual(['gl-cover', 'gl-list-info', 'gl-list-state']);
  });

  it('closes on the way back, Escape, the left arrow and a sideways swipe, returns focus to the stop’s link and puts the timeline back in reach', () => {
    for (const how of ['back', 'escape', 'escape-outside', 'arrow-left', 'swipe-left', 'swipe-right'] as const) {
      document.body.replaceChildren();
      const host = mount();
      const link = opener(host, 'homer');
      link.click();
      const root = host.querySelector<HTMLElement>('.gl')!;
      if (how === 'back') shelfOf(host, 'homer').querySelector<HTMLButtonElement>('.gl-back')!.click();
      else if (how === 'escape') shelfOf(host, 'homer').querySelector('h2')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // focus on the shell's top bar, outside the Library's own root: Escape still closes
      else if (how === 'escape-outside') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else if (how === 'arrow-left') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      else {
        const to = how === 'swipe-left' ? { x: 120, y: 310 } : { x: 290, y: 290 };
        root.dispatchEvent(touch('touchstart', [{ x: 200, y: 300 }]));
        root.dispatchEvent(touch('touchend', [], [to]));
      }
      expect(flow(host).dataset.panel, how).toBe('timeline');
      expect(document.activeElement, how).toBe(link);
      expect(link.getAttribute('aria-expanded'), how).toBe('false');
      expect(host.querySelector('.gl-side')!.hasAttribute('inert'), how).toBe(true);
      expect(host.querySelector('.gl-stops')!.hasAttribute('inert'), how).toBe(false);
    }
  });

  it('leaves a shelf open under a scroll of the list, a held key or a key with a modifier, and takes no swipe on the timeline', () => {
    const host = mount();
    const root = host.querySelector<HTMLElement>('.gl')!;
    // on the timeline a sideways swipe does nothing
    root.dispatchEvent(touch('touchstart', [{ x: 200, y: 300 }]));
    root.dispatchEvent(touch('touchend', [], [{ x: 80, y: 300 }]));
    expect(flow(host).dataset.panel).toBe('timeline');
    opener(host, 'biblia').click();
    // a scroll down the list, and a short or slanting movement, are not a swipe
    for (const to of [{ x: 190, y: 80 }, { x: 160, y: 300 }, { x: 120, y: 230 }]) {
      root.dispatchEvent(touch('touchstart', [{ x: 200, y: 300 }]));
      root.dispatchEvent(touch('touchend', [], [to]));
      expect(flow(host).dataset.panel).toBe('shelf');
    }
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true })); // the browser's own Back
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', repeat: true, bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(flow(host).dataset.panel).toBe('shelf');
  });

  it('follows the address: #/library/<shelf> opens that shelf directly, the browser’s Back (a change of address) closes it, one shelf gives way to another, unknown parameters settle on the timeline', () => {
    const host = mount(['biblia']);
    expect(flow(host).dataset.panel).toBe('shelf');
    expect(shown(host)).toEqual(['biblia']);
    expect(document.activeElement).toBe(shelfOf(host, 'biblia').querySelector('h2'));
    onParams!([]);
    expect(flow(host).dataset.panel).toBe('timeline');
    expect(document.activeElement).toBe(opener(host, 'biblia'));
    onParams!(['homer']);
    expect(shown(host)).toEqual(['homer']);
    expect(host.querySelector('.gl')!.getAttribute('data-active')).toBe('homer');
    onParams!(['euclid']);
    expect(flow(host).dataset.panel).toBe('shelf');
    expect(shown(host)).toEqual(['euclid']);
    expect(document.activeElement).toBe(shelfOf(host, 'euclid').querySelector('h2'));
    expect(SHELVES.map((x) => opener(host, x).getAttribute('aria-expanded'))).toEqual(['false', 'false', 'true']);
    onParams!(['augustine', 'works']);
    expect(flow(host).dataset.panel).toBe('timeline');
    expect(document.activeElement).toBe(opener(host, 'euclid'));
    expect(mount(['nonsense']).querySelector('.gl-flow')!.getAttribute('data-panel')).toBe('timeline');
    expect(mount(['bible']).querySelector('.gl-flow')!.getAttribute('data-panel')).toBe('timeline'); // the stop's name is not the shelf's address
  });

  it('slides with transform only, at Ecclesia’s pace, and instantly under reduced motion (the transition lives only in prefers-reduced-motion: no-preference)', () => {
    const rules = parseCss(css);
    const slide = rules.filter((r) => /^\.gl-flow$/.test(r.selector) && 'transition' in r.decls);
    expect(slide).toHaveLength(1);
    expect(slide[0]!.decls.transition).toBe('transform var(--camera-slide) var(--camera-ease)');
    expect(slide[0]!.media.join(' ')).toContain('prefers-reduced-motion: no-preference');
    // Ecclesia's own camera: --camera-slide-time .88s, --camera-ease cubic-bezier(.4, 0, .2, 1), --art-pan clamp(56px, 17vw, 230px)
    expect(css).toMatch(/--camera-ease: cubic-bezier\(\.4, 0, \.2, 1\);/);
    expect(css).toMatch(/--camera-slide: \.88s;/);
    expect(css).toMatch(/--art-pan: clamp\(56px, 17vw, 230px\);/);
    expect(rules.filter((r) => r.selector === '.gl-flow[data-panel="shelf"]').map((r) => r.decls.transform)).toEqual(['translateX(-100%)']);
    expect(css).toMatch(/\.gl\[data-panel="shelf"\] \.gl-art \{ transform: translateX\(calc\(-1 \* var\(--art-pan\)\)\)/);
    expect(source).not.toMatch(/\.animate\(|setTimeout|transitionend/);
  });
});

describe('the Library stage stylesheet and script', () => {
  const rules = parseCss(css);
  it('uses no scroll handler or scroll-jacking: the focus stop comes from an IntersectionObserver and from focus', () => {
    expect(source).not.toMatch(/addEventListener\('scroll'|onscroll|requestAnimationFrame|scrollIntoView|scroll-?jack/);
    expect(source).toMatch(/new IntersectionObserver/);
    expect(css).not.toMatch(/scroll-snap|[^r]scroll-behavior/);
    // the swipe only reads where a touch began and ended: it never takes the scroll away from the page
    expect([...source.matchAll(/addEventListener\('touch\w+'[\s\S]*?\}, \{ passive: true \}\)/g)]).toHaveLength(3);
    expect(source).not.toMatch(/touchmove/);
  });
  it('moves only opacity, and only for readers who have not asked for reduced motion', () => {
    const motion = rules.filter((r) => 'transition' in r.decls || 'animation' in r.decls);
    expect(motion.length).toBeGreaterThan(0);
    for (const r of motion) {
      expect(r.media.join(' '), r.selector).toContain('prefers-reduced-motion: no-preference');
      // the pictures only fade; the small touches of the old look (a link's colour and its arrow, the lit dot) change colour, background or glow, never the layout
      expect(r.decls.transition ?? '', r.selector).toMatch(/^(opacity|color|background|transform) /);
      expect(r.decls.animation).toBeUndefined();
    }
    expect(css).not.toMatch(/transition:[^;]*(all|top|left|height|width|margin)/);
  });
  it('sizes text in relative units, reserves the stage’s height with svh (vh before it) and respects the safe areas', () => {
    expect(fontSizes(rules).filter((u) => u.unit === 'px')).toEqual([]);
    expect(css).toMatch(/height: 100vh; height: 100svh;/);
    expect(css).toMatch(/env\(safe-area-inset-bottom/);
    expect(css).toMatch(/env\(safe-area-inset-left/);
    // every control draws GoReview's ring; the one outline taken away is from a heading that a script focused
    expect(css).toMatch(/[.]gl-link:focus-visible [{] outline: 3px solid/);
    expect(css).toMatch(/[.]gl-list-row:focus-visible [{] outline: 3px solid/);
    expect([...css.matchAll(/([^{}]+)\{[^}]*outline:\s*(none|0)\b/g)].map((m) => m[1]!.trim().split('\n').pop())).toEqual(['.gl-shelf h2:focus']);
    // a row and a link are tall enough to touch
    for (const selector of ['.gl-link', '.gl-list-row']) expect(rules.find((r) => r.selector === selector)?.decls['min-height'], selector).toBe('2.75rem');
  });
  it('keeps every rule to the Library', () => {
    const outside = rules.map((r) => r.selector).filter((s) => !/\.gl(?![a-z])/.test(s) && !/^\.screen\[data-route\^="library"\]/.test(s));
    expect(outside).toEqual([]);
  });
});
