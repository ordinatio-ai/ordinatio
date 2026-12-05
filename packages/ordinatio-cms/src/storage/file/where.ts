// Decides whether a row matches a `where`, with the database's answers. A
// comparison against an empty (null) column is neither true nor false but
// unknown, and a row is returned only when the whole filter is true; that
// is why `not: 'x'` leaves out rows where the column is empty.
//
// A filter is checked in full before any row is looked at, so a filter this
// file does not implement is refused whatever the table happens to hold.
// Quietly ignoring part of a filter would return rows the caller asked to
// exclude.

import { unsupported } from './failures';
import { compareText, isPlainObject, toDate, type Row } from './rows';
import { CMS_TABLES, compoundKeyName, type ColumnDef, type TableDef } from './schema';
import type { CmsStorageModel } from '../manifest';

/** Read access to the rows loaded for one operation. */
export interface RowSource {
  rows(model: CmsStorageModel): Row[];
  get(model: CmsStorageModel, id: unknown): Row | undefined;
}

/** True, false, or null for "unknown", as the database evaluates a condition. */
type Verdict = boolean | null;
type Test = (stored: unknown) => Verdict;
export type RowTest = (row: Row) => boolean;

type Comparable = string | number | boolean;

const and = (a: Verdict, b: Verdict): Verdict => (a === false || b === false ? false : a === null || b === null ? null : true);
const not = (a: Verdict): Verdict => (a === null ? null : !a);

/** A filter operand in the form stored values are compared in, refused if it is not the column's kind of value. */
function operand(table: TableDef, column: ColumnDef, value: unknown, operator: string): Comparable {
  const refuse = (expected: string) => unsupported(table.model, `"${operator}" on "${column.name}" needs ${expected}`);
  switch (column.kind) {
    case 'datetime': {
      const date = toDate(value);
      if (!date) throw refuse('a date');
      return date.getTime();
    }
    case 'int':
      if (typeof value !== 'number' || !Number.isInteger(value)) throw refuse('a whole number');
      return value;
    case 'boolean':
      if (typeof value !== 'boolean') throw refuse('true or false');
      return value;
    case 'string':
      if (typeof value !== 'string') throw refuse('text');
      if (column.values && !column.values.includes(value)) throw refuse(`one of ${column.values.join(', ')}`);
      return value;
    default:
      throw unsupported(table.model, `"${operator}" on "${column.name}"`);
  }
}

function storedValue(column: ColumnDef, stored: unknown): Comparable | null {
  if (stored === null || stored === undefined) return null;
  return column.kind === 'datetime' ? (stored as Date).getTime() : (stored as Comparable);
}

function compare(a: Comparable, b: Comparable): number {
  if (typeof a === 'string' && typeof b === 'string') return compareText(a, b);
  return a < b ? -1 : a > b ? 1 : 0;
}

const RANGE: Record<string, (order: number) => boolean> = {
  lt: order => order < 0,
  lte: order => order <= 0,
  gt: order => order > 0,
  gte: order => order >= 0,
};

// The database runs text searches as LIKE patterns and the operand is not
// escaped, so in it "%" stands for any run of characters, "_" for any one,
// and a backslash makes the next character literal (including the "%" the
// search itself adds after the operand). Matching the same way keeps a
// search returning the same rows from either storage.
type Token = '%' | '_' | { literal: string };

const LIKE_SHAPE: Record<string, (operand: string) => string> = {
  contains: operand => `%${operand}%`,
  startsWith: operand => `${operand}%`,
  endsWith: operand => `%${operand}`,
  equals: operand => operand,
};

function likeTokens(table: TableDef, column: ColumnDef, operator: string, operand: string): Token[] {
  const chars = [...LIKE_SHAPE[operator](operand)];
  const tokens: Token[] = [];
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index];
    if (char === '\\') {
      // The database refuses a pattern that ends in its escape character.
      if (index + 1 >= chars.length) throw unsupported(table.model, `"${operator}" on "${column.name}" with text ending in a backslash`);
      tokens.push({ literal: chars[(index += 1)] });
    } else if (char === '%') {
      if (tokens[tokens.length - 1] !== '%') tokens.push('%');
    } else tokens.push(char === '_' ? '_' : { literal: char });
  }
  return tokens;
}

// One pass with a single remembered "%": time grows with text × pattern at
// worst, never faster, however many wildcards a search holds.
function likeMatches(tokens: Token[], text: string[]): boolean {
  let at = 0;
  let token = 0;
  let lastAny = -1;
  let resume = 0;
  while (at < text.length) {
    const current = tokens[token];
    if (current !== undefined && current !== '%' && (current === '_' || current.literal === text[at])) {
      at += 1;
      token += 1;
    } else if (current === '%') {
      lastAny = token;
      token += 1;
      resume = at;
    } else if (lastAny !== -1) {
      token = lastAny + 1;
      resume += 1;
      at = resume;
    } else return false;
  }
  while (tokens[token] === '%') token += 1;
  return token === tokens.length;
}

function likeTest(table: TableDef, column: ColumnDef, operator: string, operand: string, insensitive: boolean): (text: string) => boolean {
  const tokens = likeTokens(table, column, operator, insensitive ? operand.toLowerCase() : operand);
  return text => likeMatches(tokens, [...(insensitive ? text.toLowerCase() : text)]);
}

const TEXT_OPERATORS: readonly string[] = ['contains', 'startsWith', 'endsWith'];

function compileList(table: TableDef, column: ColumnDef, condition: unknown): Test {
  if (!isPlainObject(condition)) throw unsupported(table.model, `equality filter on "${column.name}"`);
  const tests = Object.entries(condition)
    .filter(([, value]) => value !== undefined)
    .map(([operator, value]): ((list: string[]) => boolean) => {
      if (operator === 'has') {
        if (typeof value !== 'string') throw unsupported(table.model, `"has" on "${column.name}" needs text`);
        return list => list.includes(value);
      }
      if (operator === 'hasSome' || operator === 'hasEvery') {
        if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
          throw unsupported(table.model, `"${operator}" on "${column.name}" needs a list`);
        }
        const wanted = value as string[];
        return operator === 'hasSome' ? list => wanted.some(item => list.includes(item)) : list => wanted.every(item => list.includes(item));
      }
      if (operator === 'isEmpty') {
        if (typeof value !== 'boolean') throw unsupported(table.model, `"isEmpty" on "${column.name}" needs true or false`);
        return list => (list.length === 0) === value;
      }
      throw unsupported(table.model, `filter "${operator}" on list column "${column.name}"`);
    });
  return stored => tests.every(test => test((stored as string[] | null) ?? []));
}

function compileColumn(table: TableDef, column: ColumnDef, condition: unknown): Test {
  if (column.kind === 'strings') return compileList(table, column, condition);
  if (condition === null) return stored => stored === null;
  if (column.kind === 'json') {
    throw unsupported(table.model, isPlainObject(condition) ? `filter on JSON column "${column.name}"` : `equality filter on "${column.name}"`);
  }
  if (!isPlainObject(condition)) return compileColumn(table, column, { equals: condition });

  const mode = condition.mode;
  const isText = column.kind === 'string' && !column.values;
  if (mode !== undefined && (!isText || (mode !== 'insensitive' && mode !== 'default'))) {
    throw unsupported(table.model, `mode "${String(mode)}" on "${column.name}"`);
  }
  const fold = <T extends Comparable | null>(value: T): T => (mode === 'insensitive' && typeof value === 'string' ? (value.toLowerCase() as T) : value);
  const read = (stored: unknown) => fold(storedValue(column, stored));

  const tests = Object.entries(condition)
    .filter(([operator, value]) => operator !== 'mode' && value !== undefined)
    .map(([operator, value]): Test => {
      if (operator === 'equals' || operator === 'not') {
        let test: Test;
        if (value === null) test = stored => stored === null;
        else if (isPlainObject(value)) {
          if (operator === 'equals') throw unsupported(table.model, `"equals" on "${column.name}" given a filter`);
          test = compileColumn(table, column, mode === undefined ? value : { ...value, mode });
        } else if (mode === 'insensitive') {
          // Ignoring case, the database compares with a pattern match, so
          // wildcards in the operand apply here too.
          const like = likeTest(table, column, 'equals', operand(table, column, value, operator) as string, true);
          test = stored => (stored === null || stored === undefined ? null : like(stored as string));
        } else {
          const wanted = operand(table, column, value, operator);
          test = stored => {
            const left = read(stored);
            return left === null ? null : left === wanted;
          };
        }
        return operator === 'equals' ? test : stored => not(test(stored));
      }
      if (operator === 'in' || operator === 'notIn') {
        if (!Array.isArray(value)) throw unsupported(table.model, `"${operator}" on "${column.name}" needs a list`);
        const wanted = value.map(item => fold(operand(table, column, item, operator)));
        // "Not in nothing" is true of every row, empty columns included.
        if (operator === 'notIn' && wanted.length === 0) return () => true;
        return stored => {
          const left = read(stored);
          if (left === null) return null;
          return wanted.includes(left) === (operator === 'in');
        };
      }
      if (Object.hasOwn(RANGE, operator)) {
        if (column.kind === 'boolean' || column.values) throw unsupported(table.model, `filter "${operator}" on "${column.name}"`);
        const bound = fold(operand(table, column, value, operator));
        return stored => {
          const left = read(stored);
          return left === null ? null : RANGE[operator](compare(left, bound));
        };
      }
      if (TEXT_OPERATORS.includes(operator)) {
        if (!isText || typeof value !== 'string') throw unsupported(table.model, `"${operator}" on "${column.name}" needs text`);
        const like = likeTest(table, column, operator, value, mode === 'insensitive');
        return stored => (stored === null || stored === undefined ? null : like(stored as string));
      }
      throw unsupported(table.model, `filter "${operator}" on "${column.name}"`);
    });
  return stored => tests.reduce<Verdict>((verdict, test) => and(verdict, test(stored)), true);
}

type RowVerdict = (row: Row) => Verdict;

function compile(source: RowSource, table: TableDef, where: unknown): RowVerdict {
  if (where === undefined) return () => true;
  if (!isPlainObject(where)) throw unsupported(table.model, 'a where that is not an object');
  const parts = Object.entries(where)
    .filter(([, condition]) => condition !== undefined)
    .map(([key, condition]): RowVerdict => {
      if (key === 'AND') {
        const all = (Array.isArray(condition) ? condition : [condition]).map(part => compile(source, table, part));
        return row => all.reduce<Verdict>((verdict, part) => and(verdict, part(row)), true);
      }
      if (key === 'OR') {
        if (!Array.isArray(condition)) throw unsupported(table.model, 'OR needs a list');
        const any = condition.map(part => compile(source, table, part));
        return row => not(any.reduce<Verdict>((verdict, part) => and(verdict, not(part(row))), true));
      }
      const column = table.column[key];
      if (column) {
        const test = compileColumn(table, column, condition);
        return row => test(row[key]);
      }
      const relation = table.relation[key];
      if (relation && !relation.many) {
        if (condition === null) return row => source.get(relation.model, row[relation.foreignKey]) === undefined;
        const parentTest = compile(source, CMS_TABLES[relation.model], condition);
        return row => {
          const parent = source.get(relation.model, row[relation.foreignKey]);
          return parent === undefined ? false : parentTest(parent);
        };
      }
      throw unsupported(table.model, relation ? `filter through list relation "${key}"` : `filter key "${key}"`);
    });
  return row => parts.reduce<Verdict>((verdict, part) => and(verdict, part(row)), true);
}

/** Check `where` in full and return the test to run on each row. */
export function compileWhere(source: RowSource, table: TableDef, where: unknown): RowTest {
  const test = compile(source, table, where);
  return row => test(row) === true;
}

/** Whether one row matches. For many rows, compile once with compileWhere. */
export function matches(source: RowSource, table: TableDef, row: Row, where: unknown): boolean {
  return compileWhere(source, table, where)(row);
}

/**
 * The single row a unique `where` names, if it exists. The `where` must
 * include every column of at least one unique key, either directly or under
 * the key's compound name; anything else in it narrows further.
 */
export function findUniqueRow(source: RowSource, table: TableDef, where: unknown): Row | undefined {
  if (!isPlainObject(where)) throw unsupported(table.model, 'a unique where that is not an object');
  // A compound key and the plain columns beside it are separate conditions
  // that must all hold; a column named in both is not allowed to have one
  // value quietly replace the other.
  const plain: Record<string, unknown> = {};
  const conditions: unknown[] = [plain];
  const named: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(where)) {
    const compound = table.uniques.find(columns => columns.length > 1 && compoundKeyName(columns) === key);
    if (compound && isPlainObject(value)) {
      const extra = Object.keys(value).filter(column => !compound.includes(column));
      if (extra.length > 0) throw unsupported(table.model, `"${extra.join(', ')}" inside the key ${key}`);
      conditions.push(value);
      for (const column of compound) named[column] ??= value[column];
    } else {
      plain[key] = value;
      named[key] ??= value;
    }
  }
  const isValue = (value: unknown) => value !== undefined && value !== null && !isPlainObject(value);
  if (!table.uniques.some(columns => columns.every(column => isValue(named[column])))) {
    throw unsupported(table.model, `a where that names no unique key (${Object.keys(where).join(', ')})`);
  }
  return source.rows(table.model).find(compileWhere(source, table, { AND: conditions }));
}
