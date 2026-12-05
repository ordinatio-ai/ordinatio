// ===========================================
// CMS TEMPLATES — HERO VARIANTS
// ===========================================
// 5 alternative hero layouts. Each is a
// standalone section renderer. The base hero
// remains in hero.ts.
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { registerSection } from './types';
import { escapeHtml, sanitizeCssUrl, sanitizeHref, safeHref } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';

// ===========================================
// SHARED HERO CSS
// ===========================================

const sharedHeroCSS = `
/* === Hero Variant: Diagonal (icomat-inspired) === */
/* Background image is provided via CSS custom property --ocms-hero-bg
   so the renderer emits only one inline style value (the url) and all
   sizing/positioning/fallback lives in the stylesheet. Falls back to
   --color-primary when no image is set. */
/* overflow: clip, NOT hidden — this is the ancestor of
   .ocms-hero-diagonal__main, which now carries hero-diagonal's own
   entrance-animation class (Task #103); \`hidden\` would silently redirect
   its \`animation-timeline: view()\` source away from the document, the
   same bug already found and fixed for .ocms-hero/.ocms-cta in Task
   #102 (see hero.ts's .ocms-hero comment for the full explanation). */
.ocms-hero-diagonal {
  position: relative; min-height: 100vh; min-height: 100dvh;
  background-image: var(--ocms-hero-bg, none);
  background-color: var(--color-primary);
  background-size: cover; background-position: center;
  color: #fff; overflow: clip;
  display: grid; grid-template-rows: 1fr auto;
}
.ocms-hero-diagonal__overlay { position: absolute; inset: 0; background: rgba(0,0,0,0.4); pointer-events: none; }
.ocms-hero-diagonal__sub {
  position: absolute; top: 46%; right: 2%;
  max-width: 440px; z-index: 2;
}
.ocms-hero-diagonal__sub-heading {
  font-size: 18px; font-weight: 400; line-height: 1.5;
  color: rgba(255,255,255,0.75);
}
.ocms-hero-diagonal__cta {
  display: inline-block; margin-top: 28px; padding: 1.3rem 2rem;
  background: #fff; color: rgb(33,35,37); border: 1px solid #fff;
  font-size: 11px; font-weight: 500; letter-spacing: 0.08em; line-height: 1rem;
  text-transform: uppercase; text-decoration: none;
  transition: background .2s, color .2s, border-color .2s;
}
.ocms-hero-diagonal__cta:hover { background: transparent; color: #fff; border-color: rgba(255,255,255,0.45); }
.ocms-hero-diagonal__main {
  position: absolute; bottom: 22px; left: 20px; z-index: 2;
  max-width: 500px;
}
.ocms-hero-diagonal__heading {
  /* clamp handles all viewport widths: 32px on phones → 60px on desktop. */
  font-size: clamp(32px, 5vw, 60px); font-weight: 400; line-height: 0.98;
  letter-spacing: -0.02em; color: #fff;
}
@media (max-width: 768px) {
  .ocms-hero-diagonal__sub { position: relative; top: auto; right: auto; padding: 32px; max-width: 100%; }
  .ocms-hero-diagonal__main { bottom: 32px; left: 20px; }
}

/* === Hero Variant: Centered (Vercel/Linear-inspired) === */
.ocms-hero-centered {
  min-height: 100vh; min-height: 100dvh;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; padding: 128px 32px;
  background: var(--color-bg);
}
.ocms-hero-centered__heading {
  font-size: clamp(36px, 5vw, 64px); font-weight: 500; line-height: 1.05;
  letter-spacing: -0.02em; color: var(--color-text);
  max-width: 900px;
}
.ocms-hero-centered__sub {
  font-size: 20px; font-weight: 400; line-height: 1.5;
  color: var(--color-text-muted); max-width: 520px;
  margin-top: 24px;
}
.ocms-hero-centered__actions { display: flex; gap: 16px; margin-top: 48px; }
@media (max-width: 768px) {
  .ocms-hero-centered__actions { flex-direction: column; width: 100%; }
  .ocms-hero-centered__actions .ocms-btn { width: 100%; text-align: center; }
}

/* === Hero Variant: Split Image === */
.ocms-hero-split-img {
  min-height: 100vh; min-height: 100dvh;
  display: grid; grid-template-columns: 1fr 1fr;
}
.ocms-hero-split-img__text {
  display: flex; flex-direction: column; justify-content: center;
  padding: 64px;
}
.ocms-hero-split-img__heading {
  font-size: clamp(36px, 4.5vw, 56px); font-weight: 400; line-height: 1.05;
  letter-spacing: -0.015em; color: var(--color-text);
}
.ocms-hero-split-img__sub {
  font-size: 20px; font-weight: 400; line-height: 1.5;
  color: var(--color-text-muted); margin-top: 24px; max-width: 440px;
}
.ocms-hero-split-img__actions { display: flex; gap: 16px; margin-top: 48px; }
.ocms-hero-split-img__image { overflow: hidden; }
.ocms-hero-split-img__image img { width: 100%; height: 100%; object-fit: cover; }
@media (max-width: 768px) {
  .ocms-hero-split-img { grid-template-columns: 1fr; }
  .ocms-hero-split-img__text { padding: 48px 20px; }
  .ocms-hero-split-img__image { height: 50vh; }
}

/* === Hero Variant: Editorial (giant text fills viewport) === */
.ocms-hero-editorial {
  position: relative; min-height: 100vh; min-height: 100dvh;
  display: flex; align-items: center; justify-content: center;
  background: var(--color-primary); color: #fff;
  overflow: hidden; padding: 64px 32px;
}
.ocms-hero-editorial__heading {
  /* Giant hero text: 48px mobile floor lets clamp breathe at narrow widths
     without overriding in a media query (the previous 48px override fought
     the clamp minimum of 80px). */
  font-size: clamp(48px, 12vw, 180px); font-weight: 400;
  line-height: 0.9; letter-spacing: -0.03em;
  text-align: center; text-transform: uppercase;
  color: #fff;
}
.ocms-hero-editorial__sub {
  position: absolute; bottom: 64px; left: 32px;
  font-size: 16px; font-weight: 400; line-height: 1.5;
  color: rgba(255,255,255,0.5); max-width: 400px;
}
.ocms-hero-editorial__cta {
  position: absolute; bottom: 64px; right: 32px;
}
@media (max-width: 768px) {
  .ocms-hero-editorial__sub { position: relative; bottom: auto; left: auto; margin-top: 32px; text-align: center; }
  .ocms-hero-editorial__cta { position: relative; bottom: auto; right: auto; margin-top: 24px; }
}

/* === Hero Variant: Dark Gradient (Linear-inspired) === */
.ocms-hero-dark {
  min-height: 100vh; min-height: 100dvh;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; padding: 128px 32px;
  background: #0a0a0a; color: #fff;
  position: relative; overflow: hidden;
}
.ocms-hero-dark::before {
  content: ''; position: absolute; inset: 0;
  background: radial-gradient(ellipse 80% 60% at 50% 100%, rgba(100,100,255,0.15), transparent 70%),
              radial-gradient(ellipse 60% 40% at 30% 80%, rgba(255,100,100,0.08), transparent 60%);
  pointer-events: none;
}
.ocms-hero-dark__heading {
  font-size: clamp(36px, 5vw, 64px); font-weight: 500; line-height: 1.05;
  letter-spacing: -0.02em; color: #fff;
  max-width: 800px; position: relative; z-index: 1;
}
.ocms-hero-dark__sub {
  font-size: 20px; font-weight: 400; line-height: 1.5;
  color: rgba(255,255,255,0.5); max-width: 520px;
  margin-top: 24px; position: relative; z-index: 1;
}
.ocms-hero-dark__actions {
  display: flex; gap: 16px; margin-top: 48px;
  position: relative; z-index: 1;
}
@media (max-width: 768px) {
  .ocms-hero-dark__actions { flex-direction: column; width: 100%; }
}

/* === Hero Variant: Fixed/Pinned (reference-inspired) === */
/* Restructured from position:fixed to position:sticky. Rationale:
   position:fixed is viewport-global — it leaks OUT of the section and
   requires a __spacer div + a sibling-selector to restore the
   stacking context of everything on the page that follows. Nesting
   the hero in any container with overflow or scroll broke the effect
   silently (the pattern depended on the hero being a top-level page
   sibling).

   position:sticky scopes to the nearest positioned ancestor — here the
   .ocms-hero-fixed container itself. The container is 200vh, the
   sticky child is 100vh, so the hero stays pinned while the user
   scrolls through the second 100vh, then releases cleanly when the
   parent exits the viewport. Works nested or top-level; no sibling
   trick needed.

   See --ocms-hero-bg notes in .ocms-hero-diagonal — same contract. */
.ocms-hero-fixed {
  position: relative;
  height: 200vh; height: 200dvh;
}
/* overflow: clip, NOT hidden — this is the ancestor of
   .ocms-hero-fixed__content, which now carries hero-fixed's own
   entrance-animation class (Task #103); \`hidden\` would silently redirect
   its \`animation-timeline: view()\` source away from the document, the
   same bug already found and fixed for .ocms-hero/.ocms-cta in Task
   #102 (see hero.ts's .ocms-hero comment for the full explanation).
   position: sticky is unaffected — clip preserves the exact same visual
   clipping, it just doesn't establish a scroll container. */
.ocms-hero-fixed__sticky {
  position: sticky; top: 0;
  height: 100vh; height: 100dvh;
  background-image: var(--ocms-hero-bg, none);
  background-color: var(--color-primary);
  background-size: cover; background-position: center;
  color: #fff;
  overflow: clip;
}
.ocms-hero-fixed__overlay {
  position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(0,0,0,0.5) 0%, transparent 50%);
  pointer-events: none;
}
.ocms-hero-fixed__content {
  position: absolute; bottom: 80px; left: 0; right: 0;
  text-align: center; z-index: 1;
  padding: 0 32px;
}
.ocms-hero-fixed__heading {
  font-size: clamp(32px, 4vw, 56px); font-weight: 400;
  line-height: 1.1; letter-spacing: -0.01em;
  color: #fff; font-style: italic;
  max-width: 800px; margin: 0 auto;
}
.ocms-hero-fixed__sub {
  font-size: 14px; font-weight: 400; line-height: 1.5;
  color: rgba(255,255,255,0.6);
  max-width: 400px; margin: 20px auto 0;
}
@media (max-width: 768px) {
  .ocms-hero-fixed__content { bottom: 60px; }
}

/* === Hero Variant: Feature (the reference design — faithful recreation) === */
/* Sticky bg creates parallax. Content scrolls over it: subtitle,
   heading, CTA stacked left-justified (2026-09-16 layout revision —
   see __heading-wrap below). No eyebrow/second row (removed
   2026-09-16, Max). Natural transition to next section — no tricks. */

.ocms-hero-feature {
  /* 240vh — raised from 170vh (2026-09-16) after the CTA moved below the
     now-multi-line 17.36vw heading: the stacked subtitle+heading+CTA
     block can genuinely run ~240vh tall once the heading wraps to 3
     lines, and this section has no overflow:hidden (would break the
     sticky bg), so an undersized fixed height let the row/next section
     silently overlap the hero's own overflowing content. Generous on
     purpose — exact wrap count varies by heading length and viewport.
     Overridable via styleOverrides (Task #120, 2026-10-08) — a
     page-specific hero needing a different height (e.g. a shorter
     heading, fewer wrapped lines) no longer needs a raw page-level
     customCss rule to achieve it. var()'s fallback preserves today's
     default byte-for-byte when no override is set. */
  height: var(--ocms-hero-feature-height, 240vh); height: var(--ocms-hero-feature-height, 240dvh);
  position: relative;
  /* NO overflow hidden — it breaks position:sticky on the bg */
  color: #fff;
}

/* Layer 1: Background — sticky so it stays pinned while content scrolls */
.ocms-hero-feature__bg {
  position: sticky;
  top: 0;
  height: 100vh; height: 100dvh;
  width: 100%;
  z-index: 0;
  overflow: hidden;
}
.ocms-hero-feature__media {
  width: 100%; height: 100%;
  object-fit: cover; display: block;
}
.ocms-hero-feature__gradient {
  position: absolute; inset: 0;
  background: linear-gradient(to bottom, transparent 30%, rgba(0,0,0,0.5) 100%);
  pointer-events: none;
}

/* Layer 2: Content — overlaps the sticky bg, scrolls over it */
.ocms-hero-feature__content {
  position: relative;
  z-index: 1;
  margin-top: -100vh; margin-top: -100dvh;
}

/* Top bar: logo only. The topbar's own CTA link was removed 2026-09-18
   (Max, via screenshot: "the CTA in the nav is doubled up") — every real
   page using hero-feature also carries a dedicated 'navigation' section
   (confirmed: all 5 current pages), whose own persistent CTA sits in the
   exact same top-right corner as this topbar's, since both are anchored
   near the very top of the page. ctaText/ctaUrl are shared with the
   heading-wrap's own CTA-row further down (see renderHeroFeature) — that
   one is NOT redundant with anything and was left untouched; only the
   topbar's own duplicate CTA link was removed.
   Two disclosed, not (yet) real, risks: (1) siteName is confirmed UNSET
   on all 5 current hero-feature slots (checked directly against the DB,
   2026-09-18) — if a future page ever sets it, this topbar's own logo
   span would render right where the navigation section's own logo
   already does, the identical duplication class this exact fix closed
   for the CTA; and (2) this removal assumes every hero-feature page has
   its own navigation section — a future page that uses hero-feature
   WITHOUT one would silently lose its only top-corner CTA (the
   heading-wrap CTA-row still has one, just not up here). Neither is
   mechanically enforced; both are page-composition assumptions, not CSS
   facts, so don't copy this file's old topbar-cta code back in to "fix"
   a future case like that without re-checking whether it's still true. */
.ocms-hero-feature__topbar {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px 36px;
  position: relative;
}
.ocms-hero-feature__logo {
  font-size: 18px; font-weight: 400;
  color: #fff; text-decoration: none;
  letter-spacing: normal;
}

/* Heading block: positioned using padding-top. Stacked column
   (subtitle, then heading, then CTA), left-justified — the subtitle
   sits ABOVE the heading, the CTA now sits BELOW it, per the
   2026-09-16 layout revision (was: heading alone, centered, with the
   CTA floating at the bottom of the sticky bg and the subtitle
   relegated to a second row, since removed, far below the fold).
   padding-top corrected 2026-09-16: exoape.com's own intro text sits
   at 449.167px from viewport top at their 803px capture height
   (55.94vh), measured with no separate nav pushing it down further.
   Our topbar occupies a real 40px of document flow above this
   wrap (unlike exoape's, which doesn't add to this offset), so
   padding-top is set to 55.94vh minus that 40px (4.98vh at the same
   803px height) = 50.96vh, landing the subtitle at the same measured
   position exoape's intro sits at. Was 60vh (guessed, ~9vh too much —
   Max caught this by eye, confirmed by measurement).
   Reduced again 2026-09-17 (Max: "reduce the distance between the
   subtitle and the top of the page by about 20%") — 50.96vh * 0.8 =
   40.768vh. This intentionally departs from the exoape forensic
   measurement above; Max's own eye now takes precedence over that
   reference value. Overridable per-instance via the
   --ocms-hero-feature-content-top-offset custom property (a LOOK property,
   see renderHeroFeature's contentTopOffset) — a page whose own content
   stack runs taller than this default assumed (a longer heading, or
   'below' mode's extra subtitle-after-heading row) can pull its CTA
   button back above the fold without affecting any other page.
   SYNC NOTE: this literal 40.768vh is duplicated (intentionally — no
   cross-package constant import exists for one CSS string) in
   apps/web/src/lib/cms/section-defaults.ts's SECTION_DEFAULTS['hero-feature']
   .contentTopOffset. If this value ever changes, update both. */
.ocms-hero-feature__heading-wrap {
  padding-top: var(--ocms-hero-feature-content-top-offset, 40.768vh);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  /* 8.333vw — exoape.com's own .container side margin (122.5px @
     1470px capture width), replacing the guessed 2.5rem/2.721vw
     (Max, 2026-09-16: prefers their left margin over ours). */
  padding-left: 8.333vw;
  padding-right: 8.333vw;
  padding-bottom: 2vh;
}
.ocms-hero-feature__subtitle {
  /* 1.77777vw — forensic-measured value (Max, 2026-09-16), not a guess. */
  font-size: 1.77777vw; font-weight: 400;
  line-height: 1.5; color: rgba(255,255,255,0.85);
  text-align: left;
  /* 36.87vw — the exoape.com intro paragraph's own measured width
     (542px @ 1470px capture width) — narrow enough that our subtitle
     copy wraps across multiple lines instead of running edge-to-edge
     (Max, 2026-09-16). */
  max-width: 36.87vw;
  /* Margin is intentionally NOT set here — it differs by position (see the
     two compound-selector rules below) and every real instance of this
     element always carries one of --above/--below alongside the bare
     class (renderHeroFeature always emits both), so there is no "no
     modifier" case left unstyled. */
}
/* Position modifiers use a COMPOUND selector (.subtitle.subtitle--X, two
   classes, specificity 0-2-0) rather than a bare .subtitle--X (0-1-0).
   NOT because --above vs --below could ever conflict with each other —
   they're mutually exclusive (exactly one is ever present on a given
   element), so source order between THEM was never actually ambiguous,
   compound selector or not. The real reason: the base .subtitle rule
   above deliberately sets no margin of its own (see its own comment), so
   today there is no rule for a modifier to lose a specificity/order fight
   against. Compound selectors are defense-in-depth against a FUTURE edit
   reintroducing a margin on the bare .subtitle rule — at 0-1-0 specificity
   a single-class modifier would then depend on appearing textually AFTER
   it to win; at 0-2-0 it wins unconditionally, regardless of where either
   rule sits in the file. */
.ocms-hero-feature__subtitle.ocms-hero-feature__subtitle--above {
  /* 8.056vw — forensic-measured gap before the heading (118.417px @ 1470px
     capture width), deliberately NOT equal to the 6.875vw gap after the
     heading or the 2.222vw gap above the subtitle — variable, measured
     spacing, not a repeating uniform unit (Max, 2026-09-16). This is the
     default position — subtitle stays first in the wrap. */
  margin: 0 0 8.056vw;
}
/* "below" position (a per-variation LOOK choice, see renderHeroFeature's
   subheadingPosition) — subtitle renders after the heading instead. The
   heading-to-subtitle gap in this mode is owned ENTIRELY by this rule's
   own top margin (2.222vw, matching the "above the subtitle" gap this
   section already measures elsewhere) — the heading's own margin-bottom
   is zeroed for this exact case (see .ocms-hero-feature__heading--tight-bottom
   below), so the two margins never stack into an unintended, unmeasured
   sum. The bottom value (gap to the CTA row) reuses the SAME 2.222vw
   rather than inventing an uncited third number: this "below" layout has
   no real forensic capture to measure from (unlike every other spacing
   value in this file) since it's a brand-new, page-specific arrangement,
   not a recreation of an existing captured design — a deliberately
   symmetric, explicitly-disclosed placeholder, not a guess dressed as a
   measurement. Revisit with a real capture once this variant is actually
   live on a page. */
.ocms-hero-feature__subtitle.ocms-hero-feature__subtitle--below {
  margin: 2.222vw 0 2.222vw;
}
.ocms-hero-feature__heading {
  /* 17.3611111111vw — forensic-measured value (Max, 2026-09-16), not a
     guess. Overridable per-instance via the --ocms-hero-feature-heading-size
     custom property (a LOOK property, set inline from ctx.props — see
     renderHeroFeature — never from ctx.data/dataSource words). */
  font-size: var(--ocms-hero-feature-heading-size, 17.3611111111vw); font-weight: 400;
  line-height: 1.0; letter-spacing: -0.03em;
  color: #fff; text-align: left;
  /* 6.875vw — forensic-measured gap after the heading (101.062px @ 1470px
     capture width). Now the gap to the CTA button, which moved below the
     heading (Max, 2026-09-16 — was: gap to the row below). Applies
     whenever the heading is immediately followed by the CTA row — the
     default ('above') structure, or 'below' mode with no subheading text
     at all. When 'below' mode DOES have a subheading, that structure
     instead puts the subtitle directly after the heading — see
     .ocms-hero-feature__heading--tight-bottom, which zeroes this margin
     for exactly that case so it doesn't stack with the subtitle's own
     top margin into an unmeasured, unintended sum. */
  margin: 0 0 6.875vw;
}
/* Compound selector (0-2-0), same rationale as the subtitle position
   modifiers above: order-independent against the base rule regardless of
   where either sits in this file. Emitted by renderHeroFeature only when
   subheadingPosition is 'below' AND a subheading is actually present
   (i.e. the heading's very next sibling really is the subtitle, not the
   CTA row) — see hasTightHeadingBottom in renderHeroFeature. */
.ocms-hero-feature__heading.ocms-hero-feature__heading--tight-bottom {
  margin-bottom: 0;
}

/* CTA — lives in-flow at the BOTTOM of __heading-wrap (below the
   heading in the default 'above' structure), left-justified. Order
   history: originally absolutely-positioned inside the sticky __bg
   layer, floating bottom-center; moved into the content flow above the
   heading (2026-09-16); moved again to below the heading, same day, per
   Max — subtitle stays above the heading, only the CTA moved. No margin
   of its own — in the default 'above' structure (or 'below' mode with no
   subheading), the heading's own margin-bottom (6.875vw) provides the gap
   above it; in 'below' mode WITH a subheading, that gap instead comes
   from .subtitle--below's own bottom margin, since the subtitle — not the
   heading — is the CTA row's immediate preceding sibling in that case. */
@keyframes ocms-hero-cta-enter {
  from { opacity: 0; transform: translateY(-20px); }
  to   { opacity: 1; transform: translateY(0); }
}
.ocms-hero-feature__cta {
  white-space: nowrap;
  /* 0.88888vw — exactly half the subtitle's 1.77777vw (Max, 2026-09-16:
     "should somehow rhyme with the size of our subtitle"). A UI label
     stays smaller than reading text, but a clean 1:2 ratio instead of
     the old fixed 11px, which read as a fixed-pixel afterthought next
     to the rest of this section's viewport-width type scale.
     Padding switched to em so the whole button — not just the text —
     scales with this font-size instead of staying a fixed pixel box. */
  font-size: 0.88888vw; font-weight: 500;
  letter-spacing: 0.12em; text-transform: uppercase;
  /* Overridable via styleOverrides (Task #120, 2026-10-08) — 6 independent
     keys (3 resting + 3 hover: background/text/border each), not fewer
     coupled ones, because the real first use of this (both live pages'
     own pre-migration page-level customCss, read directly off production
     before writing this) sets all 6 to 6 genuinely DIFFERENT values —
     resting is solid-white-filled with dark text, hover INVERTS to
     transparent-outlined with light text, the opposite of this
     component's own unthemed default (resting outlined, hover filled).
     A coupled 2-key design (one var per state driving background+text
     together) could not represent that real case at all. Each keeps its
     own distinct unset-fallback matching this component's pre-Task-#120
     rendered appearance for every page that has never set a background
     on this exact class/selector itself — which both real live pages this
     was built for are (confirmed: their own customCss never touches this
     property on this class). NOT a universal guarantee, found by
     independent review: before this change, .ocms-hero-feature__cta had
     NO background declaration anywhere in this component's own CSS, so
     ANY other page's customCss setting it — even at a specificity that
     would have LOST to a real declaration here — would have "won" simply
     because nothing competed. This line gives the selector a real,
     lower-than-nothing-beats declaration again (transparent, same
     specificity as before: a class selector), so that specific prior
     "won by default, nothing to beat" case no longer applies. No currently
     known page relies on this, but it's a real behavior change, not a
     byte-for-byte no-op, for a hypothetical one that might. */
  background: var(--ocms-hero-feature-cta-bg, transparent);
  color: var(--ocms-hero-feature-cta-color, #fff); text-decoration: none;
  display: inline-flex; align-items: center;
  padding: 1.2em 3em;
  border: 1px solid rgba(255,255,255,0.45);
  border-color: var(--ocms-hero-feature-cta-border-color, rgba(255,255,255,0.45));
  opacity: 0;
  animation: ocms-hero-cta-enter 1s cubic-bezier(0.25, 0, 0, 1) 0.5s both;
  transition: background 0.35s cubic-bezier(0.4, 0, 0, 1),
              color 0.35s cubic-bezier(0.4, 0, 0, 1),
              border-color 0.35s cubic-bezier(0.4, 0, 0, 1);
}
.ocms-hero-feature__cta:hover {
  /* Mirrors the 6-key design above, hover's own 3 keys — see that
     comment for the full rationale. Hover TEXT now genuinely IS
     overridable too (--ocms-hero-feature-cta-hover-color), unlike an
     earlier draft of this mechanism that left it hardcoded to
     --feature-grey — found wrong against the real production customCss
     this was built to replace, which sets hover text to a plain #fff,
     not this component's own theme-grey default. */
  background: var(--ocms-hero-feature-cta-hover-bg, #fff);
  color: var(--ocms-hero-feature-cta-hover-color, var(--feature-grey, rgb(33,35,37)));
  border-color: var(--ocms-hero-feature-cta-hover-border-color, #fff);
  text-decoration: none;
}

/* Row holding the CTA (left) and contact info (right), added 2026-09-17
   (Max: "on the opposite side of the page from our CTA button, at the
   exact same height, I want to put our email and phone number"). A flex
   row with justify-content:space-between guarantees the "exact same
   height" by construction — both children share one flex line — rather
   than matching a hand-measured top offset, which would silently drift
   out of sync the next time the CTA's own size or margins change.
   heading-wrap is align-items:flex-start, so this row needs its own
   full-width stretch to actually reach the right edge. */
.ocms-hero-feature__cta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  align-self: stretch;
  gap: 2vw;
}
.ocms-hero-feature__contact {
  /* 0.88888vw — revised 2026-09-17 (Max: "the email & phone number font
     is WAY too small. it's not legible"). The first pass halved the CTA's
     own 0.88888vw again (to 0.44444vw ≈ 6.5px @1470px capture width) —
     mathematically continued the established halving pattern, but the
     CTA's 0.88888vw only reads fine at 13px BECAUSE it's a padded button
     with uppercase + 0.12em letter-spacing; two lines of plain lowercase
     sentence-case text at half that size has no such crutch and was
     genuinely illegible. Matches the CTA's own size instead — still half
     the subtitle (legible-at-13px is an already-proven size in this exact
     design), "much smaller than the subtitle" without being unreadable. */
  font-size: 0.88888vw; font-weight: 400;
  line-height: 1.5; color: rgba(255,255,255,0.75);
  text-align: right;
  margin: 0;
  white-space: nowrap;
}
@media (max-width: 768px) {
  /* 0.88888vw shrinks to ~3px on phone-width viewports — floor it back
     to a real fixed size, matching this file's existing mobile-clamp
     precedent for the heading/subtitle before those moved to bare vw
     (2026-09-16). Padding stays fixed too, since em now derives from
     this fixed font-size rather than the scaling desktop one. */
  .ocms-hero-feature__cta { font-size: 11px; padding: 12px 28px; }
  /* "Opposite side, same height" only makes sense at desktop widths —
     a narrow mobile column has no "opposite side" to mirror. Stack
     instead of hiding, so the contact info isn't lost on mobile. */
  .ocms-hero-feature__cta-row { flex-direction: column; align-items: flex-start; gap: 16px; }
  .ocms-hero-feature__contact { font-size: 12px; text-align: left; }
}

/* Scroll-driven animations for hero-feature */
@keyframes ocms-hero-heading-reveal {
  from { opacity: 0; transform: translateY(40px); filter: blur(6px); }
  to { opacity: 1; transform: translateY(0); filter: blur(0); }
}
@keyframes ocms-hero-topbar-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
.ocms-hero-feature__heading {
  opacity: 0;
  animation: ocms-hero-heading-reveal 1.2s cubic-bezier(0.25, 0, 0, 1) 0.5s both;
}
.ocms-hero-feature__topbar {
  opacity: 0;
  animation: ocms-hero-topbar-fade 1s ease 0.3s both;
}
/* Mobile */
@media (max-width: 768px) {
  /* 280vh — raised from 150vh alongside the desktop 240vh bump
     (2026-09-16): narrower mobile columns wrap the 17.36vw heading
     into even more lines than desktop, so mobile needs proportionally
     more room, not less. margin-top/min-height keep their original
     -150vh/150vh proportional relationship to the section height. */
  .ocms-hero-feature { height: 280vh; height: 280dvh; }
  .ocms-hero-feature__content { margin-top: -150vh; margin-top: -150dvh; min-height: 280vh; min-height: 280dvh; }
}
`;

// ===========================================
// RENDERERS
// ===========================================

function getCommonData(ctx: SectionContext) {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  return {
    heading: String(d.heading ?? ''),
    subheading: String(d.subheading ?? ''),
    ctaText: String(d.ctaText ?? ''),
    ctaUrl: String(d.ctaUrl ?? '#'),
    secondaryCtaText: d.secondaryCtaText ? String(d.secondaryCtaText) : '',
    secondaryCtaUrl: d.secondaryCtaUrl ? String(d.secondaryCtaUrl) : '#',
    bgUrl: d.backgroundUrl ? String(d.backgroundUrl) : '',
    bgAssetId: d.backgroundAssetId ? String(d.backgroundAssetId) : '',
    imageUrl: d.imageUrl ? String(d.imageUrl) : '',
    imageAssetId: d.imageAssetId ? String(d.imageAssetId) : '',
    contactEmail: d.contactEmail ? String(d.contactEmail) : '',
    contactPhone: d.contactPhone ? String(d.contactPhone) : '',
    siteName: d.siteName ? String(d.siteName) : '',
  };
}

/**
 * Resolve an asset source from either a direct URL or an asset ID.
 * Heroes distinguish "background" (bg) and "content image" (image) —
 * same resolution logic, different field prefix.
 */
function resolveSrc(
  d: ReturnType<typeof getCommonData>,
  ctx: SectionContext,
  field: 'bg' | 'image',
): string {
  if (field === 'bg') return d.bgUrl || (d.bgAssetId ? ctx.resolveAsset(d.bgAssetId) : '');
  return d.imageUrl || (d.imageAssetId ? ctx.resolveAsset(d.imageAssetId) : '');
}

// --- Diagonal (icomat) ---
function renderHeroDiagonal(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  const bgSrc = resolveSrc(d, ctx, 'bg');
  const safeBg = sanitizeCssUrl(bgSrc);
  const style = safeBg ? ` style="--ocms-hero-bg: url('${safeBg}')"` : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  // Applied to __main (the H1's own wrapper) — the primary content block;
  // __sub is secondary and left unanimated, same "primary wrapper only"
  // choice hero-split (hero.ts) makes when a section has more than one
  // content region.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-diagonal"${style}>
  <div class="ocms-hero-diagonal__overlay"></div>
  <div class="ocms-hero-diagonal__sub">
    <p class="ocms-hero-diagonal__sub-heading">${escapeHtml(d.subheading)}</p>${d.ctaText ? `<a href="${escapeHtml(sanitizeHref(d.ctaUrl))}" class="ocms-hero-diagonal__cta">${escapeHtml(d.ctaText)}</a>` : ''}
  </div>
  <div class="ocms-hero-diagonal__main${animationClass}">
    <h1 class="ocms-hero-diagonal__heading">${escapeHtml(d.heading)}</h1>
  </div>
</section>`;
}

// --- Centered (Vercel) ---
function renderHeroCentered(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  // Applied directly to <section> — there is no inner content wrapper
  // here (heading/sub/actions are direct children), so the section root
  // IS the outermost meaningful content container.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-centered${animationClass}">
  <h1 class="ocms-hero-centered__heading">${escapeHtml(d.heading)}</h1>
  ${d.subheading ? `<p class="ocms-hero-centered__sub">${escapeHtml(d.subheading)}</p>` : ''}
  <div class="ocms-hero-centered__actions">
    ${d.ctaText ? `<a href="${escapeHtml(safeHref(d.ctaUrl))}" class="ocms-btn ocms-btn--primary">${escapeHtml(d.ctaText)}</a>` : ''}
    ${d.secondaryCtaText ? `<a href="${escapeHtml(safeHref(d.secondaryCtaUrl))}" class="ocms-btn ocms-btn--secondary">${escapeHtml(d.secondaryCtaText)}</a>` : ''}
  </div>
</section>`;
}

// --- Split Image ---
function renderHeroSplitImage(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  const imgSrc = resolveSrc(d, ctx, 'image') || resolveSrc(d, ctx, 'bg');
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  // Applied to __text (the text-side wrapper), mirroring hero-split's own
  // choice (hero.ts) to animate its text column and leave the image side
  // untouched.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-split-img">
  <div class="ocms-hero-split-img__text${animationClass}">
    <h1 class="ocms-hero-split-img__heading">${escapeHtml(d.heading)}</h1>
    ${d.subheading ? `<p class="ocms-hero-split-img__sub">${escapeHtml(d.subheading)}</p>` : ''}
    <div class="ocms-hero-split-img__actions">
      ${d.ctaText ? `<a href="${escapeHtml(safeHref(d.ctaUrl))}" class="ocms-btn ocms-btn--primary">${escapeHtml(d.ctaText)}</a>` : ''}
      ${d.secondaryCtaText ? `<a href="${escapeHtml(safeHref(d.secondaryCtaUrl))}" class="ocms-btn ocms-btn--secondary">${escapeHtml(d.secondaryCtaText)}</a>` : ''}
    </div>
  </div>
  <div class="ocms-hero-split-img__image">
    ${imgSrc ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(d.heading)}" />` : ''}
  </div>
</section>`;
}

// --- Editorial (giant text) ---
function renderHeroEditorial(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  // Applied directly to <section> — there is no inner content wrapper
  // here (heading/sub/cta are direct children), so the section root IS
  // the outermost meaningful content container. Note: .ocms-hero-editorial
  // itself sets overflow:hidden (see overflow-chain audit) — that rule is
  // on THIS same element, not an ancestor, so it does not redirect this
  // element's own animation-timeline: view() source (only an ANCESTOR's
  // overflow can do that, per the CSS scroll-driven-animations spec).
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-editorial${animationClass}">
  <h1 class="ocms-hero-editorial__heading">${escapeHtml(d.heading)}</h1>
  ${d.subheading ? `<p class="ocms-hero-editorial__sub">${escapeHtml(d.subheading)}</p>` : ''}
  ${d.ctaText ? `<div class="ocms-hero-editorial__cta"><a href="${escapeHtml(safeHref(d.ctaUrl))}" class="ocms-btn ocms-btn--white">${escapeHtml(d.ctaText)}</a></div>` : ''}
</section>`;
}

// --- Dark Gradient (Linear) ---
function renderHeroDark(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  // Applied directly to <section> — there is no inner content wrapper
  // here (heading/sub/actions are direct children), so the section root
  // IS the outermost meaningful content container. Note:
  // .ocms-hero-dark itself sets overflow:hidden (see overflow-chain
  // audit) — that rule is on THIS same element, not an ancestor, so it
  // does not redirect this element's own animation-timeline: view()
  // source (only an ANCESTOR's overflow can do that).
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-dark${animationClass}">
  <h1 class="ocms-hero-dark__heading">${escapeHtml(d.heading)}</h1>
  ${d.subheading ? `<p class="ocms-hero-dark__sub">${escapeHtml(d.subheading)}</p>` : ''}
  <div class="ocms-hero-dark__actions">
    ${d.ctaText ? `<a href="${escapeHtml(safeHref(d.ctaUrl))}" class="ocms-btn ocms-btn--white">${escapeHtml(d.ctaText)}</a>` : ''}
    ${d.secondaryCtaText ? `<a href="${escapeHtml(safeHref(d.secondaryCtaUrl))}" class="ocms-btn ocms-btn--white-subtle">${escapeHtml(d.secondaryCtaText)}</a>` : ''}
  </div>
</section>`;
}

// --- Fixed/Pinned ---
function renderHeroFixed(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  const bgSrc = resolveSrc(d, ctx, 'bg');
  const safeBg = sanitizeCssUrl(bgSrc);
  // The sticky child owns the bg so the url var lives there, not on
  // the outer 200vh container (which has no bg).
  const stickyStyle = safeBg ? ` style="--ocms-hero-bg: url('${safeBg}')"` : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable by a
  // dynamic ctx.data source the way word fields like `heading` can be.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-hero-fixed">
  <div class="ocms-hero-fixed__sticky"${stickyStyle}>
    <div class="ocms-hero-fixed__overlay"></div>
    <div class="ocms-hero-fixed__content${animationClass}">
      <h1 class="ocms-hero-fixed__heading">${escapeHtml(d.heading)}</h1>
      ${d.subheading ? `<p class="ocms-hero-fixed__sub">${escapeHtml(d.subheading)}</p>` : ''}
    </div>
  </div>
</section>`;
}

// Every unit this file accepts for a raw CSS length (e.g. "10vw", "120px"),
// each with its own sane upper bound — "50" means something very different
// for vw (half the viewport width) than for px (50 real pixels, tiny for a
// hero heading), so one shared number across units would be meaningless.
// This is the SINGLE source of truth for "which units are supported" — the
// regex below is DERIVED from these keys (Object.keys, not hand-typed),
// so a future unit addition/removal can't drift the accepted-shape check
// out of sync with the bound-lookup map the way two independently-
// maintained enumerations of the same domain could (this codebase's own
// philosophy.md flags "two unsynced definitions of one domain" as a
// recurring security-relevant failure class elsewhere). Without this, an
// added unit with no matching bound would make `CSS_LENGTH_MAX[unit]`
// `undefined`, and `anyNumber > undefined` is always `false` in JS — the
// bound check would silently no-op for that unit, reopening the exact
// unbounded-value gap this map exists to close.
const CSS_LENGTH_MAX: Record<string, number> = { vw: 50, vh: 50, '%': 50, rem: 30, em: 30, px: 500 };
// Task #120 (2026-10-08) wider vh cap for the generic styleOverrides path
// ONLY — hero-feature's own `height` override needs to reach at least its
// current 240vh default, with headroom above it, but a first version of
// this change raised CSS_LENGTH_MAX.vh globally, which ALSO widened
// headingSize's and contentTopOffset's own cap from 50vh to 300vh —
// found by independent review to be a real, undisclosed visitor-facing
// risk, not a harmless shared bump: a mistaken `headingSize: 300vh` (vs.
// the old 50vh ceiling) can push font-size to multiples of viewport
// height on a real visitor's phone, a known trigger for excessive GPU/
// raster memory use and tab stalls on low-end devices — a real perf/
// layout-DoS shape, not just "ugly," and specific to THOSE two props,
// which have no real reason to need anywhere near 300vh. Scoped per call
// site instead: headingSize/contentTopOffset keep the original, tighter
// CSS_LENGTH_MAX (50vh); only buildStyleOverrideCss's own generic path
// (which includes `height`, the one override that genuinely needs the
// wider range) opts into this override map.
const STYLE_OVERRIDE_LENGTH_MAX: Record<string, number> = { ...CSS_LENGTH_MAX, vh: 300 };
// A raw CSS length string — validated before it ever reaches a
// `style="--x: ..."` attribute, since (unlike escapeHtml, which only
// guards HTML-text context) an unescaped value here could break out of the
// attribute or inject arbitrary CSS. Anything not matching this shape is
// treated as absent (falls back to the CSS default in hero-variants
// above), never passed through partially-sanitized. Case-insensitive (CSS
// units themselves are case-insensitive — "10VW" is standards-valid and
// must not silently no-op) — `escapeRegExp` isn't needed since none of
// these unit strings contain regex-special characters, but `%` is escaped
// defensively since it's the one unit here that reads as plain text with
// no letters. `maxOverrides` defaults to CSS_LENGTH_MAX (the tight bound)
// — only buildStyleOverrideCss passes the wider STYLE_OVERRIDE_LENGTH_MAX.
const CSS_LENGTH_RE = new RegExp(`^(\\d+(?:\\.\\d+)?)(${Object.keys(CSS_LENGTH_MAX).map((u) => u.replace(/[%]/g, '\\%')).join('|')})$`, 'i');
function sanitizeCssLength(value: unknown, maxOverrides: Record<string, number> = CSS_LENGTH_MAX): string | undefined {
  // Trims surrounding whitespace first, matching this file's own
  // sanitizeCssUrl (image-utils.ts) precedent.
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  const match = CSS_LENGTH_RE.exec(trimmed);
  if (!match) return undefined;
  const [, numeric, rawUnit] = match;
  const unit = rawUnit.toLowerCase();
  if (Number(numeric) > maxOverrides[unit]) return undefined;
  return `${numeric}${unit}`;
}

// A raw CSS color string (Task #120, 2026-10-08) — same fail-closed,
// reject-wholesale philosophy as sanitizeCssLength above, extended to a
// different value shape since buildStyleOverrideCss needs to accept
// either a length OR a color per key (it doesn't know in advance which
// shape a given override key is meant to hold). Closed grammar, no
// url()/calc()/var()-nesting/attacker-controlled function names: hex
// (#rgb/#rgba/#rrggbb/#rrggbbaa), rgb()/rgba() and hsl()/hsla() with
// purely numeric/percentage arguments (comma-separated form only — the
// modern space-separated `rgb(255 255 255 / .5)` syntax is a disclosed,
// deliberate scope limit, not an oversight, matching this file's own
// established practice of narrowing to the common real case rather than
// chasing every valid CSS syntax variant), or the 2 keywords this hero's
// own CSS actually has a reason to accept. Numeric bounds are light
// (0-255 for rgb channels, 0-360 for hue, 0-100% for percentages) since,
// unlike a length, an out-of-range color number can't break layout or
// escape the attribute — browsers clamp it harmlessly — so this is purely
// a sanity bound, not a security one.
const CSS_COLOR_RGB_RE = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+)\s*)?\)$/i;
const CSS_COLOR_HSL_RE = /^hsla?\(\s*(\d{1,3})\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%\s*(?:,\s*(0|1|0?\.\d+)\s*)?\)$/i;
const CSS_COLOR_HEX_RE = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const CSS_COLOR_KEYWORDS = new Set(['transparent', 'currentcolor']);
function sanitizeCssColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  if (CSS_COLOR_HEX_RE.test(trimmed)) return trimmed;
  if (CSS_COLOR_KEYWORDS.has(trimmed.toLowerCase())) return trimmed.toLowerCase();
  const rgbMatch = CSS_COLOR_RGB_RE.exec(trimmed);
  if (rgbMatch) {
    const [, r, g, b] = rgbMatch;
    if ([r, g, b].every((c) => Number(c) <= 255)) return trimmed;
    return undefined;
  }
  const hslMatch = CSS_COLOR_HSL_RE.exec(trimmed);
  if (hslMatch) {
    const [, h, s, l] = hslMatch;
    if (Number(h) <= 360 && Number(s) <= 100 && Number(l) <= 100) return trimmed;
    return undefined;
  }
  return undefined;
}

// Reads a single LOOK property (per-variation design, never per-page
// content) directly off ctx.props, so a page's own words (ctx.data) can
// never silently override a variation's look. Used by headingSize,
// subheadingPosition, contentTopOffset, and styleOverrides below —
// `animation` (this file's other LOOK property) reads ctx.props too, but
// through its own dedicated helper (resolveAnimationClass, shared/
// entrance-animation/resolve.ts), not this one; this function is not the
// sole seam for every LOOK property in the file, just the one these four
// share.
function getLookProp(ctx: SectionContext, key: string): unknown {
  return ctx.props[key];
}

// `styleOverrides` — a generic escape hatch (added 2026-09-27, Max: iterating via a
// brand-new dedicated LOOK prop per tweak — headingSize, then subheadingPosition, then
// contentTopOffset — required a full FULL-tier review cycle each time, which was too
// slow for pure design tuning). Accepts a map of {cssVarSuffix: rawValue}; each valid
// entry becomes `--ocms-hero-feature-{cssVarSuffix}` set directly on the outer
// <section>. CSS custom properties inherit down the DOM by default, so this reaches
// every descendant already reading that same property via var(--..., fallback) — any
// FUTURE var() this file adds becomes settable through a pure content change (an API
// PATCH to this slot's props), with zero new prop, zero new sanitizer, zero new review
// cycle. Tries sanitizeCssLength first, then sanitizeCssColor (Task #120, 2026-10-08
// — added once a real need, the hero CTA's color, came up; before that, lengths were
// the only value shape this escape hatch needed to support). A value matching
// NEITHER validator is rejected, same as an unparseable length was before — still no
// other CSS value shape (gradients, shadows, etc.) is accepted; that remains a
// disclosed, deliberate scope limit, not an oversight.
// DISCLOSED, NOT FIXED (found by independent review): this function has no concept
// of which KEY is "supposed to" hold a length vs. a color — it accepts whichever
// shape the VALUE happens to match, regardless of key name. A value that's a
// syntactically valid LENGTH but lands on a color-typed key (e.g. an admin typo —
// `cta-color: '10vh'` instead of a real color) is still ACCEPTED (sanitizeCssLength
// matches it) and written as `--ocms-hero-feature-cta-color: 10vh`. CSS's own
// "invalid at computed-value time" rule means the var()'s fallback (e.g. `#fff`)
// does NOT kick in for this — a fallback only applies when the custom property is
// UNSET, not when it's set to a value that's syntactically fine but semantically
// wrong for the property using it — so `color` silently resolves to its CSS-wide
// initial value instead of the documented safe default. This is a real, narrow,
// non-security failure mode (a visually-wrong CTA color on an admin typo, nothing
// exploitable or injectable) — adding real key-type awareness to close it would
// reintroduce the "registry of known suffixes" friction this whole mechanism exists
// to avoid, so it's accepted as a known rough edge rather than engineered around.
// Keys are restricted to a conservative identifier shape
// (STYLE_OVERRIDE_KEY_RE) because the key becomes literal CSS/attribute text too, not
// just the value — an unvalidated key is an equally real injection surface.
// DISCLOSED, ACCEPTED LIMITATION: a key with no matching var() reference anywhere in
// this section's CSS is a genuinely silent no-op — the custom property gets set, but
// nothing reads it, so nothing visibly changes and no error surfaces anywhere. This is
// inherent to the whole design, not an oversight: the entire point of this escape hatch
// is that adding a NEW settable value never requires a code change here; a registry of
// "known valid suffixes" to catch a typo would reintroduce exactly the code-change-per-
// tweak friction this mechanism exists to remove. Mistyping a suffix that already has a
// real var() hook (e.g. "hedaing-size") is the one real footgun this leaves open.
// Precedence with dedicated named props (headingSize, contentTopOffset): those set
// their own custom property directly on their target descendant element (<h1>,
// .heading-wrap). An inline declaration on a DESCENDANT always wins over the same
// custom property inherited from this section-root style attribute — that's plain CSS
// cascade/inheritance behavior, not special-cased here — so a dedicated prop always
// takes precedence over a colliding styleOverrides entry with zero extra code.
const STYLE_OVERRIDE_KEY_RE = /^[a-z][a-z0-9-]{0,60}$/;
// STYLE_OVERRIDE_MAX_ENTRIES bounds the size of the generated style attribute —
// defense-in-depth, not a response to any known real page needing more than a handful
// of overrides at once. Caps ACCEPTED (valid) entries, deliberately not total entries
// scanned: this data is admin-authored CMS content written through an authenticated
// route — verified directly against the ACTUAL write path (a fact this exact comment
// got wrong twice before landing on the real one, each time by trusting a plausible-
// looking file instead of tracing the real call chain — see the parenthetical below):
// styleOverrides is a LOOK property, written only through the variation look editor
// (VariationLookDialog → PATCH /api/cms/sections/[type]/[presetId], apps/web/src/app/
// api/cms/sections/[type]/[presetId]/route.ts), whose handler calls resolveTenant()
// (which itself calls getSession()) before ever touching the request body — the same
// gate every other admin-authored CMS field in this codebase (items arrays, rich text,
// etc.) already carries with no equivalent scan-count limit. (Two wrong citations
// this comment made along the way, both caught by later review rounds actually
// reading the cited file instead of trusting its name: apps/web/src/app/api/cms/
// views/[id]/slots/route.ts's PATCH only reorders slots, never touches props; and
// view-patch.ts's own header comment explicitly disclaims writing raw props at all —
// "the variations look-editor PATCHes a DIFFERENT route — sections/[type]/[presetId]"
// is its own words, which is the real route cited above.)
// An earlier draft of this cap counted invalid entries too, which meant a handful of
// typos ahead of real overrides could silently crowd out later valid ones past position
// 20 — a real usability regression for the one path (raw JSON, no dedicated UI) this
// field is actually edited through today. Rejected in favor of this simpler, more
// forgiving design: every valid entry counts toward the 20-entry cap; an invalid one
// costs a cheap regex test and is otherwise free.
// STYLE_OVERRIDE_MAX_SCAN is a SEPARATE, much larger hard ceiling on total entries
// examined regardless of validity — set far above any realistic override count (20) so
// it never engages during normal use (even a page with a dozen typo'd keys ahead of a
// few real ones stays well under it), while still bounding a genuinely pathological
// payload (thousands of keys) to a fixed amount of validation work per render.
const STYLE_OVERRIDE_MAX_ENTRIES = 20;
const STYLE_OVERRIDE_MAX_SCAN = 500;
function buildStyleOverrideCss(raw: unknown, varPrefix: string): string {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return '';
  const declarations: string[] = [];
  let scanned = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (declarations.length >= STYLE_OVERRIDE_MAX_ENTRIES) break;
    if (scanned >= STYLE_OVERRIDE_MAX_SCAN) break;
    scanned++;
    if (!STYLE_OVERRIDE_KEY_RE.test(key)) continue;
    const sanitized = sanitizeCssLength(value, STYLE_OVERRIDE_LENGTH_MAX) ?? sanitizeCssColor(value);
    if (sanitized === undefined) continue;
    declarations.push(`--${varPrefix}-${key}: ${sanitized}`);
  }
  return declarations.join('; ');
}

// --- Feature (the reference design — faithful recreation) ---
function renderHeroFeature(ctx: SectionContext): string {
  const d = getCommonData(ctx);
  const bgSrc = resolveSrc(d, ctx, 'bg');
  // Reads ctx.props directly, never `d`/ctx.data — `animation` is a LOOK
  // property (docs/CMS_VARIATIONS_DESIGN.md) and must never be overridable
  // by a dynamic ctx.data source the way word fields like `heading` can be.
  // Applied to __content (the text-layer wrapper, sibling of the
  // background __bg layer). Additive alongside this section's own
  // pre-existing per-element scroll-driven reveals (heading/topbar/
  // cta keyframes below) — per resolveAnimationClass's own
  // doc comment, an active CSS Animation on a descendant is unaffected by
  // an ancestor also animating; no suppression, both simply run.
  const animationClass = resolveAnimationClass(ctx.props);

  // `headingSize`/`subheadingPosition` are LOOK properties (per-variation
  // design), same treatment as `animation` above — read from ctx.props via
  // getLookProp, never from `d`/ctx.data, so a page's own words can never
  // silently override the variation's look. Defaulting to 'above' + the
  // CSS's own hardcoded font-size preserves every existing hero-feature
  // instance's rendered appearance (the subtitle's CSS class attribute
  // does gain an explicit `--above`/`--below` suffix, but both resolve to
  // the identical existing margin rule — see the CSS comment above
  // .ocms-hero-feature__subtitle--below — so nothing visible changes).
  const headingSize = sanitizeCssLength(getLookProp(ctx, 'headingSize'));
  const headingStyle = headingSize ? ` style="--ocms-hero-feature-heading-size: ${headingSize}"` : '';
  const subheadingPosition = getLookProp(ctx, 'subheadingPosition') === 'below' ? 'below' : 'above';

  // `contentTopOffset` — same LOOK-property treatment, same sanitizer (a
  // validated CSS length is a validated CSS length regardless of which
  // property it lands on) as headingSize above. Overrides how far down
  // .heading-wrap's content starts from the top of the sticky viewport —
  // see the CSS comment on .ocms-hero-feature__heading-wrap's padding-top
  // for why the shared default (40.768vh) exists and why a page with a
  // taller content stack (a longer heading, or 'below' mode's extra
  // subtitle-after-heading row) may need a smaller value to keep its own
  // CTA button above the fold.
  const contentTopOffset = sanitizeCssLength(getLookProp(ctx, 'contentTopOffset'));
  const wrapStyle = contentTopOffset ? ` style="--ocms-hero-feature-content-top-offset: ${contentTopOffset}"` : '';

  // `styleOverrides` — the generic escape hatch, see buildStyleOverrideCss's own
  // comment above. Set on the outer <section> so it cascades to every descendant.
  const styleOverrideCss = buildStyleOverrideCss(getLookProp(ctx, 'styleOverrides'), 'ocms-hero-feature');
  const sectionStyle = styleOverrideCss ? ` style="${styleOverrideCss}"` : '';

  // Only when the heading's own next sibling really is the subtitle (i.e.
  // 'below' mode AND there IS a subheading to render) does the heading's
  // usual bottom margin need to be zeroed — see the CSS comment on
  // .ocms-hero-feature__heading--tight-bottom. A 'below' page with no
  // subheading text keeps the heading's normal margin, since in that case
  // the heading's very next sibling is still the CTA row, same as 'above'.
  const hasSubheading = !!d.subheading;
  const hasTightHeadingBottom = subheadingPosition === 'below' && hasSubheading;
  const headingClass = hasTightHeadingBottom
    ? 'ocms-hero-feature__heading ocms-hero-feature__heading--tight-bottom'
    : 'ocms-hero-feature__heading';
  const headingHtml = `<h1 class="${headingClass}"${headingStyle}>${escapeHtml(d.heading)}</h1>`;
  const subtitleHtml = hasSubheading
    ? `<p class="ocms-hero-feature__subtitle ocms-hero-feature__subtitle--${subheadingPosition}">${escapeHtml(d.subheading)}</p>`
    : '';
  const headingWrapInner = subheadingPosition === 'below'
    ? `${headingHtml}\n      ${subtitleHtml}`
    : `${subtitleHtml}\n      ${headingHtml}`;

  return `<section class="ocms-hero-feature"${sectionStyle}>
  <div class="ocms-hero-feature__bg">
    ${bgSrc ? `<img class="ocms-hero-feature__media" src="${escapeHtml(bgSrc)}" alt="" />` : ''}
    <div class="ocms-hero-feature__gradient"></div>
  </div>
  <div class="ocms-hero-feature__content${animationClass}">
    <div class="ocms-hero-feature__topbar">
      ${d.siteName ? `<span class="ocms-hero-feature__logo">${escapeHtml(d.siteName)}</span>` : ''}
    </div>
    <div class="ocms-hero-feature__heading-wrap"${wrapStyle}>
      ${headingWrapInner}
      ${(d.ctaText || d.contactEmail || d.contactPhone) ? `<div class="ocms-hero-feature__cta-row">
        ${d.ctaText ? `<a href="${escapeHtml(safeHref(d.ctaUrl))}" class="ocms-hero-feature__cta">${escapeHtml(d.ctaText)}</a>` : '<span></span>'}
        ${(d.contactEmail || d.contactPhone) ? `<p class="ocms-hero-feature__contact">${[d.contactEmail, d.contactPhone].filter(Boolean).map((line) => escapeHtml(line)).join('<br>')}</p>` : ''}
      </div>` : ''}
    </div>
  </div>
</section>`;
}

// ===========================================
// REGISTRATION
// ===========================================

const baseMeta = {
  category: 'hero' as const,
  expectedDataSource: 'static' as const,
  requiredProps: ['heading'],
  optionalProps: ['subheading', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl', 'backgroundUrl', 'backgroundAssetId', 'imageUrl', 'imageAssetId', 'animation'],
};

registerSection({ id: 'hero-diagonal', name: 'Hero — Diagonal (icomat)', description: 'Heading bottom-left, subheading center-right, diagonal tension', ...baseMeta }, renderHeroDiagonal, sharedHeroCSS);
registerSection({ id: 'hero-centered', name: 'Hero — Centered (Vercel)', description: 'Centered heading, subtitle, and CTAs on clean background', ...baseMeta }, renderHeroCentered, sharedHeroCSS);
registerSection({ id: 'hero-split-image', name: 'Hero — Split Image', description: 'Text left half, image right half, no overlay', ...baseMeta }, renderHeroSplitImage, sharedHeroCSS);
registerSection({ id: 'hero-editorial', name: 'Hero — Editorial (Giant Text)', description: 'Massive heading fills viewport, subtitle and CTA at bottom corners', ...baseMeta }, renderHeroEditorial, sharedHeroCSS);
registerSection({ id: 'hero-dark-gradient', name: 'Hero — Dark Gradient (Linear)', description: 'Dark background with subtle gradient accents, centered text', ...baseMeta }, renderHeroDark, sharedHeroCSS);
registerSection({ id: 'hero-fixed', name: 'Hero — Fixed/Pinned', description: 'Hero stays pinned while page scrolls over it — serif italic heading centered at bottom', ...baseMeta }, renderHeroFixed, sharedHeroCSS);
registerSection({ id: 'hero-feature', name: 'Hero — Feature', description: 'Sticky parallax bg, subtitle+heading+CTA stacked left-justified, natural transition', ...baseMeta, optionalProps: [...baseMeta.optionalProps, 'siteName', 'contactEmail', 'contactPhone', 'headingSize', 'subheadingPosition', 'contentTopOffset', 'styleOverrides'] }, renderHeroFeature, sharedHeroCSS);
