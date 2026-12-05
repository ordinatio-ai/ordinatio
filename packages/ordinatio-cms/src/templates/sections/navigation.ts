// ===========================================
// CMS TEMPLATES — NAVIGATION SECTION
// ===========================================
// Sticky nav bar with blur backdrop, logo,
// links, CTA button, and CSS-only mobile
// hamburger menu (no JavaScript required).
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, safeHref, idSafe } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

// ----- CSS -----

const navigationCSS = `/* === Navigation === */
.ocms-nav {
  position: absolute; top: 0; left: 0; right: 0; z-index: 100;
  background: transparent;
  padding: 20px 20px 0;
}
.ocms-nav__container {
  width: 100%;
}
.ocms-nav__inner {
  display: flex; align-items: center; justify-content: space-between;
  min-height: 40px;
}
/* Font sizes bumped 11px -> 13px across logo/links/CTA (2026-09-19,
   Max: "increase the font size for everything in the nav... we really
   need to emphasize our CTA button there") — .ocms-nav__cta-link
   inherits this via its shared .ocms-nav__link base class, so no
   separate override is needed to keep it in step with the rest.
   .ocms-nav__inner's 40px minimum height still comfortably fits text at
   this size with its existing align-items:center. Mobile's own panel
   link size (.ocms-nav__panel .ocms-nav__link, further below) was
   deliberately left untouched — already 0.9rem (14.4px), larger than
   the OLD desktop size, and no mobile screenshot prompted this change. */
.ocms-nav__logo {
  font-size: 13px; font-weight: 700;
  text-decoration: none; display: flex; align-items: center; gap: 0.5rem;
  letter-spacing: 0.02em; text-transform: uppercase;
}
.ocms-nav__logo:hover { text-decoration: none; }
.ocms-nav__logo img { height: var(--ocms-nav-logo-height, 28px); width: auto; }
/* A tall, narrow mark beside text needs more height than a wordmark-width logo to stay legible. */
.ocms-nav__logo img:has(+ .ocms-nav__wordmark) { height: var(--ocms-nav-logo-height, 40px); }
.ocms-nav__wordmark { white-space: nowrap; }
.ocms-nav__links {
  display: flex; align-items: center;
  gap: 28px; list-style: none;
}
.ocms-nav__link {
  font-size: 13px; font-weight: 400; letter-spacing: 0.02em;
  text-transform: uppercase; text-decoration: none;
  transition: opacity 0.2s;
}
.ocms-nav__link:hover { opacity: 0.6; text-decoration: none; }
.ocms-nav__right { display: flex; align-items: center; }
/* Solid white fill (2026-09-18, Max: "make the CTA button in the nav
   white... we really need to emphasize our CTA button there") —
   was a transparent/outline button (white text, faint border, no fill)
   that only solidified on hover; now a permanently solid, high-contrast
   pill against the nav's own transparent/photo background. Inverts to
   an outline on hover, following this codebase's own established
   .ocms-btn--primary hover-inversion convention (filled by default,
   outline on hover — critical-css.ts; .ocms-btn--white is the OPPOSITE
   direction, outline-by-default, and is NOT the pattern this follows).
   color: var(--color-primary) matches that same convention (the
   site's theme-configurable dark brand color, not a hardcoded value).
   REAL BUG, found and fixed same day (WorldClass review, Architecture
   34/100): the selector below is deliberately ".ocms-nav
   .ocms-nav__cta-link", NOT the bare ".ocms-nav__cta-link" this was
   first written with. critical-css.ts's BASE_CSS (always emitted BEFORE
   any section's own CSS, see buildCriticalCSS) already declares
   ".ocms-nav .ocms-nav__link { color: #fff !important; }" at
   specificity (0,2,0) — the CTA link renders with BOTH ocms-nav__link
   AND ocms-nav__cta-link classes, so a bare ".ocms-nav__cta-link"
   selector (0,1,0) LOSES that specificity fight regardless of source
   order, leaving the base (non-hover) state white-text-on-white-
   background: fully invisible. Matching the colliding rule's own
   ".ocms-nav " ancestor-qualified shape brings this rule to the same
   (0,2,0) specificity, where the later source-order rule (this one)
   correctly wins. See navigation.test.ts's cascade-aware test, which
   composes BASE_CSS + this file's own CSS in real render order — the
   ONLY way this bug is actually mechanically caught; a test against
   this section's own CSS in isolation cannot see it. */
.ocms-nav .ocms-nav__cta-link {
  background: #fff !important;
  color: var(--color-primary) !important;
  border: 1px solid #fff !important;
  padding: 8px 16px; border-radius: 0;
}
.ocms-nav .ocms-nav__cta-link:hover {
  background: transparent !important;
  color: #fff !important;
  border-color: #fff !important;
  opacity: 1;
}

/* Mobile hamburger — pure CSS checkbox toggle */
.ocms-nav__toggle { display: none; }
.ocms-nav__hamburger {
  display: none; cursor: pointer; width: 24px; height: 18px;
  position: relative; z-index: 201; flex-shrink: 0;
}
.ocms-nav__hamburger span,
.ocms-nav__hamburger span::before,
.ocms-nav__hamburger span::after {
  display: block; width: 24px; height: 2px;
  background: #fff; border-radius: 1px;
  transition: transform 0.3s ease, opacity 0.3s ease, background 0.3s ease;
}
.ocms-nav__hamburger span { position: absolute; top: 8px; }
.ocms-nav__hamburger span::before { content: ''; position: absolute; top: -7px; }
.ocms-nav__hamburger span::after { content: ''; position: absolute; top: 7px; }

/* X animation */
.ocms-nav__toggle:checked + .ocms-nav__hamburger span { background: transparent; }
.ocms-nav__toggle:checked + .ocms-nav__hamburger span::before {
  top: 0; transform: rotate(45deg); background: var(--color-text);
}
.ocms-nav__toggle:checked + .ocms-nav__hamburger span::after {
  top: 0; transform: rotate(-45deg); background: var(--color-text);
}

/* Mobile slide-out panel */
.ocms-nav__panel {
  position: fixed; top: 0; right: 0; width: 100%; height: 100vh;
  background: var(--color-bg, #fff);
  transform: translateX(100%); transition: transform 0.35s ease;
  z-index: 200; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 2rem;
}
.ocms-nav__toggle:checked ~ .ocms-nav__panel { transform: translateX(0); }
.ocms-nav__panel .ocms-nav__links {
  flex-direction: column; gap: 1.75rem;
}
.ocms-nav__panel .ocms-nav__link {
  font-size: 0.9rem; letter-spacing: 0.2em; color: var(--color-text);
}
.ocms-nav__panel .ocms-btn { margin-top: 1rem; }

@media (min-width: 769px) {
  .ocms-nav__hamburger { display: none !important; }
  .ocms-nav__panel { display: none !important; }
}
@media (max-width: 768px) {
  .ocms-nav__inner {
    grid-template-columns: 1fr auto; gap: 0;
  }
  .ocms-nav__inner > .ocms-nav__links { display: none !important; }
  .ocms-nav__cta-wrap { display: none !important; }
  .ocms-nav__hamburger { display: block !important; }
}
`;

// ----- Renderer -----

const LOGO_HEIGHT_MIN = 16;
const LOGO_HEIGHT_MAX = 120;

interface NavLink {
  text: string;
  url: string;
}

function renderNavigation(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const siteName = String(d.siteName ?? '');
  const logoAssetId = d.logoAssetId ? String(d.logoAssetId) : '';
  const logoSrc = logoAssetId ? ctx.resolveAsset(logoAssetId) : '';
  const links = (d.links ?? []) as NavLink[];
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';

  const logoHeight = typeof d.logoHeight === 'number' && Number.isFinite(d.logoHeight)
    ? Math.min(LOGO_HEIGHT_MAX, Math.max(LOGO_HEIGHT_MIN, Math.round(d.logoHeight)))
    : null;
  const logoStyle = logoSrc && logoHeight !== null ? ` style="--ocms-nav-logo-height:${logoHeight}px"` : '';
  const showWordmark = d.showWordmark === true && logoSrc !== '';
  const logoHtml = !logoSrc
    ? escapeHtml(siteName)
    : showWordmark
      ? `<img src="${escapeHtml(logoSrc)}" alt="" /><span class="ocms-nav__wordmark">${escapeHtml(siteName)}</span>`
      : `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(siteName)}" />`;

  const linksHtml = links.map(link =>
    `<li><a href="${escapeHtml(safeHref(link.url))}" class="ocms-nav__link">${escapeHtml(link.text)}</a></li>`
  ).join('\n          ');

  const toggleId = `nav-toggle-${idSafe(ctx.slotName)}`;
  const animationClass = resolveAnimationClass(ctx.props);

  return `<nav class="ocms-nav" role="navigation" aria-label="Main">
  <div class="ocms-nav__container">
    <div class="ocms-nav__inner${animationClass}">
      <a href="/" class="ocms-nav__logo"${logoStyle}>${logoHtml}</a>
      <div class="ocms-nav__right">
        <ul class="ocms-nav__links">
          ${linksHtml}
          ${ctaText ? `<li><a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-nav__link ocms-nav__cta-link">${escapeHtml(ctaText)}</a></li>` : ''}
        </ul>
      </div>
      <input type="checkbox" id="${toggleId}" class="ocms-nav__toggle" aria-hidden="true" />
      <label for="${toggleId}" class="ocms-nav__hamburger" aria-label="Toggle menu"><span></span></label>
      <div class="ocms-nav__panel">
        <ul class="ocms-nav__links">
          ${linksHtml}
        </ul>
        ${ctaText ? `<a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ocms-btn--primary">${escapeHtml(ctaText)}</a>` : ''}
      </div>
    </div>
  </div>
</nav>`;
}

// ----- Metadata & Registration -----

const navigationMeta: SectionMeta = {
  id: 'navigation', name: 'Navigation Bar',
  description: 'Sticky nav with blur backdrop, logo, links, CTA, and CSS-only mobile hamburger',
  category: 'navigation', expectedDataSource: 'static',
  requiredProps: ['siteName'], optionalProps: ['logoAssetId', 'showWordmark', 'logoHeight', 'links', 'ctaText', 'ctaUrl', 'animation'],
  // The top bar never takes a section transition.
  transitions: 'none',
};

registerSection(navigationMeta, renderNavigation, navigationCSS);
