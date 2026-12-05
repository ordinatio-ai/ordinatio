// ===========================================
// CMS SCHEMA ENGINE — Queries
// ===========================================
// Read operations for schema types.
// ===========================================

import { cmsError } from '../errors';
import type { ListSchemaTypeOptions, SchemaFieldDef } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsSchemaType: {
    findUnique: (args: { where: { slug?: string; id?: string } }) => Promise<Record<string, unknown> | null>;
    findMany: (args: { where?: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
}

/**
 * Get a schema type by slug.
 */
export async function getSchemaType(
  db: unknown,
  slug: string
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  const schemaType = await prisma.cmsSchemaType.findUnique({ where: { slug } });
  if (!schemaType) {
    const err = cmsError('CMS_106', { slug });
    throw new Error(`[${err.ref}] ${err.description}`);
  }

  return schemaType;
}

/**
 * Get a schema type by ID.
 */
export async function getSchemaTypeById(
  db: unknown,
  id: string
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  const schemaType = await prisma.cmsSchemaType.findUnique({ where: { id } });
  if (!schemaType) {
    const err = cmsError('CMS_106', { id });
    throw new Error(`[${err.ref}] ${err.description}`);
  }

  return schemaType;
}

/**
 * List schema types with optional filtering.
 */
export async function listSchemaTypes(
  db: unknown,
  options?: ListSchemaTypeOptions
): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0, kind, isActive } = options ?? {};

  try {
    const where: Record<string, unknown> = {};
    if (kind !== undefined) where.kind = kind;
    if (isActive !== undefined) where.isActive = isActive;

    const [items, total] = await Promise.all([
      prisma.cmsSchemaType.findMany({
        where,
        orderBy: { label: 'asc' },
        take: limit,
        skip: offset,
      }),
      prisma.cmsSchemaType.count({ where }),
    ]);

    return { items, total };
  } catch (error) {
    const err = cmsError('CMS_107', { error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}`);
  }
}

/**
 * Get the field definitions for a schema type (convenience function).
 */
export async function getFieldsForType(
  db: unknown,
  slug: string
): Promise<SchemaFieldDef[]> {
  const schemaType = await getSchemaType(db, slug);
  return (schemaType.fields as SchemaFieldDef[]) ?? [];
}
