// ===========================================
// CMS TEMPLATES — NOTES FEED
// ===========================================
// The /notes homepage: a personal, first-person intro (eyebrow/heading/
// rich-HTML body, same shape as text-asset's body) above a reverse-
// chronological post list, with a topic-chip bar derived entirely from
// each post's own `tags` (no hardcoded topic list — a brand-new tag on a
// future post automatically produces a new chip, per Max's explicit ask
// to "add more when they come up"). Filtering is a real client-side
// toggle (a plain inline <script>, matching this file's own footer.ts/
// custom-sections.ts precedent for section-scoped interactivity) rather
// than a server round-trip, so it reads instantly.
//
// Data shape: items come from the slot's dataSource (same 'static'
// resolution article-list already uses — see resolve-data-source.ts),
// each `{ title, slug, excerpt?, publishedAt, tags?: string[], imageUrl?,
// imageAssetId? }`. `tags` is optional per item; an untagged post always
// shows under "All" and simply never gets its own chip.
//
// Each post's image (when set) renders inline beside its text, in a
// fixed-size box cropped via object-fit:cover — Max: "put the pictures
// 'in-line' and we can have them being cut off; I think that will entice
// people to click on the blog posts." Deliberately NOT trying to show
// the whole photo; a partial, cropped glimpse is the point. The image
// itself is also a real link to the post (an extra, uncontroversial
// click target — distinct from the earlier decision that the post's own
// body/meta TEXT should never be wrapped in a link).
//
// A third column (same 200px width as the topic sidebar) holds a search
// box above one or two boxed link-lists — `favorites`/`favoritesHeading`
// and a second, distinct `favoriteLinks`/`favoriteLinksHeading` (e.g.
// "Favorites" vs "Favorite Links" to other blogs/sites) — each an
// editorial hand-curated list rendered from props (words, not dataSource:
// too short to need pagination/filtering machinery). The blog's own
// title/intro now lives in the LEFT column too, stacked above the topic
// chips, not full-width above the whole layout.
//
// The search box is a plain-text, client-side substring match against
// each post's own title+excerpt (baked into a `data-search` attribute at
// render time, never re-read from live DOM text) — same
// document.currentScript-scoped inline <script> as the topic-chip filter,
// combined with AND logic: a post must match both the active chip (if
// any) and the search query (if any) to stay visible.
//
// Post excerpts are plain text, blank-line-separated into real paragraphs
// ("the first couple paragraphs", not a single-line teaser) followed by a
// "Read More" affordance. Only the title and "Read More" are real links —
// the meta row and excerpt body are plain, non-interactive text, so hovering
// the post body itself never shows a pointer cursor or underline.
//
// Pagination (NOTES_PAGE_SIZE posts per page, Max: "I only want 10 blog
// posts showing up at a time... a cool drop shadow page picker") is the
// same client-side show/hide toggle as the tag/search filter — each post
// gets a baked-in data-page number at render time, and the picker's
// numbered buttons reuse the exact zine hard-shadow button look already
// established by the topic chips, not a new visual idiom. Deliberately
// scoped to the UNFILTERED view only: picking a tag or typing a search
// query shows every match at once and hides the picker — reconciling
// "page 3 of a live filtered subset" with a changing result count would
// be real, genuine complexity with no real payoff at today's scale (no
// single tag exceeds 10 posts yet); if/when a filtered result regularly
// exceeds a page, this is the seam to revisit, not a design already
// half-built for it.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { sanitizeBodyHtml } from '../sanitize-body-html';
import { registerSection } from './types';
import { escapeHtml, responsiveImage, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';
import { deriveTagCounts, renderNotesChips, renderNotesSearch, renderFavoritesBox } from './shared/notes-sidebar';

import { notesFeedCSS } from './notes-feed-css';

const NOTES_PAGE_SIZE = 10;

function renderNotesFeed(ctx: SectionContext): string {
  const props = ctx.props;
  const eyebrow = props.eyebrow ? String(props.eyebrow) : '';
  const heading = props.introHeading ? String(props.introHeading) : '';
  // Rich HTML, trusted like text-asset's `body` — never escaped.
  const introBody = props.introBody ? sanitizeBodyHtml(String(props.introBody)) : '';
  const favoritesHeading = props.favoritesHeading ? String(props.favoritesHeading) : 'Favorites';
  const favorites = Array.isArray(props.favorites) ? (props.favorites as Array<Record<string, unknown>>) : [];
  const favoriteLinksHeading = props.favoriteLinksHeading ? String(props.favoriteLinksHeading) : 'Favorite Links';
  const favoriteLinks = Array.isArray(props.favoriteLinks) ? (props.favoriteLinks as Array<Record<string, unknown>>) : [];
  const animationClass = resolveAnimationClass(props);
  // Matches article-list's own convention: the theme's scrollReveal flag
  // plus the section's chosen animation both apply per-row, not just once
  // on the section as a whole.
  const reveal = ctx.theme.effects.scrollReveal ? ' ocms-reveal' : '';

  const items = Array.isArray(ctx.data) ? (ctx.data as Array<Record<string, unknown>>) : [];

  const tagCounts = deriveTagCounts(items);
  const chipsHtml = renderNotesChips(tagCounts, items.length, 'filter');

  const postsHtml = items.map((item, index) => {
    const pageNumber = Math.floor(index / NOTES_PAGE_SIZE) + 1;
    const title = String(item.title ?? 'Untitled');
    const rawSlug = String(item.slug ?? '');
    const url = rawSlug.startsWith('/') ? rawSlug : `/notes/${rawSlug}`;
    // Plain-text excerpt, paragraphs separated by a blank line — split into
    // real <p> tags rather than one long run-on block, matching "the first
    // couple paragraphs" rather than a single-line teaser.
    const excerptParagraphs = String(item.excerpt ?? '')
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(Boolean);
    const publishedAt = item.publishedAt ? String(item.publishedAt) : '';
    const date = publishedAt
      ? new Date(publishedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : '';
    const itemTags = (Array.isArray(item.tags) ? (item.tags as unknown[]) : []).map(t => String(t).trim()).filter(Boolean);
    const dataTagsAttr = escapeHtml(itemTags.join(','));
    // Plain lowercase title+excerpt text for the client-side search box —
    // precomputed at render time so the filter script does a cheap
    // substring check against an attribute rather than re-reading and
    // re-normalizing live DOM text on every keystroke.
    const dataSearchAttr = escapeHtml(`${title} ${String(item.excerpt ?? '')}`.toLowerCase());

    const imageAssetId = item.imageAssetId ? String(item.imageAssetId) : '';
    const imageUrl = item.imageUrl ? String(item.imageUrl) : '';
    const imageSrc = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
    const imageHtml = imageSrc
      ? `<a class="ocms-notes-post__image" href="${escapeHtml(safeHref(url))}" aria-hidden="true" tabindex="-1">${responsiveImage(imageSrc, '', { sizes: '600px' })}</a>`
      : '';

    // Image sits IN the excerpt flow, after the first paragraph (Max:
    // "I would actually like the images to appear in the body of the
    // post... at least after the first paragraph"), not beside the text.
    // No paragraph at all (no excerpt) → falls back to right after the
    // title, since there's no "first paragraph" to anchor after.
    const excerptHtml = excerptParagraphs.length > 0
      ? excerptParagraphs.map((p, i) => {
          const pHtml = `<p class="ocms-notes-post__excerpt">${escapeHtml(p)}</p>`;
          return i === 0 ? `${pHtml}\n        ${imageHtml}` : pHtml;
        }).join('\n        ')
      : imageHtml;

    return `<article class="ocms-notes-post${reveal}${animationClass}" data-tags="${dataTagsAttr}" data-search="${dataSearchAttr}" data-page="${pageNumber}">
      <div class="ocms-notes-post__meta">
        ${date ? `<span>${date}</span>` : ''}
        ${itemTags.map(t => `<span class="ocms-notes-post__tag">${escapeHtml(t)}</span>`).join('')}
      </div>
      <h3 class="ocms-notes-post__title"><a class="ocms-notes-post__title-link" href="${escapeHtml(safeHref(url))}">${escapeHtml(title)}</a></h3>
      ${excerptHtml}
      ${excerptParagraphs.length > 0 ? `<a class="ocms-notes-post__read-more" href="${escapeHtml(safeHref(url))}">Read More →</a>` : ''}
    </article>`;
  }).join('\n');

  // Page picker — only rendered when there's more than one page to pick
  // between (matches the "omit when not needed" convention chips/search/
  // favorites already follow).
  const totalPages = Math.ceil(items.length / NOTES_PAGE_SIZE);
  const paginationHtml = totalPages > 1
    ? `<nav class="ocms-notes-pagination" aria-label="Post pages">
        ${Array.from({ length: totalPages }, (_, i) => i + 1)
          .map(n => `<button type="button" class="ocms-notes-page-btn${n === 1 ? ' is-active' : ''}" data-page="${n}">${n}</button>`)
          .join('\n        ')}
      </nav>`
    : '';

  const favoritesHtml = renderFavoritesBox(favoritesHeading, favorites);
  const favoriteLinksHtml = renderFavoritesBox(favoriteLinksHeading, favoriteLinks);
  // Search bar sits above Favorites/Favorite Links in the same right
  // column — renders only when there's at least one post to search.
  const searchBarHtml = items.length > 0 ? renderNotesSearch('filter') : '';
  const favoritesColHtml = (searchBarHtml || favoritesHtml || favoriteLinksHtml)
    ? `<div class="ocms-notes-favorites-col">${searchBarHtml}${favoritesHtml}${favoriteLinksHtml}</div>`
    : '';

  // Scoped to its own <section> via document.currentScript (a synchronously-
  // executing inline script's own element) rather than an id, so more than
  // one notes-feed instance on a page can never collide. Tag filter and
  // text search combine with AND logic — a post must match BOTH the active
  // chip (if any) and the search query (if any) to stay visible. Also
  // reads ?tag=/?q= from the URL on load and applies them immediately —
  // this is what makes a chip/search link FROM a blog post page (which
  // renders these as real <a href="/notes?tag=...">/<form action="/notes">
  // links, see shared/notes-sidebar.ts's 'link' mode) actually land
  // pre-filtered here, instead of just landing on the unfiltered list.
  const filterScript = (chipsHtml || searchBarHtml || paginationHtml)
    ? `<script>(function(){
  var s = document.currentScript;
  var section = s && s.closest('.ocms-notes-feed');
  if (!section) return;
  var chips = section.querySelectorAll('.ocms-notes-chip');
  var posts = section.querySelectorAll('.ocms-notes-post');
  var searchInput = section.querySelector('.ocms-notes-search__input');
  var pagination = section.querySelector('.ocms-notes-pagination');
  var pageButtons = section.querySelectorAll('.ocms-notes-page-btn');
  var activeTag = '';
  var activeQuery = '';
  var activePage = 1;
  function applyFilters(){
    // Pagination only applies to the unfiltered "All" view — an active
    // tag or search query shows every match at once instead, and hides
    // the page picker (see the file header for why).
    var filtering = !!activeTag || !!activeQuery;
    if (pagination) pagination.style.display = filtering ? 'none' : '';
    posts.forEach(function(post){
      var tags = (post.getAttribute('data-tags') || '').split(',');
      var matchesTag = !activeTag || tags.indexOf(activeTag) !== -1;
      var searchText = post.getAttribute('data-search') || '';
      var matchesQuery = !activeQuery || searchText.indexOf(activeQuery) !== -1;
      var matchesPage = filtering || post.getAttribute('data-page') === String(activePage);
      post.style.display = (matchesTag && matchesQuery && matchesPage) ? '' : 'none';
    });
  }
  chips.forEach(function(chip){
    chip.addEventListener('click', function(){
      activeTag = chip.getAttribute('data-tag') || '';
      chips.forEach(function(c){ c.classList.toggle('is-active', c === chip); });
      applyFilters();
    });
  });
  if (searchInput) {
    searchInput.addEventListener('input', function(){
      activeQuery = searchInput.value.trim().toLowerCase();
      applyFilters();
    });
  }
  pageButtons.forEach(function(btn){
    btn.addEventListener('click', function(){
      activePage = parseInt(btn.getAttribute('data-page'), 10) || 1;
      pageButtons.forEach(function(b){ b.classList.toggle('is-active', b === btn); });
      applyFilters();
      var postsEl = section.querySelector('.ocms-notes-feed__posts');
      if (postsEl && postsEl.scrollIntoView) postsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  try {
    var params = new URLSearchParams(window.location.search);
    var urlTag = params.get('tag');
    var urlQuery = params.get('q');
    if (urlTag) {
      var matchedChip = null;
      chips.forEach(function(c){ if (c.getAttribute('data-tag') === urlTag) matchedChip = c; });
      if (matchedChip) {
        chips.forEach(function(c){ c.classList.toggle('is-active', c === matchedChip); });
        activeTag = urlTag;
      }
    }
    if (urlQuery && searchInput) {
      searchInput.value = urlQuery;
      activeQuery = urlQuery.trim().toLowerCase();
    }
  } catch (e) {}
  // Runs unconditionally, not just when a URL param was present — page 1's
  // default "hide everything past post 10" state has to be established on
  // every normal, un-filtered page load too.
  applyFilters();
})();</script>`
    : '';

  return `<section class="ocms-notes-feed ocms-feature">
  <div class="ocms-notes-feed__inner">
    <div class="ocms-notes-feed__layout">
      <div class="ocms-notes-sidebar">
        <div class="ocms-notes-feed__intro${animationClass}">
          ${eyebrow ? `<div class="ocms-feature-eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
          ${heading ? `<h1 class="ocms-notes-feed__heading">${escapeHtml(heading)}</h1>` : ''}
          ${introBody ? `<div class="ocms-notes-feed__body">${introBody}</div>` : ''}
        </div>
        ${chipsHtml}
      </div>
      <div class="ocms-notes-feed__posts">
        ${postsHtml}
        ${paginationHtml}
      </div>
      ${favoritesColHtml}
    </div>
  </div>
  ${filterScript}
</section>`;
}

const notesFeedMeta: SectionMeta = {
  id: 'notes-feed',
  name: 'Notes Feed — Personal Journal + Topics',
  description: 'A personal intro above a reverse-chronological post list with a client-side topic-chip filter derived from each post’s own tags',
  category: 'content',
  expectedDataSource: 'static',
  requiredProps: [],
  optionalProps: ['eyebrow', 'introHeading', 'introBody', 'favoritesHeading', 'favorites', 'favoriteLinksHeading', 'favoriteLinks', 'animation'],
};

registerSection(notesFeedMeta, renderNotesFeed, notesFeedCSS);
