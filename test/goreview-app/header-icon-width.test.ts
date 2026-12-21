// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { headerIcon, type HeaderIcon } from '../../packages/goreview/app/header-icons';

describe('the five header symbols', () => {
  it('narrows only their artwork while keeping the original SVG box and vertical scale', () => {
    const kinds: HeaderIcon[] = ['home', 'library', 'language', 'user', 'settings'];
    for (const kind of kinds) {
      const svg = headerIcon(document, kind);
      const artwork = svg.querySelector('g');
      expect(svg.getAttribute('viewBox')).toBe('0 0 32 32');
      expect(svg.getAttribute('width')).toBe('26');
      expect(svg.getAttribute('height')).toBe('26');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(artwork?.getAttribute('transform')).toBe('translate(5.28 0) scale(0.67 1)');
      expect(artwork?.querySelector('path')).toBeTruthy();
      expect(svg.children).toHaveLength(1);
    }
  });
});

