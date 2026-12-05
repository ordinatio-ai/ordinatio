// Error registry for the template subsystem: CMS_300–CMS_308 (rendering and
// registration), CMS_341–CMS_348 (template capture, structural guard, field
// schema), CMS_349–CMS_351 (theme activation) and CMS_352 (section transition
// defaults). CMS_309–CMS_340 belong to
// publisher/errors.ts; do not allocate from that range here.

import type { CmsErrorDef } from '../errors/types';

export const TEMPLATE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_300: {
    code: 'CMS_300',
    file: 'templates/registry.ts',
    function: 'getTemplate',
    severity: 'high',
    recoverable: false,
    description: 'Template not found in registry',
    diagnosis: [
      { step: 'Check template ID', check: 'Verify CmsView.template matches a registered template ID' },
      { step: 'Check registration', check: "Ensure the template is listed in the active theme's templates" },
    ],
  },
  CMS_301: {
    code: 'CMS_301',
    file: 'templates/sections/types.ts',
    function: 'getSection',
    severity: 'high',
    recoverable: true,
    description: 'Section renderer not found',
    diagnosis: [
      { step: 'Check section ID', check: 'Verify CmsViewSlot.component matches a registered section ID' },
      { step: 'Check registration', check: 'Ensure section is registered in sections/types.ts' },
    ],
  },
  CMS_302: {
    code: 'CMS_302',
    file: 'templates/theme.ts',
    function: 'resolveTheme',
    severity: 'medium',
    recoverable: true,
    description: 'Theme resolution failed — invalid color format or missing required field',
    diagnosis: [
      { step: 'Check color values', check: 'All colors must be valid hex (#RRGGBB) or CSS color strings' },
      { step: 'Check theme override', check: 'CmsView.metadata.theme must match ThemeConfig shape' },
    ],
  },
  CMS_303: {
    code: 'CMS_303',
    file: 'templates/critical-css.ts',
    function: 'collectCriticalCSS',
    severity: 'low',
    recoverable: true,
    description: 'Critical CSS exceeds 15KB budget',
    diagnosis: [
      { step: 'Check section count', check: 'Page may have too many sections — consider reducing' },
      { step: 'Check section CSS', check: 'Individual section CSS may be bloated — review for redundancy' },
    ],
  },
  CMS_304: {
    code: 'CMS_304',
    file: 'templates/renderer.ts',
    function: 'renderSection',
    severity: 'medium',
    recoverable: true,
    description: 'Section render error — malformed or missing data for section',
    diagnosis: [
      { step: 'Check data source', check: 'CmsViewSlot.dataSource must return data matching section expectations' },
      { step: 'Check required props', check: 'Section may require specific props in CmsViewSlot.props' },
    ],
  },
  CMS_305: {
    code: 'CMS_305',
    file: 'templates/image-utils.ts',
    function: 'resolveAsset',
    severity: 'low',
    recoverable: true,
    description: 'Asset resolution failed — resolveAsset returned empty or null',
    diagnosis: [
      { step: 'Check asset ID', check: 'Verify the asset ID exists in CmsAsset table' },
      { step: 'Check resolver', check: 'The resolveAsset callback must be provided in RenderPageOptions' },
    ],
  },
  CMS_306: {
    code: 'CMS_306',
    file: 'templates/renderer.ts',
    function: 'renderPage',
    severity: 'high',
    recoverable: false,
    description: 'Template document wrapper failed to produce valid HTML',
    diagnosis: [
      { step: 'Check template', check: 'Template documentWrapper function must return valid HTML' },
      { step: 'Check theme', check: 'ResolvedTheme may have invalid CSS that breaks the document' },
    ],
  },
  CMS_307: {
    code: 'CMS_307',
    file: 'templates/registry.ts',
    function: 'registerTemplate (also themes/activate.ts activateTheme)',
    severity: 'high',
    recoverable: false,
    description: 'A template definition was registered without a collection slug — it would be invisible to collection grouping',
    diagnosis: [
      { step: 'Check the preset file', check: "every TemplateDefinition must set collection (use LAUNCH_COLLECTION_SLUG until Phase 3's branding)" },
    ],
  },
  CMS_308: {
    code: 'CMS_308',
    file: 'templates/registry.ts',
    function: 'registerTemplate (also themes/activate.ts activateTheme)',
    severity: 'high',
    recoverable: false,
    description: 'Two template definitions share the same id — the second registration is refused',
    diagnosis: [
      { step: 'Check the active theme', check: 'two of its templates declare the same id, or a host registered that id itself' },
    ],
  },
  CMS_341: {
    code: 'CMS_341',
    file: 'templates/registry.ts',
    function: 'customTemplateRowToDefinition',
    severity: 'high',
    recoverable: false,
    description: 'A CmsCustomTemplate row\'s defaultSections column is not a real array — the row is malformed and cannot be converted into a usable template',
    diagnosis: [
      { step: 'Check the row directly', check: 'SELECT "defaultSections" FROM "CmsCustomTemplate" WHERE id = <templateId> — confirm it is a JSON array' },
      { step: 'Check the write path', check: 'Task #149\'s capture route must validate shape before persisting; this error means something wrote a row that route would have refused' },
    ],
  },
  CMS_342: {
    code: 'CMS_342',
    file: 'packages/ordinatio-cms/src/api/custom-templates.ts',
    function: 'captureTemplate',
    severity: 'medium',
    recoverable: true,
    description: 'The source page for a template capture was not found (or belongs to a different organization)',
    diagnosis: [
      { step: 'Check viewId', check: 'Verify the CmsView id exists and belongs to the calling organization' },
    ],
  },
  CMS_343: {
    code: 'CMS_343',
    file: 'packages/ordinatio-cms/src/api/custom-templates.ts',
    function: 'captureTemplate',
    severity: 'medium',
    recoverable: true,
    description: 'A page could not be captured into a template — one or more of its sections failed the structural self-check (see captureSlotsAsSections)',
    diagnosis: [
      { step: 'Check the response body', check: 'failures[] names the exact slot/component or duplicate-slotName problem' },
    ],
  },
  CMS_344: {
    code: 'CMS_344',
    file: 'packages/ordinatio-cms/src/api/custom-templates.ts',
    function: 'captureTemplate',
    severity: 'low',
    recoverable: true,
    description: 'A custom template with this name already exists for this organization',
    diagnosis: [
      { step: 'Check the name', check: 'CmsCustomTemplate has a unique (organizationId, name) constraint — pick a different name or update the existing one' },
    ],
  },
  CMS_345: {
    code: 'CMS_345',
    file: 'packages/ordinatio-cms/src/api/custom-templates.ts',
    function: 'listSavedTemplates / captureTemplate',
    severity: 'medium',
    recoverable: true,
    description: 'Template capture failed for a reason other than source-not-found (CMS_342), a structural self-check failure (CMS_343), or a name conflict (CMS_344)',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code, connection failure, or serialization issue' },
    ],
  },
  CMS_346: {
    code: 'CMS_346',
    file: 'templates/structural-guard.ts',
    function: 'assertStructuralMatch',
    severity: 'high',
    recoverable: true,
    description: 'A page no longer satisfies its assigned template\'s required structural skeleton — a required section is missing, replaced with a different component, or out of relative order',
    diagnosis: [
      { step: 'Read context.violations', check: 'each line names exactly which required section is missing or out of order, in plain language' },
      { step: 'Check the write that triggered this', check: 'either restore the required section/order, or deliberately register a new template if this is an intentional structural change' },
    ],
  },
  CMS_347: {
    code: 'CMS_347',
    file: 'editor/field-schema.ts',
    function: 'getSectionFieldSchema',
    severity: 'medium',
    recoverable: true,
    description: 'getSectionFieldSchema was asked for a component id that is not a registered section',
    diagnosis: [
      { step: 'Check the componentId', check: 'it must match a real CmsViewSlot.component value — a typo, or a section registered after this call site was written, both produce this' },
      { step: 'Confirm the template preset is imported', check: 'a section only registers at import time (templates/presets/index.ts) — importing the right preset file usually fixes this' },
    ],
  },
  CMS_348: {
    code: 'CMS_348',
    file: 'packages/ordinatio-cms/src/api/custom-templates.ts',
    function: 'captureTemplate',
    severity: 'low',
    recoverable: true,
    description: 'A capture request targeted the locked master showcase view (/_guide or any isLocked=true row) — refused, matching the exclusion scripts/verify-page-template-match.ts and scripts/backfill-page-templates.ts already apply (a showcase of every section\'s own master state is not a real page bound to any one template\'s structural recipe)',
    diagnosis: [
      { step: 'Confirm the targeted view/route', check: 'the master showcase view is never a valid capture source — capture a real, ordinary page instead' },
    ],
  },
  CMS_349: {
    code: 'CMS_349',
    file: 'themes/activate.ts',
    function: 'activateTheme',
    severity: 'high',
    recoverable: false,
    description: 'A theme was activated without a template whose id is "default" — pages naming an unknown template would have nothing to render through',
    diagnosis: [
      { step: 'Check the theme object', check: 'its templates array contains a TemplateDefinition with id "default"' },
    ],
  },
  CMS_350: {
    code: 'CMS_350',
    file: 'themes/activate.ts',
    function: 'activateTheme',
    severity: 'high',
    recoverable: false,
    description: 'A theme was activated with a booking widget host that is not a bare https origin — the value is written into a script tag, so anything else is refused',
    diagnosis: [
      { step: 'Check integrations.bookingWidgetBaseUrl', check: 'it is exactly scheme + host (+ port), https only, with no path, query, or trailing slash — e.g. "https://booking.example.com"' },
    ],
  },
  CMS_351: {
    code: 'CMS_351',
    file: 'themes/activate.ts',
    function: 'activateTheme',
    severity: 'high',
    recoverable: false,
    description: 'A theme was activated with a palette brand value that is not a CSS colour — the value is written into every page stylesheet, so anything else is refused',
    diagnosis: [
      { step: 'Check palette.brand', check: 'it is a hex colour (#rgb to #rrggbbaa), a colour name, or an rgb()/hsl() function' },
    ],
  },
  CMS_352: {
    code: 'CMS_352',
    file: 'templates/section-transitions/render.ts',
    function: 'assertSectionTransitionDefaults',
    severity: 'medium',
    recoverable: false,
    description: 'A theme or a page template set a default section transition that is not on the list — the theme is not activated and the template is not registered',
    diagnosis: [
      { step: 'Check sectionTransitions on the theme and on each of its templates', check: 'it is an object whose "in" is one of SECTION_TRANSITIONS_IN and whose "out" is one of SECTION_TRANSITIONS_OUT; either may be left out' },
    ],
  },
};
