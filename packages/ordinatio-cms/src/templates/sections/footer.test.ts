// Covers the booking-widget branch: the widget must load only from the
// active theme's host. A host taken from page content could drift from the
// one the site's Content-Security-Policy allows, which blocks the widget
// with no error.

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';
import { activateTheme } from '../../themes/activate';
import { exampleBrandTheme } from '../../themes/example-brand-theme';

activateTheme(exampleBrandTheme);

const BOOKING_HOST = 'https://booking.example.com';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'footer',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('footer');
  if (!section) throw new Error('footer not registered');
  return section.render(ctxFor(props));
}

describe('footer — booking widget', () => {
  it('renders the widget script + init call, using the hardcoded host, when title and typeSlug are both set', () => {
    const html = render({
      siteName: 'Example Studio',
      bookingTitle: 'Book a Fitting',
      bookingTypeSlug: 'fitting',
    });
    expect(html).toContain(`<script src="${BOOKING_HOST}/widget.js"></script>`);
    expect(html).toContain("window.OrdinatioBooking.init('#ocms-footer-booking'");
    expect(html).toContain(`apiBaseUrl: '${BOOKING_HOST}'`);
    expect(html).toContain('Book a Fitting');
  });

  it('ignores any bookingApiBaseUrl content prop — never lets editable content override the CSP-allowlisted host', () => {
    const html = render({
      siteName: 'Example Studio',
      bookingTitle: 'Book a Fitting',
      bookingTypeSlug: 'fitting',
      bookingApiBaseUrl: 'https://attacker.example.com',
    });
    expect(html).toContain(`<script src="${BOOKING_HOST}/widget.js"></script>`);
    expect(html).not.toContain('attacker.example.com');
  });

  it('renders NO booking widget when bookingTitle is missing', () => {
    const html = render({
      siteName: 'Example Studio',
      bookingTypeSlug: 'fitting',
    });
    expect(html).not.toContain('widget.js');
    expect(html).not.toContain('OrdinatioBooking');
  });

  it('renders NO booking widget when bookingTypeSlug is missing', () => {
    const html = render({
      siteName: 'Example Studio',
      bookingTitle: 'Book a Fitting',
    });
    expect(html).not.toContain('widget.js');
    expect(html).not.toContain('OrdinatioBooking');
  });

  it('renders NO booking widget when neither is set', () => {
    const html = render({ siteName: 'Example Studio' });
    expect(html).not.toContain('widget.js');
    expect(html).not.toContain('OrdinatioBooking');
  });

  it('escapes bookingTitle and bookingTypeSlug rather than injecting them raw — catches an XSS via malicious CMS-editor-supplied text', () => {
    const html = render({
      siteName: 'Example Studio',
      bookingTitle: '</div><script>alert(1)</script>',
      bookingTypeSlug: "x'; alert(1); '",
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain("x'; alert(1); '");
  });
});

describe('footer — compact sizing (2026-09-23, Max: "make the footer smaller")', () => {
  // Applied sitewide, not homepage-only — Max's explicit choice
  // (AskUserQuestion) after being told this template is shared by all
  // 22 real pages, not just "/". Pins the shrunk values directly so a
  // future edit can't silently drift the footer back toward its old,
  // taller size without a real, deliberate change showing up here.
  it('the section root\'s vertical padding is smaller than the old 64px/32px values', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rootRule = strippedCss.match(/\.ocms-footer\s*\{([^}]*)\}/)![1];
    const paddingMatch = rootRule.match(/padding:\s*(\d+)px\s+0\s+(\d+)px/);
    expect(paddingMatch, 'expected a "Npx 0 Mpx" padding shorthand').not.toBeNull();
    const [, topPx, bottomPx] = paddingMatch!;
    expect(Number(topPx), 'top padding must be smaller than the old 64px').toBeLessThan(64);
    expect(Number(bottomPx), 'bottom padding must be smaller than the old 32px').toBeLessThan(32);
  });

  it('the grid\'s row-gap and margin-bottom are smaller than the old 2.5rem/2rem values', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const gridRule = strippedCss.match(/\.ocms-footer__grid\s*\{([^}]*)\}/)![1];
    const rowGapMatch = gridRule.match(/row-gap:\s*([\d.]+)rem/);
    const marginMatch = gridRule.match(/margin-bottom:\s*([\d.]+)rem/);
    expect(rowGapMatch).not.toBeNull();
    expect(marginMatch).not.toBeNull();
    expect(Number(rowGapMatch![1]), 'row-gap must be smaller than the old 2.5rem').toBeLessThan(2.5);
    expect(Number(marginMatch![1]), 'margin-bottom must be smaller than the old 2rem').toBeLessThan(2);
  });

  it('the bottom bar\'s top padding is smaller than the old 2rem value', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const bottomRule = strippedCss.match(/\.ocms-footer__bottom\s*\{([^}]*)\}/)![1];
    const paddingTopMatch = bottomRule.match(/padding-top:\s*([\d.]+)rem/);
    expect(paddingTopMatch).not.toBeNull();
    expect(Number(paddingTopMatch![1]), 'padding-top must be smaller than the old 2rem').toBeLessThan(2);
  });

  // Independent review (Vibes pass) found the 3 tests above cover only 3 of
  // the 7 values this same shrink pass actually changed — a revert of any
  // of the remaining 4 (brand-name/brand-desc/col-title/links-li) would
  // have gone completely undetected. Closing that gap here rather than
  // leaving it disclosed-only, since it's the identical mechanical pattern
  // as the 3 tests above.
  it('the brand name\'s margin-bottom is smaller than the old 0.75rem value', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = strippedCss.match(/\.ocms-footer__brand-name\s*\{([^}]*)\}/)![1];
    const marginMatch = rule.match(/margin-bottom:\s*([\d.]+)rem/);
    expect(marginMatch).not.toBeNull();
    expect(Number(marginMatch![1]), 'margin-bottom must be smaller than the old 0.75rem').toBeLessThan(0.75);
  });

  it('the brand description\'s line-height is smaller than the old 1.6 value', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = strippedCss.match(/\.ocms-footer__brand-desc\s*\{([^}]*)\}/)![1];
    const lineHeightMatch = rule.match(/line-height:\s*([\d.]+)/);
    expect(lineHeightMatch).not.toBeNull();
    expect(Number(lineHeightMatch![1]), 'line-height must be smaller than the old 1.6').toBeLessThan(1.6);
  });

  it('the column title\'s margin-bottom is smaller than the old 1rem value', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = strippedCss.match(/\.ocms-footer__col-title\s*\{([^}]*)\}/)![1];
    const marginMatch = rule.match(/margin-bottom:\s*([\d.]+)rem/);
    expect(marginMatch).not.toBeNull();
    expect(Number(marginMatch![1]), 'margin-bottom must be smaller than the old 1rem').toBeLessThan(1);
  });

  it('the links list items\' margin-bottom is smaller than the old 0.5rem value', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = strippedCss.match(/\.ocms-footer__links li\s*\{([^}]*)\}/)![1];
    const marginMatch = rule.match(/margin-bottom:\s*([\d.]+)rem/);
    expect(marginMatch).not.toBeNull();
    expect(Number(marginMatch![1]), 'margin-bottom must be smaller than the old 0.5rem').toBeLessThan(0.5);
  });
});

describe('footer — contact info (address, phone, email)', () => {
  it('renders address as plain text, phone as a tel: link, and email as a mailto: link', () => {
    const html = render({
      siteName: 'Example Studio',
      address: '12 Main St, Floor 3, Springfield, MA 01103',
      phone: '555-010-0199 (call/text)',
      email: 'hello@site.example.com',
    });
    expect(html).toContain('<li>12 Main St, Floor 3, Springfield, MA 01103</li>');
    // The displayed phone text keeps the editor's own formatting
    // (including "(call/text)") — only the href is normalized.
    expect(html).toContain('>555-010-0199 (call/text)<');
    expect(html).toContain('href="tel:+15550100199"');
    expect(html).toContain('href="mailto:hello@site.example.com">hello@site.example.com<');
  });

  it('is its OWN grid column (a sibling of the brand block, not nested inside it) — Max: "it should be its own section like you have Services and Company"', () => {
    const html = render({
      siteName: 'Example Studio',
      description: 'A description in the brand block.',
      address: '12 Main St, Floor 3, Springfield, MA 01103',
    });
    // A substring/slice check alone can't tell "sibling of .brand" apart
    // from "nested child of .brand" — both land the contact <ul> at the
    // same string offset relative to a naive marker. Proven with a real
    // <div> depth counter instead: walk every <div>/</div> starting at
    // .brand's own opening tag; depth must return to exactly 0 (i.e.
    // .brand's own matching close tag is reached) BEFORE the contact
    // column's <ul> appears — if the contact column were nested inside
    // .brand, depth would still be >0 (inside an unclosed wrapper div)
    // at that point.
    const brandOpenIndex = html.indexOf('ocms-footer__brand"');
    const contactUlIndex = html.indexOf('<ul class="ocms-footer__contact">');
    expect(brandOpenIndex).toBeGreaterThan(-1);
    expect(contactUlIndex).toBeGreaterThan(-1);
    const between = html.slice(brandOpenIndex, contactUlIndex);
    let depth = 0;
    for (const tag of between.matchAll(/<\/?div\b/g)) {
      depth += tag[0].startsWith('</') ? -1 : 1;
    }
    expect(depth, '.ocms-footer__brand must already be fully closed (depth 0) before the contact column starts').toBe(0);
    // A real, titled column — same shape as Services/Company, not a bare list.
    expect(html).toMatch(/<div class="ocms-footer__col-title">Contact<\/div>\s*<ul class="ocms-footer__contact">/);
  });

  it('defaults the contact column\'s own title to "Contact" when contactTitle is not supplied', () => {
    const html = render({ siteName: 'Example Studio', email: 'hello@site.example.com' });
    expect(html).toContain('<div class="ocms-footer__col-title">Contact</div>');
  });

  it('uses a custom contactTitle when supplied, escaped', () => {
    const html = render({
      siteName: 'Example Studio',
      email: 'hello@site.example.com',
      contactTitle: 'Get In Touch',
    });
    expect(html).toContain('<div class="ocms-footer__col-title">Get In Touch</div>');
    expect(html).not.toContain('<div class="ocms-footer__col-title">Contact</div>');
  });

  it('renders NO contact column (not even an empty title) when address, phone, and email are all missing, regardless of contactTitle', () => {
    const html = render({ siteName: 'Example Studio', contactTitle: 'Get In Touch' });
    expect(html).not.toContain('Get In Touch');
    expect(html).not.toContain('ocms-footer__contact');
  });

  it('escapes HTML in contactTitle', () => {
    const html = render({
      siteName: 'Example Studio',
      email: 'hello@site.example.com',
      contactTitle: '<script>alert(1)</script>',
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('derives a clean E.164-ish tel: href from a 10-digit US number regardless of how it is punctuated', () => {
    const html = render({ siteName: 'Example Studio', phone: '(555) 010-0199' });
    expect(html).toContain('href="tel:+15550100199"');
  });

  it('a non-10-digit phone (e.g. already carrying a country code) is used as-is, digits-only, with no country code guessed — this deployment is US-only, so a non-10-digit input is out of the one case this function knows how to normalize', () => {
    const html = render({ siteName: 'Example Studio', phone: '+44 20 7946 0958' });
    expect(html).toContain('href="tel:+442079460958"');
  });

  it('renders NO contact block at all when address, phone, and email are all missing', () => {
    const html = render({ siteName: 'Example Studio' });
    expect(html).not.toContain('ocms-footer__contact');
  });

  it('renders only whichever of address/phone/email is actually supplied — each is independent', () => {
    const addressOnly = render({ siteName: 'Example Studio', address: '123 Main St' });
    expect(addressOnly).toContain('123 Main St');
    expect(addressOnly).not.toContain('tel:');
    expect(addressOnly).not.toContain('mailto:');

    const phoneOnly = render({ siteName: 'Example Studio', phone: '555-010-0199' });
    expect(phoneOnly).toContain('tel:+15550100199');
    expect(phoneOnly).not.toContain('mailto:');

    const emailOnly = render({ siteName: 'Example Studio', email: 'hello@site.example.com' });
    expect(emailOnly).toContain('mailto:hello@site.example.com');
    expect(emailOnly).not.toContain('tel:');
  });

  it('escapes HTML in address, phone, and email — no unescaped markup injection', () => {
    const html = render({
      siteName: 'Example Studio',
      address: '<script>alert(1)</script>',
      phone: '"><script>alert(2)</script>',
      email: '"><script>alert(3)</script>@x.com',
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<script>alert(2)</script>');
    expect(html).not.toContain('<script>alert(3)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('the grid gives Contact a real track matching Services/Company (1fr), not the old wide booking-widget track (2.4fr)', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const gridRule = strippedCss.match(/\.ocms-footer__grid\s*\{([^}]*)\}/)![1];
    expect(gridRule).toMatch(/grid-template-columns:\s*1\.4fr 1fr 1fr 1fr;/);
    expect(gridRule).not.toContain('2.4fr');
  });
});

describe('footer — colour', () => {
  it('uses the fixed charcoal, not the theme primary colour', () => {
    const section = getSection('footer');
    if (!section) throw new Error('footer not registered');
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rootRule = strippedCss.match(/\.ocms-footer\s*\{([^}]*)\}/)![1];
    expect(rootRule).toContain('background: rgb(33,35,37)');
    expect(rootRule).not.toContain('--color-primary');
  });
});
