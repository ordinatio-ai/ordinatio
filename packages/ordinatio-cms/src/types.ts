// ===========================================
// @ordinatio/cms — SHARED TYPES
// ===========================================
// Callback interfaces, enums, and shared types
// used across all CMS submodules.
// ===========================================

// ----- Verification States -----

export const VERIFICATION_STATES = ['DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATES)[number];

// ----- Content Types -----

export const CONTENT_TYPES = ['ARTICLE', 'FAQ', 'DOC', 'RELEASE_NOTE', 'PAGE'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

// ----- Schema Kinds -----

export const SCHEMA_KINDS = ['entity', 'artifact'] as const;
export type SchemaKind = (typeof SCHEMA_KINDS)[number];

// ----- Schema Field Definition -----

export interface SchemaFieldDef {
  key: string;
  label: string;
  dataType: 'text' | 'number' | 'date' | 'boolean' | 'enum' | 'rich_text' | 'url' | 'json';
  required: boolean;
  description?: string;
  enumOptions?: string[];
  defaultValue?: unknown;
  sortOrder?: number;
  category?: string;
  /** For entity fields: freshness expiry in days */
  expiresInDays?: number;
}

// ----- Schema Field Constraint -----

export interface SchemaConstraint {
  field: string;
  operator: 'required' | 'min' | 'max' | 'regex' | 'enum' | 'min_length' | 'max_length';
  value?: unknown;
  message: string;
}

// ----- Callbacks -----

export interface CmsMutationCallbacks {
  logActivity?: (action: string, description: string, data?: Record<string, unknown>) => Promise<void>;
  emitEvent?: (type: string, data: Record<string, unknown>) => Promise<void>;
}

// ----- Query Options -----

export interface ListOptions {
  limit?: number;
  offset?: number;
}

export interface ListArtifactOptions extends ListOptions {
  contentType?: ContentType;
  status?: VerificationStatus;
  authorId?: string;
  tags?: string[];
  search?: string;
}

export interface ListSchemaTypeOptions extends ListOptions {
  kind?: SchemaKind;
  isActive?: boolean;
}
