import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { clearTemplateRegistry, getTemplate, listTemplates, registerTemplate } from '../templates/registry';
import { renderPage } from '../templates/renderer';
import { collectCSS } from '../templates/sections/types';
import type { PageData } from '../ssg/builder';
import type { TemplateDefinition } from '../templates/types';
import { exampleBrandTheme } from './example-brand-theme';
import { getActiveTheme } from './active';
import { activateTheme } from './activate';
import { neutralTheme } from './neutral';
import type { CmsTheme } from './types';

function pageFor(templateId: string, slots: PageData['slots']): PageData {
  return {
    route: '/theme-check',
    title: 'Theme check',
    description: null,
    template: templateId,
    metadata: null,
    slots,
    publishedAt: null,
    builtAt: new Date(0).toISOString(),
    customCss: null,
  };
}

const footerWithBooking: PageData['slots'] = [
  {
    name: 'footer',
    component: 'footer',
    data: { siteName: 'Acme', bookingTitle: 'Book a visit', bookingTypeSlug: 'first-visit' },
    props: null,
    sortOrder: 0,
  },
];

afterEach(() => {
  clearTemplateRegistry();
  activateTheme(neutralTheme);
});

describe('the package root', () => {
  it('activates the neutral theme and offers its gallery in order', () => {
    expect(getActiveTheme().id).toBe('neutral');
    expect(listTemplates().map(t => t.id)).toEqual(['default', 'hub', 'spoke-article']);
  });
});

describe('activateTheme', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));

  it('switching to the neutral theme replaces the outgoing theme\'s templates rather than adding to them', () => {
    activateTheme(neutralTheme);

    expect(getActiveTheme().id).toBe('neutral');
    expect(listTemplates().map(t => t.id)).toEqual(['default', 'hub', 'spoke-article']);
    expect(getTemplate('home')).toBeNull();
    expect(getTemplate('default')!.defaultTheme.typography.headingFont).toBe('Inter');
  });

  it('switching back restores the full set — activation is repeatable, never a duplicate-id refusal', () => {
    activateTheme(neutralTheme);
    activateTheme(exampleBrandTheme);
    activateTheme(exampleBrandTheme);

    expect(listTemplates()).toHaveLength(9);
    expect(getTemplate('default')!.defaultTheme.typography.headingFont).toBe('Montserrat');
  });

  it('leaves a template the host registered itself in place across a theme switch', () => {
    const hostOwn: TemplateDefinition = { ...getTemplate('hub')!, id: 'host-own', name: 'Host own' };
    registerTemplate(hostOwn);

    activateTheme(neutralTheme);

    expect(getTemplate('host-own')).toBe(hostOwn);
  });

  it('keeps a host template in its gallery position across a switch and a re-activation', () => {
    registerTemplate({ ...getTemplate('hub')!, id: 'host-own', name: 'Host own' });

    activateTheme(exampleBrandTheme);
    expect(listTemplates().map(t => t.id)).toEqual([
      'default', 'hub', 'spoke-article', 'home', 'about', 'contact', 'hub-alternate', 'blog-home', 'blog-post', 'host-own',
    ]);

    activateTheme(neutralTheme);
    expect(listTemplates().map(t => t.id)).toEqual(['default', 'hub', 'spoke-article', 'host-own']);
  });

  it('refuses a theme with no default template (CMS_349) and leaves the current theme fully in place', () => {
    const broken: CmsTheme = { ...neutralTheme, id: 'broken', templates: neutralTheme.templates.filter(t => t.id !== 'default') };

    let thrown: unknown;
    try {
      activateTheme(broken);
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { code: string }).code).toBe('CMS_349');
    expect((thrown as { ref: string }).ref).toMatch(/^CMS_349-\d{8}T\d{6}$/);
    expect(getActiveTheme().id).toBe('example-brand');
    expect(listTemplates()).toHaveLength(9);
  });
});

describe('activateTheme refuses a bad theme before changing anything', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));
  function attempt(theme: CmsTheme): { code: string } {
    try {
      activateTheme(theme);
    } catch (error) {
      return error as { code: string };
    }
    throw new Error('activateTheme did not throw');
  }

  function expectUntouched(): void {
    expect(getActiveTheme().id).toBe('example-brand');
    expect(listTemplates().filter(t => t.id !== 'host-own').map(t => t.id)).toEqual([
      'default', 'hub', 'spoke-article', 'home', 'about', 'contact', 'hub-alternate', 'blog-home', 'blog-post',
    ]);
    expect(getTemplate('default')!.defaultTheme.typography.headingFont).toBe('Montserrat');
  }

  it('two templates sharing an id (CMS_308)', () => {
    const twice: CmsTheme = { ...neutralTheme, id: 'twice', templates: [...neutralTheme.templates, getTemplate('hub')!] };

    expect(attempt(twice).code).toBe('CMS_308');
    expectUntouched();
  });

  it('a template whose id the host already registered itself (CMS_308)', () => {
    registerTemplate({ ...getTemplate('hub')!, id: 'host-own' });
    const clash: CmsTheme = {
      ...neutralTheme,
      id: 'clash',
      templates: [...neutralTheme.templates, { ...getTemplate('hub')!, id: 'host-own' }],
    };

    expect(attempt(clash).code).toBe('CMS_308');
    expectUntouched();
  });

  it('a template with an empty collection (CMS_307)', () => {
    const noCollection: CmsTheme = {
      ...neutralTheme,
      id: 'no-collection',
      templates: [...neutralTheme.templates, { ...getTemplate('hub')!, id: 'orphan', collection: '' }],
    };

    expect(attempt(noCollection).code).toBe('CMS_307');
    expectUntouched();
  });
});

describe('activateTheme only accepts a CSS colour as the brand', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));
  it.each([
    ['markup that would close the style element', 'red}</style><script>alert(1)</script>'],
    ['a second declaration', '#2a4d8f; background: url(https://evil.example)'],
    ['a url() value', 'url(https://evil.example/x)'],
    ['an empty string', ''],
    ['a hex value that is too short', '#12'],
  ])('refuses %s with CMS_351 and keeps the current theme', (_label, brand) => {
    let thrown: unknown;
    try {
      activateTheme({ ...neutralTheme, id: 'brand-check', palette: { brand } });
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { code: string }).code).toBe('CMS_351');
    expect(getActiveTheme().id).toBe('example-brand');
  });

  it('refuses a theme with no palette at all (CMS_351), not with a bare TypeError', () => {
    const noPalette = { ...neutralTheme, id: 'no-palette', palette: undefined } as unknown as CmsTheme;
    let thrown: unknown;
    try {
      activateTheme(noPalette);
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { code: string }).code).toBe('CMS_351');
  });

  it.each(['#0b6e4f', '#fff', '#0b6e4fcc', 'rebeccapurple', 'rgb(9, 35, 83)', 'hsl(210 80% 18% / 0.9)'])(
    'accepts %s and writes it into the stylesheet',
    brand => {
      activateTheme({ ...neutralTheme, id: 'brand-ok', palette: { brand } });

      expect(collectCSS(['notes-feed'])).toContain(`var(--feature-blue, ${brand})`);
    },
  );
});

describe('activateTheme only accepts a bare https origin as the booking host', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));
  function withHost(host: string): CmsTheme {
    return { ...neutralTheme, id: 'host-check', integrations: { bookingWidgetBaseUrl: host } };
  }

  it.each([
    ['a trailing slash', 'https://booking.example.com/'],
    ['a path', 'https://booking.example.com/widgets'],
    ['plain http', 'http://booking.example.com'],
    ['a script-breaking payload', 'javascript:alert(1)//"><x'],
    ['a quote that would end the inline script string', "https://booking.example.com'+alert(1)+'"],
    ['an empty string', ''],
    ['text that is not a URL', 'booking.example.com'],
    ['an uppercase host the URL parser would rewrite', 'https://Booking.Example.com'],
    ['an out-of-range port', 'https://booking.example.com:99999'],
  ])('refuses %s with CMS_350 and keeps the current theme', (_label, host) => {
    let thrown: unknown;
    try {
      activateTheme(withHost(host));
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { code: string }).code).toBe('CMS_350');
    expect(getActiveTheme().id).toBe('example-brand');
    expect(listTemplates()).toHaveLength(9);
  });

  it('accepts an https origin, with or without a port', () => {
    activateTheme(withHost('https://booking.example.com:8443'));
    expect(getActiveTheme().integrations.bookingWidgetBaseUrl).toBe('https://booking.example.com:8443');

    activateTheme(withHost('https://booking.example.com'));
    expect(getActiveTheme().integrations.bookingWidgetBaseUrl).toBe('https://booking.example.com');
  });
});

describe('the active theme reaches rendered output', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));
  it('section stylesheets carry the active theme\'s brand colour, and follow a theme switch', () => {
    const underBrand = collectCSS(['notes-feed', 'next-steps-grid', 'faq-feature', 'article-detail']);
    expect(underBrand).toContain('var(--feature-blue, #2a4d8f)');

    activateTheme(neutralTheme);
    const underNeutral = collectCSS(['notes-feed', 'next-steps-grid', 'faq-feature', 'article-detail']);

    expect(underNeutral).not.toContain('#2a4d8f');
    expect(underNeutral).toContain(`var(--feature-blue, ${neutralTheme.palette.brand})`);
    expect(underNeutral.length).toBe(underBrand.length);
  });

  it('a whole page rendered under the neutral theme carries none of the bundled site\'s colour, font or booking host', () => {
    activateTheme(neutralTheme);
    const template = getTemplate('default')!;
    const slots = template.defaultSections.map((s, index) => ({
      name: s.slotName, component: s.component, data: null, props: null, sortOrder: index,
    }));

    const html = renderPage(pageFor('default', [...slots, ...footerWithBooking])).html;

    expect(html).toContain('--color-primary: #1a1a2e;');
    expect(html).not.toContain('#2a4d8f');
    expect(html).not.toContain('booking.example.com');
    expect(html).not.toContain('Montserrat');
  });

  it('the footer loads the booking widget only from the active theme\'s host', () => {
    const withBrand = renderPage(pageFor('default', footerWithBooking)).html;
    expect(withBrand).toContain('<script src="https://booking.example.com/widget.js"></script>');
    expect(withBrand).toContain("apiBaseUrl: 'https://booking.example.com'");

    activateTheme({ ...neutralTheme, integrations: { bookingWidgetBaseUrl: 'https://scheduler.example.org' } });
    const withOther = renderPage(pageFor('default', footerWithBooking)).html;
    expect(withOther).toContain('<script src="https://scheduler.example.org/widget.js"></script>');
    expect(withOther).not.toContain('booking.example.com');
  });

  it('a theme with no booking host renders the footer without any widget script', () => {
    activateTheme(neutralTheme);

    const html = renderPage(pageFor('default', footerWithBooking)).html;

    expect(html).toContain('class="ocms-footer"');
    expect(html).not.toContain('widget.js');
    expect(html).not.toContain('OrdinatioBooking');
  });
});
