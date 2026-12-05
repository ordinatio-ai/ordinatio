import { describe, expect, it } from 'vitest';
import type { CmsStorage } from '../storage/types';
import { testAccess } from './test-host';
import { markReferencedAssetsPublic } from './publish-assets';

const noted: Array<{ level: string; message: string; context?: Record<string, unknown> }> = [];
const note = (level: 'info' | 'warn' | 'error', message: string, context?: Record<string, unknown>) => { noted.push({ level, message, context }); };

const asset = (storage: CmsStorage, id: string, organizationId: string, isPublic = false) =>
  storage.cmsAsset.create({ data: { id, filename: `${id}.png`, mimeType: 'image/png', size: 1, storageUrl: `https://blob.example/${id}`, organizationId, isPublic } });

const page = (storage: CmsStorage, organizationId: string, route: string, slots: Array<Record<string, unknown>>, status = 'VERIFIED') =>
  storage.cmsView.create({
    data: {
      title: 'Page', route, template: 'basic', status, organizationId, publishedAt: new Date(),
      slots: { create: slots.map((slot, sortOrder) => ({ slotName: `s${sortOrder}`, component: 'hero-feature', sortOrder, ...slot })) },
    },
  });

const isPublic = async (storage: CmsStorage, id: string) => (await storage.cmsAsset.findFirst<{ isPublic: boolean }>({ where: { id } }))!.isPublic;

describe('markReferencedAssetsPublic', () => {
  it('marks the images the page shows as public, and no other', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'shown', 'site-a');
    await asset(storage, 'unused', 'site-a');
    await page(storage, 'site-a', '/about', [{ props: { imageAssetId: 'shown' } }]);

    const count = await markReferencedAssetsPublic(storage, 'site-a', '/about', note);

    expect(count).toBe(1);
    expect(await isPublic(storage, 'shown')).toBe(true);
    expect(await isPublic(storage, 'unused')).toBe(false);
  });

  it('never touches another site\'s image or page, even at the same address, and the write names the site itself', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'mine', 'site-a');
    await asset(storage, 'theirs', 'site-b');
    await page(storage, 'site-a', '/about', [{ props: { imageAssetId: 'mine' } }]);
    await page(storage, 'site-b', '/about', [{ props: { imageAssetId: 'theirs' } }]);
    // A page of this site naming another site's image must not publish it.
    await page(storage, 'site-a', '/borrows', [{ props: { imageAssetId: 'theirs' } }]);

    await markReferencedAssetsPublic(storage, 'site-a', '/about', note);
    const borrowed = await markReferencedAssetsPublic(storage, 'site-a', '/borrows', note);

    expect(await isPublic(storage, 'mine')).toBe(true);
    expect(await isPublic(storage, 'theirs')).toBe(false);
    expect(borrowed).toBe(0);
  });

  it('finds an image that exists only in the look of a variation the section follows', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'from-look', 'site-a');
    const preset = await storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType: 'hero-feature', organizationId: 'site-a', name: 'Look', props: {}, sortOrder: 0 } });
    const version = await storage.cmsSectionPresetVersion.create<{ id: string }>({ data: { presetId: preset.id, version: 1, props: { imageAssetId: 'from-look' }, changedBy: 'x' } });
    await storage.cmsSectionPreset.updateMany({ where: { id: preset.id, organizationId: 'site-a' }, data: { currentVersionId: version.id } });
    await page(storage, 'site-a', '/pricing', [{ presetId: preset.id }]);

    expect(await markReferencedAssetsPublic(storage, 'site-a', '/pricing', note)).toBe(1);
    expect(await isPublic(storage, 'from-look')).toBe(true);
  });

  it('finds an image in a section\'s own words, beside the variation\'s look', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'from-words', 'site-a');
    const preset = await storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType: 'hero-feature', organizationId: 'site-a', name: 'Look', props: {}, sortOrder: 0 } });
    const version = await storage.cmsSectionPresetVersion.create<{ id: string }>({ data: { presetId: preset.id, version: 1, props: {}, changedBy: 'x' } });
    await storage.cmsSectionPreset.updateMany({ where: { id: preset.id, organizationId: 'site-a' }, data: { currentVersionId: version.id } });
    await page(storage, 'site-a', '/pricing', [{ presetId: preset.id, content: { bannerAssetId: 'from-words' } }]);

    await markReferencedAssetsPublic(storage, 'site-a', '/pricing', note);

    expect(await isPublic(storage, 'from-words')).toBe(true);
  });

  it('reports 0 when publishing a live page again, and writes nothing for a page with no images', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'live', 'site-a', true);
    await page(storage, 'site-a', '/about', [{ props: { imageAssetId: 'live' } }]);
    await page(storage, 'site-a', '/text', [{ props: { title: 'Words only' } }]);

    expect(await markReferencedAssetsPublic(storage, 'site-a', '/about', note)).toBe(0);
    expect(await markReferencedAssetsPublic(storage, 'site-a', '/text', note)).toBe(0);
  });

  it('reports 0 with a warning that carries a reference when the page is not verified or does not exist', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'img', 'site-a');
    await page(storage, 'site-a', '/draft', [{ props: { imageAssetId: 'img' } }], 'DRAFT');
    noted.length = 0;

    for (const route of ['/draft', '/nope']) expect(await markReferencedAssetsPublic(storage, 'site-a', route, note)).toBe(0);

    expect(noted.map(entry => entry.level)).toEqual(['warn', 'warn']);
    expect(noted[0].context).toMatchObject({ code: 'CMS_VIEW_ASSET_PUBLISH_FAILED', pageRoute: '/draft', organizationId: 'site-a' });
    expect(String(noted[0].context?.ref)).toMatch(/^CMS_VIEW_ASSET_PUBLISH_FAILED-/);
    expect(await isPublic(storage, 'img')).toBe(false);
  });

  it('does not throw when reading the page or writing the flag fails; it reports the failure instead', async () => {
    const { storage } = testAccess('site-a');
    await asset(storage, 'img', 'site-a');
    await page(storage, 'site-a', '/about', [{ props: { imageAssetId: 'img' } }]);
    noted.length = 0;
    const failingWrite = { ...storage, cmsAsset: { ...storage.cmsAsset, updateMany: async () => { throw new Error('write conflict'); } } } as CmsStorage;
    const failingRead = { ...storage, cmsView: { ...storage.cmsView, findUnique: async () => { throw new Error('read down'); } } } as CmsStorage;

    const results = [await markReferencedAssetsPublic(failingWrite, 'site-a', '/about', note), await markReferencedAssetsPublic(failingRead, 'site-a', '/about', note)];

    expect(results).toEqual([0, 0]);
    expect(noted.filter(entry => entry.level === 'error')).toHaveLength(2);
  });
});
