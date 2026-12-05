// ===========================================
// CMS TEMPLATES — STATS SECTION
// ===========================================
// Harvey.ai style: dark background, huge
// numbers with left-aligned labels, separated
// by horizontal lines.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const statsCSS = `/* === Stats — dark bg, huge numbers (Harvey.ai style) === */
.ocms-stats {
  background: var(--color-primary); color: #fff;
  padding: 128px 0; /* xl */
  min-height: 100vh; min-height: 100dvh;
  display: flex; flex-direction: column; justify-content: center;
  position: sticky; top: 0; z-index: 2;
}
.ocms-stats__header {
  margin-bottom: 64px; /* lg */
  max-width: 450px;
}
.ocms-stats__title {
  font-size: clamp(1.5rem, 2.5vw, 2rem); font-weight: 400;
  color: #fff; letter-spacing: 0.02em; line-height: 1.4;
  max-width: 500px;
}
.ocms-stats__list { }
.ocms-stats__item {
  display: grid; grid-template-columns: 1fr 1fr;
  align-items: baseline; gap: 32px;
  padding: 32px 0;
  border-top: 1px solid rgba(255,255,255,0.08);
}
.ocms-stats__label {
  font-size: clamp(0.8rem, 1vw, 0.9rem); font-weight: 300;
  color: rgba(255,255,255,0.6); letter-spacing: 0.03em;
}
.ocms-stats__value {
  font-size: clamp(2.5rem, 5vw, 4rem); font-weight: 300;
  color: #fff; letter-spacing: -0.02em; line-height: 1;
  text-align: right;
}
@media (max-width: 768px) {
  .ocms-stats__item { grid-template-columns: 1fr; gap: 0.5rem; }
  .ocms-stats__value { text-align: left; }
}
`;

interface StatItem {
  value: string;
  label: string;
}

function renderStats(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = d.heading ? String(d.heading) : '';
  const items = (d.items ?? []) as StatItem[];
  const animationClass = resolveAnimationClass(ctx.props);

  const statsHtml = items.map(item => `
    <div class="ocms-stats__item${animationClass}">
      <div class="ocms-stats__label">${escapeHtml(item.label)}</div>
      <div class="ocms-stats__value">${escapeHtml(item.value)}</div>
    </div>`).join('\n');

  return `<section class="ocms-stats">
  <div class="ocms-container">
    ${heading ? `<div class="ocms-stats__header"><h2 class="ocms-stats__title">${escapeHtml(heading)}</h2></div>` : ''}
    <div class="ocms-stats__list">
      ${statsHtml}
    </div>
  </div>
</section>`;
}

const statsMeta: SectionMeta = {
  id: 'stats-banner', name: 'Stats',
  description: 'Dark background with large numbers and labels — Harvey.ai style',
  category: 'social-proof', expectedDataSource: 'static',
  requiredProps: ['items'], optionalProps: ['heading', 'animation'],
};

registerSection(statsMeta, renderStats, statsCSS);
