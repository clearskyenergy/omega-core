/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   A client proposal priced from an Omega Maximus drawing
   (api/_lib/design-quote.js), on fixture drawings built with the editor's
   own document model (omega-editor-v2-doc.js): what is read off a drawing
   (the system, never invented), the sanitised plan (each unit at its true
   footprint, lat/lng flat, capped, an owner record never carried), the
   schedule, the cost record from the one roll-up (editor-cost) with its
   lines adding up to the cent, the scope a customer reads, the hash that
   says the drawing changed, and the customer's view built key by key: a
   poisoned record leaks no cost, margin or markup, and nothing the view does
   not name. Then the deck (omega-quote-deck.js) drawing that view: the three
   parts, the plan proved to sit on its imagery, every word escaped.
   node scripts/tests/tdesignquote.js */
'use strict';
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const G = require('../../omega-editor-v2-geom.js');
require('../../omega-editor-v2-assign.js');
const DOC = require('../../omega-editor-v2-doc.js');
const RUN = require('../../omega-editor-v2-run.js');
const EC = require('../../api/_lib/editor-cost');
const DQ = require('../../api/_lib/design-quote');
const Q = require('../../api/_lib/customer-quote');
const DECK = require('../../omega-quote-deck.js');
let count = 0;
function ok(c, m) { assert.ok(c, m); count++; }
function eq(a, b, m) { assert.equal(a, b, m); count++; }
function refused(fn, status, re, m) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  assert.ok(err && err.status === status && re.test(err.message), m + ' (got ' + (err ? err.status + ' ' + err.message : 'no refusal') + ')');
  count++;
}
const ANCHOR = { lat: 33.4152, lng: -111.8315 };
const ORG = 'sunwave.energy';
const NOW = Date.parse('2027-09-01T15:00:00Z');

/* ── a drawing: a lot, two batteries on pads behind a fence, the gear to the
   utility, six chargers, a ground array, a building of record ───────────── */
function drawing(change) {
  const st = DOC.createState(DOC.create({ name: 'Riverside microgrid', address: '500 E Main St, Mesa, AZ 85203', anchor: ANCHOR }));
  const put = e => DOC.add(st, e), ids = {};
  ids.lot = put({ type: 'polygon', layer: 'site', pts: [{ x: -200, y: -150 }, { x: 320, y: -150 }, { x: 320, y: 240 }, { x: -200, y: 240 }] });
  ids.b1 = put({ type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 1', x: 0, y: 0, w: 20, h: 8, rot: 0, kw: 500, kwh: 1000, mfr: 'CleanCell US', model: 'Smart Module', pad: { on: true } });
  ids.b2 = put({ type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 2', x: 0, y: 20, w: 20, h: 8, rot: 0, kw: 500, kwh: 1000, mfr: 'CleanCell US', model: 'Smart Module', pad: { on: true } });
  ids.t = put({ type: 'equip', layer: 'equipment', key: 'transformer', label: 'Step-up transformer', x: 40, y: 10, w: 8, h: 6, rot: 0 });
  ids.sw = put({ type: 'equip', layer: 'equipment', key: 'panel', label: 'Switchgear', x: 60, y: 10, w: 10, h: 4, rot: 90 });
  put({ type: 'equip', layer: 'equipment', key: 'meter', label: 'Revenue meter', x: 75, y: 10, w: 2, h: 1.5, rot: 0 });
  put({ type: 'equip', layer: 'equipment', key: 'poi', label: 'Utility point of interconnection', x: 100, y: 10, w: 4, h: 4, rot: 0 });
  [0, 1, 2, 3].forEach(i => put({ type: 'equip', layer: 'equipment', key: 'charger', label: 'DCFC ' + (i + 1), x: 150 + i * 12, y: -100, w: 3, h: 2, rot: 0, kw: 150, level: 'dcfc' }));
  [0, 1].forEach(i => put({ type: 'equip', layer: 'equipment', key: 'charger', label: 'Level 2 ' + (i + 1), x: 150 + i * 12, y: -120, w: 2, h: 2, rot: 0, kw: 11.5 }));
  ids.field = put({ type: 'polygon', layer: 'array', pts: [{ x: -180, y: 80 }, { x: 100, y: 80 }, { x: 100, y: 220 }, { x: -180, y: 220 }] });
  ids.array = put({ type: 'array', layer: 'array', boundaryId: ids.field, mount: 'fixed-ground' });
  put({ type: 'obstruction', layer: 'obstruction', pts: [{ x: 180, y: 60 }, { x: 300, y: 60 }, { x: 300, y: 200 }, { x: 180, y: 200 }],
    building: { heightFt: 29, use: 'Commercial', areaSqFt: 16800, source: 'FEMA USA Structures', year: 2024, id: 'OWNER-RECORD-7' } });
  put({ type: 'conduit', layer: 'conduit', pts: [{ x: 10, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 10 }] });
  put({ type: 'conduit', layer: 'conduit', pts: [{ x: 44, y: 10 }, { x: 100, y: 10 }] });
  ids.fence = DOC.guard(st, [ids.b1, ids.b2], { bollards: true });
  if (change) change(st, put, ids);
  return { doc: st.doc, state: st, ids, project: { orgId: ORG, editor: 'v2', address: st.doc.address, editorV2: DOC.serialize(st.doc) } };
}
function isFlat(ll) { return Array.isArray(ll) && ll.length % 2 === 0 && ll.every(v => typeof v === 'number' && isFinite(v)); }
function noNestedArrays(v, inArray) {
  if (Array.isArray(v)) { if (inArray) return false; return v.every(x => noNestedArrays(x, true)); }
  if (v && typeof v === 'object') return Object.keys(v).every(k => noNestedArrays(v[k], false));
  return true;
}
function kinds(plan) { const c = {}; plan.features.forEach(f => { c[f.kind] = (c[f.kind] || 0) + 1; }); return c; }
/* ground feet between two lat/lng points, the editor's own flat-earth feet */
function feet(a, b) {
  const p = G.latLngToFt(a.lat, a.lng, ANCHOR), q = G.latLngToFt(b.lat, b.lng, ANCHOR);
  return Math.sqrt((q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y));
}
function pts(f) { const o = []; for (let i = 0; i < f.ll.length; i += 2) o.push({ lat: f.ll[i], lng: f.ll[i + 1] }); return o; }

/* ── 1. which projects are a drawing, and the ones that cannot be read ─── */
const base = drawing();
ok(DQ.isDesign(base.project), 'a project saved by Omega Maximus with its drawing is a design');
ok(!DQ.isDesign({ editor: 'v2' }) && !DQ.isDesign({ editorV2: base.project.editorV2 }) && !DQ.isDesign({ editor: 'v2', editorV2: { schema: 'other/1' } }) && !DQ.isDesign(null),
  'not a design: no drawing, not marked as the editor’s, another schema, nothing');
refused(() => DQ.docOf({ editor: 'v2' }), 409, /no Omega Maximus drawing saved/, 'no drawing saved: refused in words a person can act on');
refused(() => DQ.docOf({ editor: 'v2', editorV2: { schema: DOC.SCHEMA, entities: 'x' } }), 409, /no site location/, 'a drawing with no site point of its own is refused: the document model’s default point is never where a plan is mapped');
{
  const junk = DQ.docOf({ editor: 'v2', editorV2: { schema: DOC.SCHEMA, anchor: ANCHOR, entities: [null, 5, { type: 7 }, { type: 'equip', key: 'bess' }] } });
  ok(junk.entities.length === 1 && DQ.systemOf(junk).rows.length === 0 && DQ.planOf(junk).features.length === 0, 'entities that are not entities are set aside, and a unit with no size or place is neither counted nor drawn');
  refused(() => DQ.read({ editor: 'v2', editorV2: DOC.serialize(DOC.create({ name: 'Untitled site', anchor: ANCHOR })) }), 409, /no site address/, 'a drawing never given an address has no proposal: it sits wherever the map happened to be');
  refused(() => DQ.read({ editor: 'v2', editorV2: DOC.serialize(DOC.create({ name: 'Sample', address: 'Sample parcel', anchor: ANCHOR })) }), 409, /no site address/, 'the editor’s sample parcel is not an address');
  ok(DQ.read({ editor: 'v2', address: '9 Elm St, Tempe, AZ 85281', editorV2: DOC.serialize(DOC.create({ name: 'S', address: 'Sample parcel', anchor: ANCHOR })) }).hash, 'the project’s own address stands in for it');
}
{
  const noAnchor = JSON.parse(JSON.stringify(base.project)); delete noAnchor.editorV2.anchor;
  refused(() => DQ.docOf(noAnchor), 409, /no site location/, 'a drawing with no site point cannot be put on a map: refused');
  const big = JSON.parse(JSON.stringify(base.project));
  big.editorV2.entities = new Array(DQ.MAX_ENTITIES + 1).fill(0).map((_, i) => ({ id: 'e' + i, type: 'text', layer: 'annotation', x: i, y: 0, text: 'n' }));
  refused(() => DQ.docOf(big), 413, /too large|too many/i, 'a drawing past the entity cap is refused before any work is done');
  eq(DQ.hashFor({ editor: 'v2' }), null, 'hashFor never throws: an unreadable drawing has no hash');
}
const R = DQ.read(base.project);
ok(R.doc && R.system && R.plan && /^design:[0-9a-f]{24}$/.test(R.hash), 'read(): the drawing, its system, its plan and a hash');

/* ── 2. the system is read off the drawing ───────────────────────────────── */
const S = R.system, Z = S.sizes;
eq(S.kind, 'design', 'the system says what kind of proposal it is');
eq(Z.bessCount, 2, 'two batteries'); eq(Z.bessKw, 1000, 'their kW added'); eq(Z.bessKwh, 2000, 'their kWh added');
eq(Z.chargerCount, 6, 'six chargers'); eq(Z.dcfcCount, 4, 'four fast'); eq(Z.level2Count, 2, 'two Level 2'); eq(Z.chargerKw, 623, 'the charger kW added');
eq(Z.arrayCount, 1, 'one array');
{
  const lay = DOC.arrayLayout(R.doc, DOC.find(R.doc, base.ids.array));
  ok(lay.ok && Math.abs(Z.solarKwDc - lay.kw) < 0.06 && Z.moduleCount === lay.moduleCount, 'the solar kW and module count are the editor’s own array layout, not a figure of this file’s');
}
eq(S.title, '1,000 kW / 2,000 kWh battery storage, ' + Number(Z.solarKwDc).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' kW DC solar and 6 EV chargers', 'the title names what is drawn');
const rowNamed = n => S.rows.filter(r => r.name === n)[0];
ok(rowNamed('Battery storage · CleanCell US Smart Module') && rowNamed('Battery storage · CleanCell US Smart Module').qty === '2' && rowNamed('Battery storage · CleanCell US Smart Module').detail === '500 kW / 1,000 kWh each',
  'the battery row: the make and model on the drawing, the count, the size each');
ok(rowNamed('DC fast charger').qty === '4' && rowNamed('DC fast charger').detail === '150 kW each' && rowNamed('Level 2 charger').qty === '2', 'chargers by level, each with its count and kW');
ok(rowNamed('Step-up transformer') && rowNamed('Switchgear') && rowNamed('Revenue meter') && rowNamed('Utility point of interconnection'), 'gear is named as the drawing names it');
ok(rowNamed('Concrete equipment pad').qty === '2' && rowNamed('Security fence').qty === '1' && /bollards/.test(rowNamed('Security fence').detail), 'the pads and the fence that were switched on are rows');
ok(rowNamed('Conduit') && /ft$/.test(rowNamed('Conduit').qty) && rowNamed('Conduit').detail === '2 runs drawn', 'conduit by its drawn length and runs');
{
  const prot = DOC.protection(R.doc);
  ok(S.protection.pads === prot.pads && S.protection.bollards === prot.bollards && S.protection.fences === prot.fences && Math.abs(S.protection.fenceFt - prot.fenceFt) < 1, 'protection is the editor’s one count');
}
ok(S.rows.every(r => typeof r.name === 'string' && typeof r.qty === 'string' && typeof r.detail === 'string' && Object.keys(r).sort().join() === 'detail,name,qty'), 'a row is three strings and nothing else');
ok(JSON.stringify(S).indexOf('OWNER-RECORD-7') < 0 && JSON.stringify(S).indexOf('FEMA') < 0, 'a building’s record of origin is not part of the system');
/* never invented */
{
  const bare = drawing((st, put, ids) => { DOC.find(st.doc, ids.b1).mfr = ''; DOC.find(st.doc, ids.b1).model = ''; DOC.find(st.doc, ids.b2).mfr = ''; DOC.find(st.doc, ids.b2).model = ''; });
  const s2 = DQ.systemOf(DQ.docOf(bare.project));
  ok(s2.rows.some(r => r.name === 'Battery storage') && !s2.rows.some(r => /CleanCell/.test(r.name)), 'a battery with no make on the drawing is “Battery storage”: no model is supplied for it');
  const empty = DOC.createState(DOC.create({ name: 'Empty', address: '1 Main St', anchor: ANCHOR })).doc;
  const s3 = DQ.systemOf(empty);
  ok(s3.rows.length === 0 && s3.title === 'Site design proposal' && s3.sizes.bessCount === 0 && s3.protection.pads === 0, 'an empty drawing reads as empty: no rows, the plain title, no pad or fence');
  const noPad = drawing((st, put, ids) => { DOC.find(st.doc, ids.b1).pad = { on: false }; DOC.find(st.doc, ids.b2).pad = { on: false }; });
  ok(!DQ.systemOf(DQ.docOf(noPad.project)).rows.some(r => /pad/i.test(r.name)), 'a pad nobody switched on is not on the proposal');
}

/* ── 3. the plan: sanitised geometry at true footprints ──────────────────── */
const P = R.plan, K = kinds(P);
eq(P.v, 1, 'the plan’s version'); ok(Math.abs(P.anchor.lat - ANCHOR.lat) < 1e-6 && Math.abs(P.anchor.lng - ANCHOR.lng) < 1e-6, 'the plan carries the site point');
ok(K.lot === 1 && K.unit === 12 && K.array === 1 && K.pad === 2 && K.fence === 1 && K.building === 1 && K.conduit === 2 && K.row >= 2, 'every kind of thing on the drawing is on the plan: ' + JSON.stringify(K));
ok(P.features.every(f => isFlat(f.ll) && f.ll.length >= 4), 'every feature’s points are a flat list of numbers (Firestore refuses an array of arrays)');
ok(noNestedArrays(P) && noNestedArrays(S), 'no array holds an array anywhere in what is stored');
ok(isFlat(P.dots) && P.dots.length / 2 === S.protection.bollards, 'the bollards are dots, one a bollard');
eq(P.dropped, 0, 'nothing was left off this plan');
ok(P.features.every(f => f.ll.every((v, i) => i % 2 ? Math.abs(v - ANCHOR.lng) < 0.01 : Math.abs(v - ANCHOR.lat) < 0.01)), 'every point is at the site, lat then lng');
{
  const units = P.features.filter(f => f.kind === 'unit'), b = units.filter(f => f.key === 'bess'), sw = units.filter(f => f.label === 'Switchgear')[0];
  ok(b.length === 2 && b[0].tag === 'B1' && b[1].tag === 'B2', 'batteries are tagged B1, B2 in drawing order');
  ok(units.filter(f => f.key === 'charger').map(f => f.tag).join() === 'C1,C2,C3,C4,C5,C6', 'chargers C1…C6');
  ok(units.filter(f => f.key === 'charger' && f.dcfc).length === 4, 'a fast charger says so');
  const c = pts(b[0]);
  ok(c.length === 4 && Math.abs(feet(c[0], c[1]) - 20) < 0.05 && Math.abs(feet(c[1], c[2]) - 8) < 0.05, 'a battery is drawn at its true footprint: 20 × 8 ft on the ground');
  ok(Math.abs(b[0].c.lat - ANCHOR.lat) < 1e-6 && Math.abs(b[0].c.lng - ANCHOR.lng) < 1e-6 && b[0].wFt === 20 && b[0].hFt === 8, 'and carries its centre and size');
  const s = pts(sw), ew = Math.max(...s.map(p => p.lng)) - Math.min(...s.map(p => p.lng)), ns = Math.max(...s.map(p => p.lat)) - Math.min(...s.map(p => p.lat));
  const nsFt = feet({ lat: ANCHOR.lat, lng: ANCHOR.lng }, { lat: ANCHOR.lat + ns, lng: ANCHOR.lng }), ewFt = feet({ lat: ANCHOR.lat, lng: ANCHOR.lng }, { lat: ANCHOR.lat, lng: ANCHOR.lng + ew });
  ok(Math.abs(nsFt - 10) < 0.05 && Math.abs(ewFt - 4) < 0.05, 'a unit turned a quarter is drawn turned: the 10 × 4 ft switchgear stands north–south');
  const lot = P.features.filter(f => f.kind === 'lot')[0];
  ok(lot.closed && lot.sqft === 520 * 390 && lot.label === 'Lot line', 'the lot line, with its area');
  const arr = P.features.filter(f => f.kind === 'array')[0];
  ok(arr.fill === false && /^Solar · [\d,.]+ kW DC$/.test(arr.label) && arr.kw > 0, 'the array’s extent carries its name; its rows are drawn, so it is not filled');
  const rows = P.features.filter(f => f.kind === 'row');
  ok(rows.every(r => r.ll.length === 8 && r.closed), 'a row of tables is one rectangle');
  const bld = P.features.filter(f => f.kind === 'building')[0];
  ok(Object.keys(bld).sort().join() === 'closed,kind,label,ll' && bld.label === 'Building', 'a building is its outline and the word Building: no height, use, source or record id');
  ok(JSON.stringify(P).indexOf('OWNER-RECORD-7') < 0 && JSON.stringify(P).indexOf('FEMA') < 0, 'and the record it came from is nowhere on the plan');
  const run = P.features.filter(f => f.kind === 'conduit')[0];
  ok(!run.closed && run.ft === 40 && run.ll.length === 6, 'a conduit run is its path and its length');
}
/* the caps: nothing important is lost, and what is left off is counted */
{
  const many = drawing((st, put) => { for (let i = 0; i < 200; i++) put({ type: 'equip', layer: 'equipment', key: 'charger', label: 'L2 ' + i, x: -190 + (i % 50) * 6, y: -140 + Math.floor(i / 50) * 6, w: 2, h: 2, rot: 0, kw: 7.2 }); });
  const rd = DQ.read(many.project), k = kinds(rd.plan);
  ok(k.unit === DQ.CAP.units && rd.plan.dropped === 212 - DQ.CAP.units && k.lot === 1, '212 units: ' + DQ.CAP.units + ' drawn, the rest counted as left off, the lot line kept');
  eq(rd.system.sizes.chargerCount, 206, 'the system still counts every unit: a cap is about the picture, never the proposal');
  let total = 0; rd.plan.features.forEach(f => { total += f.ll.length / 2; });
  ok(total <= DQ.CAP.points, 'the plan stays under its point cap (' + total + ')');
  ok(JSON.stringify(rd.plan).length < 200000, 'and small enough to sit on one record (' + JSON.stringify(rd.plan).length + ' bytes)');
  const wide = drawing((st, put) => { put({ type: 'equip', layer: 'equipment', key: 'bess', label: 'Far', x: 9e6, y: 0, w: 20, h: 8, rot: 0, kw: 100, kwh: 200 }); });
  ok(!DQ.planOf(DQ.docOf(wide.project)).features.some(f => f.label === 'Battery storage' && f.ll.some((v, i) => i % 2 === 1 && Math.abs(v - ANCHOR.lng) > 1)), 'a unit placed absurdly far from the site is not put on the map');
  const lotBig = drawing((st, put, ids) => { const pts2 = []; for (let i = 0; i < 400; i++) pts2.push({ x: 300 * Math.cos(i / 400 * 2 * Math.PI), y: 300 * Math.sin(i / 400 * 2 * Math.PI) }); DOC.find(st.doc, ids.lot).pts = pts2; });
  const lf = DQ.planOf(DQ.docOf(lotBig.project)).features.filter(f => f.kind === 'lot')[0];
  ok(lf && lf.ll.length / 2 === DQ.CAP.lotPts, 'a lot line traced with 400 points is thinned to ' + DQ.CAP.lotPts);
}

/* ── 4. the schedule ─────────────────────────────────────────────────────── */
{
  const sch = P.schedule, by = n => sch.filter(r => r.name === n)[0];
  ok(by('Battery storage · CleanCell US Smart Module').tag === 'B1–B2' && by('Battery storage · CleanCell US Smart Module').size === '20 × 8 ft', 'the schedule: a tag range and the footprint');
  ok(by('DC fast charger').tag === 'C1–C4' && by('Level 2 charger').tag === 'C5–C6' && by('Step-up transformer').tag === 'T1', 'tags follow the plan');
  ok(by('Lot line') && /acres$/.test(by('Lot line').size) && by('Security fence') && by('Conduit'), 'the lot, the fence and the conduit are listed with their sizes');
  ok(sch.length <= DQ.CAP.schedule && sch.every(r => Object.keys(r).sort().join() === 'detail,name,size,tag'), 'a schedule row is four strings');
}

/* ── 5. the hash says when the drawing changed ───────────────────────────── */
{
  eq(DQ.hashFor(base.project), R.hash, 'the same drawing, the same hash');
  eq(DQ.hashFor(drawing().project), R.hash, 'a drawing built again the same way hashes the same');
  const moved = drawing((st, put, ids) => { DOC.find(st.doc, ids.t).x = 46; });
  ok(DQ.hashFor(moved.project) !== R.hash, 'a unit moved: a different hash');
  const more = drawing((st, put) => { put({ type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 3', x: 0, y: 40, w: 20, h: 8, rot: 0, kw: 500, kwh: 1000 }); });
  ok(DQ.hashFor(more.project) !== R.hash, 'a battery added: a different hash');
  const padOff = drawing((st, put, ids) => { DOC.find(st.doc, ids.b1).pad = { on: false }; });
  ok(DQ.hashFor(padOff.project) !== R.hash, 'a pad switched off: a different hash');
  const noted = drawing((st, put) => { put({ type: 'text', layer: 'annotation', x: 5, y: 5, text: 'Call the owner before the site walk' }); });
  eq(DQ.hashFor(noted.project), R.hash, 'a note typed on the drawing is not what was priced or drawn for the customer: the same hash');
  const renamed = JSON.parse(JSON.stringify(base.project)); renamed.editorV2.name = 'Another name';
  eq(DQ.hashFor(renamed), R.hash, 'the drawing’s file name is not part of it either');
}

/* ── 6. the cost record: the one roll-up, its lines adding up ────────────── */
const QTY = DQ.quantitiesOf(R.doc, ORG);
{
  eq(QTY.vendorOrg, ORG, 'the takeoff is priced as the project’s own workspace');
  const run = RUN.quantities(R.doc).cost;
  ok(JSON.stringify(Object.assign({}, run, { vendorOrg: ORG })) === JSON.stringify(QTY), 'the takeoff is exactly what Run posts for this drawing (plus whose it is)');
}
const ROLL = EC.rollup(QTY), COST = DQ.costOf(ROLL, QTY, NOW);
{
  eq(COST.totalCents.base, Math.round(ROLL.totals.total) * 100, 'the cost is the roll-up’s total, in whole dollars');
  eq(COST.divisions.reduce((s, d) => s + d.baseCents, 0), COST.totalCents.base, 'the lines add up to the total exactly');
  ok(COST.divisions.every(d => ['equipment', 'installation', 'engineering'].indexOf(d.group) >= 0 && d.baseCents > 0 && d.baseCents % 100 === 0), 'every line names the customer line it belongs to, in whole dollars');
  const id = k => COST.divisions.filter(d => d.id === k)[0];
  ok(id('bess') && id('solar') && id('ev') && id('site') && id('cont') && !id('indirect'), 'battery, solar, charging, site works and contingency are lines; engineering was not entered, so it is not');
  ok(id('bess').group === 'equipment' && id('site').group === 'installation' && id('cont').group === 'installation', 'equipment is equipment; site works and contingency are installation');
  ok(COST.totalCents.lo <= COST.totalCents.base && COST.totalCents.hi >= COST.totalCents.base, 'the range brackets the total');
  ok(COST.pricedBy === 'api/_lib/editor-cost' && COST.estimateClass === 'screening' && /screening estimate/.test(COST.estimateClassPlain) && COST.at === new Date(NOW).toISOString(), 'who priced it, when, and that it is a screening estimate');
  ok(/Engineering, permitting and the utility interconnection application are not a line/.test(COST.supplierNote), 'the seller is told engineering is not in the estimate');
  ok(JSON.stringify(COST.input) === JSON.stringify(QTY) && COST.input !== QTY, 'the input that was priced is kept, as a copy');
  eq(JSON.stringify(DQ.price(R.doc, ORG, NOW)), JSON.stringify(COST), 'price() is the takeoff, the roll-up and the record in one');
  /* engineering entered: it is a line, and the note stops saying otherwise */
  const withEng = JSON.parse(JSON.stringify(ROLL)); withEng.totals.indirect = 42000; withEng.totals.total += 42000;
  const c2 = DQ.costOf(withEng, QTY, NOW), eng = c2.divisions.filter(d => d.id === 'indirect')[0];
  ok(eng && eng.group === 'engineering' && eng.baseCents === 4200000 && !/not a line/.test(c2.supplierNote), 'engineering that was priced is its own line');
  eq(c2.divisions.reduce((s, d) => s + d.baseCents, 0), c2.totalCents.base, 'and the lines still add up');
  /* a roll-up with cents: the largest line takes the rounding */
  const odd = { totals: { total: 1000.4, bess: 600.3, siteEq: 300.3, cont: 99.8, xfmr: 0 }, flags: {} };
  const c3 = DQ.costOf(odd, {}, NOW);
  ok(c3.totalCents.base === 100000 && c3.divisions.reduce((s, d) => s + d.baseCents, 0) === 100000, 'lines rounded to dollars are made to add up on the largest');
  refused(() => DQ.costOf({ totals: { total: 0 } }, {}, NOW), 409, /Nothing on this drawing is priced yet/, 'a drawing that prices nothing has no proposal: said plainly');
  refused(() => DQ.price(DOC.createState(DOC.create({ name: 'E', anchor: ANCHOR })).doc, ORG, NOW), 409, /Nothing on this drawing is priced yet/, 'an empty drawing, through the real roll-up, the same');
}

/* ── 7. the price, the scope and the customer's view ─────────────────────── */
function record(pricing, cost, extra) {
  const r = Q.compose(Object.assign({ id: 'qt-0123456789abcdef', orgId: ORG, projectId: 'm1', quoteNo: 'SUNWAV-Q-20270901-AB12C', rev: 1, source: 'design',
    design: { system: R.system, plan: R.plan }, layoutHash: R.hash, site: DQ.siteOf(base.project, R.doc), cost: cost || COST,
    customer: { name: 'Dana Ruiz', company: 'Riverside Cold Chain', email: 'dana@riverside.co' }, pricing: pricing || { mode: 'markup', markupPct: 20, showGroupPrices: true },
    terms: { notes: 'Includes one year of monitoring.' }, seller: { name: 'Sunwave Energy', accent: '#0A7A5A', rep: { name: 'Riley Rep', email: 'riley@sunwave.energy' }, attribution: 'Prepared with ClearSky-OMEGA' } }, extra || {}), NOW);
  return r;
}
const REC = record();
{
  const sell = Q.sellOf(COST, { mode: 'markup', markupPct: 20 });
  eq(sell.sellCents, Math.round(COST.totalCents.base * 1.2 / 100) * 100, 'sell = cost × 1.2, to the dollar');
  const g = {}; sell.groups.forEach(x => { g[x.key] = x.sellCents; });
  eq((g.equipment || 0) + (g.installation || 0) + (g.engineering || 0), sell.sellCents, 'the customer’s lines add up to the price');
  const eqBase = COST.divisions.filter(d => d.group === 'equipment').reduce((s, d) => s + d.baseCents, 0);
  ok(Math.abs(g.equipment - eqBase * 1.2) <= 200, 'a line that names its own group is put on it: equipment carries the batteries, the solar and the chargers');
  eq(Q.sellOf(COST, { mode: 'total', totalUsd: 2500000 }).sellCents, 250000000, 'a typed total is the price, whatever the cost');
  ok(REC.source === 'design' && REC.unit === null && REC.layout === null && REC.design.system === R.system, 'the record says it came from a drawing and carries no Prime unit or layout');
  ok(noNestedArrays(REC) && JSON.stringify(REC).length < 400000, 'the whole record can be stored: no array of arrays, well under a document’s size');
  ok(REC.scope.length === 2 && REC.scope[0].key === 'equipment' && REC.scope[1].key === 'installation', 'two scope lines: engineering was not priced, so it is not promised');
  ok(/^Equipment as drawn on the site map: 1,000 kW \/ 2,000 kWh of battery energy storage, [\d,]+ kW DC of solar, 6 EV chargers, with the electrical gear shown$/.test(REC.scope[0].name), 'the equipment line says what is drawn: ' + REC.scope[0].name);
  eq(REC.scope[1].name, 'Installation: site and civil works, electrical installation, the equipment pads, the security fence and bollards, commissioning and energisation', 'the installation line names the pads and the fence that are on the drawing');
  ok(/^\$[\d,]+$/.test(REC.scope[0].amount) && /^\$[\d,]+$/.test(REC.scope[1].amount), 'with line prices on, each line has its price');
  const hidden = record({ mode: 'markup', markupPct: 20, showGroupPrices: false });
  ok(hidden.scope.every(l => l.amount === null), 'with line prices off, no line carries one');
  const cEng = DQ.costOf(Object.assign({}, ROLL, { totals: Object.assign({}, ROLL.totals, { indirect: 42000, total: ROLL.totals.total + 42000 }) }), QTY, NOW);
  const withEng = record(null, cEng);
  ok(withEng.scope.length === 3 && withEng.scope[2].name === 'Engineering, permitting and commissioning' && /^\$/.test(withEng.scope[2].amount), 'engineering that was priced is a third line');
  const plain = Q.compose({ id: 'qt-0123456789abcdee', orgId: ORG, projectId: 'm1', quoteNo: 'X', rev: 1, source: 'design', design: { system: DQ.systemOf(drawing((st, put, ids) => {
    DOC.find(st.doc, ids.b1).pad = { on: false }; DOC.find(st.doc, ids.b2).pad = { on: false }; st.doc.entities = st.doc.entities.filter(e => e.type !== 'fence'); }).doc), plan: R.plan },
    site: DQ.siteOf(base.project, R.doc), cost: COST, customer: { name: 'Dana Ruiz' }, pricing: { mode: 'markup', markupPct: 0 }, terms: {}, seller: { name: 'S' } }, NOW);
  ok(!/pad|fence|bollard/.test(plain.scope[1].name), 'no pad or fence on the drawing, none in the scope');
}
const VIEW = Q.customerView(REC), TV = Q.tenantView(REC);
{
  eq(VIEW.system.kind, 'design', 'the customer’s view is a design');
  eq(VIEW.price.note, DQ.PRICE_NOTE, 'the price note is the design’s: true for more than one kind of equipment');
  ok(!/FENECON|battery unit|the battery, its/i.test(JSON.stringify(VIEW.scope)), 'the scope is not the single-battery wording');
  eq(VIEW.price.total, Q.money(REC.pricing.sellCents), 'the price is the seller’s price');
  ok(VIEW.system.rows.length === S.rows.length && VIEW.system.plan.features.length === P.features.length && VIEW.system.plan.schedule.length === P.schedule.length, 'the view carries the rows, the plan and the schedule');
  const text = JSON.stringify(VIEW);
  ok(!/cost|margin|markup|baseCents|sellCents|divisions|pricedBy|supplierNote|estimateClass|contingency/i.test(text), 'no cost, margin, markup or contingency key or word anywhere in the customer’s view');
  ok(text.indexOf(String(COST.totalCents.base)) < 0 && text.indexOf(Q.money(COST.totalCents.base)) < 0 && text.indexOf(Q.money(REC.pricing.sellCents - COST.totalCents.base)) < 0,
    'and neither the cost nor the margin as a figure, in cents or in dollars');
  COST.divisions.forEach(d => ok(text.indexOf(Q.money(d.baseCents)) < 0, 'the cost line “' + d.name + '” is not in the view'));
  ok(text.indexOf(ORG) < 0 || /riley@sunwave\.energy/.test(text), 'the workspace key appears only as the rep’s own address');
  ok(TV.source === 'design' && TV.fulfilment && TV.fulfilment.automatic === false && TV.fulfilment.note === DQ.NO_ORDER_NOTE, 'the seller’s view says it is from a drawing and that no order is made automatically');
  ok(TV.internal.cost.total === Q.money(COST.totalCents.base) && TV.internal.margin === Q.money(REC.pricing.sellCents - COST.totalCents.base), 'the seller’s view does carry the cost and the margin');
  ok(Q.summaryRow(REC).source === 'design', 'a Quote Desk row says it is from a drawing');
  ok(Q.isDesign(REC) && !Q.isDesign({ source: 'prime' }) && !Q.isDesign({}) && !Q.isDesign(null), 'isDesign reads the record’s source');
}
/* the view is built key by key: poison in, nothing out */
{
  const bad = JSON.parse(JSON.stringify({ system: R.system, plan: R.plan }));
  bad.system.costCents = 987654321; bad.system.margin = 'MARGIN-LEAK'; bad.system.sizes.secret = 'SIZES-LEAK'; bad.system.rows[0].cost = 'ROW-LEAK'; bad.system.rows.push('not a row');
  bad.system.protection.note = 'PROT-LEAK'; bad.plan.owner = 'OWNER-LEAK'; bad.plan.features[0].owner = 'FEATURE-LEAK'; bad.plan.features[1].apn = 'APN-LEAK'; bad.plan.schedule[0].cost = 'SCHED-LEAK';
  bad.plan.features.push({ kind: 'secret', label: 'KIND-LEAK', closed: true, ll: [33.4, -111.8, 33.41, -111.8, 33.41, -111.81] });
  bad.plan.features.push({ kind: 'unit', label: 'Bad points', closed: true, ll: [33.4, 'x', 33.41, -111.8] });
  bad.plan.features.push({ kind: 'pad', label: 'One point', closed: true, ll: [33.4, -111.8] });
  bad.plan.features.push({ kind: 'unit', key: 'made-up', tag: 'TOO-LONG-A-TAG', label: 'Odd key', closed: true, ll: [33.4, -111.8, 33.41, -111.8, 33.41, -111.81], c: { lat: 'x' }, wFt: 'wide' });
  bad.plan.dots = [33.4, -111.8, 'x', 5];
  const v = DQ.view(bad), t = JSON.stringify(v);
  ok(!/LEAK|987654321/.test(t), 'no key the view does not name survives it');
  ok(!v.plan.features.some(f => f.kind === 'secret' || f.label === 'Bad points' || f.label === 'One point'), 'a kind it does not know, points that are not numbers, a single point: dropped');
  const odd = v.plan.features.filter(f => f.label === 'Odd key')[0];
  ok(odd && odd.key === 'gear' && odd.tag.length <= 8 && odd.c === null && odd.wFt === null, 'an unknown unit key reads as gear; a long tag is cut; a bad centre or size is null');
  ok(isFlat(v.plan.dots) && v.plan.dots.length <= 2, 'dots stop at the first value that is not a number');
  eq(v.kind, 'design', 'it is still a design');
  const none = DQ.view(null);
  ok(none.kind === 'design' && none.rows.length === 0 && none.plan.features.length === 0 && none.plan.anchor === null, 'no design at all is an empty one, never a throw');
  const lots = { system: { rows: new Array(200).fill({ name: 'r', qty: '1', detail: '' }) }, plan: { features: new Array(3000).fill({ kind: 'pad', closed: true, ll: [33.4, -111.8, 33.41, -111.8, 33.41, -111.81] }), schedule: new Array(200).fill({ name: 's' }) } };
  const capped = DQ.view(lots);
  ok(capped.rows.length === DQ.CAP.rows && capped.plan.features.length <= 1200 && capped.plan.schedule.length === DQ.CAP.schedule, 'the view caps rows, features and schedule lines whatever is stored');
}

/* ── 8. the site and who it is for ───────────────────────────────────────── */
{
  const site = DQ.siteOf(base.project, R.doc);
  ok(site.address === '500 E Main St, Mesa, AZ 85203' && site.zip === '85203' && site.lat === ANCHOR.lat && site.lng === ANCHOR.lng && site.utility === '' && site.circuit === '', 'the site: the drawing’s address, its ZIP read off it, its point; no utility is supplied when none was read');
  const sample = DQ.siteOf({ address: '9 Elm St, Tempe, AZ 85281' }, Object.assign({}, R.doc, { address: 'Sample parcel' }));
  eq(sample.address, '9 Elm St, Tempe, AZ 85281', 'the editor’s placeholder address is not an address: the project’s own is used');
  const grid = DQ.siteOf({}, Object.assign({}, R.doc, { grid: { utility: { display: 'Salt River Project' } } }));
  eq(grid.utility, 'Salt River Project', 'a utility the Grid Atlas layer read is named');
  const who = DQ.customerOf(Object.assign({}, R.doc, { assignment: { customerName: 'Riverside Cold Chain', stakeholders: [{ role: 'owner', name: 'X' }, { role: 'contact', name: 'Dana Ruiz', email: 'dana@riverside.co' }] } }));
  ok(who.name === 'Dana Ruiz' && who.company === 'Riverside Cold Chain' && who.email === 'dana@riverside.co', 'who the drawing was made for, off its own assignment');
  ok(DQ.customerOf(R.doc).name === '' && DQ.customerOf(R.doc).company === '', 'and nobody when the drawing names nobody');
}

/* ── 9. the deck draws it ────────────────────────────────────────────────── */
{
  const sent = Object.assign({}, REC, { status: 'sent', acceptance: { sentAt: NOW, validUntil: NOW + 30 * 864e5 } });
  const view = Q.customerView(sent);
  const full = DECK.body(view), quote = DECK.body(view, { part: 'quote' }), map = DECK.body(view, { part: 'sitemap' });
  ok(/data-role="design-system"/.test(full) && /Battery storage · CleanCell US Smart Module/.test(full) && /The system/.test(full), 'the proposal: the system as a table of what is drawn');
  ok(/data-plan="design"/.test(full) && /data-role="imagery"/.test(full) && /Imagery © Esri/.test(full) && /class="oqd-legend"/.test(full), 'the site plan on the imagery, with its credit and a legend');
  ok(/Scope of work/.test(full) && full.indexOf(view.price.total) > 0 && /Acceptance/.test(full), 'the scope, the price and the acceptance block');
  ok(/data-role="design-system"/.test(quote) && !/data-role="imagery"/.test(quote) && !/<svg/.test(quote) && quote.indexOf(view.price.total) > 0, 'the quote part: the system and the price, no plan');
  ok(/data-role="design-schedule"/.test(map) && /B1–B2 · Battery storage/.test(map) && /data-role="imagery"/.test(map) && map.indexOf(view.price.total) < 0 && !/Scope of work/.test(map), 'the site map part: the plan and its schedule, no money');
  ok(/Equipment area/.test(map) && (map.match(/data-plan="design"/g) || []).length === 2, 'gear that is a small part of the lot is drawn again on its own, larger');
  ['proposal', 'quote', 'sitemap'].forEach(p => ok(DECK.body(view, { part: p }).indexOf('oqd-part-' + p) > 0, 'part “' + p + '” is marked as itself'));
  const words = (full + quote + map).replace(/<[^>]+>/g, ' ');
  ok(!/contingency|margin|markup|screening estimate/i.test(words), 'no cost word is printed on any part');
  ok((full + quote + map).indexOf(Q.money(COST.totalCents.base)) < 0, 'and the cost is on none of them');
  ok(/aria-label="Site plan on satellite imagery"/.test(full) && /data-role="north"/.test(full) && /data-role="scale"/.test(full) && /data-role="attribution"/.test(full), 'the plan has its north arrow, scale bar and credit');
  ok((full.match(/data-role="unit"/g) || []).length >= 12 && /data-role="lot"/.test(full) && /data-role="array-rows"/.test(full) && /data-role="pad"/.test(full) && /data-role="fence"/.test(full) && /data-role="bollards"/.test(full) && /data-role="conduit"/.test(full) && /data-role="building"/.test(full),
    'every kind on the plan is drawn');
  ok(/>B1<|>B1 ?<\/text>/.test(full.replace(/<tspan[^>]*>/g, '')) || /B1/.test(full.replace(/<[^>]+>/g, ' ')), 'units carry their tags');
  const clean = DECK.body(view, { imagery: false });
  ok(!/data-role="imagery"/.test(clean) && !/arcgisonline/.test(clean) && /data-plan="design"/.test(clean) && /Schematic drawn from the site design/.test(clean), 'imagery off: the same plan, no request to anyone, and it says it is a schematic');

  /* the drawing sits ON its imagery: a unit's corner, read back through the
     image's own bbox, is the corner the plan was given */
  const svg = DECK.designPlan(view.system.plan, { width: 720, height: 420 });
  const im = /<image data-role="imagery" data-px="(\d+)x(\d+)" x="0" y="([-\d.]+)" width="(\d+)" height="([-\d.]+)"[^>]*href="([^"]+)"/.exec(svg);
  ok(im, 'the plan asks for an imagery export');
  const bb = /bbox=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)/.exec(im[6].replace(/&amp;/g, '&')).slice(1).map(Number);   /* w, s, e, n */
  ok(/bboxSR=4326/.test(im[6]) && /imageSR=3857/.test(im[6]) && /size=(\d+)(?:,|%2C)(\d+)/.test(im[6].replace(/&amp;/g, '&')), 'a Web-Mercator export of a lat/lng box, as a Prime plan asks');
  const mercY = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const iy = +im[3], iw = +im[4], ih = +im[5];
  const toLng = x => bb[0] + (x / iw) * (bb[2] - bb[0]);
  const toLat = y => { const m = mercY(bb[3]) + ((y - iy) / ih) * (mercY(bb[1]) - mercY(bb[3])); return (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * 180 / Math.PI; };
  const lotFeature = view.system.plan.features.filter(f => f.kind === 'lot')[0], lotSvg = /<g data-role="lot"><polygon points="([^"]+)"/.exec(svg)[1].split(' ').map(p => p.split(',').map(Number));
  let worst = 0;
  lotSvg.forEach((p, i) => { worst = Math.max(worst, feet({ lat: toLat(p[1]), lng: toLng(p[0]) }, { lat: lotFeature.ll[i * 2], lng: lotFeature.ll[i * 2 + 1] })); });
  ok(lotSvg.length === lotFeature.ll.length / 2 && worst < 1.5, 'every corner of the lot line, read back through the image’s bbox, is where the drawing put it (worst ' + worst.toFixed(2) + ' ft)');
  const b1 = view.system.plan.features.filter(f => f.tag === 'B1')[0], unitSvg = /<g data-role="unit" data-key="bess"><polygon points="([^"]+)"/.exec(DECK.designPlan(view.system.plan, { width: 720, height: 420, focus: 'equipment' }));
  ok(unitSvg && b1, 'the equipment-area plan draws the battery as a footprint');
  {
    const svg2 = DECK.designPlan(view.system.plan, { width: 720, height: 420, focus: 'equipment' });
    const im2 = /<image data-role="imagery" data-px="(\d+)x(\d+)" x="0" y="([-\d.]+)" width="(\d+)" height="([-\d.]+)"[^>]*href="([^"]+)"/.exec(svg2);
    const b2 = /bbox=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)/.exec(im2[6].replace(/&amp;/g, '&')).slice(1).map(Number);
    const y0 = +im2[3], w0 = +im2[4], h0 = +im2[5];
    const lng2 = x => b2[0] + (x / w0) * (b2[2] - b2[0]);
    const lat2 = y => { const m = mercY(b2[3]) + ((y - y0) / h0) * (mercY(b2[1]) - mercY(b2[3])); return (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * 180 / Math.PI; };
    const corners = unitSvg[1].split(' ').map(p => p.split(',').map(Number));
    let w2 = 0; corners.forEach((p, i) => { w2 = Math.max(w2, feet({ lat: lat2(p[1]), lng: lng2(p[0]) }, { lat: b1.ll[i * 2], lng: b1.ll[i * 2 + 1] })); });
    ok(w2 < 0.5, 'and the battery’s corners sit on the imagery where the drawing put them (worst ' + w2.toFixed(2) + ' ft)');
    const side = Math.sqrt(Math.pow(corners[1][0] - corners[0][0], 2) + Math.pow(corners[1][1] - corners[0][1], 2)), end = Math.sqrt(Math.pow(corners[2][0] - corners[1][0], 2) + Math.pow(corners[2][1] - corners[1][1], 2));
    ok(Math.abs(side / end - 20 / 8) < 0.05, 'drawn 20 by 8: its true proportions');
  }
  eq(DECK.designPlan({ features: [] }, {}), '', 'a plan with nothing on it draws nothing');
  eq(DECK.designPlan(null, {}), '', 'no plan, nothing, and no throw');

  /* every word escaped */
  const evil = JSON.parse(JSON.stringify(view));
  evil.system.title = '<script>alert(1)</script>'; evil.system.rows[0].name = '<img src=x onerror=alert(2)>'; evil.system.rows[0].detail = '"><b>x'; evil.system.plan.schedule[0].name = '<svg onload=alert(3)>';
  evil.system.plan.features.forEach(f => { if (f.kind === 'unit') { f.tag = '<i>T'; f.key = '"><script>'; } if (f.kind === 'array') f.label = '<script>solar</script>'; });
  const eh = DECK.body(evil) + DECK.body(evil, { part: 'sitemap' });
  ok(!/<script|<img|<svg onload|<i>T|"><b>x|data-key=""/.test(eh) && /&lt;script&gt;alert\(1\)&lt;\/script&gt;/.test(eh) && /&lt;img src=x onerror=alert\(2\)&gt;/.test(eh) && /&lt;i&gt;T/.test(eh),
    'a title, a row, a tag, a key or a label with markup in it is printed as words');

  /* a small design: one plan, no detail; nothing to draw says so */
  const small = drawing((st) => { st.doc.entities = st.doc.entities.filter(e => (e.type === 'equip' && e.key !== 'charger') || e.type === 'conduit'); });
  const rs = DQ.read(small.project), vs = DQ.view({ system: rs.system, plan: rs.plan });
  const smallView = Object.assign({}, view, { system: vs });
  ok((DECK.body(smallView).match(/data-plan="design"/g) || []).length === 1 && !/Equipment area/.test(DECK.body(smallView)), 'a drawing that is only its gear is drawn once');
  const noPlan = Object.assign({}, view, { system: Object.assign({}, view.system, { plan: { features: [], schedule: [] } }) });
  ok(/No site map has been drawn/.test(DECK.body(noPlan, { part: 'sitemap' })) && !/<svg/.test(DECK.body(noPlan)), 'no plan on the record: the site map part says so, the proposal leaves the section out');
  const dropped = Object.assign({}, view, { system: Object.assign({}, view.system, { plan: Object.assign({}, view.system.plan, { dropped: 62 }) }) });
  ok(/62 items on the drawing are not shown here/.test(DECK.body(dropped)), 'units left off a crowded plan are counted on it');
  const doc = DECK.documentHtml(view, { part: 'sitemap' });
  ok(/^<!doctype html>/i.test(doc) && /data-plan="design"/.test(doc), 'the printable document carries the design plan');
  /* the deck stays ES5, design branch included (the browser runtime rule) */
  const src = fs.readFileSync(path.join(ROOT, 'omega-quote-deck.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  ok(!/=>|\blet\s|\bconst\s|`|\basync\b|\bclass\s/.test(src), 'omega-quote-deck.js is still ES5');
  const dlg = fs.readFileSync(path.join(ROOT, 'omega-editor-v2-proposal.js'), 'utf8');
  ok(dlg.indexOf('© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.') >= 0 && dlg.indexOf('© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.') < 5, 'the dialog carries the notice on its first line');
  const dsrc = dlg.replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  ok(!/=>|\blet\s|\bconst\s|`|\basync\b|\bclass\s/.test(dsrc), 'omega-editor-v2-proposal.js is ES5');
  ok(!/\b(?:window\.)?(?:confirm|alert|prompt)\s*\(/.test(dsrc), 'and never asks through a browser popup');
  ok(!/sellOf|markupPct\s*\/\s*100|\*\s*\(1\s*\+/.test(dsrc), 'and does no price arithmetic of its own');
  const lib = fs.readFileSync(path.join(ROOT, 'api', '_lib', 'design-quote.js'), 'utf8');
  ok(lib.indexOf('© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.') < 5 && !/require\('\.\/customer-quote'\)/.test(lib), 'the library carries the notice and does not depend on the quote rules (they depend on it)');
}

console.log('tdesignquote: ' + count + ' assertions passed');
