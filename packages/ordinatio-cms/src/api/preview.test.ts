import { describe, expect, it } from 'vitest';
import { getActiveTheme } from '../themes/active';
import { registerTemplate } from '../templates/registry';
import type { TemplateDefinition } from '../templates/types';
import type { CmsAccess } from './host';
import { previewPage, previewSection } from './preview';
import { page } from './slot-test-support';
import { testAccess, testHost, testLogger } from './test-host';
import { activateTheme } from '../themes/activate';
import { exampleBrandTheme } from '../themes/example-brand-theme';

activateTheme(exampleBrandTheme);

const viewPage = (access: CmsAccess, id: string, query = '', extra: Record<string, unknown> = {}) =>
  previewPage(testHost(access, extra))(new Request(`https://example.test/api/cms/preview/${id}${query}`), { id });
const viewSection = (access: CmsAccess, query: string, extra: Record<string, unknown> = {}) =>
  previewSection(testHost(access, extra))(new Request(`https://example.test/api/cms/preview/section${query}`));

registerTemplate({
  id: 'preview-test-bad<t>wrapper', name: 'Bad', description: 'x', category: 'landing', collection: 'c',
  defaultSections: [],
  defaultTheme: {
    colors: { primary: '#000', secondary: '#000', accent: '#000', background: '#fff', surface: '#fff', text: '#000', textMuted: '#555' },
    typography: { headingFont: 's', bodyFont: 's', baseSize: '16px', scale: 1.25 },
    spacing: { sectionPadding: '4rem', containerMax: '1200px', borderRadius: '8px' },
    effects: { frosted: false, parallax: false, scrollReveal: false },
  },
  gallery: { thumbnailSvg: '', tagline: '', tags: [], includedSections: [], suggestedColorSchemes: [] },
  documentWrapper: () => { throw new Error('wrapper broke'); },
} as TemplateDefinition);

describe('previewPage', () => {
  it('renders a draft of this site as a document for the editor\'s frame, never cached', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['hero', 'hero-feature']], { template: 'default', title: 'Draft About' });

    const response = await viewPage(access, view.id);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-CMS-Template')).toBe('default');
    expect(response.headers.get('X-CMS-Template-Fallback')).toBe('false');
    expect(response.headers.get('X-CMS-Sections')).toBe('1');
    expect(html).toContain('Draft About');
  });

  it('sends the page with a policy that stops it calling out, submitting forms or being framed by another site', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['hero', 'hero-feature']], { template: 'default', title: 'Draft About' });

    const response = await viewPage(access, view.id);
    const policy = response.headers.get('Content-Security-Policy') ?? '';

    expect(policy).toContain("connect-src 'none'");
    expect(policy).toContain("form-action 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'self'");
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('adds the editor\'s overlay only for editMode=1, not for any other value', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']], { template: 'default' });

    const plain = await (await viewPage(access, view.id)).text();
    const other = await (await viewPage(access, view.id, '?editMode=true')).text();
    const editing = await (await viewPage(access, view.id, '?editMode=1')).text();

    expect(editing).toContain('data-cms-slot');
    expect(editing.length).toBeGreaterThan(plain.length);
    expect(other).toBe(plain);
  });

  it('flags a template that is not registered, and still renders', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']], { template: 'no-such-template' });

    const response = await viewPage(access, view.id);

    expect(response.status).toBe(200);
    expect(response.headers.get('X-CMS-Template-Fallback')).toBe('true');
  });

  it('answers a 404 page with a reference, never rendering another site\'s page, an unknown one, or none', async () => {
    const access = testAccess('site-a');
    const theirs = await page(access, [['hero', 'hero-feature']], { route: '/theirs', organizationId: 'site-b', title: 'Their secret draft' });
    await page(access, [['hero', 'hero-feature']], { route: '/mine' });

    const responses = [await viewPage(access, theirs.id), await viewPage(access, 'nope'), await previewPage(testHost(access))(new Request('https://example.test/api/cms/preview'))];

    for (const response of responses) {
      const html = await response.text();
      expect(response.status).toBe(404);
      expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
      expect(html).toMatch(/Error ref: CMS_VIEW_NOT_FOUND-/);
      expect(html).not.toContain('Their secret draft');
    }
  });

  it('themes the page with the host\'s brand, and previews unthemed with a warning when the lookup fails', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']], { template: 'default' });
    const seen: unknown[] = [];
    const log = testLogger();

    const themed = await viewPage(access, view.id, '', { preview: { brandVisual: async (given: unknown) => { seen.push(given); return { primaryColor: '#ff0066' }; } } });
    const failed = await viewPage(access, view.id, '', { log, preview: { brandVisual: async () => { throw new Error('brand down'); } } });

    expect((await themed.text()).toLowerCase()).toContain('#ff0066');
    expect(seen).toEqual([access]);
    expect(failed.status).toBe(200);
    expect(log.notes.map(entry => entry.level)).toContain('warn');
  });

  it('answers an error page, with the reference, when the page cannot be built, and escapes the error\'s own text', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']], { template: 'default' });
    access.storage.cmsGlobalSection.findMany = async () => { throw new Error('<script>boom</script>'); };
    const log = testLogger();

    const response = await viewPage(access, view.id, '', { log });
    const html = await response.text();

    expect(response.status).toBe(500);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Preview Error');
    expect(html).toMatch(/Error ref: CMS_\d+-/);
    expect(log.errors).toHaveLength(1);
  });

  it('answers a render-error page with the reference the renderer minted, escaping the page\'s own text', async () => {
    const access = testAccess();
    const view = await page(access, [['<u>x</u>', '<b>comp</b>']], { template: 'preview-test-bad<t>wrapper', title: '<i>Title</i>', route: '/<r>' });
    const log = testLogger();

    const response = await viewPage(access, view.id, '', { log });
    const html = await response.text();

    expect(response.status).toBe(500);
    expect(html).toContain('Preview Render Error');
    expect(html).toMatch(/Error ref: CMS_306-/);
    expect(html).toContain('&lt;i&gt;Title&lt;/i&gt;');
    expect(html).toContain('Slots: &lt;b&gt;comp&lt;/b&gt;');
    expect(html).toContain('(/&lt;r&gt;)');
    expect(html).toContain('Template: preview-test-bad&lt;t&gt;wrapper');
    expect(html).not.toMatch(/<(i|b|u|r|t)>/);
    expect(log.errors).toHaveLength(1);
  });

  it('escapes the text of an unexpected failure before showing it, and keeps the failure\'s own reference', async () => {
    const access = testAccess();
    access.storage.cmsView.findFirst = async () => { throw Object.assign(new Error('<script>alert(1)</script>'), { code: 'CMS_999', ref: 'CMS_999-<ref>' }); };
    const log = testLogger();

    const response = await viewPage(access, 'x', '', { log });
    const html = await response.text();

    expect(response.status).toBe(500);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Error ref: CMS_999-&lt;ref&gt;');
    expect(html).not.toContain('<script>');
    expect(log.notes.length + log.errors.length).toBeGreaterThan(0);
  });

  it('is limited as a read, and the host\'s refusal stops it before the page is read', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']]);
    let asked = '';

    const response = await viewPage(access, view.id, '', { limit: async (_: unknown, bucket: string, kind: string) => { asked = `${bucket} ${kind}`; return new Response('slow down', { status: 429 }); } });

    expect(response.status).toBe(429);
    expect(asked).toBe('cms-preview-get read');
  });
});

describe('previewSection', () => {
  it('renders the section from the theme\'s starter content when no look or section is named', async () => {
    const access = testAccess();

    const response = await viewSection(access, '?type=text-cta');
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain(String(getActiveTheme().sectionDefaults['text-cta'].ctaText));
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src * data:; connect-src 'none'");
    expect(response.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('renders from a variation of this site and answers 404 for one that is missing, another site\'s, or another section\'s', async () => {
    const access = testAccess('site-a');
    const preset = (sectionType: string, organizationId: string, heading: string) =>
      access.storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType, organizationId, name: `${sectionType}-${organizationId}`, props: { heading }, sortOrder: 0 } });
    const mine = await preset('text-cta', 'site-a', 'My look heading');
    const theirs = await preset('text-cta', 'site-b', 'Their look heading');
    const wrong = await preset('hero-feature', 'site-a', 'Hero heading');

    const ok = await (await viewSection(access, `?type=text-cta&presetId=${mine.id}`)).text();
    const refusals = await Promise.all(['nope', theirs.id, wrong.id].map(async id => {
      const response = await viewSection(access, `?type=text-cta&presetId=${id}`);
      return [response.status, (await response.json()).code];
    }));

    expect(ok).toContain('My look heading');
    expect(refusals).toEqual(Array(3).fill([404, 'CMS_230']));
  });

  it('renders from a live section of this site and answers 404 for another site\'s or one of another type', async () => {
    const access = testAccess('site-a');
    const mine = await page(access, [['cta', 'text-cta']]);
    const theirs = await page(access, [['cta', 'text-cta']], { route: '/theirs', organizationId: 'site-b' });
    await access.storage.cmsViewSlot.updateMany({ where: { id: mine.slots[0].id, view: { organizationId: 'site-a' } }, data: { props: { heading: 'Live words' } } });

    const ok = await (await viewSection(access, `?type=text-cta&slotId=${mine.slots[0].id}`)).text();
    const foreign = await viewSection(access, `?type=text-cta&slotId=${theirs.slots[0].id}`);
    const wrongType = await viewSection(access, `?type=hero-feature&slotId=${mine.slots[0].id}`);

    expect(ok).toContain('Live words');
    expect([foreign.status, wrongType.status]).toEqual([404, 404]);
    expect((await foreign.json()).code).toBe('CMS_236');
  });

  it('answers 400 for a missing or unknown type, and adds the auto-scroll script only for autoplay=1', async () => {
    const access = testAccess();

    const none = await viewSection(access, '');
    const unknown = await viewSection(access, '?type=nope');
    const still = await (await viewSection(access, '?type=text-cta')).text();
    const moving = await (await viewSection(access, '?type=text-cta&autoplay=1')).text();

    expect([none.status, unknown.status]).toEqual([400, 400]);
    expect((await unknown.json()).code).toBe('CMS_234');
    expect(still).not.toContain('requestAnimationFrame');
    expect(moving).toContain('prefers-reduced-motion');
  });

  it('shows an asset from the host\'s address for it, or from /api/cms/assets/ when the host names none', async () => {
    const access = testAccess();
    const query = `?type=about-story&presetId=`;
    const preset = await access.storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType: 'about-story', organizationId: 'site-a', name: 'p', props: { heading: 'H', image1AssetId: 'asset-1' }, sortOrder: 0 } });

    const byDefault = await (await viewSection(access, `${query}${preset.id}`)).text();
    const byHost = await (await viewSection(access, `${query}${preset.id}`, { preview: { assetUrl: (id: string) => `https://cdn.example/${id}` } })).text();

    expect(byDefault).toContain('/api/cms/assets/asset-1');
    expect(byHost).toContain('https://cdn.example/asset-1');
  });

  it('answers 503 while sections are switched off, and 500 CMS_235 with a reference when storage fails', async () => {
    const access = testAccess();
    const off = await viewSection(access, '?type=text-cta', { isEnabled: (feature: string) => feature !== 'CMS_SECTION_PRESETS' });
    access.storage.cmsSectionPreset.findFirst = async () => { throw new Error('down'); };
    const failed = await viewSection(access, '?type=text-cta&presetId=x');

    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect((await failed.json()).code).toBe('CMS_235');
  });
});
