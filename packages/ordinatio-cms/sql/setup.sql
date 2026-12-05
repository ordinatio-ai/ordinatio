-- Adds whatever is missing of the CMS tables, their indexes, the links between
-- them and the enum types. Safe to run more than once. It never drops or
-- renames anything and never changes a column or a row; on a table that
-- already exists it can only add an index or a link that table lacks.
-- Generated from prisma/cms.prisma by scripts/generate-setup-sql.mjs; do not
-- edit by hand.

DO $cms$ BEGIN
  CREATE TYPE "CmsContentType" AS ENUM ('ARTICLE', 'FAQ', 'DOC', 'RELEASE_NOTE', 'PAGE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;

DO $cms$ BEGIN
  CREATE TYPE "CmsVerificationStatus" AS ENUM ('DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;

DO $cms$ BEGIN
  CREATE TYPE "CmsPublisherPostStatus" AS ENUM ('DRAFT', 'PUBLISHED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;

CREATE TABLE IF NOT EXISTS "CmsSchemaType" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "kind" VARCHAR(20) NOT NULL,
    "fields" JSONB NOT NULL,
    "constraints" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsSchemaType_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsArtifact" (
    "id" TEXT NOT NULL,
    "schemaTypeId" TEXT,
    "contentType" "CmsContentType" NOT NULL DEFAULT 'ARTICLE',
    "title" VARCHAR(500) NOT NULL,
    "slug" VARCHAR(300) NOT NULL,
    "summary" TEXT,
    "status" "CmsVerificationStatus" NOT NULL DEFAULT 'DRAFT',
    "authorId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "metadata" JSONB,
    "tags" TEXT[],
    "currentVersionId" TEXT,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsArtifact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsArtifactVersion" (
    "id" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "bodyHtml" TEXT,
    "bodyJson" JSONB,
    "diff" JSONB,
    "changedBy" TEXT,
    "changeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CmsArtifactVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsVerificationEvent" (
    "id" TEXT NOT NULL,
    "entityType" VARCHAR(50) NOT NULL,
    "entityId" TEXT NOT NULL,
    "fromStatus" "CmsVerificationStatus",
    "toStatus" "CmsVerificationStatus" NOT NULL,
    "reason" TEXT,
    "verifiedBy" TEXT,
    "metadata" JSONB,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CmsVerificationEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsDependency" (
    "id" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "targetEntityType" VARCHAR(50) NOT NULL,
    "targetEntityId" TEXT NOT NULL,
    "targetFieldKey" VARCHAR(100),
    "lastCheckedAt" TIMESTAMP(3),
    "isStale" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CmsDependency_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsView" (
    "id" TEXT NOT NULL,
    "route" VARCHAR(500) NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "description" TEXT,
    "template" VARCHAR(100) NOT NULL,
    "status" "CmsVerificationStatus" NOT NULL DEFAULT 'DRAFT',
    "metadata" JSONB,
    "publishedAt" TIMESTAMP(3),
    "organizationId" TEXT NOT NULL DEFAULT '',
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "customCss" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsView_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsViewSlot" (
    "id" TEXT NOT NULL,
    "viewId" TEXT NOT NULL,
    "slotName" VARCHAR(100) NOT NULL,
    "component" VARCHAR(100) NOT NULL,
    "dataSource" JSONB,
    "props" JSONB,
    "presetId" TEXT,
    "content" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsViewSlot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsSectionPreset" (
    "id" TEXT NOT NULL,
    "sectionType" VARCHAR(100) NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "props" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "currentVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsSectionPreset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsSectionPresetVersion" (
    "id" TEXT NOT NULL,
    "presetId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "props" JSONB NOT NULL,
    "changedBy" TEXT,
    "changeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CmsSectionPresetVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsCustomTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(50) NOT NULL,
    "collection" VARCHAR(100) NOT NULL,
    "defaultSections" JSONB NOT NULL,
    "defaultTheme" JSONB NOT NULL,
    "sourceRoute" VARCHAR(500) NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsCustomTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsAsset" (
    "id" TEXT NOT NULL,
    "filename" VARCHAR(500) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "storageUrl" TEXT NOT NULL,
    "altText" VARCHAR(500),
    "metadata" JSONB,
    "uploadedBy" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsPageTemplate" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "description" TEXT,
    "slots" JSONB NOT NULL,
    "collectionSlug" VARCHAR(100),
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsPageTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsGlobalSection" (
    "id" TEXT NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "component" VARCHAR(100) NOT NULL,
    "props" JSONB,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsGlobalSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsTemplateCollection" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "tagline" VARCHAR(300),
    "thumbnailUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsTemplateCollection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CmsPublisherPost" (
    "id" TEXT NOT NULL,
    "contentItemId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "siteId" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "route" VARCHAR(500) NOT NULL,
    "status" "CmsPublisherPostStatus" NOT NULL DEFAULT 'DRAFT',
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "title" VARCHAR(500),
    "subtitle" VARCHAR(500),
    "publicationDate" TIMESTAMP(3) NOT NULL,
    "tags" TEXT[],
    "content" JSONB NOT NULL,
    "metadata" JSONB,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsPublisherPost_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CmsSchemaType_slug_key" ON "CmsSchemaType"("slug");

CREATE INDEX IF NOT EXISTS "CmsSchemaType_kind_isActive_idx" ON "CmsSchemaType"("kind", "isActive");

CREATE INDEX IF NOT EXISTS "CmsSchemaType_organizationId_idx" ON "CmsSchemaType"("organizationId");

CREATE INDEX IF NOT EXISTS "CmsArtifact_status_idx" ON "CmsArtifact"("status");

CREATE INDEX IF NOT EXISTS "CmsArtifact_contentType_status_idx" ON "CmsArtifact"("contentType", "status");

CREATE INDEX IF NOT EXISTS "CmsArtifact_authorId_idx" ON "CmsArtifact"("authorId");

CREATE INDEX IF NOT EXISTS "CmsArtifact_publishedAt_idx" ON "CmsArtifact"("publishedAt");

CREATE INDEX IF NOT EXISTS "CmsArtifact_organizationId_idx" ON "CmsArtifact"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsArtifact_contentType_slug_organizationId_key" ON "CmsArtifact"("contentType", "slug", "organizationId");

CREATE INDEX IF NOT EXISTS "CmsArtifactVersion_artifactId_createdAt_idx" ON "CmsArtifactVersion"("artifactId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsArtifactVersion_artifactId_version_key" ON "CmsArtifactVersion"("artifactId", "version");

CREATE INDEX IF NOT EXISTS "CmsVerificationEvent_entityType_entityId_idx" ON "CmsVerificationEvent"("entityType", "entityId");

CREATE INDEX IF NOT EXISTS "CmsVerificationEvent_toStatus_createdAt_idx" ON "CmsVerificationEvent"("toStatus", "createdAt");

CREATE INDEX IF NOT EXISTS "CmsVerificationEvent_organizationId_idx" ON "CmsVerificationEvent"("organizationId");

CREATE INDEX IF NOT EXISTS "CmsDependency_targetEntityType_targetEntityId_idx" ON "CmsDependency"("targetEntityType", "targetEntityId");

CREATE INDEX IF NOT EXISTS "CmsDependency_isStale_idx" ON "CmsDependency"("isStale");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsDependency_artifactId_targetEntityType_targetEntityId_ta_key" ON "CmsDependency"("artifactId", "targetEntityType", "targetEntityId", "targetFieldKey");

CREATE INDEX IF NOT EXISTS "CmsView_status_idx" ON "CmsView"("status");

CREATE INDEX IF NOT EXISTS "CmsView_organizationId_idx" ON "CmsView"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsView_route_organizationId_key" ON "CmsView"("route", "organizationId");

CREATE INDEX IF NOT EXISTS "CmsViewSlot_viewId_idx" ON "CmsViewSlot"("viewId");

CREATE INDEX IF NOT EXISTS "CmsViewSlot_presetId_idx" ON "CmsViewSlot"("presetId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsViewSlot_viewId_slotName_key" ON "CmsViewSlot"("viewId", "slotName");

CREATE INDEX IF NOT EXISTS "CmsSectionPreset_sectionType_organizationId_idx" ON "CmsSectionPreset"("sectionType", "organizationId");

CREATE INDEX IF NOT EXISTS "CmsSectionPreset_organizationId_idx" ON "CmsSectionPreset"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsSectionPreset_sectionType_organizationId_name_key" ON "CmsSectionPreset"("sectionType", "organizationId", "name");

CREATE INDEX IF NOT EXISTS "CmsSectionPresetVersion_presetId_createdAt_idx" ON "CmsSectionPresetVersion"("presetId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsSectionPresetVersion_presetId_version_key" ON "CmsSectionPresetVersion"("presetId", "version");

CREATE INDEX IF NOT EXISTS "CmsCustomTemplate_organizationId_idx" ON "CmsCustomTemplate"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsCustomTemplate_organizationId_name_key" ON "CmsCustomTemplate"("organizationId", "name");

CREATE INDEX IF NOT EXISTS "CmsAsset_mimeType_idx" ON "CmsAsset"("mimeType");

CREATE INDEX IF NOT EXISTS "CmsAsset_createdAt_idx" ON "CmsAsset"("createdAt");

CREATE INDEX IF NOT EXISTS "CmsAsset_organizationId_idx" ON "CmsAsset"("organizationId");

CREATE INDEX IF NOT EXISTS "CmsPageTemplate_organizationId_idx" ON "CmsPageTemplate"("organizationId");

CREATE INDEX IF NOT EXISTS "CmsPageTemplate_collectionSlug_organizationId_idx" ON "CmsPageTemplate"("collectionSlug", "organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsPageTemplate_name_organizationId_key" ON "CmsPageTemplate"("name", "organizationId");

CREATE INDEX IF NOT EXISTS "CmsGlobalSection_organizationId_idx" ON "CmsGlobalSection"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsGlobalSection_key_organizationId_key" ON "CmsGlobalSection"("key", "organizationId");

CREATE INDEX IF NOT EXISTS "CmsTemplateCollection_organizationId_idx" ON "CmsTemplateCollection"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsTemplateCollection_slug_organizationId_key" ON "CmsTemplateCollection"("slug", "organizationId");

CREATE INDEX IF NOT EXISTS "CmsPublisherPost_organizationId_idx" ON "CmsPublisherPost"("organizationId");

CREATE INDEX IF NOT EXISTS "CmsPublisherPost_siteId_status_idx" ON "CmsPublisherPost"("siteId", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsPublisherPost_contentItemId_organizationId_key" ON "CmsPublisherPost"("contentItemId", "organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "CmsPublisherPost_organizationId_siteId_route_key" ON "CmsPublisherPost"("organizationId", "siteId", "route");

DO $cms$ BEGIN
  ALTER TABLE "CmsArtifactVersion" ADD CONSTRAINT "CmsArtifactVersion_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "CmsArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;

DO $cms$ BEGIN
  ALTER TABLE "CmsDependency" ADD CONSTRAINT "CmsDependency_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "CmsArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;

DO $cms$ BEGIN
  ALTER TABLE "CmsViewSlot" ADD CONSTRAINT "CmsViewSlot_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "CmsView"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;

DO $cms$ BEGIN
  ALTER TABLE "CmsSectionPresetVersion" ADD CONSTRAINT "CmsSectionPresetVersion_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "CmsSectionPreset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $cms$;
