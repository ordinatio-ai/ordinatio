// ===========================================
// FIELD TYPES (split out of generic-section-form.tsx, 2026-10-14)
// ===========================================
// The React-free (well, ReactNode-only — no JSX, no hooks) type and
// primitive-value surface shared between generic-section-form.tsx and
// list-field-editor.tsx. Extracted to its own file specifically to avoid
// a circular import between those two: generic-section-form.tsx's FieldRow
// renders ListFieldEditor (list-field-editor.tsx), and ListItemFieldInput
// (list-field-editor.tsx) needs the same textValueOf/RenderImageField this
// file now owns — two files needing each other's exports is a real
// circular-dependency hazard, not a style preference; see this package's
// own prior incident for the same class of bug this
// extraction avoids.
// ===========================================
// DEPENDS ON: react (ReactNode type only)
// USED BY: ./generic-section-form.tsx, ./list-field-editor.tsx
// ===========================================

import type { ReactNode } from 'react';

export type SectionFieldValue = unknown;
export type SectionFormData = Record<string, SectionFieldValue>;

export interface RenderImageFieldArgs {
  /** The field's key in SectionFormData — pass through to onChange's shape. */
  fieldKey: string;
  /** The field's current value (an asset id, a URL, or undefined). */
  value: SectionFieldValue;
  /** Call with the field's new value once the host app's picker resolves one. */
  onChange: (value: SectionFieldValue) => void;
}

/**
 * Renders an image/video field's actual input UI. Required, no default — the
 * package never assumes how a host app stores or serves media (see
 * generic-section-form.tsx's own header).
 */
export type RenderImageField = (args: RenderImageFieldArgs) => ReactNode;

/**
 * A string/number/boolean scalar renders as its real printed value (so a
 * numeric field like features-grid's `columns` — a real, disclosed example
 * in field-schema.ts's own header of a scalar that falls through to the
 * 'text' widget — shows "3", not a confusing blank box). Anything else
 * (undefined/null/object/array) renders blank rather than a useless
 * "[object Object]" string. Editing ANY value through this plain text input
 * necessarily saves it back as a string — there is no per-field type
 * metadata anywhere in this package to round-trip a number/boolean
 * faithfully (see field-schema.ts's own header on this exact limit).
 */
export function textValueOf(value: SectionFieldValue): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

export function listValueOf(value: SectionFieldValue): unknown[] {
  return Array.isArray(value) ? value : [];
}
