// ===========================================
// CMS STATIC SITE BUILDER — Static Config → Data
// ===========================================
// staticConfigToData converts a static dataSource config into slot data.
// Split out of ./builder (Task #79/W18C, Rule 1) specifically to break the
// builder.ts ↔ resolve-data-source.ts module-level cycle: resolveDataSource
// (./resolve-data-source) needs this function, and buildPageData
// (./builder) needs resolveDataSource — leaving this function in builder.ts
// meant resolve-data-source.ts had to import back from builder.ts, a real
// cycle Rule 3 (Layers Down Only) forbids regardless of whether it happens
// to be safe at module-eval time.
// ===========================================
// DEPENDS ON: (nothing — pure function, zero imports)
// USED BY: ./builder (re-export), ./resolve-data-source, ./preview
// ===========================================

/**
 * Convert a static dataSource config into slot data.
 * Page creation stamps every slot with {type:'static', config:{}} — an empty
 * config means "no data source", NOT "the data is {}". Returning {} would
 * shadow the slot's real props downstream (.autocode/debt.md CMS-4, both
 * occurrences). Shared by buildPageData (SSG, via resolveDataSource) and
 * buildPreviewPageData (./preview.ts) so the two render paths can never
 * disagree about this rule.
 */
export function staticConfigToData(
  config: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  const c = config ?? {};
  return Object.keys(c).length > 0 ? c : null;
}
