// ===========================================
// TESTS: Section Variations V2 live-linking engine (#38)
// ===========================================
// Stateful fakes over the injected Prisma surface — the exact functions the
// routes call, not reimplementations. Proves the three load-bearing behaviors:
// blast-radius counting (distinct pages, org-scoped), World-A versioned edit
// (new version + repoint + preset.props sync + P2002 race retry), and the
// inline-and-delete (each slot gets look⊕words baked into props + presetId
// cleared, THEN the variation is removed — no orphans).
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { getVariationBlastRadius } from './variation-blast-radius';
import { createPresetVersion } from './variation-versions';
import { inlineAndDeleteVariation } from './variation-delete';
import { hasCmsRef } from '../errors';

// ---- Fakes --------------------------------------------------------------

interface View { id: string; route: string; title: string; organizationId: string }
interface Slot { id: string; slotName: string; component: string; content: unknown; presetId: string | null; props: Record<string, unknown> | null; viewId: string }
interface Preset { id: string; organizationId: string; currentVersionId: string | null; props: Record<string, unknown>; name?: string }
interface Version { id: string; presetId: string; version: number; props: Record<string, unknown>; changedBy: string | null; changeNote: string | null }

function makeDb(seed: { views?: View[]; slots?: Slot[]; presets?: Preset[]; versions?: Version[] }) {
  const views = (seed.views ?? []).map((v) => ({ ...v }));
  const slots = (seed.slots ?? []).map((s) => ({ ...s }));
  const presets = (seed.presets ?? []).map((p) => ({ ...p }));
  const versions = (seed.versions ?? []).map((v) => ({ ...v }));
  let vseq = versions.length;
  const viewById = (id: string) => views.find((v) => v.id === id)!;

  const db = {
    cmsViewSlot: {
      findMany: async ({ where, select }: { where: { presetId: string; view: { organizationId: string } }; select?: unknown }) => {
        void select;
        // Superset of every select shape the three consumers use: blast-radius
        // (slotName + view.{id,route,title}), createPresetVersion (viewId),
        // inlineAndDeleteVariation (id, viewId, component, content).
        return slots
          .filter((s) => s.presetId === where.presetId && viewById(s.viewId)?.organizationId === where.view.organizationId)
          .map((s) => ({
            id: s.id,
            viewId: s.viewId,
            slotName: s.slotName,
            component: s.component,
            content: s.content,
            view: (() => { const v = viewById(s.viewId); return { id: v.id, route: v.route, title: v.title }; })(),
          }));
      },
      update: async ({ where, data }: { where: { id: string }; data: { props: Record<string, unknown>; presetId: null } }) => {
        const s = slots.find((x) => x.id === where.id)!;
        s.props = data.props;
        s.presetId = data.presetId;
        return s as unknown as Record<string, unknown>;
      },
    },
    cmsSectionPreset: {
      findFirst: async ({ where, select }: { where: { id: string; organizationId: string }; select?: unknown }) => {
        void select;
        const p = presets.find((x) => x.id === where.id && x.organizationId === where.organizationId);
        return p ? { ...p } : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const p = presets.find((x) => x.id === where.id)!;
        Object.assign(p, data);
        return { ...p };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const i = presets.findIndex((x) => x.id === where.id);
        const [removed] = presets.splice(i, 1);
        // model cascade: versions of the deleted preset go too
        for (let j = versions.length - 1; j >= 0; j--) if (versions[j].presetId === where.id) versions.splice(j, 1);
        return removed as unknown as Record<string, unknown>;
      },
    },
    cmsSectionPresetVersion: {
      findFirst: async ({ where, orderBy }: { where: { presetId?: string; id?: string }; orderBy?: { version: 'desc' } }) => {
        let rows = versions.filter((v) => (where.presetId === undefined || v.presetId === where.presetId) && (where.id === undefined || v.id === where.id));
        if (orderBy?.version === 'desc') rows = [...rows].sort((a, b) => b.version - a.version);
        return rows[0] ? { ...rows[0] } : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const presetId = data.presetId as string;
        const version = data.version as number;
        // Enforce @@unique([presetId, version]) — the race the retry rides. Prisma
        // reports the offending columns in meta.target; the retry keys off it.
        if (versions.some((v) => v.presetId === presetId && v.version === version)) {
          throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target: ['presetId', 'version'] } });
        }
        const row: Version = { id: `ver_${++vseq}`, presetId, version, props: data.props as Record<string, unknown>, changedBy: (data.changedBy as string) ?? null, changeNote: (data.changeNote as string) ?? null };
        versions.push(row);
        return { ...row };
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),
  };

  return { db, views, slots, presets, versions };
}

// ---- Blast radius -------------------------------------------------------

describe('getVariationBlastRadius', () => {
  it('counts DISTINCT pages (a variation used twice on one page is 1 page, 2 slots)', async () => {
    const { db } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      slots: [
        { id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' },
        { id: 's2', slotName: 'footer-hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' },
      ],
    });
    const br = await getVariationBlastRadius(db, 'org1', 'p1');
    expect(br.pageCount).toBe(1);
    expect(br.slotCount).toBe(2);
    expect(br.pages.map((p) => p.slotName).sort()).toEqual(['footer-hero', 'hero']);
  });

  it('lists every affected page across views', async () => {
    const { db } = makeDb({
      views: [
        { id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' },
        { id: 'vw2', route: '/wedding', title: 'Wedding', organizationId: 'org1' },
        { id: 'vw3', route: '/about', title: 'About', organizationId: 'org1' },
      ],
      slots: [
        { id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' },
        { id: 's2', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw2' },
        { id: 's3', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw3' },
      ],
    });
    const br = await getVariationBlastRadius(db, 'org1', 'p1');
    expect(br.pageCount).toBe(3);
    expect(br.pages.map((p) => p.route).sort()).toEqual(['/about', '/home', '/wedding']);
  });

  it('is org-scoped: a cross-org caller sees an empty blast radius (no leak)', async () => {
    const { db } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    const br = await getVariationBlastRadius(db, 'org2', 'p1');
    expect(br).toEqual({ presetId: 'p1', pageCount: 0, slotCount: 0, pages: [] });
  });

  it('an unused variation has pageCount 0 (no gate needed upstream)', async () => {
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }] });
    expect((await getVariationBlastRadius(db, 'org1', 'p1')).pageCount).toBe(0);
  });
});

// ---- World A: versioned edit -------------------------------------------

describe('createPresetVersion (World A)', () => {
  it('writes version N+1, repoints currentVersionId, and syncs preset.props', async () => {
    const { db, presets, versions } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'old', heading: 'Old' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old' }, changedBy: null, changeNote: null }],
    });
    const created = await createPresetVersion(db, 'org1', 'p1', {
      versionProps: { backgroundUrl: 'new' },
      presetProps: { backgroundUrl: 'new', heading: 'Old' },
      changeNote: 'darker bg',
    });
    expect(created.version).toBe(2);
    expect(created.props).toEqual({ backgroundUrl: 'new' });
    expect(presets[0].currentVersionId).toBe(created.id); // repointed
    expect(presets[0].props).toEqual({ backgroundUrl: 'new', heading: 'Old' }); // preview synced
    expect(versions).toHaveLength(2); // history appended, old version intact
    expect(versions[0].props).toEqual({ backgroundUrl: 'old' });
  });

  it('leaves preset.props untouched when presetProps is omitted', async () => {
    const { db, presets } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: { keep: 'me' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
    });
    await createPresetVersion(db, 'org1', 'p1', { versionProps: { backgroundUrl: 'x' } });
    expect(presets[0].props).toEqual({ keep: 'me' });
  });

  it('refuses a cross-org presetId with CMS_265 (not the infra code)', async () => {
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    await expect(createPresetVersion(db, 'org2', 'p1', { versionProps: {} })).rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_265'));
  });

  it('survives the version-number race: a P2002 collision retries against the winner', async () => {
    // First create() collides (simulating a concurrent edit that took version 2),
    // second attempt reads the settled max and mints version 3.
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
    });
    const realCreate = db.cmsSectionPresetVersion.create;
    let calls = 0;
    db.cmsSectionPresetVersion.create = async (args) => {
      calls++;
      if (calls === 1) {
        // Simulate the concurrent winner having committed version 2 first.
        versions.push({ id: 'ver_concurrent', presetId: 'p1', version: 2, props: {}, changedBy: null, changeNote: null });
        throw Object.assign(new Error('P2002'), { code: 'P2002', meta: { target: ['presetId', 'version'] } });
      }
      return realCreate(args);
    };
    const created = await createPresetVersion(db, 'org1', 'p1', { versionProps: { v: 'mine' } });
    expect(created.version).toBe(3); // read the settled max after the collision
    expect(calls).toBe(2);
  });

  it('a DUPLICATE-NAME conflict (P2002 on the name index) is NOT retried and propagates as a raw P2002 (route maps it to 409, not a wrapped 500)', async () => {
    // props+rename to a taken name throws P2002 on @@unique([sectionType,
    // organizationId, name]) — a deterministic caller conflict, NOT the
    // version-number race. It must NOT retry 3× (pointless) and must NOT be
    // wrapped as CMS_264/500 (the route needs the raw P2002 to answer 409 CMS_237).
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    let createCalls = 0;
    const realCreate = db.cmsSectionPresetVersion.create;
    db.cmsSectionPresetVersion.create = async (args) => { createCalls++; return realCreate(args); };
    db.cmsSectionPreset.update = async () => {
      throw Object.assign(new Error('Unique constraint failed on the fields: (`name`)'), {
        code: 'P2002', meta: { target: ['sectionType', 'organizationId', 'name'] },
      });
    };
    await expect(
      createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 }, presetMeta: { name: 'Taken' } }),
    ).rejects.toSatisfy((e: unknown) => (e as { code?: string })?.code === 'P2002'); // raw, unwrapped
    expect(createCalls).toBe(1); // deterministic clash — tried once, not 3×
  });

  it('recognizes the version race in Prisma\'s constraint-NAME string form of meta.target (retries)', async () => {
    // On PostgreSQL, Prisma often reports meta.target as the index NAME string
    // rather than the columns array. The discrimination must handle both shapes,
    // else a real version race in string form would propagate as a bogus 409.
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
    });
    const realCreate = db.cmsSectionPresetVersion.create;
    let calls = 0;
    db.cmsSectionPresetVersion.create = async (args) => {
      if (++calls === 1) {
        versions.push({ id: 'ver_concurrent', presetId: 'p1', version: 2, props: {}, changedBy: null, changeNote: null });
        throw Object.assign(new Error('P2002'), { code: 'P2002', meta: { target: 'CmsSectionPresetVersion_presetId_version_key' } });
      }
      return realCreate(args);
    };
    const created = await createPresetVersion(db, 'org1', 'p1', { versionProps: { v: 'mine' } });
    expect(created.version).toBe(3); // retried against the settled max
    expect(calls).toBe(2);
  });

  it('does NOT treat a P2002 on a column that merely CONTAINS "version" as the race — ARRAY form (exact element, not substring)', async () => {
    // A hypothetical future unique index on e.g. `conversionRate` must NOT be
    // misclassified as the version-number race — it is a deterministic conflict
    // that propagates raw (no 3× retry), same as a name clash.
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    let createCalls = 0;
    const realCreate = db.cmsSectionPresetVersion.create;
    db.cmsSectionPresetVersion.create = async (args) => { createCalls++; return realCreate(args); };
    db.cmsSectionPreset.update = async () => {
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target: ['conversionRate'] } });
    };
    await expect(createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 } }))
      .rejects.toSatisfy((e: unknown) => (e as { code?: string })?.code === 'P2002'); // raw, not retried/wrapped
    expect(createCalls).toBe(1);
  });

  it('does NOT treat a P2002 on a "version"-substring column as the race — STRING constraint-name form (underscore-bounded token, not substring)', async () => {
    // Pins the NEGATIVE half of the string branch: a Postgres constraint NAME like
    // `CmsSectionPreset_conversionRate_key` contains the substring "version" (inside
    // "conversion") but NOT the bounded `version` token. It must NOT be retried as
    // the version race. Regressing /(^|_)version(_|$)/ back to a naive .includes()
    // would misroute this to a pointless 3× retry + CMS_264/500 — this turns red.
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    let createCalls = 0;
    const realCreate = db.cmsSectionPresetVersion.create;
    db.cmsSectionPresetVersion.create = async (args) => { createCalls++; return realCreate(args); };
    db.cmsSectionPreset.update = async () => {
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target: 'CmsSectionPreset_conversionRate_key' } });
    };
    await expect(createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 } }))
      .rejects.toSatisfy((e: unknown) => (e as { code?: string })?.code === 'P2002'); // raw, not retried/wrapped
    expect(createCalls).toBe(1);
  });

  it('a row deleted mid-transaction (P2025 on the in-tx update) becomes CMS_265, not the infra 264', async () => {
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    db.cmsSectionPreset.update = async () => {
      throw Object.assign(new Error('Record to update not found'), { code: 'P2025' });
    };
    await expect(createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 } }))
      .rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_265'));
  });

  it('DEFENSE-IN-DEPTH: refuses a shared edit (in-tx count ≥1) whose ack does not match — CMS_262, no version written', async () => {
    const { db, versions } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    // 1 live-linked page; ack omitted → engine refuses even though the route
    // "should" have caught it. Removing the engine gate would let this write.
    await expect(createPresetVersion(db, 'org1', 'p1', { versionProps: { v: 1 } })).rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_262'));
    expect(versions).toHaveLength(1); // no new version
  });

  it('FLAG-OFF: enforceBlastRadius=false versions a SHARED variation without an ack (no drift, no gate)', async () => {
    // The off-flag edit path: currentVersion MUST stay in sync (so enabling the
    // feature later never renders a stale creation look), but the confirmation
    // gate does not apply (the UX is off). Removing the enforceBlastRadius guard
    // would refuse this (shared + no ack) and re-introduce the drift.
    const { db, presets, versions } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'old' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old' }, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    const created = await createPresetVersion(db, 'org1', 'p1', {
      versionProps: { backgroundUrl: 'edited-while-off' },
      presetProps: { backgroundUrl: 'edited-while-off' },
      enforceBlastRadius: false, // flag off — version but don't gate
    });
    expect(created.version).toBe(2); // versioned, not refused
    expect(presets[0].currentVersionId).toBe(created.id); // repointed — currentVersion now current
    expect(versions[1].props).toEqual({ backgroundUrl: 'edited-while-off' });
  });

  it('applies a shared edit when the ack matches the in-tx count', async () => {
    const { db, versions } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    const created = await createPresetVersion(db, 'org1', 'p1', { versionProps: { v: 2 }, acknowledgedBlastRadius: 1 });
    expect(created.version).toBe(2);
    expect(versions).toHaveLength(2);
  });

  it('writes name/description atomically with the version (presetMeta)', async () => {
    const { db, presets } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }],
    });
    await createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 }, presetMeta: { name: 'Bold Otter' } });
    expect(presets[0].name).toBe('Bold Otter');
    expect(presets[0].currentVersionId).toBeTruthy(); // repointed in the same tx
  });

  it('rejects a non-object versionProps up front (extract-ready input guard)', async () => {
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    // @ts-expect-error — deliberately wrong type to prove the runtime guard
    await expect(createPresetVersion(db, 'org1', 'p1', { versionProps: null })).rejects.toThrow(/versionProps must be a plain object/);
  });

  it('fires the version-created callback AFTER commit (ordering — not merely eventually)', async () => {
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }],
    });
    // ORDERING PROOF: flip txCommitted only when $transaction RESOLVES, and capture
    // that flag at the instant emitEvent fires. createPresetVersion calls emitEvent
    // OUTSIDE the transaction wrap, so txCommitted must be true here. Move the
    // callback back inside the tx callback (the #48.1 regression) and it would fire
    // while txCommitted is still false → committedAtEmit false → this test goes red.
    let txCommitted = false;
    const realTx = db.$transaction;
    db.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
      const result = await realTx(fn as never);
      txCommitted = true;
      return result;
    }) as typeof db.$transaction;

    let committedAtEmit: boolean | undefined;
    const emitEvent = vi.fn().mockImplementation(async () => { committedAtEmit = txCommitted; });

    await createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 }, changeNote: 'note' }, { emitEvent });
    expect(versions).toHaveLength(1); // committed
    expect(emitEvent).toHaveBeenCalledWith('cms.preset_version_created', { presetId: 'p1', version: 1, changeNote: 'note' });
    expect(committedAtEmit).toBe(true); // the callback fired STRICTLY AFTER the tx resolved
  });

  it('a THROWING post-commit callback does NOT fail the write — the committed version is returned', async () => {
    // The write already committed; a consumer emitEvent failure must not surface
    // as a write failure (which the route would 500, and a retry could mint a
    // DUPLICATE version). This actually MAKES emitEvent throw and asserts success.
    const emitEvent = vi.fn().mockRejectedValue(new Error('activity feed is down'));
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }],
    });
    const created = await createPresetVersion(db, 'org1', 'p1', { versionProps: { a: 1 } }, { emitEvent });
    expect(created.version).toBe(1);   // returned, not thrown
    expect(versions).toHaveLength(1);  // committed exactly once
    expect(emitEvent).toHaveBeenCalledTimes(1);
  });

  it('a THROWING post-commit callback does NOT fail the delete either', async () => {
    const emitEvent = vi.fn().mockRejectedValue(new Error('feed down'));
    const { db, presets } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
    });
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1', undefined, { emitEvent });
    expect(result.deletedPresetId).toBe('p1'); // succeeded, not thrown
    expect(presets).toHaveLength(0);           // committed
  });

  it('DISTINCT-page gate: 2 slots on ONE page count as 1 — ack 1 APPLIES (regression from slots.length would refuse)', async () => {
    const { db, versions } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }],
      slots: [
        { id: 's1', slotName: 'hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' },
        { id: 's2', slotName: 'footer-hero', component: 'hero-feature', content: {}, presetId: 'p1', props: null, viewId: 'vw1' },
      ],
    });
    // 2 slots, 1 distinct view → pageCount 1. ack 1 must APPLY. If the gate counted
    // slots.length (2) instead of distinct viewIds, ack 1 would wrongly refuse.
    const created = await createPresetVersion(db, 'org1', 'p1', { versionProps: { v: 2 }, acknowledgedBlastRadius: 1 });
    expect(created.version).toBe(2);
    expect(versions).toHaveLength(2);
  });
});

// ---- Inline-and-delete --------------------------------------------------

describe('inlineAndDeleteVariation', () => {
  it('bakes look⊕words into each slot props + clears presetId, THEN deletes the variation', async () => {
    const { db, slots, presets, versions } = makeDb({
      views: [
        { id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' },
        { id: 'vw2', route: '/about', title: 'About', organizationId: 'org1' },
      ],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'bg.jpg' }, changedBy: null, changeNote: null }],
      slots: [
        { id: 's1', slotName: 'hero', component: 'hero-feature', content: { heading: 'Home H' }, presetId: 'p1', props: null, viewId: 'vw1' },
        { id: 's2', slotName: 'hero', component: 'hero-feature', content: { heading: 'About H' }, presetId: 'p1', props: null, viewId: 'vw2' },
      ],
    });
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1', 2); // 2 pages acknowledged

    expect(result).toEqual({ deletedPresetId: 'p1', inlinedSlotCount: 2 });
    // Each slot now renders from props = look ⊕ its own words, presetId cleared.
    expect(slots[0].presetId).toBeNull();
    expect(slots[0].props).toEqual({ backgroundUrl: 'bg.jpg', heading: 'Home H' });
    expect(slots[1].props).toEqual({ backgroundUrl: 'bg.jpg', heading: 'About H' });
    // The variation and its history are gone (cascade).
    expect(presets).toHaveLength(0);
    expect(versions).toHaveLength(0);
  });

  it('refuses a cross-org presetId with CMS_265 and touches nothing', async () => {
    const { db, presets } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }] });
    await expect(inlineAndDeleteVariation(db, 'org2', 'p1')).rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_265'));
    expect(presets).toHaveLength(1); // untouched
  });

  it('DEFENSE-IN-DEPTH: refuses an in-use delete whose ack does not match — CMS_263, variation survives + slots intact', async () => {
    const { db, presets, slots } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'bg' }, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: { heading: 'H' }, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    // 1 live-linked page; ack omitted → engine refuses. Removing the gate deletes it.
    await expect(inlineAndDeleteVariation(db, 'org1', 'p1')).rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_263'));
    expect(presets).toHaveLength(1); // survives
    expect(slots[0].presetId).toBe('p1'); // still live-linked, not inlined
  });

  it('DELETE-RACE: a slot that live-links between the snapshot and the re-read IS inlined (not orphaned)', async () => {
    const { db, slots, presets } = makeDb({
      views: [
        { id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' },
        { id: 'vw2', route: '/wedding', title: 'Wedding', organizationId: 'org1' },
      ],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'bg' }, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: { heading: 'H1' }, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    // Simulate a concurrent views-PATCH link: right AFTER the snapshot findMany,
    // slot s2 live-links to p1. The bounded re-read loop must catch + inline it —
    // remove the loop (single pass) and s2 is left dangling → this fails.
    const realFindMany = db.cmsViewSlot.findMany;
    let calls = 0;
    db.cmsViewSlot.findMany = async (args) => {
      const res = await realFindMany(args);
      if (++calls === 1) {
        slots.push({ id: 's2', slotName: 'hero', component: 'hero-feature', content: { heading: 'H2' }, presetId: 'p1', props: null, viewId: 'vw2' });
      }
      return res;
    };
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1', 1); // ack = the snapshot count (1)
    expect(result.inlinedSlotCount).toBe(2); // BOTH inlined — the racer was caught
    expect(slots.find((s) => s.id === 's1')!.presetId).toBeNull();
    expect(slots.find((s) => s.id === 's2')!.presetId).toBeNull(); // inlined, not orphaned
    expect(slots.find((s) => s.id === 's2')!.props).toEqual({ backgroundUrl: 'bg', heading: 'H2' });
    expect(presets).toHaveLength(0);
  });

  it('OFF-FLAG (enforceBlastRadius=false): an in-use variation is INLINED then deleted — no gate, but no orphan/data-loss either', async () => {
    // The DELETE-side of the flag-transition-drift fix. An org that had the flag
    // ON (creating live-links) then OFF hits this path. A raw delete would orphan
    // the slot and lose the version-held look; instead it must STILL inline (bake
    // the look into slot.props) before deleting — just without requiring an ack.
    const { db, slots, presets } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'bg' }, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: { heading: 'H' }, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    // enforceBlastRadius=false, no ack — must NOT refuse (CMS_263) and must inline.
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1', undefined, undefined, false);
    expect(result.inlinedSlotCount).toBe(1);
    expect(slots[0].presetId).toBeNull();                                   // unlinked
    expect(slots[0].props).toEqual({ backgroundUrl: 'bg', heading: 'H' });  // look preserved, not lost
    expect(presets).toHaveLength(0);                                        // deleted
  });

  it('deletes an unused variation cleanly (0 slots inlined)', async () => {
    const { db, presets } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }], versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null }] });
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1');
    expect(result.inlinedSlotCount).toBe(0);
    expect(presets).toHaveLength(0);
  });

  // DEGRADE PROOF (variation-delete.ts:~145 `look = {}` fallback). Two triggers
  // reach it — a null currentVersionId, or a currentVersion whose props isn't an
  // object. Both are unreachable post-#37 backfill for a LIVE-LINKED slot (such a
  // preset never resolves in resolveVariationLooks, so its slots render from their
  // own props, not from a look), but the code path exists and MUST degrade to
  // words-only rather than throw. These tests exercise it directly so the fallback
  // is behavior-proven, not a comment: the delete succeeds, the slot is inlined
  // with its own words (no look baked in), and nothing crashes.
  it('DEGRADE: a currentVersionId-null preset SKIPS the version read and inlines words-only', async () => {
    const { db, slots, presets } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null, props: {} }], // no current version
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: { heading: 'H' }, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    // Pin the `if (preset.currentVersionId)` guard, not merely the words-only outcome:
    // spy the version read and assert it is NEVER issued when currentVersionId is null.
    // Delete the guard and the code runs findFirst({ id: null, presetId }) → spy called → red.
    const versionSpy = vi.spyOn(db.cmsSectionPresetVersion, 'findFirst');
    // 1 live-linked page → ack 1 matches the in-tx count (gate passes), so we reach
    // the look resolution: currentVersionId is null → the version read is skipped, look stays {}.
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1', 1);
    expect(versionSpy).not.toHaveBeenCalled();          // guard short-circuited the read
    expect(result.inlinedSlotCount).toBe(1);
    expect(slots[0].presetId).toBeNull();               // unlinked, not orphaned
    expect(slots[0].props).toEqual({ heading: 'H' });   // words-only — look degraded to {}
    expect(presets).toHaveLength(0);                     // deleted, no crash
  });

  it('DEGRADE: a currentVersion with non-object props also falls back to words-only (no throw)', async () => {
    const { db, slots, presets } = makeDb({
      views: [{ id: 'vw1', route: '/home', title: 'Home', organizationId: 'org1' }],
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1', props: {} }],
      // A malformed version row: props is a string, not an object → the
      // `typeof current.props === 'object'` guard is false → look stays {}.
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: 'corrupt' as unknown as Record<string, unknown>, changedBy: null, changeNote: null }],
      slots: [{ id: 's1', slotName: 'hero', component: 'hero-feature', content: { heading: 'H' }, presetId: 'p1', props: null, viewId: 'vw1' }],
    });
    const result = await inlineAndDeleteVariation(db, 'org1', 'p1', 1);
    expect(result.inlinedSlotCount).toBe(1);
    expect(slots[0].props).toEqual({ heading: 'H' }); // words-only — malformed look ignored, not spread
    expect(presets).toHaveLength(0);
  });
});
