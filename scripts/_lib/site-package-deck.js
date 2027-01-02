/* scripts/_lib/site-package-deck.js — lays a site package's owner pitch deck out for the repository's own PowerPoint writer.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   The words and the figures are NOT decided here: scripts/_lib/site-package.js
   deck() builds the owner pitch's content from the site, the tenant and the
   drawing, and this file only places it on 16:9 slides as text boxes, shapes
   and pictures that stay editable (api/_lib/pptx.js). The brand on a slide is
   the tenant's name as text; no mark of any firm is drawn.

     owner(model, pictures)  → the owner pitch deck, one slide a slide of the model
   It returns what pptx.build() takes and writes no file. The 10% design set
   is NOT laid out here: its PowerPoint is the Omega Maximus page's own file.

   Every rule, tag and outline is a plain rectangle, never a connector line
   or a rounded shape. The Mac's own preview of a .pptx (the space bar in
   Finder) draws those two kinds as little pictures and then repeats them on
   later slides, where they do not belong, and drops others: a deck that is
   right in PowerPoint looked wrong in the first place a person would look.
   A rule is a pt or more thick for the same reason: thinner, it is not
   drawn there at all. */
'use strict';
var path = require('path');
var PPTX = require(path.join(__dirname, '..', '..', 'api', '_lib', 'pptx.js'));
var W = PPTX.W, H = PPTX.H;
var C = { ink: '1B2430', muted: '5A6978', rule: 'D5DBE1', soft: 'F3F5F7', paper: 'FFFFFF', accent: '1F5F8B', draft: 'B45309', draftSoft: 'FDF3E3', mark: 'F59E0B' };
var L = 0.6, R = W - 0.6, TOP = 1.78, BOTTOM = 6.72, TAG = 0.24;

function text(x, y, w, h, s, size, color, o) { return Object.assign({ t: 'text', x: x, y: y, w: w, h: h, inset: 0, paras: [Object.assign({ text: s, size: size, color: color }, (o && o.para) || {})] }, (o && o.box) || {}); }
function tall(s, w, size) { return PPTX.textHeight(s, w, size, 1.2); }
/* a level rule, pt points thick, as a thin filled shape */
function rule(x1, x2, y, color, pt, name) { var h = pt / 72; return { t: 'rect', x: x1, y: y - h / 2, w: x2 - x1, h: h, fill: color, name: name || 'Rule' }; }

/* the frame every slide but the cover wears: the tenant's name, the DRAFT tag, the title, and the footer that says what this is */
function chrome(model, title) {
  return [
    text(L, 0.32, 8, 0.3, model.brand, 11, C.muted, { para: { b: true } }),
    { t: 'rect', x: R - 1.1, y: 0.3, w: 1.1, h: 0.32, fill: C.draft, name: 'Draft tag', valign: 'middle', inset: 0, paras: [{ text: 'DRAFT', size: 10, color: 'FFFFFF', b: true, align: 'center', after: 0 }] },
    text(L, 0.74, R - L, 0.7, title, 28, C.ink, { para: { b: true } }),
    rule(L, L + 1.2, 1.52, C.accent, 2.25, 'Title rule')
  ].concat(foot(model));
}
function foot(model) {
  return [
    rule(L, R, 6.92, C.rule, 1, 'Footer rule'),
    text(L, 6.98, 9.4, 0.3, model.footer, 9, C.draft, { para: { b: true } }),
    text(R - 2.6, 6.98, 2.6, 0.3, model.date, 9, C.muted, { para: { align: 'right' } })
  ];
}

/* a small numbered tag: the same on a unit's line and on that unit in the picture */
function tag(n, x, y) { return { t: 'rect', x: x, y: y, w: TAG, h: TAG, fill: C.accent, line: 'FFFFFF', lineW: 0.75, name: 'Tag ' + n, valign: 'middle', inset: 0, paras: [{ text: String(n), size: 9, color: 'FFFFFF', b: true, align: 'center', after: 0 }] }; }

/* one block of the content model, at (x, y) in a column w wide, at scale k → its elements and how tall it stands;
   keyed: a unit's line wears its numbered tag in place of the bullet */
function block(b, x, y, w, k, keyed) {
  var els = [], h = 0, big = 15 * k, small = 10 * k;
  if (b.t === 'fact') {
    h = 0.22 * k + tall(b.value, w, big) + 0.16;
    els.push({ t: 'text', x: x, y: y, w: w, h: h - 0.08, inset: 0, name: b.label, paras: [{ text: String(b.label).toUpperCase(), size: small - 1, color: C.muted, b: true, after: 2 }, { text: b.value, size: big, color: C.ink, after: 0 }] });
  } else if (b.t === 'bullet' && keyed && b.n) {
    h = Math.max(TAG, tall(b.text, w - 0.4, big)) + 0.14;
    els.push(tag(b.n, x, y + (big * 1.2 / 72 - TAG) / 2));
    els.push({ t: 'text', x: x + 0.38, y: y, w: w - 0.38, h: h - 0.04, inset: 0, paras: [{ text: b.text, size: big, color: C.ink, after: 0 }] });
  } else if (b.t === 'bullet') {
    h = tall(b.text, w - 0.3, big) + 0.14;
    els.push({ t: 'text', x: x, y: y, w: w, h: h - 0.04, inset: 0, paras: [{ text: b.text, size: big, color: C.ink, bullet: true, after: 0 }] });
  } else if (b.t === 'para') {
    h = tall(b.text, w, 12.5 * k) + 0.16;
    els.push(text(x, y + 0.04, w, h - 0.06, b.text, 12.5 * k, C.muted));
  } else if (b.t === 'mark') {
    h = 0.5;
    els.push({ t: 'rect', x: x, y: y, w: Math.min(w, 4.6), h: 0.36, fill: C.soft, line: C.accent, lineW: 0.75, name: 'Proposed', valign: 'middle', inset: 0.1, paras: [{ text: b.text, size: 11.5, color: C.accent, b: true, after: 0 }] });
  } else if (b.t === 'fill') {
    h = 0.62 * k;
    els.push(text(x, y, w, 0.22, String(b.label).toUpperCase(), small - 1, C.muted, { para: { b: true }, box: { name: b.label + ' (to fill)' } }));
    els.push(rule(x, x + Math.min(w, 4.6), y + h - 0.14, C.ink, 1.25, b.label + ' (line to fill)'));
  } else if (b.t === 'todo') {
    h = tall(b.text, w - 0.3, 11.5) + 0.34;
    els.push({ t: 'rect', x: x, y: y + 0.04, w: w, h: h - 0.14, fill: C.draftSoft, line: C.draft, lineW: 1, dash: true, name: 'To write', valign: 'middle', inset: 0.12, paras: [{ text: b.text, size: 11.5, color: C.draft, b: true, after: 0 }] });
  }
  return { els: els, h: h };
}
/* the blocks down a column, shrunk a step at a time until they stand above the footer */
function column(blocks, x, w, keyed) {
  var scales = [1, 0.92, 0.85, 0.78, 0.7], i, out;
  for (i = 0; i < scales.length; i++) {
    var y = TOP, els = [];
    blocks.forEach(function (b) { var r = block(b, x, y, w, scales[i], keyed); els = els.concat(r.els); y += r.h; });
    out = els;
    if (y <= BOTTOM) break;
  }
  return out;
}
/* a picture in a box, whole, with a hairline round it; pic: { data, ext, w, h } in pixels */
function picture(pic, x, y, w, h, name) {
  var k = Math.min(w / pic.w, h / pic.h), pw = pic.w * k, ph = pic.h * k, px = x + (w - pw) / 2;
  return { els: [{ t: 'image', x: px, y: y, w: pw, h: ph, data: pic.data, ext: pic.ext, name: name }, { t: 'rect', x: px, y: y, w: pw, h: ph, line: C.rule, lineW: 0.75, name: name + ' outline' }], bottom: y + ph, frame: { x: px, y: y, w: pw, h: ph } };
}
/* where a part of a picture (fractions of it) lands on the slide; f: the picture's frame */
function spot(m, f) { return { x0: f.x + m.x0 * f.w, y0: f.y + m.y0 * f.h, x1: f.x + m.x1 * f.w, y1: f.y + m.y1 * f.h }; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
/* the system on the site picture: a box round it, no smaller than can be seen, and its words on a label beside it. Both stay shapes a person can move. */
function systemMark(m, f, words) {
  var s = spot(m, f), cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2, w = Math.min(f.w, Math.max(0.3, s.x1 - s.x0 + 0.12)), h = Math.min(f.h, Math.max(0.3, s.y1 - s.y0 + 0.12));
  var x = clamp(cx - w / 2, f.x, f.x + f.w - w), y = clamp(cy - h / 2, f.y, f.y + f.h - h);
  var lw = Math.min(f.w, words.length * 0.078 + 0.24), lh = 0.26, lx = clamp(cx - lw / 2, f.x, f.x + f.w - lw), ly = y - lh - 0.05 >= f.y ? y - lh - 0.05 : y + h + 0.05;
  return [
    { t: 'rect', x: x, y: y, w: w, h: h, line: C.mark, lineW: 2, name: 'System outline' },
    { t: 'rect', x: lx, y: ly, w: lw, h: lh, fill: C.ink, name: 'System label', valign: 'middle', inset: 0.04, paras: [{ text: words, size: 9, color: 'FFFFFF', b: true, align: 'center', after: 0 }] }
  ];
}
/* each kind of unit on the equipment picture wears its line's number: above it, a row higher when a neighbour is in the way, else below it */
function unitTags(marks, f) {
  var put = [], els = [];
  marks.forEach(function (m, i) {
    var s = spot(m, f), x = clamp((s.x0 + s.x1) / 2 - TAG / 2, f.x, f.x + f.w - TAG), tries = [s.y0 - 0.05 - TAG, s.y0 - 0.09 - 2 * TAG, s.y1 + 0.05, s.y1 + 0.09 + TAG], y = null, j;
    for (j = 0; j < tries.length && y == null; j++) {
      var ty = tries[j];
      if (ty >= f.y && ty + TAG <= f.y + f.h && !put.some(function (p) { return Math.abs(p.x - x) < TAG + 0.03 && Math.abs(p.y - ty) < TAG + 0.03; })) y = ty;
    }
    if (y == null) y = clamp(tries[0], f.y, f.y + f.h - TAG);
    put.push({ x: x, y: y });
    els.push(tag(i + 1, x, y));
  });
  return els;
}

function cover(model, s) {
  var els = [{ t: 'rect', x: 0, y: 0, w: 0.32, h: H, fill: C.accent, name: 'Band' }];
  els.push(text(0.95, 0.9, 9.5, 0.5, s.brand, 20, C.accent, { para: { b: true } }));
  els.push({ t: 'rect', x: R - 1.6, y: 0.9, w: 1.6, h: 0.46, fill: C.draft, name: 'Draft tag', valign: 'middle', inset: 0, paras: [{ text: s.draft, size: 14, color: 'FFFFFF', b: true, align: 'center', after: 0 }] });
  els.push(text(0.95, 2.1, 11.4, 1.5, s.title, 40, C.ink, { para: { b: true, leading: 1.05 } }));
  els.push(rule(0.95, 2.6, 3.78, C.accent, 2.25, 'Title rule'));
  els.push(text(0.95, 3.98, 11.4, 0.9, s.place, 20, C.muted));
  els.push(text(0.95, 5.1, 11.4, 0.45, s.preparedFor, 16, C.ink, { para: { b: true } }));
  els.push(text(0.95, 5.6, 11.4, 0.4, s.date, 14, C.muted));
  return els.concat([rule(0.95, R, 6.92, C.rule, 1, 'Footer rule'), text(0.95, 6.98, 9.4, 0.3, model.footer, 9, C.draft, { para: { b: true } })]);
}

/* model: site-package.js deck(); pictures: { site: { data, ext, w, h, system }, bess: { data, ext, w, h, marks } } (either may be absent;
   system and marks are where the drawing's units are in the picture, as fractions of it, and nothing is pointed at without them) */
function owner(model, pictures) {
  pictures = pictures || {};
  var slides = model.slides.map(function (s) {
    var notes = (s.notes || []).concat([model.footer]);
    if (s.key === 'cover') return { bg: C.paper, els: cover(model, s), notes: notes };
    var els = chrome(model, s.title), pic = s.picture && pictures[s.picture];
    if (pic) {
      var p = picture(pic, 6.75, TOP, R - 6.75, 4.35, s.picture === 'site' ? 'Site layout' : 'Equipment layout'), keyed = !!(s.keyed && pic.marks && pic.marks.length);
      els = els.concat(column(s.blocks, L, 5.75, keyed), p.els);
      if (s.marker && pic.system) els = els.concat(systemMark(pic.system, p.frame, s.marker));
      if (keyed) els = els.concat(unitTags(pic.marks, p.frame));
      if (s.caption) els.push(text(6.75, p.bottom + 0.08, R - 6.75, 0.5, s.caption, 9, C.muted));
    } else els = els.concat(column(s.blocks, L, 9.6));
    return { bg: C.paper, els: els, notes: notes };
  });
  return { title: model.title + ' - ' + model.brand, author: model.brand, slides: slides };
}

module.exports = { owner: owner, COLORS: C };
