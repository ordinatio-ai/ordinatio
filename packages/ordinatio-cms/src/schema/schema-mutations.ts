// ===========================================
// CMS SCHEMA ENGINE — Mutations
// ===========================================
// Create, update, activate, and deactivate
// schema types that define entity and artifact
// structures. Schema types are the meta-layer
// that governs what content can exist.
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { CreateSchemaTypeSchema, UpdateSchemaTypeSchema, type CreateSchemaTypeInput, type UpdateSchemaTypeInput } from './schemas';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsSchemaType: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    // Slug stays a GLOBAL lookup — CmsSchemaType.slug is @unique across
    // orgs (schema truth), so the create-time uniqueness check is not
    // org-scoped.
    findUnique: (args: { where: { slug: string } }) => Promise<Record<string, unknown> | null>;
    // Id resolution is ALWAYS org-scoped (CMS-7 sibling S1-016/S2-015) —
    // the exact where shape is pinned so a bare-id lookup cannot compile.
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<Record<string, unknown> | null>;
  };
}

/**
 * Create a new schema type (entity or artifact definition).
 * Validates input, ensures slug uniqueness, increments version.
 *
 * @param organizationId — REQUIRED. Stamped onto the new row so the
 *   org-scoped id helpers below can ever match it. '' is the schema default
 *   for legacy/pre-tenant rows and extraction consumers without
 *   multi-tenancy only. Slug uniqueness remains GLOBAL (slug @unique).
 */
export async function createSchemaType(
  db: unknown,
  organizationId: string,
  input: CreateSchemaTypeInput,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let created: Record<string, unknown>;
  let createdMeta: { slug: string; kind: string; label: string; fieldCount: number };
  try {
    const validated = CreateSchemaTypeSchema.parse(input);

    // Check uniqueness
    const existing = await prisma.cmsSchemaType.findUnique({ where: { slug: validated.slug } });
    if (existing) {
      const err = cmsError('CMS_101', { slug: validated.slug });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    const schemaType = await prisma.cmsSchemaType.create({
      data: {
        slug: validated.slug,
        label: validated.label,
        description: validated.description ?? null,
        kind: validated.kind,
        fields: validated.fields,
        constraints: validated.constraints ?? null,
        isActive: true,
        version: 1,
        organizationId,
      },
    });

    created = schemaType;
    createdMeta = { slug: validated.slug, kind: validated.kind, label: validated.label, fieldCount: validated.fields.length };
  } catch (error) {
    if (hasCmsRef(error, 'CMS_101')) throw error;
    // Slim context: identifying fields + org, never the full fields array.
    const err = cmsError('CMS_100', { slug: input?.slug, kind: input?.kind, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — a failing consumer callback must
  // propagate as the CALLER's error, never as a CMS_100 write-failure.
  await callbacks?.emitEvent?.('cms.schema_created', {
    id: created.id as string,
    slug: createdMeta.slug,
    kind: createdMeta.kind,
    fieldCount: createdMeta.fieldCount,
  });

  await callbacks?.logActivity?.('CMS_SCHEMA_CREATED', `Created ${createdMeta.kind} schema: ${createdMeta.label}`, {
    schemaTypeId: created.id,
    slug: createdMeta.slug,
  });

  return created;
}

/**
 * Update a schema type's label, description, fields, or constraints.
 * Auto-increments version on every update.
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped: a
 *   cross-org id behaves exactly like a nonexistent id (CMS_103).
 */
export async function updateSchemaType(
  db: unknown,
  organizationId: string,
  id: string,
  input: UpdateSchemaTypeInput,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let updated: Record<string, unknown>;
  let updatedMeta: { slug: unknown; label: unknown; version: unknown };
  try {
    const validated = UpdateSchemaTypeSchema.parse(input);

    const existing = await prisma.cmsSchemaType.findFirst({ where: { id, organizationId } });
    if (!existing) {
      const err = cmsError('CMS_103', { id, organizationId });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    const data: Record<string, unknown> = {};
    if (validated.label !== undefined) data.label = validated.label;
    if (validated.description !== undefined) data.description = validated.description;
    if (validated.fields !== undefined) data.fields = validated.fields;
    if (validated.constraints !== undefined) data.constraints = validated.constraints;
    data.version = (existing.version as number) + 1;

    updated = await prisma.cmsSchemaType.update({ where: { id }, data });
    updatedMeta = { slug: existing.slug, label: existing.label, version: data.version };
  } catch (error) {
    if (hasCmsRef(error, 'CMS_103')) throw error;
    const err = cmsError('CMS_102', { id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createSchemaType.
  await callbacks?.emitEvent?.('cms.schema_updated', {
    id,
    slug: updatedMeta.slug,
    version: updatedMeta.version,
  });

  await callbacks?.logActivity?.('CMS_SCHEMA_UPDATED', `Updated schema: ${updatedMeta.label} (v${updatedMeta.version})`, {
    schemaTypeId: id,
  });

  return updated;
}

/**
 * Activate a schema type (make it available for content creation).
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped before
 *   the write — the previous blind bare-id update let any org activate
 *   another org's schema type. Cross-org id is CMS_103 not-found.
 */
export async function activateSchemaType(
  db: unknown,
  organizationId: string,
  id: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let updated: Record<string, unknown>;
  try {
    const existing = await prisma.cmsSchemaType.findFirst({ where: { id, organizationId } });
    if (!existing) {
      const err = cmsError('CMS_103', { id, organizationId });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    updated = await prisma.cmsSchemaType.update({
      where: { id },
      data: { isActive: true },
    });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_103')) throw error;
    const err = cmsError('CMS_104', { id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createSchemaType.
  await callbacks?.logActivity?.('CMS_SCHEMA_ACTIVATED', `Activated schema: ${updated.label}`, { schemaTypeId: id });

  return updated;
}

/**
 * Deactivate a schema type (hide from content creation, keep existing content).
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped before
 *   the write (same contract as activateSchemaType). Cross-org id is
 *   CMS_103 not-found.
 */
export async function deactivateSchemaType(
  db: unknown,
  organizationId: string,
  id: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let updated: Record<string, unknown>;
  try {
    const existing = await prisma.cmsSchemaType.findFirst({ where: { id, organizationId } });
    if (!existing) {
      const err = cmsError('CMS_103', { id, organizationId });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    updated = await prisma.cmsSchemaType.update({
      where: { id },
      data: { isActive: false },
    });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_103')) throw error;
    const err = cmsError('CMS_105', { id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createSchemaType.
  await callbacks?.logActivity?.('CMS_SCHEMA_DEACTIVATED', `Deactivated schema: ${updated.label}`, { schemaTypeId: id });

  return updated;
}
