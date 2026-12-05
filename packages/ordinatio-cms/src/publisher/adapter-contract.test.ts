// ===========================================
// CMS PUBLISHER — Adapter Contract: runtime tests
// ===========================================
// Real runtime tests for createCredentials() — the AdapterCredentials
// opaque-accessor factory. The security property this exists to prove
// (secrets never accidentally serialize) is a RUNTIME behavior, not a
// compile-time one, so it belongs here, not in adapter-contract.test-d.ts.
// ===========================================
// DEPENDS ON: ./adapter-contract
// USED BY: (nothing — leaf test file)
// ===========================================

import { describe, it, expect } from 'vitest';
import { createCredentials } from './adapter-contract';

describe('createCredentials — JSON.stringify never exposes secret values', () => {
  it('serializes to an empty object, not the secrets passed in', () => {
    // Guards against: AdapterCredentials being implemented as a plain
    // Record<string,string> instead of the opaque-accessor closure —
    // JSON.stringify({apiKey: 'sk-real-secret-value'}) would include the
    // literal secret string; this must not.
    const creds = createCredentials({ apiKey: 'sk-real-secret-value', token: 'tok-also-secret' });
    const serialized = JSON.stringify(creds);
    expect(serialized).toBe('{}');
    expect(serialized).not.toContain('sk-real-secret-value');
    expect(serialized).not.toContain('tok-also-secret');
  });

  it('no own enumerable property VALUE is the raw secret (the property key IS "get" — the method itself — which is expected and harmless)', () => {
    // Object.keys correctly returns ['get'] here — an object-literal method is
    // itself a real own enumerable property, same as any object literal
    // method. The security property this factory provides is that no KEY's
    // VALUE is ever a raw secret string, and that JSON.stringify (which
    // skips function-valued properties per its own spec) never touches
    // them — proven in the sibling test above, and re-confirmed on the
    // value side here.
    const creds = createCredentials({ apiKey: 'sk-real-secret-value' });
    expect(Object.keys(creds)).toEqual(['get']);
    expect(Object.values(creds)).not.toContain('sk-real-secret-value');
    expect(typeof creds.get).toBe('function');
  });
});

describe('createCredentials — get() does not leak Object.prototype members for reserved key names (WorldClass finding)', () => {
  // Guards against: a plain `secrets[key]` lookup (no Object.hasOwn guard),
  // which returns an inherited prototype member for a reserved key name
  // instead of undefined — a real, verified bug (creds.get('constructor')
  // returned [Function: Object] before this fix). Remove the
  // Object.hasOwn(secrets, key) check and every assertion here fails
  // (the values become the real Object.prototype members, not undefined).
  it('returns undefined for "constructor", not the inherited Object constructor function', () => {
    const creds = createCredentials({ apiKey: 'sk-real-secret-value' });
    expect(creds.get('constructor')).toBeUndefined();
  });

  it('returns undefined for "toString", not the inherited Object.prototype.toString', () => {
    const creds = createCredentials({ apiKey: 'sk-real-secret-value' });
    expect(creds.get('toString')).toBeUndefined();
  });

  it('returns undefined for "__proto__", not the inherited prototype object', () => {
    const creds = createCredentials({ apiKey: 'sk-real-secret-value' });
    expect(creds.get('__proto__')).toBeUndefined();
  });

  it('returns undefined for "hasOwnProperty", not the inherited method', () => {
    const creds = createCredentials({});
    expect(creds.get('hasOwnProperty')).toBeUndefined();
  });
});

describe('createCredentials — get() retrieves exactly the values passed in', () => {
  it('returns the value for a key that was set', () => {
    const creds = createCredentials({ apiKey: 'sk-real-secret-value', token: 'tok-also-secret' });
    expect(creds.get('apiKey')).toBe('sk-real-secret-value');
    expect(creds.get('token')).toBe('tok-also-secret');
  });

  it('returns undefined for a key that was never set', () => {
    const creds = createCredentials({ apiKey: 'sk-real-secret-value' });
    expect(creds.get('nonexistentKey')).toBeUndefined();
  });

  it('returns undefined for every key when constructed with an empty secrets object', () => {
    const creds = createCredentials({});
    expect(creds.get('anything')).toBeUndefined();
  });
});
