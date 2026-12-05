// What a host application supplies so the CMS can serve editing requests.
// The CMS has no login of its own: it never reads a cookie, a session or a
// user table. The host answers "who is asking, and which site may they
// edit?" once per request, and everything a handler does happens inside that
// answer.

import type { CmsStorage } from '../storage/types';

/** One request's standing: the person asking and the storage holding their site. */
export interface CmsAccess {
  userId: string;
  /** The site the request may read and change. Every query is filtered by it. */
  organizationId: string;
  storage: CmsStorage;
}

/** Parts of the CMS a host can switch off. */
export const CMS_FEATURES = ['CMS_ENABLED', 'CMS_SECTION_PRESETS', 'CMS_SECTION_VARIATIONS', 'CMS_CUSTOM_TEMPLATES', 'CMS_PAGE_CUSTOM_CSS'] as const;
export type CmsFeature = (typeof CMS_FEATURES)[number];

/** How costly a request is, so a host can limit writes more tightly than reads. */
export type CmsRateKind = 'read' | 'create' | 'update' | 'delete' | 'upload';

/** What a write changed on the public site: everything (a sitewide section), or one page at an address. */
export type CmsContentChange = { scope: 'site' } | { scope: 'page'; route: string };

/**
 * Where uploaded files are kept. The CMS stores no file bytes itself: it
 * checks the file, hands it here, and keeps the address that comes back.
 */
export interface CmsAssetStore {
  /** The largest file accepted, in bytes; a host sets it to what its platform can carry. */
  maxUploadBytes: number;
  /**
   * Stores the file at the path and returns the address visitors fetch it
   * from. The address must be served with `X-Content-Type-Options: nosniff`,
   * and ideally from an origin that holds no sign-in cookies: an upload is
   * author-supplied, and an SVG is a document.
   */
  put(pathname: string, file: File, options: { contentType: string }): Promise<{ url: string }>;
  /** Removes a stored file by the address `put` returned. */
  delete(url: string): Promise<void>;
}

/** The brand colours and type a page's preview is themed with. */
export interface CmsBrandVisual {
  primaryColor?: string;
  secondaryColors?: string[];
  typography?: string;
}

/** What the host decides about the pages and sections the CMS previews. */
export interface CmsPreviewOptions<Access extends CmsAccess = CmsAccess> {
  /** The address an uploaded asset is shown from. Left out, `/api/cms/assets/<id>`. */
  assetUrl?(assetId: string): string;
  /** The origin relative links in a previewed page are resolved against. Left out, none. */
  baseUrl?(): string;
  /** The site's brand, if it keeps one. A failure here previews the page unthemed. */
  brandVisual?(access: Access): Promise<CmsBrandVisual | undefined>;
}

export interface CmsLogger {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>, error?: Error): void;
}

/**
 * `Access` lets a host carry facts of its own (a plan, a set of switches)
 * from authorize to the two questions asked after it.
 */
export interface CmsHost<Access extends CmsAccess = CmsAccess> {
  /**
   * Decide whether this request may use the CMS. Return the access it has,
   * or the Response that refuses it (401, 403, whatever the host's rules
   * say). Required: there is no default that lets a request through.
   */
  authorize(request: Request): Promise<Access | Response>;
  /** Whether a feature is on for this caller; only `true` counts as on. Leaving it out turns every feature on. */
  isEnabled?(feature: CmsFeature, access: Access): boolean | Promise<boolean>;
  /** Return a Response to turn the request away as too frequent, or null to let it through; any other answer stops the request. Leaving it out sets no limit. */
  limit?(access: Access, bucket: string, kind: CmsRateKind): Promise<Response | null>;
  /**
   * Told after a write that changes what visitors see, so a host that keeps
   * rendered pages can refresh them. If it fails, the request is answered
   * as failed: the content was saved but the site may still show the old.
   */
  contentChanged?(access: Access, change: CmsContentChange): void | Promise<void>;
  /** How previews are themed and where their assets are shown from. */
  preview?: CmsPreviewOptions<Access>;
  /** Where uploaded files are kept. Left out, uploads are answered 501. */
  assetStore?: CmsAssetStore;
  /** Where unexpected failures and handlers' notices are reported. Leaving it out sends failures to the console and drops notices. */
  log?: CmsLogger;
}

// no-test-ok — types only.
