import { describe, expect, it } from 'vitest';
import { sanitizeBodyHtml, sanitizeInlineSvg } from './sanitize-body-html';

describe('sanitizeBodyHtml: what is kept', () => {
  it.each([
    '<p>Hello <strong>there</strong> and <em>you</em></p>',
    '<h2>Heading</h2><p>Text</p><blockquote>Quote</blockquote><hr>',
    '<ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol>',
    '<p>Line<br>break</p>',
    '<a href="/about" class="ocms-link">About</a>',
    '<a href="sms:+15550100199">Text us</a>',
    '<a href="https://x.example" target="_blank" rel="noopener noreferrer">Out</a>',
    '<img src="/api/cms/assets/a1" alt="A" width="10" height="10">',
    '<table><thead><tr><th scope="col">A</th></tr></thead><tbody><tr><td colspan="2">1</td></tr></tbody></table>',
    '<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>',
    '<div class="ocms-box" id="a"><span title="t">x</span></div>',
    '<p>Fish &amp; chips &lt;3</p>',
  ])('leaves %s byte for byte', (html) => {
    expect(sanitizeBodyHtml(html)).toBe(html);
  });
});

describe('sanitizeBodyHtml: what is removed', () => {
  it.each([
    ['a script', '<p>a</p><script>alert(1)</script>', '<p>a</p>'],
    ['an event handler', '<p onclick="x()">a</p>', '<p>a</p>'],
    ['an image error handler', '<img src="/x.png" onerror="x()">', '<img src="/x.png">'],
    ['a javascript link', '<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
    ['an encoded javascript link', '<a href="jav&#97;script:alert(1)">x</a>', '<a>x</a>'],
    ['a data link', '<a href="data:text/html,<b>">x</a>', '<a>x</a>'],
    ['an inline style', '<p style="background:url(//e/x)">a</p>', '<p>a</p>'],
    ['a style block', '<style>@import "//e/x.css";</style><p>a</p>', '<p>a</p>'],
    ['a frame from another host', '<iframe src="https://evil.example/x"></iframe><p>a</p>', '<p>a</p>'],
    ['a frame with a script address', '<iframe src="javascript:alert(1)"></iframe><p>a</p>', '<p>a</p>'],
    ['a lookalike host', '<iframe src="https://www.youtube.com.evil.example/embed/x"></iframe>', ''],
    ['an image with a data address', '<img src="data:image/png;base64,AAAA">', '<img>'],
    ['a form', '<form action="/x"><input name="a"></form><p>a</p>', '<p>a</p>'],
    ['an object', '<object data="x"></object><embed src="x"><p>a</p>', '<p>a</p>'],
    ['an svg', '<svg onload="x()"><script>1</script></svg><p>a</p>', '<p>a</p>'],
  ])('removes %s', (_label, html, expected) => {
    expect(sanitizeBodyHtml(html)).toBe(expected);
  });

  it('keeps the publisher\'s YouTube embed, whole', () => {
    const embed = '<div class="ocms-publisher-video"><iframe src="https://www.youtube.com/embed/abc123" title="Embedded video" loading="lazy" allowfullscreen sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div>';

    expect(sanitizeBodyHtml(embed)).toBe(embed);
  });

  it('fixes the frame\'s sandbox whatever the author wrote', () => {
    const html = '<iframe src="https://www.youtube.com/embed/a" sandbox="allow-top-navigation"></iframe>';

    expect(sanitizeBodyHtml(html)).toBe('<iframe src="https://www.youtube.com/embed/a" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe>');
  });

  it('forces rel on a new-tab link whatever the author wrote, and keeps a break inside text intact', () => {
    expect(sanitizeBodyHtml('<a href="/a" target="_blank" rel="opener">x</a>')).toContain('rel="noopener noreferrer"');
    expect(sanitizeBodyHtml('<p title="a<br />b">x</p>')).not.toContain('<br');
  });

  it('adds rel to a link that opens a new tab, and returns nothing for nothing', () => {
    expect(sanitizeBodyHtml('<a href="/a" target="_blank">x</a>')).toBe('<a href="/a" target="_blank" rel="noopener noreferrer">x</a>');
    expect(sanitizeBodyHtml('')).toBe('');
  });
});

describe('sanitizeInlineSvg', () => {
  it('keeps drawing markup, with its case-sensitive names', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="red"></stop></linearGradient></defs><path d="M0 0L10 10" fill="url(#g)"></path></svg>';

    expect(sanitizeInlineSvg(svg)).toBe(svg);
  });

  it.each([
    ['a script', '<svg><script>alert(1)</script><path d="M0 0"></path></svg>', '<svg><path d="M0 0"></path></svg>'],
    ['an event handler', '<svg onload="x()"><path d="M0 0" onclick="x()"></path></svg>', '<svg><path d="M0 0"></path></svg>'],
    ['a slash-separated handler', '<svg><svg/onload=alert(1)></svg>', '<svg><svg></svg></svg>'],
    ['markup after the svg', '<svg></svg><img/src="x"/onerror=alert(1)>', '<svg></svg>'],
    ['a link', '<svg><a href="javascript:x"><path d="M0 0"></path></a></svg>', '<svg><path d="M0 0"></path></svg>'],
    ['an image and foreign object', '<svg><image href="https://e/x"></image><foreignObject><p>x</p></foreignObject></svg>', '<svg>x</svg>'],
    ['a style block', '<svg><style>@import "//e"</style><path d="M0 0"></path></svg>', '<svg><path d="M0 0"></path></svg>'],
  ])('removes %s', (_label, input, expected) => {
    expect(sanitizeInlineSvg(input)).toBe(expected);
  });
});
