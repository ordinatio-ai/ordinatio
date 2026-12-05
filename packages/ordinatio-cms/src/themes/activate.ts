// Switching themes swaps two things together: the values stylesheets read
// (via the active-theme holder) and the page templates on offer. They must
// never drift apart, so this is the only place either is changed.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { clearTemplateRegistry, getTemplate, listTemplates, registerTemplate } from '../templates/registry';
import { assertSectionTransitionDefaults } from '../templates/section-transitions/render';
import type { TemplateDefinition } from '../templates/types';
import { setActiveThemeState } from './active';
import type { CmsTheme } from './types';

let templateIdsFromActiveTheme: string[] = [];

/**
 * Make `theme` the active theme: its palette feeds section stylesheets and
 * its templates replace the previous theme's. Templates a host registered
 * itself through registerTemplate() are left alone. A theme that cannot be
 * activated is refused and the previous theme stays exactly as it was.
 */
export function activateTheme(theme: CmsTheme): void {
  assertActivatable(theme);

  const before = listTemplates();
  const owned = new Set(templateIdsFromActiveTheme);
  try {
    replaceAllTemplates(withThemeSwapped(before, owned, theme.templates));
  } catch (error) {
    // assertActivatable mirrors today's registration refusals, but the
    // registry owns that list and may grow it. Undo rather than trust the
    // mirror, so a refusal can never leave half of each theme registered.
    replaceAllTemplates(before);
    throw error;
  }
  templateIdsFromActiveTheme = theme.templates.map(t => t.id);
  setActiveThemeState(theme);
}

// The incoming theme's templates take the slot the outgoing theme's held, so
// templates a host registered keep their place in the gallery order. With no
// outgoing theme they go after whatever is already registered.
function withThemeSwapped(
  current: TemplateDefinition[],
  owned: ReadonlySet<string>,
  incoming: TemplateDefinition[],
): TemplateDefinition[] {
  const next: TemplateDefinition[] = [];
  let placed = false;
  for (const template of current) {
    if (!owned.has(template.id)) {
      next.push(template);
    } else if (!placed) {
      next.push(...incoming);
      placed = true;
    }
  }
  return placed ? next : [...next, ...incoming];
}

function replaceAllTemplates(templates: TemplateDefinition[]): void {
  clearTemplateRegistry();
  for (const template of templates) {
    registerTemplate(template);
  }
}

// Refuses the common mistakes up front with a precise code, before anything
// is unregistered.
function assertActivatable(theme: CmsTheme): void {
  if (!theme.templates.some(t => t.id === 'default')) {
    throw new ModuleError(cmsError('CMS_349', { themeId: theme.id }));
  }
  if (typeof theme.palette?.brand !== 'string' || !CSS_COLOUR.test(theme.palette.brand)) {
    throw new ModuleError(cmsError('CMS_351', { themeId: theme.id, brand: theme.palette?.brand }));
  }
  const host = theme.integrations.bookingWidgetBaseUrl;
  if (host !== undefined && !isHttpsOrigin(host)) {
    throw new ModuleError(cmsError('CMS_350', { themeId: theme.id, bookingWidgetBaseUrl: host }));
  }
  // A default section transition, on the theme or on one of its templates,
  // with a word that is not on the list.
  assertSectionTransitionDefaults(theme.sectionTransitions, { themeId: theme.id });
  for (const template of theme.templates) {
    assertSectionTransitionDefaults(template.sectionTransitions, { themeId: theme.id, templateId: template.id });
  }
  const seen = new Set<string>();
  for (const template of theme.templates) {
    if (!template.collection) {
      throw new ModuleError(cmsError('CMS_307', { templateId: template.id, themeId: theme.id }));
    }
    const heldByHost = getTemplate(template.id) !== null && !templateIdsFromActiveTheme.includes(template.id);
    if (seen.has(template.id) || heldByHost) {
      throw new ModuleError(cmsError('CMS_308', { templateId: template.id, themeId: theme.id }));
    }
    seen.add(template.id);
  }
}

// The brand colour is written into every page's <style> block, so it is held
// to colour syntax: a hex value, a colour name, or an rgb()/hsl() function.
// Nothing in that grammar can close the style element or start a new rule.
const CSS_COLOUR = /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla)\([0-9.,%/ ]+\))$/i;

// The host is written into a <script src> and an inline script. The URL
// parser alone is not enough: it accepts a quote inside a hostname and
// echoes it back in `origin`. So the characters are restricted first, then
// the round-trip rules out paths, other schemes and trailing slashes.
const HTTPS_ORIGIN_CHARS = /^https:\/\/[a-z0-9.-]+(:\d+)?$/;

function isHttpsOrigin(value: string): boolean {
  if (!HTTPS_ORIGIN_CHARS.test(value)) return false;
  try {
    return new URL(value).origin === value;
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
}
