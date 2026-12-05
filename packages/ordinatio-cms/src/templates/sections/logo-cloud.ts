// ===========================================
// CMS TEMPLATES — LOGO CLOUD SECTION
// ===========================================
// Partner/client logos in a responsive row.
// Grayscale by default, color on hover.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const logoCloudCSS = `/* === Logo Cloud === */
.ocms-logos__header { text-align: center; margin-bottom: 2rem; }
.ocms-logos__title { font-size: var(--type-h5, 1.25rem); color: var(--color-text-muted, #6c757d); font-weight: 500; }
.ocms-logos__grid {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
  gap: clamp(2rem, 4vw, 4rem);
}
.ocms-logos__item {
  filter: grayscale(100%); opacity: 0.6;
  transition: filter 0.3s, opacity 0.3s;
}
.ocms-logos__item:hover { filter: grayscale(0%); opacity: 1; }
.ocms-logos__item img { height: 40px; width: auto; object-fit: contain; }
`;

interface LogoItem {
  // Prefer an uploaded asset (imageAssetId → resolveAsset). logoUrl is a
  // direct-URL fallback (same as the `awards` section) so a logo cloud can
  // render before any asset is uploaded — otherwise an unresolvable id
  // yields a broken <img>. An item with neither is skipped, not rendered
  // broken.
  imageAssetId?: string;
  logoUrl?: string;
  altText?: string;
  url?: string;
}

function renderLogoCloud(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = d.heading ? String(d.heading) : '';
  const items = (d.items ?? []) as LogoItem[];
  const animationClass = resolveAnimationClass(ctx.props);

  const logosHtml = items.map(item => {
    const src = item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : (item.logoUrl ?? '');
    if (!src) return '';
    const img = `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.altText ?? '')}" height="40" loading="lazy" decoding="async" />`;
    if (item.url) {
      return `<a href="${escapeHtml(safeHref(item.url))}" class="ocms-logos__item" target="_blank" rel="noopener">${img}</a>`;
    }
    return `<div class="ocms-logos__item">${img}</div>`;
  }).filter(Boolean).join('\n      ');

  return `<section class="ocms-section">
  <div class="ocms-container">
    ${heading ? `<div class="ocms-logos__header"><p class="ocms-logos__title">${escapeHtml(heading)}</p></div>` : ''}
    <div class="ocms-logos__grid${animationClass}">
      ${logosHtml}
    </div>
  </div>
</section>`;
}

const logoCloudMeta: SectionMeta = {
  id: 'logo-cloud', name: 'Logo Cloud',
  description: 'Partner/client logos — grayscale by default, color on hover. Each item takes an uploaded imageAssetId or a direct logoUrl.',
  category: 'social-proof', expectedDataSource: 'static',
  requiredProps: ['items'], optionalProps: ['heading', 'animation'],
};

registerSection(logoCloudMeta, renderLogoCloud, logoCloudCSS);
