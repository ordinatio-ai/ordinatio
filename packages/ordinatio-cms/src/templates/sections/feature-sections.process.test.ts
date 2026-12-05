// ===========================================
// PROCESS (the reference design) SECTION — TESTS
// ===========================================
// Covers the optional per-step call-to-action button.
// ===========================================

import { describe, it, expect, beforeAll } from 'vitest';
import type { SectionContext } from '../types';

const minimalTheme: SectionContext['theme'] = {
  colors: { primary: '#2a4d8f', secondary: '#555', accent: '#e94560', background: '#fff', surface: '#f5f5f5', text: '#1a1a2e', textMuted: '#6c757d' },
  typography: { headingFont: 'sans-serif', bodyFont: 'sans-serif', baseSize: '16px', scale: 1.25 },
  spacing: { sectionPadding: 'clamp(3rem,8vw,6rem)', containerMax: '1200px', borderRadius: '4px' },
  effects: { frosted: false, parallax: false, scrollReveal: false },
  cssCustomProperties: '', fontFaces: '', typeScale: '',
};

function ctx(data: unknown): SectionContext {
  return { data, props: {}, theme: minimalTheme, slotName: 'getting-started', resolveAsset: (id: string) => `/assets/${id}` };
}

const items = [
  { number: '01', title: 'One', description: 'First' },
  { number: '02', title: 'Two', description: 'Second' },
  { number: '03', title: 'Three', description: 'Third', ctaText: 'Book <Now>', ctaUrl: 'https://example.com/book?a=1&b=2' },
];

describe('process section — step call-to-action', () => {
  let render: (c: SectionContext) => string;
  let css = '';

  beforeAll(async () => {
    await import('./feature-sections');
    const { getSection } = await import('./types');
    const section = getSection('process');
    expect(section, 'process not registered').not.toBeNull();
    render = section!.render;
    css = section!.css;
  });

  it('renders a link only for the step that has ctaText, with text and url escaped', () => {
    const html = render(ctx({ intro: {}, items }));
    expect((html.match(/class="ocms-process__cta"/g) ?? []).length).toBe(1);
    const panel3 = html.split('class="ocms-process__panel ocms-process__panel--3"')[1].split('class="ocms-process__panel ocms-process__panel--4"')[0];
    expect(panel3).toContain('href="https://example.com/book?a=1&amp;b=2"');
    expect(panel3).toContain('Book &lt;Now&gt;');
    expect(panel3).not.toContain('Book <Now>');
  });

  it('renders no button when no step has ctaText', () => {
    const html = render(ctx({ intro: {}, items: items.map(({ ctaText, ctaUrl, ...rest }) => rest) }));
    expect(html).not.toContain('class="ocms-process__cta"');
    expect(html).not.toContain('__cta a { pointer-events: none; }');
  });

  it('makes only the step\'s own scroll window clickable and keeps hidden steps out of the tab order', () => {
    const html = render(ctx({ intro: {}, items }));
    expect(html).toMatch(/\.ocms-proc-\w+ \.ocms-process__panel \{ pointer-events: none; \}/);
    expect(html).toMatch(/__cta a \{ pointer-events: none; visibility: hidden; \}/);
    expect(html).toMatch(/__panel--3 \.ocms-process__cta a \{ animation: ocms-proc-cta-live linear;/);
    expect(html).not.toMatch(/__panel--1 \.ocms-process__cta a/);
    expect(css).toMatch(/@keyframes ocms-proc-cta-live \{ from \{ pointer-events: auto; visibility: visible; \} to \{ pointer-events: auto; visibility: visible; \} \}/);
  });

  it('opens each CTA exactly when its panel has finished fading in and before it starts fading out', () => {
    const all = items.map((it, i) => ({ ...it, ctaText: `Go ${i + 1}`, ctaUrl: '/x' }));
    const html = render(ctx({ intro: {}, items: [...all, { number: '04', title: 'Four', description: 'Fourth', ctaText: 'Go 4', ctaUrl: '/x' }] }));
    for (let n = 1; n <= 4; n++) {
      const panelRule = html.match(new RegExp(`__panel--${n} \\{ animation: ocms-proc-fade-in[^}]*animation-range: ([^}]*)\\}`))![1];
      const [fadeIn, fadeOut] = panelRule.split(', ');
      const fadeInEnd = fadeIn.match(/cover (\d+)% cover (\d+)%/)![2];
      const outStart = fadeOut ? fadeOut.match(/cover (\d+)%/)![1] : '100';
      const live = html.match(new RegExp(`__panel--${n} \\.ocms-process__cta a \\{[^}]*animation-range: ([^;]*);`))![1];
      expect(live).toBe(`cover ${fadeInEnd}% cover ${outStart}%`);
    }
  });

  it('only changes the mobile layout for sections that have a CTA', () => {
    const withCta = render(ctx({ intro: {}, items }));
    const without = render(ctx({ intro: {}, items: items.map(({ ctaText, ctaUrl, ...rest }) => rest) }));
    expect(withCta).toMatch(/@media \(max-width: 600px\) \{.*__cta a \{[^}]*pointer-events: auto !important; visibility: visible !important; animation: none !important;/);
    expect(without).not.toContain('max-width: 600px');
    expect(css).not.toMatch(/__cta a \{ pointer-events: auto !important/);
  });

  it('keeps the button usable where panels are stacked normally (no scroll timeline)', () => {
    const html = render(ctx({ intro: {}, items }));
    expect(html).toMatch(/@supports not \(animation-timeline: view\(\)\) \{[^}]*__cta a \{ pointer-events: auto; visibility: visible; \}/);
  });

  it('never emits a script-scheme href', () => {
    const bad = items.map((it) => (it.ctaText ? { ...it, ctaUrl: 'javascript:alert(1)' } : it));
    const html = render(ctx({ intro: {}, items: bad }));
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<a href="#" class="ocms-feature-btn');
  });

  it('styles the button as solid white with dark text', () => {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = stripped.match(/\.ocms-process \.ocms-process__cta a\.ocms-feature-btn \{([^}]*)\}/)![1];
    expect(rule).toContain('background: #fff');
    expect(rule).toContain('color: rgb(33,35,37)');
  });
});
