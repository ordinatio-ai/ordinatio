// Content waiting on a person: proposed pieces to approve and published
// pieces whose facts have gone out of date. One definition, so a dashboard
// page and the API cannot disagree about what is in the queue or how long
// it really is.

import { asCmsStorage } from '../storage/as-storage';
import type { CmsRow, CmsStorage } from '../storage/types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

/** How many of each queue are returned; the totals count everything. */
export const QUEUE_PAGE_SIZE = 50;

export interface ReviewQueues<Proposed = CmsRow, Stale = CmsRow> {
  proposed: Proposed[];
  /** Each row carries `_count.dependencies`: how many of its facts are out of date. */
  stale: Stale[];
  proposedTotal: number;
  staleTotal: number;
  totalPending: number;
  hasMoreProposed: boolean;
  hasMoreStale: boolean;
}

/** Both queues for one site. Totals are counted, never taken from the length of a capped list. */
export async function readReviewQueues<Proposed = CmsRow, Stale = CmsRow>(
  storage: CmsStorage,
  organizationId: string,
): Promise<ReviewQueues<Proposed, Stale>> {
  const proposedWhere = { status: 'PROPOSED', organizationId };
  const staleWhere = { status: 'STALE', organizationId };

  const [proposed, stale, proposedTotal, staleTotal] = await Promise.all([
    storage.cmsArtifact.findMany<Proposed>({ where: proposedWhere, orderBy: { updatedAt: 'desc' }, take: QUEUE_PAGE_SIZE }),
    storage.cmsArtifact.findMany<Stale>({
      where: staleWhere,
      orderBy: { updatedAt: 'desc' },
      take: QUEUE_PAGE_SIZE,
      include: { _count: { select: { dependencies: { where: { isStale: true } } } } },
    }),
    storage.cmsArtifact.count({ where: proposedWhere }),
    storage.cmsArtifact.count({ where: staleWhere }),
  ]);

  return {
    proposed,
    stale,
    proposedTotal,
    staleTotal,
    totalPending: proposedTotal + staleTotal,
    hasMoreProposed: proposedTotal > proposed.length,
    hasMoreStale: staleTotal > stale.length,
  };
}

export function listReviewQueues<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_252', message: 'Failed to list reviews' } },
    async ({ access }) => json(await readReviewQueues(asCmsStorage(access.storage), access.organizationId)),
  );
}
