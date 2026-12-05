// ===========================================
// CMS PUBLISHER — Adapter Registry: runtime tests
// ===========================================
// Real, unmocked tests against the actual Map-backed registry — register,
// lookup, duplicate-id refusal, and the deliberate lookup-miss-throws
// deviation from getTemplate/getSection (see adapter-registry.ts's header).
// ===========================================
// DEPENDS ON: ./adapter-registry, ./adapter-contract
// USED BY: (nothing — leaf test file)
// ===========================================

import { describe, it, expect, beforeEach } from 'vitest';
import { ModuleError } from '@ordinatio/errors';
import { registerAdapter, getAdapter, listAdapters, getAdapterCount, clearAdapterRegistry } from './adapter-registry';
import type { PublisherAdapter, AdapterCapabilities } from './adapter-contract';

function fakeCapabilities(overrides: Partial<AdapterCapabilities> = {}): AdapterCapabilities {
  return {
    supportsStaticUpload: false,
    supportsDelete: false,
    supportsPreview: false,
    supportsCustomDomain: false,
    supportsIncrementalUpload: false,
    supportsScheduledPublish: false,
    supportsRollback: false,
    ...overrides,
  };
}

function fakeAdapter(id: string): PublisherAdapter {
  return {
    id,
    displayName: `Fake Adapter (${id})`,
    capabilities: () => fakeCapabilities(),
    validate: async () => ({ ok: true }),
    preview: async () => ({ ok: true, previewUrl: 'https://example.com/preview' }),
    publish: async () => ({ ok: true, publishedAt: '2026-08-06T00:00:00.000Z' }),
    delete: async () => ({ ok: true, publishedAt: '2026-08-06T00:00:00.000Z' }),
  };
}

// Every test starts from a clean registry — the Map is module-scoped state
// shared across tests in this file (same pattern templates.test.ts uses
// with clearTemplateRegistry).
beforeEach(() => {
  clearAdapterRegistry();
});

describe('registerAdapter + getAdapter — round trip (AC3)', () => {
  it('getAdapter returns the exact same object reference that was registered', () => {
    // Guards against: the registry cloning/serializing the adapter (which
    // would break function-valued members like capabilities()/publish()).
    const adapter = fakeAdapter('test-adapter-1');
    registerAdapter(adapter);
    expect(getAdapter('test-adapter-1')).toBe(adapter);
  });

  it('two different ids both register and are independently retrievable', () => {
    const a = fakeAdapter('adapter-a');
    const b = fakeAdapter('adapter-b');
    registerAdapter(a);
    registerAdapter(b);
    expect(getAdapter('adapter-a')).toBe(a);
    expect(getAdapter('adapter-b')).toBe(b);
    expect(getAdapterCount()).toBe(2);
  });
});

describe('registerAdapter — duplicate id refused with CMS_309 (AC3)', () => {
  it('throws ModuleError with code CMS_309 on a duplicate id, does NOT overwrite', () => {
    const first = fakeAdapter('dup-id');
    const second = fakeAdapter('dup-id');
    registerAdapter(first);
    expect(() => registerAdapter(second)).toThrow(ModuleError);
    let caught: unknown;
    try {
      registerAdapter(second);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_309');
    // The FIRST registration must still be the one retrievable — no silent
    // overwrite by the rejected second call.
    expect(getAdapter('dup-id')).toBe(first);
  });

  it('CMS_309 carries a real registry description, not the Unknown-code fallback', () => {
    registerAdapter(fakeAdapter('dup-id-2'));
    let caught: unknown;
    try {
      registerAdapter(fakeAdapter('dup-id-2'));
    } catch (e) {
      caught = e;
    }
    expect((caught as ModuleError).description).toBe(
      'Two publisher adapters share the same id — the second registration is refused'
    );
  });
});

describe('registerAdapter — empty id refused with CMS_311 (WorldClass finding, mirrors registerTemplate CMS_307)', () => {
  it('throws ModuleError with code CMS_311 for an empty-string id, never registers it', () => {
    const adapter = fakeAdapter('');
    expect(() => registerAdapter(adapter)).toThrow(ModuleError);
    let caught: unknown;
    try {
      registerAdapter(adapter);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_311');
    // Confirm it was never actually stored — getAdapter('') must still miss.
    expect(() => getAdapter('')).toThrow(ModuleError);
  });
});

describe('getAdapter — lookup-miss throws CMS_310, never returns null (AC4)', () => {
  it('throws ModuleError with code CMS_310 for an unregistered id', () => {
    let caught: unknown;
    try {
      getAdapter('does-not-exist');
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModuleError);
    expect((caught as ModuleError).code).toBe('CMS_310');
  });

  it('the miss is never a bare null/undefined return — it always throws', () => {
    // Explicit against the getTemplate/getSection precedent this task
    // deliberately deviates from — a caller relying on `getAdapter(id) ??
    // fallback` would silently mask a real misconfiguration if this ever
    // regressed to returning null.
    expect(() => getAdapter('also-does-not-exist')).toThrow();
  });

  it('registering the missing id afterward makes a subsequent lookup succeed', () => {
    expect(() => getAdapter('will-exist')).toThrow(ModuleError);
    const adapter = fakeAdapter('will-exist');
    registerAdapter(adapter);
    expect(getAdapter('will-exist')).toBe(adapter);
  });
});

describe('listAdapters / getAdapterCount / clearAdapterRegistry', () => {
  it('listAdapters returns every registered adapter', () => {
    const a = fakeAdapter('list-a');
    const b = fakeAdapter('list-b');
    registerAdapter(a);
    registerAdapter(b);
    const list = listAdapters();
    expect(list).toHaveLength(2);
    expect(list).toContain(a);
    expect(list).toContain(b);
  });

  it('getAdapterCount reflects the current registry size, including zero', () => {
    expect(getAdapterCount()).toBe(0);
    registerAdapter(fakeAdapter('count-a'));
    expect(getAdapterCount()).toBe(1);
  });

  it('clearAdapterRegistry empties the registry — a prior entry is no longer retrievable', () => {
    registerAdapter(fakeAdapter('to-be-cleared'));
    expect(getAdapterCount()).toBe(1);
    clearAdapterRegistry();
    expect(getAdapterCount()).toBe(0);
    expect(() => getAdapter('to-be-cleared')).toThrow(ModuleError);
  });
});
