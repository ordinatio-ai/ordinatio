// The single place the engine turns an untyped database handle into a
// CmsStorage. Engine functions accept `unknown` because hosts pass their own
// client type; routing every one of them through this function means the
// compiler checks each file's needs against the one storage contract.

import type { CmsStorage } from './types';

/**
 * Treat `db` as CMS storage. This does not inspect the value: a host
 * validates its client once at start-up with createPostgresStorage(), and
 * tests pass partial stand-ins that implement only what one function calls.
 */
export function asCmsStorage(db: unknown): CmsStorage {
  return db as CmsStorage;
}

// no-test-ok — a typed identity function; its guarantee is compile-time.
