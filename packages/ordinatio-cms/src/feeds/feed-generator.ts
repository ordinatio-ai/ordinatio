// ===========================================
// CMS FEED GENERATOR — RSS + JSON
// ===========================================
// Generates RSS 2.0 and JSON Feed 1.1 from
// published CMS artifacts, building XML and JSON
// as strings. Item bodies are cleaned on the way out.
// ===========================================

import { sanitizeBodyHtml } from '../templates/sanitize-body-html';

export interface FeedItem {
  id: string;
  title: string;
  slug: string;
  contentType: string;
  summary: string | null;
  bodyHtml: string | null;
  authorName: string | null;
  publishedAt: string;
  updatedAt: string;
  tags: string[];
}

export interface FeedConfig {
  title: string;
  description: string;
  siteUrl: string;
  feedUrl?: string;
  language?: string;
  copyright?: string;
  authorName?: string;
}

// --- RSS 2.0 ---

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generate RSS 2.0 XML feed from published artifacts.
 */
export function generateRSS(config: FeedConfig, items: FeedItem[]): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `  <title>${escapeXml(config.title)}</title>`,
    `  <description>${escapeXml(config.description)}</description>`,
    `  <link>${escapeXml(config.siteUrl)}</link>`,
    `  <language>${config.language ?? 'en-us'}</language>`,
  ];

  if (config.feedUrl) {
    lines.push(`  <atom:link href="${escapeXml(config.feedUrl)}" rel="self" type="application/rss+xml" />`);
  }
  if (config.copyright) {
    lines.push(`  <copyright>${escapeXml(config.copyright)}</copyright>`);
  }

  const latestDate = items.length > 0 ? items[0].publishedAt : new Date().toISOString();
  lines.push(`  <lastBuildDate>${new Date(latestDate).toUTCString()}</lastBuildDate>`);

  for (const item of items) {
    const itemUrl = `${config.siteUrl}/${item.contentType.toLowerCase()}/${item.slug}`;
    lines.push('  <item>');
    lines.push(`    <title>${escapeXml(item.title)}</title>`);
    lines.push(`    <link>${escapeXml(itemUrl)}</link>`);
    lines.push(`    <guid isPermaLink="true">${escapeXml(itemUrl)}</guid>`);
    lines.push(`    <pubDate>${new Date(item.publishedAt).toUTCString()}</pubDate>`);
    if (item.summary) {
      lines.push(`    <description>${escapeXml(item.summary)}</description>`);
    }
    if (item.authorName) {
      lines.push(`    <author>${escapeXml(item.authorName)}</author>`);
    }
    for (const tag of item.tags) {
      lines.push(`    <category>${escapeXml(tag)}</category>`);
    }
    lines.push('  </item>');
  }

  lines.push('</channel>');
  lines.push('</rss>');

  return lines.join('\n');
}

// --- JSON Feed 1.1 ---

/**
 * Generate JSON Feed 1.1 from published artifacts.
 * https://www.jsonfeed.org/version/1.1/
 */
export function generateJSONFeed(config: FeedConfig, items: FeedItem[]): string {
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: config.title,
    description: config.description,
    home_page_url: config.siteUrl,
    feed_url: config.feedUrl ?? `${config.siteUrl}/feeds/feed.json`,
    language: config.language ?? 'en-us',
    items: items.map(item => ({
      id: item.id,
      title: item.title,
      url: `${config.siteUrl}/${item.contentType.toLowerCase()}/${item.slug}`,
      summary: item.summary,
      content_html: item.bodyHtml === null ? null : sanitizeBodyHtml(item.bodyHtml),
      date_published: item.publishedAt,
      date_modified: item.updatedAt,
      authors: item.authorName ? [{ name: item.authorName }] : undefined,
      tags: item.tags.length > 0 ? item.tags : undefined,
    })),
  };

  return JSON.stringify(feed, null, 2);
}
