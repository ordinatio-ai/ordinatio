// ===========================================
// CMS TEMPLATES — HERO SECTIONS
// ===========================================
// Three hero variants:
// - hero-split: text left, image right
// - hero-fullscreen: full viewport with overlay
// - hero-video: background video
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { responsiveImage, escapeHtml, sanitizeCssUrl, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

// ----- CSS -----

const heroCSS = `/* === Hero Sections === */
/* overflow: clip, NOT hidden — visually clips the same way, but unlike
   \`hidden\` it does not establish a scroll container, which would otherwise
   become the default source for any descendant's \`animation-timeline:
   view()\` (hero-split's entrance animation) instead of the document —
   confirmed via a real-browser Playwright experiment: with \`hidden\` the
   animated child was already fully visible before any scroll ever happened. */
.ocms-hero { position: relative; overflow: clip; }

/* Split Hero */
.ocms-hero-split {
  display: grid; grid-template-columns: 1fr 1fr;
  gap: clamp(3rem, 5vw, 5rem); align-items: center; min-height: 90vh;
}
@media (max-width: 768px) {
  .ocms-hero-split { grid-template-columns: 1fr; min-height: auto; padding: 4rem 0; }
  .ocms-hero-split__image { order: -1; }
}
.ocms-hero-split__text { max-width: 560px; }
.ocms-hero-split__eyebrow {
  display: inline-flex; align-items: center; gap: 0.5rem;
  font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.2em;
  color: var(--color-accent); margin-bottom: 2rem;
}
.ocms-hero-split__eyebrow::before {
  content: ''; width: 24px; height: 2px; background: var(--color-accent); border-radius: 1px;
}
.ocms-hero-split__heading {
  font-size: clamp(3rem, 5.5vw, 4.5rem); font-weight: 800;
  line-height: 1.04; margin-bottom: 1.75rem; text-wrap: balance;
  letter-spacing: -0.04em;
}
.ocms-hero-split__subheading {
  font-size: clamp(1.05rem, 1.3vw, 1.15rem); color: var(--color-text-muted);
  line-height: 1.8; margin-bottom: 2.5rem;
}
.ocms-hero-split__actions { display: flex; gap: 1rem; flex-wrap: wrap; }
.ocms-hero-split__image img {
  border-radius: calc(var(--radius) * 2);
  box-shadow: 0 30px 80px -15px rgba(0,0,0,0.25);
}

/* Fullscreen Hero */
/* Background image is provided via --ocms-hero-bg; when absent, the
   fallback in the var() call renders a rich gradient. Keeps the
   injection-safe render path identical to hero-diagonal / hero-fixed. */
/* overflow: clip, NOT hidden — see the .ocms-hero comment above for why:
   this is the ancestor of .ocms-hero-full__content, which now carries
   hero-fullscreen's own entrance-animation class (Task #103); \`hidden\`
   would silently redirect its \`animation-timeline: view()\` source away
   from the document, the same bug already found and fixed for
   .ocms-hero/.ocms-cta in Task #102. */
.ocms-hero-full {
  background-image: var(--ocms-hero-bg, linear-gradient(160deg, var(--color-primary) 0%, var(--color-secondary) 40%, var(--color-primary) 100%));
  background-size: cover; background-position: center;
  position: relative; min-height: 100vh; min-height: 100dvh;
  display: flex; align-items: center; justify-content: center;
  color: #fff; overflow: clip;
}
.ocms-hero-full__overlay { position: absolute; inset: 0; pointer-events: none; }
/* Tint only applied when a background image is set — keeps heading
   legible over photography without darkening a solid-color hero. */
.ocms-hero-full__overlay--tint { background: rgba(0,0,0,0.45); }
.ocms-hero-full__accent { display: none; }
.ocms-hero-full__content {
  position: relative; z-index: 2;
  width: 83.33%; max-width: 1200px;
  padding: 0;
}
.ocms-hero-full__heading {
  font-size: clamp(36px, 6vw, 72px); font-weight: 400;
  line-height: 1.05; margin-bottom: 20px;
  color: #fff; letter-spacing: -0.0125em;
}
.ocms-hero-full__subheading {
  font-size: 20px; color: rgba(255,255,255,0.65);
  margin-bottom: 32px; max-width: 440px;
  line-height: 1.3; font-weight: 400; letter-spacing: normal;
}
.ocms-hero-full__actions {
  display: flex; gap: 1rem; flex-wrap: wrap;
}
@media (max-width: 768px) {
  .ocms-hero-full__content { padding: 2rem 1.5rem; }
  /* Font-size handled by clamp in the base rule. */
  .ocms-hero-full__actions { flex-direction: column; }
  .ocms-hero-full__actions .ocms-btn { width: 100%; text-align: center; }
}

/* Video Hero */
/* overflow: clip, NOT hidden — see the .ocms-hero comment above for why:
   this is the ancestor of .ocms-hero-video__content, which now carries
   hero-video's own entrance-animation class (Task #103); \`hidden\` would
   silently redirect its \`animation-timeline: view()\` source away from
   the document, the same bug already found and fixed for
   .ocms-hero/.ocms-cta in Task #102. */
.ocms-hero-video {
  position: relative; min-height: 100vh; min-height: 100dvh;
  overflow: clip; color: #fff;
}
.ocms-hero-video__bg {
  position: absolute; inset: 0; z-index: 0; object-fit: cover; width: 100%; height: 100%;
}
.ocms-hero-video__overlay {
  position: absolute; inset: 0; z-index: 1;
  background: linear-gradient(135deg, rgba(26,26,46,0.85), rgba(22,33,62,0.65));
}
.ocms-hero-video__content {
  position: relative; z-index: 2; display: flex; align-items: center; justify-content: center;
  min-height: 100vh; text-align: center; padding: 2rem;
}
.ocms-hero-video__heading {
  font-size: clamp(3rem, 8vw, 6rem); font-weight: 800;
  line-height: 0.98; margin-bottom: 2rem; color: #fff;
  letter-spacing: -0.04em; text-shadow: 0 4px 60px rgba(0,0,0,0.3);
}
.ocms-hero-video__subheading {
  font-size: clamp(1.05rem, 1.5vw, 1.2rem); color: rgba(255,255,255,0.75);
  margin-bottom: 3rem; max-width: 580px; margin-left: auto; margin-right: auto;
  line-height: 1.8; font-weight: 300;
}
`;

// ----- Renderers -----

function renderHeroSplit(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = String(d.heading ?? 'Welcome');
  const subheading = String(d.subheading ?? '');
  const eyebrow = d.eyebrow ? String(d.eyebrow) : '';
  const ctaText = String(d.ctaText ?? 'Get Started');
  const ctaUrl = String(d.ctaUrl ?? '#');
  const secondaryCtaText = d.secondaryCtaText ? String(d.secondaryCtaText) : '';
  const secondaryCtaUrl = d.secondaryCtaUrl ? String(d.secondaryCtaUrl) : '#';
  const imageAssetId = d.imageAssetId ? String(d.imageAssetId) : '';
  const imageUrl = d.imageUrl ? String(d.imageUrl) : '';
  const imageSrc = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  // Coexists safely with `reveal` above — see resolveAnimationClass's own
  // doc comment for why (a real CSS Animation always wins over a static
  // same-property rule, verified via a real-browser test, not assumed).
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-section ocms-hero">
  <div class="ocms-container">
    <div class="ocms-hero-split">
      <div class="ocms-hero-split__text${reveal}${animationClass}">
        ${eyebrow ? `<span class="ocms-hero-split__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
        <h1 class="ocms-hero-split__heading">${escapeHtml(heading)}</h1>
        ${subheading ? `<p class="ocms-hero-split__subheading">${escapeHtml(subheading)}</p>` : ''}
        <div class="ocms-hero-split__actions">
          <a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ocms-btn--primary">${escapeHtml(ctaText)}</a>
          ${secondaryCtaText ? `<a href="${escapeHtml(safeHref(secondaryCtaUrl))}" class="ocms-btn ocms-btn--secondary">${escapeHtml(secondaryCtaText)}</a>` : ''}
        </div>
      </div>
      ${imageSrc ? `<div class="ocms-hero-split__image">${responsiveImage(imageSrc, heading, { lazy: false, width: 600, height: 500 })}</div>` : ''}
    </div>
  </div>
</section>`;
}

function renderHeroFullscreen(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = String(d.heading ?? 'Welcome');
  const subheading = String(d.subheading ?? '');
  const ctaText = String(d.ctaText ?? 'Get Started');
  const ctaUrl = String(d.ctaUrl ?? '#');
  const secondaryCtaText = d.secondaryCtaText ? String(d.secondaryCtaText) : '';
  const secondaryCtaUrl = d.secondaryCtaUrl ? String(d.secondaryCtaUrl) : '#';
  const bgAssetId = d.backgroundAssetId ? String(d.backgroundAssetId) : '';
  const bgUrl = d.backgroundUrl ? String(d.backgroundUrl) : '';
  const bgSrc = bgUrl || (bgAssetId ? ctx.resolveAsset(bgAssetId) : '');
  const safeBg = sanitizeCssUrl(bgSrc);
  const style = safeBg ? ` style="--ocms-hero-bg: url('${safeBg}')"` : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-full"${style}>
  <div class="ocms-hero-full__overlay${bgSrc ? ' ocms-hero-full__overlay--tint' : ''}"></div>
  <div class="ocms-hero-full__content${animationClass}">
    <h1 class="ocms-hero-full__heading">${escapeHtml(heading)}</h1>
    ${subheading ? `<p class="ocms-hero-full__subheading">${escapeHtml(subheading)}</p>` : ''}
    <div class="ocms-hero-full__actions">
      <a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ocms-btn--white">${escapeHtml(ctaText)}</a>
      ${secondaryCtaText ? `<a href="${escapeHtml(safeHref(secondaryCtaUrl))}" class="ocms-btn ocms-btn--white-subtle">${escapeHtml(secondaryCtaText)}</a>` : ''}
    </div>
  </div>
</section>`;
}

function renderHeroVideo(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = String(d.heading ?? 'Welcome');
  const subheading = String(d.subheading ?? '');
  const ctaText = String(d.ctaText ?? 'Get Started');
  const ctaUrl = String(d.ctaUrl ?? '#');
  const videoUrl = String(d.videoUrl ?? '');
  const posterAssetId = d.posterAssetId ? String(d.posterAssetId) : '';
  const posterSrc = posterAssetId ? ctx.resolveAsset(posterAssetId) : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-video">
  ${videoUrl ? `<video class="ocms-hero-video__bg" autoplay muted loop playsinline${posterSrc ? ` poster="${escapeHtml(posterSrc)}"` : ''}><source src="${escapeHtml(videoUrl)}" type="video/mp4" /></video>` : ''}
  <div class="ocms-hero-video__overlay"></div>
  <div class="ocms-hero-video__content${animationClass}">
    <div>
      <h1 class="ocms-hero-video__heading">${escapeHtml(heading)}</h1>
      ${subheading ? `<p class="ocms-hero-video__subheading">${escapeHtml(subheading)}</p>` : ''}
      <a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ocms-btn--white">${escapeHtml(ctaText)}</a>
    </div>
  </div>
</section>`;
}

// ----- Metadata -----

const heroSplitMeta: SectionMeta = {
  id: 'hero-split', name: 'Hero — Split Layout',
  description: 'Heading and CTA on the left, image on the right',
  category: 'hero', expectedDataSource: 'static',
  requiredProps: ['heading'], optionalProps: ['subheading', 'eyebrow', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl', 'imageAssetId', 'animation'],
};

const heroFullscreenMeta: SectionMeta = {
  id: 'hero-fullscreen', name: 'Hero — Fullscreen',
  description: 'Full-viewport hero with background image and gradient overlay',
  category: 'hero', expectedDataSource: 'static',
  requiredProps: ['heading'], optionalProps: ['subheading', 'ctaText', 'ctaUrl', 'backgroundAssetId', 'overlayColor', 'animation'],
};

const heroVideoMeta: SectionMeta = {
  id: 'hero-video', name: 'Hero — Video Background',
  description: 'Full-viewport hero with autoplay background video',
  category: 'hero', expectedDataSource: 'static',
  requiredProps: ['heading'], optionalProps: ['subheading', 'ctaText', 'ctaUrl', 'videoUrl', 'posterAssetId', 'animation'],
};

// ----- Register -----

registerSection(heroSplitMeta, renderHeroSplit, heroCSS);
registerSection(heroFullscreenMeta, renderHeroFullscreen, heroCSS);
registerSection(heroVideoMeta, renderHeroVideo, heroCSS);
