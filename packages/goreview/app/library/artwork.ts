/**
 * The Great Library: the picture behind the page. Ported from Ecclesia's TimelineArtwork (components/library.tsx).
 *
 * The rule is Ecclesia's: a new picture comes to the front only once it has arrived, and the one before it stays until then and fades
 * beneath it. Nothing is shown half loaded, nothing flashes, and a picture that cannot be fetched (offline, a broken file) changes
 * nothing: the last picture stays. A picture the reader is about to reach is fetched ahead, so it is ready on arrival.
 */
import type { LibraryImage } from './model';

export interface Artwork {
  readonly el: HTMLElement;
  /** Ask for a picture of the catalogue by its id. An id without a picture leaves the present one in place. */
  show(id: string | undefined): void;
  /** Fetch pictures ahead of need. */
  preload(ids: readonly string[]): void;
  /** How many screens the camera has moved to the right (the works, one work): the picture follows a little. */
  pan(screens: 0 | 1 | 2): void;
  /** The picture in front now, if any has arrived. */
  shown(): string | undefined;
  destroy(): void;
}

/** How long the picture before stays beneath the new one: a little longer than the fade (library.css, .gl-backdrop). */
const LINGER_MS = 780;

interface Layer { id: string; el: HTMLElement }

export function createArtwork(
  doc: Document,
  win: Window,
  images: Readonly<Record<string, LibraryImage>>,
  urlOf: (file: string) => string | undefined,
  defaultId: string,
  onShown: (id: string) => void,
): Artwork {
  const el = doc.createElement('div');
  el.className = 'gl-artwork';
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('data-panned', '0');

  let front: Layer | undefined;
  let pending: Layer | undefined;
  let wanted: string | undefined;
  let dead = false;
  const timers = new Set<number>();
  const fetched = new Set<string>();

  function show(id: string | undefined): void {
    if (dead || !id || wanted === id) return;
    const image = images[id];
    const url = image ? urlOf(image.src) : undefined;
    if (!image || !url) return;
    wanted = id;
    if (pending) { pending.el.remove(); pending = undefined; }
    if (front?.id === id) return;

    const layer: Layer = { id, el: doc.createElement('div') };
    layer.el.className = 'gl-backdrop';
    layer.el.setAttribute('data-visible', 'false');
    layer.el.setAttribute('data-default', String(id === defaultId));
    const img = doc.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.style.setProperty('--art-ratio', String(image.width / image.height));
    img.style.setProperty('--art-x', `${image.focus.x * -100}%`);
    img.style.setProperty('--art-y', `${image.focus.y * -100}%`);
    pending = layer;
    img.addEventListener('load', () => {
      if (dead || pending !== layer) return;
      pending = undefined;
      if (img.naturalWidth && img.naturalHeight) img.style.setProperty('--art-ratio', String(img.naturalWidth / img.naturalHeight));
      const back = front;
      front = layer;
      fetched.add(id);
      // the layer must have been drawn clear once, or it would appear at once instead of fading in
      void layer.el.offsetWidth;
      layer.el.setAttribute('data-visible', 'true');
      if (back) {
        back.el.setAttribute('data-visible', 'false');
        const timer = win.setTimeout(() => { timers.delete(timer); back.el.remove(); }, LINGER_MS);
        timers.add(timer);
      }
      onShown(id);
    });
    img.addEventListener('error', () => {
      if (pending !== layer) return;
      pending = undefined;
      layer.el.remove();
      wanted = front?.id;
    });
    img.src = url;
    layer.el.append(img);
    el.append(layer.el);
  }

  function preload(ids: readonly string[]): void {
    if (dead) return;
    for (const id of ids) {
      const image = images[id];
      const url = image ? urlOf(image.src) : undefined;
      if (!url || fetched.has(id)) continue;
      fetched.add(id);
      const img = doc.createElement('img');
      img.decoding = 'async';
      img.addEventListener('error', () => { fetched.delete(id); });
      img.src = url;
    }
  }

  return {
    el,
    show,
    preload,
    pan(screens) { el.setAttribute('data-panned', String(screens)); },
    shown: () => front?.id,
    destroy() {
      dead = true;
      for (const t of timers) win.clearTimeout(t);
      timers.clear();
      pending = undefined;
    },
  };
}
