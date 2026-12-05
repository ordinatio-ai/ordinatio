// ===========================================
// TESTS: Template capture service (Batch 11, Task #148)
// ===========================================
// Proves captureSlotsAsSections() sources expectedDataSource from the REAL
// section registry (not hardcoded/guessed), defaults every captured section
// to required:true, and fails the WHOLE capture (not a partial one) when
// any component isn't a real registered section.
// ===========================================

import { describe, it, expect } from 'vitest';

// Register every real section so getSection() resolves real ids, matching
// look-words.test.ts's own established convention for this exact need.
import './presets';

import { getSection } from './sections/types';
import { captureSlotsAsSections, describeCaptureFailures } from './template-capture';

describe('captureSlotsAsSections', () => {
  it('sources expectedDataSource from the REAL registered section, not a hardcoded guess', () => {
    // Look up the real, live value directly — if this test hardcoded
    // 'static' instead, a future change to hero-feature's own registration
    // could silently stop being reflected by the capture service and this
    // test would never catch it.
    const realExpectedDataSource = getSection('hero-feature')?.meta.expectedDataSource;
    expect(realExpectedDataSource).toBeDefined();

    const result = captureSlotsAsSections([{ slotName: 'hero', component: 'hero-feature' }]);
    expect(result).toEqual({
      ok: true,
      defaultSections: [
        { slotName: 'hero', component: 'hero-feature', expectedDataSource: realExpectedDataSource, required: true },
      ],
    });
  });

  it('defaults every captured section to required:true', () => {
    const result = captureSlotsAsSections([
      { slotName: 'hero', component: 'hero-feature' },
      { slotName: 'faq', component: 'faq-feature' },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.defaultSections.every((s) => s.required === true)).toBe(true);
      expect(result.defaultSections).toHaveLength(2);
    }
  });

  it('preserves the real page\'s own slot order', () => {
    const result = captureSlotsAsSections([
      { slotName: 'faq', component: 'faq-feature' },
      { slotName: 'hero', component: 'hero-feature' },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.defaultSections.map((s) => s.slotName)).toEqual(['faq', 'hero']);
    }
  });

  it('fails the WHOLE capture when a component is not a real registered section — not a partial capture', () => {
    const result = captureSlotsAsSections([
      { slotName: 'hero', component: 'hero-feature' },
      { slotName: 'mystery', component: 'definitely-not-a-real-section-id' },
    ]);
    expect(result).toEqual({
      ok: false,
      failures: [
        { type: 'unregistered-component', slotName: 'mystery', component: 'definitely-not-a-real-section-id' },
      ],
    });
  });

  it('fails the capture when two slots share the same slotName, even if both components are real', () => {
    const result = captureSlotsAsSections([
      { slotName: 'hero', component: 'hero-feature' },
      { slotName: 'hero', component: 'faq-feature' },
    ]);
    expect(result).toEqual({
      ok: false,
      failures: [{ type: 'duplicate-slot-name', slotName: 'hero' }],
    });
  });

  it('reports every unregistered component, not just the first', () => {
    const result = captureSlotsAsSections([
      { slotName: 'a', component: 'fake-one' },
      { slotName: 'hero', component: 'hero-feature' },
      { slotName: 'b', component: 'fake-two' },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures).toEqual([
        { type: 'unregistered-component', slotName: 'a', component: 'fake-one' },
        { type: 'unregistered-component', slotName: 'b', component: 'fake-two' },
      ]);
    }
  });

  it('fails the capture for an empty slot list — a page with zero sections has nothing to capture', () => {
    // Deliberately changed behavior (was `{ok: true, defaultSections: []}`):
    // the dashboard dialog's own hasSections guard is client-side only, and
    // the cms_capture_page_as_template agent tool goes straight through
    // this function with no equivalent client guard of its own — fixed at
    // the single real source both front doors share, not duplicated in each.
    expect(captureSlotsAsSections([])).toEqual({ ok: false, failures: [{ type: 'empty-slots' }] });
  });
});

describe('describeCaptureFailures', () => {
  it('renders a plain-language line naming the exact slot and component', () => {
    const lines = describeCaptureFailures([
      { type: 'unregistered-component', slotName: 'mystery', component: 'definitely-not-a-real-section-id' },
    ]);
    expect(lines).toEqual([
      'Section "mystery" uses component "definitely-not-a-real-section-id", which isn\'t a registered section — it can\'t be captured into a template.',
    ]);
  });

  it('renders a plain-language line for a duplicate slotName, distinct from the unregistered-component message', () => {
    const lines = describeCaptureFailures([{ type: 'duplicate-slot-name', slotName: 'hero' }]);
    expect(lines).toEqual([
      'Slot "hero" appears more than once — each section needs its own unique name to be captured into a template.',
    ]);
  });

  it('renders zero lines for zero failures', () => {
    expect(describeCaptureFailures([])).toEqual([]);
  });

  it('renders a plain-language line for the empty-slots failure, distinct from the other two messages', () => {
    const lines = describeCaptureFailures([{ type: 'empty-slots' }]);
    expect(lines).toEqual(['This page has no sections — there is nothing to capture into a template.']);
  });
});
