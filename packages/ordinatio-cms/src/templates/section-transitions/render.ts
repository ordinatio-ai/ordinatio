// Section transitions: the server side.
//
// Works out what each section of a page was given (its own pick, else the
// template's default, else the theme's), drops every word that is not on the
// fixed list, and writes the result on the page: one wrapper element per
// section carrying the two words, one stylesheet and one small script.
//
// A page where no section ends up with a word gets none of this: no wrapper,
// no stylesheet, no script. It renders exactly as it did before this feature
// existed.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../../errors';
import { resolveSlotRenderProps, type RenderSlotShape } from '../look-words';
import type { SectionMeta } from '../types';
import { sectionTransitionsCss } from './css';
import { SECTION_TRANSITIONS_SCRIPT } from './script';
import {
  SECTION_TRANSITION_IN_KEY,
  SECTION_TRANSITION_OUT_KEY,
  allowedSectionTransitions,
  calmSectionTransitionIn,
  calmSectionTransitionOut,
  isSectionTransitionIn,
  isSectionTransitionOut,
  type SectionTransitionDefaults,
  type SectionTransitionIn,
  type SectionTransitionOut,
  type SectionTransitionSupport,
} from './words';

/** The slot names that are the top bar and the bottom bar on every page. They never take a move, whatever section draws them. */
const BAR_SLOT_NAMES: readonly string[] = ['navigation', 'footer'];

/** What one section of a page ends up with. An empty word means "nothing picked": on a page that uses transitions, that section takes the plain move. */
export interface ResolvedSectionTransition {
  in: SectionTransitionIn | '';
  out: SectionTransitionOut | '';
  calm: boolean;
}

/** The slot fields this file reads. `data` is whatever the section's data source resolved to. */
export interface TransitionSlotShape extends RenderSlotShape {
  name: string;
  data?: unknown;
}

/** Which moves a section may take: none for the top and bottom bar, the plain ones for a calm section, else all. */
export function sectionTransitionSupport(slotName: string, meta: Pick<SectionMeta, 'transitions'> | null | undefined): SectionTransitionSupport {
  if (BAR_SLOT_NAMES.includes(slotName)) return 'none';
  return meta?.transitions ?? 'all';
}

/**
 * Reads one stored field of a section. A section's fields live in its own
 * data when that is a plain object (the usual case: words saved through the
 * editing API), else in its props (a variation's look merged with the page's
 * words, or plain props).
 */
function storedField(slot: TransitionSlotShape, key: string): unknown {
  const data = slot.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const fromData = (data as Record<string, unknown>)[key];
    if (fromData !== undefined && fromData !== null && fromData !== '') return fromData;
  }
  return resolveSlotRenderProps(slot)[key];
}

/**
 * What one section gets: its own pick, else the default. Unknown words are
 * dropped here (and ignored once more by the page script). A calm section
 * only ever gets the plain form of whatever was asked for. Returns null for a
 * section that takes no moves at all.
 */
export function resolveSectionTransition(
  slot: TransitionSlotShape,
  meta: Pick<SectionMeta, 'transitions'> | null | undefined,
  defaults: SectionTransitionDefaults = {},
): ResolvedSectionTransition | null {
  const support = sectionTransitionSupport(slot.name, meta);
  if (support === 'none') return null;
  const ownIn = storedField(slot, SECTION_TRANSITION_IN_KEY);
  const ownOut = storedField(slot, SECTION_TRANSITION_OUT_KEY);
  let comes: SectionTransitionIn | '' = isSectionTransitionIn(ownIn) ? ownIn : isSectionTransitionIn(defaults.in) ? defaults.in : '';
  let goes: SectionTransitionOut | '' = isSectionTransitionOut(ownOut) ? ownOut : isSectionTransitionOut(defaults.out) ? defaults.out : '';
  const calm = support === 'calm';
  if (calm) {
    if (comes) comes = calmSectionTransitionIn(comes);
    if (goes) goes = calmSectionTransitionOut(goes);
  }
  return { in: comes, out: goes, calm };
}

/** A template's default wins over the theme's, word by word. */
export function mergeSectionTransitionDefaults(
  template: SectionTransitionDefaults | undefined,
  theme: SectionTransitionDefaults | undefined,
): SectionTransitionDefaults {
  return { in: template?.in ?? theme?.in, out: template?.out ?? theme?.out };
}

/**
 * Refuses a default (on a theme or a page template) that holds a word not on
 * the list, with CMS_352. A default is written by a developer, so a typo is
 * reported loudly instead of being dropped in silence.
 */
export function assertSectionTransitionDefaults(defaults: unknown, context: Record<string, unknown>): void {
  if (defaults === undefined) return;
  const value = defaults as { in?: unknown; out?: unknown } | null;
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  const badIn = isObject && value.in !== undefined && !isSectionTransitionIn(value.in);
  const badOut = isObject && value.out !== undefined && !isSectionTransitionOut(value.out);
  if (!isObject || badIn || badOut) {
    throw new ModuleError(cmsError('CMS_352', { ...context, sectionTransitions: defaults }));
  }
}

export interface SectionTransitionProblem {
  /** `transitionIn` or `transitionOut`. */
  field: string;
  /** What was sent. */
  value: unknown;
  /** The words this section accepts for that field. Empty for the top and bottom bar. */
  allowed: readonly string[];
}

/**
 * Checks the two transition fields in a set of fields about to be saved for a
 * section. Returns the first one that holds something this section does not
 * accept, or null when both are fine. Absent, null and the empty string all
 * mean "no pick" and are fine.
 */
export function findSectionTransitionProblem(
  fields: Record<string, unknown> | null | undefined,
  support: SectionTransitionSupport,
): SectionTransitionProblem | null {
  if (!fields) return null;
  const allowed = allowedSectionTransitions(support);
  const checks: Array<[string, readonly string[]]> = [
    [SECTION_TRANSITION_IN_KEY, allowed.in],
    [SECTION_TRANSITION_OUT_KEY, allowed.out],
  ];
  for (const [field, words] of checks) {
    const value = fields[field];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value !== 'string' || !words.includes(value)) return { field, value, allowed: words };
  }
  return null;
}

/**
 * Wraps one section's HTML so the page script can find and measure it. The
 * two words come from the fixed list (or are empty), so nothing here needs
 * escaping.
 */
export function wrapSectionForTransitions(sectionHtml: string, transition: ResolvedSectionTransition): string {
  const calm = transition.calm ? ' data-ocms-transition-calm' : '';
  return `<div class="ocms-transition" data-ocms-transition="${transition.in}/${transition.out}"${calm}><div class="ocms-transition__box">\n${sectionHtml}\n</div></div>`;
}

/** The stylesheet for one page, with the outlines of only the moves the page uses. */
export function sectionTransitionsPageCss(transitions: readonly ResolvedSectionTransition[]): string {
  const used = new Set<string>();
  for (const transition of transitions) {
    if (transition.in) used.add(transition.in);
    if (transition.out) used.add(transition.out);
  }
  return sectionTransitionsCss(used);
}

/** A nonce is written into an attribute, so only the characters a base64 value can hold are let through. */
const NONCE = /^[A-Za-z0-9+/_=-]{1,256}$/;

/** The script tag. `nonce` is for a host whose Content-Security-Policy allows inline scripts by nonce; anything that is not a plain nonce is left out. */
export function sectionTransitionsScriptTag(nonce?: string): string {
  const attribute = typeof nonce === 'string' && NONCE.test(nonce) ? ` nonce="${nonce}"` : '';
  return `<script data-ocms-transitions${attribute}>${SECTION_TRANSITIONS_SCRIPT}</script>`;
}
