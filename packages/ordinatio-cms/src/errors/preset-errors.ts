// ===========================================
// CMS SECTION PRESET ERRORS (CMS_230-CMS_237)
// ===========================================

import type { CmsErrorDef } from './types';

export const PRESET_ERRORS: Record<string, CmsErrorDef> = {
  CMS_230: {
    code: 'CMS_230',
    file: 'src/errors/preset-errors.ts + packages/ordinatio-cms/src/api/view-update.ts',
    function: 'preset CRUD / PATCH (live-link a slot to a variation)',
    severity: 'high',
    recoverable: false,
    description: 'Section preset not found or does not belong to this organization',
    diagnosis: [
      { step: 'Verify presetId in DB', check: 'SELECT * FROM "CmsSectionPreset" WHERE id=? AND "organizationId"=?' },
    ],
  },
  CMS_VARIATION_LIST: {
    code: 'CMS_VARIATION_LIST',
    file: 'packages/ordinatio-cms/src/api/variations.ts',
    function: 'listVariations',
    severity: 'medium',
    recoverable: true,
    description: 'Listing a section\'s variations failed (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — storage error code or connection failure; find the log entry with this ref' },
    ],
  },
  CMS_231: {
    code: 'CMS_231',
    file: 'packages/ordinatio-cms/src/api/variations.ts',
    function: 'createVariation',
    severity: 'high',
    recoverable: false,
    description: 'Saving a new section variation failed (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — a storage failure while saving the variation or its first version, a uniqueness error that is not about the name, or an unreadable request body' },
    ],
  },
  CMS_232: {
    code: 'CMS_232',
    file: 'src/errors/preset-errors.ts',
    function: 'updatePreset',
    severity: 'high',
    recoverable: false,
    description: 'Section preset update failed',
    diagnosis: [
      { step: 'Check preset exists and belongs to org', check: 'findFirst returned null before update' },
    ],
  },
  CMS_233: {
    code: 'CMS_233',
    file: 'src/errors/preset-errors.ts',
    function: 'deletePreset',
    severity: 'high',
    recoverable: false,
    description: 'Section preset deletion failed',
    diagnosis: [
      { step: 'Check preset exists and belongs to org', check: 'findFirst returned null before delete' },
    ],
  },
  CMS_234: {
    code: 'CMS_234',
    file: 'src/errors/preset-errors.ts',
    function: 'validateSectionType',
    severity: 'medium',
    recoverable: true,
    description: 'Unknown section type — not in the registered section registry',
    diagnosis: [
      { step: 'Call listSections() and log result', check: 'type not in array of SectionMeta.id values' },
      { step: 'Check if section module was loaded', check: 'Ensure registerSection() was called for this type' },
    ],
  },
  CMS_235: {
    code: 'CMS_235',
    file: 'src/errors/preset-errors.ts',
    function: 'previewSection',
    severity: 'medium',
    recoverable: true,
    description: 'Section preview render failed — getSection(type).render(ctx) threw',
    diagnosis: [
      { step: 'Check sectionType is registered', check: 'getSection(type) returns null → type not registered' },
      { step: 'Check props shape', check: 'section renderer threw on the provided props — check props JSON' },
    ],
  },
  CMS_236: {
    code: 'CMS_236',
    file: 'src/errors/preset-errors.ts',
    function: 'previewSection',
    severity: 'medium',
    recoverable: true,
    description: 'Slot not found for this organization — CmsViewSlot lookup scoped via parent CmsView.organizationId returned no row',
    diagnosis: [
      { step: 'Verify slotId in DB, scoped through view', check: 'SELECT s.* FROM "CmsViewSlot" s JOIN "CmsView" v ON v.id = s."viewId" WHERE s.id=? AND v."organizationId"=?' },
      { step: 'Check for cross-tenant probing', check: 'slotId exists but belongs to a different organizationId — log id + requesting user' },
    ],
  },
  CMS_237: {
    code: 'CMS_237',
    file: 'src/errors/preset-errors.ts',
    function: 'createOrRenamePreset',
    severity: 'low',
    recoverable: true,
    description: 'A section preset with this name already exists for this section type + organization (unique constraint) — thrown on both POST create and PATCH rename',
    diagnosis: [
      { step: 'Check unique constraint', check: '@@unique([sectionType, organizationId, name]) on CmsSectionPreset — P2002' },
      { step: 'User-facing — ask them to pick a different name or edit the existing variation', check: 'n/a, not a system fault' },
    ],
  },
};
