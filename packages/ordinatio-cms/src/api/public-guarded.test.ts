import { describe, expect, it, vi } from 'vitest';
import { json } from './guarded';
import { guardedPublic } from './public-guarded';
import { publicHost, publicSite } from './public-test-host';
import { testLogger } from './test-host';

const spec = { failure: { code: 'CMS_249', message: 'Could not do it' } };
const ok = async () => json({ done: true });
const request = () => new Request('https://example.test/api/cms/ai?x=1');

describe('guardedPublic', () => {
  it('runs the handler with the site the host resolved', async () => {
    const site = publicSite({ organizationId: 'site-z' });
    const handler = guardedPublic(publicHost(site), spec, async context => json({ site: context.site.organizationId }));

    const response = await handler(request());

    expect(await response.json()).toEqual({ site: 'site-z' });
  });

  it('asks the global switch with no site first, and answers 503 before any validation, limit or lookup', async () => {
    const calls: string[] = [];
    const host = publicHost(publicSite(), {
      isEnabled: site => { calls.push(site ? 'site' : 'global'); return false; },
      limit: async () => { calls.push('limit'); return null; },
      resolveSite: async () => { calls.push('resolve'); return publicSite(); },
    });
    const handler = guardedPublic(host, { ...spec, validate: () => { calls.push('validate'); return null; }, bucket: 'b' }, ok);

    const response = await handler(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'CMS is disabled' });
    expect(calls).toEqual(['global']);
  });

  it('then refuses a request that is wrong on its face, before the limit and the lookup', async () => {
    const calls: string[] = [];
    const host = publicHost(publicSite(), {
      limit: async () => { calls.push('limit'); return null; },
      resolveSite: async () => { calls.push('resolve'); return publicSite(); },
    });
    const handler = guardedPublic(host, { ...spec, validate: () => json({ error: 'bad' }, { status: 400 }), bucket: 'b' }, ok);

    expect((await handler(request())).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('then applies the visitor\'s limit in its bucket, before the site is looked up', async () => {
    const calls: string[] = [];
    const host = publicHost(publicSite(), {
      limit: async (_request: Request, bucket: string) => { calls.push(`limit:${bucket}`); return new Response('slow down', { status: 429 }); },
      resolveSite: async () => { calls.push('resolve'); return publicSite(); },
    });
    const handler = guardedPublic(host, { ...spec, bucket: 'cms-public-ai' }, ok);

    const response = await handler(request());

    expect(response.status).toBe(429);
    expect(calls).toEqual(['limit:cms-public-ai']);
  });

  it('answers 404 when the host has no site, and 503 when the site has switched itself off', async () => {
    const none = await guardedPublic(publicHost(null), spec, ok)(request());
    const off = await guardedPublic(publicHost(publicSite(), { isEnabled: site => site === undefined }), spec, ok)(request());

    expect(none.status).toBe(404);
    expect(await none.json()).toEqual({ error: 'Site not found' });
    expect(off.status).toBe(503);
  });

  it('counts only true as on, for the global switch and the site\'s', async () => {
    const handler = (answer: unknown) => guardedPublic(publicHost(publicSite(), { isEnabled: (() => answer) as never }), spec, ok)(request());

    expect([(await handler('yes')).status, (await handler(1)).status, (await handler(undefined)).status, (await handler(true)).status]).toEqual([503, 503, 503, 200]);
  });

  it('turns a failure into a coded 500 and logs the same code and reference, without the cause in the answer', async () => {
    const log = testLogger();
    const handler = guardedPublic(publicHost(publicSite(), { log }), spec, async () => { throw new Error('secret connection string'); });

    const response = await handler(request());
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: 'Could not do it', code: 'CMS_249' });
    expect(body.ref).toMatch(/^CMS_249-/);
    expect(JSON.stringify(body)).not.toContain('secret');
    expect(log.errors).toHaveLength(1);
    expect(log.errors[0].context).toMatchObject({ code: 'CMS_249', ref: body.ref, route: 'GET /api/cms/ai' });
  });

  it('treats a limit() answer that is not a Response as a failure, not as permission', async () => {
    const host = publicHost(publicSite(), { limit: (async () => 'nope') as never });
    const run = vi.fn(ok);

    const response = await guardedPublic(host, { ...spec, bucket: 'b' }, run)(request());

    expect(response.status).toBe(500);
    expect(run).not.toHaveBeenCalled();
  });

  it('does not fail the request when the host\'s log throws', async () => {
    const log = { info() {}, warn() {}, error() { throw new Error('log down'); } };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await guardedPublic(publicHost(publicSite(), { log }), spec, async () => { throw new Error('x'); })(request());

    expect(response.status).toBe(500);
    spy.mockRestore();
  });
});
