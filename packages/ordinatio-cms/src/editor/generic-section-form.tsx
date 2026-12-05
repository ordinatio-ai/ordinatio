// ===========================================
// GENERIC SECTION FORM (Task #157, Batch 12; restyled 2026-10-14 — see
// below)
// ===========================================
// A single React form component that can edit ANY registered section's data,
// driven entirely by getSectionFieldSchema() (Task #156) — this is what makes
// the visual editor scale to "every block is editable" without a new
// hand-written React form per section type (apps/web's current EDITOR_MAP,
// 16 of 65+ section types covered, is exactly the ceiling this exists to
// remove — see field-schema.ts's own header).
//
// WIDGET -> INPUT MAPPING:
//   text     -> plain, styled <input type="text">, a friendly humanized label
//               (field-schema.ts's humanizeFieldKey) above it — never the raw
//               camelCase storage key.
//   textarea -> a real multi-line <textarea> for long-prose fields (body,
//               description, a quote, an FAQ answer...) — field-schema.ts's
//               own LONGTEXT_FIELD_NAMES classifies these by name. Found live
//               (2026-10-14, direct user report: "it looks like a bunch of
//               code"): a field whose real value is `'<p>True custom
//               starts...</p>'` rendered in a single-line text input shows
//               the literal HTML tags, cramped into one line — exactly what
//               read as "code" to a non-technical editor. A textarea alone
//               doesn't hide the tags (a real rich-text WYSIWYG is a bigger,
//               separate undertaking, deliberately not built this pass — see
//               that same incident's own record for the full account), but a
//               properly-sized, readable multi-line box is a genuine, honest
//               improvement over what shipped before.
//   link     -> <input type="url"> (still a plain string value; the "link"
//               widget only changes the input's type/validation hint).
//   image    -> delegated ENTIRELY to the host-supplied renderImageField
//               render prop — this package has no opinion on how a host app
//               stores or serves images/video (Vercel Blob, S3, a CDN...),
//               and never will. Deliberately covers BOTH image and video
//               fields under one widget kind (field-schema.ts's own header
//               explains why) — apps/web's real renderImageField now
//               resolves and previews either correctly (Task from the same
//               2026-10-14 incident).
//   list     -> ListFieldEditor below: add/remove rows, each row a real
//               labeled sub-form (one friendly-labeled input per key the
//               item's own data already has), NOT raw JSON text — see that
//               component's own header for exactly how an item's shape is
//               inferred without this package ever knowing it in advance.
// ===========================================
// DEPENDS ON: ./field-schema (getSectionFieldSchema, humanizeFieldKey)
// USED BY: a host app's visual page editor (apps/web's postMessage-driven
//   edit panel, Task #160) via the @ordinatio/cms/editor client subpath
//
// REMOUNT CONTRACT (load-bearing, not optional — found by independent
// review): ListFieldEditor keeps its own per-row draft state in React state,
// seeded ONCE from `data` on mount. It does NOT re-sync that state if a
// parent re-renders this component with a DIFFERENT section's `data` while
// keeping the same component instance alive (e.g. a host app reusing one
// mounted <GenericSectionForm> to edit slot A, then slot B, without
// changing anything React treats as an identity). A host app MUST pass a
// `key` prop that changes whenever componentId/the identity of the thing
// being edited changes (matching apps/web's own established preview-panel
// remount-key convention, `${updatedAt}-${refreshNonce}`) — never reuse one
// mounted instance across two different pieces of data.
//
// DISCLOSED, NOT FIXED (same root limitation as the list-editor's own "no
// per-item shape" scope note below): a field whose real stored value is a
// non-array, reached ONLY via a pre-existing data/classification mismatch
// (not reachable through any currently-registered section), silently
// coerces to `[]` the moment the admin touches that field (adds/edits/
// removes a row) — the original non-array value is overwritten, not
// preserved. There is no way to both let the admin add array items AND
// preserve an incompatible prior value; this is a tradeoff, not an
// oversight, but it is disclosed here since it was raised as a real
// finding during this task's own review.
//
// STYLING (new, 2026-10-14): this package has no UI-library dependency and
// must stay that way (Batch 12's own explicit instruction — this editor is
// meant to extract cleanly out of this monorepo, not carry an apps/web
// shadcn/Tailwind dependency with it). A single, self-contained <style>
// element (GENERIC_FORM_STYLES below, scoped entirely under
// .ocms-generic-section-form) ships WITH this component instead — zero
// build-tool CSS pipeline required, works in any host app. Multiple mounted
// instances each render their own identical <style> tag; browsers apply
// duplicate stylesheets harmlessly (no functional difference, a trivial
// byte cost at this scale) — not worth the complexity of de-duplicating.
// ===========================================

import { getSectionFieldSchema, type SectionFieldDescriptor } from './field-schema';
import { textValueOf, listValueOf, type SectionFieldValue, type SectionFormData, type RenderImageField } from './field-types';
import { ListFieldEditor } from './list-field-editor';

const GENERIC_FORM_STYLES = `
.ocms-generic-section-form { display: flex; flex-direction: column; gap: 16px; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
.ocms-generic-section-form .ocms-field { display: flex; flex-direction: column; gap: 6px; }
.ocms-generic-section-form .ocms-field > label { font-size: 13px; font-weight: 600; color: #374151; }
.ocms-generic-section-form .ocms-required-mark { color: #dc2626; margin-left: 2px; }
.ocms-generic-section-form input[type="text"],
.ocms-generic-section-form input[type="url"],
.ocms-generic-section-form select,
.ocms-generic-section-form textarea {
  font-family: inherit;
  font-size: 14px;
  padding: 8px 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #fff;
  color: #111827;
  width: 100%;
  box-sizing: border-box;
}
.ocms-generic-section-form input[type="text"]:focus,
.ocms-generic-section-form input[type="url"]:focus,
.ocms-generic-section-form textarea:focus {
  outline: 2px solid #2563eb;
  outline-offset: -1px;
  border-color: #2563eb;
}
.ocms-generic-section-form textarea { min-height: 96px; resize: vertical; line-height: 1.5; }
.ocms-generic-section-form .ocms-list-editor { display: flex; flex-direction: column; gap: 10px; }
.ocms-generic-section-form .ocms-list-item {
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 12px;
  background: #f9fafb;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ocms-generic-section-form .ocms-list-item-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.ocms-generic-section-form .ocms-remove-row-button,
.ocms-generic-section-form .ocms-add-row-button {
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #d1d5db;
  background: #fff;
  color: #374151;
  cursor: pointer;
  align-self: flex-start;
}
.ocms-generic-section-form .ocms-remove-row-button:hover,
.ocms-generic-section-form .ocms-add-row-button:hover { background: #f3f4f6; }
.ocms-generic-section-form .ocms-remove-row-button { color: #dc2626; border-color: #fecaca; }
.ocms-generic-section-form .ocms-remove-row-button:hover { background: #fef2f2; }
.ocms-generic-section-form .ocms-add-row-button { border-style: dashed; }
`;

export type {
  SectionFieldValue,
  SectionFormData,
  RenderImageFieldArgs,
  RenderImageField,
} from './field-types';

export interface GenericSectionFormProps {
  /** A registered section id (throws CMS_347 via getSectionFieldSchema if unknown). */
  componentId: string;
  /**
   * The section's current data — same shape as a CmsViewSlot's content/props.
   * A host app must remount this component (a changing `key` prop) whenever
   * it switches which section/slot `data` belongs to — see this file's own
   * header "REMOUNT CONTRACT" note. Reusing one mounted instance across two
   * different pieces of data is not supported.
   */
  data: SectionFormData;
  /** Called with the FULL updated data object on every field change (not a diff). */
  onChange: (data: SectionFormData) => void;
  renderImageField: RenderImageField;
}

export function GenericSectionForm({ componentId, data, onChange, renderImageField }: GenericSectionFormProps) {
  const schema = getSectionFieldSchema(componentId);

  const setField = (key: string, value: SectionFieldValue) => {
    onChange({ ...data, [key]: value });
  };

  return (
    <div className="ocms-generic-section-form" data-cms-generic-form={componentId}>
      <style>{GENERIC_FORM_STYLES}</style>
      {schema.fields.map((field) => (
        <FieldRow
          key={field.key}
          field={field}
          value={data[field.key]}
          onChange={(value) => setField(field.key, value)}
          renderImageField={renderImageField}
        />
      ))}
      {/* Section transitions: how the section comes in and goes out while a
          visitor scrolls. The same two dropdowns for every section (fewer
          choices for a calm one, none for the top and bottom bar). The first
          choice clears the pick. */}
      {schema.transitions.map((setting) => (
        <div className="ocms-field" key={setting.key} data-field-key={setting.key} data-field-widget="select">
          <label htmlFor={`ocms-${componentId}-${setting.key}`}>{setting.label}</label>
          <select
            id={`ocms-${componentId}-${setting.key}`}
            value={typeof data[setting.key] === 'string' ? (data[setting.key] as string) : ''}
            onChange={(event) => setField(setting.key, event.target.value)}
          >
            <option value="">No pick</option>
            {setting.allowedValues.map((choice) => (
              <option key={choice.value} value={choice.value}>{choice.label}</option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}

function RequiredMark({ required }: { required: boolean }) {
  return required ? <span className="ocms-required-mark" aria-hidden="true">*</span> : null;
}

function FieldRow({
  field,
  value,
  onChange,
  renderImageField,
}: {
  field: SectionFieldDescriptor;
  value: SectionFieldValue;
  onChange: (value: SectionFieldValue) => void;
  renderImageField: RenderImageField;
}) {
  switch (field.widget) {
    case 'image':
      return (
        <div className="ocms-field" data-field-key={field.key} data-field-widget="image">
          <label>{field.label}<RequiredMark required={field.required} /></label>
          {renderImageField({ fieldKey: field.key, value, onChange })}
        </div>
      );
    case 'link':
      return (
        <div className="ocms-field" data-field-key={field.key} data-field-widget="link">
          <label>{field.label}<RequiredMark required={field.required} /></label>
          <input
            type="url"
            value={textValueOf(value)}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      );
    case 'textarea':
      return (
        <div className="ocms-field" data-field-key={field.key} data-field-widget="textarea">
          <label>{field.label}<RequiredMark required={field.required} /></label>
          <textarea
            value={textValueOf(value)}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      );
    case 'list':
      return (
        <div className="ocms-field" data-field-key={field.key} data-field-widget="list">
          <label>{field.label}<RequiredMark required={field.required} /></label>
          <ListFieldEditor value={listValueOf(value)} onChange={onChange} renderImageField={renderImageField} />
        </div>
      );
    case 'text':
    default:
      return (
        <div className="ocms-field" data-field-key={field.key} data-field-widget="text">
          <label>{field.label}<RequiredMark required={field.required} /></label>
          <input
            type="text"
            value={textValueOf(value)}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      );
  }
}
