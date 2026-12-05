import { describe, it, expect } from 'vitest';
import { ModuleError } from '@ordinatio/errors';
import '../templates/presets'; // register the REAL sections/templates so renderPage/getSection work
import {
  isSafeHttpUrl,
  validateContentBlockUrls,
  renderContentBlocks,
  buildPublisherPageData,
  contentItemFromPublisherPostRow,
  type PublisherPostRowForContentItem,
} from './publish-content-render';
import type { ContentItem, ContentBlock } from './content-item';

const resolveAsset = (assetId: string) => `https://blob.example.com/${assetId}`;

describe('isSafeHttpUrl', () => {
  it('accepts http and https absolute URLs', () => {
    expect(isSafeHttpUrl('http://example.com/post')).toBe(true);
    expect(isSafeHttpUrl('https://example.com/post')).toBe(true);
  });

  it('accepts a single-leading-slash relative path', () => {
    expect(isSafeHttpUrl('/notes/a-better-personal-web')).toBe(true);
  });

  it('rejects javascript:, data:, vbscript:, and file: schemes', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeHttpUrl('file:///etc/passwd')).toBe(false);
  });

  it('rejects protocol-relative //host URLs (ambiguous scheme, refused not guessed)', () => {
    expect(isSafeHttpUrl('//evil.example.com/x')).toBe(false);
  });

  it('rejects backslash-based origin-escape paths — WorldClass finding, confirmed via real URL parsing', () => {
    // A real browser (WHATWG URL Standard) normalizes a leading backslash
    // the same as a forward slash for http(s) — `/\evil.com` resolves to
    // `https://evil.com/`, NOT a path on the current site. A regex
    // rejecting only literal `//` misses this entirely.
    expect(isSafeHttpUrl('/\\evil.com')).toBe(false);
    expect(isSafeHttpUrl('/\\/evil.com')).toBe(false);
    expect(isSafeHttpUrl('/\\\\evil.com')).toBe(false);
  });

  it('still accepts an ordinary relative path after the backslash-safety fix (no regression)', () => {
    expect(isSafeHttpUrl('/notes/a-real-post')).toBe(true);
    expect(isSafeHttpUrl('/')).toBe(true);
  });

  it('rejects a bare non-absolute, non-relative string', () => {
    expect(isSafeHttpUrl('not-a-url-at-all')).toBe(false);
  });
});

describe('validateContentBlockUrls', () => {
  it('does not throw for safe link and video URLs', () => {
    const blocks: ContentBlock[] = [
      { type: 'link', url: 'https://example.com', label: 'Example' },
      { type: 'video', provider: 'youtube', url: 'https://youtube.com/watch?v=abc' },
    ];
    expect(() => validateContentBlockUrls(blocks)).not.toThrow();
  });

  it('throws ModuleError CMS_314 for an unsafe link url', () => {
    const blocks: ContentBlock[] = [{ type: 'link', url: 'javascript:alert(1)' }];
    let caught: unknown;
    try {
      validateContentBlockUrls(blocks);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_314');
  });

  it('throws ModuleError CMS_314 for an unsafe video url', () => {
    const blocks: ContentBlock[] = [{ type: 'video', provider: 'other', url: 'data:text/html,x' }];
    let caught: unknown;
    try {
      validateContentBlockUrls(blocks);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_314');
  });

  it('never checks text or image blocks for url safety (they have no url field)', () => {
    const blocks: ContentBlock[] = [
      { type: 'text', format: 'plain', text: 'hello' },
      { type: 'image', assetId: 'asset-1' },
    ];
    expect(() => validateContentBlockUrls(blocks)).not.toThrow();
  });
});

describe('renderContentBlocks', () => {
  it('renders a plain text block as an escaped, paragraph-wrapped string', () => {
    const html = renderContentBlocks([{ type: 'text', format: 'plain', text: 'Hello <b>world</b>' }], resolveAsset);
    expect(html).toBe('<p>Hello &lt;b&gt;world&lt;/b&gt;</p>');
  });

  it('splits a text block on blank lines into separate paragraphs', () => {
    const html = renderContentBlocks([{ type: 'text', format: 'plain', text: 'First para.\n\nSecond para.' }], resolveAsset);
    expect(html).toBe('<p>First para.</p>\n<p>Second para.</p>');
  });

  it('renders a markdown-format text block as escaped plain text, NOT parsed markup (documented limitation)', () => {
    const html = renderContentBlocks([{ type: 'text', format: 'markdown', text: '**bold** and _italic_' }], resolveAsset);
    expect(html).toBe('<p>**bold** and _italic_</p>');
    expect(html).not.toContain('<strong>');
    expect(html).not.toContain('<em>');
  });

  it('renders an image block with resolved src, escaped alt, and a figcaption when caption is present', () => {
    const html = renderContentBlocks(
      [{ type: 'image', assetId: 'asset-42', alt: 'A "cool" cat', caption: 'My cat' }],
      resolveAsset,
    );
    expect(html).toBe(
      '<figure><img src="https://blob.example.com/asset-42" alt="A &quot;cool&quot; cat" loading="lazy"><figcaption>My cat</figcaption></figure>',
    );
  });

  it('renders an image block with no caption and no figcaption element at all', () => {
    const html = renderContentBlocks([{ type: 'image', assetId: 'asset-1' }], resolveAsset);
    expect(html).toBe('<figure><img src="https://blob.example.com/asset-1" alt="" loading="lazy"></figure>');
  });

  it('renders a link block with its label, falling back to the url when label is absent', () => {
    const withLabel = renderContentBlocks([{ type: 'link', url: 'https://example.com', label: 'Read more' }], resolveAsset);
    expect(withLabel).toBe('<p><a href="https://example.com" rel="noopener noreferrer">Read more</a></p>');
    const withoutLabel = renderContentBlocks([{ type: 'link', url: 'https://example.com' }], resolveAsset);
    expect(withoutLabel).toBe('<p><a href="https://example.com" rel="noopener noreferrer">https://example.com</a></p>');
  });

  it('renders a youtube video block (watch?v= form) as a sandboxed embed iframe', () => {
    const html = renderContentBlocks(
      [{ type: 'video', provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
      resolveAsset,
    );
    expect(html).toBe(
      '<div class="ocms-publisher-video"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" title="Embedded video" loading="lazy" allowfullscreen sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div>',
    );
  });

  it('renders a youtube video block (youtu.be short form) as a sandboxed embed iframe', () => {
    const html = renderContentBlocks([{ type: 'video', provider: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' }], resolveAsset);
    expect(html).toContain('src="https://www.youtube.com/embed/dQw4w9WgXcQ"');
  });

  it('falls back to a plain link for a youtube url this regex cannot parse (never guesses an iframe src)', () => {
    const html = renderContentBlocks([{ type: 'video', provider: 'youtube', url: 'https://youtube.com/playlist?list=abc' }], resolveAsset);
    expect(html).toBe('<p><a href="https://youtube.com/playlist?list=abc" rel="noopener noreferrer">Watch video</a></p>');
    expect(html).not.toContain('<iframe');
  });

  it('renders a non-youtube ("other") provider video block as a plain link, never an iframe', () => {
    const html = renderContentBlocks([{ type: 'video', provider: 'other', url: 'https://vimeo.com/12345' }], resolveAsset);
    expect(html).toBe('<p><a href="https://vimeo.com/12345" rel="noopener noreferrer">Watch video</a></p>');
    expect(html).not.toContain('<iframe');
  });

  it('joins multiple blocks in order, separated by a blank line', () => {
    const html = renderContentBlocks(
      [
        { type: 'text', format: 'plain', text: 'Intro.' },
        { type: 'image', assetId: 'a1' },
      ],
      resolveAsset,
    );
    expect(html).toBe('<p>Intro.</p>\n\n<figure><img src="https://blob.example.com/a1" alt="" loading="lazy"></figure>');
  });

  it('renders an empty block array as an empty string (a blank draft is valid, not an error)', () => {
    expect(renderContentBlocks([], resolveAsset)).toBe('');
  });

  it('throws ModuleError CMS_317 for a block whose type matches none of the 4 known variants, instead of silently rendering "undefined" — WorldClass finding', () => {
    // Simulates opaque, never-runtime-validated JSON from the DB (or a
    // future untyped API body) — `as unknown as ContentBlock` bypasses
    // TypeScript's exhaustiveness proof the same way a real DB read would.
    const malformed = { type: 'audio', url: 'https://example.com/clip.mp3' } as unknown as ContentBlock;
    let caught: unknown;
    try {
      renderContentBlocks([malformed], resolveAsset);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_317');
    expect((caught as ModuleError).context).toMatchObject({ blockType: 'audio' });
  });
});

function makeItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    schemaVersion: 1,
    id: 'item-1',
    status: 'draft',
    title: 'My Post',
    subtitle: 'A subtitle',
    publicationDate: '2026-08-06T12:00:00.000Z',
    tags: ['tag-a'],
    content: [{ type: 'text', format: 'plain', text: 'Body text.' }],
    ...overrides,
  };
}

describe('buildPublisherPageData', () => {
  it('assembles a PageData with the default template and one article-detail slot', () => {
    const pageData = buildPublisherPageData(makeItem(), '/notes/my-post', resolveAsset);
    expect(pageData.route).toBe('/notes/my-post');
    expect(pageData.title).toBe('My Post');
    expect(pageData.description).toBe('A subtitle');
    expect(pageData.template).toBe('default');
    expect(pageData.slots).toHaveLength(1);
    expect(pageData.slots[0]).toMatchObject({
      name: 'main',
      component: 'article-detail',
      props: null,
    });
  });

  it('sets slot.data.bodyHtml from renderContentBlocks and title from item.title', () => {
    const pageData = buildPublisherPageData(makeItem({ content: [{ type: 'text', format: 'plain', text: 'Hi' }] }), '/r', resolveAsset);
    expect(pageData.slots[0].data).toMatchObject({ title: 'My Post', bodyHtml: '<p>Hi</p>' });
  });

  it('sets slot.data.featuredImageId to the FIRST image block\'s assetId, and undefined when no image block exists', () => {
    const withImage = buildPublisherPageData(
      makeItem({ content: [{ type: 'text', format: 'plain', text: 'x' }, { type: 'image', assetId: 'hero-1' }] }),
      '/r',
      resolveAsset,
    );
    expect((withImage.slots[0].data as Record<string, unknown>).featuredImageId).toBe('hero-1');

    const withoutImage = buildPublisherPageData(makeItem({ content: [{ type: 'text', format: 'plain', text: 'x' }] }), '/r', resolveAsset);
    expect((withoutImage.slots[0].data as Record<string, unknown>).featuredImageId).toBeUndefined();
  });

  it('sets publishedAt to the parsed publicationDate ONLY when status is published, else null', () => {
    const published = buildPublisherPageData(makeItem({ status: 'published', publicationDate: '2026-01-01T00:00:00.000Z' }), '/r', resolveAsset);
    expect(published.publishedAt).toBe('2026-01-01T00:00:00.000Z');

    const draft = buildPublisherPageData(makeItem({ status: 'draft' }), '/r', resolveAsset);
    expect(draft.publishedAt).toBeNull();
  });

  it('falls back to empty-string title (non-nullable) and null description (PageViewFields allows null) when title/subtitle are absent', () => {
    const pageData = buildPublisherPageData(makeItem({ title: undefined, subtitle: undefined }), '/r', resolveAsset);
    expect(pageData.title).toBe('');
    expect(pageData.description).toBeNull();
  });

  it('carries ogImageAssetId/ogImageUrl from ContentItem.metadata into pageData.metadata', () => {
    const pageData = buildPublisherPageData(
      makeItem({ metadata: { ogImageAssetId: 'og-1', ogImageUrl: 'https://example.com/og.png' } }),
      '/r',
      resolveAsset,
    );
    expect(pageData.metadata).toMatchObject({ ogImageAssetId: 'og-1', ogImageUrl: 'https://example.com/og.png' });
  });

  it('throws ModuleError CMS_314 (via validateContentBlockUrls) for an unsafe url in content BEFORE building anything', () => {
    let caught: unknown;
    try {
      buildPublisherPageData(makeItem({ content: [{ type: 'link', url: 'javascript:alert(1)' }] }), '/r', resolveAsset);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_314');
  });

  it('uses the default /assets/{id} resolver when no resolveAsset is passed — on the SECOND image, since the first is promoted to the excluded-from-body hero', () => {
    const pageData = buildPublisherPageData(
      makeItem({ content: [{ type: 'image', assetId: 'hero' }, { type: 'image', assetId: 'a1' }] }),
      '/r',
    );
    expect((pageData.slots[0].data as Record<string, unknown>).featuredImageId).toBe('hero');
    expect((pageData.slots[0].data as Record<string, unknown>).bodyHtml).toBe('<figure><img src="/assets/a1" alt="" loading="lazy"></figure>');
  });

  it('a lone image block becomes the hero and is excluded from bodyHtml — never rendered twice on one page', () => {
    const pageData = buildPublisherPageData(makeItem({ content: [{ type: 'image', assetId: 'only-image' }] }), '/r', resolveAsset);
    expect((pageData.slots[0].data as Record<string, unknown>).featuredImageId).toBe('only-image');
    expect((pageData.slots[0].data as Record<string, unknown>).bodyHtml).toBe('');
  });
});

describe('contentItemFromPublisherPostRow', () => {
  function makeRow(overrides: Partial<PublisherPostRowForContentItem> = {}): PublisherPostRowForContentItem {
    return {
      contentItemId: 'item-1',
      status: 'PUBLISHED',
      title: 'My Post',
      subtitle: 'A subtitle',
      publicationDate: new Date('2026-08-01T00:00:00.000Z'),
      tags: ['tag-a', 'tag-b'],
      content: [{ type: 'text', format: 'plain', text: 'Body' }],
      metadata: { ogImageAssetId: 'og-1', ogImageUrl: 'https://example.com/og.png' },
      ...overrides,
    };
  }

  // Rule 16 — every ContentItem field enumerated individually, not a
  // toMatchObject subset. B7 target for schemaVersion: change the literal
  // `1` to the row's own (absent) schemaVersion field and this assertion
  // fails to compile/would read undefined instead of 1.
  it('Task #101 acceptance criteria: maps every ContentItem field from a PUBLISHED row', () => {
    const item = contentItemFromPublisherPostRow(makeRow());
    expect(item.schemaVersion).toBe(1);
    expect(item.id).toBe('item-1');
    expect(item.status).toBe('published');
    expect(item.title).toBe('My Post');
    expect(item.subtitle).toBe('A subtitle');
    expect(item.publicationDate).toBe('2026-08-01T00:00:00.000Z');
    expect(item.tags).toEqual(['tag-a', 'tag-b']);
    expect(item.content).toEqual([{ type: 'text', format: 'plain', text: 'Body' }]);
    expect(item.metadata).toEqual({ ogImageAssetId: 'og-1', ogImageUrl: 'https://example.com/og.png' });
  });

  // B7 target: delete `row.status === 'PUBLISHED' ? 'published' : 'draft'`
  // and replace with a bare `row.status` — this test fails because the
  // ContentItem contract requires lowercase 'draft', not the Prisma enum's
  // uppercase 'DRAFT'.
  it('maps DRAFT status to lowercase "draft"', () => {
    expect(contentItemFromPublisherPostRow(makeRow({ status: 'DRAFT' })).status).toBe('draft');
  });

  it('maps PUBLISHED status to lowercase "published"', () => {
    expect(contentItemFromPublisherPostRow(makeRow({ status: 'PUBLISHED' })).status).toBe('published');
  });

  it('converts null title/subtitle to undefined, not null — matching ContentItem\'s optional-field contract', () => {
    const item = contentItemFromPublisherPostRow(makeRow({ title: null, subtitle: null }));
    expect(item.title).toBeUndefined();
    expect(item.subtitle).toBeUndefined();
  });

  it('converts null metadata to undefined, not null', () => {
    expect(contentItemFromPublisherPostRow(makeRow({ metadata: null })).metadata).toBeUndefined();
  });

  it('publicationDate is converted via toISOString, not passed through as a Date object', () => {
    const item = contentItemFromPublisherPostRow(makeRow({ publicationDate: new Date('2026-01-15T12:30:00.000Z') }));
    expect(item.publicationDate).toBe('2026-01-15T12:30:00.000Z');
    expect(typeof item.publicationDate).toBe('string');
  });

  it('the returned content survives a real render through buildPublisherPageData unmodified — proves the row->ContentItem conversion is wired to the SAME rendering pipeline, not a parallel implementation', () => {
    const row = makeRow({ content: [{ type: 'text', format: 'plain', text: 'Round trip' }] });
    const item = contentItemFromPublisherPostRow(row);
    const pageData = buildPublisherPageData(item, '/round-trip', resolveAsset);
    expect((pageData.slots[0].data as Record<string, unknown>).bodyHtml).toBe('<p>Round trip</p>');
  });
});
