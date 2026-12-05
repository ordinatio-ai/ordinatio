// The CMS's editing API as plain request handlers. A host mounts them under
// whatever routes its framework uses and supplies the one thing the CMS will
// not decide for itself: who may edit.
//
//   const cms = createCmsApi({ authorize: request => whoIsAsking(request) });
//
//   // Next.js: app/api/cms/sections/route.ts
//   export const GET = (request: Request) => cms.sections.list(request);

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { listAssets, uploadAsset } from './assets';
import { listContent, createContent } from './content';
import { changeContentStatus, getContent, updateContent } from './content-detail';
import { captureTemplate, listSavedTemplates } from './custom-templates';
import { getGlobalSection, updateGlobalSection } from './global-sections';
import { summarizeContentHealth } from './health-summary';
import type { CmsAccess, CmsHost } from './host';
import { assemblePage } from './page-assembly';
import { getKnowledgeType, updateKnowledgeType } from './knowledge-detail';
import { listKnowledgeTypes } from './knowledge-list';
import { deletePageTemplate, listPageTemplates, savePageTemplate } from './page-templates';
import { listReviewQueues } from './review-queues';
import { listSectionCatalog } from './sections-list';
import { listTemplateCatalog } from './templates-list';
import { readVariationBlastRadius, removeVariation, updateVariation } from './variation-detail';
import { listVariationHistory, revertVariation } from './variation-history';
import { createVariation, listVariations } from './variations';
import { getView } from './view-detail';
import { createView, listViews } from './views';
import { previewPage, previewSection } from './preview';
import { addSection } from './slot-add';
import { removeSection } from './slot-remove';
import { reorderSections } from './slot-reorder';
import { changeViewStatus } from './view-lifecycle';
import { updateView } from './view-update';

export type { CmsAccess, CmsAssetStore, CmsBrandVisual, CmsContentChange, CmsFeature, CmsHost, CmsLogger, CmsPreviewOptions, CmsRateKind } from './host';
export type { CmsHandler } from './guarded';
export { DEFAULT_CUSTOM_TEMPLATE_COLLECTION } from '../templates/custom-template-defaults';
export { DEPENDENTS_PAGE_SIZE, readEntityDependents } from './knowledge-detail';
export type { EntityDependents } from './knowledge-detail';
export { QUEUE_PAGE_SIZE, readReviewQueues } from './review-queues';
export type { ReviewQueues } from './review-queues';

export function createCmsApi<Access extends CmsAccess = CmsAccess>(host: CmsHost<Access>) {
  // Refused at wiring time, so a host that forgot the check finds out when
  // it starts rather than by serving its content to everyone.
  if (typeof host?.authorize !== 'function') throw new ModuleError(cmsError('CMS_370'));
  return {
    assets: { list: listAssets(host), upload: uploadAsset(host) },
    content: {
      list: listContent(host),
      create: createContent(host),
      get: getContent(host),
      update: updateContent(host),
      act: changeContentStatus(host),
    },
    customTemplates: { list: listSavedTemplates(host), capture: captureTemplate(host) },
    globalSections: { get: getGlobalSection(host), update: updateGlobalSection(host) },
    health: { summary: summarizeContentHealth(host) },
    knowledge: { list: listKnowledgeTypes(host), get: getKnowledgeType(host), update: updateKnowledgeType(host) },
    pages: { assemble: assemblePage(host) },
    pageTemplates: { list: listPageTemplates(host), save: savePageTemplate(host), remove: deletePageTemplate(host) },
    preview: { page: previewPage(host), section: previewSection(host) },
    reviews: { list: listReviewQueues(host) },
    sections: { list: listSectionCatalog(host) },
    templates: { list: listTemplateCatalog(host) },
    variations: {
      list: listVariations(host),
      create: createVariation(host),
      blastRadius: readVariationBlastRadius(host),
      update: updateVariation(host),
      remove: removeVariation(host),
      history: listVariationHistory(host),
      revert: revertVariation(host),
    },
    views: {
      list: listViews(host),
      create: createView(host),
      get: getView(host),
      update: updateView(host),
      setStatus: changeViewStatus(host),
      addSection: addSection(host),
      reorderSections: reorderSections(host),
      removeSection: removeSection(host),
    },
  };
}

export type CmsApi = ReturnType<typeof createCmsApi<CmsAccess>>;
