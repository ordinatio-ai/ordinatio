// Publishing a page makes the images it shows reachable by anyone.

import { cmsError } from '../errors';
import { extractAssetIdsFromPageData } from '../assets/blob-url-map';
import { buildPageData } from '../ssg/builder';
import type { CmsStorage } from '../storage/types';
import type { HandlerContext } from './guarded';

// Only ever sets the flag, never clears it. An archived or drafted page
// leaves its images reachable by their own address anyway, so clearing would
// make the flag lie, and another published page may use the same image.

/**
 * Marks every image the page's current content shows as public, for this
 * site only; the write names the site itself rather than trusting the page
 * lookup. Returns how many images were newly marked: images already public
 * are excluded, so publishing a live page again reports 0.
 *
 * Never throws. The page is already published when this runs, and an image
 * left unmarked is fixed by publishing again, while a thrown error would
 * turn a saved publish into a failed answer. Every failure is reported.
 */
export async function markReferencedAssetsPublic(
  storage: CmsStorage,
  organizationId: string,
  route: string,
  note: HandlerContext['note'],
): Promise<number> {
  try {
    // Reuses the page builder so images that only exist inside a followed
    // variation's look are found, not just those stored on the section rows.
    const page = await buildPageData(storage, route, organizationId);
    if (!page) {
      const missing = cmsError('CMS_VIEW_ASSET_PUBLISH_FAILED', { pageRoute: route, organizationId });
      note('warn', 'Publish found no page to read images from: it vanished mid-request or is not yet verified', { code: missing.code, ref: missing.ref, pageRoute: route, organizationId });
      return 0;
    }
    const ids = extractAssetIdsFromPageData(page);
    if (ids.length === 0) return 0;
    const written = await storage.cmsAsset.updateMany({ where: { id: { in: ids }, organizationId, isPublic: false }, data: { isPublic: true } });
    return written.count;
  } catch (error) {
    const failure = cmsError('CMS_VIEW_ASSET_PUBLISH_FAILED', { pageRoute: route, organizationId, error: error instanceof Error ? error.message : String(error) });
    note('error', 'Marking the published page\'s images public failed; they stay private until the page is published again', { code: failure.code, ref: failure.ref, pageRoute: route, organizationId }, error instanceof Error ? error : undefined);
    return 0;
  }
}
