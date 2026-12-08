// @vitest-environment jsdom
/**
 * Where the reader was in each book (packages/biblia/src/place.ts, and its use in app.ts): one row per book, the newest one continued from the library,
 * a Resume row inside each book, the verse opened in the middle of the window; progress from before (the single `last`, Homer's `last:<book>`) still honoured.
 */
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBibliaApp, type BibliaApp } from '../../packages/biblia/src/app';
import type { DataSource } from '../../packages/biblia/src/data';
import type { Recorder } from '../../packages/biblia/src/repo';
import { createPlaceStore, watchPlace } from '../../packages/biblia/src/place';
import { setBody, stubLayout } from '../extension/dom';

function memoryStorage(initial: Record<string, string> = {}): Storage & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}
const BOOKS = ['Gen', 'Exod', 'John'];
const valid = (id: string, ch: number): boolean => BOOKS.includes(id) && Number.isInteger(ch) && ch >= 1 && ch <= 50;
let clock = 1_765_000_000_000;
const store = (storage: Storage | undefined, prefix = 'biblia:') => createPlaceStore({ storage, key: (n) => `${prefix}${n}`, books: () => BOOKS, valid, now: () => (clock += 1000) });

describe('the place store', () => {
  it('saves a place and reads it back; each book keeps its own; latest follows the newest save', () => {
    const s = store(memoryStorage());
    expect(s.latest()).toBeUndefined();
    s.save('Gen', 3, '15');
    s.save('John', 1);
    expect(s.get('Gen')).toMatchObject({ id: 'Gen', ch: 3, v: '15' });
    expect(s.get('John')).toMatchObject({ id: 'John', ch: 1 });
    expect(s.get('John')?.v).toBeUndefined();
    expect(s.get('Exod')).toBeUndefined();
    expect(s.latest()).toMatchObject({ id: 'John', ch: 1 });
    s.save('Gen', 4, '2');
    expect(s.latest()).toMatchObject({ id: 'Gen', ch: 4, v: '2' });
    expect(s.get('John')?.ch).toBe(1);
  });

  it('keeps writing the old `last` key beside the row', () => {
    const storage = memoryStorage();
    store(storage).save('Gen', 3, '15');
    expect(storage.getItem('biblia:last')).toBe('Gen/3');
    expect(JSON.parse(storage.getItem('biblia:place:Gen')!)).toMatchObject({ ch: 3, v: '15' });
  });

  it('honours a legacy `last` without writing anything until the next save', () => {
    const storage = memoryStorage({ 'biblia:last': 'Exod/7' });
    const s = store(storage);
    expect(s.get('Exod')).toEqual({ id: 'Exod', ch: 7, at: 0 });
    expect(s.get('Gen')).toBeUndefined();
    expect(s.latest()).toEqual({ id: 'Exod', ch: 7, at: 0 });
    expect([...storage.data.keys()]).toEqual(['biblia:last']);
    s.save('Gen', 2);
    expect(s.latest()).toMatchObject({ id: 'Gen', ch: 2 });
  });

  it('keeps a legacy last as its own book place when another book is saved first', () => {
    const storage = memoryStorage({ 'biblia:last': 'Gen/3' });
    const s = store(storage);
    s.save('Exod', 2, '5');
    expect(s.get('Gen')).toEqual({ id: 'Gen', ch: 3, at: 0 });
    expect(s.get('Exod')).toMatchObject({ ch: 2, v: '5' });
    expect(s.latest()).toMatchObject({ id: 'Exod', ch: 2, v: '5' });
    expect(storage.getItem('biblia:last')).toBe('Exod/2');
  });

  it('honours a legacy per-book `last:<book>` chapter number', () => {
    const s = store(memoryStorage({ 'biblia:last:Gen': '12', 'biblia:last:John': 'x' }));
    expect(s.get('Gen')).toEqual({ id: 'Gen', ch: 12, at: 0 });
    expect(s.get('John')).toBeUndefined();
  });

  it('keeps two editions over one Storage apart', () => {
    const storage = memoryStorage();
    const a = store(storage, 'biblia:');
    const b = store(storage, 'biblia-hi:');
    a.save('Gen', 3, '15');
    expect(b.get('Gen')).toBeUndefined();
    expect(b.latest()).toBeUndefined();
    b.save('Gen', 9, '1');
    expect(a.get('Gen')).toMatchObject({ ch: 3, v: '15' });
    expect(b.get('Gen')).toMatchObject({ ch: 9, v: '1' });
  });

  it('rejects malformed rows, invalid chapters and over-long verses; a storage that throws is no place', () => {
    const bad = memoryStorage({ 'biblia:place:Gen': '{nope', 'biblia:place:Exod': '{"ch":99,"at":5}', 'biblia:place:John': `{"ch":2,"v":"${'9'.repeat(17)}","at":5}` });
    const s = store(bad);
    expect(s.get('Gen')).toBeUndefined();
    expect(s.get('Exod')).toBeUndefined();
    expect(s.get('John')).toBeUndefined();
    expect(s.latest()).toBeUndefined();
    const boom = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } as unknown as Storage;
    const t = store(boom);
    expect(() => t.save('Gen', 1, '1')).not.toThrow();
    expect(t.get('Gen')).toBeUndefined();
    expect(t.latest()).toBeUndefined();
    const none = store(undefined);
    none.save('Gen', 1);
    expect(none.latest()).toBeUndefined();
  });
});

describe('watchPlace', () => {
  type Cb = (entries: Array<{ isIntersecting: boolean; target: Element }>) => void;
  function fakeWin() {
    const made: Array<{ cb: Cb; init: IntersectionObserverInit | undefined; observed: Element[]; disconnected: boolean }> = [];
    const win = {
      IntersectionObserver: class {
        rec: (typeof made)[number];
        constructor(cb: Cb, init?: IntersectionObserverInit) { this.rec = { cb, init, observed: [], disconnected: false }; made.push(this.rec); }
        observe(el: Element) { this.rec.observed.push(el); }
        disconnect() { this.rec.disconnected = true; }
      },
    } as unknown as Window;
    return { win, made };
  }
  const units = () => ['1', '2', '3'].map((n) => { const el = document.createElement('span'); el.setAttribute('data-v', n); return el; });

  it('reports the last intersecting unit of each batch, in the reading band', () => {
    const { win, made } = fakeWin();
    const us = units(); const got: string[] = [];
    watchPlace(win, us, 'data-v', (v) => got.push(v));
    expect(made[0].init?.rootMargin).toBe('-10% 0px -70% 0px');
    expect(made[0].observed).toEqual(us);
    made[0].cb([{ isIntersecting: true, target: us[0] }, { isIntersecting: false, target: us[1] }, { isIntersecting: true, target: us[2] }]);
    made[0].cb([{ isIntersecting: false, target: us[2] }]);
    expect(got).toEqual(['3']);
  });

  it('skipInitial drops the first batch only', () => {
    const { win, made } = fakeWin();
    const us = units(); const got: string[] = [];
    watchPlace(win, us, 'data-v', (v) => got.push(v), { skipInitial: true });
    made[0].cb([{ isIntersecting: true, target: us[0] }]);
    made[0].cb([{ isIntersecting: true, target: us[1] }]);
    expect(got).toEqual(['2']);
  });

  it('stop() disconnects; a window without IntersectionObserver gets a no-op', () => {
    const { win, made } = fakeWin();
    const stop = watchPlace(win, units(), 'data-v', () => undefined);
    stop();
    expect(made[0].disconnected).toBe(true);
    expect(() => watchPlace({} as Window, units(), 'data-v', () => undefined)()).not.toThrow();
  });
});

const DATA = 'packages/biblia/public/data';
const localSource: DataSource = {
  async fetchJson(path) {
    const file = path.startsWith('lexicon/') ? `public/${path}` : `${DATA}/${path.replace(/^data\//, '')}`;
    if (!fs.existsSync(file)) throw new Error(`no such file ${file}`);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  },
  async fetchBytes(path) {
    const file = `public/${path}`;
    if (!fs.existsSync(file)) throw new Error(`no such file ${file}`);
    return new Uint8Array(fs.readFileSync(file));
  },
};
const recorder: Recorder = { mode: 'extension', identity: async () => undefined, record: async () => ({ ok: true }) };

describe.skipIf(!fs.existsSync(`${DATA}/canon.json`))('Biblia remembers a place in every book', () => {
  let restore: () => void;
  let app: BibliaApp | undefined;
  beforeEach(() => { restore = stubLayout(); setBody('<div id="app"></div>'); window.location.hash = ''; window.scrollTo = (() => undefined) as typeof window.scrollTo; });
  afterEach(() => { app?.destroy(); app = undefined; restore(); });
  const open = async (storage: Storage): Promise<BibliaApp> => { app = await createBibliaApp({ win: window, doc: document, source: localSource, recorder, storage, now: () => new Date(clock += 1000) }); return app; };
  const q = <T extends Element>(sel: string): T | null => document.querySelector(sel) as T | null;
  const bookGroup = (id: string): HTMLElement => q<HTMLElement>(`.lib__group[data-id="${id}"]`)!;

  it('opens at a verse, then offers it from the home page and inside its book; a second book leaves the first one’s place alone', async () => {
    const a = await open(memoryStorage());
    await a.go('#/read/Gen/3?v=15');
    expect(q('.verse[data-v="15"]')?.classList.contains('is-place-target')).toBe(true);
    await a.go('#/');
    expect(q('.home__continue')?.getAttribute('href')).toBe('#/read/Gen/3?v=15');
    expect(q('.home__continue-ref')?.textContent).toBe('Genesis 3:15');
    const resume = bookGroup('Gen').querySelector('.entry--resume');
    expect(resume?.getAttribute('href')).toBe('#/read/Gen/3?v=15');
    expect(resume?.querySelector('.entry__num')?.textContent).toBe('Resume');
    expect(resume?.querySelector('.entry__preview')?.textContent).toBe('Genesis 3:15');
    expect(bookGroup('Gen').querySelector('.lib__meta')?.textContent).toBe('at 3');
    expect(bookGroup('Gen').querySelector('.entrylist')?.firstElementChild).toBe(resume);
    expect(bookGroup('Gen').querySelectorAll('.entry--at')).toHaveLength(1);
    expect(bookGroup('Exod').querySelector('.entry--resume')).toBeNull();
    await a.go('#/read/John/3?v=16');
    await a.go('#/');
    expect(q('.home__continue')?.getAttribute('href')).toBe('#/read/John/3?v=16');
    expect(bookGroup('Gen').querySelector('.entry--resume')?.getAttribute('href')).toBe('#/read/Gen/3?v=15');
    expect(bookGroup('John').querySelector('.entry--resume')?.getAttribute('href')).toBe('#/read/John/3?v=16');
  });

  it('a legacy `last` is still resumed in its book after another book is opened', async () => {
    const a = await open(memoryStorage({ 'biblia:last': 'Gen/3' }));
    await a.go('#/read/John/3?v=16');
    await a.go('#/');
    expect(q('.home__continue')?.getAttribute('href')).toBe('#/read/John/3?v=16');
    expect(bookGroup('Gen').querySelector('.entry--resume')?.getAttribute('href')).toBe('#/read/Gen/3');
  });

  it('a reload at a chapter’s address goes back to the verse left there; the same chapter opened inside the app starts at its top', async () => {
    const storage = memoryStorage({ 'biblia:place:Gen': JSON.stringify({ ch: 3, v: '15', at: 5 }), 'biblia:last': 'Gen/3' });
    window.location.hash = '#/read/Gen/3';
    const a = await open(storage);
    expect(q('.is-place-target')?.getAttribute('data-v')).toBe('15');
    expect(JSON.parse(storage.data.get('biblia:place:Gen')!).v).toBe('15');
    await a.go('#/read/Gen/4');
    await a.go('#/read/Gen/3');
    expect(q('.is-place-target')).toBeNull();
  });

  it('a reload in another chapter than the saved one starts at the top', async () => {
    const storage = memoryStorage({ 'biblia:place:Gen': JSON.stringify({ ch: 3, v: '15', at: 5 }) });
    window.location.hash = '#/read/Gen/4';
    await open(storage);
    expect(q('.is-place-target')).toBeNull();
  });

  it('ignores a verse the chapter does not have, and opening a chapter plainly records the chapter alone', async () => {
    const a = await open(memoryStorage());
    await a.go('#/read/Gen/3?v=999');
    expect(q('.is-place-target')).toBeNull();
    await a.go('#/');
    expect(q('.home__continue')?.getAttribute('href')).toBe('#/read/Gen/3');
  });

  it('a storage that holds only the old `last` still continues at that chapter, without a verse', async () => {
    const storage = memoryStorage({ 'biblia:last': 'John/3' });
    await open(storage);
    expect(q('.home__continue')?.getAttribute('href')).toBe('#/read/John/3');
    expect(q('.home__continue-ref')?.textContent).toBe('John 3');
    expect(bookGroup('John').querySelector('.entry--resume')?.getAttribute('href')).toBe('#/read/John/3');
    expect([...storage.data.keys()]).toEqual(['biblia:last', 'biblia:home-open'].filter((k) => storage.data.has(k)));
  });
});
