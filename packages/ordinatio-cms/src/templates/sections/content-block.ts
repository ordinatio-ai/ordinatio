// ===========================================
// CMS TEMPLATES — CONTENT BLOCK SECTION
// ===========================================
// Generic rich text content section with
// prose styling. Used for docs, pages, and
// any freeform HTML content from artifacts.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { sanitizeBodyHtml } from '../sanitize-body-html';
import { registerSection } from './types';
import { escapeHtml } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

const contentBlockCSS = `/* === Content Block === */
.ocms-content-block__title { text-align: center; margin-bottom: 2rem; }
`;

function renderContentBlock(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;

  // Support artifact data (has bodyHtml) or static data (has content/html)
  let bodyHtml: string;
  let title: string | undefined;
  if (typeof d === 'object' && d !== null) {
    bodyHtml = sanitizeBodyHtml(String(d.bodyHtml ?? d.body ?? d.content ?? d.html ?? ''));
    title = d.title ? String(d.title) : undefined;
  } else {
    bodyHtml = sanitizeBodyHtml(String(d ?? ''));
    title = undefined;
  }

  const headingOverride = ctx.props.heading ? String(ctx.props.heading) : title;
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-section">
  <div class="ocms-container">
    ${headingOverride ? `<h2 class="ocms-content-block__title">${escapeHtml(headingOverride)}</h2>` : ''}
    <div class="ocms-prose${animationClass}">
      ${bodyHtml}
    </div>
  </div>
</section>`;
}

const contentBlockMeta: SectionMeta = {
  id: 'content-block', name: 'Content Block',
  description: 'Generic rich text content with prose styling',
  category: 'content', expectedDataSource: 'artifact',
  requiredProps: [], optionalProps: ['heading', 'animation'],
};

registerSection(contentBlockMeta, renderContentBlock, contentBlockCSS);
