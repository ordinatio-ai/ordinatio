// ===========================================
// CHECK PERF BUDGETS — CLI entry point (Task #70)
// ===========================================
// Prints a per-template report and exits 1 if ANY registered template is
// over its critical-CSS or rendered-HTML budget (see
// ../src/templates/perf-budget.ts for the real measurement + per-template
// budget calibration). Invoked by scripts/perf-budget-gate.sh (repo root)
// via `pnpm exec tsx scripts/check-perf-budgets.ts` from this package's
// own directory — imports the presets module first so every template is
// actually registered before measuring (mirrors perf-budget.test.ts's own
// `import './presets'` requirement).
// ===========================================
// DEPENDS ON: ../src/templates/presets, ../src/templates/perf-budget
// USED BY: scripts/perf-budget-gate.sh (repo root)
// ===========================================

import '../src/templates/presets';
import { measureAllTemplates } from '../src/templates/perf-budget';

function formatBytes(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)}KB`;
}

const results = measureAllTemplates();
let anyOverBudget = false;

console.log('=== TEMPLATE PERF BUDGETS ===');
console.log();
for (const r of results) {
  const cssStatus = r.criticalCssOverBudget ? '✗' : '✓';
  const htmlStatus = r.htmlOverBudget ? '✗' : '✓';
  console.log(`${r.templateId}:`);
  console.log(`  ${cssStatus} critical CSS: ${formatBytes(r.criticalCssBytes)} / ${formatBytes(r.criticalCssBudgetBytes)} budget`);
  console.log(`  ${htmlStatus} HTML size:    ${formatBytes(r.htmlBytes)} / ${formatBytes(r.htmlBudgetBytes)} budget`);
  if (r.criticalCssOverBudget || r.htmlOverBudget) anyOverBudget = true;
}
console.log();

if (anyOverBudget) {
  console.log('RESULT: FAILED — one or more templates are over their perf budget.');
  console.log('Fix the template (trim/lazy-load CSS) or, if the growth is deliberate and');
  console.log('reviewed, widen that template\'s entry in TEMPLATE_BUDGETS');
  console.log('(packages/ordinatio-cms/src/templates/perf-budget.ts) with a documented reason.');
  process.exitCode = 1;
} else {
  console.log('RESULT: PASSED — every registered template is within its perf budget.');
}
