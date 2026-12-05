// Section transitions: the page script.
//
// It measures each section once (and again when the window or a section
// changes size) and puts classes on it. It moves nothing itself: the look and
// every movement are in the stylesheet (./css.ts) and are played by the
// browser. Without the script the page scrolls the plain way.
//
// The two moves, as roles:
//   - STACK ("slide over"): a section stays put once it is fully in view, and
//     the next one slides up over it. A section taller than the window first
//     scrolls to its end, then stays.
//   - LIFT ("slide up"): a section slides up and away like a curtain, and the
//     next one is already there behind it (UNDER), standing still and filling
//     the window. It must look as if it has always been there.
//     How the waiting section stands still: its content is fixed to the
//     window, and the section itself is a window-high opening that scrolls
//     right behind the curtain and shows the fixed content only inside itself.
//     The browser does this by itself on every frame, so nothing lags when
//     scrolling fast. (Clipping from a script on every scroll frame was tried
//     and lagged; do not go back to it.)
//
// The script takes nothing from the visitor, the address or the network. The
// picks reach it as `data-ocms-transition="in/out"` on each section, written
// by the server from a fixed list of words (./words.ts). A word that is not
// on the list here is ignored and the plain move is used.
//
// Kept as plain old JavaScript in one string: it runs in the visitor's
// browser as it is, with no build step.

export const SECTION_TRANSITIONS_SCRIPT = `(function () {
  var parts = [].slice.call(document.querySelectorAll('.ocms-transition[data-ocms-transition]'));
  if (!parts.length || !window.CSS || !CSS.supports('position', 'sticky')) return;
  // All sections must sit side by side in one parent (normally the body): staying put only works among siblings.
  var home = parts[0].parentNode;
  for (var h = 1; h < parts.length; h++) if (parts[h].parentNode !== home) return;
  var T = 'ocms-transition';
  var MARKS = ['stack', 'lift', 'under', 'iris', 'tight', 'fill', 'in-tilt-right', 'in-tilt-left', 'in-pull', 'in-wave', 'in-zigzag', 'in-porthole', 'in-curtains', 'out-tilt-right', 'out-tilt-left', 'out-melt', 'out-teeth', 'out-peel', 'out-sink', 'out-sink-right', 'out-sink-left'].map(function (m) { return T + '--' + m; });
  var IN = { 'tilt-right': T + '--in-tilt-right', 'tilt-left': T + '--in-tilt-left', pull: T + '--in-pull', wave: T + '--in-wave', zigzag: T + '--in-zigzag' };
  // These two show the section through an opening that grows (a circle, or a slit from the middle). The section itself stands still, like one that waits behind a curtain.
  var IRIS = { porthole: T + '--in-porthole', curtains: T + '--in-curtains' };
  // Ways to leave for a section that STAYS and gets covered: it sinks back, like a card pushed into the deck, while the next section comes over it.
  var SINK = { sink: T + '--out-sink', 'sink-tilt-right': T + '--out-sink-right', 'sink-tilt-left': T + '--out-sink-left' };
  var OUT = { 'up-tilt-right': T + '--out-tilt-right', 'up-tilt-left': T + '--out-tilt-left', 'up-melt': T + '--out-melt', 'up-teeth': T + '--out-teeth', 'up-peel': T + '--out-peel' };
  function has(map, key) { return Object.prototype.hasOwnProperty.call(map, key); }
  // The lively moves need a browser that can tie an animation to the scroll, and a visitor who has not asked for less motion. Otherwise the plain moves are used.
  var lively = CSS.supports('animation-timeline: view()') && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // What was picked for each section: "in/out". The server writes it from a fixed set of words; anything else is ignored here and the plain move is used.
  var picks = parts.map(function (p) { return (p.getAttribute('data-ocms-transition') || '').split('/'); });
  // A calm section (one people press things in, such as questions and answers) only ever slides over and slides up, the plain way: a lively move there gets in the way.
  function calm(n) { return parts[n].hasAttribute('data-ocms-transition-calm'); }
  function pickIn(n) { var v = picks[n][0] || ''; if (calm(n)) return 'over'; return has(IN, v) || has(IRIS, v) ? v : 'over'; }
  function pickOut(n) { var v = picks[n][1] || ''; if (calm(n)) return v === 'up' || has(OUT, v) ? 'up' : 'stay'; return v === 'up' || has(OUT, v) || has(SINK, v) ? v : 'stay'; }
  function lifts(n) { var want = pickOut(n); return want === 'up' || has(OUT, want); }
  var last = '';
  function mark() { return window.innerHeight + '|' + window.innerWidth + '|' + parts.map(function (p) { return p.offsetHeight; }).join(','); }
  function child(part, name) {
    for (var i = 0; i < part.children.length; i++) if (part.children[i].classList.contains(name)) return part.children[i];
    return null;
  }
  // A section's content sits in one inner box (the server writes it; made here if it is missing). While the section waits, that box is fixed to the window; otherwise the box changes nothing.
  function box(part) {
    var inner = child(part, T + '__box');
    if (inner) return inner;
    inner = document.createElement('div');
    inner.className = T + '__box';
    while (part.firstChild) inner.appendChild(part.firstChild);
    part.appendChild(inner);
    return inner;
  }
  // A shaped edge is a small strip of its own (once per section and side): the strip carries the shadow, the shape inside it changes.
  function edge(part, side) {
    if (child(part, T + '__edge--' + side)) return;
    var strip = document.createElement('div');
    strip.className = T + '__edge ' + T + '__edge--' + side;
    strip.setAttribute('aria-hidden', 'true');
    strip.appendChild(document.createElement('i'));
    part.appendChild(strip);
  }
  // The soft dark rim around a growing opening (once per section). It sits behind the section's content.
  function ring(part) {
    if (child(part, T + '__ring')) return;
    var rim = document.createElement('div');
    rim.className = T + '__ring';
    rim.setAttribute('aria-hidden', 'true');
    part.insertBefore(rim, part.firstChild);
  }
  var CLEAR = { '': 1, transparent: 1, 'rgba(0, 0, 0, 0)': 1 };
  function shade(el) { return getComputedStyle(el).backgroundColor; }
  // The color of the page itself, for a section that has none of its own.
  function pageColor() {
    var color = shade(document.body);
    if (CLEAR[color]) color = shade(document.documentElement);
    return CLEAR[color] ? '#fff' : color;
  }
  function shown(el) { return el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT' && el.tagName !== 'TEMPLATE'; }
  // The color of a section, for the bump that grows out of its edge: the section's own background, else that of its first child that has one (looked for one level further down as well), else the page's.
  function colorOf(part, page) {
    var roots = [].filter.call(box(part).children, shown);
    for (var depth = 0; depth < 3 && roots.length; depth++) {
      for (var i = 0; i < roots.length; i++) { var color = shade(roots[i]); if (!CLEAR[color]) return color; }
      roots = [].filter.call(roots[0].children, shown);
    }
    return page;
  }
  // The next thing on the page after a section: the next section, or the bottom bar.
  function after(el) {
    var next = el.nextElementSibling;
    while (next && !shown(next)) next = next.nextElementSibling;
    return next;
  }
  function fit() {
    var tall = window.innerHeight;
    document.documentElement.style.setProperty('--ocms-tr-vh', tall + 'px');
    // Measure every section as it is by itself, before any of them is stretched to fill the window.
    parts.forEach(function (p, n) {
      MARKS.forEach(function (m) { p.classList.remove(m); });
      // Every section's place in the window gets a name, so the section before it can move in step with it.
      p.style.viewTimelineName = '--ocms-tr-part, --ocms-tr-s' + n;
      p.style.animationTimeline = '';
      p.style.animationRangeStart = '';
    });
    home.style.setProperty('timeline-scope', parts.map(function (p, n) { return '--ocms-tr-s' + n; }).join(', '));
    [].forEach.call(home.children, function (el) { el.classList.remove(T + '-after'); el.classList.remove(T + '-end'); });
    var own = parts.map(function (p) { return p.offsetHeight; });
    var page = pageColor();
    document.documentElement.style.setProperty('--ocms-tr-page', page);
    var colors = parts.map(function (p) { return colorOf(p, page); });
    var role = parts.map(function () { return 'stack'; });
    for (var i = 0; i + 1 < parts.length; i++) {
      // A section can only lift away from a section that stays: two in a row that both want to lift fall back to the slide over.
      if (role[i] !== 'stack' || !lifts(i) || lifts(i + 1)) continue;
      // The waiting section must fit in the window. If it is a little too tall, its empty space above and below is trimmed first.
      if (own[i + 1] > tall) { parts[i + 1].classList.add(T + '--tight'); own[i + 1] = parts[i + 1].offsetHeight; }
      if (own[i + 1] <= tall) { role[i] = 'lift'; role[i + 1] = 'under'; }
      else { parts[i + 1].classList.remove(T + '--tight'); own[i + 1] = parts[i + 1].offsetHeight; }
    }
    // A section that comes in through a growing opening: it must fit in the window too, and the section before it must be one that stays.
    for (var k = 1; k < parts.length; k++) {
      if (!lively || role[k] !== 'stack' || !has(IRIS, pickIn(k)) || role[k - 1] === 'lift') continue;
      if (own[k] > tall) { parts[k].classList.add(T + '--tight'); own[k] = parts[k].offsetHeight; }
      if (own[k] <= tall) role[k] = 'iris';
      else { parts[k].classList.remove(T + '--tight'); own[k] = parts[k].offsetHeight; }
    }
    parts.forEach(function (p, n) {
      if (role[n] === 'under') { box(p); p.style.setProperty('--ocms-tr-up', Math.max(0, own[n - 1] - 3) + 'px'); }  // 3px short of the curtain's top edge, so no thin line of this section shows above the curtain when its height is not a whole number of pixels
      if (role[n] === 'iris') { box(p); ring(p); p.classList.add(T + '--under', T + '--iris', IRIS[pickIn(n)]); }
      else if (lively && role[n] === 'lift' && pickOut(n) === 'up-peel') {
        // Sticker peel: the section does not slide up. It stays put and is peeled away from its bottom right corner, in step with the section underneath coming into place. A short section starts peeling once it has come to rest at the top.
        p.classList.add(T + '--stack', T + '--out-peel');
        p.style.animationTimeline = '--ocms-tr-s' + (n + 1);
        p.style.animationRangeStart = 'entry ' + Math.max(0, ((tall - own[n]) / tall) * 100).toFixed(2) + '%';
      }
      else p.classList.add(T + '--' + role[n]);
      // Later sections lie on top of earlier ones. A waiting section lies just under its curtain, so the curtain's shadow falls on it.
      p.style.setProperty('--ocms-tr-z', String(4 + n * 2 - (role[n] === 'under' ? 3 : 0)));
      // A section taller than the window scrolls through to its end before it stays.
      p.style.setProperty('--ocms-tr-stick', Math.min(0, tall - own[n]) + 'px');
      p.style.setProperty('--ocms-tr-bg', colors[n]);
      // How a section that slides over comes in. A section that will slide up later can still come in with a shaped top edge.
      var comes = n > 0 && (role[n] === 'stack' || role[n] === 'lift') ? pickIn(n) : '';
      var shaped = comes === 'pull' || comes === 'wave' || comes === 'zigzag';
      if (lively && has(IN, comes) && (role[n] === 'stack' || shaped)) {
        p.classList.add(IN[comes]);
        if (shaped) edge(p, 'top');
      }
      // A section that stays can sink back while the next section comes over it: it moves in step with that next section.
      if (lively && role[n] === 'stack' && has(SINK, pickOut(n)) && n + 1 < parts.length) {
        p.classList.add(SINK[pickOut(n)]);
        p.style.animationTimeline = (p.classList.contains(T + '--in-tilt-right') || p.classList.contains(T + '--in-tilt-left') ? 'view(), ' : '') + '--ocms-tr-s' + (n + 1);
      }
      // How a section that slides up goes out, if a lively way was picked. A short section starts as soon as all of it is in view; a tall one when its end comes into view.
      if (lively && role[n] === 'lift' && has(OUT, pickOut(n)) && pickOut(n) !== 'up-peel') {
        p.classList.add(OUT[pickOut(n)]);
        if (pickOut(n) === 'up-melt' || pickOut(n) === 'up-teeth') edge(p, 'bottom');
        p.style.setProperty('--ocms-tr-out-start', own[n] <= tall ? 'contain 0%' : 'exit 0%');
      }
    });
    // Time to stand on a section: a section that gets covered first fills the window, and the next one waits a stretch of scrolling (about a third of the window, plus the height of its shaped edge if it has one) before it starts to come in. So nothing leaks in from below while a visitor is using the section.
    var pause = Math.round(tall * 0.35), bumpTall = Math.min(260, Math.max(90, Math.round(window.innerWidth * 0.13))), edgeTall = Math.min(110, Math.max(40, Math.round(window.innerWidth * 0.05)));
    parts.forEach(function (p, n) {
      if (role[n] === 'lift') return;
      if (role[n] === 'stack' && n > 0 && own[n] <= tall) p.classList.add(T + '--fill');
      var next = after(p);
      if (!next) return;
      next.classList.add(T + '-after');
      var extra = next.classList.contains(T + '--in-pull') ? bumpTall : next.classList.contains(T + '--in-wave') || next.classList.contains(T + '--in-zigzag') ? edgeTall : 0;
      next.style.setProperty('--ocms-tr-gap', (pause + extra) + 'px');
    });
    // Whatever follows the last section (usually the bottom bar) lies above every section.
    var end = after(parts[parts.length - 1]);
    if (end) end.classList.add(T + '-end');
    last = mark();
  }
  // When a visitor opens a question (or anything else that changes a section's height), the thing they pressed must stay where it is. A section that is held at the window's bottom edge would otherwise jump up by the height it gained. So: remember where the pressed thing was, and after the page has been measured again, scroll just enough to put it back there.
  var pressed = null;
  function partOf(el) { return el.closest ? el.closest('.' + T) : null; }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('summary, button, a, input, label') : null;
    if (!t || !partOf(t)) return;
    var mine = pressed = { el: t, top: t.getBoundingClientRect().top, at: Date.now() };
    // After the press has done its work (a question opened, a tab switched), put things right.
    setTimeout(function () { if (document.contains(mine.el)) settle(mine); }, 0);
    // Once more a moment later, in case the section was still changing its height.
    setTimeout(function () { var part = document.contains(mine.el) ? partOf(mine.el) : null; if (part && part.classList.contains(T + '--out-peel')) { if (mark() !== last) fit(); unpeel(part); } }, 220);
  }, true);
  // The page may scroll softly by default (scroll-behavior: smooth). These corrections must land at once, each one before the next is measured.
  function jump(by) { window.scrollBy({ top: by, left: 0, behavior: 'instant' }); }
  // A sticker that has started to peel goes back on: pressing something inside it scrolls back to the point where the peel has not started. The sticker itself does not move while that happens: it is being held in place.
  function unpeel(part) {
    var next = parts[parts.indexOf(part) + 1];
    if (!next) return;
    var start = Math.min(window.innerHeight, part.offsetHeight), top = next.getBoundingClientRect().top;
    if (top < start + 2) jump(top - start - 2);
  }
  function hold(a) {
    var need = a.top - a.el.getBoundingClientRect().top;
    if (Math.abs(need) < 2) return;
    var part = partOf(a.el);
    var move = need;
    if (part && need > 0 && getComputedStyle(part).position === 'sticky') {
      // How far the section is being held away from its own place in the page: scrolling must first make up for that.
      var held = part.getBoundingClientRect().top, was = [part.style.position, part.style.top];
      part.style.position = 'relative'; part.style.top = '0px';
      var free = part.getBoundingClientRect().top;
      part.style.position = was[0]; part.style.top = was[1];
      move = need + Math.max(0, held - free);
    }
    jump(-move);
  }
  function settle(a) {
    if (mark() !== last) fit();
    var part = partOf(a.el);
    var sticker = part && part.classList.contains(T + '--out-peel');
    if (sticker) unpeel(part);
    hold(a);
    // Putting the sticker back on comes first: if keeping the pressed thing in place peeled it again (the section got shorter), undo that.
    if (sticker) unpeel(part);
  }
  // Measuring again changes the sections' heights, which the watcher below reports again. The signature (window size plus every section's height) stops that from going round in circles.
  function again() {
    if (mark() === last) return;
    var keep = pressed && Date.now() - pressed.at < 1500 && document.contains(pressed.el) ? pressed : null;
    fit();
    if (keep) settle(keep);
  }
  fit();
  window.addEventListener('resize', again);
  if (window.ResizeObserver) { var watch = new ResizeObserver(again); parts.forEach(function (p) { watch.observe(p); }); }
})();`;
