// ===========================================
// LOGO CLOUD — render tests
// ===========================================
// Pins the logoUrl direct-URL fallback added so a logo cloud can render
// before any CmsAsset is uploaded (an unresolvable imageAssetId would
// otherwise yield a broken <img>, which is what shipped in the section
// defaults before this fix). Also pins the skip-if-no-source behavior.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'logo-cloud',
    // Deliberately mirrors the preview route: an unknown asset id becomes a
    // URL that 404s. That is exactly why logoUrl must be an alternative.
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('logo-cloud');
  if (!section) throw new Error('logo-cloud not registered');
  return section.render(ctxFor(props));
}

describe('logo-cloud render', () => {
  it('renders a direct logoUrl verbatim (no asset resolution) — the pre-upload fallback', () => {
    // Rule 18 target: dropping the `item.logoUrl ?? ''` branch makes this
    // item render `src=""` (or resolve `undefined`), losing the real logo.
    const html = render({ items: [{ logoUrl: 'https://cdn.example.com/acme.svg', altText: 'Acme' }] });
    expect(html).toContain('src="https://cdn.example.com/acme.svg"');
    expect(html).toContain('alt="Acme"');
    expect(html).not.toContain('/api/cms/assets/');
  });

  it('resolves imageAssetId through resolveAsset when present (asset wins over logoUrl)', () => {
    const html = render({ items: [{ imageAssetId: 'asset-1', logoUrl: 'https://cdn.example.com/ignored.svg', altText: 'A' }] });
    expect(html).toContain('src="/api/cms/assets/asset-1"');
    expect(html).not.toContain('ignored.svg');
  });

  it('skips an item with neither imageAssetId nor logoUrl instead of rendering a broken <img>', () => {
    // Rule 18 target: dropping the `if (!src) return ''` guard makes this
    // render `<img src="">` — a visibly broken tile.
    const html = render({ items: [{ altText: 'orphan' }, { logoUrl: 'https://cdn.example.com/real.svg', altText: 'Real' }] });
    expect(html).not.toContain('src=""');
    expect((html.match(/<img /g) ?? []).length).toBe(1);
    expect(html).toContain('real.svg');
  });
});
