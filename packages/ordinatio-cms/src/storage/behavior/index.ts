// The behaviour the CMS relies on from any storage adapter, as runnable
// cases. Passing them is necessary for an adapter, not a proof of it; the
// README pairs them with a round trip of full content.
//
//   for (const behaviour of CMS_STORAGE_BEHAVIOR) {
//     it(behaviour.name, () => behaviour.run(storage));
//   }
//
// Each case works in a scope of its own and leaves its rows behind, so run
// them against a test database, not a live one.

import { READ_CASES } from './reads';
import { WRITE_CASES } from './writes';
import type { StorageBehaviorCase } from './kit';

export type { StorageBehaviorCase };
export { columnsNeverFilled, seedFullCmsContent } from './sample';

export const CMS_STORAGE_BEHAVIOR: StorageBehaviorCase[] = [...READ_CASES, ...WRITE_CASES];


