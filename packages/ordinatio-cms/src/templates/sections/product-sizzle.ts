// ===========================================
// CMS TEMPLATES — PRODUCT SIZZLE SECTION
// ===========================================
// Harvey.ai-inspired: staggered scroll-animated
// text (bold fades in first, then gray text),
// followed by a CSS auto-scrolling carousel.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const sizzleCSS = `/* === Product Sizzle === */
.ocms-sizzle {
  background: var(--color-surface); padding: 160px 0; /* 2xl */
  min-height: 120vh; min-height: 120dvh;
  display: flex; flex-direction: column; justify-content: center;
  /* overflow: clip, NOT hidden — .ocms-sizzle__intro (a descendant) now
     carries a scroll-driven entrance animation (Task #103); 'hidden' would
     make THIS element the animation-timeline: view() scroll-container
     source instead of the document (same class of bug fixed for
     .ocms-hero / .ocms-cta in Task #102). 'clip' preserves the identical
     visual clip without establishing a scroll container. Also fixes the
     same latent risk for .ocms-carousel/.ocms-sizzle__media's own
     pre-existing view()-timeline media-enter animation below, which sits
     inside this same ancestor. */
  overflow: clip;
}
.ocms-sizzle__intro {
  max-width: 680px; margin-bottom: 64px; /* lg — matches Harvey's text block width */
}

/* Text styling */
.ocms-sizzle__text {
  font-size: 32px; line-height: 1.1;
  letter-spacing: -0.01em;
}

/* Word-by-word scroll-driven reveal */
/* Use the large sizzle section as the timeline source */
.ocms-sizzle {
  view-timeline: --sizzle block;
}

@keyframes ocms-word-in {
  0% { opacity: 0; transform: translateY(20px); filter: blur(8px); }
  100% { opacity: 1; transform: translateY(0); filter: blur(0); }
}
.ocms-w {
  display: inline-block; opacity: 0; filter: blur(8px); transform: translateY(20px);
  animation: ocms-word-in ease-out both;
  animation-timeline: --sizzle;
}
.ocms-w--bold { font-weight: 600; color: var(--color-text); }
.ocms-w--light { font-weight: 400; color: var(--color-text-muted); }

/* Stagger each word — wider ranges for obvious animation */
/* Each word spans 20% of the scroll, staggered by 3% */
.ocms-w--0 { animation-range: entry 0% entry 20%; }
.ocms-w--1 { animation-range: entry 3% entry 23%; }
.ocms-w--2 { animation-range: entry 6% entry 26%; }
.ocms-w--3 { animation-range: entry 9% entry 29%; }
.ocms-w--4 { animation-range: entry 12% entry 32%; }
.ocms-w--5 { animation-range: entry 15% entry 35%; }
.ocms-w--6 { animation-range: entry 18% entry 38%; }
.ocms-w--7 { animation-range: entry 21% entry 41%; }
.ocms-w--8 { animation-range: entry 24% entry 44%; }
.ocms-w--9 { animation-range: entry 27% entry 47%; }
.ocms-w--10 { animation-range: entry 30% entry 50%; }
.ocms-w--11 { animation-range: entry 33% entry 53%; }
.ocms-w--12 { animation-range: entry 36% entry 56%; }
.ocms-w--13 { animation-range: entry 39% entry 59%; }
.ocms-w--14 { animation-range: entry 42% entry 62%; }
.ocms-w--15 { animation-range: entry 45% entry 65%; }
.ocms-w--16 { animation-range: entry 48% entry 68%; }
.ocms-w--17 { animation-range: entry 51% entry 71%; }
.ocms-w--18 { animation-range: entry 54% entry 74%; }
.ocms-w--19 { animation-range: entry 57% entry 77%; }
.ocms-w--20 { animation-range: entry 60% entry 80%; }
.ocms-w--21 { animation-range: entry 63% entry 83%; }
.ocms-w--22 { animation-range: entry 66% entry 86%; }
.ocms-w--23 { animation-range: entry 69% entry 89%; }
.ocms-w--24 { animation-range: entry 72% entry 92%; }
.ocms-w--25 { animation-range: entry 75% entry 95%; }
.ocms-w--26 { animation-range: entry 78% entry 98%; }
.ocms-w--27 { animation-range: entry 80% entry 100%; }
.ocms-w--28 { animation-range: entry 80% entry 100%; }
.ocms-w--29 { animation-range: entry 80% entry 100%; }
.ocms-w--30 { animation-range: entry 80% entry 100%; }
.ocms-w--31 { animation-range: entry 80% entry 100%; }
.ocms-w--32 { animation-range: entry 80% entry 100%; }
.ocms-w--33 { animation-range: entry 80% entry 100%; }
.ocms-w--34 { animation-range: entry 80% entry 100%; }
.ocms-w--35 { animation-range: entry 80% entry 100%; }

@supports not (animation-timeline: view()) {
  .ocms-w { animation: none; opacity: 1; transform: none; filter: none; }
}

/* CSS carousel — slow browse, fast zip, slow browse, fast zip */
@keyframes ocms-carousel-slide {
  /* Phase 1: slow browse (3 images over 15% of time) */
  0%    { transform: translateX(0); }
  15%   { transform: translateX(-6.25%); }
  /* Phase 2: FAST zip (8 images in 5% of time) */
  20%   { transform: translateX(-22.9%); }
  /* Phase 3: near stop, then slow browse (2 images over 15%) */
  22%   { transform: translateX(-23.3%); }
  37%   { transform: translateX(-27.5%); }
  /* Phase 4: FAST zip (8 images in 5%) */
  42%   { transform: translateX(-44.4%); }
  /* Phase 5: slow ease to loop reset */
  44%   { transform: translateX(-44.8%); }
  100%  { transform: translateX(-50%); }
}
.ocms-carousel {
  width: 100%; overflow: hidden; border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0,0,0,0.1);
  aspect-ratio: 16/9;
}
.ocms-carousel__track {
  display: flex; height: 100%; width: max-content;
  animation: ocms-carousel-slide 24s linear infinite;
}
.ocms-carousel:hover .ocms-carousel__track {
  animation-play-state: paused;
}
.ocms-carousel__slide {
  width: 600px; flex: 0 0 600px; height: 100%;
}
@media (max-width: 768px) {
  .ocms-carousel__slide { width: 85vw; flex: 0 0 85vw; }
}
.ocms-carousel__slide img {
  width: 100%; height: 100%; object-fit: cover; display: block;
}

/* Scroll-driven media scale-in */
@keyframes ocms-media-enter {
  from { opacity: 0.5; transform: scale(0.96); }
  to { opacity: 1; transform: scale(1); }
}
.ocms-carousel, .ocms-sizzle__media {
  animation: ocms-media-enter linear both;
  animation-timeline: view();
  animation-range: entry 0% entry 40%;
}
@supports not (animation-timeline: view()) {
  .ocms-carousel, .ocms-sizzle__media { animation: none; opacity: 1; transform: none; }
}

/* Single image fallback */
.ocms-sizzle__media {
  width: 100%; overflow: hidden; border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0,0,0,0.1);
}
.ocms-sizzle__media img { width: 100%; height: auto; display: block; }
.ocms-sizzle__media video { width: 100%; height: auto; display: block; }
`;

interface CarouselImage {
  url?: string;
  assetId?: string;
  alt?: string;
}

function renderProductSizzle(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const boldText = String(d.boldText ?? '');
  const lightText = String(d.lightText ?? '');
  const videoUrl = d.videoUrl ? String(d.videoUrl) : '';

  // Carousel images
  const images = (d.images ?? []) as CarouselImage[];
  const singleImageUrl = d.imageUrl ? String(d.imageUrl) : '';
  const singleAssetId = d.imageAssetId ? String(d.imageAssetId) : '';
  const singleSrc = singleImageUrl || (singleAssetId ? ctx.resolveAsset(singleAssetId) : '');
  const altText = String(d.altText ?? 'Product showcase');
  const animationClass = resolveAnimationClass(ctx.props);

  // Build media
  let mediaHtml = '';
  if (videoUrl) {
    mediaHtml = `<div class="ocms-sizzle__media"><video autoplay muted loop playsinline><source src="${escapeHtml(videoUrl)}" type="video/mp4" /></video></div>`;
  } else if (images.length >= 2) {
    // Duplicate images to create seamless infinite loop
    // Show 2 at a time on desktop, track is 2x the images so translateX(-50%) loops
    const allImages = [...images, ...images];
    const slidesHtml = allImages.map((img, i) => {
      const src = img.url || (img.assetId ? ctx.resolveAsset(img.assetId) : '');
      return src ? `<div class="ocms-carousel__slide"><img src="${escapeHtml(src)}" alt="${escapeHtml(img.alt ?? `Slide ${(i % images.length) + 1}`)}" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async" /></div>` : '';
    }).filter(Boolean).join('\n      ');

    mediaHtml = `<div class="ocms-carousel">
    <div class="ocms-carousel__track">
      ${slidesHtml}
    </div>
  </div>`;
  } else if (singleSrc) {
    mediaHtml = `<div class="ocms-sizzle__media"><img src="${escapeHtml(singleSrc)}" alt="${escapeHtml(altText)}" loading="lazy" decoding="async" /></div>`;
  }

  // Wrap each word in a span for word-by-word animation
  let wordIndex = 0;
  const wrapWords = (text: string, style: 'bold' | 'light'): string => {
    return text.split(/\s+/).filter(Boolean).map(word => {
      const i = wordIndex++;
      const cls = i <= 35 ? `ocms-w ocms-w--${style} ocms-w--${i}` : `ocms-w ocms-w--${style} ocms-w--35`;
      return `<span class="${cls}">${escapeHtml(word)}</span>`;
    }).join(' ');
  };

  const boldHtml = wrapWords(boldText, 'bold');
  const lightHtml = wrapWords(lightText, 'light');

  return `<section class="ocms-sizzle">
  <div class="ocms-container">
    <div class="ocms-sizzle__intro${animationClass}">
      <p class="ocms-sizzle__text">${boldHtml} ${lightHtml}</p>
    </div>
    ${mediaHtml}
  </div>
</section>`;
}

const sizzleMeta: SectionMeta = {
  id: 'product-sizzle', name: 'Product Sizzle',
  description: 'Staggered scroll-animated text + auto-scrolling image carousel',
  category: 'content', expectedDataSource: 'static',
  requiredProps: ['boldText'], optionalProps: ['lightText', 'images', 'imageUrl', 'imageAssetId', 'videoUrl', 'altText', 'animation'],
};

registerSection(sizzleMeta, renderProductSizzle, sizzleCSS);
