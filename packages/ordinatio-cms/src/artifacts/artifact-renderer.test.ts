import { describe, it, expect, vi } from 'vitest';
import { renderArtifact, type EntityFieldResolver } from './artifact-renderer';

const mockResolver: EntityFieldResolver = vi.fn(async (entityType, entityId, fieldKey) => {
  const data: Record<string, Record<string, Record<string, { value: unknown; confidence: number; source: string; isStale: boolean }>>> = {
    product: {
      'chair-001': {
        price_range: { value: '$2,500 - $8,000', confidence: 0.95, source: 'manual', isStale: false },
        production_days: { value: '21-28 days', confidence: 0.90, source: 'manual', isStale: false },
        fabrics_available: { value: 142, confidence: 0.60, source: 'agent', isStale: true },
      },
    },
    service: {
      'fitting-001': {
        duration: { value: '60-90 minutes', confidence: 0.85, source: 'manual', isStale: false },
      },
    },
  };

  return data[entityType]?.[entityId]?.[fieldKey] ?? null;
});

describe('renderArtifact', () => {
  it('resolves entity references in HTML', async () => {
    const html = '<p>Our chairs range from {{product.chair-001.price_range}}</p>';
    const result = await renderArtifact(html, mockResolver);

    expect(result.html).toBe('<p>Our chairs range from $2,500 - $8,000</p>');
    expect(result.resolvedRefs).toHaveLength(1);
    expect(result.resolvedRefs[0].found).toBe(true);
    expect(result.unresolvedCount).toBe(0);
  });

  it('resolves multiple references', async () => {
    const html = 'Price: {{product.chair-001.price_range}}, Time: {{product.chair-001.production_days}}';
    const result = await renderArtifact(html, mockResolver);

    expect(result.html).toContain('$2,500 - $8,000');
    expect(result.html).toContain('21-28 days');
    expect(result.resolvedRefs).toHaveLength(2);
  });

  it('resolves cross-entity references', async () => {
    const html = 'Chair: {{product.chair-001.price_range}}, Fitting: {{service.fitting-001.duration}}';
    const result = await renderArtifact(html, mockResolver);

    expect(result.html).toContain('$2,500 - $8,000');
    expect(result.html).toContain('60-90 minutes');
  });

  it('leaves unresolved references as-is', async () => {
    const html = 'Price: {{product.unknown-999.price}}';
    const result = await renderArtifact(html, mockResolver);

    expect(result.html).toBe('Price: {{product.unknown-999.price}}');
    expect(result.unresolvedCount).toBe(1);
  });

  it('tracks stale references', async () => {
    const html = 'Fabrics: {{product.chair-001.fabrics_available}}';
    const result = await renderArtifact(html, mockResolver);

    expect(result.html).toBe('Fabrics: 142');
    expect(result.staleCount).toBe(1);
    expect(result.resolvedRefs[0].stale).toBe(true);
  });

  it('handles entity-level references without field', async () => {
    const html = 'See {{product.chair-001}} for details.';
    const result = await renderArtifact(html, mockResolver);

    // Can't resolve without field key — left as-is
    expect(result.html).toBe('See {{product.chair-001}} for details.');
    expect(result.unresolvedCount).toBe(1);
  });

  it('handles content with no references', async () => {
    const html = '<p>No references here.</p>';
    const result = await renderArtifact(html, mockResolver);

    expect(result.html).toBe('<p>No references here.</p>');
    expect(result.resolvedRefs).toHaveLength(0);
    expect(result.unresolvedCount).toBe(0);
    expect(result.staleCount).toBe(0);
  });

  it('formats boolean values', async () => {
    const boolResolver: EntityFieldResolver = async () => ({
      value: true,
      confidence: 1,
      source: 'manual',
      isStale: false,
    });
    const html = 'Available: {{product.chair.available}}';
    const result = await renderArtifact(html, boolResolver);
    expect(result.html).toBe('Available: Yes');
  });

  it('formats array values', async () => {
    const arrayResolver: EntityFieldResolver = async () => ({
      value: ['Wool', 'Linen', 'Cotton'],
      confidence: 1,
      source: 'manual',
      isStale: false,
    });
    const html = 'Fabrics: {{product.chair.fabrics}}';
    const result = await renderArtifact(html, arrayResolver);
    expect(result.html).toBe('Fabrics: Wool, Linen, Cotton');
  });

  it('handles resolver errors gracefully', async () => {
    const failingResolver: EntityFieldResolver = async () => {
      throw new Error('DB down');
    };
    const html = 'Price: {{product.chair.price}}';
    const result = await renderArtifact(html, failingResolver);

    expect(result.html).toBe('Price: {{product.chair.price}}');
    expect(result.unresolvedCount).toBe(1);
  });

  it('includes confidence and source in resolved refs', async () => {
    const html = '{{product.chair-001.price_range}}';
    const result = await renderArtifact(html, mockResolver);

    expect(result.resolvedRefs[0].confidence).toBe(0.95);
    expect(result.resolvedRefs[0].source).toBe('manual');
  });
});
