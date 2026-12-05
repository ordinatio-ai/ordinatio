// One kind of fact a site keeps: read it with the content that uses it, or
// change its label, description and fields.

import { z } from 'zod';
import { asCmsStorage } from '../storage/as-storage';
import type { CmsRow, CmsStorage } from '../storage/types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

/** How many dependents are returned; the totals count everything. */
export const DEPENDENTS_PAGE_SIZE = 50;

export interface EntityDependents<Dependent = CmsRow> {
  /** Each row carries its `artifact`: id, title, contentType, status, slug, updatedAt. */
  dependents: Dependent[];
  dependentsTotal: number;
  staleDependentsTotal: number;
  hasMoreDependents: boolean;
}

/**
 * The content of one site that uses a kind of fact, most recently changed
 * first so the same rows survive the cap every time. The out-of-date total
 * is counted on its own: filtering the capped list would lose any
 * out-of-date row past the cap.
 */
export async function readEntityDependents<Dependent = CmsRow>(
  storage: CmsStorage,
  organizationId: string,
  slug: string,
): Promise<EntityDependents<Dependent>> {
  // A dependency has no organization of its own; it belongs to its artifact's.
  const [dependents, dependentsTotal, staleDependentsTotal] = await Promise.all([
    storage.cmsDependency.findMany<Dependent>({
      where: { targetEntityType: slug, artifact: { organizationId } },
      include: { artifact: { select: { id: true, title: true, contentType: true, status: true, slug: true, updatedAt: true } } },
      orderBy: { artifact: { updatedAt: 'desc' } },
      take: DEPENDENTS_PAGE_SIZE,
    }),
    storage.cmsDependency.count({ where: { targetEntityType: slug, artifact: { organizationId } } }),
    storage.cmsDependency.count({ where: { targetEntityType: slug, isStale: true, artifact: { organizationId } } }),
  ]);

  return { dependents, dependentsTotal, staleDependentsTotal, hasMoreDependents: dependentsTotal > dependents.length };
}

const UpdateFieldsSchema = z.object({
  label: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  fields: z.array(z.object({
    key: z.string(),
    label: z.string(),
    dataType: z.string(),
    required: z.boolean(),
    description: z.string().optional(),
    enumOptions: z.array(z.string()).optional(),
    category: z.string().optional(),
    expiresInDays: z.number().optional(),
  })).optional(),
});

const notFound = (): Response => json({ error: 'Knowledge type not found' }, { status: 404 });

export function getKnowledgeType<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_251', message: 'Failed to get knowledge type' } },
    async ({ params, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const slug = params.slug;
      // A slug is unique across every site, so it is looked up together with
      // the site: on its own it would hand one site another's type. With no
      // slug at all the lookup is skipped, because it would match any type.
      const schemaType = slug ? await storage.cmsSchemaType.findFirst({ where: { slug, organizationId } }) : null;
      if (!schemaType) return notFound();

      const dependents = await readEntityDependents(storage, organizationId, slug);
      return json({
        ...schemaType,
        // Older rows hold the field list as text.
        fields: typeof schemaType.fields === 'string' ? JSON.parse(schemaType.fields) : schemaType.fields,
        ...dependents,
      });
    },
  );
}

export function updateKnowledgeType<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      // This replaces a type's whole field list in one write.
      limit: { bucket: 'cms-knowledge-update', kind: 'update' },
      failure: { code: 'CMS_251', message: 'Failed to update knowledge type' },
    },
    async ({ request, params, access }) => {
      const storage = asCmsStorage(access.storage);
      const validation = UpdateFieldsSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }

      // Looked up with the site, as a slug alone could be another site's type;
      // skipped with no slug, which would match any of this site's types.
      const { organizationId } = access;
      const slug = params.slug;
      const existing = slug ? await storage.cmsSchemaType.findFirst({ where: { slug, organizationId } }) : null;
      if (!existing) return notFound();

      const { label, description, fields } = validation.data;
      const data: Record<string, unknown> = { version: (existing.version as number) + 1 };
      if (label !== undefined) data.label = label;
      if (description !== undefined) data.description = description;
      if (fields !== undefined) data.fields = fields;

      // Written by the id of the row just confirmed as this site's, never by the slug.
      return json(await storage.cmsSchemaType.update({ where: { id: existing.id }, data }));
    },
  );
}
