// The CMS's public handlers: what a deployment serves to visitors who have
// signed in to nothing. Mounted like the editing API's, but with a host that
// names a site rather than a person.
//
//   const publicCms = createCmsPublicApi({ resolveSite: () => siteFromConfig() });
//
//   // Next.js: app/api/cms/ai/route.ts
//   export const GET = (request: Request) => publicCms.ai.serve(request);

import { serveAiEndpoint } from './ai';
import { serveFeed } from './feeds';
import type { CmsPublicHost, CmsPublicSite } from './public-host';

export type { CmsPublicHost, CmsPublicSite } from './public-host';

export function createCmsPublicApi<Site extends CmsPublicSite = CmsPublicSite>(host: CmsPublicHost<Site>) {
  return {
    ai: { serve: serveAiEndpoint(host) },
    feeds: { serve: serveFeed(host) },
  };
}

export type CmsPublicApi = ReturnType<typeof createCmsPublicApi<CmsPublicSite>>;
