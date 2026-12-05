// ===========================================
// SHARED STRUCTURAL-MATCH GUARD (Batch 11, Task #142)
// ===========================================
// The one real throwing primitive Tasks #143 (upsertWebsiteView) and #144
// (the live editor's slots route) both call before they write — built once
// here so those two independently-reachable write paths can never drift
// from each other. Deliberately thin: all the actual matching logic lives
// in template-structure-match.ts's pure, already-tested predicate
// (compareSlotsToTemplate / describeStructuralViolations); this file only
// adds the throw.
//
// ERROR-CONVENTION NOTE (a deliberate choice, not an oversight): Task #142's
// own description cites assertNoSilentPresetDetachment
// (the host's seed-script preset guard) as the
// convention to match — but that citation is about MESSAGE STYLE ("name the
// route, slot, and current preset/violation in plain language"), not about
// which throw MECHANISM to use. assertNoSilentPresetDetachment's plain
// `throw new Error(...)` belongs to packages/database/scripts/, an
// app-internal script directory with no v2 error registry at all. This
// file lives inside packages/ordinatio-cms — a real @ordinatio/* package
// that already has a mandatory Rule 8 v2 registry (errors.ts) and an
// established, consistent convention for every other throw in this exact
// templates/ directory (registry.ts's CMS_307/CMS_308/CMS_341, all
// `throw new ModuleError(cmsError(code, context))`). Following THIS
// package's own convention, not a different package's, is the correct read
// of "matching" here.
//
// MESSAGE STYLE, kept genuinely dynamic (corrected after independent
// review): `ModuleError.message` is normally just the registry's static
// per-code description — fine for a code like CMS_341, whose description is
// already specific to the one thing it reports. It is NOT fine here: the
// task's own Acceptance Criteria requires the thrown error to genuinely
// name "exactly what's missing/wrong," and a caller that does the ordinary
// thing (`console.error(err.message)`, or surfacing `.message` directly)
// must not see a generic, violation-independent sentence. So the
// `OrdinatioError` object cmsError() returns is NOT thrown as-is — its
// `description` field is overridden (a plain-object spread, not a mutation
// of a readonly instance) to append the real, page-specific violation
// lines, and ONLY the enriched copy is thrown. `context.violations` still
// carries the same lines as a structured array for any caller that wants
// them separately (Task #143/#144 can log/display either). An earlier
// draft of this file cited CMS_343 (template-capture.ts's structural
// self-check) as already doing this same enrichment — that citation was
// checked directly against CMS_343's real call site
// (the capture handler, src/api/custom-templates.ts) and
// found to be FALSE: CMS_343's thrown `ModuleError` carries no `violations`
// field at all; the specifics there live only in a separate `failures`
// field on the route's hand-built JSON response, entirely outside the
// thrown error. Removed rather than left to mislead a future reader.
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { compareSlotsToTemplate, describeStructuralViolations } from './template-structure-match';
import type { TemplateDefinition } from './types';

export interface StructuralGuardContext {
  /** The page's route — named in the thrown error so a human/AI can act on it directly. */
  route: string;
}

/**
 * Throw if `actualComponents` no longer satisfies every `required: true`
 * section `template` declares (missing, wrong component, or out of
 * relative order). Never throws for extra/optional sections — the floor,
 * not a ceiling, per template-structure-match.ts's own documented design.
 *
 * The thrown `ModuleError`'s own `.message` is genuinely dynamic — it
 * includes the real violation lines, not just the registry's generic
 * CMS_346 description — so a caller that only reads `.message` still gets
 * the specifics. The same lines are also available, as a structured array,
 * on `.context.violations`.
 *
 * Pure except for the throw: makes no DB call and performs no write itself
 * — callers (Task #143/#144) are expected to call this BEFORE their own
 * write, same "throw before any write" shape as
 * assertNoSilentPresetDetachment.
 */
export function assertStructuralMatch(
  actualComponents: string[],
  template: TemplateDefinition,
  context: StructuralGuardContext,
): void {
  const result = compareSlotsToTemplate(actualComponents, template);
  if (result.matches) return;

  const violations = describeStructuralViolations(result.violations);
  const diagnostic = cmsError('CMS_346', {
    route: context.route,
    templateId: template.id,
    violations,
  });
  throw new ModuleError({
    ...diagnostic,
    description: `${diagnostic.description} ${violations.join(' ')}`,
  });
}
