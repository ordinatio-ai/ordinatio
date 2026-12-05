// ===========================================
// INQUIRY FORM — render tests
// ===========================================
// Proves the real registered renderer: the form posts to the inquiry
// endpoint with no script, every visitor-controlled string is escaped, the
// return path and anchor id are constrained, the honeypot and the message
// ids the endpoint redirects to are present, and the CSS shows the messages
// with :target.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';
import { INQUIRY_FORM_ACTION } from './inquiry-form';

function render(props: Record<string, unknown>): string {
  const section = getSection('inquiry-form');
  if (!section) throw new Error('inquiry-form not registered');
  const ctx: SectionContext = { data: props, props, theme: DEFAULT_THEME, slotName: 'inquiry', resolveAsset: (id) => `/api/cms/assets/${id}` };
  return section.render(ctx);
}

describe('inquiry-form — markup', () => {
  it('posts a plain form to the inquiry endpoint with no script or inline handler', () => {
    const html = render({ returnPath: '/custom' });
    expect(html).toContain(`<form class="ocms-inq__form" method="post" action="${INQUIRY_FORM_ACTION}">`);
    expect(html).not.toMatch(/<script|onsubmit|onclick/i);
  });

  it('renders the four fields with the names the endpoint reads, and requires location, name and email only', () => {
    const html = render({ returnPath: '/custom' });
    expect(html).toMatch(/<select name="location" required>/);
    expect(html).toMatch(/<input type="text" name="name"[^>]* required/);
    expect(html).toMatch(/<input type="email" name="email"[^>]* required/);
    const phone = html.match(/<input type="tel" name="phone"[^>]*>/)?.[0] ?? '';
    expect(phone).not.toContain('required');
  });

  it('includes a hidden, unfocusable honeypot named hp_check', () => {
    const html = render({ returnPath: '/custom' });
    expect(html).toContain('class="ocms-inq__trap" aria-hidden="true"');
    expect(html).toContain('name="hp_check" tabindex="-1" autocomplete="off"');
  });

  it('carries the return path so the endpoint can send the visitor back', () => {
    expect(render({ returnPath: '/custom' })).toContain('<input type="hidden" name="returnTo" value="/custom">');
  });

  it.each(['//evil.example', 'https://evil.example', '/a?b=1', 'custom', ''])('falls back to / for the unsafe return path %j', (returnPath) => {
    expect(render({ returnPath })).toContain('name="returnTo" value="/">');
  });

  it('renders the message ids the endpoint redirects to', () => {
    const html = render({ returnPath: '/custom' });
    expect(html).toContain('id="inquiry-sent"');
    expect(html).toContain('id="inquiry-error"');
  });

  it('uses the default anchor id inquire, and accepts a clean custom one', () => {
    expect(render({ returnPath: '/' })).toContain('<section id="inquire"');
    expect(render({ returnPath: '/', anchorId: 'start-here' })).toContain('<section id="start-here"');
  });

  it('rejects an anchor id that could break out of the attribute', () => {
    expect(render({ returnPath: '/', anchorId: 'x" onclick="evil' })).toContain('<section id="inquire"');
  });
});

describe('inquiry-form — words', () => {
  it('escapes the heading, button text, messages and every location', () => {
    const html = render({
      returnPath: '/',
      heading: '<img src=x onerror=alert(1)>',
      submitText: '"><b>go</b>',
      successText: '<i>ok</i>',
      errorText: '<u>no</u>',
      locations: ['<script>x</script>'],
    });
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>go</b>');
    expect(html).not.toContain('<i>ok</i>');
    expect(html).not.toContain('<u>no</u>');
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });

  it('lists the given locations after the placeholder, and falls back to the defaults when none are given', () => {
    const custom = render({ returnPath: '/', locations: ['Springfield', 'Chicago'] });
    expect(custom).toContain('<option>Springfield</option><option>Chicago</option>');
    expect(custom).not.toContain('New York');
    expect(render({ returnPath: '/', locations: [] })).toContain('<option>New York</option>');
  });

  it('omits the heading block when no heading is given', () => {
    expect(render({ returnPath: '/' })).not.toContain('ocms-inq__heading');
  });

  it('falls back to the default button text and messages when blank', () => {
    const html = render({ returnPath: '/', submitText: '  ' });
    expect(html).toContain('>Inquire for Availability</button>');
    expect(html).toContain('We have your inquiry');
  });
});

describe('inquiry-form — background', () => {
  it('sets the background variable and the overlay when a background url is given', () => {
    const html = render({ returnPath: '/', backgroundUrl: '/site-images/closing.jpg' });
    expect(html).toContain("--ocms-inq-bg: url('/site-images/closing.jpg')");
    expect(html).toContain('ocms-inq__overlay');
    expect(html).toContain('ocms-inq--has-bg');
  });

  it('renders no background or overlay without one', () => {
    const html = render({ returnPath: '/' });
    expect(html).not.toContain('ocms-inq__overlay');
    expect(html).not.toContain('--ocms-inq-bg');
  });

  it('refuses an unsafe background url', () => {
    expect(render({ returnPath: '/', backgroundUrl: "javascript:alert(1)" })).not.toContain('javascript:');
  });
});

describe('inquiry-form — css', () => {
  const css = getSection('inquiry-form')?.css ?? '';

  it('shows the thank-you and error messages with :target and hides the form after success', () => {
    expect(css).toContain('.ocms-inq__thanks:target');
    expect(css).toContain('.ocms-inq__error:target');
    expect(css).toContain('.ocms-inq__card:has(.ocms-inq__thanks:target) .ocms-inq__form { display: none; }');
  });

  it('keeps the messages hidden by default', () => {
    expect(css).toMatch(/\.ocms-inq__thanks, \.ocms-inq__error \{[^}]*display: none/);
  });

  it('moves the honeypot off screen', () => {
    expect(css).toContain('.ocms-inq__trap { position: absolute; left: -10000px');
  });
});
