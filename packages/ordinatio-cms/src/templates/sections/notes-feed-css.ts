// ===========================================
// NOTES FEED — CSS
// ===========================================
// Extracted from notes-feed.ts (Rule 1 — 400-line file cap). Pure CSS,
// no logic; see notes-feed.ts for the render function and section
// registration, and that file's own header for the full design story
// behind these rules.
// A single exported constant, no logic to unit-test — notes-feed.test.ts
// already exercises these rules indirectly via the rendered HTML/CSS
// output of the registered section. // no-test-ok
// ===========================================

import { themedCss } from './types';

export const notesFeedCSS = themedCss(({ brand }) => `/* === Notes Feed === */
.ocms-notes-feed {
  padding: 120px 0;
  background: var(--feature-cream, rgb(243, 240, 236));
  color: var(--feature-grey, rgb(33, 35, 37));
}
/* Centered, capped-width reading column — generous margins on wide
   screens (Max: "I want bigger margins on the Notes page for the
   content"). This is a deliberate reversion of a same-day-earlier fix
   that instead made this container match navigation.ts's own 20px
   padding exactly, so nav and content edges always lined up — that
   fix's actual PURPOSE (closing a real bug where nav's own spacing
   changed per page) is satisfied a different way here: nav's CSS is
   simply never touched, full stop, on any page (Max's explicit rule:
   "the only changes we would ever make to the nav on a page-by-page
   basis would just be colors... never spacing"). This container's own
   margin no longer lines up with nav's edges on wide viewports — an
   intentional, accepted tradeoff for the wider margins this request
   asks for, not a regression of the nav-consistency fix (nav itself is
   unaffected either way). */
.ocms-notes-feed__inner {
  max-width: 1320px;
  margin: 0 auto;
  padding: 0 24px;
}
.ocms-notes-feed__heading {
  font-size: clamp(1.5rem, 2.4vw, 1.9rem);
  margin: 12px 0 14px;
  line-height: 1.15;
}
.ocms-notes-feed__body { font-size: 14px; line-height: 1.55; }
.ocms-notes-feed__body p { margin: 0 0 12px 0; }
.ocms-notes-feed__body p:last-child { margin-bottom: 0; }

/* Zine/90s-web treatment: hard offset shadows (no blur) on the chips and
   the favorites boxes — the classic sticker/flyer device — plus dashed
   rules and a monospace accent on meta text, all still inside the site's
   existing cream/charcoal/navy palette (a look, not a repaint). */
.ocms-notes-feed__layout {
  display: flex;
  align-items: flex-start;
  gap: 48px;
}
/* Left column: the blog's own title/intro sits above its topic chips,
   both sticky together as one unit while the (usually much longer) post
   list scrolls past. */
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

.ocms-notes-feed__posts { flex: 1; min-width: 0; display: flex; flex-direction: column; }

/* Right column: one or more boxed lists (Favorites, Favorite Links, ...),
   same 200px width as the left sidebar, stacked with real gap between
   them, sticky together as one unit. Capped to fit the viewport (minus
   the sticky top offset and matching bottom breathing room) so a long
   list can never get stuck partway off the bottom of the screen with no
   way to reach the rest — the LAST box (in practice, Favorite Links;
   Search and Favorites size naturally) absorbs the remaining space and
   scrolls internally for whatever doesn't fit. */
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

@media (max-width: 980px) {
  .ocms-notes-feed__layout { flex-direction: column; gap: 32px; }
  .ocms-notes-sidebar, .ocms-notes-favorites-col { width: 100%; position: static; }
  .ocms-notes-chips { flex-direction: row; flex-wrap: wrap; }
  .ocms-notes-chip { flex: none; }
  /* The viewport-height cap + internal scroll only make sense while the
     column is pinned via position:sticky above — once it's static and
     stacked into the page's normal single-column flow, let it (and its
     last box) size and scroll naturally with the rest of the page. */
  .ocms-notes-favorites-col { max-height: none; overflow: visible; }
  .ocms-notes-favorites-col > *:last-child { flex: none; overflow: visible; }
}

.ocms-notes-post {
  border-top: 2px dashed rgba(33, 35, 37, 0.3);
  padding: 32px 0;
}
.ocms-notes-post:last-child { border-bottom: 2px dashed rgba(33, 35, 37, 0.3); }
/* Inline, intentionally-cropped image — sits IN the excerpt flow (after
   the first paragraph, per Max's explicit call), not beside the text.
   A partial glimpse, not the full photo, to entice a click through to
   the real post. object-fit:cover cuts off whatever doesn't fit the
   fixed height rather than letterboxing or shrinking to show it whole. */
.ocms-notes-post__image {
  display: block;
  width: 100%;
  height: 260px;
  overflow: hidden;
  border: 2px solid rgb(33, 35, 37);
  margin: 4px 0 16px;
}
.ocms-notes-post__image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.3s ease;
}
.ocms-notes-post__image:hover img { transform: scale(1.04); }
.ocms-notes-post__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  font-size: 12px;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  font-family: 'Courier New', Courier, monospace;
  opacity: 0.65;
}
.ocms-notes-post__tag {
  padding: 2px 9px;
  border: 1px solid rgba(33, 35, 37, 0.25);
}
.ocms-notes-post__title {
  font-size: 22px;
  line-height: 1.3;
  margin: 0 0 8px 0;
}
.ocms-notes-post__title-link {
  text-decoration: none;
  color: inherit;
  transition: color 0.15s ease;
}
.ocms-notes-post__title-link:hover { color: var(--feature-blue, ${brand}); }
.ocms-notes-post__excerpt { margin: 0 0 10px 0; font-size: 15px; line-height: 1.6; opacity: 0.8; }
.ocms-notes-post__excerpt:last-of-type { margin-bottom: 12px; }
.ocms-notes-post__read-more {
  display: inline-block;
  font-size: 13px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
  color: inherit;
  transition: color 0.15s ease;
}
.ocms-notes-post__read-more:hover { color: var(--feature-blue, ${brand}); }

/* Page picker — same hard-shadow zine button look as the topic chips,
   just laid out in a row and centered under the post list. */
.ocms-notes-pagination {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  margin-top: 40px;
}
.ocms-notes-page-btn {
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  min-width: 42px;
  padding: 9px 14px;
  border: 2px solid rgb(33, 35, 37);
  box-shadow: 3px 3px 0 rgb(33, 35, 37);
  background: var(--feature-cream, rgb(243, 240, 236));
  color: inherit;
  cursor: pointer;
  text-align: center;
  transition: transform 0.1s ease, box-shadow 0.1s ease, background 0.1s ease, color 0.1s ease;
}
.ocms-notes-page-btn:hover { transform: translate(1px, 1px); box-shadow: 2px 2px 0 rgb(33, 35, 37); }
.ocms-notes-page-btn.is-active {
  background: var(--feature-blue, ${brand});
  border-color: var(--feature-blue, ${brand});
  color: var(--feature-cream, rgb(243, 240, 236));
}
`);
