// A report of what is installed and wired, for a person or an AI that has just
// been handed this package and needs to know what it can do here.

import type { CmsFeature } from './api/host';
import { CMS_FEATURES } from './api/host';
import { createCmsApi } from './api';
import { createCmsPublicApi } from './api/public-index';
import { asCmsStorage } from './storage/as-storage';
import { findMissingStorageOperations } from './storage/postgres';
import type { CmsStorage } from './storage/types';
import { getActiveTheme } from './themes/active';
import { listTemplates } from './templates/registry';
import { listSections } from './templates/sections/types';
import { mergeSectionTransitionDefaults } from './templates/section-transitions/render';
import {
  CALM_SECTION_TRANSITIONS_IN,
  CALM_SECTION_TRANSITIONS_OUT,
  SECTION_TRANSITIONS_IN,
  SECTION_TRANSITIONS_OUT,
  SECTION_TRANSITION_IN_KEY,
  SECTION_TRANSITION_OUT_KEY,
} from './templates/section-transitions/words';
import { CMS_PACKAGE_NAME, CMS_VERSION } from './version';

export interface CmsDescription {
  package: { name: string; version: string };
  /** The file in this package written for an AI reader. */
  guide: string;
  theme: { id: string; name: string; sectionCount: number; templates: Array<{ id: string; name: string; category: string }> };
  /** Every handler a host can mount, by group, from the code itself. */
  api: { editing: Record<string, string[]>; public: Record<string, string[]> };
  /**
   * Section transitions: how a section comes in and goes out while a visitor
   * scrolls. Two fields per section, saved with the section's other fields
   * through `views.update`. Nothing moves unless a section has a pick or the
   * theme (or a template) sets a default.
   */
  sectionTransitions: {
    /** The field for how a section comes in, with every word it accepts. */
    in: { field: string; values: readonly string[] };
    /** The field for how a section goes out, with every word it accepts. */
    out: { field: string; values: readonly string[] };
    /** The only words a calm section accepts, and which sections are calm. */
    calm: { in: readonly string[]; out: readonly string[]; sections: string[] };
    /** Sections that take no transition at all (the top bar and the bottom bar). */
    never: string[];
    /** The active theme's default, if it sets one. A template's own default wins over it. */
    themeDefault: { in: string | null; out: string | null };
    /** The error code a save answers with when a word is not accepted. */
    refusedWith: string;
  };
  /** Every feature switch the package knows. Which are on is the host's `isEnabled` to say. */
  features: readonly CmsFeature[];
  /** What was learned about the storage given, if any. */
  storage: { checked: boolean; usable: boolean; missingOperations: string[]; pages: number | null };
  /** Things that will stop a site working, each with what to do about it. */
  problems: string[];
}

export interface DescribeOptions {
  /** The storage to check. Left out, the report says storage was not checked. */
  storage?: CmsStorage;
  /** The site to count pages for. Left out, pages are counted across the storage. */
  organizationId?: string;
}

const handlerNames = (groups: Record<string, Record<string, unknown>>): Record<string, string[]> =>
  Object.fromEntries(Object.entries(groups).map(([group, handlers]) => [group, Object.keys(handlers)]));

export async function describeCms(options: DescribeOptions = {}): Promise<CmsDescription> {
  const problems: string[] = [];
  const theme = getActiveTheme();
  const templates = listTemplates().map(template => ({ id: template.id, name: template.name, category: template.category }));
  const sections = listSections();
  const sectionCount = sections.length;
  const themeDefault = mergeSectionTransitionDefaults(undefined, theme.sectionTransitions);

  if (sectionCount === 0) problems.push('No sections are registered, so no page can render. Import the package root (it registers the bundled sections) before calling the handlers.');
  if (templates.length === 0) problems.push(`The active theme (${theme.id}) has no page templates, so a new page cannot be started from one. Call activateTheme() with a theme that has templates, or registerTemplate() your own.`);

  let storage: CmsDescription['storage'] = { checked: false, usable: false, missingOperations: [], pages: null };
  if (options.storage) {
    const handle = asCmsStorage(options.storage);
    const missingOperations = findMissingStorageOperations(handle);
    storage = { checked: true, usable: false, missingOperations, pages: null };
    if (missingOperations.length > 0) {
      problems.push(`The storage given lacks ${missingOperations.length} operation(s) the CMS needs (first: ${missingOperations[0]}). Build it with createFileStorage() or createPostgresStorage().`);
    } else {
      try {
        // A count is the cheapest read that fails when the tables are missing.
        const where = options.organizationId ? { organizationId: options.organizationId } : {};
        storage.pages = await handle.cmsView.count({ where });
        storage.usable = true;
      } catch (error) {
        // Short, because the report is meant to be pasted somewhere and a
        // driver's message can carry connection text.
        const reason = (error instanceof Error ? error.message : String(error)).slice(0, 200);
        problems.push(`The storage could not be read: ${reason}. With Postgres, create the tables first (npx ordinatio-cms setup-sql); with files, check the folder exists and is readable.`);
      }
    }
  }

  const refuse = async () => new Response(null, { status: 401 });
  return {
    package: { name: CMS_PACKAGE_NAME, version: CMS_VERSION },
    guide: 'AGENTS.md',
    theme: { id: theme.id, name: theme.name, sectionCount, templates },
    api: {
      editing: handlerNames(createCmsApi({ authorize: refuse }) as unknown as Record<string, Record<string, unknown>>),
      public: handlerNames(createCmsPublicApi({ resolveSite: async () => null }) as unknown as Record<string, Record<string, unknown>>),
    },
    sectionTransitions: {
      in: { field: SECTION_TRANSITION_IN_KEY, values: SECTION_TRANSITIONS_IN },
      out: { field: SECTION_TRANSITION_OUT_KEY, values: SECTION_TRANSITIONS_OUT },
      calm: {
        in: CALM_SECTION_TRANSITIONS_IN,
        out: CALM_SECTION_TRANSITIONS_OUT,
        sections: sections.filter(section => section.transitions === 'calm').map(section => section.id),
      },
      never: sections.filter(section => section.transitions === 'none').map(section => section.id),
      themeDefault: { in: themeDefault.in ?? null, out: themeDefault.out ?? null },
      refusedWith: 'CMS_279',
    },
    features: CMS_FEATURES,
    storage,
    problems,
  };
}
