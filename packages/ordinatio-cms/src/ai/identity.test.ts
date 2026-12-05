import { describe, it, expect } from 'vitest';
import { buildIdentity } from './identity';

describe('buildIdentity', () => {
  it('builds complete identity object', () => {
    const identity = buildIdentity({
      name: 'Example Studio',
      description: 'A small design studio',
      url: 'https://site.example.com',
      industry: 'fashion',
      contact: { email: 'info@site.example.com' },
    });

    expect(identity.name).toBe('Example Studio');
    expect(identity.url).toBe('https://site.example.com');
    expect(identity.type).toBe('business');
    expect(identity.industry).toBe('fashion');
    expect(identity.contact?.email).toBe('info@site.example.com');
    expect(identity.capabilities).toContain('structured-knowledge');
    expect(identity.capabilities).toContain('knowledge-pack');
    expect(identity.lastUpdated).toBeTruthy();
  });

  it('defaults type to business', () => {
    const identity = buildIdentity({
      name: 'Test',
      description: 'Test site',
      url: 'https://test.com',
    });
    expect(identity.type).toBe('business');
  });

  it('includes all 5 capabilities', () => {
    const identity = buildIdentity({
      name: 'Test',
      description: 'Test',
      url: 'https://test.com',
    });
    expect(identity.capabilities).toHaveLength(5);
  });
});
