/* scripts/tests/tsizecheck.js — no study, drawing, underwriting or deck on a size ComEd was not read for.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   The rule (scripts/_lib/size-check.js), the script on a stand-in ComEd and county, and the same distance on
   the Site Finder card (omega-lot-gap.js). Stand-in lines; the network is never reached. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
var ROOT = path.join(__dirname, '..', '..'), C = require('../_lib/size-check'), R = require('../site-size-check'), G = require('../../omega-lot-gap');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; } function eq(a, b, m) { assert.deepStrictEqual(a, b, m); n++; }
var LON = -87.67, LAT = 41.86, KX = 111320 * Math.cos(LAT * Math.PI / 180) * 3.28084, KY = 111132 * 3.28084;
/* a rectangle in feet from the lot's south-west corner */
function box(x0, y0, x1, y1) { return [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(function (p) { return [LON + p[0] / KX, LAT + p[1] / KY]; })]; }
function line(id, alias, load, gen, rings, q) { return { attributes: { FDR: id, FDR_N: alias, EV_HC_kW: load, PV_HC_kW: gen, FDR_Q: q || 0, SS: 'SUB1' }, geometry: { rings: rings } }; }
var LOT = box(0, 0, 600, 200), ON = line('ZZ1', 'FF1', 280, 0, box(500, -100, 900, 100)), NEAR = line('ZZ2', 'FF2', 1500, 0, box(-600, -400, -187, 400));
function read(f) { return { ok: true, lot: LOT, features: f }; }
function codes(r) { return r.stops.map(function (s) { return s.code; }); }
var DEC = { line: 'ff2', by: 'A Person', date: '2099-01-01', note: 'bring it to the site' };

(async function () {
  /* 1 the distance: ground shared is 0, else the gap plus ComEd's own 150 ft */
  eq(G.wireFt(LOT, ON.geometry.rings), 0, 'the line on the lot');
  eq(G.wireFt(LOT, NEAR.geometry.rings), 340, '187 ft from the lot to its ground, and 150 ft on to the wire');
  eq(G.wireFt(LOT, box(200, -500, 300, 500)), 0, 'a line that crosses the lot with no corner in it');
  eq(G.wireFt(LOT, box(-1000, -1000, 2000, 1000)), 0, 'a line whose ground holds the whole lot');

  /* 2 the mistake this was written for: the right size for the lot's line, and nobody told of the bigger one */
  var r = C.judge({ id: 'S1', kw: 280, kwh: 1120 }, read([ON, NEAR]));
  eq([r.status, r.options.length], ['clear', 1], 'the lot\'s own line sizes the site, and the bigger one near is an option');
  eq(C.optionWords(r), ['BIGGER OPTION: ZZ2 (FF2) takes 1,500 kW, about 340 ft from the lot. Using it needs ComEd to approve it and extend it.'], 'said in words, with the distance');
  ok(C.markdown([r], 'now').indexOf('BIGGER OPTION') < C.markdown([r], 'now').indexOf('allows no export'), 'and first');
  eq(C.judge({ kw: 280 }, read([ON, line('ZZ3', '', 330, 0, NEAR.geometry.rings)])).options, [], 'less than one cabinet more is not worth a decision');
  eq(codes(C.judge({ id: 'S1', kw: 1500, kwh: 6000 }, read([ON, NEAR]))), ['over'], 'a near line\'s size does not stand until somebody decides');
  /* the largest line on the lot sizes it, whatever another exports, cut only by what fits (Thomas, 2026-12-30) */
  var EXP = line('ZZ4', 'FF4', 200, 90, box(100, -50, 300, 50));
  r = C.judge({ kw: 280, kwh: 1120 }, read([ON, EXP]));
  eq([r.status, r.sizedOn.line], ['clear', 'ZZ1'], 'the line that takes the most');
  eq(codes(C.judge({ kw: 200, kwh: 800 }, read([ON, EXP]))), ['under'], 'the exporting line no longer makes a site smaller');
  ok(r.fitOpen === 5 && r.notes.some(function (w) { return /^NOT CHECKED: whether 5 cabinets fit/.test(w); }), 'an unmeasured lot is said to be');
  var F3 = { cabinets: 3, note: 'measured on the outline' };
  eq(codes(C.judge({ kw: 187.5, kwh: 750, fit: F3 }, read([ON]))), [], 'three fit, so three is the size');
  eq(codes(C.judge({ kw: 280, fit: F3 }, read([ON]))), ['no-room'], 'more than fits is refused');
  eq(codes(C.judge({ kw: 100, fit: F3 }, read([ON]))), ['under'], 'and less than fits');
  eq(codes(C.judge({ kw: 187.5, fit: { cabinets: 3 } }, read([ON]))), ['fit-incomplete'], 'a count with no measurement behind it');

  /* 2b front of the meter: the best line both ways, not the one that takes the most (Thomas, 2026-12-30) */
  var BOTH = line('ZZ5', 'FF5', 260, 400, box(100, -50, 300, 50)), QD = line('ZZ6', 'FF6', 270, 300, box(100, -50, 300, 50), 200);
  r = C.judge({ kw: 260, kwh: 1040, meter: 'Front-of-the-Meter (FTM)' }, read([ON, BOTH, QD]));
  eq([r.status, r.sizedOn.line, r.limit, r.options], ['clear', 'ZZ5', 260, []], 'the lower of in and out picks the line, less what is queued');
  eq(codes(C.judge({ kw: 280, meter: 'FTM' }, read([ON, BOTH]))), ['over'], 'the biggest line in is no size when it lets nothing out');
  eq(codes(C.judge({ kw: 280, kwh: 1120, meter: 'FOM' }, read([ON]))), ['no-export', 'over'], 'no export on the lot, no front-of-meter size');
  eq(codes(C.judge({ meter: 'FTM' }, read([ON]))), ['no-export'], 'and none is asked for');
  eq(codes(C.judge({ kw: 90, kwh: 360, meter: 'FTM' }, read([line('ZZ7', '', 500, 290, ON.geometry.rings, 200)]))), [], 'the queue comes off the export');
  eq(C.optionWords(C.judge({ kw: 260, meter: 'FTM' }, read([BOTH, line('ZZ8', '', 900, 800, NEAR.geometry.rings)]))), ['BIGGER OPTION: ZZ8 carries 800 kW both ways, about 340 ft from the lot. Using it needs ComEd to approve it and extend it.'], 'a bigger line near the lot is still said');
  r = C.shared([C.judge({ id: 'A', kw: 200, meter: 'FTM' }, read([BOTH])), C.judge({ id: 'B', kw: 200, meter: 'FTM' }, read([BOTH]))]);
  ok(codes(r[0]).indexOf('shared-over') >= 0, 'two sites on one line share what it carries both ways');

  r = C.judge({ kw: 280, kwh: 1120, meter: 'FTM', decision: { line: 'ZZ1', basis: 'net-load', by: 'A Person', date: '2099-01-01', note: 'size it on net load' } }, read([ON]));
  eq([r.status, r.basis], ['clear', 'net-load'], 'a person may size it on net load');
  ok(/^NET LOAD CAPACITY/.test(r.notes[0]) && /NEEDS COMED EXPORT APPROVAL/.test(r.notes[0]) && /NET LOAD CAPACITY, needs/.test(C.markdown([r], 'now')), 'and it is never read as a size ComEd lets out');

  /* 3 a person's decision clears it, whole, and the documents\' warnings come with it */
  r = C.judge({ id: 'S1', kw: 1500, kwh: 6000, decision: DEC }, read([ON, NEAR]));
  eq([r.status, r.sizedOn.line], ['clear', 'ZZ2'], 'decided, by the alias in any case');
  ok(r.notes.some(function (x) { return /not on the lot/.test(x) && /approve it and extend it/.test(x); }) && r.notes.some(function (x) { return /allows no export/.test(x); }), 'off the lot, and no export, are both said');
  eq(codes(C.judge({ kw: 1500, decision: { line: 'FF2' } }, read([ON, NEAR]))), ['decision-incomplete'], 'who, when and why');
  eq(codes(C.judge({ kw: 1500, decision: { line: 'FF9', by: 'a', date: 'b', note: 'c' } }, read([ON, NEAR]))), ['decided-line-missing'], 'a line ComEd does not publish there');
  eq(codes(C.judge({ kw: 1600, decision: DEC }, read([ON, NEAR]))), ['over'], 'a decision is no licence past the line');

  eq(codes(C.judge({ kw: 280, kwh: 1120, decision: DEC }, read([ON, NEAR]))), ['under'], 'the old small size is not excused by a decision to use the bigger line');
  eq(codes(C.judge({ kw: 280, kwh: 1120, decision: Object.assign({ kw: 280 }, DEC) }, read([ON, NEAR]))), [], 'a smaller size stands only when the decision names it');

  /* 4 sizes, energy, blanks */
  eq(codes(C.judge({ kw: 200 }, read([ON]))), ['under'], 'under the lot\'s line needs a reason');
  eq(codes(C.judge({ kw: 280, kwh: 900 }, read([ON]))), ['energy'], 'kWh is kW × 4 h');
  eq(codes(C.judge({}, read([ON]))), ['no-size'], 'a blank size is never a pass');
  eq(codes(C.judge({ kw: 280 }, read([]))), ['no-line'], 'no line on the lot');
  eq(codes(C.judge({ kw: 280 }, { ok: false, error: 'x' })), ['not-read'], 'not read is never a pass');
  eq(C.judge({ kw: 280 }, { ok: true, lot: LOT, features: [ON], truncated: true }).status, 'stop', 'part of an answer is never a pass');

  /* 5 one line, several sites */
  function four(k) { return C.shared([1, 2, 3, 4].map(function (i) { return C.judge({ id: 'Q' + i, kw: k }, read([ON])); })); }
  eq(four(70).map(function (x) { return x.status; }), ['clear', 'clear', 'clear', 'clear'], 'split between four and used in full');
  ok(four(100).every(function (x) { return codes(x).indexOf('shared-over') >= 0; }), 'four that together state more than it takes');
  ok(four(50).every(function (x) { return codes(x).join() === 'under'; }), 'and four that leave some unused still need a reason');

  /* 6 the documents state the size that was checked */
  var row = { kw: 1500, kwh: 6000 };
  eq(C.judgeText(row, 'a', 'a 1,500 kW / 6,000 kWh battery'), '', 'in kW');
  eq(C.judgeText(row, 'a', 'a 1.5 MW / 6.0 MWh battery'), '', 'in MW');
  ok(/does not state 1,500 kW or 6,000 kWh/.test(C.judgeText(row, 'a', 'a 280 kW / 1,120 kWh battery')), 'the old size is caught');
  ok(/6,000 kWh/.test(C.judgeText(row, 'a', '1,500 kW and 1,120 kWh')), 'half changed is caught');
  ok(C.judgeText(row, 'a', '') !== '', 'an unread document is never a pass');

  ok(/states 1,120 kWh more often than 6,000 kWh/.test(C.judgeText(row, 'a', '280 kW / 1,120 kWh. 1,120 kWh. The most it could be is 1,500 kW / 6,000 kWh')), 'a study built on the old size that names the right one once');
  eq(C.judgeText(row, 'a', '1,500 kW / 6,000 kWh in cabinets of 250 kWh, 250 kWh. Was 1,120 kWh.'), '', 'a cabinet\'s size and one mention of the old one are fine');

  /* 6b Site Finder's export beside it */
  var SF = [['address', 'pin', 'circuit', 'feeder_alias', 'load_capacity_kw'], ['5 E 1ST ST', '', 'ZZ1', 'FF1', '280'], ['9 W 2nd St', '', 'ZZ2', 'FF2', '1500'], ['77 Other Rd', '11-11-111-003-0000', 'ZZ9', 'FF9', '700'], ['1 Nowhere Ln', '', 'ZZ8', '', '90']];
  var ss = [{ id: 'A', address: '5 & 7 E 1st St, X, IL 1', kw: 280 }, { id: 'B', address: '9 W 2nd St, X', kw: 280 }, { id: 'C', address: '1 Main St', pins: ['11-11-111-003-0000'], kw: 280 }], rr = ss.map(function (x) { return C.judge(x, read([ON, NEAR])); });
  eq(C.siteFinder(rr, ss, SF), ['1 Nowhere Ln (90 kW on ZZ8)'], 'a starred site the list does not hold is named');
  eq([rr[0].differs, rr[1].differs.length, rr[2].differs.length], [undefined, 1, 1], 'the same figure is quiet; a different one is said, matched by street or by parcel');
  ok(/1,500 kW on ZZ2.*ZZ2 \(FF2\) about 340 ft away at 1,500 kW/.test(rr[1].differs[0]) && /publishes no such line/.test(rr[2].differs[0]), rr[1].differs[0]);
  ok(C.markdown([rr[1]], 'now').indexOf('SITE FINDER DIFFERS') < C.markdown([rr[1]], 'now').indexOf('BIGGER OPTION'), 'and first');
  assert.throws(function () { C.siteFinder([], [], [['a']]); }, /not a Site Finder export/); n++;

  /* 7 the script end to end */
  var eng = { pins: async function (p) { return { rings: LOT, found: p.filter(function (x) { return x !== '11-11-111-999-0000'; }) }; }, comed: async function () { return { features: [ON, NEAR] }; }, point: async function () { throw new Error('the address did not resolve to the property itself'); } };
  var out = fs.mkdtempSync(path.join(os.tmpdir(), 'size-')), Z = require('../../vendor/screening-jszip.min.js'), z = new Z();
  try {
    z.file('word/document.xml', '<w:p><w:r><w:t>1,5</w:t></w:r><w:r><w:t>00 kW / 6,000 kWh</w:t></w:r></w:p>');
    fs.writeFileSync(path.join(out, 'good.docx'), await z.generateAsync({ type: 'nodebuffer' }));
    z.file('word/document.xml', '<w:p><w:r><w:t>280 kW / 1,120 kWh</w:t></w:r></w:p>');
    fs.writeFileSync(path.join(out, 'old.docx'), await z.generateAsync({ type: 'nodebuffer' }));
    var P = ['11-11-111-001-0000'], res = await R.run([
      { id: 'A', pins: P, fit: { cabinets: 24, note: 'measured' }, kw: 1500, kwh: 6000, decision: DEC, files: [path.join(out, 'good.docx')] },
      { id: 'B', pins: P, fit: { cabinets: 24, note: 'measured' }, kw: 1500, kwh: 6000, decision: DEC, files: [path.join(out, 'old.docx'), path.join(out, 'none.docx')] }], { out: out }, eng);
    ok(res.sites[0].files[0].ok, 'a figure split across runs of text is still read');
    ok(res.sites[1].stops.filter(function (s) { return s.code === 'document'; }).length === 2, 'the old size and a missing file are both stopped');
    ok(/STOP · B/.test(fs.readFileSync(path.join(out, 'size-check.md'), 'utf8')) && JSON.parse(fs.readFileSync(path.join(out, 'size-check.json'), 'utf8')).stopped === 2, 'both files are written (the two share one line and state twice what it takes)');
    res = await R.run([{ id: 'C', pins: P.concat('11-11-111-999-0000'), kw: 280 }, { id: 'D', address: '1 Test Rd', kw: 280 }, { id: 'E', pins: P, kw: 280, utility: 'Ameren Illinois' }, { id: 'F', pins: ["1' OR 1=1"], kw: 280 }], {}, eng);
    eq(res.sites.map(function (s) { return codes(s).join(); }), ['not-read', 'not-read', 'no-reading', 'not-read'], 'half a lot, a pin that is no property, another utility with no reading, a parcel number that is none');
  } finally { fs.rmSync(out, { recursive: true, force: true }); }

  /* 7b every other utility is sized on a recorded reading by the same rule, and a gap is never a silent blank (Thomas, 2027-01-01) */
  var RD = function (o) { return C.fromReading(Object.assign({ utility: 'Other Power', line: 'L9', load: 1000, generation: 400, queue: 0, ft: 0, source: 'its public map', date: '2099-01-01' }, o)); }, F16 = { cabinets: 16, note: 'measured' };
  r = C.judge({ id: 'O1', kw: 1000, kwh: 4000, fit: F16 }, RD({}));
  eq([r.status, r.proposed, r.utility], ['clear', true, 'Other Power'], 'sized on the utility\'s own figure, and proposed');
  ok(/^PROPOSED: sized on Other Power's published figure for L9/.test(r.notes[0]) && !/ComEd/.test(JSON.stringify([r.notes, r.stops])), 'said so first, and ComEd is not named on another utility\'s site');
  eq(codes(C.judge({ kw: 1100, fit: { cabinets: 20, note: 'm' } }, RD({}))), ['over'], 'never more than it publishes');
  eq(C.judge({ kw: 500, kwh: 2000, fit: F16 }, RD({ load: '500-900' })).status, 'clear', 'a range is sized on its low end');
  eq(codes(C.judge({ kw: 900, fit: F16 }, RD({ load: '500-900' }))), ['over'], 'and not on its high end');
  eq(codes(C.judge({}, RD({ load: '0-900' }))), ['no-capacity'], 'a low end under one cabinet is no size');
  ok(/never a No-Go/.test(C.judge({}, RD({ load: 0 })).stops[0].words), 'and never a No-Go');
  eq(codes(C.judge({}, RD({ load: '' }))), ['no-load'], 'power out alone is no size');
  eq(codes(C.judge({}, RD({ source: '' }))), ['reading-incomplete'], 'a figure with no source is no reading');
  ok(C.judge({ kw: 1000, fit: F16 }, RD({ ft: 900 })).notes.some(function (w) { return /about 900 ft from the lot. Other Power must confirm it serves/.test(w); }), 'a line off the lot is said to be');
  eq(codes(C.judge({ kw: 1000, fit: F16 }, RD({ ft: 2500 }))), ['no-line'], 'and one too far is not used');
  var two = function (a, b) { return C.shared([C.judge({ id: 'P', kw: a }, RD({})), C.judge({ id: 'Q', kw: b }, RD({}))]).map(codes); };
  eq(two(500, 437.5), [['under'], ['under']], 'a shared line with a whole cabinet left over is not used in full');
  eq(two(500, 500), [[], []], 'split in full'); eq(two(500, 450), [[], []], 'split in whole cabinets, with less than one left');
  eq(two(600, 500).map(function (x) { return x.indexOf('shared-over') >= 0; }), [true, true], 'never more than the line');
  var TR = [['Site ID', 'Street Address', 'City', 'State', 'Zip', 'Parcel', 'Qualification Status', 'Utility', 'Meter Configuration', 'Planned Battery Power', 'Duration', 'Planned Battery Energy'],
    ['T1', '1 A St', 'X', 'OH', '1', '', 'Under Review', 'Other Power', 'BTM', '', '', ''], ['T2', '2 A St', 'X', 'OH', '1', '', 'Under Review', 'Other Power', 'BTM', '1', '4', '4'], ['T3', '3 A St', 'X', 'OH', '1', '', 'No-Go', 'Other Power', 'BTM', '', '', '']];
  var ft = C.fromTracker(TR, null, { T2: { line: 'L9', load: 1000, source: 's', date: 'd' } });
  eq([ft.sites.map(function (x) { return x.id; }), ft.skipped.map(function (x) { return !!x.gap; })], [['T2'], [true, false]], 'a row with a reading is checked; one without is a gap; a closed one is neither');
  var g2 = C.gaps([C.judge({ id: 'T4', address: '4 A St' }, RD({ load: '' })), C.judge({ id: 'T2', kw: 1000 }, RD({}))], ft.skipped);
  eq(g2.map(function (x) { return x.id; }), ['T1', 'T4'], 'both are sent to the Utilities desk, a sized site is not');
  ok(/^# URGENT/.test(C.gapsMarkdown(g2, 'now')) && C.gapsMarkdown([], 'now') === '', 'in an urgent request, and nothing when nothing is missing');

  /* 8 the Site Finder card says the same thing about the same line */
  var rows = [{ feeder: 'ZZ2', a: { EV_HC_kW: 1500 }, rings: NEAR.geometry.rings }, { feeder: 'ZZ1', a: { EV_HC_kW: 280 }, rings: ON.geometry.rings }], w = G.reach(rows, LOT, LAT, LON);
  eq([w.ft, w.basis, w.at.line, w.at.kw], [340, 'lot', 'ZZ1', 280], 'the headline line is off the lot, and what is on it');
  ok(/^ZZ2 does not reach this lot\. It runs about 340 ft away/.test(G.words(w).why) && /ZZ1, which takes 280 kW/.test(G.words(w).why) && /approve it and extend/.test(G.words(w).why), G.words(w).why);
  ok(G.reach(rows, null, LAT, LON).basis === 'pin' && /this pin/.test(G.words(G.reach(rows, null, LAT, LON)).why), 'with no outline the pin is named, not the lot');
  eq(G.words(G.reach([rows[1]], LOT, LAT, LON)), null, 'a line on the lot carries no warning');
  eq(G.reach([{ feeder: 'X', a: {} }], LOT, LAT, LON), null, 'no shape, nothing claimed');
  var page = fs.readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
  ok(page.indexOf('src="omega-lot-gap.js"') > 0 && page.indexOf('src="omega-lot-gap.js"') < page.indexOf('src="omega-comed-layers.js"'), 'the page loads the measure');
  ok(/res\.addressResolved && !reached/.test(page), 'a lookup is never "ok" on a line that does not reach');
  ok(/row\.rings = j\.features\[n2\]\.geometry\.rings/.test(fs.readFileSync(path.join(ROOT, 'omega-comed-layers.js'), 'utf8')), 'the probe keeps each circuit\'s ground');

  /* the intake tracker, read as the team types it */
  var P = C.pinsIn;
  eq(P('1.7 ac; PINs 11-11-111-001-0000 through -004-0000; 5 SF').map(function (p) { return p.slice(10, 13); }), ['001', '002', '003', '004'], 'a run of parcels is every lot in it');
  eq(P('PINs 11-11-111-013-0000, -014-0000, -040-0000; x').length, 3, 'short forms carry the first number');
  eq(P('PIN 11-11-111-073-0000 (Key PIN 11-11-111-070-0000, part of 4)'), ['11-11-111-073-0000'], 'a neighbour\'s key number is not the lot');
  eq(P('Key PIN 11-11-111-070-0000 (lead)'), ['11-11-111-070-0000'], 'unless it is the lot');
  eq(P('Exclude Ave K (PINs 11-11-111-012-0000, -013-0000; 12 ac) and others. South side 11-11-222-006-0000 at 4021'), ['11-11-222-006-0000'], 'a number the cell says to exclude is left out');
  var T = [['title'], [], ['Site ID', 'Street Address', 'City', 'State', 'ZIP', 'Parcel / Map Link', 'Qualification Status', 'Utility', 'Planned Battery Power (MW)', 'Duration (Hours)', 'Planned Battery Energy (MWh)'],
    ['T-1', '1 A St', 'X', 'IL', '1', 'PIN 11-11-111-001-0000', 'Under Review', 'ComEd', '0.1975', '4.0', '0.79'], ['T-2', '2 A St', 'X', 'IN', '1', '', 'Under Review', 'AEP', '', '', ''], ['T-3', '3 A St', 'X', 'IL', '1', '', 'No-Go', 'ComEd', '1', '4', '4'], ['T-4', '', '', '', '', '', '', '', '', '', '']];
  var tr = C.fromTracker(T, { 'T-1': { line: 'ZZ1' } });
  eq([tr.sites.length, tr.sites[0].kw, tr.sites[0].kwh, tr.sites[0].decision.line, tr.skipped.map(function (s) { return s.id; })], [1, 197.5, 790, 'ZZ1', ['T-2', 'T-3']], 'sizes in kW, the decision carried, the rest named');
  T[3][8] = '0.94'; T[3][10] = '3.75'; eq(C.fromTracker(T).sites[0].kw, 937.5, 'a rounded power is read off its energy');
  T[3][8] = '0.94'; T[3][10] = '3.00'; eq(C.fromTracker(T).sites[0].kw, 940, 'a wrong energy is left to be caught');
  T[3][5] = '5 ac'; eq(C.fromTracker(T, { 'T-1': { pins: ['11-11-111-009-0000'] } }).sites[0].pins, ['11-11-111-009-0000'], 'a row with no parcel number takes the one on record');
  var live = Object.assign({}, R.live), near = { ok: true, ring: [[0, 0], [0, 1], [1, 1]], apn: 'N-1', acres: 58, nearest: true };
  R.live.eng = { geocode: async function () { return { precision: 'exact', lat: 1, lng: 1 }; }, parcel: async function () { return { status: 200, body: near }; } };
  await assert.rejects(R.live.point({ address: 'x' }), /may be a neighbour's/); n++;
  near.nearest = false; eq((await R.live.point({ address: 'x' })).found, ['N-1'], 'a lot the address is on is taken'); R.live.eng = live.eng;
  eq(C.fromTracker(T, { 'T-1': { fit: F3 } }).sites[0].decision, null, 'a count alone is no decision on a line');
  assert.throws(function () { C.fromTracker([['a']]); }, /not the intake tracker/); n++;
  console.log('tsizecheck: ' + n + ' assertions passed');
}()).catch(function (e) { console.error(e); process.exit(1); });
