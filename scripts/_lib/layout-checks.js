/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * layout-checks.js — what a render check asks of a drawn page, run INSIDE it
 * (page.evaluate): no two pieces of text share space, and no text runs out of
 * the box it is drawn in. render-mission-sales.js proves on a planted case that
 * each one catches what it is for.
 */
'use strict';
function TEXT_COLLISIONS(sel) {
  var root = document.querySelector(sel); if (!root) return ['nothing matches ' + sel];
  var boxes = [];
  [].forEach.call(root.querySelectorAll('*'), function (e) {
    if (e.children.length || !e.textContent.trim() || e.closest('svg') || e.tagName === 'OPTION') return;
    var clips = [], p, s;
    for (p = e; p && p !== document.documentElement; p = p.parentElement) {
      s = getComputedStyle(p);
      if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return;
      if (p.tagName === 'DETAILS' && !p.open && !(e.closest('summary') && e.closest('summary').parentElement === p)) return;   /* folded away */
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') clips.push({ q: p.getBoundingClientRect(), x: s.overflowX !== 'visible', y: s.overflowY !== 'visible' });
    }
    var range = document.createRange(); range.selectNodeContents(e);
    [].forEach.call(range.getClientRects(), function (r) {
      var l = r.left, t = r.top, rr = r.right, bb = r.bottom;
      clips.forEach(function (c) { if (c.x) { l = Math.max(l, c.q.left); rr = Math.min(rr, c.q.right); } if (c.y) { t = Math.max(t, c.q.top); bb = Math.min(bb, c.q.bottom); } });
      if (rr - l > 1 && bb - t > 1) boxes.push({ e: e, l: l, t: t, r: rr, b: bb });
    });
  });
  var bad = [], i, j, a, b;
  for (i = 0; i < boxes.length; i++) for (j = i + 1; j < boxes.length; j++) {
    a = boxes[i]; b = boxes[j]; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) bad.push('"' + a.e.textContent.trim().slice(0, 28) + '" is drawn over "' + b.e.textContent.trim().slice(0, 28) + '"');
  }
  return bad.filter(function (x, k) { return bad.indexOf(x) === k; }).slice(0, 8);
}
/* The other half of "nothing is sloppy": inside `sel`, no text is painted outside the box that holds it. A box is
   an ancestor with a border or a fill of its own that neither scrolls nor clips; text that runs past its edge is
   what a card too short for its words looks like (Thomas, 2026-12-29, of the Index: "this is a little sloppy
   still"). Text a scroller or a clip cuts is not drawn, so it is not a spill; text under an element placed by
   hand (absolute, fixed) is that element's business; a closed fold-out is not drawn at all. 2 px of tolerance.
   Returns what spills, in words. Runs in the page. */
function SPILLS(sel) {
  var root = document.querySelector(sel); if (!root) return ['nothing matches ' + sel];
  function alpha(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return 0; var p = m[1].split(',').map(function (x) { return parseFloat(x); }); return p.length > 3 ? p[3] : 1; }
  function boxed(s) {
    if (alpha(s.backgroundColor) > 0.05 || (s.backgroundImage && s.backgroundImage !== 'none')) return true;
    return ['Top', 'Right', 'Bottom', 'Left'].some(function (k) { return parseFloat(s['border' + k + 'Width']) > 0 && s['border' + k + 'Style'] !== 'none' && alpha(s['border' + k + 'Color']) > 0.05; });
  }
  var bad = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
  while ((n = walker.nextNode())) {
    if (!n.nodeValue.trim()) continue;
    var e = n.parentElement; if (!e || e.closest('svg,select,option,textarea,script,style,title')) continue;
    var range = document.createRange(); range.selectNodeContents(n);
    var rects = [].slice.call(range.getClientRects()).filter(function (r) { return r.width > 1 && r.height > 1; }); if (!rects.length) continue;
    var p, s, hidden = false, chain = [];
    for (p = e; p && p !== document.documentElement; p = p.parentElement) {
      s = getComputedStyle(p); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) { hidden = true; break; }
      if (p.tagName === 'DETAILS' && !p.open && !(e.closest('summary') && e.closest('summary').parentElement === p)) { hidden = true; break; }   /* folded away */
      chain.push({ p: p, s: s }); if (p === root) break;
    }
    if (hidden) continue;
    rects.forEach(function (r) {
      var i, c, q, out;
      for (i = 0; i < chain.length; i++) {
        c = chain[i]; q = c.p.getBoundingClientRect();
        if (i > 0 && /absolute|fixed/.test(chain[i - 1].s.position)) return;          /* placed by hand, outside the flow */
        out = r.left < q.left - 2 || r.right > q.right + 2 || r.top < q.top - 2 || r.bottom > q.bottom + 2;
        if (c.s.overflowX !== 'visible' || c.s.overflowY !== 'visible') { if (out) return; continue; }   /* a scroller or a clip: nothing of it is drawn outside */
        if (out && boxed(c.s) && c.s.display !== 'inline') { bad.push('"' + n.nodeValue.trim().slice(0, 30) + '" runs out of its box (' + String(c.p.className || c.p.tagName).slice(0, 30) + ')'); return; }
      }
    });
  }
  return bad.filter(function (x, k) { return bad.indexOf(x) === k; }).slice(0, 10);
}
module.exports = { TEXT_COLLISIONS: TEXT_COLLISIONS, SPILLS: SPILLS };
