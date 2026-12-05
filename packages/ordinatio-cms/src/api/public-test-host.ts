// A public host for tests: real file storage held in memory, one site.

import { createFileStorage } from '../storage/file/storage';
import { memoryFileStore } from '../storage/file/store';
import type { CmsPublicHost, CmsPublicSite } from './public-host';

export function publicSite(extra: Partial<CmsPublicSite> = {}): CmsPublicSite {
  return { storage: createFileStorage(memoryFileStore()), organizationId: 'site-a', name: 'Fileside Studio', settings: {}, ...extra };
}

export function publicHost(site: CmsPublicSite | null = publicSite(), extra: Partial<CmsPublicHost> = {}): CmsPublicHost {
  return { resolveSite: async () => site, ...extra };
}

// no-test-ok — test support, exercised by every public test in this folder.
