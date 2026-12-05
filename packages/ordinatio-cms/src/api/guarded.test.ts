import { describe, expect, it, vi } from 'vitest';
import { guarded, json } from './guarded';
import { get, testAccess, testHost, testLogger } from './test-host';

const spec = { failure: { code: 'CMS_254', message: 'Could not do it' } };
const ok = async () => json({ done: true });

describe('guarded', () => {
  it('runs the handler with the access the host granted', async () => {
    const access = testAccess('site-a');
    const handler = guarded(testHost(access), spec, async context => json({ site: context.access.organizationId, id: context.params.id }));

    const response = await handler(get(), { id: 'p1' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ site: 'site-a', id: 'p1' });
  });

  it('returns the host\'s refusal untouched and never runs the handler', async () => {
    const run = vi.fn(ok);
    const refusal = new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'x-why': 'no session' } });
    const handler = guarded({ authorize: async () => refusal }, spec, run);

    const response = await handler(get());

    expect(response).toBe(refusal);
    expect(response.headers.get('x-why')).toBe('no session');
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['true', true],
    ['an empty user', { ...testAccess(), userId: '' }],
    ['a blank site', { ...testAccess(), organizationId: '  ' }],
    ['no storage', { userId: 'u', organizationId: 'o' }],
    ['a null storage', { userId: 'u', organizationId: 'o', storage: null }],
    ['a list as storage', { userId: 'u', organizationId: 'o', storage: [] }],
    ['something that is both an access and a response', { ...testAccess(), status: 200, headers: new Headers() }],
  ])('refuses with CMS_371 when authorize returns %s', async (_label, answer) => {
    const run = vi.fn(ok);
    const log = testLogger();
    const handler = guarded({ authorize: async () => answer as never, log }, spec, run);

    const response = await handler(get('/api/cms/sections'));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: 'The CMS could not confirm who is asking', code: 'CMS_371', ref: expect.stringMatching(/^CMS_371-/) });
    expect(run).not.toHaveBeenCalled();
    expect(log.errors).toHaveLength(1);
    expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/sections', code: 'CMS_371', ref: body.ref });
  });

  it('accepts a refusal built from another copy of the Response class', async () => {
    const run = vi.fn(ok);
    const foreign = { status: 403, headers: { get: () => null } };

    const response = await guarded({ authorize: async () => foreign as never }, spec, run)(get());

    expect(response).toBe(foreign);
    expect(run).not.toHaveBeenCalled();
  });

  it('answers 503 while the feature is off, naming it, without running the handler', async () => {
    const run = vi.fn(ok);
    const isEnabled = vi.fn(() => false);
    const access = testAccess();
    const handler = guarded(testHost(access, { isEnabled }), { ...spec, feature: 'CMS_SECTION_PRESETS' }, run);

    const response = await handler(get());

    const body = (await response.json()) as { ref: string };

    expect(response.status).toBe(503);
    expect(body).toEqual({
      error: 'Service Unavailable',
      message: "Feature 'CMS_SECTION_PRESETS' is currently disabled",
      code: 'FEATURE_DISABLED',
      ref: body.ref,
    });
    expect(body.ref).toMatch(/^FEATURE_DISABLED-\d{8}T\d{9}$/);
    expect(isEnabled).toHaveBeenCalledWith('CMS_SECTION_PRESETS', access);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ['a promise of false', async () => false],
    ['nothing', () => undefined],
    ['a truthy value that is not true', () => 'yes'],
  ])('keeps the feature off when the host answers %s', async (_label, isEnabled) => {
    const run = vi.fn(ok);
    const handler = guarded(testHost(testAccess(), { isEnabled: isEnabled as never }), { ...spec, feature: 'CMS_ENABLED' }, run);

    const response = await handler(get());

    expect(response.status).toBe(503);
    expect(run).not.toHaveBeenCalled();
    expect((await response.json()).code).toBe('FEATURE_DISABLED');
  });

  it('turns the feature on for a host that answers a promise of true', async () => {
    const handler = guarded(testHost(testAccess(), { isEnabled: async () => true }), { ...spec, feature: 'CMS_ENABLED' }, ok);
    const response = await handler(get());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ done: true });
    expect(response.headers.get('content-type')).toContain('application/json');
  });

  it('treats every feature as on when the host does not say otherwise, and does not ask about handlers with no feature', async () => {
    const isEnabled = vi.fn(() => false);

    const noOpinion = await guarded(testHost(), { ...spec, feature: 'CMS_ENABLED' }, ok)(get());
    const noFeature = await guarded(testHost(testAccess(), { isEnabled }), spec, ok)(get());

    expect(noOpinion.status).toBe(200);
    expect(noFeature.status).toBe(200);
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('checks who is asking before it checks the feature', async () => {
    const isEnabled = vi.fn(() => false);
    const handler = guarded(
      { authorize: async () => new Response(null, { status: 401 }), isEnabled },
      { ...spec, feature: 'CMS_ENABLED' },
      ok,
    );

    const response = await handler(get());

    expect(response.status).toBe(401);
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('asks the host about the limit a handler declares, after the feature and before the handler', async () => {
    const tooMany = new Response(null, { status: 429 });
    const order: string[] = [];
    const access = testAccess();
    const limit = vi.fn(async () => {
      order.push('limit');
      return tooMany as Response | null;
    });
    const isEnabled = () => order.push('feature') > 0;
    const run = vi.fn(ok);
    const limited = { ...spec, feature: 'CMS_ENABLED' as const, limit: { bucket: 'cms-edit', kind: 'update' as const } };

    const stopped = await guarded(testHost(access, { limit, isEnabled }), limited, run)(get());

    expect(stopped).toBe(tooMany);
    expect(order).toEqual(['feature', 'limit']);
    expect(limit).toHaveBeenCalledWith(access, 'cms-edit', 'update');
    expect(run).not.toHaveBeenCalled();
  });

  it('lets the request through when the host says null, has no limit, or the handler declares none', async () => {
    const limit = vi.fn(async () => null);
    const limited = { ...spec, limit: { bucket: 'cms-edit', kind: 'update' as const } };

    const allowed = await guarded(testHost(testAccess(), { limit }), limited, ok)(get());
    const noHostLimit = await guarded(testHost(), limited, ok)(get());
    const undeclared = await guarded(testHost(testAccess(), { limit: async () => new Response(null, { status: 429 }) }), spec, ok)(get());

    expect([allowed.status, noHostLimit.status, undeclared.status]).toEqual([200, 200, 200]);
    expect(limit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['true', true],
    ['nothing', undefined],
  ])('does not run the handler when the limit answer is %s rather than a Response or null', async (_label, answer) => {
    const run = vi.fn(ok);
    const limited = { ...spec, limit: { bucket: 'cms-edit', kind: 'update' as const } };

    const response = await guarded(testHost(testAccess(), { limit: (async () => answer) as never, log: testLogger() }), limited, run)(get());

    expect(response.status).toBe(500);
    expect((await response.json()).code).toBe('CMS_254');
    expect(run).not.toHaveBeenCalled();
  });

  it('hands the host back the very access it granted, extra facts included', async () => {
    const granted = { ...testAccess(), plan: 'free' };
    const seen: string[] = [];
    const handler = guarded(
      {
        authorize: async () => granted,
        isEnabled: (_feature, access) => seen.push(`enabled:${access.plan}`) > 0,
        limit: async (access, bucket) => {
          seen.push(`limit:${access.plan}:${bucket}`);
          return null;
        },
      },
      { ...spec, feature: 'CMS_ENABLED', limit: { bucket: 'cms-read', kind: 'read' } },
      ok,
    );

    const response = await handler(get());

    expect(response.status).toBe(200);
    expect(seen).toEqual(['enabled:free', 'limit:free:cms-read']);
  });

  it('lets a handler ask the host about a feature once its body is read, and counts only true as on', async () => {
    const answers: Record<string, unknown> = { CMS_PAGE_CUSTOM_CSS: true, CMS_SECTION_VARIATIONS: 'yes', CMS_CUSTOM_TEMPLATES: false };
    const asked = guarded(
      { authorize: async () => testAccess(), isEnabled: feature => answers[feature] as boolean },
      spec,
      async ({ enabled }) => json([await enabled('CMS_PAGE_CUSTOM_CSS'), await enabled('CMS_SECTION_VARIATIONS'), await enabled('CMS_CUSTOM_TEMPLATES')]),
    );
    const unasked = guarded(testHost(), spec, async ({ enabled }) => json(await enabled('CMS_PAGE_CUSTOM_CSS')));

    expect(await (await asked(get())).json()).toEqual([true, false, false]);
    expect(await (await unasked(get())).json()).toBe(true);
  });

  it('turns a handler failure into a coded 500 and logs the same code and reference', async () => {
    const log = testLogger();
    const cause = new Error('disk full');
    const handler = guarded(testHost(testAccess(), { log }), spec, async () => {
      throw cause;
    });

    const response = await handler(new Request('https://example.test/api/cms/sections?x=1', { method: 'POST' }));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: 'Could not do it', code: 'CMS_254', ref: expect.stringMatching(/^CMS_254-/) });
    expect(JSON.stringify(body)).not.toContain('disk full');
    expect(log.errors).toEqual([
      { message: 'Could not do it', context: { route: 'POST /api/cms/sections', code: 'CMS_254', ref: body.ref, userId: 'editor-1', error: 'disk full' }, error: cause },
    ]);
  });

  it('logs the cause even when what was thrown is not an Error', async () => {
    const log = testLogger();
    const handler = guarded(
      {
        authorize: async () => {
          throw 'session store down';
        },
        log,
      },
      spec,
      ok,
    );

    const response = await handler(get());

    expect(response.status).toBe(500);
    expect((await response.json()).code).toBe('CMS_254');
    expect(log.errors[0].context).toMatchObject({ error: 'session store down', userId: undefined });
    expect(log.errors[0].error).toBeUndefined();
  });

  it('reports to the console when the host has no log, or its log throws, and still answers the coded 500', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = async () => {
      throw new Error('disk full');
    };
    const brokenLog = { ...testLogger(), error: () => { throw new Error('log down'); } };

    const silentHost = await guarded(testHost(), spec, failing)(get('/api/cms/x'));
    const afterNoLog = consoleError.mock.calls.length;
    const brokenHost = await guarded(testHost(testAccess(), { log: brokenLog }), spec, failing)(get('/api/cms/x'));

    expect([silentHost.status, brokenHost.status]).toEqual([500, 500]);
    expect(afterNoLog).toBe(1);
    expect(consoleError.mock.calls[0][0]).toBe('[@ordinatio/cms] Could not do it');
    expect(consoleError.mock.calls[0][1]).toMatchObject({ code: 'CMS_254', route: 'GET /api/cms/x', error: 'disk full' });
    expect(consoleError.mock.calls.length).toBe(3);
    expect((await brokenHost.json()).code).toBe('CMS_254');
    consoleError.mockRestore();
  });

  it('falls back to the console when a background log rejects later', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rejected = new Error('log service down');
    const log = { ...testLogger(), error: async () => Promise.reject(rejected) };

    const response = await guarded(testHost(testAccess(), { log }), spec, async () => { throw new Error('disk full'); })(get());
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(response.status).toBe(500);
    expect(consoleError.mock.calls[0][1]).toMatchObject({ code: 'CMS_254', error: 'disk full' });
    expect(consoleError.mock.calls[1]).toEqual(['[@ordinatio/cms] the host log refused the entry above', rejected]);
    consoleError.mockRestore();
  });

  it.each([
    ['an object with no way to become text', Object.create(null)],
    ['an error whose message cannot be read', Object.defineProperty(new Error('x'), 'message', { get() { throw new Error('nope'); } })],
  ])('still answers the coded 500 when the handler throws %s', async (_label, thrown) => {
    const log = testLogger();

    const response = await guarded(testHost(testAccess(), { log }), spec, async () => { throw thrown; })(get());

    expect(response.status).toBe(500);
    expect((await response.json()).code).toBe('CMS_254');
    expect(log.errors[0].context?.error).toContain('could not be read');
  });

  it('still answers the coded 500 for a request whose address cannot be read', async () => {
    const log = testLogger();
    const odd = { method: 'GET', url: 'not a url' } as Request;

    const response = await guarded({ authorize: async () => { throw new Error('boom'); }, log }, spec, ok)(odd);

    expect(response.status).toBe(500);
    expect(log.errors[0].context?.route).toBe('GET not a url');
    expect((await response.json()).code).toBe('CMS_254');
  });
  describe('a second switch', () => {
    const refusal = () => json({ error: 'Not for this site' }, { status: 400 });
    const withAlso = { ...spec, feature: 'CMS_ENABLED' as const, also: { feature: 'CMS_CUSTOM_TEMPLATES' as const, refusal }, limit: { bucket: 'b', kind: 'create' as const } };

    it('answers its own refusal while it is off, after the main switch and before the limit', async () => {
      const run = vi.fn(ok);
      const limit = vi.fn(async () => null);
      const asked: string[] = [];
      const isEnabled = (feature: string) => {
        asked.push(feature);
        return feature !== 'CMS_CUSTOM_TEMPLATES';
      };

      const response = await guarded(testHost(testAccess(), { isEnabled, limit }), withAlso, run)(get());

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Not for this site' });
      expect(asked).toEqual(['CMS_ENABLED', 'CMS_CUSTOM_TEMPLATES']);
      expect(limit).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    });

    it('answers the main switch\'s 503 first when both are off', async () => {
      const response = await guarded(testHost(testAccess(), { isEnabled: () => false }), withAlso, ok)(get());

      expect(response.status).toBe(503);
      expect((await response.json()).code).toBe('FEATURE_DISABLED');
      expect(response.headers.get('content-type')).toContain('application/json');
    });

    it.each([
      ['a promise of false', async () => false],
      ['nothing', () => undefined],
      ['a truthy value that is not true', () => 1],
    ])('stays off when the host answers %s', async (_label, answer) => {
      const run = vi.fn(ok);
      const isEnabled = (feature: string) => (feature === 'CMS_ENABLED' ? true : answer());

      const response = await guarded(testHost(testAccess(), { isEnabled: isEnabled as never }), withAlso, run)(get());

      expect(response.status).toBe(400);
      expect(run).not.toHaveBeenCalled();
      expect(await response.json()).toEqual({ error: 'Not for this site' });
    });

    it('runs the handler when it is on, or when the host has no switches at all', async () => {
      const limit = vi.fn(async () => null);
      const on = await guarded(testHost(testAccess(), { isEnabled: () => true, limit }), withAlso, ok)(get());
      const noSwitches = await guarded(testHost(), withAlso, ok)(get());

      expect(on.status).toBe(200);
      expect(noSwitches.status).toBe(200);
      expect(limit).toHaveBeenCalledTimes(1);
    });
  });

  describe('telling the host that content changed', () => {
    const saving = async ({ changed }: { changed: (change: { scope: 'site' } | { scope: 'page'; route: string }) => Promise<void> }) => {
      await changed({ scope: 'page', route: '/about' });
      return json({ done: true });
    };

    it('passes the change to the host with the access the request was granted', async () => {
      const access = testAccess('site-a');
      const contentChanged = vi.fn();

      const response = await guarded(testHost(access, { contentChanged }), spec, saving)(get());

      expect(response.status).toBe(200);
      expect(contentChanged).toHaveBeenCalledTimes(1);
      expect(contentChanged).toHaveBeenCalledWith(access, { scope: 'page', route: '/about' });
    });

    it('does nothing for a host that keeps no rendered pages', async () => {
      const response = await guarded(testHost(), spec, saving)(get());

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ done: true });
      expect(response.headers.get('content-type')).toContain('application/json');
    });

    it.each([
      ['throws', () => { throw new Error('cache down'); }],
      ['rejects', () => Promise.reject(new Error('cache down'))],
    ])('answers the request as failed, under the handler\'s code, when the host %s', async (_label, contentChanged) => {
      const log = testLogger();

      const response = await guarded(testHost(testAccess(), { contentChanged, log }), spec, saving)(get('/api/cms/thing'));
      const body = (await response.json()) as { error: string; code: string; ref: string };

      expect(response.status).toBe(500);
      expect(body).toMatchObject({ error: 'Could not do it', code: 'CMS_254' });
      expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/thing', ref: body.ref, error: 'cache down' });
    });
  });

  describe('notices', () => {
    const noting = (level: 'info' | 'warn') => guarded(testHost(testAccess(), { log }), spec, async ({ note }) => {
      note(level, 'Something expected happened', { ref: 'R-1', route: 'a route the handler made up' });
      return json({ done: true });
    });
    let log = testLogger();

    it('sends a handler\'s notice to the host log at its level, with the route added', async () => {
      log = testLogger();
      await noting('warn')(get('/api/cms/thing'));
      await noting('info')(new Request('https://example.test/api/cms/thing', { method: 'DELETE' }));

      expect(log.notes).toEqual([
        { level: 'warn', message: 'Something expected happened', context: { route: 'GET /api/cms/thing', ref: 'R-1' } },
        { level: 'info', message: 'Something expected happened', context: { route: 'DELETE /api/cms/thing', ref: 'R-1' } },
      ]);
      expect(log.errors).toEqual([]);
    });

    it('sends an error-level notice to the host log\'s error, with the error itself, and not as a failed request', async () => {
      const log = testLogger();
      const cause = new Error('write failed');
      const handler = guarded(testHost(testAccess(), { log }), spec, async ({ note }) => {
        note('error', 'A failure the handler reports itself', { ref: 'R-2' }, cause);
        return json({ handled: true }, { status: 500 });
      });

      const response = await handler(get('/api/cms/thing'));

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ handled: true });
      expect(log.errors).toEqual([{ message: 'A failure the handler reports itself', context: { ref: 'R-2', route: 'GET /api/cms/thing' }, error: cause }]);
      expect(log.notes).toEqual([]);
    });

    it('drops a notice when the host has no log, without touching the console', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const handler = guarded(testHost(), spec, async ({ note }) => {
        note('warn', 'Nobody is listening');
        return json({ done: true });
      });

      const response = await handler(get());

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ done: true });
      expect(consoleError).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it.each([
      ['throws', () => { throw new Error('log is down'); }],
      ['rejects later', () => Promise.reject(new Error('log is down'))],
    ])('still answers the request when the host log %s on a notice', async (_label, warn) => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const broken = { ...testLogger(), warn: warn as never };
      const handler = guarded(testHost(testAccess(), { log: broken }), spec, async ({ note }) => {
        note('warn', 'A refusal');
        return json({ done: true });
      });

      const response = await handler(get());
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(response.status).toBe(200);
      expect(consoleError).toHaveBeenCalledWith('[@ordinatio/cms] the host log refused a notice', 'A refusal', expect.any(Error));
      expect(broken.errors).toEqual([]);
      consoleError.mockRestore();
    });
  });
});
