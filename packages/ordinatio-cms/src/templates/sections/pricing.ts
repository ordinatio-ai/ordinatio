// ===========================================
// CMS TEMPLATES — PRICING TABLE SECTION
// ===========================================
// Tiered pricing display with highlighted
// "popular" tier, feature checklists, and CTAs.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const pricingCSS = `/* === Pricing Table === */
.ocms-pricing__header { text-align: center; max-width: 600px; margin: 0 auto 3rem; }
.ocms-pricing__title { margin-bottom: 1rem; }
.ocms-pricing__subtitle { color: var(--color-text-muted, #6c757d); font-size: var(--type-h5, 1.25rem); }
.ocms-pricing-card {
  padding: 2.5rem 2rem; border-radius: var(--radius, 8px);
  background: var(--color-bg, #fff);
  border: 2px solid rgba(0,0,0,0.06);
  display: flex; flex-direction: column; text-align: center;
  transition: transform 0.2s;
}
.ocms-pricing-card:hover { transform: translateY(-4px); }
.ocms-pricing-card--popular {
  border-color: var(--color-accent, #e94560);
  position: relative; box-shadow: 0 12px 36px rgba(233,69,96,0.15);
}
.ocms-pricing-card__badge {
  position: absolute; top: -14px; left: 50%; transform: translateX(-50%);
  background: var(--color-accent, #e94560); color: #fff;
  padding: 0.25rem 1.25rem; border-radius: 999px;
  font-size: var(--type-small, 0.875rem); font-weight: 600;
}
.ocms-pricing-card__name {
  font-size: var(--type-h5, 1.25rem); font-weight: 600; margin-bottom: 0.5rem;
}
.ocms-pricing-card__price {
  font-size: var(--type-h1, 3rem); font-weight: 700; margin-bottom: 0.25rem;
}
.ocms-pricing-card__period {
  font-size: var(--type-small, 0.875rem); color: var(--color-text-muted, #6c757d); margin-bottom: 1.5rem;
}
.ocms-pricing-card__features {
  list-style: none; text-align: left; margin-bottom: 2rem; flex: 1;
}
.ocms-pricing-card__features li {
  padding: 0.5rem 0; border-bottom: 1px solid rgba(0,0,0,0.04);
  font-size: var(--type-body, 1rem); display: flex; align-items: center; gap: 0.5rem;
}
.ocms-pricing-card__features li::before {
  content: '✓'; color: var(--color-accent, #e94560); font-weight: 700;
}
.ocms-pricing-card__cta { margin-top: auto; }
`;

interface PricingTier {
  name: string;
  price: string;
  period?: string;
  features: string[];
  ctaText?: string;
  ctaUrl?: string;
  popular?: boolean;
}

function renderPricing(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = d.heading ? String(d.heading) : '';
  const subtitle = d.subtitle ? String(d.subtitle) : '';
  const tiers = (d.tiers ?? []) as PricingTier[];
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  const animationClass = resolveAnimationClass(ctx.props);

  const tiersHtml = tiers.map(tier => {
    const popularClass = tier.popular ? ' ocms-pricing-card--popular' : '';
    const btnClass = tier.popular ? 'ocms-btn--primary' : 'ocms-btn--secondary';
    const featuresHtml = tier.features.map(f => `<li>${escapeHtml(f)}</li>`).join('\n            ');

    return `
      <div class="ocms-pricing-card${popularClass}${reveal}${animationClass}">
        ${tier.popular ? '<div class="ocms-pricing-card__badge">Most Popular</div>' : ''}
        <div class="ocms-pricing-card__name">${escapeHtml(tier.name)}</div>
        <div class="ocms-pricing-card__price">${escapeHtml(tier.price)}</div>
        ${tier.period ? `<div class="ocms-pricing-card__period">${escapeHtml(tier.period)}</div>` : ''}
        <ul class="ocms-pricing-card__features">
            ${featuresHtml}
        </ul>
        <a href="${escapeHtml(safeHref(tier.ctaUrl ?? '#'))}" class="ocms-btn ${btnClass} ocms-pricing-card__cta">${escapeHtml(tier.ctaText ?? 'Get Started')}</a>
      </div>`;
  }).join('\n');

  return `<section class="ocms-section ocms-section--surface">
  <div class="ocms-container">
    ${heading ? `<div class="ocms-pricing__header${reveal}">
      <h2 class="ocms-pricing__title">${escapeHtml(heading)}</h2>
      ${subtitle ? `<p class="ocms-pricing__subtitle">${escapeHtml(subtitle)}</p>` : ''}
    </div>` : ''}
    <div class="ocms-grid ocms-grid--3">
      ${tiersHtml}
    </div>
  </div>
</section>`;
}

const pricingMeta: SectionMeta = {
  id: 'pricing-table', name: 'Pricing Table',
  description: 'Tiered pricing with highlighted popular tier and feature checklists',
  category: 'conversion', expectedDataSource: 'static',
  requiredProps: ['tiers'], optionalProps: ['heading', 'subtitle', 'animation'],
};

registerSection(pricingMeta, renderPricing, pricingCSS);
