import { afterEach, describe, expect, it } from 'vitest';
import '../../index';
import type { PageData } from '../../ssg/builder';
import { activateTheme } from '../../themes/activate';
import { neutralTheme } from '../../themes/neutral';
import { clearTemplateRegistry, getTemplate, registerTemplate } from '../registry';
import { renderPage } from '../renderer';
import { getSection } from '../sections/types';
import {
  assertSectionTransitionDefaults,
  findSectionTransitionProblem,
  mergeSectionTransitionDefaults,
  resolveSectionTransition,
  sectionTransitionSupport,
  sectionTransitionsScriptTag,
  wrapSectionForTransitions,
} from './render';
import { SECTION_TRANSITIONS_SCRIPT } from './script';

const slot = (name: string, component: string, data: unknown = null, props: Record<string, unknown> | null = null) => ({ name, component, data, props, sortOrder: 0 });

describe('which moves a section may take', () => {
  it('none for the top and bottom bar (by slot name or by section), the plain ones for questions and answers, all otherwise', () => {
    expect(sectionTransitionSupport('navigation', getSection('navigation')!.meta)).toBe('none');
    expect(sectionTransitionSupport('footer', null)).toBe('none');
    expect(sectionTransitionSupport('anything', getSection('footer')!.meta)).toBe('none');
    expect(sectionTransitionSupport('faq', getSection('faq-accordion')!.meta)).toBe('calm');
    expect(sectionTransitionSupport('faq', getSection('faq-feature')!.meta)).toBe('calm');
    expect(sectionTransitionSupport('intro', getSection('text-cta')!.meta)).toBe('all');
    expect(sectionTransitionSupport('intro', null)).toBe('all');
  });
});

describe('what one section gets', () => {
  it('nothing when nothing is picked and there is no default', () => {
    expect(resolveSectionTransition(slot('intro', 'text-cta', { heading: 'Hi' }), {})).toEqual({ in: '', out: '', calm: false });
  });

  it('its own pick, from its data, or from its props when its data is not a plain object', () => {
    expect(resolveSectionTransition(slot('intro', 'text-cta', { transitionIn: 'pull', transitionOut: 'up-melt' }), {})).toEqual({ in: 'pull', out: 'up-melt', calm: false });
    expect(resolveSectionTransition(slot('list', 'article-list', [{ title: 'a' }], { transitionOut: 'sink' }), {})).toEqual({ in: '', out: 'sink', calm: false });
    expect(resolveSectionTransition(slot('intro', 'text-cta', null, { transitionIn: 'wave' }), {})).toEqual({ in: 'wave', out: '', calm: false });
  });

  it('reads a pick from the page\'s own words when the section follows a variation', () => {
    const linked = { ...slot('intro', 'text-cta'), look: { animation: 'fade-up' }, words: { heading: 'Hi', transitionIn: 'zigzag' } };
    expect(resolveSectionTransition(linked, {})).toEqual({ in: 'zigzag', out: '', calm: false });
  });

  it('drops a word that is not on the list, a word of the other setting, and anything that is not text', () => {
    for (const bad of ['spin', 'up', 'OVER', '"><script>', 7, true, ['pull'], { a: 1 }]) {
      expect(resolveSectionTransition(slot('intro', 'text-cta', { transitionIn: bad }), {}), String(bad)).toEqual({ in: '', out: '', calm: false });
    }
    expect(resolveSectionTransition(slot('intro', 'text-cta', { transitionOut: 'pull' }), {})).toEqual({ in: '', out: '', calm: false });
  });

  it('takes the default for a setting it has no pick for, and its own pick over the default', () => {
    const defaults = { in: 'tilt-left', out: 'sink' } as const;
    expect(resolveSectionTransition(slot('intro', 'text-cta', {}), {}, defaults)).toEqual({ in: 'tilt-left', out: 'sink', calm: false });
    expect(resolveSectionTransition(slot('intro', 'text-cta', { transitionOut: 'stay' }), {}, defaults)).toEqual({ in: 'tilt-left', out: 'stay', calm: false });
    // An unknown word in a default is dropped too.
    expect(resolveSectionTransition(slot('intro', 'text-cta', {}), {}, { in: 'spin' as never })).toEqual({ in: '', out: '', calm: false });
  });

  it('gives a calm section the plain form of whatever was asked for, picked or default', () => {
    const calm = { transitions: 'calm' as const };
    expect(resolveSectionTransition(slot('faq', 'faq-accordion', { transitionIn: 'porthole', transitionOut: 'up-peel' }), calm)).toEqual({ in: 'over', out: 'up', calm: true });
    expect(resolveSectionTransition(slot('faq', 'faq-accordion', {}), calm, { in: 'pull', out: 'sink-tilt-left' })).toEqual({ in: 'over', out: 'stay', calm: true });
    expect(resolveSectionTransition(slot('faq', 'faq-accordion', {}), calm)).toEqual({ in: '', out: '', calm: true });
  });

  it('gives the top and bottom bar nothing, whatever they hold', () => {
    expect(resolveSectionTransition(slot('navigation', 'navigation', { transitionIn: 'pull' }), {}, { in: 'pull' })).toBeNull();
    expect(resolveSectionTransition(slot('bar', 'footer', { transitionOut: 'up' }), { transitions: 'none' })).toBeNull();
  });

  it('a template\'s default wins over the theme\'s, word by word', () => {
    expect(mergeSectionTransitionDefaults({ in: 'pull' }, { in: 'wave', out: 'up' })).toEqual({ in: 'pull', out: 'up' });
    expect(mergeSectionTransitionDefaults(undefined, undefined)).toEqual({ in: undefined, out: undefined });
  });
});

describe('checking fields about to be saved', () => {
  it('accepts no pick, an empty pick and every word on the list', () => {
    expect(findSectionTransitionProblem(null, 'all')).toBeNull();
    expect(findSectionTransitionProblem({ heading: 'Hi' }, 'all')).toBeNull();
    expect(findSectionTransitionProblem({ transitionIn: '', transitionOut: null }, 'all')).toBeNull();
    expect(findSectionTransitionProblem({ transitionIn: 'curtains', transitionOut: 'up-teeth' }, 'all')).toBeNull();
    expect(findSectionTransitionProblem({ transitionIn: 'over', transitionOut: 'up' }, 'calm')).toBeNull();
  });

  it('names the field, what was sent and what is allowed', () => {
    expect(findSectionTransitionProblem({ transitionIn: 'spin' }, 'all')).toEqual({ field: 'transitionIn', value: 'spin', allowed: expect.arrayContaining(['over', 'pull']) });
    expect(findSectionTransitionProblem({ transitionOut: 'pull' }, 'all')!.field).toBe('transitionOut');
    expect(findSectionTransitionProblem({ transitionOut: 7 }, 'all')!.value).toBe(7);
    expect(findSectionTransitionProblem({ transitionIn: 'pull' }, 'calm')).toEqual({ field: 'transitionIn', value: 'pull', allowed: ['over'] });
    expect(findSectionTransitionProblem({ transitionOut: 'stay' }, 'none')).toEqual({ field: 'transitionOut', value: 'stay', allowed: [] });
  });
});

describe('defaults on a theme or a template', () => {
  it('accepts none, an empty object and known words', () => {
    expect(() => assertSectionTransitionDefaults(undefined, {})).not.toThrow();
    expect(() => assertSectionTransitionDefaults({}, {})).not.toThrow();
    expect(() => assertSectionTransitionDefaults({ in: 'pull', out: 'up-melt' }, {})).not.toThrow();
  });

  it.each([[{ in: 'spin' }], [{ out: 'pull' }], [{ in: 'up' }], ['pull'], [null], [['over']]])('refuses %j with CMS_352', bad => {
    expect(() => assertSectionTransitionDefaults(bad, { themeId: 't' })).toThrow(expect.objectContaining({ code: 'CMS_352' }));
  });

  afterEach(() => {
    clearTemplateRegistry();
    activateTheme(neutralTheme);
  });

  it('a theme with an unknown default word is not activated, and the previous theme stays', () => {
    expect(() => activateTheme({ ...neutralTheme, id: 'bad', sectionTransitions: { in: 'spin' as never } })).toThrow(expect.objectContaining({ code: 'CMS_352' }));
    const template = { ...neutralTheme.templates[0], sectionTransitions: { out: 'pull' as never } };
    expect(() => activateTheme({ ...neutralTheme, id: 'bad', templates: [template, ...neutralTheme.templates.slice(1)] })).toThrow(expect.objectContaining({ code: 'CMS_352' }));
    expect(getTemplate('default')).not.toBeNull();
  });

  it('a template with an unknown default word is not registered', () => {
    const template = { ...neutralTheme.templates[0], id: 'mine', sectionTransitions: { in: 'spin' as never } };
    expect(() => registerTemplate(template)).toThrow(expect.objectContaining({ code: 'CMS_352' }));
    expect(getTemplate('mine')).toBeNull();
  });
});

describe('what is written on the page', () => {
  it('wraps a section with its two words, and marks a calm one', () => {
    expect(wrapSectionForTransitions('<section>x</section>', { in: 'pull', out: '', calm: false }))
      .toBe('<div class="ocms-transition" data-ocms-transition="pull/"><div class="ocms-transition__box">\n<section>x</section>\n</div></div>');
    expect(wrapSectionForTransitions('<section>x</section>', { in: 'over', out: 'up', calm: true }))
      .toContain('data-ocms-transition="over/up" data-ocms-transition-calm>');
  });

  it('puts a nonce on the script only when it is a plain nonce', () => {
    expect(sectionTransitionsScriptTag()).toBe(`<script data-ocms-transitions>${SECTION_TRANSITIONS_SCRIPT}</script>`);
    expect(sectionTransitionsScriptTag('abc123+/=_-')).toContain('<script data-ocms-transitions nonce="abc123+/=_-">');
    for (const bad of ['a"b', 'a b', 'a>b', '', 'x'.repeat(300)]) expect(sectionTransitionsScriptTag(bad)).toMatch(/^<script data-ocms-transitions>/);
  });
});

// ----- A whole page -----

function page(slots: Array<[string, string, Record<string, unknown>]>, template = 'default'): PageData {
  return {
    route: '/moves', title: 'Moves', description: null, template, metadata: null,
    slots: slots.map(([name, component, data], sortOrder) => ({ id: `slot-${sortOrder}`, name, component, data, props: null, sortOrder })),
    publishedAt: null, builtAt: new Date(0).toISOString(), customCss: null,
  };
}

const NAV: [string, string, Record<string, unknown>] = ['navigation', 'navigation', { siteName: 'Acme' }];
const FOOTER: [string, string, Record<string, unknown>] = ['footer', 'footer', { siteName: 'Acme' }];
const items = [{ question: 'Why?', answer: 'Because.' }];
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('renderPage — section transitions', () => {
  afterEach(() => {
    clearTemplateRegistry();
    activateTheme(neutralTheme);
  });

  it('a page with no pick is untouched: no wrapper, no extra stylesheet, no script', () => {
    const html = renderPage(page([NAV, ['hero', 'hero-centered', { heading: 'Hello' }], ['intro', 'text-cta', { heading: 'Hi' }], FOOTER])).html;
    expect(html).not.toContain('ocms-transition');
    expect(html).not.toContain('data-ocms-transitions');
    expect(html).not.toContain('overflow-x: clip');
  });

  it('a pick that is not on the list, or sits only on a bar, changes nothing either', () => {
    const plain = renderPage(page([NAV, ['hero', 'hero-centered', { heading: 'Hello' }], FOOTER]));
    const junk = renderPage(page([
      ['navigation', 'navigation', { siteName: 'Acme', transitionOut: 'up' }],
      ['hero', 'hero-centered', { heading: 'Hello', transitionIn: 'spin', transitionOut: '"><script>alert(1)</script>' }],
      ['footer', 'footer', { siteName: 'Acme', transitionIn: 'pull' }],
    ]));
    expect(junk.html).toBe(plain.html);
    expect(junk.totalCssBytes).toBe(plain.totalCssBytes);
  });

  it('one pick turns the page on: every section but the bars is wrapped, with one stylesheet and one script', () => {
    const rendered = renderPage(page([
      NAV,
      ['hero', 'hero-centered', { heading: 'Hello' }],
      ['intro', 'text-cta', { heading: 'Hi', transitionIn: 'pull', transitionOut: 'sink' }],
      ['closing', 'cta-centered', { heading: 'Bye' }],
      FOOTER,
    ]));
    const html = rendered.html;
    expect(count(html, '<div class="ocms-transition" ')).toBe(3);
    expect(html).toContain('<div class="ocms-transition" data-ocms-transition="/"><div class="ocms-transition__box">');
    expect(html).toContain('<div class="ocms-transition" data-ocms-transition="pull/sink"><div class="ocms-transition__box">');
    // The bars stay outside.
    expect(html).toMatch(/<nav class="ocms-nav[^>]*>/);
    expect(html.indexOf('<nav')).toBeLessThan(html.indexOf('ocms-transition" '));
    expect(html.lastIndexOf('<footer')).toBeGreaterThan(html.lastIndexOf('ocms-transition__box'));
    expect(html).not.toMatch(/ocms-transition__box">\s*<(nav|footer)/);
    // One stylesheet, after the sections' own CSS, with the outline of the one shaped move in use.
    expect(count(html, '<style data-ocms-transitions>')).toBe(1);
    expect(html.indexOf('<style data-ocms-transitions>')).toBeGreaterThan(html.indexOf('<style>'));
    expect(html).toContain('@keyframes ocms-tr-in-pull');
    expect(html).not.toContain('@keyframes ocms-tr-in-zigzag');
    // One script, last in the body.
    expect(count(html, '<script data-ocms-transitions>')).toBe(1);
    expect(html).toContain(`${SECTION_TRANSITIONS_SCRIPT}</script>\n</body>`);
    expect(rendered.sectionCount).toBe(5);
  });

  it('counts the extra stylesheet in the page\'s CSS size', () => {
    const plain = renderPage(page([['intro', 'text-cta', { heading: 'Hi' }]]));
    const moving = renderPage(page([['intro', 'text-cta', { heading: 'Hi', transitionOut: 'up' }]]));
    expect(moving.totalCssBytes).toBeGreaterThan(plain.totalCssBytes + 5000);
    expect(moving.criticalCssBytes).toBe(plain.criticalCssBytes);
  });

  it('keeps the page\'s own CSS last, so it can still override', () => {
    const data = page([['intro', 'text-cta', { heading: 'Hi', transitionOut: 'up' }]]);
    data.customCss = ':root { --ocms-transition-shadow: #400; }';
    const html = renderPage(data).html;
    expect(html.indexOf('<style data-cms-custom-css>')).toBeGreaterThan(html.indexOf('<style data-ocms-transitions>'));
  });

  it('is off in the editor, whatever is picked', () => {
    const data = page([NAV, ['intro', 'text-cta', { heading: 'Hi', transitionIn: 'pull' }], FOOTER]);
    const html = renderPage(data, { editMode: true }).html;
    expect(html).toContain('data-cms-slot');
    expect(html).not.toContain('ocms-transition');
    expect(html).not.toContain('data-ocms-transitions');
  });

  it('keeps questions and answers calm: a lively pick is written as its plain form, and marked', () => {
    const html = renderPage(page([
      ['hero', 'hero-centered', { heading: 'Hello' }],
      ['faq', 'faq-accordion', { heading: 'Questions', items, transitionIn: 'porthole', transitionOut: 'up-melt' }],
      ['faq2', 'faq-feature', { heading: 'More', items, transitionOut: 'sink-tilt-right' }],
    ])).html;
    expect(html).toContain('data-ocms-transition="over/up" data-ocms-transition-calm>');
    expect(html).toContain('data-ocms-transition="/stay" data-ocms-transition-calm>');
    expect(html).not.toContain('porthole/');
    expect(html).not.toContain('@keyframes ocms-tr-out-melt');
  });

  it('does not wrap a section that drew nothing or is not known', () => {
    const html = renderPage(page([
      ['intro', 'text-cta', { heading: 'Hi', transitionOut: 'up' }],
      ['ghost', 'no-such-section', { transitionIn: 'pull' }],
      ['empty', 'features-alternating', {}],
    ])).html;
    expect(count(html, '<div class="ocms-transition" ')).toBe(1);
    expect(html).toContain('<!-- Section "no-such-section" not found');
  });

  it('writes only words from the fixed list into the page, never what was stored', () => {
    const html = renderPage(page([
      ['a', 'text-cta', { heading: 'A', transitionIn: 'pull', transitionOut: 'x" onload="alert(1)' }],
      ['b', 'text-cta', { heading: 'B', transitionIn: '</div><script>alert(2)</script>' }],
    ])).html;
    expect(html).toContain('data-ocms-transition="pull/"');
    expect(html).not.toContain('onload=');
    expect(html).not.toContain('alert(2)');
    const written = [...html.matchAll(/data-ocms-transition="([^"]*)"/g)].map(match => match[1]);
    expect(written).toEqual(['pull/', '/']);
  });

  it('puts the host\'s nonce on the script', () => {
    const html = renderPage(page([['intro', 'text-cta', { heading: 'Hi', transitionOut: 'up' }]]), { scriptNonce: 'r4nd0m' }).html;
    expect(html).toContain('<script data-ocms-transitions nonce="r4nd0m">');
  });

  it('a theme default moves every section that has no pick of its own; a section\'s own pick wins', () => {
    activateTheme({ ...neutralTheme, id: 'moving', sectionTransitions: { in: 'tilt-right', out: 'sink' } });
    const html = renderPage(page([NAV, ['hero', 'hero-centered', { heading: 'Hello' }], ['intro', 'text-cta', { heading: 'Hi', transitionIn: 'wave' }], ['faq', 'faq-accordion', { items }], FOOTER])).html;
    const written = [...html.matchAll(/data-ocms-transition="([^"]*)"/g)].map(match => match[1]);
    expect(written).toEqual(['tilt-right/sink', 'wave/sink', 'over/stay']);
  });

  it('a template default wins over the theme default', () => {
    const template = { ...neutralTheme.templates.find(t => t.id === 'default')!, sectionTransitions: { out: 'up-teeth' as const } };
    activateTheme({ ...neutralTheme, id: 'moving', templates: [template, ...neutralTheme.templates.filter(t => t.id !== 'default')], sectionTransitions: { in: 'pull', out: 'sink' } });
    const html = renderPage(page([['intro', 'text-cta', { heading: 'Hi' }]])).html;
    expect(html).toContain('data-ocms-transition="pull/up-teeth"');
  });
});
