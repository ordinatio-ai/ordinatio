// Turns what a caller hands to create/update into a stored row, and a row
// into the text of its file and back. The checks here are the ones the
// database makes on a value (type, length, range, allowed values), so
// content accepted in files is content the database will accept later.

import { refusedValue, unreadableFile, unsupported } from './failures';
import type { ColumnDef, TableDef } from './schema';

export type Row = Record<string, unknown>;

// The id becomes a file name, so it may contain nothing a path could misuse.
// Lower case only: on a disk that ignores case, "Home" and "home" would be
// one file and the second row would replace the first.
const SAFE_ID = /^[a-z0-9_-]{1,64}$/;

// Hosts that also use Prisma pass these objects to mean "store null".
const NULL_SENTINELS: readonly string[] = ['DbNull', 'JsonNull', 'AnyNull'];

function isNullSentinel(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const name = (Object.getPrototypeOf(value) as { constructor?: { name?: string } } | null)?.constructor?.name;
  return name !== undefined && NULL_SENTINELS.includes(name);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function newId(): string {
  const random = new Uint8Array(12);
  globalThis.crypto.getRandomValues(random);
  const tail = Array.from(random, byte => (byte % 36).toString(36)).join('');
  return `c${Date.now().toString(36)}${tail}`;
}

const utf8 = new TextEncoder();

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const shared = Math.min(a.length, b.length);
  for (let index = 0; index < shared; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return a.length - b.length;
}

/**
 * Text order by encoded bytes: the order a database gives under its plain
 * ("C") collation. A database set up with a language collation orders
 * capitals and accented letters differently; file storage does not try to
 * imitate one.
 */
export function compareText(a: string, b: string): number {
  return compareBytes(utf8.encode(a), utf8.encode(b));
}

// The database keeps the keys of a JSON object shortest first, then in byte
// order, whatever order they were written in. Doing the same here means a
// page reads its content in one order no matter which storage holds it.
function inDatabaseKeyOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(inDatabaseKeyOrder);
  if (typeof value !== 'object' || value === null) return value;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .map(key => ({ key, bytes: utf8.encode(key) }))
    .sort((a, b) => a.bytes.length - b.bytes.length || compareBytes(a.bytes, b.bytes));
  return Object.fromEntries(keys.map(({ key }) => [key, inDatabaseKeyOrder(record[key])]));
}

// Date text must say which instant it means. Anything looser ("3/7/2026",
// a time with no zone) would be read differently on machines in different
// time zones.
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

// The years a four-digit ISO date can write. A date outside them could be
// stored but not read back.
const EARLIEST = new Date('0001-01-01T00:00:00.000Z').getTime();
const LATEST = new Date('9999-12-31T23:59:59.999Z').getTime();

/** A Date from a Date or from full ISO text with a zone; null for anything else, or for a date that does not exist. */
export function toDate(value: unknown): Date | null {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isNaN(time) || time < EARLIEST || time > LATEST ? null : new Date(time);
  }
  const parts = typeof value === 'string' ? ISO_INSTANT.exec(value) : null;
  if (!parts) return null;
  // The parser rolls an impossible date forward (30 February becomes
  // 2 March); the database refuses it, so the clock fields must survive.
  const [year, month, day, hour, minute, second] = parts.slice(1, 7).map(Number);
  const wall = new Date(0);
  wall.setUTCFullYear(year, month - 1, day);
  wall.setUTCHours(hour, minute, second, 0);
  const real =
    wall.getUTCFullYear() === year && wall.getUTCMonth() === month - 1 && wall.getUTCDate() === day &&
    wall.getUTCHours() === hour && wall.getUTCMinutes() === minute && wall.getUTCSeconds() === second;
  const date = new Date(value as string);
  const time = date.getTime();
  return !real || Number.isNaN(time) || time < EARLIEST || time > LATEST ? null : date;
}

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;

function hasNul(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\u0000');
  if (Array.isArray(value)) return value.some(hasNul);
  if (typeof value === 'object' && value !== null) return Object.entries(value).some(([key, item]) => hasNul(key) || hasNul(item));
  return false;
}

/** The stored form of `value` for `column`, or a refusal saying why it cannot be stored. */
export function coerce(table: TableDef, column: ColumnDef, value: unknown): unknown {
  const refuse = (reason: string) => refusedValue(table.model, column.name, reason);
  if (value === null || isNullSentinel(value)) {
    if (!column.optional) throw refuse('a value is required');
    return null;
  }
  switch (column.kind) {
    case 'string': {
      if (typeof value !== 'string') throw refuse('must be text');
      if (column.values && !column.values.includes(value)) throw refuse(`must be one of ${column.values.join(', ')}`);
      if (hasNul(value)) throw refuse('contains a NUL character');
      // The database counts characters, not UTF-16 units.
      if (column.maxLength !== undefined && value.length > column.maxLength && [...value].length > column.maxLength) {
        throw refuse(`longer than ${column.maxLength} characters`);
      }
      return value;
    }
    case 'int':
      if (typeof value !== 'number' || !Number.isInteger(value)) throw refuse('must be a whole number');
      if (value < INT_MIN || value > INT_MAX) throw refuse('outside the range of a database integer');
      return value;
    case 'boolean':
      if (typeof value !== 'boolean') throw refuse('must be true or false');
      return value;
    case 'datetime': {
      const date = toDate(value);
      if (!date) throw refuse('must be a real date between the years 1 and 9999, as a Date or ISO text with a time zone');
      return date;
    }
    case 'strings':
      if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) throw refuse('must be a list of text');
      if (hasNul(value)) throw refuse('contains a NUL character');
      return [...(value as string[])];
    case 'json': {
      if (typeof value === 'number' && !Number.isFinite(value)) throw refuse('cannot be written as JSON');
      let text: string | undefined;
      try {
        text = JSON.stringify(value);
      } catch (error) {
        throw refuse(`cannot be written as JSON (${error instanceof Error ? error.message : String(error)})`);
      }
      if (text === undefined) throw refuse('cannot be written as JSON');
      const parsed: unknown = JSON.parse(text);
      if (hasNul(parsed)) throw refuse('contains a NUL character');
      return inDatabaseKeyOrder(parsed);
    }
  }
}

function defaultFor(column: ColumnDef, now: Date): unknown {
  if (column.updatedAt) return new Date(now.getTime());
  if (column.default?.kind === 'cuid') return newId();
  if (column.default?.kind === 'now') return new Date(now.getTime());
  if (column.default?.kind === 'value') return column.default.value;
  if (column.optional) return null;
  if (column.kind === 'strings') return [];
  return undefined;
}

/** A complete new row from create `data`, with defaults filled in. Relation keys are the caller's to handle. */
export function buildRow(table: TableDef, data: Record<string, unknown>, now: Date): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || table.relation[key]) continue;
    const column = table.column[key];
    if (!column) throw unsupported(table.model, `unknown column "${key}"`);
    row[key] = coerce(table, column, value);
  }
  for (const column of table.columns) {
    if (row[column.name] !== undefined) continue;
    const value = defaultFor(column, now);
    if (value === undefined) throw refusedValue(table.model, column.name, 'a value is required');
    row[column.name] = value;
  }
  if (typeof row.id !== 'string' || !SAFE_ID.test(row.id)) {
    throw refusedValue(table.model, 'id', 'lower-case letters, digits, underscore and hyphen only, at most 64');
  }
  return row;
}

/** `row` with update `data` applied. The original is left untouched. */
export function applyUpdate(table: TableDef, row: Row, data: Record<string, unknown>, now: Date): Row {
  const next: Row = { ...row };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const column = table.column[key];
    if (!column) throw unsupported(table.model, table.relation[key] ? `writing through relation "${key}"` : `unknown column "${key}"`);
    if (key === 'id' && value !== row.id) throw unsupported(table.model, 'changing an id');
    if (column.kind !== 'json' && isPlainObject(value)) {
      throw unsupported(table.model, `update operator on "${key}" (${Object.keys(value).join(', ')})`);
    }
    next[key] = coerce(table, column, value);
  }
  // An update that changes nothing leaves the row, its timestamp included, as it was.
  const changesSomething = Object.values(data).some(value => value !== undefined);
  for (const column of table.columns) {
    if (changesSomething && column.updatedAt && data[column.name] === undefined) next[column.name] = new Date(now.getTime());
  }
  return next;
}

/** The text of a row's file: columns in declaration order, dates as ISO text. */
export function serializeRow(table: TableDef, row: Row): string {
  const ordered: Row = {};
  for (const column of table.columns) ordered[column.name] = row[column.name];
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/** A row read back from its file. A file missing a column with no fixed default, or holding an unknown one, is refused. */
export function parseRow(table: TableDef, text: string, path: string, expectedId: string): Row {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw unreadableFile(path, error instanceof Error ? error.message : String(error));
  }
  if (!isPlainObject(raw)) throw unreadableFile(path, 'not a JSON object');
  const row: Row = {};
  for (const [key, value] of Object.entries(raw)) {
    const column = table.column[key];
    if (!column) throw unreadableFile(path, `unknown column "${key}"`);
    try {
      row[key] = coerce(table, column, value);
    } catch (error) {
      const reason = (error as { context?: { reason?: string } }).context?.reason ?? String(error);
      throw unreadableFile(path, `${key}: ${reason}`);
    }
  }
  for (const column of table.columns) {
    if (row[column.name] !== undefined) continue;
    const fixed = column.default?.kind === 'value' ? column.default.value : column.optional ? null : column.kind === 'strings' ? [] : undefined;
    if (fixed === undefined) throw unreadableFile(path, `missing "${column.name}"`);
    row[column.name] = fixed;
  }
  if (row.id !== expectedId) throw unreadableFile(path, 'the id inside does not match the file name');
  return row;
}

export function isSafeId(id: string): boolean {
  return SAFE_ID.test(id);
}
