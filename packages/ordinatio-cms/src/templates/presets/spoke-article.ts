// ===========================================
// SPOKE ARTICLE TEMPLATE
// ===========================================
// Long-form supporting content page in a hub-and-spoke
// content architecture — links back to a pillar/hub page,
// goes deep on one topic. Opens with a full-bleed,
// edge-to-edge Clip Reveal Hero — no title above it,
// just the sticky base/overlay image wipe. Designed
// to let the image speak before any content appears.
// ===========================================

import type { TemplateDefinition } from '../types';
import { LAUNCH_COLLECTION_SLUG } from '../registry';
import { standardDocumentWrapper } from './document-wrapper';

export const spokeArticleTemplate: TemplateDefinition = {
  id: 'spoke-article',
  name: 'Spoke Article',
  description: 'Long-form spoke content page — full-bleed Clip Reveal Hero (no title) with supporting article sections below',
  category: 'article',
  collection: LAUNCH_COLLECTION_SLUG,
  defaultSections: [
    { slotName: 'navigation', component: 'navigation', expectedDataSource: 'static', required: true },
    { slotName: 'hero', component: 'clip-reveal-hero', expectedDataSource: 'static', required: true },
    { slotName: 'story', component: 'text-asset', expectedDataSource: 'static', required: false },
    { slotName: 'manifesto', component: 'manifesto', expectedDataSource: 'static', required: false },
    { slotName: 'duo', component: 'parallax-portrait-duo', expectedDataSource: 'static', required: false },
    { slotName: 'expand', component: 'clip-expand-hero', expectedDataSource: 'static', required: false },
    { slotName: 'faq', component: 'faq-feature', expectedDataSource: 'static', required: false },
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
    tagline: 'Full-bleed clip-reveal hero, no title overlay',
    tags: ['spoke', 'article', 'image-led', 'full-bleed'],
    includedSections: ['navigation', 'clip-reveal-hero', 'text-asset', 'manifesto', 'parallax-portrait-duo', 'clip-expand-hero', 'faq-feature', 'footer'],
    suggestedColorSchemes: [
      { name: 'Dark', colors: { primary: '#212323', secondary: '#212323', accent: '#c9a96e' } },
      { name: 'Cream', colors: { primary: '#f3f0ec', secondary: '#f3f0ec', accent: '#212323' } },
    ],
  },
  documentWrapper: standardDocumentWrapper,
};

// no-test-ok — declarative data only; rendered end to end by the template suite.
