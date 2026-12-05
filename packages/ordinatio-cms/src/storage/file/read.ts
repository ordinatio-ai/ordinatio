// The read half of a query: filter, sort, page, then shape each row the way
// the caller's select/include asks, following relations to other tables.

import { unsupported } from './failures';
import { compareText, isPlainObject, type Row } from './rows';
import { CMS_TABLES, type RelationDef, type TableDef } from './schema';
import { compileWhere, type RowSource } from './where';

type Direction = 1 | -1;

interface SortKey {
  read: (row: Row) => unknown;
  direction: Direction;
  nullsFirst: boolean;
}

function sortKeys(source: RowSource, table: TableDef, orderBy: unknown, path: (row: Row) => Row | undefined): SortKey[] {
  if (orderBy === undefined || orderBy === null) return [];
  const entries = Array.isArray(orderBy) ? orderBy : [orderBy];
  return entries.flatMap(entry => {
    if (!isPlainObject(entry)) throw unsupported(table.model, 'an orderBy that is not an object');
    return Object.entries(entry).flatMap(([key, spec]): SortKey[] => {
      if (spec === undefined) return [];
      const relation = table.relation[key];
      if (relation && !relation.many) {
        const parent = (row: Row) => {
          const own = path(row);
          return own && source.get(relation.model, own[relation.foreignKey]);
        };
        return sortKeys(source, CMS_TABLES[relation.model], spec, parent);
      }
      const column = table.column[key];
      if (!column || column.kind === 'json' || column.kind === 'strings') {
        throw unsupported(table.model, `orderBy "${key}"`);
      }
      const sort = isPlainObject(spec) ? spec.sort : spec;
      if (sort !== 'asc' && sort !== 'desc') throw unsupported(table.model, `orderBy direction for "${key}"`);
      const nulls = isPlainObject(spec) ? spec.nulls : undefined;
      if (nulls !== undefined && nulls !== 'first' && nulls !== 'last') {
        throw unsupported(table.model, `orderBy nulls for "${key}"`);
      }
      // The database sorts a fixed-value column by the order its values are
      // declared in, not alphabetically.
      const rank = (value: unknown) => (column.values && typeof value === 'string' ? column.values.indexOf(value) : value);
      return [
        {
          read: row => rank(path(row)?.[key] ?? null),
          direction: sort === 'asc' ? 1 : -1,
          // With no instruction the database puts empty values last going
          // up and first going down.
          nullsFirst: nulls ? nulls === 'first' : sort === 'desc',
        },
      ];
    });
  });
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'string' && typeof b === 'string') return compareText(a, b);
  const left = a instanceof Date ? a.getTime() : (a as string | number | boolean);
  const right = b instanceof Date ? b.getTime() : (b as string | number | boolean);
  return left < right ? -1 : left > right ? 1 : 0;
}

function sortRows(rows: Row[], keys: SortKey[]): Row[] {
  if (keys.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const key of keys) {
      const left = key.read(a);
      const right = key.read(b);
      if (left === null && right === null) continue;
      if (left === null) return key.nullsFirst ? -1 : 1;
      if (right === null) return key.nullsFirst ? 1 : -1;
      const order = compareValues(left, right) * key.direction;
      if (order !== 0) return order;
    }
    return 0;
  });
}

function wholeNumber(table: TableDef, name: string, value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw unsupported(table.model, `${name} must be a whole number of zero or more`);
  }
  return value;
}

export function assertKnownKeys(table: TableDef, args: Record<string, unknown>, known: readonly string[], operation: string): void {
  const extra = Object.keys(args).filter(key => args[key] !== undefined && !known.includes(key));
  if (extra.length > 0) throw unsupported(table.model, `${operation} option ${extra.join(', ')}`);
}

function children(source: RowSource, relation: RelationDef, row: Row): Row[] {
  return source.rows(relation.model).filter(child => child[relation.foreignKey] === row.id);
}

type Shaper = (row: Row) => Row;

function compileRelation(source: RowSource, relation: RelationDef, args: unknown): (row: Row) => unknown {
  const options = args === true ? {} : args;
  if (!isPlainObject(options)) throw unsupported(relation.model, `relation "${relation.name}" given something other than true or options`);
  const target = CMS_TABLES[relation.model];
  if (relation.many) {
    const select = compileSelect(source, target, options, 'relation');
    return row => select(children(source, relation, row));
  }
  assertKnownKeys(target, options, ['select', 'include'], 'relation');
  const shapeParent = compileShape(source, target, options);
  return row => {
    const parent = source.get(relation.model, row[relation.foreignKey]);
    return parent ? shapeParent(parent) : null;
  };
}

function compileCounts(source: RowSource, table: TableDef, args: unknown): (row: Row) => Record<string, number> {
  const lists = Object.values(table.relation).filter(relation => relation.many);
  const wanted = args === true ? Object.fromEntries(lists.map(relation => [relation.name, true])) : isPlainObject(args) ? args.select : undefined;
  if (!isPlainObject(wanted)) throw unsupported(table.model, '_count without a select');
  const counters = Object.entries(wanted)
    .filter(([, spec]) => spec)
    .map(([name, spec]) => {
      const relation = table.relation[name];
      if (!relation?.many) throw unsupported(table.model, `_count of "${name}"`);
      const test = compileWhere(source, CMS_TABLES[relation.model], isPlainObject(spec) ? spec.where : undefined);
      return { name, count: (row: Row) => children(source, relation, row).filter(test).length };
    });
  return row => Object.fromEntries(counters.map(({ name, count }) => [name, count(row)]));
}

/**
 * Check a select/include in full and return the function that shapes a row
 * that way. Values are copies, so changing a result never changes stored
 * content.
 */
export function compileShape(source: RowSource, table: TableDef, args: Record<string, unknown>): Shaper {
  const { select, include } = args;
  if (select !== undefined && include !== undefined) throw unsupported(table.model, 'select and include together');
  const extras = select ?? include ?? {};
  if (!isPlainObject(extras)) throw unsupported(table.model, 'a select or include that is not an object');

  const columns = table.columns.filter(column => select === undefined || extras[column.name]).map(column => column.name);
  const added: Array<[string, (row: Row) => unknown]> = [];
  for (const [key, spec] of Object.entries(extras)) {
    if (include !== undefined && table.column[key]) throw unsupported(table.model, `include of column "${key}"`);
    if (!spec || table.column[key]) continue;
    if (key === '_count') added.push([key, compileCounts(source, table, spec)]);
    else if (table.relation[key]) added.push([key, compileRelation(source, table.relation[key], spec)]);
    else throw unsupported(table.model, `select or include of "${key}"`);
  }
  return row => {
    const result: Row = {};
    for (const name of columns) result[name] = structuredClone(row[name]);
    for (const [key, read] of added) result[key] = read(row);
    return result;
  };
}

/** One row as the caller asked to see it. */
export function shape(source: RowSource, table: TableDef, row: Row, args: Record<string, unknown>): Row {
  return compileShape(source, table, args)(row);
}

/** Check where/orderBy/skip/take in full and return the function that filters, sorts and pages rows. */
function compilePick(source: RowSource, table: TableDef, args: Record<string, unknown>): (rows: Row[]) => Row[] {
  const test = compileWhere(source, table, args.where);
  const keys = sortKeys(source, table, args.orderBy, row => row);
  const skip = wholeNumber(table, 'skip', args.skip) ?? 0;
  const take = wholeNumber(table, 'take', args.take);
  return rows => sortRows(rows.filter(test), keys).slice(skip, take === undefined ? undefined : skip + take);
}

/** Filter, sort and page `rows`, without shaping them. */
export function pickRows(source: RowSource, table: TableDef, rows: Row[], args: Record<string, unknown>): Row[] {
  return compilePick(source, table, args)(rows);
}

const READ_OPTIONS = ['where', 'orderBy', 'skip', 'take', 'select', 'include'] as const;

function compileSelect(source: RowSource, table: TableDef, args: Record<string, unknown>, operation: string): (rows: Row[]) => Row[] {
  assertKnownKeys(table, args, READ_OPTIONS, operation);
  const pick = compilePick(source, table, args);
  const shapeRow = compileShape(source, table, args);
  return rows => pick(rows).map(shapeRow);
}

export function selectRows(source: RowSource, table: TableDef, rows: Row[], args: Record<string, unknown>, operation: string): Row[] {
  return compileSelect(source, table, args, operation)(rows);
}

/** Rows grouped by the `by` columns, each group with its row count. */
export function groupRows(source: RowSource, table: TableDef, args: Record<string, unknown>): Row[] {
  assertKnownKeys(table, args, ['by', 'where', '_count'], 'groupBy');
  const by = typeof args.by === 'string' ? [args.by] : args.by;
  if (!Array.isArray(by) || by.some(name => !table.column[name as string])) throw unsupported(table.model, 'groupBy without known columns');
  const countAll = args._count === true;
  if (!countAll && !(isPlainObject(args._count) && args._count._all === true && Object.keys(args._count).length === 1)) {
    throw unsupported(table.model, 'groupBy without a plain row count');
  }
  const groups = new Map<string, { key: Row; count: number }>();
  for (const row of source.rows(table.model).filter(compileWhere(source, table, args.where))) {
    const key = Object.fromEntries((by as string[]).map(name => [name, structuredClone(row[name])]));
    const id = JSON.stringify(key);
    const group = groups.get(id) ?? { key, count: 0 };
    group.count += 1;
    groups.set(id, group);
  }
  return [...groups.values()].map(group => ({ ...group.key, _count: countAll ? group.count : { _all: group.count } }));
}
