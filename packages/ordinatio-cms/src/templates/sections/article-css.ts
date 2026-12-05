// ===========================================
// ARTICLE SECTIONS — CSS
// ===========================================
// Extracted from article.ts (Rule 1 — 400-line file cap). Pure CSS, no
// logic; see article.ts for the render functions and section
// registration, and that file's own header for the full design story
// behind the blog-post sidebar-mode rules.
// A single exported constant, no logic to unit-test — article.test.ts
// already exercises these rules indirectly via the rendered HTML/CSS
// output of the registered section. // no-test-ok
// ===========================================

import { themedCss } from './types';

export const articleCSS = themedCss(({ brand }) => `/* === Article Sections === */
/* Article List */
.ocms-article-list__header { text-align: center; max-width: 600px; margin: 0 auto 3rem; }
.ocms-article-card {
  border-radius: var(--radius, 8px); overflow: hidden;
  background: var(--color-bg, #fff);
  border: 1px solid rgba(0,0,0,0.06);
  transition: transform 0.2s, box-shadow 0.2s;
  display: flex; flex-direction: column;
}
.ocms-article-card:hover { transform: translateY(-4px); box-shadow: 0 12px 24px rgba(0,0,0,0.08); }
.ocms-article-card__image { aspect-ratio: 16/9; overflow: hidden; }
.ocms-article-card__image img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.3s; }
.ocms-article-card:hover .ocms-article-card__image img { transform: scale(1.05); }
.ocms-article-card__body { padding: 1.5rem; flex: 1; display: flex; flex-direction: column; }
.ocms-article-card__date {
  font-size: var(--type-small, 0.875rem); color: var(--color-text-muted, #6c757d);
  margin-bottom: 0.5rem;
}
.ocms-article-card__title { font-size: var(--type-h5, 1.25rem); margin-bottom: 0.75rem; }
.ocms-article-card__title a { color: var(--color-text, #1a1a2e); text-decoration: none; }
.ocms-article-card__title a:hover { color: var(--color-accent, #e94560); }
.ocms-article-card__excerpt { color: var(--color-text-muted, #6c757d); line-height: 1.6; flex: 1; }

/* Article Detail */
.ocms-article-detail { max-width: 800px; margin: 0 auto; }
.ocms-article-detail__meta {
  text-align: center; margin-bottom: 3rem;
  color: var(--color-text-muted, #6c757d);
  font-size: var(--type-body, 1rem);
}
.ocms-article-detail__title {
  font-size: var(--type-h1, 3rem); text-align: center;
  margin-bottom: 1rem; text-wrap: balance;
}
.ocms-article-detail__hero { margin-bottom: 3rem; border-radius: var(--radius, 8px); overflow: hidden; }
.ocms-article-detail__hero img { display: block; width: 100%; height: auto; }
.ocms-article-detail__body { }

/* Blog-post sidebar mode — only rendered when the dataSource provides a
   sidebar object (the real /notes/{slug} pages; a generic article-detail
   use with no sidebar data keeps the plain centered layout above,
   unchanged). Same visual shell/palette as notes-feed.ts's /notes list
   page, so a reader keeps the same navigation while reading a post.
   The .ocms-notes-sidebar, .ocms-notes-chips (etc), .ocms-notes-favorites-col,
   .ocms-notes-favorites (etc), and .ocms-notes-search (etc) rules below are an
   intentional, near-verbatim duplicate of notes-feed.ts's own identical
   rules — one deliberate difference: .ocms-notes-chip here adds a
   text-decoration: none rule, since this caller renders chips as real
   <a> links (needing underline suppressed), while notes-feed.ts's own
   chips are <button> elements (no default underline to begin with). See
   shared/notes-sidebar.ts's file header for why duplicating this CSS
   (not the render logic, which IS shared) is the correct, zero-cost
   choice here: notes-feed and article-detail never render on the same
   page, so collectCSS's per-section dedup means this never ships twice
   on one page. */
.ocms-article-blog-shell {
  padding: 120px 0;
  background: var(--feature-cream, rgb(243, 240, 236));
  color: var(--feature-grey, rgb(33, 35, 37));
}
/* Centered, capped-width reading column — see notes-feed.ts's own
   identical rule and comment for the full story: bigger margins were
   requested on the same day this container briefly matched
   navigation.ts's own 20px padding exactly (to fix nav getting
   page-specific spacing, a real bug). That fix's real purpose is kept
   by simply never touching nav's CSS, on any page — this container's
   own margin no longer lines up with nav's edges on wide viewports, an
   accepted tradeoff for the wider margins requested here, not a
   regression of the nav-consistency fix. */
.ocms-article-blog-shell__inner {
  max-width: 1320px;
  margin: 0 auto;
  padding: 0 24px;
}
.ocms-article-blog-layout {
  display: flex;
  align-items: flex-start;
  gap: 48px;
}
.ocms-article-blog-col { flex: 1; min-width: 0; }
.ocms-article-blog-col .ocms-article-detail { max-width: none; margin: 0; }
.ocms-article-blog-col .ocms-article-detail__title,
.ocms-article-blog-col .ocms-article-detail__meta { text-align: left; }
.ocms-article-blog-intro__heading {
  font-size: clamp(1.5rem, 2.4vw, 1.9rem);
  margin: 0 0 14px;
  line-height: 1.15;
}
.ocms-article-blog-intro__body { font-size: 14px; line-height: 1.55; }
.ocms-article-blog-intro__body p { margin: 0 0 12px 0; }
.ocms-article-blog-intro__body p:last-child { margin-bottom: 0; }

.ocms-notes-sidebar {
  flex: none;
  width: 200px;
  display: flex;
  flex-direction: column;
  gap: 28px;
  position: sticky;
  top: 32px;
}
.ocms-notes-chips {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ocms-notes-chip {
  font: inherit;
  font-size: 13px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border: 2px solid rgb(33, 35, 37);
  box-shadow: 3px 3px 0 rgb(33, 35, 37);
  background: var(--feature-cream, rgb(243, 240, 236));
  color: inherit;
  cursor: pointer;
  text-align: left;
  text-decoration: none;
  transition: transform 0.1s ease, box-shadow 0.1s ease, background 0.1s ease, color 0.1s ease;
}
.ocms-notes-chip:hover { transform: translate(1px, 1px); box-shadow: 2px 2px 0 rgb(33, 35, 37); }
.ocms-notes-chip.is-active {
  background: var(--feature-blue, ${brand});
  border-color: var(--feature-blue, ${brand});
  box-shadow: 3px 3px 0 rgb(33, 35, 37);
  color: var(--feature-cream, rgb(243, 240, 236));
}
.ocms-notes-chip__count { opacity: 0.7; font-weight: 400; font-family: 'Courier New', Courier, monospace; }
.ocms-notes-chip.is-active .ocms-notes-chip__count { opacity: 0.9; }

/* Capped to fit the viewport, last box scrolls internally — see
   notes-feed.ts's own identical rule for the full reasoning (a long
   Favorite Links list must never get stuck partway off the bottom of
   the screen with no way to reach the rest, while stuck via
   position:sticky). */
.ocms-notes-favorites-col {
  flex: none;
  width: 200px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  position: sticky;
  top: 32px;
  max-height: calc(100vh - 64px);
  overflow: hidden;
}
.ocms-notes-favorites-col > *:last-child {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.ocms-notes-search {
  border: 2px solid rgb(33, 35, 37);
  box-shadow: 4px 4px 0 rgb(33, 35, 37);
  padding: 12px 14px;
}
.ocms-notes-search__input {
  width: 100%;
  border: none;
  background: transparent;
  font: inherit;
  font-size: 14px;
  color: inherit;
  outline: none;
}
.ocms-notes-search__input::placeholder { color: rgba(33, 35, 37, 0.5); }
.ocms-notes-favorites {
  border: 2px solid rgb(33, 35, 37);
  box-shadow: 4px 4px 0 rgb(33, 35, 37);
  padding: 18px 16px;
}
.ocms-notes-favorites__heading {
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-weight: 700;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 2px dashed rgba(33, 35, 37, 0.4);
}
.ocms-notes-favorites__list { list-style: none; margin: 0; padding: 0; }
.ocms-notes-favorites__item { padding: 10px 0; border-top: 1px dashed rgba(33, 35, 37, 0.3); }
.ocms-notes-favorites__list li:first-child .ocms-notes-favorites__item { border-top: none; padding-top: 0; }
.ocms-notes-favorites__link { display: block; text-decoration: none; color: inherit; }
.ocms-notes-favorites__link:hover .ocms-notes-favorites__title { color: var(--feature-blue, ${brand}); text-decoration: underline; }
.ocms-notes-favorites__title { font-size: 14px; font-weight: 700; }
.ocms-notes-favorites__desc {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  font-family: 'Courier New', Courier, monospace;
  opacity: 0.65;
  line-height: 1.4;
}

/* Related Posts — end of article, real tag-matched suggestions (see
   deriveRelatedPosts), same bordered-box zine language as the Favorites
   boxes rather than a new visual idiom. */
.ocms-article-related {
  margin-top: 56px;
  border: 2px solid rgb(33, 35, 37);
  box-shadow: 4px 4px 0 rgb(33, 35, 37);
  padding: 24px;
}
.ocms-article-related__heading {
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-weight: 700;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 2px dashed rgba(33, 35, 37, 0.4);
}
.ocms-article-related__list { list-style: none; margin: 0; padding: 0; }
.ocms-article-related__item { padding: 14px 0; border-top: 1px dashed rgba(33, 35, 37, 0.3); }
.ocms-article-related__list li:first-child .ocms-article-related__item { border-top: none; padding-top: 0; }
.ocms-article-related__link { display: block; text-decoration: none; color: inherit; }
.ocms-article-related__link:hover .ocms-article-related__title { color: var(--feature-blue, ${brand}); }
.ocms-article-related__title { font-size: 17px; font-weight: 700; transition: color 0.15s ease; }
.ocms-article-related__meta {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  font-family: 'Courier New', Courier, monospace;
  opacity: 0.65;
}

@media (max-width: 980px) {
  .ocms-article-blog-layout { flex-direction: column; gap: 32px; }
  .ocms-notes-sidebar, .ocms-notes-favorites-col { width: 100%; position: static; }
  .ocms-notes-chips { flex-direction: row; flex-wrap: wrap; }
  .ocms-notes-chip { flex: none; }
  .ocms-notes-favorites-col { max-height: none; overflow: visible; }
  .ocms-notes-favorites-col > *:last-child { flex: none; overflow: visible; }
}
`);
