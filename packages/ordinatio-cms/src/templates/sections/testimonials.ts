// ===========================================
// CMS TEMPLATES — TESTIMONIALS SECTION
// ===========================================
// Harvey.ai style: large photo left, quote
// right. Two-column layout on desktop,
// stacked on mobile.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

// ----- CSS -----

const testimonialsCSS = `/* === Testimonials — photo + quote (Harvey.ai style) === */
.ocms-testimonials__section {
  background: var(--color-surface); padding: 128px 0 64px; /* pt-xl pb-lg (asymmetric) */
}
.ocms-testimonial {
  display: grid; grid-template-columns: 1fr 1.2fr;
  gap: 64px; align-items: center;
  max-width: 1000px; margin: 0 auto;
  padding: 0 32px;
}
.ocms-testimonial + .ocms-testimonial {
  margin-top: 128px; /* xl */
}
.ocms-testimonial__photo {
  aspect-ratio: 3/4; overflow: hidden; max-height: 400px;
}
.ocms-testimonial__photo img {
  width: 100%; height: 100%; object-fit: cover;
}
.ocms-testimonial__photo--placeholder {
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  display: flex; align-items: center; justify-content: center;
  font-size: 4rem; font-weight: 700; color: rgba(255,255,255,0.15);
}
.ocms-testimonial__body { }
.ocms-testimonial__quote {
  font-size: 32px; line-height: 1.05;
  color: var(--color-text); font-weight: 400; font-style: italic;
  letter-spacing: -0.01em; margin-bottom: 32px;
}
.ocms-testimonial__name {
  font-weight: 700; font-size: 0.85rem; letter-spacing: 0.02em;
}
.ocms-testimonial__title {
  font-size: 0.8rem; color: var(--color-text-muted); font-weight: 300;
  margin-top: 0.25rem; font-style: italic;
}
@media (max-width: 768px) {
  .ocms-testimonial { grid-template-columns: 1fr; }
  .ocms-testimonial__photo { max-height: 400px; }
}
`;

// ----- Renderer -----

interface Testimonial {
  quote: string;
  name: string;
  title?: string;
  company?: string;
  avatarAssetId?: string;
  avatarUrl?: string;
}

function renderTestimonials(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const items = (d.items ?? []) as Testimonial[];
  const animationClass = resolveAnimationClass(ctx.props);

  const testimonialsHtml = items.map(t => {
    const avatarUrl = t.avatarUrl ? String(t.avatarUrl) : '';
    const avatarSrc = avatarUrl || (t.avatarAssetId ? ctx.resolveAsset(t.avatarAssetId) : '');

    return `
    <div class="ocms-testimonial${animationClass}">
      <div class="ocms-testimonial__photo ocms-slide-left${avatarSrc ? '' : ' ocms-testimonial__photo--placeholder'}">
        ${avatarSrc ? `<img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(t.name)}" loading="lazy" />` : escapeHtml(t.name.charAt(0))}
      </div>
      <div class="ocms-testimonial__body ocms-slide-right">
        <blockquote class="ocms-testimonial__quote">"${escapeHtml(t.quote)}"</blockquote>
        <div class="ocms-testimonial__name">${escapeHtml(t.name)}</div>
        ${t.title ? `<div class="ocms-testimonial__title">${escapeHtml(t.title)}${t.company ? `, ${escapeHtml(t.company)}` : ''}</div>` : ''}
      </div>
    </div>`;
  }).join('\n');

  return `<section class="ocms-testimonials__section">
  ${testimonialsHtml}
</section>`;
}

// ----- Metadata & Registration -----

const testimonialsMeta: SectionMeta = {
  id: 'testimonials', name: 'Testimonials',
  description: 'Photo + quote layout — large image left, quote right',
  category: 'social-proof', expectedDataSource: 'static',
  requiredProps: ['items'], optionalProps: ['heading', 'animation'],
};

registerSection(testimonialsMeta, renderTestimonials, testimonialsCSS);
