// Refuses an edit to a page's sections that would break the page's template.

import { fetchGlobalSections, mergeGlobalSectionComponents } from '../ssg/global-sections';
import { getCustomTemplate, getTemplate } from './registry';
import { assertStructuralMatch } from './structural-guard';
import { compareSlotsToTemplate } from './template-structure-match';

/**
 * Throws (a ModuleError with code CMS_346) when the page's order after an
 * edit would break its template, but only if the order before the edit
 * satisfied it. A page that never conformed is left alone: refusing an
 * ordinary edit because of an old state it did not cause would block all
 * editing of that page. The same goes for a template that no longer exists.
 *
 * Both lists are completed with the site's sitewide sections first, because
 * a page whose own navigation or footer row was replaced by a sitewide one
 * would otherwise look permanently incomplete, and the check would switch
 * itself off for that page on every later edit.
 */
export async function assertStructuralMatchIfCurrentlyConforms(
  storage: unknown,
  organizationId: string,
  view: { route: string; template: string },
  currentComponents: string[],
  proposedComponents: string[],
): Promise<void> {
  const template = getTemplate(view.template) ?? (await getCustomTemplate(storage, organizationId, view.template));
  if (!template) return;
  const globals = await fetchGlobalSections(storage, organizationId);
  if (!compareSlotsToTemplate(mergeGlobalSectionComponents(currentComponents, globals), template).matches) return;
  assertStructuralMatch(mergeGlobalSectionComponents(proposedComponents, globals), template, { route: view.route });
}
