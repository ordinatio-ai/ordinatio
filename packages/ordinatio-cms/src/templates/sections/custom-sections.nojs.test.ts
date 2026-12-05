// ===========================================
// CUSTOM SECTIONS — NO-JS GATE
// ===========================================
// Custom sections in custom-sections.ts must be pure HTML/CSS.
// This gate fails if any registered section emits a <script> tag.
// ===========================================

import { describe, it, expect, beforeAll } from 'vitest';
import type { SectionContext } from '../types';

const minimalTheme: SectionContext['theme'] = {
  colors: {
    primary: '#111',
    secondary: '#555',
    background: '#fff',
    text: '#111',
    textMuted: '#888',
    accent: '#333',
    border: '#e0e0e0',
    error: '#c00',
    success: '#0a0',
  },
  typography: {
    headingFont: 'sans-serif',
    bodyFont: 'sans-serif',
    baseSize: '16px',
    scaleRatio: 1.25,
  },
  spacing: {
    sectionPadding: 'clamp(3rem,8vw,6rem)',
    containerMax: '1200px',
    borderRadius: '4px',
  },
  effects: {
    frosted: false,
    parallax: false,
    scrollReveal: false,
  },
  cssCustomProperties: '',
  fontFaces: '',
  typeScale: '',
};

function mockCtx(id: string, data: unknown): SectionContext {
  return {
    data,
    props: {},
    theme: minimalTheme,
    slotName: `test-${id}`,
    resolveAsset: (assetId: string) => `/assets/${assetId}`,
  };
}

const minimalData: Record<string, unknown> = {
  'about-story': { body: '<p>Test body</p>', eyebrow: 'Eyebrow', image1Url: '', image2Url: '' },
  'project-showcase': { items: [{ title: 'Project A', category: 'Cat', imageAssetId: '' }, { title: 'Project B', category: 'Cat', imageAssetId: '' }] },
};

describe('custom sections — no <script> gate', () => {
  beforeAll(async () => {
    // Side-effect import: registers all sections in custom-sections.ts
    await import('./custom-sections');
  });

  it.each([
    'about-story',
    'project-showcase',
  ] as const)('%s renders no <script> tags', async (id) => {
    const { getSection } = await import('./types');
    const section = getSection(id);
    expect(section, `section "${id}" not registered`).not.toBeNull();
    const html = section!.render(mockCtx(id, minimalData[id]));
    expect(html).not.toContain('<script>');
    expect(html.length, `section "${id}" rendered empty output`).toBeGreaterThan(0);
  });
});
