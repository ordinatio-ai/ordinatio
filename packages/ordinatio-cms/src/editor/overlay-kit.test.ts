// ===========================================
// TESTS: visual live-edit overlay kit (Task #155, Batch 12)
// ===========================================

import { describe, it, expect } from 'vitest';
import { buildEditorOverlayKit, wrapSlotForEditing, buildAddSectionZone, CMS_EDITOR_MESSAGE_SOURCE } from './overlay-kit';
import { escapeHtml } from '../templates/image-utils';

describe('wrapSlotForEditing', () => {
  it('returns the inner HTML UNCHANGED when slotId is undefined (a global/id-less section)', () => {
    const result = wrapSlotForEditing('<section>hi</section>', undefined, 'navigation', 'navigation', escapeHtml);
    expect(result).toBe('<section>hi</section>');
  });

  it('wraps the inner HTML with the real id/component/name as data attributes, controls present', () => {
    const result = wrapSlotForEditing('<section>hi</section>', 'slot-123', 'hero-split', 'hero', escapeHtml);
    expect(result).toContain('data-cms-slot="slot-123"');
    expect(result).toContain('data-cms-component="hero-split"');
    expect(result).toContain('data-cms-slot-name="hero"');
    expect(result).toContain('<section>hi</section>');
    expect(result).toContain('data-cms-action="edit"');
    expect(result).toContain('data-cms-action="move-up"');
    expect(result).toContain('data-cms-action="move-down"');
    expect(result).toContain('data-cms-action="remove"');
  });

  it('includes a drag grip ahead of the real action buttons — the only drag handle for the cluster', () => {
    const result = wrapSlotForEditing('<section>hi</section>', 'slot-123', 'hero-split', 'hero', escapeHtml);
    expect(result).toContain('ocms-cms-edit-grip');
    expect(result.indexOf('ocms-cms-edit-grip')).toBeLessThan(result.indexOf('data-cms-action="edit"'));
  });

  it('escapes a hostile id/component/name through the supplied escaper — no raw attribute breakout', () => {
    const result = wrapSlotForEditing('<section></section>', '"><script>x</script>', 'hero', 'hero', escapeHtml);
    expect(result).not.toContain('<script>x</script>');
    expect(result).toContain('&quot;&gt;&lt;script&gt;');
  });
});

describe('buildAddSectionZone', () => {
  it('a null afterSlotId renders an empty data-cms-after attribute (meaning: insert at the very start)', () => {
    const result = buildAddSectionZone(null, escapeHtml);
    expect(result).toContain('data-cms-after=""');
  });

  it('a real afterSlotId is escaped into the attribute', () => {
    const result = buildAddSectionZone('slot-abc', escapeHtml);
    expect(result).toContain('data-cms-after="slot-abc"');
  });

  it('always carries the add-after action and the hit-zone/button structure', () => {
    const result = buildAddSectionZone('slot-abc', escapeHtml);
    expect(result).toContain('data-cms-action="add-after"');
    expect(result).toContain('ocms-cms-add-zone__hit');
    expect(result).toContain('ocms-cms-add-zone__btn');
  });
});

describe('buildEditorOverlayKit', () => {
  it('returns one combined <style>+<script> block, script references every real action name used by the wrapper/zone builders', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toContain('<style>');
    expect(kit).toContain('</style>');
    expect(kit).toContain('<script>');
    expect(kit).toContain('</script>');
    for (const action of ['edit', 'move-up', 'move-down', 'remove', 'add-after']) {
      expect(kit).toContain(`data-cms-action="${action}"`);
    }
  });

  it('the script posts every message with the documented source marker, so a host app can distrust an unsourced postMessage', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toContain(`source: '${CMS_EDITOR_MESSAGE_SOURCE}'`);
  });

  it('the script wraps postMessage in a try/catch — never throws if there is no parent frame', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toMatch(/try\s*\{[\s\S]*window\.parent\.postMessage[\s\S]*\}\s*catch/);
  });

  it('postMessage specifies window.location.origin as the real targetOrigin — never the wildcard "*" (cross-origin leakage)', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toContain('window.parent.postMessage(');
    expect(kit).toContain('window.location.origin');
    expect(kit).not.toMatch(/postMessage\([^)]*,\s*'\*'\s*\)/);
  });

  it('the edit-controls cluster is position:fixed (viewport-anchored), not position:absolute (section-anchored) — 2026-10-15, so a hovered cluster never scrolls out of view on a tall section', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toMatch(/\.ocms-cms-edit-controls\s*\{[^}]*position:\s*fixed/);
  });

  it('the cluster\'s default top offset sits below the parent dashboard\'s own "Refresh" button (top:8px) — independent review, 2026-10-15: both defaulting to the same corner guaranteed a visual collision on every fresh page load', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toMatch(/\.ocms-cms-edit-controls\s*\{[^}]*top:\s*56px/);
  });

  it('persists and restores the drag offset via localStorage, wrapped in try/catch (private-browsing-safe, same convention as postMessage)', () => {
    const kit = buildEditorOverlayKit();
    expect(kit).toContain('ocms-cms-editor-controls-offset');
    expect(kit).toMatch(/try\s*\{[\s\S]*localStorage\.setItem[\s\S]*\}\s*catch/);
    expect(kit).toMatch(/try\s*\{[\s\S]*localStorage\.getItem[\s\S]*\}\s*catch/);
  });
});
