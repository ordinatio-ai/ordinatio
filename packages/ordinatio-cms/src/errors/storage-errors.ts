// Error registry for the storage boundary (CMS_360–CMS_369).

import type { CmsErrorDef } from './types';

export const STORAGE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_360: {
    code: 'CMS_360',
    file: 'storage/postgres.ts',
    function: 'createPostgresStorage',
    severity: 'critical',
    recoverable: false,
    description: 'The database client handed to the CMS has no model or operation for something the CMS needs — the CMS models are not in this project\'s Prisma schema, or the client was generated before they were added',
    diagnosis: [
      { step: 'Read context.missing', check: 'it lists each missing table.operation' },
      { step: 'Add the CMS models', check: 'add the CMS schema fragment to the Prisma schema and regenerate the client; run the setup SQL if the tables do not exist yet' },
    ],
  },
  CMS_361: {
    code: 'CMS_361',
    file: 'storage/setup.ts',
    function: 'setupCmsTables',
    severity: 'high',
    recoverable: true,
    description: 'A CMS setup statement was refused by the database — setup stopped at that statement',
    diagnosis: [
      { step: 'Read context.error', check: 'the database\'s own message, usually a permissions problem or a table of the same name with a different shape; "no schema has been selected to create in" means the schema given to setup does not exist' },
      { step: 'If the message mentions an expired or timed-out transaction', check: 'the transaction limit was too short for the statements to finish; raise it (for Prisma, the timeout option of $transaction) and run again' },
      { step: 'Re-run setup', check: 'every statement is safe to repeat, so re-running after fixing the cause is always correct' },
    ],
  },
  CMS_362: {
    code: 'CMS_362',
    file: 'storage/setup.ts',
    function: 'assertSchemaName',
    severity: 'medium',
    recoverable: true,
    description: 'The schema name given to CMS setup is not a plain identifier — it is written into SQL, so anything else is refused',
    diagnosis: [
      { step: 'Check the schema value', check: 'letters, digits and underscores only, not starting with a digit' },
    ],
  },
  CMS_363: {
    code: 'CMS_363',
    file: 'storage/file/failures.ts',
    function: 'unsupported',
    severity: 'high',
    recoverable: false,
    description: 'File storage was asked for something it does not implement — it refuses rather than answer with rows the query did not ask for',
    diagnosis: [
      { step: 'Read context.model and context.what', check: 'they name the table and the filter, option or write that was refused' },
      { step: 'If the name is a typo', check: 'correct the column or option name in the calling code' },
      { step: 'If the query is genuinely needed', check: 'file storage implements what the CMS itself uses; add the missing piece to storage/file, or use Postgres storage' },
    ],
  },
  CMS_364: {
    code: 'CMS_364',
    file: 'storage/file/failures.ts',
    function: 'refusedValue',
    severity: 'medium',
    recoverable: true,
    description: 'A value cannot be stored in the column it was given for — file storage applies the database\'s limits on a value (required, type, length, number range, allowed values) so content can move there later',
    diagnosis: [
      { step: 'Read context.model, context.column and context.reason', check: 'the reason says what the column accepts: a required value, a type, a maximum length, a number range, a real date, a fixed list of values, or an id usable as a file name' },
    ],
  },
  CMS_365: {
    code: 'CMS_365',
    file: 'storage/file/failures.ts',
    function: 'unreadableFile',
    severity: 'high',
    recoverable: true,
    description: 'A content file cannot be read as a row of its table — nothing was changed',
    diagnosis: [
      { step: 'Open the file named in context.path', check: 'context.reason says what is wrong: invalid JSON, an unknown or missing column, a value of the wrong kind, or an id that differs from the file name' },
      { step: 'Fix or remove the file', check: 'the file is refused as a whole until it reads cleanly' },
    ],
  },
  CMS_366: {
    code: 'CMS_366',
    file: 'storage/file/working-set.ts',
    function: 'WorkingSet.flush',
    severity: 'critical',
    recoverable: true,
    description: 'Writing content files failed partway — files already written were put back as they were, except any listed in context.notRestored',
    diagnosis: [
      { step: 'Read context.error', check: 'the underlying failure, usually a full disk or a folder that is not writable' },
      { step: 'Check context.notRestored', check: 'empty means the content is exactly as before the write; each entry names a file (path) that could not be put back, with the reason, and needs checking by hand' },
    ],
  },
  CMS_367: {
    code: 'CMS_367',
    file: 'storage/file/gate.ts',
    function: 'Gate.exclusive',
    severity: 'high',
    recoverable: true,
    description: 'A write or transaction waited too long for another write or transaction on the same file storage to finish',
    diagnosis: [
      { step: 'Look for a write made inside a transaction through the storage itself', check: 'inside $transaction, every call must go through the handle the callback receives; a call on the outer storage waits for the transaction that is waiting for it' },
      { step: 'Otherwise', check: 'a slow transaction held the turn longer than context.waitedMs; shorten it or raise the lockWaitMs option of createFileStorage' },
    ],
  },
  CMS_368: {
    code: 'CMS_368',
    file: 'storage/copy.ts',
    function: 'copyCmsContent',
    severity: 'medium',
    recoverable: true,
    description: 'Content was not copied because the destination already holds CMS content — copying into it could overwrite rows',
    diagnosis: [
      { step: 'Read context.model', check: 'the first destination table found with rows in it' },
      { step: 'Copy into an empty destination', check: 'a new database after setup, or an empty folder' },
    ],
  },
};
