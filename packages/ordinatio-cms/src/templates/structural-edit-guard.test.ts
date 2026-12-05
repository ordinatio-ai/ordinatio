import { ModuleError } from '@ordinatio/errors';
import { describe, expect, it } from 'vitest';
import { createFileStorage } from '../storage/file/storage';
import { memoryFileStore } from '../storage/file/store';
import { registerTemplate } from './registry';
import { assertStructuralMatchIfCurrentlyConforms } from './structural-edit-guard';
import type { TemplateDefinition } from './types';

const template = (id: string): TemplateDefinition => ({
  id, name: id, description: 'x', category: 'landing', collection: 'c',
  defaultSections: [
    { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
    { slotName: 'faq', component: 'faq-feature', expectedDataSource: 'static', required: true },
    { slotName: 'extra', component: 'text-blocks', expectedDataSource: 'static', required: false },
  ],
  defaultTheme: {
    colors: { primary: '#000', secondary: '#000', accent: '#000', background: '#fff', surface: '#fff', text: '#000', textMuted: '#555' },
    typography: { headingFont: 's', bodyFont: 's', baseSize: '16px', scale: 1.25 },
    spacing: { sectionPadding: '4rem', containerMax: '1200px', borderRadius: '8px' },
    effects: { frosted: false, parallax: false, scrollReveal: false },
  },
  gallery: { thumbnailSvg: '', tagline: '', tags: [], includedSections: [], suggestedColorSchemes: [] },
  documentWrapper: content => content,
});
registerTemplate(template('edit-guard-test'));

const storage = () => createFileStorage(memoryFileStore());
const check = (template: string, current: string[], proposed: string[], store = storage()) =>
  assertStructuralMatchIfCurrentlyConforms(store, 'site-a', { route: '/p', template }, current, proposed);

const GOOD = ['hero-feature', 'text-blocks', 'faq-feature'];

describe('assertStructuralMatchIfCurrentlyConforms', () => {
  it('refuses an edit that breaks a conforming page, with the structural code and what broke', async () => {
    const attempt = check('edit-guard-test', GOOD, ['hero-feature', 'text-blocks']);

    await expect(attempt).rejects.toBeInstanceOf(ModuleError);
    await expect(attempt).rejects.toMatchObject({ code: 'CMS_346' });
  });

  it('allows an edit that keeps the required sections in order', async () => {
    await expect(check('edit-guard-test', GOOD, ['hero-feature', 'faq-feature'])).resolves.toBeUndefined();
    await expect(check('edit-guard-test', GOOD, ['text-blocks', 'hero-feature', 'faq-feature', 'text-blocks'])).resolves.toBeUndefined();
  });

  it('leaves a page that did not conform before the edit alone', async () => {
    await expect(check('edit-guard-test', ['faq-feature', 'hero-feature'], ['faq-feature'])).resolves.toBeUndefined();
  });

  it('checks nothing for a template that does not exist', async () => {
    await expect(check('gone', GOOD, [])).resolves.toBeUndefined();
  });

  it('finds a saved template of the site, and only of that site', async () => {
    const store = storage();
    const row = (organizationId: string) => store.cmsCustomTemplate.create({
      data: {
        id: 'saved', organizationId, name: 'Saved', description: null, category: 'landing', collection: 'c',
        defaultSections: [{ slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true }],
        defaultTheme: template('x').defaultTheme, sourceRoute: '/src',
      },
    });
    await row('site-a');

    await expect(check('saved', ['hero-feature'], [], store)).rejects.toMatchObject({ code: 'CMS_346' });
    await expect(assertStructuralMatchIfCurrentlyConforms(store, 'site-b', { route: '/p', template: 'saved' }, ['hero-feature'], [])).resolves.toBeUndefined();
  });

  it('counts a sitewide section toward the page, so a page that dropped its own copy stays protected', async () => {
    const store = storage();
    const withNav = template('edit-guard-nav');
    withNav.defaultSections = [
      { slotName: 'navigation', component: 'navigation', expectedDataSource: 'static', required: true },
      { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
    ];
    registerTemplate(withNav);
    await store.cmsGlobalSection.upsert({ where: { key_organizationId: { key: 'navigation', organizationId: 'site-a' } }, create: { organizationId: 'site-a', key: 'navigation', component: 'navigation', props: {} }, update: {} });

    // The page holds only a hero; the navigation comes from the sitewide row.
    await expect(check('edit-guard-nav', ['hero-feature'], [], store)).rejects.toMatchObject({ code: 'CMS_346' });
  });
});
