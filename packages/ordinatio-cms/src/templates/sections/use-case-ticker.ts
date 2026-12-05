// ===========================================
// CMS TEMPLATES — USE CASE TICKER SECTION
// ===========================================
// Clean 100vh section: left label, center
// auto-scrolling list, right CTA. Simple.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const tickerCSS = `/* === Use Case Ticker === */
.ocms-ticker {
  background: var(--color-surface);
  height: 100vh; height: 100dvh;
  display: flex; align-items: center;
  /* overflow: clip, NOT hidden — .ocms-ticker__inner (a direct child) now
     carries a scroll-driven entrance animation (Task #103); 'hidden' would
     make THIS element the animation-timeline: view() scroll-container
     source instead of the document (same class of bug fixed for
     .ocms-hero / .ocms-cta in Task #102). 'clip' preserves the identical
     visual clip without establishing a scroll container. */
  overflow: clip;
}
.ocms-ticker__inner {
  display: grid; grid-template-columns: 1fr 2fr 1fr;
  align-items: center;
  width: 83.33%; max-width: 1200px; margin: 0 auto;
}
.ocms-ticker__label-text {
  font-size: 20px; font-weight: 500;
  line-height: 1.3; color: var(--color-text);
}
.ocms-ticker__cta-wrap {
  display: flex; justify-content: flex-end;
}
.ocms-ticker__list-wrap {
  position: relative; height: 70vh; overflow: hidden;
  mask-image: linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%);
}
@keyframes ocms-ticker-scroll {
  0% { transform: translateY(0); }
  100% { transform: translateY(-50%); }
}
.ocms-ticker__list {
  display: flex; flex-direction: column; align-items: center;
  gap: 4px;
  animation: ocms-ticker-scroll 15s linear infinite;
}
.ocms-ticker__list:hover {
  animation-play-state: paused;
}
.ocms-ticker__item {
  font-size: 48px; font-weight: 400;
  letter-spacing: -0.01em; line-height: 1.2;
  color: var(--color-text); opacity: 0.7;
  flex-shrink: 0; padding: 4px 0;
  white-space: nowrap; text-align: center;
  text-decoration: none;
  transition: opacity 0.2s, color 0.2s;
}
a.ocms-ticker__item:hover {
  opacity: 1; color: var(--color-accent); text-decoration: none;
}
@media (max-width: 768px) {
  .ocms-ticker__inner { grid-template-columns: 1fr; gap: 32px; text-align: center; }
  .ocms-ticker__cta-wrap { justify-content: center; }
  .ocms-ticker__list-wrap { height: 50vh; }
  .ocms-ticker__item { font-size: 32px; }
}
`;

function renderUseCaseTicker(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const label = String(d.label ?? '');
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  const items = (d.items ?? []) as Array<string | { text: string; url?: string }>;
  const animationClass = resolveAnimationClass(ctx.props);

  // Duplicate for seamless loop
  const allItems = [...items, ...items];

  const itemsHtml = allItems.map(item => {
    const isObj = typeof item === 'object' && item !== null;
    const text = isObj ? String((item as Record<string, unknown>).text ?? '') : String(item);
    const url = isObj ? String((item as Record<string, unknown>).url ?? '') : '';
    if (url) {
      return `<a href="${escapeHtml(safeHref(url))}" class="ocms-ticker__item">${escapeHtml(text)}</a>`;
    }
    return `<div class="ocms-ticker__item">${escapeHtml(text)}</div>`;
  }).join('\n      ');

  return `<section class="ocms-ticker">
  <div class="ocms-ticker__inner${animationClass}">
    <div class="ocms-ticker__label">
      <p class="ocms-ticker__label-text">${escapeHtml(label)}</p>
    </div>
    <div class="ocms-ticker__list-wrap">
      <div class="ocms-ticker__list">
        ${itemsHtml}
      </div>
    </div>
    <div class="ocms-ticker__cta-wrap">
      ${ctaText ? `<a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ocms-btn--secondary">${escapeHtml(ctaText)}</a>` : ''}
    </div>
  </div>
</section>`;
}

const tickerMeta: SectionMeta = {
  id: 'use-case-ticker', name: 'Use Case Ticker',
  description: 'Auto-scrolling service list — 100vh, 3-column layout',
  category: 'content', expectedDataSource: 'static',
  requiredProps: ['label', 'items'], optionalProps: ['ctaText', 'ctaUrl', 'animation'],
};

registerSection(tickerMeta, renderUseCaseTicker, tickerCSS);
