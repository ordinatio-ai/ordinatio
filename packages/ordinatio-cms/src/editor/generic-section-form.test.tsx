// @vitest-environment jsdom
// ===========================================
// TESTS: GenericSectionForm (Task #157, Batch 12)
// ===========================================
// The rest of @ordinatio/cms runs in vitest's default 'node' environment
// (see vitest.config.ts) — this is the one file in the package that needs a
// real DOM, so it opts in locally via the docblock pragma above rather than
// flipping the whole package's test environment for one new React corner.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// Register every section so getSectionFieldSchema() (consumed internally by
// GenericSectionForm) sees the real registry, matching field-schema.test.ts's
// own established setup.
import '../templates/presets';

import { GenericSectionForm } from './generic-section-form';

describe('GenericSectionForm — text-only section (hero-split)', () => {
  it('renders a text input per field and fires onChange with the full updated data object', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="hero-split"
        data={{ heading: 'Original heading' }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    const headingInput = screen.getByDisplayValue('Original heading') as HTMLInputElement;
    expect(headingInput.type).toBe('text');

    fireEvent.change(headingInput, { target: { value: 'New heading' } });

    expect(onChange).toHaveBeenCalledWith({ heading: 'New heading' });
  });

  it('a numeric scalar field (features-grid\'s real "columns") displays its real printed value instead of a blank box', () => {
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ columns: 3 }}
        onChange={vi.fn()}
        renderImageField={() => null}
      />,
    );

    const columnsInput = screen.getByDisplayValue('3') as HTMLInputElement;
    expect(columnsInput.type).toBe('text');
  });

  it('a FALSY numeric/boolean scalar (0) still displays its real value, not a blank box — textValueOf must use typeof, never a truthiness check', () => {
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ columns: 0 }}
        onChange={vi.fn()}
        renderImageField={() => null}
      />,
    );

    expect(screen.getByDisplayValue('0')).toBeTruthy();
  });

  it('renders a real, human-friendly label — not the raw camelCase storage key (the actual deliverable behind "it looks like a bunch of code")', () => {
    render(
      <GenericSectionForm
        componentId="hero-split"
        data={{ heading: 'Original heading', ctaUrl: 'https://example.com' }}
        onChange={vi.fn()}
        renderImageField={() => null}
      />,
    );

    // Every prior test in this file only ever checks the INPUT's value
    // (getByDisplayValue) — never what the label actually reads. A bug in
    // humanizeFieldKey (a broken regex, a wrong LABEL_OVERRIDES entry)
    // would pass every one of those tests while still showing a raw
    // camelCase key like "ctaUrl" to a non-technical editor.
    expect(screen.getByText('Heading')).toBeTruthy();
    expect(screen.getByText('Button Link')).toBeTruthy();
    expect(screen.queryByText('ctaUrl')).toBeNull();

    // The required-field asterisk was never tested anywhere before this —
    // 'heading' is required on hero-split (confirmed in field-schema.test.ts),
    // 'ctaUrl' is optional; the mark must appear for one and not the other.
    const headingLabel = screen.getByText('Heading').closest('label')!;
    expect(headingLabel.querySelector('.ocms-required-mark')).toBeTruthy();
    const ctaLabel = screen.getByText('Button Link').closest('label')!;
    expect(ctaLabel.querySelector('.ocms-required-mark')).toBeNull();
  });

  it('textarea widget: a real longtext field (text-asset\'s "body") renders a real <textarea>, not a cramped single-line input — the exact field shape that triggered this whole restyle', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="text-asset"
        data={{ body: '<p>True custom starts with a conversation.</p>' }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    const textarea = screen.getByDisplayValue('<p>True custom starts with a conversation.</p>');
    expect(textarea.tagName).toBe('TEXTAREA');

    fireEvent.change(textarea, { target: { value: '<p>Edited copy.</p>' } });
    expect(onChange).toHaveBeenCalledWith({ body: '<p>Edited copy.</p>' });
  });

  it('renders the link widget as a url input, never delegated to renderImageField', () => {
    const renderImageField = vi.fn(() => null);
    render(
      <GenericSectionForm
        componentId="hero-split"
        data={{ ctaUrl: 'https://example.com' }}
        onChange={vi.fn()}
        renderImageField={renderImageField}
      />,
    );

    const ctaInput = screen.getByDisplayValue('https://example.com') as HTMLInputElement;
    expect(ctaInput.type).toBe('url');
    // hero-split ALSO has a real image field (imageAssetId) that legitimately calls
    // renderImageField — the assertion that matters is that the LINK field (ctaUrl)
    // specifically never does, not that renderImageField is never called at all.
    expect(renderImageField).not.toHaveBeenCalledWith(
      expect.objectContaining({ fieldKey: 'ctaUrl' }),
    );
  });
});

describe('GenericSectionForm — image-heavy section (hero-fullscreen)', () => {
  it('delegates the image field entirely to renderImageField, passing the field key, value, and a working onChange', () => {
    const renderImageField = vi.fn(({ fieldKey, value }: { fieldKey: string; value: unknown }) => (
      <div data-testid={`image-field-${fieldKey}`}>{String(value)}</div>
    ));
    render(
      <GenericSectionForm
        componentId="hero-fullscreen"
        data={{ backgroundAssetId: 'asset-123' }}
        onChange={vi.fn()}
        renderImageField={renderImageField}
      />,
    );

    expect(screen.getByTestId('image-field-backgroundAssetId').textContent).toBe('asset-123');
    expect(renderImageField).toHaveBeenCalledWith(
      expect.objectContaining({ fieldKey: 'backgroundAssetId', value: 'asset-123' }),
    );
  });

  it("the image field's onChange callback round-trips the full updated data object to the form's own onChange", () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="hero-fullscreen"
        data={{ backgroundAssetId: 'old-asset' }}
        onChange={onChange}
        renderImageField={({ onChange: pickOne }) => (
          <button type="button" onClick={() => pickOne('new-asset')}>
            Pick
          </button>
        )}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pick' }));

    expect(onChange).toHaveBeenCalledWith({ backgroundAssetId: 'new-asset' });
  });
});

describe('GenericSectionForm — repeatable list section (features-grid)', () => {
  it('renders a structured, labeled input per key for each existing list item (not raw JSON) and fires onChange with a real updated array on edit', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ items: [{ heading: 'One' }, { heading: 'Two' }] }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    // Structured mode (2026-10-14 restyle): each item's own 'heading' key
    // renders as a real labeled text <input>, never a raw-JSON textarea.
    const headingOne = screen.getByDisplayValue('One') as HTMLInputElement;
    const headingTwo = screen.getByDisplayValue('Two') as HTMLInputElement;
    expect(headingOne.tagName).toBe('INPUT');
    expect(headingOne.type).toBe('text');
    expect(headingTwo.tagName).toBe('INPUT');
    expect(screen.queryAllByRole('textbox').filter((el) => el.tagName === 'TEXTAREA')).toHaveLength(0);

    fireEvent.change(headingOne, { target: { value: 'One edited' } });

    expect(onChange).toHaveBeenCalledWith({
      items: [{ heading: 'One edited' }, { heading: 'Two' }],
    });
  });

  it('raw-JSON fallback (a non-object list item, the one case this component cannot infer a shape for): does not call onChange while a row holds invalid JSON mid-edit, and resumes once it is valid again', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ items: ['a plain string item, not an object'] }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    const textarea = screen.getAllByRole('textbox').find((el) => el.tagName === 'TEXTAREA')!;
    expect(textarea).toBeTruthy();

    fireEvent.change(textarea, { target: { value: '"unterminated' } });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(textarea, { target: { value: '"fixed value"' } });
    expect(onChange).toHaveBeenCalledWith({ items: ['fixed value'] });
  });

  it('"Add item" infers the new row\'s shape from the first structured sibling (blank-valued copy of its real keys) and reports it through onChange', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ items: [{ heading: 'One' }] }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));

    expect(onChange).toHaveBeenCalledWith({ items: [{ heading: 'One' }, { heading: '' }] });
  });

  it('"Add item" searches for the FIRST STRUCTURED sibling specifically — a naive "always copy row 0" implementation would fail this, since row 0 here is a raw (non-object) item', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="features-grid"
        // Row 0 is a plain string (raw mode, no inferable shape). Row 1 is
        // a real object (structured mode). A naive `rows[0]`-based
        // implementation would see row 0's raw mode and fall back to a
        // blank raw row — this asserts the real `.find()` behavior instead:
        // the new row copies row 1's shape, not row 0's absence of one.
        data={{ items: ['a raw string item', { heading: 'Two', body: 'Body two' }] }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));

    expect(onChange).toHaveBeenCalledWith({
      items: ['a raw string item', { heading: 'Two', body: 'Body two' }, { heading: '', body: '' }],
    });
  });

  it('"Remove" drops exactly the clicked row and reports the remaining array through onChange', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ items: [{ heading: 'One' }, { heading: 'Two' }] }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    const removeButtons = screen.getAllByRole('button', { name: 'Remove' });
    fireEvent.click(removeButtons[0]);

    expect(onChange).toHaveBeenCalledWith({ items: [{ heading: 'Two' }] });
  });

  it('"Remove" on a 3-item list drops the MIDDLE row specifically, not an index-based miscount — rows are keyed by stable identity, not array position', () => {
    const onChange = vi.fn();
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{ items: [{ heading: 'One' }, { heading: 'Two' }, { heading: 'Three' }] }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    const removeButtons = screen.getAllByRole('button', { name: 'Remove' });
    expect(removeButtons).toHaveLength(3);
    fireEvent.click(removeButtons[1]); // the middle row

    expect(onChange).toHaveBeenCalledWith({
      items: [{ heading: 'One' }, { heading: 'Three' }],
    });
  });

  it('a field missing from data defaults to an empty list, not a crash', () => {
    render(
      <GenericSectionForm
        componentId="features-grid"
        data={{}}
        onChange={vi.fn()}
        renderImageField={() => null}
      />,
    );

    expect(screen.queryAllByRole('textbox').filter((el) => el.tagName === 'TEXTAREA')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Add item' })).toBeTruthy();
  });
});

describe('GenericSectionForm — an unregistered componentId throws CMS_347 (via getSectionFieldSchema)', () => {
  it('throws rather than rendering silently', () => {
    expect(() =>
      render(
        <GenericSectionForm
          componentId="totally-not-a-real-section-xyz"
          data={{}}
          onChange={vi.fn()}
          renderImageField={() => null}
        />,
      ),
    ).toThrow();
  });
});

describe('GenericSectionForm — section transitions', () => {
  it('shows the two dropdowns with the section\'s current picks, and saves a new pick with the rest of the data', () => {
    const onChange = vi.fn();
    const { container } = render(
      <GenericSectionForm
        componentId="hero-split"
        data={{ heading: 'Hello', transitionOut: 'sink' }}
        onChange={onChange}
        renderImageField={() => null}
      />,
    );

    const comesIn = container.querySelector('[data-field-key="transitionIn"] select') as HTMLSelectElement;
    const goesOut = container.querySelector('[data-field-key="transitionOut"] select') as HTMLSelectElement;
    expect(comesIn.value).toBe('');
    expect(goesOut.value).toBe('sink');
    expect([...comesIn.options].map((option) => option.value)).toEqual(['', 'over', 'tilt-right', 'tilt-left', 'pull', 'wave', 'zigzag', 'porthole', 'curtains']);

    fireEvent.change(comesIn, { target: { value: 'pull' } });
    expect(onChange).toHaveBeenCalledWith({ heading: 'Hello', transitionOut: 'sink', transitionIn: 'pull' });

    // The first choice clears the pick.
    fireEvent.change(goesOut, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ heading: 'Hello', transitionOut: '' });
  });

  it('offers a questions section only the plain moves, and the bottom bar no dropdown at all', () => {
    const faq = render(<GenericSectionForm componentId="faq-accordion" data={{}} onChange={() => {}} renderImageField={() => null} />);
    const goesOut = faq.container.querySelector('[data-field-key="transitionOut"] select') as HTMLSelectElement;
    expect([...goesOut.options].map((option) => option.value)).toEqual(['', 'stay', 'up']);
    faq.unmount();

    const footer = render(<GenericSectionForm componentId="footer" data={{}} onChange={() => {}} renderImageField={() => null} />);
    expect(footer.container.querySelector('select')).toBeNull();
  });
});
