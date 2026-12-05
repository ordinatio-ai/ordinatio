// ===========================================
// RESOLVE STATIC FIELD — a WORDS-tier field (e.g. `heading`) that must be
// read correctly regardless of which of THREE real shapes `ctx.data` has.
// ===========================================
// A section whose primary content is a list (article-list, faq-accordion)
// commonly also carries a single static field like `heading` that sits
// ALONGSIDE the list, not inside it. That field can legitimately reach the
// render function in three different shapes, and a naive
// `(ctx.data ?? ctx.props).heading` read is only correct for one of them:
//
// 1. Freshly-added, uncustomized slot (the SECTION_DEFAULTS path —
//    apps/web/src/lib/cms/section-defaults.ts, written into
//    `dataSource.config` at creation by POST .../slots): `ctx.data`
//    resolves to a real, non-array OBJECT carrying both the heading AND
//    the list together, e.g. `{heading: 'From the Journal', items: [...]}`.
//    The field lives ON ctx.data here — ctx.props is `{}` at this point
//    (no props set yet), so falling through to ctx.props would miss it.
// 2. A real `artifact_list`/`artifact` resolved dataSource, or a
//    seed/editor-authored static list-only dataSource (no separate
//    heading wired into the SAME config): `ctx.data` resolves to a bare
//    ARRAY. An array never has a meaningful `.heading` — the field lives
//    on `ctx.props` instead (a sibling static prop set alongside the list
//    dataSource, e.g. `props: {heading: 'Required Reading'}`).
// 3. No dataSource at all (a plain static slot, or a live-linked preset's
//    resolved look⊕words): `ctx.data` is null/undefined — the field lives
//    on `ctx.props`, same as case 2.
//
// Reading `ctx.data` unconditionally (case 1 only) silently loses the
// field whenever a list dataSource is used WITHOUT also bundling heading
// into that same object (cases 2/3) — the bug `article-list`/
// `faq-accordion` both shipped with originally. Reading `ctx.props`
// unconditionally (a tempting "just fix case 2/3" patch) silently loses
// the field for every brand-new SECTION_DEFAULTS-shaped slot (case 1) —
// the regression an earlier, narrower fix attempt introduced here before
// an independent review caught it against the real SECTION_DEFAULTS data,
// not just the two data shapes that happened to be tested by hand.
//
// The one genuinely safe rule: an OBJECT ctx.data (cases 1) is checked
// first; an ARRAY or absent ctx.data (cases 2/3) falls through to
// ctx.props. Never checked the other way around — ctx.props is never
// preferred over a real object ctx.data, since case 1's whole point is
// that the field is NOT yet on ctx.props at that stage.
// ===========================================
// DEPENDS ON: nothing (pure function)
// USED BY: article.ts (renderArticleList), faq.ts (renderFaq)
// ===========================================

export function resolveStaticField(
  data: unknown,
  props: Record<string, unknown>,
  key: string
): unknown {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const fromData = (data as Record<string, unknown>)[key];
    if (fromData !== undefined && fromData !== null) return fromData;
  }
  return props[key];
}
