// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountLibrary } from '../../packages/goreview/app/library/index';
import { createMemoryArea } from '../../packages/repository-sync/src';
import type { Session } from '../../packages/goreview/app/state';
import data from '../../packages/goreview/app/library/data/standalone-readers.json';
import { fontSizes, parseCss } from '../audit/a11y.support';
import { destroyRigs, makeRig } from './helpers';
window.scrollTo = (() => undefined) as typeof window.scrollTo;
afterEach(() => { destroyRigs(); document.body.replaceChildren(); vi.unstubAllGlobals(); });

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
const STOP_OF = { biblia: 'bible', homer: 'homer', euclid: 'euclid' } as const;
let onParams: ((p: string[]) => void) | undefined;
const mount = (params: string[] = []): HTMLElement => {
  const host = document.createElement('main'); document.body.append(host); onParams = undefined;
  mountLibrary(host, { alive: () => true, onDispose() {}, onParams: (fn) => { onParams = fn; } }, params);
  return host;
};
const root = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>('.gl')!;
const panel = (host: HTMLElement): string => root(host).dataset.panel!;
/** The name of a stop on the timeline: the row's one control. */
const nameOf = (host: HTMLElement, shelf: string): HTMLButtonElement => host.querySelector<HTMLButtonElement>(`.gl-row .gl-name[data-open="${shelf}"]`)!;
const profileOf = (host: HTMLElement, shelf: string): HTMLElement => host.querySelector<HTMLElement>(`#gl-profile-${STOP_OF[shelf as keyof typeof STOP_OF]}`)!;
const explore = (host: HTMLElement, shelf: string): HTMLButtonElement => profileOf(host, shelf).querySelector<HTMLButtonElement>('.gl-link')!;
const shelfOf = (host: HTMLElement, shelf: string): HTMLElement => host.querySelector<HTMLElement>(`#gl-shelf-${shelf}`)!;
const shown = (host: HTMLElement, cls: string): string[] => [...host.querySelectorAll<HTMLElement>(cls)].filter((s) => !s.hidden).map((s) => s.dataset.stop ?? s.dataset.shelf!);
const plain = (s: string | null | undefined): string => (s ?? '').replace(/ /g, ' ');
const touch = (type: string, at: { x: number; y: number }[], changed = at): Event =>
  Object.assign(new Event(type, { bubbles: true }), { touches: at.map((p) => ({ clientX: p.x, clientY: p.y })), changedTouches: changed.map((p) => ({ clientX: p.x, clientY: p.y })) });

describe('the Library timeline, drawn as Ecclesia draws its own', () => {
  it('has three stops in order of time, one row each under the caps of two ages: the date, a dot on the line, the name', () => {
    const host = mount();
    const rows = [...host.querySelectorAll<HTMLElement>('.gl-chronicle .gl-row')];
    expect(rows.map((r) => r.dataset.stop)).toEqual(['bible', 'homer', 'euclid']);
    expect(rows.map((r) => r.querySelector('.gl-name')!.getAttribute('aria-label'))).toEqual(['The Bible', 'Homer', 'Euclid’s Elements']);
    expect(rows.map((r) => plain(r.querySelector('.gl-name-label')!.textContent))).toEqual(['The Bible', 'Homer', 'Euclid’s Elements']);
    expect(rows.map((r) => plain(r.querySelector('.gl-date')!.textContent))).toEqual([
      'First millennium BC – first century AD', 'Traditionally the eighth century BC', 'About 300 BC']);
    // a long date is a quieter note; a short one keeps its words together
    expect(rows.map((r) => r.querySelector('.gl-date')!.getAttribute('data-long'))).toEqual(['true', 'true', 'false']);
    expect(rows[2]!.querySelector('.gl-date')!.textContent).toBe('About 300 BC');
    // the texts (the Bible, the Elements) carry a scroll and Ecclesia's text colour; Homer is an author
    expect(rows.map((r) => r.dataset.text)).toEqual(['true', 'false', 'true']);
    expect(rows.map((r) => !!r.querySelector('.gl-kind'))).toEqual([true, false, true]);
    // every row has its dot, and an arrow that shows on hover and focus; both are decoration
    for (const r of rows) {
      expect(r.querySelector('.gl-marker')!.getAttribute('aria-hidden')).toBe('true');
      expect(r.querySelector('.gl-entry-arrow')!.getAttribute('aria-hidden')).toBe('true');
    }
    // the ages are the caps of the line, each with its menu
    const ages = [...host.querySelectorAll<HTMLElement>('.gl-era')];
    expect(ages.map((a) => a.id)).toEqual(['gl-era-scripture', 'gl-era-greece']);
    expect(ages.map((a) => a.querySelector('.gl-era-trigger')!.textContent)).toEqual(['Holy Scripture', 'Ancient Greece']);
    expect(ages.map((a) => [...a.querySelectorAll<HTMLElement>('.gl-row')].map((r) => r.dataset.stop))).toEqual([['bible'], ['homer', 'euclid']]);
    expect(host.querySelector('.gl-chronicle-spine')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelectorAll('h1')).toHaveLength(1);
    expect(host.querySelector('h1')!.textContent).toBe('The Great Library');
    expect(host.querySelectorAll('.gl-stage img.gl-art')).toHaveLength(3);
    expect(data.stops.map((s) => s.era)).toEqual(['scripture', 'greece', 'greece']);
  });

  it('links to exactly the seven released readers, each on its stop’s shelf (Homer’s by its three works), and to nothing else but the sibling destinations', () => {
    const host = mount();
    const rows = [...host.querySelectorAll<HTMLAnchorElement>('.gl-list-row')].map((a) => a.href);
    // every row leads into one of the seven readers, and every reader is reached
    expect([...new Set(rows.map((href) => href.replace(/#.*$/, '')))].sort()).toEqual([...SEVEN].sort());
    expect(rows.filter((href) => href.includes('#'))).toEqual(HOMER_WORKS);
    expect(rows).toHaveLength(9);
    // on the timeline and on a stop's page there are only buttons: no reader is linked from there
    expect(host.querySelectorAll('.gl-chronicle a[href], .gl-profile a[href]')).toHaveLength(0);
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

  it('shows every picture’s credit, source and licence on its stop’s page and gives it real alt text and reserved space', () => {
    const host = mount();
    for (const stop of data.stops) {
      const image = data.images[stop.image as keyof typeof data.images];
      const credit = host.querySelector(`#gl-profile-${stop.id} .gl-credit`)!;
      expect(credit.textContent).toContain(image.credit);
      expect(credit.textContent).toContain(image.licence);
      expect(credit.textContent).toContain(image.source.replace('https://', ''));
      expect(image.licence).toBe('Public domain');
    }
    for (const img of host.querySelectorAll<HTMLImageElement>('.gl-art')) {
      expect(img.alt.length).toBeGreaterThan(30);
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(500);
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(500);
    }
    for (const name of ['bible', 'homer', 'euclid']) expect(fs.statSync(path.join(REPO, `packages/goreview/app/library/stage/gl-stage-${name}.webp`)).size).toBeGreaterThan(50_000);
  });

  it('starts on the first stop; a row with focus, or under a pointer that is not a finger, brings its picture (and hides the others from a screen reader)', () => {
    const host = mount();
    const arts = [...host.querySelectorAll<HTMLElement>('.gl-art')];
    expect(root(host).dataset.active).toBe('bible');
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([true, false, false]);
    nameOf(host, 'euclid').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(root(host).dataset.active).toBe('euclid');
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([false, false, true]);
    expect(arts.map((a) => a.getAttribute('aria-hidden'))).toEqual(['true', 'true', null]);
    const enter = (pointerType: string): Event => Object.assign(new Event('pointerenter'), { pointerType });
    nameOf(host, 'homer').dispatchEvent(enter('touch'));
    expect(root(host).dataset.active).toBe('euclid');
    nameOf(host, 'homer').dispatchEvent(enter('mouse'));
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual([false, true, false]);
  });

  it('keeps the controls in a sensible order: the ages and names on the timeline; on a page the way back, then its link; on a shelf the way back, then its books', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLElement>('.gl-chronicle :is(a, button)')].map((a) => a.dataset.open ?? a.textContent))
      .toEqual(['Holy Scripture', 'biblia', 'Ancient Greece', 'homer', 'euclid']);
    for (const s of SHELVES) {
      // the docked date and dot (back to the timeline) come before the page's own link, as they stand on the screen
      const page = [...host.querySelectorAll<HTMLElement>(`.gl-slice[data-stop="${STOP_OF[s]}"], #gl-profile-${STOP_OF[s]} :is(a, button)`)];
      expect(page.map((b) => b.className)).toEqual(['gl-slice', 'gl-link']);
      expect(page[0]!.compareDocumentPosition(page[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-biblia :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'biblia', 'biblia-es', 'biblia-hi', 'biblia-de', 'biblia-th']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-homer :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'homer-iliad', 'homer-odyssey', 'homer-hymns']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-euclid :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'euclid']);
    expect(host.querySelectorAll('[tabindex]:not([tabindex="0"]):not(h2)')).toHaveLength(0);
  });

  it('jumps between the ages from the menu on an age’s cap, and keeps focus on that age', () => {
    const host = mount();
    const calls: unknown[] = [];
    window.scrollTo = ((arg: unknown) => { calls.push(arg); }) as typeof window.scrollTo;
    const trigger = host.querySelector<HTMLButtonElement>('#gl-era-scripture .gl-era-trigger')!;
    trigger.click();
    const items = [...host.querySelectorAll<HTMLButtonElement>('#gl-era-scripture .gl-menu button')];
    expect(items.map((i) => i.textContent)).toEqual(['Holy Scripture', 'Ancient Greece']);
    expect(items.map((i) => i.getAttribute('aria-current'))).toEqual(['true', null]);
    items[1]!.click();
    expect(calls).toHaveLength(1);
    expect(document.activeElement).toBe(host.querySelector('#gl-era-greece .gl-era-trigger'));
    window.scrollTo = (() => undefined) as typeof window.scrollTo;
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
    expect(rig.root.querySelectorAll('.gl-row .gl-name')).toHaveLength(3);
    expect(rig.root.querySelectorAll('.gl-profile .gl-link')).toHaveLength(3);
    expect(rig.root.querySelector('h1')?.textContent).toBe('The Great Library');
  });
});

describe('from a name to its page, and from the page to its books, as Ecclesia goes from an author to his works', () => {
  it('keeps every page and shelf out of reach (inert, hidden) until a name is chosen; each page has one link in Ecclesia’s words', () => {
    const host = mount();
    expect(panel(host)).toBe('timeline');
    expect(host.querySelector('.gl-gallery')!.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('.gl-flow')!.hasAttribute('inert')).toBe(false);
    expect(SHELVES.map((s) => explore(host, s).textContent)).toEqual(['Explore Biblia', 'Explore his works', 'Explore the text']);
    for (const s of SHELVES) {
      const link = explore(host, s);
      expect(link.tagName).toBe('BUTTON');
      expect(link.getAttribute('aria-expanded')).toBe('false');
      expect(link.getAttribute('aria-controls')).toBe(`gl-shelf-${s}`);
      expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(profileOf(host, s).hidden).toBe(true);
      expect(shelfOf(host, s).hidden).toBe(true);
    }
  });

  it('opens a stop’s page on its name: its address, focus on its name, its age and what it is, its introduction, and the date and dot docked beside it', () => {
    const words = {
      biblia: { label: 'Holy Scripture', about: 'About this text', title: 'The Bible', original: 'Biblia' },
      homer: { label: 'Ancient Greece', about: 'Life & works', title: 'Homer', original: 'Ὅμηρος' },
      euclid: { label: 'Historical text', about: 'About this text', title: 'Euclid’s Elements', original: 'Στοιχεῖα' },
    };
    for (const s of SHELVES) {
      document.body.replaceChildren();
      window.location.hash = '#/library';
      const host = mount();
      nameOf(host, s).click();
      expect(window.location.hash).toBe(`#/library/${s}`);
      expect(panel(host)).toBe('profile');
      expect(shown(host, '.gl-profile')).toEqual([STOP_OF[s]]);
      expect(shown(host, '.gl-slice')).toEqual([STOP_OF[s]]);
      expect(shown(host, '.gl-shelf')).toEqual([s]);
      const page = profileOf(host, s);
      const heading = page.querySelector('h2')!;
      expect(document.activeElement).toBe(heading);
      expect(page.getAttribute('aria-labelledby')).toBe(heading.id);
      expect(plain(heading.textContent)).toBe(words[s].title);
      expect([...page.querySelectorAll('.gl-label')].map((l) => l.textContent)).toEqual([words[s].label, words[s].about]);
      expect(page.querySelector('.gl-original')!.textContent).toBe(words[s].original);
      expect(page.querySelector('.gl-intro')!.textContent).toBe(data.stops.find((x) => x.shelf.id === s)!.intro);
      const slice = host.querySelector<HTMLElement>(`.gl-slice[data-stop="${STOP_OF[s]}"]`)!;
      expect(slice.getAttribute('aria-label')).toBe(`${data.stops.find((x) => x.shelf.id === s)!.dates} · ${words[s].title}. Back to timeline`);
      // the timeline is out of reach and its chosen row gives its name to the page; the page is in reach, the shelf not yet
      expect(host.querySelector('.gl-flow')!.hasAttribute('inert')).toBe(true);
      expect(host.querySelector('.gl-gallery')!.hasAttribute('inert')).toBe(false);
      expect(host.querySelector('.gl-panel-profile')!.hasAttribute('inert')).toBe(false);
      expect(host.querySelector('.gl-panel-shelf')!.hasAttribute('inert')).toBe(true);
      expect([...host.querySelectorAll<HTMLElement>('.gl-row[data-selected]')].map((r) => r.dataset.stop)).toEqual([STOP_OF[s]]);
      expect(root(host).dataset.active).toBe(STOP_OF[s]);
    }
  });

  it('opens the shelf from the page: its address, aria-expanded, focus on its heading, the shelf’s own words', () => {
    const words = {
      biblia: { back: 'Back to text', label: 'The editions of', title: 'Biblia' },
      homer: { back: 'Back to author', label: 'The works of', title: 'Homer' },
      euclid: { back: 'Back to text', label: 'The text', title: 'Euclid’s Elements' },
    };
    for (const s of SHELVES) {
      document.body.replaceChildren();
      window.location.hash = '#/library';
      const host = mount();
      nameOf(host, s).click();
      explore(host, s).click();
      expect(window.location.hash).toBe(`#/library/${s}/works`);
      expect(panel(host)).toBe('shelf');
      expect(SHELVES.map((x) => explore(host, x).getAttribute('aria-expanded'))).toEqual(SHELVES.map((x) => String(x === s)));
      expect(host.querySelector('.gl-panel-shelf')!.hasAttribute('inert')).toBe(false);
      expect(host.querySelector('.gl-panel-profile')!.hasAttribute('inert')).toBe(true);
      expect(shown(host, '.gl-shelf')).toEqual([s]);
      const shelf = shelfOf(host, s);
      const heading = shelf.querySelector('h2')!;
      expect(document.activeElement).toBe(heading);
      expect(shelf.getAttribute('aria-labelledby')).toBe(heading.id);
      expect(heading.textContent).toBe(words[s].title);
      expect(shelf.querySelector('.gl-label')!.textContent).toBe(words[s].label);
      expect(shelf.querySelector('.gl-back')!.textContent).toBe(words[s].back);
      expect(shelf.querySelector('.gl-back')!.getAttribute('aria-keyshortcuts')).toBe('ArrowLeft Escape');
    }
  });

  it('lists the books as Ecclesia lists an author’s works: one row each, a small bound cover, the title, a line of facts, and Read', () => {
    const host = mount(['biblia', 'works']);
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

  it('steps back one place at a time by the way back, Escape, the left arrow and a sideways swipe: shelf to page (focus on its link), page to timeline (focus on the name)', () => {
    for (const how of ['link', 'escape', 'escape-outside', 'arrow-left', 'swipe-left', 'swipe-right'] as const) {
      document.body.replaceChildren();
      window.location.hash = '#/library';
      const host = mount();
      const back = (): void => {
        const r = root(host);
        if (how === 'link') (panel(host) === 'shelf' ? shelfOf(host, 'homer').querySelector<HTMLButtonElement>('.gl-back')! : host.querySelector<HTMLButtonElement>('.gl-slice[data-stop="homer"]')!).click();
        else if (how === 'escape') document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        // focus on the shell's top bar, outside the Library's own root: Escape still steps back
        else if (how === 'escape-outside') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        else if (how === 'arrow-left') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
        else {
          const to = how === 'swipe-left' ? { x: 120, y: 310 } : { x: 290, y: 290 };
          r.dispatchEvent(touch('touchstart', [{ x: 200, y: 300 }]));
          r.dispatchEvent(touch('touchend', [], [to]));
        }
      };
      nameOf(host, 'homer').click();
      explore(host, 'homer').click();
      expect(panel(host), how).toBe('shelf');
      back();
      expect(panel(host), how).toBe('profile');
      expect(document.activeElement, how).toBe(explore(host, 'homer'));
      expect(explore(host, 'homer').getAttribute('aria-expanded'), how).toBe('false');
      expect(host.querySelector('.gl-panel-shelf')!.hasAttribute('inert'), how).toBe(true);
      back();
      expect(panel(host), how).toBe('timeline');
      expect(document.activeElement, how).toBe(nameOf(host, 'homer'));
      expect(host.querySelector('.gl-gallery')!.hasAttribute('inert'), how).toBe(true);
      expect(host.querySelector('.gl-flow')!.hasAttribute('inert'), how).toBe(false);
      expect(host.querySelectorAll('.gl-row[data-selected]'), how).toHaveLength(0);
    }
  });

  it('stays put under a scroll of the list, a held key or a key with a modifier, and takes no swipe or key on the timeline', () => {
    const host = mount();
    const r = root(host);
    // on the timeline a sideways swipe and the keys do nothing
    r.dispatchEvent(touch('touchstart', [{ x: 200, y: 300 }]));
    r.dispatchEvent(touch('touchend', [], [{ x: 80, y: 300 }]));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel(host)).toBe('timeline');
    nameOf(host, 'biblia').click();
    explore(host, 'biblia').click();
    // a scroll down the list, and a short or slanting movement, are not a swipe
    for (const to of [{ x: 190, y: 80 }, { x: 160, y: 300 }, { x: 120, y: 230 }]) {
      r.dispatchEvent(touch('touchstart', [{ x: 200, y: 300 }]));
      r.dispatchEvent(touch('touchend', [], [to]));
      expect(panel(host)).toBe('shelf');
    }
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true })); // the browser's own Back
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', repeat: true, bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(panel(host)).toBe('shelf');
  });

  it('follows the address: #/library/<shelf> is the stop’s page, #/library/<shelf>/works its shelf, the browser’s Back steps back, unknown addresses settle on the timeline', () => {
    const host = mount(['biblia', 'works']);
    expect(panel(host)).toBe('shelf');
    expect(shown(host, '.gl-shelf')).toEqual(['biblia']);
    expect(document.activeElement).toBe(shelfOf(host, 'biblia').querySelector('h2'));
    onParams!(['biblia']);
    expect(panel(host)).toBe('profile');
    expect(document.activeElement).toBe(explore(host, 'biblia'));
    onParams!([]);
    expect(panel(host)).toBe('timeline');
    expect(document.activeElement).toBe(nameOf(host, 'biblia'));
    onParams!(['homer']);
    expect(panel(host)).toBe('profile');
    expect(shown(host, '.gl-profile')).toEqual(['homer']);
    expect(root(host).dataset.active).toBe('homer');
    onParams!(['euclid', 'works']);
    expect(panel(host)).toBe('shelf');
    expect(shown(host, '.gl-shelf')).toEqual(['euclid']);
    expect(document.activeElement).toBe(shelfOf(host, 'euclid').querySelector('h2'));
    expect(SHELVES.map((x) => explore(host, x).getAttribute('aria-expanded'))).toEqual(['false', 'false', 'true']);
    onParams!(['augustine', 'works']);
    expect(panel(host)).toBe('timeline');
    expect(document.activeElement).toBe(nameOf(host, 'euclid'));
    for (const params of [['nonsense'], ['bible'], ['homer', 'nonsense'], ['homer', 'works', 'iliad']]) {
      expect(root(mount(params)).dataset.panel, params.join('/')).toBe('timeline'); // a stop's own id is not its address
    }
    expect(root(mount(['euclid'])).dataset.panel).toBe('profile');
  });

  it('zooms in where the reader allows motion: every word starts in its row, and once the start is drawn all of it travels (no starting offset is left behind)', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    const host = mount();
    const flow = host.querySelector<HTMLElement>('.gl-flow')!;
    nameOf(host, 'homer').click();
    expect(panel(host)).toBe('profile');
    expect(root(host).hasAttribute('data-entering')).toBe(false);
    expect(flow.style.transformOrigin).toMatch(/px .*px/);
    const page = profileOf(host, 'homer');
    expect(page.querySelectorAll('.gl-word')).toHaveLength(1);
    for (const el of [...page.querySelectorAll<HTMLElement>('.gl-word'), host.querySelector<HTMLElement>('.gl-slice[data-stop="homer"] .gl-pin')!, host.querySelector<HTMLElement>('.gl-slice[data-stop="homer"] .gl-dock-line')!]) {
      expect(el.style.transform).toBe('');
    }
    // the docked pin is placed beside the name
    expect(host.querySelector<HTMLElement>('.gl-slice[data-stop="homer"]')!.style.getPropertyValue('--pin-top')).toMatch(/^-?\d+px$/);
  });
});

describe('the Library stylesheet and script', () => {
  const rules = parseCss(css);
  it('uses no scroll handler or scroll-jacking: the picture comes from an IntersectionObserver, focus and the pointer', () => {
    expect(source).not.toMatch(/addEventListener\('scroll'|onscroll|requestAnimationFrame|scrollIntoView|scroll-?jack/);
    expect(source).toMatch(/new IntersectionObserver/);
    expect(source).not.toMatch(/\.animate\(|setTimeout|transitionend/);
    expect(css).not.toMatch(/scroll-snap|[^r]scroll-behavior/);
    // the swipe only reads where a touch began and ended: it never takes the scroll away from the page
    expect([...source.matchAll(/addEventListener\('touch\w+'[\s\S]*?\}, \{ passive: true \}\)/g)]).toHaveLength(3);
    expect(source).not.toMatch(/touchmove/);
  });
  it('moves with Ecclesia’s camera, in transforms and opacity only, and only for readers who have not asked for reduced motion', () => {
    const motion = rules.filter((r) => 'transition' in r.decls || 'animation' in r.decls);
    expect(motion.length).toBeGreaterThan(10);
    for (const r of motion) {
      expect(r.media.join(' '), r.selector).toContain('prefers-reduced-motion: no-preference');
      // the camera moves by transform, the pictures and pages fade; the small touches change colour, background or glow, never the layout
      expect(r.decls.transition ?? '', r.selector).toMatch(/^(opacity|color|background|transform) /);
      expect(r.decls.animation).toBeUndefined();
    }
    expect(css).not.toMatch(/transition:[^;]*(all|top|left|height|width|margin)/);
    // Ecclesia's own camera: --camera-zoom-time .98s, --camera-slide-time .88s, --camera-ease cubic-bezier(.4, 0, .2, 1), --art-pan clamp(56px, 17vw, 230px)
    expect(css).toMatch(/--camera-ease: cubic-bezier\(\.4, 0, \.2, 1\);/);
    expect(css).toMatch(/--camera-zoom: \.98s;/);
    expect(css).toMatch(/--camera-slide: \.88s;/);
    expect(css).toMatch(/--art-pan: clamp\(56px, 17vw, 230px\);/);
    const of = (selector: string, prop: string): string[] => rules.filter((r) => r.selector === selector).map((r) => r.decls[prop]!).filter(Boolean);
    expect(of('.gl-track', 'transition')).toEqual(['transform var(--camera-slide) var(--camera-ease)']);
    expect(of('.gl[data-panel="shelf"] .gl-track', 'transform')).toEqual(['translateX(-50%)']);
    expect(of('.gl-flow', 'transition')).toEqual(['transform var(--camera-zoom) var(--camera-ease), opacity .45s ease .5s']);
    expect(of('.gl[data-panel]:not([data-panel="timeline"]) .gl-flow', 'transform')).toEqual(['scale(2.45)']);
    expect(css).toMatch(/\.gl\[data-panel="shelf"\] \.gl-art \{ transform: translateX\(calc\(-1 \* var\(--art-pan\)\)\)/);
  });
  it('draws the timeline with Ecclesia’s measures on a phone: the line in the middle, the date 125px wide, rows 155px apart, the docked line at 118px', () => {
    const phone = rules.filter((r) => r.media.join(' ').includes('max-width: 35rem'));
    expect(phone.find((r) => r.selector === '.gl')?.decls['--dock-x']).toBe('118px');
    expect(phone.find((r) => r.selector === '.gl-chronicle')?.decls['--date-w']).toBe('125px');
    expect(rules.find((r) => r.selector === '.gl-chronicle' && r.media.length === 0)?.decls['--rail-offset']).toBe('50%');
    expect(rules.find((r) => r.selector === '.gl-chronicle' && r.media.join(' ').includes('max-width: 45rem'))?.decls['--row-h']).toBe('155px');
    expect(css).toMatch(/--gl-display: 'Cormorant Garamond'/);
    expect(css).toMatch(/--gl-book: 'Source Serif 4'/);
  });
  it('sizes text in relative units, reserves the stage’s height with svh (vh before it) and respects the safe areas', () => {
    expect(fontSizes(rules).filter((u) => u.unit === 'px')).toEqual([]);
    expect(css).toMatch(/height: 100vh; height: 100svh;/);
    expect(css).toMatch(/env\(safe-area-inset-bottom/);
    expect(css).toMatch(/env\(safe-area-inset-left/);
    // every control draws GoReview's ring; the one outline taken away is from the headings that a script focused
    expect(css).toMatch(/[.]gl-link:focus-visible [{] outline: 3px solid/);
    expect(css).toMatch(/[.]gl-list-row:focus-visible [{] outline: 3px solid/);
    expect([...css.matchAll(/([^{}]+)\{[^}]*outline:\s*(none|0)\b/g)].map((m) => m[1]!.trim().split('\n').pop())).toEqual(['.gl-shelf h2:focus, .gl-profile h2:focus']);
    // a row and a link are tall enough to touch
    for (const selector of ['.gl-link', '.gl-list-row']) expect(rules.find((r) => r.selector === selector)?.decls['min-height'], selector).toBe('2.75rem');
  });
  it('keeps every rule to the Library', () => {
    const outside = rules.map((r) => r.selector).filter((s) => !/\.gl(?![a-z])/.test(s) && !/^\.screen\[data-route\^="library"\]/.test(s));
    expect(outside).toEqual([]);
  });
});
