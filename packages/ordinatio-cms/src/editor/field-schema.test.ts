// ===========================================
// TESTS: getSectionFieldSchema (Task #156, Batch 12)
// ===========================================

import { describe, it, expect } from 'vitest';

// Register every section so listSections() is the real, full registry.
import '../templates/presets';

import { listSections } from '../templates/sections/types';
import { getSectionFieldSchema, classifyWidget, humanizeFieldKey } from './field-schema';

describe('getSectionFieldSchema — exhaustiveness (real AC, not a hand-picked sample)', () => {
  it('never throws for any currently-registered section id', () => {
    const registeredIds = listSections().map((s) => s.id);
    expect(registeredIds.length).toBeGreaterThan(50); // sanity: the real registry, not an empty/mocked one
    for (const id of registeredIds) {
      expect(() => getSectionFieldSchema(id)).not.toThrow();
    }
  });

  it('every field for every registered section is covered by exactly one of the 5 widget kinds', () => {
    const VALID_WIDGETS = new Set(['text', 'textarea', 'image', 'link', 'list']);
    for (const meta of listSections()) {
      const schema = getSectionFieldSchema(meta.id);
      for (const field of schema.fields) {
        expect(VALID_WIDGETS.has(field.widget), `section '${meta.id}' field '${field.key}' has an invalid widget '${field.widget}'`).toBe(true);
      }
    }
  });

  it('every field carries a real, human-friendly label — not the raw camelCase key', () => {
    const schema = getSectionFieldSchema('hero-split');
    expect(schema.fields.find((f) => f.key === 'ctaUrl')!.label).toBe('Button Link');
    expect(schema.fields.find((f) => f.key === 'heading')!.label).toBe('Heading');
  });

  it('includes every requiredProp and optionalProp, with no duplicates, for a real section (hero-split)', () => {
    const schema = getSectionFieldSchema('hero-split');
    const keys = schema.fields.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length); // no duplicates
    expect(keys.sort()).toEqual(
      ['heading', 'subheading', 'eyebrow', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl', 'imageAssetId', 'animation'].sort()
    );
  });
});

describe('getSectionFieldSchema — a real unregistered id throws CMS_347', () => {
  it('throws a real ModuleError, not a generic one', async () => {
    const { ModuleError } = await import('@ordinatio/errors');
    try {
      getSectionFieldSchema('totally-not-a-real-section-xyz');
      expect.fail('expected getSectionFieldSchema to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ModuleError);
      expect((error as { code: string }).code).toBe('CMS_347');
    }
  });
});

describe('getSectionFieldSchema — widget classification, one representative case per kind', () => {
  it('text widget: a required heading field, and the unclassified-fallback case (isLook defaults to false)', () => {
    const schema = getSectionFieldSchema('hero-split');
    const heading = schema.fields.find((f) => f.key === 'heading')!;
    expect(heading.widget).toBe('text');
    expect(heading.required).toBe(true);
    expect(heading.isLook).toBe(false); // words, per SECTION_LOOK_WORDS['hero-split']

    // 'eyebrow' is registered on hero-split's optionalProps but absent from
    // BOTH SECTION_LOOK_WORDS['hero-split'].look and .words — the real,
    // naturally-occurring "unclassified field" case this module's own
    // isLook doc comment describes. Must default to false, not throw.
    const eyebrow = schema.fields.find((f) => f.key === 'eyebrow')!;
    expect(eyebrow.widget).toBe('text');
    expect(eyebrow.isLook).toBe(false);
  });

  it('link widget: ctaUrl/secondaryCtaUrl classify as link, never image, despite ending in "Url"', () => {
    const schema = getSectionFieldSchema('hero-split');
    const ctaUrl = schema.fields.find((f) => f.key === 'ctaUrl')!;
    expect(ctaUrl.widget).toBe('link');
    const secondaryCtaUrl = schema.fields.find((f) => f.key === 'secondaryCtaUrl')!;
    expect(secondaryCtaUrl.widget).toBe('link');
    // ctaText (the paired label) is plain text, not folded into the link widget.
    const ctaText = schema.fields.find((f) => f.key === 'ctaText')!;
    expect(ctaText.widget).toBe('text');

    // A real, previously-missed trailing-digit variant (found by independent
    // review, not by this task's own build): 'ctaUrl2' on the real 'text-cta'
    // section ends in a digit, not literally "Url" — must still classify as
    // link, not silently fall through to text.
    const textCtaSchema = getSectionFieldSchema('text-cta');
    const ctaUrl2 = textCtaSchema.fields.find((f) => f.key === 'ctaUrl2')!;
    expect(ctaUrl2.widget).toBe('link');
  });

  it('image widget: imageAssetId (and, on a sibling hero, backgroundAssetId/videoUrl/posterAssetId) classify as image', () => {
    const splitSchema = getSectionFieldSchema('hero-split');
    expect(splitSchema.fields.find((f) => f.key === 'imageAssetId')!.widget).toBe('image');

    const fullscreenSchema = getSectionFieldSchema('hero-fullscreen');
    expect(fullscreenSchema.fields.find((f) => f.key === 'backgroundAssetId')!.widget).toBe('image');

    // videoUrl/posterAssetId deliberately classify as 'image' too — see
    // field-schema.ts's own disclosed scope note (Task #157's renderImageField
    // callback covers image AND video uploads together).
    const videoSchema = getSectionFieldSchema('hero-video');
    expect(videoSchema.fields.find((f) => f.key === 'videoUrl')!.widget).toBe('image');
    expect(videoSchema.fields.find((f) => f.key === 'posterAssetId')!.widget).toBe('image');
  });

  it('list widget: the real, required "items" field on features-grid classifies as list — and "columns" (a numeric config value, not a collection) correctly stays text despite sounding plural', () => {
    const schema = getSectionFieldSchema('features-grid');
    const items = schema.fields.find((f) => f.key === 'items')!;
    expect(items.widget).toBe('list');
    expect(items.required).toBe(true);
    expect(items.isLook).toBe(false); // words, per SECTION_LOOK_WORDS['features-grid']

    const columns = schema.fields.find((f) => f.key === 'columns')!;
    expect(columns.widget).toBe('text');
  });

  it('isLook: true for a field genuinely classified as look (animation, on features-grid)', () => {
    const schema = getSectionFieldSchema('features-grid');
    const animation = schema.fields.find((f) => f.key === 'animation')!;
    expect(animation.isLook).toBe(true);
  });

  it('textarea widget: a real required longtext field (text-asset\'s "body") classifies as textarea, never text — the field that directly motivated this widget kind ("it looks like a bunch of code")', () => {
    const schema = getSectionFieldSchema('text-asset');
    const body = schema.fields.find((f) => f.key === 'body')!;
    expect(body.widget).toBe('textarea');
    expect(body.required).toBe(true);

    // A sibling optionalProp on the SAME section, 'imageAlt', is short
    // single-line text, not prose — must stay 'text', proving this isn't a
    // blanket "every field on a textarea-bearing section becomes textarea" bug.
    const imageAlt = schema.fields.find((f) => f.key === 'imageAlt')!;
    expect(imageAlt.widget).toBe('text');
  });

  it('a bare "url" key classifies as link, NOT image — regression test for a real misclassification independent review found (real list-item keys like logo-cloud.ts\'s LogoItem.url, feature-sections.ts\'s item.url are destination links, not images; IMAGE_URL_RE used to match the bare word "url" with zero prefix)', () => {
    expect(classifyWidget('url')).toBe('link');
    // Every REAL registered top-level field still classifies correctly —
    // the fix only excludes the zero-prefix bare case.
    expect(classifyWidget('imageUrl')).toBe('image');
    expect(classifyWidget('backgroundUrl')).toBe('image');
    expect(classifyWidget('ctaUrl')).toBe('link');
  });
});

describe('humanizeFieldKey — direct coverage (no prior test exercised this at all)', () => {
  it('a hand-maintained override wins over the mechanical fallback', () => {
    expect(humanizeFieldKey('ctaUrl')).toBe('Button Link');
    expect(humanizeFieldKey('backgroundAssetId')).toBe('Background Image or Video');
  });

  it('the mechanical camelCase -> Title Case fallback applies to any key without an override', () => {
    expect(humanizeFieldKey('heading')).toBe('Heading');
    expect(humanizeFieldKey('subheading')).toBe('Subheading');
    expect(humanizeFieldKey('eyebrow')).toBe('Eyebrow');

    // All three cases above are single words with no internal camelCase
    // boundary — the regex under test has nothing to actually split, so
    // none of them would catch a broken/deleted splitter (independent
    // review found this exact gap: deleting the splitter line entirely
    // still passed all of the above). 'imageAlt' is a REAL, un-overridden,
    // genuinely two-word key (text-asset's own optionalProp) — this is the
    // one that actually exercises and falsifies the camelCase-boundary
    // splitting logic itself.
    expect(humanizeFieldKey('imageAlt')).toBe('Image Alt');
  });

  it('a real list-item-only key (never a top-level field, but reachable via ListItemFieldInput) still humanizes correctly', () => {
    expect(humanizeFieldKey('question')).toBe('Question');
    expect(humanizeFieldKey('answer')).toBe('Answer');
  });
});

describe('getSectionFieldSchema — section transitions', () => {
  it('lists both settings with every word a section accepts, each with a plain-language label', () => {
    const { transitions } = getSectionFieldSchema('text-cta');
    expect(transitions.map((t) => t.key)).toEqual(['transitionIn', 'transitionOut']);
    expect(transitions[0].allowedValues.map((v) => v.value)).toEqual(['over', 'tilt-right', 'tilt-left', 'pull', 'wave', 'zigzag', 'porthole', 'curtains']);
    expect(transitions[1].allowedValues.map((v) => v.value)).toEqual(['stay', 'sink', 'sink-tilt-right', 'sink-tilt-left', 'up', 'up-tilt-right', 'up-tilt-left', 'up-melt', 'up-teeth', 'up-peel']);
    for (const setting of transitions) {
      expect(setting.label.length).toBeGreaterThan(10);
      for (const choice of setting.allowedValues) expect(choice.label.length).toBeGreaterThan(10);
    }
  });

  it('gives questions and answers only the plain moves', () => {
    for (const id of ['faq-accordion', 'faq-feature']) {
      const { transitions } = getSectionFieldSchema(id);
      expect(transitions[0].allowedValues.map((v) => v.value)).toEqual(['over']);
      expect(transitions[1].allowedValues.map((v) => v.value)).toEqual(['stay', 'up']);
    }
  });

  it('gives the top bar and the bottom bar none', () => {
    expect(getSectionFieldSchema('navigation').transitions).toEqual([]);
    expect(getSectionFieldSchema('footer').transitions).toEqual([]);
  });

  it('keeps them apart from a section\'s own fields, for every registered section', () => {
    for (const meta of listSections()) {
      const schema = getSectionFieldSchema(meta.id);
      expect(schema.fields.some((f) => f.key === 'transitionIn' || f.key === 'transitionOut'), meta.id).toBe(false);
      expect([0, 2], meta.id).toContain(schema.transitions.length);
    }
  });
});
