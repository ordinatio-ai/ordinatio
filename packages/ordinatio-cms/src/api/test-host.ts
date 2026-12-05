// A host for tests: real file storage held in memory, one signed-in editor.

import { createFileStorage } from '../storage/file/storage';
import { memoryFileStore } from '../storage/file/store';
import type { CmsAccess, CmsHost, CmsLogger } from './host';

interface Logged { message: string; context?: Record<string, unknown>; error?: Error }
interface Noted { level: 'info' | 'warn'; message: string; context?: Record<string, unknown> }

export function testLogger(): CmsLogger & { errors: Logged[]; notes: Noted[] } {
  const errors: Logged[] = [];
  const notes: Noted[] = [];
  return {
    errors,
    notes,
    info(message, context) {
      notes.push({ level: 'info', message, context });
    },
    warn(message, context) {
      notes.push({ level: 'warn', message, context });
    },
    error(message, context, error) {
      errors.push({ message, context, error });
    },
  };
}

export function testAccess(organizationId = 'site-a', storage = createFileStorage(memoryFileStore())): CmsAccess {
  return { userId: 'editor-1', organizationId, storage };
}

export function testHost(access: CmsAccess = testAccess(), extra: Partial<CmsHost> = {}): CmsHost {
  return { authorize: async () => access, ...extra };
}

export function get(path = '/api/cms/anything'): Request {
  return new Request(`https://example.test${path}`);
}

// no-test-ok — test support, exercised by every test in this folder.
