// Section transitions: the words.
//
// While a visitor scrolls, each section hands over to the next with a chosen
// move. There are two basic moves:
//   - "slide over": the next section slides up and COVERS the one being looked
//     at. The covered one stays put.
//   - "slide up": the current section lifts away and REVEALS the next one,
//     which is already there underneath and stands perfectly still.
// Each section has two settings: how it comes IN (`transitionIn`) and how it
// goes OUT (`transitionOut`). This file holds the fixed list of words each
// setting accepts. The server, the editing API, the field schema and the page
// script all use exactly these words; anything else is dropped.
//
// Nothing is picked by default. A page where no section has a pick (and whose
// theme and template set no default) renders exactly as it did before this
// feature existed.

/** The key a section's "how it comes in" pick is stored under, next to the section's other fields. */
export const SECTION_TRANSITION_IN_KEY = 'transitionIn';
/** The key a section's "how it goes out" pick is stored under. */
export const SECTION_TRANSITION_OUT_KEY = 'transitionOut';

/** How a section can come in when it slides over the one before. `over` is the plain move. */
export const SECTION_TRANSITIONS_IN = ['over', 'tilt-right', 'tilt-left', 'pull', 'wave', 'zigzag', 'porthole', 'curtains'] as const;
/** How a section can go out. `stay` (it stays and gets covered) and `up` (it lifts away) are the plain moves. */
export const SECTION_TRANSITIONS_OUT = ['stay', 'sink', 'sink-tilt-right', 'sink-tilt-left', 'up', 'up-tilt-right', 'up-tilt-left', 'up-melt', 'up-teeth', 'up-peel'] as const;

export type SectionTransitionIn = typeof SECTION_TRANSITIONS_IN[number];
export type SectionTransitionOut = typeof SECTION_TRANSITIONS_OUT[number];

/** The plain moves: the only ones a calm section (one whose job is pressing things, such as questions and answers) ever gets. */
export const CALM_SECTION_TRANSITIONS_IN = ['over'] as const satisfies readonly SectionTransitionIn[];
export const CALM_SECTION_TRANSITIONS_OUT = ['stay', 'up'] as const satisfies readonly SectionTransitionOut[];

/** What each word does, in plain language, for an editor's dropdown. */
export const SECTION_TRANSITION_LABELS: Readonly<Record<SectionTransitionIn | SectionTransitionOut, string>> = {
  over: 'Slide over, plain: it slides up and covers the section before',
  'tilt-right': 'Crooked card, right side first: it comes up tilted and smaller, and straightens',
  'tilt-left': 'Crooked card, left side first',
  pull: 'Thumb pull: a bump in its top edge that flattens',
  wave: 'Wavy edge: round humps along its top edge, like a scalloped sticker',
  zigzag: 'Teeth: rounded teeth along its top edge, like a torn ticket',
  porthole: 'Porthole: it stands still and shows through a circle that grows',
  curtains: 'Curtains: it stands still and opens from the middle to both sides',
  stay: 'It stays, and the next section slides over it',
  sink: 'It sinks back as the next section comes over it, like a card pushed into the deck',
  'sink-tilt-right': 'It sinks back with a tilt, right side up',
  'sink-tilt-left': 'It sinks back with a tilt, left side up',
  up: 'Slide up, plain: it lifts away and shows the next section, already there underneath',
  'up-tilt-right': 'Slide up crooked, right side first',
  'up-tilt-left': 'Slide up crooked, left side first',
  'up-melt': 'Slide up melty: a drip grows from its bottom edge',
  'up-teeth': 'Slide up with teeth: rounded teeth along its bottom edge',
  'up-peel': 'Sticker peel: it stays put and is peeled away from its bottom right corner',
};

/**
 * Which moves a kind of section may take. Set on a section's definition
 * (`SectionMeta.transitions`); left out means `all`.
 *   - `all`: every move.
 *   - `calm`: only the plain moves. For a section people press things in
 *     (questions and answers): a lively move there gets in the way.
 *   - `none`: no moves at all. The top bar and the bottom bar.
 */
export type SectionTransitionSupport = 'all' | 'calm' | 'none';

/** A default for every section that has no pick of its own, set on a theme or a page template. */
export interface SectionTransitionDefaults {
  in?: SectionTransitionIn;
  out?: SectionTransitionOut;
}

export const isSectionTransitionIn = (value: unknown): value is SectionTransitionIn =>
  typeof value === 'string' && (SECTION_TRANSITIONS_IN as readonly string[]).includes(value);

export const isSectionTransitionOut = (value: unknown): value is SectionTransitionOut =>
  typeof value === 'string' && (SECTION_TRANSITIONS_OUT as readonly string[]).includes(value);

/** The words each setting accepts for a section with the given support. */
export function allowedSectionTransitions(support: SectionTransitionSupport): { in: readonly SectionTransitionIn[]; out: readonly SectionTransitionOut[] } {
  if (support === 'none') return { in: [], out: [] };
  if (support === 'calm') return { in: CALM_SECTION_TRANSITIONS_IN, out: CALM_SECTION_TRANSITIONS_OUT };
  return { in: SECTION_TRANSITIONS_IN, out: SECTION_TRANSITIONS_OUT };
}

/** The plain form of a way in: always the plain slide over. */
export const calmSectionTransitionIn = (_word: SectionTransitionIn): SectionTransitionIn => 'over';

/** The plain form of a way out: every slide up becomes the plain slide up, everything else the plain stay. */
export const calmSectionTransitionOut = (word: SectionTransitionOut): SectionTransitionOut => (word.startsWith('up') ? 'up' : 'stay');
