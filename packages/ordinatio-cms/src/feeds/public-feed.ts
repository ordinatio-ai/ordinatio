// The site's public feed: its published content and published posts as one
// list, newest first, rendered as RSS or JSON Feed.

import type { CmsStorage } from '../storage/types';
import { sanitizeBodyHtml } from '../templates/sanitize-body-html';
import { countPublishedPostsAtOtherSites, getPublisherFeedItems } from '../publisher/publish-site-index';
import type { FeedItem } from './feed-generator';

export interface FeedItemWithUrl extends FeedItem {
  url: string;
}

export interface PublicFeedConfig {
  title: string;
  description: string;
  siteUrl: string;
  feedUrl: string;
  language: string;
}

/** The address of a piece of content: the site, its type in lower case, its slug. */
export function buildArtifactFeedUrl(contentType: string, slug: string, siteUrl: string): string {
  return `${siteUrl}/${contentType.toLowerCase()}/${slug}`;
}

/** The address of a post: the site and the route the post was published at. */
export function buildPublisherFeedUrl(route: string, siteUrl: string): string {
  return `${siteUrl}${route.startsWith('/') ? route : `/${route}`}`;
}

export function mergeFeedItems(artifacts: FeedItemWithUrl[], posts: FeedItemWithUrl[], maxItems: number): FeedItemWithUrl[] {
  return [...artifacts, ...posts]
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, maxItems);
}

export function buildJsonFeedBody(config: PublicFeedConfig, items: FeedItemWithUrl[]) {
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: config.title,
    description: config.description,
    home_page_url: config.siteUrl,
    feed_url: config.feedUrl,
    language: config.language,
    items: items.map(item => ({
      id: item.id,
      title: item.title,
      url: item.url,
      summary: item.summary,
      content_html: item.bodyHtml === null ? null : sanitizeBodyHtml(item.bodyHtml),
      date_published: item.publishedAt,
      date_modified: item.updatedAt,
      tags: item.tags.length > 0 ? item.tags : undefined,
    })),
  };
}

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function buildRssFeedXml(config: PublicFeedConfig, items: FeedItemWithUrl[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `  <title>${escapeXml(config.title)}</title>`,
    `  <description>${escapeXml(config.description)}</description>`,
    `  <link>${escapeXml(config.siteUrl)}</link>`,
    `  <language>${config.language}</language>`,
    `  <atom:link href="${escapeXml(config.feedUrl)}" rel="self" type="application/rss+xml" />`,
  ];
  for (const item of items) {
    lines.push('  <item>');
    lines.push(`    <title>${escapeXml(item.title)}</title>`);
    lines.push(`    <link>${escapeXml(item.url)}</link>`);
    lines.push(`    <guid isPermaLink="true">${escapeXml(item.url)}</guid>`);
    lines.push(`    <pubDate>${new Date(item.publishedAt).toUTCString()}</pubDate>`);
    if (item.summary) lines.push(`    <description>${escapeXml(item.summary)}</description>`);
    for (const tag of item.tags) lines.push(`    <category>${escapeXml(tag)}</category>`);
    lines.push('  </item>');
  }
  lines.push('</channel>', '</rss>');
  return lines.join('\n');
}

type ArtifactRow = {
  id: string; title: string; slug: string; contentType: string; summary: string | null; authorId: string | null;
  publishedAt: Date; updatedAt: Date; tags: string[]; versions: Array<{ bodyHtml: string | null }>;
};

/**
 * The newest 50 of the site's verified content and of its published posts,
 * each with its address, merged into one list of at most 50. `contentType`
 * is the caller's filter; posts are all articles, so any other type sees none.
 * `warn` is told about posts that exist under another site id and so cannot
 * appear here.
 */
export async function fetchMergedFeedItems(
  storage: CmsStorage,
  organizationId: string,
  contentType: string | undefined,
  siteUrl: string,
  resolveAsset: (assetId: string) => string,
  warn: (message: string, context: Record<string, unknown>) => void,
): Promise<FeedItemWithUrl[]> {
  const where: Record<string, unknown> = { status: 'VERIFIED', publishedAt: { not: null }, organizationId };
  if (contentType) where.contentType = contentType;

  const includePosts = !contentType || contentType === 'ARTICLE';
  const [artifacts, posts, otherSiteCount] = await Promise.all([
    storage.cmsArtifact.findMany<ArtifactRow>({
      where,
      orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
      take: 50,
      include: { versions: { orderBy: { version: 'desc' }, take: 1, select: { bodyHtml: true } } },
    }),
    includePosts ? getPublisherFeedItems(storage, organizationId, organizationId, resolveAsset) : Promise.resolve([]),
    includePosts ? countPublishedPostsAtOtherSites(storage, organizationId, organizationId) : Promise.resolve(0),
  ]);

  if (otherSiteCount > 0) {
    warn(`${otherSiteCount} PUBLISHED Publisher post(s) exist for this organization under a DIFFERENT siteId — this feed only serves siteId === organizationId and will NOT include them.`, { organizationId, otherSiteCount });
  }

  const fromArtifacts: FeedItemWithUrl[] = artifacts.map(artifact => ({
    id: artifact.id,
    title: artifact.title,
    slug: artifact.slug,
    contentType: artifact.contentType,
    summary: artifact.summary,
    bodyHtml: artifact.versions[0]?.bodyHtml ?? null,
    authorName: artifact.authorId,
    publishedAt: artifact.publishedAt.toISOString(),
    updatedAt: artifact.updatedAt.toISOString(),
    tags: artifact.tags,
    url: buildArtifactFeedUrl(artifact.contentType, artifact.slug, siteUrl),
  }));
  const fromPosts: FeedItemWithUrl[] = posts.map(post => ({ ...post, url: buildPublisherFeedUrl(post.slug, siteUrl) }));
  return mergeFeedItems(fromArtifacts, fromPosts, 50);
}
