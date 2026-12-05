// ===========================================
// SHARED — Notes topic chips / search / favorites (logic only)
// ===========================================
// Reused by notes-feed (the /notes list page — filtering happens
// in-place via a client-side script) and article-detail's blog-post
// mode (the /notes/{slug} detail page — there's no local list to filter
// on a single article, so chips/search instead navigate back to /notes
// with the filter pre-applied via a query string, per Max's explicit
// call: "link back to /notes with the filter applied," not decorative
// dead controls).
//
// Only the RENDER LOGIC lives here (Rule: no duplicated logic — extract
// to a shared function). The CSS for these class names is intentionally
// duplicated (near-verbatim — article.ts's own .ocms-notes-chip adds one
// extra `text-decoration: none`, since its chips render as real <a> links
// rather than notes-feed.ts's <button> elements) into both notes-feed.ts's
// and article.ts's own registered section CSS rather than imported from a
// shared constant — this codebase's own convention is that every
// registered section ships a complete, self-contained CSS payload (see
// feature-sections.ts, custom-sections.ts, etc.), and since notes-feed and
// article-detail never render on the same page (index vs. detail),
// collectCSS's per-section-id dedup (types.ts) means the duplication costs
// nothing at runtime — only two co-located, easy-to-compare CSS blocks.
// ===========================================

import { escapeHtml, safeHref } from '../../image-utils';

interface NotesFavoriteItem {
  title?: unknown;
  url?: unknown;
  description?: unknown;
}

type NotesChipMode = 'filter' | 'link';

/** One entry per unique tag across the given posts, with a real count. */
export function deriveTagCounts(posts: Array<{ tags?: unknown }>): Map<string, number> {
  const tagCounts = new Map<string, number>();
  for (const item of posts) {
    const itemTags = Array.isArray(item.tags) ? (item.tags as unknown[]) : [];
    for (const raw of itemTags) {
      const tag = String(raw).trim();
      if (!tag) continue;
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  return tagCounts;
}

/**
 * Topic chips. 'filter' mode (notes-feed list page): <button> elements
 * with data-tag, toggled by that page's own client-side script. 'link'
 * mode (article-detail blog-post page): real <a href="/notes?tag=...">
 * links — a chip click navigates back to /notes with that tag applied,
 * since there's no local list to filter on a single-article page.
 */
export function renderNotesChips(tagCounts: Map<string, number>, totalCount: number, mode: NotesChipMode): string {
  if (tagCounts.size === 0) return '';
  const allChip = mode === 'filter'
    ? `<button type="button" class="ocms-notes-chip is-active" data-tag=""><span>All</span> <span class="ocms-notes-chip__count">${totalCount}</span></button>`
    : `<a class="ocms-notes-chip" href="/notes"><span>All</span> <span class="ocms-notes-chip__count">${totalCount}</span></a>`;
  const tagChips = [...tagCounts.entries()].map(([tag, count]) =>
    mode === 'filter'
      ? `<button type="button" class="ocms-notes-chip" data-tag="${escapeHtml(tag)}"><span>${escapeHtml(tag)}</span> <span class="ocms-notes-chip__count">${count}</span></button>`
      : `<a class="ocms-notes-chip" href="/notes?tag=${encodeURIComponent(tag)}"><span>${escapeHtml(tag)}</span> <span class="ocms-notes-chip__count">${count}</span></a>`,
  ).join('\n        ');
  return `<nav class="ocms-notes-chips" aria-label="Filter by topic">
        ${allChip}
        ${tagChips}
      </nav>`;
}

/**
 * Search box. 'filter' mode: a plain input, live-filtered by the page's
 * own inline script. 'link' mode: a real GET <form> targeting /notes —
 * pressing Enter navigates there with the query pre-applied, no JS
 * required at all for this mode.
 */
export function renderNotesSearch(mode: NotesChipMode): string {
  if (mode === 'filter') {
    return `<div class="ocms-notes-search">
        <input type="search" class="ocms-notes-search__input" placeholder="Search notes…" aria-label="Search notes" />
      </div>`;
  }
  return `<form class="ocms-notes-search" action="/notes" method="get">
        <input type="search" name="q" class="ocms-notes-search__input" placeholder="Search notes…" aria-label="Search notes" />
      </form>`;
}

/** One boxed, hand-curated link list (Favorites / Favorite Links / ...). */
export function renderFavoritesBox(heading: string, list: NotesFavoriteItem[]): string {
  if (list.length === 0) return '';
  return `<aside class="ocms-notes-favorites">
        <div class="ocms-notes-favorites__heading">${escapeHtml(heading)}</div>
        <ul class="ocms-notes-favorites__list">
          ${list.map(fav => {
            const favTitle = String(fav.title ?? 'Untitled');
            const favUrl = String(fav.url ?? '#');
            const favDesc = fav.description ? String(fav.description) : '';
            return `<li><div class="ocms-notes-favorites__item"><a class="ocms-notes-favorites__link" href="${escapeHtml(safeHref(favUrl))}" target="_blank" rel="noopener noreferrer">
              <span class="ocms-notes-favorites__title">${escapeHtml(favTitle)}</span>
              ${favDesc ? `<span class="ocms-notes-favorites__desc">${escapeHtml(favDesc)}</span>` : ''}
            </a></div></li>`;
          }).join('\n          ')}
        </ul>
      </aside>`;
}
