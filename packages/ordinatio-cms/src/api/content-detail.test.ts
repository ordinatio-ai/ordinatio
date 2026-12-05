import { describe, expect, it } from 'vitest';
import type { CmsAccess } from './host';
import { changeContentStatus, getContent, updateContent } from './content-detail';
import { testAccess, testHost, testLogger } from './test-host';

const send = (verb: (host: ReturnType<typeof testHost>) => (request: Request, params?: Record<string, string>) => Promise<Response>, access: CmsAccess, id: string, body?: unknown, extra = {}) =>
  verb(testHost(access, extra))(new Request(`https://example.test/api/cms/content/${id}`, { method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : JSON.stringify(body) }), { id });
const get = (access: CmsAccess, id: string) => send(getContent, access, id);
const update = (access: CmsAccess, id: string, body: unknown, extra = {}) => send(updateContent, access, id, body, extra);
const act = (access: CmsAccess, id: string, body: unknown, extra = {}) => send(changeContentStatus, access, id, body, extra);
const answer = async (response: Response) => (await response.json()) as Record<string, any>;

async function content(access: CmsAccess, slug = 'first', organizationId = access.organizationId) {
  // cms-org-scoping-gate: ok — test setup; each test names the site of the content it creates, including other sites' content.
  return access.storage.cmsArtifact.create<{ id: string }>({
    data: { contentType: 'ARTICLE', title: 'Title', slug, status: 'DRAFT', tags: [], organizationId },
  });
}
const row = (access: CmsAccess, id: string) =>
  // cms-org-scoping-gate: ok — test inspection by id, across sites, to prove another site's content was left untouched.
  access.storage.cmsArtifact.findFirst<{ status: string; title: string; publishedAt: Date | null }>({ where: { id } });

describe('getContent', () => {
  it('answers with this site\'s content, its newest versions first and its dependencies', async () => {
    const access = testAccess('site-a');
    const item = await content(access);
    for (let version = 1; version <= 12; version++) await access.storage.cmsArtifactVersion.create({ data: { artifactId: item.id, version, bodyHtml: `v${version}` } });

    const body = await answer(await get(access, item.id));

    expect(body.id).toBe(item.id);
    expect(body.versions).toHaveLength(10);
    expect(body.versions[0].version).toBe(12);
    expect(body.dependencies).toEqual([]);
  });

  it('answers 404 for another site\'s content and an unknown id', async () => {
    const access = testAccess('site-a');
    const theirs = await content(access, 'theirs', 'site-b');

    for (const id of [theirs.id, 'nope']) {
      const response = await get(access, id);
      expect(response.status).toBe(404);
      expect(await answer(response)).toEqual({ error: 'Content not found' });
    }
  });

  it('answers 404 when no id is named, even though the site has content', async () => {
    const access = testAccess('site-a');
    await content(access);

    const response = await getContent(testHost(access))(new Request('https://example.test/api/cms/content'));

    expect(response.status).toBe(404);
  });
});

describe('updateContent', () => {
  it('saves the edit as a new version and answers with the content', async () => {
    const access = testAccess('site-a');
    const item = await content(access);

    const response = await update(access, item.id, { title: 'New title', bodyHtml: '<p>New</p>', changeNote: 'edit' });
    const versions = await access.storage.cmsArtifactVersion.findMany<{ changedBy: string; changeNote: string }>({ where: { artifactId: item.id } });

    expect(response.status).toBe(200);
    expect((await answer(response)).title).toBe('New title');
    expect(versions).toHaveLength(1);
    expect(versions[0]).toMatchObject({ changedBy: 'editor-1', changeNote: 'edit' });
  });

  it('answers 404 for another site\'s content or an unknown id, changing nothing', async () => {
    const access = testAccess('site-a');
    const theirs = await content(access, 'theirs', 'site-b');

    for (const id of [theirs.id, 'nope']) expect((await update(access, id, { title: 'Hijacked' })).status).toBe(404);
    expect((await row(access, theirs.id))!.title).toBe('Title');
    expect(await access.storage.cmsArtifactVersion.count({})).toBe(0);
  });

  it('answers 404 for no id, and 400 for a bad body, before saving anything', async () => {
    const access = testAccess('site-a');
    const item = await content(access);

    for (const body of [{ title: '' }, { tags: 'a' }, { changeNote: 'x'.repeat(501) }]) expect((await update(access, item.id, body)).status).toBe(400);
    const noId = await updateContent(testHost(access))(new Request('https://example.test/api/cms/content', { method: 'POST', body: JSON.stringify({ title: 'X' }) }));

    expect(noId.status).toBe(404);
    expect((await row(access, item.id))!.title).toBe('Title');
  });
});

describe('changeContentStatus', () => {
  const cases = [['publish', 'VERIFIED', true], ['archive', 'DEPRECATED', false], ['propose', 'PROPOSED', false], ['approve', 'VERIFIED', true], ['reject', 'DRAFT', false], ['mark-current', 'VERIFIED', false]] as const;

  it.each(cases)('%s sets %s, stamping the publishing time only for publish and approve', async (action, status, stamps) => {
    const access = testAccess('site-a');
    const item = await content(access);

    const response = await act(access, item.id, { action });
    const stored = await row(access, item.id);

    expect(response.status).toBe(200);
    expect(stored!.status).toBe(status);
    expect(Boolean(stored!.publishedAt)).toBe(stamps);
  });

  it('records a verification event with the status it started from, the reason, the editor and the site', async () => {
    const access = testAccess('site-a');
    const item = await content(access);

    await act(access, item.id, { action: 'publish', reason: 'Ready' });
    await act(access, item.id, { action: 'archive' });
    const events = await access.storage.cmsVerificationEvent.findMany<Record<string, unknown>>({ where: { entityId: item.id } });

    expect(events).toHaveLength(2);
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ entityType: 'artifact', fromStatus: 'DRAFT', toStatus: 'VERIFIED', reason: 'Ready', verifiedBy: 'editor-1', organizationId: 'site-a' }),
      expect.objectContaining({ fromStatus: 'VERIFIED', toStatus: 'DEPRECATED', reason: null }),
    ]));
  });

  it('lets archived content be published again, since an owner may move it between any two states', async () => {
    const access = testAccess();
    const item = await content(access);
    await act(access, item.id, { action: 'archive' });

    expect((await act(access, item.id, { action: 'publish' })).status).toBe(200);
    expect((await row(access, item.id))!.status).toBe('VERIFIED');
  });

  it('answers 404 for another site\'s content, an unknown id, and no id, recording and changing nothing', async () => {
    const access = testAccess('site-a');
    const theirs = await content(access, 'theirs', 'site-b');
    const mine = await content(access, 'mine');

    const responses = [await act(access, theirs.id, { action: 'publish' }), await act(access, 'nope', { action: 'publish' }),
      await changeContentStatus(testHost(access))(new Request('https://example.test/api/cms/content', { method: 'POST', body: JSON.stringify({ action: 'publish' }) }))];

    for (const response of responses) expect(response.status).toBe(404);
    expect([(await row(access, theirs.id))!.status, (await row(access, mine.id))!.status]).toEqual(['DRAFT', 'DRAFT']);
    expect(await access.storage.cmsVerificationEvent.count({})).toBe(0);
  });

  it('answers 400 for an unknown action or a reason that is too long', async () => {
    const access = testAccess();
    const item = await content(access);

    for (const body of [{ action: 'delete' }, {}, { action: 'publish', reason: 'x'.repeat(1001) }]) expect((await act(access, item.id, body)).status).toBe(400);
    expect((await row(access, item.id))!.status).toBe('DRAFT');
  });

  it('takes back the event when the status change fails after it, so no event describes a change that did not happen', async () => {
    const access = testAccess();
    const item = await content(access);
    const real = access.storage.$transaction.bind(access.storage);
    access.storage.$transaction = run => real(tx => run({ ...tx, cmsArtifact: { ...tx.cmsArtifact, update: async () => { throw new Error('down'); } } }));

    const response = await act(access, item.id, { action: 'publish' });

    expect(response.status).toBe(500);
    expect(await access.storage.cmsVerificationEvent.count({})).toBe(0);
    expect((await row(access, item.id))!.status).toBe('DRAFT');
  });

  it('writes nothing when the event cannot be recorded, and answers 500 with a reference', async () => {
    const access = testAccess();
    const item = await content(access);
    const real = access.storage.$transaction.bind(access.storage);
    access.storage.$transaction = run => real(tx => run({ ...tx, cmsVerificationEvent: { ...tx.cmsVerificationEvent, create: async () => { throw new Error('down'); } } }));
    const log = testLogger();

    const response = await act(access, item.id, { action: 'publish' }, { log });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_250');
    expect((await row(access, item.id))!.status).toBe('DRAFT');
    expect(log.errors).toHaveLength(1);
  });
});
