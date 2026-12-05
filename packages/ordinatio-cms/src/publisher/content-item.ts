// ===========================================
// CMS PUBLISHER — Content Item Contract
// ===========================================
// ContentItem/ContentBlock describe a single linear article/post-shaped
// piece of content that can be published through a future Ordinatio
// adapter — or entirely outside Ordinatio (see ContentItem's doc comment
// for why there is no organizationId here). Pure type declarations only:
// no parsing, no validation, no adapter interface, no registry — those
// are Task #83 (adapter contract) and #84 (engine logic).
// ===========================================
// DEPENDS ON: (nothing — pure type declarations, zero imports)
// USED BY: ./publish-context (paired at a publish() call site — see
// ./publish-context.ts's own doc comment for which layer's publish() and
// why: the handoff doc's §3.1 and §4 disagree on the signature, corrected
// in Task #83), ./adapter-contract (preview() takes a ContentItem
// directly), ../index (barrel re-export, types only). No runtime caller
// yet — Task #84's publish-engine.ts is the first real consumer.
// ===========================================

/**
 * A single piece of linear, article/post-shaped content — the payload
 * shape a future publisher adapter's `createOrReplacePost` accepts.
 *
 * @experimental v1/provisional. Validated against exactly one real
 * content type it does NOT fit (`CmsView` — see the SCOPE BOUNDARY note
 * below) and zero real content types it DOES fit beyond smpl.blog's own
 * post shape and `CmsArtifact`. Not proven general across different
 * enterprise verticals — one business is currently the only real
 * enterprise client. Do not treat a semver "minor" bump on this type as
 * a stability guarantee until a second genuinely different real customer
 * has checked it.
 *
 * SCOPE BOUNDARY: does NOT cover, and will never be extended to cover,
 * composed multi-section pages (checked against `CmsView` and found not to
 * fit — full reasoning in docs/ordinatio/SMPL_BLOG_ORDINATIO_HANDOFF.md §4,
 * do not re-derive or re-paraphrase it here; edit that doc, not this
 * comment, if the boundary itself ever changes). Covers the same class of
 * content `CmsArtifact` already models.
 *
 * NO `organizationId` FIELD, DELIBERATELY — see §4's Revision 2 for why.
 * Tenant/destination info lives on the sibling `PublishContext`
 * (./publish-context), supplied alongside a ContentItem at the publish()
 * call site, never embedded here.
 *
 * VERSIONING POLICY: `schemaVersion` starts at the literal `1`. Additive
 * changes (new optional field, new ContentBlock variant) do NOT bump it.
 * Breaking changes bump it to `2`; both `1` and `2` must stay readable by
 * any consumer during a deprecation window. No consumer exists yet
 * (#83/#84) — this is a policy statement for future work.
 */
export interface ContentItem {
  /**
   * Literal 1 — see the versioning policy above. Typed as the literal, not
   * `number`, so a bare `2` cannot compile before a real v2 contract exists.
   */
  schemaVersion: 1;

  /** Stable, globally unique — the same id always maps to the same page. */
  id: string;

  status: 'draft' | 'published';

  /** Optional — an image- or link-only post remains a valid ContentItem. */
  title?: string;
  subtitle?: string;

  /**
   * ISO 8601 timestamp, as a plain string. This file ships types only —
   * there is NO runtime format validation of this field here (that belongs
   * to whatever future task adds a schema/validator for this contract). A
   * caller needing a real Date must parse and check this value itself.
   */
  publicationDate: string;

  /**
   * No uniqueness or non-empty-string constraint. Duplicate tags and empty
   * strings are structurally valid at this type layer — enforcing "clean"
   * tags, if ever wanted, is a validator's job, not this type's.
   */
  tags?: string[];

  /**
   * Ordered, mixed-media. An empty array (`[]`) is structurally valid — a
   * draft with no content written yet is not a type error. No
   * minimum-length constraint is specified here on purpose.
   */
  content: ContentBlock[];

  metadata?: {
    /**
     * Both fields may be set, neither may be set, or exactly one may be
     * set — this type does not encode a precedence rule between an
     * uploaded asset and a bare URL. A future renderer MUST decide (and
     * document, where it lives) which one wins when both are present;
     * this file makes no claim about that.
     */
    ogImageAssetId?: string;
    ogImageUrl?: string;
  };
}

/**
 * Ordered, mixed-media content block. Exactly four variants, discriminated
 * on `type`. Adding a fifth variant is a BREAKING change to this contract
 * (bump ContentItem.schemaVersion) — do not add one silently.
 *
 * @experimental see ContentItem's doc comment — v1/provisional.
 */
export type ContentBlock =
  | { type: 'text'; format: 'plain' | 'markdown'; text: string }
  | { type: 'image'; assetId: string; alt?: string; caption?: string }
  | { type: 'link'; url: string; label?: string }
  | { type: 'video'; provider: 'youtube' | 'other'; url: string };
