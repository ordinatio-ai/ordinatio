import { describe, expect, it } from 'vitest';
import { applyUpdate, buildRow, coerce, isSafeId, newId, parseRow, serializeRow } from './rows';
import { CMS_TABLES } from './schema';

const view = CMS_TABLES.cmsView;
const slot = CMS_TABLES.cmsViewSlot;
const NOW = new Date('2026-06-01T10:00:00.000Z');
const base = { route: '/', title: 'Home', template: 'default' };

const DATE_REASON = 'must be a real date between the years 1 and 9999, as a Date or ISO text with a time zone';

const refusal = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return error as { code: string; context: Record<string, unknown> };
  }
  throw new Error('expected a refusal');
};

describe('building a new row', () => {
  it('fills every column the caller left out', () => {
    const row = buildRow(view, base, NOW);
    expect(Object.keys(row).sort()).toEqual(view.columns.map(column => column.name).sort());
    expect(row).toMatchObject({ status: 'DRAFT', organizationId: '', isLocked: false, description: null, metadata: null, createdAt: NOW, updatedAt: NOW });
    expect(isSafeId(row.id as string)).toBe(true);
    expect(buildRow(CMS_TABLES.cmsArtifact, { title: 't', slug: 's' }, NOW).tags).toEqual([]);
  });

  it('generates ids that do not repeat', () => {
    expect(new Set(Array.from({ length: 500 }, newId)).size).toBe(500);
  });

  it('refuses a missing required column, naming it', () => {
    const error = refusal(() => buildRow(view, { route: '/', title: 'Home' }, NOW));
    expect(error.code).toBe('CMS_364');
    expect(error.context).toMatchObject({ model: 'cmsView', column: 'template' });
  });

  it('refuses a column the table does not have', () => {
    const error = refusal(() => buildRow(view, { ...base, titel: 'typo' }, NOW));
    expect(error.code).toBe('CMS_363');
    expect(error.context.what).toContain('"titel"');
    for (const inherited of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      expect(refusal(() => buildRow(view, { ...base, [inherited]: 'x' }, NOW)).context.what, inherited).toBe(`unknown column "${inherited}"`);
    }
    expect(buildRow(view, { ...base, slots: { create: [] }, description: undefined }, NOW).description).toBeNull();
    const afterSkipped = buildRow(view, { description: undefined, slots: { create: [] }, ...base, customCss: '.a{}' }, NOW);
    expect(afterSkipped).toMatchObject({ route: '/', title: 'Home', template: 'default', customCss: '.a{}' });
  });

  it('refuses an id that could not safely be a file name', () => {
    for (const id of ['../escape', 'a/b', 'a.b', '', 'x'.repeat(65), 'with space']) {
      expect(refusal(() => buildRow(view, { ...base, id }, NOW)).context.column, id).toBe('id');
    }
    expect(buildRow(view, { ...base, id: 'good_id-1' }, NOW).id).toBe('good_id-1');
    expect(buildRow(view, { ...base, id: 'x'.repeat(64) }, NOW).id).toHaveLength(64);
  });

  it('refuses capital letters in an id, since two ids differing only by case would be one file on many disks', () => {
    expect(refusal(() => buildRow(view, { ...base, id: 'Home' }, NOW)).context).toMatchObject({ column: 'id', reason: expect.stringContaining('lower-case') });
    expect(isSafeId('home')).toBe(true);
    expect(isSafeId('Home')).toBe(false);
  });
});

describe('what a column accepts', () => {
  const reason = (column: string, value: unknown, table = view) => refusal(() => coerce(table, table.column[column], value)).context.reason;

  it('applies the limits the database applies', () => {
    expect(reason('title', 'x'.repeat(301))).toBe('longer than 300 characters');
    expect(coerce(view, view.column.title, 'x'.repeat(300))).toHaveLength(300);
    expect(reason('status', 'LIVE')).toContain('must be one of DRAFT');
    expect(reason('title', 5)).toBe('must be text');
    expect(reason('isLocked', 'yes')).toBe('must be true or false');
    expect(reason('sortOrder', 1.5, slot)).toBe('must be a whole number');
    expect(reason('sortOrder', 2147483648, slot)).toBe('outside the range of a database integer');
    expect(reason('sortOrder', -2147483649, slot)).toBe('outside the range of a database integer');
    expect(coerce(slot, slot.column.sortOrder, 2147483647)).toBe(2147483647);
    expect(coerce(slot, slot.column.sortOrder, -2147483648)).toBe(-2147483648);
    expect(reason('title', 'a\u0000b')).toBe('contains a NUL character');
    expect(reason('metadata', { a: ['x\u0000'] })).toBe('contains a NUL character');
    expect(reason('metadata', { 'k\u0000': 1 })).toBe('contains a NUL character');
    expect(reason('tags', ['a\u0000'], CMS_TABLES.cmsArtifact)).toBe('contains a NUL character');
    expect(reason('metadata', NaN)).toBe('cannot be written as JSON');
    expect(reason('props', NaN, CMS_TABLES.cmsSectionPreset)).toBe('cannot be written as JSON');
    expect(reason('metadata', { n: 1n })).toContain('cannot be written as JSON');
    expect(reason('title', null)).toBe('a value is required');
    expect(coerce(view, view.column.title, '😀'.repeat(300))).toHaveLength(600);
    expect(reason('title', '😀'.repeat(301))).toBe('longer than 300 characters');
    expect(reason('tags', ['ok', 3], CMS_TABLES.cmsArtifact)).toBe('must be a list of text');
    expect(reason('metadata', () => 1)).toBe('cannot be written as JSON');
  });

  it('reads dates from Date objects and from ISO text that names its time zone, and copies them', () => {
    const given = new Date('2026-02-03T04:05:06.000Z');
    const stored = coerce(view, view.column.publishedAt, given) as Date;
    expect(stored).toEqual(given);
    expect(stored).not.toBe(given);
    expect(coerce(view, view.column.publishedAt, '2026-02-03T04:05:06.000Z')).toEqual(given);
    expect(coerce(view, view.column.publishedAt, '2026-02-03T04:05:06Z')).toEqual(given);
    expect(coerce(view, view.column.publishedAt, '2026-02-03T06:05:06+02:00')).toEqual(given);
  });

  it('refuses date text whose meaning would depend on the machine reading it', () => {
    for (const text of ['2026-02-03T04:05:06', '2026-02-03', '3/7/2026', 'March 7', '5', '2026', '']) {
      expect(reason('publishedAt', text), text).toBe(DATE_REASON);
    }
    expect(reason('publishedAt', new Date('nope'))).toBe(DATE_REASON);
    expect(reason('publishedAt', 1767225600000)).toBe(DATE_REASON);
  });

  it('refuses a date that does not exist instead of rolling it forward', () => {
    for (const text of ['2026-02-30T00:00:00Z', '2026-04-31T12:00:00+02:00', '2026-13-01T00:00:00Z', '2026-01-01T24:00:00Z', '2026-01-01T12:60:00Z', '2026-01-01T12:00:60Z', '2026-00-10T00:00:00Z']) {
      expect(reason('publishedAt', text), text).toBe(DATE_REASON);
    }
    expect(coerce(view, view.column.publishedAt, '2024-02-29T23:59:59.999Z')).toEqual(new Date('2024-02-29T23:59:59.999Z'));
    expect(reason('publishedAt', '2025-02-29T00:00:00Z')).toBe(DATE_REASON);
  });

  it('refuses date text with an impossible zone, or that its zone pushes outside the years it can write', () => {
    for (const text of ['2026-01-01T00:00:00+99:99', '9999-12-31T23:59:59-01:00', '0001-01-01T00:00:00+01:00', '0000-06-01T00:00:00Z']) {
      expect(reason('publishedAt', text), text).toBe(DATE_REASON);
    }
    expect(coerce(view, view.column.publishedAt, '0001-01-01T00:00:00Z')).toEqual(new Date('0001-01-01T00:00:00Z'));
    expect(coerce(view, view.column.publishedAt, '9999-12-31T23:59:59+00:00')).toEqual(new Date('9999-12-31T23:59:59Z'));
  });

  it('refuses a date it could store but not read back', () => {
    expect(reason('publishedAt', new Date(Date.UTC(12000, 0, 1)))).toBe(DATE_REASON);
    expect(reason('publishedAt', new Date('-000001-01-01T00:00:00Z'))).toBe(DATE_REASON);
    const last = new Date('9999-12-31T23:59:59.999Z');
    const row = buildRow(view, { ...base, id: 'far', publishedAt: last }, NOW);
    expect(parseRow(view, serializeRow(view, row), 'p', 'far').publishedAt).toEqual(last);
  });

  it('stores JSON as data, with object keys shortest first and then in byte order, as the database keeps them', () => {
    const stored = coerce(view, view.column.metadata, { bb: 1, a: undefined, é: 2, zz: [{ y: 1, x: 2 }], b: new Date(0), aa: 3, c: 4 });
    expect(JSON.stringify(stored)).toBe('{"b":"1970-01-01T00:00:00.000Z","c":4,"aa":3,"bb":1,"zz":[{"x":2,"y":1}],"é":2}');
  });

  it('copies a list rather than keeping the caller\'s', () => {
    const given = ['a'];
    const stored = coerce(CMS_TABLES.cmsArtifact, CMS_TABLES.cmsArtifact.column.tags, given);
    expect(stored).toEqual(['a']);
    expect(stored).not.toBe(given);
  });

  it("treats a database client's null markers as empty", () => {
    class DbNull {}
    class JsonNull {}
    class AnyNull {}
    class Other {}
    expect(coerce(slot, slot.column.dataSource, new DbNull())).toBeNull();
    expect(coerce(slot, slot.column.props, new JsonNull())).toBeNull();
    expect(coerce(slot, slot.column.props, new AnyNull())).toBeNull();
    expect(coerce(slot, slot.column.props, new Other())).toEqual({});
    expect(refusal(() => coerce(CMS_TABLES.cmsSectionPreset, CMS_TABLES.cmsSectionPreset.column.props, new DbNull())).context.reason).toBe('a value is required');
  });
});

describe('updating a row', () => {
  const row = buildRow(view, base, NOW);
  const LATER = new Date('2026-06-02T10:00:00.000Z');

  it('changes what it is given, stamps updatedAt, and leaves the original alone', () => {
    const next = applyUpdate(view, row, { title: 'New', description: undefined }, LATER);
    expect(next).toMatchObject({ title: 'New', route: '/', updatedAt: LATER, createdAt: NOW });
    expect(applyUpdate(view, row, {}, LATER)).toEqual(row);
    expect(applyUpdate(view, row, { title: undefined }, LATER)).toEqual(row);
    expect(row.title).toBe('Home');
    expect(applyUpdate(view, row, { updatedAt: NOW }, LATER).updatedAt).toEqual(NOW);
  });

  it('checks and converts each new value exactly as create does', () => {
    const reasonFor = (data: Record<string, unknown>) => refusal(() => applyUpdate(view, row, data, LATER)).context.reason;
    expect(reasonFor({ title: 5 })).toBe('must be text');
    expect(reasonFor({ title: 'x'.repeat(301) })).toBe('longer than 300 characters');
    expect(reasonFor({ status: 'LIVE' })).toContain('must be one of');
    expect(reasonFor({ title: 'a\u0000' })).toBe('contains a NUL character');
    expect(reasonFor({ title: null })).toBe('a value is required');
    const given = { b: 1, a: { z: 1, y: 2 } };
    const next = applyUpdate(view, row, { publishedAt: '2026-07-01T00:00:00Z', metadata: given }, LATER);
    expect(next.publishedAt).toEqual(new Date('2026-07-01T00:00:00Z'));
    expect(JSON.stringify(next.metadata)).toBe('{"a":{"y":2,"z":1},"b":1}');
    given.a.z = 99;
    expect((next.metadata as typeof given).a.z).toBe(1);
  });

  it('refuses what it cannot do faithfully', () => {
    expect(refusal(() => applyUpdate(view, row, { id: 'other' }, LATER)).context.what).toBe('changing an id');
    expect(refusal(() => applyUpdate(view, row, { slots: { create: [] } }, LATER)).context.what).toContain('relation "slots"');
    expect(refusal(() => applyUpdate(slot, buildRow(slot, { viewId: 'v', slotName: 's', component: 'c' }, NOW), { sortOrder: { increment: 1 } }, LATER)).context.what).toContain('increment');
    expect(applyUpdate(view, row, { id: row.id, metadata: { any: { shape: 1 } } }, LATER).metadata).toEqual({ any: { shape: 1 } });
  });
});

describe('a row as a file', () => {
  const row = buildRow(view, { ...base, id: 'home', publishedAt: NOW, metadata: { b: 1, a: 2 } }, NOW);
  const text = serializeRow(view, row);

  it('writes columns in declaration order, dates as ISO text, ending in a newline', () => {
    expect(Object.keys(JSON.parse(text) as object)).toEqual(view.columns.map(column => column.name));
    expect(text).toContain('"publishedAt": "2026-06-01T10:00:00.000Z"');
    expect(text.endsWith('}\n')).toBe(true);
  });

  it('reads back to the same row, whatever the formatting', () => {
    expect(parseRow(view, text, 'cmsView/home.json', 'home')).toEqual(row);
    const reformatted = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(text) as object).reverse()));
    expect(serializeRow(view, parseRow(view, reformatted, 'cmsView/home.json', 'home'))).toBe(text);
  });

  it('lets a hand-written file leave out anything with a fixed default', () => {
    const minimal = JSON.stringify({ id: 'about', route: '/about', title: 'About', template: 'default', createdAt: NOW, updatedAt: NOW });
    expect(parseRow(view, minimal, 'p', 'about')).toMatchObject({ status: 'DRAFT', isLocked: false, organizationId: '', metadata: null });
    const article = JSON.stringify({ id: 'a', title: 'T', slug: 's', createdAt: NOW, updatedAt: NOW });
    expect(parseRow(CMS_TABLES.cmsArtifact, article, 'p', 'a').tags).toEqual([]);
  });

  it('refuses a file it cannot trust, saying which and why', () => {
    const reasonFor = (content: string, id = 'home') => refusal(() => parseRow(view, content, 'cmsView/home.json', id));
    expect(reasonFor('{ not json').code).toBe('CMS_365');
    expect(reasonFor('{ not json').context.path).toBe('cmsView/home.json');
    expect(reasonFor('[]').context.reason).toBe('not a JSON object');
    expect(reasonFor(text.replace('"title"', '"titel"')).context.reason).toBe('unknown column "titel"');
    expect(reasonFor(text.replace('"DRAFT"', '"LIVE"')).context.reason).toContain('status: must be one of');
    expect(reasonFor(JSON.stringify({ id: 'home', route: '/', title: 'Home', template: 'default' })).context.reason).toBe('missing "createdAt"');
    expect(reasonFor(text, 'other').context.reason).toBe('the id inside does not match the file name');
    expect(reasonFor(text.replace('"id"', '"constructor": 1, "id"')).context.reason).toBe('unknown column "constructor"');
  });
});
