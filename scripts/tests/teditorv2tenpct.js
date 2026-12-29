/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * scripts/tests/teditorv2tenpct.js — the 10% design set.
 *
 * The set's one rule is held here: a value is read from the drawing or the
 * project record, or it is printed as not on the project. A sheet that
 * supplies a utility, a code edition, a make or a weather figure of its
 * own fails this file.
 */
'use strict';
var assert = require('assert');
var D = require('../../omega-editor-v2-doc.js');
var E = require('../../omega-editor-v2-electrical.js');
var Sheets = require('../../omega-editor-v2-sheets.js');
var Ten = require('../../omega-editor-v2-tenpct.js');

var n = 0;
function check(cond, msg) { assert.ok(cond, msg); n++; }
function eq(a, b, msg) { assert.strictEqual(a, b, msg); n++; }

function site(seed, electrical, drawing, entities) {
  var doc = D.create(seed);
  if (electrical) doc.electrical = electrical;
  if (drawing) doc.drawing = drawing;
  (entities || []).forEach(function (e, i) {
    e.id = e.id || ('e' + i);
    e.layer = e.layer || (e.type === 'equip' ? 'equipment' : 'site');
    doc.entities.push(e);
  });
  return doc;
}
/* fifteen 62.5 kW / 250 kWh cabinets in two groups, a meter, a POI and a run */
function cabinets(extra) {
  var list = [], s, k;
  for (s = 0; s < 2; s++) for (k = 0; k < (s ? 7 : 8); k++) {
    list.push({ type: 'equip', key: 'bess', label: 'BESS cabinet', kw: 62.5, kwh: 250, w: 4.3, h: 3.6, x: 210 + (k < 4 ? 0 : 4.3), y: 120 - s * 32 - (k % 4) * 3.6, mfr: extra && extra.mfr, model: extra && extra.model });
  }
  list.push({ type: 'equip', key: 'meter', label: 'Meter', w: 3, h: 2, x: 190, y: 110 });
  list.push({ type: 'equip', key: 'poi', label: 'POI', w: 3, h: 3, x: 112, y: 120 });
  list.push({ type: 'conduit', spec: 'PVC', pts: [{ x: 113, y: 121 }, { x: 160, y: 121 }, { x: 160, y: 112 }, { x: 205, y: 112 }] });
  list.push({ type: 'polygon', closed: true, pts: [{ x: -300, y: -250 }, { x: 330, y: -250 }, { x: 330, y: 230 }, { x: -300, y: 230 }] });
  return list;
}
function textOf(built) { return built.pages.map(Sheets.pageText).join('\n'); }
function imgs(page) { return page.ops.filter(function (o) { return o.t === 'img'; }); }

/* ── the seven sheets, in the order a 10% package is issued ──────────── */
var bare = site({ name: 'Plain site', address: '1 Test Road' }, null, null, cabinets());
var built = Ten.build(bare, { size: 'arch-d', date: '2026-12-29' });
eq(built.pages.map(function (p) { return p.number; }).join(' | '), 'CO 0.0 | GN 0.1 | EE 1.0 | EE 1.1 | EE 1.2 | EE 1.3 | DS 1.0', 'seven sheets, in order');
eq(built.pages[4].title, 'AC SINGLE LINE DIAGRAM', 'a two-line drawing title is one title');

/* ── the figures are the drawing's ───────────────────────────────────── */
eq(built.facts.bessCount, 15, 'fifteen units are counted off the drawing');
eq(built.facts.kw, 937.5, '15 x 62.5 kW');
eq(built.facts.kwh, 3750, '15 x 250 kWh');
eq(built.facts.title, '0.9375 MW / 3.75 MWh BESS', 'the title is the sum, not a typed figure');
eq(built.facts.hours, '4', '3,750 kWh over 937.5 kW is four hours');
eq(built.facts.unitKwh, 250, 'every unit is the same, so the rating is per unit');
eq(built.facts.lotAcres, String(Number((630 * 480 / 43560).toFixed(2))), 'the lot is the lot line on the drawing');
var model = E.analyze(bare, {});
eq(built.model.circuits.length, model.circuits.length, 'the circuits are the permit set model, not a second calculation');
eq(built.model.circuits[0].ocpdA, model.circuits[0].ocpdA, 'the same overcurrent device as the permit set');

/* ── nothing entered: nothing supplied ───────────────────────────────── */
var words = textOf(built);
check(words.indexOf(Ten.NOT) >= 0, 'a blank is printed as not on the project');
['COMED', 'PSEG', 'FENECON', 'TESLA', 'MEGAPACK', 'CLEARSKY', 'WOLF', 'OMEGA', 'SPRINGFIELD', 'IEEE 1547', 'ASHRAE STATION:'].forEach(function (w) {
  check(words.toUpperCase().indexOf(w) < 0, 'the set never supplies "' + w + '" on its own');
});
check(!/\b20(1[0-9]|2[0-9])\b(?!-)/.test(words.replace(/2026-12-29/g, '')), 'no code edition is printed that nobody entered');
check(words.indexOf('POI AT 480 V (ASSUMED)') >= 0, 'an assumed voltage says it is assumed');
check(words.indexOf('ASSUMED BECAUSE NONE IS ENTERED') >= 0, 'the basis of design names each assumption');
var sys = Ten.systemRows(built.facts, built.model, true);
function rowOf(label) { var i; for (i = 0; i < sys.length; i++) if (sys[i][0] === label) return sys[i]; return null; }
eq(rowOf('UTILITY')[1], Ten.NOT, 'no utility is named until one is entered');
eq(rowOf('BESS MAKE')[1], 'Not on the drawing', 'no make until the unit carries one');
eq(rowOf('TRANSFORMER')[1], 'None placed', 'a transformer is not invented');
eq(rowOf('UTILITY METER NO.')[1], Ten.NOT, 'no meter number until one is entered');

/* ── what is entered is what is printed ──────────────────────────────── */
var full = site({ name: 'Sample storage site', address: '100 Sample Road, Springfield, IL 62701', anchor: { lat: 39.8, lng: -89.65 }, assignment: { customerName: 'Host LLC' } },
  { voltage: 480, phases: 3, pf: 0.95, utility: 'Sample Utility', necEdition: '2020', ahj: 'City of Springfield', apn: '00-00-000-000-0000' },
  { jobNo: 'J-100', designedBy: 'AB', checkedBy: 'CD', rev: 'RA', tenPct: { developer: 'Developer Co', preparedBy: 'Preparer LLC', epc: 'EPC Inc', approvedBy: 'EF', meterNos: '100000001, 100000002', ibcEdition: '2021', ifcEdition: '2021', ashraeStation: 'Station X', ashraeMaxC: 34.6, ashraeMinC: -14.1, riskCategory: 'II', windMph: 107, snowPsf: 25, parcelOwner: 'Owner LLC' } },
  cabinets({ mfr: 'MakerCo', model: 'M-250' }));
var fb = Ten.build(full, { size: 'arch-d', date: '2026-12-29' });
var fw = textOf(fb);
['DEVELOPER CO', 'PREPARER LLC', 'EPC INC', 'SAMPLE UTILITY', 'MAKERCO', 'M-250', '100000001, 100000002', 'J-100', 'STATION X', '34.6', '-14.1', '107', 'OWNER LLC', '00-00-000-000-0000', 'CITY OF SPRINGFIELD', 'LAT: 39.8 / LONG: -89.65', 'CUSTOMER: HOST LLC'].forEach(function (w) {
  check(fw.indexOf(w) >= 0, 'what was entered is printed: ' + w);
});
check(fw.indexOf('POI AT 480 V (ASSUMED)') < 0 && fw.indexOf('POI AT 480 V') >= 0, 'an entered voltage is not called assumed');
check(fw.indexOf('THE 2020 EDITION OF THE NATIONAL ELECTRICAL CODE') >= 0, 'the notes cite the entered edition');
check(fw.indexOf('0.9375 MW / 3.75 MWh BESS') >= 0, 'the title is on the sheets');
eq(Ten.FIELDS.length, 15, 'the details a person can enter');
Ten.FIELDS.forEach(function (f) { check(/^[a-zA-Z0-9]+$/.test(f[0]) && f[1], 'a field has a key and a label: ' + f[0]); });

/* ── a photo is drawn only on the box it was fetched for ─────────────── */
var views = Ten.boxes(full, 'arch-d');
check(views.site && views.bess && views.vicinity, 'three views: vicinity, site and BESS');
check(views.bess.scale <= views.site.scale, 'the BESS layout is the enlarged view');
var area = { w: 27.59, h: 23.02 };
eq(Math.round((views.site.box.maxX - views.site.box.minX) * 100), Math.round(area.w * views.site.scale * 100), 'the site box is the whole plan area at the stated scale');
eq(Math.round((views.site.box.maxY - views.site.box.minY) * 100), Math.round(area.h * views.site.scale * 100), 'and the same down the sheet');
function photo(box) { return { jpeg: '/9j/4AAQ', width: 8, height: 8, attribution: 'U.S. Geological Survey, The National Map', feet: box }; }
var withPhotos = Ten.build(full, { size: 'arch-d', date: '2026-12-29', images: { vicinity: photo(views.vicinity.box), site: photo(views.site.box), bess: photo(views.bess.box) } });
eq(imgs(withPhotos.pages[0]).length, 1, 'the vicinity photo is on the cover');
eq(imgs(withPhotos.pages[2]).length, 1, 'the site photo is on EE 1.0');
eq(imgs(withPhotos.pages[3]).length, 1, 'the BESS photo is on EE 1.1');
var sp = imgs(withPhotos.pages[2])[0];
eq(Math.round(sp.w * 100), Math.round(area.w * 100), 'the photo fills exactly the plan area it was fetched for');
check(Sheets.pageText(withPhotos.pages[2]).indexOf('Imagery: U.S. Geological Survey') >= 0, 'the sheet credits the photo');
var moved = { minX: views.site.box.minX + 5, minY: views.site.box.minY, maxX: views.site.box.maxX + 5, maxY: views.site.box.maxY };
var stale = Ten.build(full, { size: 'arch-d', date: '2026-12-29', images: { site: photo(moved) } });
eq(imgs(stale.pages[2]).length, 0, 'a photo fetched for another box is left off');
check(Sheets.pageText(stale.pages[2]).indexOf('No aerial photo is attached') >= 0, 'and the sheet says there is none');
var off = JSON.parse(JSON.stringify(full)); off.drawing.aerial = false;
var offBuilt = Ten.build(off, { size: 'arch-d', date: '2026-12-29', images: { site: photo(views.site.box) } });
eq(imgs(offBuilt.pages[2]).length, 0, 'the aerial switch turns the photo off here too');
check(Sheets.pageText(offBuilt.pages[2]).indexOf('Aerial photo is turned off') >= 0, 'and says so');
eq(imgs(withPhotos.pages[4]).length, 0, 'no photo on a diagram');

/* ── every sheet size, every op on the sheet ─────────────────────────── */
Object.keys(Sheets.SIZES).forEach(function (id) {
  var b = Ten.build(full, { size: id, date: '2026-12-29' }), size = Sheets.SIZES[id];
  eq(b.pages.length, 7, id + ' has seven sheets');
  b.pages.forEach(function (p) {
    eq(p.w, size.w, id + ' sheet width');
    p.ops.forEach(function (o) {
      if (o.t === 'tx') check(o.x >= 0 && o.x <= p.w && o.y >= 0 && o.y <= p.h && o.size > 0, id + ' ' + p.number + ' text is on the sheet: ' + o.text);
      if (o.t === 'l') check(Math.min(o.x1, o.x2) >= -0.001 && Math.max(o.x1, o.x2) <= p.w + 0.001 && Math.min(o.y1, o.y2) >= -0.001 && Math.max(o.y1, o.y2) <= p.h + 0.001, id + ' ' + p.number + ' a line is on the sheet');
    });
  });
});
/* the enlarged plan is clipped to its area: the lot line, far outside the
   BESS view, would otherwise run off the sheet (the check above) and across
   the side column */
check(fb.pages[3].ops.filter(function (o) { return o.t === 'l' && o.sw === 0.7 && Math.max(o.x1, o.x2) > 0.61 + 27.59 + 0.001; }).length === 0, 'no drawing line crosses into the side column');

/* ── the title block is lettered up the sheet; the permit set is not ── */
check(fb.pages[0].ops.some(function (o) { return o.t === 'tx' && o.rot === 90 && o.text === 'PROJECT TITLE'; }), 'the title block letters its tall cells up the sheet');
var pdf = Sheets.toPdf(fb);
eq(pdf.slice(0, 4), '%PDF', 'the set prints as a PDF');
check(/ 0 1 -1 0 [\d.]+ [\d.]+ Tm \(PROJECT TITLE\) Tj/.test(pdf), 'turned text is turned in the PDF');
check(Sheets.toSvg(fb.pages[0]).indexOf('transform="rotate(-90 ') >= 0, 'and in the preview');
var dxf = Sheets.toDxf(fb);
check(dxf.indexOf('CO_0.0') >= 0 && dxf.indexOf('DS_1.0') >= 0, 'the DXF carries a layer a sheet');
check(dxf.indexOf('\n50\n90\n') >= 0, 'and turns the same text');
var permit = Sheets.build(full, { size: 'arch-d', date: '2026-12-29' });
check(!permit.pages.some(function (p) { return p.ops.some(function (o) { return o.rot; }); }), 'the permit set has no turned text');
check(Sheets.pageText(permit.pages.filter(function (p) { return p.number === 'E-003'; })[0]).indexOf('Every circuit is on E-004.') >= 0, 'the permit three-line still names its own schedule');
check(Sheets.pageText(fb.pages[5]).indexOf('E-004') < 0, 'the 10% three-line never names a permit sheet it does not have');
check(Sheets.pageText(fb.pages[5]).indexOf('EE 1.2') >= 0, 'it names its own single-line');
check(fb.pages[4]._sld && fb.pages[4]._sld.symbols.length > 0, 'EE 1.2 is the permit set single-line layout');

/* ── nothing drawn: not ready, and still no invention ────────────────── */
var empty = site({ name: 'Empty' });
eq(Ten.ready(empty).ready, false, 'an empty drawing is not ready');
eq(Ten.ready(full).ready, true, 'a drawing with equipment is');
var eb = Ten.build(empty, { size: 'tabloid', date: '2026-12-29' });
eq(eb.pages.length, 7, 'an empty drawing still builds, for the preview');
eq(eb.facts.title, 'EMPTY', 'with no battery the title is the project name');
check(textOf(eb).indexOf('No equipment is placed on the drawing.') >= 0, 'and the layout says nothing is placed');
check(textOf(eb).indexOf('MW /') < 0, 'no megawatt figure without a battery');
var noKw = site({ name: 'No kW' }, null, null, [{ type: 'equip', key: 'bess', kwh: 100, w: 8, h: 4, x: 0, y: 0 }]);
eq(Ten.build(noKw, { date: '2026-12-29' }).facts.hours, '', 'a duration is not calculated without a kW');
var mixed = site({ name: 'Mixed' }, null, null, [
  { type: 'equip', key: 'bess', kw: 100, kwh: 200, w: 8, h: 4, x: 0, y: 0 },
  { type: 'equip', key: 'bess', kw: 50, kwh: 400, w: 8, h: 4, x: 30, y: 0 }
]);
var mb = Ten.build(mixed, { date: '2026-12-29' });
eq(mb.facts.unitKwh, null, 'unlike units have no per-unit rating');
check(textOf(mb).indexOf('Varies. See DS 1.0') >= 0, 'and the table sends the reader to the schedule');

console.log('teditorv2tenpct: ' + n + ' checks passed');
