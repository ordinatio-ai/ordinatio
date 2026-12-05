// ===========================================
// TESTS: variation-history — list a variation's versions (org-scoped)
// ===========================================
// listPresetVersions is read-only; the fake models just the two reads it makes
// (org-scoped preset lookup, then the version list) so the org boundary and the
// newest-first + isCurrent shaping are proven, not grepped.
// ===========================================

import { describe, it, expect } from 'vitest';
import { listPresetVersions, HISTORY_PAGE_SIZE } from './variation-history';
import { hasCmsRef } from '../errors';

interface Preset { id: string; organizationId: string; currentVersionId: string | null }
interface Version { id: string; presetId: string; version: number; props: Record<string, unknown>; changedBy: string | null; changeNote: string | null; createdAt: Date }

function makeDb(seed: { presets?: Preset[]; versions?: Version[] }) {
  const presets = (seed.presets ?? []).map((p) => ({ ...p }));
  const versions = (seed.versions ?? []).map((v) => ({ ...v }));
  const calls: { presetWhere?: unknown; versionWhere?: unknown; take?: number } = {};
  const db = {
    cmsSectionPreset: {
      findFirst: async ({ where }: { where: { id: string; organizationId: string } }) => {
        calls.presetWhere = where;
        const p = presets.find((x) => x.id === where.id && x.organizationId === where.organizationId);
        return p ? { id: p.id, currentVersionId: p.currentVersionId } : null;
      },
    },
    cmsSectionPresetVersion: {
      findMany: async ({ where, orderBy, take }: { where: { presetId: string }; orderBy: { version: 'desc' }; take: number }) => {
        calls.versionWhere = where;
        calls.take = take;
        let rows = versions.filter((v) => v.presetId === where.presetId);
        if (orderBy?.version === 'desc') rows = [...rows].sort((a, b) => b.version - a.version);
        rows = rows.slice(0, take); // model Prisma's take (newest-first already sorted)
        // Metadata only — the select no longer includes props (the drawer lists,
        // it does not preview every version), so the fake mirrors that shape.
        return rows.map((v) => ({ id: v.id, version: v.version, changedBy: v.changedBy, changeNote: v.changeNote, createdAt: v.createdAt }));
      },
    },
  };
  return { db, calls };
}

const T0 = new Date('2026-07-22T10:00:00Z');
const T1 = new Date('2026-07-22T11:00:00Z');

describe('listPresetVersions', () => {
  it('returns versions NEWEST-first as metadata (no look blob), with the live one flagged isCurrent', async () => {
    const { db } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_2' }],
      versions: [
        { id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'old' }, changedBy: 'u1', changeNote: 'first', createdAt: T0 },
        { id: 'ver_2', presetId: 'p1', version: 2, props: { backgroundUrl: 'new' }, changedBy: 'u2', changeNote: 'edited', createdAt: T1 },
      ],
    });
    const list = await listPresetVersions(db, 'org1', 'p1');

    expect(list.map((v) => v.version)).toEqual([2, 1]); // newest first
    // Metadata only — version/who/when/note/isCurrent, deliberately NOT props.
    expect(list[0]).toEqual({ id: 'ver_2', version: 2, changedBy: 'u2', changeNote: 'edited', createdAt: T1, isCurrent: true });
    expect(list[1].isCurrent).toBe(false);
    expect('props' in list[0]).toBe(false);
  });

  it('is ORG-SCOPED — a cross-org presetId is CMS_265 (404), never another org\'s history', async () => {
    const { db, calls } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: 'ver_1' }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null, createdAt: T0 }],
    });
    await expect(listPresetVersions(db, 'org2', 'p1')).rejects.toSatisfy((e: unknown) => hasCmsRef(e, 'CMS_265'));
    // The preset lookup carried the caller's org — the boundary is the query,
    // not a post-filter — and no version query ran once the preset missed.
    expect(calls.presetWhere).toEqual({ id: 'p1', organizationId: 'org2' });
    expect(calls.versionWhere).toBeUndefined();
  });

  it('caps the query at HISTORY_PAGE_SIZE (newest-first) — append-only history cannot grow the response unbounded', async () => {
    const many = Array.from({ length: HISTORY_PAGE_SIZE + 25 }, (_, i) => ({
      id: `ver_${i + 1}`, presetId: 'p1', version: i + 1, props: {}, changedBy: null, changeNote: null, createdAt: T0,
    }));
    const { db, calls } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: `ver_${many.length}` }], versions: many });
    const list = await listPresetVersions(db, 'org1', 'p1');
    // The take is hardcoded to the cap — the query never asks the DB for more.
    expect(calls.take).toBe(HISTORY_PAGE_SIZE);
    expect(list).toHaveLength(HISTORY_PAGE_SIZE);
    // Newest-first: the very latest version is first, and the cap drops the OLDEST.
    expect(list[0].version).toBe(many.length);
    expect(list.some((v) => v.version === 1)).toBe(false);
  });

  it('a preset with no versions yet returns an empty list (not an error)', async () => {
    const { db } = makeDb({ presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null }], versions: [] });
    expect(await listPresetVersions(db, 'org1', 'p1')).toEqual([]);
  });

  it('flags isCurrent=false for every row when currentVersionId points nowhere (un-backfilled)', async () => {
    const { db } = makeDb({
      presets: [{ id: 'p1', organizationId: 'org1', currentVersionId: null }],
      versions: [{ id: 'ver_1', presetId: 'p1', version: 1, props: {}, changedBy: null, changeNote: null, createdAt: T0 }],
    });
    const list = await listPresetVersions(db, 'org1', 'p1');
    expect(list).toHaveLength(1);
    expect(list[0].isCurrent).toBe(false);
  });
});
