// A whole site with no database: content lives in a folder of files, and the
// engine's own functions build, render and edit it through file storage.

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import '../../index';
import { createArtifact, updateArtifact } from '../../artifacts/artifact-create-update';
import { publishArtifact } from '../../artifacts/artifact-publish-archive';
import { listArtifacts } from '../../artifacts/artifact-queries';
import { getVersions, rollbackToVersion } from '../../artifacts/artifact-versions';
import { getFeedItems } from '../../feeds/feed-queries';
import { buildPageData, buildSiteIndex } from '../../ssg/builder';
import { renderPage } from '../../templates/renderer';
import { getVariationBlastRadius } from '../../variations/variation-blast-radius';
import { inlineAndDeleteVariation } from '../../variations/variation-delete';
import { createPresetVersion } from '../../variations/variation-versions';
import { findMissingStorageOperations } from '../postgres';
import { createFileStorage } from './storage';
import { folderFileStore } from './store';

const ORG = 'shop';
const directory = mkdtempSync(join(tmpdir(), 'cms-site-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const storage = createFileStorage(folderFileStore(fs, directory));

async function pageHtml(route: string): Promise<string> {
  const page = await buildPageData(storage, route, ORG);
  if (!page) throw new Error(`no page at ${route}`);
  return renderPage(page).html;
}

const footer = (siteName: string) => ({ type: 'static', config: { siteName } });

describe('a site kept in files, with no database', () => {
  it('offers every operation the CMS needs', () => {
    expect(findMissingStorageOperations(storage)).toEqual([]);
  });

  it('starts from an empty folder and renders a page once one is written', async () => {
    expect(await buildPageData(storage, '/', ORG)).toBeNull();
    expect((await buildSiteIndex(storage, ORG)).routes).toEqual([]);

    await storage.cmsView.create({
      data: {
        route: '/',
        title: 'Welcome',
        template: 'default',
        status: 'VERIFIED',
        organizationId: ORG,
        slots: { create: [{ slotName: 'footer', component: 'footer', dataSource: footer('Fileside Studio'), sortOrder: 1 }] },
      },
    });

    const html = await pageHtml('/');
    expect(html).toContain('<title>Welcome');
    expect(html).toContain('Fileside Studio');
    expect((await buildSiteIndex(storage, ORG)).routes.map(entry => entry.route)).toEqual(['/']);
    expect(readdirSync(directory).sort()).toEqual(['cmsView', 'cmsViewSlot']);
  });

  it('shows an edit made through storage on the next render', async () => {
    const slot = await storage.cmsViewSlot.findFirst({ where: { slotName: 'footer', view: { organizationId: ORG } } });
    await storage.cmsViewSlot.update({ where: { id: slot!.id }, data: { dataSource: footer('Renamed Outfitters') } });

    const html = await pageHtml('/');
    expect(html).toContain('Renamed Outfitters');
    expect(html).not.toContain('Fileside Studio');
    expect(readFileSync(join(directory, 'cmsViewSlot', `${slot!.id as string}.json`), 'utf8')).toContain('Renamed Outfitters');
  });

  it('shows an edit made to the file by hand on the next render', async () => {
    const [name] = readdirSync(join(directory, 'cmsViewSlot'));
    const path = join(directory, 'cmsViewSlot', name);
    writeFileSync(path, readFileSync(path, 'utf8').replace('Renamed Outfitters', 'Hand Edited & Sons'));

    expect(await pageHtml('/')).toContain('Hand Edited &amp; Sons');
  });

  it('does not serve a page that is still a draft', async () => {
    await storage.cmsView.create({ data: { route: '/draft', title: 'Draft', template: 'default', organizationId: ORG } });
    expect(await buildPageData(storage, '/draft', ORG)).toBeNull();
    expect(await buildPageData(storage, '/', 'another-shop')).toBeNull();
  });

  it('writes, versions, publishes and lists articles', async () => {
    const article = await createArtifact(storage, ORG, { contentType: 'ARTICLE', title: 'Caring for Wool', slug: 'caring-for-wool', bodyHtml: '<p>Brush it.</p>', tags: ['care'] });
    const id = article.id as string;
    await expect(createArtifact(storage, ORG, { contentType: 'ARTICLE', title: 'Again', slug: 'caring-for-wool' })).rejects.toThrow(/CMS_121/);

    await updateArtifact(storage, ORG, id, { bodyHtml: '<p>Brush it gently.</p>' });
    const versions = await getVersions(storage, ORG, id);
    expect([versions.total, versions.versions.map(version => version.version)]).toEqual([2, [2, 1]]);

    await rollbackToVersion(storage, ORG, id, 1);
    expect((await getVersions(storage, ORG, id)).versions.map(version => [version.version, version.bodyHtml])).toEqual([
      [3, '<p>Brush it.</p>'],
      [2, '<p>Brush it gently.</p>'],
      [1, '<p>Brush it.</p>'],
    ]);

    expect(await getFeedItems(storage)).toEqual([]);
    await publishArtifact(storage, ORG, id, 'owner');
    const feed = await getFeedItems(storage);
    expect(feed.map(item => [item.slug, item.bodyHtml])).toEqual([['caring-for-wool', '<p>Brush it.</p>']]);

    const found = await listArtifacts(storage, { search: 'WOOL', tags: ['care'] });
    expect([found.total, found.items.map(item => item.slug)]).toEqual([1, ['caring-for-wool']]);
    expect((await listArtifacts(storage, { search: 'linen' })).total).toBe(0);
  });

  it('feeds a published article into a page section', async () => {
    const view = await storage.cmsView.findUnique({ where: { route_organizationId: { route: '/', organizationId: ORG } } });
    await storage.cmsViewSlot.create({
      data: { viewId: view!.id, slotName: 'article', component: 'text-blocks', dataSource: { type: 'artifact', config: { slug: 'caring-for-wool' } }, sortOrder: 0 },
    });
    const page = await buildPageData(storage, '/', ORG);
    const slot = page!.slots.find(entry => entry.name === 'article');
    expect(slot?.data).toMatchObject({ title: 'Caring for Wool', slug: 'caring-for-wool' });
  });

  it('live-links a section to a shared look, then inlines it when the look is deleted', async () => {
    const preset = await storage.cmsSectionPreset.create({ data: { sectionType: 'footer', name: 'calm-otter', organizationId: ORG, props: { tone: 'light' } } });
    const presetId = preset.id as string;
    await createPresetVersion(storage, ORG, presetId, { versionProps: { tone: 'dark' }, presetProps: { tone: 'dark' } });

    const slot = await storage.cmsViewSlot.findFirst({ where: { slotName: 'footer', view: { organizationId: ORG } } });
    await storage.cmsViewSlot.update({ where: { id: slot!.id }, data: { presetId } });

    const linked = (await buildPageData(storage, '/', ORG))!.slots.find(entry => entry.name === 'footer');
    expect(linked?.look).toEqual({ tone: 'dark' });
    expect(await getVariationBlastRadius(storage, ORG, presetId)).toMatchObject({ pageCount: 1, slotCount: 1 });

    await expect(createPresetVersion(storage, ORG, presetId, { versionProps: { tone: 'navy' } })).rejects.toThrow(/CMS_262/);
    await createPresetVersion(storage, ORG, presetId, { versionProps: { tone: 'navy' }, acknowledgedBlastRadius: 1 });
    expect((await buildPageData(storage, '/', ORG))!.slots.find(entry => entry.name === 'footer')?.look).toEqual({ tone: 'navy' });

    expect(await inlineAndDeleteVariation(storage, ORG, presetId, 1)).toEqual({ deletedPresetId: presetId, inlinedSlotCount: 1 });
    const after = await storage.cmsViewSlot.findFirst({ where: { id: slot!.id } });
    expect(after).toMatchObject({ presetId: null, props: { tone: 'navy' } });
    expect(await storage.cmsSectionPresetVersion.findMany({ where: { presetId } })).toEqual([]);
    expect(await pageHtml('/')).toContain('Hand Edited &amp; Sons');
  });
});
