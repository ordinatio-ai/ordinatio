// The small toolkit the storage behaviour cases are written with. The cases
// are plain functions that throw when storage misbehaves, so a host can run
// them under any test runner against its own adapter.

import type { CmsRow, CmsStorage } from '../types';

export interface StorageBehaviorCase {
  name: string;
  run(storage: CmsStorage): Promise<void>;
}

export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`storage behaviour: ${message}`);
}

/** Compare as stored data: dates by their instant (and never equal to text), objects regardless of key order. */
function canonical(value: unknown): unknown {
  if (value === undefined) return { 'not a value': 'undefined' };
  if (value instanceof Date) return { 'a date': value.toISOString() };
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map(key => [key, canonical(record[key])]));
  }
  return value;
}

export function same(actual: unknown, expected: unknown, message: string): void {
  const left = JSON.stringify(canonical(actual));
  const right = JSON.stringify(canonical(expected));
  check(left === right, `${message}: expected ${right}, got ${left}`);
}

/** The error `work` fails with; the case fails if it succeeds. */
export async function failureOf(work: () => Promise<unknown>, message: string): Promise<{ code?: string }> {
  try {
    await work();
  } catch (error) {
    check(typeof error === 'object' && error !== null, `${message}: failed with something that is not an error object`);
    return error as { code?: string };
  }
  throw new Error(`storage behaviour: ${message}: expected a failure`);
}

let counter = 0;

/** A scope no other case or earlier run shares, so cases never see each other's rows. */
export function freshScope(): string {
  counter += 1;
  return `behaviour-${Date.now().toString(36)}-${counter}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

/** Fails unless every named column of `row` is a real date: text that merely looks like one does not count. */
export function datesIn(row: CmsRow | null | undefined, names: string[], message: string): void {
  for (const name of names) check(row?.[name] instanceof Date, `${message}: ${name} is a date, not text`);
}

export function column<T>(rows: CmsRow[], name: string): T[] {
  return rows.map(row => row[name] as T);
}
