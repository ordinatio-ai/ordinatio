// ===========================================
// CMS PUBLISHER — Publish Context Contract
// ===========================================
// PublishContext carries tenant/destination/routing information alongside
// a ContentItem — kept as a separate type so ContentItem itself can
// describe content with no Ordinatio tenant at all (see content-item.ts's
// doc comment for why that split exists).
// ===========================================
// DEPENDS ON: (nothing — pure type declaration, zero imports)
// USED BY: ./content-item (paired at a publish() call site — see this
// interface's own doc comment for WHICH layer's publish(), corrected in
// Task #83), ../index (barrel re-export, types only). No runtime caller
// yet — Task #84's publish-engine.ts is the first consumer.
// ===========================================

/**
 * Tenant/destination/routing information used to RESOLVE which adapter to
 * call and how — consumed by the future publish ENGINE (Task #84), not by
 * `PublisherAdapter.publish()` itself.
 *
 * CORRECTION (Task #83): this doc comment originally predicted
 * `publish(content: ContentItem, context: PublishContext)` as the eventual
 * adapter call shape, quoting docs/ordinatio/SMPL_BLOG_ORDINATIO_HANDOFF.md
 * §4's illustrative comment ("Adapters receive both:"). That doc's own §3.1
 * — the section literally titled "The Publisher Adapter Contract" and the
 * one Task #83 was scoped to implement exactly — specifies a DIFFERENT,
 * incompatible signature: `publish(changeSet: ChangeSet, config:
 * AdapterConfig, credentials: AdapterCredentials)` (see ./adapter-contract.ts).
 * The two sections of the source document disagree; §3.1 is the formal
 * contract and is what shipped. Reconciliation: `PublishContext` is engine-
 * level routing context — the future engine reads `destinationId` to pick
 * an adapter via `getAdapter()` (./adapter-registry.ts), then translates
 * `route`/`credentialsReference`/tenant info into the adapter-scoped
 * `AdapterConfig`/`AdapterCredentials` pair before calling
 * `adapter.publish(changeSet, config, credentials)`. `PublisherAdapter`
 * itself never sees a `PublishContext` — it is destination-agnostic by
 * design and only deals in whatever config/credentials it is handed.
 *
 * @experimental v1/provisional — see ContentItem's doc comment for the
 * full caveat; this type is exported alongside it and carries the same
 * not-yet-proven-general status.
 *
 * Only `siteId` and `destinationId` are required. Everything else is
 * genuinely optional, not "optional in practice, always sent":
 *   - `organizationId` is present ONLY when the destination is an
 *     Ordinatio-hosted site; a local-only smpl.blog user publishing to a
 *     non-Ordinatio destination has no Ordinatio tenant and omits it.
 *   - `route` is destination-specific (e.g. "/notes/a-better-personal-web")
 *     and may be decided by the destination rather than the caller.
 *   - `credentialsReference` is an opaque handle to a stored credential,
 *     never the credential value itself.
 */
export interface PublishContext {
  siteId: string;
  organizationId?: string;
  destinationId: string;
  route?: string;
  credentialsReference?: string;
}
