// The site as a program can read it: who it is, what it publishes, what kinds
// of thing it knows about, and what changed lately. Public, no sign-in.

import { asCmsStorage } from '../storage/as-storage';
import { json, type CmsHandler } from './guarded';
import { guardedPublic } from './public-guarded';
import type { CmsPublicHost, CmsPublicSite } from './public-host';

const INDEX_PAGE_SIZE = 500;
const UPDATES_PAGE_SIZE = 100;
const ENDPOINTS = ['identity', 'index', 'knowledge-pack', 'updates'] as const;
const CACHE = { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' };

type Event = { id: string; toStatus: string; entityType: string; entityId: string; reason: string | null; createdAt: Date };

export function serveAiEndpoint<Site extends CmsPublicSite>(host: CmsPublicHost<Site>): CmsHandler {
  const query = (request: Request) => new URL(request.url).searchParams;
  return guardedPublic(
    host,
    {
      // An unknown endpoint is refused before any site lookup.
      validate: request => {
        const endpoint = query(request).get('endpoint') || 'identity';
        return (ENDPOINTS as readonly string[]).includes(endpoint)
          ? null
          : json({ error: 'Unknown endpoint. Use: identity, index, knowledge-pack, or updates' }, { status: 400 });
      },
      // `since` gives this endpoint a cache key for every moment in time, so
      // caching alone does not bound what a visitor can make the database do.
      bucket: 'cms-public-ai',
      failure: { code: 'CMS_249', message: 'Failed to serve AI endpoint' },
    },
    async ({ request, site }) => {
      const storage = asCmsStorage(site.storage);
      const { organizationId } = site;
      const params = query(request);
      const endpoint = params.get('endpoint') || 'identity';
      const generatedAt = new Date().toISOString();

      switch (endpoint) {
        case 'identity': {
          // Two settings keys are supported, with plain fallbacks so the
          // answer stays honest when a site has set neither.
          const description = typeof site.settings.publicDescription === 'string' ? site.settings.publicDescription : `Published content and structured knowledge from ${site.name}`;
          const industry = typeof site.settings.industry === 'string' ? site.settings.industry : undefined;
          return json({
            name: site.name,
            description,
            url: (host.siteUrl?.() ?? '').trim(),
            type: 'business',
            ...(industry ? { industry } : {}),
            capabilities: ['structured-knowledge', 'entity-facts', 'content-feeds', 'knowledge-pack', 'update-tracking'],
            lastUpdated: generatedAt,
          }, { headers: CACHE });
        }

        case 'index': {
          // Bounded, with real totals and a validated offset, so "has more"
          // can be walked to the end rather than being a dead end.
          const raw = params.get('offset');
          const offset = raw === null ? 0 : Number(raw);
          if (!Number.isInteger(offset) || offset < 0) {
            return json({ error: `Invalid offset '${raw}' — must be a non-negative integer`, code: 'INVALID_OFFSET' }, { status: 400 });
          }
          const [views, pagesTotal, artifacts, contentTotal] = await Promise.all([
            storage.cmsView.findMany<Record<string, unknown>>({
              where: { status: 'VERIFIED', organizationId },
              orderBy: { route: 'asc' },
              select: { route: true, title: true, template: true, publishedAt: true },
              skip: offset,
              take: INDEX_PAGE_SIZE,
            }),
            storage.cmsView.count({ where: { status: 'VERIFIED', organizationId } }),
            storage.cmsArtifact.findMany<Record<string, unknown>>({
              where: { status: 'VERIFIED', organizationId },
              orderBy: { publishedAt: 'desc' },
              select: { id: true, title: true, slug: true, contentType: true, publishedAt: true, tags: true },
              skip: offset,
              take: INDEX_PAGE_SIZE,
            }),
            storage.cmsArtifact.count({ where: { status: 'VERIFIED', organizationId } }),
          ]);
          return json({
            version: '1.0',
            generatedAt,
            offset,
            pages: views,
            content: artifacts,
            pagesTotal,
            contentTotal,
            hasMorePages: pagesTotal > offset + views.length,
            hasMoreContent: contentTotal > offset + artifacts.length,
          }, { headers: CACHE });
        }

        case 'knowledge-pack': {
          const types = await storage.cmsSchemaType.findMany<{ slug: string; label: string; description: string | null; kind: string; fields: unknown }>({
            where: { isActive: true, organizationId },
            orderBy: { label: 'asc' },
          });
          const totalPublished = await storage.cmsArtifact.count({ where: { status: 'VERIFIED', organizationId } });
          return json({
            version: '1.0',
            generatedAt,
            entityTypes: types.map(type => ({
              slug: type.slug,
              label: type.label,
              description: type.description,
              kind: type.kind,
              fields: typeof type.fields === 'string' ? JSON.parse(type.fields) : type.fields,
            })),
            contentSummary: { totalPublished },
          }, { headers: CACHE });
        }

        default: {
          const since = params.get('since');
          // A date that does not parse would reach the database as an invalid
          // one and come back a 500: caller error is a 400.
          let sinceDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          if (since) {
            const parsed = new Date(since);
            if (Number.isNaN(parsed.getTime())) {
              return json({ error: 'Invalid since parameter — must be an ISO-8601 date (e.g. 2026-01-01T00:00:00Z)', code: 'INVALID_SINCE' }, { status: 400 });
            }
            sinceDate = parsed;
          }
          // Oldest first, so a poller walks forward in time and no update is
          // skipped when more than a page accrue. One extra is fetched so
          // "has more" is a fact. Resume with both nextSince and nextSinceId:
          // a time alone can loop forever when a page of events share one
          // instant, and the (time, id) pair always advances. A bare `since`
          // keeps the inclusive first-page meaning.
          const sinceId = params.get('sinceId');
          const keyset = sinceId
            ? { OR: [{ createdAt: { gt: sinceDate } }, { createdAt: sinceDate, id: { gt: sinceId } }] }
            : { createdAt: { gte: sinceDate } };
          // The keyset's only keys are OR, createdAt and id, so the spread cannot override the site beside it.
          // cms-org-scoping-gate: ok — keyset has no organizationId key
          const fetched = await storage.cmsVerificationEvent.findMany<Event>({
            // Only moves a visitor could already see the result of: a proposal or
            // draft step says content exists that is not public, and a review
            // note (reason) is internal, so neither is served.
            where: { organizationId, toStatus: { in: ['VERIFIED', 'STALE', 'DEPRECATED'] }, ...keyset },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: UPDATES_PAGE_SIZE + 1,
          });
          const hasMore = fetched.length > UPDATES_PAGE_SIZE;
          const events = hasMore ? fetched.slice(0, UPDATES_PAGE_SIZE) : fetched;
          const last = events[events.length - 1];
          return json({
            version: '1.0',
            generatedAt,
            since: sinceDate.toISOString(),
            updates: events.map(event => ({
              id: event.id,
              type: event.toStatus === 'VERIFIED' ? 'published' : event.toStatus === 'STALE' ? 'stale' : 'archived',
              entityType: event.entityType,
              entityId: event.entityId,
              timestamp: event.createdAt.toISOString(),
            })),
            hasMore,
            nextSince: hasMore ? last.createdAt.toISOString() : null,
            nextSinceId: hasMore ? last.id : null,
          }, { headers: CACHE });
        }
      }
    },
  );
}
