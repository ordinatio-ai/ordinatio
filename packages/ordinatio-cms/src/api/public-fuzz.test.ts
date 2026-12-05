import { describe, expect, it } from 'vitest';
import { createCmsPublicApi } from './public-index';
import { publicHost, publicSite } from './public-test-host';

// A small seeded generator: the same inputs every run, so a failure can be
// replayed, while still covering shapes a hand-written list would miss.
function generator(seed: number) {
  let state = seed;
  const next = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)];
  return { next, pick };
}

const NASTY = [
  '', ' ', '0', '-1', '1.5', '1e9', '9'.repeat(400), 'NaN', 'null', 'undefined', '[]', '{}', '%', '%00', '%zz', '%E0%A4%A',
  '../../etc/passwd', '..\\..\\x', "'; DROP TABLE cms_view;--", '<script>alert(1)</script>', ']]><x/>', '\u0000', '‮', '\ud800',
  'rss', 'json', 'RSS', 'ARTICLE', 'index', 'updates', 'identity', 'knowledge-pack', '2020-01-01', '2020-13-45', '0000-00-00T00:00:00Z',
  '\n\r', 'a'.repeat(5000), '🙂'.repeat(300), '__proto__', 'constructor', 'toString',
];

const NASTY_TEXT = ['</title><script>x</script>', ']]></description>', '& < > " \'', '\u0001\u001f\u007f', '  ', '🙂'.repeat(50), 'a'.repeat(180), '<![CDATA[x]]>'];

async function seeded() {
  const site = publicSite({ name: '</title><b>Site & "Co"</b>' });
  const s = site.storage;
  let day = 1;
  for (const text of NASTY_TEXT) {
    await s.cmsArtifact.create({ data: { contentType: 'ARTICLE', title: text, slug: `a-${day}`, status: 'VERIFIED', tags: [text], organizationId: 'site-a', publishedAt: new Date(Date.UTC(2026, 0, day++)) } });
    await s.cmsView.create({ data: { route: `/p${day}`, title: text, template: 'default', status: 'VERIFIED', organizationId: 'site-a', publishedAt: new Date(Date.UTC(2026, 0, day)) } });
  }
  return site;
}

describe('public endpoints under hostile input', () => {
  it('answer 200 or 400 — never a server error — for any query string, and every answer is well formed', async () => {
    const site = await seeded();
    const cms = createCmsPublicApi(publicHost(site, { siteUrl: () => 'https://x.example' }));
    const random = generator(20261119);
    const statuses = new Set<number>();
    let calls = 0;

    for (let round = 0; round < 400; round++) {
      const params = new URLSearchParams();
      for (const key of ['endpoint', 'format', 'type', 'offset', 'since', 'sinceId', 'limit', 'page', random.pick(NASTY)]) {
        if (random.next() < 0.6) params.append(key, random.pick(NASTY));
      }
      const url = `https://site.test/api/cms/x?${params.toString()}`;
      for (const handler of [cms.ai.serve, cms.feeds.serve]) {
        const response = await handler(new Request(url));
        const text = await response.text();
        statuses.add(response.status);
        calls++;

        expect([200, 400], `${response.status} for ${url.slice(0, 200)}`).toContain(response.status);
        if (response.headers.get('Content-Type')?.includes('json')) JSON.parse(text);
        if (response.headers.get('Content-Type')?.includes('rss')) {
          // Seeded titles contain markup; none of it may arrive as markup.
          expect(text).not.toContain('<script>');
          expect(text).not.toContain('<b>Site');
        }
      }
    }

    expect(calls).toBe(800);
    expect(statuses.has(200)).toBe(true);
    expect(statuses.has(400)).toBe(true);
  }, 120_000);

  it('serve nothing to a host that names no site, and fail closed when the host code throws', async () => {
    const hostile = async (host: Parameters<typeof publicHost>[1], expected: number[]) => {
      const cms = createCmsPublicApi(publicHost(null, host));
      for (const handler of [cms.ai.serve, cms.feeds.serve]) {
        const response = await handler(new Request('https://site.test/api/cms/x'));
        expect(expected, `${response.status}`).toContain(response.status);
        expect(await response.text()).not.toContain('Fileside');
      }
    };

    await hostile({}, [404, 400, 403]);
    await hostile({ resolveSite: async () => { throw new Error('boom Fileside'); } }, [500, 404, 503]);
  });

  it('keep the answer for another site out when the limit or switch callbacks throw or misbehave', async () => {
    const site = await seeded();
    for (const extra of [
      { limit: async () => { throw new Error('limit down'); } },
      { isEnabled: async () => { throw new Error('flags down'); } },
      { siteUrl: () => { throw new Error('url down'); } },
      { isEnabled: async () => false },
    ]) {
      const cms = createCmsPublicApi(publicHost(site, extra as never));
      for (const handler of [cms.ai.serve, cms.feeds.serve]) {
        const response = await handler(new Request('https://site.test/api/cms/x?format=json'));
        expect(response.status, JSON.stringify(Object.keys(extra))).not.toBe(200);
        expect(await response.text()).not.toContain('Fileside Studio');
      }
    }
  });
});

describe('a host that returns a site with no usable id', () => {
  it('is refused with a 500 and serves no rows, for every public endpoint', async () => {
    for (const organizationId of [undefined, '', '   ', 5, null]) {
      const real = await seeded();
      const cms = createCmsPublicApi(publicHost(null, { resolveSite: async () => ({ ...real, organizationId } as never) }));
      for (const handler of [cms.ai.serve, cms.feeds.serve]) {
        const response = await handler(new Request('https://site.test/api/cms/x?endpoint=index'));

        expect(response.status, String(organizationId)).toBe(500);
        expect(await response.text()).not.toContain('Fileside');
      }
    }
  });
});
