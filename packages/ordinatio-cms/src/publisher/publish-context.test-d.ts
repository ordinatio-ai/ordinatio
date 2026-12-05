// ===========================================
// CMS PUBLISHER — Publish Context Contract: compile-time type tests
// ===========================================
// Same mechanism as content-item.test-d.ts (see that file's header for the
// full rationale) — vitest typecheck mode, zero runtime execution. `test`/
// `expectTypeOf` are imported explicitly since `globals: true` does not
// reach vitest's separate typecheck tsc process.
// ===========================================
// DEPENDS ON: ./publish-context
// USED BY: (nothing — leaf test file)
// ===========================================

import { describe, it, expectTypeOf } from 'vitest';
import type { PublishContext } from './publish-context';

// A hand-transcribed copy of the handoff doc's Section 4 PublishContext shape,
// kept structurally INDEPENDENT of the real export — mirrors content-item.
// test-d.ts's HandoffContentItemShape check (WorldClass cycle-3 finding: this
// file previously proved only "minimal compiles" + "full compiles", which
// would not localize a regression like `route` becoming required while
// organizationId/credentialsReference stayed optional — only `minimal` would
// go red, and it wouldn't say which field changed).
interface HandoffPublishContextShape {
  siteId: string;
  organizationId?: string;
  destinationId: string;
  route?: string;
  credentialsReference?: string;
}

describe('PublishContext — only siteId + destinationId are required (AC3)', () => {
  it('is bidirectionally identical to a hand-transcribed copy of the spec', () => {
    // Guards against: any single field's required/optional status or type
    // drifting without the other four also being touched — a bidirectional
    // structural check localizes exactly which field changed, unlike the
    // minimal/full compile-only tests below.
    expectTypeOf<PublishContext>().toEqualTypeOf<HandoffPublishContextShape>();
  });

  it('compiles with only the two required fields — proves the rest are truly optional', () => {
    // Guards against: organizationId being made required (a plausible
    // copy-paste from a tenant-scoped type elsewhere in this codebase),
    // which would break the doc's stated normal case — a local-only
    // smpl.blog user publishing with no Ordinatio tenant at all.
    const minimal: PublishContext = { siteId: 'site-1', destinationId: 'dest-1' };
    void minimal;
  });

  it('rejects a context missing destinationId', () => {
    // @ts-expect-error — destinationId is required; publish() would have
    // nothing to dispatch to without it.
    const bad: PublishContext = { siteId: 'site-1' };
    void bad;
  });

  it('rejects a context missing siteId', () => {
    // @ts-expect-error — siteId is required; the adapter has no target to
    // resolve destinationId against without it.
    const bad: PublishContext = { destinationId: 'dest-1' };
    void bad;
  });

  it('accepts every optional field populated at once', () => {
    const full: PublishContext = {
      siteId: 'site-1',
      destinationId: 'dest-1',
      organizationId: 'org-1',
      route: '/notes/example',
      credentialsReference: 'cred-ref-1',
    };
    void full;
  });

  it('rejects an extra key beyond the 5-field spec', () => {
    // @ts-expect-error — no apiKey field exists; credentialsReference is the
    // only credential-shaped field and it is an opaque reference, never the
    // credential value itself (see the doc comment on PublishContext).
    const bad: PublishContext = { siteId: 'site-1', destinationId: 'dest-1', apiKey: 'sk-x' };
    void bad;
  });
});
