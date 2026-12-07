/** A recoverable failure before the Biblia router has initialized. */
export function referenceStartupError(doc: Document, win: Window, error: unknown, retry: () => void): HTMLElement {
  const page = doc.createElement('div');
  page.className = 'screen';
  const notice = doc.createElement('div');
  notice.className = 'notice err';
  notice.setAttribute('role', 'alert');
  notice.textContent = `Biblia could not start (${error instanceof Error ? error.message : String(error)}). Check your connection and retry.`;
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'btn';
  button.textContent = 'Retry';
  button.addEventListener('click', retry);
  page.append(notice, button);

  const cap = (win as Window & { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
  const native = cap?.isNativePlatform?.() === true || (cap?.getPlatform?.() !== undefined && cap.getPlatform() !== 'web');
  const standalone = doc.querySelector('meta[name="biblia-edition"]')?.getAttribute('content') === 'standalone';
  if (native && !standalone) {
    const back = doc.createElement('a');
    back.className = 'btn';
    back.href = '../index.html#/review';
    back.textContent = 'Back to GoReview';
    page.append(back);
  }
  return page;
}
