// ===========================================
// VISUAL EDITOR — CLIENT-SAFE SUBPATH (@ordinatio/cms/editor)
// ===========================================
// The one genuinely-React corner of this package. Everything else in
// @ordinatio/cms is server-safe HTML-string rendering (see templates/
// renderer.ts's own header) — React becomes a peer dependency of this
// package for the FIRST time here, scoped to this subpath only (the main
// `@ordinatio/cms` barrel stays React-free; `getSectionFieldSchema` itself
// is also exported there, server-safe, with zero React — this subpath only
// adds the FORM that consumes it). Mirrors @ordinatio/ui's own precedent for
// a package whose only job is to ship real React components (see that
// package's tsup.config.ts for the matching 'use client' banner approach
// this package's own tsup.config.ts now uses too, scoped to this one entry).
// ===========================================
// no-test-ok: a pure re-export barrel, zero logic of its own (matches
// variations/client.ts's own established precedent) — GenericSectionForm's
// real behavior is tested at its own definition (generic-section-form.test.tsx);
// this file's only real claim (that the subpath resolves to the right
// exports from the real BUILT output) was verified directly during this
// task's build via a fresh isolated-process import of dist/editor/client.mjs.

export { GenericSectionForm } from './generic-section-form';
export type {
  GenericSectionFormProps,
  RenderImageField,
  RenderImageFieldArgs,
  SectionFormData,
  SectionFieldValue,
} from './generic-section-form';

// Re-exported for convenience so a consumer of GenericSectionForm doesn't
// need a second import from the server-safe package root just to type its
// own data/onChange shapes against the real field schema.
export type { SectionFieldWidget, SectionFieldDescriptor, SectionFieldSchema, SectionTransitionFieldDescriptor } from './field-schema';
