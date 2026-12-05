import { describe, expect, it } from 'vitest';
import '../index';
import { safeHref } from './image-utils';
import { listSections, getSection } from './sections/types';
import { DEFAULT_THEME, resolveTheme } from './theme';

describe('safeHref', () => {
  it.each(['/about', '#top', 'https://a.example/x', 'http://a.example', 'mailto:a@b.example', 'tel:+1555', 'sms:+1555', 'relative/path', '', '  '])('returns %j exactly as written', (value) => {
    expect(safeHref(value)).toBe(value);
  });

  it.each(['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<b>', 'vbscript:x', '\u0001javascript:x'])('replaces %j with #', (value) => {
    expect(safeHref(value)).toBe('#');
  });

  it('treats a value that is not text as empty or its text form, never as a scheme', () => {
    expect(safeHref(undefined)).toBe('');
    expect(safeHref(null)).toBe('');
    expect(safeHref(5)).toBe('5');
  });
});

describe('every section that renders an author-supplied link', () => {
  it('never writes a javascript: address into the page, whichever field holds it', () => {
    const bad = 'javascript:alert(1)';
    const fields = ['ctaUrl', 'secondaryCtaUrl', 'url', 'rightCtaUrl', 'leftCtaUrl', 'slug', 'twitter', 'linkedin'];
    const poisoned: Record<string, unknown> = Object.fromEntries(fields.map(f => [f, bad]));
    poisoned.items = [Object.fromEntries(fields.map(f => [f, bad]))];
    poisoned.favorites = [{ title: 'x', url: bad }];
    poisoned.links = [{ text: 'x', url: bad }];
    poisoned.members = [Object.fromEntries(fields.map(f => [f, bad]))];
    let rendered = 0;

    for (const meta of listSections()) {
      const section = getSection(meta.id);
      let html = '';
      try {
        html = section!.render({ data: { ...poisoned }, props: {}, theme: resolveTheme(DEFAULT_THEME), slotName: 'slot', resolveAsset: id => `/a/${id}` });
      } catch {
        continue;
      }
      rendered++;
      expect(html, meta.id).not.toMatch(/href\s*=\s*["']\s*(javascript|data|vbscript):/i);
    }

    expect(rendered).toBeGreaterThan(30);
  });
});

describe('every section and feed that writes author HTML', () => {
  const hostile = '<h2>Title</h2><p onclick="x()">a</p><script>alert(1)</script><img src="/x.png" onerror="x()"><a href="javascript:alert(1)">l</a>';

  it('never writes a script, an event handler or a script link into the page, whichever field holds the HTML', () => {
    const fields = ['body', 'content', 'bodyHtml', 'html', 'introBody', 'description'];
    const withText = (extra: Record<string, unknown> = {}) => ({ title: hostile, heading: hostile, name: hostile, question: hostile, answer: hostile, eyebrow: hostile, subheading: hostile, decoration: '<svg onload="x()"><script>alert(1)</script></svg>', caption: hostile, label: hostile, text: hostile, bio: hostile, imageUrl: '/i.png', image: '/i.png', photo: '/i.png', alt: 'a', author: 'a', company: 'c', position: 'p', headline: 'h', statement: 'x', ...Object.fromEntries(fields.map(f => [f, hostile])), ...extra });
    const data: Record<string, unknown> = withText({ sidebar: { introBody: hostile } });
    data.items = [withText()];
    data.rows = [{ title: 'r', blocks: [withText()] }];
    data.cards = [withText()];
    for (const key of ['members', 'people', 'steps', 'quotes', 'testimonials', 'stats', 'founders', 'beliefs', 'stories']) data[key] = [withText({ role: 'r', quote: hostile, value: 'v', label: 'l', number: '1' })];
    data.intro = withText();
    // These need field shapes of their own and write every text field through escapeHtml; a new entry
    // here, or one that starts rendering, fails the test so the list is reviewed.
    const needOwnShape = ['client-story', 'founders', 'team', 'about-beliefs', 'process', 'testimonials', 'stats-banner', 'team-grid'];
    const cannotRender = new Set<string>();
    let rendered = 0;

    for (const meta of listSections()) {
      let html = '';
      try {
        html = getSection(meta.id)!.render({ data: { ...data }, props: {}, theme: resolveTheme(DEFAULT_THEME), slotName: 'slot', resolveAsset: id => `/a/${id}` });
      } catch {
        cannotRender.add(meta.id);
        continue;
      }
      rendered++;
      expect(html, meta.id).not.toContain('<script>alert(1)');
      expect(html, meta.id).not.toMatch(/onclick="x\(\)"|onerror="x\(\)"|onload="x\(\)"|href="javascript:/i);
    }

    expect([...cannotRender].sort()).toEqual([...needOwnShape].sort());
    expect(rendered).toBeGreaterThan(30);
  });
});

describe('the pieces the sweep reached late', () => {
  it('escapes a process-track heading, drops an active custom decoration for the built-in one, and keeps an inert one', () => {
    const render = (id: string, data: Record<string, unknown>) => getSection(id)!.render({ data, props: {}, theme: resolveTheme(DEFAULT_THEME), slotName: 's', resolveAsset: a => a });
    const track = render('horizontal-process-track', { items: [{ heading: '<img src=x onerror="x()">', body: 'b' }] });
    const active = render('final-cta', { heading: 'h', decoration: '<svg onload="x()"><rect/></svg>' });
    const inert = render('final-cta', { heading: 'h', decoration: '<svg><rect id="mine"/></svg>' });

    expect(track).not.toContain('<img src=x');
    expect(active).not.toContain('onload="x()"');
    expect(active).toContain('<svg');
    expect(inert).toContain('id="mine"');
  });

  it('cannot be broken out of the comment that stands in for an unknown or failing section', async () => {
    const { renderPage } = await import('./renderer');
    const html = renderPage({
      route: '/c', title: 'c', description: null, template: 'default', metadata: null, publishedAt: null, builtAt: new Date(0).toISOString(), customCss: null,
      slots: [{ name: 'a--><script>alert(1)</script>', component: 'no--><script>alert(1)</script>', data: null, props: null, sortOrder: 0 }],
    }).html;

    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('not found');
  });
});

describe('values that reach ids, selectors, attributes and the head style block', () => {
  const render = (id: string, data: Record<string, unknown>, slotName = 's') => getSection(id)!.render({ data, props: {}, theme: resolveTheme(DEFAULT_THEME), slotName, resolveAsset: a => `/assets/${a}` });
  const evilSlot = 'x"></style><img src=x onerror=alert(1)>';

  it('keeps a hostile slot name out of the ids and selectors of every section that builds them', () => {
    for (const [id, data] of [
      ['navigation', { siteName: 'n', links: [] }], ['horizontal-process-track', { items: [{ heading: 'a', body: 'b' }] }], ['vertical-process-track', { items: [{ heading: 'a', body: 'b' }] }],
      ['work-slider', { items: [{ title: 'a' }] }], ['scroll-cover-stack', { items: [{ title: 'a' }] }], ['clip-reveal-hero', { heading: 'h' }],
    ] as Array<[string, Record<string, unknown>]>) {
      let html = '';
      try { html = render(id, data, evilSlot); } catch { continue; }

      expect(html, id).not.toContain('<img src=x');
      expect(html, id).not.toContain('</style><img');
    }
    expect(render('navigation', { siteName: 'n', links: [] }, evilSlot)).toContain('nav-toggle-x');
  });

  it('escapes a footer social platform, an article author, a video poster and a nav logo', () => {
    const hostile = '<img src=x onerror=alert(1)>';

    expect(render('footer', { siteName: 's', socialLinks: [{ platform: hostile, url: '/' }] })).not.toContain('<img src=x');
    expect(render('article-detail', { title: 't', authorName: hostile, bodyHtml: '' })).not.toContain('<img src=x');
    expect(render('hero-video', { heading: 'h', videoUrl: '/v.mp4', posterAssetId: 'x" autofocus onloadstart="alert(1)' })).not.toMatch(/poster="[^"]*" autofocus/);
    expect(render('navigation', { siteName: 's', logoAssetId: 'x" onerror="alert(1)', links: [] })).not.toContain('" onerror="alert');
  });

  it('replaces a theme value that could close a rule or the style element with the default', async () => {
    const { generateCSSCustomProperties, generateFontFaces } = await import('./theme');
    const evil = { ...DEFAULT_THEME, colors: { ...DEFAULT_THEME.colors, primary: 'red;}</style><script>alert(1)</script><style>' }, typography: { ...DEFAULT_THEME.typography, headingFont: "x');}</style><script>1</script>", baseSize: '1px;}</style>' }, spacing: { ...DEFAULT_THEME.spacing, containerMax: '1px}</style>' } };
    const css = generateCSSCustomProperties(evil) + generateFontFaces(evil.typography);

    expect(css).not.toMatch(/<\/?style|<script/i);
    expect(css).toContain(`--color-primary: ${DEFAULT_THEME.colors.primary};`);
    expect(css).toContain(`--container-max: ${DEFAULT_THEME.spacing.containerMax};`);
  });
});
