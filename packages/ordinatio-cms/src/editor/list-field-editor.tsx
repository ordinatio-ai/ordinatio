// ===========================================
// LIST FIELD EDITOR (split out of generic-section-form.tsx, 2026-10-14 —
// that file crossed this project's file-size cap once the structured
// per-item editor was added; this is the natural extraction, matching
// field-schema.ts's own precedent of a sibling file in this directory)
// ===========================================
// The repeatable-list widget's own sub-form — one row per array item, each
// row a real labeled sub-form when the item's own shape can be inferred
// (every real key the item already has), falling back to a raw-JSON
// textarea only when it genuinely can't be. See ListRow's own 'mode' doc
// below for exactly when each mode applies.
// ===========================================
// DEPENDS ON: ./field-schema (classifyWidget, humanizeFieldKey),
//   ./field-types (RenderImageField type, textValueOf)
// USED BY: ./generic-section-form.tsx's FieldRow, for the 'list' widget case
// ===========================================

import { useRef, useState } from 'react';
import { classifyWidget, humanizeFieldKey } from './field-schema';
import { textValueOf, type RenderImageField } from './field-types';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface ListRow {
  /** A stable identity for this row, independent of its position in the
   * array — NOT the array index, which shifts under add/remove and would
   * make React misattribute state across rows at different positions
   * (the textbook index-as-key hazard). */
  rowKey: number;
  /**
   * 'structured' when the item is a real object — the common case for
   * every real section's list field (an FAQ's {question, answer}, a
   * feature card's {heading, body, icon}...) — rendered as one friendly,
   * widget-appropriate input per key, not raw text. 'raw' (the ORIGINAL
   * 2026-10-13 behavior, kept as a genuine fallback, not removed) is for
   * anything this component can't infer a shape for: a non-object item
   * (a plain string/number in the array), or a brand-new item added to a
   * list that had zero existing rows to infer a shape from (see addItem
   * below). Once a 'raw' row's own JSON happens to parse into a real
   * object, the NEXT "Add item" click downstream can infer from it —
   * this mode is per-row and not sticky once real data exists.
   */
  mode: 'structured' | 'raw';
  /** mode === 'structured' only — the item's own current key/value map. */
  fields: Record<string, unknown>;
  /** mode === 'raw' only — can be invalid JSON mid-edit (the user is
   *  still typing); onChange only fires once every row parses cleanly,
   *  so a mid-edit keystroke never corrupts the section's real stored
   *  data with a parse failure. */
  draft: string;
}

function rowFromItem(item: unknown, rowKey: number): ListRow {
  return isPlainObject(item)
    ? { rowKey, mode: 'structured', fields: item, draft: '' }
    : { rowKey, mode: 'raw', fields: {}, draft: JSON.stringify(item, null, 2) };
}

/**
 * One row per array item — a real, labeled, widget-appropriate sub-form
 * when the item's own shape can be inferred (every real key the item
 * already has), falling back to the original raw-JSON textarea only when
 * it genuinely can't be (see ListRow's own 'mode' doc above). This is
 * what closed the single biggest "looks like a bunch of code" complaint
 * (2026-10-14 incident) — a features-grid/FAQ/team-grid item used to be
 * one opaque `{"heading": "...", "body": "..."}` blob per row; it is now
 * a "Heading" box and a "Body" box, same as every other field in this
 * form.
 */
export function ListFieldEditor({
  value,
  onChange,
  renderImageField,
}: {
  value: unknown[];
  onChange: (value: unknown[]) => void;
  renderImageField: RenderImageField;
}) {
  const nextRowKeyRef = useRef(0);
  const allocateRowKey = () => nextRowKeyRef.current++;

  const [rows, setRows] = useState<ListRow[]>(() =>
    value.map((item) => rowFromItem(item, allocateRowKey())),
  );

  const commit = (nextRows: ListRow[]) => {
    setRows(nextRows);
    const parsed: unknown[] = [];
    for (const row of nextRows) {
      if (row.mode === 'structured') {
        parsed.push(row.fields);
        continue;
      }
      try {
        parsed.push(JSON.parse(row.draft));
      } catch {
        // Invalid JSON mid-edit in a raw-mode row — do not push a
        // partial/corrupt array upward.
        return;
      }
    }
    onChange(parsed);
  };

  const updateStructuredField = (rowKey: number, fieldKey: string, fieldValue: unknown) => {
    commit(rows.map((r) => (r.rowKey === rowKey ? { ...r, fields: { ...r.fields, [fieldKey]: fieldValue } } : r)));
  };

  const addItem = () => {
    // Infer the new item's shape from the first STRUCTURED sibling, if
    // one exists — blank-valued copies of its own real keys, so the new
    // row gets the same friendly form as every other row in this list.
    // Only a genuinely shapeless list (every existing row is already
    // 'raw', or the list is empty) falls back to a blank raw row.
    const template = rows.find((r) => r.mode === 'structured');
    if (template) {
      const blankFields = Object.fromEntries(Object.keys(template.fields).map((k) => [k, '']));
      commit([...rows, { rowKey: allocateRowKey(), mode: 'structured', fields: blankFields, draft: '' }]);
    } else {
      commit([...rows, { rowKey: allocateRowKey(), mode: 'raw', fields: {}, draft: '{}' }]);
    }
  };

  return (
    <div className="ocms-list-editor" data-list-field-editor>
      {rows.map((row) => (
        <div className="ocms-list-item" key={row.rowKey} data-list-item-key={row.rowKey}>
          <div className="ocms-list-item-header">
            <span>Item</span>
            <button
              type="button"
              className="ocms-remove-row-button"
              onClick={() => commit(rows.filter((r) => r.rowKey !== row.rowKey))}
            >
              Remove
            </button>
          </div>
          {row.mode === 'structured' ? (
            Object.keys(row.fields).map((fieldKey) => (
              <ListItemFieldInput
                key={fieldKey}
                fieldKey={fieldKey}
                value={row.fields[fieldKey]}
                onChange={(v) => updateStructuredField(row.rowKey, fieldKey, v)}
                renderImageField={renderImageField}
              />
            ))
          ) : (
            // Disclosed fallback (see ListRow's own 'mode' doc above) —
            // this component genuinely has no way to offer a friendly
            // per-field form for data it can't infer a shape from.
            <textarea
              value={row.draft}
              onChange={(event) => {
                commit(rows.map((r) => (r.rowKey === row.rowKey ? { ...r, draft: event.target.value } : r)));
              }}
            />
          )}
        </div>
      ))}
      <button type="button" className="ocms-add-row-button" onClick={addItem}>
        Add item
      </button>
    </div>
  );
}

/** One field inside a single list item — reuses field-schema.ts's own
 *  classifyWidget/humanizeFieldKey so a nested key (an FAQ item's
 *  `answer`, a feature card's `icon`) gets the exact same widget and
 *  label logic as a real top-level section field, even though this
 *  key was never registered anywhere — it came from the item's own
 *  runtime data. No `required`/asterisk at this level: SectionMeta has
 *  no concept of which list-item keys are required. */
function ListItemFieldInput({
  fieldKey,
  value,
  onChange,
  renderImageField,
}: {
  fieldKey: string;
  value: unknown;
  onChange: (value: unknown) => void;
  renderImageField: RenderImageField;
}) {
  const widget = classifyWidget(fieldKey);
  const label = humanizeFieldKey(fieldKey);

  switch (widget) {
    case 'image':
      return (
        <div className="ocms-field" data-field-key={fieldKey} data-field-widget="image">
          <label>{label}</label>
          {renderImageField({ fieldKey, value, onChange })}
        </div>
      );
    case 'link':
      return (
        <div className="ocms-field" data-field-key={fieldKey} data-field-widget="link">
          <label>{label}</label>
          <input type="url" value={textValueOf(value)} onChange={(event) => onChange(event.target.value)} />
        </div>
      );
    case 'textarea':
      return (
        <div className="ocms-field" data-field-key={fieldKey} data-field-widget="textarea">
          <label>{label}</label>
          <textarea value={textValueOf(value)} onChange={(event) => onChange(event.target.value)} />
        </div>
      );
    case 'list':
      // A list/object nested inside a list item (rare in this registry
      // today — confirmed via grep: no currently-registered section nests
      // a LIST_FIELD_NAMES key inside another list's item). A genuine raw-
      // JSON textarea (committed on blur, matching ListRow's own "don't
      // push invalid JSON upward" rule above) rather than silently
      // collapsing the value through textValueOf (which returns '' for
      // any object/array, discarding it on the very next keystroke).
      return (
        <div className="ocms-field" data-field-key={fieldKey} data-field-widget="list">
          <label>{label}</label>
          <textarea
            defaultValue={JSON.stringify(value, null, 2)}
            onBlur={(event) => {
              try {
                onChange(JSON.parse(event.target.value));
              } catch {
                // Invalid JSON on blur — leave the stored value as-is;
                // same fail-safe rule as ListRow's own raw-mode commit.
              }
            }}
          />
        </div>
      );
    case 'text':
    default:
      return (
        <div className="ocms-field" data-field-key={fieldKey} data-field-widget="text">
          <label>{label}</label>
          <input type="text" value={textValueOf(value)} onChange={(event) => onChange(event.target.value)} />
        </div>
      );
  }
}
