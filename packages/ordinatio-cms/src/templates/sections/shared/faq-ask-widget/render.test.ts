// ===========================================
// FAQ ASK-WIDGET — SHARED MARKUP TESTS
// ===========================================

import { describe, it, expect } from 'vitest';
import type { SectionContext } from '../../../types';
import { renderFaqAskWidget } from './render';

const minimalTheme: SectionContext['theme'] = {
  colors: { primary: '#2a4d8f', secondary: '#555', accent: '#e94560', background: '#fff', surface: '#f5f5f5', text: '#1a1a2e', textMuted: '#6c757d' },
  typography: { headingFont: 'sans-serif', bodyFont: 'sans-serif', baseSize: '16px', scale: 1.25 },
  spacing: { sectionPadding: 'clamp(3rem,8vw,6rem)', containerMax: '1200px', borderRadius: '4px' },
  effects: { frosted: false, parallax: false, scrollReveal: false },
  cssCustomProperties: '', fontFaces: '', typeScale: '',
};

function mockCtx(slotName: string): SectionContext {
  return { data: {}, props: {}, theme: minimalTheme, slotName, resolveAsset: (id: string) => `/assets/${id}` };
}

describe('renderFaqAskWidget', () => {
  it('embeds a no-JS ask-a-question form posting to /api/cms/faq/ask', () => {
    const html = renderFaqAskWidget(mockCtx('faq-1'));
    expect(html).toContain('<form class="ocms-faq-ask__form" method="post" action="/api/cms/faq/ask"');
    expect(html).toMatch(/<input type="text" name="question"[^>]*required/);
    expect(html).toMatch(/<input type="text" name="question"[^>]*maxlength="500"/);
  });

  it("targets the form at its own named iframe, not a hardcoded shared name", () => {
    const html = renderFaqAskWidget(mockCtx('faq-1'));
    const formTarget = html.match(/<form[^>]*target="([^"]+)"/);
    const iframeName = html.match(/<iframe name="([^"]+)"/);
    expect(formTarget).not.toBeNull();
    expect(iframeName).not.toBeNull();
    expect(formTarget![1]).toBe(iframeName![1]);
  });

  it('gives two different slotNames different iframe names — no collision across two FAQ sections on one page', () => {
    const frameA = renderFaqAskWidget(mockCtx('faq-top')).match(/<iframe name="([^"]+)"/)![1];
    const frameB = renderFaqAskWidget(mockCtx('faq-bottom')).match(/<iframe name="([^"]+)"/)![1];
    expect(frameA).not.toBe(frameB);
  });

  it('sanitizes a slotName with spaces/special characters into a valid HTML name attribute', () => {
    const html = renderFaqAskWidget(mockCtx('FAQ Section #2 (bottom)'));
    const frameName = html.match(/<iframe name="([^"]+)"/)![1];
    expect(frameName).toMatch(/^[a-zA-Z0-9_-]+$/);
  });

  it('falls back to a stable frame id for an empty slotName', () => {
    const html = renderFaqAskWidget(mockCtx(''));
    const frameName = html.match(/<iframe name="([^"]+)"/)![1];
    expect(frameName).toBe('ocms-faq-answer-frame-default');
  });

  it('renders no <script> tags or inline event handlers (genuinely zero JS)', () => {
    const html = renderFaqAskWidget(mockCtx('faq-1'));
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it('has no sandbox attribute on the actual <iframe> tag — deliberate, not an oversight (see this file\'s own comment, which mentions the word for context — checking the real tag, not a comment substring match)', () => {
    const html = renderFaqAskWidget(mockCtx('faq-1'));
    const iframeTag = html.match(/<iframe[^>]*>/)![0];
    expect(iframeTag).not.toContain('sandbox');
  });
});
