// ===========================================
// CMS TEMPLATE PERF BUDGETS (Task #70)
// ===========================================
// Turns two already-computed-but-never-enforced numbers into a real,
// checkable budget: critical-css.ts has computed an `overBudget` boolean
// since this file's own original build, but nothing anywhere ever reads
// it — renderPage's own buildCriticalCSS call destructures only
// `{ css, bytes: criticalCssBytes }`, discarding `overBudget` entirely.
// This module is the first real consumer: renders every REGISTERED
// template with its own `defaultSections` (the same "layout recipe" the
// template author declared, not a synthetic empty page — critical CSS
// depends only on WHICH section types are present, not their content, so
// `data`/`props` can stay null) and classifies both budgets against the
// real, measured output.
//
// PER-TEMPLATE BUDGETS, NOT ONE FLAT NUMBER (recalibrated 2026-07-27,
// Task #70 — a real, load-bearing finding, not a design choice made in
// isolation): critical-css.ts's own CSS_BUDGET_BYTES (15KB, "Budget: <15KB
// per page") was set early in this engine's life — apparently before the
// the reference section family (5 visually rich, CSS-heavy sections shipped
// Jul 9) existed. Measuring the REAL registered templates as they exist
// today: `default` = 26.7KB (1.7x over 15KB), `hub` = 330KB (22x over),
// `spoke-article` = 250KB (16x over). This is not a bug in the measurement
// or the templates — hub/spoke-article deliberately use several rich
// sections, and a flat 15KB ceiling was simply never recalibrated as the
// engine grew. Max's own framing, confirmed before building this: budgets
// should be "a real backstop against future growth from today's actual
// baseline, not a number nobody has ever met" — so each template gets its
// OWN budget, calibrated with ~20-30% headroom over its real measured
// size today. A template not explicitly listed gets the conservative
// FALLBACK_BUDGET (matching `default`'s own tier) until a human
// deliberately adds a wider entry for a legitimately richer template —
// growth must be a reviewed decision, never silently inherited from a
// richer sibling (the same philosophy as this package's error-registry
// "NEXT FREE CODE" claiming convention).
// ===========================================
// DEPENDS ON: ./registry (listTemplates), ./renderer (renderPage), ../ssg/builder (PageData)
// USED BY: scripts/check-perf-budgets.ts (packages/ordinatio-cms) — the CLI
//   entry point scripts/perf-budget-gate.sh (repo root) invokes
// ===========================================

import { listTemplates } from './registry';
import { renderPage } from './renderer';
import type { PageData } from '../ssg/builder';
import type { PageSlot } from '../ssg/global-sections';

export interface TemplateBudget {
  criticalCssBudgetBytes: number;
  htmlBudgetBytes: number;
}

// Calibrated 2026-07-27 against this task's own real measurement of each
// template's current output (see the file header for the full story).
// Headroom percentages below are against the MEASURED bytes at
// calibration time, not a moving target — re-measure and re-justify if a
// template's own content legitimately grows.
const TEMPLATE_BUDGETS: Record<string, TemplateBudget> = {
  // Recalibrated 2026-09-26 — measured 36,140 / 38,563 bytes at THIS
  // calibration, over the prior 35,000-byte critical-CSS budget by ~1.1KB
  // (the HTML budget wasn't yet failing, but had drifted down to only
  // ~3.7% headroom — recalibrating both together, not just the one
  // currently failing, matches this file's own stated policy: growth must
  // be a reviewed, paired decision, not a narrow patch that leaves one
  // number healthy and the other quietly thin).
  //
  // CORRECTED (independent review caught the original version of this
  // comment blaming the wrong cause): the growth is NOT from the 2 new
  // homepage sections (scatter-reveal, next-steps-grid) — this template's
  // own `defaultSections` (presets/default.ts) never included either of
  // them, verified directly; `measureTemplate()` only renders a
  // template's static defaultSections recipe, so those 2 sections
  // contribute exactly 0 bytes to this specific number. The real cause,
  // confirmed by substituting the old vs. new file in isolation: the
  // same day's `footer.ts` changes (new contact column + heavier CSS).
  // ~24-25% headroom over today's real measurement, same target range as
  // every other entry below.
  //
  // DISCLOSED, NOT FIXED — a real, PRE-EXISTING structural gap this
  // recalibration surfaced but does not close: the actual live
  // homepage of the first site is NOT built from this "default" template's recipe
  // at all — it's a custom-composed CmsView (navigation, hero-feature,
  // product-grid, photo-split-reveal, client-story, scatter-reveal,
  // faq-feature, next-steps-grid, footer) with several CSS-heavy reference design
  // sections. Measured directly: that real composition's critical CSS is
  // ~345,000 bytes — closer to the `hub`/`spoke-article` tier below than
  // to this one, and this gate has NO mechanism that measures a real
  // page's actual slot composition at all, only each registered
  // template's own static, generic defaultSections recipe (see this
  // file's header). So this specific gate has never protected, and still
  // does not protect, the real homepage from CSS growth — a separate,
  // larger gap than the one this recalibration was built to close, filed
  // here rather than silently left implied-covered.
  default: { criticalCssBudgetBytes: 45_000, htmlBudgetBytes: 48_000 },
  // measured 398,415 / 404,740 bytes (~5% / ~4% headroom). The FAQ topic tabs added
  // 7,064 to each, because every feature section carries the shared feature CSS.
  hub: { criticalCssBudgetBytes: 420_000, htmlBudgetBytes: 420_000 },
  // Recalibrated 2026-10-07 — the parallax-portrait-duo one-image/
  // zero-image fix (Canvas Construction recreation task) grew that
  // section's registered CSS by 4,308 bytes (measured directly: diffed
  // the parallaxPortraitDuoCSS constant's own string length against
  // origin/main — new one-image/no-image/900px-breakpoint modifier
  // rules plus their documentation comments). spoke-article's own
  // defaultSections (presets/spoke-article.ts) includes
  // 'parallax-portrait-duo' exactly once, so that growth applies once
  // here, not multiplied — confirmed via direct grep of the preset's
  // includedSections array. Measured at this calibration: 301,254 /
  // 305,577 bytes (both over the prior 300,000-byte budget by ~1.3KB /
  // ~5.6KB). Recalibrated to 370,000 for both — ~22.8%/~21.1% headroom
  // over today's real measurement, same ~20-30% target range as every
  // other entry in this file.
  'spoke-article': { criticalCssBudgetBytes: 370_000, htmlBudgetBytes: 370_000 },
  // Calibrated 2026-10-07 — new templates (Batch 10, Tasks #134-137),
  // first real measurement at registration time via measureTemplate()
  // (renders each template's own `defaultSections` with null props —
  // real registered-component CSS weight, not inflated by any real
  // page's actual content), no prior budget to compare against.
  // RE-VERIFIED against the actual final committed code (a round-1
  // independent review caught the first version of these comments citing
  // numbers ~1,681 bytes off a live re-run — traced to measuring before
  // a later same-task edit; these are a direct `measureTemplate()` output
  // paste, not hand-adjusted) — see each entry's own comment for the
  // exact command-equivalent figures. ~25% headroom over each real
  // measurement, same target range as every other entry here.
  // measured 376,139 / 383,122 bytes — ~24.96%/~25.29% headroom
  home: { criticalCssBudgetBytes: 470_000, htmlBudgetBytes: 480_000 },
  // measured 163,153 / 165,685 bytes — ~25.65%/~23.73% headroom
  about: { criticalCssBudgetBytes: 205_000, htmlBudgetBytes: 205_000 },
  // measured 112,012 / 113,835 bytes — ~24.99%/~23.0% headroom. This is
  // the `text-asset` component's own registered CSS weight only — the
  // real Contact page's large base64 location-map image (loaded via
  // loadContactMapImageDataUri() in the host's seed script, read
  // from scripts/hero-images/contact-location-map.svg, ~128KB encoded)
  // lives in page content, not component CSS, so it plays no part in
  // this measurement and this budget does not need to account for it.
  contact: { criticalCssBudgetBytes: 140_000, htmlBudgetBytes: 140_000 },
  // measured 187,801 / 192,175 bytes — ~25.13%/~24.89% headroom
  'hub-alternate': { criticalCssBudgetBytes: 235_000, htmlBudgetBytes: 240_000 },
  // blog-home/blog-post are deliberately NOT given explicit entries here —
  // measured 31,453/33,373 and 31,732/33,601 bytes respectively, both
  // comfortably within FALLBACK_BUDGET's 45,000/48,000 (~30%/31% and
  // ~29%/30% headroom) — single-section pages genuinely don't need a
  // wider tier. Listed here, not silently omitted, so a future reader
  // sees this was measured and decided, not forgotten.
};

// Any template not explicitly listed above gets this conservative budget —
// matching `default`'s own tier — until a human explicitly adds a wider
// entry. See file header for why this must never silently widen.
export const FALLBACK_BUDGET: TemplateBudget = { criticalCssBudgetBytes: 45_000, htmlBudgetBytes: 48_000 };

export function budgetForTemplate(templateId: string): TemplateBudget {
  return TEMPLATE_BUDGETS[templateId] ?? FALLBACK_BUDGET;
}

export interface TemplateBudgetResult {
  templateId: string;
  criticalCssBytes: number;
  criticalCssBudgetBytes: number;
  criticalCssOverBudget: boolean;
  htmlBytes: number;
  htmlBudgetBytes: number;
  htmlOverBudget: boolean;
}

/**
 * Pure classification (Rule 15): given already-measured byte counts,
 * decide pass/fail against the template's OWN budget. Split out from the
 * rendering/measurement step below so the classification logic itself is
 * directly unit-testable with synthetic values — no template registry, no
 * renderer, no I/O — matching this task's own acceptance criterion ("fails
 * on a synthetic over-budget fixture... passes on an in-budget one").
 */
export function classifyBudget(
  templateId: string,
  criticalCssBytes: number,
  htmlBytes: number,
): TemplateBudgetResult {
  const budget = budgetForTemplate(templateId);
  return {
    templateId,
    criticalCssBytes,
    criticalCssBudgetBytes: budget.criticalCssBudgetBytes,
    criticalCssOverBudget: criticalCssBytes > budget.criticalCssBudgetBytes,
    htmlBytes,
    htmlBudgetBytes: budget.htmlBudgetBytes,
    htmlOverBudget: htmlBytes > budget.htmlBudgetBytes,
  };
}

/**
 * Renders a template with its OWN default-sections layout recipe (never a
 * synthetic empty page — a template with zero sections would trivially
 * pass any CSS budget, defeating the point) and measures the real output.
 * `data`/`props` are null: buildCriticalCSS only depends on which section
 * TYPES are present (sectionIds), never their content, so the data-free
 * render's CRITICAL-CSS byte count is identical to what a fully-populated
 * real page would produce — that half of the measurement is exact.
 *
 * DISCLOSED LIMITATION (Task #70, WorldClass finding — read before trusting
 * htmlBytes for anything beyond a structural floor): the HTML-SIZE half of
 * the measurement is NOT exact the same way. A null-content skeleton omits
 * every section's real prose/data (e.g. `spoke-article`'s actual article
 * body text, a hub's real card copy) — real page HTML will always be
 * LARGER than `htmlBytes` reports here, sometimes substantially so for
 * content-heavy templates. `htmlBudgetBytes` in TEMPLATE_BUDGETS is
 * calibrated against this skeleton measurement, not real content, so it
 * catches structural bloat (more/heavier sections) but cannot catch "this
 * one page's actual copy is unusually long" — that would need a per-page
 * check against real, published content, which this function does not do.
 */
export function measureTemplate(templateId: string): TemplateBudgetResult {
  const template = listTemplates().find((t) => t.id === templateId);
  if (!template) {
    throw new Error(`measureTemplate: no registered template with id "${templateId}"`);
  }

  const slots: PageSlot[] = template.defaultSections.map((s, index) => ({
    name: s.slotName,
    component: s.component,
    data: null,
    props: null,
    sortOrder: index,
  }));

  const pageData: PageData = {
    route: `/__perf-budget-check__/${templateId}`,
    title: 'Perf budget check',
    description: null,
    template: templateId,
    metadata: null,
    slots,
    publishedAt: null,
    builtAt: new Date(0).toISOString(),
    // A synthetic budget-check page has no real CmsView to source a
    // page-level CSS override from.
    customCss: null,
  };

  const rendered = renderPage(pageData);
  const htmlBytes = new TextEncoder().encode(rendered.html).length;
  return classifyBudget(templateId, rendered.criticalCssBytes, htmlBytes);
}

/** Measures every registered template. Never throws on one template's
 * failure to render — a template whose defaultSections reference an
 * unregistered section renders through the fallback template path
 * (renderer.ts's own documented behavior) rather than crashing, so this
 * function's contract is "measure everything," not "abort on first
 * surprise." */
export function measureAllTemplates(): TemplateBudgetResult[] {
  return listTemplates().map((t) => measureTemplate(t.id));
}
