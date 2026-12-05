// Shared setup for the tests of adding, reordering and removing sections.

import '../templates/presets';
import { registerTemplate } from '../templates/registry';
import type { TemplateDefinition } from '../templates/types';
import { asCmsStorage } from '../storage/as-storage';
import type { CmsAccess } from './host';

export const REQUIRED_TEMPLATE = 'slot-tests-required';

registerTemplate({
  id: REQUIRED_TEMPLATE, name: 'Required', description: 'x', category: 'landing', collection: 'c',
  defaultSections: [
    { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
    { slotName: 'faq', component: 'faq-feature', expectedDataSource: 'static', required: true },
  ],
  defaultTheme: {
    colors: { primary: '#000', secondary: '#000', accent: '#000', background: '#fff', surface: '#fff', text: '#000', textMuted: '#555' },
    typography: { headingFont: 's', bodyFont: 's', baseSize: '16px', scale: 1.25 },
    spacing: { sectionPadding: '4rem', containerMax: '1200px', borderRadius: '8px' },
    effects: { frosted: false, parallax: false, scrollReveal: false },
  },
  gallery: { thumbnailSvg: '', tagline: '', tags: [], includedSections: [], suggestedColorSchemes: [] },
  documentWrapper: content => content,
} as TemplateDefinition);

export interface SlotRow { id: string; slotName: string; component: string; sortOrder: number; presetId: string | null; dataSource: unknown }
export interface PageRow { id: string; route: string; updatedAt: Date; slots: SlotRow[] }

export function page(access: CmsAccess, slots: Array<[string, string]>, overrides: Record<string, unknown> = {}) {
  const storage = asCmsStorage(access.storage);
  // cms-org-scoping-gate: ok — test setup; each test names the site of the page it creates, including other sites' pages.
  return storage.cmsView.create<PageRow>({
    data: {
      title: 'Page', route: '/about', template: 'basic', status: 'DRAFT', organizationId: access.organizationId,
      slots: { create: slots.map(([slotName, component], sortOrder) => ({ slotName, component, sortOrder })) },
      ...overrides,
    },
    include: { slots: { orderBy: { sortOrder: 'asc' } } },
  });
}

export const answer = async (response: Response) => (await response.json()) as Record<string, any>;

export function stored(access: CmsAccess, id: string) {
  const storage = asCmsStorage(access.storage);
  // cms-org-scoping-gate: ok — test inspection by id, across sites, to prove another site's page was left untouched.
  return storage.cmsView.findFirst<PageRow>({ where: { id }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
}

export const requestTo = (method: string, id: string, body: unknown) =>
  new Request(`https://example.test/api/cms/views/${id}/slots`, { method, body: typeof body === 'string' ? body : JSON.stringify(body) });

// no-test-ok — test support, exercised by the tests of the three handlers.
