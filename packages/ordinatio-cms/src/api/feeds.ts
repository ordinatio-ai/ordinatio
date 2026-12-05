// The site's feed, as RSS or JSON Feed. Public, no sign-in.

import { fetchMergedFeedItems, buildJsonFeedBody, buildRssFeedXml } from '../feeds/public-feed';
import { CONTENT_TYPES } from '../types';
import { json, type CmsHandler } from './guarded';
import { guardedPublic } from './public-guarded';
import type { CmsPublicHost, CmsPublicSite } from './public-host';

const CACHE = 'public, max-age=3600, s-maxage=3600';
const defaultAssetUrl = (assetId: string): string => `/api/cms/assets/${assetId}`;

export function serveFeed<Site extends CmsPublicSite>(host: CmsPublicHost<Site>): CmsHandler {
  const formatOf = (request: Request): string => new URL(request.url).searchParams.get('format') || 'rss';
  // Trimmed before it is tested and stripped of a trailing slash: the
  // addresses below are built by joining, so a slash left on would put a
  // double one in every item.
  const siteUrl = (): string => (host.siteUrl?.() ?? '').trim().replace(/\/+$/, '');

  return guardedPublic(
    host,
    {
      // The format is written into the feed's own address, so it is one of
      // two values, checked before any database work.
      validate: request => {
        const format = formatOf(request);
        return format === 'rss' || format === 'json'
          ? null
          : json({ error: `Invalid format '${format}'. Use 'rss' or 'json'`, code: 'INVALID_FORMAT' }, { status: 400 });
      },
      bucket: 'cms-public-feeds',
      failure: { code: 'CMS_248', message: 'Failed to generate feed' },
    },
    async ({ request, site, note }) => {
      const format = formatOf(request);
      const contentType = new URL(request.url).searchParams.get('type') || undefined;
      // The type lands in an enum column: a value outside the list would
      // reach the database and come back a 500.
      if (contentType && !(CONTENT_TYPES as readonly string[]).includes(contentType)) {
        return json({ error: `Invalid type '${contentType}'. Use one of: ${CONTENT_TYPES.join(', ')}`, code: 'INVALID_TYPE' }, { status: 400 });
      }

      const base = siteUrl();
      const items = await fetchMergedFeedItems(site.storage, site.organizationId, contentType, base, host.assetUrl ?? defaultAssetUrl, (message, context) => note('warn', message, context));
      // The title follows the site: a name written into the feed would show
      // one business's name on another's.
      const config = {
        title: site.name,
        description: `News and updates from ${site.name}`,
        siteUrl: base,
        feedUrl: `${base}/api/cms/feeds?format=${format}`,
        language: 'en-us',
      };

      if (format === 'json') {
        return json(buildJsonFeedBody(config, items), { headers: { 'Content-Type': 'application/feed+json', 'Cache-Control': CACHE } });
      }
      return new Response(buildRssFeedXml(config, items), { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': CACHE } });
    },
  );
}
