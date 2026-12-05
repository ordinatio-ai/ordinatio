// ===========================================
// TESTS: a slot's presetId link reaches the rendered page
// ===========================================
// The page editor can set a slot's presetId (proven through the real PATCH in
// pages/[id]/page.test.tsx). This file proves the other half: once presetId is
// set, the real render pipeline (buildPageData, resolveVariationLooks,
// resolveSlotRenderProps, the real hero-split renderer) applies the variation's
// animation class, with nothing mocked between the link and the HTML. It uses a
// section that has an animation setting instead of hero-feature.
// ===========================================

import { describe, it, expect } from 'vitest';
import '../templates/presets'; // register sections + templates so renderPage works
import { buildPageData } from '../ssg/builder';
import { renderPage } from '../templates/renderer';

function makeReachabilityDb(slotOverrides: Record<string, unknown> = {}) {
  const org = 'org1';
  const versions = [
    { id: 'ver_1', presetId: 'preset_1', version: 1, props: { animation: 'fade-up' } },
  ];
  const presets = [{ id: 'preset_1', organizationId: org, currentVersionId: 'ver_1' }];

  const view = {
    route: '/home', title: 'Home', status: 'VERIFIED', template: 'default',
    metadata: null, description: null, publishedAt: null, organizationId: org,
    slots: [{
      slotName: 'hero', component: 'hero-split', dataSource: null, props: null,
      presetId: 'preset_1', content: { heading: 'Real Page Heading' }, sortOrder: 0,
      ...slotOverrides,
    }],
  };

  const model = {
    cmsView: {
      findUnique: async ({ where }: { where: { route_organizationId: { route: string; organizationId: string } } }) =>
        (view.route === where.route_organizationId.route && view.organizationId === where.route_organizationId.organizationId) ? view : null,
    },
    cmsGlobalSection: { findMany: async () => [] },
    cmsSectionPreset: {
      findMany: async ({ where }: { where: { id: { in: string[] }; organizationId: string } }) =>
        presets.filter((p) => where.id.in.includes(p.id) && p.organizationId === where.organizationId).map((p) => ({ id: p.id, currentVersionId: p.currentVersionId })),
    },
    cmsSectionPresetVersion: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        versions.filter((v) => where.id.in.includes(v.id)).map((v) => ({ id: v.id, presetId: v.presetId, props: v.props })),
    },
  };

  return { model, org };
}

async function renderHome(model: unknown, org: string): Promise<string> {
  const pageData = await buildPageData(model, '/home', org);
  if (!pageData) throw new Error('no page data for /home');
  return renderPage(pageData).html;
}

describe('Task #104 — presetId link makes Task #102\'s animation field actually render', () => {
  it('a slot linked to a preset whose current version has animation:"fade-up" renders the real ocms-fade-up class on the hero-split text element', async () => {
    const { model, org } = makeReachabilityDb();
    const html = await renderHome(model, org);
    // The exact selector Task #102's own smoke suite asserts against
    // (entrance-animation-generation.smoke.spec.ts) — proves the class
    // lands on the right element, not just somewhere in the document.
    const textElementMatch = html.match(/<[^>]*class="[^"]*ocms-hero-split__text[^"]*"[^>]*>/);
    expect(textElementMatch).toBeTruthy();
    expect(textElementMatch![0]).toContain('ocms-fade-up');
  });

  it('the slot\'s own per-page words (CmsViewSlot.content) still render alongside the linked look — words are per-page, not part of the shared variation', async () => {
    const { model, org } = makeReachabilityDb();
    const html = await renderHome(model, org);
    expect(html).toContain('Real Page Heading');
  });

  it('REGRESSION GUARD — a real dataSource.config left UNCLEARED on a linked slot silently overrides the variation\'s words forever (this is exactly why use-slot-patch.ts\'s linkPreset sends data:{} alongside presetId, not presetId alone)', async () => {
    const { model, org } = makeReachabilityDb({
      dataSource: { type: 'static', config: { heading: 'Old Unlinked Heading' } },
      content: { heading: 'Variation Words' },
    });
    const html = await renderHome(model, org);
    // A real (non-empty) dataSource always wins over the look+words merge in
    // ssg/builder.ts's `data ?? (look ? mergeLookWords(...) : ...)` — proves
    // the mechanism the linkPreset fix above depends on, not a hypothetical.
    expect(html).toContain('Old Unlinked Heading');
    expect(html).not.toContain('Variation Words');
  });

  it('the FIX: dataSource:{type:"static",config:{}} (what linkPreset\'s data:{} PATCH produces) resolves to null via the documented shadowing rule, so the variation\'s words genuinely apply — proves use-slot-patch.ts\'s linkPreset fix actually works end to end', async () => {
    const { model, org } = makeReachabilityDb({
      dataSource: { type: 'static', config: {} },
      content: { heading: 'Variation Words' },
    });
    const html = await renderHome(model, org);
    expect(html).toContain('Variation Words');
  });

  it('a slot with NO presetId renders unaffected by any preset in the org — confirms the reachability fix is additive, not a behavior change for unlinked slots', async () => {
    const { model, org } = makeReachabilityDb({
      presetId: null,
      dataSource: { type: 'static', config: { heading: 'Independent Heading' } },
      content: null,
    });
    const html = await renderHome(model, org);
    expect(html).toContain('Independent Heading');
    const textElementMatch = html.match(/<[^>]*class="[^"]*ocms-hero-split__text[^"]*"[^>]*>/);
    expect(textElementMatch![0]).not.toContain('ocms-fade-up');
    expect(textElementMatch![0]).toContain('ocms-anim-none');
  });
});
