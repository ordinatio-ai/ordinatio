import { describe, it, expect } from 'vitest';
import { generateRSS, generateJSONFeed, type FeedConfig, type FeedItem } from './feed-generator';

const config: FeedConfig = {
  title: 'Example Studio',
  description: 'News from the studio and updates',
  siteUrl: 'https://site.example.com',
  feedUrl: 'https://site.example.com/feeds/rss.xml',
  language: 'en-us',
  copyright: '2026 Example Studio',
};

const items: FeedItem[] = [
  {
    id: 'art-1',
    title: 'Custom Chairs Guide',
    slug: 'custom-chairs-guide',
    contentType: 'ARTICLE',
    summary: 'Everything you need to know about custom chairs.',
    bodyHtml: '<p>Our custom chairs are crafted...</p>',
    authorName: 'Max',
    publishedAt: '2026-04-07T10:00:00.000Z',
    updatedAt: '2026-04-07T12:00:00.000Z',
    tags: ['chairs', 'guide'],
  },
  {
    id: 'art-2',
    title: 'Spring 2026 Collection',
    slug: 'spring-2026',
    contentType: 'ARTICLE',
    summary: null,
    bodyHtml: '<p>New fabrics for spring...</p>',
    authorName: null,
    publishedAt: '2026-04-01T09:00:00.000Z',
    updatedAt: '2026-04-01T09:00:00.000Z',
    tags: [],
  },
];

describe('generateRSS', () => {
  it('produces valid RSS 2.0 XML', () => {
    const xml = generateRSS(config, items);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain('</rss>');
  });

  it('includes channel metadata', () => {
    const xml = generateRSS(config, items);
    expect(xml).toContain('<title>Example Studio</title>');
    expect(xml).toContain('<description>News from the studio and updates</description>');
    expect(xml).toContain('<link>https://site.example.com</link>');
    expect(xml).toContain('<language>en-us</language>');
    expect(xml).toContain('<copyright>2026 Example Studio</copyright>');
  });

  it('includes atom:link for self-reference', () => {
    const xml = generateRSS(config, items);
    expect(xml).toContain('atom:link href="https://site.example.com/feeds/rss.xml"');
  });

  it('includes items with correct fields', () => {
    const xml = generateRSS(config, items);
    expect(xml).toContain('<title>Custom Chairs Guide</title>');
    expect(xml).toContain('https://site.example.com/article/custom-chairs-guide');
    expect(xml).toContain('<description>Everything you need to know about custom chairs.</description>');
    expect(xml).toContain('<author>Max</author>');
    expect(xml).toContain('<category>chairs</category>');
    expect(xml).toContain('<category>guide</category>');
  });

  it('handles items without optional fields', () => {
    const xml = generateRSS(config, items);
    // Second item has no summary, no author, no tags — should still render
    expect(xml).toContain('<title>Spring 2026 Collection</title>');
    expect(xml).toContain('https://site.example.com/article/spring-2026');
  });

  it('escapes XML special characters', () => {
    const xml = generateRSS(config, [{
      ...items[0],
      title: 'Chairs & Shirts <Special>',
    }]);
    expect(xml).toContain('Chairs &amp; Shirts &lt;Special&gt;');
    expect(xml).not.toContain('Chairs & Shirts <Special>');
  });

  it('handles empty items array', () => {
    const xml = generateRSS(config, []);
    expect(xml).toContain('<channel>');
    expect(xml).toContain('</channel>');
    expect(xml).not.toContain('<item>');
  });
});

describe('generateJSONFeed', () => {
  it('produces valid JSON Feed 1.1', () => {
    const json = generateJSONFeed(config, items);
    const feed = JSON.parse(json);
    expect(feed.version).toBe('https://jsonfeed.org/version/1.1');
    expect(feed.title).toBe('Example Studio');
    expect(feed.items).toHaveLength(2);
  });

  it('includes correct item structure', () => {
    const json = generateJSONFeed(config, items);
    const feed = JSON.parse(json);
    const item = feed.items[0];
    expect(item.id).toBe('art-1');
    expect(item.title).toBe('Custom Chairs Guide');
    expect(item.url).toContain('/article/custom-chairs-guide');
    expect(item.summary).toBe('Everything you need to know about custom chairs.');
    expect(item.content_html).toContain('custom chairs are crafted');
    expect(item.date_published).toBe('2026-04-07T10:00:00.000Z');
    expect(item.authors).toEqual([{ name: 'Max' }]);
    expect(item.tags).toEqual(['chairs', 'guide']);
  });

  it('omits optional fields when null', () => {
    const json = generateJSONFeed(config, items);
    const feed = JSON.parse(json);
    const item = feed.items[1];
    expect(item.authors).toBeUndefined();
    expect(item.tags).toBeUndefined();
  });

  it('handles empty items', () => {
    const json = generateJSONFeed(config, []);
    const feed = JSON.parse(json);
    expect(feed.items).toHaveLength(0);
  });
});
