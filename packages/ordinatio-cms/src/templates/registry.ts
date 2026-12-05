// ===========================================
// CMS TEMPLATES — TEMPLATE REGISTRY
// ===========================================
// In-memory registry for template definitions.
// The active theme registers its templates here.
// The SSG builder calls getTemplate() to resolve
// a CmsView.template string into a definition.
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import type { TemplateDefinition, TemplateCategory, SectionSlotDefault, ThemeConfig } from './types';
import { standardDocumentWrapper } from './presets/document-wrapper';
import { asCmsStorage } from '../storage/as-storage';
import { assertSectionTransitionDefaults } from './section-transitions/render';

/**
 * The slug every launch template ships under. PLACEHOLDER NAME: Max picks
 * the real collection brand in roadmap Phase 3 — rename HERE (one constant;
 * the literal appears nowhere else) and have Phase 3's CmsTemplateCollection
 * seed import this constant (no seed or DB row exists yet — the table
 * shipped empty in cms Task #2).
 */
export const LAUNCH_COLLECTION_SLUG = 'collection-one';

// Read-only code registry populated once at import time by theme activation —
// identical on every serverless instance, never written per-request
// (audit-ok: not the rate-limiter incident class).
const templates = new Map<string, TemplateDefinition>();

/**
 * Register a template definition. activateTheme() calls this for each of a
 * theme's templates; a host may also call it for templates of its own.
 */
export function registerTemplate(template: TemplateDefinition): void {
  // Runtime half of the collection contract (the compiler is the other
  // half): an empty string satisfies `collection: string` but would make
  // the template invisible to collection grouping — refuse it loudly,
  // with a ref (Rule 8 — import-time throws get diagnostics too).
  if (!template.collection) {
    throw new ModuleError(cmsError('CMS_307', { templateId: template.id }));
  }
  if (templates.has(template.id)) {
    throw new ModuleError(cmsError('CMS_308', { templateId: template.id }));
  }
  // A default section transition with a word that is not on the list (CMS_352).
  assertSectionTransitionDefaults(template.sectionTransitions, { templateId: template.id });
  templates.set(template.id, template);
}

/**
 * Get a template by ID. Returns null if not found.
 */
export function getTemplate(id: string): TemplateDefinition | null {
  return templates.get(id) ?? null;
}

/**
 * List all registered templates.
 */
export function listTemplates(): TemplateDefinition[] {
  return [...templates.values()];
}

/**
 * List templates filtered by category.
 */
export function listTemplatesByCategory(category: TemplateCategory): TemplateDefinition[] {
  return [...templates.values()].filter(t => t.category === category);
}

/**
 * Get the count of registered templates.
 */
export function getTemplateCount(): number {
  return templates.size;
}

/**
 * Clear all registered templates. Theme activation rebuilds the registry
 * through this; tests use it for isolation.
 */
export function clearTemplateRegistry(): void {
  templates.clear();
}

// ===========================================
// CUSTOM TEMPLATES (Batch 11, Task #148 — Self-Service Template Capture)
// ===========================================
// A second, ADDITIVE tier alongside the code registry above, which is left
// completely untouched (zero behavior change for any existing caller —
// getTemplate/listTemplates stay synchronous and global). Custom templates
// are org-scoped rows in CmsCustomTemplate, read async at the specific call
// sites that need them (Task #149's route) rather than folded into the
// existing sync getTemplate() — see the plan's own FFF-2 for why forcing
// async through the whole call graph for two new call sites isn't worth it.
// ===========================================

interface CustomTemplateRow {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  category: string;
  collection: string;
  defaultSections: unknown;
  defaultTheme: unknown;
}

interface CustomTemplatePrismaLike {
  cmsCustomTemplate: {
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<CustomTemplateRow | null>;
    findMany: (args: { where: { organizationId: string } }) => Promise<CustomTemplateRow[]>;
  };
}

/**
 * Convert a CmsCustomTemplate DB row into a TemplateDefinition-shaped
 * object — `documentWrapper` is always `standardDocumentWrapper` (every one
 * of the 9 code-registered presets already uses the same shared function
 * with zero exceptions, confirmed by direct read; Json couldn't store a
 * function anyway). `gallery` is synthesized, not stored — the picker API
 * doesn't serve it to the UI today (confirmed by direct read of
 * apps/web/src/app/api/cms/templates/route.ts) and every existing preset's
 * own `thumbnailSvg` is already an empty placeholder in practice, so adding
 * a DB column for a field nothing currently consumes would be speculative.
 */
export function customTemplateRowToDefinition(row: CustomTemplateRow): TemplateDefinition {
  // Json has no runtime type guarantee — found by independent review
  // (WorldClass round 1): an earlier draft cast row.defaultSections straight
  // to SectionSlotDefault[] with zero validation, while the gallery field
  // 3 lines below it DID defensively check Array.isArray() on that same
  // untrusted value — an inconsistent guard on two consumers of the same
  // source. Fail loud here instead: a malformed row is a genuine data
  // problem (there's no write path yet in this task that could have
  // produced one honestly — Task #149's route must validate shape on write
  // — but this read path must not blindly trust it forever after either).
  if (!Array.isArray(row.defaultSections)) {
    throw new ModuleError(cmsError('CMS_341', { templateId: row.id, organizationId: row.organizationId }));
  }
  const defaultSections = row.defaultSections as SectionSlotDefault[];
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    category: row.category as TemplateCategory,
    collection: row.collection,
    defaultSections,
    defaultTheme: row.defaultTheme as ThemeConfig,
    gallery: {
      thumbnailSvg: '',
      tagline: row.description ?? row.name,
      tags: [],
      includedSections: defaultSections.map((s) => s.component),
      suggestedColorSchemes: [],
    },
    documentWrapper: standardDocumentWrapper,
  };
}

/**
 * Get one org's custom template by id. Returns null if not found OR if it
 * belongs to a different org — org-scoped at the query itself (never a
 * fetch-then-check), matching this schema's established fail-closed
 * convention for every other org-scoped lookup.
 */
export async function getCustomTemplate(
  db: unknown,
  organizationId: string,
  id: string,
): Promise<TemplateDefinition | null> {
  const prisma: CustomTemplatePrismaLike = asCmsStorage(db);
  const row = await prisma.cmsCustomTemplate.findFirst({ where: { id, organizationId } });
  return row ? customTemplateRowToDefinition(row) : null;
}

/**
 * List all of an org's custom templates.
 *
 * Task #168 finding: once this started feeding the real "New Page" picker
 * (`resolveTemplateCandidates`, below), a single malformed row (e.g.
 * `defaultSections` not an array — `customTemplateRowToDefinition`'s own
 * CMS_341 throw) used to fail this WHOLE call, which previously only broke
 * an offline ops script but now takes the picker down for every one of an
 * org's templates, including the 9 good code-registered ones that have
 * nothing to do with the bad row. Skips (never silently — a console.warn,
 * same escape hatch `renderer.ts`'s own unregistered-template fallback
 * already uses, since this package has no injected logger) a row that
 * fails conversion rather than letting it take the rest down with it.
 * `getCustomTemplate` (singular, a point lookup by a specific id) is
 * deliberately NOT given this same leniency — asking for ONE template and
 * getting a silently-different one back would be worse than a loud throw.
 */
export async function listCustomTemplates(db: unknown, organizationId: string): Promise<TemplateDefinition[]> {
  const prisma: CustomTemplatePrismaLike = asCmsStorage(db);
  const rows = await prisma.cmsCustomTemplate.findMany({ where: { organizationId } });
  const definitions: TemplateDefinition[] = [];
  for (const row of rows) {
    try {
      definitions.push(customTemplateRowToDefinition(row));
    } catch (error) {
      console.warn(
        `[@ordinatio/cms] Custom template "${row.id}" (org ${organizationId}) failed to load — ` +
          `${error instanceof Error ? error.message : String(error)}. Skipped; every other ` +
          'template (code-registered and custom) is unaffected.'
      );
    }
  }
  return definitions;
}

/**
 * Resolve the FULL structural-matching candidate pool for one org: every
 * code-registered launch-collection template PLUS this org's own custom
 * templates (Batch 11, Task #154), so a page can report a match against
 * EITHER tier, not just the code one. Wired into `scripts/
 * verify-page-template-match.ts` and `scripts/backfill-page-templates.ts`
 * (both read-only, retroactively CLASSIFYING an already-existing page's
 * structure) AND — as of Task #168, 2026-10-13 — into the two routes that
 * actually SCAFFOLD a brand-new page: `GET /api/cms/templates` (the real
 * "New Page" picker) and `POST /api/cms/views` (the real page-creation
 * route) both now resolve through this merged pool, so a captured custom
 * template can genuinely be selected to start a new page from. This
 * closes the capture→reuse gap Task #153's whole-mechanism review found
 * (`.autocode/modules/cms/tasks.md` Task #168, `debt.md` CMS-153-1).
 *
 * A plain concat, not a Map merge — `listTemplates()`'s ids are short,
 * hand-picked slugs ('home', 'default', ...); `CmsCustomTemplate` ids are
 * cuids, so a real collision is not realistically possible. Even if one
 * ever did occur, `classifyAgainstTemplates`'s own `exactMatches` dedup
 * (`template-structure-match.ts`, the `new Set(...)` call building
 * `exactMatches` — by id) already protects the one place a caller-visible
 * effect of a duplicate id could show up.
 *
 * With zero custom templates (the common case for any org that has never
 * used Task #150/#151's capture mechanism), this returns a list that is
 * identical in content AND ORDER to `listTemplates()` alone, with the
 * (always-empty) custom tier appended — the code tier is never filtered,
 * reordered, or otherwise altered by this function.
 */
export async function resolveTemplateCandidates(
  db: unknown,
  organizationId: string,
): Promise<TemplateDefinition[]> {
  const customTemplates = await listCustomTemplates(db, organizationId);
  return [...listTemplates(), ...customTemplates];
}
