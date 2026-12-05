// ===========================================
// NOTES FEED — render tests
// ===========================================
// Covers the real registered 'notes-feed' renderer: the personal intro
// block, the topic-chip bar derived from each post's own `tags` (no
// hardcoded topic list), the post list itself, escaping, and the inline
// client-side filter script.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>, items: Array<Record<string, unknown>> = []): SectionContext {
  return {
    data: items,
    props,
    theme: DEFAULT_THEME,
    slotName: 'notes-feed',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>, items: Array<Record<string, unknown>> = []): string {
  const section = getSection('notes-feed');
  if (!section) throw new Error('notes-feed not registered');
  return section.render(ctxFor(props, items));
}

const POSTS = [
  { title: 'Is Picking Fabrics Hard?', slug: '/notes/is-picking-fabrics-hard', excerpt: 'A short answer.', publishedAt: '2025-12-19', tags: ['Fabrics'] },
  { title: 'The Original Dandy', slug: '/notes/beau-brummell', excerpt: 'The story of Beau Brummell.', publishedAt: '2024-12-04', tags: ['History'] },
  { title: 'The Jacquard Loom Riots', slug: '/notes/jacquard-loom-riots', excerpt: 'Machines and mobs.', publishedAt: '2024-11-20', tags: ['History', 'Fabrics'] },
  { title: 'Untagged Note', slug: '/notes/untagged', excerpt: 'No tags here.', publishedAt: '2024-11-01' },
];

describe('notes-feed — intro', () => {
  it('renders eyebrow, heading, and rich-HTML body when set', () => {
    const html = render({ eyebrow: 'FROM THE BENCH', introHeading: 'Notes', introBody: '<p>Hello there.</p>' });
    expect(html).toContain('FROM THE BENCH');
    expect(html).toContain('<h1 class="ocms-notes-feed__heading">Notes</h1>');
    expect(html).toContain('<p>Hello there.</p>');
  });

  it('omits the intro block pieces entirely when unset', () => {
    const html = render({});
    expect(html).not.toContain('ocms-feature-eyebrow');
    expect(html).not.toContain('ocms-notes-feed__heading');
    expect(html).not.toContain('ocms-notes-feed__body');
  });

  it('escapes eyebrow/heading text but trusts introBody as raw HTML', () => {
    const html = render({ eyebrow: '<script>x</script>', introHeading: '<b>hi</b>', introBody: '<p>trusted</p>' });
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<h1 class="ocms-notes-feed__heading"><b>hi</b></h1>');
    expect(html).toContain('<p>trusted</p>');
  });
});

describe('notes-feed — topic chips (derived from post tags, not hardcoded)', () => {
  it('derives one chip per unique tag across all posts, each with a real post count', () => {
    const html = render({}, POSTS);
    expect(html).toContain('data-tag="Fabrics"><span>Fabrics</span> <span class="ocms-notes-chip__count">2</span>');
    expect(html).toContain('data-tag="History"><span>History</span> <span class="ocms-notes-chip__count">2</span>');
  });

  it('always includes an "All" chip, active by default, counting every post including untagged ones', () => {
    const html = render({}, POSTS);
    expect(html).toContain('class="ocms-notes-chip is-active" data-tag=""><span>All</span> <span class="ocms-notes-chip__count">4</span>');
  });

  it('renders zero chips when no post has any tag (the filter script still exists for the search bar — see the search-bar describe block)', () => {
    const untagged = [{ title: 'A', slug: '/notes/a', publishedAt: '2024-01-01' }];
    const html = render({}, untagged);
    expect(html).not.toContain('ocms-notes-chips');
  });

  it('a brand-new tag on a future post produces a brand-new chip with no code change', () => {
    const html = render({}, [...POSTS, { title: 'New', slug: '/notes/new', publishedAt: '2026-01-01', tags: ['Pitti'] }]);
    expect(html).toContain('data-tag="Pitti"><span>Pitti</span> <span class="ocms-notes-chip__count">1</span>');
  });

  it('places the chips as a stacked <nav> below the intro, both inside the left sidebar, to the left of the posts', () => {
    const html = render({ introHeading: 'Notes' }, POSTS);
    const sidebarStart = html.indexOf('ocms-notes-sidebar');
    const introStart = html.indexOf('ocms-notes-feed__intro');
    const chipsStart = html.indexOf('<nav class="ocms-notes-chips"');
    const postsStart = html.indexOf('ocms-notes-feed__posts');
    expect(sidebarStart).toBeGreaterThan(-1);
    expect(introStart).toBeGreaterThan(sidebarStart);
    expect(chipsStart).toBeGreaterThan(introStart);
    expect(postsStart).toBeGreaterThan(chipsStart);
  });
});

describe('notes-feed — post list', () => {
  it('renders each post’s title, formatted date, excerpt, and tag pills, linked to its real slug', () => {
    const html = render({}, POSTS);
    expect(html).toContain('href="/notes/is-picking-fabrics-hard"');
    expect(html).toContain('Is Picking Fabrics Hard?');
    // 'YYYY-MM-DD' parses as UTC then formats in the local timezone (the
    // same inherited behavior as article-list's own identical date code),
    // so the displayed day can shift by one depending on the runner's TZ —
    // assert month/year only to stay environment-independent.
    expect(html).toMatch(/December 1[89], 2025/);
    expect(html).toContain('A short answer.');
    expect(html).toContain('<span class="ocms-notes-post__tag">Fabrics</span>');
  });

  it('sets data-tags on each post article for the client-side filter to read, comma-joined', () => {
    const html = render({}, POSTS);
    expect(html).toContain('data-tags="History,Fabrics"');
  });

  it('renders an untagged post with an empty data-tags attribute and no tag pills, without throwing', () => {
    expect(() => render({}, POSTS)).not.toThrow();
    const html = render({}, POSTS);
    expect(html).toContain('data-tags=""');
  });

  it('renders an empty post list without throwing', () => {
    expect(() => render({}, [])).not.toThrow();
    const html = render({}, []);
    expect(html).toContain('ocms-notes-feed__posts');
  });

  it('renders an inline, cropped image when imageUrl is set, resolved-and-escaped, as a real link to the post', () => {
    const html = render({}, [{ title: 'A', slug: '/notes/a', imageUrl: 'https://example.com/a.jpg' }]);
    expect(html).toContain('ocms-notes-post__image');
    expect(html).toContain('src="https://example.com/a.jpg"');
    expect(html).toMatch(/<a class="ocms-notes-post__image" href="\/notes\/a"[^>]*>/);
  });

  it('places the image in the excerpt flow, after the first paragraph and before the second', () => {
    const html = render({}, [{
      title: 'A', slug: '/notes/a', imageUrl: 'https://example.com/a.jpg',
      excerpt: 'First paragraph.\n\nSecond paragraph.',
    }]);
    const firstP = html.indexOf('First paragraph.');
    const imageStart = html.indexOf('ocms-notes-post__image');
    const secondP = html.indexOf('Second paragraph.');
    expect(firstP).toBeGreaterThan(-1);
    expect(imageStart).toBeGreaterThan(firstP);
    expect(secondP).toBeGreaterThan(imageStart);
  });

  it('falls back to right after the title when there is no excerpt at all to anchor after', () => {
    const html = render({}, [{ title: 'A', slug: '/notes/a', imageUrl: 'https://example.com/a.jpg' }]);
    const titleEnd = html.indexOf('</h3>');
    const imageStart = html.indexOf('ocms-notes-post__image');
    expect(titleEnd).toBeGreaterThan(-1);
    expect(imageStart).toBeGreaterThan(titleEnd);
  });

  it('resolves imageAssetId via ctx.resolveAsset when imageUrl is absent', () => {
    const html = render({}, [{ title: 'A', slug: '/notes/a', imageAssetId: 'asset123' }]);
    expect(html).toContain('src="/api/cms/assets/asset123"');
  });

  it('renders no image element at all when neither imageUrl nor imageAssetId is set', () => {
    const html = render({}, [{ title: 'A', slug: '/notes/a' }]);
    expect(html).not.toContain('ocms-notes-post__image');
  });

  it('hides the image link from the accessibility tree — the title link is the one real accessible way to reach the post', () => {
    const html = render({}, [{ title: 'A', slug: '/notes/a', imageUrl: 'https://example.com/a.jpg' }]);
    const imgLinkMatch = html.match(/<a class="ocms-notes-post__image"[^>]*>/);
    expect(imgLinkMatch).not.toBeNull();
    expect(imgLinkMatch![0]).toContain('aria-hidden="true"');
    expect(imgLinkMatch![0]).toContain('tabindex="-1"');
  });

  it('escapes HTML in post title/excerpt/tags/slug', () => {
    const html = render({}, [{ title: '<img onerror=alert(1)>', excerpt: '<b>x</b>', slug: '/notes/x" onmouseover="a()', tags: ['<i>t</i>'] }]);
    expect(html).not.toContain('<img onerror=alert(1)>');
    expect(html).not.toContain('onmouseover="a()"');
    expect(html).toContain('&lt;img');
  });

  it('splits a blank-line-separated excerpt into real, separate <p> paragraphs — "the first couple paragraphs", not one run-on block', () => {
    const html = render({}, [{ title: 'A', slug: '/notes/a', excerpt: 'First paragraph.\n\nSecond paragraph.' }]);
    expect(html).toContain('<p class="ocms-notes-post__excerpt">First paragraph.</p>');
    expect(html).toContain('<p class="ocms-notes-post__excerpt">Second paragraph.</p>');
  });

  it('renders a "Read More" affordance whenever a post has excerpt text, and omits it when excerpt is empty', () => {
    const withExcerpt = render({}, [{ title: 'A', slug: '/notes/a', excerpt: 'Some text.' }]);
    expect(withExcerpt).toContain('ocms-notes-post__read-more');
    expect(withExcerpt).toContain('Read More');
    const withoutExcerpt = render({}, [{ title: 'A', slug: '/notes/a' }]);
    expect(withoutExcerpt).not.toContain('ocms-notes-post__read-more');
  });

  it('only the title and "Read More" are real (accessible) links — the meta row and excerpt are plain, non-clickable text', () => {
    // No imageUrl on this fixture, so no third, aria-hidden image link
    // exists either (see the inline-image tests above) — exactly 2
    // anchors, both real accessible links to the post.
    const html = render({}, [{ title: 'A Title', slug: '/notes/a', excerpt: 'Some body text.', publishedAt: '2024-01-01', tags: ['History'] }]);
    const anchors = html.match(/<a\b[^>]*>/g) ?? [];
    expect(anchors.length).toBe(2);
    expect(html).toContain('<a class="ocms-notes-post__title-link" href="/notes/a">A Title</a>');
    expect(html).toContain('<a class="ocms-notes-post__read-more" href="/notes/a">Read More');
    // The meta row and excerpt paragraph must not themselves be inside an <a>.
    expect(html).not.toMatch(/<a\b[^>]*>\s*<div class="ocms-notes-post__meta"/);
    expect(html).not.toContain('<p class="ocms-notes-post__excerpt">Some body text.</p></a>');
  });
});

describe('notes-feed — favorites column', () => {
  it('renders each favorite as an external link, target=_blank rel=noopener, with title and description', () => {
    const html = render({ favorites: [
      { title: 'A Great Blog', description: 'About fabric and craft', url: 'https://example.com/blog' },
    ] });
    expect(html).toContain('href="https://example.com/blog"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('A Great Blog');
    expect(html).toContain('About fabric and craft');
  });

  it('uses the custom favoritesHeading when set, defaulting to "Favorites"', () => {
    expect(render({ favorites: [{ title: 'A', url: '#' }] })).toContain('ocms-notes-favorites__heading">Favorites<');
    expect(render({ favorites: [{ title: 'A', url: '#' }], favoritesHeading: 'On My Shelf' })).toContain('On My Shelf');
  });

  it('renders no favorites column at all when the list is empty or unset', () => {
    expect(render({})).not.toContain('ocms-notes-favorites');
    expect(render({ favorites: [] })).not.toContain('ocms-notes-favorites');
  });

  it('escapes favorite title/description/url', () => {
    const html = render({ favorites: [{ title: '<b>x</b>', description: '<i>y</i>', url: 'javascript:alert(1)"' }] });
    expect(html).not.toContain('<b>x</b>');
    expect(html).not.toContain('<i>y</i>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('places the favorites column after the posts column, inside the same layout wrapper', () => {
    const html = render({ favorites: [{ title: 'A', url: '#' }] });
    const postsStart = html.indexOf('ocms-notes-feed__posts');
    const favStart = html.indexOf('ocms-notes-favorites');
    expect(postsStart).toBeGreaterThan(-1);
    expect(favStart).toBeGreaterThan(postsStart);
  });

  it('renders a second, distinct "Favorite Links" box alongside Favorites, both inside the same right-column wrapper', () => {
    const html = render({
      favorites: [{ title: 'A Favorite', url: '#' }],
      favoriteLinks: [{ title: 'A Linked Site', url: 'https://example.com' }],
    });
    const colStart = html.indexOf('ocms-notes-favorites-col');
    const favHeadingIdx = html.indexOf('>Favorites<');
    const linksHeadingIdx = html.indexOf('>Favorite Links<');
    expect(colStart).toBeGreaterThan(-1);
    expect(favHeadingIdx).toBeGreaterThan(colStart);
    expect(linksHeadingIdx).toBeGreaterThan(favHeadingIdx);
    expect(html).toContain('href="https://example.com"');
  });

  it('supports a custom favoriteLinksHeading, and renders neither box’s column when both lists are empty', () => {
    expect(render({ favoriteLinks: [{ title: 'A', url: '#' }], favoriteLinksHeading: 'Elsewhere' })).toContain('Elsewhere');
    expect(render({})).not.toContain('ocms-notes-favorites-col');
  });

  it('caps the right column to the viewport height and lets its last box (Favorite Links, when present) scroll internally, so a long list can never get stuck off the bottom of the screen while sticky', () => {
    const section = getSection('notes-feed');
    if (!section) throw new Error('notes-feed not registered');
    const colRule = section.css.match(/\.ocms-notes-favorites-col\s*\{([^}]*)\}/)![1];
    expect(colRule).toMatch(/max-height:\s*calc\(100vh - 64px\)/);
    expect(colRule).toMatch(/overflow:\s*hidden/);
    const lastChildRule = section.css.match(/\.ocms-notes-favorites-col > \*:last-child\s*\{([^}]*)\}/)![1];
    expect(lastChildRule).toMatch(/overflow-y:\s*auto/);
  });

  it('disables the viewport cap/scroll on the stacked mobile layout, where the column is no longer sticky', () => {
    const section = getSection('notes-feed');
    if (!section) throw new Error('notes-feed not registered');
    const mobileBlock = section.css.match(/@media \(max-width: 980px\)\s*\{([\s\S]*?)\n\}/)![1];
    expect(mobileBlock).toMatch(/\.ocms-notes-favorites-col\s*\{\s*max-height:\s*none;\s*overflow:\s*visible;/);
  });
});

describe('notes-feed — client-side filter script', () => {
  it('embeds exactly one inline <script> scoped via document.currentScript when at least one tag exists', () => {
    const html = render({}, POSTS);
    const matches = html.match(/<script>/g) ?? [];
    expect(matches.length).toBe(1);
    expect(html).toContain('document.currentScript');
    expect(html).toContain("closest('.ocms-notes-feed')");
  });

  it('reads ?tag=/?q= from the URL on load and applies them immediately — what makes an incoming link from a blog post page land pre-filtered', () => {
    // This page is what article-detail's blog-post-mode chips/search
    // links (see shared/notes-sidebar.ts's 'link' mode) actually land
    // on — a real script-content assertion, matching this file's own
    // established pattern of testing the generated script's source
    // rather than executing it in a DOM.
    const html = render({}, POSTS);
    expect(html).toContain('new URLSearchParams(window.location.search)');
    expect(html).toContain("params.get('tag')");
    expect(html).toContain("params.get('q')");
    // Only applies a urlTag when a real matching chip exists — an
    // unrecognized/stale tag in the URL must not blank out the default
    // "All" active state.
    expect(html).toContain('matchedChip');
  });
});

describe('notes-feed — search bar', () => {
  it('renders a search input in the right column, above the favorites box', () => {
    const html = render({ favorites: [{ title: 'A', url: '#' }] }, POSTS);
    const colStart = html.indexOf('ocms-notes-favorites-col');
    const searchStart = html.indexOf('ocms-notes-search');
    const favStart = html.indexOf('ocms-notes-favorites"');
    expect(colStart).toBeGreaterThan(-1);
    expect(searchStart).toBeGreaterThan(colStart);
    expect(favStart).toBeGreaterThan(searchStart);
    expect(html).toContain('<input type="search" class="ocms-notes-search__input"');
  });

  it('renders the search box even when no favorites/favoriteLinks are configured, as long as there are posts', () => {
    const html = render({}, POSTS);
    expect(html).toContain('ocms-notes-favorites-col');
    expect(html).toContain('ocms-notes-search__input');
  });

  it('renders no search box (and no right column at all) when there are zero posts and no favorites', () => {
    const html = render({}, []);
    expect(html).not.toContain('ocms-notes-favorites-col');
    expect(html).not.toContain('ocms-notes-search');
  });

  it('bakes a lowercase title+excerpt data-search attribute onto each post, escaped', () => {
    const html = render({}, [{ title: 'The <Loom>', slug: '/notes/a', excerpt: 'Weaving History' }]);
    expect(html).toContain('data-search="the &lt;loom&gt; weaving history"');
  });

  it('combines the tag filter and the search query with AND logic in the generated script', () => {
    const html = render({}, POSTS);
    expect(html).toContain('activeTag');
    expect(html).toContain('activeQuery');
    expect(html).toContain('matchesTag && matchesQuery');
    expect(html).toContain("section.querySelector('.ocms-notes-search__input')");
  });

  it('still embeds exactly one inline <script> when only the search bar exists (zero tags, at least one post)', () => {
    const untagged = [{ title: 'A', slug: '/notes/a', publishedAt: '2024-01-01' }];
    const html = render({}, untagged);
    const matches = html.match(/<script>/g) ?? [];
    expect(matches.length).toBe(1);
    expect(html).toContain('ocms-notes-search__input');
  });
});

function makePosts(count: number): Array<Record<string, unknown>> {
  return Array.from({ length: count }, (_, i) => ({
    title: `Post ${i + 1}`,
    slug: `/notes/post-${i + 1}`,
    excerpt: `Body of post ${i + 1}.`,
    publishedAt: '2025-01-01',
  }));
}

describe('notes-feed — pagination', () => {
  it('bakes a data-page attribute onto each post, 10 per page, computed from render order', () => {
    const html = render({}, makePosts(14));
    expect(html).toContain('>Post 1<');
    const post1Idx = html.indexOf('Post 1<');
    const post10Idx = html.indexOf('Post 10<');
    const post11Idx = html.indexOf('Post 11<');
    const post14Idx = html.indexOf('Post 14<');
    // Post 1 through 10 sit on page 1, Post 11-14 on page 2 — check a
    // representative sample on each side of the boundary.
    expect(html.slice(html.lastIndexOf('<article', post1Idx))).toMatch(/data-page="1"/);
    expect(html.slice(html.lastIndexOf('<article', post10Idx))).toMatch(/data-page="1"/);
    expect(html.slice(html.lastIndexOf('<article', post11Idx))).toMatch(/data-page="2"/);
    expect(html.slice(html.lastIndexOf('<article', post14Idx))).toMatch(/data-page="2"/);
  });

  it('renders no page-picker <nav> element at all when there are 10 or fewer posts (the filter script itself always references the .ocms-notes-pagination selector, whether or not the element exists, so that substring alone can’t be used as the check)', () => {
    expect(render({}, makePosts(10))).not.toContain('<nav class="ocms-notes-pagination"');
    expect(render({}, makePosts(4))).not.toContain('<nav class="ocms-notes-pagination"');
    expect(render({}, [])).not.toContain('<nav class="ocms-notes-pagination"');
  });

  it('renders one numbered page button per page, page 1 active by default, once posts exceed one page', () => {
    const html = render({}, makePosts(14));
    expect(html).toContain('ocms-notes-pagination');
    expect(html).toContain('class="ocms-notes-page-btn is-active" data-page="1">1<');
    expect(html).toContain('class="ocms-notes-page-btn" data-page="2">2<');
    expect(html).not.toContain('data-page="3">3<');
  });

  it('places the page picker after the post list, inside the same posts column', () => {
    const html = render({}, makePosts(14));
    const postsColStart = html.indexOf('ocms-notes-feed__posts');
    const lastPostIdx = html.lastIndexOf('Post 14<');
    const paginationIdx = html.indexOf('ocms-notes-pagination');
    expect(paginationIdx).toBeGreaterThan(postsColStart);
    expect(paginationIdx).toBeGreaterThan(lastPostIdx);
  });

  it('wires the page-button click handler into the filter script, combined with the existing tag/search matching', () => {
    const html = render({}, makePosts(14));
    expect(html).toContain('ocms-notes-page-btn');
    expect(html).toContain('activePage');
    expect(html).toContain('matchesTag && matchesQuery && matchesPage');
  });

  it('hides the page picker and shows every match, ignoring page number, whenever a tag or search filter is active', () => {
    const html = render({}, makePosts(14));
    expect(html).toContain('var filtering = !!activeTag || !!activeQuery;');
    expect(html).toContain("pagination.style.display = filtering ? 'none' : '';");
    expect(html).toContain('var matchesPage = filtering || ');
  });

  it('calls applyFilters() unconditionally on load, not only when a URL filter param is present — page 1 must be the default state on every normal load', () => {
    const html = render({}, makePosts(14));
    // The old conditional gate variable must be gone; the previously-only-
    // when-needed call must now run unconditionally at the very end.
    expect(html).not.toContain('didApply');
    const scriptStart = html.indexOf('<script>');
    const afterCatch = html.slice(scriptStart + html.slice(scriptStart).indexOf('} catch (e) {}'));
    expect(afterCatch).toMatch(/applyFilters\(\);\s*\n\}\)\(\);/);
    expect(afterCatch).not.toMatch(/if\s*\([^)]*\)\s*applyFilters\(\);/);
  });

  it('still embeds exactly one inline <script> when pagination is the only reason a script is needed (14 untagged posts, no search bar configured — impossible today since search always renders with posts, but the script tag count itself must stay singular)', () => {
    const html = render({}, makePosts(14));
    const matches = html.match(/<script>/g) ?? [];
    expect(matches.length).toBe(1);
  });
});
