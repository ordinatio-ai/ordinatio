// Reads the table declarations into the facts the file adapter needs to
// behave like the database does: each column's type and default, which
// combinations must be unique, and how tables point at each other.

import { CMS_STORAGE_MODELS, type CmsStorageModel } from '../manifest';
import { CMS_SCHEMA_TEXT } from './schema-text';

export type ColumnKind = 'string' | 'int' | 'boolean' | 'datetime' | 'json' | 'strings';

export type ColumnDefault =
  | { kind: 'cuid' }
  | { kind: 'now' }
  | { kind: 'value'; value: string | number | boolean };

export interface ColumnDef {
  name: string;
  kind: ColumnKind;
  optional: boolean;
  default?: ColumnDefault;
  /** Stamped with the current time on every write. */
  updatedAt: boolean;
  /** Longest text the database column accepts. */
  maxLength?: number;
  /** The only values the column accepts. */
  values?: readonly string[];
}

export interface RelationDef {
  name: string;
  model: CmsStorageModel;
  many: boolean;
  /** The column holding the parent's id; it lives on the child table. */
  foreignKey: string;
}

export interface TableDef {
  model: CmsStorageModel;
  columns: ColumnDef[];
  column: Record<string, ColumnDef>;
  /** Every column set that must be unique, the id included. */
  uniques: string[][];
  relation: Record<string, RelationDef>;
}

const SCALAR_KINDS: Record<string, ColumnKind> = {
  String: 'string',
  Int: 'int',
  Boolean: 'boolean',
  DateTime: 'datetime',
  Json: 'json',
};

function storageKey(modelName: string): string {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

function parseDefault(raw: string): ColumnDefault {
  if (raw === 'cuid()') return { kind: 'cuid' };
  if (raw === 'now()') return { kind: 'now' };
  if (raw === 'true' || raw === 'false') return { kind: 'value', value: raw === 'true' };
  if (/^-?\d+$/.test(raw)) return { kind: 'value', value: Number(raw) };
  const quoted = /^"(.*)"$/.exec(raw);
  return { kind: 'value', value: quoted ? quoted[1] : raw };
}

interface PendingRelation {
  owner: string;
  name: string;
  target: string;
  many: boolean;
  foreignKey?: string;
}

export function parseSchema(text: string): Record<string, TableDef> {
  const blocks = [...text.matchAll(/(model|enum)\s+(\w+)\s*\{([^}]*)\}/g)];
  const enums = new Map<string, string[]>();
  const modelNames = new Set<string>();
  for (const [, kind, name, body] of blocks) {
    if (kind === 'enum') enums.set(name, body.split('\n').map(line => line.trim()).filter(Boolean));
    else modelNames.add(name);
  }

  const tables: Record<string, TableDef> = {};
  const pending: PendingRelation[] = [];

  for (const [, kind, name, body] of blocks) {
    if (kind !== 'model') continue;
    // Lookups by a caller's key must find only declared names, never what
    // every object inherits ("toString", "constructor").
    const table: TableDef = {
      model: storageKey(name) as CmsStorageModel,
      columns: [],
      column: Object.create(null) as Record<string, ColumnDef>,
      uniques: [],
      relation: Object.create(null) as Record<string, RelationDef>,
    };
    for (const line of body.split('\n').map(l => l.trim()).filter(Boolean)) {
      const compound = /^@@unique\(\[([^\]]+)\]\)$/.exec(line);
      if (compound) {
        table.uniques.push(compound[1].split(',').map(part => part.trim()));
        continue;
      }
      const field = /^(\w+)\s+(\w+)(\?|\[\])?(.*)$/.exec(line);
      if (!field) throw new Error(`CMS schema: cannot read "${line}" in ${name}`);
      const [, fieldName, type, suffix, attributes] = field;

      if (modelNames.has(type)) {
        const foreignKey = /@relation\(fields: \[(\w+)\]/.exec(attributes)?.[1];
        pending.push({ owner: table.model, name: fieldName, target: storageKey(type), many: suffix === '[]', foreignKey });
        continue;
      }

      const values = enums.get(type);
      const scalar = SCALAR_KINDS[type];
      if (!values && !scalar) throw new Error(`CMS schema: unknown type "${type}" in ${name}.${fieldName}`);
      const column: ColumnDef = {
        name: fieldName,
        kind: suffix === '[]' ? 'strings' : values ? 'string' : scalar,
        optional: suffix === '?',
        updatedAt: /@updatedAt\b/.test(attributes),
      };
      if (values) column.values = values;
      const defaultValue = /@default\((.*?\)?)\)/.exec(attributes)?.[1];
      if (defaultValue !== undefined) column.default = parseDefault(defaultValue);
      const maxLength = /@db\.VarChar\((\d+)\)/.exec(attributes)?.[1];
      if (maxLength) column.maxLength = Number(maxLength);
      if (/@id\b|@unique\b/.test(attributes)) table.uniques.push([fieldName]);
      table.columns.push(column);
      table.column[fieldName] = column;
    }
    tables[table.model] = table;
  }

  for (const relation of pending) {
    // A "many" side names no column of its own; the child's matching
    // relation back to this table does.
    const foreignKey =
      relation.foreignKey ??
      pending.find(other => other.owner === relation.target && other.target === relation.owner && other.foreignKey)?.foreignKey;
    if (!foreignKey) throw new Error(`CMS schema: no foreign key for ${relation.owner}.${relation.name}`);
    tables[relation.owner].relation[relation.name] = {
      name: relation.name,
      model: relation.target as CmsStorageModel,
      many: relation.many,
      foreignKey,
    };
  }
  return tables;
}

const parsed = parseSchema(CMS_SCHEMA_TEXT);

/** The tables the storage contract covers, by the name the engine calls them. */
export const CMS_TABLES = Object.fromEntries(CMS_STORAGE_MODELS.map(model => [model, parsed[model]])) as Record<
  CmsStorageModel,
  TableDef
>;

/** `model` plus every table reachable from it through a relation. */
export function relatedModels(model: CmsStorageModel): CmsStorageModel[] {
  const seen = new Set<CmsStorageModel>([model]);
  for (const current of seen) {
    for (const relation of Object.values(CMS_TABLES[current].relation)) seen.add(relation.model);
  }
  return [...seen];
}

/** The name a compound unique key goes by in a `where`, e.g. `route_organizationId`. */
export function compoundKeyName(columns: string[]): string {
  return columns.join('_');
}
