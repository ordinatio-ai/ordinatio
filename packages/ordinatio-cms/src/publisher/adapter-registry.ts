// ===========================================
// CMS PUBLISHER — Adapter Registry
// ===========================================
// In-memory registry for PublisherAdapter implementations. Follows the same
// Map-based, register-throws-on-duplicate pattern as
// templates/registry.ts's registerTemplate/getTemplate and
// templates/sections/types.ts's registerSection/getSection — with ONE
// deliberate deviation: getAdapter() THROWS on a lookup miss (CMS_310)
// instead of returning null. Task #83's own acceptance criteria requires
// this — an adapter lookup miss is a real, actionable misconfiguration
// (the caller asked for a destination that was never registered), unlike
// getTemplate/getSection's callers, which already have documented fallback
// behavior for a miss (default template, observable warning).
// ===========================================
// DEPENDS ON: ./adapter-contract (PublisherAdapter), ../errors (cmsError),
// @ordinatio/errors (ModuleError)
// USED BY: ../index (barrel re-export). No runtime caller yet — Task #84's
// publish-engine.ts is the first consumer.
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import type { PublisherAdapter } from './adapter-contract';

// Read-only-after-import-time registry: populated once when adapter modules
// import and call registerAdapter(), identical on every serverless
// instance, never written per-request. Same rationale as
// templates/registry.ts's `templates` Map. If a future task adds runtime/
// tenant-scoped adapter registration (see this task's own EDGE1/EDGE4 design
// notes), this exemption must be re-examined — it holds ONLY because
// registration is import-time-only and code-defined today.
// (audit-ok: not the rate-limiter incident class)
const adapters = new Map<string, PublisherAdapter>();

/**
 * Register a publisher adapter. Throws ModuleError (CMS_311) if `id` is
 * empty, or (CMS_309) if an adapter with the same `id` is already
 * registered — never silently overwrites. Mirrors registerTemplate's
 * empty-collection guard (templates/registry.ts, CMS_307).
 */
export function registerAdapter(adapter: PublisherAdapter): void {
  if (!adapter.id) {
    throw new ModuleError(cmsError('CMS_311', { adapterId: adapter.id, displayName: adapter.displayName }));
  }
  if (adapters.has(adapter.id)) {
    throw new ModuleError(cmsError('CMS_309', { adapterId: adapter.id }));
  }
  adapters.set(adapter.id, adapter);
}

/**
 * Get a registered adapter by id. Throws ModuleError (CMS_310) if no
 * adapter with that id is registered — deliberately does NOT return null
 * (see file header for why this differs from getTemplate/getSection).
 */
export function getAdapter(id: string): PublisherAdapter {
  const adapter = adapters.get(id);
  if (!adapter) {
    throw new ModuleError(cmsError('CMS_310', { adapterId: id }));
  }
  return adapter;
}

/**
 * List all registered adapters.
 */
export function listAdapters(): PublisherAdapter[] {
  return [...adapters.values()];
}

/**
 * Get the count of registered adapters.
 */
export function getAdapterCount(): number {
  return adapters.size;
}

/**
 * Clear all registered adapters (for testing).
 */
export function clearAdapterRegistry(): void {
  adapters.clear();
}
