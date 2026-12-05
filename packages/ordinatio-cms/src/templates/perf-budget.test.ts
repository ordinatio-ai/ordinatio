// ===========================================
// TESTS: perf-budget
// ===========================================
import { describe, it, expect } from 'vitest';
import './presets'; // register all templates before measureAllTemplates/measureTemplate runs
import {
  classifyBudget,
  measureTemplate,
  measureAllTemplates,
  budgetForTemplate,
  FALLBACK_BUDGET,
} from './perf-budget';
import { listTemplates } from './registry';

describe('budgetForTemplate — per-template budget lookup', () => {
  it('returns the explicit, calibrated budget for each of the 9 currently-registered templates (Rule 16: enumerated, not sampled)', () => {
    // default: 35_000/40_000 -> 45_000/48_000 (2026-09-26 recalibration —
    // see perf-budget.ts's own TEMPLATE_BUDGETS comment for why).
    expect(budgetForTemplate('default')).toEqual({ criticalCssBudgetBytes: 45_000, htmlBudgetBytes: 48_000 });
    expect(budgetForTemplate('hub')).toEqual({ criticalCssBudgetBytes: 420_000, htmlBudgetBytes: 420_000 });
    expect(budgetForTemplate('spoke-article')).toEqual({ criticalCssBudgetBytes: 370_000, htmlBudgetBytes: 370_000 });
    // Batch 10 (2026-10-07) — real page -> registered template capture.
    expect(budgetForTemplate('home')).toEqual({ criticalCssBudgetBytes: 470_000, htmlBudgetBytes: 480_000 });
    expect(budgetForTemplate('about')).toEqual({ criticalCssBudgetBytes: 205_000, htmlBudgetBytes: 205_000 });
    expect(budgetForTemplate('contact')).toEqual({ criticalCssBudgetBytes: 140_000, htmlBudgetBytes: 140_000 });
    expect(budgetForTemplate('hub-alternate')).toEqual({ criticalCssBudgetBytes: 235_000, htmlBudgetBytes: 240_000 });
    // blog-home/blog-post are deliberately NOT in TEMPLATE_BUDGETS — both
    // measure well within FALLBACK_BUDGET (single-section pages), and per
    // this file's own stated policy a template only earns an explicit,
    // wider entry when it actually needs one.
    expect(budgetForTemplate('blog-home')).toEqual(FALLBACK_BUDGET);
    expect(budgetForTemplate('blog-post')).toEqual(FALLBACK_BUDGET);
  });

  it('falls back to the conservative FALLBACK_BUDGET for an unlisted template id — a new template must EARN a wider budget explicitly, never silently inherit one', () => {
    expect(budgetForTemplate('some-brand-new-template-not-yet-in-the-map')).toEqual(FALLBACK_BUDGET);
    expect(FALLBACK_BUDGET).toEqual({ criticalCssBudgetBytes: 45_000, htmlBudgetBytes: 48_000 });
  });
});

describe('classifyBudget — pure classification, synthetic values (Task #70 acceptance criterion)', () => {
  it('WorldClass/AC target: a synthetic OVER-budget critical CSS size for the "default" template (>45,000 bytes) is classified as over budget', () => {
    const result = classifyBudget('default', 45_001, 100);
    expect(result.criticalCssOverBudget).toBe(true);
  });

  it('a synthetic IN-budget critical CSS size for "default" passes', () => {
    const result = classifyBudget('default', 44_999, 100);
    expect(result.criticalCssOverBudget).toBe(false);
  });

  it('exactly at the budget boundary is NOT over budget (>, not >=)', () => {
    const result = classifyBudget('default', 45_000, 100);
    expect(result.criticalCssOverBudget).toBe(false);
  });

  it('a synthetic OVER-budget HTML size for "default" (>48,000 bytes) is classified as over budget', () => {
    const result = classifyBudget('default', 100, 48_001);
    expect(result.htmlOverBudget).toBe(true);
  });

  it('a synthetic IN-budget HTML size for "default" passes', () => {
    const result = classifyBudget('default', 100, 47_999);
    expect(result.htmlOverBudget).toBe(false);
  });

  it('the two budgets are classified independently — over on one does not force over on the other', () => {
    const result = classifyBudget('default', 45_001, 100);
    expect(result.criticalCssOverBudget).toBe(true);
    expect(result.htmlOverBudget).toBe(false);
  });

  it('a value that would be OVER "default"\'s budget is correctly IN-budget for "hub", which has a much wider tier — proves the per-template lookup is real, not a single global constant', () => {
    const asDefault = classifyBudget('default', 100_000, 100);
    const asHub = classifyBudget('hub', 100_000, 100);
    expect(asDefault.criticalCssOverBudget).toBe(true);
    expect(asHub.criticalCssOverBudget).toBe(false);
  });

  it('every field of the result is enumerated (Rule 16) for an over-budget case', () => {
    const result = classifyBudget('default', 50_000, 60_000);
    expect(result).toEqual({
      templateId: 'default',
      criticalCssBytes: 50_000,
      criticalCssBudgetBytes: 45_000,
      criticalCssOverBudget: true,
      htmlBytes: 60_000,
      htmlBudgetBytes: 48_000,
      htmlOverBudget: true,
    });
  });
});

describe('measureTemplate / measureAllTemplates — real render, real measurement', () => {
  it('throws a clear error for an unregistered template id', () => {
    expect(() => measureTemplate('this-template-does-not-exist')).toThrow(/no registered template/);
  });

  it('measures a real registered template and produces a real (non-zero) critical CSS byte count', () => {
    const templates = listTemplates();
    expect(templates.length).toBeGreaterThan(0);
    const result = measureTemplate(templates[0].id);
    expect(result.templateId).toBe(templates[0].id);
    expect(result.criticalCssBytes).toBeGreaterThan(0);
    expect(result.htmlBytes).toBeGreaterThan(0);
  });

  it('measureAllTemplates returns exactly one result per registered template (Rule 16: count matches, not just non-empty)', () => {
    const templates = listTemplates();
    const results = measureAllTemplates();
    expect(results.length).toBe(templates.length);
    expect(results.map((r) => r.templateId).sort()).toEqual(templates.map((t) => t.id).sort());
  });

  it('WorldClass/AC target: EVERY currently-registered template passes both budgets today — a real over-budget template is a genuine regression against its own calibrated tier, not an expected/tolerated state', () => {
    const results = measureAllTemplates();
    const overBudget = results.filter((r) => r.criticalCssOverBudget || r.htmlOverBudget);
    expect(overBudget).toEqual([]);
  });
});
