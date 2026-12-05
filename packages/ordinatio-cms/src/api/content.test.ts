import { describe, expect, it } from 'vitest';
import type { CmsAccess } from './host';
import { createContent, listContent } from './content';
import { testAccess, testHost, testLogger } from './test-host';

const create = (access: CmsAccess, body: unknown, extra = {}) =>
  createContent(testHost(access, extra))(new Request('https://example.test/api/cms/content', { method: 'POST', body: JSON.stringify(body) }));
const list = (access: CmsAccess, query = '') =>
  listContent(testHost(access))(new Request(`https://example.test/api/cms/content${query}`));
const answer = async (response: Response) => (await response.json()) as Record<string, any>;
const article = (slug: string, extra: Record<string, unknown> = {}) => ({ contentType: 'ARTICLE', title: `Title ${slug}`, slug, ...extra });

describe('createContent', () => {
  it('saves a draft for this site with its first version, authored by the editor, and answers 201', async () => {
    const access = testAccess('site-a');

    const response = await create(access, article('first', { summary: 'S', bodyHtml: '<p>Hi</p>', tags: ['a'] }));
    const body = await answer(response);

    expect(response.status).toBe(201);
    expect(body).toMatchObject({ title: 'Title first', slug: 'first', status: 'DRAFT', organizationId: 'site-a', authorId: 'editor-1' });
    const versions = await access.storage.cmsArtifactVersion.findMany({ where: { artifactId: body.id } });
    expect(versions).toHaveLength(1);
    const row = await access.storage.cmsArtifact.findFirst<{ currentVersionId: string }>({ where: { id: body.id } });
    expect(row!.currentVersionId).toBe((versions[0] as { id: string }).id);
  });

  it('answers 409 with the original reference for a slug the site already uses, but not for another site\'s or another type\'s', async () => {
    const access = testAccess('site-a');
    await create(access, article('taken'));

    const conflict = await create(access, article('taken'));
    const otherType = await create(access, { ...article('taken'), contentType: 'FAQ' });

    expect(conflict.status).toBe(409);
    const body = await answer(conflict);
    expect(body.code).toBe('CMS_121');
    expect(body.ref).toMatch(/^CMS_121-/);
    expect(otherType.status).toBe(201);
    expect((await create(testAccess('site-b', access.storage), article('taken'))).status).toBe(201);
  });

  it('passes on the reference the mutation itself minted, rather than making a second one', async () => {
    const access = testAccess();
    const original = '[CMS_121-20200101T000000] Content slug already exists';
    access.storage.cmsArtifact.findUnique = async () => { throw new Error(original); };

    const response = await create(access, article('x'));

    expect(response.status).toBe(409);
    expect((await answer(response)).ref).toBe('CMS_121-20200101T000000');
  });

  it('answers 400 for a bad type, slug, title or body, saving nothing', async () => {
    const access = testAccess();

    for (const body of [article('ok', { contentType: 'POEM' }), article('Bad Slug'), article('-lead'), { ...article('ok'), title: '' }, { contentType: 'ARTICLE' }]) {
      const response = await create(access, body);
      expect(response.status).toBe(400);
      expect((await answer(response)).details).toBeInstanceOf(Array);
    }
    expect(await access.storage.cmsArtifact.count({})).toBe(0);
  });

  it('answers 500 with a reference when storage fails', async () => {
    const access = testAccess();
    access.storage.$transaction = async () => { throw new Error('down'); };
    access.storage.cmsArtifact.findFirst = async () => { throw new Error('down'); };
    access.storage.cmsArtifact.findUnique = async () => { throw new Error('down'); };
    const log = testLogger();

    const response = await create(access, article('x'), { log });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_250');
    expect(log.errors).toHaveLength(1);
  });
});

describe('listContent', () => {
  async function seeded() {
    const access = testAccess('site-a');
    for (const [slug, type] of [['one', 'ARTICLE'], ['two', 'ARTICLE'], ['three', 'FAQ']] as const) await create(access, article(slug, { contentType: type, summary: `About ${slug}`, bodyHtml: '<p>x</p>' }));
    await create(testAccess('site-b', access.storage), article('theirs'));
    return access;
  }
  const slugs = async (response: Response) => ((await answer(response)).items as Array<{ slug: string }>).map(item => item.slug).sort();

  it('lists only this site\'s content, with the total and the counts of versions and dependencies', async () => {
    const access = await seeded();

    const body = await answer(await list(access));

    expect(body.total).toBe(3);
    expect(body.items).toHaveLength(3);
    expect(body).toMatchObject({ limit: 20, offset: 0 });
    expect(body.items[0]._count).toEqual({ dependencies: 0, versions: 1 });
  });

  it('narrows by type, status and search text, and says ALL means no narrowing', async () => {
    const access = await seeded();

    expect(await slugs(await list(access, '?type=FAQ'))).toEqual(['three']);
    expect(await slugs(await list(access, '?type=ALL'))).toEqual(['one', 'three', 'two']);
    expect(await slugs(await list(access, '?status=VERIFIED'))).toEqual([]);
    expect(await slugs(await list(access, '?status=DRAFT'))).toEqual(['one', 'three', 'two']);
    expect(await slugs(await list(access, '?search=ABOUT%20TW'))).toEqual(['two']);
  });

  it('pages through the content, and bounds the page size', async () => {
    const access = await seeded();

    const first = await answer(await list(access, '?limit=2'));
    const second = await answer(await list(access, '?limit=2&offset=2'));

    expect(first.items).toHaveLength(2);
    expect(second.items).toHaveLength(1);
    expect(second.total).toBe(3);
    for (const query of ['?limit=0', '?limit=101', '?offset=-1', '?type=POEM', '?status=SOON']) expect((await list(access, query)).status).toBe(400);
  });
});
