// ===========================================
// HUB PAGE TEMPLATE
// ===========================================
// A hub page IS the sales/category page for its topic —
// not a waystation that forwards attention elsewhere. It
// carries a clear H1 for the broad head keyword, the actual
// commercial substance (pricing), a directory of supporting
// spoke articles (receiving their link equity), and a strong
// closing CTA. Per Kyle Roof's Reverse Content Silo and Bruce
// Clay's original silo model, the hub/target page and the
// money page are the same page — there's no third hop.
// ===========================================

import type { TemplateDefinition } from '../types';
import { LAUNCH_COLLECTION_SLUG } from '../registry';
import { standardDocumentWrapper } from './document-wrapper';

export const hubTemplate: TemplateDefinition = {
  id: 'hub',
  name: 'Hub Page',
  description: 'Category/topic sales page — horizontal process-track hero, value-prop overview, pricing, spoke article directory, testimonial, FAQ, and a closing CTA',
  category: 'landing',
  collection: LAUNCH_COLLECTION_SLUG,
  defaultSections: [
    { slotName: 'navigation', component: 'navigation', expectedDataSource: 'static', required: true },
    { slotName: 'hero', component: 'horizontal-process-track', expectedDataSource: 'static', required: true },
    { slotName: 'overview', component: 'dark-editorial-split', expectedDataSource: 'static', required: false },
    { slotName: 'pricing', component: 'pricing-table', expectedDataSource: 'static', required: true },
    { slotName: 'directory', component: 'featured-projects', expectedDataSource: 'static', required: true },
    { slotName: 'testimonial', component: 'client-story', expectedDataSource: 'static', required: false },
    { slotName: 'faq', component: 'faq-feature', expectedDataSource: 'static', required: false },
    { slotName: 'cta', component: 'final-cta', expectedDataSource: 'static', required: true },
    { slotName: 'footer', component: 'footer', expectedDataSource: 'static', required: true },
  ],
  defaultTheme: {
    colors: {
      primary: '#212323',
      secondary: '#212323',
      accent: '#c9a96e',
      background: '#f3f0ec',
      surface: '#f3f0ec',
      text: '#212323',
      textMuted: '#6b6b6b',
    },
    typography: { headingFont: 'Figtree', bodyFont: 'Open Sans', baseSize: '15px', scale: 1.333 },
    spacing: { sectionPadding: 'clamp(5rem, 10vw, 9rem)', containerMax: '1200px', borderRadius: '0px' },
    effects: { frosted: false, parallax: true, scrollReveal: true },
  },
  gallery: {
    thumbnailSvg: '',
    tagline: 'The sales page for a topic — pricing, spoke directory, and a closing CTA',
    tags: ['hub', 'sales', 'category', 'pillar'],
    includedSections: ['navigation', 'horizontal-process-track', 'dark-editorial-split', 'pricing-table', 'featured-projects', 'client-story', 'faq-feature', 'final-cta', 'footer'],
    suggestedColorSchemes: [
      { name: 'Dark', colors: { primary: '#212323', secondary: '#212323', accent: '#c9a96e' } },
      { name: 'Cream', colors: { primary: '#f3f0ec', secondary: '#f3f0ec', accent: '#212323' } },
    ],
  },
  documentWrapper: standardDocumentWrapper,
};

// no-test-ok — declarative data only; rendered end to end by the template suite.
