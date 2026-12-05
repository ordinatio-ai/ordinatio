// ===========================================
// FAQ ASK-WIDGET — SHARED MARKUP (Task #113)
// ===========================================
// The no-JS ask-a-question widget's real `<form target="iframe">`/
// `<iframe>` structure — shared between EVERY FAQ-shaped section that
// wants it, not duplicated per section. First two callers:
// ../../faq.ts's `faq-accordion` (the plain-content-model FAQ, matching
// Task #111's own dashboard editor) and ../../feature-sections.ts's
// `faq-feature` (the reference-styled FAQ actually placed on the real
// homepage — found live, 2026-09-24: Task #113 was originally built and
// verified against `faq-accordion` alone, since that's the section
// Task #111's spec/dashboard editor targets, but the real homepage's FAQ
// slot uses `faq-feature`, a visually distinct sibling section with its own
// CSS class names and design system. Extracting the widget's STRUCTURE
// here (markup + iframe-name collision avoidance + escaping) while
// leaving VISUAL STYLING to each section's own CSS block avoids both
// duplicating the security-relevant parts (form target, iframe naming)
// AND forcing two visually distinct sections to share one look.
// ===========================================
// DEPENDS ON: ../../../types (SectionContext, type only)
// USED BY: ../../faq.ts, ../../feature-sections.ts
// ===========================================

import type { SectionContext } from '../../../types';

// The ask-widget's <iframe name="..."> / <form target="..."> pair must be
// unique per section instance — two FAQ sections on one page (or the same
// page rendered twice, e.g. a preview iframe) would otherwise collide on a
// literal shared name, with the second form's submission silently landing
// in the first section's reply frame. slotName is the one per-instance
// identifier SectionContext actually provides (see its own type — no
// organizationId, no instance id). Sanitized to [a-zA-Z0-9_-] only: safe
// to interpolate unquoted-attribute-adjacent without escapeHtml, and
// stable even if slotName itself is empty.
function sanitizeFrameId(slotName: string): string {
  const cleaned = slotName.replace(/[^a-zA-Z0-9_-]/g, '-');
  return cleaned.length > 0 ? cleaned : 'default';
}

// A real HTML form posting application/x-www-form-urlencoded to a fixed,
// org-agnostic route (SectionContext carries no organizationId — the
// route resolves it itself, see apps/web's _lib/resolve-org-and-match.ts
// header) which renders a full HTML reply document targeted at the named
// iframe below. Zero <script>, zero inline handlers — the browser's own
// form-target mechanism does the whole round trip. Class names use the
// `.ocms-faq-ask__*` namespace deliberately distinct from either caller
// section's OWN `.ocms-faq__*` accordion-item classes, so this shared
// block can never accidentally collide with (or be accidentally styled
// by) either section's existing rules — each caller supplies its own CSS
// for these classes, in its own visual idiom.
export function renderFaqAskWidget(ctx: SectionContext): string {
  const frameId = `ocms-faq-answer-frame-${sanitizeFrameId(ctx.slotName)}`;
  return `
    <div class="ocms-faq-ask">
      <h3 class="ocms-faq-ask__title">Still have a question?</h3>
      <form class="ocms-faq-ask__form" method="post" action="/api/cms/faq/ask" target="${frameId}">
        <input type="text" name="question" class="ocms-faq-ask__input" placeholder="Ask us anything..." maxlength="500" required>
        <button type="submit" class="ocms-faq-ask__button">Ask</button>
      </form>
      <!-- No sandbox attribute — a deliberate, considered omission
           (independent-review finding, Task #113 round 2), not an
           oversight: the reply document's real functional payload is its
           tel:/mailto: links (apps/web's render-reply.ts fallback contact
           block), and browser sandbox navigation restrictions on those
           special-scheme links are not consistently specified across
           engines the way http(s) navigation restrictions are — adding
           sandbox="" here risks silently breaking the exact links the
           fallback reply exists to offer, for a defense-in-depth gain
           already covered by the reply route's own tight CSP (no script,
           no external resource of any kind). -->
      <iframe name="${frameId}" id="${frameId}" class="ocms-faq-ask__frame" title="Answer to your question"></iframe>
    </div>`;
}
