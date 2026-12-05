// ===========================================
// CMS PUBLISHER — Adapter Contract
// ===========================================
// PublisherAdapter/AdapterCapabilities describe how an external destination
// (a static host, a future Ordinatio-hosted site, etc.) plugs into the
// publisher engine. Pure contract only: no adapter implementation ships
// here — that is explicitly out of scope (handoff doc §3.4/5). No engine
// or registry logic either (registry is ./adapter-registry.ts; engine is
// Task #84).
// ===========================================
// DEPENDS ON: ./content-item (ContentItem, for preview()), @ordinatio/errors
// (ModuleError, for the failure branch of every discriminated result type)
// USED BY: ./adapter-registry (register/lookup a PublisherAdapter), ../index
// (barrel re-export, types only). No runtime caller yet — Task #84's
// publish-engine.ts is the first consumer.
// ===========================================

import type { ModuleError } from '@ordinatio/errors';
import type { ContentItem } from './content-item';

/**
 * A versioned, stable interface for "publish structured content to an
 * external destination" — docs/ordinatio/SMPL_BLOG_ORDINATIO_HANDOFF.md §3.1.
 *
 * @experimental v1/provisional, same status as ContentItem/PublishContext
 * (Task #82). Additionally: the handoff doc's §3.1 signatures reference six
 * supporting types (AdapterValidationResult, AdapterConfig, AdapterCredentials, PreviewResult,
 * ChangeSet, PublishResult) that are NOT defined anywhere in that document —
 * confirmed by checking its own cited source (smpl.blog's own technical spec,
 * §7), which is even less specified (untyped pseudocode parameters). This
 * file defines minimal, testable shapes for all six as an Ordinatio design
 * decision, not a transcription of an existing spec — see each type's own
 * doc comment below for its specific rationale. Documented here, once, so a
 * future reader doesn't mistake these for handoff-doc-mandated shapes.
 *
 * SCOPE BOUNDARY: writing an adapter (Neocities or any other destination) is
 * explicitly NOT Ordinatio's job — see handoff doc §3.4. This interface is
 * the contract adapters implement; Ordinatio owns the definition, not any
 * implementation.
 */
export interface PublisherAdapter {
  /** Stable identifier, e.g. "ordinatio-publisher", "neocities". Must be
   * globally unique across every adapter registered via ./adapter-registry —
   * enforced at registration time (CMS_309 on a duplicate), not by this type. */
  id: string;
  displayName: string;
  capabilities(): AdapterCapabilities;
  validate(config: AdapterConfig, credentials: AdapterCredentials): Promise<AdapterValidationResult>;
  preview(contentItem: ContentItem): Promise<PreviewResult>;
  publish(changeSet: ChangeSet, config: AdapterConfig, credentials: AdapterCredentials): Promise<PublishResult>;
  delete(contentItemId: string, config: AdapterConfig, credentials: AdapterCredentials): Promise<PublishResult>;
}

/**
 * Exactly the 7 capability flags from handoff doc §3.1 — all required
 * booleans, no optional fields. A 5th/8th flag or an optional one is a
 * breaking change to this contract (bump a future schemaVersion on
 * PublisherAdapter if this ever needs one — none exists yet since nothing
 * consumes this contract until Task #84).
 *
 * @experimental see PublisherAdapter's doc comment for the full caveat.
 */
export interface AdapterCapabilities {
  supportsStaticUpload: boolean;
  supportsDelete: boolean;
  supportsPreview: boolean;
  supportsCustomDomain: boolean;
  supportsIncrementalUpload: boolean;
  supportsScheduledPublish: boolean;
  supportsRollback: boolean;
}

/**
 * Adapter-specific, non-secret configuration (e.g. a target bucket name, a
 * custom domain string) — deliberately an open bag, not a specific shape,
 * since Ordinatio doesn't know what any given destination needs and no
 * adapter exists yet to observe a real shape from. Safe to store/log/
 * serialize (unlike AdapterCredentials) — nothing here is a secret.
 *
 * @experimental see PublisherAdapter's doc comment for the full caveat.
 */
export type AdapterConfig = Record<string, unknown>;

/**
 * Opaque secret accessor — deliberately NOT a plain object of strings.
 * docs/ordinatio/SMPL_BLOG_TECHNICAL_SPECIFICATION.md §7.2: credentials
 * "must never be written into ... logs, crash reports" and adapters "should
 * receive credentials only at call time through an abstraction that
 * prevents accidental serialization." A plain `Record<string, string>`
 * fails that constraint trivially (`JSON.stringify` dumps every secret) —
 * this shape only exposes values through `get()`, so `JSON.stringify` on a
 * real instance (constructed via `createCredentials` below) serializes to
 * `{}`, not the secrets. Enforced by a real runtime test, not just this type
 * declaration (see adapter-contract.test.ts) — a type alone cannot stop a
 * determined caller from misusing an object at runtime, only reduce the
 * accidental case.
 *
 * @experimental see PublisherAdapter's doc comment for the full caveat.
 */
export interface AdapterCredentials {
  get(key: string): string | undefined;
}

/**
 * The one sanctioned way to construct an `AdapterCredentials` — a closure
 * over `secrets` whose returned object has no own enumerable properties
 * holding secret values (only a `get` method, which `JSON.stringify` never
 * serializes). Anything constructing `AdapterCredentials` by hand instead of
 * through this factory risks recreating the exact `Record<string,string>`
 * shape this type exists to avoid.
 *
 * WorldClass finding: `secrets[key]` alone is a plain-object-as-map footgun
 * — for a reserved key name (`'constructor'`, `'toString'`, `'__proto__'`,
 * etc.) it returns an inherited `Object.prototype` member instead of
 * `undefined`, breaking the declared `string | undefined` return type
 * (verified live: `createCredentials({}).get('constructor')` returned
 * `[Function: Object]`). `Object.hasOwn` guards against this — the intended
 * behavior for any key not explicitly passed in `secrets` is `undefined`,
 * never a prototype-chain value.
 */
export function createCredentials(secrets: Record<string, string>): AdapterCredentials {
  return {
    get(key: string): string | undefined {
      return Object.hasOwn(secrets, key) ? secrets[key] : undefined;
    },
  };
}

/** Generic pass/fail outcome for `validate()`. No data payload on success —
 * nothing in the handoff doc's §3.1 signature suggests validate() reports
 * more than pass/fail; a data-carrying success case would be scope creep.
 * @experimental see PublisherAdapter's doc comment for the full caveat. */
export type AdapterValidationResult = { ok: true } | { ok: false; error: ModuleError };

/**
 * Outcome of `preview()`. Split from the plain `AdapterValidationResult` because a preview
 * needs a URL to show the user on success, and can independently fail (an
 * adapter with `supportsPreview: false` still exposes the method — Rule 8
 * error carried via the `false` branch, no thrown exception required).
 *
 * @experimental see PublisherAdapter's doc comment for the full caveat.
 */
export type PreviewResult =
  | { ok: true; previewUrl: string; expiresAt?: string }
  | { ok: false; error: ModuleError };

/**
 * A batch of changes for one `publish()` call — the parameter is named
 * `changeSet` (not `contentItem`/`contentItems`) in the handoff doc §3.1,
 * and `supportsIncrementalUpload` only makes sense against a multi-item
 * diff, not a single item. `deletions` is a list of ContentItem ids to
 * remove; `upserts` an empty array is structurally valid (a delete-only
 * changeset), matching ContentItem's own empty-content-array precedent.
 *
 * @experimental see PublisherAdapter's doc comment for the full caveat.
 */
export interface ChangeSet {
  upserts: ContentItem[];
  deletions: string[];
}

/**
 * Outcome of `publish()`/`delete()`. Mirrors PreviewResult's discriminated
 * shape for consistency. `publishedUrl` is optional on success — an adapter
 * without `supportsCustomDomain` (or one that publishes asynchronously) may
 * not have a public URL to report synchronously.
 *
 * @experimental see PublisherAdapter's doc comment for the full caveat.
 */
export type PublishResult =
  | { ok: true; publishedUrl?: string; publishedAt: string }
  | { ok: false; error: ModuleError };
