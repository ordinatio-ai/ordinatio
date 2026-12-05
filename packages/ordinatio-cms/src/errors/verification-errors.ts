// ===========================================
// CMS VERIFICATION ERRORS (CMS_200-CMS_225)
// ===========================================

import type { CmsErrorDef } from './types';

export const VERIFICATION_ERRORS: Record<string, CmsErrorDef> = {
  CMS_200: {
    code: 'CMS_200',
    file: 'verification/state-machine.ts',
    function: 'transition',
    severity: 'medium',
    recoverable: false,
    description: 'Invalid verification state transition.',
    diagnosis: [
      { step: 'Check states', check: 'Verify the from/to states are valid' },
      { step: 'Check transitions', check: 'Not all state combinations are allowed' },
    ],
  },
  CMS_201: {
    code: 'CMS_201',
    file: 'verification/state-machine.ts',
    function: 'transition',
    severity: 'low',
    recoverable: false,
    description: 'Unknown verification state.',
    diagnosis: [
      { step: 'Check state', check: 'Valid states: DRAFT, PROPOSED, VERIFIED, STALE, DEPRECATED' },
    ],
  },
  CMS_206: {
    code: 'CMS_206',
    file: 'verification/verification-mutations.ts',
    function: 'proposeVerification',
    severity: 'high',
    recoverable: true,
    description: 'Failed to propose content for verification.',
    diagnosis: [
      { step: 'Check content', check: 'Verify the content exists' },
      { step: 'Check status', check: 'Content must be in DRAFT status to propose' },
    ],
  },
  CMS_207: {
    code: 'CMS_207',
    file: 'verification/verification-mutations.ts',
    function: 'approveVerification',
    severity: 'high',
    recoverable: true,
    description: 'Failed to approve verification.',
    diagnosis: [
      { step: 'Check content', check: 'Verify the content exists' },
      { step: 'Check status', check: 'Content must be in PROPOSED status to approve' },
    ],
  },
  CMS_208: {
    code: 'CMS_208',
    file: 'verification/verification-mutations.ts',
    function: 'rejectVerification',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to reject verification.',
    diagnosis: [
      { step: 'Check content', check: 'Verify the content exists' },
      { step: 'Check status', check: 'Content must be in PROPOSED status to reject' },
    ],
  },
  CMS_209: {
    code: 'CMS_209',
    file: 'verification/verification-mutations.ts',
    function: 'markStale',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to mark content as stale.',
    diagnosis: [
      { step: 'Check content', check: 'Verify the content exists' },
      { step: 'Check status', check: 'Content must be in VERIFIED status to mark stale' },
    ],
  },
  CMS_210: {
    code: 'CMS_210',
    file: 'verification/verification-mutations.ts',
    function: 'deprecate',
    severity: 'medium',
    recoverable: false,
    description: 'Failed to deprecate content.',
    diagnosis: [
      { step: 'Check content', check: 'Verify the content exists' },
    ],
  },
  CMS_219: {
    code: 'CMS_219',
    file: 'verification/verification-queries.ts',
    function: 'getVerificationHistory',
    severity: 'high',
    recoverable: true,
    description: 'Failed to get verification history.',
    diagnosis: [
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
    ],
  },
  CMS_220: {
    code: 'CMS_220',
    file: 'verification/verification-queries.ts',
    function: 'getPendingReviews',
    severity: 'high',
    recoverable: true,
    description: 'Failed to get pending reviews.',
    diagnosis: [
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
    ],
  },
  CMS_221: {
    code: 'CMS_221',
    file: 'verification/verification-queries.ts',
    function: 'getContentByStatus',
    severity: 'high',
    recoverable: true,
    description: 'Failed to get content by status.',
    diagnosis: [
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
    ],
  },
};
