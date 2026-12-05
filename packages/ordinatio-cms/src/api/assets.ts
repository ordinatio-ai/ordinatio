// The site's uploaded images and videos: listing them and adding one.

import { ALLOWED_ASSET_TYPES } from '../assets/asset-types';
import { contentProblem } from '../assets/asset-content-check';
import { sanitizeBlobFilename } from '../assets/blob-storage-helpers';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { guarded, json, refusalRef, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const MEGABYTE = 1024 * 1024;
const MAX_ALT_TEXT = 500;

function whole(raw: string | null, fallback: number): number {
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(value) ? value : fallback;
}

export function listAssets<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_372', message: 'Failed to list assets' } },
    async ({ request, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const query = new URL(request.url).searchParams;
      const limit = Math.min(Math.max(whole(query.get('limit'), 50), 1), 100);
      const offset = Math.max(whole(query.get('offset'), 0), 0);

      // The site is the only boundary: without it every site's uploads would
      // appear in every site's asset picker. The address is left out of the
      // list; a picker only needs it once an asset is chosen.
      const items = await storage.cmsAsset.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        select: { id: true, filename: true, mimeType: true, size: true, altText: true, createdAt: true },
      });
      const total = await storage.cmsAsset.count({ where: { organizationId } });
      return json({ items, total });
    },
  );
}

export function uploadAsset<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      // Each upload stores a real file, so it has a tighter limit than an ordinary create.
      limit: { bucket: 'cms-asset-upload', kind: 'upload' },
      failure: { code: 'CMS_372', message: 'Failed to upload asset' },
    },
    async ({ request, access, note }) => {
      const store = host.assetStore;
      if (!store) {
        return json({ error: 'Uploads are not set up: this site has no place to keep files', code: 'ASSET_STORE_MISSING', ref: refusalRef('ASSET_STORE_MISSING') }, { status: 501 });
      }
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;

      // Refused from the declared length before the body is read, so an
      // oversized upload is never buffered. The allowance covers the form's
      // own framing around the file.
      const declared = Number(request.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > store.maxUploadBytes + MEGABYTE) {
        return json({ error: `File too large. Maximum ${Math.floor(store.maxUploadBytes / MEGABYTE)}MB.` }, { status: 413 });
      }

      const form = await request.formData();
      const file = form.get('file') as File | null;
      const altText = form.get('altText') as string | null;
      if (!file) return json({ error: 'No file provided' }, { status: 400 });
      if (!ALLOWED_ASSET_TYPES.includes(file.type)) {
        return json({ error: `File type not allowed. Accepted: ${ALLOWED_ASSET_TYPES.join(', ')}` }, { status: 400 });
      }
      if (file.size > store.maxUploadBytes) {
        return json({ error: `File too large. Maximum ${Math.floor(store.maxUploadBytes / MEGABYTE)}MB.` }, { status: 400 });
      }

      if (altText !== null && (typeof altText !== 'string' || altText.length > MAX_ALT_TEXT)) {
        return json({ error: `The description must be text of at most ${MAX_ALT_TEXT} characters` }, { status: 400 });
      }
      // The declared type is only what the uploader said; the bytes decide.
      const problem = await contentProblem(file.type, new Uint8Array(await file.slice(0, 16).arrayBuffer()), () => file.text());
      if (problem) return json({ error: problem, code: 'ASSET_CONTENT_MISMATCH', ref: refusalRef('ASSET_CONTENT_MISMATCH') }, { status: 400 });

      // The site and a random id make the path, so two sites' uploads of one
      // file name never collide; the uploader's file name cannot reach the
      // directory part because it is cleaned first.
      let stored: { url: string };
      try {
        stored = await store.put(`cms-assets/${organizationId}/${crypto.randomUUID()}-${sanitizeBlobFilename(file.name)}`, file, { contentType: file.type });
      } catch (error) {
        const failure = cmsError('CMS_275', { organizationId, filename: file.name, error });
        note('error', 'CMS asset upload to the file store failed', { code: 'CMS_275', ref: failure.ref, organizationId, filename: file.name }, error instanceof Error ? error : undefined);
        return json({ error: 'Failed to upload asset', code: 'CMS_275', ref: failure.ref }, { status: 500 });
      }

      let asset: { id: string; filename: string; mimeType: string; size: number; altText: string | null };
      try {
        asset = await storage.cmsAsset.create({
          data: {
            filename: file.name,
            mimeType: file.type,
            size: file.size,
            storageUrl: stored.url,
            altText: altText ?? null,
            uploadedBy: access.userId,
            // Without the site the row lands under the default one and the list never shows it.
            organizationId,
          },
        });
      } catch (error) {
        // The file is already stored. Left there, it would be publicly
        // fetchable with no row to ever find or delete it.
        let cleanupFailed = false;
        try {
          await store.delete(stored.url);
        } catch (cleanupError) {
          cleanupFailed = true;
          note('error', 'CMS asset cleanup ALSO failed after a row write failure — the file is leaked and needs manual removal', { fileUrl: stored.url, organizationId }, cleanupError instanceof Error ? cleanupError : undefined);
        }
        const failure = cmsError('CMS_276', { organizationId, filename: file.name, fileUrl: stored.url, cleanupFailed, error });
        note('error', 'CMS asset row write failed after the file was stored', { code: 'CMS_276', ref: failure.ref, organizationId, filename: file.name, fileUrl: stored.url, cleanupFailed }, error instanceof Error ? error : undefined);
        return json({ error: 'Failed to upload asset', code: 'CMS_276', ref: failure.ref }, { status: 500 });
      }

      note('info', 'CMS asset uploaded', { assetId: asset.id, filename: file.name, size: file.size });
      return json({ id: asset.id, filename: asset.filename, mimeType: asset.mimeType, size: asset.size, altText: asset.altText }, { status: 201 });
    },
  );
}
