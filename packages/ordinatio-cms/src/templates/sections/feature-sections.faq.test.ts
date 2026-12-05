// ===========================================
// REFERENCE DESIGN FAQ SECTION TESTS (component id: 'faq-feature')
// ===========================================
// Covers the ask-widget integration (Task #113) and the accompanying
// answer-escaping fix. This is the FAQ section actually placed on the
// real homepage (found live, 2026-09-24) — see this file's own comment
// at renderFaqFeature's ask-widget wiring for the full story. The rest of
// feature-sections.ts's ~60 other registered sections are deliberately out
// of scope here; this file only exercises 'faq-feature'.
// ===========================================

import { describe, it, expect, beforeAll, vi } from 'vitest';
import type { SectionContext } from '../types';

const minimalTheme: SectionContext['theme'] = {
  colors: { primary: '#2a4d8f', secondary: '#555', accent: '#e94560', background: '#fff', surface: '#f5f5f5', text: '#1a1a2e', textMuted: '#6c757d' },
  typography: { headingFont: 'sans-serif', bodyFont: 'sans-serif', baseSize: '16px', scale: 1.25 },
  spacing: { sectionPadding: 'clamp(3rem,8vw,6rem)', containerMax: '1200px', borderRadius: '4px' },
  effects: { frosted: false, parallax: false, scrollReveal: false },
  cssCustomProperties: '', fontFaces: '', typeScale: '',
};

function mockCtx(slotName: string, data: unknown): SectionContext {
  return {
    data,
    props: {},
    theme: minimalTheme,
    slotName,
    resolveAsset: (assetId: string) => `/assets/${assetId}`,
  };
}

describe('faq-feature section', () => {
  let renderFaqFeature: (ctx: SectionContext) => string;
  let faqCss = '';

  beforeAll(async () => {
    await import('./feature-sections');
    const { getSection } = await import('./types');
    const section = getSection('faq-feature');
    expect(section, 'faq-feature not registered').not.toBeNull();
    renderFaqFeature = section!.render;
    faqCss = section!.css;
  });

  it('escapes each item\'s question but sanitizes (not escapes) its answer — Task #118: the answer is now authored via a rich-text editor (faq-entry-dialog.tsx / FAQEditor), so a real link/image must render as working markup (same fix as the faq-accordion sibling section)', () => {
    const html = renderFaqFeature(
      mockCtx('faq-1', { items: [{ question: '<b>XSS</b>?', answer: '<p>Call <a href="https://example.com">here</a> or <script>alert(1)</script>see us.</p>' }] }),
    );
    expect(html).not.toContain('<b>XSS</b>?');
    expect(html).toContain('&lt;b&gt;XSS&lt;/b&gt;?');
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">here</a>');
    expect(html).not.toContain('<script');
    expect(html).toContain('see us.');
  });

  it('does not crash when an item is missing its answer/question fields', () => {
    expect(() => renderFaqFeature(mockCtx('faq-1', { items: [{}] }))).not.toThrow();
  });

  it('embeds the shared no-JS ask-a-question widget, using this section\'s own reference design CSS class namespace', () => {
    const html = renderFaqFeature(mockCtx('faq-1', { items: [] }));
    expect(html).toContain('<form class="ocms-faq-ask__form" method="post" action="/api/cms/faq/ask"');
    expect(html).toMatch(/<input type="text" name="question"[^>]*required/);
  });

  it("targets the form at its own section's named iframe", () => {
    const html = renderFaqFeature(mockCtx('faq-1', { items: [] }));
    const formTarget = html.match(/<form[^>]*target="([^"]+)"/);
    const iframeName = html.match(/<iframe name="([^"]+)"/);
    expect(formTarget).not.toBeNull();
    expect(iframeName).not.toBeNull();
    expect(formTarget![1]).toBe(iframeName![1]);
  });

  it('renders no <script> tags or inline event handlers (genuinely zero JS)', () => {
    const html = renderFaqFeature(
      mockCtx('faq-1', { items: [{ question: 'A question?', answer: 'An answer.' }] }),
    );
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it('hides the ask-a-question widget when showAskWidget is false, and shows it otherwise', () => {
    const shown = renderFaqFeature(mockCtx('faq-1', { items: [] }));
    const explicit = renderFaqFeature(mockCtx('faq-1', { items: [], showAskWidget: true }));
    const hidden = renderFaqFeature(mockCtx('faq-1', { items: [], showAskWidget: false }));
    expect(shown).toContain('ocms-faq-ask');
    expect(explicit).toContain('ocms-faq-ask');
    expect(hidden).not.toContain('ocms-faq-ask"');
    expect(hidden).not.toContain('<form');
    expect(hidden).not.toContain('<iframe');
  });

  describe('topic tabs (groups)', () => {
    const groups = [
      { title: 'Fit', items: [{ question: 'Q-fit?', answer: '<p>A-fit</p>' }] },
      { title: 'Make', items: [{ question: 'Q-make?', answer: '<p>A-make</p>' }] },
    ];

    it('renders one radio, one label and one panel per topic, with the first topic selected', () => {
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups }));
      expect(html.match(/type="radio"/g)).toHaveLength(2);
      expect(html.match(/<label /g)).toHaveLength(2);
      expect(html.match(/class="ocms-faq__panel"/g)).toHaveLength(2);
      expect(html.match(/ checked/g)).toHaveLength(1);
      expect(html).toContain('Q-fit?');
      expect(html).toContain('Q-make?');
    });

    it('puts the radios before the tab list and panels so the :checked sibling selectors can reach them', () => {
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups }));
      const lastRadio = html.lastIndexOf('type="radio"');
      expect(lastRadio).toBeLessThan(html.indexOf('ocms-faq__tab-list'));
      expect(html.indexOf('ocms-faq__tab-list')).toBeLessThan(html.indexOf('ocms-faq__panel'));
    });

    const tabsBlock = (html: string) => html.slice(html.indexOf('class="ocms-faq__tabs"'), html.indexOf('ocms-faq-ask'));

    it('renders the flat list instead when there are no groups, and falls back to it when groups is not an array', () => {
      const flat = renderFaqFeature(mockCtx('faq-1', { items: [{ question: 'Flat?', answer: 'x' }] }));
      expect(flat).toContain('ocms-faq__list');
      expect(flat).not.toContain('type="radio"');
      const bad = renderFaqFeature(mockCtx('faq-1', { items: [{ question: 'Flat?', answer: 'x' }], groups: 'nope' }));
      expect(bad).toContain('ocms-faq__list');
      expect(bad).toContain('Flat?');
    });

    it('drops malformed groups and tolerates non-array items, rendering only the valid topics', () => {
      const html = renderFaqFeature(mockCtx('faq-1', {
        items: [],
        groups: [null, 'x', { title: 'Good', items: 'not-an-array' }, { title: 'Ok', items: [null, { question: 'Q?', answer: 'A' }] }],
      }));
      const tabs = tabsBlock(html);
      expect(tabs.match(/type="radio"/g)).toHaveLength(2);
      expect(tabs.match(/<label /g)).toHaveLength(2);
      expect(tabs.match(/class="ocms-faq__panel"/g)).toHaveLength(2);
      expect(tabs).toContain('>Good</label>');
      expect(tabs).toContain('Q?');
    });

    it('shows only the first 6 topics and warns about the rest', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const seven = Array.from({ length: 7 }, (_, i) => ({ title: `T${i}`, items: [{ question: `Q${i}?`, answer: 'a' }] }));
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups: seven }));
      const tabs = tabsBlock(html);
      expect(tabs.match(/type="radio"/g)).toHaveLength(6);
      expect(tabs.match(/class="ocms-faq__panel"/g)).toHaveLength(6);
      expect(tabs).toContain('Q5?');
      expect(tabs).not.toContain('Q6?');
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    });

    it('keeps each topic\'s questions inside its own panel, in the same order as the radios and labels', () => {
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups }));
      const panels = tabsBlock(html).split('class="ocms-faq__panel"').slice(1);
      expect(panels).toHaveLength(2);
      expect(panels[0]).toContain('Q-fit?');
      expect(panels[0]).not.toContain('Q-make?');
      expect(panels[1]).toContain('Q-make?');
      expect(html.indexOf('>Fit</label>')).toBeLessThan(html.indexOf('>Make</label>'));
    });

    it('splits a topic\'s questions into two columns, the first half on the left, keeping their order', () => {
      const five = { title: 'Five', items: Array.from({ length: 5 }, (_, i) => ({ question: `Q${i + 1}?`, answer: 'a' })) };
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups: [five] }));
      const [left, right] = tabsBlock(html).split('class="ocms-faq__col"').slice(1);
      expect(left.match(/Q\d\?/g)).toEqual(['Q1?', 'Q2?', 'Q3?']);
      expect(right.match(/Q\d\?/g)).toEqual(['Q4?', 'Q5?']);
    });

    it('leaves the right column empty when a topic has a single question, and stacks the columns on narrow screens', () => {
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups: [{ title: 'One', items: [{ question: 'Only?', answer: 'a' }] }] }));
      expect(tabsBlock(html).match(/class="ocms-faq__col"/g)).toHaveLength(2);
      expect(faqCss).toContain('.ocms-faq__cols { display: grid; grid-template-columns: 1fr 1fr;');
      expect(faqCss).toContain('@media (max-width: 900px) { .ocms-faq__cols { grid-template-columns: 1fr; } }');
    });

    it('keeps the tab container\'s direct children to radios, one nav and the panels, so the nth-of-type selectors line up', () => {
      const html = renderFaqFeature(mockCtx('faq-1', { items: [], groups }));
      const tabs = tabsBlock(html);
      const beforeFirstPanel = tabs.slice(0, tabs.lastIndexOf('<div', tabs.indexOf('class="ocms-faq__panel"')));
      expect(beforeFirstPanel).not.toContain('<div');
      expect(beforeFirstPanel.match(/<nav /g)).toHaveLength(1);
    });

    it('escapes topic titles and sanitizes answers inside a topic', () => {
      const html = renderFaqFeature(mockCtx('faq-1', {
        items: [],
        groups: [{ title: '<i>x</i>', items: [{ question: 'q', answer: '<p>ok</p><script>alert(1)</script>' }] }],
      }));
      expect(html).toContain('&lt;i&gt;x&lt;/i&gt;');
      expect(html).not.toContain('<script');
    });

    it('gives each section its own radio group name so two FAQ sections on a page do not share a selection', () => {
      const a = renderFaqFeature(mockCtx('faq-a', { items: [], groups }));
      const b = renderFaqFeature(mockCtx('faq-b', { items: [], groups }));
      expect(a).toContain('name="faq-topic-faq-a"');
      expect(b).toContain('name="faq-topic-faq-b"');
    });

    it('ships a show-the-checked-panel and highlight-the-checked-label rule for every one of the 6 allowed topics, using the general-sibling combinator', () => {
      expect(faqCss).toContain('.ocms-faq__panel { display: none; }');
      for (let i = 1; i <= 6; i++) {
        expect(faqCss).toContain(`.ocms-faq__tab-input:nth-of-type(${i}):checked ~ .ocms-faq__panel:nth-of-type(${i})`);
        expect(faqCss).toContain(`.ocms-faq__tab-input:nth-of-type(${i}):checked ~ .ocms-faq__tab-list label:nth-of-type(${i})`);
      }
      expect(faqCss).not.toContain('.ocms-faq__tab-input:nth-of-type(7)');
    });

    it('centres the row of topic names so the margins on both sides are equal', () => {
      expect(faqCss).toContain('.ocms-faq__tab-list { display: flex; flex-wrap: wrap; justify-content: center;');
    });

    it('strips characters from the slot name that would break the radio id the label points at', () => {
      const html = renderFaqFeature(mockCtx('faq 1"x', { items: [], groups }));
      expect(html).toContain('id="faq-topic-faq-1-x-0"');
      expect(html).toContain('for="faq-topic-faq-1-x-0"');
    });
  });
});
