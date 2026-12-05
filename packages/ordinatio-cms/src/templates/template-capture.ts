// ===========================================
// TEMPLATE CAPTURE SERVICE (Batch 11, Task #148 — Self-Service Template Capture)
// ===========================================
// The structural half of "turn this page into a template": given a page's
// real, ordered {slotName, component} list, build the defaultSections a new
// TemplateDefinition needs. Pure — no I/O, no DB, no Prisma. The caller
// (Task #149's route) supplies the real slot list and persists the result;
// this module never reads or writes anything itself.
//
// Two deliberate design calls (both load-bearing, matching Task #142's own
// structural-match predicate, not duplicating its reasoning):
//   - expectedDataSource is NEVER guessed. Each captured component's section
//     is already registered (`getSection()`) with its own authoritative
//     `expectedDataSource` — this reads that, the single source of truth,
//     rather than re-deriving or hardcoding a second copy that could drift.
//   - Every captured section defaults to `required: true` — the safe floor.
//     A human (the dashboard review step, Task #150) or an agent, confirming
//     with the owner, loosens specific sections afterward. Capturing nothing
//     as optional by default means the new template genuinely represents
//     what the real page has today, not a guess about what's "probably
//     optional."
//
// A component that isn't a real registered section fails the WHOLE capture
// loudly (no partial template, matching this module's own established
// fail-closed convention) rather than silently dropping it or guessing an
// expectedDataSource.
//
// USED BY: apps/web/src/app/api/cms/custom-templates/route.ts (Task #149 —
//   the one real route both the dashboard "Save as Template" button and the
//   cms_capture_page_as_template agent tool call).
// ===========================================

import { getSection } from './sections/types';
import type { SectionSlotDefault } from './types';

export interface CapturedSlot {
  /** The real page's own slot label (CmsViewSlot.slotName). */
  slotName: string;
  /** The real registered section id (CmsViewSlot.component). */
  component: string;
}

export interface UnregisteredComponentFailure {
  type: 'unregistered-component';
  slotName: string;
  component: string;
}

export interface DuplicateSlotNameFailure {
  type: 'duplicate-slot-name';
  slotName: string;
}

export interface EmptySlotsFailure {
  type: 'empty-slots';
}

export type CaptureFailure = UnregisteredComponentFailure | DuplicateSlotNameFailure | EmptySlotsFailure;

export type CaptureResult =
  | { ok: true; defaultSections: SectionSlotDefault[] }
  | { ok: false; failures: CaptureFailure[] };

/**
 * Build a template's defaultSections from a page's real, ordered slot list.
 * All-or-nothing: if ANY component isn't a real registered section, OR two
 * slots share the same slotName, the whole capture fails (every failure
 * reported, not just the first) and nothing is returned to persist —
 * matching this module's established fail-closed convention
 * (compareSlotsToTemplate, upsertWebsiteView's own guards) rather than
 * silently dropping the bad slot and capturing a template that doesn't
 * actually match the page it claims to.
 *
 * Duplicate-slotName check: a REAL page's CmsViewSlot rows can never have
 * this (CmsViewSlot.@@unique([viewId, slotName]) enforces it at the DB), so
 * this can't happen when the caller passes a genuinely live page's slots —
 * but found by independent review (WorldClass round 1): this function is
 * also the direct target of the future cms_capture_page_as_template agent
 * tool, which could in principle construct or receive a malformed slot
 * list. Checked here, not assumed safe by the caller's own convention.
 */
export function captureSlotsAsSections(slots: CapturedSlot[]): CaptureResult {
  // A page with zero sections produces a template nobody can tell apart from
  // "capture worked but the page happened to be empty" versus "the caller
  // sent the wrong page" — refuse loudly rather than minting a template with
  // an empty defaultSections array. Checked HERE, the single real caller
  // (both the dashboard dialog and the agent tool go through this same
  // function), not re-implemented per call site — the dashboard dialog's own
  // client-side disable-when-empty guard stays as a UX nicety, not the only
  // enforcement.
  if (slots.length === 0) {
    return { ok: false, failures: [{ type: 'empty-slots' }] };
  }

  const failures: CaptureFailure[] = [];
  const defaultSections: SectionSlotDefault[] = [];
  const seenSlotNames = new Set<string>();

  for (const slot of slots) {
    if (seenSlotNames.has(slot.slotName)) {
      failures.push({ type: 'duplicate-slot-name', slotName: slot.slotName });
      continue;
    }
    seenSlotNames.add(slot.slotName);

    const registration = getSection(slot.component);
    if (!registration) {
      failures.push({ type: 'unregistered-component', slotName: slot.slotName, component: slot.component });
      continue;
    }
    defaultSections.push({
      slotName: slot.slotName,
      component: slot.component,
      expectedDataSource: registration.meta.expectedDataSource,
      required: true,
    });
  }

  if (failures.length > 0) {
    return { ok: false, failures };
  }
  return { ok: true, defaultSections };
}

/**
 * Render CaptureFailure[] as plain-language lines — matching
 * describeStructuralViolations' own established convention. Never a generic
 * failure; names the exact slot and component that couldn't be captured.
 */
export function describeCaptureFailures(failures: CaptureFailure[]): string[] {
  return failures.map((f) => {
    if (f.type === 'empty-slots') {
      return 'This page has no sections — there is nothing to capture into a template.';
    }
    if (f.type === 'duplicate-slot-name') {
      return `Slot "${f.slotName}" appears more than once — each section needs its own unique name to be captured into a template.`;
    }
    return `Section "${f.slotName}" uses component "${f.component}", which isn't a registered section — it can't be captured into a template.`;
  });
}
