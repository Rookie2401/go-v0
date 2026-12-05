/**
 * The Great Library: its few line symbols, drawn here (no icon package). One weight throughout, the colour of the text they stand in.
 * A symbol never carries meaning alone: each stands beside words, and is hidden from assistive technology.
 */
const NS = 'http://www.w3.org/2000/svg';

export type Glyph = 'search' | 'close' | 'chevron' | 'check' | 'forward' | 'back' | 'temple' | 'scroll' | 'books' | 'book' | 'out';

type Shape = [tag: 'path' | 'circle' | 'rect', attrs: Record<string, string>];

const SHAPES: Record<Glyph, Shape[]> = {
  search: [['circle', { cx: '10.5', cy: '10.5', r: '6.5' }], ['path', { d: 'M15.5 15.5 21 21' }]],
  close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
  chevron: [['path', { d: 'M6 9l6 6 6-6' }]],
  check: [['path', { d: 'M5 12.5l4.5 4.5L19 7' }]],
  forward: [['path', { d: 'M4 12h16M14 6l6 6-6 6' }]],
  back: [['path', { d: 'M20 12H4M10 6l-6 6 6 6' }]],
  // a council or event: a small temple front
  temple: [['path', { d: 'M3 9.5 12 4l9 5.5M4 20h16M6.5 10v7M10.2 10v7M13.8 10v7M17.5 10v7M5 17.5h14' }]],
  // a work standing on its own: a written scroll
  scroll: [['path', { d: 'M8 4h10a2 2 0 0 1 2 2v11a3 3 0 0 1-3 3H7a2 2 0 0 1-2-2V7M8 4a2 2 0 0 0-2 2v1M8 4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2M13 9h4M13 13h4' }]],
  // a tradition or collection: books standing in a row
  books: [['rect', { x: '4', y: '5', width: '4', height: '15', rx: '.6' }], ['rect', { x: '10', y: '7.5', width: '4', height: '12.5', rx: '.6' }], ['path', { d: 'M16.2 8.4l3.4-.9 2.9 11.6-3.4.9z' }]],
  book: [['path', { d: 'M12 6.5C9.5 5 6.5 4.8 3.5 5.6v12.6c3-.8 6-.6 8.5.9 2.500-1.5 5.500-1.700 8.500-.900V5.600c-3-.800-6-.600-8.500.900zM12 6.500v12.600' }]],
  out: [['path', { d: 'M14 5h5v5M19 5l-8 8M11 7H6.500A1.500 1.500 0 0 0 5 8.500v9A1.500 1.500 0 0 0 6.500 19h9a1.500 1.500 0 0 0 1.500-1.500V13' }]],
};

export function glyph(doc: Document, name: Glyph, size = 16, cls?: string): SVGElement {
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.45');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (cls) svg.setAttribute('class', cls);
  for (const [tag, attrs] of SHAPES[name]) {
    const shape = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
    svg.append(shape);
  }
  return svg;
}
