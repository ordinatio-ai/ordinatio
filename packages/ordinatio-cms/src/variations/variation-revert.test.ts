// ===========================================
// TESTS: variation-revert — revert a variation to a previous version (World A)
// ===========================================
// Drives revertPresetToVersion against a stateful fake that models the WHOLE
// flow — preset + immutable version history + live-linked view slots + the write
// transaction — because revert delegates the write to the REAL createPresetVersion
// (not a stub). So these tests prove the end-to-end behavior, including the
// World-A property that ONE revert moves EVERY live-linked page, not a mock of it.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { revertPresetToVersion } from './variation-revert';
import { hasCmsRef } from '../errors';

// ---- Stateful fake (models preset + version history + slots + $transaction) --

interface View { id: string; organizationId: string }
interface Slot { id: string; presetId: string | null; viewId: string }
interface Preset { id: string; sectionType: string; organizationId: string; currentVersionId: string | null; props: Record<string, unknown> }
interface Version { id: string; presetId: string; version: number; props: Record<string, unknown>; changedBy: string | null; changeNote: string | null }

function makeDb(seed: { views?: View[]; slots?: Slot[]; presets?: Preset[]; versions?: Version[] }) {
  const views = (seed.views ?? []).map((v) => ({ ...v }));
  const slots = (seed.slots ?? []).map((s) => ({ ...s }));
  const presets = (seed.presets ?? []).map((p) => ({ ...p }));
  const versions = (seed.versions ?? []).map((v) => ({ ...v }));
  let vseq = versions.length;
  const viewById = (id: string) => views.find((v) => v.id === id);

  const db = {
    cmsViewSlot: {
      // The in-tx blast-radius count — org-scoped through the view relation.
      findMany: async ({ where }: { where: { presetId: string; view: { organizationId: string } } }) =>
        slots
          .filter((s) => s.presetId === where.presetId && viewById(s.viewId)?.organizationId === where.view.organizationId)
          .map((s) => ({ viewId: s.viewId })),
    },
    cmsSectionPreset: {
      findFirst: async ({ where }: { where: { id: string; organizationId: string } }) => {
        const p = presets.find((x) => x.id === where.id && x.organizationId === where.organizationId);
        return p ? { ...p } : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const p = presets.find((x) => x.id === where.id)!;
        Object.assign(p, data);
        return { ...p };
      },
    },
    cmsSectionPresetVersion: {
      findFirst: async ({ where, orderBy }: { where: { presetId?: string; version?: number }; orderBy?: { version: 'desc' } }) => {
        let rows = versions.filter(
          (v) => (where.presetId === undefined || v.presetId === where.presetId) && (where.version === undefined || v.version === where.version),
        );
        if (orderBy?.version === 'desc') rows = [...rows].sort((a, b) => b.version - a.version);
        return rows[0] ? { ...rows[0] } : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const presetId = data.presetId as string;
        const version = data.version as number;
        if (versions.some((v) => v.presetId === presetId && v.version === version)) {
          throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target: ['presetId', 'version'] } });
        }
        const row: Version = {
          id: `ver_${++vseq}`, presetId, version,
          props: data.props as Record<string, unknown>,
          changedBy: (data.changedBy as string) ?? null,
          changeNote: (data.changeNote as string) ?? null,
        };
        versions.push(row);
        return { ...row };
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),
  };

  /** Resolve a view's LIVE look exactly as the renderer does: through the
   *  preset's currentVersionId → that version's props. This is what "World A"
   *  means, and what a revert must move for EVERY page at once. */
  const liveLookForView = (viewId: string): Record<string, unknown> | null => {
    const slot = slots.find((s) => s.viewId === viewId && s.presetId != null);
    if (!slot) return null;
    const preset = presets.find((p) => p.id === slot.presetId)!;
    const cur = versions.find((v) => v.id === preset.currentVersionId);
    return cur ? cur.props : null;
  };

  return { db, views, slots, presets, versions, liveLookForView };
}

const HERO = 'hero-feature'; // look: [backgroundUrl]; words: heading/subheading/eyebrow/siteName/ctaText/ctaUrl

describe('revertPresetToVersion — World A undo', () => {
  it('ONE revert moves EVERY live-linked page to the reverted look (the World-A proof)', async () => {
    // A variation used on TWO different pages (vw1, vw2). v1 look = old bg,
    // v3 (current) = new bg. Revert to v1 → both pages must render the old bg
    // from a SINGLE revert, because the revert repoints currentVersionId and
    // both slots resolve their look through it (no per-page copies).
    const { db, presets, versions, liveLookForView } = makeDb({
      views: [{ id: 'vw1', organizationId: 'org1' }, { id: 'vw2', organizationId: 'org1' }],
      slots: [
        { id: 's1', presetId: 'p1', viewId: 'vw1' },
        { id: 's2', presetId: 'p1', viewId: 'vw2' },
      ],
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_3', props: { backgroundUrl: 'new-bg', heading: 'Now' } }],
      versions: [
        { id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old-bg' }, changedBy: null, changeNote: null },
        { id: 'ver_2', presetId: 'p1', version: 2, props: { backgroundUrl: 'mid-bg' }, changedBy: null, changeNote: null },
        { id: 'ver_3', presetId: 'p1', version: 3, props: { backgroundUrl: 'new-bg' }, changedBy: null, changeNote: null },
      ],
    });

    // BEFORE: both pages show the current (new) look.
    expect(liveLookForView('vw1')).toEqual({ backgroundUrl: 'new-bg' });
    expect(liveLookForView('vw2')).toEqual({ backgroundUrl: 'new-bg' });

    const created = await revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 2 });

    // A NEW version was written forward (history is append-only — v1 is untouched,
    // a v4 carries the reverted look). currentVersionId repoints to it.
    expect(created.version).toBe(4);
    expect(created.props).toEqual({ backgroundUrl: 'old-bg' });
    expect(versions).toHaveLength(4);
    expect(presets[0].currentVersionId).toBe(created.id);

    // AFTER: BOTH pages render the reverted look — from the ONE revert.
    expect(liveLookForView('vw1')).toEqual({ backgroundUrl: 'old-bg' });
    expect(liveLookForView('vw2')).toEqual({ backgroundUrl: 'old-bg' });
    // The change note records the source version.
    expect(created.changeNote).toBe('Reverted to version 1');
  });

  it('rebuilds the gallery blob as reverted-look + CURRENT words (a version snapshots the LOOK only)', async () => {
    // preset.props (gallery preview) carries look + example words; the version
    // stores only the look. Reverting restores the look but must keep the
    // variation's current example words (design rule 4 — words are per-page,
    // never versioned). So preset.props becomes old-look + current-words.
    const { db, presets } = makeDb({
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_2', props: { backgroundUrl: 'new-bg', heading: 'Current Heading', subheading: 'Current Sub' } }],
      versions: [
        { id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old-bg' }, changedBy: null, changeNote: null },
        { id: 'ver_2', presetId: 'p1', version: 2, props: { backgroundUrl: 'new-bg' }, changedBy: null, changeNote: null },
      ],
    });

    await revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 0 });

    // Gallery preview blob: reverted LOOK (old-bg) + the CURRENT words (kept).
    expect(presets[0].props).toEqual({ backgroundUrl: 'old-bg', heading: 'Current Heading', subheading: 'Current Sub' });
  });

  it('refuses a shared revert whose ack does not match the page count — CMS_262, and writes NO version', async () => {
    // Two live-linked pages → pageCount 2. Ack of 1 is stale → refused, and the
    // refusal must leave history and currentVersionId completely untouched.
    const { db, versions, presets } = makeDb({
      views: [{ id: 'vw1', organizationId: 'org1' }, { id: 'vw2', organizationId: 'org1' }],
      slots: [{ id: 's1', presetId: 'p1', viewId: 'vw1' }, { id: 's2', presetId: 'p1', viewId: 'vw2' }],
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_2', props: { backgroundUrl: 'new-bg' } }],
      versions: [
        { id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old-bg' }, changedBy: null, changeNote: null },
        { id: 'ver_2', presetId: 'p1', version: 2, props: { backgroundUrl: 'new-bg' }, changedBy: null, changeNote: null },
      ],
    });

    await expect(revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 1 }))
      .rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_262'));

    // No version written; currentVersionId unchanged — the refusal is total.
    expect(versions).toHaveLength(2);
    expect(presets[0].currentVersionId).toBe('ver_2');
  });

  it('applies a shared revert once the ack matches the page count', async () => {
    const { db, versions } = makeDb({
      views: [{ id: 'vw1', organizationId: 'org1' }, { id: 'vw2', organizationId: 'org1' }],
      slots: [{ id: 's1', presetId: 'p1', viewId: 'vw1' }, { id: 's2', presetId: 'p1', viewId: 'vw2' }],
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_2', props: { backgroundUrl: 'new-bg' } }],
      versions: [
        { id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old-bg' }, changedBy: null, changeNote: null },
        { id: 'ver_2', presetId: 'p1', version: 2, props: { backgroundUrl: 'new-bg' }, changedBy: null, changeNote: null },
      ],
    });
    const created = await revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 2 });
    expect(created.props).toEqual({ backgroundUrl: 'old-bg' });
    expect(versions).toHaveLength(3);
  });

  it('off-flag (enforceBlastRadius:false) reverts a shared variation with NO ack and NO gate', async () => {
    const { db, versions } = makeDb({
      views: [{ id: 'vw1', organizationId: 'org1' }, { id: 'vw2', organizationId: 'org1' }],
      slots: [{ id: 's1', presetId: 'p1', viewId: 'vw1' }, { id: 's2', presetId: 'p1', viewId: 'vw2' }],
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'new-bg' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old-bg' }, changedBy: null, changeNote: null }],
    });
    const created = await revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, enforceBlastRadius: false });
    expect(created.version).toBe(2);
    expect(versions).toHaveLength(2);
  });

  it('a target version that does not exist is CMS_270 — distinct from CMS_265, and writes NO version', async () => {
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'x' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'x' }, changedBy: null, changeNote: null }],
    });
    await expect(revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 99, acknowledgedBlastRadius: 0 }))
      .rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_270'));
    expect(versions).toHaveLength(1);
  });

  it('a target version whose stored props is not a plain object is CMS_270 (corrupt history), writes NO version', async () => {
    // The registry advertises this branch ("or that version's stored props is not
    // a plain object"); prove it fires rather than passing a bad look to the write.
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'x' } }],
      versions: [
        { id: 'ver_1', presetId: 'p1', version: 1, props: (['not', 'an', 'object'] as unknown) as Record<string, unknown>, changedBy: null, changeNote: null },
      ],
    });
    await expect(revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 0 }))
      .rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_270'));
    expect(versions).toHaveLength(1);
  });

  it('a cross-org presetId is CMS_265 (variation not found), never CMS_270 — no version-existence leak', async () => {
    const { db } = makeDb({
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'x' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'x' }, changedBy: null, changeNote: null }],
    });
    // Wrong org: the preset check fails FIRST (CMS_265), so a cross-org caller
    // cannot probe whether version 1 exists via a CMS_270-vs-CMS_265 distinction.
    await expect(revertPresetToVersion(db, 'org2', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 0 }))
      .rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_265'));
  });

  it('survives a version-number race (P2002) — the revert re-runs and commits a distinct number', async () => {
    // Inherited from createPresetVersion, re-proven end-to-end through revert: a
    // concurrent writer takes the number first, the retry re-reads max and wins.
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'x' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'x' }, changedBy: null, changeNote: null }],
    });
    const realCreate = db.cmsSectionPresetVersion.create;
    let firstTry = true;
    db.cmsSectionPresetVersion.create = async (args) => {
      if (firstTry) {
        firstTry = false;
        // A rival commits version 2 first, then our create collides on it.
        versions.push({ id: 'rival', presetId: 'p1', version: 2, props: { backgroundUrl: 'rival' }, changedBy: null, changeNote: null });
      }
      return realCreate(args);
    };
    const created = await revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 0 });
    expect(created.version).toBe(3); // re-read past the rival's 2
  });

  it('a post-commit callback that throws does NOT fail the committed revert (callback isolation)', async () => {
    const { db, versions } = makeDb({
      presets: [{ id: 'p1', sectionType: HERO, organizationId: 'org1', currentVersionId: 'ver_1', props: { backgroundUrl: 'x' } }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'x' }, changedBy: null, changeNote: null }],
    });
    const emitEvent = vi.fn().mockRejectedValue(new Error('activity feed down'));
    const created = await revertPresetToVersion(db, 'org1', 'p1', { targetVersion: 1, acknowledgedBlastRadius: 0 }, { emitEvent });
    // The revert committed and returned normally despite the throwing sink.
    expect(created.version).toBe(2);
    expect(versions).toHaveLength(2);
    expect(emitEvent).toHaveBeenCalledWith('cms.preset_version_created', expect.objectContaining({ presetId: 'p1', version: 2 }));
  });
});
