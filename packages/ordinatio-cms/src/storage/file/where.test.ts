import { describe, expect, it } from 'vitest';
import type { CmsStorageModel } from '../manifest';
import { buildRow, type Row } from './rows';
import { CMS_TABLES } from './schema';
import { compileWhere, findUniqueRow, matches, type RowSource } from './where';

const NOW = new Date('2026-06-01T10:00:00.000Z');
const artifacts = CMS_TABLES.cmsArtifact;
const slots = CMS_TABLES.cmsViewSlot;

const versions = CMS_TABLES.cmsArtifactVersion;
const version = buildRow(versions, { id: 'ver2', artifactId: 'a1', version: 2 }, NOW);
const view = buildRow(CMS_TABLES.cmsView, { id: 'v1', route: '/', title: 'Home', template: 'default', organizationId: 'org' }, NOW);
const slot = buildRow(slots, { id: 's1', viewId: 'v1', slotName: 'hero', component: 'hero' }, NOW);
const orphan = buildRow(slots, { id: 's2', viewId: 'gone', slotName: 'hero', component: 'hero' }, NOW);
const article = buildRow(artifacts, { id: 'a1', title: 'Wool Socks', slug: 'wool', tags: ['news'], publishedAt: NOW, status: 'VERIFIED' }, NOW);
const draft = buildRow(artifacts, { id: 'a2', title: 'Draft', slug: 'draft' }, NOW);

const tables: Partial<Record<CmsStorageModel, Row[]>> = { cmsView: [view], cmsViewSlot: [slot, orphan], cmsArtifact: [article, draft] };
const source: RowSource = {
  rows: model => tables[model] ?? [],
  get: (model, id) => (tables[model] ?? []).find(row => row.id === id),
};

const hit = (row: Row, where: unknown, table = artifacts) => matches(source, table, row, where);
const refused = (where: unknown, table = artifacts) => {
  try {
    matches(source, table, article, where);
  } catch (error) {
    return (error as { code: string; context: { what: string } }).context.what;
  }
  throw new Error('expected a refusal');
};

describe('matching a where', () => {
  it('matches everything when there is nothing to check, and skips undefined entries', () => {
    expect(hit(article, undefined)).toBe(true);
    expect(hit(article, {})).toBe(true);
    expect(hit(article, { slug: undefined, title: 'Wool Socks' })).toBe(true);
  });

  it('requires every entry, and any branch of an OR', () => {
    expect(hit(article, { slug: 'wool', status: 'DRAFT' })).toBe(false);
    expect(hit(article, { OR: [{ slug: 'nope' }, { status: 'VERIFIED' }] })).toBe(true);
    expect(hit(article, { OR: [] })).toBe(false);
    expect(hit(article, { AND: [{ slug: 'wool' }, { status: 'VERIFIED' }] })).toBe(true);
    expect(hit(article, { AND: { slug: 'nope' } })).toBe(false);
  });

  it('needs every condition whichever one fails, and any one branch whichever one matches', () => {
    expect([hit(article, { slug: 'nope', status: 'VERIFIED' }), hit(article, { slug: 'wool', status: 'VERIFIED' })]).toEqual([false, true]);
    expect([hit(article, { AND: [{ slug: 'nope' }, { status: 'VERIFIED' }] }), hit(article, { AND: [{ slug: 'wool' }, { status: 'DRAFT' }] })]).toEqual([false, false]);
    expect([hit(article, { OR: [{ slug: 'wool' }, { slug: 'nope' }] }), hit(article, { OR: [{ slug: 'nope' }, { slug: 'wool' }] }), hit(article, { OR: [{ slug: 'nope' }, { slug: 'no' }] })]).toEqual([true, true, false]);
    const at = (where: unknown) => hit(version, { version: where }, versions);
    expect([at({ gt: 2, lt: 3 }), at({ gt: 1, lt: 2 }), at({ gte: 2, lte: 2 }), at({ in: [2], not: 2 })]).toEqual([false, false, true, false]);
  });

  it('keeps "unknown" unknown through OR and through not, so an empty column is not let in by either', () => {
    expect(hit(draft, { OR: [{ authorId: 'ann' }] })).toBe(false);
    expect(hit(draft, { OR: [{ authorId: { not: 'ann' } }, { authorId: 'bob' }] })).toBe(false);
    expect(hit(draft, { authorId: { not: 'ann', mode: 'insensitive' } })).toBe(false);
    expect(hit(draft, { authorId: { equals: 'ann', mode: 'insensitive' } })).toBe(false);
    expect(hit(draft, { authorId: { not: { in: ['ann'] } } })).toBe(false);
    expect(hit(draft, { authorId: { not: { notIn: ['ann'] } } })).toBe(false);
    expect(hit(draft, { publishedAt: { not: { lt: NOW } } })).toBe(false);
    expect(hit(draft, { summary: { not: { contains: 'x' } } })).toBe(false);
  });

  it('refuses an operator name that is only something every object has', () => {
    for (const name of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      expect(refused({ title: { [name]: 'x' } }), name).toBe(`filter "${name}" on "title"`);
    }
  });

  it('compares dates by instant, given as a Date or as ISO text', () => {
    expect(hit(article, { publishedAt: new Date(NOW.getTime()) })).toBe(true);
    expect(hit(article, { publishedAt: { lte: NOW.toISOString() } })).toBe(true);
    expect(hit(article, { publishedAt: { lt: NOW } })).toBe(false);
  });

  it('compares in both directions, and includes or excludes the boundary as asked', () => {
    const at = (where: unknown) => hit(version, { version: where }, versions);
    expect([at({ gt: 1 }), at({ gt: 2 }), at({ gte: 2 }), at({ gte: 3 })]).toEqual([true, false, true, false]);
    expect([at({ lt: 3 }), at({ lt: 2 }), at({ lte: 2 }), at({ lte: 1 })]).toEqual([true, false, true, false]);
    expect([at({ in: [1, 2] }), at({ in: [1, 3] }), at({ notIn: [1, 3] }), at({ notIn: [1, 2] })]).toEqual([true, false, true, false]);
    expect([at({ not: 3 }), at({ not: 2 }), at({ gt: 1, lt: 3 }), at({ gt: 1, lt: 2 })]).toEqual([true, false, true, false]);
  });

  it('orders text by its bytes when comparing', () => {
    expect(hit(article, { title: { gt: 'B' } })).toBe(true);
    expect(hit(article, { title: { lt: 'a' } })).toBe(true);
    expect(hit(article, { title: { gt: 'a' } })).toBe(false);
    expect([hit(article, { title: { gt: 'Wool' } }), hit(article, { title: { lt: 'Wool Socks!' } }), hit(article, { title: { lt: 'Wool' } })]).toEqual([true, true, false]);
    // By bytes the wide tilde sorts before an emoji; by JavaScript's own string order it sorts after.
    const wide = buildRow(artifacts, { id: 'wide', title: '\uFF5E', slug: 'wide' }, NOW);
    expect([hit(wide, { title: { lt: '😀' } }), hit(wide, { title: { gt: '😀' } })]).toEqual([true, false]);
  });

  it('never matches an empty column except by the explicit null forms', () => {
    expect(hit(draft, { publishedAt: null })).toBe(true);
    expect(hit(draft, { publishedAt: { equals: null } })).toBe(true);
    expect(hit(draft, { publishedAt: { not: null } })).toBe(false);
    expect(hit(draft, { authorId: { not: 'ann' } })).toBe(false);
    expect(hit(draft, { authorId: { notIn: ['ann'] } })).toBe(false);
    expect(hit(draft, { authorId: { in: ['ann'] } })).toBe(false);
    expect(hit(draft, { summary: { contains: '' } })).toBe(false);
    expect(hit(draft, { authorId: { not: { contains: 'a' } } })).toBe(false);
    for (const range of ['lt', 'lte', 'gt', 'gte']) {
      expect(hit(draft, { publishedAt: { [range]: NOW } }), range).toBe(false);
    }
    expect(hit(draft, { publishedAt: { not: { not: null } } })).toBe(true);
    expect(hit(article, { publishedAt: { not: { not: null } } })).toBe(false);
    expect(hit(draft, { OR: [{ authorId: { not: 'ann' } }, { slug: 'draft' }] })).toBe(true);
  });

  it('applies case folding only when asked, to every text operator', () => {
    expect(hit(article, { title: { contains: 'wool' } })).toBe(false);
    expect(hit(article, { title: { contains: 'wool', mode: 'insensitive' } })).toBe(true);
    expect(hit(article, { title: { endsWith: 'SOCKS', mode: 'insensitive' } })).toBe(true);
    expect(hit(article, { title: { equals: 'wool socks', mode: 'insensitive' } })).toBe(true);
    expect(hit(article, { title: { not: 'WOOL SOCKS', mode: 'insensitive' } })).toBe(false);
    expect(hit(article, { title: { not: { startsWith: 'wool' }, mode: 'insensitive' } })).toBe(false);
    const title = (where: Record<string, unknown>) => hit(article, { title: { ...where, mode: 'insensitive' } });
    expect([title({ in: ['x', 'WOOL SOCKS'] }), title({ in: ['WOOL'] }), title({ notIn: ['WOOL SOCKS'] }), title({ notIn: ['WOOL'] })]).toEqual([true, false, false, true]);
    expect([title({ gt: 'WOOL' }), title({ lt: 'WOOL' }), title({ gte: 'WOOL SOCKS' }), title({ gt: 'WOOL SOCKS' })]).toEqual([true, false, true, false]);
  });

  it('compares with a pattern when ignoring case, as the database does, so wildcards in the value count', () => {
    const title = (where: Record<string, unknown>) => hit(article, { title: { ...where, mode: 'insensitive' } });
    expect([title({ equals: 'wool_socks' }), title({ equals: 'w%' }), title({ equals: 'wool' }), title({ not: 'wool_socks' })]).toEqual([true, true, false, false]);
    expect(hit(article, { title: { equals: 'Wool_Socks' } })).toBe(false);
    expect(hit(draft, { summary: { equals: '%', mode: 'insensitive' } })).toBe(false);
  });

  it('treats "not in an empty list" as true of every row, and "in an empty list" as true of none', () => {
    expect([hit(draft, { authorId: { notIn: [] } }), hit(article, { title: { notIn: [] } })]).toEqual([true, true]);
    expect([hit(draft, { authorId: { in: [] } }), hit(article, { title: { in: [] } })]).toEqual([false, false]);
  });

  it('reads % and _ in a text search as the database does: any run of characters, and any one', () => {
    const title = (where: unknown) => hit(article, { title: where });
    expect([title({ contains: 'W%S' }), title({ contains: 'W%x' }), title({ contains: 'Woo_ S' }), title({ contains: 'Wo_ S' })]).toEqual([true, false, true, false]);
    expect([title({ startsWith: '%Socks' }), title({ startsWith: 'ool' }), title({ endsWith: 'Wool%' }), title({ endsWith: 'Wool' })]).toEqual([true, false, true, false]);
    expect([title({ contains: 'w%s', mode: 'insensitive' }), title({ contains: '\\%' }), title({ contains: 'Wool.Socks' }), title({ contains: '(' })]).toEqual([true, false, false, false]);
    expect([title({ contains: '%%%%%%%%%%%%%%%%%%%%z' }), title({ contains: '%%%%%%%%%%%%%%%%%%%%s' }), title({ contains: '' }), title({ startsWith: '' })]).toEqual([false, true, true, true]);
    const astral = buildRow(artifacts, { id: 'astral', title: 'a😀b', slug: 'astral' }, NOW);
    expect([hit(astral, { title: { contains: 'a_b' } }), hit(astral, { title: { contains: 'a__b' } })]).toEqual([true, false]);
    expect([hit(astral, { title: { contains: '😀' } }), hit(astral, { title: { startsWith: 'a😀' } }), hit(astral, { title: { contains: '😁' } })]).toEqual([true, true, false]);
    const odd = buildRow(artifacts, { id: 'odd', title: '50% off_now\nline (two)', slug: 'odd' }, NOW);
    const oddTitle = (where: unknown) => hit(odd, { title: where });
    expect([oddTitle({ contains: '50\\% off\\_now' }), oddTitle({ contains: '(two)' }), oddTitle({ startsWith: '50%two)' }), oddTitle({ contains: '50\\_' })]).toEqual([true, true, true, false]);
  });

  it('follows the database when a search ends in a backslash: it escapes the wildcard the search adds, or is refused', () => {
    const percent = buildRow(artifacts, { id: 'pct', title: 'xa%', slug: 'pct' }, NOW);
    const slash = buildRow(artifacts, { id: 'sl', title: 'xa\\', slug: 'sl' }, NOW);
    expect([hit(percent, { title: { contains: 'a\\' } }), hit(slash, { title: { contains: 'a\\' } })]).toEqual([true, false]);
    expect([hit(percent, { title: { startsWith: 'xa\\' } }), hit(slash, { title: { startsWith: 'xa\\' } })]).toEqual([true, false]);
    expect(refused({ title: { endsWith: 'a\\' } })).toBe('"endsWith" on "title" with text ending in a backslash');
    expect(hit(slash, { title: { endsWith: 'a\\\\' } })).toBe(true);
  });

  it('refuses names every object inherits, like any other unknown key', () => {
    for (const key of ['toString', 'constructor', 'hasOwnProperty', 'valueOf']) {
      expect(refused({ [key]: { not: null } }), key).toBe(`filter key "${key}"`);
    }
  });

  it('filters list columns', () => {
    const tags = (where: unknown, row = article) => hit(row, { tags: where });
    expect([tags({ has: 'news' }), tags({ has: 'fit' })]).toEqual([true, false]);
    expect([tags({ hasSome: ['fit', 'news'] }), tags({ hasSome: ['fit'] }), tags({ hasSome: [] })]).toEqual([true, false, false]);
    expect([tags({ hasEvery: ['news'] }), tags({ hasEvery: ['news', 'fit'] }), tags({ hasEvery: [] })]).toEqual([true, false, true]);
    expect([tags({ isEmpty: true }), tags({ isEmpty: false }), tags({ isEmpty: true }, draft), tags({ isEmpty: false }, draft)]).toEqual([false, true, true, false]);
  });

  it('follows a row to its parent, and treats a missing parent as no match', () => {
    expect(hit(slot, { view: { organizationId: 'org' } }, slots)).toBe(true);
    expect(hit(slot, { view: { organizationId: 'other' } }, slots)).toBe(false);
    expect(hit(orphan, { view: { organizationId: 'org' } }, slots)).toBe(false);
    expect(hit(orphan, { view: null }, slots)).toBe(true);
  });

  it('refuses anything it does not implement instead of ignoring it', () => {
    expect(refused({ titel: 'typo' })).toBe('filter key "titel"');
    expect(refused({ NOT: { slug: 'wool' } })).toBe('filter key "NOT"');
    expect(refused({ title: { search: 'wool' } })).toBe('filter "search" on "title"');
    expect(refused({ title: { contains: 'x', mode: 'fuzzy' } })).toBe('mode "fuzzy" on "title"');
    expect(refused({ metadata: { path: ['a'], equals: 1 } })).toBe('filter on JSON column "metadata"');
    expect(refused({ metadata: 'x' })).toBe('equality filter on "metadata"');
    expect(refused({ tags: { hasSome: 'news' } })).toBe('"hasSome" on "tags" needs a list');
    expect(refused({ tags: { contains: 'n' } })).toBe('filter "contains" on list column "tags"');
    expect(refused({ id: { in: 'a1' } })).toBe('"in" on "id" needs a list');
    expect(refused({ versions: { some: {} } })).toBe('filter through list relation "versions"');
    expect(refused({ publishedAt: { gte: 'soon' } })).toBe('"gte" on "publishedAt" needs a date');
    expect(refused({ publishedAt: '2026' })).toBe('"equals" on "publishedAt" needs a date');
    expect(refused({ title: { has: 'x' } })).toBe('filter "has" on "title"');
    expect(refused('slug = wool')).toBe('a where that is not an object');
    expect(refused({ OR: { slug: 'wool' } })).toBe('OR needs a list');
    expect(refused({ title: { equals: { contains: 'x' } } })).toBe('"equals" on "title" given a filter');
    expect(refused({ status: { contains: 'VER' } })).toBe('"contains" on "status" needs text');
  });

  it('refuses a value of the wrong kind for the column instead of comparing it loosely', () => {
    expect(refused({ title: 5 })).toBe('"equals" on "title" needs text');
    expect(refused({ status: 'LIVE' })).toContain('"equals" on "status" needs one of DRAFT');
    expect(refused({ status: { in: ['VERIFIED', 'LIVE'] } })).toContain('"in" on "status" needs one of');
    expect(refused({ status: { gt: 'A' } })).toBe('filter "gt" on "status"');
    expect(refused({ status: { equals: 'DRAFT', mode: 'insensitive' } })).toBe('mode "insensitive" on "status"');
    expect(refused({ version: '2' }, versions)).toBe('"equals" on "version" needs a whole number');
    expect(refused({ version: { gt: '1' } }, versions)).toBe('"gt" on "version" needs a whole number');
    expect(refused({ version: { equals: 2, mode: 'insensitive' } }, versions)).toBe('mode "insensitive" on "version"');
    expect(refused({ isStale: 'true' }, CMS_TABLES.cmsDependency)).toBe('"equals" on "isStale" needs true or false');
    expect(refused({ isStale: { gt: false } }, CMS_TABLES.cmsDependency)).toBe('filter "gt" on "isStale"');
    expect(refused({ title: { notIn: ['x', null] } })).toBe('"notIn" on "title" needs text');
    expect(refused({ title: { contains: 5 } })).toBe('"contains" on "title" needs text');
    expect(refused({ version: 1.5 }, versions)).toBe('"equals" on "version" needs a whole number');
    expect(refused({ tags: { has: 5 } })).toBe('"has" on "tags" needs text');
    expect(refused({ tags: { hasSome: ['a', 5] } })).toBe('"hasSome" on "tags" needs a list');
    expect(refused({ tags: { hasEvery: 'a' } })).toBe('"hasEvery" on "tags" needs a list');
    expect(refused({ tags: { isEmpty: 'yes' } })).toBe('"isEmpty" on "tags" needs true or false');
    expect(refused({ publishedAt: { lt: '2026-02-30T00:00:00Z' } })).toBe('"lt" on "publishedAt" needs a date');
    expect(hit(article, { tags: { has: 'news', isEmpty: true } })).toBe(false);
    expect(hit(article, { tags: {} })).toBe(true);
    expect([hit(article, { metadata: null }), hit(buildRow(artifacts, { id: 'm', title: 't', slug: 'm', metadata: {} }, NOW), { metadata: null })]).toEqual([true, false]);
    expect(hit(article, { title: { contains: 'Wool', mode: 'default' } })).toBe(true);
  });

  it('refuses a bad filter whatever the rows hold: behind another condition, in an untaken branch, or with no rows at all', () => {
    expect(refused({ slug: 'nope', titel: 'x' })).toBe('filter key "titel"');
    expect(refused({ OR: [{ slug: 'wool' }, { titel: 'x' }] })).toBe('filter key "titel"');
    expect(refused({ authorId: { equals: 'x', containz: 'y' } })).toBe('filter "containz" on "authorId"');
    expect(() => matches(source, artifacts, draft, { authorId: { not: { containz: 'x' } } })).toThrow(expect.objectContaining({ code: 'CMS_363' }));
    expect(() => compileWhere({ rows: () => [], get: () => undefined }, artifacts, { titel: 'x' })).toThrow(expect.objectContaining({ code: 'CMS_363' }));
    expect(() => compileWhere(source, slots, { view: { titel: 'x' } })).toThrow(expect.objectContaining({ code: 'CMS_363' }));
  });
});

describe('finding the one row a unique where names', () => {
  const find = (where: unknown, table = CMS_TABLES.cmsView) => findUniqueRow(source, table, where);

  it('accepts an id, a compound key by name, or its columns spelled out', () => {
    expect(find({ id: 'v1' })).toBe(view);
    expect(find({ route_organizationId: { route: '/', organizationId: 'org' } })).toBe(view);
    expect(find({ route: '/', organizationId: 'org' })).toBe(view);
    expect(find({ route_organizationId: { route: '/', organizationId: 'other' } })).toBeUndefined();
    expect(find({ route_organizationId: { route: '/other', organizationId: 'org' } })).toBeUndefined();
    expect(() => find({ route_organizationId: { route: '/', organizationId: 'org', title: 'Home' } })).toThrow(expect.objectContaining({ code: 'CMS_363' }));
  });

  it('lets extra conditions narrow the match', () => {
    expect(find({ id: 'v1', status: 'DRAFT' })).toBe(view);
    expect(find({ id: 'v1', status: 'VERIFIED' })).toBeUndefined();
  });

  it('finds nothing when a column beside a compound key contradicts it, in either order', () => {
    const key = { route: '/', organizationId: 'org' };
    expect(find({ route_organizationId: key, organizationId: 'org' })).toBe(view);
    expect(find({ organizationId: 'other', route_organizationId: key })).toBeUndefined();
    expect(find({ route_organizationId: key, organizationId: 'other' })).toBeUndefined();
    expect(find({ route_organizationId: key, route: '/elsewhere' })).toBeUndefined();
    expect(find({ id: 'v1', route_organizationId: { route: '/', organizationId: 'other' } })).toBeUndefined();
  });

  it('refuses a where that could name more than one row', () => {
    for (const where of [{ title: 'Home' }, { route: '/' }, { id: undefined }, { id: { in: ['v1'] } }, { id: null }, {}]) {
      expect(() => find(where), JSON.stringify(where)).toThrow(expect.objectContaining({ code: 'CMS_363' }));
    }
  });
});
