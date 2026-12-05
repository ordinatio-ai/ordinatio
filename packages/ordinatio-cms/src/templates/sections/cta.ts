// ===========================================
// CMS TEMPLATES — CALL-TO-ACTION SECTION
// ===========================================
// Centered CTA banner with gradient background,
// heading, body text, and prominent button.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const ctaCSS = `/* === CTA Section === */
.ocms-cta {
  background: linear-gradient(160deg, var(--color-primary) 0%, var(--color-secondary) 100%);
  color: #fff; text-align: center; position: relative;
  /* overflow: clip, NOT hidden — visually clips the ::before gradient the
     same way, but unlike \`hidden\` it does not establish a scroll container,
     which would otherwise become the default source for any descendant's
     \`animation-timeline: view()\` (cta-centered's entrance animation)
     instead of the document — confirmed via a real-browser Playwright
     experiment: with \`hidden\` the animated child was already fully
     visible before any scroll ever happened. */
  overflow: clip;
  padding: 128px 0; /* xl */
  min-height: 100vh; min-height: 100dvh;
  display: flex; flex-direction: column; justify-content: center;
  position: sticky; top: 0; z-index: 3;
}
.ocms-cta::before {
  content: ''; position: absolute; inset: 0;
  background:
    radial-gradient(ellipse 600px 400px at 20% 50%, rgba(255,255,255,0.04) 0%, transparent 100%),
    radial-gradient(ellipse 400px 600px at 80% 30%, color-mix(in srgb, var(--color-accent) 5%, transparent) 0%, transparent 100%);
  pointer-events: none;
}
.ocms-cta__inner { max-width: 550px; margin: 0 auto; position: relative; z-index: 1; }
.ocms-cta__heading {
  font-size: clamp(2rem, 4vw, 3.2rem); color: #fff; margin-bottom: 1.5rem;
  text-wrap: balance; letter-spacing: 0.04em; line-height: 1.1; font-weight: 400;
  text-transform: uppercase;
}
.ocms-cta__body {
  font-size: clamp(1rem, 1.3vw, 1.1rem); color: rgba(255,255,255,0.7);
  margin-bottom: 3rem; line-height: 1.8; font-weight: 300;
}
.ocms-cta__actions { display: flex; gap: 1.25rem; justify-content: center; flex-wrap: wrap; }
`;

function renderCTA(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = String(d.heading ?? 'Ready to get started?');
  const body = d.body ? String(d.body) : '';
  const ctaText = String(d.ctaText ?? 'Get Started');
  const ctaUrl = String(d.ctaUrl ?? '#');
  const secondaryCtaText = d.secondaryCtaText ? String(d.secondaryCtaText) : '';
  const secondaryCtaUrl = d.secondaryCtaUrl ? String(d.secondaryCtaUrl) : '#';
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  // Coexists safely with `reveal` above — see resolveAnimationClass's own
  // doc comment for why.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-section ocms-cta">
  <div class="ocms-container">
    <div class="ocms-cta__inner${reveal}${animationClass}">
      <h2 class="ocms-cta__heading">${escapeHtml(heading)}</h2>
      ${body ? `<p class="ocms-cta__body">${escapeHtml(body)}</p>` : ''}
      <div class="ocms-cta__actions">
        <a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-btn ocms-btn--white">${escapeHtml(ctaText)}</a>
        ${secondaryCtaText ? `<a href="${escapeHtml(safeHref(secondaryCtaUrl))}" class="ocms-btn ocms-btn--white-subtle">${escapeHtml(secondaryCtaText)}</a>` : ''}
      </div>
    </div>
  </div>
</section>`;
}

const ctaMeta: SectionMeta = {
  id: 'cta-centered', name: 'Call to Action — Centered',
  description: 'Gradient background CTA banner with heading, body, and button',
  category: 'conversion', expectedDataSource: 'static',
  requiredProps: ['heading'], optionalProps: ['body', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl', 'animation'],
};

registerSection(ctaMeta, renderCTA, ctaCSS);
