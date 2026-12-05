import { describe, expect, it } from 'vitest';
import {
  CALM_SECTION_TRANSITIONS_IN,
  CALM_SECTION_TRANSITIONS_OUT,
  SECTION_TRANSITIONS_IN,
  SECTION_TRANSITIONS_OUT,
  SECTION_TRANSITION_LABELS,
  allowedSectionTransitions,
  calmSectionTransitionIn,
  calmSectionTransitionOut,
  isSectionTransitionIn,
  isSectionTransitionOut,
} from './words';

describe('section transition words', () => {
  it('lists every way in and every way out, the plain one first in each family', () => {
    expect(SECTION_TRANSITIONS_IN).toEqual(['over', 'tilt-right', 'tilt-left', 'pull', 'wave', 'zigzag', 'porthole', 'curtains']);
    expect(SECTION_TRANSITIONS_OUT).toEqual(['stay', 'sink', 'sink-tilt-right', 'sink-tilt-left', 'up', 'up-tilt-right', 'up-tilt-left', 'up-melt', 'up-teeth', 'up-peel']);
  });

  it('has a plain-language label for every word, and no label for anything else', () => {
    expect(Object.keys(SECTION_TRANSITION_LABELS).sort()).toEqual([...SECTION_TRANSITIONS_IN, ...SECTION_TRANSITIONS_OUT].sort());
    for (const label of Object.values(SECTION_TRANSITION_LABELS)) expect(label.length).toBeGreaterThan(10);
  });

  it('tells a word of one setting from a word of the other, and from anything that is not a word', () => {
    expect(isSectionTransitionIn('pull')).toBe(true);
    expect(isSectionTransitionIn('up')).toBe(false);
    expect(isSectionTransitionOut('up-peel')).toBe(true);
    expect(isSectionTransitionOut('pull')).toBe(false);
    for (const junk of ['', 'OVER', ' over', 'over ', 'constructor', '__proto__', null, undefined, 3, ['over'], { over: 1 }]) {
      expect(isSectionTransitionIn(junk)).toBe(false);
      expect(isSectionTransitionOut(junk)).toBe(false);
    }
  });

  it('gives a calm section only the plain moves, and the bars nothing', () => {
    expect(allowedSectionTransitions('all')).toEqual({ in: SECTION_TRANSITIONS_IN, out: SECTION_TRANSITIONS_OUT });
    expect(allowedSectionTransitions('calm')).toEqual({ in: ['over'], out: ['stay', 'up'] });
    expect(allowedSectionTransitions('none')).toEqual({ in: [], out: [] });
    expect(CALM_SECTION_TRANSITIONS_IN).toEqual(['over']);
    expect(CALM_SECTION_TRANSITIONS_OUT).toEqual(['stay', 'up']);
  });

  it('turns every lively word into the plain form of the same basic move', () => {
    for (const word of SECTION_TRANSITIONS_IN) expect(calmSectionTransitionIn(word)).toBe('over');
    expect(SECTION_TRANSITIONS_OUT.map(calmSectionTransitionOut)).toEqual(['stay', 'stay', 'stay', 'stay', 'up', 'up', 'up', 'up', 'up', 'up']);
  });
});
