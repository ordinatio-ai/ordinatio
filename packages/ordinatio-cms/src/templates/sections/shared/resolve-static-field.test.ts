// ===========================================
// resolveStaticField — direct unit tests
// ===========================================
// article.ts and faq.ts both exercise this function indirectly through
// their own section-render tests, but neither drives every edge case its
// own header comment calls out. This file covers the primitive directly
// so its contract doesn't depend on inferring it from two call sites.
// ===========================================

import { describe, it, expect } from 'vitest';
import { resolveStaticField } from './resolve-static-field';

describe('resolveStaticField', () => {
  it('reads the key from a non-array object ctx.data, ignoring ctx.props entirely', () => {
    expect(resolveStaticField({ heading: 'From Data' }, { heading: 'From Props' }, 'heading')).toBe('From Data');
  });

  it('falls through to ctx.props when ctx.data is a bare array', () => {
    expect(resolveStaticField([{ title: 'x' }], { heading: 'From Props' }, 'heading')).toBe('From Props');
  });

  it('falls through to ctx.props when ctx.data is null', () => {
    expect(resolveStaticField(null, { heading: 'From Props' }, 'heading')).toBe('From Props');
  });

  it('falls through to ctx.props when ctx.data is undefined', () => {
    expect(resolveStaticField(undefined, { heading: 'From Props' }, 'heading')).toBe('From Props');
  });

  it('falls through to ctx.props when ctx.data is an object but the key is explicitly null', () => {
    expect(resolveStaticField({ heading: null }, { heading: 'From Props' }, 'heading')).toBe('From Props');
  });

  it('falls through to ctx.props when ctx.data is an object but the key is explicitly undefined', () => {
    expect(resolveStaticField({ heading: undefined }, { heading: 'From Props' }, 'heading')).toBe('From Props');
  });

  it('returns undefined when neither ctx.data nor ctx.props carries the key', () => {
    expect(resolveStaticField({ other: 'x' }, {}, 'heading')).toBeUndefined();
  });

  it('never treats an empty object ctx.data as having a usable key, falling through to props', () => {
    expect(resolveStaticField({}, { heading: 'From Props' }, 'heading')).toBe('From Props');
  });
});
