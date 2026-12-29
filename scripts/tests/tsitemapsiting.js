#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Site Map: siting a battery, and the ground it stands on (2026-12-29,
   Tommy: "when I place a battery down it needs to allow me to modify the
   size of the security perimeter like it used to etc and that it is
   properly sized … the parcel mapping and buildable area needs to work
   perfectly"; "we need to be able to edit the concrete pad area under the
   BESS as we may not need it or it may not need to be that big").

   Held here, on the page's own code cut out of editor.html:
     1 · Buildable Area: the setback is typed and kept on the traced
         boundary, never a constant; a battery's yard is spent ground; a
         yard in the setback is said, not dropped; a small lot reads in
         square feet
     2 · the parcel record becomes the site boundary: one polyline, the
         record's own corners, never the owner, never twice
     3 · a grid of batteries is spaced by the yard that is DRAWN (it was an
         estimate that put a wide fence inside its neighbour's)
     4 · the structural pad detail and the BOM pad line follow the drawing:
         no pad drawn, no slab invented
     5 · the battery panel follows an undo and a redo
     6 · the render prompt and its result history

     node scripts/tests/tsitemapsiting.js */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '..', '..');
var ED = fs.readFileSync(path.join(ROOT, 'editor.html'), 'utf8');
var pass = 0, fail = 0;
function ok(c, l, x) { if (c) pass++; else { fail++; console.error('  FAIL  ' + l + (x != null ? '\n        ' + x : '')); } }
function eq(got, want, l) { ok(got === want, l, 'got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)); }
function near(got, want, tolPct, l) { ok(Math.abs(got - want) <= Math.abs(want) * tolPct / 100, l, 'got ' + got + ', want ' + want + ' \u00b1' + tolPct + '%'); }
function bodyFrom(src, needle) {
  var at = src.indexOf(needle);
  if (at < 0 || src.indexOf(needle, at + 1) >= 0) throw new Error(needle + ' must appear exactly once');
  var k = src.indexOf('{', at), d = 0;
  for (;; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) break; } }
  return src.slice(at, k + 1);
}
function between(src, from, to) {
  var a = src.indexOf(from);
  if (a < 0 || src.indexOf(from, a + 1) >= 0) throw new Error(from + ' must appear exactly once');
  var b = src.indexOf(to, a);
  if (b < 0) throw new Error(to + ' not found after ' + from);
  return src.slice(a, b + to.length);
}
var PARTS_BBOX = bodyFrom(ED, 'function _asmPartsBBoxPx(sh, ppf){');

/* ═══ 1 · Buildable Area ═══════════════════════════════════════════════ */
var BUILDABLE = between(ED, "(function (root) {\n  'use strict';\n  var TAG = '[Buildable]';", "})(typeof window !== 'undefined' ? window : globalThis);");
var P = 2;                                             /* px per ft */
function lot(wFt, hFt) { return [{ x: 100, y: 100 }, { x: 100 + wFt * P, y: 100 }, { x: 100 + wFt * P, y: 100 + hFt * P }, { x: 100, y: 100 + hFt * P }]; }
function buildableCtx(shapes) {
  var c = vm.createContext({ console: { warn: function () {}, info: function () {}, table: function () {} }, hist: 0 });
  c.S = { pxPerFt: P, shapes: shapes || [] };
  c.pushHist = function () { c.hist++; };
  c._alExclusions = [];
  c._alFindBoundary = function () { return lot(420, 280); };
  vm.runInContext(PARTS_BBOX + '\nthis._asmPartsBBoxPx=_asmPartsBBoxPx;', c);
  vm.runInContext(BUILDABLE, c);
  return c;
}
var tagged = { id: 'b1', kind: 'polyline', pts: lot(420, 280), omegaRole: 'boundary' };
var c1 = buildableCtx([tagged]);
var m = c1.OmegaBuildable.measure();
ok(m.ok, 'a traced boundary measures');
eq(m.setbackFt, 25, 'untyped, the setback is the layout engine\'s 25 ft');
eq(m.setbackTyped, false, 'and the panel knows nobody typed it');
near(m.grossSqft, 420 * 280, 1, 'gross: the lot (117,600 sq ft)');
near(m.buildableSqft, 370 * 230, 1.5, 'buildable: 25 ft off every side (85,100 sq ft)');
eq(typeof c1.OmegaBuildable.setSetback, 'function', 'the setback can be set');

var r = c1.OmegaBuildable.setSetback('10');
ok(r.ok && r.setbackFt === 10 && r.kept === true, 'a typed setback is taken', JSON.stringify(r));
eq(tagged.buildSetbackFt, 10, 'and kept ON the traced boundary, so it saves with the drawing');
eq(c1.hist, 1, 'one history step');
m = c1.OmegaBuildable.measure();
near(m.buildableSqft, 400 * 260, 1.5, 'buildable at 10 ft (104,000 sq ft)');
eq(m.setbackTyped, true, 'the panel knows it was typed');
['abc', '-3', '501', 'NaN'].forEach(function (bad) {
  var x = c1.OmegaBuildable.setSetback(bad);
  ok(x.ok === false && /0 to 500 ft/.test(x.reason), 'refused: ' + bad, JSON.stringify(x));
});
eq(tagged.buildSetbackFt, 10, 'a refused figure changes nothing');
r = c1.OmegaBuildable.setSetback('0');
ok(r.ok && r.setbackFt === 0, 'zero is a setback: none');
near(c1.OmegaBuildable.measure().buildableSqft, 420 * 280, 1, 'and the whole lot is buildable');
r = c1.OmegaBuildable.setSetback('');
ok(r.ok && r.setbackFt === 25 && !('buildSetbackFt' in tagged), 'cleared, it is the default again and the boundary carries no figure');

/* no traced boundary: the largest closed shape stands in, the figure is the session's */
var c2 = buildableCtx([]);
r = c2.OmegaBuildable.setSetback('40');
ok(r.ok && r.kept === false && r.setbackFt === 40, 'with no traced boundary the figure is kept for the session', JSON.stringify(r));
eq(c2.OmegaBuildable.measure().setbackKept, false, 'and the panel says it is not saved');

/* a battery yard is spent ground */
function asm(cxFt, cyFt, extra) {
  var a = { id: 'a' + cxFt, kind: 'assembly', cx: 100 + cxFt * P, cy: 100 + cyFt * P, hasFence: true, fenceClear: 10.5, hasBollards: false, bollardOffset: 2.33,
            parts: [{ key: 'bess', isBattery: true, lf: 20, wf: 8, dx: 0, dy: 0 }] };
  for (var k in (extra || {})) a[k] = extra[k];
  return a;
}
var c3 = buildableCtx([tagged, asm(210, 140)]);
m = c3.OmegaBuildable.measure();
eq(m.yards.length, 1, 'the placed battery is found');
near(m.yardSqft, 41 * 29, 3, 'its yard is the fence line: 41 x 29 ft (1,189 sq ft)');
near(m.openAc * 43560, m.buildableSqft - m.yardSqft, 0.5, 'open ground is the buildable less the yard');
eq(m.yardOutAc, 0, 'nothing of it on ground that is not buildable');
var txt = c3.OmegaBuildable.text();
ok(/Battery yard: 0\.03 ac  \(inside the security fence \u00b7 1,1\d\d sq ft\)/.test(txt), 'the report names the yard, in square feet on a small lot', txt);
ok(/Gross parcel: 2\.70 ac  \(inside the traced boundary \u00b7 117,\d\d\d sq ft\)/.test(txt), 'a 2.7 acre lot reads in hundredths and square feet', txt);
ok(/the default, set yours above/.test(txt), 'and an untyped setback says it is the default');

/* turned a quarter, the yard is the same ground */
var c4 = buildableCtx([tagged, asm(210, 140, { rot: 90 })]);
c4._shapeCenter = function (sh) { return { x: sh.cx, y: sh.cy }; };
near(c4.OmegaBuildable.measure().yardSqft, 41 * 29, 3, 'a turned battery spends the same ground');

/* bollards only: the bollard line; neither: the equipment itself */
near(buildableCtx([tagged, asm(210, 140, { hasFence: false, hasBollards: true })]).OmegaBuildable.measure().yardSqft, (20 + 4.66) * (8 + 4.66), 10, 'bollards only: out to the bollard line (a 1 ft raster on a 25 x 13 ft yard)');
var bare = buildableCtx([tagged, asm(210, 140, { hasFence: false })]).OmegaBuildable.measure();
near(bare.yardSqft, 160, 6, 'no fence, no bollards: the unit\'s own footprint');
ok(/no fence/.test(buildableCtx([tagged, asm(210, 140, { hasFence: false })]).OmegaBuildable.text()), 'and the report says there is no fence');

/* a yard in the setback is said */
var c5 = buildableCtx([tagged, asm(12, 140)]);
m = c5.OmegaBuildable.measure();
ok(m.yardOutAc > 0, 'a battery standing in the setback is counted as on ground that is not buildable');
ok(/Battery on ground that is not buildable/.test(c5.OmegaBuildable.text()), 'and the report says so');
ok(m.yardSqft < 41 * 29, 'only the part on buildable ground is spent buildable ground');

/* a large site keeps one decimal and no square feet */
var c6 = buildableCtx([]);
c6._alFindBoundary = function () { return lot(2000, 1500); };
ok(/Gross parcel: 68\.9 ac  \(inside the traced boundary\)/.test(c6.OmegaBuildable.text()), 'a 69 acre site reads in tenths, as it did', c6.OmegaBuildable.text().split('\n')[3]);

/* the panel: the field, the button, the note */
ok(/id="ob-setback"/.test(BUILDABLE) && /data-a="setback"/.test(BUILDABLE) && /data-a="setback-default"/.test(BUILDABLE), 'the panel carries the setback field, Measure again and the way back to the default');
ok(/data-a="parcel"/.test(BUILDABLE) && /Use the parcel as the site boundary/.test(BUILDABLE), 'and, with no boundary, the parcel record as one');
ok(!/window\.confirm|[^a-zA-Z_]confirm\(/.test(BUILDABLE), 'never a browser popup');

/* ═══ 2 · the parcel record as the site boundary ══════════════════════ */
function parcelCtx(found, opts) {
  opts = opts || {};
  var said = [], tagged2 = [], removed = [];
  var c = vm.createContext({
    S: { shapes: opts.shapes || [] }, SHAPE_STROKE: '#fff', said: said, tagged: tagged2, removed: removed,
    _pc: { on: opts.on !== false, found: found || [] },
    _pcMap: function () { return opts.noMap ? null : { getCenter: function () { return { lat: function () { return 41.5; }, lng: function () { return -87.5; } }; } }; },
    _pcFoundAt: function () { return (found && found[0]) || null; },
    _pcSay: function (msg, loud) { said.push(msg); },
    _pcDescribe: function (p) { return 'APN ' + p.apn; },
    _liveMapState: function () { return { lat: 41.5, lng: -87.5, zoom: 19 }; },
    _getCanvasSize: function () { return { w: 1000, h: 800 }; },
    _latLngToPx: function (lat, lng) { return opts.noProjection ? null : { x: (lng + 87.5) * 1e5 + 500, y: (41.5 - lat) * 1e5 + 400 }; },
    uid: (function () { var n = 0; return function () { return 'p' + (++n); }; })(),
    renderShape: function () {}, updShapeCount: function () {}, pushHist: function () {},
    document: { querySelector: function (sel) { return { parentNode: { removeChild: function () { removed.push(sel); } } }; } },
    OmegaSiteRoles: { tag: function (sh, role) { sh.omegaRole = role; tagged2.push(sh.id + ':' + role); } }
  });
  c.window = c;
  vm.runInContext(bodyFrom(ED, 'function pcUseAsBoundary(){'), c);
  return c;
}
var ring = [[41.501, -87.501], [41.501, -87.499], [41.499, -87.499], [41.499, -87.501], [41.501, -87.501]];
var rec = { ring: ring, apn: '12-34-567', acres: 2.7, county: 'Cook', source: 'county record', owner: 'A PRIVATE OWNER LLC' };
var pc = parcelCtx([rec]);
var u = vm.runInContext('pcUseAsBoundary()', pc);
ok(u.ok && u.corners === 4, 'the record\'s outline becomes the boundary, its closing corner not repeated', JSON.stringify(u));
eq(pc.S.shapes.length, 1, 'ONE shape');
var bsh = pc.S.shapes[0];
ok(bsh.kind === 'polyline' && bsh.pts.length === 4, 'a polyline of the record\'s own corners');
eq(pc.tagged.join(','), bsh.id + ':boundary', 'tagged the site boundary, through the one roles API');
eq(JSON.stringify(bsh.fromParcel), JSON.stringify({ apn: '12-34-567', source: 'county record', acres: 2.7 }), 'it says which record it came from');
ok(JSON.stringify(bsh).indexOf('PRIVATE OWNER') < 0, 'the owner is never put on the drawing');
ok(/not a survey/.test(pc.said[pc.said.length - 1]), 'and it is said to be the county\'s record, not a survey');
ok(Math.abs(bsh.pts[0].x - 400) < 0.01 && Math.abs(bsh.pts[0].y - 300) < 0.01, 'placed through the map\'s own projection', JSON.stringify(bsh.pts[0]));
vm.runInContext('pcUseAsBoundary()', pc);
eq(pc.S.shapes.length, 1, 'done again, it replaces the outline: never a second lot line');
ok(pc.removed.length === 1 && pc.removed[0].indexOf(bsh.id) > 0, 'and the old one is taken off the drawing');
var pc2 = parcelCtx([], { on: false });
u = vm.runInContext('pcUseAsBoundary()', pc2);
ok(u.ok === false && /Parcel Lines/.test(u.reason) && pc2.S.shapes.length === 0, 'no parcel found: refused, in words, nothing drawn', JSON.stringify(u));
var pc3 = parcelCtx([rec], { noProjection: true });
u = vm.runInContext('pcUseAsBoundary()', pc3);
ok(u.ok === false && pc3.S.shapes.length === 0, 'a map that is not ready draws nothing');
ok(/tag: function \(sh, role\) \{ return tagShape\(sh, role \|\| 'boundary'\); \}/.test(ED), 'OmegaSiteRoles.tag is the roles module\'s own tagShape');
ok(/useAsBoundary:function\(\)\{ return pcUseAsBoundary\(\); \}/.test(ED), 'OmegaParcels.useAsBoundary is exposed');

/* ═══ 3 · a grid of batteries, spaced by the yard that is drawn ═══════ */
function gridCtx() {
  var batches = 0;
  var c = vm.createContext({ S: { pxPerFt: 3, shapes: [] }, batches: 0, banner: '',
    document: { querySelector: function () { return null; } },
    showBanner: function (k, m2) { c.banner = m2; },
    _ppCollectFleet: function () { return { totalKwh: 0, totalKw: 0 }; },
    omegaHistBatch: function (fn) { c.batches++; return fn(); } });
  /* the real placement is long; this stands in with the shape it makes: a
     unit with its gear in a column off one end, so the yard is NOT centred
     on the unit, and a pad and fence as the options say */
  c._doPlaceBesPad = function (p, spec, opts) {
    var parts = [{ key: 'bess', isBattery: true, lf: spec.lf, wf: spec.wf, dx: 0, dy: 0 }];
    if (opts.assembly) parts.push({ key: 'pcs', lf: 8, wf: 5, dx: spec.lf / 2 + 6, dy: -4 }, { key: 'xfmr', lf: 6, wf: 6, dx: spec.lf / 2 + 6, dy: 4 });
    if (opts.pad) { var mg = opts.padMargin != null ? opts.padMargin : 2; parts.unshift({ key: 'concpad', lf: spec.lf + (opts.assembly ? 12 : 0) + mg * 2, wf: Math.max(spec.wf, opts.assembly ? 14 : 0) + mg * 2, dx: opts.assembly ? 5 : 0, dy: 0 }); }
    c.S.shapes.push({ id: 's' + c.S.shapes.length + '_' + Math.round(p.x), kind: 'assembly', cx: p.x, cy: p.y, parts: parts,
      hasFence: !!opts.fence, fenceClear: opts.fenceClear != null ? opts.fenceClear : 10.5, hasBollards: !!opts.bollards, bollardOffset: 2.33 });
  };
  vm.runInContext(PARTS_BBOX + '\n' + bodyFrom(ED, 'function _doPlaceBesPadGrid(p,spec,opts,qty,cols){'), c);
  return c;
}
function minGapFt(c) {
  var Pp = c.S.pxPerFt, boxes = c.S.shapes.map(function (s) {
    var bb = vm.runInContext('_asmPartsBBoxPx', c)(s, Pp);
    var clr = Math.max(s.hasFence ? s.fenceClear : 0, s.hasBollards ? s.bollardOffset : 0) * Pp;
    return { x1: bb.x - clr, y1: bb.y - clr, x2: bb.x + bb.w + clr, y2: bb.y + bb.h + clr };
  }), worst = 1e9;
  for (var a = 0; a < boxes.length; a++) for (var b = a + 1; b < boxes.length; b++) {
    var gx = Math.max(boxes[a].x1, boxes[b].x1) - Math.min(boxes[a].x2, boxes[b].x2);
    var gy = Math.max(boxes[a].y1, boxes[b].y1) - Math.min(boxes[a].y2, boxes[b].y2);
    worst = Math.min(worst, Math.max(gx, gy));
  }
  return { gap: Math.round(worst / Pp * 100) / 100, boxes: boxes };
}
[{ n: 'gear, fence and pad', o: { assembly: true, fence: true, bollards: true, pad: true } },
 { n: 'a 20 ft fence clearance and a 6 ft pad margin', o: { assembly: true, fence: true, pad: true, padMargin: 6, fenceClear: 20 } },
 { n: 'a fence and no pad', o: { assembly: false, fence: true, pad: false } },
 { n: 'bollards only', o: { assembly: false, bollards: true, pad: true } }].forEach(function (t) {
  var g = gridCtx();
  vm.runInContext('_doPlaceBesPadGrid({x:600,y:400},{lf:20,wf:8},' + JSON.stringify(t.o) + ',6,3)', g);
  eq(g.S.shapes.length, 6, t.n + ': six asked for, six on the drawing (the measured unit is not left behind)');
  eq(minGapFt(g).gap, 6, t.n + ': six feet between any two yards, measured');
  eq(g.batches, 1, t.n + ': one history step');
  var bx = minGapFt(g).boxes, x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
  bx.forEach(function (b) { x1 = Math.min(x1, b.x1); x2 = Math.max(x2, b.x2); y1 = Math.min(y1, b.y1); y2 = Math.max(y2, b.y2); });
  ok(Math.abs((x1 + x2) / 2 - 600) < 0.01 && Math.abs((y1 + y2) / 2 - 400) < 0.01, t.n + ': the yards are centred on the click, gear and all', [(x1 + x2) / 2, (y1 + y2) / 2].join(','));
});
var g1 = gridCtx();
vm.runInContext('_doPlaceBesPadGrid({x:600,y:400},{lf:20,wf:8},{assembly:true,fence:true,pad:true},1,0)', g1);
eq(g1.S.shapes.length, 1, 'a grid of one is one unit');
ok(/Placed 6 units \(3\u00d72 grid\)/.test((function () { var g = gridCtx(); vm.runInContext('_doPlaceBesPadGrid({x:0,y:0},{lf:20,wf:8},{fence:true},6,3)', g); return g.banner; })()), 'and the banner still counts them');

/* ═══ 4 · the pad detail and the BOM follow the drawing ═══════════════ */
var sp = vm.createContext({});
vm.runInContext(bodyFrom(ED, 'function _sPadDims(asm){'), sp);
var withPad = vm.runInContext('_sPadDims(' + JSON.stringify({ parts: [{ key: 'concpad', lf: 30, wf: 14, dx: 0, dy: 0 }, { key: 'bess', label: 'Unit', lf: 20, wf: 8, dx: 0, dy: 0 }] }) + ')', sp);
ok(withPad.padLf === 30 && withPad.padWf === 14 && !withPad.noPad, 'a drawn pad is the detail\'s pad, at its drawn size');
var noPad = vm.runInContext('_sPadDims(' + JSON.stringify({ noPad: true, parts: [{ key: 'bess', label: 'Unit', lf: 20, wf: 8, dx: 0, dy: 0 }, { key: 'xfmr', lf: 6, wf: 6, dx: 16, dy: 0 }] }) + ')', sp);
ok(noPad.noPad === true && noPad.padLf === 29 && noPad.padWf === 8, 'no pad drawn: the equipment\'s own extent (29 x 8 ft), never the 26.5 x 16.5 ft default', JSON.stringify(noPad));
eq(vm.runInContext('_sPadDims(null).padLf', sp), 26.5, 'nothing placed at all keeps the typical detail');
ok(/if\(pd\.noPad\) s\+='<text[^']*'[^;]*NO CONCRETE PAD IS DRAWN UNDER THIS UNIT ON THE SITE MAP/.test(ED), 'and the sheet says no slab is drawn under the unit');
var bomAt = ED.indexOf("'Concrete pad (if not integrated)'");
ok(bomAt > 0 && ED.indexOf("'Concrete pad (if not integrated)'", bomAt + 1) < 0, 'the allowance line is written once');
ok(/if \(!_asmN\) addItem\('Component', 'Concrete pad \(if not integrated\)'/.test(ED), 'and only for a job with no battery on the drawing');
ok(/else if \(_padN\) addItem\('Component', 'Concrete pad', Math\.round\(_padSf\)\.toLocaleString\('en-US'\) \+ ' sq ft', _padN, 'ea'/.test(ED), 'drawn pads are counted, in square feet; no pad drawn, no line');

/* ═══ 5 · the battery panel follows undo and redo ═════════════════════ */
function panelCtx(shapes, shId, display) {
  var c = vm.createContext({ S: { shapes: shapes }, filled: [], closed: 0, lit: [], _selAsmPart: { id: shId, idx: 2 } });
  c.document = { getElementById: function (id) { return id === 'asm-panel' ? c.panel : null; } };
  c.panel = { _shId: shId, style: { display: display || 'flex' } };
  c._fillAsmPanel = function (sh, ix) { c.filled.push(sh.id + ':' + ix); };
  c._closeAsmPanel = function () { c.closed++; c.panel.style.display = 'none'; };
  c._highlightAsmPart = function (id, ix) { c.lit.push(id + ':' + ix); };
  c.window = c;
  vm.runInContext(bodyFrom(ED, 'function _asmPanelSync(){'), c);
  return c;
}
var p1 = panelCtx([{ id: 'x', parts: [{}, {}, {}] }], 'x');
vm.runInContext('_asmPanelSync()', p1);
eq(p1.filled.join(','), 'x:2', 'open on a shape that is still there: filled again from it, on the part that was selected');
var p2 = panelCtx([{ id: 'x', parts: [{}] }], 'x');
vm.runInContext('_asmPanelSync()', p2);
eq(p2.filled.join(','), 'x:0', 'a part the step took away falls back to the first');
var p3 = panelCtx([], 'x');
vm.runInContext('_asmPanelSync()', p3);
ok(p3.closed === 1 && p3.filled.length === 0 && vm.runInContext('_selAsmPart.id', p3) === null, 'the shape is gone: the panel closes');
var p4 = panelCtx([{ id: 'x', parts: [{}] }], 'x', 'none');
vm.runInContext('_asmPanelSync()', p4);
eq(p4.filled.length + p4.closed, 0, 'a closed panel is left alone');
ok(/function paint\(\) \{\s*\/\*[^*]*\*\/\s*try \{ if \(typeof window\._asmPanelSync === 'function'\) window\._asmPanelSync\(\); \}/.test(ED), 'called from the redo module\'s paint(), which every undo and redo ends with');

/* ═══ 6 · the render prompt reads the drawing; results are kept ═══════ */
ok(/bess: \{ padded: \w+, bare: \w+, fenced: \w+, bollards: \w+, maxLenFt: \w+ \}/.test(ED) || /bess:\s*\{\s*padded:/.test(ED), 'the render\'s facts carry the batteries\' pads, fences and bollards');
ok(ED.indexOf('with no concrete pad under them') > 0, 'a battery with no pad is rendered with none');
ok(ED.indexOf('There is no fence in the view: do not add one.') > 0, 'and no fence is invented');
ok(/function keepResult\(/.test(ED) && /function showResults\(/.test(ED) && /id="omr-history"|'omr-history'/.test(ED), 'a second render keeps the first: the dialog has a result history');
ok(/results: *function/.test(between(ED, 'root.OmegaRender = {', '};')), 'OmegaRender.results() reads it');

console.log(fail ? ('tsitemapsiting: ' + pass + ' passed, ' + fail + ' FAILED') : ('tsitemapsiting: ' + pass + ' checks passed'));
process.exit(fail ? 1 : 0);
