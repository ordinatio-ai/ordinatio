// What the CMS asks of a host for the parts of a site anyone may read, with no
// sign-in.

import type { CmsStorage } from '../storage/types';
import type { CmsLogger } from './host';

/** The one site a deployment serves, and where its content is kept. */
export interface CmsPublicSite {
  storage: CmsStorage;
  organizationId: string;
  /** The site's own name, shown as its title and identity. */
  name: string;
  /** The site's free-form settings (a public description, an industry). */
  settings: Record<string, unknown>;
}

/**
 * A host for requests that carry no identity. The site is the host's to
 * choose, from its own configuration: if a request could name it, one site's
 * visitors could read another's content under the first site's address.
 */
export interface CmsPublicHost<Site extends CmsPublicSite = CmsPublicSite> {
  /** The site this deployment serves, or null when there is none (answered 404). */
  resolveSite(request: Request): Promise<Site | null>;
  /**
   * Whether the CMS is on. Asked twice: first with no site, as a global
   * switch that costs no database work and holds during an outage; then with
   * the site, so a site that switched itself off is not kept live by the
   * global default. Only `true` counts as on. Left out, everything is on.
   */
  isEnabled?(site?: Site): boolean | Promise<boolean>;
  /** Return a Response to turn a visitor away as too frequent, or null. Asked before any site lookup. Left out, no limit. */
  limit?(request: Request, bucket: string): Promise<Response | null>;
  /** The address the site is served from, used in what the CMS publishes about it. */
  siteUrl?(): string;
  /** The address an uploaded asset is shown from. Left out, `/api/cms/assets/<id>`. */
  assetUrl?(assetId: string): string;
  /** Where unexpected failures and notices are reported. */
  log?: CmsLogger;
}

// no-test-ok — types only.
