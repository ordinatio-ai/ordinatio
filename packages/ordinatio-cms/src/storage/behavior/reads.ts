// What every storage adapter must answer when the CMS reads: filters,
// ordering, paging, and following relations.

import type { CmsRow, CmsStorage } from '../types';
import { check, column, datesIn, freshScope, same, type StorageBehaviorCase } from './kit';

async function seedArticles(storage: CmsStorage, organizationId: string): Promise<CmsRow[]> {
  const make = (slug: string, extra: Record<string, unknown>) =>
    storage.cmsArtifact.create({ data: { title: `Title ${slug}`, slug, organizationId, tags: [], ...extra } });
  return [
    await make('alpha', { status: 'VERIFIED', authorId: 'ann', tags: ['news', 'fit'], publishedAt: new Date('2026-01-10T00:00:00Z'), summary: 'Wool and Linen' }),
    await make('bravo', { status: 'VERIFIED', authorId: 'bob', tags: ['care'], publishedAt: new Date('2026-03-10T00:00:00Z') }),
    await make('charlie', { status: 'DRAFT', tags: ['news'], summary: '100% wool_blend' }),
  ];
}

const slugs = (rows: CmsRow[]) => column<string>(rows, 'slug');

export const READ_CASES: StorageBehaviorCase[] = [
  {
    name: 'filters: equality, in, not, comparisons and text search',
    async run(storage) {
      const organizationId = freshScope();
      const [alpha, bravo] = await seedArticles(storage, organizationId);
      const find = async (where: Record<string, unknown>) =>
        slugs(await storage.cmsArtifact.findMany({ where: { organizationId, ...where }, orderBy: { slug: 'asc' } }));

      same(await find({ status: 'VERIFIED' }), ['alpha', 'bravo'], 'equality');
      same(await find({ id: { in: [alpha.id, bravo.id] } }), ['alpha', 'bravo'], 'in');
      same(await find({ id: { in: [] } }), [], 'in with an empty list matches nothing');
      same(await find({ publishedAt: { gte: new Date('2026-02-01T00:00:00Z') } }), ['bravo'], 'gte on a date');
      same(await find({ publishedAt: { gt: new Date('2026-03-10T00:00:00Z') } }), [], 'gt excludes the boundary');
      same(await find({ summary: { contains: 'LINEN', mode: 'insensitive' } }), ['alpha'], 'contains, ignoring case');
      same(await find({ summary: { contains: 'LINEN' } }), [], 'contains is case-sensitive unless told otherwise');
      same(await find({ slug: { startsWith: 'br' } }), ['bravo'], 'startsWith');
      same(await find({ slug: { startsWith: 'ravo' } }), [], 'startsWith is not contains');
      same(await find({ slug: { endsWith: 'lie' } }), ['charlie'], 'endsWith');
      same(await find({ publishedAt: { lt: new Date('2026-03-10T00:00:00Z') } }), ['alpha'], 'lt excludes the boundary');
      same(await find({ publishedAt: { lte: new Date('2026-03-10T00:00:00Z') } }), ['alpha', 'bravo'], 'lte includes it');
      same(await find({ id: { notIn: [alpha.id] } }), ['bravo', 'charlie'], 'notIn');
      same(await find({ summary: { contains: 'Wool%Linen' } }), ['alpha'], '% in a search stands for any run of characters');
      same(await find({ summary: { contains: 'W_ol' } }), ['alpha'], '_ in a search stands for any one character');
      same(await find({ summary: { startsWith: 'Wool%nen' } }), ['alpha'], 'wildcards work in startsWith');
      same(await find({ summary: { endsWith: 'W%Line_' } }), ['alpha'], 'and in endsWith');
      same(await find({ summary: { contains: '100\\%' } }), ['charlie'], 'a backslash makes % literal');
      same(await find({ summary: { contains: 'wool\\_b' } }), ['charlie'], 'and _ literal');
      same(await find({ summary: { contains: '100\\_' } }), [], 'so an escaped wildcard no longer matches other characters');
      same(await find({ slug: 'ALPHA' }), [], 'plain equality is case-sensitive');
      same(await find({ slug: { startsWith: 'BR' } }), [], 'startsWith is case-sensitive unless told otherwise');
      same(await find({ slug: { endsWith: 'LIE' } }), [], 'and so is endsWith');
      same(await find({ slug: { endsWith: 'LIE', mode: 'insensitive' } }), ['charlie'], 'endsWith, ignoring case');
      same(await find({ slug: { equals: 'ALPH_', mode: 'insensitive' } }), ['alpha'], 'ignoring case, equality is a pattern match');
      same(await find({ publishedAt: { gte: new Date('2026-03-10T00:00:00Z') } }), ['bravo'], 'gte includes the boundary on a date');
      const listed = await storage.cmsArtifact.findMany({ where: { organizationId, slug: 'alpha' } });
      datesIn(listed[0], ['createdAt', 'updatedAt', 'publishedAt'], 'rows from findMany');
      same(await find({ tags: { hasSome: ['care', 'absent'] } }), ['bravo'], 'hasSome on a list column');
      same(await find({ OR: [{ slug: 'alpha' }, { authorId: 'bob' }] }), ['alpha', 'bravo'], 'OR');
    },
  },
  {
    name: 'filters: an empty column matches only the explicit null forms',
    async run(storage) {
      const organizationId = freshScope();
      await seedArticles(storage, organizationId);
      const find = async (where: Record<string, unknown>) =>
        slugs(await storage.cmsArtifact.findMany({ where: { organizationId, ...where }, orderBy: { slug: 'asc' } }));

      same(await find({ authorId: null }), ['charlie'], 'null finds the empty column');
      same(await find({ authorId: { not: null } }), ['alpha', 'bravo'], 'not null finds the filled ones');
      same(await find({ authorId: { not: 'ann' } }), ['bravo'], 'not a value leaves out empty columns too');
      same(await find({ publishedAt: { lt: new Date('2030-01-01T00:00:00Z') } }), ['alpha', 'bravo'], 'a comparison never matches an empty column');
      same(await find({ authorId: { notIn: ['ann'] } }), ['bravo'], 'not in a list leaves out empty columns');
      same(await find({ authorId: { notIn: [] } }), ['alpha', 'bravo', 'charlie'], 'but not in an empty list is true of every row');
    },
  },
  {
    name: 'ordering: direction, several keys, and where empty values go',
    async run(storage) {
      const organizationId = freshScope();
      await seedArticles(storage, organizationId);
      const order = async (orderBy: unknown) => slugs(await storage.cmsArtifact.findMany({ where: { organizationId }, orderBy }));

      same(await order({ slug: 'desc' }), ['charlie', 'bravo', 'alpha'], 'descending');
      same(await order([{ status: 'desc' }, { slug: 'desc' }]), ['bravo', 'alpha', 'charlie'], 'two keys, the second only splitting ties in the first');
      same(await order([{ status: 'desc' }, { slug: 'asc' }]), ['alpha', 'bravo', 'charlie'], 'two keys, second reversed');
      same(await order({ publishedAt: 'asc' }), ['alpha', 'bravo', 'charlie'], 'ascending puts empty last');
      same(await order({ publishedAt: 'desc' }), ['charlie', 'bravo', 'alpha'], 'descending puts empty first');
      same(await order({ publishedAt: { sort: 'desc', nulls: 'last' } }), ['bravo', 'alpha', 'charlie'], 'nulls last when asked');
    },
  },
  {
    name: 'paging and counting',
    async run(storage) {
      const organizationId = freshScope();
      await seedArticles(storage, organizationId);
      const page = await storage.cmsArtifact.findMany({ where: { organizationId }, orderBy: { slug: 'asc' }, skip: 1, take: 1 });
      same(slugs(page), ['bravo'], 'skip and take');
      same(await storage.cmsArtifact.count({ where: { organizationId, status: 'VERIFIED' } }), 2, 'count with a filter');
      const first = await storage.cmsArtifact.findFirst({ where: { organizationId, slug: 'nowhere' } });
      same(first, null, 'findFirst with no match');
      const [bravoRow] = await storage.cmsArtifact.findMany({ where: { organizationId, slug: 'bravo' } });
      for (const version of [9, 10, 11, 100]) await storage.cmsArtifactVersion.create({ data: { artifactId: bravoRow.id, version } });
      const numeric = await storage.cmsArtifactVersion.findMany({ where: { artifactId: bravoRow.id }, orderBy: { version: 'desc' } });
      same(column(numeric, 'version'), [100, 11, 10, 9], 'numbers sort as numbers, not as text');
      const highest = await storage.cmsArtifactVersion.findFirst({ where: { artifactId: bravoRow.id }, orderBy: { version: 'desc' } });
      same(highest?.version, 100, 'so the newest version is the highest number');
      const [alpha] = await storage.cmsArtifact.findMany({ where: { organizationId, slug: 'alpha' } });
      for (const version of [2, 3, 1]) await storage.cmsArtifactVersion.create({ data: { artifactId: alpha.id, version } });
      const newest = await storage.cmsArtifactVersion.findFirst({ where: { artifactId: alpha.id }, orderBy: { version: 'desc' } });
      const oldest = await storage.cmsArtifactVersion.findFirst({ where: { artifactId: alpha.id }, orderBy: { version: 'asc' } });
      same([newest?.version, oldest?.version], [3, 1], 'findFirst returns the first row in the order asked for');
    },
  },
  {
    name: 'relations: children in order, a parent through select, filtering by the parent',
    async run(storage) {
      const organizationId = freshScope();
      const view = await storage.cmsView.create({
        data: {
          route: `/${organizationId}`,
          title: 'Home',
          template: 'default',
          organizationId,
          slots: {
            create: [
              { slotName: 'footer', component: 'footer', sortOrder: 2 },
              { slotName: 'hero', component: 'hero', sortOrder: 0, props: { heading: 'Hello', items: [1, { deep: true }] } },
              { slotName: 'story', component: 'about-story', sortOrder: 1 },
            ],
          },
        },
        include: { slots: { orderBy: { sortOrder: 'asc' } } },
      });
      same(column(view.slots as CmsRow[], 'slotName'), ['hero', 'story', 'footer'], 'create returns its children in order');

      await storage.cmsView.create({ data: { route: `/${organizationId}`, title: 'Same route, other scope', template: 'default', organizationId: `${organizationId}-other` } });
      const found = await storage.cmsView.findUnique({
        where: { route_organizationId: { route: `/${organizationId}`, organizationId } },
        include: { slots: { orderBy: { sortOrder: 'desc' } } },
      });
      check(found, 'findUnique by the compound key finds the view');
      datesIn(found, ['createdAt', 'updatedAt'], 'a row from findUnique');
      datesIn((found.slots as CmsRow[])[0], ['createdAt', 'updatedAt'], 'a row reached through a relation');
      same(found.id, view.id, 'both halves of the compound key are used');
      const slots = found.slots as CmsRow[];
      same(column(slots, 'slotName'), ['footer', 'story', 'hero'], 'children ordered as asked');
      same(slots[2].props, { heading: 'Hello', items: [1, { deep: true }] }, 'JSON comes back as it went in');
      same(slots[0].props, null, 'an optional column never given is empty');
      const keyed = await storage.cmsViewSlot.update({ where: { id: slots[0].id }, data: { props: { bb: 1, a: 2, ccc: { z: 1, y: 2 }, B: 4 } } });
      const stored = await storage.cmsViewSlot.findFirst({ where: { id: slots[0].id } });
      for (const [from, row] of [['update', keyed], ['a later read', stored]] as const) {
        const props = row?.props as Record<string, Record<string, unknown>>;
        same([Object.keys(props), Object.keys(props.ccc)], [['B', 'a', 'bb', 'ccc'], ['y', 'z']], `JSON object keys from ${from} come shortest first, then in byte order`);
      }

      const viaParent = await storage.cmsViewSlot.findMany({
        where: { component: 'hero', view: { organizationId } },
        select: { slotName: true, view: { select: { route: true, title: true } } },
      });
      same(viaParent, [{ slotName: 'hero', view: { route: `/${organizationId}`, title: 'Home' } }], 'select reaches the parent and nothing else');
      const otherOrg = await storage.cmsViewSlot.findMany({ where: { component: 'hero', view: { organizationId: `${organizationId}-other` } } });
      same(otherOrg, [], 'a parent filter keeps other scopes out');
      const cleared = await storage.cmsViewSlot.update({ where: { id: slots[2].id }, data: { props: null } });
      same(cleared.props, null, 'an optional JSON column can be emptied again');
    },
  },
  {
    name: 'relations: counts, newest child only, and ordering by a parent column',
    async run(storage) {
      const organizationId = freshScope();
      const [alpha, bravo] = await seedArticles(storage, organizationId);
      for (const version of [1, 2, 3]) {
        await storage.cmsArtifactVersion.create({ data: { artifactId: alpha.id, version, bodyHtml: `<p>v${version}</p>` } });
      }
      await storage.cmsDependency.createMany({
        data: [
          { artifactId: alpha.id, targetEntityType: 'fabric', targetEntityId: 'f1', isStale: true },
          { artifactId: alpha.id, targetEntityType: 'fabric', targetEntityId: 'f2' },
          { artifactId: bravo.id, targetEntityType: 'fabric', targetEntityId: 'f1' },
        ],
      });

      const withLatest = await storage.cmsArtifact.findMany({
        where: { organizationId, status: 'VERIFIED' },
        orderBy: { slug: 'asc' },
        include: {
          versions: { orderBy: { version: 'desc' }, take: 1, select: { bodyHtml: true } },
          _count: { select: { dependencies: { where: { isStale: true } } } },
        },
      });
      same(withLatest.map(row => row.versions), [[{ bodyHtml: '<p>v3</p>' }], []], 'take 1 of ordered children');
      same(withLatest.map(row => row._count), [{ dependencies: 1 }, { dependencies: 0 }], 'filtered child count');

      const [elsewhere] = await seedArticles(storage, `${organizationId}-other`);
      await storage.cmsDependency.createMany({ data: [{ artifactId: elsewhere.id, targetEntityType: 'fabric', targetEntityId: 'f1', isStale: true }] });

      await storage.cmsArtifact.update({ where: { id: bravo.id }, data: { updatedAt: new Date('2031-01-01T00:00:00.000Z') } });
      await storage.cmsArtifact.update({ where: { id: alpha.id }, data: { updatedAt: new Date('2030-01-01T00:00:00.000Z') } });
      const byParent = async (direction: string) =>
        (
          await storage.cmsDependency.findMany({
            where: { artifact: { organizationId }, targetEntityId: 'f1' },
            orderBy: { artifact: { updatedAt: direction } },
            include: { artifact: { select: { slug: true } } },
          })
        ).map(row => row.artifact);
      same(await byParent('desc'), [{ slug: 'bravo' }, { slug: 'alpha' }], 'ordered by the parent, parent included');
      same(await byParent('asc'), [{ slug: 'alpha' }, { slug: 'bravo' }], 'and the other way');
      same(await storage.cmsDependency.count({ where: { isStale: true, artifact: { organizationId } } }), 1, 'count through a parent filter');
    },
  },
  {
    name: 'a lookup by id still obeys every other condition, so one scope cannot read or change another scope\'s row',
    async run(storage) {
      const organizationId = freshScope();
      const other = `${organizationId}-other`;
      const view = await storage.cmsView.create({ data: { route: '/mine', title: 'Mine', template: 'default', organizationId } });
      const id = view.id as string;

      same(await storage.cmsView.findFirst({ where: { id, organizationId: other } }), null, 'findFirst by id with the wrong scope');
      same(await storage.cmsView.findMany({ where: { id, organizationId: other } }), [], 'findMany by id with the wrong scope');
      same(await storage.cmsView.findMany({ where: { id: { in: [id] }, organizationId: other } }), [], 'findMany by a list of ids with the wrong scope');
      same(await storage.cmsView.count({ where: { id, organizationId: other } }), 0, 'count by id with the wrong scope');
      same(await storage.cmsView.updateMany({ where: { id, organizationId: other }, data: { title: 'Hijacked' } }), { count: 0 }, 'updateMany by id with the wrong scope');
      same(await storage.cmsView.findFirst({ where: { id, status: 'VERIFIED' } }), null, 'findFirst by id with another condition that does not hold');
      const mine = await storage.cmsView.findFirst({ where: { id, organizationId } });
      same([mine?.id, mine?.title], [id, 'Mine'], 'the right scope still finds it, unchanged');
    },
  },
  {
    name: 'ordering: dates sort by when they are, and numbers by size inside an included list too',
    async run(storage) {
      const organizationId = freshScope();
      // A Monday, a Wednesday and a Friday: in time order, but not in the order their names or their text would sort.
      const days = { wednesday: '2026-01-07T09:00:00.000Z', friday: '2026-01-09T09:00:00.000Z', monday: '2026-01-05T09:00:00.000Z' };
      for (const [slug, day] of Object.entries(days)) {
        await storage.cmsArtifact.create({ data: { title: slug, slug, organizationId, tags: [], publishedAt: new Date(day), updatedAt: new Date(day) } });
      }
      const byDate = async (orderBy: unknown) => column<string>(await storage.cmsArtifact.findMany({ where: { organizationId }, orderBy }), 'slug');
      same(await byDate({ publishedAt: 'asc' }), ['monday', 'wednesday', 'friday'], 'oldest first');
      same(await byDate({ updatedAt: 'desc' }), ['friday', 'wednesday', 'monday'], 'newest first');

      const view = await storage.cmsView.create({
        data: {
          route: '/numbers', title: 'Numbers', template: 'default', organizationId,
          slots: { create: [10, 9, 2, 11].map(sortOrder => ({ slotName: `slot-${sortOrder}`, component: 'c', sortOrder })) },
        },
        include: { slots: { orderBy: { sortOrder: 'asc' } } },
      });
      same(column(view.slots as CmsRow[], 'sortOrder'), [2, 9, 10, 11], 'an included list orders numbers as numbers');
      const again = await storage.cmsView.findUnique({ where: { id: view.id }, include: { slots: { orderBy: { sortOrder: 'desc' } } } });
      same(column(again?.slots as CmsRow[], 'sortOrder'), [11, 10, 9, 2], 'in either direction');
    },
  },
  {
    name: 'ordering: a fixed-value column sorts in its declared order, not alphabetically',
    async run(storage) {
      const organizationId = freshScope();
      for (const status of ['DEPRECATED', 'PROPOSED', 'STALE', 'DRAFT', 'VERIFIED']) {
        await storage.cmsView.create({ data: { route: `/${status.toLowerCase()}`, title: status, template: 'default', status, organizationId } });
      }
      const order = async (direction: string) => column<string>(await storage.cmsView.findMany({ where: { organizationId }, orderBy: { status: direction } }), 'status');
      same(await order('asc'), ['DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED'], 'ascending');
      same(await order('desc'), ['DEPRECATED', 'STALE', 'VERIFIED', 'PROPOSED', 'DRAFT'], 'descending');
    },
  },
  {
    name: 'grouping: one row per value with its count',
    async run(storage) {
      const organizationId = freshScope();
      for (const [sectionType, name] of [['hero', 'calm-otter'], ['hero', 'bold-heron'], ['footer', 'quiet-lynx']]) {
        await storage.cmsSectionPreset.create({ data: { sectionType, name, organizationId, props: {} } });
      }
      await storage.cmsSectionPreset.create({ data: { sectionType: 'hero', name: 'calm-otter', organizationId: `${organizationId}-other`, props: {} } });
      const groups = await storage.cmsSectionPreset.groupBy({ by: ['sectionType'], where: { organizationId }, _count: true });
      const counts = Object.fromEntries(groups.map(group => [group.sectionType as string, group._count]));
      same(counts, { hero: 2, footer: 1 }, 'groupBy counts');
    },
  },
];

// no-test-ok — behaviour cases.
