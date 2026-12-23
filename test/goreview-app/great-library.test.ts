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
afterEach(() => { destroyRigs(); document.body.replaceChildren(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

const REPO = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/readers.css'), 'utf8');
const source = fs.readFileSync(path.join(REPO, 'packages/goreview/app/library/index.ts'), 'utf8');
/** The Greek authors' own readers (release 2026-12-18), each a stop of its own and each at https://rookie2401.github.io/<lane>/, in order of time. */
const GREEK_LANES = ['hesiod', 'aeschylus', 'sophocles', 'aristophanes', 'plato'] as const;
const readerOf = (lane: string): string => `https://rookie2401.github.io/${lane}/`;
/** The released readers the Library leads to: Biblia and the four Bibles in translation, Homer, Herodotus, Euclid and Augustinus, and the
 *  Septuagint's and the Vulgate's own readers (owner, 2026-12-09; preview only until approved). */
const READERS = [
  'https://rookie2401.github.io/biblia/', 'https://rookie2401.github.io/biblia-spanish/', 'https://rookie2401.github.io/biblia-hindi/',
  'https://rookie2401.github.io/biblia-german/', 'https://rookie2401.github.io/biblia-thai/',
  'https://rookie2401.github.io/homer/', 'https://rookie2401.github.io/herodotus/', 'https://rookie2401.github.io/euclid-elements/', 'https://rookie2401.github.io/augustinus/',
  'https://rookie2401.github.io/septuaginta/', 'https://rookie2401.github.io/vulgata/',
  'https://rookie2401.github.io/archimedes/', 'https://rookie2401.github.io/cicero/',
  ...GREEK_LANES.map(readerOf),
];
/** The four Bibles in translation, each a stop of its own at its edition's year (owner, 2026-12-09), in order of time: Spanish 1909, German
 *  1951, Hindi 2019, Thai 2025. */
const TRANSLATIONS = [READERS[1], READERS[3], READERS[2], READERS[4]];
const TRANSLATION_STOPS = ['reina-valera', 'schlachter', 'indian-revised-version', 'open-thai-common-version'] as const;
/** Homer's three works: three addresses inside the one Homer reader (the owner, 2026-12-08: listed apart, "they will all lead to the same app"). */
const HOMER_WORKS = ['https://rookie2401.github.io/homer/#/read/Iliad/1', 'https://rookie2401.github.io/homer/#/read/Odyssey/1', 'https://rookie2401.github.io/homer/#/read/Hymns/1'];
/** Augustine's two works: two addresses inside the one Augustinus reader, each at its first book. */
const AUGUSTINE_WORKS = ['https://rookie2401.github.io/augustinus/#/read/Conf01/1', 'https://rookie2401.github.io/augustinus/#/read/Civ01/1'];
/** The two Bible traditions open Biblia at their own first book (owner, 2026-12-09: "have both of them link to Biblia"). */
const NT_BIBLIA = 'https://rookie2401.github.io/biblia/#/read/Matt/1';
const OT_BIBLIA = 'https://rookie2401.github.io/biblia/#/read/Gen/1';
/** The rows of Archimedes and of Cicero, each inside its author's own reader. */
const ARCHIMEDES_ROWS = ['https://rookie2401.github.io/archimedes/#/read/5/prop-1', 'https://rookie2401.github.io/archimedes/#/read/7/prop-1', 'https://rookie2401.github.io/archimedes/#/read/8/prop-1', 'https://rookie2401.github.io/archimedes/#/read/9/prop-1', 'https://rookie2401.github.io/archimedes/#/read/1/prop-6', 'https://rookie2401.github.io/archimedes/#/read/10/c1', 'https://rookie2401.github.io/archimedes/#/read/11/prop-1', 'https://rookie2401.github.io/archimedes/#/read/3/prop-1', 'https://rookie2401.github.io/archimedes/#/read/12/f1', 'https://rookie2401.github.io/archimedes/#/read/13/prop-1', 'https://rookie2401.github.io/archimedes/#/read/14/prop-1', 'https://rookie2401.github.io/archimedes/#/read/15/epigram'];
const CICERO_WORKS = ['DeOff', 'Rep', 'Leg', 'Tusc', 'Fin', 'ND', 'Sen', 'Amic', 'DeOrat', 'Catil', 'Arch', 'Ver', 'Phil', 'Att', 'Fam'].map((w) => `https://rookie2401.github.io/cicero/#/read/${w}01/1`);
/** The Greek authors' rows, each an address inside its author's own reader at its first chapter (#/read/<work>/1), in order of time. */
const GREEK_WORKS: Record<string, string[]> = Object.fromEntries(Object.entries({
  hesiod: ['HesTheogony', 'HesWorksAndDays', 'HesShieldOfHeracles'],
  aeschylus: ['AeschPersians', 'AeschSevenAgainstThe', 'AeschSuppliants', 'AeschAgamemnon', 'AeschLibationBearers', 'AeschEumenides', 'AeschPrometheusBound'],
  sophocles: ['SophAjax', 'SophAntigone', 'SophOedipusTyrannus', 'SophElectra', 'SophTrachiniae', 'SophPhiloctetes', 'SophOedipusAtColonus'],
  aristophanes: ['ArAcharnians', 'ArKnights', 'ArClouds', 'ArWasps', 'ArPeace', 'ArBirds', 'ArLysistrata', 'ArThesmophoriazusae', 'ArFrogs', 'ArEcclesiazusae', 'ArPlutus'],
  // in the order of Stephanus’ edition, as his reader has them; the Republic and the Laws open at their first book
  plato: ['PlEuthyphro', 'PlApology', 'PlCrito', 'PlPhaedo', 'PlTheages', 'PlLovers', 'PlTheaetetus', 'PlSophist', 'PlEuthydemus', 'PlProtagoras', 'PlLesserHippias', 'PlCratylus', 'PlGorgias', 'PlIon', 'PlPhilebus', 'PlMeno', 'PlAlcibiades1', 'PlAlcibiades2', 'PlCharmides', 'PlLaches', 'PlLysis', 'PlHipparchus', 'PlMenexenus', 'PlStatesman', 'PlMinos', 'PlRepublic1', 'PlLaws1', 'PlEpinomis', 'PlTimaeus', 'PlCritias', 'PlParmenides', 'PlSymposium', 'PlPhaedrus', 'PlGreaterHippias', 'PlLetters', 'PlCleitophon'],
}).map(([lane, works]) => [lane, works.map((w) => `${readerOf(lane)}#/read/${w}/1`)]));
const WORKS = [...HOMER_WORKS, ...GREEK_WORKS['hesiod'], ...GREEK_WORKS['aeschylus'], ...GREEK_WORKS['sophocles'], ...GREEK_WORKS['aristophanes'], ...GREEK_WORKS['plato'], ...ARCHIMEDES_ROWS, ...CICERO_WORKS, ...AUGUSTINE_WORKS];
/** The stops on the timeline, in order of time; the Bible stands as its traditions, each at its own date (owner, 2026-12-09). */
const SHELVES = ['homer', 'hesiod', 'aeschylus', 'sophocles', 'aristophanes', 'herodotus', 'plato', 'euclid', 'archimedes', 'septuagint', 'cicero', 'greek-new-testament', 'augustine', 'vulgate', 'masoretic-text', ...TRANSLATION_STOPS] as const;
const STOP_OF = Object.fromEntries(SHELVES.map((s) => [s, s])) as Record<(typeof SHELVES)[number], string>;
const STOPS: string[] = [...SHELVES];
/** The pictures of the stage, in order (a stop without a picture has a plain layer in its place). */
const PICTURES = STOPS;
/** The Septuagint and the Vulgate, each a Bible tradition with a reader of its own (owner, 2026-12-09). */
const VERSION_STOPS = ['septuagint', 'vulgate'] as const;
/** The stops with a picture of their own; the Bibles in translation, the Septuagint, the Vulgate, Archimedes, Cicero and the Greek authors have none yet. */
const PICTURED = STOPS.filter((s) => ![...TRANSLATION_STOPS, ...VERSION_STOPS, 'archimedes', 'cicero', ...GREEK_LANES].includes(s as never));
const urlOf = (r: object): string | undefined => (r as { url?: string }).url;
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
const plain = (s: string | null | undefined): string => (s ?? '').replace(/\u00a0/g, ' ');
const touch = (type: string, at: { x: number; y: number }[], changed = at): Event =>
  Object.assign(new Event(type, { bubbles: true }), { touches: at.map((p) => ({ clientX: p.x, clientY: p.y })), changedTouches: changed.map((p) => ({ clientX: p.x, clientY: p.y })) });

describe('the Library timeline, drawn as Ecclesia draws its own', () => {
  it('has nineteen stops in order of time, one row each under the caps of the periods they fall in: the date (as Ecclesia writes it), a dot on the line, the name', () => {
    const host = mount();
    const rows = [...host.querySelectorAll<HTMLElement>('.gl-chronicle .gl-row')];
    expect(rows.map((r) => r.dataset.stop)).toEqual(STOPS);
    // the owner, 2026-12-09: Euclid stands on the line as Homer does, by his name, as an author; his page stays the Elements'
    const names = ['Homer', 'Hesiod', 'Aeschylus', 'Sophocles', 'Aristophanes', 'Herodotus', 'Plato', 'Euclid', 'Archimedes', 'The Septuagint', 'Cicero', 'The Greek New Testament', 'Augustine', 'The Vulgate', 'The Masoretic Text', 'Reina-Valera', 'Schlachter Bible', 'Indian Revised Version', 'Open Thai Common Version'];
    expect(rows.map((r) => r.querySelector('.gl-name')!.getAttribute('aria-label'))).toEqual(names);
    expect(rows.map((r) => plain(r.querySelector('.gl-name-label')!.textContent))).toEqual(names);
    // the owner, 2026-12-09: "c. 700 BC", not "about" or "traditionally"
    // the two Bible traditions at their own dates, as GoLearn Ecclesia records them: the Greek New Testament (mid to late first century)
    // before the Masoretic Text (fixed c. 7th–10th century AD)
    expect(rows.map((r) => plain(r.querySelector('.gl-date')!.textContent))).toEqual(['c. 700 BC', 'c. 700 BC', 'c. 525–456 BC', 'c. 496–406 BC', 'c. 446–c. 386 BC', 'c. 430 BC', 'c. 428–c. 348 BC', 'c. 300 BC', '3rd century BC', '3rd–1st century BC', '106–43 BC', '1st century AD', 'AD 354–430', 'c. AD 382–405', 'c. 7th–10th century AD', '1909', '1951', '2019', '2025']);
    expect(host.querySelector('.gl-chronicle')!.textContent).not.toMatch(/about|traditionally/i);
    // a short date keeps its words together; a long one may break
    expect(rows.map((r) => r.querySelector('.gl-date')!.getAttribute('data-long'))).toEqual(['false', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'true', 'false', 'false', 'false', 'false', 'true', 'false', 'false', 'false', 'false']);
    expect(rows[7]!.querySelector('.gl-date')!.textContent).toBe('c.\u00a0300\u00a0BC');
    // a text (the Bibles, the Septuagint and the Vulgate among them) carries a scroll and Ecclesia's text colour; Homer, Herodotus, Euclid,
    // Archimedes, Cicero, Augustine and the Greek authors are authors (a round dot)
    expect(rows.map((r) => r.dataset.text)).toEqual(['false', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'true', 'false', 'true', 'false', 'true', 'true', 'true', 'true', 'true', 'true']);
    expect(rows.map((r) => !!r.querySelector('.gl-kind'))).toEqual([false, false, false, false, false, false, false, false, false, true, false, true, false, true, true, true, true, true, true]);
    // the dot carried to Euclid's page keeps the row's round shape; the page itself is still the text's ("Euclid's Elements")
    expect(host.querySelector<HTMLElement>('.gl-slice[data-stop="euclid"]')!.dataset.text).toBe('false');
    expect(plain(host.querySelector('#gl-profile-euclid h2')!.textContent)).toBe('Euclid’s Elements');
    // the page's word the row does not show ("Elements") has nothing to fly from: it is marked to fade in as the zoom lands
    expect([...host.querySelectorAll<HTMLElement>('#gl-profile-euclid h2 .gl-word')].map((w) => w.hasAttribute('data-unmatched'))).toEqual([false, true]);
    expect(host.querySelectorAll('.gl-profile .gl-word[data-unmatched]')).toHaveLength(1);
    // every row has its dot, and an arrow that shows on hover and focus; both are decoration
    for (const r of rows) {
      expect(r.querySelector('.gl-marker')!.getAttribute('aria-hidden')).toBe('true');
      expect(r.querySelector('.gl-entry-arrow')!.getAttribute('aria-hidden')).toBe('true');
    }
    // the periods of time are the caps of the line, each with its menu (owner, 2026-12-09: "ancient, classical, medieval, renaissance, etc."); only
    // those that hold a stop are drawn
    const ages = [...host.querySelectorAll<HTMLElement>('.gl-era')];
    expect(ages.map((a) => a.id)).toEqual(['gl-era-ancient', 'gl-era-classical', 'gl-era-medieval', 'gl-era-modern']);
    expect(ages.map((a) => a.querySelector('.gl-era-trigger')!.textContent)).toEqual(['Ancient', 'Classical', 'Medieval', 'Modern']);
    expect(ages.map((a) => [...a.querySelectorAll<HTMLElement>('.gl-row')].map((r) => r.dataset.stop))).toEqual([['homer', 'hesiod'], ['aeschylus', 'sophocles', 'aristophanes', 'herodotus', 'plato', 'euclid', 'archimedes', 'septuagint', 'cicero', 'greek-new-testament', 'augustine', 'vulgate'], ['masoretic-text'], [...TRANSLATION_STOPS]]);
    expect(data.eras.map((e) => e.name)).toEqual(['Ancient', 'Classical', 'Medieval', 'Renaissance', 'Early Modern', 'Modern']);
    expect(host.querySelector('.gl-chronicle-spine')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelectorAll('h1')).toHaveLength(1);
    expect(host.querySelector('h1')!.textContent).toBe('The Great Library');
    expect(host.querySelectorAll('.gl-stage img.gl-art')).toHaveLength(6);
    expect(host.querySelectorAll('.gl-stage .gl-art--plain')).toHaveLength(13);
    expect(data.stops.map((s) => s.era)).toEqual(['ancient', 'ancient', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'classical', 'medieval', 'modern', 'modern', 'modern', 'modern']);
    // the owner, 2026-12-09: no links to the other destinations over the Library ("remove them")
    expect(host.querySelectorAll('nav, .gl-destinations')).toHaveLength(0);
  });

  it('links to exactly the released readers, each on its stop’s shelf (Homer’s and Augustine’s by their works, the Bible’s at its first book), and to nothing else', () => {
    const host = mount();
    const rows = [...host.querySelectorAll<HTMLAnchorElement>('a.gl-list-row')].map((a) => a.href);
    // every linked row leads into one of the released readers, and every reader is reached
    expect([...new Set(rows.map((href) => href.replace(/#.*$/, '')))].sort()).toEqual([...READERS].sort());
    expect(rows.filter((href) => href.includes('#'))).toEqual([...HOMER_WORKS, ...GREEK_WORKS['hesiod'], ...GREEK_WORKS['aeschylus'], ...GREEK_WORKS['sophocles'], ...GREEK_WORKS['aristophanes'], ...GREEK_WORKS['plato'], ...ARCHIMEDES_ROWS, ...CICERO_WORKS, NT_BIBLIA, ...AUGUSTINE_WORKS, OT_BIBLIA]);
    expect(rows).toHaveLength(106);
    // on the timeline and on a stop's page there are only buttons: no reader is linked from there
    expect(host.querySelectorAll('.gl-chronicle a[href], .gl-profile a[href]')).toHaveLength(0);
    // the Bible has no head and no stop of its own any more: its traditions stand on the line (owner, 2026-12-09)
    expect(host.querySelectorAll('.gl-scripture, #gl-shelf-biblia, #gl-profile-bible, .gl-row[data-stop="bible"]')).toHaveLength(0);
    // both traditions open Biblia, each at its own first book; each Bible in translation opens its own reader
    expect([...host.querySelectorAll<HTMLAnchorElement>('#gl-shelf-greek-new-testament .gl-list-row')].map((a) => a.href)).toEqual([NT_BIBLIA]);
    expect([...host.querySelectorAll<HTMLAnchorElement>('#gl-shelf-masoretic-text .gl-list-row')].map((a) => a.href)).toEqual([OT_BIBLIA]);
    expect(TRANSLATION_STOPS.map((t) => [...host.querySelectorAll<HTMLAnchorElement>(`#gl-shelf-${t} .gl-list-row`)].map((a) => a.href))).toEqual(TRANSLATIONS.map((u) => [u]));
    // the Septuagint and the Vulgate each open a reader of their own, not Biblia (owner, 2026-12-09)
    expect(VERSION_STOPS.map((t) => [...host.querySelectorAll<HTMLAnchorElement>(`#gl-shelf-${t} .gl-list-row`)].map((a) => a.href))).toEqual([[READERS[9]], [READERS[10]]]);
    expect([...host.querySelectorAll<HTMLAnchorElement>('#gl-shelf-homer .gl-list-row')].map((a) => a.href)).toEqual(HOMER_WORKS);
    expect(host.querySelectorAll('#gl-shelf-euclid .gl-list-row')).toHaveLength(1);
    expect([...host.querySelectorAll<HTMLAnchorElement>('#gl-shelf-augustine .gl-list-row')].map((a) => a.href)).toEqual(AUGUSTINE_WORKS);
    const all = [...host.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.getAttribute('href'));
    expect(all.filter((href) => !READERS.includes(href!) && ![...WORKS, NT_BIBLIA, OT_BIBLIA].includes(href!))).toEqual([]);
    expect(host.textContent).not.toMatch(/Bibliography only|Download|Coming soon|App Store|TestFlight/i);
    expect(data.stops.flatMap((s) => s.readers as object[]).map(urlOf).filter(Boolean)).toEqual([
      READERS[5], readerOf('hesiod'), readerOf('aeschylus'), readerOf('sophocles'), readerOf('aristophanes'), READERS[6], readerOf('plato'), READERS[7], READERS[11], READERS[9], READERS[12], NT_BIBLIA, READERS[8], READERS[10], OT_BIBLIA, ...TRANSLATIONS]);
    // Homer, Archimedes, Cicero, Augustine and the Greek authors name their works, each an address inside their own reader
    expect(data.stops.filter((s) => 'works' in s).map((s) => s.id)).toEqual(['homer', 'hesiod', 'aeschylus', 'sophocles', 'aristophanes', 'plato', 'archimedes', 'cicero', 'augustine']);
    expect(data.stops.flatMap((s) => ('works' in s ? s.works : undefined) ?? []).map(urlOf)).toEqual(WORKS);
  });

  it('leads from Herodotus’s shelf into his published reader, and leaves no row unlinked', () => {
    const host = mount();
    const shelf = host.querySelector('#gl-shelf-herodotus')!;
    const rows = [...shelf.querySelectorAll<HTMLAnchorElement>('.gl-list-row')];
    expect(rows.map((a) => [a.tagName, a.href])).toEqual([['A', 'https://rookie2401.github.io/herodotus/']]);
    expect(rows[0].querySelector('.gl-list-title')!.textContent).toBe('Histories');
    // a reader without an address would be drawn as a row that cannot be pressed ("held"); since 2026-12-09 no reader is
    expect(host.querySelectorAll('.gl-list-row--held')).toHaveLength(0);
    expect(host.textContent).not.toMatch(/Not yet published/);
    expect(JSON.stringify(data)).not.toMatch(/"held"/);
  });

  it('shows every picture’s credit, source and licence on its stop’s page and gives it real alt text and reserved space', () => {
    const host = mount();
    for (const stop of data.stops) {
      // a stop without a picture recorded (the Bibles in translation) names no artwork
      if (!stop.image) { expect(host.querySelector(`#gl-profile-${stop.id} .gl-credit`)).toBeNull(); continue; }
      const image = data.images[stop.image as keyof typeof data.images];
      const credit = host.querySelector(`#gl-profile-${stop.id} .gl-credit`)!;
      expect(credit.textContent).toContain(image.credit);
      expect(credit.textContent).toContain(image.licence);
      expect(credit.textContent).toContain(image.source.replace('https://', ''));
      expect(['Public domain', 'CC0 1.0']).toContain(image.licence);
    }
    for (const img of host.querySelectorAll<HTMLImageElement>('img.gl-art')) {
      expect(img.alt.length).toBeGreaterThan(30);
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(500);
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(500);
    }
    for (const name of PICTURED) expect(fs.statSync(path.join(REPO, `packages/goreview/app/library/stage/gl-stage-${name}.webp`)).size).toBeGreaterThan(50_000);
  });

  it('shows the first stop’s picture while the top of the page is in view, then the picture of the row in the middle of the screen', () => {
    const watchers: { margin: string; fire: (target: Element, on: boolean) => void }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: (e: { target: Element; isIntersecting: boolean }[]) => void, o: { rootMargin: string }) {
        watchers.push({ margin: o.rootMargin, fire: (target, on) => cb([{ target, isIntersecting: on }]) });
      }
      observe() {} disconnect() {}
    });
    const host = mount();
    const middle = watchers.find((w) => w.margin === '-45% 0px -45% 0px')!;
    const top = watchers.find((w) => w.margin === '0px 0px -50% 0px')!;
    const row = (stop: string): Element => host.querySelector(`.gl-row[data-stop="${stop}"]`)!;
    // at the top of the page Herodotus's row may already cross the middle of a phone's screen: the first stop's picture stays
    top.fire(host.querySelector('.gl-head')!, true);
    middle.fire(row('herodotus'), true);
    expect(root(host).dataset.active).toBe('homer');
    // scrolled on, the heading leaves the top half: the row in the middle takes over, then the next one to enter
    top.fire(host.querySelector('.gl-head')!, false);
    expect(root(host).dataset.active).toBe('herodotus');
    middle.fire(row('euclid'), true);
    middle.fire(row('herodotus'), false);
    expect(root(host).dataset.active).toBe('euclid');
    // back at the top, the first stop again
    top.fire(host.querySelector('.gl-head')!, true);
    expect(root(host).dataset.active).toBe('homer');
  });

  it('starts on the first stop; a row with focus, or under a pointer that is not a finger, brings its picture (and hides the others from a screen reader)', () => {
    const host = mount();
    const arts = [...host.querySelectorAll<HTMLElement>('.gl-art')];
    expect(root(host).dataset.active).toBe('homer');
    const only = (id: string): boolean[] => STOPS.map((s) => s === id);
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual(only('homer'));
    nameOf(host, 'euclid').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(root(host).dataset.active).toBe('euclid');
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual(only('euclid'));
    expect(arts.map((a) => a.getAttribute('aria-hidden'))).toEqual(STOPS.map((s) => (s === 'euclid' ? null : 'true')));
    // the plain layer of a stop without a picture is never read out, even when it is the stop's
    nameOf(host, 'schlachter').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(arts.map((a) => a.getAttribute('aria-hidden'))).toEqual(STOPS.map(() => 'true'));
    nameOf(host, 'euclid').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const enter = (pointerType: string): Event => Object.assign(new Event('pointerenter'), { pointerType });
    nameOf(host, 'homer').dispatchEvent(enter('touch'));
    expect(root(host).dataset.active).toBe('euclid');
    nameOf(host, 'homer').dispatchEvent(enter('mouse'));
    expect(arts.map((a) => a.classList.contains('is-current'))).toEqual(only('homer'));
  });

  it('keeps the controls in a sensible order: the ages and names on the timeline; on a page the way back, then its link; on a shelf the way back, then its books', () => {
    const host = mount();
    expect([...host.querySelectorAll<HTMLElement>('.gl-chronicle :is(a, button)')].map((a) => a.dataset.open ?? a.textContent))
      .toEqual(['Ancient', 'homer', 'hesiod', 'Classical', 'aeschylus', 'sophocles', 'aristophanes', 'herodotus', 'plato', 'euclid', 'archimedes', 'septuagint', 'cicero', 'greek-new-testament', 'augustine', 'vulgate', 'Medieval', 'masoretic-text', 'Modern', ...TRANSLATION_STOPS]);
    for (const s of SHELVES) {
      // the docked date and dot (back to the timeline) come before the page's own link, as they stand on the screen
      const page = [...host.querySelectorAll<HTMLElement>(`.gl-slice[data-stop="${STOP_OF[s]}"], #gl-profile-${STOP_OF[s]} :is(a, button)`)];
      expect(page.map((b) => b.className)).toEqual(['gl-slice', 'gl-link']);
      expect(page[0]!.compareDocumentPosition(page[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect([...host.querySelectorAll<HTMLElement>('.gl-head :is(a, button)')].map((a) => a.className)).toEqual(['gl-filter-trigger', 'gl-filter-trigger']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-masoretic-text :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'biblia-ot']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-homer :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'homer-iliad', 'homer-odyssey', 'homer-hymns']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-euclid :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'euclid']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-herodotus :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'herodotus']);
    expect([...host.querySelectorAll<HTMLElement>('#gl-shelf-augustine :is(a, button)')].map((a) => a.dataset.reader ?? 'back')).toEqual(['back', 'augustinus-confessiones', 'augustinus-de-civitate-dei']);
    expect(host.querySelectorAll('[tabindex]:not([tabindex="0"]):not(h2)')).toHaveLength(0);
  });

  it('jumps between the ages from the menu on an age’s cap, and keeps focus on that age', () => {
    const host = mount();
    const calls: unknown[] = [];
    window.scrollTo = ((arg: unknown) => { calls.push(arg); }) as typeof window.scrollTo;
    const trigger = host.querySelector<HTMLButtonElement>('#gl-era-ancient .gl-era-trigger')!;
    trigger.click();
    const items = [...host.querySelectorAll<HTMLButtonElement>('#gl-era-ancient .gl-menu button')];
    expect(items.map((i) => i.textContent)).toEqual(['Ancient', 'Classical', 'Medieval', 'Modern']);
    expect(items.map((i) => i.getAttribute('aria-current'))).toEqual(['true', null, null, null]);
    items[1]!.click();
    expect(calls).toHaveLength(1);
    expect(document.activeElement).toBe(host.querySelector('#gl-era-classical .gl-era-trigger'));
    window.scrollTo = (() => undefined) as typeof window.scrollTo;
  });

  it('places each Bible tradition at its own date, the Greek New Testament before the Masoretic Text, each opening Biblia at its first book', () => {
    const host = mount();
    const nt = profileOf(host, 'greek-new-testament'), mt = profileOf(host, 'masoretic-text');
    expect(nt.querySelector('h2')!.textContent).toBe('The Greek New Testament');
    expect(mt.querySelector('h2')!.textContent).toBe('The Masoretic Text');
    expect([nt, mt].map((p) => p.querySelector('.gl-label')!.textContent)).toEqual(['Holy Scripture', 'Holy Scripture']);
    expect([nt, mt].map((p) => p.querySelector('.gl-original')!.getAttribute('lang'))).toEqual(['grc', 'he']);
    // the wording about the Masoretic Text is about the tradition and its codices, not the age of the Hebrew Scriptures
    expect(mt.querySelector('.gl-intro')!.textContent).toMatch(/as the Masoretes fixed it.*c\. 7th–10th century AD.*Leningrad Codex of AD 1008\/9/);
    expect(nt.querySelector('.gl-intro')!.textContent).toMatch(/mid to late first century.*SBL Greek New Testament/);
    expect([nt, mt].map((p) => p.querySelector('.gl-link')!.textContent)).toEqual(['Explore the text', 'Explore the text']);
    // a picture of each: Papyrus 46; Rembrandt's Moses, the tablets in Hebrew (owner, 2026-12-09: 'attach the ten commandments to the Masoretic texts')
    expect(host.querySelector<HTMLImageElement>('.gl-art[data-art="greek-new-testament"]')!.alt).toMatch(/Papyrus 46/);
    expect(host.querySelector<HTMLImageElement>('.gl-art[data-art="masoretic-text"]')!.alt).toMatch(/Ten Commandments.*in Hebrew/);
    expect(data.stops.map((s) => s.discipline)).toEqual(['literature', 'literature', 'literature', 'literature', 'literature', 'history', 'philosophy', 'mathematics', 'mathematics', 'bible', 'philosophy', 'bible', 'theology', 'bible', 'bible', 'bible', 'bible', 'bible', 'bible']);
    expect(data.stops.map((s) => s.originalLang)).toEqual(['grc', 'grc', 'grc', 'grc', 'grc', 'grc', 'grc', 'grc', 'grc', 'grc', 'la', 'grc', 'la', 'la', 'he', 'es', 'de', 'hi', 'th']);
    // the Septuagint before the Greek New Testament, the Vulgate after Augustine; each a text under Holy Scripture, in its own language
    const lxx = profileOf(host, 'septuagint'), vg = profileOf(host, 'vulgate');
    expect([lxx, vg].map((p) => p.querySelector('h2')!.textContent)).toEqual(['The Septuagint', 'The Vulgate']);
    expect([lxx, vg].map((p) => p.querySelector('.gl-label')!.textContent)).toEqual(['Holy Scripture', 'Holy Scripture']);
    expect([lxx, vg].map((p) => p.querySelector('.gl-original')!.getAttribute('lang'))).toEqual(['grc', 'la']);
    expect([lxx, vg].map((p) => p.querySelector('.gl-link')!.textContent)).toEqual(['Explore the text', 'Explore the text']);
    expect(lxx.querySelector('.gl-intro')!.textContent).toMatch(/third to the first century BC.*Brenton/);
    expect(vg.querySelector('.gl-intro')!.textContent).toMatch(/Jerome.*Clementine edition \(Rome, 1592\)/);
  });

  it('filters the timeline by language and by discipline, two menus side by side that work together, the rows staying in order of time', () => {
    const host = mount();
    const filters = host.querySelector<HTMLElement>('.gl-head .gl-filters')!;
    expect(filters.getAttribute('role')).toBe('group');
    const trigger = (f: string): HTMLButtonElement => filters.querySelector<HTMLButtonElement>(`.gl-filter-${f} .gl-filter-trigger`)!;
    expect([plain(trigger('language').textContent), plain(trigger('discipline').textContent)]).toEqual(['LanguageAll languages', 'DisciplineAll disciplines']);
    const visible = (): string[] => [...host.querySelectorAll<HTMLElement>('.gl-row')].filter((r) => !r.hidden && r.isConnected).map((r) => r.dataset.stop!);
    const caps = (): string[] => [...host.querySelectorAll<HTMLElement>('.gl-era .gl-era-trigger')].map((t) => t.textContent!);
    const options = (f: string): string[] => {
      trigger(f).click();
      const items = [...filters.querySelectorAll<HTMLButtonElement>(`.gl-filter-${f} .gl-menu button`)];
      expect(items.every((i) => i.getAttribute('role') === 'menuitemradio')).toBe(true);
      const names = items.map((i) => plain(i.querySelector('span')!.textContent));
      trigger(f).click();
      return names;
    };
    const choose = (f: string, name: string): void => {
      trigger(f).click();
      [...filters.querySelectorAll<HTMLButtonElement>(`.gl-filter-${f} .gl-menu button`)].find((i) => i.querySelector('span')!.firstChild!.textContent === name)!.click();
    };
    // the disciplines the owner named, in his order, each with how many works it holds (Sciences holds none yet)
    expect(options('discipline')).toEqual(['All disciplines19', 'The Bible8', 'Theology1', 'History1', 'Philosophy2', 'Literature5', 'Mathematics2', 'Sciences0']);
    expect(options('language')).toEqual(['All languages19', 'Hebrew1', 'Greek11', 'Latin3', 'Spanish1', 'German1', 'Hindi1', 'Thai1']);
    choose('discipline', 'The Bible');
    expect(visible()).toEqual(['septuagint', 'greek-new-testament', 'vulgate', 'masoretic-text', ...TRANSLATION_STOPS]);
    expect(caps()).toEqual(['Classical', 'Medieval', 'Modern']);
    expect(plain(trigger('discipline').textContent)).toBe('DisciplineThe Bible');
    // the counts of one filter follow the other
    // the Septuagint under Greek and the Vulgate under Latin, in the Bible's discipline (owner, 2026-12-09)
    expect(options('language')).toEqual(['All languages8', 'Hebrew1', 'Greek2', 'Latin1', 'Spanish1', 'German1', 'Hindi1', 'Thai1']);
    choose('language', 'Latin');
    expect(visible()).toEqual(['vulgate']);
    choose('language', 'Greek');
    expect(visible()).toEqual(['septuagint', 'greek-new-testament']);
    expect(caps()).toEqual(['Classical']);
    // the rows are the same elements and still open their pages; the filters stay while the reader goes into a stop and back
    nameOf(host, 'greek-new-testament').click();
    expect(panel(host)).toBe('profile');
    onParams!([]);
    expect(visible()).toEqual(['septuagint', 'greek-new-testament']);
    // nothing left: a line says so, and the line itself is not drawn
    choose('discipline', 'Mathematics');
    expect(visible()).toEqual(['euclid', 'archimedes']);
    choose('discipline', 'Sciences');
    expect(visible()).toEqual([]);
    const none = host.querySelector<HTMLElement>('.gl-none')!;
    expect(none.hidden).toBe(false);
    expect(none.textContent).toBe('No Greek works in Sciences yet.');
    expect(host.querySelector('.gl-chronicle')!.hasAttribute('data-empty')).toBe(true);
    choose('language', 'All languages');
    expect(none.textContent).toBe('No works in Sciences yet.');
    choose('discipline', 'All disciplines');
    expect(visible()).toEqual(STOPS);
    expect(none.hidden).toBe(true);
    expect(caps()).toEqual(['Ancient', 'Classical', 'Medieval', 'Modern']);
    expect(data.disciplines.map((d) => d.name)).toEqual(['The Bible', 'Theology', 'History', 'Philosophy', 'Literature', 'Mathematics', 'Sciences']);
  });

  it('clears the filters when an address opens a stop they hide, so its row is there to come back to', () => {
    const host = mount();
    const homer = host.querySelector<HTMLElement>('.gl-row[data-stop="homer"]')!;
    const trigger = host.querySelector<HTMLButtonElement>('.gl-filter-discipline .gl-filter-trigger')!;
    trigger.click();
    [...host.querySelectorAll<HTMLButtonElement>('.gl-filter-discipline .gl-menu button')].find((i) => i.querySelector('span')!.firstChild!.textContent === 'History')!.click();
    expect(homer.isConnected).toBe(false);
    onParams!(['homer']);
    expect(panel(host)).toBe('profile');
    expect(homer.isConnected).toBe(true);
    expect(homer.hidden).toBe(false);
    expect(plain(trigger.textContent)).toBe('DisciplineAll disciplines');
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
    expect(rig.root.querySelectorAll('a.gl-list-row')).toHaveLength(106);
    expect(rig.root.querySelectorAll('.gl-row .gl-name')).toHaveLength(19);
    expect(rig.root.querySelectorAll('.gl-profile .gl-link')).toHaveLength(19);
    expect(rig.root.querySelector('h1')?.textContent).toBe('The Great Library');
  });
});

describe('from a name to its page, and from the page to its books, as Ecclesia goes from an author to his works', () => {
  it('keeps every page and shelf out of reach (inert, hidden) until a name is chosen; each page has one link in Ecclesia’s words', () => {
    const host = mount();
    expect(panel(host)).toBe('timeline');
    expect(host.querySelector('.gl-gallery')!.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('.gl-flow')!.hasAttribute('inert')).toBe(false);
    expect(SHELVES.map((s) => explore(host, s).textContent)).toEqual(['Explore his works', 'Explore his works', 'Explore his works', 'Explore his works', 'Explore his works', 'Explore his works', 'Explore his works', 'Explore the text', 'Explore his works', 'Explore the text', 'Explore his works', 'Explore the text', 'Explore his works', 'Explore the text', 'Explore the text', ...TRANSLATION_STOPS.map(() => 'Explore the text')]);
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
      homer: { label: 'Ancient Greece', about: 'Life & works', title: 'Homer', original: 'Ὅμηρος' },
      hesiod: { label: 'Ancient Greece', about: 'Life & works', title: 'Hesiod', original: 'Ἡσίοδος' },
      aeschylus: { label: 'Ancient Greece', about: 'Life & works', title: 'Aeschylus', original: 'Αἰσχύλος' },
      sophocles: { label: 'Ancient Greece', about: 'Life & works', title: 'Sophocles', original: 'Σοφοκλῆς' },
      aristophanes: { label: 'Ancient Greece', about: 'Life & works', title: 'Aristophanes', original: 'Ἀριστοφάνης' },
      herodotus: { label: 'Ancient Greece', about: 'Life & works', title: 'Herodotus', original: 'Ἡρόδοτος' },
      plato: { label: 'Ancient Greece', about: 'Life & works', title: 'Plato', original: 'Πλάτων' },
      euclid: { label: 'Historical text', about: 'About this text', title: 'Euclid’s Elements', original: 'Στοιχεῖα' },
      archimedes: { label: 'Ancient Greece', about: 'Life & works', title: 'Archimedes', original: 'Ἀρχιμήδης' },
      septuagint: { label: 'Holy Scripture', about: 'About this text', title: 'The Septuagint', original: 'Ἡ Παλαιὰ Διαθήκη κατὰ τοὺς Ἑβδομήκοντα' },
      cicero: { label: 'Roman Republic', about: 'Life & works', title: 'Cicero', original: 'Marcus Tullius Cicero' },
      'greek-new-testament': { label: 'Holy Scripture', about: 'About this text', title: 'The Greek New Testament', original: 'Ἡ Καινὴ Διαθήκη' },
      augustine: { label: 'Early Church', about: 'Life & ministry', title: 'Augustine', original: 'Aurelius Augustinus' },
      vulgate: { label: 'Holy Scripture', about: 'About this text', title: 'The Vulgate', original: 'Biblia Sacra Vulgatæ Editionis' },
      'masoretic-text': { label: 'Holy Scripture', about: 'About this text', title: 'The Masoretic Text', original: 'נוסח המסורה' },
      'reina-valera': { label: 'The Bible in Spanish', about: 'About this text', title: 'Reina-Valera', original: 'Santa Biblia' },
      schlachter: { label: 'The Bible in German', about: 'About this text', title: 'Schlachter Bible', original: 'Die Schlachter-Bibel' },
      'indian-revised-version': { label: 'The Bible in Hindi', about: 'About this text', title: 'Indian Revised Version', original: 'इंडियन रिवाइज्ड वर्जन' },
      'open-thai-common-version': { label: 'The Bible in Thai', about: 'About this text', title: 'Open Thai Common Version', original: 'พระคริสตธรรมคัมภีร์ ฉบับไทยสามัญแบบเปิด' },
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
      homer: { back: 'Back to author', label: 'The works of', title: 'Homer' },
      hesiod: { back: 'Back to author', label: 'The works of', title: 'Hesiod' },
      aeschylus: { back: 'Back to author', label: 'The works of', title: 'Aeschylus' },
      sophocles: { back: 'Back to author', label: 'The works of', title: 'Sophocles' },
      aristophanes: { back: 'Back to author', label: 'The works of', title: 'Aristophanes' },
      herodotus: { back: 'Back to author', label: 'The works of', title: 'Herodotus' },
      plato: { back: 'Back to author', label: 'The works of', title: 'Plato' },
      euclid: { back: 'Back to text', label: 'The text', title: 'Euclid’s Elements' },
      archimedes: { back: 'Back to author', label: 'The works of', title: 'Archimedes' },
      septuagint: { back: 'Back to text', label: 'The text', title: 'The Septuagint' },
      cicero: { back: 'Back to author', label: 'The works of', title: 'Cicero' },
      'greek-new-testament': { back: 'Back to text', label: 'The text', title: 'The Greek New Testament' },
      augustine: { back: 'Back to author', label: 'The works of', title: 'Augustine' },
      vulgate: { back: 'Back to text', label: 'The text', title: 'The Vulgate' },
      'masoretic-text': { back: 'Back to text', label: 'The text', title: 'The Masoretic Text' },
      // not "Reina-Valera 1909": that is the title of a retired course-library work, which no build may name (test/audit/rights.dist)
      'reina-valera': { back: 'Back to text', label: 'The text', title: 'Reina-Valera' },
      schlachter: { back: 'Back to text', label: 'The text', title: 'Schlachter Bible 1951' },
      'indian-revised-version': { back: 'Back to text', label: 'The text', title: 'Indian Revised Version' },
      'open-thai-common-version': { back: 'Back to text', label: 'The text', title: 'Open Thai Common Version' },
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
    const host = mount(['homer', 'works']);
    // Homer's shelf: his three works, in the words the Homer reader itself uses, with what each holds
    const rows = [...shelfOf(host, 'homer').querySelectorAll<HTMLAnchorElement>('.gl-list > li > a.gl-list-row')];
    expect(rows.map((r) => r.querySelector('.gl-list-title')!.textContent)).toEqual(['Iliad', 'Odyssey', 'Homeric Hymns']);
    expect(rows.map((r) => r.querySelector('.gl-list-facts')!.textContent)).toEqual(['Twenty-four books, in Greek', 'Twenty-four books, in Greek', 'Thirty-three hymns, in Greek']);
    expect(rows.map((r) => r.querySelector('.gl-list-state')!.textContent)).toEqual(['Read', 'Read', 'Read']);
    // the cover carries the book's own title, is bound in Ecclesia's cloths in turn, and is not read out a second time
    const covers = rows.map((r) => r.querySelector<HTMLElement>('.gl-cover')!);
    expect(covers.map((c) => c.querySelector('.gl-cover-title')!.textContent)).toEqual(rows.map((r) => r.querySelector('.gl-list-title')!.textContent));
    expect(covers.map((c) => c.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
    expect(covers.map((c) => c.style.getPropertyValue('--cover'))).toEqual(['#704c3a', '#34473a', '#6d3f3d']);
    expect([...host.querySelectorAll<HTMLElement>('.gl-cover')].map((c) => c.style.getPropertyValue('--cover'))).toHaveLength(106);
    expect(new Set([...host.querySelectorAll<HTMLElement>('.gl-cover')].map((c) => c.style.getPropertyValue('--cover'))).size).toBe(7);
    // "Read" and the facts are English and stay so
    expect(rows.map((r) => r.getAttribute('lang'))).toEqual([null, null, null]);
    expect(shelfOf(host, 'homer').querySelector('.gl-list')!.getAttribute('aria-label')).toBe('Works of Homer');
    // the order within a row is Ecclesia's: cover, the title over its facts, then the action
    expect([...rows[0]!.children].map((c) => c.className)).toEqual(['gl-cover', 'gl-list-info', 'gl-list-state']);
  });

  it('steps back one place at a time by the way back, Escape, the left arrow and a sideways swipe: shelf to page (focus on its link), page to timeline (focus on the name)', () => {
    vi.useFakeTimers();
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
      // the name flies home first (as on Ecclesia, whatever the motion setting): focus goes to it once it has landed
      vi.advanceTimersByTime(1100);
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
    nameOf(host, 'homer').click();
    explore(host, 'homer').click();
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
    vi.useFakeTimers();
    const host = mount(['herodotus', 'works']);
    expect(panel(host)).toBe('shelf');
    expect(shown(host, '.gl-shelf')).toEqual(['herodotus']);
    expect(document.activeElement).toBe(shelfOf(host, 'herodotus').querySelector('h2'));
    onParams!(['herodotus']);
    expect(panel(host)).toBe('profile');
    expect(document.activeElement).toBe(explore(host, 'herodotus'));
    onParams!([]);
    expect(panel(host)).toBe('timeline');
    vi.advanceTimersByTime(1100);
    expect(document.activeElement).toBe(nameOf(host, 'herodotus'));
    onParams!(['homer']);
    expect(panel(host)).toBe('profile');
    expect(shown(host, '.gl-profile')).toEqual(['homer']);
    expect(root(host).dataset.active).toBe('homer');
    onParams!(['euclid', 'works']);
    expect(panel(host)).toBe('shelf');
    expect(shown(host, '.gl-shelf')).toEqual(['euclid']);
    expect(document.activeElement).toBe(shelfOf(host, 'euclid').querySelector('h2'));
    expect(SHELVES.map((x) => explore(host, x).getAttribute('aria-expanded'))).toEqual(STOPS.map((x) => String(x === 'euclid')));
    onParams!(['virgil', 'works']); // not on the line (Plato is, since the Greek authors)
    expect(panel(host)).toBe('timeline');
    vi.advanceTimersByTime(1100);
    expect(document.activeElement).toBe(nameOf(host, 'euclid'));
    // the Bible's old addresses settle on the timeline too: its traditions now stand on the line
    for (const params of [['nonsense'], ['bible'], ['biblia'], ['biblia', 'works'], ['homer', 'nonsense'], ['homer', 'works', 'iliad']]) {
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
    // the timeline zooms with the name, as on Ecclesia: as large as the name grows and as far as it travels
    expect(flow.style.getPropertyValue('--zoom-s')).toMatch(/^\d+(\.\d+)?$/);
    expect(flow.style.getPropertyValue('--zoom-x')).toMatch(/px$/);
    expect(flow.style.getPropertyValue('--zoom-y')).toMatch(/px$/);
  });

  const motionAllowed = (): void => { vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })); };
  const escape = (): void => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); };
  const settle = async (): Promise<void> => { for (let i = 0; i < 4; i++) await Promise.resolve(); };
  const watch = (): { middle: (stop: string, on: boolean) => void; top: (on: boolean) => void } => {
    const watchers: { margin: string; fire: (target: Element, on: boolean) => void }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: (e: { target: Element; isIntersecting: boolean }[]) => void, o: { rootMargin: string }) {
        watchers.push({ margin: o.rootMargin, fire: (target, on) => cb([{ target, isIntersecting: on }]) });
      }
      observe() {} disconnect() {}
    });
    return {
      middle: (stop, on) => watchers.find((w) => w.margin === '-45% 0px -45% 0px')!.fire(document.querySelector(`.gl-row[data-stop="${stop}"]`)!, on),
      top: (on) => watchers.find((w) => w.margin === '0px 0px -50% 0px')!.fire(document.querySelector('.gl-head')!, on),
    };
  };

  it('zooms back out as Ecclesia does: the page stays while the name, its date and dot and the line fly home, and the row takes the name back as the page goes', () => {
    vi.useFakeTimers();
    motionAllowed();
    const host = mount();
    nameOf(host, 'homer').click();
    vi.advanceTimersByTime(1500);
    escape();
    const row = host.querySelector<HTMLElement>('.gl-row[data-stop="homer"]')!;
    const page = profileOf(host, 'homer');
    const slice = host.querySelector<HTMLElement>('.gl-slice[data-stop="homer"]')!;
    // on the way: the timeline is back underneath, the page is kept (data-returning), its row still gives up its name
    expect(panel(host)).toBe('timeline');
    expect(root(host).hasAttribute('data-returning')).toBe(true);
    expect(row.hasAttribute('data-selected')).toBe(true);
    for (const word of page.querySelectorAll<HTMLElement>('.gl-word')) expect(word.style.transform).toMatch(/^translate\(-?[\d.]+px, -?[\d.]+px\) scale\([\d.]+\)$/);
    expect(slice.querySelector<HTMLElement>('.gl-pin')!.style.transform).toMatch(/^translate\(/);
    expect(slice.querySelector<HTMLElement>('.gl-dock-line')!.style.transform).toMatch(/^translate\(/);
    // one line: the timeline's own line is put away while the page's flies home over it, and is given back as the page goes
    expect(css).toMatch(/\.gl\[data-returning\] \.gl-chronicle-spine[^{]*\{ opacity: 0; \}/);
    expect(document.activeElement).not.toBe(nameOf(host, 'homer'));
    // landed: the row has its name back, the page's pieces are at rest again, and focus returns to the name
    vi.advanceTimersByTime(1020);
    expect(root(host).hasAttribute('data-returning')).toBe(false);
    expect(row.hasAttribute('data-selected')).toBe(false);
    for (const el of [...page.querySelectorAll<HTMLElement>('.gl-word'), slice.querySelector<HTMLElement>('.gl-pin')!, slice.querySelector<HTMLElement>('.gl-dock-line')!]) expect(el.style.transform).toBe('');
    expect(document.activeElement).toBe(nameOf(host, 'homer'));
  });

  it('turns round where it is when the same name is chosen again on the way home, and opens another name only once the first has landed', () => {
    vi.useFakeTimers();
    motionAllowed();
    const host = mount();
    nameOf(host, 'homer').click();
    vi.advanceTimersByTime(1500);
    escape();
    expect(root(host).hasAttribute('data-returning')).toBe(true);
    nameOf(host, 'homer').click();
    expect(root(host).hasAttribute('data-returning')).toBe(false);
    expect(panel(host)).toBe('profile');
    for (const word of profileOf(host, 'homer').querySelectorAll<HTMLElement>('.gl-word')) expect(word.style.transform).toBe('');
    vi.advanceTimersByTime(1500);
    escape();
    nameOf(host, 'euclid').click();
    expect(panel(host)).toBe('timeline');
    expect(root(host).hasAttribute('data-returning')).toBe(true);
    vi.advanceTimersByTime(1020);
    expect(panel(host)).toBe('profile');
    expect(shown(host, '.gl-profile')).toEqual(['euclid']);
  });

  it('keeps the open stop’s picture while the camera moves and after it is home, until the reader scrolls the rows on', () => {
    vi.useFakeTimers();
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    motionAllowed();
    const io = watch();
    const host = mount();
    io.top(false);
    io.middle('augustine', true);
    nameOf(host, 'euclid').click();
    expect(root(host).dataset.active).toBe('euclid');
    vi.advanceTimersByTime(1500);
    escape();
    // the shrinking rows sweep through the middle of the screen: nothing changes
    io.middle('augustine', false);
    io.middle('homer', true);
    expect(root(host).dataset.active).toBe('euclid');
    vi.advanceTimersByTime(1020);
    io.middle('herodotus', true);
    expect(root(host).dataset.active).toBe('euclid');
    // the reader scrolls: the row in the middle brings its picture again
    now += 300;
    io.middle('homer', false);
    expect(root(host).dataset.active).toBe('herodotus');
  });

  it('lays at most two pictures: the new one fades in over the one it covers once loaded; the latest wanted follows when that fade is done, and those passed over are never shown', async () => {
    vi.useFakeTimers();
    const host = mount();
    const arts = [...host.querySelectorAll<HTMLElement>('.gl-art')];
    const layers = (): string[] => arts.flatMap((a, i) => (a.dataset.layer ? [`${PICTURES[i]}:${a.dataset.layer}`] : []));
    const focus = (shelf: string): void => { nameOf(host, shelf).dispatchEvent(new FocusEvent('focusin', { bubbles: true })); };
    expect(layers()).toEqual(['homer:front']);
    focus('herodotus');
    await settle();
    expect(layers()).toEqual(['homer:back', 'herodotus:front']);
    focus('euclid');
    focus('greek-new-testament');
    await settle();
    // which stop is in view is said at once; what shows waits for the fade under way
    expect(root(host).dataset.active).toBe('greek-new-testament');
    expect(layers()).toEqual(['homer:back', 'herodotus:front']);
    vi.advanceTimersByTime(940);
    await settle();
    expect(layers()).toEqual(['herodotus:back', 'greek-new-testament:front']);
    vi.advanceTimersByTime(940);
    expect(layers()).toEqual(['greek-new-testament:front']);
  });
});

describe('the Library stylesheet and script', () => {
  const rules = parseCss(css);
  it('uses no scroll handler or scroll-jacking: the picture comes from an IntersectionObserver, focus and the pointer', () => {
    expect(source).not.toMatch(/addEventListener\('scroll'|onscroll|requestAnimationFrame|scrollIntoView|scroll-?jack/);
    expect(source).toMatch(/new IntersectionObserver/);
    expect(source).not.toMatch(/\.animate\(|transitionend/);
    // the motion is all CSS transitions; two timers only wait for them to end, by their own lengths: a picture's fade and the zoom
    expect([...source.matchAll(/setTimeout\(/g)]).toHaveLength(2);
    expect(source).toMatch(/\}, delayMs \+ ART_FADE_MS \+ 40\);/);
    expect(source).toMatch(/setTimeout\(land, ZOOM_MS \+ 40\)/);
    expect(source).toMatch(/const ZOOM_MS = 980;/);
    expect(css).toMatch(/--camera-zoom: \.98s;/);
    expect(source).toMatch(/const ART_FADE_MS = 900;/);
    expect(css).toMatch(/--art-fade: \.9s;/);
    expect(css).not.toMatch(/scroll-snap|[^r]scroll-behavior/);
    // the swipe only reads where a touch began and ended: it never takes the scroll away from the page
    expect([...source.matchAll(/addEventListener\('touch\w+'[\s\S]*?\}, \{ passive: true \}\)/g)]).toHaveLength(3);
    expect(source).not.toMatch(/touchmove/);
  });
  it('moves with Ecclesia’s camera, in transforms and opacity only, for every reader as Ecclesia does; with reduced motion only the small touches keep still and the picture’s fade is short', () => {
    const motion = rules.filter((r) => 'transition' in r.decls || 'animation' in r.decls);
    expect(motion.length).toBeGreaterThan(10);
    for (const r of motion) {
      // the camera moves by transform, the pictures and pages fade; the small touches change colour, background or glow, never the layout
      expect(r.decls.transition ?? '', r.selector).toMatch(/^(opacity|color|background|transform) /);
      expect(r.decls.animation).toBeUndefined();
    }
    // the owner, 2026-12-09: "I want the Ecclesia transitions as the timeline zooms in and slides". Ecclesia moves its camera whatever the
    // reader's motion setting: so the zoom, the flight home and the slide stand outside any media query
    for (const selector of ['.gl-flow', '.gl-track', '.gl-pin', '.gl-art[data-layer="front"]']) {
      expect(rules.some((r) => r.selector === selector && !r.media.length && 'transition' in r.decls), selector).toBe(true);
    }
    // the small touches wait for no-preference; with reduced motion, Ecclesia's own: a short picture fade, the hover arrows still
    const touches = motion.filter((r) => r.media.join(' ').includes('no-preference')).map((r) => r.selector);
    expect(touches).toEqual(expect.arrayContaining(['.gl-entry-arrow', '.gl-link svg', '.gl-chevron', '.gl-menu']));
    const reduced = rules.filter((r) => r.media.join(' ').includes('prefers-reduced-motion: reduce'));
    expect(reduced.map((r) => r.selector)).toEqual(['.gl-art[data-layer="front"]', '.gl-entry-arrow', '.gl-link svg']);
    expect(reduced[0]!.decls['transition-duration']).toBe('.18s, var(--camera-slide)');
    expect(css).not.toMatch(/transition:[^;]*(all|top|left|height|width|margin)/);
    // Ecclesia's own camera: --camera-zoom-time .98s, --camera-slide-time .88s, --camera-ease cubic-bezier(.4, 0, .2, 1), --art-pan clamp(56px, 17vw, 230px)
    expect(css).toMatch(/--camera-ease: cubic-bezier\(\.4, 0, \.2, 1\);/);
    expect(css).toMatch(/--camera-zoom: \.98s;/);
    expect(css).toMatch(/--camera-slide: \.88s;/);
    expect(css).toMatch(/--art-pan: clamp\(56px, 17vw, 230px\);/);
    const of = (selector: string, prop: string): string[] => rules.filter((r) => r.selector === selector && !r.media.join(' ').includes('reduce)')).map((r) => r.decls[prop]!).filter(Boolean);
    // the picture in front fades in over the one behind it; the one behind has no fade of its own (it goes once covered)
    expect(of('.gl-art[data-layer="front"]', 'transition')).toEqual(['opacity var(--art-fade) ease-in-out, transform var(--camera-slide) var(--camera-ease)']);
    expect(of('.gl-art', 'transition')).toEqual(['transform var(--camera-slide) var(--camera-ease)']);
    expect(of('.gl-track', 'transition')).toEqual(['transform var(--camera-slide) var(--camera-ease)']);
    expect(of('.gl[data-panel="shelf"] .gl-track', 'transform')).toEqual(['translateX(-50%)']);
    expect(of('.gl-flow', 'transition')).toEqual(['transform var(--camera-zoom) var(--camera-ease), opacity .45s ease .5s']);
    // the timeline zooms as far and as large as the chosen name goes (Ecclesia's --zoom-pan-x/-y and --zoom-scale; 2.45 before any name is chosen)
    expect(of('.gl[data-panel]:not([data-panel="timeline"]) .gl-flow', 'transform')).toEqual(['translate(var(--zoom-x, 0px), var(--zoom-y, 0px)) scale(var(--zoom-s, 2.45))']);
    expect(css).toMatch(/\.gl\[data-panel="shelf"\] \.gl-art \{ transform: translateX\(calc\(-1 \* var\(--art-pan\)\)\)/);
  });
  it('draws the timeline with Ecclesia’s measures on a phone: the line in the middle, the date 125px wide, rows 155px apart, the docked line at 118px', () => {
    const phone = rules.filter((r) => r.media.join(' ').includes('max-width: 35rem'));
    expect(phone.find((r) => r.selector === '.gl')?.decls['--dock-x']).toBe('118px');
    expect(phone.find((r) => r.selector === '.gl-chronicle')?.decls['--date-w']).toBe('125px');
    expect(rules.find((r) => r.selector === '.gl-chronicle' && r.media.length === 0)?.decls['--rail-offset']).toBe('50%');
    expect(rules.find((r) => r.selector === '.gl-chronicle' && r.media.join(' ').includes('max-width: 45rem'))?.decls['--row-h']).toBe('155px');
    // Ecclesia's faces, after 'Library Greek' (EB Garamond's Greek cuts, Greek ranges only: the Latin is still Ecclesia's)
    expect(css).toMatch(/--gl-display: 'Library Greek', 'Cormorant Garamond'/);
    expect(css).toMatch(/--gl-book: 'Library Greek', 'Source Serif 4'/);
    const app = fs.readFileSync(path.join(process.cwd(), 'packages/goreview/app/styles.css'), 'utf8');
    const faces = [...app.matchAll(/@font-face \{ font-family: 'Library Greek'; [^}]*unicode-range: ([^;]+);/g)].map((m) => m[1]);
    expect(faces).toEqual(['U+0370-03FF', 'U+0370-03FF', 'U+0370-03FF', 'U+1F00-1FFF', 'U+1F00-1FFF', 'U+1F00-1FFF']);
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
