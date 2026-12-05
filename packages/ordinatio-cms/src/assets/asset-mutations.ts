// ===========================================
// CMS ASSET MANAGEMENT — Mutations (CMS_160-CMS_163)
// ===========================================
// Create, update, and delete media assets.
// Storage is abstracted — the consuming app
// provides the actual upload handler (Vercel
// Blob, S3, local filesystem, etc.)
// ===========================================

import { z } from 'zod';
import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsAsset: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    delete: (args: { where: { id: string } }) => Promise<Record<string, unknown>>;
    // Row resolution is ALWAYS org-scoped (CMS-7 sibling S1-016/S2-015) —
    // the exact where shape is pinned so a bare-id lookup cannot compile.
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<Record<string, unknown> | null>;
  };
}

export const CreateAssetSchema = z.object({
  filename: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(100),
  size: z.number().int().nonnegative(),
  storageUrl: z.string().min(1),
  altText: z.string().max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  uploadedBy: z.string().optional(),
});

export type CreateAssetInput = z.infer<typeof CreateAssetSchema>;

// Update path enforces the SAME column invariants as create — an empty
// filename or oversized altText must not sneak in through the edit door.
export const UpdateAssetMetadataSchema = z.object({
  altText: z.string().max(500).optional(),
  filename: z.string().min(1).max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type UpdateAssetMetadataInput = z.infer<typeof UpdateAssetMetadataSchema>;

/**
 * Register a new asset in the CMS.
 * The actual file upload is handled by the app layer — this just stores metadata.
 *
 * @param organizationId — REQUIRED. Stamped onto the new row so the
 *   org-scoped helpers below can ever match it. '' is the schema default
 *   for legacy/pre-tenant rows and extraction consumers without
 *   multi-tenancy only.
 */
export async function createAsset(
  db: unknown,
  organizationId: string,
  input: CreateAssetInput,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let asset: Record<string, unknown>;
  try {
    const validated = CreateAssetSchema.parse(input);
    asset = await prisma.cmsAsset.create({
      data: {
        filename: validated.filename,
        mimeType: validated.mimeType,
        size: validated.size,
        storageUrl: validated.storageUrl,
        altText: validated.altText ?? null,
        metadata: validated.metadata ?? null,
        uploadedBy: validated.uploadedBy ?? null,
        organizationId,
      },
    });
  } catch (error) {
    const err = cmsError('CMS_161', { filename: input?.filename, mimeType: input?.mimeType, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap on purpose: the row is committed — a failing consumer
  // callback must propagate as the CALLER's error, never as a CMS_161
  // "Failed to register asset" that reads like the write failed.
  await callbacks?.emitEvent?.('cms.asset_created', {
    id: asset.id,
    filename: asset.filename,
    mimeType: asset.mimeType,
  });

  return asset;
}

/**
 * Update asset metadata (alt text, filename, etc.)
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped: a
 *   cross-org id behaves exactly like a nonexistent id (CMS_160).
 */
export async function updateAssetMetadata(
  db: unknown,
  organizationId: string,
  id: string,
  input: UpdateAssetMetadataInput,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let updated: Record<string, unknown>;
  try {
    const validated = UpdateAssetMetadataSchema.parse(input);

    const existing = await prisma.cmsAsset.findFirst({ where: { id, organizationId } });
    if (!existing) {
      const err = cmsError('CMS_160', { assetId: id, organizationId });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    const data: Record<string, unknown> = {};
    if (validated.altText !== undefined) data.altText = validated.altText;
    if (validated.filename !== undefined) data.filename = validated.filename;
    if (validated.metadata !== undefined) data.metadata = validated.metadata;

    updated = await prisma.cmsAsset.update({ where: { id }, data });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_160')) throw error;
    const err = cmsError('CMS_162', { assetId: id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createAsset.
  await callbacks?.emitEvent?.('cms.asset_updated', {
    id,
    filename: updated.filename,
  });

  return updated;
}

/**
 * Delete an asset record.
 * The actual file deletion from storage is the app's responsibility.
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped: a
 *   cross-org id is the same silent no-op as a missing id (the existing
 *   tolerant-delete contract, now org-safe).
 */
export async function deleteAsset(
  db: unknown,
  organizationId: string,
  id: string,
  callbacks?: CmsMutationCallbacks
): Promise<void> {
  const prisma: PrismaLike = asCmsStorage(db);

  let deletedFilename: unknown;
  try {
    const existing = await prisma.cmsAsset.findFirst({ where: { id, organizationId } });
    if (!existing) return;

    await prisma.cmsAsset.delete({ where: { id } });
    deletedFilename = existing.filename;
  } catch (error) {
    const err = cmsError('CMS_163', { assetId: id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createAsset.
  await callbacks?.emitEvent?.('cms.asset_deleted', {
    id,
    filename: deletedFilename,
  });
}
