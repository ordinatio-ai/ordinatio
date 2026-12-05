// ===========================================
// TESTS: Shared structural-match guard (Batch 11, Task #142)
// ===========================================
// Proves assertStructuralMatch() — the throwing wrapper Tasks #143/#144 both
// call. The underlying predicate (compareSlotsToTemplate) already has its
// own exhaustive test file (template-structure-match.test.ts); these tests
// are deliberately NOT re-proving that predicate's logic. They prove the
// wrapper's own job: does it throw at the right moments, with the right
// error shape, and genuinely plain-language, violation-specific content —
// and does it stay silent for everything the predicate itself says is fine
// (floor, not ceiling)?
// ===========================================

import { describe, it, expect } from 'vitest';
import { ModuleError } from '@ordinatio/errors';
import { assertStructuralMatch } from './structural-guard';
import type { TemplateDefinition } from './types';

function makeTemplate(
  defaultSections: TemplateDefinition['defaultSections'],
): TemplateDefinition {
  return {
    id: 'test-template',
    name: 'Test Template',
    description: 'A template for structural-guard tests.',
    category: 'landing',
    collection: 'test-collection',
    defaultSections,
    defaultTheme: {
      colors: {
        primary: '#000',
        secondary: '#000',
        accent: '#000',
        background: '#fff',
        surface: '#fff',
        text: '#000',
        textMuted: '#555',
      },
      typography: { headingFont: 'sans', bodyFont: 'sans', baseSize: '16px', scale: 1.25 },
      spacing: { sectionPadding: '4rem', containerMax: '1200px', borderRadius: '8px' },
      effects: { frosted: false, parallax: false, scrollReveal: false },
    },
    gallery: {
      thumbnailSvg: '<svg></svg>',
      tagline: 'test',
      tags: [],
      includedSections: [],
      suggestedColorSchemes: [],
    },
    documentWrapper: (content) => content,
  };
}

const THREE_REQUIRED = makeTemplate([
  { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
  { slotName: 'overview', component: 'dark-editorial-split', expectedDataSource: 'static', required: true },
  { slotName: 'faq', component: 'faq-feature', expectedDataSource: 'static', required: true },
  { slotName: 'extra-panel', component: 'text-blocks', expectedDataSource: 'static', required: false },
]);

describe('assertStructuralMatch', () => {
  it('does not throw when the actual components satisfy the template — including when extra, non-required sections are interspersed anywhere (floor, not ceiling)', () => {
    expect(() =>
      assertStructuralMatch(['hero-feature', 'dark-editorial-split', 'faq-feature'], THREE_REQUIRED, { route: '/custom' }),
    ).not.toThrow();
    expect(() =>
      assertStructuralMatch(
        ['hero-feature', 'text-blocks', 'dark-editorial-split', 'text-blocks', 'faq-feature', 'text-blocks'],
        THREE_REQUIRED,
        { route: '/custom' },
      ),
    ).not.toThrow();
  });

  it('does not throw for a template with no required sections at all (nothing to violate)', () => {
    const noRequired = makeTemplate([
      { slotName: 'extra-panel', component: 'text-blocks', expectedDataSource: 'static', required: false },
    ]);
    expect(() => assertStructuralMatch([], noRequired, { route: '/anything' })).not.toThrow();
  });

  it('throws a ModuleError coded CMS_346 naming the missing section — covering both AC-named shapes (missing entirely, or a different component occupying that required slot), since identity is by component not position and both collapse to the same violation', () => {
    // Case A: the required component is simply absent.
    try {
      assertStructuralMatch(['hero-feature', 'dark-editorial-split'], THREE_REQUIRED, { route: '/custom' });
      expect.unreachable('expected assertStructuralMatch to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ModuleError);
      const moduleErr = err as ModuleError;
      expect(moduleErr.code).toBe('CMS_346');
      expect(moduleErr.context.route).toBe('/custom');
      expect(moduleErr.context.templateId).toBe('test-template');
      expect(moduleErr.context.violations).toEqual([
        'Required section "faq" (component "faq-feature") is missing.',
      ]);
    }

    // Case B: an unrelated component occupies the "hero" slot's position —
    // compareSlotsToTemplate reports this identically to "absent," since it
    // checks for the required component's presence anywhere in the list,
    // never by position.
    try {
      assertStructuralMatch(['hero-split', 'dark-editorial-split', 'faq-feature'], THREE_REQUIRED, { route: '/custom-orders' });
      expect.unreachable('expected assertStructuralMatch to throw');
    } catch (err) {
      const moduleErr = err as ModuleError;
      expect(moduleErr.context.violations).toEqual([
        'Required section "hero" (component "hero-feature") is missing.',
      ]);
    }
  });

  it('throws naming the out-of-order pair when required sections are present but in the wrong relative order', () => {
    try {
      assertStructuralMatch(['faq-feature', 'hero-feature', 'dark-editorial-split'], THREE_REQUIRED, { route: '/custom' });
      expect.unreachable('expected assertStructuralMatch to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ModuleError);
      const moduleErr = err as ModuleError;
      expect(moduleErr.code).toBe('CMS_346');
      expect(moduleErr.context.violations).toEqual([
        'Required section "faq-feature" appears before "dark-editorial-split", which the template requires it to follow.',
      ]);
    }
  });

  it('reports BOTH a missing-required and an out-of-order violation together, missing-required first, when the actual list triggers both at once', () => {
    // hero-feature is both missing AND the remaining two required sections
    // (overview, faq) are reversed — proves the wrapper forwards the FULL
    // violations array through to context, not just the first entry.
    try {
      assertStructuralMatch(['faq-feature', 'dark-editorial-split'], THREE_REQUIRED, { route: '/custom' });
      expect.unreachable('expected assertStructuralMatch to throw');
    } catch (err) {
      const moduleErr = err as ModuleError;
      expect(moduleErr.context.violations).toEqual([
        'Required section "hero" (component "hero-feature") is missing.',
        'Required section "faq-feature" appears before "dark-editorial-split", which the template requires it to follow.',
      ]);
    }
  });

  it('produces a genuinely plain-language, violation-specific .message — not a stack trace, and not a generic sentence that stays the same regardless of what broke', () => {
    try {
      assertStructuralMatch([], THREE_REQUIRED, { route: '/custom' });
      expect.unreachable('expected assertStructuralMatch to throw');
    } catch (err) {
      const moduleErr = err as ModuleError;
      expect(moduleErr.message).not.toContain('at ');
      expect(moduleErr.message).not.toContain('.ts:');
      // The real content check: .message itself (not just .context) must
      // name the specific missing sections, so a caller reading .message
      // alone (console.error, a bare error surface) still learns what's
      // actually wrong, per this task's own Acceptance Criteria.
      expect(moduleErr.message).toContain('Required section "hero" (component "hero-feature") is missing.');
      expect(moduleErr.message).toContain('Required section "overview"');
      expect(moduleErr.message).toContain('Required section "faq"');
    }
  });
});
