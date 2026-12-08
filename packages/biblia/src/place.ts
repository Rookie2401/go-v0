/**
 * Where the reader was in each book (the sibling app Vetus keeps the same): one row per book, `{ch, v, at}`, so every book keeps its own place and
 * the library can offer "Continue reading" for the newest of them and a "Resume" row inside each book. Pure and unit-agnostic: `v` is a verse number
 * here and a line label (Homer) or a section (Herodotus) in the readers that reuse this app.
 *
 * Storage (every name through the app's key(), so each edition's namespace keeps its own history):
 *   place:<bookId>  {"ch":3,"v":"15","at":1765000000000}   new, one per book
 *   last            <bookId>/<ch>                           the old single place; save() still writes it, so a rollback finds the place
 * Progress from before is read, never migrated: get() falls back to `last`, then to a per-book `last:<bookId>` (the Homer build); such a place has at 0.
 */

/** A saved place: the chapter of one book and, when known, the stable reference inside it (a verse number here; a Homeric line label or a Herodotus section elsewhere). */
export interface Place { id: string; ch: number; v?: string; at: number }
export interface PlaceStore {
  get(bookId: string): Place | undefined;      // this book's own place
  latest(): Place | undefined;                 // the most recently saved place of any book
  save(bookId: string, ch: number, v?: string): void;
}

const MAX_UNIT = 16;

export function createPlaceStore(opts: {
  storage?: Storage;                 // absent or throwing storage: everything degrades to "no place", never throws
  key: (name: string) => string;     // the app's existing key() (edition prefix + name)
  books: () => readonly string[];    // every book id of the canon (to enumerate rows without Storage.key())
  valid: (bookId: string, ch: number) => boolean;
  now: () => number;
}): PlaceStore {
  const { storage, key, valid } = opts;
  const read = (name: string): string | null => { try { return storage?.getItem(key(name)) ?? null; } catch { return null; } };
  const row = (id: string): Place | undefined => {
    const raw = read(`place:${id}`);
    if (!raw) return undefined;
    try {
      const o: unknown = JSON.parse(raw);
      if (typeof o !== 'object' || o === null) return undefined;
      const { ch, v, at } = o as { ch?: unknown; v?: unknown; at?: unknown };
      if (typeof ch !== 'number' || !valid(id, ch) || typeof at !== 'number' || !Number.isFinite(at)) return undefined;
      if (v !== undefined && (typeof v !== 'string' || v === '' || v.length > MAX_UNIT)) return undefined;
      return v === undefined ? { id, ch, at } : { id, ch, v, at };
    } catch { return undefined; }
  };
  const legacyLast = (): Place | undefined => {
    const m = /^([^/]+)\/(\d+)$/.exec(read('last') ?? '');
    return m && valid(m[1], Number(m[2])) ? { id: m[1], ch: Number(m[2]), at: 0 } : undefined;
  };
  return {
    get(bookId) {
      const r = row(bookId);
      if (r) return r;
      const l = legacyLast();
      if (l && l.id === bookId) return l;
      const raw = read(`last:${bookId}`);
      const ch = raw !== null && /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
      return valid(bookId, ch) ? { id: bookId, ch, at: 0 } : undefined;
    },
    latest() {
      let best: Place | undefined;
      for (const id of opts.books()) { const r = row(id); if (r && (!best || r.at > best.at)) best = r; }
      return best ?? legacyLast();
    },
    save(bookId, ch, v) {
      if (!valid(bookId, ch)) return;
      const unit = v !== undefined && v !== '' && v.length <= MAX_UNIT ? v : undefined;
      try {
        // progress from before survives the first new save in another book: its single `last` becomes that book's own row (at 0, no unit)
        const old = legacyLast();
        if (old && old.id !== bookId && !row(old.id) && storage) storage.setItem(key(`place:${old.id}`), JSON.stringify({ ch: old.ch, at: 0 }));
        storage?.setItem(key(`place:${bookId}`), JSON.stringify(unit === undefined ? { ch, at: opts.now() } : { ch, v: unit, at: opts.now() }));
        storage?.setItem(key('last'), `${bookId}/${ch}`);
      } catch { /* storage blocked */ }
    },
  };
}

/** Watches the units of a rendered chapter and reports the one in the reading band, as Vetus does (the top 10–30 % of the window). Returns a stop function; a window without IntersectionObserver gets a no-op. `skipInitial` drops the observer's first report (used when the page was opened AT a saved unit, so arriving does not move the place backwards). */
export function watchPlace(win: Window, units: Iterable<Element>, attr: string, onUnit: (v: string) => void, opts?: { skipInitial?: boolean }): () => void {
  const IO = (win as any).IntersectionObserver as (new (cb: (entries: IntersectionObserverEntry[]) => void, init?: IntersectionObserverInit) => IntersectionObserver) | undefined;
  if (typeof IO !== 'function') return () => {};
  let skip = opts?.skipInitial === true;
  let io: IntersectionObserver;
  try {
    io = new IO((entries) => {
      if (skip) { skip = false; return; }
      let hit: Element | undefined;
      for (const e of entries) if (e.isIntersecting) hit = e.target;
      const v = hit?.getAttribute(attr);
      if (v) onUnit(v);
    }, { rootMargin: '-10% 0px -70% 0px' });
    for (const u of units) io.observe(u);
  } catch { return () => {}; }
  return () => { try { io.disconnect(); } catch { /* already gone */ } };
}
