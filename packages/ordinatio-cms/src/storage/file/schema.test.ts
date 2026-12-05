import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CMS_STORAGE_MODELS } from '../manifest';
import { CMS_TABLES, compoundKeyName, parseSchema, relatedModels } from './schema';
import { CMS_SCHEMA_TEXT } from './schema-text';

const PRISMA_FRAGMENT = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'prisma', 'cms.prisma'), 'utf8');

/** Each declaration block, one normalised line per field, with the lines the file adapter has no use for removed. */
function blocks(text: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [, kind, name, body] of text.matchAll(/^(model|enum)\s+(\w+)\s*\{([^}]*)\}/gm)) {
    const lines = body
      .split('\n')
      .map(line => line.trim().replace(/\s+/g, ' '))
      .filter(line => line && !line.startsWith('@@index') && !line.startsWith('//'));
    found.set(`${kind} ${name}`, lines);
  }
  return found;
}

describe('the file adapter knows the same tables as the database', () => {
  const shipped = blocks(PRISMA_FRAGMENT);
  const embedded = blocks(CMS_SCHEMA_TEXT);

  it('every embedded declaration matches the shipped Prisma fragment line for line', () => {
    expect(embedded.size).toBeGreaterThanOrEqual(17);
    for (const [name, lines] of embedded) {
      expect(shipped.get(name), name).toEqual(lines);
    }
  });

  it('covers every table of the storage contract, and every enum the fragment declares', () => {
    for (const model of CMS_STORAGE_MODELS) {
      const name = `model ${model.charAt(0).toUpperCase()}${model.slice(1)}`;
      expect(embedded.has(name), name).toBe(true);
      expect(CMS_TABLES[model].model).toBe(model);
    }
    const enums = [...shipped.keys()].filter(name => name.startsWith('enum '));
    expect(enums.length).toBe(3);
    for (const name of enums) expect(embedded.has(name), name).toBe(true);
  });
});

describe('reading the declarations', () => {
  it('turns column attributes into types, defaults and limits', () => {
    const view = CMS_TABLES.cmsView.column;
    expect(view.id).toMatchObject({ kind: 'string', optional: false, default: { kind: 'cuid' } });
    expect(view.route).toMatchObject({ kind: 'string', maxLength: 500, optional: false });
    expect(view.status).toMatchObject({ kind: 'string', default: { kind: 'value', value: 'DRAFT' } });
    expect(view.status.values).toEqual(['DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED']);
    expect(view.isLocked.default).toEqual({ kind: 'value', value: false });
    expect(view.organizationId.default).toEqual({ kind: 'value', value: '' });
    expect(view.publishedAt).toMatchObject({ kind: 'datetime', optional: true });
    expect(view.createdAt.default).toEqual({ kind: 'now' });
    expect(view.updatedAt.updatedAt).toBe(true);
    expect(view.metadata).toMatchObject({ kind: 'json', optional: true });
    expect(CMS_TABLES.cmsArtifact.column.tags.kind).toBe('strings');
    expect(CMS_TABLES.cmsViewSlot.column.sortOrder.default).toEqual({ kind: 'value', value: 0 });
    expect(CMS_TABLES.cmsView.columns.map(column => column.name)).not.toContain('slots');
    expect(parseSchema('model T {\n  id String @id\n  n Int @default(-3)\n}').t.column.n.default).toEqual({ kind: 'value', value: -3 });
  });

  it('knows only declared names, not the ones every object inherits', () => {
    for (const name of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
      expect(CMS_TABLES.cmsView.column[name], name).toBeUndefined();
      expect(CMS_TABLES.cmsView.relation[name], name).toBeUndefined();
    }
  });

  it('collects every unique key, single columns and compound ones', () => {
    expect(CMS_TABLES.cmsView.uniques).toEqual([['id'], ['route', 'organizationId']]);
    expect(CMS_TABLES.cmsSchemaType.uniques).toEqual([['id'], ['slug']]);
    expect(CMS_TABLES.cmsPublisherPost.uniques).toEqual([['id'], ['contentItemId', 'organizationId'], ['organizationId', 'siteId', 'route']]);
    expect(compoundKeyName(['route', 'organizationId'])).toBe('route_organizationId');
  });

  it('links parents and children through the child column', () => {
    expect(CMS_TABLES.cmsView.relation.slots).toEqual({ name: 'slots', model: 'cmsViewSlot', many: true, foreignKey: 'viewId' });
    expect(CMS_TABLES.cmsViewSlot.relation.view).toEqual({ name: 'view', model: 'cmsView', many: false, foreignKey: 'viewId' });
    expect(Object.keys(CMS_TABLES.cmsArtifact.relation).sort()).toEqual(['dependencies', 'versions']);
    expect(relatedModels('cmsViewSlot').sort()).toEqual(['cmsView', 'cmsViewSlot']);
    expect(relatedModels('cmsArtifact').sort()).toEqual(['cmsArtifact', 'cmsArtifactVersion', 'cmsDependency']);
    expect(relatedModels('cmsAsset')).toEqual(['cmsAsset']);
  });

  it('refuses a declaration it cannot read rather than guessing', () => {
    expect(() => parseSchema('model Thing {\n  id Decimal @id\n}')).toThrow(/unknown type "Decimal"/);
    expect(() => parseSchema('model Thing {\n  ???\n}')).toThrow(/cannot read/);
    expect(() => parseSchema('model A {\n  id String @id\n  others B[]\n}\nmodel B {\n  id String @id\n}')).toThrow(/no foreign key/);
  });

  it('pairs a list with the child column that points back at its own table, not at another parent', () => {
    const tables = parseSchema(`
      model A {\n id String @id\n kids C[]\n}
      model B {\n id String @id\n kids C[]\n}
      model C {\n id String @id\n aId String\n a A @relation(fields: [aId], references: [id])\n bId String\n b B @relation(fields: [bId], references: [id])\n}`);
    expect([tables.a.relation.kids.foreignKey, tables.b.relation.kids.foreignKey]).toEqual(['aId', 'bId']);
  });
});
