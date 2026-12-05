// ===========================================
// ARTICLE SECTIONS — render tests
// ===========================================
// article-list had ZERO test coverage and zero real production usage
// before 2026-10-05 (the /notes index page is its first real deployment)
// — which is exactly how two universal rendering bugs (the heading never
// rendering; every link double-prefixed with /blog/) went undetected.
// These tests cover both fixes plus basic rendering/escaping. The heading
// fix went through a SECOND round after a first attempt (ctx.props.heading
// only) fixed the two configurations tested here but broke a third,
// untested one — a freshly-added, uncustomized slot, where ctx.data is the
// whole SECTION_DEFAULTS object (heading + items together), not an array.
// The "SECTION_DEFAULTS shape" describe block below is the regression test
// that would have caught that — see shared/resolve-static-field.ts.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(data: unknown, props: Record<string, unknown>): SectionContext {
  return {
    data,
    props,
    theme: DEFAULT_THEME,
    slotName: 'article-list',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(data: unknown, props: Record<string, unknown>): string {
  const section = getSection('article-list');
  if (!section) throw new Error('article-list not registered');
  return section.render(ctxFor(data, props));
}

const TWO_ARTICLES = [
  { title: 'What Is Custom Pattern Making?', slug: '/notes/pattern-making', excerpt: '', publishedAt: '2024-11-19' },
  { title: 'Custom Orders vs Custom', slug: '/notes/custom-orders-vs-custom', excerpt: 'A real excerpt.', publishedAt: '2024-11-19' },
];

describe('article-list — heading (regression: ctx.data ?? ctx.props read heading off an array)', () => {
  it('renders the heading from ctx.props when ctx.data is a real, non-empty article ARRAY — a plain array never carries a meaningful .heading, so this field must fall through to ctx.props for this configuration', () => {
    const html = render(TWO_ARTICLES, { heading: 'Required Reading' });
    expect(html).toContain('<h2>Required Reading</h2>');
    expect(html).toContain('ocms-article-list__header');
  });

  it('renders no heading block at all when props carries no heading — not a blank <h2>', () => {
    const html = render(TWO_ARTICLES, {});
    expect(html).not.toContain('ocms-article-list__header');
    expect(html).not.toContain('<h2>');
  });
});

describe('article-list — SECTION_DEFAULTS shape (regression: heading AND items both live on ctx.data as one object)', () => {
  // Mirrors apps/web/src/lib/cms/section-defaults.ts's real
  // SECTION_DEFAULTS['article-list'] shape exactly: a freshly-added,
  // uncustomized slot writes this whole object into dataSource.config,
  // so ctx.data is this OBJECT (heading + items together) and ctx.props
  // is `{}` — heading has NOT been promoted to a prop yet at this stage.
  // This is a hand-copied literal, not an import — this package cannot
  // import from the consuming apps/web app (that would invert the real
  // dependency direction) — so it can silently drift from the real
  // default if that file's shape ever changes without this one being
  // updated too. apps/web/src/app/api/cms/registry-invariants.test.ts
  // is the cross-package test that actually renders the REAL
  // SECTION_DEFAULTS object through this package's real source, closing
  // that gap at the integration level; this file's copy only needs to
  // stay a faithful EXAMPLE of the shape, not the single source of truth.
  //
  // This describe block covers TWO independently broken fields in this
  // exact configuration, caught by two independent review rounds:
  // 1. `heading` (the original bug this diff set out to fix) — reading
  //    ctx.props only could never see it, since it lives on ctx.data here.
  // 2. `items`/the article cards (found by an independent review of the
  //    FIRST version of this fix) — `articles` used to be gated solely on
  //    `Array.isArray(ctx.data)`, which is false for this object shape, so
  //    the grid silently rendered empty even after the heading fix landed.
  //    A test asserting ONLY the heading (as this block's first version
  //    did) passes for both the broken and the fixed `items` extraction —
  //    every assertion below that checks the card content is what actually
  //    guards against a regression of finding #2.
  const SECTION_DEFAULTS_SHAPE = {
    heading: 'From the Journal',
    items: [{ title: 'The Case for a Custom Chair', excerpt: 'Why custom-orders is the ultimate counterpoint to fast fashion.', slug: '/journal/case-for-custom', publishedAt: '2026-04-18' }],
    animation: 'none',
  };

  it('renders both the heading AND the article card from ctx.data when ctx.data is a non-array OBJECT carrying both together', () => {
    const html = render(SECTION_DEFAULTS_SHAPE, {});
    expect(html).toContain('<h2>From the Journal</h2>');
    expect(html).toContain('ocms-article-list__header');
    expect(html).toContain('The Case for a Custom Chair');
    expect(html).toContain('href="/journal/case-for-custom"');
    expect(html).toContain('Why custom-orders is the ultimate counterpoint to fast fashion.');
  });

  it('still prefers ctx.props.heading over nothing when ctx.data is null/undefined (no dataSource at all)', () => {
    const html = render(null, { heading: 'Static Heading' });
    expect(html).toContain('<h2>Static Heading</h2>');
  });

  it('renders no cards when ctx.data is a non-array object with no items key at all', () => {
    const html = render({ heading: 'No Items Field' }, {});
    expect(html).toContain('<h2>No Items Field</h2>');
    expect(html).not.toContain('ocms-article-card"');
  });

  it('renders no cards when ctx.data.items is present but not an array — a weaker `?? []` fallback (dropping the Array.isArray check) would crash instead of gracefully falling back to an empty list', () => {
    const html = render({ heading: 'Malformed Items', items: 'not-an-array' }, {});
    expect(html).toContain('<h2>Malformed Items</h2>');
    expect(html).not.toContain('ocms-article-card"');
  });
});

describe('article-list — card links (regression: unconditional /blog/ prefix broke full-path slugs)', () => {
  it('uses a slug that already starts with / as the full URL, unprefixed — the real shape every current caller (seed-script static lists of real CmsView pages) supplies', () => {
    const html = render(TWO_ARTICLES, {});
    expect(html).toContain('href="/notes/pattern-making"');
    expect(html).toContain('href="/notes/custom-orders-vs-custom"');
    expect(html).not.toContain('/blog/');
  });

  it('still prepends /blog/ for a bare slug with no leading slash — the real CmsArtifact-backed shape this component was originally built for, preserved for that case', () => {
    const html = render([{ title: 'A Post', slug: 'a-bare-slug', excerpt: '', publishedAt: '2024-11-19' }], {});
    expect(html).toContain('href="/blog/a-bare-slug"');
  });

  it('never produces a double-slash URL for either slug shape', () => {
    const htmlFullPath = render(TWO_ARTICLES, {});
    expect(htmlFullPath).not.toMatch(/href="[^"]*\/\//);

    const htmlBareSlug = render([{ title: 'A Post', slug: 'a-bare-slug', excerpt: '', publishedAt: '2024-11-19' }], {});
    expect(htmlBareSlug).not.toMatch(/href="[^"]*\/\//);
  });
});

describe('article-list — basic rendering', () => {
  it('renders one card per article with title, date, and excerpt', () => {
    const html = render(TWO_ARTICLES, {});
    expect(html).toContain('What Is Custom Pattern Making?');
    expect(html).toContain('Custom Orders vs Custom');
    expect(html).toContain('A real excerpt.');
    // Date display runs through `new Date('2024-11-19').toLocaleDateString()`
    // — a bare YYYY-MM-DD string parses as UTC midnight, so it can display
    // as the 18th in a negative-UTC-offset test runner; match whatever the
    // renderer itself actually produces for this literal input rather than
    // hardcode an assumed day, since that's a pre-existing display quirk
    // of this component, not something this test file is meant to cover.
    const expectedDate = new Date('2024-11-19').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    expect(html).toContain(expectedDate);
  });

  it('renders no cards and does not throw when ctx.data is not an array', () => {
    expect(() => render(null, { heading: 'Empty' })).not.toThrow();
    const html = render(null, { heading: 'Empty' });
    expect(html).not.toContain('ocms-article-card"');
  });

  it('escapes HTML in article titles — no unescaped markup injection', () => {
    const html = render([{ title: '<script>alert(1)</script>', slug: '/notes/x', excerpt: '', publishedAt: '2024-11-19' }], {});
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders the image-card branch when featuredImageId is present, resolved via ctx.resolveAsset', () => {
    const html = render([{ title: 'With Photo', slug: '/notes/with-photo', excerpt: '', publishedAt: '2024-11-19', featuredImageId: 'asset-42' }], {});
    expect(html).toContain('ocms-article-card__image');
    expect(html).toContain('/api/cms/assets/asset-42');
  });

  it('omits the image-card markup entirely when featuredImageId is absent', () => {
    const html = render([{ title: 'No Photo', slug: '/notes/no-photo', excerpt: '', publishedAt: '2024-11-19' }], {});
    expect(html).not.toContain('ocms-article-card__image');
  });
});

describe('article-detail — blog-post sidebar mode', () => {
  function renderDetail(data: unknown, props: Record<string, unknown> = {}): string {
    const section = getSection('article-detail');
    if (!section) throw new Error('article-detail not registered');
    return section.render({
      data,
      props,
      theme: DEFAULT_THEME,
      slotName: 'article-detail',
      resolveAsset: (id: string) => `/api/cms/assets/${id}`,
    });
  }

  it('renders the plain centered layout (no sidebar classes) when dataSource carries no sidebar object — the pre-existing, non-blog use (e.g. master-sections showcase)', () => {
    const html = renderDetail({ title: 'A Generic Article', body: '<p>Body text.</p>', publishedAt: '2024-11-19' });
    expect(html).toContain('A Generic Article');
    expect(html).toContain('ocms-article-detail__title');
    expect(html).not.toContain('ocms-article-blog-shell');
    expect(html).not.toContain('ocms-notes-sidebar');
  });

  it('switches to the 3-column blog shell when dataSource.sidebar is a real object', () => {
    const html = renderDetail({
      title: 'A Real Post', slug: '/notes/a-real-post', body: '<p>Body.</p>', publishedAt: '2024-11-19',
      sidebar: { introHeading: 'Notes', introBody: '<p>Intro.</p>', posts: [] },
    });
    expect(html).toContain('ocms-article-blog-shell');
    expect(html).toContain('ocms-notes-sidebar');
    expect(html).toContain('<h2 class="ocms-article-blog-intro__heading">Notes</h2>');
    expect(html).toContain('A Real Post');
  });

  it('hero image precedence: imageUrl wins over imageAssetId and featuredImageId when more than one is present', () => {
    const html = renderDetail({
      title: 'T', body: '<p>B</p>',
      imageUrl: 'https://example.com/direct.jpg', imageAssetId: 'asset-1', featuredImageId: 'legacy-1',
    });
    expect(html).toContain('https://example.com/direct.jpg');
    expect(html).not.toContain('/api/cms/assets/asset-1');
    expect(html).not.toContain('/api/cms/assets/legacy-1');
  });

  it('hero image precedence: imageAssetId wins over featuredImageId when imageUrl is absent', () => {
    const html = renderDetail({ title: 'T', body: '<p>B</p>', imageAssetId: 'asset-1', featuredImageId: 'legacy-1' });
    expect(html).toContain('/api/cms/assets/asset-1');
    expect(html).not.toContain('/api/cms/assets/legacy-1');
  });

  it('hero image precedence: featuredImageId is still used as the last fallback when neither new field is present', () => {
    const html = renderDetail({ title: 'T', body: '<p>B</p>', featuredImageId: 'legacy-1' });
    expect(html).toContain('/api/cms/assets/legacy-1');
  });

  const SIDEBAR_POSTS = [
    { slug: '/notes/a', title: 'Post A', tags: ['Fabrics'], publishedAt: '2024-01-01' },
    { slug: '/notes/b', title: 'Post B', tags: ['Fabrics', 'History'], publishedAt: '2024-02-01' },
    { slug: '/notes/c', title: 'Post C', tags: ['History'], publishedAt: '2024-03-01' },
    { slug: '/notes/d', title: 'Post D', tags: ['Construction'], publishedAt: '2024-04-01' },
  ];

  it('Related Posts: only includes posts sharing at least one tag with the current post, excluding the current post itself', () => {
    const html = renderDetail({
      title: 'Current Post Heading', slug: '/notes/a', body: '<p>B</p>',
      sidebar: { posts: SIDEBAR_POSTS },
    });
    // Scoped to the Related Posts box specifically — the article's OWN
    // title ("Current Post Heading") is deliberately different from any
    // SIDEBAR_POSTS entry here, so a naive whole-page substring check
    // can't be fooled by the <h1> itself.
    const relatedMatch = html.match(/<div class="ocms-article-related">[\s\S]*?<\/div>\s*<\/div>/);
    expect(relatedMatch).not.toBeNull();
    const relatedHtml = relatedMatch![0];
    // Post A (Fabrics) shares a tag with B (Fabrics+History), not with C (History only) or D (Construction).
    expect(relatedHtml).toContain('Post B');
    expect(relatedHtml).not.toContain('Post C');
    expect(relatedHtml).not.toContain('Post D');
    expect(relatedHtml).not.toContain('Post A'); // never suggests itself
  });

  it('Related Posts: ties in shared-tag count break by most-recent publishedAt first', () => {
    // Current post shares 1 tag with both B and C; B is newer (Feb) than C (Jan) in this fixture.
    const posts = [
      { slug: '/notes/current', title: 'Current', tags: ['Fabrics'], publishedAt: '2024-06-01' },
      { slug: '/notes/older-match', title: 'Older Match', tags: ['Fabrics'], publishedAt: '2024-01-01' },
      { slug: '/notes/newer-match', title: 'Newer Match', tags: ['Fabrics'], publishedAt: '2024-05-01' },
    ];
    const html = renderDetail({ title: 'Current', slug: '/notes/current', body: '<p>B</p>', sidebar: { posts } });
    const newerIdx = html.indexOf('Newer Match');
    const olderIdx = html.indexOf('Older Match');
    expect(newerIdx).toBeGreaterThan(-1);
    expect(olderIdx).toBeGreaterThan(-1);
    expect(newerIdx).toBeLessThan(olderIdx);
  });

  it('Related Posts: renders nothing (no heading, no box) when the current post has no tags at all', () => {
    const html = renderDetail({
      title: 'Untagged', slug: '/notes/untagged', body: '<p>B</p>',
      sidebar: { posts: [...SIDEBAR_POSTS, { slug: '/notes/untagged', title: 'Untagged', tags: [], publishedAt: '2024-05-01' }] },
    });
    expect(html).not.toContain('ocms-article-related');
    expect(html).not.toContain('Related Posts');
  });

  it('renders the topic chips in "link" mode (real <a href="/notes?tag=..."> links, not filter buttons) in sidebar mode', () => {
    const html = renderDetail({
      title: 'T', slug: '/notes/t', body: '<p>B</p>',
      sidebar: { posts: SIDEBAR_POSTS },
    });
    expect(html).toContain('href="/notes?tag=Fabrics"');
    expect(html).not.toContain('<button type="button" class="ocms-notes-chip"');
  });
});
