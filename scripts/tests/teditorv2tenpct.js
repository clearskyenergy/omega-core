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
var G = require('../../omega-editor-v2-geom.js');
var Sld = require('../../omega-editor-v2-sld.js');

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
['DEVELOPER CO', 'PREPARER LLC', 'EPC INC', 'SAMPLE UTILITY', 'MAKERCO', 'M-250', '100000001, 100000002', 'J-100', 'STATION X', '34.6', '-14.1', '107', 'OWNER LLC', '00-00-000-000-0000', 'CITY OF SPRINGFIELD', 'CUSTOMER: HOST LLC'].forEach(function (w) {
  check(fw.indexOf(w) >= 0, 'what was entered is printed: ' + w);
});
/* the connection point is where the POI stands on the drawing, 112 ft east and 120 ft north of the site point, never the site point itself */
var poi = G.ftToLatLng(112, 120, full.anchor);
check(fw.indexOf('LAT: ' + Number(poi.lat.toFixed(6)) + ' / LONG: ' + Number(poi.lng.toFixed(6))) >= 0 && fw.indexOf('LAT: 39.8 / LONG: -89.65') < 0, 'the co-ordinate printed for the POI is the POI\'s');
var noPoi = textOf(Ten.build(site({ name: 'P', address: '1 Test Road' }, null, null, cabinets().filter(function (e) { return e.key !== 'poi'; })), { size: 'arch-d', date: '2026-12-29' }));
check(!/LAT: [\d.-]+ \/ LONG/.test(noPoi), 'and with no POI placed none is printed');
/* a battery its controls hold below what the cabinets can do, tagged and noted */
var held = Ten.build(site({ name: 'H', address: '1 Test Road' }, null, { tenPct: { heldKw: 900, heldKwh: 3600, sizeTag: 'Proposed size', siteNotes: ['Held by the controls.'] } }, cabinets()), { size: 'arch-d', date: '2026-12-29' });
eq([held.facts.kw, held.facts.kwh, held.facts.title].join('|'), '900|3600|0.9 MW / 3.6 MWh BESS - PROPOSED SIZE', 'the size is what the controls hold it to, and the title is tagged');
var hw = textOf(held).replace(/\s+/g, ' ');
check(hw.indexOf('HELD BY THE CONTROLS.') >= 0 && hw.indexOf('THEIR CONTROLS HOLD THEM TO THAT SIZE') >= 0, 'and the sheets say so');
eq(Ten.build(site({ name: 'H', address: 'x' }, null, { tenPct: { heldKw: 9000, heldKwh: 36000 } }, cabinets()), { size: 'arch-d', date: '2026-12-29' }).facts.kw, 937.5, 'it is never more than what is placed');
/* many cabinets on one bus: stacked rows, every one drawn once, nothing over anything */
var rows = Array.apply(null, Array(65)).map(function (x, i) { return { items: [{ kind: 'breaker', label: '100 A', sub: '3 AWG Cu' }, { kind: 'inverter', label: 'BESS-' + (i + 1), sub: '480 V' }], spec: '3 AWG Cu' }; });
var lay = Sld.layout({ spine: [{ kind: 'utility', label: 'Utility', sub: 'Source' }], bus: { label: '480 V 3-ph' }, branches: rows }, 27, 22);
eq(lay.symbols.filter(function (s) { return /^BESS-/.test(s.label); }).length, 65, 'every branch is drawn, once');
check(lay.w <= 27.01 && lay.h <= 22.01 && lay.scale >= 0.9, 'in the room there is, at a size that reads: ' + lay.scale);
eq(Sld.labelHits(lay).length, 0, 'and no lettering on lettering or on a symbol');
check(lay.labels.filter(function (l) { return l.text === 'SAME BUS, CONTINUED FROM THE ROW ABOVE'; }).length >= 2, 'each row below says it is the same bus');
check(fw.indexOf('POI AT 480 V (ASSUMED)') < 0 && fw.indexOf('POI AT 480 V') >= 0, 'an entered voltage is not called assumed');
check(fw.indexOf('THE 2020 EDITION OF THE NATIONAL ELECTRICAL CODE') >= 0, 'the notes cite the entered edition');
check(fw.indexOf('0.9375 MW / 3.75 MWh BESS') >= 0, 'the title is on the sheets');
eq(Ten.FIELDS.length, 18, 'the details a person can enter');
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

/* ── a system a meter: typed, checked against the drawing, never guessed ── */
function withDetails(t) {
  var d = site({ name: 'Two meter site', address: '1 Test Road' }, { voltage: 480, phases: 3 }, { tenPct: t }, cabinets());
  return Ten.build(d, { size: 'arch-d', date: '2026-12-29' });
}
var nUnits = built.facts.bessCount;
check(nUnits >= 3, 'the sample has units to split');
eq(built.systems, null, 'nothing typed: one system');
var two = withDetails({ meterNos: '100000001, 100000002', unitsPerMeter: '1, ' + (nUnits - 1) });
check(two.systems && two.systems.list && two.systems.list.length === 2, 'two meters make two systems');
eq(two.pages[4]._systems, 2, 'and EE 1.2 draws both');
eq(two.systems.list[0].count + two.systems.list[1].count, nUnits, 'every unit is on exactly one system');
eq(Math.round((two.systems.list[0].kw + two.systems.list[1].kw) * 100), Math.round(two.facts.kw * 100), 'the systems add up to the site kW');
eq(Math.round((two.systems.list[0].kwh + two.systems.list[1].kwh) * 100), Math.round(two.facts.kwh * 100), 'and to the site kWh');
var tw = Sheets.pageText(two.pages[4]);
check(tw.indexOf('METER NO. 100000001') >= 0 && tw.indexOf('METER NO. 100000002') >= 0, 'each system names its meter as typed');
check(tw.indexOf('BESS-' + nUnits) >= 0, 'the second system keeps the units\' own tags');
check(tw.indexOf('SYSTEMS BY METER') >= 0, 'the systems are tabled');
var noMeter = withDetails({ unitsPerMeter: '1, ' + (nUnits - 1) });
check(Sheets.pageText(noMeter.pages[4]).indexOf('METER NO. NOT ON THE PROJECT') >= 0, 'a meter number nobody typed is not supplied');
var wrong = withDetails({ unitsPerMeter: '1, ' + nUnits });
check(wrong.systems && wrong.systems.error && !wrong.systems.list, 'counts that do not match the drawing draw one system');
check(Sheets.pageText(wrong.pages[4]).indexOf('ONE SYSTEM IS SHOWN') >= 0, 'and the sheet says why');
check(withDetails({ unitsPerMeter: '1.5, 2' }).systems.error, 'a part unit is refused');
eq(withDetails({ unitsPerMeter: String(nUnits) }).systems, null, 'one meter is one system');

/* ── protection settings: as typed, with their source, or not at all ───── */
var bw = Sheets.pageText(built.pages[4]);
check(bw.indexOf('PROTECTION SETTINGS') < 0, 'no settings typed: no settings table');
check(!/\b\d+(\.\d+)?\s*(PU|HZ)\b/.test(bw.toUpperCase()), 'and no pickup of the file\'s own');
var trip = withDetails({ tripSource: 'Utility letter of 1 Jan', tripSettings: 'Function one, 1.1 pu, 2 s\nFunction two' });
var pw = Sheets.pageText(trip.pages[4]);
check(pw.indexOf('PROTECTION SETTINGS, AS ENTERED') >= 0 && pw.indexOf('FUNCTION ONE') >= 0 && pw.indexOf('1.1 PU') >= 0, 'typed settings print as typed');
check(pw.indexOf('SOURCE: UTILITY LETTER OF 1 JAN') >= 0, 'with the source typed');
eq(Ten.tripRows({ drawing: { tenPct: { tripSettings: 'Function two' } } })[0][1], '', 'a pickup nobody typed stays blank');
check(Sheets.pageText(withDetails({ tripSettings: 'Function two' }).pages[4]).indexOf('SOURCE: NOT ON THE PROJECT') >= 0, 'and a missing source is said');

/* ── PowerPoint: the same sheets, as editable shapes ───────────────────── */
function unzip(bytes) {
  var files = {}, p = 0, sig, size, nameLen, extra, name;
  function u32(at) { return (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0; }
  function u16(at) { return bytes[at] | (bytes[at + 1] << 8); }
  for (;;) {
    sig = u32(p);
    if (sig !== 0x04034b50) break;
    eq(u16(p + 8), 0, 'a part is stored, not compressed');
    size = u32(p + 18); nameLen = u16(p + 26); extra = u16(p + 28);
    name = Buffer.from(bytes.slice(p + 30, p + 30 + nameLen)).toString('utf8');
    files[name] = Buffer.from(bytes.slice(p + 30 + nameLen + extra, p + 30 + nameLen + extra + size));
    p += 30 + nameLen + extra + size;
  }
  eq(sig, 0x02014b50, 'the central directory follows the parts');
  return files;
}
var deck = Sheets.toPptx(withPhotos);
check(deck instanceof Uint8Array && deck.length > 1000, 'the PowerPoint is bytes');
var parts = unzip(deck);
['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml', 'ppt/theme/theme1.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml'].forEach(function (name) { check(!!parts[name], name + ' is in the file'); });
for (var si = 1; si <= 7; si++) check(!!parts['ppt/slides/slide' + si + '.xml'] && !!parts['ppt/slides/_rels/slide' + si + '.xml.rels'], 'sheet ' + si + ' is a slide');
check(!parts['ppt/slides/slide8.xml'], 'seven sheets, seven slides');
check(parts['ppt/presentation.xml'].toString().indexOf('<p:sldSz cx="' + Math.round(withPhotos.pages[0].w * 914400) + '" cy="' + Math.round(withPhotos.pages[0].h * 914400) + '"') >= 0, 'a slide is the sheet\'s own size');
var media = Object.keys(parts).filter(function (k) { return k.indexOf('ppt/media/') === 0; });
eq(media.length, 1, 'one photo stored once, however many sheets use it');
check(parts[media[0]][0] === 0xff && parts[media[0]][1] === 0xd8, 'and it is the JPEG');
withPhotos.pages.forEach(function (page, i) {
  var xml = parts['ppt/slides/slide' + (i + 1) + '.xml'].toString();
  var want = page.ops.filter(function (o) { return o.t === 'tx' && o.text !== ''; }).length;
  eq((xml.match(/<a:t>/g) || []).length, want, 'slide ' + (i + 1) + ' carries every line of text on its sheet');
  eq((xml.match(/<p:cxnSp>/g) || []).length, page.ops.filter(function (o) { return o.t === 'l'; }).length, 'and every line');
  eq((xml.match(/<p:pic>/g) || []).length, imgs(page).length, 'and every photo');
  var ids = xml.match(/<p:cNvPr id="(\d+)"/g) || [], seen = {};
  ids.forEach(function (s) { check(!seen[s], 'shape ids are unique'); seen[s] = 1; });
  check(xml.indexOf('NaN') < 0 && xml.indexOf('undefined') < 0, 'no broken number');
});
check(parts['ppt/slides/slide1.xml'].toString().indexOf('rot="16200000"') >= 0, 'the title block\'s turned text is turned');
check(parts['ppt/slides/slide1.xml'].toString().indexOf('&amp;') >= 0 || parts['ppt/slides/slide1.xml'].toString().indexOf('&') < 0, 'text is escaped');
eq(Sheets.toPptx({ pages: [] }).length > 500, true, 'an empty set is still a file');

/* ── a battery at each of several buildings: a plan a group ─────────────── */
(function () {
  function site(k) {
    var d = D.create({ name: 'Four halls', address: '1 Sample Way', anchor: { lat: 40, lng: -90 } }), i, u;
    for (i = 0; i < k; i++) {
      d.entities.push({ id: 'lot' + i, type: 'polygon', layer: 'site', closed: true, pts: [{ x: i * 150, y: 0 }, { x: i * 150 + 150, y: 0 }, { x: i * 150 + 150, y: 160 }, { x: i * 150, y: 160 }], parcel: { apn: 'P-' + i } });
      for (u = 0; u < 2; u++) d.entities.push({ id: 'u' + i + u, type: 'equip', key: 'bess', layer: 'equipment', label: 'BESS cabinet', kw: 50, kwh: 200, x: i * 150 + 60 + u * 4, y: 20, w: 4, h: 4 });
    }
    return d;
  }
  var four = site(4), v = Ten.boxes(four, 'arch-d'), built = Ten.build(four, { size: 'arch-d', date: '2026-12-29' }), t = Sheets.pageText(built.pages[3]);
  check(v.bess1 && v.bess4 && !v.bess5 && !v.bess, 'four groups are four enlarged plans');
  check([1, 2, 3, 4].every(function (k) { return v['bess' + k].scale === v.bess1.scale && v['bess' + k].scale <= 6; }), 'at one scale, close enough to read');
  check(t.indexOf('BESS-1') >= 0 && t.indexOf('BESS-8') >= 0, 'every unit is on the sheet');
  check(t.indexOf('BATTERY UNITS OVERALL 8 ft') >= 0 && !/OVERALL 4\d\d ft/.test(t), 'a group is dimensioned, never the distance between groups');
  var st = Sheets.pageText(built.pages[2]);
  check(st.indexOf('BESS-1 TO 2') >= 0 && st.indexOf('BESS-7 TO 8') >= 0, 'the site plan letters each group once');
  check(st.indexOf('P-0, P-1, P-2, P-3') < 0 ? /P-0/.test(st) && /P-3/.test(st) : true, 'every parcel number read off the drawing');
  check(st.indexOf('2.2') >= 0, 'and the lot area is all four parcels');
  check(!!Ten.boxes(site(1), 'arch-d').bess, 'one group keeps the one plan');
  check(Ten.boxes(site(1), 'arch-d').bess.scale >= 4, 'never closer than the photo can show');
})();

/* ── the photo is the ground the sheet draws ───────────────────────────── */
(function () {
  var A = require('../../omega-editor-v2-aerial.js');
  var u = A.exportUrl({ west: -87.62, south: 41.78, east: -87.61, north: 41.79 }, 1000);
  var q = /bbox=([^&]+)&bboxSR=3857&imageSR=3857&size=(\d+),(\d+)/.exec(u), b = q && q[1].split(',').map(Number);
  check(!!q, 'asked for in metres, not degrees');
  check(Math.abs((b[2] - b[0]) / (b[3] - b[1]) - q[2] / q[3]) < 0.002, 'the picture is the box\'s own shape, so the service adds no ground to it');
  var p = A.pieces({ west: -87.62, south: 41.78, east: -87.61, north: 41.79 }, 2400, 2002);
  check(p.every(function (x) { return x.w <= 1000 && x.h <= 1000; }), 'no piece is larger than the service answers');
  eq(p.reduce(function (n2, x) { return n2 + x.w * x.h; }, 0), 2400 * 2002, 'the pieces cover the picture once');
})();

/* ── the layout sheets ask the sharper photo first and fall back ───────── */
(function () {
  var A = require('../../omega-editor-v2-aerial.js'), asked = [], real = global.fetch, got = [];
  function jpeg() { return Promise.resolve({ ok: true, arrayBuffer: function () { return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer); } }); }
  var v = Ten.boxes(full, 'arch-d');
  check(v.site.detail && v.bess.detail && v.vicinity.detail, 'every plan asks the sharper photo first');
  check(v.site.px[0] >= 2400, 'and enough pixels for a sheet this size');
  global.fetch = function (url) { asked.push(url); return url.indexOf('arcgisonline') >= 0 ? Promise.reject(new Error('down')) : jpeg(); };
  A.fetchBox(full, v.site.box, function (err, img) {
    got.push(img);
    global.fetch = function (url) { asked.push(url); return jpeg(); };
    A.fetchBox(full, v.site.box, function (err2, img2) {
      got.push(img2);
      A.fetchBox(full, v.vicinity.box, function (err3, img3) {
        global.fetch = real;
        check(asked.every(function (u) { var z = /size=(\d+),(\d+)/.exec(u); return u.indexOf('World_Imagery') < 0 || (+z[1] <= 1000 && +z[2] <= 1000); }), 'the sharper service is never asked for more than it answers');
        var wide = asked.slice(0, 3).map(function (u) { return +/size=(\d+),/.exec(u)[1]; });
        check(asked.slice(0, 3).every(function (u) { return u.indexOf('World_Imagery') >= 0; }) && wide[1] < wide[0] && wide[2] < wide[1] && asked[3].indexOf('nationalmap.gov') >= 0, 'detail first, asked again coarser when it is refused, then the national photo: ' + wide.join(' '));
        check(got[0] && got[0].credit.indexOf('Public domain') >= 0, 'the fallback is credited as what it is');
        check(got[1] && got[1].credit.indexOf('Esri') >= 0 && got[1].credit.indexOf('Public domain') < 0, 'and the detail photo is never called public domain');
        check(asked[asked.length - 1].indexOf('nationalmap.gov') >= 0 && img3.credit.indexOf('Public domain') >= 0, 'a caller that wants no detail gets the national photo');
        var b = Ten.build(full, { size: 'arch-d', date: '2026-12-29', images: { site: got[1] } });
        check(Sheets.pageText(b.pages[2]).indexOf('Esri World Imagery') >= 0 && Sheets.pageText(b.pages[2]).indexOf('Public domain') < 0, 'the sheet prints the credit of the photo it carries');
        /* ── a group turned to follow its lot ────────────────────────────────── */
var turned = site({ name: 'Turned', address: '1 Test Road' }, null, null, [0, 1, 2, 3].map(function (k) {
  return { type: 'equip', key: 'bess', label: 'BESS cabinet', kw: 62.5, kwh: 250, w: 4.3, h: 3.6, rot: 40, x: k * 4.3 * Math.cos(40 * Math.PI / 180), y: k * 4.3 * Math.sin(40 * Math.PI / 180) };
}));
var tw = Sheets.pageText(Ten.build(turned, { size: 'arch-d', date: '2026-12-29' }).pages[3]);
check(tw.indexOf('BATTERY UNITS OVERALL') < 0, 'a turned group is given no overall dimension: its box is not its size');
check(tw.indexOf('BESS-1') >= 0 && tw.indexOf('BESS-4') >= 0, 'and every turned unit still carries its tag');

        small();
      }, 100, 80, false);
    }, 100, 80, true);
  }, 1000, 830, true);
  /* a picture so small that coarser is the same size is not asked for again */
  function small() {
    var tries = [];
    global.fetch = function (url) { tries.push(url); return Promise.reject(new Error('down')); };
    A.fetchBox(full, v.site.box, function (err) {
      global.fetch = real;
      check(!!err && tries.length === 2 && tries[0].indexOf('World_Imagery') >= 0 && tries[1].indexOf('nationalmap.gov') >= 0, 'the same request is never sent twice: ' + tries.length);
      console.log('teditorv2tenpct: ' + n + ' checks passed');
    }, 100, 80, true);
  }
})();
