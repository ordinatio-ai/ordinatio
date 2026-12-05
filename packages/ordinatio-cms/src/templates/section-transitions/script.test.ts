// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sectionTransitionsCss } from './css';
import { SECTION_TRANSITIONS_SCRIPT } from './script';
import { SECTION_TRANSITIONS_IN, SECTION_TRANSITIONS_OUT } from './words';

// The name of the site this came from, spelled out in parts so the file does not carry it.
const SOURCE_SITE_NAME = new RegExp(['cran', 'berry'].join(''), 'i');

describe('section transitions script — as text', () => {
  it('parses as JavaScript', () => {
    expect(() => new Function(SECTION_TRANSITIONS_SCRIPT)).not.toThrow();
  });

  it('cannot end the script element it is written into, and names nothing after the site it came from', () => {
    expect(SECTION_TRANSITIONS_SCRIPT.toLowerCase()).not.toContain('</script');
    expect(SECTION_TRANSITIONS_SCRIPT).not.toContain('<!--');
    expect(SECTION_TRANSITIONS_SCRIPT).not.toMatch(/\bcb-/);
    expect(SECTION_TRANSITIONS_SCRIPT).not.toMatch(SOURCE_SITE_NAME);
  });

  it('takes nothing from the visitor, the address or the network, and builds no code or markup from text', () => {
    for (const forbidden of ['location', 'document.URL', 'referrer', 'cookie', 'localStorage', 'sessionStorage', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'postMessage', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', 'import(', '.src', '.href']) {
      expect(SECTION_TRANSITIONS_SCRIPT, forbidden).not.toContain(forbidden);
    }
  });

  it('knows every word the server may write, and looks each one up as an own key only', () => {
    for (const word of [...SECTION_TRANSITIONS_IN, ...SECTION_TRANSITIONS_OUT]) {
      expect(SECTION_TRANSITIONS_SCRIPT, word).toMatch(new RegExp(`['\\s{,]'?${word}'?[:']|=== '${word}'`));
    }
    expect(SECTION_TRANSITIONS_SCRIPT).toContain('Object.prototype.hasOwnProperty.call');
  });

  it('only sets classes the stylesheet knows', () => {
    const css = sectionTransitionsCss();
    const marks = /var MARKS = \[([^\]]*)\]/.exec(SECTION_TRANSITIONS_SCRIPT)![1].split(',').map(mark => mark.trim().replace(/'/g, ''));
    expect(marks.length).toBe(21);
    for (const mark of marks) expect(css, mark).toContain(`.ocms-transition--${mark}`);
    for (const name of ['ocms-transition__box', 'ocms-transition__edge--top', 'ocms-transition__edge--bottom', 'ocms-transition__ring', 'ocms-transition-after', 'ocms-transition-end']) {
      expect(css, name).toContain(`.${name}`);
    }
  });

  it('holds the lessons paid for', () => {
    // 3px short of the curtain's top edge.
    expect(SECTION_TRANSITIONS_SCRIPT).toContain("Math.max(0, own[n - 1] - 3) + 'px'");
    // The next section waits about 35% of the window.
    expect(SECTION_TRANSITIONS_SCRIPT).toContain('Math.round(tall * 0.35)');
    // A tall section scrolls to its end before it stays.
    expect(SECTION_TRANSITIONS_SCRIPT).toContain('Math.min(0, tall - own[n])');
    // Corrections land at once, whatever the page's scroll-behavior.
    expect(SECTION_TRANSITIONS_SCRIPT).toContain("behavior: 'instant'");
    // The guard against measuring in circles.
    expect(SECTION_TRANSITIONS_SCRIPT).toContain('if (mark() === last) return;');
    // Nothing is done on scroll.
    expect(SECTION_TRANSITIONS_SCRIPT).not.toMatch(/addEventListener\('scroll'/);
    expect(SECTION_TRANSITIONS_SCRIPT).not.toContain('requestAnimationFrame');
  });
});

// jsdom lays nothing out, so each section's height is given by hand, and a
// section marked "tight" is 100px shorter (as if its padding were trimmed).
const WINDOW_HEIGHT = 800;
const part = (picks: string, height: number, extra = '') =>
  `<div class="ocms-transition" data-ocms-transition="${picks}" data-test-height="${height}"${extra}><div class="ocms-transition__box"><section style="background-color: rgb(10, 20, 30)">x</section></div></div>`;

function run(html: string, supports: (query: string) => boolean = () => true): HTMLElement[] {
  document.body.innerHTML = html;
  (window as unknown as { CSS: unknown }).CSS = { supports: (property: string, value?: string) => supports(value === undefined ? property : `${property}: ${value}`) };
  new Function(SECTION_TRANSITIONS_SCRIPT)();
  return [...document.querySelectorAll<HTMLElement>('.ocms-transition')];
}

const marks = (el: Element) => [...el.classList].filter(name => name.startsWith('ocms-transition--')).map(name => name.replace('ocms-transition--', '')).sort();

describe('section transitions script — in a page', () => {
  beforeEach(() => {
    vi.stubGlobal('innerHeight', WINDOW_HEIGHT);
    vi.stubGlobal('innerWidth', 1000);
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        const height = Number(this.getAttribute('data-test-height') ?? 0);
        return this.classList.contains('ocms-transition--tight') ? height - 100 : height;
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight;
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('style');
  });

  const PAGE = [
    '<nav>top bar</nav>',
    part('/', 900),                                        // 0: taller than the window
    part('tilt-right/up-melt', 600),                       // 1: lifts, melting
    part('/', 700),                                        // 2: revealed underneath
    part('pull/sink-tilt-left', 500),                      // 3: thumb pull in, sinks back out
    part('porthole/', 850),                                // 4: a little too tall: trimmed, then shown through a circle
    part('curtains/up-teeth', 400, ' data-ocms-transition-calm'), // 5: calm: plain only
    part('bogus/also-bogus', 2000),                        // 6: unknown words; far too tall to be revealed
    part('/up-peel', 300),                                 // 7: sticker peel
    part('/', 300),                                        // 8: revealed underneath
    '<style>x{}</style><script type="text/plain">x</script>',
    '<footer>bottom bar</footer>',
  ].join('');

  it('gives each section its role and its lively classes', () => {
    const parts = run(PAGE);
    expect(marks(parts[0])).toEqual(['stack']);
    expect(marks(parts[1])).toEqual(['lift', 'out-melt']);
    expect(marks(parts[2])).toEqual(['under']);
    expect(marks(parts[3])).toEqual(['fill', 'in-pull', 'out-sink-left', 'stack']);
    expect(marks(parts[4])).toEqual(['in-porthole', 'iris', 'tight', 'under']);
    expect(marks(parts[5])).toEqual(['fill', 'stack']);
    expect(marks(parts[6])).toEqual(['stack']);
    // A sticker keeps its own height: it is a section that lifts, held in place while it is peeled.
    expect(marks(parts[7])).toEqual(['out-peel', 'stack']);
    expect(marks(parts[8])).toEqual(['under']);
  });

  it('measures once into variables the stylesheet reads', () => {
    const parts = run(PAGE);
    expect(document.documentElement.style.getPropertyValue('--ocms-tr-vh')).toBe('800px');
    // A tall section scrolls to its end before it stays; a short one stays at the top.
    expect(parts[0].style.getPropertyValue('--ocms-tr-stick')).toBe('-100px');
    expect(parts[3].style.getPropertyValue('--ocms-tr-stick')).toBe('0px');
    // The opening reaches up behind its curtain by the curtain's height less 3px.
    expect(parts[2].style.getPropertyValue('--ocms-tr-up')).toBe('597px');
    // Later sections lie above earlier ones; a revealed section just under its curtain.
    const z = parts.map(el => Number(el.style.getPropertyValue('--ocms-tr-z')));
    expect(z[1]).toBeGreaterThan(z[0]);
    expect(z[2]).toBeLessThan(z[1]);
    expect(z[2]).toBeGreaterThan(z[0]);
    expect(z[3]).toBeGreaterThan(z[1]);
    // A short section that slides up starts as soon as all of it is in view.
    expect(parts[1].style.getPropertyValue('--ocms-tr-out-start')).toBe('contain 0%');
    // The strip's color comes from the section's own background.
    expect(parts[3].style.getPropertyValue('--ocms-tr-bg')).toBe('rgb(10, 20, 30)');
    expect(document.documentElement.style.getPropertyValue('--ocms-tr-page')).toBe('#fff');
  });

  it('makes the next section wait: about a third of the window, plus the height of its shaped edge', () => {
    const parts = run(PAGE);
    // After a section that lifts nothing waits: the next one is already there.
    expect(parts[2].classList.contains('ocms-transition-after')).toBe(false);
    // 35% of 800 = 280; the thumb pull's bump at a 1000px window is 130px.
    expect(parts[3].classList.contains('ocms-transition-after')).toBe(true);
    expect(parts[3].style.getPropertyValue('--ocms-tr-gap')).toBe('410px');
    expect(parts[4].style.getPropertyValue('--ocms-tr-gap')).toBe('280px');
  });

  it('puts the bottom bar above everything and makes it wait too, skipping style and script elements', () => {
    run(PAGE);
    const footer = document.querySelector('footer')!;
    expect([...footer.classList].sort()).toEqual(['ocms-transition-after', 'ocms-transition-end']);
    expect(footer.style.getPropertyValue('--ocms-tr-gap')).toBe('280px');
    expect(document.querySelector('nav')!.className).toBe('');
    expect(document.querySelector('style')!.className).toBe('');
  });

  it('adds a strip for a shaped edge and a rim for a growing opening, once each', () => {
    const parts = run(PAGE);
    expect(parts[3].querySelectorAll(':scope > .ocms-transition__edge--top > i')).toHaveLength(1);
    expect(parts[1].querySelectorAll(':scope > .ocms-transition__edge--bottom > i')).toHaveLength(1);
    expect(parts[4].firstElementChild!.className).toBe('ocms-transition__ring');
    expect(parts[0].querySelector('.ocms-transition__edge')).toBeNull();
    for (const added of document.querySelectorAll('.ocms-transition__edge, .ocms-transition__ring')) expect(added.getAttribute('aria-hidden')).toBe('true');
  });

  it('times a section that sinks, and a sticker that peels, by the NEXT section', () => {
    const parts = run(PAGE);
    expect(parts[3].style.animationTimeline).toBe('--ocms-tr-s4');
    expect(parts[7].style.animationTimeline).toBe('--ocms-tr-s8');
    // A short sticker starts peeling once it has come to rest at the top: (800 - 300) / 800.
    expect(parts[7].style.animationRangeStart).toBe('entry 62.50%');
    expect(document.body.style.getPropertyValue('timeline-scope')).toBe(parts.map((_, n) => `--ocms-tr-s${n}`).join(', '));
    expect(parts[4].style.viewTimelineName).toBe('--ocms-tr-part, --ocms-tr-s4');
  });

  it('keeps a calm section to the plain moves even when lively words reach it', () => {
    const parts = run([part('/', 400), part('porthole/up-melt', 400, ' data-ocms-transition-calm'), part('/', 400)].join(''));
    // Its slide up is kept, the plain way: no melt, no porthole.
    expect(marks(parts[1])).toEqual(['lift']);
    expect(marks(parts[2])).toEqual(['under']);
    expect(parts[1].querySelector('.ocms-transition__edge, .ocms-transition__ring')).toBeNull();
  });

  it('ignores a word that is not on its list, including names every object has', () => {
    const parts = run([part('/', 400), part('constructor/toString', 400), part('__proto__/hasOwnProperty', 400)].join(''));
    expect(parts.map(marks)).toEqual([['stack'], ['fill', 'stack'], ['fill', 'stack']]);
  });

  it('falls back to slide over when the section to reveal does not fit in the window, or wants to lift too', () => {
    const tooTall = run([part('/up', 400), part('/', 950)].join(''));
    expect(tooTall.map(marks)).toEqual([['stack'], ['stack']]);
    const bothLift = run([part('/up', 400), part('/up', 400), part('/', 400)].join(''));
    expect(bothLift.map(marks)).toEqual([['stack'], ['lift'], ['under']]);
  });

  it('uses the two plain moves, and nothing lively, where the browser cannot tie an animation to the scroll', () => {
    const parts = run(PAGE, query => !query.includes('animation-timeline'));
    expect(parts.map(marks)).toEqual([['stack'], ['lift'], ['under'], ['fill', 'stack'], ['stack'], ['fill', 'stack'], ['stack'], ['lift'], ['under']]);
    expect(document.querySelector('.ocms-transition__edge, .ocms-transition__ring')).toBeNull();
  });

  it('uses the plain moves for a visitor who asked for less motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion: reduce') }));
    const parts = run(PAGE);
    expect(marks(parts[3])).toEqual(['fill', 'stack']);
    expect(marks(parts[1])).toEqual(['lift']);
  });

  it('does nothing at all without sticky positioning, or when the sections do not share one parent', () => {
    const noSticky = run(PAGE, query => !query.includes('sticky'));
    expect(noSticky.every(el => el.className === 'ocms-transition')).toBe(true);
    const apart = run(`${part('/up', 400)}<main>${part('/', 400)}</main>`);
    expect(apart.every(el => el.className === 'ocms-transition')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--ocms-tr-vh')).toBe('');
  });

  it('does nothing on a page with no marked section', () => {
    document.body.innerHTML = '<section>plain</section>';
    expect(() => new Function(SECTION_TRANSITIONS_SCRIPT)()).not.toThrow();
    expect(document.body.innerHTML).toBe('<section>plain</section>');
  });
});
