// ===========================================
// WHOLE-PAGE STRUCTURAL MATCH (Batch 11 — Whole-Page Template Protection)
// ===========================================
// A `TemplateDefinition`'s `defaultSections` names an ordered list of
// sections, some `required`. This module is the pure predicate everything
// else in Batch 11 reuses: given a page's actual slot-component sequence and
// a template, does the page still contain every required section, correctly
// componented, in the right relative order?
//
// Three deliberate scope limits (all load-bearing, not oversights):
//   - REQUIRED SECTIONS ARE A FLOOR, NOT A CEILING. Extra, non-required
//     components interspersed anywhere never trigger a violation — a page
//     can always grow optional sections freely. Only a `required: true`
//     `defaultSections` entry is checked.
//   - IDENTITY IS BY `component`, NOT `slotName`. `slotName` is a per-view
//     label (unique within one `CmsView`, often auto-generated); `component`
//     is the actual section renderer, the thing that gives a page its real
//     structural shape. A required entry is "present" if its `component`
//     string appears anywhere in the actual list — `slotName` is carried
//     through into violations purely for a human-readable message.
//   - A COMPONENT REQUIRED MORE THAN ONCE IN ONE TEMPLATE COUNTS AS ONE
//     REQUIREMENT. Found by independent review (WorldClass round 1): without
//     this, a duplicate `required: true` entry for the same component could
//     make `indexOf()` return the same actual index for both entries, which
//     fed a nonsensical "X appears before X" out-of-order violation instead
//     of either a correct pass or an honest missing-required report.
//     Deduplicated up front so the floor-not-ceiling semantics stay correct
//     no matter how a template's `defaultSections` is authored.
//
// USED BY: scripts/verify-page-template-match.ts (Task #140, read-only
//   verification against real pages), and the write-time guard wired into
//   upsertWebsiteView() + the live editor's slots route (Tasks #143/#144).
// ===========================================

import type { TemplateDefinition } from './types';

export interface MissingRequiredSectionViolation {
  type: 'missing-required';
  /** The template's own slotName for this required section (for messages). */
  slotName: string;
  /** The component id that's missing from the actual slot list entirely. */
  component: string;
}

export interface OutOfOrderViolation {
  type: 'out-of-order';
  /** The required component found AFTER one that should follow it. */
  component: string;
  /** The required component it's supposed to come after, per the template. */
  expectedAfter: string;
}

export type StructuralViolation = MissingRequiredSectionViolation | OutOfOrderViolation;

export interface TemplateStructureMatchResult {
  matches: boolean;
  /** Empty when matches is true. Missing-required always precedes out-of-order. */
  violations: StructuralViolation[];
}

/**
 * Compare a page's actual, ordered slot-component sequence against one
 * template's required structural skeleton. Pure — no I/O, no DB.
 *
 * Duplicates: if the same `component` appears more than once in a template's
 * required list, it is deduplicated to ONE requirement (see the file header)
 * before matching — presence/order then uses that component's FIRST
 * occurrence in `rawComponents` (a floor check, not an exact-count check).
 *
 * Order check: uses a running "furthest required index confirmed so far"
 * comparison, not an adjacent-pair comparison — this matters for 3+ required
 * sections, where an adjacent-only comparison can under-report. Example: with
 * required order A,B,C,D and actual positions B=10,C=1,D=2, an adjacent-pair
 * check only ever compares D(2) to its immediate predecessor C(1) and misses
 * that D is ALSO out of place relative to B(10); the running-max version
 * below flags both C and D against B, the real violating baseline — a
 * violating entry never updates the running max, so later entries keep
 * comparing against the last genuinely-in-order one.
 */
export function compareSlotsToTemplate(
  rawComponents: string[],
  template: TemplateDefinition,
): TemplateStructureMatchResult {
  const seenComponents = new Set<string>();
  const required = template.defaultSections.filter((section) => {
    if (!section.required || seenComponents.has(section.component)) return false;
    seenComponents.add(section.component);
    return true;
  });

  const positions = required.map((section) => ({
    section,
    index: rawComponents.indexOf(section.component),
  }));

  const violations: StructuralViolation[] = [];

  for (const { section, index } of positions) {
    if (index === -1) {
      violations.push({
        type: 'missing-required',
        slotName: section.slotName,
        component: section.component,
      });
    }
  }

  const present = positions.filter((p) => p.index !== -1);
  let maxConfirmedIndex = -1;
  let maxConfirmedComponent: string | null = null;
  for (const { section, index } of present) {
    if (index < maxConfirmedIndex) {
      violations.push({
        type: 'out-of-order',
        component: section.component,
        expectedAfter: maxConfirmedComponent!,
      });
    } else {
      maxConfirmedIndex = index;
      maxConfirmedComponent = section.component;
    }
  }

  return { matches: violations.length === 0, violations };
}

/**
 * Render a StructuralViolation list as plain-language lines, one per
 * violation — matching `assertNoSilentPresetDetachment`'s own "name the
 * route, slot, and current preset" convention. Never a generic failure.
 */
export function describeStructuralViolations(violations: StructuralViolation[]): string[] {
  return violations.map((v) => {
    if (v.type === 'missing-required') {
      return `Required section "${v.slotName}" (component "${v.component}") is missing.`;
    }
    return `Required section "${v.component}" appears before "${v.expectedAfter}", which the template requires it to follow.`;
  });
}

export interface TemplateClassification {
  /** Every registered template id this page's structure exactly satisfies. */
  exactMatches: string[];
  /** Set only when exactMatches is empty and at least one candidate existed. */
  closestTemplateId: string | null;
  closestViolations: string[];
}

/**
 * Does this template have at least one required section? A template with
 * NONE matches ANY actual sequence by `compareSlotsToTemplate`'s own honest,
 * documented design (no discriminating signal) — exported so every caller
 * that needs to exclude such templates (`classifyAgainstTemplates` below,
 * and `scripts/verify-page-template-match.ts`'s own disclosure line) shares
 * ONE definition instead of two independently-written copies that could
 * silently drift.
 */
export function hasRequiredSection(template: TemplateDefinition): boolean {
  return template.defaultSections.some((section) => section.required);
}

/**
 * Classify a page's actual component sequence against a set of candidate
 * templates — the shared triage logic behind Task #140's verify script (and
 * any future caller needing the same exact/ambiguous/no-match shape).
 *
 * Templates with ZERO required sections are excluded as candidates (see
 * `hasRequiredSection`) — found by independent review: counting such a
 * template toward "exact match" here would spuriously mark every real page
 * ambiguous, defeating this triage's entire purpose. The predicate itself is
 * left alone — a reusable pure function shouldn't silently drop a caller-
 * supplied template — this exclusion is this function's own job.
 *
 * `exactMatches` is deduplicated by template id as a defensive measure — the
 * real registry (`registry.ts`) is Map-keyed by id so this can't happen in
 * production today, but a caller passing a hand-built `templates` array
 * (as every test in this file does) could otherwise report one template
 * twice as if it were two genuinely different matches.
 */
export function classifyAgainstTemplates(
  rawComponents: string[],
  templates: TemplateDefinition[],
): TemplateClassification {
  const candidates = templates.filter(hasRequiredSection);

  const results = candidates.map((template) => ({
    template,
    result: compareSlotsToTemplate(rawComponents, template),
  }));

  const exactMatches = [...new Set(results.filter((r) => r.result.matches).map((r) => r.template.id))];

  if (exactMatches.length > 0 || results.length === 0) {
    return { exactMatches, closestTemplateId: null, closestViolations: [] };
  }

  const closest = results.reduce((best, current) =>
    current.result.violations.length < best.result.violations.length ? current : best,
  );

  return {
    exactMatches: [],
    closestTemplateId: closest.template.id,
    closestViolations: describeStructuralViolations(closest.result.violations),
  };
}
