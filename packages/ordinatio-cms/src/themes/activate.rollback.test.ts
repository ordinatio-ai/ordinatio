// activateTheme() must undo a switch that the template registry refuses
// part-way through, including for a refusal reason activate.ts does not
// know about. The registry is wrapped so one template id can be made to fail.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refuse = vi.hoisted(() => ({ id: null as string | null }));

vi.mock('../templates/registry', async importOriginal => {
  const actual = await importOriginal<typeof import('../templates/registry')>();
  return {
    ...actual,
    registerTemplate: (template: Parameters<typeof actual.registerTemplate>[0]) => {
      if (template.id === refuse.id) {
        // Once only: the rollback re-registers the outgoing theme's template
        // of the same id, which the real registry would accept.
        refuse.id = null;
        throw new Error(`registry refused ${template.id}`);
      }
      actual.registerTemplate(template);
    },
  };
});

import '../index';
import { clearTemplateRegistry, getTemplate, listTemplates, registerTemplate } from '../templates/registry';
import { collectCSS } from '../templates/sections/types';
import { exampleBrandTheme } from './example-brand-theme';
import { getActiveTheme } from './active';
import { activateTheme } from './activate';
import { neutralTheme } from './neutral';

afterEach(() => {
  refuse.id = null;
  clearTemplateRegistry();
  activateTheme(neutralTheme);
});

describe('activateTheme rolls back when the registry refuses a template mid-switch', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));
  it('restores the previous theme, its templates and their order, and its stylesheets', () => {
    registerTemplate({ ...getTemplate('hub')!, id: 'host-own', name: 'Host own' });
    const before = listTemplates().map(t => t.id);
    expect(before[before.length - 1]).toBe('host-own');
    const homeBefore = getTemplate('home');
    refuse.id = 'spoke-article';

    expect(() => activateTheme(neutralTheme)).toThrow('registry refused spoke-article');

    expect(getActiveTheme().id).toBe('example-brand');
    expect(listTemplates().map(t => t.id)).toEqual(before);
    expect(getTemplate('home')).toBe(homeBefore);
    expect(getTemplate('default')!.defaultTheme.typography.headingFont).toBe('Montserrat');
    expect(collectCSS(['notes-feed'])).toContain('var(--feature-blue, #2a4d8f)');
  });

  it('a later, valid switch still works after a rolled-back one', () => {
    refuse.id = 'hub';
    expect(() => activateTheme(neutralTheme)).toThrow('registry refused hub');

    activateTheme(neutralTheme);

    expect(getActiveTheme().id).toBe('neutral');
    expect(listTemplates().map(t => t.id)).toEqual(['default', 'hub', 'spoke-article']);
  });
});
