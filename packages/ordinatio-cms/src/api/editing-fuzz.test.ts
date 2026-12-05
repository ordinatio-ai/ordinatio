import { describe, expect, it } from 'vitest';
import { createCmsApi } from './index';
import { testAccess, testHost } from './test-host';

function generator(seed: number) {
  let state = seed;
  const next = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)];
  return { next, pick };
}

const VALUES: unknown[] = [
  null, true, false, 0, -1, 1.5, 1e308, '', ' ', 'x', 'a'.repeat(3000), '<script>x</script>', '../../x', '\u0001', '🙂', '__proto__',
  [], [1, 2], [[]], {}, { a: 1 }, { __proto__: null }, { constructor: { prototype: {} } },
];
const KEYS = ['title', 'route', 'template', 'slotName', 'component', 'slotId', 'data', 'presetId', 'content', 'customCss', 'action', 'status', 'name', 'slug', 'contentType', 'tags', 'order', 'slotIds', 'index', 'confirmBlastRadius', 'look', 'words', 'id', 'url'];
const RAW_BODIES = ['', '{', '[', 'null', '123', '"text"', '{"a":', '\u0000', '{"__proto__":{"x":1}}', 'x'.repeat(100_000)];

describe('the editing API under hostile requests', () => {
  it('answers a caller error with a 4xx, never a 500, on every handler, for malformed and random bodies', async () => {
    const cms = createCmsApi(testHost(testAccess()));
    const random = generator(424242);
    const failures: string[] = [];
    let calls = 0;

    for (const [group, handlers] of Object.entries(cms)) {
      for (const [name, handler] of Object.entries(handlers) as Array<[string, (r: Request, p?: Record<string, string>) => Promise<Response>]>) {
        for (let round = 0; round < 25; round++) {
          const body: Record<string, unknown> = {};
          for (const key of KEYS) if (random.next() < 0.3) body[key] = random.pick(VALUES);
          const raw = round % 5 === 0 ? random.pick(RAW_BODIES) : JSON.stringify(body);
          const method = random.pick(['POST', 'PATCH', 'PUT', 'DELETE']);
          const query = random.next() < 0.5 ? `?${random.pick(KEYS)}=${encodeURIComponent(JSON.stringify(random.pick(VALUES)))}` : '';
          const params = { id: JSON.stringify(random.pick(VALUES)), slotId: JSON.stringify(random.pick(VALUES)) };
          const request = new Request(`https://example.test/api/cms/x${query}`, { method, body: raw });
          const response = await handler(request, params);
          calls++;
          if (response.status >= 500 && response.status !== 501) failures.push(`${group}.${name} ${method} ${response.status} body=${raw.slice(0, 60)}`);
        }
      }
    }

    expect(calls).toBeGreaterThan(900);
    expect([...new Set(failures.map(f => f.split(' ').slice(0, 3).join(' ')))].sort()).toEqual([]);
  }, 120_000);

  it('answers 400 INVALID_JSON, naming no internal detail, when a body is not JSON', async () => {
    const cms = createCmsApi(testHost(testAccess()));

    const response = await cms.views.create(new Request('https://example.test/api/cms/views', { method: 'POST', body: '{"title":' }));
    const body = (await response.json()) as { code: string; error: string; ref: string };

    expect(response.status).toBe(400);
    expect(body.code).toBe('INVALID_JSON');
    expect(JSON.stringify(body)).not.toMatch(/position|Unexpected|at JSON/);
  });
});
