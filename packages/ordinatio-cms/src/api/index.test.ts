import { describe, expect, it } from 'vitest';
import { createCmsApi as fromPackageRoot } from '../index';
import { createCmsApi } from './index';
import { get, testAccess, testHost } from './test-host';

describe('createCmsApi', () => {
  it.each([
    ['no host', undefined],
    ['a host with no authorize', {}],
    ['an authorize that is not a function', { authorize: true }],
  ])('refuses to be created with %s', (_label, host) => {
    let thrown: { code?: string; message?: string } = {};
    try {
      createCmsApi(host as never);
    } catch (error) {
      thrown = error as { code?: string };
    }

    expect(thrown.code).toBe('CMS_370');
    expect(thrown.message).toContain('authorize');
    expect(() => createCmsApi(host as never)).toThrow();
  });

  it('serves each handler through the host it was created with', async () => {
    const refusals: string[] = [];
    const cms = createCmsApi({
      authorize: async request => {
        refusals.push(new URL(request.url).pathname);
        return new Response(null, { status: 401 });
      },
    });

    const handlers = {
      '/assets': cms.assets.list,
      '/assets/upload': cms.assets.upload,
      '/content': cms.content.list,
      '/content/create': cms.content.create,
      '/content/get': cms.content.get,
      '/content/update': cms.content.update,
      '/content/act': cms.content.act,
      '/custom-templates': cms.customTemplates.list,
      '/custom-templates/capture': cms.customTemplates.capture,
      '/global-sections': cms.globalSections.get,
      '/global-sections/update': cms.globalSections.update,
      '/health': cms.health.summary,
      '/knowledge': cms.knowledge.list,
      '/knowledge/get': cms.knowledge.get,
      '/knowledge/update': cms.knowledge.update,
      '/pages/assemble': cms.pages.assemble,
      '/page-templates': cms.pageTemplates.list,
      '/page-templates/save': cms.pageTemplates.save,
      '/page-templates/remove': cms.pageTemplates.remove,
      '/preview/page': cms.preview.page,
      '/preview/section': cms.preview.section,
      '/reviews': cms.reviews.list,
      '/sections': cms.sections.list,
      '/templates': cms.templates.list,
      '/variations': cms.variations.list,
      '/variations/create': cms.variations.create,
      '/variations/blast-radius': cms.variations.blastRadius,
      '/variations/update': cms.variations.update,
      '/variations/remove': cms.variations.remove,
      '/variations/history': cms.variations.history,
      '/variations/revert': cms.variations.revert,
      '/views': cms.views.list,
      '/views/create': cms.views.create,
      '/views/get': cms.views.get,
      '/views/update': cms.views.update,
      '/views/set-status': cms.views.setStatus,
      '/views/add-section': cms.views.addSection,
      '/views/reorder-sections': cms.views.reorderSections,
      '/views/remove-section': cms.views.removeSection,
    };
    const responses: Response[] = [];
    for (const [path, handler] of Object.entries(handlers)) responses.push(await handler(get(path)));
    const everyHandler = Object.values(cms).flatMap(group => Object.values(group));

    expect(responses.map(response => response.status)).toEqual(Object.keys(handlers).map(() => 401));
    expect(refusals).toEqual(Object.keys(handlers));
    expect(new Set(everyHandler)).toEqual(new Set(Object.values(handlers)));
    expect(everyHandler).toHaveLength(Object.keys(handlers).length);
    expect(fromPackageRoot).toBe(createCmsApi);
  });

  it('answers real requests for a host that grants access', async () => {
    const cms = createCmsApi(testHost());

    const sections = await cms.sections.list(get());
    const templates = await cms.templates.list(get());

    expect(sections.status).toBe(200);
    expect(templates.status).toBe(200);
    expect(await (await cms.health.summary(get())).json()).toMatchObject({ score: 100, published: 0 });
    expect(await (await cms.knowledge.list(get())).json()).toEqual({ items: [], total: 0 });
    expect(((await templates.json()) as { templates: unknown[] }).templates.length).toBeGreaterThan(0);
  });
  it('puts each handler behind the switch for its own part of the CMS, and a limit only where it is declared', async () => {
    const asked: Record<string, string[]> = {};
    const limited: Record<string, string> = {};
    let current = '';
    const cms = createCmsApi(testHost(testAccess(), {
      isEnabled: feature => {
        asked[current].push(feature);
        return false;
      },
      limit: async (_access, bucket, kind) => {
        limited[current] = `${bucket} ${kind}`;
        return null;
      },
    }));
    const on = createCmsApi(testHost(testAccess(), { isEnabled: () => true, limit: async (_access, bucket, kind) => { limited[current] = `${bucket} ${kind}`; return new Response(null, { status: 429 }); } }));

    for (const [group, handlers] of Object.entries(cms)) {
      for (const name of Object.keys(handlers)) {
        current = `${group}.${name}`;
        asked[current] = [];
        await (handlers as Record<string, (request: Request) => Promise<Response>>)[name](get());
        await (on[group as keyof typeof on] as Record<string, (request: Request) => Promise<Response>>)[name](get());
      }
    }

    expect(asked).toEqual({
      'assets.list': ['CMS_ENABLED'],
      'assets.upload': ['CMS_ENABLED'],
      'content.list': ['CMS_ENABLED'],
      'content.create': ['CMS_ENABLED'],
      'content.get': ['CMS_ENABLED'],
      'content.update': ['CMS_ENABLED'],
      'content.act': ['CMS_ENABLED'],
      'customTemplates.list': ['CMS_ENABLED'],
      'customTemplates.capture': ['CMS_ENABLED'],
      'globalSections.get': ['CMS_ENABLED'],
      'globalSections.update': ['CMS_ENABLED'],
      'health.summary': ['CMS_ENABLED'],
      'knowledge.list': ['CMS_ENABLED'],
      'knowledge.get': ['CMS_ENABLED'],
      'knowledge.update': ['CMS_ENABLED'],
      'pages.assemble': ['CMS_SECTION_PRESETS'],
      'pageTemplates.list': ['CMS_ENABLED'],
      'pageTemplates.save': ['CMS_ENABLED'],
      'pageTemplates.remove': ['CMS_ENABLED'],
      'preview.page': ['CMS_ENABLED'],
      'preview.section': ['CMS_SECTION_PRESETS'],
      'reviews.list': ['CMS_ENABLED'],
      'sections.list': ['CMS_SECTION_PRESETS'],
      'templates.list': ['CMS_ENABLED'],
      'variations.list': ['CMS_SECTION_PRESETS'],
      'variations.create': ['CMS_SECTION_PRESETS'],
      'variations.blastRadius': ['CMS_SECTION_PRESETS'],
      'variations.update': ['CMS_SECTION_PRESETS'],
      'variations.remove': ['CMS_SECTION_PRESETS'],
      'variations.history': ['CMS_SECTION_PRESETS'],
      'variations.revert': ['CMS_SECTION_PRESETS'],
      'views.list': ['CMS_ENABLED'],
      'views.create': ['CMS_ENABLED'],
      'views.get': ['CMS_ENABLED'],
      'views.update': ['CMS_ENABLED'],
      'views.setStatus': ['CMS_ENABLED'],
      'views.addSection': ['CMS_ENABLED'],
      'views.reorderSections': ['CMS_ENABLED'],
      'views.removeSection': ['CMS_ENABLED'],
    });
    expect(limited).toEqual({
      'assets.upload': 'cms-asset-upload upload',
      'content.create': 'cms-content-create create',
      'content.update': 'cms-content-update update',
      'content.act': 'cms-content-action update',
      'customTemplates.list': 'cms-custom-template-list read',
      'customTemplates.capture': 'cms-custom-template-capture create',
      'globalSections.update': 'cms-global-section-update update',
      'knowledge.update': 'cms-knowledge-update update',
      'pageTemplates.save': 'cms-page-template-create create',
      'pages.assemble': 'cms-page-assemble create',
      'preview.page': 'cms-preview-get read',
      'variations.create': 'cms-preset-create create',
      'variations.blastRadius': 'cms-variation-blast-radius read',
      'variations.update': 'cms-variation-edit update',
      'variations.remove': 'cms-variation-delete delete',
      'variations.history': 'cms-variation-history read',
      'variations.revert': 'cms-variation-revert update',
      'views.create': 'cms-view-create create',
      'views.get': 'cms-view-get read',
      'views.update': 'cms-view-slot-update update',
      'views.setStatus': 'cms-view-action update',
      'views.addSection': 'cms-view-slot-add create',
      'views.reorderSections': 'cms-view-slot-reorder update',
      'views.removeSection': 'cms-view-slot-delete delete',
    });
    expect(Object.keys(asked)).toHaveLength(Object.values(cms).flatMap(group => Object.keys(group)).length);
  });
});
