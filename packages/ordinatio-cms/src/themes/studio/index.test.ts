import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../index';
import type { PageData } from '../../ssg/builder';
import { getSection, listSections } from '../../templates/sections/types';
import { renderPage } from '../../templates/renderer';
import { getTemplate, listTemplates } from '../../templates/registry';
import { exampleBrandTheme } from '../example-brand-theme';
import { activateTheme } from '../activate';
import { getActiveTheme } from '../active';
import { SECTION_DEFAULTS_STUDIO } from './section-defaults';
import { STUDIO_BRAND, themeStudio } from './index';

const GOLDEN_PATH = join(dirname(fileURLToPath(import.meta.url)), '__golden__', 'render-golden.json');

afterEach(() => activateTheme(exampleBrandTheme));

// Sections stamp random ids, the footer prints the year and dates print in the
// machine's zone; pinning all three keeps the hashes about the code and nothing else.
function pinned<T>(run: () => T): T {
  const zone = process.env.TZ;
  process.env.TZ = 'UTC';
  let state = 1;
  const spy = vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
  try {
    return run();
  } finally {
    vi.useRealTimers();
    spy.mockRestore();
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
}

function pageOf(templateId: string): PageData {
  const template = getTemplate(templateId)!;
  return {
    route: `/__studio__/${templateId}`,
    title: 'Studio render',
    description: null,
    template: templateId,
    metadata: null,
    slots: template.defaultSections.map((s, index) => ({
      name: s.slotName,
      component: s.component,
      data: { ...(SECTION_DEFAULTS_STUDIO[s.component] ?? {}) },
      props: null,
      sortOrder: index,
    })),
    publishedAt: null,
    builtAt: new Date(0).toISOString(),
    customCss: null,
  };
}

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

function renderEveryTemplate(): Record<string, string> {
  activateTheme(themeStudio);
  return Object.fromEntries(
    themeStudio.templates.map(t => [t.id, sha(pinned(() => renderPage(pageOf(t.id)).html))]).sort(([a], [b]) => String(a).localeCompare(String(b))),
  );
}

describe('the studio theme', () => {
  it('activates on the same engine as the first theme and offers only its own page types', () => {
    activateTheme(themeStudio);

    expect(getActiveTheme().id).toBe('studio');
    expect(listTemplates().map(t => t.id)).toEqual(['default', 'about', 'journal', 'contact']);
    expect(getTemplate('home')).toBeNull();
  });

  it('renders every one of its templates, with its own sections and starter words, through the engine', () => {
    activateTheme(themeStudio);

    for (const template of themeStudio.templates) {
      const { html } = renderPage(pageOf(template.id));

      expect(html, template.id).toMatch(/^<!DOCTYPE html>/i);
      expect(html, template.id).toContain('Northfield Studio');
      for (const section of template.defaultSections) {
        expect(getSection(section.component), `${template.id}.${section.slotName}`).toBeDefined();
      }
    }
    expect(renderPage(pageOf('default')).html).toContain(STUDIO_BRAND);
  });

  it('names no external host and carries none of the first theme brand, name or host', () => {
    const text = JSON.stringify({ ...themeStudio, templates: themeStudio.templates.map(t => ({ ...t, documentWrapper: undefined })) });

    expect(themeStudio.integrations).toEqual({});
    expect(text).not.toContain(exampleBrandTheme.palette.brand);
    expect(text).not.toContain(exampleBrandTheme.name);
    expect(text).not.toContain(exampleBrandTheme.integrations.bookingWidgetBaseUrl);
  });

  it('gives each starter section the props it requires, and names only registered sections', () => {
    const registered = new Set(listSections().map(s => s.id));
    for (const id of Object.keys(SECTION_DEFAULTS_STUDIO)) expect(registered.has(id), id).toBe(true);
    for (const template of themeStudio.templates) {
      for (const { component } of template.defaultSections) {
        const required = listSections().find(s => s.id === component)!.requiredProps;
        for (const prop of required) expect(SECTION_DEFAULTS_STUDIO[component], `${component}.${prop}`).toHaveProperty(prop);
      }
    }
  });

  it('every template renders byte-identical HTML to the committed lock', () => {
    const actual = renderEveryTemplate();
    if (process.env.UPDATE_RENDER_GOLDEN === '1') {
      mkdirSync(dirname(GOLDEN_PATH), { recursive: true });
      writeFileSync(GOLDEN_PATH, `${JSON.stringify(actual, null, 2)}\n`);
    }

    expect(existsSync(GOLDEN_PATH), `missing ${GOLDEN_PATH}`).toBe(true);
    expect(actual).toEqual(JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')));
  });
});
