import { describe, it, expect } from 'vitest';
import { scanForReferences, hasReferences, countReferences } from './dependency-scanner';

describe('scanForReferences', () => {
  it('finds full entity.id.field references', () => {
    const refs = scanForReferences('Price: {{product.chair-001.price_range}}');
    expect(refs).toHaveLength(1);
    expect(refs[0]).toEqual({
      entityType: 'product',
      entityId: 'chair-001',
      fieldKey: 'price_range',
      raw: '{{product.chair-001.price_range}}',
    });
  });

  it('finds entity.id references without field', () => {
    const refs = scanForReferences('See {{product.chair-001}} for details.');
    expect(refs).toHaveLength(1);
    expect(refs[0].entityType).toBe('product');
    expect(refs[0].entityId).toBe('chair-001');
    expect(refs[0].fieldKey).toBeNull();
  });

  it('finds multiple references', () => {
    const content = `
      Price: {{product.chair-001.price_range}}
      Time: {{product.chair-001.production_days}}
      Service: {{service.fitting-001.duration}}
    `;
    const refs = scanForReferences(content);
    expect(refs).toHaveLength(3);
  });

  it('deduplicates references', () => {
    const content = `
      {{product.chair-001.price_range}} and again {{product.chair-001.price_range}}
    `;
    const refs = scanForReferences(content);
    expect(refs).toHaveLength(1);
  });

  it('handles references in HTML', () => {
    const html = '<p>Our chairs start at {{product.chair-001.price_range}}</p>';
    const refs = scanForReferences(html);
    expect(refs).toHaveLength(1);
  });

  it('handles underscores and hyphens in IDs', () => {
    const refs = scanForReferences('{{team_member.max-schmidt.role}}');
    expect(refs).toHaveLength(1);
    expect(refs[0].entityType).toBe('team_member');
    expect(refs[0].entityId).toBe('max-schmidt');
    expect(refs[0].fieldKey).toBe('role');
  });

  it('returns empty array for content without references', () => {
    expect(scanForReferences('No references here.')).toHaveLength(0);
    expect(scanForReferences('')).toHaveLength(0);
  });

  it('ignores malformed references', () => {
    expect(scanForReferences('{{}}').length).toBe(0);
    expect(scanForReferences('{{ product }}').length).toBe(0);
    expect(scanForReferences('{{product}}').length).toBe(0); // needs at least type.id
  });
});

describe('hasReferences', () => {
  it('returns true when references exist', () => {
    expect(hasReferences('{{product.chair.price}}')).toBe(true);
  });

  it('returns false when no references', () => {
    expect(hasReferences('No refs here')).toBe(false);
    expect(hasReferences('')).toBe(false);
  });
});

describe('countReferences', () => {
  it('counts unique references', () => {
    const content = '{{product.a.x}} {{product.a.y}} {{service.b.z}}';
    expect(countReferences(content)).toBe(3);
  });

  it('returns 0 for no references', () => {
    expect(countReferences('Nothing')).toBe(0);
  });
});
