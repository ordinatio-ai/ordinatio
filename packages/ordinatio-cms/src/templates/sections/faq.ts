// ===========================================
// CMS TEMPLATES — FAQ ACCORDION SECTION
// ===========================================
// Expandable FAQ list using CSS-only
// <details>/<summary> elements. No JavaScript.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { sanitizeBodyHtml } from '../sanitize-body-html';
import { registerSection } from './types';
import { escapeHtml } from '../image-utils';
import { sanitizeRichText } from '../sanitize-rich-text';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';
import { renderFaqAskWidget } from './shared/faq-ask-widget/render';
import { resolveStaticField } from './shared/resolve-static-field';

const faqCSS = `/* === FAQ Accordion === */
.ocms-faq__header { text-align: center; max-width: 600px; margin: 0 auto 3rem; }
.ocms-faq__title { margin-bottom: 1rem; }
.ocms-faq__list { max-width: 800px; margin: 0 auto; }
.ocms-faq__item {
  border-bottom: 1px solid rgba(0,0,0,0.08);
}
.ocms-faq__item summary {
  padding: 1.25rem 0; cursor: pointer; list-style: none;
  font-size: var(--type-h5, 1.25rem); font-weight: 600;
  display: flex; align-items: center; justify-content: space-between;
  color: var(--color-text, #1a1a2e);
}
.ocms-faq__item summary::-webkit-details-marker { display: none; }
.ocms-faq__item summary::after {
  content: '+'; font-size: 1.5rem; font-weight: 300;
  color: var(--color-accent, #e94560);
  transition: transform 0.2s;
}
.ocms-faq__item[open] summary::after { content: '−'; }
.ocms-faq__answer {
  padding: 0 0 1.25rem; color: var(--color-text-muted, #6c757d);
  line-height: 1.7; max-width: 90%;
}
/* The shared ask-widget (shared/faq-ask-widget/render.ts) uses its own
   .ocms-faq-ask__* (hyphenated) class namespace, deliberately distinct
   from this section's own .ocms-faq__* (double-underscore) accordion-
   item classes — see that file's own header comment for why (avoids any
   collision with feature-sections.ts's faq-feature sibling section, which
   ALSO calls this shared widget but has its own, visually different
   .ocms-faq__* accordion classes already in use). */
.ocms-faq-ask {
  max-width: 800px; margin: 3rem auto 0; text-align: center;
  padding-top: 2rem; border-top: 1px solid rgba(0,0,0,0.08);
}
.ocms-faq-ask__title {
  font-size: var(--type-h5, 1.25rem); margin-bottom: 1rem;
  color: var(--color-text, #1a1a2e);
}
.ocms-faq-ask__form { display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap; }
.ocms-faq-ask__input {
  flex: 1 1 320px; max-width: 420px; padding: 0.75rem 1rem;
  border: 1px solid rgba(0,0,0,0.15); border-radius: 4px;
  font-size: 1rem; color: var(--color-text, #1a1a2e);
}
.ocms-faq-ask__button {
  padding: 0.75rem 1.5rem; border: none; border-radius: 4px;
  background: var(--color-accent, #e94560); color: #fff;
  font-size: 1rem; font-weight: 600; cursor: pointer;
}
.ocms-faq-ask__button:hover { opacity: 0.9; }
/* Fixed height, not disclosed-and-accepted lightly (independent-review
   finding): the fallback reply (2 paragraphs + address/phone/email) can
   exceed 220px on narrow mobile widths with no visual cue that more
   content sits below the fold. A real iframe scrolls its own content by
   default with zero extra markup needed, so this is a genuine, low-severity
   cosmetic gap rather than a functional one — content is never truncated
   or lost, just not visually hinted at. Left as accepted debt rather than
   fixed here: a real fix (a fade/scroll-shadow cue) would need CSS INSIDE
   the reply document itself (render-reply.ts's own REPLY_CSS), since the
   parent page's stylesheet cannot reach into a cross-document iframe's
   content — worth a follow-up, not this task's blocking scope. */
.ocms-faq-ask__frame {
  display: block; width: 100%; max-width: 800px; height: 220px;
  margin: 1.5rem auto 0; border: 1px solid rgba(0,0,0,0.08); border-radius: 8px;
}
`;

interface FaqItem {
  question: string;
  answer: string;
}

function renderFaq(ctx: SectionContext): string {
  // `heading` uses resolveStaticField (see shared/resolve-static-field.ts),
  // not the `d.heading` read `d`'s own definition below uses for `items`:
  // whenever `ctx.data` resolves to a bare artifact_list ARRAY, `d` (below)
  // IS that array, and `d.heading` is always undefined — the exact bug
  // caught live in article.ts's sibling `renderArticleList` (see that
  // file's header comment for the full 3-case account). Previously masked
  // here by this field's own non-empty default string rather than a blank
  // heading, so a real `ctx.props.heading` override would have been
  // silently dropped whenever `ctx.data` was a real artifact_list array.
  const heading = resolveStaticField(ctx.data, ctx.props, 'heading');
  const headingStr = heading ? String(heading) : 'Frequently Asked Questions';
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  // Coexists safely with `reveal` above — see resolveAnimationClass's own
  // doc comment for why.
  const animationClass = resolveAnimationClass(ctx.props);

  // Support both static items and artifact_list data. The two sources have
  // DIFFERENT trust models for `answer`: `d.items`-sourced answers are
  // FaqEntry.answer (or a generic slot editor's freeform items[].answer
  // prop — see sanitizeRichText's own header for why both write paths
  // converge here) — real, owner-authored rich HTML (links, basic
  // formatting, images), sanitized rather than escaped, so a visitor sees
  // a working link instead of the literal text "<a href=...>". This
  // matches this exact field's OWN sanitized rendering on the ask-widget's
  // reply document (render-reply.ts's renderMatchedReply). artifact_list's
  // `bodyHtml` is a genuinely different, already-HTML data source by its
  // own field name and convention elsewhere in this package — left
  // unescaped, unchanged.
  let items: FaqItem[];
  if (Array.isArray(d.items)) {
    // String(...) coercion BEFORE sanitizing — independent-review finding:
    // `d.items` is only typed as FaqItem[] via an `as` cast on data that's
    // ultimately `unknown` (SectionContext.data/props), so a preview/editor
    // call site isn't guaranteed to match the real DB shape exactly.
    // Mirrors the artifact_list branch's own established String(...)
    // coercion below.
    items = (d.items as FaqItem[]).map(item => ({
      question: String(item.question ?? ''),
      answer: sanitizeRichText(String(item.answer ?? '')),
    }));
  } else if (Array.isArray(ctx.data)) {
    // artifact_list: each artifact has title + bodyHtml
    items = (ctx.data as Array<Record<string, unknown>>).map(a => ({
      question: String(a.title ?? ''),
      answer: sanitizeBodyHtml(String(a.bodyHtml ?? a.body ?? '')),
    }));
  } else {
    items = [];
  }

  const faqHtml = items.map(item => `
      <details class="ocms-faq__item">
        <summary>${escapeHtml(item.question)}</summary>
        <div class="ocms-faq__answer">${item.answer}</div>
      </details>`).join('\n');

  // The no-JS ask-a-question widget (Task #113) — real structure (form
  // target, iframe naming, escaping) shared with feature-sections.ts's
  // `faq-feature` sibling via ./shared/faq-ask-widget/render.ts; this
  // section supplies its own CSS styling above.
  const askWidgetHtml = renderFaqAskWidget(ctx);

  return `<section class="ocms-section ocms-section--surface">
  <div class="ocms-container">
    <div class="ocms-faq__header${reveal}${animationClass}">
      <h2 class="ocms-faq__title">${escapeHtml(headingStr)}</h2>
    </div>
    <div class="ocms-faq__list${reveal}${animationClass}">
      ${faqHtml}
    </div>
    ${askWidgetHtml}
  </div>
</section>`;
}

const faqMeta: SectionMeta = {
  id: 'faq-accordion', name: 'FAQ Accordion',
  description: 'Expandable FAQ list — pure CSS, no JavaScript required',
  category: 'content', expectedDataSource: 'static',
  requiredProps: [], optionalProps: ['heading', 'items', 'animation'],
  // People press the questions, so it only ever gets the plain section transitions.
  transitions: 'calm',
};

registerSection(faqMeta, renderFaq, faqCSS);
