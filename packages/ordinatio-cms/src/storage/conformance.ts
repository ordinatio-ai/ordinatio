// The publisher modules take a narrow storage-shaped parameter instead of an
// untyped handle, so they never pass through asCmsStorage(). These two
// functions exist only to be compiled: if either parameter type ever asks
// for something CmsStorage does not offer, this file stops type-checking.

import type { PublisherEnginePrismaLike } from '../publisher/publish-engine';
import type { PublisherQueryPrismaLike } from '../publisher/publish-site-index';
import type { CmsStorage } from './types';

export const publisherEngineAcceptsStorage = (storage: CmsStorage): PublisherEnginePrismaLike => storage;
export const publisherQueriesAcceptStorage = (storage: CmsStorage): PublisherQueryPrismaLike => storage;

// no-test-ok — compile-time assertions only; there is no behaviour to run.
