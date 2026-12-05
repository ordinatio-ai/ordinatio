// The complete list of storage operations the CMS performs, per table. It is
// data rather than only a type so that a storage adapter can be checked
// against it at start-up.

export const CMS_STORAGE_OPERATIONS = {
  cmsArtifact: ['count', 'create', 'findFirst', 'findMany', 'findUnique', 'update'],
  cmsArtifactVersion: ['count', 'create', 'findFirst', 'findMany'],
  cmsAsset: ['count', 'create', 'delete', 'findFirst', 'findMany', 'findUnique', 'update', 'updateMany'],
  cmsCustomTemplate: ['create', 'findFirst', 'findMany'],
  cmsDependency: ['count', 'createMany', 'deleteMany', 'findMany', 'groupBy', 'updateMany'],
  cmsGlobalSection: ['findMany', 'findUnique', 'upsert'],
  cmsPageTemplate: ['create', 'delete', 'findFirst', 'findMany'],
  cmsPublisherPost: ['count', 'deleteMany', 'findFirst', 'findMany', 'upsert'],
  cmsSchemaType: ['count', 'create', 'findFirst', 'findMany', 'findUnique', 'update'],
  cmsSectionPreset: ['create', 'delete', 'findFirst', 'findMany', 'groupBy', 'update', 'updateMany'],
  cmsSectionPresetVersion: ['create', 'findFirst', 'findMany'],
  cmsVerificationEvent: ['count', 'create', 'findMany'],
  cmsView: ['count', 'create', 'findFirst', 'findMany', 'findUnique', 'update', 'updateMany'],
  cmsViewSlot: ['create', 'createMany', 'deleteMany', 'findFirst', 'findMany', 'update', 'updateMany'],
} as const;

export type CmsStorageModel = keyof typeof CMS_STORAGE_OPERATIONS;
export type CmsStorageOperation = (typeof CMS_STORAGE_OPERATIONS)[CmsStorageModel][number];

export const CMS_STORAGE_MODELS = Object.keys(CMS_STORAGE_OPERATIONS) as CmsStorageModel[];
