// IHS
/**
 * @ordinatio/cms — Agent-First Enterprise Content Management
 *
 * Facts live in structured entities.
 * Pages render those facts.
 * Agents maintain the knowledge.
 *
 * Built as a Canonical module under the Ordinatio architecture.
 * Zero app-layer dependencies — all side effects injected via callbacks.
 */

// --- Types ---
export type {
  VerificationStatus,
  ContentType,
  SchemaKind,
  SchemaFieldDef,
  SchemaConstraint,
  CmsMutationCallbacks,
  ListOptions,
  ListArtifactOptions,
  ListSchemaTypeOptions,
} from './types';

export {
  VERIFICATION_STATES,
  CONTENT_TYPES,
  SCHEMA_KINDS,
} from './types';

// --- Errors ---
export { cmsError, hasCmsRef, extractCmsRef, CMS_ERRORS, SCHEMA_ERRORS, ARTIFACT_ERRORS, VERIFICATION_ERRORS, PRESET_ERRORS, SSG_ERRORS } from './errors';
export type { CmsErrorDef, ErrorDiagnosis } from './errors';

// --- Feature Flags (Rule 4) ---
export { CMS_FEATURES, CMS_DEFAULT_FLAGS, isFeatureEnabled, requireCmsEnabled } from './features';
export type { CmsFeatureFlag } from './features';

// --- Schemas (Zod validation) ---
export * from './schemas';

// --- Schema Engine ---
export { createSchemaType, updateSchemaType, activateSchemaType, deactivateSchemaType } from './schema/schema-mutations';
export { getSchemaType, getSchemaTypeById, listSchemaTypes, getFieldsForType } from './schema/schema-queries';
export { validateAgainstSchema } from './schema/schema-validation';
export type { ValidationResult, ValidationError, ValidationWarning } from './schema/schema-validation';

// --- Artifact Engine ---
export { createArtifact, updateArtifact, publishArtifact, archiveArtifact } from './artifacts/artifact-mutations';
export { getArtifact, getArtifactBySlug, listArtifacts } from './artifacts/artifact-queries';
export { createVersion, getVersions, getVersion, rollbackToVersion } from './artifacts/artifact-versions';

// --- Dependency Tracking ---
export { scanForReferences, hasReferences, countReferences } from './dependencies/dependency-scanner';
export type { EntityReference } from './dependencies/dependency-scanner';
export { refreshDependencies, markDependenciesStale, clearStaleDependencies } from './dependencies/dependency-mutations';
export { getDependents, getArtifactDependencies, getStaleDependencies, getImpactAnalysis, getStaleDependencyCount } from './dependencies/dependency-queries';

// --- Artifact Renderer ---
export { renderArtifact } from './artifacts/artifact-renderer';
export type { ResolvedReference, RenderResult, EntityFieldResolver } from './artifacts/artifact-renderer';

// --- Feeds ---
export { generateRSS, generateJSONFeed } from './feeds/feed-generator';
export type { FeedItem, FeedConfig } from './feeds/feed-generator';
export { getFeedItems } from './feeds/feed-queries';

// --- Assets ---
export { createAsset, updateAssetMetadata, deleteAsset } from './assets/asset-mutations';
export type { CreateAssetInput } from './assets/asset-mutations';
export { getAsset, listAssets } from './assets/asset-queries';
export { buildAssetUrlMap, extractAssetIdsFromPageData } from './assets/blob-url-map';
export { sanitizeBlobFilename, decodeDataUrl } from './assets/blob-storage-helpers';

// --- Freshness ---
export { checkFreshness, getRefreshQueue, getFreshnessScore } from './verification/freshness-monitor';
export type { FreshnessReport } from './verification/freshness-monitor';

// --- SSG ---
export { buildPageData, buildSiteIndex } from './ssg/builder';
export type { PageData, SiteIndex } from './ssg/builder';
// escapeHtml (Task #68): sitemap.xml's <loc> entries need the exact same 5
// XML-predefined-entity escaping HTML attribute values need — reused rather
// than duplicated once it gained a real app-level (non-package) caller.
export { escapeHtml } from './templates/image-utils';
// sanitizeRichText (Task #118): apps/web's render-reply.ts (the ask-widget's
// iframe reply — a third render surface for FaqEntry.answer) sanitizes with
// this exact function too, not apps/web's own broader sanitizeHtml — see
// sanitize-rich-text.ts's own header for why cross-surface parity matters.
export { sanitizeRichText } from './templates/sanitize-rich-text';
// Page-level customCss escape hatch (2026-09-27) — PAGE_CUSTOM_CSS_MAX_LENGTH
// is exported so apps/web's write-boundary Zod schema (view-patch.ts) shares
// the SAME bound the render-time sanitizer enforces, rather than an
// independently-duplicated number the two could silently drift apart on.
export { sanitizePageCustomCss, PAGE_CUSTOM_CSS_MAX_LENGTH } from './templates/sanitize-page-css';
export { mergeGlobalSections, mergeGlobalSectionComponents, fetchGlobalSections, GLOBAL_SECTION_KEYS } from './ssg/global-sections';
export type { GlobalSectionRecord, PageSlot } from './ssg/global-sections';
export { buildPreviewPageData } from './ssg/preview';
export type { PreviewView } from './ssg/preview';

// --- AI Communication Layer ---
export { buildIdentity } from './ai/identity';
export type { SiteIdentity } from './ai/identity';
export { buildKnowledgePack } from './ai/knowledge-pack';
export type { KnowledgePack } from './ai/knowledge-pack';
export { buildUpdatesFeed } from './ai/updates';
export type { UpdateEntry, UpdatesFeed } from './ai/updates';

// --- Section Variations V2 — live-linking (World A) engine (#38) ---
export { getVariationBlastRadius } from './variations/variation-blast-radius';
export type { BlastRadius, BlastRadiusPage } from './variations/variation-blast-radius';
export { createPresetVersion } from './variations/variation-versions';
export type { CreatePresetVersionInput } from './variations/variation-versions';
export { inlineAndDeleteVariation } from './variations/variation-delete';
export type { InlineAndDeleteResult } from './variations/variation-delete';
// Variations V2 — undo / history (Task #39, W10B)
export { revertPresetToVersion } from './variations/variation-revert';
export type { RevertPresetInput } from './variations/variation-revert';
export { listPresetVersions, HISTORY_PAGE_SIZE } from './variations/variation-history';
export type { PresetVersionSummary } from './variations/variation-history';
export { resolveVariationLooks } from './ssg/variation-links';

// --- Section Variations V2 — auto naming + self-describing ID card (#40, W10A) ---
export {
  generateVariationName,
  VARIATION_ADJECTIVES,
  VARIATION_ANIMALS,
  VARIATION_NAME_SPACE,
  NAMING_MAX_ATTEMPTS,
} from './variations/variation-naming';
export { buildVariationIdCard, variationUsageSentence, normalizePageCount, sharedLookStateFor } from './variations/variation-id-card';
export type { VariationIdCard, VariationIdCardInput, SharedLookState } from './variations/variation-id-card';

// --- Section Variations V2 — page-building-by-name (#41, W11A, capstone) ---
export {
  planPageAssembly,
  resolveSectionType,
  matchByName,
  normalizeName,
} from './variations/page-assembly';
export type {
  AssemblyItemInput,
  AssemblyPlan,
  ResolvedSlot,
  AssemblyRefusal,
  SectionResolution,
  NameMatch,
} from './variations/page-assembly';

// --- Agent Interface ---
export { proposeNewContent, proposeContentUpdate } from './agent/agent-proposals';
export type { AgentProposal } from './agent/agent-proposals';
export { getStaleContentForAgent, getContentGaps, getAgentContextSummary } from './agent/agent-monitor';

// --- Templates ---
export { renderPage } from './templates/renderer';
export type { RenderedPage, RenderPageOptions, TemplateDefinition, ThemeConfig, ResolvedTheme } from './templates/types';
export type { SectionRenderer, SectionMeta, SectionContext, TemplateCategory } from './templates/types';
export { TEMPLATE_CATEGORIES } from './templates/types';
export { registerTemplate, getTemplate, listTemplates, listTemplatesByCategory, getTemplateCount, LAUNCH_COLLECTION_SLUG } from './templates/registry';
export { registerSection, getSection, listSections, listSectionsByCategory, collectCSS } from './templates/sections/types';
// Custom templates (Batch 11, Task #148 — Self-Service Template Capture)
export { getCustomTemplate, listCustomTemplates, customTemplateRowToDefinition } from './templates/registry';
// Visual live-edit overlay (Batch 12, Task #155) — the typed message contract
// a host app's postMessage listener narrows on; see overlay-kit.ts's own
// header for why this is vanilla HTML/CSS/JS, not a React component.
export type { CmsEditorOutboundMessage } from './editor/overlay-kit';
export { CMS_EDITOR_MESSAGE_SOURCE } from './editor/overlay-kit';
// Generic, schema-driven section-field classification (Batch 12, Task #156)
// — lets a host app render ONE generic edit form for every section type
// instead of a hand-written React component per type. Server-safe (no
// React) — the React-ful GenericSectionForm that consumes this lives in
// the separate @ordinatio/cms/editor client subpath (Task #157).
export { getSectionFieldSchema } from './editor/field-schema';
export type { SectionFieldWidget, SectionFieldDescriptor, SectionFieldSchema, SectionTransitionFieldDescriptor } from './editor/field-schema';
// Two-tier candidate resolution (Batch 11, Task #154)
export { resolveTemplateCandidates } from './templates/registry';
export { captureSlotsAsSections, describeCaptureFailures } from './templates/template-capture';
export type { CapturedSlot, CaptureResult, CaptureFailure, UnregisteredComponentFailure } from './templates/template-capture';

// Whole-page structural match (Batch 11 — Whole-Page Template Protection)
export { compareSlotsToTemplate, describeStructuralViolations, classifyAgainstTemplates, hasRequiredSection } from './templates/template-structure-match';
export type { StructuralViolation, TemplateStructureMatchResult, MissingRequiredSectionViolation, OutOfOrderViolation, TemplateClassification } from './templates/template-structure-match';
// Template backfill planning (Batch 11, Task #141)
export { planTemplateBackfill, toPlannedUpdates, plansMatch } from './templates/backfill-plan';
// Shared structural-match guard (Batch 11, Task #142) — the throwing
// primitive Tasks #143/#144 both call before they write.
export { assertStructuralMatch } from './templates/structural-guard';
export type { StructuralGuardContext } from './templates/structural-guard';
export type { BackfillPageInput, BackfillAction, BackfillPlanEntry, PlannedUpdate } from './templates/backfill-plan';

// Section Variations V2 — look-vs-words split engine (design rule 2)
export { splitLookWords, mergeLookWords, resolveSlotRenderProps, SECTION_LOOK_WORDS } from './templates/look-words';
export type { SectionLookWords, LookWords, SectionProps, RenderSlotShape } from './templates/look-words';
// Test harnesses build the resolved CSS (template-literal interpolations
// executed) for a given palette. App code should not use it — it is the
// stylesheet for the reference-based sections specifically.
export { buildFeatureCSS } from './templates/sections/feature-sections';
export { resolveTheme, DEFAULT_THEME, generateFontFaces } from './templates/theme';
export { activateTheme } from './themes/activate';
export { getActiveTheme } from './themes/active';
export { neutralTheme } from './themes/neutral';
export { hubTemplate } from './templates/presets/hub';
export { spokeArticleTemplate } from './templates/presets/spoke-article';
export { standardDocumentWrapper } from './templates/presets/document-wrapper';
export { themeStudio } from './themes/studio';
export { themedCss } from './templates/sections/types';
// Section transitions: how sections hand over while a visitor scrolls.
export {
  SECTION_TRANSITION_IN_KEY,
  SECTION_TRANSITION_OUT_KEY,
  SECTION_TRANSITIONS_IN,
  SECTION_TRANSITIONS_OUT,
  CALM_SECTION_TRANSITIONS_IN,
  CALM_SECTION_TRANSITIONS_OUT,
  SECTION_TRANSITION_LABELS,
  allowedSectionTransitions,
} from './templates/section-transitions/words';
export type { SectionTransitionIn, SectionTransitionOut, SectionTransitionSupport, SectionTransitionDefaults } from './templates/section-transitions/words';
export { resolveSectionTransition, findSectionTransitionProblem } from './templates/section-transitions/render';
export type { ResolvedSectionTransition, SectionTransitionProblem } from './templates/section-transitions/render';
export { sectionTransitionsCss } from './templates/section-transitions/css';
export { SECTION_TRANSITIONS_SCRIPT } from './templates/section-transitions/script';
export type { CmsTheme, ThemePalette, ThemeIntegrations, ThemedCss } from './themes/types';
export { TEMPLATE_ERRORS } from './templates/errors';
// Storage boundary
export { CMS_STORAGE_OPERATIONS, CMS_STORAGE_MODELS } from './storage/manifest';
export type { CmsStorageModel, CmsStorageOperation } from './storage/manifest';
export { CMS_STORAGE_ERROR_CODES } from './storage/types';
export type { CmsStorage, CmsStorageTables, CmsStorageArgs, CmsRow } from './storage/types';
export { asCmsStorage } from './storage/as-storage';
export { createPostgresStorage, findMissingStorageOperations } from './storage/postgres';
export { setupCmsTables, schemaStatement, isSchemaName, CMS_TABLE_NAMES } from './storage/setup';
export type { SqlExecutor } from './storage/setup';
export { CMS_SETUP_STATEMENTS } from './storage/setup-sql';
export { runCli, setupScript } from './storage/setup-cli';
export type { CliIo } from './storage/setup-cli';
export { createFileStorage } from './storage/file/storage';
export type { FileStorageOptions } from './storage/file/storage';
export { folderFileStore, memoryFileStore } from './storage/file/store';
export type { CmsFileStore, FileSystemLike } from './storage/file/store';
export { CmsStorageFailure } from './storage/file/failures';
export { copyCmsContent } from './storage/copy';
export { CMS_STORAGE_BEHAVIOR, columnsNeverFilled, seedFullCmsContent } from './storage/behavior';
export { uniqueViolationColumns } from './storage/violations';
export type { StorageBehaviorCase } from './storage/behavior';
export { MASTER_VIEW_ROUTE, MASTER_LOCKED_MESSAGE, isMasterView } from './variations/master-view';
export { describeCms } from './describe';
export type { CmsDescription, DescribeOptions } from './describe';
export { CMS_VERSION } from './version';
export { createCmsPublicApi } from './api/public-index';
export type { CmsPublicApi, CmsPublicHost, CmsPublicSite } from './api/public-index';
export { createCmsApi, readReviewQueues, readEntityDependents, QUEUE_PAGE_SIZE, DEPENDENTS_PAGE_SIZE, DEFAULT_CUSTOM_TEMPLATE_COLLECTION } from './api';
export type { CmsAccess, CmsApi, CmsContentChange, CmsFeature, CmsHandler, CmsHost, CmsLogger, CmsRateKind, ReviewQueues, EntityDependents } from './api';
// Import presets to auto-register all sections + templates
import './templates/presets';

// --- Verification ---
export { VALID_TRANSITIONS, canTransition, transition, getStatusLabel, getStatusBadge } from './verification/state-machine';
export { proposeVerification, approveVerification, rejectVerification, markStale, deprecate, markAsCurrent } from './verification/verification-mutations';
export { getVerificationHistory, getPendingReviews, getContentByStatus, getStaleCount, getPendingCount } from './verification/verification-queries';

// --- Publisher (Task #82: ContentItem/ContentBlock/PublishContext, types
// only. Task #83: PublisherAdapter contract + registerAdapter/getAdapter —
// no adapter implementations shipped, by design. Task #84: publish-engine.ts
// — the Ordinatio-hosted destination's own real implementation of the 5
// handoff-doc operations, reusing renderPage/PageSlot assembly directly
// (does NOT go through registerAdapter/getAdapter — see publish-engine.ts's
// own header for why). Task #101: contentItemFromPublisherPostRow +
// queryPublishedPublisherPosts — the row->ContentItem read path Tasks
// #82-87 built but never wired to a real reader; consumed by
// apps/public-site/scripts/build.ts (static rendering) and
// apps/web/src/app/api/cms/feeds/route.ts (getPublisherFeedItems, feed
// merge) — see src/publisher/*.ts for the full scope statement) ---
export type { ContentItem, ContentBlock } from './publisher/content-item';
export type { PublishContext } from './publisher/publish-context';
export type {
  PublisherAdapter,
  AdapterCapabilities,
  AdapterConfig,
  AdapterCredentials,
  AdapterValidationResult,
  PreviewResult,
  ChangeSet,
  PublishResult,
} from './publisher/adapter-contract';
export { createCredentials } from './publisher/adapter-contract';
// clearAdapterRegistry is deliberately NOT barrel-exported — matches
// clearTemplateRegistry's precedent (templates/registry.ts), which is also
// test-only and not part of the public surface. Both remain importable
// directly from their own module for the test files that need them.
export { registerAdapter, getAdapter, listAdapters, getAdapterCount } from './publisher/adapter-registry';
export {
  isSafeHttpUrl,
  validateContentBlockUrls,
  renderContentBlocks,
  buildPublisherPageData,
  contentItemFromPublisherPostRow,
} from './publisher/publish-content-render';
export type { PublisherPostRowForContentItem } from './publisher/publish-content-render';
export {
  createOrReplacePost,
  deletePost,
  publishSite,
  validateConnection,
  preview as previewPublisherContentItem,
  buildPublisherSiteIndex,
  getPublisherFeedItems,
  queryPublishedPublisherPosts,
  countPublishedPostsAtOtherSites,
} from './publisher/publish-engine';
export type { PublisherEnginePrismaLike, PublishEngineOptions, PublisherPostRow } from './publisher/publish-engine';
export type { PublisherQueryPrismaLike } from './publisher/publish-site-index';
