// The CMS tables as the file adapter knows them: the same declarations as
// prisma/cms.prisma, minus indexes. Keeping the text itself, rather than a
// hand-translated description of it, is what lets a test hold the two files
// to each other line for line.

export const CMS_SCHEMA_TEXT = `
enum CmsContentType {
  ARTICLE
  FAQ
  DOC
  RELEASE_NOTE
  PAGE
}

enum CmsVerificationStatus {
  DRAFT
  PROPOSED
  VERIFIED
  STALE
  DEPRECATED
}

enum CmsPublisherPostStatus {
  DRAFT
  PUBLISHED
}

model CmsSchemaType {
  id String @id @default(cuid())
  slug String @unique @db.VarChar(100)
  label String @db.VarChar(200)
  description String? @db.Text
  kind String @db.VarChar(20)
  fields Json
  constraints Json?
  isActive Boolean @default(true)
  version Int @default(1)
  organizationId String @default("")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model CmsArtifact {
  id String @id @default(cuid())
  schemaTypeId String?
  contentType CmsContentType @default(ARTICLE)
  title String @db.VarChar(500)
  slug String @db.VarChar(300)
  summary String? @db.Text
  status CmsVerificationStatus @default(DRAFT)
  authorId String?
  publishedAt DateTime?
  expiresAt DateTime?
  metadata Json?
  tags String[]
  currentVersionId String?
  organizationId String @default("")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  versions CmsArtifactVersion[]
  dependencies CmsDependency[]
  @@unique([contentType, slug, organizationId])
}

model CmsArtifactVersion {
  id String @id @default(cuid())
  artifactId String
  artifact CmsArtifact @relation(fields: [artifactId], references: [id], onDelete: Cascade)
  version Int
  bodyHtml String? @db.Text
  bodyJson Json?
  diff Json?
  changedBy String?
  changeNote String? @db.Text
  createdAt DateTime @default(now())
  @@unique([artifactId, version])
}

model CmsVerificationEvent {
  id String @id @default(cuid())
  entityType String @db.VarChar(50)
  entityId String
  fromStatus CmsVerificationStatus?
  toStatus CmsVerificationStatus
  reason String? @db.Text
  verifiedBy String?
  metadata Json?
  organizationId String @default("")
  createdAt DateTime @default(now())
}

model CmsDependency {
  id String @id @default(cuid())
  artifactId String
  artifact CmsArtifact @relation(fields: [artifactId], references: [id], onDelete: Cascade)
  targetEntityType String @db.VarChar(50)
  targetEntityId String
  targetFieldKey String? @db.VarChar(100)
  lastCheckedAt DateTime?
  isStale Boolean @default(false)
  createdAt DateTime @default(now())
  @@unique([artifactId, targetEntityType, targetEntityId, targetFieldKey])
}

model CmsView {
  id String @id @default(cuid())
  route String @db.VarChar(500)
  title String @db.VarChar(300)
  description String? @db.Text
  template String @db.VarChar(100)
  status CmsVerificationStatus @default(DRAFT)
  metadata Json?
  publishedAt DateTime?
  organizationId String @default("")
  isLocked Boolean @default(false)
  customCss String? @db.Text
  slots CmsViewSlot[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([route, organizationId])
}

model CmsViewSlot {
  id String @id @default(cuid())
  viewId String
  view CmsView @relation(fields: [viewId], references: [id], onDelete: Cascade)
  slotName String @db.VarChar(100)
  component String @db.VarChar(100)
  dataSource Json?
  props Json?
  presetId String?
  content Json?
  sortOrder Int @default(0)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([viewId, slotName])
}

model CmsSectionPreset {
  id String @id @default(cuid())
  sectionType String @db.VarChar(100)
  organizationId String @default("")
  name String @db.VarChar(200)
  description String? @db.Text
  props Json
  sortOrder Int @default(0)
  currentVersionId String?
  versions CmsSectionPresetVersion[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([sectionType, organizationId, name])
}

model CmsSectionPresetVersion {
  id String @id @default(cuid())
  presetId String
  preset CmsSectionPreset @relation(fields: [presetId], references: [id], onDelete: Cascade)
  version Int
  props Json
  changedBy String?
  changeNote String? @db.Text
  createdAt DateTime @default(now())
  @@unique([presetId, version])
}

model CmsCustomTemplate {
  id String @id @default(cuid())
  organizationId String @default("")
  name String @db.VarChar(200)
  description String? @db.Text
  category String @db.VarChar(50)
  collection String @db.VarChar(100)
  defaultSections Json
  defaultTheme Json
  sourceRoute String @db.VarChar(500)
  createdBy String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([organizationId, name])
}

model CmsAsset {
  id String @id @default(cuid())
  filename String @db.VarChar(500)
  mimeType String @db.VarChar(100)
  size Int
  storageUrl String @db.Text
  altText String? @db.VarChar(500)
  metadata Json?
  uploadedBy String?
  isPublic Boolean @default(false)
  organizationId String @default("")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model CmsPageTemplate {
  id String @id @default(cuid())
  name String @db.VarChar(300)
  description String? @db.Text
  slots Json
  collectionSlug String? @db.VarChar(100)
  organizationId String @default("")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([name, organizationId])
}

model CmsGlobalSection {
  id String @id @default(cuid())
  key String @db.VarChar(100)
  component String @db.VarChar(100)
  props Json?
  organizationId String @default("")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([key, organizationId])
}

model CmsPublisherPost {
  id String @id @default(cuid())
  contentItemId String
  organizationId String @default("")
  siteId String
  destinationId String
  route String @db.VarChar(500)
  status CmsPublisherPostStatus @default(DRAFT)
  schemaVersion Int @default(1)
  title String? @db.VarChar(500)
  subtitle String? @db.VarChar(500)
  publicationDate DateTime
  tags String[]
  content Json
  metadata Json?
  publishedAt DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([contentItemId, organizationId])
  @@unique([organizationId, siteId, route])
}
`;

// no-test-ok — data only.
