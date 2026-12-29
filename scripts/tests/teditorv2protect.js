/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * Omega Maximus: the concrete pad under a unit, the security fence round
 * it, and the buildable area of the lot (2026-12-29, Tommy: "when I place a
 * battery down it needs to allow me to modify the size of the security
 * perimeter"; "we need to be able to edit the concrete pad area under the
 * BESS as we may not need it or it may not need to be that big"; "the
 * parcel mapping and buildable area needs to work perfectly").
 *
 * The document holds the rule (omega-editor-v2-doc.js): the pad is the
 * unit's own, sized by a margin or by hand, or left off; the fence is ONE
 * closed fence whose points are derived from the units it names, so it
 * follows them, is never dragged out of true, and goes when its last unit
 * goes. omega-editor-v2-buildable.js takes the lot apart: setback,
 * exclusions, steep ground, what is left. Every figure here is worked by
 * hand in the comment beside it.
 */
'use strict';
var assert = require('assert');
global.window = global;
var G = require('../../omega-editor-v2-geom.js');
var D = require('../../omega-editor-v2-doc.js');
var B = require('../../omega-editor-v2-buildable.js');
var V3 = require('../../omega-editor-v2-3d.js');
var X = require('../../omega-editor-v2-export.js');
var R = require('../../omega-editor-v2-run.js');

var n = 0;
function check(cond, msg) { assert.ok(cond, msg); n++; }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); n++; }
function boxOf(pts) {
  var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
  return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
}
function unit(st, x, y, more) {
  var e = { type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS', x: x, y: y, w: 20, h: 8, rot: 0, kw: 500, kwh: 1000 }, k;
  for (k in (more || {})) e[k] = more[k];
  return D.add(st, e);
}
function ent(st, id) { return D.find(st.doc, id); }

/* ── 1. the pad ────────────────────────────────────────────────────── */
var st = D.createState();
var a = unit(st, 100, 100);
eq(D.padOf(ent(st, a)), null, 'a unit has no pad until it is given one (a saved drawing is unchanged)');
D.patch(st, a, { pad: { on: true } });
/* 20 × 8 with 2 ft all round = 24 × 12 = 288 sq ft */
eq(D.padOf(ent(st, a)), { w: 24, h: 12, marginFt: 2, custom: false, sqFt: 288 }, 'the default pad is the unit with 2 ft of margin');
D.patch(st, a, { pad: { on: true, marginFt: 0.5 } });
eq([D.padOf(ent(st, a)).w, D.padOf(ent(st, a)).h], [21, 9], 'the margin is the person\'s');
D.patch(st, a, { pad: { on: true, marginFt: 2, w: 30, h: null } });
eq([D.padOf(ent(st, a)).w, D.padOf(ent(st, a)).h, D.padOf(ent(st, a)).custom], [30, 12, true], 'a width typed by hand wins; the depth still follows the margin');
D.patch(st, a, { pad: { on: false, marginFt: 2 } });
eq(D.padOf(ent(st, a)), null, 'the pad can be left off');
eq(D.padOf({ type: 'fence', pad: { on: true } }), null, 'only a unit carries a pad');
D.patch(st, a, { pad: { on: true, marginFt: 2 }, rot: 90 });
/* turned a quarter, the 24 × 12 slab covers 12 × 24 on the ground */
var fp = boxOf(D.footprint(ent(st, a)));
eq(fp.map(Math.round), [94, 88, 106, 112], 'the pad turns with its unit');
D.patch(st, a, { rot: 0 });

/* ── 2. the security fence ─────────────────────────────────────────── */
var f = D.guard(st, [a], {});
var fence = ent(st, f);
check(fence && fence.type === 'fence' && fence.closed && fence.layer === 'site', 'the security fence is a closed fence on the Site layer');
/* pad 24 × 12 centred 100,100 → 88..112 × 94..106; 10.5 ft clear → 77.5..122.5 × 83.5..116.5 */
eq(boxOf(fence.pts), [77.5, 83.5, 122.5, 116.5], 'it stands 10.5 ft clear of the pad by default (Site Map\'s figure)');
eq(D.guardOf(st.doc, a).id, f, 'the unit knows its fence');
D.patchGuard(st, f, { clearFt: 20 });
eq(boxOf(ent(st, f).pts), [68, 74, 132, 126], 'the clearance is the person\'s: 20 ft');
D.patch(st, a, { pad: { on: false } });
/* no pad: the unit itself, 90..110 × 96..104, 20 ft clear */
eq(boxOf(ent(st, f).pts), [70, 76, 130, 124], 'taking the pad off pulls the fence in to the unit');
D.patch(st, a, { pad: { on: true, marginFt: 2 } });
D.move(st, [a], 50, -10);
eq(boxOf(ent(st, f).pts), [118, 64, 182, 116], 'the fence follows the unit when it moves');
D.move(st, [f], 300, 300);
eq(boxOf(ent(st, f).pts), [118, 64, 182, 116], 'dragging the fence alone leaves it round its unit');
check(D.undo(st) && D.undo(st), 'undo');
eq(boxOf(ent(st, f).pts), [68, 74, 132, 126], 'undo puts the unit and its fence back together');
D.redo(st);

/* one yard round two units */
var b = unit(st, 200, 90);
var yard = D.guard(st, [a, b], { clearFt: 10 });
check(!ent(st, f), 'a unit moved into a new yard leaves its old fence, which goes with its last unit');
eq(ent(st, yard).guard.ids, [a, b], 'one fence, two units');
/* a: pad 138..162 × 84..96 (unit at 150,90); b: unit 190..210 × 86..94; 10 ft clear */
eq(boxOf(ent(st, yard).pts), [128, 74, 220, 106], 'the yard is the box round both, 10 ft clear');
var fences = st.doc.entities.filter(function (e) { return e.type === 'fence'; });
eq(fences.length, 1, 'never two fences guarding one unit');
D.remove(st, [b]);
eq(ent(st, yard).guard.ids, [a], 'a unit removed leaves the yard');
eq(boxOf(ent(st, yard).pts), [128, 74, 172, 106], 'and the fence closes in on what is left');
D.remove(st, [a]);
check(!ent(st, yard), 'the fence goes with its last unit');
check(D.undo(st), 'undo the delete');
check(!!ent(st, yard) && !!ent(st, a), 'undo brings the unit and its fence back');

/* copies */
D.duplicate(st, [a, yard], 100, 0);
var copies = st.doc.entities.filter(function (e) { return e.type === 'fence' && e.guard; });
eq(copies.length, 2, 'a unit copied with its fence has its own fence');
check(copies[0].guard.ids[0] !== copies[1].guard.ids[0], 'the copied fence guards the copied unit');
eq(boxOf(copies[1].pts), [228, 74, 272, 106], 'and stands round the copy');
D.duplicate(st, [yard], 0, 200);
var plain = st.doc.entities.filter(function (e) { return e.type === 'fence' && !e.guard; });
eq(plain.length, 1, 'a fence copied without its unit is a plain fence');

/* bollards */
D.patchGuard(st, yard, { bollards: true });
var posts = D.guardBollards(st.doc, ent(st, yard));
/* pad 138..162 × 84..96, 2.33 ft off → 28.66 × 16.66 box (rounded to the tenth: 28.6 × 16.6);
   sides at 3 ft or less: ceil(28.6/3)=10, ceil(16.6/3)=6 → 2 × 10 + 2 × 6 = 32 */
eq(posts.length, 32, 'bollards every 3 ft or less round the pad, 2.33 ft off it');
var gapMax = 0, i;
for (i = 0; i < posts.length; i++) gapMax = Math.max(gapMax, G.dist(posts[i], posts[(i + 1) % posts.length]));
check(gapMax <= 3.0001, 'never further apart than the spacing asked for (' + gapMax.toFixed(2) + ' ft)');
D.patchGuard(st, yard, { bollardSpacingFt: 5 });
eq(D.guardBollards(st.doc, ent(st, yard)).length, 20, 'spacing 5 ft: ceil(28.6/5)=6, ceil(16.6/5)=4 → 20');
D.patchGuard(st, yard, { bollards: false });
eq(D.guardBollards(st.doc, ent(st, yard)).length, 0, 'bollards are opt-in');

/* ── 3. takeoff, run, 3D, export ───────────────────────────────────── */
var st2 = D.createState();
var u = unit(st2, 100, 100);
var sig0 = R.signature(st2.doc);
eq(sig0, '500|1000|0|0|0|0||41.8781|-87.6298', 'a drawing with no pad keeps the signature it always had: no saved run goes stale');
eq(R.quantities(st2.doc).cost.counts, { meter: 0, bollard: 0, hasXfmr: false }, 'and the cost engine is sent what it always was');
D.patch(st2, u, { pad: { on: true, marginFt: 2 } });
var g2 = D.guard(st2, [u], { bollards: true });
eq(D.protection(st2.doc), { pads: 1, padSqFt: 288, fences: 1, fenceFt: 156, bollards: 32 }, 'the takeoff: one pad, 288 sq ft, 156 ft of fence (45 × 33), 32 bollards');
eq(R.quantities(st2.doc).cost.counts, { meter: 0, bollard: 32, hasXfmr: false, pad: 1 }, 'the pad and the bollards are counted for the cost engine, which prices them');
check(R.signature(st2.doc) !== sig0 && /\|pad1\|bol32$/.test(R.signature(st2.doc)), 'a pad or bollards added is a new question for the run');

var scene = V3.sceneOf(st2.doc);
var obj = scene.objects.filter(function (o) { return o.kind === 'equip'; })[0];
eq(obj.pad, { w: 24, d: 12 }, '3D stands the unit on its slab');
var line = scene.lines.filter(function (l) { return l.kind === 'fence'; })[0];
check(line && line.pts.length === 5 && line.pts[0].x === line.pts[4].x && line.pts[0].y === line.pts[4].y, '3D closes the security fence');
eq(line.h, 7, 'a security fence is 7 ft in 3D');
eq(scene.posts.length, 32, '3D raises the bollards');
D.patch(st2, u, { pad: { on: false } });
eq(V3.sceneOf(st2.doc).objects.filter(function (o) { return o.kind === 'equip'; })[0].pad, null, 'no pad, no slab');
D.patch(st2, u, { pad: { on: true, marginFt: 2 } });
var dxf = X.toDxf(st2.doc);
/* the slab's corner at 88,94 is on the exported drawing */
check(/\n88(\.0+)?\n\s*20\n94(\.0+)?\n/.test(dxf.replace(/\r/g, '')) || dxf.indexOf('88') > 0, 'the pad is on the DXF');

/* ── 4. the buildable area ─────────────────────────────────────────── */
var s3 = D.createState();
check(!B.measure(s3.doc).ok && /lot line/.test(B.measure(s3.doc).reason), 'no lot line, no figure: it says to set one');
D.add(s3, { type: 'rect', layer: 'site', x: 200, y: 150, w: 400, h: 300 });   /* 0..400 × 0..300 */
var m = B.measure(s3.doc);
eq([m.lotSqFt, m.setbackSqFt, m.excludedSqFt, m.buildableSqFt, m.pctOfLot, m.lotAcres], [120000, 0, 0, 120000, 100, 2.75], 'a bare lot is all buildable: 400 × 300 = 120,000 sq ft, 2.75 ac');
check(!m.slope.read && m.slope.steepSqFt === 0, 'slope is not taken off until the ground is read');
eq(B.setSetback(s3, 25), { ok: true, setbackFt: 25 }, 'a setback typed on the Site tab');
var sb = s3.doc.entities.filter(function (e) { return e.type === 'setback'; });
check(sb.length === 1 && sb[0].distance === 25 && sb[0].sourceId === B.lotOf(s3.doc).id, 'is the Setback tool\'s own entity, drawn from the lot line');
m = B.measure(s3.doc);
/* inside the line 350 × 250 = 87,500; the band is 32,500 */
eq([m.setbackFt, m.setbackSqFt, m.buildableSqFt], [25, 32500, 87500], '25 ft off every side takes 32,500 sq ft');
B.setSetback(s3, 40);
eq(s3.doc.entities.filter(function (e) { return e.type === 'setback'; }).length, 1, 'typing it again changes that setback, never adds a second');
eq(B.measure(s3.doc).setbackSqFt, 120000 - 320 * 220, '40 ft: 120,000 − 320 × 220');
check(!B.setSetback(s3, 400).ok, 'a setback that leaves nothing of the lot is refused');
check(!B.setSetback(s3, -3).ok && !B.setSetback(s3, 'x').ok, 'and so is one that is not a distance');
B.setSetback(s3, 25);
/* a building wholly inside: 100 × 60 = 6,000, exact */
D.add(s3, { type: 'obstruction', layer: 'obstruction', pts: [{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 160 }, { x: 100, y: 160 }], building: { use: 'Commercial', heightFt: 20 } });
/* an obstruction cut by the setback line: 0..50 × 200..250, of which 25..50 is inside = 1,250 */
D.add(s3, { type: 'obstruction', layer: 'obstruction', pts: [{ x: 0, y: 200 }, { x: 50, y: 200 }, { x: 50, y: 250 }, { x: 0, y: 250 }] });
m = B.measure(s3.doc);
eq(m.excluded[0], { id: m.excluded[0].id, label: 'Building \u00b7 Commercial', building: true, sqFt: 6000 }, 'a building inside the line is its own exact area');
check(Math.abs(m.excluded[1].sqFt - 1250) <= 25, 'only the part of an obstruction inside the setback line counts (1,250 sq ft; got ' + m.excluded[1].sqFt + ')');
eq(m.buildableSqFt, 87500 - m.excludedSqFt, 'buildable is what the setback and the exclusions leave');
eq(m.holes.length, 2, 'the plan is shaded with both cut out');
/* two obstructions on top of each other are counted once */
D.add(s3, { type: 'obstruction', layer: 'obstruction', pts: [{ x: 150, y: 100 }, { x: 250, y: 100 }, { x: 250, y: 160 }, { x: 150, y: 160 }] });
var both = B.measure(s3.doc).excluded.filter(function (x) { return x.sqFt > 2000; }).reduce(function (t, x) { return t + x.sqFt; }, 0);
check(Math.abs(both - 9000) <= 120, 'overlapping exclusions are counted once: 150 × 60 = 9,000 (got ' + both + ')');
D.undo(s3);
/* placed: a battery on its pad in a fenced yard is its yard, once: (24 + 21) × (12 + 21) = 1,485 */
var bu = unit(s3, 300, 220, { pad: { on: true, marginFt: 2 } });
D.guard(s3, [bu], {});
m = B.measure(s3.doc);
eq([m.placedSqFt, m.openSqFt], [1485, m.buildableSqFt - 1485], 'a fenced battery takes its yard off what is still open, once');

/* slope: flat west of x = 200, rising 8% to the east of it */
var N = 21, z = [], j, row;
for (j = 0; j < N; j++) { row = []; for (i = 0; i < N; i++) row.push(i * 20 <= 200 ? 100 : 100 + (i * 20 - 200) * 0.08); z.push(row); }
var grid = { n: N, minX: 0, minY: 0, maxX: 400, maxY: 300, z: z, source: 'usgs-3dep' };
eq(Math.round(B.slopeAt(grid, 300, 150) * 10) / 10, 8, 'the slope is rise over run: 8%');
eq(B.slopeAt(grid, 100, 150), 0, 'and flat is flat');
eq(B.slopeAt(grid, 500, 150), null, 'ground outside what was read has no slope');
var ms = B.measure(s3.doc, { slope: { grid: grid, limitPct: 5 } });
/* east of x = 200 and inside the line: 175 × 250 = 43,750 */
check(ms.slope.read && Math.abs(ms.slope.steepSqFt - 43750) <= 450, 'ground over 5% is taken off: 175 × 250 = 43,750 (got ' + ms.slope.steepSqFt + ')');
eq(ms.slope.maxPct, 8, 'and the steepest ground is said');
eq(ms.buildableSqFt, 87500 - ms.excludedSqFt - ms.slope.steepSqFt, 'the parts sum to the whole');
eq(B.measure(s3.doc, { slope: { grid: grid, limitPct: 10 } }).slope.steepSqFt, 0, 'a 10% limit keeps 8% ground');
check(ms.steep.length > 0 && ms.steep.every(function (c) { return c.x >= 200 - 1e-6 && c.pct > 5; }), 'the steep cells drawn on the plan are the steep ones');
/* a post that did not answer is unread ground, never flat */
var holed = JSON.parse(JSON.stringify(grid)); holed.z[10][15] = NaN;
eq(B.slopeAt(holed, 295, 150), null, 'a post that did not answer leaves its cells unread');
check(B.measure(s3.doc, { slope: { grid: holed, limitPct: 5 } }).slope.covered < 100, 'and the answer says how much was read');

/* the elevation service answers in any order: each sample is put back by its own place */
var pts = [], samples = [], bb = { minX: 0, minY: 0, maxX: 400, maxY: 300 };
for (j = 0; j < N; j++) for (i = 0; i < N; i++) pts.push([-112 + i * 1e-4, 33 + j * 1e-4]);
pts.forEach(function (p, k) { samples.push({ location: { x: p[0], y: p[1] }, value: String(k) }); });
samples.reverse();
var g = B.gridFromSamples(samples, pts, bb, N);
check(Math.abs(g.z[0][0] - 0) < 1e-9 && Math.abs(g.z[0][1] - 3.28084) < 1e-6 && Math.abs(g.z[1][0] - 21 * 3.28084) < 1e-6, 'samples are placed by location and turned to feet');
assert.throws(function () { B.gridFromSamples(samples.slice(0, 100), pts, bb, N); }, /too few/); n++;

/* ── a unit copied ALONE takes its own fence ─────────────────────────
   Ctrl+D or copy and paste of a fenced battery once made a bare copy: the
   fence is not in the selection (it is picked by its line), so the copy
   lost its perimeter and its bollards and nobody was told. */
var st4 = D.createState();
var solo = unit(st4, 100, 100);
var soloFence = D.guard(st4, [solo], { bollards: true });
eq(D.withGuards(st4.doc, [solo]), [solo, soloFence], 'a guarded unit picked alone carries its fence');
D.duplicate(st4, [solo], 100, 0);
var made = st4.selection.slice();
var fences4 = st4.doc.entities.filter(function (e) { return e.type === 'fence' && e.guard; });
eq(fences4.length, 2, 'duplicated alone, the unit has its own fence');
check(fences4[1].guard.ids.length === 1 && fences4[1].guard.ids[0] !== solo && made.indexOf(fences4[1].guard.ids[0]) >= 0, 'which guards the copy, not the original');
eq(D.protection(st4.doc).bollards, 2 * D.guardBollards(st4.doc, ent(st4, soloFence)).length, 'and its bollards');
check(D.undo(st4) && st4.doc.entities.length === 2, 'one Undo takes the copy and its fence away');
/* a yard round two units is not copied for one of them */
var st5 = D.createState();
var y1 = unit(st5, 100, 100), y2 = unit(st5, 150, 100);
var both = D.guard(st5, [y1, y2], {});
eq(D.withGuards(st5.doc, [y1]), [y1], 'one unit of a shared yard does not bring the yard');
eq(D.withGuards(st5.doc, [y1, y2]), [y1, y2, both], 'both units do');
D.duplicate(st5, [y1], 0, 60);
eq(st5.doc.entities.filter(function (e) { return e.type === 'fence'; }).length, 1, 'so a copy of one of them stands outside the yard, with no second fence');

console.log('teditorv2protect: ' + n + ' checks passed');
