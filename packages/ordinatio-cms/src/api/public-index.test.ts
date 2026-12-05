import { describe, expect, it } from 'vitest';
import { createCmsPublicApi } from './public-index';
import { publicSite } from './public-test-host';

describe('createCmsPublicApi', () => {
  it('serves the host\'s site through each handler, and asks for the global switch first', async () => {
    const asked: Array<string | undefined> = [];
    const api = createCmsPublicApi({ resolveSite: async () => publicSite(), isEnabled: site => { asked.push(site?.organizationId); return true; } });

    const response = await api.ai.serve(new Request('https://example.test/api/cms/ai'));

    expect(response.status).toBe(200);
    expect((await response.json()).name).toBe('Fileside Studio');
    expect(typeof api.feeds.serve).toBe('function');
    expect(asked).toEqual([undefined, 'site-a']);
  });
});
