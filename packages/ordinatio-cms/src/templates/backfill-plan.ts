// ===========================================
// TEMPLATE BACKFILL PLANNING (Batch 11, Task #141)
// ===========================================
// Pure decision logic for "which real pages should have CmsView.template
// set to which id" — deliberately separated from any DB I/O (the actual
// read/write lives in scripts/backfill-page-templates.ts) so the decision
// rule itself is directly, cheaply testable without a database.
//
// The rule, per Task #141's own explicit design: NEVER silently guess
// through an ambiguous or no-match page. Only a page with EXACTLY ONE
// structural exact match gets a real plan entry to write; everything else
// is surfaced with a reason, untouched.
// ===========================================

import { classifyAgainstTemplates } from './template-structure-match';
import type { TemplateDefinition } from './types';

export interface BackfillPageInput {
  /**
   * The CmsView's real primary-key id. Threaded through unchanged onto
   * every BackfillPlanEntry (see below) specifically so a DB-writing caller
   * never has to zip this array back to the plan by array index — an
   * independent review correctly flagged a positional zip as a silent-
   * desync risk on a production-write path if either array were ever
   * filtered/sorted differently in the future. Carrying the id removes
   * that risk by construction instead of asserting it at runtime.
   */
  id: string;
  route: string;
  /** The CmsView's current `template` string column value. */
  currentTemplate: string;
  /** The page's real, ordered slot components — same shape classifyAgainstTemplates expects. */
  actualComponents: string[];
}

export type BackfillAction =
  | 'update'
  | 'skip-already-correct'
  | 'skip-no-match'
  | 'skip-ambiguous';

export interface BackfillPlanEntry {
  /** Same id as the BackfillPageInput this entry was planned from. */
  id: string;
  route: string;
  currentTemplate: string;
  action: BackfillAction;
  /** Only set when action === 'update' — the one real exact-match template id. */
  newTemplate?: string;
  /** Human-readable, for every skip case — never a bare action code alone. */
  reason?: string;
}

/**
 * Plan a template backfill for a set of real pages against a candidate
 * template pool. Pure — no I/O. Reuses `classifyAgainstTemplates` (the
 * same predicate `scripts/verify-page-template-match.ts` uses) so this can
 * never drift from what that script reports as an exact match.
 */
export function planTemplateBackfill(
  pages: BackfillPageInput[],
  templates: TemplateDefinition[],
): BackfillPlanEntry[] {
  return pages.map((page) => {
    const classification = classifyAgainstTemplates(page.actualComponents, templates);

    if (classification.exactMatches.length === 1) {
      const [match] = classification.exactMatches;
      if (match === page.currentTemplate) {
        return {
          id: page.id,
          route: page.route,
          currentTemplate: page.currentTemplate,
          action: 'skip-already-correct',
          reason: `Already set to "${match}" — no write needed.`,
        };
      }
      return {
        id: page.id,
        route: page.route,
        currentTemplate: page.currentTemplate,
        action: 'update',
        newTemplate: match,
        reason: `Real structural exact match — setting template to "${match}".`,
      };
    }

    if (classification.exactMatches.length > 1) {
      return {
        id: page.id,
        route: page.route,
        currentTemplate: page.currentTemplate,
        action: 'skip-ambiguous',
        reason: `Matches ${classification.exactMatches.length} templates (${classification.exactMatches.join(', ')}) — needs a human decision, not guessed.`,
      };
    }

    const closest = classification.closestTemplateId
      ? ` Closest: "${classification.closestTemplateId}" (${classification.closestViolations.join('; ')}).`
      : '';
    return {
      id: page.id,
      route: page.route,
      currentTemplate: page.currentTemplate,
      action: 'skip-no-match',
      reason: `No registered template's required structure is satisfied.${closest}`,
    };
  });
}

export interface PlannedUpdate {
  id: string;
  route: string;
  from: string;
  to: string;
}

/**
 * Extract the real template-id writes from a plan — every 'update' entry,
 * mapped to {id, route, from, to}. Pure — no I/O. Fails loud (throws)
 * rather than silently dropping a row if an 'update' entry is ever missing
 * `newTemplate` — `planTemplateBackfill`'s own contract always sets it on
 * that action, so this guards the contract itself, not a case that can
 * honestly occur today.
 */
export function toPlannedUpdates(plan: BackfillPlanEntry[]): PlannedUpdate[] {
  return plan
    .filter((entry): entry is BackfillPlanEntry & { newTemplate: string } => {
      if (entry.action !== 'update') return false;
      if (!entry.newTemplate) {
        throw new Error(`Plan entry for "${entry.route}" has action "update" but no newTemplate — refusing to guess.`);
      }
      return true;
    })
    .map((entry) => ({ id: entry.id, route: entry.route, from: entry.currentTemplate, to: entry.newTemplate }));
}

/**
 * Compare two planned-update lists (plus their locked-route counts) for
 * exact equality — the real mechanism behind Task #141's TOCTOU closure:
 * a plan is shown to a human, confirmed, then re-computed fresh immediately
 * before the write; the write only proceeds if this returns true for the
 * original and fresh plans.
 *
 * Because every PlannedUpdate's `id` is a real, unique CmsView primary
 * key, this can only return true if the two lists describe the IDENTICAL
 * write-set — same rows, same target template, in the same order a
 * deterministic `orderBy` query would always produce for an unchanged
 * database. It cannot return a false "safe to proceed" for a genuinely
 * different write-set: any added, removed, or retargeted row breaks either
 * the length check or produces an id/target mismatch at some index.
 *
 * It CAN produce an unnecessary (safe, not incorrect) abort if an
 * unrelated page's route was renamed between the two reads, since both
 * lists are built from an `ORDER BY route ASC` query and a rename can
 * shift other entries' array positions — a disclosed, low-cost false
 * positive, never a false negative.
 */
export function plansMatch(
  a: PlannedUpdate[],
  b: PlannedUpdate[],
  lockedCountA: number,
  lockedCountB: number,
): boolean {
  return (
    a.length === b.length &&
    lockedCountA === lockedCountB &&
    a.every((entry, i) => entry.id === b[i].id && entry.to === b[i].to)
  );
}
