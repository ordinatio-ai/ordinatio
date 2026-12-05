// ===========================================
// CMS TEMPLATES — FAQ ACCORDION SECTION TESTS
// ===========================================
// Covers the static accordion rendering AND the Task #113 no-JS
// ask-a-question widget (form + named iframe) this section now embeds.
// ===========================================

import { describe, it, expect, beforeAll } from 'vitest';
import type { SectionContext } from '../types';

const minimalTheme: SectionContext['theme'] = {
  colors: {
    primary: '#111',
    secondary: '#555',
    accent: '#e94560',
    background: '#fff',
    surface: '#f5f5f5',
    text: '#1a1a2e',
    textMuted: '#6c757d',
  },
  typography: {
    headingFont: 'sans-serif',
    bodyFont: 'sans-serif',
    baseSize: '16px',
    scale: 1.25,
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

function mockCtx(slotName: string, data: unknown, props: Record<string, unknown> = {}): SectionContext {
  return {
    data,
    props,
    theme: minimalTheme,
    slotName,
    resolveAsset: (assetId: string) => `/assets/${assetId}`,
  };
}

describe('faq-accordion section', () => {
  let renderFaq: (ctx: SectionContext) => string;

  beforeAll(async () => {
    await import('./faq');
    const { getSection } = await import('./types');
    const section = getSection('faq-accordion');
    expect(section, 'faq-accordion not registered').not.toBeNull();
    renderFaq = section!.render;
  });

  it('renders each FAQ item with its question escaped', () => {
    const html = renderFaq(
      mockCtx('faq-1', { items: [{ question: '<b>XSS</b> question?', answer: 'Safe answer.' }] }),
    );
    expect(html).not.toContain('<b>XSS</b> question?');
    expect(html).toContain('&lt;b&gt;XSS&lt;/b&gt; question?');
  });

  it('sanitizes (not escapes) a static (FaqEntry-sourced) item\'s answer — Task #118: authored via a rich-text editor (faq-entry-dialog.tsx / FAQEditor), so a real link/bold/image must render as working markup, not literal escaped text', () => {
    const html = renderFaq(
      mockCtx('faq-1', { items: [{ question: 'A question?', answer: '<p>Call us <b>today</b> or <a href="https://example.com">book online</a>.</p>' }] }),
    );
    expect(html).toContain('<b>today</b>');
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">book online</a>');
  });

  it('strips dangerous markup out of a static item\'s answer instead of trusting it blindly — a generic page-slot editor can write this same field through a route with zero FAQ-specific sanitization (sanitizeRichText\'s own header)', () => {
    const html = renderFaq(
      mockCtx('faq-1', { items: [{ question: 'A question?', answer: '<script>alert(1)</script>Real text<img src="javascript:alert(1)">' }] }),
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('Real text');
  });

  it('does not crash when a static item is missing its answer/question fields — coerces to empty string instead of throwing inside sanitizeRichText (independent-review finding: a raw undefined would previously throw and crash the whole section render)', () => {
    expect(() => renderFaq(mockCtx('faq-1', { items: [{}] }))).not.toThrow();
    const html = renderFaq(mockCtx('faq-1', { items: [{}] }));
    expect(html).toContain('<summary></summary>');
  });

  it('does NOT escape an artifact_list item\'s answer — bodyHtml is a genuinely different, already-HTML data source by convention, and this distinction is deliberate (not an oversight)', () => {
    const html = renderFaq(mockCtx('faq-1', [{ title: 'A question?', bodyHtml: '<strong>Rich</strong> answer.' }]));
    expect(html).toContain('<strong>Rich</strong> answer.');
  });

  // The widget's own structural behavior (form/iframe targeting, frame-id
  // collision avoidance, slotName sanitization, no-JS) is tested directly
  // and thoroughly in ./shared/faq-ask-widget/render.test.ts — this file
  // only needs to prove the INTEGRATION point: that renderFaq genuinely
  // composes that shared widget into its own output, using its own CSS
  // class namespace (not a re-test of the shared function's own internals).
  it('embeds the shared no-JS ask-a-question widget, using this section\'s own CSS class namespace', () => {
    const html = renderFaq(mockCtx('faq-1', { items: [] }));
    expect(html).toContain('<form class="ocms-faq-ask__form" method="post" action="/api/cms/faq/ask"');
    expect(html).toMatch(/<input type="text" name="question"[^>]*required/);
  });

  // Regression: heading used to be read via `(ctx.data ?? ctx.props).heading`,
  // which only ever sees ctx.props.heading when ctx.data is falsy — whenever
  // ctx.data resolves to a real artifact_list ARRAY (this section's own
  // Array.isArray(ctx.data) fallback branch), `d` IS that array and
  // `d.heading` is always undefined, silently losing a real ctx.props.heading
  // override. Previously masked by this field's own non-empty default string
  // rather than a visibly blank heading. See article.ts's sibling bug/fix
  // (shared/resolve-static-field.ts) for the full 3-case account.
  it('renders the heading from ctx.props when ctx.data is a real artifact_list ARRAY', () => {
    const html = renderFaq(
      mockCtx('faq-1', [{ title: 'A question?', bodyHtml: 'An answer.' }], { heading: 'Common Questions' }),
    );
    expect(html).toContain('<h2 class="ocms-faq__title">Common Questions</h2>');
  });

  it('renders the heading from ctx.data when ctx.data is a non-array OBJECT carrying both heading and items together (the SECTION_DEFAULTS shape)', () => {
    const html = renderFaq(
      mockCtx('faq-1', { heading: 'From Defaults', items: [{ question: 'Q?', answer: 'A.' }] }),
    );
    expect(html).toContain('<h2 class="ocms-faq__title">From Defaults</h2>');
  });

  it('falls back to the default heading text when neither ctx.data nor ctx.props carries one', () => {
    const html = renderFaq(mockCtx('faq-1', { items: [] }));
    expect(html).toContain('<h2 class="ocms-faq__title">Frequently Asked Questions</h2>');
  });

  it('renders no <script> tags or inline event handlers (genuinely zero JS)', () => {
    const html = renderFaq(
      mockCtx('faq-1', { items: [{ question: 'A question?', answer: 'An answer.' }] }),
    );
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });
});
