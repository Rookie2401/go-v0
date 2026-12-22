// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { headerIcon, type HeaderIcon } from '../../packages/goreview/app/header-icons';

describe('the five header symbols', () => {
  it('keeps each drawing at its original width and height inside the 26px SVG box', () => {
    const kinds: HeaderIcon[] = ['home', 'library', 'language', 'user', 'settings'];
    for (const kind of kinds) {
      const svg = headerIcon(document, kind);
      expect(svg.getAttribute('viewBox')).toBe('0 0 32 32');
      expect(svg.getAttribute('width')).toBe('26');
      expect(svg.getAttribute('height')).toBe('26');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.querySelector('g, [transform]')).toBeNull();
      expect(svg.querySelector(':scope > path')).toBeTruthy();
    }
  });
});
