// Content that fills every column of every CMS table, awkward values
// included, for proving that a storage or a copy between storages keeps
// all of it. A sample with empty columns would prove nothing about them.

import { CMS_STORAGE_MODELS } from '../manifest';
import { CMS_TABLES } from '../file/schema';
import type { CmsRow, CmsStorage } from '../types';

const AWKWARD_TEXT = 'Ünïcödé – “quotes” 😀 <b>&amp;</b>\n\ttabbed \\ backslash % _ \'single\'';
const AWKWARD_JSON = {
  text: AWKWARD_TEXT,
  nothing: null,
  list: [1, 2.5, -3, true, false, null, 'x', { deep: { deeper: ['y'] } }, []],
  emptyObject: {},
  'key with spaces': 'v',
  é: 'accent',
  bb: 1,
  a: 2,
};
const at = (day: number) => new Date(Date.UTC(2026, 0, day, 12, 34, 56, 789));

/** Write a row per table with every column given a value, plus rows of present-but-empty values. Returns nothing; read the storage back to see it. */
export async function seedFullCmsContent(storage: CmsStorage, organizationId = 'full-sample'): Promise<void> {
  const stamps = { createdAt: at(1), updatedAt: at(2) };
  const schemaType = await storage.cmsSchemaType.create({
    data: { slug: `faq-${organizationId}`, label: 'FAQ entry', description: AWKWARD_TEXT, kind: 'content', fields: [AWKWARD_JSON], constraints: AWKWARD_JSON, isActive: false, version: 7, organizationId, ...stamps },
  });
  const artifact = await storage.cmsArtifact.create({
    data: {
      schemaTypeId: schemaType.id, contentType: 'RELEASE_NOTE', title: 'x'.repeat(500), slug: 's'.repeat(300), summary: AWKWARD_TEXT, status: 'STALE', authorId: 'author-1',
      publishedAt: at(3), expiresAt: at(4), metadata: AWKWARD_JSON, tags: ['one', 'two words', 'ünï'], currentVersionId: 'set-below', organizationId, ...stamps,
    },
  });
  const version = await storage.cmsArtifactVersion.create({
    data: { artifactId: artifact.id, version: 3, bodyHtml: `<p>${AWKWARD_TEXT}</p>`, bodyJson: AWKWARD_JSON, diff: [AWKWARD_JSON], changedBy: 'editor-1', changeNote: AWKWARD_TEXT, createdAt: at(5) },
  });
  await storage.cmsArtifact.update({ where: { id: artifact.id }, data: { currentVersionId: version.id, updatedAt: at(2) } });
  await storage.cmsDependency.createMany({
    data: [{ artifactId: artifact.id, targetEntityType: 'fabric', targetEntityId: 'f-1', targetFieldKey: 'price', lastCheckedAt: at(6), isStale: true, createdAt: at(7) }],
  });
  await storage.cmsVerificationEvent.create({
    data: { entityType: 'artifact', entityId: artifact.id as string, fromStatus: 'PROPOSED', toStatus: 'VERIFIED', reason: AWKWARD_TEXT, verifiedBy: 'owner-1', metadata: AWKWARD_JSON, organizationId, createdAt: at(8) },
  });
  await storage.cmsAsset.create({
    data: { filename: 'hëro image.jpg', mimeType: 'image/jpeg', size: 2147483647, storageUrl: 'https://example.test/a?b=1&c=%20', altText: AWKWARD_TEXT, metadata: AWKWARD_JSON, uploadedBy: 'owner-1', isPublic: true, organizationId, ...stamps },
  });
  const preset = await storage.cmsSectionPreset.create({
    data: { sectionType: 'hero', organizationId, name: 'calm-otter', description: AWKWARD_TEXT, props: AWKWARD_JSON, sortOrder: -5, currentVersionId: 'set-below', ...stamps },
  });
  const presetVersion = await storage.cmsSectionPresetVersion.create({
    data: { presetId: preset.id, version: 2, props: AWKWARD_JSON, changedBy: 'owner-1', changeNote: AWKWARD_TEXT, createdAt: at(9) },
  });
  await storage.cmsSectionPreset.update({ where: { id: preset.id }, data: { currentVersionId: presetVersion.id, updatedAt: at(2) } });
  const view = await storage.cmsView.create({
    data: { route: `/full/${organizationId}`, title: 'Full', description: AWKWARD_TEXT, template: 'default', status: 'VERIFIED', metadata: AWKWARD_JSON, publishedAt: at(10), organizationId, isLocked: true, customCss: '.a > .b::after { content: "\\201C"; }', ...stamps },
  });
  await storage.cmsViewSlot.create({
    data: { viewId: view.id, slotName: 'hero', component: 'hero', dataSource: { type: 'static', config: AWKWARD_JSON }, props: AWKWARD_JSON, presetId: preset.id, content: AWKWARD_JSON, sortOrder: 4, ...stamps },
  });
  await storage.cmsCustomTemplate.create({
    data: { organizationId, name: 'Landing', description: AWKWARD_TEXT, category: 'marketing', collection: 'default', defaultSections: [AWKWARD_JSON], defaultTheme: AWKWARD_JSON, sourceRoute: '/landing', createdBy: 'owner-1', ...stamps },
  });
  await storage.cmsPageTemplate.create({
    data: { name: 'Two column', description: AWKWARD_TEXT, slots: [AWKWARD_JSON], collectionSlug: 'default', organizationId, ...stamps },
  });
  const section = { key: 'footer', component: 'footer', props: AWKWARD_JSON, organizationId, ...stamps };
  await storage.cmsGlobalSection.upsert({ where: { key_organizationId: { key: 'footer', organizationId } }, create: section, update: section });
  // Values that are present but empty, which a careless storage turns into "nothing".
  await storage.cmsPageTemplate.create({ data: { name: '  spaced  ', description: '', slots: [], collectionSlug: '', organizationId, ...stamps } });
  await storage.cmsAsset.create({ data: { filename: '', mimeType: 'text/plain', size: 0, storageUrl: ' ', altText: '', metadata: {}, uploadedBy: '', isPublic: false, organizationId, ...stamps } });
  await storage.cmsViewSlot.create({ data: { viewId: view.id, slotName: 'edge', component: 'hero', dataSource: {}, props: [], content: '', sortOrder: 0, ...stamps } });
  const post = {
    contentItemId: 'item-1', organizationId, siteId: 'site', destinationId: 'blog', route: '/blog/first', status: 'PUBLISHED', schemaVersion: 2, title: AWKWARD_TEXT, subtitle: 'Sub',
    publicationDate: at(11), tags: ['news'], content: AWKWARD_JSON, metadata: AWKWARD_JSON, publishedAt: at(12), ...stamps,
  };
  await storage.cmsPublisherPost.upsert({ where: { contentItemId_organizationId: { contentItemId: 'item-1', organizationId } }, create: post, update: post });
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || (Array.isArray(value) && value.length === 0);
}

/** Every `table.column` that holds no value in any row of `storage`: what a proof run on this content would not cover. */
export async function columnsNeverFilled(storage: CmsStorage): Promise<string[]> {
  const missing: string[] = [];
  for (const model of CMS_STORAGE_MODELS) {
    const table = storage[model] as unknown as { findMany: () => Promise<CmsRow[]> };
    const rows = await table.findMany();
    for (const column of CMS_TABLES[model].columns) {
      if (rows.every(row => isEmpty(row[column.name]))) missing.push(`${model}.${column.name}`);
    }
  }
  return missing;
}

// no-test-ok — sample content.
