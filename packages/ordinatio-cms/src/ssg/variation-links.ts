import { asCmsStorage } from '../storage/as-storage';
// ===========================================
// SECTION VARIATIONS V2 — LIVE-LINK RESOLUTION AT RENDER (World A)
// ===========================================
// A slot that live-links to a variation (CmsViewSlot.presetId set) renders that
// variation's CURRENT look, not a copy. This batch-resolves presetId → the
// variation's current-version LOOK (currentVersion.props) so buildPageData /
// buildPreviewPageData can set PageSlot.look (+ PageSlot.words = slot.content).
// The renderer's resolveSlotRenderProps (#37) keys off `look`, merging look⊕words.
//
// Batched (one preset query + one version query per page) — never N+1. A slot
// whose presetId no longer resolves (variation deleted out from under it, or a
// cross-org id that our org-scoped query drops) yields NO look, so that slot
// falls back to rendering from its OWN props — the #37 pre-live-link path.
// Nothing crashes: the worst case is the slot's own props, which for a slot that
// only ever rendered through a variation may be empty (an empty section) — never
// a thrown error, and never another org's content.
// ===========================================
// DEPENDS ON: (injected Prisma client — org-scoped)
// USED BY: ./builder (buildPageData), ./preview (buildPreviewPageData)
// ===========================================

interface VariationLinkClient {
  cmsSectionPreset: {
    findMany: (args: {
      where: { id: { in: string[] }; organizationId: string };
      select: { id: true; currentVersionId: true };
    }) => Promise<Array<{ id: string; currentVersionId: string | null }>>;
  };
  cmsSectionPresetVersion: {
    findMany: (args: {
      where: { id: { in: string[] } };
      select: { id: true; presetId: true; props: true };
    }) => Promise<Array<{ id: string; presetId: string; props: unknown }>>;
  };
}

/**
 * Resolve each presetId to its variation's current LOOK, org-scoped.
 * Returns a Map presetId → look (currentVersion.props). Presets not owned by the
 * org, or with no current version, or whose current version can't be read, are
 * simply absent from the map (caller falls back to slot.props for those).
 *
 * @param organizationId REQUIRED — presets are filtered by it; a cross-org
 *   presetId resolves to nothing, exactly like a deleted one.
 */
export async function resolveVariationLooks(
  db: unknown,
  organizationId: string,
  presetIds: Array<string | null | undefined>,
): Promise<Map<string, Record<string, unknown>>> {
  const looks = new Map<string, Record<string, unknown>>();

  const ids = [...new Set(presetIds.filter((id): id is string => typeof id === 'string' && id.length > 0))];
  if (ids.length === 0) return looks;

  const prisma: VariationLinkClient = asCmsStorage(db);

  const presets = await prisma.cmsSectionPreset.findMany({
    where: { id: { in: ids }, organizationId },
    select: { id: true, currentVersionId: true },
  });

  // Map the current-version id back to its owning preset — the belt that stops a
  // currentVersionId pointing at a version of a DIFFERENT preset from being
  // trusted (defence in depth; our own writes never do this).
  const currentVersionToPreset = new Map<string, string>();
  for (const preset of presets) {
    if (preset.currentVersionId) currentVersionToPreset.set(preset.currentVersionId, preset.id);
  }
  if (currentVersionToPreset.size === 0) return looks;

  const versions = await prisma.cmsSectionPresetVersion.findMany({
    where: { id: { in: [...currentVersionToPreset.keys()] } },
    select: { id: true, presetId: true, props: true },
  });

  for (const version of versions) {
    const ownerPresetId = currentVersionToPreset.get(version.id);
    // The version must belong to the preset that points at it (both the org-owned
    // preset's pointer AND the version's own presetId must agree).
    if (ownerPresetId && ownerPresetId === version.presetId && version.props && typeof version.props === 'object') {
      looks.set(version.presetId, version.props as Record<string, unknown>);
    }
  }

  return looks;
}
