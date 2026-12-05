// ===========================================
// CMS TEMPLATES — ARTICLE SECTIONS
// ===========================================
// Two variants:
// - article-list: blog post grid
// - article-detail: full article content
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { sanitizeBodyHtml } from '../sanitize-body-html';
import { registerSection } from './types';
import { responsiveImage, escapeHtml, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';
import { resolveStaticField } from './shared/resolve-static-field';
import { deriveTagCounts, renderNotesChips, renderNotesSearch, renderFavoritesBox } from './shared/notes-sidebar';

import { articleCSS } from './article-css';

function renderArticleList(ctx: SectionContext): string {
  // `heading` uses resolveStaticField (see shared/resolve-static-field.ts)
  // rather than a bare `ctx.props.heading` or `(ctx.data ?? ctx.props).heading`
  // read: this section's `heading` field can legitimately arrive on EITHER
  // ctx.data (a freshly-added, uncustomized slot — SECTION_DEFAULTS writes
  // heading INTO the same object as the article list) OR ctx.props (a real
  // resolved `artifact_list` or a seed/editor-authored static dataSource
  // array, where ctx.data is a bare array and heading is a sibling prop).
  // A naive `ctx.props.heading`-only read was caught live 2026-10-05 on the
  // first real production use of this section (the /notes index page) as
  // silently never rendering a heading in either real array-shaped
  // configuration; a subsequent (also flawed) fix that dropped straight to
  // `ctx.props.heading` broke the THIRD configuration instead — see
  // resolve-static-field.ts's header for the full 3-case account.
  const heading = resolveStaticField(ctx.data, ctx.props, 'heading');
  const headingStr = heading ? String(heading) : '';

  // Support both a bare artifact_list/static-array dataSource (ctx.data IS
  // the array) and the SECTION_DEFAULTS object shape (ctx.data.items IS the
  // array, alongside the sibling `heading` field resolveStaticField reads
  // above) — an independent-review finding caught this as a genuine, live
  // gap: reading ONLY `Array.isArray(ctx.data)` left a freshly-added,
  // uncustomized slot rendering its heading with a permanently empty grid,
  // since ctx.data is a non-array OBJECT in that configuration and was
  // never checked for its own `.items` array.
  const articles: Array<Record<string, unknown>> = Array.isArray(ctx.data)
    ? ctx.data as Array<Record<string, unknown>>
    : (ctx.data && typeof ctx.data === 'object' && Array.isArray((ctx.data as Record<string, unknown>).items))
      ? (ctx.data as Record<string, unknown>).items as Array<Record<string, unknown>>
      : [];
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';
  // Reads ctx.props directly, never `d`/`ctx.data` — see resolve.ts's doc
  // comment: `animation` is a LOOK property, never overridable by data.
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = articles.map(a => {
    const title = String(a.title ?? 'Untitled');
    const slug = String(a.slug ?? '');
    const excerpt = String(a.excerpt ?? a.description ?? '');
    const date = a.publishedAt ? new Date(String(a.publishedAt)).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    const imageId = a.featuredImageId ? String(a.featuredImageId) : '';
    const imageSrc = imageId ? ctx.resolveAsset(imageId) : '';
    // A caller-supplied slug that's already a full site path (starts with
    // '/' — e.g. a static list of real CmsView pages at their own routes,
    // such as a curated "Related Reading" list pointing at real pages
    // elsewhere on the site) is used AS-IS; a bare slug (no leading
    // slash) still gets the /blog/ prefix this component has always
    // assumed. This is a defensive, conservative preservation of this
    // section's original behavior, not a confirmed real contract — no
    // `/blog/*` route exists anywhere on this site today. Unconditionally
    // prepending /blog/ broke every caller supplying a full path — caught
    // live 2026-10-05 alongside the heading bug above, on this exact
    // section's first real production use: /notes/pattern-making
    // (a real page) rendered as /blog//notes/pattern-making (a
    // 404, double-slash included).
    const url = slug.startsWith('/') ? slug : `/blog/${slug}`;

    return `
      <article class="ocms-article-card${reveal}${animationClass}">
        ${imageSrc ? `<div class="ocms-article-card__image"><a href="${escapeHtml(safeHref(url))}">${responsiveImage(imageSrc, title)}</a></div>` : ''}
        <div class="ocms-article-card__body">
          ${date ? `<div class="ocms-article-card__date">${date}</div>` : ''}
          <h3 class="ocms-article-card__title"><a href="${escapeHtml(safeHref(url))}">${escapeHtml(title)}</a></h3>
          ${excerpt ? `<p class="ocms-article-card__excerpt">${escapeHtml(excerpt.slice(0, 200))}</p>` : ''}
        </div>
      </article>`;
  }).join('\n');

  return `<section class="ocms-section">
  <div class="ocms-container">
    ${headingStr ? `<div class="ocms-article-list__header${reveal}"><h2>${escapeHtml(headingStr)}</h2></div>` : ''}
    <div class="ocms-grid ocms-grid--3">
      ${cardsHtml}
    </div>
  </div>
</section>`;
}

interface RelatedPostCandidate {
  slug: string;
  title: string;
  tags: string[];
  publishedAt?: string;
}

// Real tag-matched suggestions, not random/most-recent-only — a post
// with zero shared tags with the current one never appears, however
// recent. Ties (same shared-tag count) fall back to most recent first,
// matching this blog's own reverse-chronological convention elsewhere.
function deriveRelatedPosts(currentSlug: string, currentTags: string[], allPosts: RelatedPostCandidate[], limit = 3): RelatedPostCandidate[] {
  if (currentTags.length === 0) return [];
  return allPosts
    .filter(p => p.slug !== currentSlug)
    .map(p => ({ post: p, shared: p.tags.filter(t => currentTags.includes(t)).length }))
    .filter(p => p.shared > 0)
    .sort((a, b) => b.shared - a.shared || (b.post.publishedAt ?? '').localeCompare(a.post.publishedAt ?? ''))
    .slice(0, limit)
    .map(p => p.post);
}

function renderRelatedPosts(related: RelatedPostCandidate[]): string {
  if (related.length === 0) return '';
  return `<div class="ocms-article-related">
      <div class="ocms-article-related__heading">Related Posts</div>
      <ul class="ocms-article-related__list">
        ${related.map(p => {
          const date = p.publishedAt
            ? new Date(p.publishedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
            : '';
          return `<li><div class="ocms-article-related__item"><a class="ocms-article-related__link" href="${escapeHtml(safeHref(p.slug))}">
            <span class="ocms-article-related__title">${escapeHtml(p.title)}</span>
            ${date ? `<span class="ocms-article-related__meta">${date}</span>` : ''}
          </a></div></li>`;
        }).join('\n        ')}
      </ul>
    </div>`;
}

function renderArticleDetail(ctx: SectionContext): string {
  const a = (ctx.data ?? {}) as Record<string, unknown>;
  const title = String(a.title ?? 'Untitled');
  const bodyHtml = sanitizeBodyHtml(String(a.bodyHtml ?? a.body ?? ''));
  const date = a.publishedAt ? new Date(String(a.publishedAt)).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const author = a.authorName ? String(a.authorName) : '';
  const imageUrl = a.imageUrl ? String(a.imageUrl) : '';
  const imageAssetId = a.imageAssetId ? String(a.imageAssetId) : '';
  const heroId = a.featuredImageId ? String(a.featuredImageId) : '';
  const heroSrc = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '') || (heroId ? ctx.resolveAsset(heroId) : '');
  const animationClass = resolveAnimationClass(ctx.props);

  const articleHtml = `<div class="ocms-article-detail${animationClass}">
      <h1 class="ocms-article-detail__title">${escapeHtml(title)}</h1>
      <div class="ocms-article-detail__meta">
        ${[date, escapeHtml(author)].filter(Boolean).join(' · ')}
      </div>
      ${heroSrc ? `<div class="ocms-article-detail__hero">${responsiveImage(heroSrc, title, { lazy: false })}</div>` : ''}
      <div class="ocms-article-detail__body ocms-prose">
        ${bodyHtml}
      </div>
    </div>`;

  // Blog-post sidebar mode: only when the dataSource provides a real
  // `sidebar` object (today, only the /notes/{slug} pages do — see
  // the host seed script's seedBlogArticles()). Any other article-detail
  // use (e.g. the master-sections showcase's generic default) has no
  // sidebar data and keeps the plain centered layout, unchanged.
  const sidebar = a.sidebar && typeof a.sidebar === 'object' ? (a.sidebar as Record<string, unknown>) : null;
  if (!sidebar) {
    return `<article class="ocms-section">
  <div class="ocms-container">
    ${articleHtml}
  </div>
</article>`;
  }

  const introHeading = sidebar.introHeading ? String(sidebar.introHeading) : '';
  const introBody = sidebar.introBody ? sanitizeBodyHtml(String(sidebar.introBody)) : '';
  const favoritesHeading = sidebar.favoritesHeading ? String(sidebar.favoritesHeading) : 'Favorites';
  const favorites = Array.isArray(sidebar.favorites) ? (sidebar.favorites as Array<Record<string, unknown>>) : [];
  const favoriteLinksHeading = sidebar.favoriteLinksHeading ? String(sidebar.favoriteLinksHeading) : 'Favorite Links';
  const favoriteLinks = Array.isArray(sidebar.favoriteLinks) ? (sidebar.favoriteLinks as Array<Record<string, unknown>>) : [];
  // { slug, title, tags, publishedAt } for every post in the blog, baked
  // into each detail page's own dataSource at seed time (same static-
  // content convention this whole site already uses — see
  // the host's seed script) — real topic-chip counts AND real Related Posts
  // derived from real data, not guessed or hardcoded, even though this
  // page only shows ONE article.
  const posts = Array.isArray(sidebar.posts) ? (sidebar.posts as Array<Record<string, unknown>>) : [];
  const relatedCandidates: RelatedPostCandidate[] = posts.map(p => ({
    slug: String(p.slug ?? ''),
    title: String(p.title ?? 'Untitled'),
    tags: Array.isArray(p.tags) ? (p.tags as unknown[]).map(t => String(t).trim()).filter(Boolean) : [],
    publishedAt: p.publishedAt ? String(p.publishedAt) : undefined,
  }));

  const tagCounts = deriveTagCounts(posts);
  // 'link' mode: chips/search navigate back to /notes with the filter
  // applied (Max's explicit call) rather than filtering nothing in place
  // — there's no local list on a single-article page.
  const chipsHtml = renderNotesChips(tagCounts, posts.length, 'link');
  const searchBarHtml = renderNotesSearch('link');
  const favoritesHtml = renderFavoritesBox(favoritesHeading, favorites);
  const favoriteLinksHtml = renderFavoritesBox(favoriteLinksHeading, favoriteLinks);
  const favoritesColHtml = (searchBarHtml || favoritesHtml || favoriteLinksHtml)
    ? `<div class="ocms-notes-favorites-col">${searchBarHtml}${favoritesHtml}${favoriteLinksHtml}</div>`
    : '';

  // Real tag-matched suggestions (see deriveRelatedPosts), keyed off
  // THIS post's own slug/tags — looked up from the same posts list
  // rather than duplicated onto the article's own dataSource fields.
  const currentSlug = a.slug ? String(a.slug) : '';
  const currentTags = relatedCandidates.find(p => p.slug === currentSlug)?.tags ?? [];
  const relatedPostsHtml = renderRelatedPosts(deriveRelatedPosts(currentSlug, currentTags, relatedCandidates));

  return `<section class="ocms-article-blog-shell ocms-feature">
  <div class="ocms-article-blog-shell__inner">
    <div class="ocms-article-blog-layout">
      <div class="ocms-notes-sidebar">
        <div class="ocms-article-blog-intro">
          ${introHeading ? `<h2 class="ocms-article-blog-intro__heading">${escapeHtml(introHeading)}</h2>` : ''}
          ${introBody ? `<div class="ocms-article-blog-intro__body">${introBody}</div>` : ''}
        </div>
        ${chipsHtml}
      </div>
      <div class="ocms-article-blog-col">
        ${articleHtml}
        ${relatedPostsHtml}
      </div>
      ${favoritesColHtml}
    </div>
  </div>
</section>`;
}

const articleListMeta: SectionMeta = {
  id: 'article-list', name: 'Article List — Grid',
  description: 'Blog post grid with images, dates, and excerpts',
  category: 'content', expectedDataSource: 'artifact_list',
  requiredProps: [], optionalProps: ['heading', 'animation'],
};

const articleDetailMeta: SectionMeta = {
  id: 'article-detail', name: 'Article Detail',
  description: 'Full article display with hero image and prose styling',
  category: 'content', expectedDataSource: 'artifact',
  requiredProps: [], optionalProps: ['showAuthor', 'showDate', 'animation'],
};

registerSection(articleListMeta, renderArticleList, articleCSS);
registerSection(articleDetailMeta, renderArticleDetail, articleCSS);
