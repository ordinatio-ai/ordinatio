// ===========================================
// CMS PUBLISHER — Content Item Contract: compile-time type tests
// ===========================================
// TYPE tests, not runtime tests: content-item.ts ships zero runtime code
// (Task #82 — pure types only), so there is nothing to call expect()
// against. Every assertion here is a `@ts-expect-error` directive or an
// `expectTypeOf(...)` call that must compile — vitest's typecheck mode
// (enabled in ../vitest.config.ts) runs a real `tsc` pass over this file
// on every `vitest run`, so an unused/missing directive is a genuine
// compiler failure, not a silently-skipped no-op. `describe`/`it` bodies
// are never executed in typecheck mode — only type-checked.
//
// `globals: true` in vitest.config.ts does NOT extend to the separate tsc
// process vitest spawns for typecheck mode — `test`/`expectTypeOf` MUST be
// imported explicitly below, or every assertion fails with "Cannot find
// name 'test'" regardless of whether the type contract is correct.
// ===========================================
// DEPENDS ON: ./content-item
// USED BY: (nothing — leaf test file)
// ===========================================

import { describe, it, expectTypeOf } from 'vitest';
import type { ContentItem, ContentBlock } from './content-item';

const validItem: ContentItem = {
  schemaVersion: 1,
  id: 'post-1',
  status: 'draft',
  publicationDate: '2026-08-06T00:00:00.000Z',
  content: [],
};

// A hand-transcribed copy of the handoff doc's Section 4 ContentItem shape
// (docs/ordinatio/SMPL_BLOG_ORDINATIO_HANDOFF.md), kept structurally
// INDEPENDENT of the real `ContentItem` export — this test proves the two
// stay in sync, not that ContentItem matches itself. If a future edit to
// content-item.ts drifts from the spec, this fails at the exact line where
// it diverges, rather than silently drifting since nothing else in the
// monorepo imports ContentItem yet (Task #83/#84 don't exist).
interface HandoffContentItemShape {
  schemaVersion: 1;
  id: string;
  status: 'draft' | 'published';
  title?: string;
  subtitle?: string;
  publicationDate: string;
  tags?: string[];
  content: HandoffContentBlockShape[];
  metadata?: {
    ogImageAssetId?: string;
    ogImageUrl?: string;
  };
}
type HandoffContentBlockShape =
  | { type: 'text'; format: 'plain' | 'markdown'; text: string }
  | { type: 'image'; assetId: string; alt?: string; caption?: string }
  | { type: 'link'; url: string; label?: string }
  | { type: 'video'; provider: 'youtube' | 'other'; url: string };

describe('ContentItem — matches the handoff doc §4 shape exactly (AC1, spec-parity)', () => {
  it('is bidirectionally identical to a hand-transcribed copy of the spec', () => {
    // Guards against: someone copying `organizationId?: string` onto
    // ContentItem (the exact regression §4's Revision 2 fix prevents), or
    // any other field drift — this is a genuine two-way structural check,
    // not a self-comparison, since HandoffContentItemShape is a separate
    // type never imported from content-item.ts.
    expectTypeOf<ContentItem>().toEqualTypeOf<HandoffContentItemShape>();
  });

  it('status is exactly "draft" | "published" — no third value sneaks in', () => {
    expectTypeOf<ContentItem['status']>().toEqualTypeOf<'draft' | 'published'>();
  });

  it('rejects an extra organizationId key — the split is load-bearing, not cosmetic', () => {
    // @ts-expect-error — ContentItem has no organizationId (handoff doc §4
    // Revision 2; see content-item.ts's doc comment). Delete this directive
    // and the assignment below must start compiling clean if the field
    // leaked back onto ContentItem.
    const bad: ContentItem = { ...validItem, organizationId: 'org-1' };
    void bad;
  });
});

describe('ContentItem.schemaVersion — literal 1, not number (AC4)', () => {
  it('is exactly the literal type 1', () => {
    expectTypeOf<ContentItem['schemaVersion']>().toEqualTypeOf<1>();
  });

  it('accepts the literal 1', () => {
    const item: ContentItem = { ...validItem, schemaVersion: 1 };
    void item;
  });

  it('rejects 2 — a future v2 contract must be a new type, not a widened schemaVersion', () => {
    // @ts-expect-error — schemaVersion is the literal `1`; widening it to
    // `number` (or adding `| 2`) here would let a real breaking change ship
    // without any consumer noticing.
    const item: ContentItem = { ...validItem, schemaVersion: 2 };
    void item;
  });
});

describe('ContentBlock — exactly 4 variants, discriminated on type (AC2)', () => {
  it('the discriminant is exactly text | image | link | video — no 5th, none missing', () => {
    expectTypeOf<ContentBlock['type']>().toEqualTypeOf<'text' | 'image' | 'link' | 'video'>();
  });

  it('text — accepts format: plain', () => {
    const b: ContentBlock = { type: 'text', format: 'plain', text: 'hi' };
    void b;
  });
  it('text — accepts format: markdown', () => {
    const b: ContentBlock = { type: 'text', format: 'markdown', text: '# hi' };
    void b;
  });
  it('text — rejects an invented format value', () => {
    // @ts-expect-error — format is 'plain' | 'markdown' only; typing it as
    // `string` would silently accept a format no renderer/adapter handles.
    const b: ContentBlock = { type: 'text', format: 'html', text: 'hi' };
    void b;
  });

  it('image — accepts assetId with optional alt/caption both set', () => {
    const b: ContentBlock = { type: 'image', assetId: 'a1', alt: 'x', caption: 'y' };
    void b;
  });
  it('image — accepts assetId alone (alt/caption are optional)', () => {
    // Guards against: alt/caption being made required, which would reject
    // every minimal image block the spec allows.
    const b: ContentBlock = { type: 'image', assetId: 'a1' };
    void b;
  });
  it('image — rejects a block missing assetId', () => {
    // @ts-expect-error — assetId is required; making it optional would let
    // an image block reference no asset at all for a renderer to resolve.
    const b: ContentBlock = { type: 'image', alt: 'x' };
    void b;
  });

  it('link — accepts url with optional label set', () => {
    const b: ContentBlock = { type: 'link', url: 'https://example.com', label: 'Example' };
    void b;
  });
  it('link — accepts url alone (label is optional)', () => {
    const b: ContentBlock = { type: 'link', url: 'https://example.com' };
    void b;
  });
  it('link — rejects a block missing url', () => {
    // @ts-expect-error — url is required; making it optional would produce
    // a link block with nowhere to link, a dead block an adapter can't render.
    const b: ContentBlock = { type: 'link', label: 'x' };
    void b;
  });

  it('video — accepts provider: youtube', () => {
    const b: ContentBlock = { type: 'video', provider: 'youtube', url: 'https://youtu.be/x' };
    void b;
  });
  it('video — accepts provider: other', () => {
    // Guards against: provider being narrowed to a 'youtube'-only literal,
    // silently breaking every non-YouTube video block the spec allows.
    const b: ContentBlock = { type: 'video', provider: 'other', url: 'https://example.com/v.mp4' };
    void b;
  });
  it('video — rejects an invented provider value', () => {
    // @ts-expect-error — provider is 'youtube' | 'other' only; typing it as
    // `string` would silently accept a provider no adapter branch handles.
    const b: ContentBlock = { type: 'video', provider: 'vimeo', url: 'https://vimeo.com/1' };
    void b;
  });

  it('rejects a 5th invented variant', () => {
    // @ts-expect-error — ContentBlock has exactly 4 variants; a 5th is a
    // breaking change to this contract (bump schemaVersion), not a silent add.
    const b: ContentBlock = { type: 'gallery', assetIds: ['a1', 'a2'] };
    void b;
  });
});
