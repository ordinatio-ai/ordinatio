// A small, complete second theme for a design studio. It exists so a site
// that is not the first one has a working pattern to copy: its own colours,
// its own page structures, no external hosts. Nothing here depends on
// another theme.

import { LAUNCH_COLLECTION_SLUG } from '../../templates/registry';
import { standardDocumentWrapper } from '../../templates/presets/document-wrapper';
import type { SectionSlotDefault, TemplateDefinition, ThemeConfig } from '../../templates/types';
import type { CmsTheme } from '../types';
import { SECTION_DEFAULTS_STUDIO } from './section-defaults';

export const STUDIO_BRAND = '#0b6e4f';

const baseThemeStudio: ThemeConfig = {
  colors: {
    primary: STUDIO_BRAND,
    secondary: '#12332a',
    accent: '#f2a541',
    background: '#fbfaf7',
    surface: '#f1efe8',
    text: '#17211d',
    textMuted: '#5d6b64',
  },
  typography: { headingFont: 'Georgia', bodyFont: 'system-ui', baseSize: '17px', scale: 1.25 },
  spacing: { sectionPadding: 'clamp(3rem, 7vw, 5.5rem)', containerMax: '1080px', borderRadius: '4px' },
  effects: { frosted: false, parallax: false, scrollReveal: true },
};

const slot = (slotName: string, component: string): SectionSlotDefault =>
  ({ slotName, component, expectedDataSource: 'static', required: true });

function template(
  id: string,
  name: string,
  description: string,
  sections: SectionSlotDefault[],
): TemplateDefinition {
  return {
    id,
    name,
    description,
    category: 'landing',
    collection: LAUNCH_COLLECTION_SLUG,
    defaultSections: sections,
    defaultTheme: baseThemeStudio,
    gallery: {
      thumbnailSvg: '',
      tagline: description,
      tags: [id],
      includedSections: sections.map(s => s.component),
      suggestedColorSchemes: [
        { name: 'Studio Green', colors: { primary: STUDIO_BRAND, secondary: '#12332a', accent: '#f2a541' } },
      ],
    },
    documentWrapper: standardDocumentWrapper,
  };
}

const nav = slot('navigation', 'navigation');
const footer = slot('footer', 'footer');

export const studioTemplates: TemplateDefinition[] = [
  template('default', 'Home', 'Landing page: hero, what we do, numbers, call to action', [
    nav, slot('hero', 'hero-centered'), slot('services', 'features-grid'), slot('numbers', 'stats-banner'), slot('cta', 'cta-centered'), footer,
  ]),
  template('about', 'About', 'Who we are: a story block and the questions people ask', [
    nav, slot('story', 'text-block'), slot('questions', 'faq-accordion'), slot('cta', 'cta-centered'), footer,
  ]),
  template('journal', 'Journal', 'A list of recent articles with a call to action', [
    nav, slot('articles', 'article-list'), slot('cta', 'cta-centered'), footer,
  ]),
  template('contact', 'Contact', 'How to reach the studio, with an enquiry form', [
    nav, slot('details', 'contact-details'), slot('enquiry', 'inquiry-form'), footer,
  ]),
];

export const themeStudio: CmsTheme = {
  id: 'studio',
  name: 'Studio',
  palette: { brand: STUDIO_BRAND },
  baseTheme: baseThemeStudio,
  templates: studioTemplates,
  integrations: {},
  sectionDefaults: SECTION_DEFAULTS_STUDIO,
};
