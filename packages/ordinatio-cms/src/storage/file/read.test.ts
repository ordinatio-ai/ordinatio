import { describe, expect, it } from 'vitest';
import type { CmsStorageModel } from '../manifest';
import { groupRows, pickRows, selectRows, shape } from './read';
import { buildRow, type Row } from './rows';
import { CMS_TABLES } from './schema';
import type { RowSource } from './where';

const at = (day: number) => new Date(Date.UTC(2026, 0, day));
const artifacts = CMS_TABLES.cmsArtifact;
const article = (id: string, extra: Record<string, unknown> = {}) => buildRow(artifacts, { id, title: id, slug: id, ...extra }, at(1));
const rows = [
  article('a', { status: 'STALE', publishedAt: at(3) }),
  article('b', { status: 'DRAFT' }),
  article('c', { status: 'VERIFIED', publishedAt: at(2), metadata: { nested: { n: 1 } } }),
  article('d', { status: 'DEPRECATED', publishedAt: at(3) }),
];
const versions = [
  ...[1, 2, 3].map(version => buildRow(CMS_TABLES.cmsArtifactVersion, { id: `v${version}`, artifactId: 'a', version, bodyHtml: `v${version}` }, at(version))),
  buildRow(CMS_TABLES.cmsArtifactVersion, { id: 'vb', artifactId: 'b', version: 9 }, at(4)),
  buildRow(CMS_TABLES.cmsArtifactVersion, { id: 'vc', artifactId: 'c', version: 5 }, at(5)),
];
const dependency = (id: string, isStale: boolean) => buildRow(CMS_TABLES.cmsDependency, { id, artifactId: 'c', targetEntityType: 't', targetEntityId: id, isStale }, at(1));
const dependencies = [dependency('d1', true), dependency('d2', false), dependency('d3', false)];

const tables: Partial<Record<CmsStorageModel, Row[]>> = { cmsArtifact: rows, cmsArtifactVersion: versions, cmsDependency: dependencies };
const source: RowSource = { rows: model => tables[model] ?? [], get: (model, id) => (tables[model] ?? []).find(row => row.id === id) };

const ids = (args: Record<string, unknown>) => pickRows(source, artifacts, rows, args).map(row => row.id);
const refused = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return (error as { context: { what: string } }).context.what;
  }
  throw new Error('expected a refusal');
};

describe('ordering', () => {
  it('keeps the given order when there is no orderBy', () => {
    expect(ids({})).toEqual(['a', 'b', 'c', 'd']);
  });

  it('sorts a fixed-value column in its declared order, not alphabetically', () => {
    expect(ids({ orderBy: { status: 'asc' } })).toEqual(['b', 'c', 'a', 'd']);
  });

  it('places empty values last going up and first going down unless told otherwise', () => {
    expect(ids({ orderBy: [{ publishedAt: 'asc' }, { id: 'desc' }] })).toEqual(['c', 'd', 'a', 'b']);
    expect(ids({ orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }] })).toEqual(['b', 'a', 'd', 'c']);
    expect(ids({ orderBy: [{ publishedAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }] })).toEqual(['b', 'c', 'a', 'd']);
  });

  it('is stable for rows that tie', () => {
    expect(ids({ orderBy: { publishedAt: 'desc' } })).toEqual(['b', 'a', 'd', 'c']);
  });

  it('orders children by a parent column', () => {
    const order = (direction: string) => pickRows(source, CMS_TABLES.cmsArtifactVersion, versions, { orderBy: [{ artifact: { status: direction } }, { version: 'desc' }] }).map(row => row.id);
    expect(order('asc')).toEqual(['vb', 'vc', 'v3', 'v2', 'v1']);
    expect(order('desc')).toEqual(['v3', 'v2', 'v1', 'vc', 'vb']);
  });

  it('treats rows that are both empty as a tie for the next key, and a missing parent as empty', () => {
    const blanks = [article('x'), article('z'), article('y'), article('w', { publishedAt: at(9) })];
    const order = (orderBy: unknown) => pickRows(source, artifacts, blanks, { orderBy }).map(row => row.id);
    expect(order([{ publishedAt: 'asc' }, { id: 'desc' }])).toEqual(['w', 'z', 'y', 'x']);
    expect(order([{ publishedAt: 'desc' }, { id: 'asc' }])).toEqual(['x', 'y', 'z', 'w']);

    const orphan = buildRow(CMS_TABLES.cmsArtifactVersion, { id: 'vo', artifactId: 'gone', version: 1 }, at(6));
    const withOrphan = (direction: string) => pickRows(source, CMS_TABLES.cmsArtifactVersion, [orphan, versions[4], versions[3]], { orderBy: { artifact: { slug: direction } } }).map(row => row.id);
    expect(withOrphan('asc')).toEqual(['vb', 'vc', 'vo']);
    expect(withOrphan('desc')).toEqual(['vo', 'vc', 'vb']);
  });

  it('leaves the rows it was given in their own order', () => {
    const given = [article('b2'), article('a2')];
    expect(pickRows(source, artifacts, given, { orderBy: { id: 'asc' } }).map(row => row.id)).toEqual(['a2', 'b2']);
    expect(given.map(row => row.id)).toEqual(['b2', 'a2']);
  });

  it('uses every key, each only to split ties left by the one before', () => {
    expect(ids({ orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }] })).toEqual(['c', 'a', 'd', 'b']);
    expect(ids({ orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } } })).toEqual(['a', 'd', 'c', 'b']);
  });

  it('orders text by its bytes: capitals before lower case, accented letters last', () => {
    const labelled = ['apple', 'Banana', 'cherry', 'Zed', 'éclair', 'a-b', 'a_b', 'ab', 'abc', 'a', '😀', '\uFF5E'].map((title, index) => article(`t${index}`, { title }));
    const titles = pickRows(source, artifacts, labelled, { orderBy: { title: 'asc' } }).map(row => row.title);
    expect(titles).toEqual(['Banana', 'Zed', 'a', 'a-b', 'a_b', 'ab', 'abc', 'apple', 'cherry', 'éclair', '\uFF5E', '😀']);
  });

  it('refuses an order it cannot produce', () => {
    expect(refused(() => ids({ orderBy: { titel: 'asc' } }))).toBe('orderBy "titel"');
    expect(refused(() => ids({ orderBy: { metadata: 'asc' } }))).toBe('orderBy "metadata"');
    expect(refused(() => ids({ orderBy: { slug: 'up' } }))).toBe('orderBy direction for "slug"');
    expect(refused(() => ids({ orderBy: { slug: { sort: 'asc', nulls: 'middle' } } }))).toBe('orderBy nulls for "slug"');
    expect(refused(() => ids({ orderBy: { versions: { _count: 'desc' } } }))).toBe('orderBy "versions"');
    expect(refused(() => ids({ orderBy: 'slug' }))).toBe('an orderBy that is not an object');
    expect(refused(() => ids({ orderBy: { tags: 'asc' } }))).toBe('orderBy "tags"');
    expect(refused(() => ids({ orderBy: { toString: 'asc' } }))).toBe('orderBy "toString"');
  });
});

describe('paging', () => {
  it('skips, then takes', () => {
    expect(ids({ skip: 1, take: 2 })).toEqual(['b', 'c']);
    expect(ids({ take: 0 })).toEqual([]);
    expect(ids({ skip: 10 })).toEqual([]);
  });

  it('refuses a page it cannot mean', () => {
    expect(refused(() => ids({ take: -1 }))).toContain('take must be');
    expect(refused(() => ids({ skip: 1.5 }))).toContain('skip must be');
  });
});

describe('shaping a row', () => {
  it('returns every column and no relation by default, as copies', () => {
    const shaped = shape(source, artifacts, rows[2], {});
    expect(Object.keys(shaped)).toEqual(artifacts.columns.map(column => column.name));
    (shaped.metadata as { nested: { n: number } }).nested.n = 99;
    (shaped.createdAt as Date).setFullYear(1999);
    expect(rows[2].metadata).toEqual({ nested: { n: 1 } });
    expect((rows[2].createdAt as Date).getUTCFullYear()).toBe(2026);
  });

  it('select returns only what was asked for', () => {
    expect(shape(source, artifacts, rows[0], { select: { id: true, slug: true, title: false } })).toEqual({ id: 'a', slug: 'a' });
  });

  it('include adds relations with their own filter, order, page and shape', () => {
    const shaped = shape(source, artifacts, rows[0], {
      include: { versions: { where: { version: { gte: 2 } }, orderBy: { version: 'desc' }, take: 1, select: { bodyHtml: true } }, dependencies: true },
    });
    expect(shaped.versions).toEqual([{ bodyHtml: 'v3' }]);
    expect(shape(source, artifacts, rows[0], { include: { versions: { orderBy: { version: 'asc' }, skip: 1 } } }).versions).toMatchObject([{ id: 'v2' }, { id: 'v3' }]);
    expect(shaped.dependencies).toEqual([]);
    expect(shaped.title).toBe('a');
  });

  it('reaches a parent, or null when there is none', () => {
    const version = CMS_TABLES.cmsArtifactVersion;
    expect(shape(source, version, versions[0], { select: { artifact: { select: { slug: true } } } })).toEqual({ artifact: { slug: 'a' } });
    const orphan = buildRow(version, { id: 'vx', artifactId: 'gone', version: 1 }, at(1));
    expect(shape(source, version, orphan, { include: { artifact: true } }).artifact).toBeNull();
  });

  it('counts children, all or filtered', () => {
    expect(shape(source, artifacts, rows[0], { include: { _count: true } })._count).toEqual({ versions: 3, dependencies: 0 });
    expect(shape(source, artifacts, rows[2], { include: { _count: true } })._count).toEqual({ versions: 1, dependencies: 3 });
    expect(shape(source, artifacts, rows[2], { select: { _count: { select: { dependencies: { where: { isStale: true } }, versions: false } } } })).toEqual({ _count: { dependencies: 1 } });
    expect(shape(source, artifacts, rows[2], { select: { _count: { select: { dependencies: { where: { isStale: false } } } } } })).toEqual({ _count: { dependencies: 2 } });
  });

  it('refuses a shape it cannot produce', () => {
    expect(refused(() => shape(source, artifacts, rows[0], { select: { id: true }, include: { versions: true } }))).toBe('select and include together');
    expect(refused(() => shape(source, artifacts, rows[0], { include: { author: true } }))).toBe('select or include of "author"');
    expect(refused(() => shape(source, artifacts, rows[0], { include: { versions: 'all' } }))).toContain('relation "versions"');
    expect(refused(() => shape(source, artifacts, rows[0], { include: { versions: { cursor: { id: 'v1' } } } }))).toBe('relation option cursor');
    expect(refused(() => shape(source, artifacts, rows[0], { include: { _count: { select: { slug: true } } } }))).toBe('_count of "slug"');
    expect(refused(() => shape(source, CMS_TABLES.cmsArtifactVersion, versions[0], { include: { artifact: { where: {} } } }))).toBe('relation option where');
    expect(refused(() => shape(source, artifacts, rows[0], { include: { title: true } }))).toBe('include of column "title"');
    expect(refused(() => shape(source, artifacts, rows[0], { select: 5 }))).toBe('a select or include that is not an object');
    expect(refused(() => shape(source, CMS_TABLES.cmsArtifactVersion, versions[0], { include: { _count: { select: { artifact: true } } } }))).toBe('_count of "artifact"');
    expect(refused(() => shape(source, artifacts, rows[0], { select: { toString: true } }))).toBe('select or include of "toString"');
  });

  it('refuses a bad request even when no row would be shaped or matched', () => {
    const none = (args: Record<string, unknown>) => refused(() => selectRows(source, artifacts, [], args, 'findMany'));
    expect(none({ include: { author: true } })).toBe('select or include of "author"');
    expect(none({ where: { titel: 'x' } })).toBe('filter key "titel"');
    expect(none({ orderBy: { titel: 'asc' } })).toBe('orderBy "titel"');
    expect(none({ include: { versions: { where: { versionz: 1 } } } })).toBe('filter key "versionz"');
    expect(none({ include: { _count: { select: { dependencies: { where: { stale: true } } } } } })).toBe('filter key "stale"');
    expect(refused(() => groupRows({ ...source, rows: () => [] }, artifacts, { by: ['status'], _count: true, where: { titel: 'x' } }))).toBe('filter key "titel"');
  });
});

describe('reading many', () => {
  it('refuses an option it does not implement, by name', () => {
    expect(refused(() => selectRows(source, artifacts, rows, { distinct: ['status'], cursor: { id: 'a' } }, 'findMany'))).toBe('findMany option distinct, cursor');
    expect(selectRows(source, artifacts, rows, { where: { id: 'a' }, select: { id: true }, distinct: undefined }, 'findMany')).toEqual([{ id: 'a' }]);
  });
});

describe('grouping', () => {
  it('counts rows per value, either count form', () => {
    const tagged = [...rows, article('e', { status: 'DRAFT' })];
    const grouped: RowSource = { ...source, rows: model => (model === 'cmsArtifact' ? tagged : source.rows(model)) };
    expect(groupRows(grouped, artifacts, { by: ['status'], _count: true, where: { status: { in: ['DRAFT', 'STALE'] } } })).toEqual([
      { status: 'STALE', _count: 1 },
      { status: 'DRAFT', _count: 2 },
    ]);
    expect(groupRows(grouped, artifacts, { by: 'status', _count: { _all: true }, where: { id: 'a' } })).toEqual([{ status: 'STALE', _count: { _all: 1 } }]);
  });

  it('refuses a grouping it does not implement', () => {
    expect(refused(() => groupRows(source, artifacts, { by: ['status'] }))).toBe('groupBy without a plain row count');
    expect(refused(() => groupRows(source, artifacts, { by: ['status'], _count: { status: true } }))).toBe('groupBy without a plain row count');
    expect(refused(() => groupRows(source, artifacts, { by: ['status'], _count: { _all: true, status: true } }))).toBe('groupBy without a plain row count');
    expect(refused(() => groupRows(source, artifacts, { by: ['constructor'], _count: true }))).toBe('groupBy without known columns');
    expect(refused(() => groupRows(source, artifacts, { by: ['statu'], _count: true }))).toBe('groupBy without known columns');
    expect(refused(() => groupRows(source, artifacts, { by: ['status'], _count: true, _sum: { version: true } }))).toBe('groupBy option _sum');
  });
});
