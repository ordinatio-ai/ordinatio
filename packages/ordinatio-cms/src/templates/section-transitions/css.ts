// Section transitions: the stylesheet.
//
// The browser plays every move by itself (sticky positioning, a fixed box
// seen through a clipped opening, and animations tied to the scroll). The
// small page script (./script.ts) only measures each section and puts classes
// on it; this file is what those classes look like. Without the script no
// class is set and the page scrolls the plain way.
//
// What the server writes for each section (see ./render.ts):
//   <div class="ocms-transition" data-ocms-transition="in/out">
//     <div class="ocms-transition__box"> ...the section... </div>
//   </div>
// Classes the script sets on the outer element:
//   ocms-transition--stack: stays put once its end is in view; the next section slides up over it.
//   ocms-transition--lift:  slides up and away like a curtain. It keeps its own height.
//   ocms-transition--under: stands still behind the curtain and fills the window.
//   ocms-transition--iris:  stands still and shows through an opening that grows.
//   ocms-transition--fill, --tight, --in-<move>, --out-<move>: see the rules below.
// The element after a section that waits gets ocms-transition-after; the
// element after the last section (usually the bottom bar) ocms-transition-end.
//
// A site can set two colors, anywhere above the sections (for example on :root):
//   --ocms-transition-shadow     the color of every shadow the moves throw (default black)
//   --ocms-transition-peel-back  the pale back of the sticker in "up-peel" (default a warm white)

import { bump, drip, scallops, teeth, teethDown } from './shapes';

/** The big outlines, by the move that needs them. Left out of a page that does not use the move: the two tooth outlines alone are about 25 KB. */
const SHAPE_KEYFRAMES: ReadonlyArray<{ move: string; css: () => string }> = [
  { move: 'pull', css: () => `@keyframes ocms-tr-in-pull { from { clip-path: ${bump(1)}; } to { clip-path: ${bump(0)}; } }` },
  { move: 'wave', css: () => `@keyframes ocms-tr-in-wave { from { clip-path: ${scallops(1)}; } to { clip-path: ${scallops(0)}; } }` },
  { move: 'zigzag', css: () => `@keyframes ocms-tr-in-zigzag { from { clip-path: ${teeth(1)}; } to { clip-path: ${teeth(0)}; } }` },
  { move: 'up-teeth', css: () => `@keyframes ocms-tr-out-teeth { from { clip-path: ${teethDown(0)}; } to { clip-path: ${teethDown(1)}; } }` },
  { move: 'up-melt', css: () => `@keyframes ocms-tr-out-melt { from { clip-path: ${drip(0)}; } to { clip-path: ${drip(1)}; } }` },
];

/** A shadow color at a given strength, mixed from the one color a site can set. */
const shadow = (percent: number): string => `color-mix(in srgb, var(--ocms-transition-shadow, #000) ${percent}%, transparent)`;

const BASE_CSS = `
/* Section transitions: how sections hand over while scrolling. The page script measures each section and marks it; without it the page scrolls the plain way. */
.ocms-transition, .ocms-transition-end { --ocms-tr-shadow-soft: ${shadow(34)}; --ocms-tr-shadow-mid: ${shadow(45)}; --ocms-tr-shadow-edge: ${shadow(50)}; --ocms-tr-shadow-strong: ${shadow(60)}; }
/* The inner box around a section's content. By itself it changes nothing. */
.ocms-transition__box { display: contents; }
.ocms-transition--stack { position: sticky; top: var(--ocms-tr-stick, 0px); z-index: var(--ocms-tr-z, 1); }
.ocms-transition--lift { position: relative; z-index: var(--ocms-tr-z, 1); }
/* A section with no background of its own would let the section under it show through. So the outer element is painted in the page's color (the script reads it from the page). */
.ocms-transition--stack, .ocms-transition--lift { background-color: var(--ocms-tr-page, #fff); }
/* Time to stand on a section. --fill: a section that gets covered fills the window, its content in the middle. -after: the next section (or the bottom bar) waits a stretch of scrolling before it comes in; the script sets how long. */
.ocms-transition--fill { min-height: var(--ocms-tr-vh, 100vh); display: flex; flex-direction: column; justify-content: center; }
.ocms-transition--fill > .ocms-transition__box > * { width: 100%; box-sizing: border-box; flex: 1 0 auto; align-content: center; }
.ocms-transition-after { margin-top: var(--ocms-tr-gap, 0px); }
/* A waiting section is an opening, one window high, that scrolls right behind its curtain. Its content is fixed to the window and shows only inside the opening. So the content stands perfectly still, however fast the page is scrolled. */
.ocms-transition--under { position: relative; z-index: var(--ocms-tr-z, 1); height: var(--ocms-tr-vh, 100vh); box-sizing: border-box; clip-path: inset(calc(-1 * var(--ocms-tr-up, 0px)) 0 calc(-1 * var(--ocms-tr-vh, 100vh)) 0); }
/* (The opening also reaches up behind its curtain, by the curtain's height. A plain curtain hides that part anyway; a curtain that goes out crooked or smaller shows the still content around its edges.) */
/* (The opening reaches one window height below the section, behind whatever slides over next. So when the next section comes up crooked or smaller, the still content shows around its edges, not the page far behind.) */
.ocms-transition--under > .ocms-transition__box { position: fixed; top: 0; left: 0; right: 0; height: var(--ocms-tr-vh, 100vh); box-sizing: border-box; background: var(--ocms-tr-page, #fff); display: flex; flex-direction: column; justify-content: center; }
/* The section keeps its full width inside the stretched box and fills it, its content in the middle. */
.ocms-transition--under > .ocms-transition__box > * { width: 100%; box-sizing: border-box; flex: 1 0 auto; align-content: center; }
/* Every section throws a soft shadow up and down, so the one on top always reads as on top. */
.ocms-transition--stack, .ocms-transition--lift, .ocms-transition--under { box-shadow: 0 -18px 44px var(--ocms-tr-shadow-soft), 0 18px 44px var(--ocms-tr-shadow-soft); }
/* A waiting section that is a little too tall for the window gives up its empty space above and below, so it fits. */
.ocms-transition--tight > .ocms-transition__box > * { padding-top: 28px; padding-bottom: 28px; }
/* The section that slides up throws a stronger shadow down onto the section it reveals, so the lifting edge is easy to see. */
.ocms-transition--lift { box-shadow: 0 -18px 44px var(--ocms-tr-shadow-soft), 0 26px 54px var(--ocms-tr-shadow-strong), 0 6px 14px var(--ocms-tr-shadow-mid); }
/* A tilted section is wider than the window for a moment. That must not make the page scroll sideways. ("hidden" would stop sections from staying put; "clip" does not.) */
html, body { overflow-x: clip; }
.ocms-transition__edge, .ocms-transition__ring { display: none; }
/* The lively forms of the two moves. They follow the scroll exactly: the browser plays them itself. A browser that cannot do this, or a visitor who asked for less motion, gets the plain slide over and slide up.
   Every one of them throws a soft shadow, so it reads as lying on top of the section under it. A shaped edge is a small extra strip (.ocms-transition__edge, put in by the script): the strip carries the shadow and the shape inside it (the i element) changes, so the shadow follows the shape. The strip is cut off where it meets its section, so no shadow falls on the section itself. */
@supports (animation-timeline: view()) { @media (prefers-reduced-motion: no-preference) {
  /* Coming in crooked: the section comes up tilted and a little smaller, with a belly in its top edge, and straightens as it fills the window. "right" means the right side comes up first. */
  .ocms-transition--in-tilt-right, .ocms-transition--in-tilt-left { transform-origin: 50% 100%; overflow: clip; box-shadow: 0 -22px 50px var(--ocms-tr-shadow-edge), 0 18px 44px var(--ocms-tr-shadow-soft); animation: ocms-tr-in-tilt-right linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
  .ocms-transition--in-tilt-left { animation-name: ocms-tr-in-tilt-left; }
  /* Shaped top edges. Thumb pull: a bump rises from the middle of the top edge, as if a thumb pulled it up. Wavy edge: a row of round humps. Zigzag: teeth, like a torn ticket. Each flattens as the section arrives. */
  .ocms-transition--in-pull, .ocms-transition--in-wave, .ocms-transition--in-zigzag, .ocms-transition--out-melt, .ocms-transition--iris { view-timeline-name: --ocms-tr-part; }
  /* A section with a shaped top edge throws no straight shadow upward: the strip's own shadow follows the shape. */
  .ocms-transition--in-pull, .ocms-transition--in-wave, .ocms-transition--in-zigzag { box-shadow: 0 18px 44px var(--ocms-tr-shadow-soft); }
  .ocms-transition--in-pull > .ocms-transition__edge--top, .ocms-transition--in-wave > .ocms-transition__edge--top, .ocms-transition--in-zigzag > .ocms-transition__edge--top { display: block; position: absolute; left: 0; right: 0; bottom: calc(100% - 1px); height: clamp(90px, 13vw, 260px); filter: drop-shadow(0 -10px 16px var(--ocms-tr-shadow-edge)); clip-path: inset(-80px 0 0 0); pointer-events: none; }
  .ocms-transition--in-wave > .ocms-transition__edge--top { height: clamp(40px, 5vw, 110px); }
  .ocms-transition--in-zigzag > .ocms-transition__edge--top { height: clamp(30px, 3.4vw, 76px); }
  .ocms-transition__edge > i { display: block; height: 100%; background: var(--ocms-tr-bg, #fff); animation: ocms-tr-in-pull cubic-bezier(0.5, 0, 0.9, 0.5) both; animation-timeline: --ocms-tr-part; animation-range: entry 0% entry 100%; }
  .ocms-transition--in-wave > .ocms-transition__edge--top > i { animation-name: ocms-tr-in-wave; animation-timing-function: cubic-bezier(0.6, 0, 0.9, 0.4); }
  .ocms-transition--in-zigzag > .ocms-transition__edge--top > i { animation-name: ocms-tr-in-zigzag; animation-timing-function: cubic-bezier(0.6, 0, 0.9, 0.4); }
  /* Porthole and curtains: the section stands still and shows through an opening that grows as the page is scrolled: a circle from the middle, or a slit that widens to both sides. Its outer element is see-through and casts no shadow; a dark soft rim (.ocms-transition__ring, behind the content) grows with the opening and falls on the section under it. */
  .ocms-transition--iris { background: transparent !important; box-shadow: none !important; clip-path: inset(calc(-1 * var(--ocms-tr-vh, 100vh)) 0 calc(-1 * var(--ocms-tr-vh, 100vh)) 0); }
  .ocms-transition--iris > .ocms-transition__box { animation: ocms-tr-in-porthole linear both; animation-timeline: --ocms-tr-part; animation-range: entry 0% entry 100%; }
  .ocms-transition--in-curtains > .ocms-transition__box { animation-name: ocms-tr-in-curtains; }
  .ocms-transition--iris > .ocms-transition__ring { display: block; position: fixed; top: 0; left: 0; right: 0; height: var(--ocms-tr-vh, 100vh); pointer-events: none; animation: ocms-tr-ring linear both; animation-timeline: --ocms-tr-part; animation-range: entry 0% entry 100%; }
  .ocms-transition--in-porthole > .ocms-transition__ring { background: radial-gradient(circle farthest-corner at 50% 50%, transparent var(--ocms-tr-rim), var(--ocms-tr-shadow-edge) var(--ocms-tr-rim), transparent calc(var(--ocms-tr-rim) + 5%)); }
  .ocms-transition--in-curtains > .ocms-transition__ring { background: linear-gradient(to left, var(--ocms-tr-shadow-edge), transparent) calc(50% - var(--ocms-tr-slit) / 2 - 20px) 0 / 40px 100% no-repeat, linear-gradient(to right, var(--ocms-tr-shadow-edge), transparent) calc(50% + var(--ocms-tr-slit) / 2 + 20px) 0 / 40px 100% no-repeat; }
  /* Sticker peel: the section stays where it is and is peeled away from its bottom right corner, like a sticker, until all of it is gone. The folded-back part shows the pale back of the sticker and throws a shadow on it. The section underneath stands still the whole time. (The cut-out starts 300px above the section, so a shaped top edge of the same section still shows.) */
  /* No box shadow on a sticker: where the cut-out ends on a half pixel, a thin line of that shadow would show along the sticker's bottom edge. */
  .ocms-transition--out-peel { box-shadow: none !important; }
  /* The section under a sticker is tucked up by one pixel, for the same reason. */
  .ocms-transition--out-peel + .ocms-transition--under { margin-top: -1px; }
  .ocms-transition--out-peel { clip-path: polygon(0 -300px, 100% -300px, 100% calc(100% - var(--ocms-tr-peel)), calc(100% - var(--ocms-tr-peel)) 100%, 0 100%); animation: ocms-tr-out-peel linear both; animation-range: entry 0% entry 100%; }
  /* The folded-back part lies above everything inside the section: a section's own content may be raised (the centered call-to-action section sets z-index 3 on itself) and would otherwise cover it. The number only counts inside this section, which is a layer of its own. */
  .ocms-transition--out-peel::after { content: ''; position: absolute; z-index: 9999; right: 0; bottom: 0; width: var(--ocms-tr-peel); height: var(--ocms-tr-peel); background: linear-gradient(135deg, var(--ocms-transition-peel-back, #f6f2ea) 0%, color-mix(in srgb, var(--ocms-transition-peel-back, #f6f2ea) 91%, #000) 30%, color-mix(in srgb, var(--ocms-transition-peel-back, #f6f2ea) 80%, #000) 50%, transparent 50%); filter: drop-shadow(-12px -12px 16px var(--ocms-tr-shadow-edge)); pointer-events: none; }
  /* Going out crooked: a section that slides up tilts and shrinks a little as it goes, with a belly in its bottom edge. */
  .ocms-transition--out-tilt-right, .ocms-transition--out-tilt-left { transform-origin: 50% 0%; overflow: clip; box-shadow: 0 26px 54px var(--ocms-tr-shadow-strong), 0 6px 14px var(--ocms-tr-shadow-mid); animation: ocms-tr-out-tilt-right linear both; animation-timeline: view(); animation-range-start: var(--ocms-tr-out-start, exit 0%); animation-range-end: exit 100%; }
  .ocms-transition--out-tilt-left { animation-name: ocms-tr-out-tilt-left; }
  /* Going out with teeth: a section that slides up grows rounded teeth along its bottom edge. */
  .ocms-transition--out-teeth > .ocms-transition__edge--bottom { display: block; position: absolute; left: 0; right: 0; top: calc(100% - 1px); height: clamp(30px, 3.4vw, 76px); filter: drop-shadow(0 12px 16px var(--ocms-tr-shadow-edge)); clip-path: inset(0 0 -80px 0); pointer-events: none; }
  .ocms-transition--out-teeth > .ocms-transition__edge--bottom > i { animation: ocms-tr-out-teeth cubic-bezier(0.1, 0.7, 0.3, 1) both; animation-timeline: --ocms-tr-part; animation-range-start: var(--ocms-tr-out-start, exit 0%); animation-range-end: exit 100%; }
  /* Sinking back: a section that stays shrinks back (straight, or with a tilt) while the next section comes over it, like a card pushed into the deck. It moves in step with the next section (the script names that section's place in the window). It uses the separate scale, rotate and translate properties, so a section can come in crooked and still sink back later. */
  .ocms-transition--out-sink, .ocms-transition--out-sink-right, .ocms-transition--out-sink-left { transform-origin: 50% 40%; animation: ocms-tr-out-sink linear both; animation-range: entry 0% entry 100%; }
  .ocms-transition--out-sink-right { animation-name: ocms-tr-out-sink-right; }
  .ocms-transition--out-sink-left { animation-name: ocms-tr-out-sink-left; }
  .ocms-transition--in-tilt-right.ocms-transition--out-sink, .ocms-transition--in-tilt-left.ocms-transition--out-sink, .ocms-transition--in-tilt-right.ocms-transition--out-sink-right, .ocms-transition--in-tilt-left.ocms-transition--out-sink-right, .ocms-transition--in-tilt-right.ocms-transition--out-sink-left, .ocms-transition--in-tilt-left.ocms-transition--out-sink-left { animation-name: ocms-tr-in-tilt-right, ocms-tr-out-sink; animation-range: entry 0% entry 100%, entry 0% entry 100%; }
  .ocms-transition--in-tilt-left[class*="ocms-transition--out-sink"] { animation-name: ocms-tr-in-tilt-left, ocms-tr-out-sink; }
  .ocms-transition--in-tilt-right.ocms-transition--out-sink-right { animation-name: ocms-tr-in-tilt-right, ocms-tr-out-sink-right; }
  .ocms-transition--in-tilt-right.ocms-transition--out-sink-left { animation-name: ocms-tr-in-tilt-right, ocms-tr-out-sink-left; }
  .ocms-transition--in-tilt-left.ocms-transition--out-sink-right { animation-name: ocms-tr-in-tilt-left, ocms-tr-out-sink-right; }
  .ocms-transition--in-tilt-left.ocms-transition--out-sink-left { animation-name: ocms-tr-in-tilt-left, ocms-tr-out-sink-left; }
  /* Going out melty: a drip grows from the middle of the bottom edge of a section that slides up, as if it stuck to what is underneath. */
  .ocms-transition--out-melt > .ocms-transition__edge--bottom { display: block; position: absolute; left: 0; right: 0; top: calc(100% - 1px); height: clamp(90px, 13vw, 260px); filter: drop-shadow(0 12px 16px var(--ocms-tr-shadow-edge)); clip-path: inset(0 0 -80px 0); pointer-events: none; }
  .ocms-transition--out-melt > .ocms-transition__edge--bottom > i { animation: ocms-tr-out-melt cubic-bezier(0.2, 0.6, 0.4, 1) both; animation-timeline: --ocms-tr-part; animation-range-start: var(--ocms-tr-out-start, exit 0%); animation-range-end: exit 100%; }
} }
@keyframes ocms-tr-in-tilt-right {
  from { transform: rotate(-6deg) scale(0.84); border-radius: 50% 50% 0 0 / 120px 120px 0 0; }
  60% { transform: rotate(-2.5deg) scale(0.94); border-radius: 50% 50% 0 0 / 70px 70px 0 0; }
  to { transform: rotate(0deg) scale(1); border-radius: 50% 50% 0 0 / 0px 0px 0 0; }
}
@keyframes ocms-tr-in-tilt-left {
  from { transform: rotate(6deg) scale(0.84); border-radius: 50% 50% 0 0 / 120px 120px 0 0; }
  60% { transform: rotate(2.5deg) scale(0.94); border-radius: 50% 50% 0 0 / 70px 70px 0 0; }
  to { transform: rotate(0deg) scale(1); border-radius: 50% 50% 0 0 / 0px 0px 0 0; }
}
@keyframes ocms-tr-in-porthole { from { clip-path: circle(0% at 50% 50%); } to { clip-path: circle(72% at 50% 50%); } }
@keyframes ocms-tr-in-curtains { from { clip-path: inset(0 50% 0 50%); } to { clip-path: inset(0 0% 0 0%); } }
/* The rim of the opening: for the circle, how far out it is (72% of the circle measure is 101.8% of the gradient's); for the slit, how wide it is. */
@property --ocms-tr-rim { syntax: '<percentage>'; inherits: false; initial-value: 0%; }
@property --ocms-tr-slit { syntax: '<percentage>'; inherits: false; initial-value: 0%; }
@keyframes ocms-tr-ring { from { --ocms-tr-rim: 0%; --ocms-tr-slit: 0%; } to { --ocms-tr-rim: 101.8%; --ocms-tr-slit: 100%; } }
@property --ocms-tr-peel { syntax: '<length>'; inherits: true; initial-value: 0px; }
@keyframes ocms-tr-out-peel { from { --ocms-tr-peel: 0px; } to { --ocms-tr-peel: calc(100vw + 100vh); } }
@keyframes ocms-tr-out-tilt-right {
  from { transform: rotate(0deg) scale(1); border-radius: 0 0 50% 50% / 0 0 0px 0px; }
  40% { transform: rotate(-2.5deg) scale(0.94); border-radius: 0 0 50% 50% / 0 0 70px 70px; }
  to { transform: rotate(-6deg) scale(0.84); border-radius: 0 0 50% 50% / 0 0 120px 120px; }
}
@keyframes ocms-tr-out-tilt-left {
  from { transform: rotate(0deg) scale(1); border-radius: 0 0 50% 50% / 0 0 0px 0px; }
  40% { transform: rotate(2.5deg) scale(0.94); border-radius: 0 0 50% 50% / 0 0 70px 70px; }
  to { transform: rotate(6deg) scale(0.84); border-radius: 0 0 50% 50% / 0 0 120px 120px; }
}
@keyframes ocms-tr-out-sink { from { scale: 1; translate: 0 0; } to { scale: 0.86; translate: 0 -4%; } }
@keyframes ocms-tr-out-sink-right { from { scale: 1; rotate: 0deg; translate: 0 0; } to { scale: 0.86; rotate: -4deg; translate: 0 -4%; } }
@keyframes ocms-tr-out-sink-left { from { scale: 1; rotate: 0deg; translate: 0 0; } to { scale: 0.86; rotate: 4deg; translate: 0 -4%; } }
/* Whatever comes after the last section (usually the bottom bar) lies above every section. */
.ocms-transition-end { position: relative; z-index: 999 !important; box-shadow: 0 -18px 44px var(--ocms-tr-shadow-soft); }
`.trim();

/**
 * The stylesheet for section transitions. `usedMoves` is the set of words in
 * use on the page: the big outlines of moves that are not in it are left out.
 * Called with nothing, it returns everything.
 */
export function sectionTransitionsCss(usedMoves?: Iterable<string>): string {
  const used = usedMoves ? new Set(usedMoves) : null;
  const shapes = SHAPE_KEYFRAMES.filter(shape => used === null || used.has(shape.move)).map(shape => shape.css());
  return [BASE_CSS, ...shapes].join('\n');
}
