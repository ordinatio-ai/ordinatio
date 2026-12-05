// ===========================================
// CMS SCHEMA ENGINE — Validation
// ===========================================
// Pure functions to validate data against
// schema type field definitions and constraints.
// No database access — works with in-memory schemas.
// ===========================================

import type { SchemaFieldDef, SchemaConstraint } from '../types';

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: 'missing_required' | 'invalid_type' | 'constraint_violation' | 'unknown_field';
}

export interface ValidationWarning {
  field: string;
  message: string;
}

/**
 * Validate data against a schema's field definitions and constraints.
 * Pure function — no side effects, no database calls.
 */
export function validateAgainstSchema(
  fields: SchemaFieldDef[],
  constraints: SchemaConstraint[] | null | undefined,
  data: Record<string, unknown>
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  const fieldMap = new Map(fields.map(f => [f.key, f]));
  const dataKeys = new Set(Object.keys(data));

  // Check required fields
  for (const field of fields) {
    if (field.required && !dataKeys.has(field.key)) {
      errors.push({
        field: field.key,
        message: `${field.label} is required`,
        code: 'missing_required',
      });
      continue;
    }

    const value = data[field.key];
    if (value === undefined || value === null) continue;

    // Check data types
    const typeError = validateFieldType(field, value);
    if (typeError) {
      errors.push(typeError);
    }

    // Check enum values
    if (field.dataType === 'enum' && field.enumOptions && value !== undefined) {
      if (!field.enumOptions.includes(String(value))) {
        errors.push({
          field: field.key,
          message: `${field.label} must be one of: ${field.enumOptions.join(', ')}`,
          code: 'constraint_violation',
        });
      }
    }
  }

  // Warn about unknown fields
  for (const key of dataKeys) {
    if (!fieldMap.has(key)) {
      warnings.push({
        field: key,
        message: `Unknown field "${key}" — not defined in schema`,
      });
    }
  }

  // Check constraints
  if (constraints) {
    for (const constraint of constraints) {
      const violation = evaluateConstraint(constraint, data);
      if (violation) {
        errors.push(violation);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

function validateFieldType(field: SchemaFieldDef, value: unknown): ValidationError | null {
  switch (field.dataType) {
    case 'text':
    case 'rich_text':
    case 'url':
      if (typeof value !== 'string') {
        return { field: field.key, message: `${field.label} must be text`, code: 'invalid_type' };
      }
      break;
    case 'number':
      if (typeof value !== 'number' || Number.isNaN(value)) {
        return { field: field.key, message: `${field.label} must be a number`, code: 'invalid_type' };
      }
      break;
    case 'boolean':
      if (typeof value !== 'boolean') {
        return { field: field.key, message: `${field.label} must be true or false`, code: 'invalid_type' };
      }
      break;
    case 'date':
      if (!(value instanceof Date) && typeof value !== 'string') {
        return { field: field.key, message: `${field.label} must be a date`, code: 'invalid_type' };
      }
      if (typeof value === 'string' && isNaN(Date.parse(value))) {
        return { field: field.key, message: `${field.label} must be a valid date`, code: 'invalid_type' };
      }
      break;
  }
  return null;
}

function evaluateConstraint(constraint: SchemaConstraint, data: Record<string, unknown>): ValidationError | null {
  const value = data[constraint.field];

  switch (constraint.operator) {
    case 'required':
      if (value === undefined || value === null || value === '') {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
    case 'min':
      if (typeof value === 'number' && value < (constraint.value as number)) {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
    case 'max':
      if (typeof value === 'number' && value > (constraint.value as number)) {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
    case 'min_length':
      if (typeof value === 'string' && value.length < (constraint.value as number)) {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
    case 'max_length':
      if (typeof value === 'string' && value.length > (constraint.value as number)) {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
    case 'regex':
      if (typeof value === 'string' && !new RegExp(constraint.value as string).test(value)) {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
    case 'enum':
      if (Array.isArray(constraint.value) && !constraint.value.includes(value)) {
        return { field: constraint.field, message: constraint.message, code: 'constraint_violation' };
      }
      break;
  }

  return null;
}
