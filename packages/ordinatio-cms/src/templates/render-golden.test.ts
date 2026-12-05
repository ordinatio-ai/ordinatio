// A byte-level lock on what a page's HTML is assembled from: the base
// stylesheet, every section's stylesheet, every template rendered through
// its own default sections (with no content), the theme used for
// single-section previews, and the footer's booking block. A refactor of how themes are wired must leave
// every hash here unchanged, because a single changed byte is a changed live
// page. Regenerate only when a change to rendered output is intended:
//   UPDATE_RENDER_GOLDEN=1 pnpm vitest run src/templates/render-golden.test.ts

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi } from 'vitest';
import '../index';
import { buildBaseCSS } from './critical-css';
import { listTemplates } from './registry';
import { renderPage } from './renderer';
import { resolveTheme } from './theme';
import { collectCSS, listSections } from './sections/types';
import { buildFeatureCSS } from './sections/feature-sections';
import { getActiveTheme } from '../themes/active';
import { activateTheme } from '../themes/activate';
import { exampleBrandTheme } from '../themes/example-brand-theme';
import { neutralTheme } from '../themes/neutral';
import type { PageData } from '../ssg/builder';

interface Golden {
  baseCss: string;
  baseThemeResolved: string;
  footerWithBookingWidget: string;
  featureCss: string;
  sectionCss: Record<string, string>;
  templateDefinition: Record<string, string>;
  templateRender: Record<string, string>;
}

const GOLDEN_PATH = join(dirname(fileURLToPath(import.meta.url)), '__golden__', 'render-golden.json');

function sha(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function sortedRecord(entries: Array<[string, string]>): Record<string, string> {
  return Object.fromEntries([...entries].sort(([a], [b]) => a.localeCompare(b)));
}

// Two things make real renders differ run to run: several sections stamp a
// Math.random() id into their markup, and the footer prints the current
// year. The lock pins both while it hashes, so it only moves when code does.
function withFixedRandomAndClock<T>(run: () => T): T {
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
  }
}

// The footer only loads the booking widget from the active theme's host, so
// that one render runs under a theme that has one.
function withBookingHost<T>(run: () => T): T {
  activateTheme(exampleBrandTheme);
  try {
    return run();
  } finally {
    activateTheme(neutralTheme);
  }
}

function computeGolden(): Golden {
  const templates = listTemplates();
  return {
    baseCss: sha(buildBaseCSS(getActiveTheme().palette)),
    baseThemeResolved: sha(JSON.stringify(resolveTheme(getActiveTheme().baseTheme))),
    footerWithBookingWidget: sha(
      withFixedRandomAndClock(() => withBookingHost(() => renderPage({
        route: '/__golden__/footer-booking',
        title: 'Golden render',
        description: null,
        template: 'default',
        metadata: null,
        slots: [
          {
            name: 'footer',
            component: 'footer',
            data: { siteName: 'Golden', bookingTitle: 'Book a visit', bookingTypeSlug: 'first-visit' },
            props: null,
            sortOrder: 0,
          },
        ],
        publishedAt: null,
        builtAt: new Date(0).toISOString(),
        customCss: null,
      }).html)),
    ),
    featureCss: sha(buildFeatureCSS(getActiveTheme().palette)),
    sectionCss: sortedRecord(listSections().map(meta => [meta.id, sha(collectCSS([meta.id]))])),
    templateDefinition: sortedRecord(
      templates.map(t => [t.id, sha(JSON.stringify({ ...t, documentWrapper: undefined }))]),
    ),
    templateRender: sortedRecord(
      templates.map(t => {
        const pageData: PageData = {
          route: `/__golden__/${t.id}`,
          title: 'Golden render',
          description: null,
          template: t.id,
          metadata: null,
          slots: t.defaultSections.map((s, index) => ({
            name: s.slotName,
            component: s.component,
            data: null,
            props: null,
            sortOrder: index,
          })),
          publishedAt: null,
          builtAt: new Date(0).toISOString(),
          customCss: null,
        };
        return [t.id, sha(withFixedRandomAndClock(() => renderPage(pageData).html))];
      }),
    ),
  };
}

describe('render golden — rendered bytes are locked', () => {
  const actual = computeGolden();

  if (process.env.UPDATE_RENDER_GOLDEN === '1') {
    mkdirSync(dirname(GOLDEN_PATH), { recursive: true });
    writeFileSync(GOLDEN_PATH, `${JSON.stringify(actual, null, 2)}\n`);
  }

  it('has a committed golden file', () => {
    expect(existsSync(GOLDEN_PATH), `missing ${GOLDEN_PATH}`).toBe(true);
  });

  const expected = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as Golden;

  it('covers a real catalog, not an empty registry', () => {
    expect(Object.keys(actual.sectionCss).length).toBeGreaterThanOrEqual(60);
    expect(Object.keys(actual.templateRender).length).toBeGreaterThanOrEqual(3);
  });

  it('base stylesheet is byte-identical', () => {
    expect(actual.baseCss).toBe(expected.baseCss);
  });

  it('the theme single-section previews render with is unchanged, value for value', () => {
    expect(actual.baseThemeResolved).toBe(expected.baseThemeResolved);
  });

  it('a footer with the booking widget renders byte-identical HTML', () => {
    expect(actual.footerWithBookingWidget).toBe(expected.footerWithBookingWidget);
  });

  it('exported feature stylesheet is byte-identical', () => {
    expect(actual.featureCss).toBe(expected.featureCss);
  });

  it('every section stylesheet is byte-identical, and none appeared or vanished', () => {
    expect(actual.sectionCss).toEqual(expected.sectionCss);
  });

  it('every template definition (sections, theme values, gallery) is unchanged', () => {
    expect(actual.templateDefinition).toEqual(expected.templateDefinition);
  });

  it('every template renders byte-identical HTML through its own default sections', () => {
    expect(actual.templateRender).toEqual(expected.templateRender);
  });
});
