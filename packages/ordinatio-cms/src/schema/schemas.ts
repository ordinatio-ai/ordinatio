// ===========================================
// CMS SCHEMA ENGINE — Zod Schemas
// ===========================================

import { z } from 'zod';

export const SchemaFieldDefSchema = z.object({
  key: z.string().min(1).max(100).regex(/^[a-z][a-z0-9_]*$/, 'Must be lowercase snake_case'),
  label: z.string().min(1).max(200),
  dataType: z.enum(['text', 'number', 'date', 'boolean', 'enum', 'rich_text', 'url', 'json']),
  required: z.boolean().default(false),
  description: z.string().max(500).optional(),
  enumOptions: z.array(z.string()).optional(),
  defaultValue: z.unknown().optional(),
  sortOrder: z.number().int().min(0).optional(),
  category: z.string().max(100).optional(),
  expiresInDays: z.number().int().positive().optional(),
});

export const SchemaConstraintSchema = z.object({
  field: z.string().min(1),
  operator: z.enum(['required', 'min', 'max', 'regex', 'enum', 'min_length', 'max_length']),
  value: z.unknown().optional(),
  message: z.string().min(1).max(500),
});

export const CreateSchemaTypeSchema = z.object({
  slug: z.string().min(1).max(100).regex(/^[a-z][a-z0-9_-]*$/, 'Must be lowercase with hyphens or underscores'),
  label: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  kind: z.enum(['entity', 'artifact']),
  fields: z.array(SchemaFieldDefSchema).min(1),
  constraints: z.array(SchemaConstraintSchema).optional(),
});

export const UpdateSchemaTypeSchema = z.object({
  label: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  fields: z.array(SchemaFieldDefSchema).min(1).optional(),
  constraints: z.array(SchemaConstraintSchema).optional(),
});

export type CreateSchemaTypeInput = z.infer<typeof CreateSchemaTypeSchema>;
export type UpdateSchemaTypeInput = z.infer<typeof UpdateSchemaTypeSchema>;
export type SchemaFieldDefInput = z.infer<typeof SchemaFieldDefSchema>;
export type SchemaConstraintInput = z.infer<typeof SchemaConstraintSchema>;
