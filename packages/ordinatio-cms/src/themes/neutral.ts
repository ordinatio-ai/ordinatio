// The theme the engine ships for a site that has not chosen one: no brand
// colour, no site-specific page structures, no external hosts.

import { neutralDefaultTemplate } from '../templates/presets/default';
import { hubTemplate } from '../templates/presets/hub';
import { spokeArticleTemplate } from '../templates/presets/spoke-article';
import { neutralThemeBase } from './active';
import type { CmsTheme } from './types';

export const neutralTheme: CmsTheme = {
  ...neutralThemeBase,
  templates: [neutralDefaultTemplate, hubTemplate, spokeArticleTemplate],
};

// no-test-ok — declarative data only; exercised by themes/activate.test.ts.
