// ===========================================
// CMS FEATURE FLAGS (Rule 4)
// ===========================================
// Every CMS capability can be toggled off.
// Consumer passes active flags; functions check
// before executing. Defaults: all enabled.
// ===========================================

export const CMS_FEATURES = {
  /** Master toggle — disables entire CMS module */
  CMS_ENABLED: 'CMS_ENABLED',
  /** Auto-create a new version on every artifact update */
  CMS_AUTO_VERSION: 'CMS_AUTO_VERSION',
  /** Enable verification workflow (DRAFT→PROPOSED→VERIFIED) */
  CMS_VERIFICATION: 'CMS_VERIFICATION',
  /** Enable staleness monitoring and auto-marking */
  CMS_FRESHNESS_MONITORING: 'CMS_FRESHNESS_MONITORING',
  /** Enable agent-generated content proposals */
  CMS_AGENT_PROPOSALS: 'CMS_AGENT_PROPOSALS',
  /** Enable AI communication endpoints (/ai/*) */
  CMS_AI_ENDPOINTS: 'CMS_AI_ENDPOINTS',
  /** Enable RSS/JSON feed generation */
  CMS_FEEDS: 'CMS_FEEDS',
  /** Enable static site generation */
  CMS_SSG: 'CMS_SSG',
} as const;

export type CmsFeatureFlag = (typeof CMS_FEATURES)[keyof typeof CMS_FEATURES];

/** Default flags — all enabled */
export const CMS_DEFAULT_FLAGS: Record<string, boolean> = {
  [CMS_FEATURES.CMS_ENABLED]: true,
  [CMS_FEATURES.CMS_AUTO_VERSION]: true,
  [CMS_FEATURES.CMS_VERIFICATION]: true,
  [CMS_FEATURES.CMS_FRESHNESS_MONITORING]: true,
  [CMS_FEATURES.CMS_AGENT_PROPOSALS]: true,
  [CMS_FEATURES.CMS_AI_ENDPOINTS]: true,
  [CMS_FEATURES.CMS_FEEDS]: true,
  [CMS_FEATURES.CMS_SSG]: true,
};

/**
 * Check if a feature is enabled.
 * Falls back to default (enabled) if flag not present.
 */
export function isFeatureEnabled(
  flag: CmsFeatureFlag,
  flags?: Record<string, boolean>
): boolean {
  if (!flags) return CMS_DEFAULT_FLAGS[flag] ?? true;
  return flags[flag] ?? CMS_DEFAULT_FLAGS[flag] ?? true;
}

/**
 * Guard that throws if CMS is disabled.
 * Call at the top of any public CMS function.
 */
export function requireCmsEnabled(flags?: Record<string, boolean>): void {
  if (!isFeatureEnabled(CMS_FEATURES.CMS_ENABLED, flags)) {
    throw new Error('CMS module is disabled. Enable CMS_ENABLED feature flag.');
  }
}
