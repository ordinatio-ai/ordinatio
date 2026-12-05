// ===========================================
// buildAssetUrlMap + extractAssetIdsFromPageData — TESTS
// ===========================================
// Every test names the specific wrong implementation it catches (Rule 18).
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { buildAssetUrlMap, extractAssetIdsFromPageData } from './blob-url-map';

describe('buildAssetUrlMap', () => {
  it('empty assetIds input returns an empty Map without querying the DB — a page with no asset references must not spend a query', async () => {
    const findMany = vi.fn();
    const map = await buildAssetUrlMap({ cmsAsset: { findMany } }, 'org-1', []);
    expect(map.size).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('resolves found ids to their storageUrl', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { id: 'asset-1', storageUrl: 'https://blob.example/one.png' },
      { id: 'asset-2', storageUrl: 'https://blob.example/two.png' },
    ]);
    const map = await buildAssetUrlMap({ cmsAsset: { findMany } }, 'org-1', ['asset-1', 'asset-2']);
    expect(map.get('asset-1')).toBe('https://blob.example/one.png');
    expect(map.get('asset-2')).toBe('https://blob.example/two.png');
  });

  it('an id with no matching row is simply absent from the Map — never throws', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'asset-1', storageUrl: 'https://blob.example/one.png' }]);
    const map = await buildAssetUrlMap({ cmsAsset: { findMany } }, 'org-1', ['asset-1', 'asset-missing']);
    expect(map.has('asset-1')).toBe(true);
    expect(map.has('asset-missing')).toBe(false);
    expect(map.size).toBe(1);
  });

  it('SECURITY: the query is scoped by BOTH organizationId and isPublic:true — an asset belonging to a different org, or not isPublic, must never resolve through this path (worse than the pre-existing CMS-17 fallback gap otherwise)', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await buildAssetUrlMap({ cmsAsset: { findMany } }, 'org-1', ['asset-1']);
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { in: ['asset-1'] }, organizationId: 'org-1', isPublic: true },
      select: { id: true, storageUrl: true },
    });
  });

  it('SECURITY: a DIFFERENT organizationId produces a DIFFERENT query — proves the org scope is a real parameter, not a hardcoded/ignored value', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await buildAssetUrlMap({ cmsAsset: { findMany } }, 'org-2', ['asset-1']);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ organizationId: 'org-2' }) }),
    );
  });

  it('issues exactly ONE query for N ids — never N+1', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await buildAssetUrlMap({ cmsAsset: { findMany } }, 'org-1', ['a', 'b', 'c', 'd', 'e']);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'b', 'c', 'd', 'e'] }, organizationId: 'org-1', isPublic: true },
      select: { id: true, storageUrl: true },
    });
  });
});

describe('extractAssetIdsFromPageData', () => {
  it('PIN TEST: the exact field-name set this sweep matches today — a NEW *AssetId field must fail this test loudly, not silently enter asset resolution unreviewed', () => {
    const fieldNames = [
      'avatarAssetId', 'backgroundAssetId', 'baseImageAssetId', 'bgAssetId', 'coverAssetId',
      'image1AssetId', 'image2AssetId', 'imageAssetId', 'logoAssetId', 'overImageAssetId',
      'overlayImageAssetId', 'photoAssetId', 'posterAssetId', 'singleAssetId', 'thumbAssetId',
      'thumbnailAssetId', 'assetId',
    ];
    const pageData = {
      slots: [
        {
          data: Object.fromEntries(fieldNames.map((name, i) => [name, `id-${i}`])),
        },
      ],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids.sort()).toEqual(fieldNames.map((_, i) => `id-${i}`).sort());
  });

  it('walks BOTH slot.data and slot.props', () => {
    const pageData = {
      slots: [
        { data: { imageAssetId: 'from-data' }, props: { logoAssetId: 'from-props' } },
      ],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids.sort()).toEqual(['from-data', 'from-props']);
  });

  it('walks nested objects, not just the top level of data/props', () => {
    const pageData = {
      slots: [
        { data: { nested: { deeply: { imageAssetId: 'deep-id' } } } },
      ],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids).toEqual(['deep-id']);
  });

  it('walks arrays of items (e.g. a gallery/testimonials list), not just plain objects', () => {
    const pageData = {
      slots: [
        { data: { items: [{ photoAssetId: 'item-1' }, { photoAssetId: 'item-2' }] } },
      ],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids.sort()).toEqual(['item-1', 'item-2']);
  });

  it('dedupes the same asset id referenced by multiple slots/fields', () => {
    const pageData = {
      slots: [
        { data: { imageAssetId: 'shared-id' } },
        { data: { logoAssetId: 'shared-id' } },
      ],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids).toEqual(['shared-id']);
  });

  it('ignores non-*AssetId keys entirely, even if their value looks like an id', () => {
    const pageData = {
      slots: [{ data: { imageUrl: 'https://example.com/not-an-asset-id.png', someOtherField: 'abc123' } }],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids).toEqual([]);
  });

  it('ignores a *AssetId field whose value is null, undefined, or empty string — the "no asset linked" case', () => {
    const pageData = {
      slots: [{ data: { imageAssetId: null, logoAssetId: undefined, bgAssetId: '' } }],
    };
    const ids = extractAssetIdsFromPageData(pageData);
    expect(ids).toEqual([]);
  });

  it('returns an empty array for a page with no slots', () => {
    expect(extractAssetIdsFromPageData({ slots: [] })).toEqual([]);
    expect(extractAssetIdsFromPageData({})).toEqual([]);
    expect(extractAssetIdsFromPageData(null)).toEqual([]);
  });

  it('a slot with neither data nor props contributes no ids without throwing', () => {
    const pageData = { slots: [{}] };
    expect(extractAssetIdsFromPageData(pageData)).toEqual([]);
  });
});
