// ===========================================
// TESTS: EDITOR_OVERLAY_SCRIPT — REAL EXECUTION (Batch 12 Task #164)
// ===========================================
// overlay-kit.test.ts only ever string-matches the script's literal
// source (`toContain`/`toMatch` against the template-literal text) — it
// never actually INJECTS and RUNS the script, so a real click on a real
// "Edit"/"Remove"/"Move"/"Add" button has never been proven to post the
// right message. Found by independent WorldClass review of the whole
// visual-editor batch (Task #164): this is the literal entry point of the
// entire feature (a user's click) and it had zero behavioral coverage.
//
// This file builds a REAL document via the real `jsdom` package (not
// vitest's own test-runner jsdom environment, which never executes
// injected <script> content by design) with `runScripts: 'dangerously'`
// — the one jsdom mode that genuinely parses and RUNS an inline <script>
// tag exactly like a real browser would, no eval()/new Function() needed
// anywhere in this file or in production code. The HTML it builds is
// assembled from the SAME real production functions renderer.ts actually
// calls (`wrapSlotForEditing`, `buildAddSectionZone`, `buildEditorOverlayKit`)
// — not a hand-rewritten equivalent of the markup or the script.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { buildEditorOverlayKit, wrapSlotForEditing, buildAddSectionZone, CMS_EDITOR_MESSAGE_SOURCE } from './overlay-kit';
import { escapeHtml } from '../templates/image-utils';

const ORIGIN = 'https://example.com';

function buildRealDocument(bodyHtml: string): JSDOM {
  const html = `<!DOCTYPE html><html><head></head><body>${bodyHtml}\n${buildEditorOverlayKit()}</body></html>`;
  return new JSDOM(html, { url: `${ORIGIN}/`, runScripts: 'dangerously' });
}

describe('EDITOR_OVERLAY_SCRIPT — real click execution (not just string-matched)', () => {
  it('a real click on a real "Edit" button genuinely posts window.parent.postMessage with the exact CmsEditorOutboundMessage shape, to the real origin', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero content</p>', 'slot-1', 'hero-split', 'hero', escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    const editBtn = dom.window.document.querySelector('[data-cms-action="edit"]') as HTMLElement;
    expect(editBtn).not.toBeNull();
    editBtn.click();

    expect(postMessageSpy).toHaveBeenCalledTimes(1);
    expect(postMessageSpy).toHaveBeenCalledWith(
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:edit-section', slotId: 'slot-1', component: 'hero-split' },
      ORIGIN,
    );
  });

  it('a real click on "Remove" posts cms:remove-section with the real slotId', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-2', 'hero-split', 'hero', escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('[data-cms-action="remove"]') as HTMLElement).click();

    expect(postMessageSpy).toHaveBeenCalledWith(
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:remove-section', slotId: 'slot-2' },
      ORIGIN,
    );
  });

  it('a real click on "Move up" / "Move down" each post cms:move-section with the correct, DISTINCT direction — not hardcoded to one', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-3', 'hero-split', 'hero', escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('[data-cms-action="move-up"]') as HTMLElement).click();
    (dom.window.document.querySelector('[data-cms-action="move-down"]') as HTMLElement).click();

    expect(postMessageSpy).toHaveBeenNthCalledWith(1,
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:move-section', slotId: 'slot-3', direction: 'up' },
      ORIGIN,
    );
    expect(postMessageSpy).toHaveBeenNthCalledWith(2,
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:move-section', slotId: 'slot-3', direction: 'down' },
      ORIGIN,
    );
  });

  it('a real click on "+ Add section" with a real afterSlotId posts cms:add-section-after with that id', () => {
    const dom = buildRealDocument(buildAddSectionZone('slot-before', escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('[data-cms-action="add-after"]') as HTMLElement).click();

    expect(postMessageSpy).toHaveBeenCalledWith(
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:add-section-after', afterSlotId: 'slot-before' },
      ORIGIN,
    );
  });

  it('a real click on the TOP "+ Add section" zone (null afterSlotId, empty data-cms-after attribute) posts afterSlotId: null — the real `|| null` fallback actually firing, not just the attribute being absent', () => {
    const dom = buildRealDocument(buildAddSectionZone(null, escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('[data-cms-action="add-after"]') as HTMLElement).click();

    expect(postMessageSpy).toHaveBeenCalledWith(
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:add-section-after', afterSlotId: null },
      ORIGIN,
    );
  });

  it('clicking real page content with NO matching data-cms-action ancestor posts nothing at all', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p data-testid="plain">Just words, not a control</p>', 'slot-4', 'hero-split', 'hero', escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('[data-testid="plain"]') as HTMLElement).click();

    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it('a click on an "Edit" button with NO data-cms-slot ancestor (a malformed/manually-edited DOM) posts nothing — the wrap.closest() guard genuinely protects against a null wrapper, not just in theory', () => {
    const dom = buildRealDocument('<button type="button" data-cms-action="edit">Edit</button>');
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('[data-cms-action="edit"]') as HTMLElement).click();

    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it('a click on a DESCENDANT of the Edit button (e.g. an icon inside it) still resolves via .closest() and posts the right message — real event-target bubbling, not a hand-simulated click', () => {
    const wrapped = wrapSlotForEditing('<p>Hero</p>', 'slot-5', 'hero-split', 'hero', escapeHtml);
    const dom = buildRealDocument(wrapped);
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    const editBtn = dom.window.document.querySelector('[data-cms-action="edit"]') as HTMLElement;
    const icon = dom.window.document.createElement('span');
    icon.textContent = '✎';
    editBtn.appendChild(icon);
    icon.click();

    expect(postMessageSpy).toHaveBeenCalledWith(
      { source: CMS_EDITOR_MESSAGE_SOURCE, type: 'cms:edit-section', slotId: 'slot-5', component: 'hero-split' },
      ORIGIN,
    );
  });
});

describe('drag-to-reposition the edit-controls cluster (real owner report, 2026-10-15: the cluster used to scroll out of view on a tall hovered section)', () => {
  // Pointer Events, not Mouse Events — the real script listens for
  // pointerdown/pointermove/pointerup (so dragging also works on a
  // touchscreen; see overlay-kit.ts's own header for why).
  function dispatchPointer(win: Window, el: Element | Document, type: string, clientX: number, clientY: number) {
    el.dispatchEvent(new win.PointerEvent(type, { bubbles: true, cancelable: true, clientX, clientY, pointerId: 1 }));
  }
  function readOffset(win: Window & typeof globalThis) {
    const cs = win.getComputedStyle(win.document.documentElement);
    return {
      x: parseFloat(cs.getPropertyValue('--ocms-cms-edit-dx')) || 0,
      y: parseFloat(cs.getPropertyValue('--ocms-cms-edit-dy')) || 0,
    };
  }

  it('dragging the grip moves the shared CSS offset by the real pointer delta, not a hardcoded step', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-6', 'hero-split', 'hero', escapeHtml));
    const win = dom.window as unknown as Window & typeof globalThis;
    const grip = win.document.querySelector('.ocms-cms-edit-grip') as HTMLElement;

    dispatchPointer(win, grip, 'pointerdown', 100, 100);
    dispatchPointer(win, win.document, 'pointermove', 140, 175);

    expect(readOffset(win)).toEqual({ x: 40, y: 75 });
  });

  it('a genuine drag (grip pointerdown -> move -> pointerup) persists the final offset to localStorage, keyed under ocms-cms-editor-controls-offset', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-7', 'hero-split', 'hero', escapeHtml));
    const win = dom.window as unknown as Window & typeof globalThis;
    const grip = win.document.querySelector('.ocms-cms-edit-grip') as HTMLElement;

    dispatchPointer(win, grip, 'pointerdown', 0, 0);
    dispatchPointer(win, win.document, 'pointermove', -30, 20);
    dispatchPointer(win, win.document, 'pointerup', -30, 20);

    expect(JSON.parse(win.localStorage.getItem('ocms-cms-editor-controls-offset')!)).toEqual({ x: -30, y: 20 });
  });

  it('a previously-persisted offset is restored on load — the same-origin-across-pages case: a position dragged away from a real CTA on one page stays away on the next page load', () => {
    const seeded = buildRealDocument('<p>First page, only to seed storage</p>');
    (seeded.window as unknown as Window & typeof globalThis).localStorage.setItem(
      'ocms-cms-editor-controls-offset',
      JSON.stringify({ x: 55, y: -12 }),
    );
    const persistedValue = (seeded.window as unknown as Window & typeof globalThis).localStorage.getItem('ocms-cms-editor-controls-offset')!;

    // A fresh JSDOM instance stands in for a fresh page load of the SAME
    // origin — jsdom doesn't share storage between separate instances the
    // way a real browser persists it across navigations, so the saved
    // value is carried over explicitly here to model that real persistence.
    // A real-sized viewport (jsdom defaults to 1024x768) keeps the restore
    // path's own clampIntoView() call a no-op here — this test is purely
    // about the restore, not the clamp (see the dedicated clamp tests below).
    const html = `<!DOCTYPE html><html><head></head><body><p>Second page</p>\n${buildEditorOverlayKit()}</body></html>`;
    const dom = new JSDOM(html, {
      url: `${ORIGIN}/`,
      runScripts: 'dangerously',
      beforeParse(win) {
        win.localStorage.setItem('ocms-cms-editor-controls-offset', persistedValue);
      },
    });
    const win = dom.window as unknown as Window & typeof globalThis;

    expect(readOffset(win)).toEqual({ x: 55, y: -12 });
  });

  it('double-clicking the grip resets the offset to zero and clears the persisted value', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-8', 'hero-split', 'hero', escapeHtml));
    const win = dom.window as unknown as Window & typeof globalThis;
    const grip = win.document.querySelector('.ocms-cms-edit-grip') as HTMLElement;

    dispatchPointer(win, grip, 'pointerdown', 0, 0);
    dispatchPointer(win, win.document, 'pointermove', 60, 60);
    dispatchPointer(win, win.document, 'pointerup', 60, 60);
    expect(readOffset(win)).toEqual({ x: 60, y: 60 });

    grip.dispatchEvent(new win.MouseEvent('dblclick', { bubbles: true, cancelable: true }));

    expect(readOffset(win)).toEqual({ x: 0, y: 0 });
    expect(win.localStorage.getItem('ocms-cms-editor-controls-offset')).toBeNull();
  });

  it('a drag on ONE slot\'s grip repositions every slot\'s cluster consistently — they share one offset, not a per-slot one', () => {
    const twoSlots =
      wrapSlotForEditing('<p>Hero</p>', 'slot-9a', 'hero-split', 'hero', escapeHtml) +
      wrapSlotForEditing('<p>FAQ</p>', 'slot-9b', 'faq-accordion', 'faq', escapeHtml);
    const dom = buildRealDocument(twoSlots);
    const win = dom.window as unknown as Window & typeof globalThis;
    const firstGrip = win.document.querySelectorAll('.ocms-cms-edit-grip')[0] as HTMLElement;

    dispatchPointer(win, firstGrip, 'pointerdown', 0, 0);
    dispatchPointer(win, win.document, 'pointermove', 25, 10);
    dispatchPointer(win, win.document, 'pointerup', 25, 10);

    // Both clusters read the SAME --ocms-cms-edit-dx/dy custom properties
    // (set once on <html>), so there is only one offset to check — but
    // confirm both real clusters exist and the shared value is live.
    expect(win.document.querySelectorAll('.ocms-cms-edit-controls').length).toBe(2);
    expect(readOffset(win)).toEqual({ x: 25, y: 10 });
  });

  it('a plain click on the grip (no movement) posts nothing — the grip is not a data-cms-action control', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-10', 'hero-split', 'hero', escapeHtml));
    const postMessageSpy = vi.spyOn(dom.window.parent, 'postMessage');

    (dom.window.document.querySelector('.ocms-cms-edit-grip') as HTMLElement).click();

    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it('pointerdown/pointermove OUTSIDE the grip never starts a drag — only the grip is a drag handle, not the whole cluster', () => {
    const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-11', 'hero-split', 'hero', escapeHtml));
    const win = dom.window as unknown as Window & typeof globalThis;
    const editBtn = win.document.querySelector('[data-cms-action="edit"]') as HTMLElement;

    dispatchPointer(win, editBtn, 'pointerdown', 0, 0);
    dispatchPointer(win, win.document, 'pointermove', 200, 200);

    expect(readOffset(win)).toEqual({ x: 0, y: 0 });
  });

  // Finding from independent review (2026-10-15): the original drag had no
  // escape hatch if dragged off-screen other than double-clicking a grip
  // that was itself now off-screen. jsdom has no real layout engine — every
  // element's getBoundingClientRect() is zeroed out by default — so these
  // tests stub it to reflect what a real browser would compute, the
  // standard jsdom technique for exercising layout-dependent logic.
  describe('clamp-into-view on release (no permanent off-screen trap)', () => {
    it('a release that would leave the cluster mostly past the right edge is corrected back into view, not left where it was dropped', () => {
      const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-12', 'hero-split', 'hero', escapeHtml));
      const win = dom.window as unknown as Window & typeof globalThis;
      const grip = win.document.querySelector('.ocms-cms-edit-grip') as HTMLElement;
      const cluster = win.document.querySelector('.ocms-cms-edit-controls') as HTMLElement;
      Object.defineProperty(win, 'innerWidth', { value: 1024, configurable: true });
      Object.defineProperty(win, 'innerHeight', { value: 768, configurable: true });
      cluster.getBoundingClientRect = () => ({
        top: 56, bottom: 88, left: 1010, right: 1180, width: 170, height: 32,
      }) as () => DOMRect;

      dispatchPointer(win, grip, 'pointerdown', 0, 0);
      dispatchPointer(win, win.document, 'pointermove', 1000, 0);
      dispatchPointer(win, win.document, 'pointerup', 1000, 0);

      // Drag itself requests (1000, 0); clamp then adds (1024-24)-1010 = -10
      // on top of that, since the stubbed rect's left edge (1010) is past
      // the right-side margin threshold (1000).
      expect(readOffset(win)).toEqual({ x: 990, y: 0 });
    });

    it('a release that stays safely within the viewport is left exactly where it was dropped — the clamp is a correction, not a constant nudge', () => {
      const dom = buildRealDocument(wrapSlotForEditing('<p>Hero</p>', 'slot-13', 'hero-split', 'hero', escapeHtml));
      const win = dom.window as unknown as Window & typeof globalThis;
      const grip = win.document.querySelector('.ocms-cms-edit-grip') as HTMLElement;
      const cluster = win.document.querySelector('.ocms-cms-edit-controls') as HTMLElement;
      Object.defineProperty(win, 'innerWidth', { value: 1024, configurable: true });
      Object.defineProperty(win, 'innerHeight', { value: 768, configurable: true });
      cluster.getBoundingClientRect = () => ({
        top: 200, bottom: 232, left: 400, right: 550, width: 150, height: 32,
      }) as () => DOMRect;

      dispatchPointer(win, grip, 'pointerdown', 0, 0);
      dispatchPointer(win, win.document, 'pointermove', 15, 15);
      dispatchPointer(win, win.document, 'pointerup', 15, 15);

      expect(readOffset(win)).toEqual({ x: 15, y: 15 });
    });

    it('a persisted offset that would now leave the cluster off-screen (e.g. the window shrank since it was saved) is corrected on load, not just on drag release', () => {
      const html = `<!DOCTYPE html><html><head></head><body>${wrapSlotForEditing('<p>Hero</p>', 'slot-14', 'hero-split', 'hero', escapeHtml)}\n${buildEditorOverlayKit()}</body></html>`;
      const dom = new JSDOM(html, {
        url: `${ORIGIN}/`,
        runScripts: 'dangerously',
        beforeParse(win) {
          win.localStorage.setItem('ocms-cms-editor-controls-offset', JSON.stringify({ x: 900, y: 0 }));
          Object.defineProperty(win, 'innerWidth', { value: 800, configurable: true });
          Object.defineProperty(win, 'innerHeight', { value: 600, configurable: true });
          win.Element.prototype.getBoundingClientRect = function () {
            return { top: 56, bottom: 88, left: 900, right: 1050, width: 150, height: 32 } as DOMRect;
          };
        },
      });
      const win = dom.window as unknown as Window & typeof globalThis;

      // left(900) > innerWidth-margin (800-24=776) -> dx = 776-900 = -124
      expect(readOffset(win)).toEqual({ x: 776, y: 0 });
    });
  });
});

describe('the per-section slot-name label (independent review, 2026-10-15: the owner\'s chosen mitigation for the shared fixed-position cluster\'s cross-section misclick risk)', () => {
  it('renders the real slot name, escaped, so the owner can confirm which section the visible cluster targets before clicking', () => {
    const result = wrapSlotForEditing('<section>hi</section>', 'slot-15', 'hero-split', 'hero', escapeHtml);
    expect(result).toContain('<span class="ocms-cms-edit-label">hero</span>');
  });

  it('a hostile slot name is escaped through the supplied escaper — no raw text/attribute breakout via the label', () => {
    const result = wrapSlotForEditing('<section></section>', 'slot-16', 'hero-split', '<script>alert(1)</script>', escapeHtml);
    expect(result).not.toContain('<script>alert(1)</script>');
    expect(result).toContain('&lt;script&gt;');
  });

  it('two different slots show their OWN distinct names, not a shared/stale one', () => {
    const twoSlots =
      wrapSlotForEditing('<p>Hero</p>', 'slot-17a', 'hero-split', 'hero', escapeHtml) +
      wrapSlotForEditing('<p>FAQ</p>', 'slot-17b', 'faq-accordion', 'faq', escapeHtml);
    const dom = buildRealDocument(twoSlots);
    const labels = Array.from(dom.window.document.querySelectorAll('.ocms-cms-edit-label')).map((el) => el.textContent);
    expect(labels).toEqual(['hero', 'faq']);
  });
});
