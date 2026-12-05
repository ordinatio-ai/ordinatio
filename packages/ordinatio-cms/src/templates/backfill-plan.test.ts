// ===========================================
// TESTS: Template backfill planning (Batch 11, Task #141)
// ===========================================
// Proves planTemplateBackfill's core promise: a page is only ever planned
// for a WRITE when it has exactly one real structural exact match, never
// guessed through an ambiguous or no-match case — and that an
// already-correct page produces zero write, not a no-op "update to the
// same value." Also proves the `id` field (added after an independent
// review flagged a caller's positional array-zip as a silent-desync risk
// on a production-write path) is carried through UNCHANGED on every
// action type, not just the 'update' case.
// ===========================================

import { describe, it, expect } from 'vitest';
import { planTemplateBackfill, toPlannedUpdates, plansMatch, type BackfillPlanEntry } from './backfill-plan';
import type { TemplateDefinition } from './types';

const BASE_THEME: TemplateDefinition['defaultTheme'] = {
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
  effects: {},
};

function makeTemplate(id: string, requiredComponents: string[]): TemplateDefinition {
  return {
    id,
    name: id,
    description: `Test template ${id}`,
    category: 'landing',
    collection: 'test-collection',
    defaultSections: requiredComponents.map((component) => ({
      slotName: component,
      component,
      expectedDataSource: 'static',
      required: true,
    })),
    defaultTheme: BASE_THEME,
    documentWrapper: () => '',
  };
}

const HOME_TEMPLATE = makeTemplate('home', ['navigation', 'hero', 'footer']);
const SPOKE_TEMPLATE = makeTemplate('spoke-article', ['navigation', 'hero', 'footer']);
const CONTACT_TEMPLATE = makeTemplate('contact', ['navigation', 'contact-form', 'footer']);
const TEMPLATES = [HOME_TEMPLATE, SPOKE_TEMPLATE, CONTACT_TEMPLATE];

describe('planTemplateBackfill', () => {
  it('plans a real write for a page with exactly one exact match that differs from its current value', () => {
    const [entry] = planTemplateBackfill(
      [{ id: 'view-1', route: '/contact', currentTemplate: 'default', actualComponents: ['navigation', 'contact-form', 'footer'] }],
      TEMPLATES,
    );
    expect(entry.action).toBe('update');
    expect(entry.newTemplate).toBe('contact');
    expect(entry.reason).toContain('contact');
  });

  it('plans NO write when the page already has the correct template — not an update-to-same-value no-op', () => {
    const [entry] = planTemplateBackfill(
      [{ id: 'view-1', route: '/contact', currentTemplate: 'contact', actualComponents: ['navigation', 'contact-form', 'footer'] }],
      TEMPLATES,
    );
    expect(entry.action).toBe('skip-already-correct');
    expect(entry.newTemplate).toBeUndefined();
  });

  it('never guesses through an ambiguous page (2+ templates with identical required structure) — surfaces it, no newTemplate set', () => {
    const [entry] = planTemplateBackfill(
      [{ id: 'view-1', route: '/some-page', currentTemplate: 'default', actualComponents: ['navigation', 'hero', 'footer'] }],
      TEMPLATES,
    );
    expect(entry.action).toBe('skip-ambiguous');
    expect(entry.newTemplate).toBeUndefined();
    expect(entry.reason).toContain('home');
    expect(entry.reason).toContain('spoke-article');
  });

  it('never guesses through a no-match page — surfaces the closest candidate and its real violations in the reason, no newTemplate set', () => {
    const [entry] = planTemplateBackfill(
      [{ id: 'view-1', route: '/custom-orders-online', currentTemplate: 'default', actualComponents: ['navigation', 'footer'] }],
      TEMPLATES,
    );
    expect(entry.action).toBe('skip-no-match');
    expect(entry.newTemplate).toBeUndefined();
    expect(entry.reason).toContain('No registered template');
  });

  it('plans independently per page — one update, one already-correct, one skip, in a single call', () => {
    const plan = planTemplateBackfill(
      [
        { id: 'view-1', route: '/contact', currentTemplate: 'default', actualComponents: ['navigation', 'contact-form', 'footer'] },
        // home and spoke-article share identical required structure in this
        // fixture (both ['navigation', 'hero', 'footer']) — deliberately, so
        // the ambiguous case above is genuinely exercised. Use 'contact'
        // again here (already-correct) rather than 'home' to avoid
        // re-triggering that ambiguity in THIS assertion.
        { id: 'view-2', route: '/contact-2', currentTemplate: 'contact', actualComponents: ['navigation', 'contact-form', 'footer'] },
        { id: 'view-3', route: '/weird-page', currentTemplate: 'default', actualComponents: ['something-unregistered'] },
      ],
      TEMPLATES,
    );
    expect(plan.map((e) => e.action)).toEqual(['update', 'skip-already-correct', 'skip-no-match']);
  });

  it('returns an empty plan for an empty page list — no crash on the edge case', () => {
    expect(planTemplateBackfill([], TEMPLATES)).toEqual([]);
  });

  it('skip-no-match reason includes the closest template id only when one genuinely exists (at least one candidate template was compared)', () => {
    const [entry] = planTemplateBackfill(
      [{ id: 'view-1', route: '/x', currentTemplate: 'default', actualComponents: ['totally-unrelated'] }],
      TEMPLATES,
    );
    expect(entry.reason).toMatch(/Closest: "(home|spoke-article|contact)"/);
  });

  it('carries the input id through UNCHANGED on every action type — the caller-side contract a DB-writing script relies on instead of a positional array zip', () => {
    const plan = planTemplateBackfill(
      [
        { id: 'id-update', route: '/contact', currentTemplate: 'default', actualComponents: ['navigation', 'contact-form', 'footer'] },
        { id: 'id-already-correct', route: '/contact-2', currentTemplate: 'contact', actualComponents: ['navigation', 'contact-form', 'footer'] },
        { id: 'id-ambiguous', route: '/some-page', currentTemplate: 'default', actualComponents: ['navigation', 'hero', 'footer'] },
        { id: 'id-no-match', route: '/weird-page', currentTemplate: 'default', actualComponents: ['something-unregistered'] },
      ],
      TEMPLATES,
    );
    expect(plan.map((e) => e.id)).toEqual(['id-update', 'id-already-correct', 'id-ambiguous', 'id-no-match']);
    // Specifically: the entry a caller would actually WRITE with carries the
    // real id directly, not recovered by matching array position afterward.
    const updateEntry = plan.find((e) => e.action === 'update');
    expect(updateEntry?.id).toBe('id-update');
  });
});

describe('toPlannedUpdates', () => {
  it('extracts only "update" entries, mapped to {id, route, from, to} — skip entries never appear', () => {
    const plan = planTemplateBackfill(
      [
        { id: 'id-update', route: '/contact', currentTemplate: 'default', actualComponents: ['navigation', 'contact-form', 'footer'] },
        { id: 'id-already-correct', route: '/contact-2', currentTemplate: 'contact', actualComponents: ['navigation', 'contact-form', 'footer'] },
        { id: 'id-no-match', route: '/weird-page', currentTemplate: 'default', actualComponents: ['something-unregistered'] },
      ],
      TEMPLATES,
    );
    const updates = toPlannedUpdates(plan);
    expect(updates).toEqual([{ id: 'id-update', route: '/contact', from: 'default', to: 'contact' }]);
  });

  it('returns an empty array when the plan contains no "update" entries', () => {
    const plan = planTemplateBackfill(
      [{ id: 'id-1', route: '/contact-2', currentTemplate: 'contact', actualComponents: ['navigation', 'contact-form', 'footer'] }],
      TEMPLATES,
    );
    expect(toPlannedUpdates(plan)).toEqual([]);
  });

  it('throws if an "update" entry is somehow missing newTemplate — guards planTemplateBackfill\'s own contract rather than silently dropping the row', () => {
    // planTemplateBackfill itself can never honestly produce this shape —
    // newTemplate is typed optional specifically because 3 of the 4 action
    // branches never set it, so TypeScript alone can't catch "update" with
    // no newTemplate at the call site. This hand-crafts exactly that
    // contract violation to prove the runtime guard actually fires, rather
    // than silently passing an undefined target through to a caller that
    // would otherwise write it to the database.
    const malformedPlan: BackfillPlanEntry[] = [
      { id: 'id-1', route: '/broken', currentTemplate: 'default', action: 'update' },
    ];
    expect(() => toPlannedUpdates(malformedPlan)).toThrow(/has action "update" but no newTemplate/);
  });
});

describe('plansMatch — the TOCTOU re-plan comparison Task #141 writes against', () => {
  const BASE = [{ id: 'v1', route: '/a', from: 'default', to: 'home' }];

  it('returns true for two byte-identical plans with the same locked count', () => {
    expect(plansMatch(BASE, [...BASE], 0, 0)).toBe(true);
  });

  it('returns true for two independently-built but equal-content plans — not a reference-identity check', () => {
    const a = [{ id: 'v1', route: '/a', from: 'default', to: 'home' }];
    const b = [{ id: 'v1', route: '/a', from: 'default', to: 'home' }];
    expect(plansMatch(a, b, 2, 2)).toBe(true);
  });

  it('returns false when the lists differ in length — a page was added to or removed from the write set', () => {
    const bigger = [...BASE, { id: 'v2', route: '/b', from: 'default', to: 'about' }];
    expect(plansMatch(BASE, bigger, 0, 0)).toBe(false);
  });

  it('returns false when the same index holds a DIFFERENT id — the exact desync class the id-threading fix exists to prevent', () => {
    const differentId = [{ id: 'v2', route: '/a', from: 'default', to: 'home' }];
    expect(plansMatch(BASE, differentId, 0, 0)).toBe(false);
  });

  it('returns false when the same row\'s TARGET template changed between the two plans', () => {
    const differentTarget = [{ id: 'v1', route: '/a', from: 'default', to: 'about' }];
    expect(plansMatch(BASE, differentTarget, 0, 0)).toBe(false);
  });

  it('returns false when the locked-route COUNT differs, even if the write-set itself is identical', () => {
    expect(plansMatch(BASE, [...BASE], 0, 1)).toBe(false);
  });

  it('returns true for two empty plans with matching locked counts — the common "nothing to update" case', () => {
    expect(plansMatch([], [], 3, 3)).toBe(true);
  });
});
