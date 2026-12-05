// ===========================================
// CMS PUBLISHER — Adapter Contract: compile-time type tests
// ===========================================
// Same mechanism as content-item.test-d.ts/publish-context.test-d.ts (see
// content-item.test-d.ts's header for the full rationale) — vitest
// typecheck mode, zero runtime execution. `test`/`expectTypeOf` imported
// explicitly since `globals: true` does not reach vitest's separate
// typecheck tsc process.
// ===========================================
// DEPENDS ON: ./adapter-contract, ./content-item
// USED BY: (nothing — leaf test file)
// ===========================================

import { describe, it, expectTypeOf } from 'vitest';
import type { ModuleError } from '@ordinatio/errors';
import type {
  PublisherAdapter,
  AdapterCapabilities,
  AdapterConfig,
  AdapterCredentials,
  AdapterValidationResult,
  PreviewResult,
  ChangeSet,
  PublishResult,
} from './adapter-contract';
import type { ContentItem } from './content-item';

declare const someModuleError: ModuleError;
declare const someContentItem: ContentItem;

describe('AdapterCapabilities — exactly 7 required booleans (AC1)', () => {
  it('is bidirectionally identical to a hand-transcribed copy of the spec', () => {
    // Guards against: any capability flag becoming optional, or a new flag
    // being added without updating this test — a genuine two-way check.
    expectTypeOf<AdapterCapabilities>().toEqualTypeOf<{
      supportsStaticUpload: boolean;
      supportsDelete: boolean;
      supportsPreview: boolean;
      supportsCustomDomain: boolean;
      supportsIncrementalUpload: boolean;
      supportsScheduledPublish: boolean;
      supportsRollback: boolean;
    }>();
  });

  it('rejects a capabilities object missing one flag', () => {
    // @ts-expect-error — all 7 flags are required; omitting supportsRollback
    // must not compile. If a flag were made optional, this would stop erroring.
    const bad: AdapterCapabilities = {
      supportsStaticUpload: true,
      supportsDelete: true,
      supportsPreview: true,
      supportsCustomDomain: true,
      supportsIncrementalUpload: true,
      supportsScheduledPublish: true,
    };
    void bad;
  });

  it('rejects an 8th, invented capability flag', () => {
    const bad: AdapterCapabilities = {
      supportsStaticUpload: true,
      supportsDelete: true,
      supportsPreview: true,
      supportsCustomDomain: true,
      supportsIncrementalUpload: true,
      supportsScheduledPublish: true,
      supportsRollback: true,
      // @ts-expect-error — no index signature; an extra flag is a breaking
      // change to this contract, not a silent add.
      supportsWebhooks: true,
    };
    void bad;
  });
});

describe('PublisherAdapter — exactly 6 members, exact method signatures (AC2)', () => {
  it('a conforming implementation compiles with no cast', () => {
    // Guards against: any method's parameter or return type drifting from
    // handoff doc §3.1 — this is a genuine implementation, not a stub typed
    // as `any`, so every signature is exercised by the compiler. `validate`/
    // `publish`/`delete` all take AND USE `credentials` here deliberately
    // (WorldClass finding, Task #83): an earlier draft of this exact example
    // omitted `credentials` from every signature it appeared in, since TS
    // structurally permits an implementation with fewer parameters than the
    // interface declares — that compiled fine but meant this reference
    // example, if copied as a template by a future adapter author, would
    // ship an adapter that never touches the single most security-sensitive
    // parameter in the contract. Every method here reads its credentials
    // param (via `credentials.get(...)`) so this is a genuine template, not
    // just a type-checking convenience.
    const impl: PublisherAdapter = {
      id: 'test-adapter',
      displayName: 'Test Adapter',
      capabilities(): AdapterCapabilities {
        return {
          supportsStaticUpload: true,
          supportsDelete: true,
          supportsPreview: true,
          supportsCustomDomain: false,
          supportsIncrementalUpload: false,
          supportsScheduledPublish: false,
          supportsRollback: false,
        };
      },
      async validate(config: AdapterConfig, credentials: AdapterCredentials): Promise<AdapterValidationResult> {
        void config;
        if (credentials.get('apiKey') === undefined) return { ok: false, error: someModuleError };
        return { ok: true };
      },
      async preview(contentItem: ContentItem): Promise<PreviewResult> {
        void contentItem;
        return { ok: true, previewUrl: 'https://example.com/preview' };
      },
      async publish(changeSet: ChangeSet, config: AdapterConfig, credentials: AdapterCredentials): Promise<PublishResult> {
        void changeSet;
        void config;
        void credentials.get('apiKey');
        return { ok: true, publishedAt: '2026-08-06T00:00:00.000Z' };
      },
      async delete(contentItemId: string, config: AdapterConfig, credentials: AdapterCredentials): Promise<PublishResult> {
        void contentItemId;
        void config;
        void credentials.get('apiKey');
        return { ok: true, publishedAt: '2026-08-06T00:00:00.000Z' };
      },
    };
    void impl;
  });

  it('rejects an implementation whose validate() takes the wrong credentials parameter type', () => {
    const bad: PublisherAdapter = {
      id: 'x',
      displayName: 'x',
      capabilities: () => ({
        supportsStaticUpload: false,
        supportsDelete: false,
        supportsPreview: false,
        supportsCustomDomain: false,
        supportsIncrementalUpload: false,
        supportsScheduledPublish: false,
        supportsRollback: false,
      }),
      // @ts-expect-error — validate's second param must be AdapterCredentials
      // (the opaque accessor), not a plain string; catches an implementer
      // bypassing the whole point of AdapterCredentials's design.
      validate: async (config: AdapterConfig, credentials: string) => {
        void config;
        void credentials;
        return { ok: true };
      },
      preview: async () => ({ ok: true, previewUrl: 'x' }),
      publish: async () => ({ ok: true, publishedAt: 'x' }),
      delete: async () => ({ ok: true, publishedAt: 'x' }),
    };
    void bad;
  });

  it('rejects an implementation whose delete() takes the wrong contentItemId parameter type', () => {
    const bad: PublisherAdapter = {
      id: 'x',
      displayName: 'x',
      capabilities: () => ({
        supportsStaticUpload: false,
        supportsDelete: false,
        supportsPreview: false,
        supportsCustomDomain: false,
        supportsIncrementalUpload: false,
        supportsScheduledPublish: false,
        supportsRollback: false,
      }),
      validate: async () => ({ ok: true }),
      preview: async () => ({ ok: true, previewUrl: 'x' }),
      publish: async () => ({ ok: true, publishedAt: 'x' }),
      // @ts-expect-error — delete's first param (contentItemId) must be
      // string, not a ContentItem object — deleting by id, not by value.
      delete: async (contentItemId: ContentItem) => {
        void contentItemId;
        return { ok: true, publishedAt: 'x' };
      },
    };
    void bad;
  });

  it('rejects an implementation whose preview() takes the wrong contentItem parameter type', () => {
    const bad: PublisherAdapter = {
      id: 'x',
      displayName: 'x',
      capabilities: () => ({
        supportsStaticUpload: false,
        supportsDelete: false,
        supportsPreview: false,
        supportsCustomDomain: false,
        supportsIncrementalUpload: false,
        supportsScheduledPublish: false,
        supportsRollback: false,
      }),
      validate: async () => ({ ok: true }),
      // @ts-expect-error — preview's param must be ContentItem, not a bare
      // string — catches a signature drift that would let a caller pass an
      // id instead of the full content payload the doc's §3.1 specifies.
      preview: async (contentItem: string) => {
        void contentItem;
        return { ok: true, previewUrl: 'x' };
      },
      publish: async () => ({ ok: true, publishedAt: 'x' }),
      delete: async () => ({ ok: true, publishedAt: 'x' }),
    };
    void bad;
  });

  it('rejects an implementation whose publish() takes the wrong first-parameter type', () => {
    const bad: PublisherAdapter = {
      id: 'x',
      displayName: 'x',
      capabilities: () => ({
        supportsStaticUpload: false,
        supportsDelete: false,
        supportsPreview: false,
        supportsCustomDomain: false,
        supportsIncrementalUpload: false,
        supportsScheduledPublish: false,
        supportsRollback: false,
      }),
      validate: async () => ({ ok: true }),
      preview: async () => ({ ok: true, previewUrl: 'x' }),
      // @ts-expect-error — publish's first param must be ChangeSet, not
      // string; catches a signature drift the compiler would otherwise
      // silently allow if this method were typed loosely.
      publish: async (changeSet: string) => {
        void changeSet;
        return { ok: true, publishedAt: 'x' };
      },
      delete: async () => ({ ok: true, publishedAt: 'x' }),
    };
    void bad;
  });
});

describe('AdapterConfig — deliberately an open, adapter-defined bag', () => {
  it('accepts an arbitrary object shape', () => {
    const cfg: AdapterConfig = { bucketName: 'my-bucket', nested: { region: 'us-east-1' } };
    void cfg;
  });

  it('rejects a primitive — AdapterConfig is a Record, not "anything" (Rule 16 completeness)', () => {
    // AdapterConfig = Record<string, unknown> accepts most object shapes, but
    // a primitive is still structurally invalid — this is the one case that
    // actually fails, and every other contract parameter in this file has an
    // equivalent negative test (credentials, contentItemId, contentItem).
    // @ts-expect-error — a bare string is not assignable to Record<string, unknown>.
    const bad: AdapterConfig = 'not-an-object';
    void bad;
  });
});

describe('AdapterValidationResult — discriminated union, no data on success (AC6)', () => {
  it('accepts { ok: true }', () => {
    const r: AdapterValidationResult = { ok: true };
    void r;
  });
  it('accepts { ok: false, error }', () => {
    const r: AdapterValidationResult = { ok: false, error: someModuleError };
    void r;
  });
  it('rejects { ok: false } missing error', () => {
    // @ts-expect-error — the false branch requires `error: ModuleError`.
    const r: AdapterValidationResult = { ok: false };
    void r;
  });
});

describe('PreviewResult — ok:true requires previewUrl (AC6)', () => {
  it('accepts { ok: true, previewUrl }', () => {
    const r: PreviewResult = { ok: true, previewUrl: 'https://example.com' };
    void r;
  });
  it('accepts { ok: true, previewUrl, expiresAt } (expiresAt optional)', () => {
    const r: PreviewResult = { ok: true, previewUrl: 'https://example.com', expiresAt: '2026-08-07T00:00:00.000Z' };
    void r;
  });
  it('rejects { ok: true } missing previewUrl', () => {
    // @ts-expect-error — previewUrl is required when ok is true; making it
    // optional would let a preview report success with nothing to show.
    const r: PreviewResult = { ok: true };
    void r;
  });
  it('accepts { ok: false, error }', () => {
    const r: PreviewResult = { ok: false, error: someModuleError };
    void r;
  });
});

describe('ChangeSet — upserts + deletions both required, empty arrays valid (AC6)', () => {
  it('accepts an empty changeset (both arrays empty)', () => {
    const cs: ChangeSet = { upserts: [], deletions: [] };
    void cs;
  });
  it('accepts a changeset with real content and deletions', () => {
    const cs: ChangeSet = { upserts: [someContentItem], deletions: ['id-1', 'id-2'] };
    void cs;
  });
  it('rejects a changeset missing deletions', () => {
    // @ts-expect-error — deletions is required, not optional; an omitted
    // field on a diff-like structure must not be ambiguous with "no deletes".
    const cs: ChangeSet = { upserts: [] };
    void cs;
  });
});

describe('PublishResult — ok:true requires publishedAt, publishedUrl optional (AC6)', () => {
  it('accepts { ok: true, publishedAt } without publishedUrl', () => {
    const r: PublishResult = { ok: true, publishedAt: '2026-08-06T00:00:00.000Z' };
    void r;
  });
  it('accepts { ok: true, publishedAt, publishedUrl }', () => {
    const r: PublishResult = { ok: true, publishedAt: '2026-08-06T00:00:00.000Z', publishedUrl: 'https://example.com' };
    void r;
  });
  it('rejects { ok: true } missing publishedAt', () => {
    // @ts-expect-error — publishedAt is required on the success branch.
    const r: PublishResult = { ok: true };
    void r;
  });
});
