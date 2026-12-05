// The engine's own `default` template: a plain landing-page recipe in the
// neutral theme. A theme replaces it with its own `default`; this one exists
// so the engine renders something sensible with no site theme at all.

import type { TemplateDefinition } from '../types';
import { LAUNCH_COLLECTION_SLUG } from '../registry';
import { DEFAULT_THEME } from '../theme';
import { standardDocumentWrapper } from './document-wrapper';

export const neutralDefaultTemplate: TemplateDefinition = {
  id: 'default',
  name: 'Default',
  description: 'Plain landing page — navigation, hero, features, call to action, footer',
  category: 'landing',
  collection: LAUNCH_COLLECTION_SLUG,
  defaultSections: [
    { slotName: 'navigation', component: 'navigation', expectedDataSource: 'static', required: true },
    { slotName: 'hero', component: 'hero-fullscreen', expectedDataSource: 'static', required: true },
    { slotName: 'features', component: 'features-alternating', expectedDataSource: 'static', required: true },
    { slotName: 'cta', component: 'cta-centered', expectedDataSource: 'static', required: true },
    { slotName: 'footer', component: 'footer', expectedDataSource: 'static', required: true },
  ],
  defaultTheme: DEFAULT_THEME,
  gallery: {
    thumbnailSvg: '',
    tagline: '',
    tags: [],
    includedSections: [],
    suggestedColorSchemes: [],
  },
  documentWrapper: standardDocumentWrapper,
};

// no-test-ok — declarative data only; rendered end to end by the theme suite.
