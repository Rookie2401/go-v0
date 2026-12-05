/** The next frame of the page, where the page has frames; a short wait where it has none (a page that is not being drawn). */
export const nextFrame = (win: Window, fn: (now: number) => void): number =>
  (typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(fn) : win.setTimeout(() => fn(win.performance.now()), 16));

export const dropFrame = (win: Window, id: number): void => {
  if (typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id);
  else win.clearTimeout(id);
};
