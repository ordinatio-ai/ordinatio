// ===========================================
// CMS DEPENDENCY SCANNER
// ===========================================
// Scans artifact content for entity references
// in {{entityType.entityId.fieldKey}} format.
// Pure function — no database access.
// ===========================================

export interface EntityReference {
  entityType: string;
  entityId: string;
  fieldKey: string | null;
  raw: string;
}

/**
 * Scan content (HTML or plain text) for entity references.
 *
 * Supported formats:
 *   {{product.chair-001.price_range}}  — full reference (type.id.field)
 *   {{product.chair-001}}              — entity reference without field
 *
 * Returns deduplicated list of references.
 */
export function scanForReferences(content: string): EntityReference[] {
  if (!content) return [];

  const pattern = /\{\{([a-z][a-z0-9_-]*)\.([a-z0-9][a-z0-9_-]*)(?:\.([a-z][a-z0-9_]*))?\}\}/gi;
  const refs: EntityReference[] = [];
  const seen = new Set<string>();
  let match;

  while ((match = pattern.exec(content)) !== null) {
    const entityType = match[1];
    const entityId = match[2];
    const fieldKey = match[3] ?? null;
    const key = `${entityType}.${entityId}.${fieldKey ?? '*'}`;

    if (!seen.has(key)) {
      seen.add(key);
      refs.push({ entityType, entityId, fieldKey, raw: match[0] });
    }
  }

  return refs;
}

/**
 * Check if content contains any entity references.
 */
export function hasReferences(content: string): boolean {
  if (!content) return false;
  return /\{\{[a-z][a-z0-9_-]*\.[a-z0-9][a-z0-9_-]*/.test(content);
}

/**
 * Count entity references in content.
 */
export function countReferences(content: string): number {
  return scanForReferences(content).length;
}
