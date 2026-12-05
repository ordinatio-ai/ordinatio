// The checks every public request passes before it runs, in an order that
// keeps the cost of a refused one as small as it can be.

import { cmsError } from '../errors';
import { json, type CmsHandler } from './guarded';
import type { HandlerContext } from './guarded';
import type { CmsPublicHost, CmsPublicSite } from './public-host';

export interface PublicHandlerSpec {
  /** Refuses a request that is wrong on its face, before any database work. */
  validate?: (request: Request) => Response | null;
  /** The bucket a visitor's requests are counted in. Left out, no limit. */
  bucket?: string;
  /** What the caller is told when the handler fails unexpectedly. */
  failure: { code: string; message: string };
}

export interface PublicHandlerContext<Site extends CmsPublicSite> {
  request: Request;
  site: Site;
  note: HandlerContext['note'];
}

function isResponse(value: unknown): value is Response {
  const candidate = value as { status?: unknown; headers?: { get?: unknown } } | null;
  return typeof candidate?.status === 'number' && typeof candidate.headers?.get === 'function';
}

/**
 * Order: the global switch (no database), the request's own validity, the
 * visitor's limit, the site, the site's own switch, then the handler. A
 * scraper therefore pays for a site lookup only after passing the cheap checks.
 */
export function guardedPublic<Site extends CmsPublicSite>(
  host: CmsPublicHost<Site>,
  spec: PublicHandlerSpec,
  run: (context: PublicHandlerContext<Site>) => Promise<Response>,
): CmsHandler {
  const disabled = (): Response => json({ error: 'CMS is disabled' }, { status: 503 });

  return async request => {
    const note: HandlerContext['note'] = (level, message, context = {}, error) => {
      try {
        const entry = { ...context, route: `${request.method} ${new URL(request.url).pathname}` };
        if (level === 'error') host.log?.error(message, entry, error);
        else host.log?.[level](message, entry);
      } catch (logFailure) {
        console.error('[@ordinatio/cms] the host log refused a notice', message, logFailure);
      }
    };

    try {
      if (host.isEnabled && (await host.isEnabled()) !== true) return disabled();

      const invalid = spec.validate?.(request);
      if (invalid) return invalid;

      if (spec.bucket && host.limit) {
        const tooMany: unknown = await host.limit(request, spec.bucket);
        if (tooMany !== null) {
          if (isResponse(tooMany)) return tooMany;
          throw new TypeError('limit() must return a Response or null');
        }
      }

      const site = await host.resolveSite(request);
      if (!site) return json({ error: 'Site not found' }, { status: 404 });
      // An empty or missing site id would make every query unfiltered and
      // serve all sites' rows, so a site that cannot name itself is a host
      // fault, answered as one.
      const { organizationId, name, storage } = site as Partial<typeof site>;
      if (typeof organizationId !== 'string' || organizationId.trim() === '' || typeof name !== 'string' || typeof storage !== 'object' || storage === null) {
        throw new TypeError('resolveSite() must return a site with a non-empty organizationId, a name and storage, or null');
      }
      if (host.isEnabled && (await host.isEnabled(site)) !== true) return disabled();

      return await run({ request, site, note });
    } catch (error) {
      const failure = cmsError(spec.failure.code, { error: error instanceof Error ? error.message : String(error) });
      note('error', spec.failure.message, { code: failure.code, ref: failure.ref }, error instanceof Error ? error : undefined);
      return json({ error: spec.failure.message, code: failure.code, ref: failure.ref }, { status: 500 });
    }
  };
}

