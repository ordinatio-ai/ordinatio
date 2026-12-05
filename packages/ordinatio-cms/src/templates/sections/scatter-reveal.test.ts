// ===========================================
// SCATTER REVEAL — steps list render tests
// ===========================================
// Photo-scatter geometry/timing is tested in
// scatter-reveal/choreography.test.ts and scatter-reveal/css.test.ts;
// this file proves the REAL registered renderer's TEXT PANEL — the
// heading and the steps list — since neither had any render-level
// coverage before this file existed. Written alongside the 2026-09-23
// change (Max: "our customers don't need numbers to count. Make all
// three share the same edge w/ the title") that removed the numbered
// step-index circle each step used to render.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'scatter-reveal',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('scatter-reveal');
  if (!section) throw new Error('scatter-reveal not registered');
  return section.render(ctxFor(props));
}

const THREE_STEPS = [
  { title: 'You Are Measured for Everything', description: 'Chairs, shirts, knitwear.' },
  { title: 'We Design With You', description: 'True one-on-one attention.' },
  { title: 'Your Pieces, Made by Hand', description: 'Crafted by hand.' },
];

describe('scatter-reveal — steps list rendering', () => {
  it('renders every step\'s title and description', () => {
    const html = render({ heading: 'Three Steps to a Perfect Fit', items: THREE_STEPS });
    for (const step of THREE_STEPS) {
      expect(html).toContain(step.title);
      expect(html).toContain(step.description);
    }
  });

  it('renders NO step-index number anywhere — removed 2026-09-23 per Max\'s direct request', () => {
    const html = render({ heading: 'Three Steps to a Perfect Fit', items: THREE_STEPS });
    expect(html).not.toContain('ocms-scatter__step-index');
    // The old markup rendered a bare "1"/"2"/"3" inside a <span> — with
    // that span gone, no step should emit a lone digit as its own text
    // node immediately before its title.
    expect(html).not.toMatch(/<span[^>]*>\d<\/span>/);
  });

  it('each step is a plain <li> with no extra wrapper div between it and its title — matches the flush-left-edge redesign (no more circle+wrapper flex pair)', () => {
    const html = render({ heading: 'Three Steps to a Perfect Fit', items: [THREE_STEPS[0]] });
    // Immediately after the <li> open tag, only whitespace should
    // precede the step-title div's OWN opening tag — no bare <div>
    // wrapper and no step-index <span> in between, unlike the
    // pre-redesign structure.
    const liOpenTag = '<li class="ocms-scatter__step">';
    const titleOpenTag = '<div class="ocms-scatter__step-title">';
    const liOpenIndex = html.indexOf(liOpenTag);
    const titleOpenIndex = html.indexOf(titleOpenTag);
    const between = html.slice(liOpenIndex + liOpenTag.length, titleOpenIndex);
    expect(between.trim()).toBe('');
  });

  it('the CSS no longer declares a .ocms-scatter__step-index rule', () => {
    const section = getSection('scatter-reveal');
    if (!section) throw new Error('scatter-reveal not registered');
    expect(section.css).not.toMatch(/\.ocms-scatter__step-index\s*\{/);
  });

  it('.ocms-scatter__step no longer sets its own left-hand gap/flex layout that used to make room for the index circle', () => {
    const section = getSection('scatter-reveal');
    if (!section) throw new Error('scatter-reveal not registered');
    // Comments stripped first (matches navigation.test.ts's own
    // established technique) — this rule's real CSS comment discusses
    // the REMOVED display:flex/gap in prose, which would otherwise
    // falsely fail a raw substring match on the un-stripped rule text.
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const stepRule = strippedCss.match(/\.ocms-scatter__step\s*\{([^}]*)\}/)![1];
    expect(stepRule, 'no leftover gap from the removed circle').not.toMatch(/gap:/);
    expect(stepRule, 'no leftover flex layout that only existed to lay out the circle beside the text').not.toMatch(/display:\s*flex/);
  });

  it('renders the heading', () => {
    const html = render({ heading: 'Three Steps to a Perfect Fit', items: THREE_STEPS });
    expect(html).toContain('class="ocms-scatter__heading">Three Steps to a Perfect Fit<');
  });

  it('escapes HTML in step title and description', () => {
    const html = render({
      heading: 'H',
      items: [{ title: '<script>alert(1)</script>', description: '<img onerror=alert(1)>' }],
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
