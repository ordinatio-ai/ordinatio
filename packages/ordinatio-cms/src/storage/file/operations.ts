// Each storage operation, carried out on a working set of rows. Nothing
// here touches files; the caller decides when the working set is written.

import type { CmsStorageModel, CmsStorageOperation } from '../manifest';
import { CMS_STORAGE_ERROR_CODES } from '../types';
import { missingParent, recordNotFound, uniqueViolation, unsupported } from './failures';
import { assertKnownKeys, compileShape, groupRows, pickRows, selectRows } from './read';
import { applyUpdate, buildRow, isPlainObject, type Row } from './rows';
import { CMS_TABLES, type TableDef } from './schema';
import { compileWhere, findUniqueRow } from './where';
import type { WorkingSet } from './working-set';

type Args = Record<string, unknown>;

function assertUnique(set: WorkingSet, table: TableDef, row: Row): void {
  for (const columns of table.uniques) {
    if (set.holderOf(table.model, columns, row) !== undefined) throw uniqueViolation(table.model, columns);
  }
}

function assertParentsExist(set: WorkingSet, table: TableDef, row: Row): void {
  for (const relation of Object.values(table.relation)) {
    if (relation.many) continue;
    const parentId = row[relation.foreignKey];
    if (parentId !== null && !set.get(relation.model, parentId)) throw missingParent(table.model, relation.foreignKey);
  }
}

function insert(set: WorkingSet, table: TableDef, data: unknown, now: Date): Row {
  if (!isPlainObject(data)) throw unsupported(table.model, 'create without a data object');
  // What the request asks of related tables is checked before anything is
  // built, so a request this cannot carry out in full changes nothing.
  const children: Array<{ table: TableDef; foreignKey: string; data: Record<string, unknown> }> = [];
  for (const [key, nested] of Object.entries(data)) {
    const relation = table.relation[key];
    if (!relation || nested === undefined) continue;
    const creates = isPlainObject(nested) && Object.keys(nested).length === 1 ? nested.create : undefined;
    if (!relation.many || creates === undefined) throw unsupported(table.model, `nested write on "${key}" other than create`);
    for (const child of Array.isArray(creates) ? creates : [creates]) {
      if (!isPlainObject(child)) throw unsupported(table.model, `nested create on "${key}" without an object`);
      children.push({ table: CMS_TABLES[relation.model], foreignKey: relation.foreignKey, data: child });
    }
  }

  const row = buildRow(table, data, now);
  if (set.get(table.model, row.id)) throw uniqueViolation(table.model, ['id']);
  assertUnique(set, table, row);
  assertParentsExist(set, table, row);
  set.put(table.model, row);
  for (const child of children) insert(set, child.table, { ...child.data, [child.foreignKey]: row.id }, now);
  return row;
}

function modify(set: WorkingSet, table: TableDef, row: Row, data: unknown, now: Date): Row {
  if (!isPlainObject(data)) throw unsupported(table.model, 'update without a data object');
  const next = applyUpdate(table, row, data, now);
  assertUnique(set, table, next);
  assertParentsExist(set, table, next);
  set.put(table.model, next);
  return next;
}

/** Remove a row and, as the database does, everything that belongs to it. */
function removeWithChildren(set: WorkingSet, table: TableDef, row: Row): void {
  for (const relation of Object.values(table.relation)) {
    if (!relation.many) continue;
    const childTable = CMS_TABLES[relation.model];
    for (const child of [...set.all(relation.model)].filter(candidate => candidate[relation.foreignKey] === row.id)) {
      removeWithChildren(set, childTable, child);
    }
  }
  set.remove(table.model, row.id as string);
}

function required(set: WorkingSet, table: TableDef, where: unknown): Row {
  const row = findUniqueRow(set, table, where);
  if (!row) throw recordNotFound(table.model);
  return row;
}

const SHAPING = ['select', 'include'] as const;

type Operation = (set: WorkingSet, table: TableDef, args: Args, now: Date) => unknown;

export const OPERATIONS: Record<CmsStorageOperation, Operation> = {
  findMany: (set, table, args) => selectRows(set, table, set.rows(table.model), args, 'findMany'),

  findFirst(set, table, args) {
    assertKnownKeys(table, args, ['where', 'orderBy', 'skip', 'take', ...SHAPING], 'findFirst');
    const shape = compileShape(set, table, args);
    const [row] = pickRows(set, table, set.rows(table.model), args);
    return row ? shape(row) : null;
  },

  findUnique(set, table, args) {
    assertKnownKeys(table, args, ['where', ...SHAPING], 'findUnique');
    const shape = compileShape(set, table, args);
    const row = findUniqueRow(set, table, args.where);
    return row ? shape(row) : null;
  },

  count(set, table, args) {
    assertKnownKeys(table, args, ['where'], 'count');
    return set.rows(table.model).filter(compileWhere(set, table, args.where)).length;
  },

  groupBy: (set, table, args) => groupRows(set, table, args),

  create(set, table, args, now) {
    assertKnownKeys(table, args, ['data', ...SHAPING], 'create');
    const shape = compileShape(set, table, args);
    return shape(insert(set, table, args.data, now));
  },

  createMany(set, table, args, now) {
    assertKnownKeys(table, args, ['data', 'skipDuplicates'], 'createMany');
    let count = 0;
    for (const item of Array.isArray(args.data) ? args.data : [args.data]) {
      try {
        insert(set, table, item, now);
        count += 1;
      } catch (error) {
        const duplicate = (error as { code?: string }).code === CMS_STORAGE_ERROR_CODES.uniqueViolation;
        if (!(duplicate && args.skipDuplicates === true)) throw error;
      }
    }
    return { count };
  },

  update(set, table, args, now) {
    assertKnownKeys(table, args, ['where', 'data', ...SHAPING], 'update');
    const shape = compileShape(set, table, args);
    return shape(modify(set, table, required(set, table, args.where), args.data, now));
  },

  updateMany(set, table, args, now) {
    assertKnownKeys(table, args, ['where', 'data'], 'updateMany');
    const targets = set.rows(table.model).filter(compileWhere(set, table, args.where));
    for (const row of targets) modify(set, table, row, args.data, now);
    return { count: targets.length };
  },

  upsert(set, table, args, now) {
    assertKnownKeys(table, args, ['where', 'create', 'update', ...SHAPING], 'upsert');
    const shape = compileShape(set, table, args);
    const existing = findUniqueRow(set, table, args.where);
    return shape(existing ? modify(set, table, existing, args.update, now) : insert(set, table, args.create, now));
  },

  delete(set, table, args) {
    assertKnownKeys(table, args, ['where', ...SHAPING], 'delete');
    const shape = compileShape(set, table, args);
    const row = required(set, table, args.where);
    const result = shape(row);
    removeWithChildren(set, table, row);
    return result;
  },

  deleteMany(set, table, args) {
    assertKnownKeys(table, args, ['where'], 'deleteMany');
    const targets = set.rows(table.model).filter(compileWhere(set, table, args.where));
    for (const row of targets) removeWithChildren(set, table, row);
    return { count: targets.length };
  },
};

/** Operations that change content, and so must run alone and be written afterwards. */
export const WRITES: ReadonlySet<CmsStorageOperation> = new Set([
  'create',
  'createMany',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
]);

export function tableFor(model: CmsStorageModel): TableDef {
  return CMS_TABLES[model];
}

// no-test-ok — a table of operations.
