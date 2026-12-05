import { afterEach, describe, expect, it } from 'vitest';
import './templates/presets';
import { describeCms } from './describe';
import { createFileStorage } from './storage/file/storage';
import { memoryFileStore } from './storage/file/store';
import { activateTheme } from './themes/activate';
import { clearTemplateRegistry } from './templates/registry';
import { neutralThemeBase, setActiveThemeState } from './themes/active';
import { neutralTheme } from './themes/neutral';
import type { CmsStorage } from './storage/types';

afterEach(() => activateTheme(neutralTheme));

describe('describeCms', () => {
  it('reports the package, the active theme with its templates, and the handlers a host can mount', async () => {
    const report = await describeCms();

    expect(report.package).toEqual({ name: '@ordinatio/cms', version: expect.stringMatching(/^\d+\.\d+\.\d+/) });
    expect(report.guide).toBe('AGENTS.md');
    expect(report.theme).toMatchObject({ id: 'neutral', name: 'Neutral' });
    expect(report.theme.sectionCount).toBeGreaterThan(50);
    expect(report.theme.templates.map(template => template.id)).toContain('default');
    expect(report.api.editing.views).toEqual(expect.arrayContaining(['list', 'create', 'get', 'update', 'setStatus', 'addSection', 'reorderSections', 'removeSection']));
    expect(Object.keys(report.api.editing)).toEqual(expect.arrayContaining(['content', 'assets', 'preview', 'pages', 'variations', 'globalSections']));
    expect(report.api.public).toEqual({ ai: ['serve'], feeds: ['serve'] });
    expect(report.features).toEqual(['CMS_ENABLED', 'CMS_SECTION_PRESETS', 'CMS_SECTION_VARIATIONS', 'CMS_CUSTOM_TEMPLATES', 'CMS_PAGE_CUSTOM_CSS']);
  });

  it('is plain data: it survives a trip through JSON unchanged', async () => {
    const report = await describeCms({ storage: createFileStorage(memoryFileStore()) });

    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });

  it('says storage was not checked when none is given, and that is not a problem', async () => {
    const report = await describeCms();

    expect(report.storage).toEqual({ checked: false, usable: false, missingOperations: [], pages: null });
    expect(report.problems).toEqual([]);
  });

  it('counts the pages of a usable storage, for the site named or across all', async () => {
    const storage = createFileStorage(memoryFileStore());
    await storage.cmsView.create({ data: { route: '/a', title: 'A', template: 'default', status: 'DRAFT', organizationId: 'site-a' } });
    await storage.cmsView.create({ data: { route: '/b', title: 'B', template: 'default', status: 'DRAFT', organizationId: 'site-b' } });

    const all = await describeCms({ storage });
    const one = await describeCms({ storage, organizationId: 'site-a' });

    expect(all.storage).toMatchObject({ checked: true, usable: true, pages: 2, missingOperations: [] });
    expect(one.storage.pages).toBe(1);
    expect(all.problems).toEqual([]);
  });

  it('keeps a storage error short, since the report is meant to be pasted', async () => {
    const storage = createFileStorage(memoryFileStore());
    storage.cmsView.count = async () => { throw new Error(`password=secret ${'x'.repeat(500)}`); };

    const report = await describeCms({ storage });

    expect(report.problems[0].length).toBeLessThan(450);
    expect(report.problems[0]).not.toContain('x'.repeat(250));
  });

  it('names a storage that is missing operations, and one that cannot be read, with what to do', async () => {
    const incomplete = await describeCms({ storage: {} as CmsStorage });
    const unreadable = createFileStorage(memoryFileStore());
    unreadable.cmsView.count = async () => { throw new Error('relation "CmsView" does not exist'); };
    const broken = await describeCms({ storage: unreadable });

    expect(incomplete.storage.usable).toBe(false);
    expect(incomplete.storage.missingOperations.length).toBeGreaterThan(0);
    expect(incomplete.problems[0]).toContain('createFileStorage() or createPostgresStorage()');
    expect(broken.storage).toMatchObject({ checked: true, usable: false, pages: null });
    expect(broken.problems[0]).toContain('relation "CmsView" does not exist');
    expect(broken.problems[0]).toContain('npx ordinatio-cms setup-sql');
  });

  it('warns when the active theme has no page templates, naming the theme and the two ways out', async () => {
    clearTemplateRegistry();
    setActiveThemeState(neutralThemeBase);

    const report = await describeCms();

    expect(report.theme.id).toBe('neutral');
    expect(report.problems.join('\n')).toMatch(/neutral\) has no page templates/);
    expect(report.problems.join('\n')).toContain('activateTheme()');
  });
});

describe('describeCms — section transitions', () => {
  it('names the two fields, every word each accepts, the calm sections, the bars, and the code a bad word is refused with', async () => {
    const report = await describeCms();

    expect(report.sectionTransitions.in).toEqual({ field: 'transitionIn', values: ['over', 'tilt-right', 'tilt-left', 'pull', 'wave', 'zigzag', 'porthole', 'curtains'] });
    expect(report.sectionTransitions.out).toEqual({ field: 'transitionOut', values: ['stay', 'sink', 'sink-tilt-right', 'sink-tilt-left', 'up', 'up-tilt-right', 'up-tilt-left', 'up-melt', 'up-teeth', 'up-peel'] });
    expect(report.sectionTransitions.calm).toEqual({ in: ['over'], out: ['stay', 'up'], sections: expect.arrayContaining(['faq-accordion', 'faq-feature']) });
    expect(report.sectionTransitions.calm.sections).toHaveLength(2);
    expect(report.sectionTransitions.never.sort()).toEqual(['footer', 'navigation']);
    expect(report.sectionTransitions.themeDefault).toEqual({ in: null, out: null });
    expect(report.sectionTransitions.refusedWith).toBe('CMS_279');
  });
});
