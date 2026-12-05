import { describe, it, expect } from 'vitest';
import { validateAgainstSchema } from './schema-validation';
import type { SchemaFieldDef, SchemaConstraint } from '../types';

const productFields: SchemaFieldDef[] = [
  { key: 'name', label: 'Name', dataType: 'text', required: true },
  { key: 'price_min', label: 'Price Min', dataType: 'number', required: true },
  { key: 'price_max', label: 'Price Max', dataType: 'number', required: false },
  { key: 'category', label: 'Category', dataType: 'enum', required: true, enumOptions: ['chairs', 'shirts', 'accessories'] },
  { key: 'available', label: 'Available', dataType: 'boolean', required: false },
  { key: 'description', label: 'Description', dataType: 'rich_text', required: false },
  { key: 'launch_date', label: 'Launch Date', dataType: 'date', required: false },
  { key: 'website', label: 'Website', dataType: 'url', required: false },
];

const constraints: SchemaConstraint[] = [
  { field: 'price_min', operator: 'min', value: 0, message: 'Price must be non-negative' },
  { field: 'name', operator: 'min_length', value: 2, message: 'Name must be at least 2 characters' },
  { field: 'name', operator: 'max_length', value: 100, message: 'Name must be at most 100 characters' },
];

describe('validateAgainstSchema', () => {
  it('passes valid data', () => {
    const result = validateAgainstSchema(productFields, constraints, {
      name: 'Custom Chair',
      price_min: 2500,
      price_max: 8000,
      category: 'chairs',
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('detects missing required fields', () => {
    const result = validateAgainstSchema(productFields, null, {
      price_min: 2500,
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'name' && e.code === 'missing_required')).toBe(true);
    expect(result.errors.some(e => e.field === 'category' && e.code === 'missing_required')).toBe(true);
  });

  it('detects invalid types — text field with number', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 123,
      price_min: 2500,
      category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'name' && e.code === 'invalid_type')).toBe(true);
  });

  it('detects invalid types — number field with string', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 'not a number',
      category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'price_min' && e.code === 'invalid_type')).toBe(true);
  });

  it('detects invalid enum values', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'pants',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'category' && e.code === 'constraint_violation')).toBe(true);
  });

  it('validates boolean fields', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'chairs',
      available: 'yes',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'available' && e.code === 'invalid_type')).toBe(true);
  });

  it('validates date fields', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'chairs',
      launch_date: 'not-a-date',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'launch_date')).toBe(true);
  });

  it('accepts valid date strings', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'chairs',
      launch_date: '2026-06-01',
    });
    expect(result.valid).toBe(true);
  });

  it('warns about unknown fields', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'chairs',
      unknown_field: 'value',
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.field === 'unknown_field')).toBe(true);
  });

  it('evaluates min constraint', () => {
    const result = validateAgainstSchema(productFields, constraints, {
      name: 'Chair',
      price_min: -100,
      category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'price_min' && e.message === 'Price must be non-negative')).toBe(true);
  });

  it('evaluates min_length constraint', () => {
    const result = validateAgainstSchema(productFields, constraints, {
      name: 'A',
      price_min: 2500,
      category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'name' && e.message.includes('at least 2'))).toBe(true);
  });

  it('evaluates max_length constraint', () => {
    const result = validateAgainstSchema(productFields, constraints, {
      name: 'A'.repeat(101),
      price_min: 2500,
      category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field === 'name' && e.message.includes('at most 100'))).toBe(true);
  });

  it('skips optional fields that are not provided', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'chairs',
    });
    expect(result.valid).toBe(true);
  });

  it('handles null constraints gracefully', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair',
      price_min: 2500,
      category: 'chairs',
    });
    expect(result.valid).toBe(true);
  });

  it('handles empty data', () => {
    const result = validateAgainstSchema(productFields, null, {});
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(3); // name, price_min, category all required
  });

  // ==================================================================
  // TARGETED: exact error message content — kills StringLiteral survivors
  // Tests that verify WHAT the messages say, not just that errors exist.
  // ==================================================================

  it('missing required field message includes label', () => {
    const result = validateAgainstSchema(productFields, null, { price_min: 2500, category: 'chairs' });
    const err = result.errors.find(e => e.field === 'name');
    expect(err!.message).toBe('Name is required');
  });

  it('invalid enum message lists valid options', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair', price_min: 2500, category: 'pants',
    });
    const err = result.errors.find(e => e.field === 'category');
    expect(err!.message).toBe('Category must be one of: chairs, shirts, accessories');
  });

  it('unknown field warning message includes field name', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair', price_min: 2500, category: 'chairs', extra: 'x',
    });
    const w = result.warnings.find(w => w.field === 'extra');
    expect(w!.message).toBe('Unknown field "extra" — not defined in schema');
  });

  it('invalid type message for text field includes label', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 123, price_min: 2500, category: 'chairs',
    });
    const err = result.errors.find(e => e.field === 'name');
    expect(err!.message).toBe('Name must be text');
  });

  it('invalid type message for number field includes label', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair', price_min: 'bad', category: 'chairs',
    });
    const err = result.errors.find(e => e.field === 'price_min');
    expect(err!.message).toBe('Price Min must be a number');
  });

  it('invalid type message for boolean field includes label', () => {
    const result = validateAgainstSchema(productFields, null, {
      name: 'Chair', price_min: 2500, category: 'chairs', available: 'yes',
    });
    const err = result.errors.find(e => e.field === 'available');
    expect(err!.message).toBe('Available must be true or false');
  });

  it('max constraint uses exact message from constraint definition', () => {
    const result = validateAgainstSchema(productFields, constraints, {
      name: 'A'.repeat(101), price_min: 2500, category: 'chairs',
    });
    const err = result.errors.find(e => e.field === 'name' && e.code === 'constraint_violation');
    expect(err!.message).toBe('Name must be at most 100 characters');
  });

  it('optional enum field with no value skips enum check (value !== undefined guard)', () => {
    // If the `value !== undefined` guard becomes `false`, even undefined values get checked
    // and this valid case would incorrectly report an error
    const fields = [{ key: 'tier', label: 'Tier', dataType: 'enum' as const, required: false, enumOptions: ['free', 'pro'] }];
    const result = validateAgainstSchema(fields, null, {}); // tier not provided
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('evaluates max constraint', () => {
    const maxConstraints: typeof constraints = [
      { field: 'price_max', operator: 'max', value: 50000, message: 'Price cannot exceed 50000' },
    ];
    const result = validateAgainstSchema(productFields, maxConstraints, {
      name: 'Chair', price_min: 2500, price_max: 100000, category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.find(e => e.field === 'price_max')!.message).toBe('Price cannot exceed 50000');
  });

  it('evaluates max_length constraint exact message', () => {
    const result = validateAgainstSchema(productFields, constraints, {
      name: 'A'.repeat(101), price_min: 2500, category: 'chairs',
    });
    expect(result.valid).toBe(false);
    const err = result.errors.find(e => e.field === 'name' && e.code === 'constraint_violation');
    expect(err!.message).toBe('Name must be at most 100 characters');
  });

  it('evaluates regex constraint', () => {
    const regexConstraints: typeof constraints = [
      { field: 'name', operator: 'regex', value: '^[A-Z]', message: 'Name must start with uppercase' },
    ];
    const result = validateAgainstSchema(productFields, regexConstraints, {
      name: 'lowercase', price_min: 2500, category: 'chairs',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.find(e => e.field === 'name')!.message).toBe('Name must start with uppercase');
  });

  it('evaluates required constraint', () => {
    const reqConstraints: typeof constraints = [
      { field: 'description', operator: 'required', message: 'Description is mandatory' },
    ];
    const result = validateAgainstSchema(productFields, reqConstraints, {
      name: 'Chair', price_min: 2500, category: 'chairs', description: '',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.find(e => e.field === 'description')!.message).toBe('Description is mandatory');
  });

  it('evaluates enum constraint', () => {
    const enumConstraints: typeof constraints = [
      { field: 'category', operator: 'enum', value: ['chairs', 'shirts'], message: 'Invalid tier' },
    ];
    const result = validateAgainstSchema(productFields, enumConstraints, {
      name: 'Chair', price_min: 2500, category: 'accessories', // valid enum field but fails constraint
    });
    expect(result.valid).toBe(false);
    const err = result.errors.find(e => e.field === 'category' && e.code === 'constraint_violation');
    expect(err!.message).toBe('Invalid tier');
  });
});
