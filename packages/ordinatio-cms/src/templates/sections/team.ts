// ===========================================
// CMS TEMPLATES — TEAM GRID SECTION
// ===========================================
// Team member cards with photo, name, role,
// and optional social links.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { responsiveImage, escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const teamCSS = `/* === Team Grid === */
.ocms-team__header { text-align: center; max-width: 500px; margin: 0 auto 2.5rem; }
.ocms-team__header h2 {
  font-size: clamp(2rem, 3.5vw, 2.8rem); letter-spacing: -0.03em; margin-bottom: 0.75rem;
}
.ocms-team__subtitle {
  color: var(--color-text-muted);
  font-size: var(--type-h5);
  font-weight: 300;
}
.ocms-team-card__photo-initials {
  display: flex; align-items: center; justify-content: center;
  width: 100%; height: 100%;
  font-size: 3rem; font-weight: 700; color: #fff;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
}
.ocms-team-card {
  text-align: center; padding: 1rem 1rem;
  transition: transform 0.3s ease;
}
.ocms-team-card:hover { transform: translateY(-4px); }
.ocms-team-card__photo {
  width: 110px; height: 110px; border-radius: 50%;
  overflow: hidden; margin: 0 auto 1.5rem;
  box-shadow: 0 8px 30px rgba(0,0,0,0.1);
  border: 3px solid var(--color-bg);
  outline: 1px solid rgba(0,0,0,0.06);
}
.ocms-team-card__photo img { width: 100%; height: 100%; object-fit: cover; }
.ocms-team-card__name {
  font-size: 1.05rem; font-weight: 700; margin-bottom: 0.3rem; letter-spacing: -0.01em;
}
.ocms-team-card__role {
  color: var(--color-text-muted); font-size: 0.85rem; margin-bottom: 0.75rem; font-weight: 300;
}
.ocms-team-card__social { display: flex; gap: 0.75rem; justify-content: center; }
.ocms-team-card__social a {
  width: 32px; height: 32px; border-radius: 50%; display: flex;
  align-items: center; justify-content: center;
  color: var(--color-text-muted); font-size: 0.85rem;
  border: 1px solid rgba(0,0,0,0.08);
  transition: all 0.2s ease;
}
.ocms-team-card__social a:hover {
  color: var(--color-accent); border-color: var(--color-accent);
  text-decoration: none; transform: translateY(-2px);
}
`;

interface TeamMember {
  name: string;
  role: string;
  photoAssetId?: string;
  photoUrl?: string;
  linkedin?: string;
  twitter?: string;
  email?: string;
}

function renderTeam(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = d.heading ? String(d.heading) : '';
  const subtitle = d.subtitle ? String(d.subtitle) : '';
  const members = (d.items ?? d.members ?? []) as TeamMember[];
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = members.map(m => {
    const photoUrl = m.photoUrl ? String(m.photoUrl) : '';
    const photoSrc = photoUrl || (m.photoAssetId ? ctx.resolveAsset(m.photoAssetId) : '');
    const socialLinks: string[] = [];
    if (m.linkedin) socialLinks.push(`<a href="${escapeHtml(safeHref(m.linkedin))}" aria-label="LinkedIn">in</a>`);
    if (m.twitter) socialLinks.push(`<a href="${escapeHtml(safeHref(m.twitter))}" aria-label="Twitter">𝕏</a>`);
    if (m.email) socialLinks.push(`<a href="mailto:${escapeHtml(m.email)}" aria-label="Email">✉</a>`);

    return `
      <div class="ocms-team-card${reveal}${animationClass}">
        <div class="ocms-team-card__photo">${photoSrc ? responsiveImage(photoSrc, m.name, { width: 180, height: 180 }) : `<span class="ocms-team-card__photo-initials">${escapeHtml(m.name.split(' ').map(n => n[0]).join(''))}</span>`}</div>
        <div class="ocms-team-card__name">${escapeHtml(m.name)}</div>
        <div class="ocms-team-card__role">${escapeHtml(m.role)}</div>
        ${socialLinks.length > 0 ? `<div class="ocms-team-card__social">${socialLinks.join('')}</div>` : ''}
      </div>`;
  }).join('\n');

  return `<section class="ocms-section">
  <div class="ocms-container">
    ${heading ? `<div class="ocms-team__header${reveal}">
      <h2>${escapeHtml(heading)}</h2>
      ${subtitle ? `<p class="ocms-team__subtitle">${escapeHtml(subtitle)}</p>` : ''}
    </div>` : ''}
    <div class="ocms-grid ocms-grid--4">
      ${cardsHtml}
    </div>
  </div>
</section>`;
}

const teamMeta: SectionMeta = {
  id: 'team-grid', name: 'Team Grid',
  description: 'Team member cards with photos, roles, and social links',
  category: 'content', expectedDataSource: 'static',
  requiredProps: ['items'], optionalProps: ['heading', 'subtitle', 'animation'],
};

registerSection(teamMeta, renderTeam, teamCSS);
