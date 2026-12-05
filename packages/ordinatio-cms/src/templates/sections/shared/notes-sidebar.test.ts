// ===========================================
// SHARED NOTES SIDEBAR — unit tests
// ===========================================

import { describe, it, expect } from 'vitest';
import { deriveTagCounts, renderNotesChips, renderNotesSearch, renderFavoritesBox } from './notes-sidebar';

describe('deriveTagCounts', () => {
  it('counts each unique tag across posts, trimmed, ignoring empty/blank tags', () => {
    const counts = deriveTagCounts([
      { tags: ['History', ' Fabrics '] },
      { tags: ['History', ''] },
      { tags: undefined },
    ]);
    expect(counts.get('History')).toBe(2);
    expect(counts.get('Fabrics')).toBe(1);
    expect(counts.size).toBe(2);
  });

  it('returns an empty map when no post has any tag', () => {
    expect(deriveTagCounts([{ tags: [] }, {}]).size).toBe(0);
  });
});

describe('renderNotesChips', () => {
  const counts = new Map([['History', 3], ['Fabrics', 2]]);

  it('filter mode renders <button data-tag> elements, "All" active by default', () => {
    const html = renderNotesChips(counts, 5, 'filter');
    expect(html).toContain('<button type="button" class="ocms-notes-chip is-active" data-tag=""><span>All</span> <span class="ocms-notes-chip__count">5</span></button>');
    expect(html).toContain('<button type="button" class="ocms-notes-chip" data-tag="History"><span>History</span> <span class="ocms-notes-chip__count">3</span></button>');
    expect(html).not.toContain('<a ');
  });

  it('link mode renders real <a href="/notes?tag=..."> links, escaped and URI-encoded', () => {
    const withSpace = new Map([['Custom Orders', 1]]);
    const html = renderNotesChips(withSpace, 1, 'link');
    expect(html).toContain('<a class="ocms-notes-chip" href="/notes"><span>All</span>');
    expect(html).toContain('href="/notes?tag=Custom%20Orders"');
    expect(html).not.toContain('<button');
  });

  it('renders nothing when there are no tags at all', () => {
    expect(renderNotesChips(new Map(), 0, 'filter')).toBe('');
    expect(renderNotesChips(new Map(), 0, 'link')).toBe('');
  });
});

describe('renderNotesSearch', () => {
  it('filter mode renders a plain input with no form/action', () => {
    const html = renderNotesSearch('filter');
    expect(html).toContain('<input type="search" class="ocms-notes-search__input"');
    expect(html).not.toContain('<form');
  });

  it('link mode renders a real GET form targeting /notes, no JS required', () => {
    const html = renderNotesSearch('link');
    expect(html).toContain('<form class="ocms-notes-search" action="/notes" method="get">');
    expect(html).toContain('name="q"');
  });
});

describe('renderFavoritesBox', () => {
  it('renders each item as an external link with title/description, target=_blank rel=noopener', () => {
    const html = renderFavoritesBox('Favorites', [{ title: 'A Blog', description: 'desc', url: 'https://example.com' }]);
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('A Blog');
    expect(html).toContain('desc');
  });

  it('renders nothing for an empty list', () => {
    expect(renderFavoritesBox('Favorites', [])).toBe('');
  });

  it('escapes title/description/url', () => {
    const html = renderFavoritesBox('<b>H</b>', [{ title: '<i>x</i>', description: '<i>y</i>', url: 'javascript:alert(1)"' }]);
    expect(html).not.toContain('<i>x</i>');
    expect(html).not.toContain('<i>y</i>');
    expect(html).toContain('&lt;i&gt;');
  });
});
