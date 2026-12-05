import { describe, expect, it } from 'vitest';
import { sectionTransitionsCss } from './css';
import { polygonPointCount } from './shapes';

// The name of the site this came from, spelled out in parts so the file does not carry it.
const SOURCE_SITE_NAME = new RegExp(['cran', 'berry'].join(''), 'i');

const everything = sectionTransitionsCss();

describe('section transitions stylesheet', () => {
  it('names nothing after the site it came from: every class, variable and animation is the package\'s own', () => {
    expect(everything).not.toMatch(/\bcb-/);
    expect(everything).not.toMatch(SOURCE_SITE_NAME);
    expect(everything).not.toContain('57, 1, 9');
    const classes = [...everything.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(match => match[1]).filter(name => !/^\d/.test(name));
    for (const name of classes) expect(name.startsWith('ocms-transition'), name).toBe(true);
    const keyframes = [...everything.matchAll(/@keyframes ([\w-]+)/g)].map(match => match[1]);
    for (const name of keyframes) expect(name.startsWith('ocms-tr-'), name).toBe(true);
  });

  it('cannot end the style element it is written into', () => {
    expect(everything.toLowerCase()).not.toContain('</style');
    // The only angle brackets are the value types of the three registered variables.
    expect(everything.replace(/syntax: '<(percentage|length)>'/g, '')).not.toContain('<');
  });

  it('is balanced: every brace and bracket that opens also closes', () => {
    const count = (char: string) => everything.split(char).length - 1;
    expect(count('{')).toBe(count('}'));
    expect(count('(')).toBe(count(')'));
    expect(count('/*')).toBe(count('*/'));
  });

  it('takes its shadow color and the sticker\'s back from variables a site can set, with a fallback each', () => {
    expect(everything).toContain('var(--ocms-transition-shadow, #000)');
    expect(everything).toContain('var(--ocms-transition-peel-back, #f6f2ea)');
    // No shadow is written with a fixed color.
    expect(everything).not.toMatch(/(box-shadow|drop-shadow)[^;]*rgba?\(/);
  });

  it('defines every animation it uses', () => {
    const defined = new Set([...everything.matchAll(/@keyframes ([\w-]+)/g)].map(match => match[1]));
    const used = new Set([...everything.matchAll(/(?<!--)ocms-tr-(?:in|out)-[\w-]+|(?<!--)ocms-tr-ring/g)].map(match => match[0]));
    for (const name of used) expect(defined.has(name), name).toBe(true);
    expect(defined.size).toBeGreaterThanOrEqual(15);
  });

  it('keeps the lively moves behind a check for scroll-tied animations and for a visitor who asked for less motion', () => {
    const guard = everything.indexOf('@supports (animation-timeline: view()) { @media (prefers-reduced-motion: no-preference) {');
    expect(guard).toBeGreaterThan(0);
    // Every rule that ties an animation to the scroll comes after the guard opens.
    const first = everything.indexOf('animation-timeline:');
    expect(first).toBeGreaterThan(guard);
  });

  it('keeps the page from scrolling sideways with clip, not hidden (hidden would stop sections from staying put)', () => {
    expect(everything).toContain('html, body { overflow-x: clip; }');
    expect(everything).not.toContain('overflow-x: hidden');
  });

  it('holds the lessons paid for: the still content is fixed inside a clipped opening, the sticker has no box shadow, sinking uses the separate properties', () => {
    expect(everything).toMatch(/\.ocms-transition--under \{[^}]*clip-path: inset\(calc\(-1 \* var\(--ocms-tr-up, 0px\)\) 0 calc\(-1 \* var\(--ocms-tr-vh, 100vh\)\) 0\)/);
    expect(everything).toMatch(/\.ocms-transition--under > \.ocms-transition__box \{ position: fixed;/);
    expect(everything).toContain('.ocms-transition--out-peel { box-shadow: none !important; }');
    expect(everything).toContain('.ocms-transition--out-peel + .ocms-transition--under { margin-top: -1px; }');
    expect(everything).toContain('polygon(0 -300px, 100% -300px');
    expect(everything).toMatch(/@keyframes ocms-tr-out-sink \{ from \{ scale: 1; translate: 0 0; \}/);
    expect(everything).toMatch(/\.ocms-transition--stack \{ position: sticky; top: var\(--ocms-tr-stick, 0px\)/);
    expect(everything).toContain('.ocms-transition-end { position: relative; z-index: 999 !important;');
  });

  it('sticker peel: the folded-back corner belongs to the element that is cut and animated, gets the animated length, and lies above the section\'s own content', () => {
    // The element that animates the peel length is the one that is cut along the diagonal.
    const cut = /(\.[\w-]+) \{ clip-path: polygon\(0 -300px[^}]*animation: ocms-tr-out-peel /.exec(everything);
    expect(cut).not.toBeNull();
    // The flap is that same element's ::after, sized by the same length, positioned against it.
    const flap = new RegExp(`${cut![1].replace('.', '\\.')}::after \\{([^}]*)\\}`).exec(everything);
    expect(flap).not.toBeNull();
    expect(flap![1]).toContain("content: ''");
    expect(flap![1]).toContain('position: absolute');
    expect(flap![1]).toContain('width: var(--ocms-tr-peel); height: var(--ocms-tr-peel)');
    // The length is a registered, inherited length, so it animates and reaches the ::after.
    expect(everything).toContain("@property --ocms-tr-peel { syntax: '<length>'; inherits: true; initial-value: 0px; }");
    // Above raised content inside the section (sections in the package set z-index up to 3 on themselves).
    expect(Number(/z-index: (\d+)/.exec(flap![1])?.[1])).toBeGreaterThan(100);
    // The pale half ends exactly on the cut, and its color has a fallback that is not see-through.
    expect(flap![1]).toMatch(/linear-gradient\(135deg, var\(--ocms-transition-peel-back, #f6f2ea\) 0%.* 50%, transparent 50%\)/);
    // Nothing between the element and its flap clips or contains it.
    expect(everything).not.toMatch(/\.ocms-transition--out-peel[^{]*\{[^}]*(overflow|contain):/);
  });

  it('every shaped animation starts and ends on outlines with the same number of points', () => {
    const shaped = [...everything.matchAll(/@keyframes (ocms-tr-[\w-]+) \{ from \{ clip-path: (polygon\([^)]*\)); \} to \{ clip-path: (polygon\([^)]*\)); \} \}/g)];
    expect(shaped.map(match => match[1]).sort()).toEqual(['ocms-tr-in-pull', 'ocms-tr-in-wave', 'ocms-tr-in-zigzag', 'ocms-tr-out-melt', 'ocms-tr-out-teeth']);
    for (const [, name, from, to] of shaped) expect(polygonPointCount(from), name).toBe(polygonPointCount(to));
  });

  it('leaves out the big outlines of moves a page does not use', () => {
    const plain = sectionTransitionsCss([]);
    expect(plain).not.toContain('polygon(0.0%');
    expect(plain).not.toContain('@keyframes ocms-tr-in-zigzag');
    expect(plain.length).toBeLessThan(everything.length / 2);
    const withPull = sectionTransitionsCss(['pull', 'stay']);
    expect(withPull).toContain('@keyframes ocms-tr-in-pull');
    expect(withPull).not.toContain('@keyframes ocms-tr-out-teeth');
    expect(sectionTransitionsCss(['up-teeth'])).toContain('@keyframes ocms-tr-out-teeth');
    // The small animations are always there.
    expect(plain).toContain('@keyframes ocms-tr-in-tilt-right');
    expect(plain).toContain('@keyframes ocms-tr-out-peel');
  });
});
