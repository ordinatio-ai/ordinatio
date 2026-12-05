// ===========================================
// INQUIRY FORM SECTION
// ===========================================
// A closing "inquire for availability" panel: a heading over a photo
// background and a small form (location dropdown, name, email, phone).
// The form is a plain HTML form posting to /api/cms/inquiry on the same
// origin — no script. The endpoint answers with a redirect back to
// `returnPath` carrying #inquiry-sent or #inquiry-error, and this section's
// CSS shows the matching message with :target. Bots are caught by a hidden
// honeypot field, not a visible puzzle.
//
// One per page: the message ids are fixed because the endpoint redirects to
// them by name.
// ===========================================
// DEPENDS ON: ../types, ./types, ../image-utils, ./shared/entrance-animation/resolve
// USED BY: presets/index.ts (registration side effect)
// ===========================================

import type { SectionContext } from '../types';
import { registerSection } from './types';
import { escapeHtml, sanitizeCssUrl } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

export const INQUIRY_FORM_ACTION = '/api/cms/inquiry';

const DEFAULT_LOCATIONS = ['Springfield', 'New York', 'Los Angeles', 'Somewhere else'];
const DEFAULT_SUBMIT = 'Inquire for Availability';
const DEFAULT_SUCCESS = 'Thank you. We have your inquiry and will be in touch shortly.';
const DEFAULT_ERROR = 'Something went wrong. Please check your details and try again.';

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

// The return path and anchor id end up in an attribute and a redirect, so
// they are cut down to the characters a real one needs. The endpoint
// re-validates the path itself.
function safePath(value: unknown): string {
  const v = typeof value === 'string' ? value : '';
  return /^\/[A-Za-z0-9\-_/]{0,119}$/.test(v) && !v.startsWith('//') ? v : '/';
}

function safeAnchor(value: unknown): string {
  const v = typeof value === 'string' ? value : '';
  return /^[a-z][a-z0-9-]{0,39}$/.test(v) ? v : 'inquire';
}

export function renderInquiryForm(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const heading = typeof d.heading === 'string' ? d.heading : '';
  const locations = Array.isArray(d.locations) && d.locations.length > 0
    ? (d.locations as unknown[]).filter((l): l is string => typeof l === 'string' && l.trim() !== '')
    : DEFAULT_LOCATIONS;

  const safeBg = sanitizeCssUrl(d.backgroundUrl ? String(d.backgroundUrl) : '');
  const style = safeBg ? ` style="--ocms-inq-bg: url('${safeBg}')"` : '';
  const animationClass = resolveAnimationClass(ctx.props);

  const options = locations.map((l) => `<option>${escapeHtml(l)}</option>`).join('');

  return `<section id="${safeAnchor(d.anchorId)}" class="ocms-inq${safeBg ? ' ocms-inq--has-bg' : ''}"${style}>
  ${safeBg ? '<div class="ocms-inq__overlay"></div>' : ''}
  ${heading ? `<div class="ocms-inq__intro"><h2 class="ocms-inq__heading">${escapeHtml(heading)}</h2></div>` : ''}
  <div class="ocms-inq__card${animationClass}">
    <form class="ocms-inq__form" method="post" action="${INQUIRY_FORM_ACTION}">
      <input type="hidden" name="returnTo" value="${escapeHtml(safePath(d.returnPath))}">
      <div class="ocms-inq__trap" aria-hidden="true"><label>Leave this empty<input type="text" name="hp_check" tabindex="-1" autocomplete="off"></label></div>
      <label class="ocms-inq__field"><span>Location</span><select name="location" required><option value="" selected disabled>Choose a location</option>${options}</select></label>
      <label class="ocms-inq__field"><span>Name</span><input type="text" name="name" autocomplete="name" required maxlength="120"></label>
      <label class="ocms-inq__field"><span>Email</span><input type="email" name="email" autocomplete="email" required maxlength="200"></label>
      <label class="ocms-inq__field"><span>Phone</span><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label>
      <button type="submit" class="ocms-inq__submit">${escapeHtml(text(d.submitText, DEFAULT_SUBMIT))}</button>
    </form>
    <p class="ocms-inq__thanks" id="inquiry-sent">${escapeHtml(text(d.successText, DEFAULT_SUCCESS))}</p>
    <p class="ocms-inq__error" id="inquiry-error">${escapeHtml(text(d.errorText, DEFAULT_ERROR))}</p>
  </div>
</section>`;
}

export const inquiryFormCSS = `
.ocms-inq { position: relative; padding: 96px 48px; background-color: rgb(33,35,37); color: rgb(243,240,236); }
.ocms-inq--has-bg { background-image: var(--ocms-inq-bg, none); background-size: cover; background-position: center; }
.ocms-inq__overlay { position: absolute; inset: 0; background: rgba(0,0,0,var(--ocms-inq-overlay, 0.6)); pointer-events: none; }
.ocms-inq__intro { position: relative; z-index: 1; max-width: 640px; margin: 0 auto 32px; text-align: center; }
.ocms-inq__heading { font-size: clamp(28px, 3vw, 42px); font-weight: 400; line-height: 1.05; letter-spacing: -0.02em; margin: 0; color: #fff; }
.ocms-inq__card { position: relative; z-index: 2; width: min(560px, 100%); margin: 0 auto; }
.ocms-inq__form {
  display: grid; gap: 14px; padding: 28px 36px;
  border: 1px solid rgba(255,255,255,0.35); background: rgba(20,22,24,0.55); backdrop-filter: blur(6px);
}
.ocms-inq__field { display: grid; gap: 2px; }
.ocms-inq__field span { font-size: 11px; font-weight: 500; letter-spacing: 0.16em; text-transform: uppercase; color: rgba(243,240,236,0.7); }
.ocms-inq__field input, .ocms-inq__field select {
  width: 100%; box-sizing: border-box; padding: 6px 0; font: inherit; font-size: 15px;
  color: rgb(243,240,236); background: transparent; border: 0; border-bottom: 1px solid rgba(243,240,236,0.45); border-radius: 0; outline: none;
  appearance: none; -webkit-appearance: none;
}
.ocms-inq__field select {
  background-image: linear-gradient(45deg, transparent 50%, rgba(243,240,236,0.8) 50%), linear-gradient(135deg, rgba(243,240,236,0.8) 50%, transparent 50%);
  background-position: calc(100% - 14px) 50%, calc(100% - 8px) 50%; background-size: 6px 6px, 6px 6px; background-repeat: no-repeat;
}
.ocms-inq__field select option { color: rgb(33,35,37); }
.ocms-inq__field input:focus, .ocms-inq__field select:focus { border-bottom-color: #fff; }
.ocms-inq__submit {
  margin-top: 4px; padding: 1rem 2rem; cursor: pointer; font: inherit; font-size: 11px; font-weight: 500;
  letter-spacing: 0.08em; text-transform: uppercase; color: rgb(33,35,37); background: #fff; border: 1px solid #fff;
  transition: background .2s, color .2s;
}
.ocms-inq__submit:hover { background: transparent; color: #fff; }
.ocms-inq__trap { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
.ocms-inq__thanks, .ocms-inq__error {
  display: none; margin: 0; padding: 36px; text-align: center; font-size: 18px; color: #fff;
  border: 1px solid rgba(255,255,255,0.35); background: rgba(20,22,24,0.55);
}
.ocms-inq__error { color: #ffd2cc; }
.ocms-inq__thanks:target, .ocms-inq__error:target { display: block; }
.ocms-inq__card:has(.ocms-inq__thanks:target) .ocms-inq__form { display: none; }
@media (max-width: 700px) {
  .ocms-inq { padding: 64px 20px; }
  .ocms-inq__form { padding: 24px 22px; }
}
`;

registerSection(
  {
    id: 'inquiry-form',
    name: 'Inquiry Form',
    description: 'Closing "inquire for availability" panel: a heading over a photo background and a no-script form (location dropdown, name, email, phone) that posts to /api/cms/inquiry. Bots are caught by a hidden honeypot field. The endpoint redirects back to returnPath with #inquiry-sent or #inquiry-error, which this section\'s CSS turns into a thank-you or error message. One per page.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: ['returnPath'],
    optionalProps: ['heading', 'locations', 'submitText', 'successText', 'errorText', 'anchorId', 'backgroundUrl', 'animation'],
  },
  renderInquiryForm,
  inquiryFormCSS,
);
