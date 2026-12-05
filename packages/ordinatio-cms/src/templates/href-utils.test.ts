import { describe, expect, it } from 'vitest';
import { safeHref, sanitizeHref } from './href-utils';
import * as imageUtils from './image-utils';

describe('sanitizeHref', () => {
  it.each(['/a', '#x', 'https://a.example', 'mailto:a@b.example', 'tel:+1', 'sms:+15550100199'])('keeps %s', (url) => {
    expect(sanitizeHref(url)).toBe(url);
  });

  it.each(['', '   ', 'javascript:x', 'data:text/html,x', 'vbscript:x', ' \tJAVASCRIPT:x'])('turns %j into #', (url) => {
    expect(sanitizeHref(url)).toBe('#');
  });

  it('is still reachable from image-utils, where sections import it', () => {
    expect(imageUtils.sanitizeHref).toBe(sanitizeHref);
    expect(imageUtils.safeHref).toBe(safeHref);
  });
});
