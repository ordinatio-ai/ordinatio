import { describe, expect, it } from 'vitest';
import { ALLOWED_ASSET_TYPES, ASSET_ACCEPT_ATTRIBUTE, ALLOWED_IMAGE_TYPES, ALLOWED_VIDEO_TYPES } from '../assets/asset-types';
import type { CmsAccess, CmsAssetStore } from './host';
import { listAssets, uploadAsset } from './assets';
import { testAccess, testHost, testLogger } from './test-host';

function memoryAssetStore(maxUploadBytes = 1024) {
  const kept = new Map<string, File>();
  const deleted: string[] = [];
  const store: CmsAssetStore & { kept: typeof kept; deleted: string[]; failPut?: boolean; failDelete?: boolean } = {
    maxUploadBytes,
    kept,
    deleted,
    async put(pathname, file) {
      if (store.failPut) throw new Error('store down');
      kept.set(pathname, file);
      return { url: `https://files.example/${pathname}` };
    },
    async delete(url) {
      if (store.failDelete) throw new Error('delete down');
      deleted.push(url);
    },
  };
  return store;
}

const upload = (access: CmsAccess, form: FormData, extra: Record<string, unknown> = {}) =>
  uploadAsset(testHost(access, extra))(new Request('https://example.test/api/cms/assets', { method: 'POST', body: form }));
const list = (access: CmsAccess, query = '') => listAssets(testHost(access))(new Request(`https://example.test/api/cms/assets${query}`));
// The first bytes each accepted type starts with, so a test file is the kind of file it says it is.
const MAGIC: Record<string, number[]> = {
  'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/gif': [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
  'image/webp': [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 'video/mp4': [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70],
  'video/quicktime': [0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70], 'video/webm': [0x1a, 0x45, 0xdf, 0xa3],
};
const bytesOf = (type: string, size: number): Uint8Array => {
  if (type === 'image/svg+xml') return new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'.padEnd(size, ' '));
  const bytes = new Uint8Array(size);
  bytes.set((MAGIC[type] ?? []).slice(0, size));
  return bytes;
};
const formOf = (name: string, type: string, bytes = 16, altText?: string) => {
  const form = new FormData();
  form.set('file', new File([bytesOf(type, bytes)], name, { type }));
  if (altText !== undefined) form.set('altText', altText);
  return form;
};
const answer = async (response: Response) => (await response.json()) as Record<string, any>;

describe('uploadAsset: what the file really is', () => {
  const svg = (inner: string) => formOfRaw('x.svg', 'image/svg+xml', `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`);
  const formOfRaw = (name: string, type: string, text: string) => {
    const form = new FormData();
    form.set('file', new File([text], name, { type }));
    return form;
  };

  it.each([
    ['a PNG that is really HTML', formOfRaw('a.png', 'image/png', '<html><script>alert(1)</script></html>')],
    ['a JPEG that is really a script', formOfRaw('a.jpg', 'image/jpeg', 'alert(1);alert(1);')],
    ['an SVG with a script', svg('<script>alert(1)</script>')],
    ['an SVG with an event handler', svg('<rect onload="alert(1)"/>')],
    ['an SVG with a javascript link', svg('<a href="javascript:alert(1)"><text>x</text></a>')],
    ['an SVG that embeds HTML', svg('<foreignObject><iframe src="//evil"></iframe></foreignObject>')],
    ['an SVG declared but really HTML', formOfRaw('a.svg', 'image/svg+xml', '<html><body>hi</body></html>')],
  ])('refuses %s, storing nothing', async (_label, form) => {
    const access = testAccess();
    const store = memoryAssetStore();

    const response = await upload(access, form, { assetStore: store });

    expect(response.status).toBe(400);
    expect((await answer(response)).code).toBe('ASSET_CONTENT_MISMATCH');
    expect(store.kept.size).toBe(0);
    expect(await access.storage.cmsAsset.count({})).toBe(0);
  });

  it('accepts a plain SVG', async () => {
    const response = await upload(testAccess(), svg('<rect width="1" height="1"/>'), { assetStore: memoryAssetStore() });

    expect(response.status).toBe(201);
  });

  it('refuses a declared length far over the limit before reading the body', async () => {
    const store = memoryAssetStore(1024);
    let read = false;
    const request = new Request('https://example.test/api/cms/assets', { method: 'POST', body: formOf('a.png', 'image/png', 16), headers: { 'content-length': String(50 * 1024 * 1024) } });
    request.formData = async () => { read = true; return new FormData(); };

    const response = await uploadAsset(testHost(testAccess(), { assetStore: store }))(request);

    expect(response.status).toBe(413);
    expect(read).toBe(false);
  });

  it('refuses a description that is not short text', async () => {
    const response = await upload(testAccess(), formOf('a.png', 'image/png', 16, 'x'.repeat(501)), { assetStore: memoryAssetStore() });

    expect(response.status).toBe(400);
  });
});

describe('uploadAsset', () => {
  it('stores the file under the site and a random id, saves its row for the site and the editor, and answers 201 without the address', async () => {
    const access = testAccess('site-a');
    const store = memoryAssetStore();

    const response = await upload(access, formOf('hero.png', 'image/png', 16, 'A hero'), { assetStore: store });
    const body = await answer(response);

    expect(response.status).toBe(201);
    expect(body).toEqual({ id: expect.any(String), filename: 'hero.png', mimeType: 'image/png', size: 16, altText: 'A hero' });
    const [path] = [...store.kept.keys()];
    expect(path).toMatch(/^cms-assets\/site-a\/[0-9a-f-]{36}-hero\.png$/);
    expect(await access.storage.cmsAsset.findFirst({ where: { id: body.id, organizationId: 'site-a' } })).toMatchObject({
      storageUrl: `https://files.example/${path}`, uploadedBy: 'editor-1', organizationId: 'site-a', isPublic: false,
    });
  });

  it('cleans the uploader\'s file name so it cannot reach the directory part of the path', async () => {
    const access = testAccess('site-a');
    const store = memoryAssetStore();

    await upload(access, formOf('../../etc/passwd.png', 'image/png'), { assetStore: store });

    const [path] = [...store.kept.keys()];
    expect(path.startsWith('cms-assets/site-a/')).toBe(true);
    expect(path.slice('cms-assets/site-a/'.length)).not.toMatch(/[/\\]|\.\./);
  });

  it('answers 400, storing nothing, for no file, a type outside the list, or a file over the store\'s limit', async () => {
    const access = testAccess();
    const store = memoryAssetStore(1024 * 1024);

    const none = await upload(access, new FormData(), { assetStore: store });
    const wrongType = await upload(access, formOf('a.exe', 'application/x-msdownload'), { assetStore: store });
    const tooBig = await upload(access, formOf('big.png', 'image/png', 1024 * 1024 + 1), { assetStore: store });

    expect([none.status, wrongType.status, tooBig.status]).toEqual([400, 400, 400]);
    expect((await answer(tooBig)).error).toContain('Maximum 1MB');
    expect(store.kept.size).toBe(0);
    expect(await access.storage.cmsAsset.count({})).toBe(0);
  });

  it('accepts every listed image and video type, and nothing else', async () => {
    const access = testAccess();
    const store = memoryAssetStore();

    for (const type of ALLOWED_ASSET_TYPES) expect((await upload(access, formOf('f', type), { assetStore: store })).status).toBe(201);
    expect(ALLOWED_IMAGE_TYPES).toEqual(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/gif']);
    expect(ALLOWED_VIDEO_TYPES).toEqual(['video/mp4', 'video/webm', 'video/quicktime']);
    expect(ALLOWED_ASSET_TYPES).toEqual([...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES]);
    expect(ASSET_ACCEPT_ATTRIBUTE).toBe(ALLOWED_ASSET_TYPES.join(','));
  });

  it('answers 501 when the host keeps no files, saving nothing', async () => {
    const access = testAccess();

    const response = await upload(access, formOf('a.png', 'image/png'));

    expect(response.status).toBe(501);
    expect((await answer(response)).code).toBe('ASSET_STORE_MISSING');
    expect(await access.storage.cmsAsset.count({})).toBe(0);
  });

  it('answers 500 CMS_275 with a reference, creating no row, when the store fails', async () => {
    const access = testAccess();
    const store = memoryAssetStore();
    store.failPut = true;
    const log = testLogger();

    const response = await upload(access, formOf('a.png', 'image/png'), { assetStore: store, log });
    const body = await answer(response);

    expect(response.status).toBe(500);
    expect(body.code).toBe('CMS_275');
    expect(body.ref).toMatch(/^CMS_275-/);
    expect(await access.storage.cmsAsset.count({})).toBe(0);
    expect(log.errors).toHaveLength(1);
  });

  it('removes the stored file when the row cannot be saved, and answers 500 CMS_276', async () => {
    const access = testAccess();
    const store = memoryAssetStore();
    access.storage.cmsAsset.create = async () => { throw new Error('db down'); };
    const log = testLogger();

    const response = await upload(access, formOf('a.png', 'image/png'), { assetStore: store, log });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_276');
    expect(store.deleted).toEqual([`https://files.example/${[...store.kept.keys()][0]}`]);
    expect(log.errors).toHaveLength(1);
  });

  it('says so in the log when the cleanup fails too, since the file is then leaked', async () => {
    const access = testAccess();
    const store = memoryAssetStore();
    store.failDelete = true;
    access.storage.cmsAsset.create = async () => { throw new Error('db down'); };
    const log = testLogger();

    const response = await upload(access, formOf('a.png', 'image/png'), { assetStore: store, log });

    expect((await answer(response)).code).toBe('CMS_276');
    expect(log.errors).toHaveLength(2);
    expect(log.errors[0].message).toContain('leaked');
  });
});

describe('listAssets', () => {
  async function seeded() {
    const access = testAccess('site-a');
    const mine = (name: string, day: number) => access.storage.cmsAsset.create({ data: { filename: name, mimeType: 'image/png', size: 1, storageUrl: `u-${name}`, altText: null, organizationId: 'site-a', createdAt: new Date(Date.UTC(2026, 0, day)) } });
    await mine('old', 1); await mine('mid', 2); await mine('new', 3);
    await access.storage.cmsAsset.create({ data: { filename: 'theirs', mimeType: 'image/png', size: 1, storageUrl: 'u', organizationId: 'site-b' } });
    return access;
  }

  it('lists this site\'s assets newest first, without their addresses, with the total', async () => {
    const access = await seeded();

    const body = await answer(await list(access));

    expect(body.total).toBe(3);
    expect(body.items.map((item: { filename: string }) => item.filename)).toEqual(['new', 'mid', 'old']);
    expect(Object.keys(body.items[0]).sort()).toEqual(['altText', 'createdAt', 'filename', 'id', 'mimeType', 'size']);
  });

  it('pages through the list, and keeps a nonsense or out-of-range page request within bounds', async () => {
    const access = await seeded();

    const first = await answer(await list(access, '?limit=2'));
    const rest = await answer(await list(access, '?limit=2&offset=2'));
    const nonsense = await answer(await list(access, '?limit=abc&offset=-5'));
    const huge = await answer(await list(access, '?limit=100000'));

    expect([first.items.length, rest.items.length, nonsense.items.length, huge.items.length]).toEqual([2, 1, 3, 3]);
    expect(rest.items[0].filename).toBe('old');
  });

  it('answers 500 CMS_372 with a reference when storage fails', async () => {
    const access = testAccess();
    access.storage.cmsAsset.findMany = async () => { throw new Error('down'); };

    const response = await list(access);

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_372');
  });
});
