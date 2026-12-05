// ===========================================
// CMS SCHEMA ENGINE ERRORS (CMS_100-CMS_111)
// ===========================================

import type { CmsErrorDef } from './types';

export const SCHEMA_ERRORS: Record<string, CmsErrorDef> = {
  CMS_100: {
    code: 'CMS_100',
    file: 'schema/schema-mutations.ts',
    function: 'createSchemaType',
    severity: 'high',
    recoverable: true,
    description: 'Failed to create schema type.',
    diagnosis: [
      { step: 'Check DB connectivity', check: 'Verify DATABASE_URL is reachable' },
      { step: 'Check schema', check: 'Run pnpm db:push to ensure CmsSchemaType table exists' },
    ],
  },
  CMS_101: {
    code: 'CMS_101',
    file: 'schema/schema-mutations.ts',
    function: 'createSchemaType',
    severity: 'medium',
    recoverable: true,
    description: 'Schema type slug already exists.',
    diagnosis: [
      { step: 'Check slug', check: 'Use a unique slug or update the existing schema type' },
    ],
  },
  CMS_102: {
    code: 'CMS_102',
    file: 'schema/schema-mutations.ts',
    function: 'updateSchemaType',
    severity: 'high',
    recoverable: true,
    description: 'Failed to update schema type.',
    diagnosis: [
      { step: 'Check ID', check: 'Verify the schema type ID exists' },
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
    ],
  },
  CMS_103: {
    code: 'CMS_103',
    file: 'schema/schema-mutations.ts',
    function: 'updateSchemaType',
    severity: 'medium',
    recoverable: false,
    description: 'Schema type not found.',
    diagnosis: [
      { step: 'Check ID', check: 'Verify the schema type ID is correct' },
    ],
  },
  CMS_104: {
    code: 'CMS_104',
    file: 'schema/schema-mutations.ts',
    function: 'activateSchemaType',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to activate schema type.',
    diagnosis: [
      { step: 'Check ID', check: 'Verify the schema type ID exists' },
    ],
  },
  CMS_105: {
    code: 'CMS_105',
    file: 'schema/schema-mutations.ts',
    function: 'deactivateSchemaType',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to deactivate schema type.',
    diagnosis: [
      { step: 'Check ID', check: 'Verify the schema type ID exists' },
      { step: 'Check usage', check: 'Schema types with active content cannot be deactivated' },
    ],
  },
  CMS_106: {
    code: 'CMS_106',
    file: 'schema/schema-queries.ts',
    function: 'getSchemaType',
    severity: 'medium',
    recoverable: false,
    description: 'Schema type not found.',
    diagnosis: [
      { step: 'Check slug', check: 'Verify the schema type slug is correct' },
    ],
  },
  CMS_107: {
    code: 'CMS_107',
    file: 'schema/schema-queries.ts',
    function: 'listSchemaTypes',
    severity: 'high',
    recoverable: true,
    description: 'Failed to list schema types.',
    diagnosis: [
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
    ],
  },
  CMS_110: {
    code: 'CMS_110',
    file: 'schema/schema-validation.ts',
    function: 'validateAgainstSchema',
    severity: 'medium',
    recoverable: true,
    description: 'Data failed schema validation.',
    diagnosis: [
      { step: 'Check required fields', check: 'Ensure all required fields have values' },
      { step: 'Check data types', check: 'Ensure field values match their defined types' },
    ],
  },
  CMS_111: {
    code: 'CMS_111',
    file: 'schema/schema-validation.ts',
    function: 'validateAgainstSchema',
    severity: 'low',
    recoverable: true,
    description: 'Data has constraint violations.',
    diagnosis: [
      { step: 'Check constraints', check: 'Review field constraints in the schema definition' },
    ],
  },
};
