// ===========================================
// CMS TEMPLATES — RICH TEXT SANITIZATION
// ===========================================
// Sanitizes rich-text HTML fields (currently: FaqEntry.answer) that are
// rendered raw into a server-built HTML string, not through React — so
// there is no JSX auto-escaping backstop and no Tiptap-schema backstop
// either. This is the actual security boundary, not a convenience:
//
// A field like FaqEntry.answer reaches a section's render function
// (sections/faq.ts, sections/feature-sections.ts) through TWO independent
// paths that do NOT share a sanitization point upstream:
//   1. The dedicated /api/cms/faq CRUD routes (apps/web) — these DO
//      sanitize at write time (apps/web/src/lib/sanitize.ts), so a
//      FaqEntry row's `answer` column is already clean HTML.
//   2. The GENERIC page-slot editor (e.g. FAQEditor, a plain multiline
//      textarea wired to a page's own section props) — a `faq-accordion`
//      or `faq-feature` section can be added to any page independently of
//      the FaqEntry table, and its `items[].answer` prop is written
//      through the generic CMS slots route, which has zero awareness of
//      FAQ-specific sanitization. Trusting `item.answer` as pre-sanitized
//      HTML at render time would have been a live, reachable stored-XSS
//      path through that second route — sanitizing HERE, at the one
//      place both paths converge, closes it regardless of which route an
//      answer arrived through.
//
// This allowlist is DELIBERATELY NARROWER than apps/web/src/lib/sanitize.ts's
// own SANITIZE_CONFIG (which additionally allows headings, blockquote, hr,
// tables, and a wildcard class/id/style/title on every tag). It is NOT a
// mirror of that config — an earlier version of this comment claimed it was,
// which was false and, worse, actively dangerous: apps/web's shared
// RichTextEditor (Tiptap) exposes toolbar buttons for Heading/Blockquote/HR/
// Color/Alignment by default, none of which this allowlist lets through, so
// an owner clicking any of them would see it work correctly in the dashboard
// (Tiptap re-parses raw HTML) and then watch it silently vanish on the real
// public page (independent review, both Architecture and Vibes passes,
// caught this as the SAME root-cause finding). Fixed at the SOURCE, not by
// widening this allowlist to chase parity: apps/web/src/components/editor's
// `simple` mode (EditorProps.simple, threaded through rich-text-editor.tsx
// and editor-toolbar.tsx) removes exactly those buttons — and skips
// registering their Tiptap extensions at all — for both real UI paths that
// write FaqEntry.answer-shaped content (faq-entry-dialog.tsx, FAQEditor in
// remaining-editors.tsx). So this allowlist and `simple` mode's producible
// tag set are now two independent descriptions of the SAME intended
// contract: p/br/b/i/u/s/strong/em/ul/ol/li/a/img, nothing else. Widening
// this allowlist instead would have required allowing a raw, unfiltered
// `style` attribute (for Color/Alignment) — a real widening this codebase
// has already built a dedicated CSS-value sanitizer to guard against
// elsewhere (packages/ordinatio-email's sanitizeCss pipeline); this file
// deliberately never takes on that same risk.
//
// Exported from @ordinatio/cms's public barrel (src/index.ts) so apps/web's
// render-reply.ts (the ask-widget's iframe reply — a THIRD render surface
// for this same field) can sanitize with this exact same function instead
// of its own, broader sanitizeHtml — closing a real cross-surface
// inconsistency the same independent review found (an answer rendering with
// different fidelity depending on whether a visitor saw it via the FAQ
// accordion or the ask-widget).
//
// DISCLOSED, NOT FIXED (residual, narrower than before): a technical user
// could still use RichTextEditor's own "Toggle HTML source" button (kept
// available even in `simple` mode — it's a plain textarea, not a Tiptap
// toolbar action) to hand-type a tag outside this allowlist. That content
// still gets correctly stripped here at render time; the only change from
// "the toolbar lied" is that this is now a deliberate power-user escape
// hatch, not something the ordinary WYSIWYG buttons can silently trigger.
//
// DISCLOSED, NOT FIXED (pre-existing, unrelated to this file): the generic
// JSON-fallback slot editor (any section, including `faq-feature`, with no
// dedicated editor registered — see section-editors/index.tsx) could still
// feed a raw literal "<" here, since it bypasses RichTextEditor's own
// entity-encoding serializer entirely. That is an existing, pre-existing-
// class risk shared by every other section whose fields are trusted as HTML
// at render time (e.g. text-block's `content`), not something specific to
// or newly introduced by this file.
// ===========================================

import sanitize from 'sanitize-html';

const RICH_TEXT_SANITIZE_CONFIG: sanitize.IOptions = {
  allowedTags: [
    'p', 'br', 'b', 'i', 'u', 's', 'strong', 'em',
    'ul', 'ol', 'li',
    'a', 'img',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  transformTags: {
    a: sanitize.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
  },
};

/**
 * Sanitize a rich-text field before it is interpolated, unescaped, into a
 * server-rendered HTML string. Strips everything outside the allowlist
 * above (scripts, event handlers, iframes, style/class-based tricks) and
 * neutralizes any javascript:/data: value that slips into a src/href
 * attribute — same belt-and-suspenders pass apps/web's sanitizeHtml uses.
 */
export function sanitizeRichText(html: string): string {
  if (!html) return '';
  let clean = sanitize(html, RICH_TEXT_SANITIZE_CONFIG);
  clean = clean.replace(/\s(src|href)=["']?(javascript:|data:)[^"'\s>]*/gi, '');
  return clean;
}
