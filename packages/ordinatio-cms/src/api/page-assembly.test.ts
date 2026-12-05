import { describe, expect, it } from 'vitest';
import '../templates/presets';
import type { CmsAccess } from './host';
import { assemblePage, normalizeExplicitRoute, slugifyRoute } from './page-assembly';
import { testAccess, testHost, testLogger } from './test-host';

const assemble = (access: CmsAccess, body: unknown, extra: Record<string, unknown> = {}) =>
  assemblePage(testHost(access, extra))(new Request('https://example.test/api/cms/pages/assemble', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));
const answer = async (response: Response) => (await response.json()) as Record<string, any>;
const variation = (access: CmsAccess, sectionType: string, name: string, organizationId = access.organizationId) =>
  access.storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType, organizationId, name, props: { heading: 'Words' }, sortOrder: 0 } });
const pages = (access: CmsAccess) => access.storage.cmsView.findMany<{ id: string; route: string; title: string; status: string; template: string }>({});
const slotsOf = (access: CmsAccess, viewId: string) => access.storage.cmsViewSlot.findMany<{ slotName: string; component: string; presetId: string; sortOrder: number; content: unknown }>({ where: { viewId }, orderBy: { sortOrder: 'asc' } });

async function seeded() {
  const access = testAccess('site-a');
  const hero = await variation(access, 'hero-feature', 'Swift Otter');
  const cta = await variation(access, 'text-cta', 'Calm Heron');
  return { access, hero, cta };
}
const plan = [{ section: 'hero-feature', variationName: 'Swift Otter' }, { section: 'text-cta', variationName: 'Calm Heron' }];

describe('assemblePage', () => {
  it('builds a draft page whose sections follow the named variations, and answers 201 with the plan', async () => {
    const { access, hero, cta } = await seeded();

    const response = await assemble(access, { title: 'Our Story', sections: plan });
    const body = await answer(response);

    expect(response.status).toBe(201);
    expect(body.view).toMatchObject({ route: '/our-story', title: 'Our Story', status: 'DRAFT', template: 'default', organizationId: 'site-a' });
    expect(body.slots).toEqual([
      { sortOrder: 0, sectionType: 'hero-feature', presetId: hero.id, variationName: 'Swift Otter' },
      { sortOrder: 1, sectionType: 'text-cta', presetId: cta.id, variationName: 'Calm Heron' },
    ]);
    const slots = await slotsOf(access, body.view.id);
    expect(slots.map(slot => [slot.slotName, slot.component, slot.presetId, slot.sortOrder])).toEqual([
      ['hero-feature-0', 'hero-feature', hero.id, 0], ['text-cta-1', 'text-cta', cta.id, 1],
    ]);
  });

  it('seeds each section with the variation\'s words only, keeping its look live-linked rather than copied onto the page', async () => {
    const access = testAccess('site-a');
    await access.storage.cmsSectionPreset.create({ data: { sectionType: 'hero-feature', organizationId: 'site-a', name: 'Swift Otter', props: { heading: 'Words', headingSize: '10vw' }, sortOrder: 0 } });

    const body = await answer(await assemble(access, { title: 'P', sections: [plan[0]] }));
    const [slot] = await slotsOf(access, body.view.id);

    expect(slot.content).toEqual({ heading: 'Words' });
    expect(JSON.stringify(slot.content)).not.toContain('headingSize');
  });

  it('gives a section used twice a name of its own each time, since a page cannot hold two with one name', async () => {
    const { access } = await seeded();

    const response = await assemble(access, { title: 'P', sections: [plan[0], plan[0]] });
    const slots = await slotsOf(access, (await answer(response)).view.id);

    expect(response.status).toBe(201);
    expect(slots.map(slot => slot.slotName)).toEqual(['hero-feature-0', 'hero-feature-1']);
  });

  it('accepts exactly 50 sections', async () => {
    const { access } = await seeded();

    expect((await assemble(access, { title: 'P', sections: Array.from({ length: 50 }, () => plan[0]) })).status).toBe(201);
  });

  it('answers 500 CMS_272, building nothing, when resolving the names fails', async () => {
    const { access } = await seeded();
    access.storage.cmsSectionPreset.findMany = async () => { throw new Error('down'); };

    const response = await assemble(access, { title: 'P', sections: plan });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_272');
    expect(await pages(access)).toEqual([]);
  });

  it('with dryRun answers the same plan and writes nothing', async () => {
    const { access } = await seeded();

    const response = await assemble(access, { title: 'Our Story', sections: plan, dryRun: true });
    const body = await answer(response);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ route: '/our-story', title: 'Our Story' });
    expect(body.slots).toHaveLength(2);
    expect(await pages(access)).toEqual([]);
  });

  it('refuses the whole request with 409 and every unresolved name when any name misses, building nothing', async () => {
    const { access } = await seeded();
    await variation(access, 'text-cta', 'Theirs Only', 'site-b');

    const response = await assemble(access, { title: 'P', sections: [plan[0], { section: 'text-cta', variationName: 'Theirs Only' }, { section: 'nonesuch', variationName: 'X' }] });
    const body = await answer(response);

    expect(response.status).toBe(409);
    expect(body.code).toBe('CMS_271');
    expect(body.ref).toMatch(/^CMS_271-/);
    expect(body.refusals).toHaveLength(2);
    expect(await pages(access)).toEqual([]);
  });

  it('answers 409 CMS_273 for an address the site already uses, in the preview and in the write, never overwriting the page', async () => {
    const { access } = await seeded();
    await assemble(access, { title: 'Our Story', sections: plan });

    const preview = await assemble(access, { title: 'Our Story', sections: plan, dryRun: true });
    const write = await assemble(access, { title: 'Other', route: 'Our  Story', sections: plan });

    for (const response of [preview, write]) {
      expect(response.status).toBe(409);
      const body = await answer(response);
      expect(body.code).toBe('CMS_273');
      expect(body.error).toContain('/our-story');
    }
    expect(await pages(access)).toHaveLength(1);
  });

  it('does not call a collision on anything other than the address a route conflict', async () => {
    const { access } = await seeded();
    const real = access.storage.$transaction.bind(access.storage);
    const collision = Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['viewId', 'slotName'] } });
    access.storage.$transaction = run => real(tx => run({ ...tx, cmsViewSlot: { ...tx.cmsViewSlot, createMany: async () => { throw collision; } } }));

    const response = await assemble(access, { title: 'Our Story', sections: plan });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_272');
  });

  it('does not count another site\'s page at the address as taken, in the preview', async () => {
    const { access } = await seeded();
    await access.storage.cmsView.create({ data: { route: '/our-story', title: 'Theirs', template: 'default', status: 'DRAFT', organizationId: 'site-b' } });

    const response = await assemble(access, { title: 'Our Story', sections: plan, dryRun: true });

    expect(response.status).toBe(200);
  });

  it('lets another site use the same address', async () => {
    const { access } = await seeded();
    await assemble(access, { title: 'Our Story', sections: plan });
    await variation(access, 'hero-feature', 'Swift Otter', 'site-b');
    const other = { ...access, organizationId: 'site-b' };

    const response = await assemble(other, { title: 'Our Story', sections: [plan[0]] });

    expect(response.status).toBe(201);
  });

  it('answers 400 for a body that fails validation, or is not JSON, building nothing', async () => {
    const { access } = await seeded();
    const tooMany = { title: 'P', sections: Array.from({ length: 51 }, () => plan[0]) };

    for (const body of [{ title: '', sections: plan }, { title: 'P', sections: [] }, { title: 'P' }, tooMany, { title: 'P', sections: [{ section: '', variationName: 'x' }] }, 'not json']) {
      expect((await assemble(access, body)).status).toBe(400);
    }
    expect(await pages(access)).toEqual([]);
  });

  it('answers 503 while sections or variations are switched off, each with its own body', async () => {
    const { access } = await seeded();
    const sections = await assemble(access, { title: 'P', sections: plan }, { isEnabled: (feature: string) => feature !== 'CMS_SECTION_PRESETS' });
    const variations = await assemble(access, { title: 'P', sections: plan }, { isEnabled: (feature: string) => feature !== 'CMS_SECTION_VARIATIONS' });

    expect([sections.status, variations.status]).toEqual([503, 503]);
    expect((await answer(variations)).message).toContain('CMS_SECTION_VARIATIONS');
    expect(await pages(access)).toEqual([]);
  });

  it('takes the preview limit for a preview and the create limit for everything else, malformed bodies included', async () => {
    const { access } = await seeded();
    const asked: string[] = [];
    const host = { limit: async (_: unknown, bucket: string, kind: string) => { asked.push(`${bucket} ${kind}`); return null; } };

    await assemble(access, { title: 'A', sections: plan, dryRun: true }, host);
    await assemble(access, { title: 'B', sections: plan }, host);
    await assemble(access, 'not json', host);
    await assemble(access, { title: '', sections: plan }, host);

    expect(asked).toEqual(['cms-page-assemble-preview read', 'cms-page-assemble create', 'cms-page-assemble create', 'cms-page-assemble create']);
  });

  it('answers the host\'s refusal, whichever limit it came from, before anything is resolved or built', async () => {
    const { access } = await seeded();
    const limit = async () => new Response('slow down', { status: 429 });

    const refused = [await assemble(access, { title: 'A', sections: plan }, { limit }), await assemble(access, 'not json', { limit }), await assemble(access, { title: 'A', sections: plan, dryRun: true }, { limit })];

    expect(refused.map(response => response.status)).toEqual([429, 429, 429]);
    expect(await pages(access)).toEqual([]);
  });

  it('answers 500 CMS_272 with a reference, saving no page, when the write fails after the names resolved', async () => {
    const { access } = await seeded();
    const real = access.storage.$transaction.bind(access.storage);
    access.storage.$transaction = run => real(tx => run({ ...tx, cmsViewSlot: { ...tx.cmsViewSlot, createMany: async () => { throw new Error('down'); } } }));
    const log = testLogger();

    const response = await assemble(access, { title: 'Our Story', sections: plan }, { log });
    const body = await answer(response);

    expect(response.status).toBe(500);
    expect(body.code).toBe('CMS_272');
    expect(body.ref).toMatch(/^CMS_272-/);
    expect(await pages(access)).toEqual([]);
    expect(log.errors).toHaveLength(1);
  });
});

describe('page addresses', () => {
  it('derives an address from a title, falling back to /page for one with no usable characters', () => {
    expect(slugifyRoute('  Our Story!  ')).toBe('/our-story');
    expect(slugifyRoute('!!!')).toBe('/page');
  });

  it('puts an address the owner typed in the same shape, and never lands on the homepage', () => {
    expect(normalizeExplicitRoute('Custom Page')).toBe('/custom-page');
    expect(normalizeExplicitRoute('/a//b  c/')).toBe('/a/b-c');
    expect(normalizeExplicitRoute('/Custom-Orders/')).toBe('/custom-orders');
    expect(normalizeExplicitRoute('!!!')).toBe('/page');
    expect(normalizeExplicitRoute('/')).toBe('/page');
  });
});
