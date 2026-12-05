// ===========================================
// CMS TEMPLATES — FEATURE SECTIONS
// ===========================================
// Two variants:
// - features-grid: 3-4 column cards
// - features-alternating: zig-zag text/image
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { responsiveImage, escapeHtml, sanitizeCssUrl, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

// ----- CSS -----

const featuresCSS = `/* === Feature Sections === */
.ocms-features__header { text-align: center; max-width: 600px; margin: 0 auto 4rem; }
.ocms-features__title {
  margin-bottom: 0; letter-spacing: 0.08em;
  font-size: clamp(1.8rem, 3vw, 2.5rem);
  text-transform: uppercase; font-weight: 400;
}
.ocms-features__subtitle {
  color: var(--color-text-muted); font-size: clamp(0.9rem, 1.2vw, 1rem); line-height: 1.8;
  margin-top: 1.5rem; font-weight: 300; letter-spacing: 0.02em;
}

/* Feature Grid */
.ocms-feature-card {
  padding: 2.5rem; border-radius: calc(var(--radius) * 1.5);
  background: var(--color-bg); position: relative;
  border: 1px solid rgba(0,0,0,0.05);
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}
.ocms-feature-card::before {
  content: ''; position: absolute; top: 0; left: 2rem; right: 2rem; height: 2px;
  background: linear-gradient(90deg, transparent, var(--color-accent), transparent);
  opacity: 0; transition: opacity 0.3s;
}
.ocms-feature-card:hover {
  transform: translateY(-8px);
  box-shadow: 0 25px 50px rgba(0,0,0,0.1);
}
.ocms-feature-card:hover::before { opacity: 1; }
.ocms-feature-card__icon {
  width: 56px; height: 56px; border-radius: 16px;
  background: linear-gradient(135deg, var(--color-accent), color-mix(in srgb, var(--color-accent) 70%, #000));
  color: #fff; display: flex; align-items: center; justify-content: center;
  font-size: 1.5rem; margin-bottom: 1.75rem;
  box-shadow: 0 4px 12px color-mix(in srgb, var(--color-accent) 30%, transparent);
}
.ocms-feature-card__title {
  font-size: clamp(1.15rem, 1.5vw, 1.3rem); margin-bottom: 0.75rem; font-weight: 700;
  letter-spacing: -0.01em;
}
.ocms-feature-card__desc {
  color: var(--color-text-muted); line-height: 1.75; font-size: 0.95rem; font-weight: 300;
}

/* Alternating Features — full-width image sections (full-bleed style) */
.ocms-feature-alt {
  position: relative; min-height: 100vh; min-height: 100dvh;
  display: flex; align-items: center; justify-content: center;
  text-align: center;
  /* overflow: clip, NOT hidden — .ocms-feature-alt__content (a direct
     child) carries a scroll-driven entrance animation; 'hidden' would make
     THIS element the animation-timeline: view() scroll-container source
     instead of the document (same class of bug fixed for .ocms-hero /
     .ocms-cta in Task #102 — see docs comment there). 'clip' preserves the
     identical visual clip without establishing a scroll container. */
  overflow: clip;
}
.ocms-feature-alt--has-image {
  background-image: var(--ocms-feature-alt-bg, none);
  background-size: cover; background-position: center;
}
.ocms-feature-alt__overlay {
  position: absolute; inset: 0; background: rgba(0,0,0,0.4);
  pointer-events: none;
}
.ocms-feature-alt__content {
  position: relative; z-index: 1;
  max-width: 500px; padding: 160px 32px;
}
.ocms-feature-alt__eyebrow {
  font-size: 0.65rem; font-weight: 500; text-transform: uppercase;
  letter-spacing: 0.25em; margin-bottom: 1.5rem;
}
.ocms-feature-alt--has-image .ocms-feature-alt__eyebrow { color: rgba(255,255,255,0.7); }
.ocms-feature-alt__title {
  font-size: 48px; margin-bottom: 20px;
  letter-spacing: -0.01em; line-height: 1.05; font-weight: 400;
}
.ocms-feature-alt--has-image .ocms-feature-alt__title { color: #fff; }
.ocms-feature-alt__desc {
  line-height: 1.5; font-size: 16px; font-weight: 400;
  max-width: 400px; margin: 0 auto 32px;
  letter-spacing: normal;
}
.ocms-feature-alt--has-image .ocms-feature-alt__desc { color: rgba(255,255,255,0.8); }
@media (max-width: 768px) {
  .ocms-feature-alt { min-height: 50vh; }
  .ocms-feature-alt__title { font-size: clamp(1.5rem, 7vw, 2.2rem); }
}
`;

// ----- Renderers -----

interface FeatureItem {
  icon?: string;
  title: string;
  description: string;
}

interface AlternatingItem {
  eyebrow?: string;
  title: string;
  description: string;
  imageAssetId?: string;
  imageUrl?: string;
  ctaText?: string;
  ctaUrl?: string;
}

function renderFeaturesGrid(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = d.heading ? String(d.heading) : '';
  const subtitle = d.subtitle ? String(d.subtitle) : '';
  const items = (d.items ?? []) as FeatureItem[];
  const columns = Number(d.columns ?? 3);
  const gridClass = columns >= 4 ? 'ocms-grid--4' : 'ocms-grid--3';
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  const surfaceBg = d.surface !== false ? ' ocms-section--surface' : '';
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = items.map(item => `
      <div class="ocms-feature-card${reveal}${animationClass}">
        ${item.icon ? `<div class="ocms-feature-card__icon">${escapeHtml(item.icon)}</div>` : ''}
        <h3 class="ocms-feature-card__title">${escapeHtml(item.title)}</h3>
        <p class="ocms-feature-card__desc">${escapeHtml(item.description)}</p>
      </div>`).join('\n');

  return `<section class="ocms-section${surfaceBg}">
  <div class="ocms-container">
    ${heading ? `<div class="ocms-features__header${reveal}">
      <h2 class="ocms-features__title">${escapeHtml(heading)}</h2>
      ${subtitle ? `<p class="ocms-features__subtitle">${escapeHtml(subtitle)}</p>` : ''}
    </div>` : ''}
    <div class="ocms-grid ${gridClass}">
      ${cardsHtml}
    </div>
  </div>
</section>`;
}

function renderFeaturesAlternating(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = d.heading ? String(d.heading) : '';
  const items = (d.items ?? []) as AlternatingItem[];
  const animationClass = resolveAnimationClass(ctx.props);

  // Each item becomes a full-width section
  const sectionsHtml = items.map(item => {
    const imgUrl = item.imageUrl ? String(item.imageUrl) : '';
    const imgSrc = imgUrl || (item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : '');
    const safeBg = sanitizeCssUrl(imgSrc);
    const hasImage = !!safeBg;
    const style = hasImage ? ` style="--ocms-feature-alt-bg: url('${safeBg}')"` : '';
    const ctaText = item.ctaText ? String(item.ctaText) : '';
    const ctaUrl = item.ctaUrl ? String(item.ctaUrl) : '#';

    // animationClass goes on the OUTER wrapper, not __content: __content already
    // carries the pre-existing hardcoded ocms-scale-in class, and CSS `animation`
    // shorthand does not layer — two animation-shorthand classes on the same
    // element mean whichever is declared LAST in critical-css.ts wins outright
    // (a real bug caught during this task's own review: slide-left/slide-right
    // would silently no-op, fade-up/fade-in would silently discard scale-in, and
    // 'none' would NOT actually disable the animation since ocms-anim-none has
    // no CSS rule of its own). Putting the new class on the outer element keeps
    // both animations real and independent, preserving every existing page's
    // scale-in look unchanged while making the new field genuinely functional.
    return `<div class="ocms-feature-alt${hasImage ? ' ocms-feature-alt--has-image' : ''}${animationClass}"${style}>
    ${hasImage ? '<div class="ocms-feature-alt__overlay"></div>' : ''}
    <div class="ocms-feature-alt__content ocms-scale-in">
      ${item.eyebrow ? `<p class="ocms-feature-alt__eyebrow">${escapeHtml(item.eyebrow)}</p>` : ''}
      <h3 class="ocms-feature-alt__title">${escapeHtml(item.title)}</h3>
      <p class="ocms-feature-alt__desc">${escapeHtml(item.description)}</p>
      ${ctaText ? `<a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ${hasImage ? 'ocms-btn--white' : 'ocms-btn--primary'}">${escapeHtml(ctaText)}</a>` : ''}
    </div>
  </div>`;
  }).join('\n\n');

  return sectionsHtml;
}

// ----- Metadata & Registration -----

const featuresGridMeta: SectionMeta = {
  id: 'features-grid', name: 'Features — Card Grid',
  description: '3-4 column feature cards with icons and hover lift',
  category: 'content', expectedDataSource: 'static',
  requiredProps: ['items'], optionalProps: ['heading', 'subtitle', 'columns', 'surface', 'animation'],
};

const featuresAlternatingMeta: SectionMeta = {
  id: 'features-alternating', name: 'Features — Alternating Rows',
  description: 'Zig-zag layout with text and image alternating sides',
  category: 'content', expectedDataSource: 'static',
  requiredProps: ['items'], optionalProps: ['heading', 'animation'],
};

registerSection(featuresGridMeta, renderFeaturesGrid, featuresCSS);
registerSection(featuresAlternatingMeta, renderFeaturesAlternating, featuresCSS);
