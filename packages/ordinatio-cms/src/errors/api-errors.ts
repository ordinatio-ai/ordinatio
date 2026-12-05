// Error registry for the editing API's host wiring (CMS_370–CMS_379).

import type { CmsErrorDef } from './types';

export const API_ERRORS: Record<string, CmsErrorDef> = {
  CMS_370: {
    code: 'CMS_370',
    file: 'api/index.ts',
    function: 'createCmsApi',
    severity: 'critical',
    recoverable: false,
    description: 'The CMS editing API was created without an authorize function — the CMS has no login of its own, so it refuses to serve requests nobody is checking',
    diagnosis: [
      { step: 'Pass authorize to createCmsApi', check: 'a function that takes the request and returns { userId, organizationId, storage } for a caller who may edit, or a Response that refuses' },
    ],
  },
  CMS_371: {
    code: 'CMS_371',
    file: 'api/guarded.ts',
    function: 'guarded',
    severity: 'high',
    recoverable: false,
    description: 'The host\'s authorize function returned neither a usable access nor a Response — the request was refused',
    diagnosis: [
      { step: 'Check what authorize returns', check: 'userId and organizationId must be non-empty strings and storage must be a CMS storage; a missing return value on some path is the usual cause' },
      { step: 'Refuse with a Response', check: 'a caller who may not edit gets a Response (for example status 401 or 403), never null or undefined' },
    ],
  },
};
