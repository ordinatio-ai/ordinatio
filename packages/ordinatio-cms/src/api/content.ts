// The site's content (articles, FAQs, docs, release notes, pages): listing
// it and starting a new draft.

import { z } from 'zod';
import { createArtifact } from '../artifacts/artifact-mutations';
import { cmsError, extractCmsRef, hasCmsRef } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { CONTENT_TYPES } from '../types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

// The type and status are checked here because they land in enum columns:
// an unchecked value would reach the database and surface as a 500.
const ListQuerySchema = z.object({
  search: z.string().optional(),
  type: z.enum([...CONTENT_TYPES, 'ALL'] as const).optional(),
  status: z.enum(['DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED'] as const).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const CreateContentSchema = z.object({
  contentType: z.enum(CONTENT_TYPES),
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(300).regex(/^[a-z0-9][a-z0-9-]*$/),
  summary: z.string().max(2000).optional(),
  bodyHtml: z.string().optional(),
  tags: z.array(z.string()).optional(),
  schemaTypeId: z.string().optional(),
});

export function listContent<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_250', message: 'Failed to list content' } },
    async ({ request, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const parsed = ListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!parsed.success) return json({ error: 'Validation failed', details: parsed.error.issues }, { status: 400 });
      const query = parsed.data;

      // The site is the boundary: without it every site's content, drafts
      // included, would be listed to anyone signed in.
      const where: Record<string, unknown> = { organizationId };
      if (query.type && query.type !== 'ALL') where.contentType = query.type;
      if (query.status) where.status = query.status;
      if (query.search) {
        where.OR = [
          { title: { contains: query.search, mode: 'insensitive' } },
          { summary: { contains: query.search, mode: 'insensitive' } },
        ];
      }

      const [items, total] = await Promise.all([
        storage.cmsArtifact.findMany({
          where,
          orderBy: { updatedAt: 'desc' },
          take: query.limit,
          skip: query.offset,
          include: { _count: { select: { dependencies: true, versions: true } } },
        }),
        storage.cmsArtifact.count({ where }),
      ]);
      return json({ items, total, limit: query.limit, offset: query.offset });
    },
  );
}

export function createContent<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      // Creating is the way to flood a site with drafts.
      limit: { bucket: 'cms-content-create', kind: 'create' },
      failure: { code: 'CMS_250', message: 'Failed to create content' },
    },
    async ({ request, access, note }) => {
      const validation = CreateContentSchema.safeParse(await request.json());
      if (!validation.success) return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });

      try {
        // The mutation owns the slug check (a check and a database
        // collision both answer CMS_121), stamps the site, and saves the
        // draft, its first version and the current-version pointer together.
        const artifact = await createArtifact(access.storage, access.organizationId, { ...validation.data, authorId: access.userId });
        return json(artifact, { status: 201 });
      } catch (error) {
        if (!hasCmsRef(error, 'CMS_121')) throw error;
        // The original reference is passed on, so the answer and the
        // mutation's own log carry one trail.
        const ref = extractCmsRef(error) ?? cmsError('CMS_121').ref;
        note('warn', 'Content slug conflict', { ref });
        return json({ error: 'Content with this slug already exists', code: 'CMS_121', ref }, { status: 409 });
      }
    },
  );
}
