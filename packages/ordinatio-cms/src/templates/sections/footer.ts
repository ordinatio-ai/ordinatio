// ===========================================
// CMS TEMPLATES — FOOTER SECTION
// ===========================================
// Multi-column footer with link groups,
// social icons, and copyright notice.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';
import { getActiveTheme } from '../../themes/active';

const footerCSS = `/* === Footer === */
.ocms-footer {
  /* Fixed charcoal, the same dark used across the site, not the theme's primary colour. */
  background: rgb(33,35,37); color: rgba(255,255,255,0.8);
  /* Shrunk 2026-09-23 (Max, homepage: "make the footer smaller... small
     enough so i can see all four options of 'what do you want to do
     next' very clearly") — applied sitewide per Max's explicit choice
     (AskUserQuestion: this template is shared by all 22 real pages, not
     homepage-only; "shrink it everywhere" was the recommended and
     chosen option over forking a homepage-only variation). Was
     "64px 0 32px". */
  padding: 36px 0 20px;
  position: relative;
}
.ocms-footer::before {
  content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%);
  width: 80px; height: 3px; background: var(--color-accent); border-radius: 2px;
  opacity: 0.5;
}
.ocms-footer a { color: rgba(255,255,255,0.7); }
.ocms-footer a:hover { color: #fff; text-decoration: none; }
.ocms-footer__grid {
  display: grid;
  /* Was "1.4fr 1fr 1fr 2.4fr" (brand + up to 2 link columns + a wide
     track sized for the optional booking widget) — changed 2026-09-23
     (Max: "it should be its own section like you have Services and
     Company") when contact info became its own real 4th column
     (address/phone/email) instead of living inside the brand block.
     That 4th track used to sit empty on every real page today (no page
     configures the booking widget), so this doesn't remove any
     currently-visible content — it resizes the same track from
     booking-widget-width (2.4fr) down to a plain text column (1fr),
     matching Services/Company's own width. */
  grid-template-columns: 1.4fr 1fr 1fr 1fr;
  column-gap: 2.5rem;
  /* row-gap + margin-bottom both trimmed alongside the section padding
     above, same height-reduction pass. Were "2.5rem" / "2rem". */
  row-gap: 1.5rem;
  align-items: start;
  margin-bottom: 1.25rem;
}
@media (max-width: 1024px) {
  .ocms-footer__grid { grid-template-columns: 1fr 1fr; }
  .ocms-footer__booking-col { grid-column: 1 / -1; }
}
@media (max-width: 480px) {
  .ocms-footer__grid { grid-template-columns: 1fr; }
}
.ocms-footer__brand { }
.ocms-footer__brand-name {
  font-size: var(--type-h5, 1.25rem); font-weight: 700;
  color: #fff; margin-bottom: 0.5rem;
}
.ocms-footer__brand-desc {
  font-size: var(--type-body, 1rem); line-height: 1.5;
  max-width: 300px; opacity: 0.7;
}
/* Its own column now (2026-09-23), not nested under .brand — styled to
   match .ocms-footer__links exactly (same font-size/margin-bottom
   rhythm as the Services/Company columns) rather than inventing a
   visually-distinct treatment, even though its items are mixed content
   (plain address text + tel:/mailto: links) instead of all-links. */
.ocms-footer__contact {
  list-style: none; margin: 0; padding: 0;
}
.ocms-footer__contact li {
  font-size: var(--type-body, 1rem); line-height: 1.5;
  margin-bottom: 0.375rem; opacity: 0.7;
}
.ocms-footer__contact li:last-child { margin-bottom: 0; }
.ocms-footer__contact a { opacity: 1; }
.ocms-footer__col-title {
  font-size: var(--type-body, 1rem); font-weight: 600;
  color: #fff; margin-bottom: 0.75rem;
}
.ocms-footer__links { list-style: none; }
.ocms-footer__links li { margin-bottom: 0.375rem; }
.ocms-footer__links a { font-size: var(--type-body, 1rem); }
.ocms-footer__booking-col { }
.ocms-footer__booking-col-title {
  font-size: var(--type-body, 1rem); font-weight: 600;
  color: #fff; margin-bottom: 1rem;
}
.ocms-footer__booking-widget {
  overflow: hidden;
}
.ocms-footer__bottom {
  border-top: 1px solid rgba(255,255,255,0.1);
  padding-top: 1.25rem; display: flex;
  align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem;
}
.ocms-footer__copyright { font-size: var(--type-small, 0.875rem); opacity: 0.6; }
.ocms-footer__social { display: flex; gap: 1rem; }
.ocms-footer__social a {
  font-size: 1.125rem; opacity: 0.7; transition: opacity 0.15s;
}
.ocms-footer__social a:hover { opacity: 1; }
`;

interface FooterColumn {
  heading: string;
  links: Array<{ text: string; url: string }>;
}

interface SocialLink {
  platform: string;
  url: string;
  label?: string;
}

const SOCIAL_ICONS: Record<string, string> = {
  linkedin: 'in', twitter: '𝕏', facebook: 'f',
  instagram: '📷', youtube: '▶', github: '⌥',
};

// DISCLOSED, NOT FIXED (2026-09-23): the booking widget's own column
// used to be the only thing that could occupy the grid's 4th track. Now
// that Contact is also a real 4th-track column (see
// .ocms-footer__grid's own comment), a page that configures BOTH
// contact info AND the booking widget at once would render 5 real grid
// children against 4 declared tracks — nothing on this site does that
// today (contact info is live everywhere, the booking widget is
// configured nowhere), so a future page wanting both simultaneously
// needs this grid re-designed, not silently overloaded.
//
// The booking widget's host comes from the active theme, never from a page
// or section prop. Free-text content would let an editor (human or AI) point
// the site at any origin's script, and the host's Content-Security-Policy
// allowlists exactly one — a mismatch silently blocks the widget. A theme
// with no booking host renders the footer without the widget.

// A tel: URI needs a clean digit string, but the DISPLAYED text should
// stay exactly as the editor typed it (e.g. "555-010-0199 (call/text)" —
// a real, disclosed shipped value, see this section's own test file).
// Strips everything but digits, then assumes a bare 10-digit result is a
// US number and prepends +1 — a US-only assumption; a number that isn't
// 10 digits after stripping is left
// digits-only with no country code guessed, rather than guessing wrong.
function toTelHref(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `tel:+${digits.length === 10 ? `1${digits}` : digits}`;
}

function renderFooter(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const siteName = String(d.siteName ?? '');
  const description = d.description ? String(d.description) : '';
  const address = d.address ? String(d.address) : '';
  const phone = d.phone ? String(d.phone) : '';
  const email = d.email ? String(d.email) : '';
  const contactTitle = d.contactTitle ? String(d.contactTitle) : 'Contact';
  const columns = (d.columns ?? []) as FooterColumn[];
  const copyright = d.copyright ? String(d.copyright) : `© ${new Date().getFullYear()} ${siteName}. All rights reserved.`;
  const socialLinks = (d.socialLinks ?? []) as SocialLink[];
  const bookingTitle = d.bookingTitle ? String(d.bookingTitle) : '';
  const bookingTypeSlug = d.bookingTypeSlug ? String(d.bookingTypeSlug) : '';
  const animationClass = resolveAnimationClass(ctx.props);

  const contactColHtml = (address || phone || email) ? `
      <div>
        <div class="ocms-footer__col-title">${escapeHtml(contactTitle)}</div>
        <ul class="ocms-footer__contact">
          ${address ? `<li>${escapeHtml(address)}</li>` : ''}
          ${phone ? `<li><a href="${escapeHtml(toTelHref(phone))}">${escapeHtml(phone)}</a></li>` : ''}
          ${email ? `<li><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></li>` : ''}
        </ul>
      </div>` : '';

  const columnsHtml = columns.map(col => `
      <div>
        <div class="ocms-footer__col-title">${escapeHtml(col.heading)}</div>
        <ul class="ocms-footer__links">
          ${col.links.map(l => `<li><a href="${escapeHtml(safeHref(l.url))}">${escapeHtml(l.text)}</a></li>`).join('\n          ')}
        </ul>
      </div>`).join('\n');

  const socialHtml = socialLinks.map(s => {
    const icon = SOCIAL_ICONS[s.platform] ?? escapeHtml(s.platform);
    return `<a href="${escapeHtml(safeHref(s.url))}" aria-label="${escapeHtml(s.label ?? s.platform)}" target="_blank" rel="noopener">${icon}</a>`;
  }).join('\n        ');

  // activateTheme() only accepts a bare https origin here. Escaping as well
  // stops a value that arrived by another route from closing the tag.
  const bookingHost = getActiveTheme().integrations.bookingWidgetBaseUrl;
  const bookingWidgetBaseUrl = bookingHost ? escapeHtml(bookingHost) : '';
  const bookingColHtml = (bookingTitle && bookingTypeSlug && bookingWidgetBaseUrl) ? `
      <div class="ocms-footer__booking-col">
        <div class="ocms-footer__booking-col-title">${escapeHtml(bookingTitle)}</div>
        <div class="ocms-footer__booking-widget">
          <div id="ocms-footer-booking"></div>
        </div>
      </div>
      <script src="${bookingWidgetBaseUrl}/widget.js"></script>
      <script>
        window.OrdinatioBooking.init('#ocms-footer-booking', {
          typeSlug: '${escapeHtml(bookingTypeSlug)}',
          apiBaseUrl: '${bookingWidgetBaseUrl}',
          colorScheme: 'dark'
        });
      </script>` : '';

  return `<footer class="ocms-footer">
  <div class="ocms-container">
    <div class="ocms-footer__grid${animationClass}">
      <div class="ocms-footer__brand">
        <div class="ocms-footer__brand-name">${escapeHtml(siteName)}</div>
        ${description ? `<p class="ocms-footer__brand-desc">${escapeHtml(description)}</p>` : ''}
      </div>
      ${columnsHtml}${contactColHtml}${bookingColHtml}
    </div>
    <div class="ocms-footer__bottom">
      <div class="ocms-footer__copyright">${escapeHtml(copyright)}</div>
      ${socialHtml ? `<div class="ocms-footer__social">${socialHtml}</div>` : ''}
    </div>
  </div>
</footer>`;
}

const footerMeta: SectionMeta = {
  id: 'footer', name: 'Footer — Multi-Column',
  description: 'Multi-column footer with link groups, social icons, and copyright',
  category: 'navigation', expectedDataSource: 'static',
  requiredProps: ['siteName'], optionalProps: ['description', 'address', 'phone', 'email', 'contactTitle', 'columns', 'copyright', 'socialLinks', 'bookingTitle', 'bookingTypeSlug', 'animation'],
  // The bottom bar never takes a section transition.
  transitions: 'none',
};

registerSection(footerMeta, renderFooter, footerCSS);
