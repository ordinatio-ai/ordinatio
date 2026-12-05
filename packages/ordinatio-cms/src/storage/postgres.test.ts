import { describe, expect, it } from 'vitest';
import { CMS_STORAGE_MODELS, CMS_STORAGE_OPERATIONS } from './manifest';
import { createPostgresStorage, findMissingStorageOperations } from './postgres';
import { CMS_STORAGE_ERROR_CODES } from './types';

function completeClient(): Record<string, unknown> {
  const client: Record<string, unknown> = { $transaction: async () => undefined };
  for (const model of CMS_STORAGE_MODELS) {
    client[model] = Object.fromEntries(CMS_STORAGE_OPERATIONS[model].map(operation => [operation, async () => null]));
  }
  return client;
}

describe('createPostgresStorage', () => {
  it('returns the very client it was given, so queries and transactions behave exactly as the host\'s client does', () => {
    const client = completeClient();

    expect(createPostgresStorage(client)).toBe(client);
  });

  it('refuses a client with no CMS tables (CMS_360) and names every missing operation', () => {
    let thrown: unknown;
    try {
      createPostgresStorage({ $transaction: async () => undefined, user: { findMany: async () => [] } });
    } catch (error) {
      thrown = error;
    }

    const error = thrown as { code: string; ref: string; context: { missing: string[] } };
    expect(error.code).toBe('CMS_360');
    expect(error.ref).toMatch(/^CMS_360-\d{8}T\d{6}$/);
    expect(error.context.missing).toContain('cmsView.findFirst');
    expect(error.context.missing).toContain('cmsArtifact.create');
    expect(error.context.missing).not.toContain('$transaction');
  });

  it('reports exactly the one operation a client is missing', () => {
    const client = completeClient();
    delete (client.cmsViewSlot as Record<string, unknown>).createMany;

    expect(findMissingStorageOperations(client)).toEqual(['cmsViewSlot.createMany']);
  });

  it('reports a missing transaction function', () => {
    const client = completeClient();
    delete client.$transaction;

    expect(findMissingStorageOperations(client)).toEqual(['$transaction']);
  });

  it.each([null, undefined, 'postgres://x', 42])('refuses %s rather than throwing a TypeError', value => {
    expect(() => createPostgresStorage(value)).toThrowError(expect.objectContaining({ code: 'CMS_360' }));
  });

  it('a complete client is missing nothing', () => {
    expect(findMissingStorageOperations(completeClient())).toEqual([]);
  });
});

describe('storage error codes', () => {
  it('are the codes the engine\'s retry and not-found handling compare against', () => {
    expect(CMS_STORAGE_ERROR_CODES).toEqual({ uniqueViolation: 'P2002', recordNotFound: 'P2025' });
  });
});
