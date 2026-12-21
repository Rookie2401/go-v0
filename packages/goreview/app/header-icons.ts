/** The five approved, matching GoReview header symbols. SVG paths use a shared 32px drawing grid. */
export type HeaderIcon = 'home' | 'library' | 'language' | 'user' | 'settings';

const paths: Record<HeaderIcon, readonly string[]> = {
  home: ['M4 14.5 16 5l12 9.5M6.5 12.7V27h19V12.7M12.5 27v-8h7v8'],
  library: ['M3.5 3.5h5v24h-5zM10 3.5h5v24h-5zM16.5 3.5h5v24h-5zM21.2 4l4.5-1 5.3 23.4-4.5 1zM3.5 7.5h5M10 7.5h5M16.5 7.5h5M3.5 23.5h5M10 23.5h5M16.5 23.5h5M22.1 8l4.5-1M25.6 23.5l4.5-1'],
  language: ['M4 16h24M16 4c-5.2 5.7-5.2 18.3 0 24M16 4c5.2 5.7 5.2 18.3 0 24M6.7 9.6h18.6M6.7 22.4h18.6'],
  user: ['M5.5 27c0-5.8 4.2-9 10.5-9s10.5 3.2 10.5 9z'],
  settings: ['M13 4h6l.8 3.3a10 10 0 0 1 2.9 1.7l3.3-1.1 3 5.2-2.5 2.2v1.4l2.5 2.2-3 5.2-3.3-1.1a10 10 0 0 1-2.9 1.7L19 28h-6l-.8-3.3a10 10 0 0 1-2.9-1.7L6 24.1l-3-5.2 2.5-2.2v-1.4L3 13.1l3-5.2L9.3 9a10 10 0 0 1 2.9-1.7z'],
};
const circles: Partial<Record<HeaderIcon, readonly [number, number, number][]>> = {
  language: [[16, 16, 12]],
  user: [[16, 10, 4.5]],
  settings: [[16, 16, 4]],
};

export function headerIcon(doc: Document, kind: HeaderIcon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 32 32', width: '26', height: '26', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.65', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(key, value);
  const artwork = doc.createElementNS(ns, 'g');
  artwork.setAttribute('transform', 'translate(5.28 0) scale(0.67 1)');
  svg.append(artwork);
  for (const [cx, cy, r] of circles[kind] ?? []) {
    const circle = doc.createElementNS(ns, 'circle');
    for (const [key, value] of Object.entries({ cx, cy, r })) circle.setAttribute(key, String(value));
    artwork.append(circle);
  }
  for (const d of paths[kind]) {
    const path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    artwork.append(path);
  }
  return svg;
}
