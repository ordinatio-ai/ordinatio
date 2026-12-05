// ===========================================
// VISUAL LIVE-EDIT OVERLAY KIT (Task #155, Batch 12)
// ===========================================
// A portable, framework-agnostic HTML/CSS/JS block that `renderer.ts`
// injects into a page's rendered document ONLY when `editMode: true`. It
// draws hover-reveal per-section controls (edit/move/remove) and a labeled
// "+ Add section" zone between sections, and posts a typed message to
// `window.parent` on every click — it never mutates anything itself. The
// host app (a dashboard page hosting this document in a same-origin
// iframe) owns all real UI and all mutation calls; this kit only reports
// intent.
//
// The per-section control cluster is `position: fixed` (2026-10-15, real
// owner report: it used to be `position: absolute` relative to the section
// itself, so on a tall section it would scroll out of view while the
// owner was still hovering inside it) — every cluster shares the same
// fixed anchor via CSS custom properties, dragged via a small grip handle
// (`.ocms-cms-edit-grip`) and persisted to localStorage, so a cluster
// dragged out of the way of a real page button (e.g. the nav's own CTA)
// stays out of the way on the next page load too. Double-click the grip
// to reset to the default corner; a drag that would leave the cluster
// mostly off-screen is clamped back into view on release.
//
// Because this one shared fixed position can be reached from any slot's
// hover, and the pointer's path there can cross a DIFFERENT slot along the
// way, the cluster also always carries a visible label naming the slot it
// actually belongs to (`.ocms-cms-edit-label`) — the owner's own explicit
// choice (over switching to a per-section-anchored `position: sticky`,
// which would have closed this risk by construction but meant the cluster
// no longer lives at one predictable screen spot) when this exact
// cross-section-misclick risk was found and raised directly, same day.
//
// Deliberately vanilla, zero dependencies, zero framework: the document
// this gets injected into is plain server-rendered HTML with no React/JS
// framework anywhere in the render path (confirmed directly — every
// section in templates/sections/*.ts is a pure HTML-string function). A
// React/JS-framework overlay would need to pull a framework into every
// edit-mode page load for no benefit; a ~60-line inline script does not.
//
// Click-delegation, not per-button listeners: controls are emitted as part
// of each slot's own wrapper HTML (see renderer.ts), so this script only
// needs ONE delegated click listener on `document`, resilient to this
// specific document never changing shape after it's parsed (static server
// HTML, not a live app).
// ===========================================
// DEPENDS ON: nothing — pure strings
// USED BY: ../templates/renderer.ts (editMode injection)
// ===========================================

/**
 * The typed contract for every message this kit's injected script posts to
 * `window.parent`. Exported so a host app's `window.addEventListener('message', ...)`
 * listener can narrow on `.type` with full type safety, without hand-
 * redefining this shape and risking drift from what the kit actually sends.
 * Every message implicitly also carries `source: 'ordinatio-cms-editor'`
 * (added by the injected script itself, not part of this union) — a host
 * app should check that field before trusting `.type` at all. The injected
 * script itself posts with `window.location.origin` as the explicit
 * targetOrigin (never `'*'`, confirmed by this package's own deep-audit
 * gate) — safe specifically BECAUSE this document is always embedded
 * same-origin (a dashboard page in the same Next.js app hosts the iframe),
 * so the iframe's own origin and the real parent's origin are always
 * identical in a genuine deployment; a mismatched embed simply never
 * receives the message rather than leaking it to an unexpected origin.
 */
export type CmsEditorOutboundMessage =
  | { type: 'cms:edit-section'; slotId: string; component: string }
  | { type: 'cms:add-section-after'; afterSlotId: string | null }
  | { type: 'cms:move-section'; slotId: string; direction: 'up' | 'down' }
  | { type: 'cms:remove-section'; slotId: string };

/** The literal value every message's `source` field carries — see the JSDoc above. */
export const CMS_EDITOR_MESSAGE_SOURCE = 'ordinatio-cms-editor' as const;

const EDITOR_OVERLAY_CSS = `
.ocms-cms-edit-controls {
  position: fixed; top: 56px; right: 8px; z-index: 2147483000;
  transform: translate(var(--ocms-cms-edit-dx, 0px), var(--ocms-cms-edit-dy, 0px));
  display: flex; align-items: center; gap: 4px; opacity: 0; transition: opacity 0.15s ease;
  pointer-events: none;
}
.ocms-cms-edit-slot:hover > .ocms-cms-edit-controls,
.ocms-cms-edit-controls:focus-within { opacity: 1; pointer-events: auto; }
.ocms-cms-edit-label {
  background: rgba(17, 17, 17, 0.72); color: #fff; border-radius: 6px;
  height: 32px; padding: 0 10px; max-width: 140px; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; text-transform: capitalize;
  display: flex; align-items: center;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 12px; line-height: 1;
}
.ocms-cms-edit-btn {
  background: rgba(17, 17, 17, 0.72); color: #fff; border: none; border-radius: 6px;
  min-width: 32px; height: 32px; padding: 0 10px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px; line-height: 1;
}
.ocms-cms-edit-btn:hover { background: rgba(17, 17, 17, 0.92); }
.ocms-cms-edit-grip {
  background: rgba(17, 17, 17, 0.72); color: #fff; border-radius: 6px;
  width: 20px; height: 32px; cursor: grab; user-select: none;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; line-height: 1; touch-action: none;
}
.ocms-cms-edit-grip:active { cursor: grabbing; background: rgba(17, 17, 17, 0.92); }
.ocms-cms-add-zone { position: relative; height: 0; }
.ocms-cms-add-zone__btn {
  position: absolute; left: 50%; top: 0; transform: translate(-50%, -50%) scale(0.92);
  opacity: 0; transition: opacity 0.15s ease, transform 0.15s ease;
  z-index: 2147483000; background: #111; color: #fff; border: none; border-radius: 999px;
  padding: 7px 16px; font-size: 13px; cursor: pointer; white-space: nowrap;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.ocms-cms-add-zone__hit { position: absolute; left: 0; right: 0; top: -16px; height: 32px; z-index: 2147482999; }
.ocms-cms-add-zone__hit:hover + .ocms-cms-add-zone__btn,
.ocms-cms-add-zone__btn:hover,
.ocms-cms-add-zone__btn:focus { opacity: 1; transform: translate(-50%, -50%) scale(1); }
`.trim();

const EDITOR_OVERLAY_SCRIPT = `
(function () {
  function post(msg) {
    try {
      window.parent.postMessage(Object.assign({ source: '${CMS_EDITOR_MESSAGE_SOURCE}' }, msg), window.location.origin);
    } catch (e) { /* no-op: no parent frame, or it refused the message */ }
  }

  // Drag-to-reposition (every .ocms-cms-edit-controls cluster shares the
  // SAME position:fixed anchor — see EDITOR_OVERLAY_CSS — so one shared
  // offset, applied via 2 CSS custom properties on the root element,
  // repositions whichever cluster is currently visible, consistently,
  // regardless of which section's slot the user happened to drag from.
  // Persisted to localStorage (same-origin across every page this editor
  // ever previews) so a dragged-away-from-a-real-CTA position survives a
  // reload instead of resetting to the default corner every time.
  //
  // Pointer Events (not separate mouse/touch listeners) — real owner
  // devices include a touchscreen; 'touch-action: none' on the grip
  // (EDITOR_OVERLAY_CSS) only has a real effect because pointerdown/move/up
  // fire for touch input too, unlike the mouse-only events this used
  // before. 'setPointerCapture' keeps move/up events routed to the grip
  // even if the pointer leaves it mid-drag (fast moves, small element).
  //
  // This drag/clamp/persist logic is intentionally NOT shared with
  // draggable-toolbar-button.tsx's own near-identical implementation (the
  // "Edit Navigation"/"Refresh" buttons, outside this iframe entirely) —
  // this file is a plain string injected into a sandboxed same-origin
  // iframe document with zero imports by design (see this file's own
  // header); that one is a real React client component in the host app.
  // Different runtimes, no build-time path between them.
  var OFFSET_STORAGE_KEY = 'ocms-cms-editor-controls-offset';
  function applyOffset(x, y) {
    document.documentElement.style.setProperty('--ocms-cms-edit-dx', x + 'px');
    document.documentElement.style.setProperty('--ocms-cms-edit-dy', y + 'px');
  }
  function readOffset() {
    var cs = getComputedStyle(document.documentElement);
    var x = parseFloat(cs.getPropertyValue('--ocms-cms-edit-dx')) || 0;
    var y = parseFloat(cs.getPropertyValue('--ocms-cms-edit-dy')) || 0;
    return { x: x, y: y };
  }
  // Keeps the cluster from becoming permanently unreachable after a drag
  // (or a since-shrunk window) leaves it mostly off-screen — the only
  // prior recovery was double-clicking a grip that's itself off-screen.
  // Reads the REAL rendered rect (not an assumed size) so it stays correct
  // if the cluster's own CSS ever changes.
  function clampIntoView(el) {
    var rect = el.getBoundingClientRect();
    // A zero-sized rect means this element hasn't actually been laid out/
    // painted yet (opacity:0 still lays out normally — a real cluster is
    // never genuinely zero-sized once parsed) — never "correct" a position
    // based on a measurement that isn't real yet.
    if (rect.width === 0 && rect.height === 0) return;
    var margin = 24;
    var dx = 0, dy = 0;
    if (rect.right < margin) dx = margin - rect.right;
    else if (rect.left > window.innerWidth - margin) dx = (window.innerWidth - margin) - rect.left;
    if (rect.bottom < margin) dy = margin - rect.bottom;
    else if (rect.top > window.innerHeight - margin) dy = (window.innerHeight - margin) - rect.top;
    if (dx || dy) {
      var current = readOffset();
      applyOffset(current.x + dx, current.y + dy);
    }
  }
  (function restoreOffset() {
    try {
      var raw = window.localStorage.getItem(OFFSET_STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') applyOffset(parsed.x, parsed.y);
    } catch (e) { /* no-op: storage unavailable (private browsing, etc.) — default position is fine */ }
    var anyCluster = document.querySelector('.ocms-cms-edit-controls');
    if (anyCluster) clampIntoView(anyCluster);
  })();

  var drag = null; // { startX, startY, baseX, baseY, clusterEl }
  document.addEventListener('pointerdown', function (e) {
    var target = e.target;
    if (!(target instanceof Element)) return;
    var grip = target.closest('.ocms-cms-edit-grip');
    if (!grip) return;
    var base = readOffset();
    drag = { startX: e.clientX, startY: e.clientY, baseX: base.x, baseY: base.y, clusterEl: grip.closest('.ocms-cms-edit-controls') };
    if (grip.setPointerCapture) { try { grip.setPointerCapture(e.pointerId); } catch (e2) { /* no-op */ } }
    e.preventDefault();
  });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return;
    applyOffset(drag.baseX + (e.clientX - drag.startX), drag.baseY + (e.clientY - drag.startY));
  });
  document.addEventListener('pointerup', function () {
    if (!drag) return;
    if (drag.clusterEl) clampIntoView(drag.clusterEl);
    drag = null;
    try { window.localStorage.setItem(OFFSET_STORAGE_KEY, JSON.stringify(readOffset())); } catch (e) { /* no-op */ }
  });
  document.addEventListener('dblclick', function (e) {
    var target = e.target;
    if (!(target instanceof Element) || !target.closest('.ocms-cms-edit-grip')) return;
    applyOffset(0, 0);
    try { window.localStorage.removeItem(OFFSET_STORAGE_KEY); } catch (e) { /* no-op */ }
  });

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!(target instanceof Element)) return;
    var editBtn = target.closest('[data-cms-action="edit"]');
    if (editBtn) {
      var wrap = editBtn.closest('[data-cms-slot]');
      if (wrap) post({ type: 'cms:edit-section', slotId: wrap.getAttribute('data-cms-slot'), component: wrap.getAttribute('data-cms-component') });
      return;
    }
    var removeBtn = target.closest('[data-cms-action="remove"]');
    if (removeBtn) {
      var wrapR = removeBtn.closest('[data-cms-slot]');
      if (wrapR) post({ type: 'cms:remove-section', slotId: wrapR.getAttribute('data-cms-slot') });
      return;
    }
    var upBtn = target.closest('[data-cms-action="move-up"]');
    if (upBtn) {
      var wrapU = upBtn.closest('[data-cms-slot]');
      if (wrapU) post({ type: 'cms:move-section', slotId: wrapU.getAttribute('data-cms-slot'), direction: 'up' });
      return;
    }
    var downBtn = target.closest('[data-cms-action="move-down"]');
    if (downBtn) {
      var wrapD = downBtn.closest('[data-cms-slot]');
      if (wrapD) post({ type: 'cms:move-section', slotId: wrapD.getAttribute('data-cms-slot'), direction: 'down' });
      return;
    }
    var addBtn = target.closest('[data-cms-action="add-after"]');
    if (addBtn) {
      post({ type: 'cms:add-section-after', afterSlotId: addBtn.getAttribute('data-cms-after') || null });
      return;
    }
  });
})();
`.trim();

/**
 * The `<style>`+`<script>` block `renderer.ts` injects before `</body>`
 * when `editMode: true`. Returned as one string (not two) so the call site
 * stays a single splice point.
 */
export function buildEditorOverlayKit(): string {
  return `<style>${EDITOR_OVERLAY_CSS}</style>\n<script>${EDITOR_OVERLAY_SCRIPT}</script>`;
}

/**
 * Builds one slot's edit-mode wrapper: the hover-reveal control cluster
 * (a drag grip, then edit/move-up/move-down/remove) around its real
 * rendered HTML. Returns the UNWRAPPED `innerHtml` unchanged if `slotId`
 * is undefined (global nav/footer sections — see PageSlot.id's own doc
 * comment) since there is no per-page row to attach edit controls to.
 */
export function wrapSlotForEditing(innerHtml: string, slotId: string | undefined, component: string, slotName: string, escapeAttr: (s: string) => string): string {
  if (!slotId) return innerHtml;
  const id = escapeAttr(slotId);
  const comp = escapeAttr(component);
  const name = escapeAttr(slotName);
  return (
    `<div class="ocms-cms-edit-slot" data-cms-slot="${id}" data-cms-component="${comp}" data-cms-slot-name="${name}">` +
    `<div class="ocms-cms-edit-controls">` +
    `<span class="ocms-cms-edit-grip" title="Drag to move — double-click to reset position" aria-hidden="true">⠿</span>` +
    // This slot's own name, always correct for whichever cluster is
    // actually visible — the real safeguard against the risk that moving
    // the pointer toward this shared, fixed-position cluster can cross a
    // DIFFERENT section along the way: if the label doesn't say the
    // section you meant to edit, don't click yet.
    `<span class="ocms-cms-edit-label">${name}</span>` +
    `<button type="button" class="ocms-cms-edit-btn" data-cms-action="edit" title="Edit this section" aria-label="Edit this section">Edit</button>` +
    `<button type="button" class="ocms-cms-edit-btn" data-cms-action="move-up" title="Move up" aria-label="Move section up">&uarr;</button>` +
    `<button type="button" class="ocms-cms-edit-btn" data-cms-action="move-down" title="Move down" aria-label="Move section down">&darr;</button>` +
    `<button type="button" class="ocms-cms-edit-btn" data-cms-action="remove" title="Remove this section" aria-label="Remove this section">Remove</button>` +
    `</div>` +
    innerHtml +
    `</div>`
  );
}

/**
 * Builds the "+ Add section" zone that sits between two (or before the
 * first, or after the last) editable slots. `afterSlotId: null` means
 * "insert at the very start of this page's own slots" — the correct
 * meaning both for the true top of the page AND for right after a global
 * (id-less) nav section, since global sections are always fixed-position
 * (see GLOBAL_SECTION_KEYS) and never a real insertion anchor themselves.
 */
export function buildAddSectionZone(afterSlotId: string | null, escapeAttr: (s: string) => string): string {
  const after = afterSlotId ? escapeAttr(afterSlotId) : '';
  return (
    `<div class="ocms-cms-add-zone">` +
    `<div class="ocms-cms-add-zone__hit"></div>` +
    `<button type="button" class="ocms-cms-add-zone__btn" data-cms-action="add-after" data-cms-after="${after}">+ Add section</button>` +
    `</div>`
  );
}
