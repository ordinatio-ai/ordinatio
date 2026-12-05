// no-test-ok — test support: a branded theme with a full template gallery, so
// theme-switching tests have something to switch to that names no real site.

import { hubTemplate } from '../templates/presets/hub';
import { neutralDefaultTemplate } from '../templates/presets/default';
import { spokeArticleTemplate } from '../templates/presets/spoke-article';
import type { TemplateDefinition } from '../templates/types';
import { neutralThemeBase } from './active';
import type { CmsTheme } from './types';

export const EXAMPLE_BRAND_COLOUR = '#2a4d8f';
export const EXAMPLE_BOOKING_HOST = 'https://booking.example.com';

const brandedDefault: TemplateDefinition = {
  ...neutralDefaultTemplate,
  defaultTheme: {
    ...neutralDefaultTemplate.defaultTheme,
    colors: { ...neutralDefaultTemplate.defaultTheme.colors, primary: EXAMPLE_BRAND_COLOUR },
    typography: { ...neutralDefaultTemplate.defaultTheme.typography, headingFont: 'Montserrat' },
  },
};

const EXTRA_TEMPLATE_IDS = ['home', 'about', 'contact', 'hub-alternate', 'blog-home', 'blog-post'];

export const exampleBrandTheme: CmsTheme = {
  ...neutralThemeBase,
  id: 'example-brand',
  name: 'Example Brand',
  palette: { brand: EXAMPLE_BRAND_COLOUR },
  baseTheme: {
    ...neutralThemeBase.baseTheme,
    colors: { ...neutralThemeBase.baseTheme.colors, primary: EXAMPLE_BRAND_COLOUR },
  },
  templates: [
    brandedDefault,
    hubTemplate,
    spokeArticleTemplate,
    ...EXTRA_TEMPLATE_IDS.map(id => ({ ...hubTemplate, id, name: id })),
  ],
  integrations: { bookingWidgetBaseUrl: EXAMPLE_BOOKING_HOST },
  sectionDefaults: {
    'text-cta': { heading: 'Ready to begin?', body: 'Tell us what you need.', ctaText: 'Get in touch', ctaUrl: '/contact' },
  },
};
