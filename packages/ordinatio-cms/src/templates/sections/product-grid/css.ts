// ===========================================
// PRODUCT-GRID — CSS generator
// ===========================================
// Pure function: ProductGridLayout → CSS string.
// Generates grid placement + parallax keyframes + animation
// assignments from the typed spec. Paired with ./constraints.ts
// so that any layout that compiles here also passes the
// constraint test.
// ===========================================

import type { ProductGridLayout } from './layout';

function buildPositionRules(layout: ProductGridLayout, selector: string): string {
  const { amplitude, cards } = layout;
  return cards
    .map((card, i) => {
      const marginRule = card.marginTop !== 0 ? ` margin-top: ${card.marginTop}vw;` : '';
      // Per-card amplitude override (2026-09-16) — emitted as a custom
      // property on every card (not just overridden ones) so the shared
      // keyframes below can read a single var() with no separate
      // per-amplitude keyframe duplication. Static cards get it too
      // (harmless — never referenced, since they get no animation rule).
      // vw, not px (2026-09-16 unit-consistency conversion — see layout.ts's
      // top-level doc comment).
      const effectiveAmp = card.amplitude ?? amplitude;
      const ampRule = ` --ocms-pg-amp: ${effectiveAmp}vw;`;
      // z-index descends by document order (2026-09-17, replacing an
      // earlier attempt that moved each title's own text position
      // instead — Max: "you have to change the z-index on the cards.
      // that's the real fix"). EARLIER cards get a HIGHER z-index than
      // every LATER card, unconditionally, so a card's own title (which
      // lives INSIDE its own card, at a plain centered position — see
      // feature-sections.ts) can never be painted over by a later,
      // deliberately-overlapping card's photo. This works at the CARD
      // level specifically because each `.ocms-product-grid__item` is
      // position:relative — giving it an explicit z-index makes it
      // compare GLOBALLY against every other card. A title's OWN
      // z-index could never do this on its own: the parallax
      // animation's `transform` makes each card establish its own CSS
      // stacking context, so a title's z-index only ever wins within
      // ITS OWN card, never against a different, later sibling card.
      const zIndexRule = ` z-index: ${cards.length - i};`;
      return `${selector}:nth-child(${i + 1}) { grid-column: ${card.column};${marginRule}${ampRule}${zIndexRule} }`;
    })
    .join('\n');
}

function buildAnimationAssignmentRules(layout: ProductGridLayout, selector: string): string {
  const { cards } = layout;

  const upSelectors = cards
    .map((c, i) => (c.parallax === 'up' ? `${selector}:nth-child(${i + 1})` : null))
    .filter((s): s is string => s !== null)
    .join(',\n');

  const downSelectors = cards
    .map((c, i) => (c.parallax === 'down' ? `${selector}:nth-child(${i + 1})` : null))
    .filter((s): s is string => s !== null)
    .join(',\n');

  const parallaxSelectors = cards
    .map((c, i) => (c.parallax !== 'static' ? `${selector}:nth-child(${i + 1})` : null))
    .filter((s): s is string => s !== null)
    .join(',\n');

  return `${upSelectors ? `${upSelectors} {
  animation: ocms-pg-parallax-up linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
  will-change: transform;
}` : ''}
${downSelectors ? `${downSelectors} {
  animation: ocms-pg-parallax-down linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
  will-change: transform;
}` : ''}
${parallaxSelectors ? `@supports not (animation-timeline: view()) {
  ${parallaxSelectors} { animation: none; transform: none; }
}` : ''}`;
}

/**
 * Generate just the layout-and-parallax slice of the product-grid CSS.
 * The rest of the product-grid styling (container, titles, hover,
 * mobile) stays in feature-sections.ts — that's stable and doesn't need
 * generation.
 */
export function generateLayoutCSS(layout: ProductGridLayout): string {
  const { amplitude } = layout;
  const positions = buildPositionRules(layout, '.ocms-product-grid__item');
  const animRules = buildAnimationAssignmentRules(layout, '.ocms-product-grid__item');

  return `
${positions}

/* translateY() reads each element's OWN --ocms-pg-amp (set per-card in
   the position rules above), so one shared keyframe pair gives every
   card its own speed — no per-card keyframe duplication needed. calc()
   is required for the negated side: "-var(--x)" is not valid CSS.
   vw, not px (2026-09-16 unit-consistency conversion). */
@keyframes ocms-pg-parallax-up {
  from { transform: translateY(var(--ocms-pg-amp, ${amplitude}vw)); }
  to   { transform: translateY(calc(-1 * var(--ocms-pg-amp, ${amplitude}vw))); }
}
@keyframes ocms-pg-parallax-down {
  from { transform: translateY(calc(-1 * var(--ocms-pg-amp, ${amplitude}vw))); }
  to   { transform: translateY(var(--ocms-pg-amp, ${amplitude}vw)); }
}
${animRules}
`.trim();
}

