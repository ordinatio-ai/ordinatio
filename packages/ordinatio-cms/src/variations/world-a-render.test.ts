// ===========================================
// TESTS: World A end-to-end — one edit updates every live-linked page (#38)
// ===========================================
// The load-bearing proof. Two DISTINCT pages (Home + Wedding) each have a slot
// live-linked to the SAME variation. A single createPresetVersion edit must make
// BOTH pages render the new look — with NO per-page change. Crosses the real
// seam: createPresetVersion → resolveVariationLooks (in buildPageData) → renderPage
// → resolveSlotRenderProps (#37) → the section renderer. Nothing is mocked between
// the edit and the rendered HTML.
// ===========================================

import { describe, it, expect } from 'vitest';
import '../templates/presets'; // register sections + templates so renderPage works
import { buildPageData } from '../ssg/builder';
import { buildPreviewPageData, type PreviewView } from '../ssg/preview';
import { renderPage } from '../templates/renderer';
import { createPresetVersion } from './variation-versions';

// A minimal stateful fake supporting exactly what buildPageData + createPresetVersion touch.
function makeWorldADb() {
  const org = 'org1';
  const versions: Array<{ id: string; presetId: string; version: number; props: Record<string, unknown> }> = [
    { id: 'ver_1', presetId: 'p1', version: 1, props: { backgroundUrl: 'https://cdn/BG-VERSION-ONE.jpg' } },
  ];
  const presets = [{ id: 'p1', organizationId: org, currentVersionId: 'ver_1', props: {} }];
  let vseq = versions.length;

  // Two published pages, each with one hero slot live-linked to variation p1,
  // each with its OWN per-page words (heading).
  const views: Record<string, { route: string; title: string; status: string; template: string; metadata: null; description: null; publishedAt: null; organizationId: string; slots: Array<Record<string, unknown>> }> = {
    '/home': {
      route: '/home', title: 'Home', status: 'VERIFIED', template: 'default', metadata: null, description: null, publishedAt: null, organizationId: org,
      slots: [{ slotName: 'hero', component: 'hero-feature', dataSource: null, props: null, presetId: 'p1', content: { heading: 'HOME PAGE HEADING' }, sortOrder: 0 }],
    },
    '/wedding': {
      route: '/wedding', title: 'Wedding', status: 'VERIFIED', template: 'default', metadata: null, description: null, publishedAt: null, organizationId: org,
      slots: [{ slotName: 'hero', component: 'hero-feature', dataSource: null, props: null, presetId: 'p1', content: { heading: 'WEDDING PAGE HEADING' }, sortOrder: 0 }],
    },
  };

  const model = {
    cmsView: {
      findUnique: async ({ where }: { where: { route_organizationId: { route: string; organizationId: string } } }) => {
        const v = views[where.route_organizationId.route];
        return v && v.organizationId === where.route_organizationId.organizationId ? v : null;
      },
    },
    cmsGlobalSection: { findMany: async () => [] },
    // The in-tx blast-radius count createPresetVersion now performs: distinct
    // views whose slots live-link to the preset (both pages reference p1 → 2).
    cmsViewSlot: {
      findMany: async ({ where }: { where: { presetId: string; view: { organizationId: string } } }) => {
        const out: Array<{ viewId: string }> = [];
        for (const [route, v] of Object.entries(views)) {
          if (v.organizationId !== where.view.organizationId) continue;
          for (const slot of v.slots) {
            if ((slot as Record<string, unknown>).presetId === where.presetId) out.push({ viewId: route });
          }
        }
        return out;
      },
    },
    cmsSectionPreset: {
      findMany: async ({ where }: { where: { id: { in: string[] }; organizationId: string } }) =>
        presets.filter((p) => where.id.in.includes(p.id) && p.organizationId === where.organizationId).map((p) => ({ id: p.id, currentVersionId: p.currentVersionId })),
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
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        versions.filter((v) => where.id.in.includes(v.id)).map((v) => ({ id: v.id, presetId: v.presetId, props: v.props })),
      findFirst: async ({ where, orderBy }: { where: { presetId?: string; id?: string }; orderBy?: { version: 'desc' } }) => {
        let rows = versions.filter((v) => (where.presetId === undefined || v.presetId === where.presetId) && (where.id === undefined || v.id === where.id));
        if (orderBy?.version === 'desc') rows = [...rows].sort((a, b) => b.version - a.version);
        return rows[0] ? { ...rows[0] } : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `ver_${++vseq}`, presetId: data.presetId as string, version: data.version as number, props: data.props as Record<string, unknown> };
        versions.push(row);
        return { ...row };
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(model),
  };

  return { model, org };
}

async function renderRoute(db: unknown, org: string, route: string): Promise<string> {
  const pageData = await buildPageData(db, route, org);
  if (!pageData) throw new Error(`no page data for ${route}`);
  return renderPage(pageData).html;
}

describe('World A — one variation edit updates every live-linked page', () => {
  it('both pages render the CURRENT variation look; a single edit moves BOTH, keeping per-page words', async () => {
    const { model, org } = makeWorldADb();

    // Before: both pages render version 1's look (the shared backgroundUrl) AND
    // each page's own words (its distinct heading).
    const home1 = await renderRoute(model, org, '/home');
    const wedding1 = await renderRoute(model, org, '/wedding');
    expect(home1).toContain('BG-VERSION-ONE');
    expect(wedding1).toContain('BG-VERSION-ONE');
    expect(home1).toContain('HOME PAGE HEADING');
    expect(wedding1).toContain('WEDDING PAGE HEADING');

    // ONE edit to the variation (World A) — new look, new version. It is shared
    // by 2 pages, so the edit acknowledges that blast radius (the in-tx gate).
    await createPresetVersion(model, org, 'p1', {
      versionProps: { backgroundUrl: 'https://cdn/BG-VERSION-TWO.jpg' },
      acknowledgedBlastRadius: 2,
    });

    // After: BOTH pages now render version 2's look from that single edit — no
    // per-page change was made — and each STILL shows its own words.
    const home2 = await renderRoute(model, org, '/home');
    const wedding2 = await renderRoute(model, org, '/wedding');
    expect(home2).toContain('BG-VERSION-TWO');
    expect(wedding2).toContain('BG-VERSION-TWO');
    expect(home2).not.toContain('BG-VERSION-ONE');
    expect(wedding2).not.toContain('BG-VERSION-ONE');
    expect(home2).toContain('HOME PAGE HEADING');
    expect(wedding2).toContain('WEDDING PAGE HEADING');
  });

  it('PREVIEW renders the live variation look too — the editor sees what the page will (World A)', async () => {
    // The editor preview is the render surface the owner actually touches
    // (buildPreviewPageData → renderPage). A live-linked slot must resolve its
    // variation's current look here exactly like the published build, not fall
    // back to its (null) props. Uses the same fake db (preset + version rows).
    const { model, org } = makeWorldADb();
    const previewView: PreviewView = {
      route: '/home', title: 'Home', description: null, template: 'default', metadata: null, publishedAt: null,
      organizationId: org,
      slots: [{ slotName: 'hero', component: 'hero-feature', dataSource: null, props: null, sortOrder: 0, presetId: 'p1', content: { heading: 'PREVIEW HEADING' } }],
    };
    const html = renderPage(await buildPreviewPageData(model, previewView)).html;
    expect(html).toContain('BG-VERSION-ONE');     // the variation's current look
    expect(html).toContain('PREVIEW HEADING');     // the slot's own words
  });

  it('WYSIWYG PARITY: published buildPageData puts the merged look on `data` too (matches preview for ctx.data-only sections)', async () => {
    // A section that reads ctx.data ONLY (no ?? ctx.props) must render the look
    // on the PUBLISHED build exactly as in the editor preview. buildPreviewPageData
    // sets data = merged for a dataSource-less live-linked slot; buildPageData now
    // does the same, so preview never lies about the published result (Rule 11).
    const { model, org } = makeWorldADb();
    const published = await buildPageData(model, '/home', org);
    const hero = published!.slots.find((s) => s.component === 'hero-feature')!;
    expect(hero.data).toMatchObject({ backgroundUrl: expect.stringContaining('BG-VERSION-ONE'), heading: 'HOME PAGE HEADING' });
    expect(hero.look).toMatchObject({ backgroundUrl: expect.stringContaining('BG-VERSION-ONE') });
  });

  it('FLAG-TRANSITION: an edit made while the gate is off is NOT lost — the CURRENT look renders, not the creation look', async () => {
    // The flag-drift fix: an off-flag look edit (enforceBlastRadius=false, no ack)
    // still versions + repoints currentVersion. When the feature is later enabled
    // and a slot live-links, the render reads currentVersion.props — which must be
    // the EDITED look, not the stale original-creation look. Removing the
    // always-version behavior would render BG-VERSION-ONE here.
    const { model, org } = makeWorldADb();
    await createPresetVersion(model, org, 'p1', {
      versionProps: { backgroundUrl: 'https://cdn/BG-EDITED-WHILE-GATE-OFF.jpg' },
      enforceBlastRadius: false, // simulate the flag-off edit path
    });
    const home = await renderRoute(model, org, '/home');
    expect(home).toContain('BG-EDITED-WHILE-GATE-OFF'); // the current look
    expect(home).not.toContain('BG-VERSION-ONE');       // NOT the creation-time look
  });

  it('a slot with no presetId is unaffected by the variation (renders from its own props)', async () => {
    const { model, org } = makeWorldADb();
    // Swap /home's slot to a plain props slot (no live-link).
    const homeView = await model.cmsView.findUnique({ where: { route_organizationId: { route: '/home', organizationId: org } } });
    (homeView!.slots[0] as Record<string, unknown>).presetId = null;
    (homeView!.slots[0] as Record<string, unknown>).props = { backgroundUrl: 'https://cdn/OWN-PROPS-BG.jpg', heading: 'OWN PROPS HEADING' };

    const html = await renderRoute(model, org, '/home');
    expect(html).toContain('OWN-PROPS-BG');
    expect(html).toContain('OWN PROPS HEADING');
    expect(html).not.toContain('BG-VERSION-ONE'); // the variation look does not leak in
  });
});
