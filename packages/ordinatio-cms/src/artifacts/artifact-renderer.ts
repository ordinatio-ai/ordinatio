// ===========================================
// CMS ARTIFACT RENDERER
// ===========================================
// Resolves {{entityType.entityId.fieldKey}} refs
// in content by fetching values from the entities
// knowledge graph. Falls back gracefully when
// facts are missing or stale.
// ===========================================

import { scanForReferences, type EntityReference } from '../dependencies/dependency-scanner';

/**
 * Resolved entity reference with value and metadata.
 */
export interface ResolvedReference {
  ref: EntityReference;
  value: unknown;
  found: boolean;
  stale: boolean;
  confidence: number;
  source: string;
}

/**
 * Result of rendering an artifact.
 */
export interface RenderResult {
  html: string;
  resolvedRefs: ResolvedReference[];
  unresolvedCount: number;
  staleCount: number;
}

/**
 * Function that fetches entity field values.
 * Injected by the consuming app — no direct dependency on @ordinatio/entities.
 */
export type EntityFieldResolver = (
  entityType: string,
  entityId: string,
  fieldKey: string
) => Promise<{
  value: unknown;
  confidence: number;
  source: string;
  isStale: boolean;
} | null>;

/**
 * Render artifact content by resolving entity references.
 *
 * - `{{product.chair-001.price_range}}` → "$2,500 - $8,000"
 * - Unresolved refs are left as-is (template syntax preserved)
 * - Returns metadata about what was resolved, what's stale
 */
export async function renderArtifact(
  bodyHtml: string,
  resolver: EntityFieldResolver
): Promise<RenderResult> {
  const refs = scanForReferences(bodyHtml);
  const resolvedRefs: ResolvedReference[] = [];
  let html = bodyHtml;
  let unresolvedCount = 0;
  let staleCount = 0;

  for (const ref of refs) {
    if (!ref.fieldKey) {
      // Entity-level reference without field — can't resolve to a value
      resolvedRefs.push({
        ref,
        value: null,
        found: false,
        stale: false,
        confidence: 0,
        source: '',
      });
      unresolvedCount++;
      continue;
    }

    try {
      const result = await resolver(ref.entityType, ref.entityId, ref.fieldKey);

      if (result) {
        resolvedRefs.push({
          ref,
          value: result.value,
          found: true,
          stale: result.isStale,
          confidence: result.confidence,
          source: result.source,
        });

        if (result.isStale) staleCount++;

        // Replace the template reference with the resolved value
        const displayValue = formatValue(result.value);
        html = html.replace(ref.raw, displayValue);
      } else {
        resolvedRefs.push({
          ref,
          value: null,
          found: false,
          stale: false,
          confidence: 0,
          source: '',
        });
        unresolvedCount++;
        // Leave the template syntax in place so the editor can see it
      }
    } catch (_e) {
      resolvedRefs.push({
        ref,
        value: null,
        found: false,
        stale: false,
        confidence: 0,
        source: '',
      });
      unresolvedCount++;
    }
  }

  return { html, resolvedRefs, unresolvedCount, staleCount };
}

/**
 * Format a value for display in rendered content.
 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value instanceof Date) return value.toLocaleDateString('en-US');
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
}
