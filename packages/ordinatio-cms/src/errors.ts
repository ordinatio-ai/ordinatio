// ===========================================
// @ordinatio/cms — ERROR REGISTRY (Rule 8)
// ===========================================
// Re-exports all error registries and provides
// the v2 enhanced builder with timestamped refs.
// Split into: schema-errors, artifact-errors,
// verification-errors (Rule 1: small files).
// ===========================================
// CODES: CMS_100-CMS_163 (schema 100-111, artifact 120-133 + versions
// 150-156, assets 160-163), CMS_170 (dependencies), CMS_200-CMS_221,
// CMS_230-CMS_239, CMS_240-CMS_245, CMS_246-CMS_273 + CMS_VIEW_TEMPLATE_UNKNOWN
// (route errors, split by route family across route-errors.ts,
// view-route-errors.ts, and variation-route-errors.ts — next free: see the
// marker in errors/route-errors.ts), CMS_300-CMS_330, CMS_331-CMS_337 +
// CMS_FAQ_NOT_FOUND + CMS_FAQ_REORDER_NOT_FOUND (faq-route-errors.ts, Tasks #111/#112)
// ===========================================

export type { CmsErrorDef } from './errors/types';
export type { ErrorDiagnosis } from './errors/types';
export { SCHEMA_ERRORS } from './errors/schema-errors';
export { ARTIFACT_ERRORS } from './errors/artifact-errors';
export { VERIFICATION_ERRORS } from './errors/verification-errors';
export { PRESET_ERRORS } from './errors/preset-errors';
export { SSG_ERRORS } from './errors/ssg-errors';
export { PAGE_TEMPLATE_ERRORS } from './errors/page-template-errors';
export { ASSET_ERRORS } from './errors/asset-errors';
export { ROUTE_ERRORS } from './errors/route-errors';
export { VIEW_ROUTE_ERRORS } from './errors/view-route-errors';
export { VARIATION_ROUTE_ERRORS } from './errors/variation-route-errors';
export { ASSET_ROUTE_ERRORS } from './errors/asset-route-errors';
export { PUBLIC_ROUTE_ERRORS } from './errors/public-route-errors';
export { DEPENDENCY_ERRORS } from './errors/dependency-errors';
export { PUBLISHER_ERRORS } from './publisher/errors';
export { FAQ_ROUTE_ERRORS } from './errors/faq-route-errors';
export { GLOBAL_SECTION_ROUTE_ERRORS } from './errors/global-section-route-errors';
export { STORAGE_ERRORS } from './errors/storage-errors';
export { API_ERRORS } from './errors/api-errors';

import { createModuleError } from '@ordinatio/errors';
import type { CmsErrorDef } from './errors/types';
import type { ErrorDefinition, ErrorRegistry } from '@ordinatio/errors';
import { SCHEMA_ERRORS } from './errors/schema-errors';
import { ARTIFACT_ERRORS } from './errors/artifact-errors';
import { VERIFICATION_ERRORS } from './errors/verification-errors';
import { PRESET_ERRORS } from './errors/preset-errors';
import { SSG_ERRORS } from './errors/ssg-errors';
import { PAGE_TEMPLATE_ERRORS } from './errors/page-template-errors';
import { ASSET_ERRORS } from './errors/asset-errors';
import { ROUTE_ERRORS } from './errors/route-errors';
import { VIEW_ROUTE_ERRORS } from './errors/view-route-errors';
import { VARIATION_ROUTE_ERRORS } from './errors/variation-route-errors';
import { ASSET_ROUTE_ERRORS } from './errors/asset-route-errors';
import { PUBLIC_ROUTE_ERRORS } from './errors/public-route-errors';
import { DEPENDENCY_ERRORS } from './errors/dependency-errors';
import { TEMPLATE_ERRORS } from './templates/errors';
import { PUBLISHER_ERRORS } from './publisher/errors';
import { FAQ_ROUTE_ERRORS } from './errors/faq-route-errors';
import { GLOBAL_SECTION_ROUTE_ERRORS } from './errors/global-section-route-errors';
import { STORAGE_ERRORS } from './errors/storage-errors';
import { API_ERRORS } from './errors/api-errors';

// Merged registry for builder lookups
export const CMS_ERRORS: Record<string, CmsErrorDef> = {
  ...SCHEMA_ERRORS,
  ...ARTIFACT_ERRORS,
  ...VERIFICATION_ERRORS,
  ...PRESET_ERRORS,
  ...SSG_ERRORS,
  ...PAGE_TEMPLATE_ERRORS,
  ...ASSET_ERRORS,
  ...ROUTE_ERRORS,
  ...VIEW_ROUTE_ERRORS,
  ...VARIATION_ROUTE_ERRORS,
  ...ASSET_ROUTE_ERRORS,
  ...PUBLIC_ROUTE_ERRORS,
  ...DEPENDENCY_ERRORS,
  ...TEMPLATE_ERRORS,
  ...PUBLISHER_ERRORS,
  ...FAQ_ROUTE_ERRORS,
  ...GLOBAL_SECTION_ROUTE_ERRORS,
  ...STORAGE_ERRORS,
  ...API_ERRORS,
};

// CmsErrorDef is the registry-authoring shape: structured {step,check}
// diagnosis (exported as ErrorDiagnosis) and the low/medium/high/critical
// severity vocabulary. The canonical ErrorRegistry requires flat diagnosis
// strings and critical/error/warning/info. TRANSLATE — never cast: a cast
// lets {step,check} objects flow into ModuleError.diagnosis (typed readonly
// string[]), so every consumer that renders or joins diagnosis (dashboard
// error boundary, activity-feed metadata) prints "[object Object]".
// Shape divergence tracked in .autocode/debt.md CMS-9.
const SEVERITY_TO_CANONICAL: Record<CmsErrorDef['severity'], ErrorDefinition['severity']> = {
  low: 'info',
  medium: 'warning',
  high: 'error',      // canonical 'error' is what shouldNotifyUser() keys on
  critical: 'critical',
};

function toErrorRegistry(defs: Record<string, CmsErrorDef>): ErrorRegistry {
  return Object.fromEntries(
    Object.entries(defs).map(([code, def]) => [
      code,
      {
        code: def.code,
        description: def.description,
        severity: SEVERITY_TO_CANONICAL[def.severity],
        recoverable: def.recoverable,
        diagnosis: def.diagnosis.map(d => `${d.step} — ${d.check}`),
        file: def.file,
        function: def.function,
      } satisfies ErrorDefinition,
    ])
  );
}

let _cmsError: ReturnType<typeof createModuleError> | null = null;

export function cmsError(code: string, context?: Record<string, unknown>) {
  if (!_cmsError) {
    _cmsError = createModuleError('CMS', toErrorRegistry(CMS_ERRORS));
  }
  return _cmsError(code, context);
}

/**
 * True when `error` IS the throw carrying this code's ref — i.e. its
 * message starts with `[CMS_xxx-`. Every cms helper throws
 * `[${ref}] ${description}` so the anchored prefix is the identity test.
 * This exists to kill the `error.message.includes('CMS_xxx')` idiom:
 * a substring match also fires on a WRAPPED error whose text merely
 * embeds the code (`[CMS_153-ref] Failed…: [CMS_150-ref] …`), mis-routing
 * catch passthroughs. Anchoring to the start cannot.
 */
export function hasCmsRef(error: unknown, code: string): boolean {
  return error instanceof Error && error.message.startsWith(`[${code}-`);
}

/**
 * Extract the leading `[CODE-TIMESTAMP]` ref from a helper-thrown error so
 * callers (routes) can surface the ORIGINAL diagnostic ref in their
 * response body instead of minting a second, disconnected one. Anchored to
 * the message start for the same reason as hasCmsRef — a wrapped error's
 * embedded refs must not match. Returns null for non-ref-coded errors.
 */
export function extractCmsRef(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const match = error.message.match(/^\[(CMS_[A-Z0-9_]+-\d{8}T\d{6})\]/);
  return match ? match[1] : null;
}
