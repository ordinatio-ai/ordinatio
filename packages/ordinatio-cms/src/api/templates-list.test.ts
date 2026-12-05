import { describe, expect, it } from 'vitest';
import '../index';
import { listTemplates } from '../templates/registry';
import { listSections } from '../templates/sections/types';
import { listTemplateCatalog } from './templates-list';
import { get, testAccess, testHost } from './test-host';

interface Listed { id: string; name: string; collection: string; defaultSections: unknown[] }

const savedTemplate = (organizationId: string, name: string) => ({
  organizationId,
  name,
  description: 'Captured from a page',
  category: 'landing',
  collection: 'custom',
  defaultSections: [{ slotName: 'hero', component: listSections()[0].id, expectedDataSource: 'static', required: true }],
  defaultTheme: {},
  sourceRoute: '/a-page',
});

describe('listTemplateCatalog', () => {
  it('lists the theme\'s templates and every section, and forbids caching', async () => {
    const response = await listTemplateCatalog(testHost())(get());
    const body = (await response.json()) as { templates: Listed[]; sections: Array<{ id: string }> };

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(body.templates.map(template => template.id)).toEqual(listTemplates().map(template => template.id));
    expect(body.templates.map(template => template.id)).toContain('default');
    expect(Object.keys(body.templates[0])).toEqual(['id', 'name', 'description', 'collection', 'defaultSections']);
    expect(body.sections.map(section => section.id)).toEqual(listSections().map(meta => meta.id));
  });

  it('adds the templates this site saved after the theme\'s, and never another site\'s', async () => {
    const access = testAccess('site-a');
    const mine = await access.storage.cmsCustomTemplate.create<{ id: string }>({ data: savedTemplate('site-a', 'Mine') });
    await access.storage.cmsCustomTemplate.create({ data: savedTemplate('site-b', 'Theirs') });

    const body = (await (await listTemplateCatalog(testHost(access))(get())).json()) as { templates: Listed[] };
    const names = body.templates.map(template => template.name);

    expect(body.templates).toHaveLength(listTemplates().length + 1);
    expect(body.templates.at(-1)).toMatchObject({ id: mine.id, name: 'Mine', collection: 'custom' });
    expect(names).not.toContain('Theirs');
  });

  it('is switched off by the CMS feature, and answers CMS_255 when storage fails', async () => {
    const access = testAccess();
    const broken = { ...access, storage: { ...access.storage, cmsCustomTemplate: { ...access.storage.cmsCustomTemplate, findMany: async () => Promise.reject(new Error('unreachable')) } } };

    const off = await listTemplateCatalog(testHost(access, { isEnabled: feature => feature !== 'CMS_ENABLED' }))(get());
    const failed = await listTemplateCatalog(testHost(broken))(get());

    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'Failed to load templates', code: 'CMS_255', ref: expect.stringMatching(/^CMS_255-/) });
  });
});
