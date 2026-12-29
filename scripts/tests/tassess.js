/* scripts/tests/tassess.js — the site assessment (2026-11-09, Tommy: "when i
   upload a portfolio it then would run all these numbers … i should be able
   to select run … the goal is to get sites shovel ready").
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Three layers, all offline:
     E  the two engines against the figures of the models they carry: the
        grid battery's reference case to the cent, the fast-charging host
        case to the cent — a change in either engine's arithmetic fails here.
        E05 and E06 (2026-11-09, the audit Tommy asked for: "make sure the
        IRR calculators are acurate … make sure those engines are perfect")
        pin every SWITCH the reference case leaves off: each figure there is
        the source model's own formulas evaluated independently of this
        code, cell by cell, and the engine agreed to half a cent on all of it
     A  the assessment library: the power rules (measured, entered, ceiling,
        none: never a zero peak), the compute shelf, the readiness score,
        the verifications, the approval
     C  by chip (2026-11-11): the maker's pod as ONE record, sized and priced
        by the chip racked in it where a workspace asks, off for every other
   D  the door on the shared Firestore double: Run, the screening job a
        phase at a time (Grid Atlas, then the parcel), a readiness mark, the
        approval for pre-development, the list row without its tables
   node scripts/tests/tassess.js */
'use strict';
var assert = require('assert');
var FD = require('../_lib/firestore-double');
var B = require('../../api/_lib/portfolio/assess-bess'), T = require('../../api/_lib/portfolio/assess-supercharger');
var A = require('../../api/_lib/portfolio/assess'), DOOR = require('../../api/_lib/portfolio/assess-door'), DG = require('../../api/_lib/portfolio/diligence');
var ORG = 'acme-sites.com', O = 'omega_orgs/' + ORG, NOW = '2026-11-09T15:00:00.000Z', PAT = { uid: 'u-pat', email: 'pat@acme-sites.com', orgId: ORG, staff: false };
var passed = 0, failed = 0, queue = [];
function test(name, fn) { queue.push([name, fn]); }
function httpError(s, m) { var e = new Error(m); e.status = s; return e; }
async function rejects(p, status, re) { try { await p; } catch (e) { assert.equal(e.status, status, e.message); if (re) assert.ok(re.test(e.message), e.message); return e; } assert.fail('expected ' + status); }
function near(a, b, tol, what) { assert.ok(Math.abs(a - b) <= (tol == null ? 0.011 : tol), (what || '') + ' got ' + a + ', want ' + b); }

/* ── E: the engines ─────────────────────────────────────────────────────── */
test('E01 the grid battery’s reference case, to the cent: capital, credit, rebate, year one, ten years, NPV, the taxes and the swept loan', function () {
  var c = B.bessCase({ powerKw: 855.25, state: 'IL', utility: 'ComEd' });
  assert.ok(c.ok); assert.equal(c.market.fit, 'zone');
  near(c.sizing.kwh, 3421); near(c.capex.hardware, 598675); near(c.capex.softCosts, 47894); near(c.capex.construction, 400000); near(c.capex.total, 1071569);
  near(c.capex.itcGross, 321470.7); near(c.capex.itcProceeds, 295753.04); near(c.capex.rebate, 855250); near(c.capex.net, -79434.04);
  near(c.revenue.grossPerKwYear, 293); near(c.revenue.netPerKwYear, 190.45);
  near(c.year1.netRevenue, 162882.36); near(c.year1.netCashFlow, 129287.25); near(c.year1.incomeTax, 48988.25); near(c.year1.equityCashFlow, 37436.24); near(c.year1.propertyTax, 11790.9); near(c.year1.chargingLoss, 4472.86);
  var y10 = c.projections[9];
  near(y10.energyMwh, 2.85); near(y10.grossRevenue, 235942.97); near(y10.netCashFlow, 127870.36); near(y10.incomeTax, 52508.04); near(y10.equityCashFlow, 75362.31); near(y10.propertyTax, 4716.36);
  near(c.returns.cumulative, 1364079.08); near(c.returns.npv, 942113.8); near(c.returns.equityNpv, 579090.43); near(c.returns.cumulativeEquity, 834121.65);
  near(c.returns.incomeTaxTotal, 487094.67); near(c.returns.propertyTaxTotal, 82536.33);
  near(c.debt.loan, 1071569); near(c.debt.repaidFromIncentives, 1071569); near(c.debt.bridgeInterest, 42862.76); assert.equal(c.debt.termBalance, 0); assert.equal(c.debt.minDscr, null);
  /* the credit and the rebate cover the cost: no IRR is invented */
  assert.equal(c.returns.noNetInvestment, true); assert.equal(c.returns.irrPct, null); assert.equal(c.returns.paybackYears, 0);
  assert.ok(c.notes.some(function (n) { return /no net investment/.test(n); }));
});
test('E02 the battery elsewhere: no rebate outside Illinois, an IRR on the net capital, and the market said for what it is', function () {
  var ok = B.bessCase({ powerKw: 400, state: 'OK' });
  assert.equal(ok.capex.rebate, 0); assert.equal(ok.capex.rebateApplies, false); assert.ok(ok.capex.net > 0);
  assert.equal(ok.market.fit, 'reference'); assert.ok(/not in that market/.test(ok.market.words));
  assert.ok(ok.returns.irrPct > 5 && ok.returns.irrPct < 20, ok.returns.irrPct); assert.equal(ok.returns.noNetInvestment, false);
  near(ok.returns.paybackYears, ok.capex.net / ok.year1.netCashFlow, 0.01);
  var oh = B.bessCase({ powerKw: 400, state: 'OH' }); assert.equal(oh.market.fit, 'market');
  /* over the rebate's ceiling in Illinois: none counted */
  assert.equal(B.bessCase({ powerKw: 6000, state: 'IL' }).capex.rebate, 0);
  assert.equal(B.bessCase({ powerKw: 0, state: 'IL' }).ok, false); assert.equal(B.bessCase({}).ok, false);
  /* a workspace's own figure replaces the set's; an unknown key is set aside and named */
  var own = B.bessCase({ powerKw: 400, state: 'OK', assumptions: { bessPricePerKwh: 150, revenue: { regulation: 100 }, madeUp: 1 } });
  assert.ok(own.capex.hardware < ok.capex.hardware && own.revenue.grossPerKwYear === 213); assert.ok(own.notes.some(function (n) { return /madeUp/.test(n); }));
});
test('E03 the fast-charging host case, to the cent: capital, year one, the after-tax and pre-tax returns, NPV and payback', function () {
  var c = T.superchargerCase({ state: 'CA', posts: 4, startYear: 2027, pricePerKwh: 0.68, kwhPerPostDay: 300, assumptions: { annualRentUsd: 9600 } });
  assert.ok(c.ok); near(c.capex.total, 360000); near(c.capex.equipment, 200000); near(c.capex.installation, 160000);
  assert.equal(c.year1.kwh, 438000); near(c.year1.revenue, 291883.2); near(c.year1.earningsBeforeTax, 126793.2); near(c.year1.cashFlow, 101434.56);
  near(c.projections[1].revenue, 312315.02); near(c.projections[1].rent, 9888); near(c.projections[14].revenue, 752630.8, 0.02);
  near(c.returns.preTaxIrrPct, 40.74); near(c.returns.irrPct, 33.27); near(c.returns.npv, 717796.15); near(c.returns.paybackYears, 3.3); near(c.returns.averageRevenue, 488982.62); near(c.returns.cumulative, 1987607.95);
});
test('E05 the battery’s switches, each against the model’s own formulas evaluated independently: no rebate, the rebate as a price reduction, augmentation with a part loan that is not swept, usable losses with part bonus, a 2-hour battery with a loss limit', function () {
  var ok = B.bessCase({ powerKw: 1200, state: 'OK' });                      /* the register's own Oklahoma case */
  near(ok.returns.irrPct, 10.59); near(ok.returns.npv, 129512.66); near(ok.returns.equityNpv, 114246.39); near(ok.projections[0].equityCashFlow, 3827.42); near(ok.returns.cumulativeEquity, 175118.3); near(ok.debt.minDscr, 1.11); assert.equal(ok.returns.equityIrrPct, null);
  var pr = B.bessCase({ powerKw: 855.25, state: 'IL', utility: 'ComEd', assumptions: { rebateAsPriceReduction: true } });
  near(pr.returns.irrPct, 82.18); near(pr.returns.npv, 706064.8); near(pr.returns.equityNpv, 421404.33); near(pr.projections[0].equityCashFlow, 66550.47); near(pr.returns.cumulativeEquity, 609188.25); near(pr.debt.minDscr, 5.48);
  var au = B.bessCase({ powerKw: 2000, state: 'TX', assumptions: { augment: true, debt: { pctOfCapex: 0.6, sweepIncentives: false, rate: 0.09, termYears: 7 } } });
  near(au.returns.irrPct, 9.81); near(au.returns.equityIrrPct, 10.01); near(au.returns.npv, 148748.75); near(au.returns.equityNpv, 57605.71); near(au.projections[0].equityCashFlow, 7759.89); near(au.returns.cumulativeEquity, 435556.62); near(au.debt.minDscr, 0.95);
  assert.ok(au.returns.augmentationTotal > 0); assert.equal(au.projections[9].capacityFactor, 1);
  var lu = B.bessCase({ powerKw: 500, state: 'OH', assumptions: { revenueEscalation: 0.02, platformFixedPerKw: 4, tax: { lossesUsable: true, bonusPct: 0.6 }, propertyTax: { escalation: 0.03 } } });
  near(lu.returns.irrPct, 11.4); near(lu.returns.npv, 75962.6); near(lu.returns.equityNpv, 114035.2); near(lu.projections[0].equityCashFlow, 126222.23); near(lu.returns.cumulativeEquity, 102011.78); near(lu.debt.minDscr, 1.07);
  var h2 = B.bessCase({ powerKw: 3000, state: 'OK', assumptions: { durationHours: 2, tax: { lossLimit: 0.8 }, debt: { pctOfCapex: 0.8 } } });
  near(h2.sizing.kwh, 6000); near(h2.returns.irrPct, 34.43); near(h2.returns.equityIrrPct, 82.16); near(h2.returns.npv, 1913065.36); near(h2.returns.equityNpv, 1235916.38); near(h2.projections[0].equityCashFlow, 323548.92); near(h2.returns.cumulativeEquity, 1864059.08); near(h2.debt.minDscr, 3.27);
});
test('E06 the charging case’s switches, each against the calculator’s own formulas evaluated independently: the credit with pedestals and incentives, escalations over ten years from a leap year, and a case that never pays back', function () {
  var ok = T.superchargerCase({ state: 'OK', posts: 8, startYear: 2027 });  /* the register's own Oklahoma case */
  near(ok.capex.total, 720000); near(ok.returns.preTaxIrrPct, 35.51); near(ok.returns.irrPct, 28.83); near(ok.returns.npv, 1097829.08); near(ok.returns.paybackYears, 3.75);
  var cr = T.superchargerCase({ state: 'IL', posts: 12, startYear: 2027, assumptions: { installCase: 'high', utilizationCase: 'low', federalCredit: true, pedestals: true, incentiveUsd: 60000, additionalIncentiveUsd: 15000, annualRentUsd: 24000 } });
  near(cr.capex.total, 1021785); near(cr.returns.preTaxIrrPct, 17.33); near(cr.returns.irrPct, 13.32); near(cr.returns.npv, 218282.53); near(cr.returns.paybackYears, 7.11);
  var es = T.superchargerCase({ state: 'MO', posts: 6, startYear: 2028, assumptions: { installCase: 'low', utilizationCase: 'high', priceEscalation: 0.02, electricityEscalation: 0.03, years: 10, taxRate: 0.27, discountRate: 0.08 } });
  near(es.capex.total, 450000); near(es.returns.preTaxIrrPct, 41); near(es.returns.irrPct, 29.64); near(es.returns.npv, 613371.07); near(es.returns.paybackYears, 3.46); assert.equal(es.projections.length, 10);
  var no = T.superchargerCase({ state: 'NE', posts: 4, startYear: 2027, assumptions: { installCase: 'high', utilizationCase: 'low' } });
  near(no.returns.preTaxIrrPct, -4.86); near(no.returns.irrPct, -7.2); near(no.returns.npv, -292024.46); assert.equal(no.returns.paybackYears, null);
});
test('E04 fast charging sized on the power: the largest set of 4, 8 or 12 dispensers the free capacity carries, never a count between sets or under four, the state’s indicative figures said', function () {
  var c = T.superchargerCase({ state: 'OK', availableKw: 800, startYear: 2027 });
  assert.ok(c.ok); assert.equal(c.sizing.posts, 4); assert.ok(/largest set of 4, 8 or 12 dispensers/.test(c.sizing.basis)); assert.ok(/200 kW is left over/.test(c.sizing.basis)); assert.equal(c.inputs.pricePerKwh, 0.51); assert.equal(c.inputs.electricityPerKwh, 0.166); assert.equal(c.inputs.kwhPerPostDay, 325);
  assert.ok(c.notes.some(function (n) { return /indicative figure for OK/.test(n); }));
  var no = T.superchargerCase({ state: 'OK', availableKw: 240, startYear: 2027 });
  assert.equal(no.ok, false); assert.ok(/does not carry the 4-dispenser minimum \(600 kW/.test(no.reason)); assert.equal(no.needKw, 600);
  /* the maker's sets (2026-11-10): 7 dispensers' worth of power is a set of 4, 11 is 8, 12 and anything over is 12; a count a person types is taken as typed */
  [[599, 0], [600, 4], [1050, 4], [1199, 4], [1200, 8], [1799, 8], [1800, 12], [9000, 12]].forEach(function (x) { assert.equal(T.sizePosts(x[0]).posts, x[1], x[0] + ' kW'); });
  assert.deepStrictEqual(T.SIZING.sets, [4, 8, 12]); assert.equal(T.superchargerCase({ state: 'OK', posts: 6, startYear: 2027 }).sizing.posts, 6);
  assert.equal(T.sizePosts(1050, { kwPerPost: 150, minPosts: 4, maxPosts: 40, basis: 'x' }).posts, 7, 'a workspace whose settings carry no sets is sized as before');
  assert.equal(T.superchargerCase({ availableKw: 800 }).ok, false);          /* no state: no price to use, said */
  assert.equal(T.superchargerCase({ state: 'OK' }).ok, false);               /* no power */
  assert.equal(T.sizePosts(100000).posts, T.SIZING.maxPosts);
});

/* ── A: the library ─────────────────────────────────────────────────────── */
test('A01 power: a limit less a peak is MEASURED; a transformer is kVA × 0.8; the lower limit binds', function () {
  var p = A.powerOf({ serviceCapacityKw: 800, existingPeakKw: 350 });
  assert.equal(p.availableKw, 450); assert.equal(p.basis, 'measured'); assert.equal(p.grade, 'A'); assert.ok(/800 kW service, 350 kW peak, so 450 kW free/.test(p.words));
  var t = A.powerOf({ transformerKva: 500, serviceCapacityKw: 800, existingPeakKw: 100 });
  assert.equal(t.limitKw, 400); assert.equal(t.availableKw, 300); assert.equal(t.transformerKva, 500); assert.ok(/500 kVA transformer × 0.8/.test(t.words));
  assert.ok(!t.verify.some(function (v) { return v.key === 'power-kva'; }));
  assert.equal(A.powerOf({ serviceCapacityKw: 300, existingPeakKw: 500 }).availableKw, 0);
});
test('A02 power: no peak on file is a CEILING, said, with the verification that firms it; an unresolved reported peak is not subtracted; nothing on file is nothing', function () {
  var p = A.powerOf({ transformerKva: 750 });
  assert.equal(p.availableKw, 600); assert.equal(p.basis, 'ceiling'); assert.equal(p.grade, 'C'); assert.ok(/ceiling, not free capacity/.test(p.words));
  assert.ok(p.verify.some(function (v) { return v.key === 'power-peak'; }));
  var u = A.powerOf({ serviceCapacityKw: 500, reportedPeakKw: 200, peakUnresolved: true });
  assert.equal(u.basis, 'ceiling'); assert.equal(u.availableKw, 500); assert.ok(u.flags.some(function (f) { return /unresolved/.test(f); }));
  assert.equal(A.powerOf({ serviceCapacityKw: 500, reportedPeakKw: 200 }).availableKw, 300);
  var n = A.powerOf({}); assert.equal(n.availableKw, null); assert.equal(n.grade, 'D'); assert.ok(n.verify.some(function (v) { return v.key === 'power-limit'; }) && n.verify.some(function (v) { return v.key === 'power-kva'; }));
  var e = A.powerOf({ availablePowerMw: 1.2, serviceCapacityKw: 1000 }); assert.equal(e.availableKw, 1200); assert.equal(e.basis, 'entered'); assert.ok(e.flags.some(function (f) { return /more than the limit/.test(f); }));
});
test('A03 power: the utility’s published hosting figure rides beside the site’s own and flags a size above it; the substation and the utility are the screen’s', function () {
  var p = A.powerOf({ serviceCapacityKw: 1500 }, { hosting: { coverage: 'read', loadKw: 900, circuit: 'F0297' }, power: { substation: 'Bondurant', kv: 69, distanceMi: 1.4 }, utility: { name: 'MidAmerican Energy' } });
  assert.equal(p.hosting.loadKw, 900); assert.ok(p.flags.some(function (f) { return /published load hosting figure \(900 kW, F0297\)/.test(f); }));
  /* every side the utility publishes rides along; a generation-only figure is never read as load (2026-12-10) */
  var pg = A.powerOf({ serviceCapacityKw: 1500 }, { hosting: { coverage: 'read', loadKw: null, genKw: 400, storageKw: null, circuit: 'L1', source: 'Dominion hosting capacity', band: { text: 'Up to 1 MW' }, verify: null, direct: true } });
  assert.equal(pg.hosting.genKw, 400); assert.equal(pg.hosting.loadKw, null); assert.equal(pg.hosting.band, 'Up to 1 MW');
  assert.ok(pg.flags.some(function (f) { return /published generation hosting figure \(400 kW, L1\).*may limit what a battery sends back/.test(f); }));
  assert.ok(!pg.flags.some(function (f) { return /load hosting figure/.test(f); }));
  /* no figure from the utility's own feed: Verify, named in what to verify, never a number */
  var pv = A.powerOf({ serviceCapacityKw: 1500 }, { hosting: { coverage: 'no-public-map', direct: false, verify: 'Verify with Appalachian Power: no hosting capacity figure was read from the utility’s own feed at this point.' } });
  assert.equal(pv.hosting, undefined); assert.ok(/^Verify with Appalachian Power/.test(pv.hostingVerify.words)); assert.ok(pv.verify.some(function (v) { return v.key === 'power-hosting'; }));
  assert.equal(p.substation.name, 'Bondurant'); assert.equal(p.utility, 'MidAmerican Energy'); assert.equal(p.availableKw, 1500);
  /* BOTH SIDES AND BOTH NAMES (2026-12-29, Tommy, with ComEd's map for 480-484 W 16th St in Chicago Heights: "we show the
     subtation and the feeder etc we are not giving accurate deatils"). ComEd's F575: 790 kW of net load capacity, none
     for generation; Feeder Alias F3563; Substation TDC457, Substation Alias S0589; Battery Profile exists? Yes. The load
     side is the load side, a zero on the export side is said as what a battery sends back (never as no capacity), and the
     card prints the substation by its name with the alias named as an alias. */
  var pc = A.powerOf({ serviceCapacityKw: 600 }, { hosting: { coverage: 'read', loadKw: 790, genKw: 0, storageKw: 0, circuit: 'F575', circuitAlias: 'F3563', substation: 'S0589', substationName: 'TDC457', batteryProfile: 'Yes', source: 'ComEd hosting capacity' }, utility: { name: 'ComEd', key: 'comed' } });
  assert.equal(pc.hosting.loadKw, 790); assert.equal(pc.hosting.genKw, 0); assert.equal(pc.hosting.storageKw, 0);
  assert.equal(pc.hosting.circuitAlias, 'F3563'); assert.equal(pc.hosting.substation, 'S0589'); assert.equal(pc.hosting.substationName, 'TDC457'); assert.equal(pc.hosting.batteryProfile, 'Yes');
  assert.ok(!pc.flags.some(function (f) { return /load hosting figure/.test(f); }), '600 kW sized is inside the 790 kW the load side publishes: ' + pc.flags.join(' | '));
  /* A BATTERY IS SIZED ON THE LOAD SIDE (2026-12-29: "Yes, use net load"): 790 kW here. The generation side is what
     sending power back has, so it is the condition on export and never called the battery's storage figure. This
     record was screened before the door said how a battery is sized: both sides are on it, so the load side is the
     size and the generation side as published is what may be sent back (its queue is not on the record, and is said).
     That reading is taken only where the screen's LOAD question reads the figure a battery is sized on (the utility's
     key on the record, listing-circuit.js questionReads): ComEd, whose one service answers every question */
  assert.deepStrictEqual(pc.hosting.battery, { sizedOn: 'load', kw: 790, publishedKw: 790, queuedKw: null, exportKw: 0, genKw: 0, genQueuedKw: null, capKw: null, queueRead: false });
  assert.ok(pc.flags.some(function (f) { return f === 'A battery here is sized on the load side. The circuit’s generation side has no room (F575), below the 600 kW sized here: a battery that size does not export, or limits its export, unless the utility’s study allows more.'; }), pc.flags.join(' | '));
  assert.ok(!pc.flags.some(function (f) { return /storage hosting figure/.test(f); }), 'the smaller side is never called the battery’s figure: ' + pc.flags.join(' | '));
  /* ROCKLAND, screened before: a load question there reads EV headroom, which is not the charging side its battery
     map publishes, so the two figures on the record are never read as a battery's two sides. And a record that does
     not say which utility it is from is not guessed at. Both stand as they did. */
  var rk = { coverage: 'read', loadKw: 3100, genKw: 2300, storageKw: null, circuit: '29-9-13', source: 'Rockland Electric hosting capacity' };
  var pr0 = A.powerOf({ serviceCapacityKw: 2600 }, { hosting: rk, utility: { name: 'Rockland Electric', key: 'reco' } });
  assert.equal(pr0.hosting.battery, null, 'EV headroom is never called the battery’s load side'); assert.equal(pr0.hosting.loadKw, 3100); assert.equal(pr0.hosting.genKw, 2300);
  assert.ok(!pr0.flags.some(function (f) { return /sized on the load side/.test(f); }), pr0.flags.join(' | '));
  assert.ok(pr0.flags.some(function (f) { return /generation hosting figure \(2,300 kW, 29-9-13\) is below the 2,600 kW sized here/.test(f); }), 'the figures are flagged as they were: ' + pr0.flags.join(' | '));
  assert.equal(A.powerOf({ serviceCapacityKw: 600 }, { hosting: rk, utility: { name: 'United Illuminating', key: 'ui' } }).hosting.battery, null, 'nor United Illuminating’s EV map');
  assert.equal(A.powerOf({ serviceCapacityKw: 600 }, { hosting: rk, utility: { name: 'Somebody Power' } }).hosting.battery, null, 'a record that names no utility key is not guessed at');
  assert.equal(A.powerOf({ serviceCapacityKw: 600 }, { hosting: rk, utility: { name: 'National Grid', key: 'ngrid-ma' } }).hosting.battery, null, 'nor a utility whose battery is not sized on the load side');
  assert.equal(A.powerOf({ serviceCapacityKw: 600 }, { hosting: rk }).hosting.battery, null);
  ['pge', 'sce', 'ladwp', 'eversource-ct', 'eversource-ma'].forEach(function (k) {
    assert.deepStrictEqual(A.powerOf({ serviceCapacityKw: 600 }, { hosting: rk, utility: { name: k, key: k } }).hosting.battery, { sizedOn: 'load', kw: 3100, publishedKw: 3100, queuedKw: null, exportKw: 2300, genKw: 2300, genQueuedKw: null, capKw: null, queueRead: false }, k + ': a load question reads both sides there');
  });
  /* a record the door's own `battery` block rides on: the room on the load side and what the generation side has left */
  var Z = { coverage: 'read', loadKw: 2160, genKw: 357, storageKw: 357, circuit: 'Z13783', source: 'ComEd hosting capacity',
    battery: { sizedOn: 'load', kw: 2160, publishedKw: 2160, queuedKw: null, queue: null, exportKw: 300, genKw: 357, genQueuedKw: 57, genQueue: 'subtract', capKw: null } };
  var pz = A.powerOf({ serviceCapacityKw: 1000 }, { hosting: Z, utility: { name: 'ComEd' } });
  assert.deepStrictEqual(pz.hosting.battery, { sizedOn: 'load', kw: 2160, publishedKw: 2160, queuedKw: null, exportKw: 300, genKw: 357, genQueuedKw: 57, capKw: null, queueRead: true });
  assert.ok(pz.flags.some(function (f) { return f === 'A battery here is sized on the load side. The circuit’s generation side has about 300 kW of room (Z13783), below the 1,000 kW sized here: a battery that size sends back no more than that unless the utility’s study allows more.'; }), pz.flags.join(' | '));
  assert.ok(!pz.flags.some(function (f) { return /load hosting figure|storage hosting figure/.test(f); }), '1,000 kW is inside the 2,160 kW the load side publishes');
  var pz3 = A.powerOf({ serviceCapacityKw: 3000 }, { hosting: Z });
  assert.ok(pz3.flags.some(function (f) { return /published load hosting figure \(2,160 kW, Z13783\) is below the 3,000 kW sized here/.test(f); }), 'a size the load side does not carry is flagged on the load side');
  assert.ok(!A.powerOf({ serviceCapacityKw: 250 }, { hosting: Z }).flags.some(function (f) { return /battery/i.test(f); }), 'a size both sides carry flags nothing');
  /* only where the answer changes is a stored answer run again: a site with a load side beside a generation side */
  /* the marker follows the same reading: a ComEd record with both sides is run again, a Rockland one keeps its hash */
  var plain = A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: { coverage: 'read', loadKw: 2160, genKw: null } } }).inputHash;
  assert.notEqual(A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: rk, utility: { key: 'comed' } } }).inputHash, plain);
  assert.equal(A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: rk, utility: { key: 'reco' } } }).inputHash, plain, 'Rockland: not run again, nothing changed for it');
  assert.equal(A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: rk } }).inputHash, plain, 'no utility key: not run again');
  var both = A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: Z } }), genOnly = A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: pg.hosting ? { coverage: 'read', loadKw: null, genKw: 400 } : null } });
  assert.equal(A.listView({ result: both, screen: { at: 'T', hosting: Z } }, { state: 'IL', serviceCapacityKw: 600 }, {}).stale, false);
  assert.equal(A.listView({ result: genOnly, screen: { at: 'T', hosting: { coverage: 'read', loadKw: null, genKw: 400 } } }, { state: 'IL', serviceCapacityKw: 600 }, {}).stale, false);
  assert.notEqual(both.inputHash, A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: { coverage: 'read', loadKw: 2160, genKw: null } } }).inputHash, 'the marker is in the hash only where both sides are on the record');
  assert.equal(genOnly.inputHash, A.assess({ state: 'IL', serviceCapacityKw: 600 }, { now: NOW, screen: { at: 'T', hosting: { coverage: 'read', loadKw: 2160, genKw: null } } }).inputHash, 'every other answer keeps its hash');
  assert.ok(!pc.flags.some(function (f) { return /no capacity|No-Go|no-go/i.test(f); }), 'a zero on the export side is never "no capacity"');
  assert.equal(p.hosting.circuitAlias, null); assert.equal(p.hosting.substationName, null); assert.equal(p.hosting.batteryProfile, null);
  /* the card's own words, cut from the page module: nothing is worked out there */
  var src = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'omega-portfolio-assess.js'), 'utf8');
  var i0 = src.indexOf('  function hostingWords(p) {'), i1 = src.indexOf('\n  }\n', i0); assert.ok(i0 > 0 && i1 > i0);
  var words = new Function('esc', 'n0', src.slice(i0, i1 + 4) + '\nreturn hostingWords;')(function (x) { return String(x == null ? '' : x); }, function (n) { return Math.round(n).toLocaleString('en-US'); });
  assert.equal(words(pc), '790 kW load · 0 kW generation on F575 (alias F3563), substation TDC457 (alias S0589) · battery sized on the load side: 790 kW, nothing to send back (the generation side as published) · battery profile exists: Yes · ComEd hosting capacity');
  assert.equal(words(pz), '2,160 kW load · 357 kW generation on Z13783 · battery sized on the load side: 2,160 kW, about 300 kW to send back · ComEd hosting capacity');
  /* no generation figure: "not published" only where that is so; a generation map that did not answer at the screen says to screen again */
  var loadOnly = { coverage: 'read', loadKw: 3900, genKw: null, storageKw: null, circuit: '152E6H7', battery: { sizedOn: 'load', kw: 3900, publishedKw: 3900, queuedKw: null, exportKw: null, genKw: null, genQueuedKw: null, capKw: null } };
  var pl = A.powerOf({ serviceCapacityKw: 600 }, { hosting: loadOnly });
  assert.equal(pl.hosting.battery.exportKw, null); assert.equal(pl.hosting.battery.genUnanswered, undefined); assert.ok(!pl.flags.some(function (f) { return /battery/i.test(f); }), 'nothing is said about a figure that is not there');
  assert.equal(words(pl), '3,900 kW load on 152E6H7 · battery sized on the load side: 3,900 kW, what it can send back is not published');
  var pu = A.powerOf({ serviceCapacityKw: 600 }, { hosting: Object.assign({}, loadOnly, { battery: Object.assign({}, loadOnly.battery, { genUnanswered: true }) }) });
  assert.equal(pu.hosting.battery.genUnanswered, true);
  assert.equal(words(pu), '3,900 kW load on 152E6H7 · battery sized on the load side: 3,900 kW, the generation side did not answer at the screen, so screen it again');
  /* NOT ASKED: the screen asks the door about a LOAD, and some utilities publish the generation side on layers of their
     own that a load question does not read (Atlantic City Electric). That is said as what it is: never "not published"
     (the utility does publish it) and never "did not answer" (it was not asked, and screening again would not read it) */
  var pn = A.powerOf({ serviceCapacityKw: 600 }, { hosting: Object.assign({}, loadOnly, { circuit: 'NJ0748', battery: Object.assign({}, loadOnly.battery, { genNotAsked: true }) }), utility: { name: 'Atlantic City Electric', key: 'ace' } });
  assert.equal(pn.hosting.battery.genNotAsked, true); assert.equal(pn.hosting.battery.genUnanswered, undefined); assert.equal(pn.hosting.battery.exportKw, null);
  assert.ok(!pn.flags.some(function (f) { return /battery/i.test(f); }), 'nothing is flagged about a figure that was not read');
  assert.equal(words(pn), '3,900 kW load on NJ0748 · battery sized on the load side: 3,900 kW, the generation side is not read at the screen, so what it can send back is the utility’s map to say');
  assert.ok(!/not published|did not answer/.test(words(pn)));
  var pn2 = A.powerOf({ serviceCapacityKw: 600 }, { hosting: Object.assign({}, Z, { battery: Object.assign({}, Z.battery, { genNotAsked: true }) }) });
  assert.equal(pn2.hosting.battery.genNotAsked, undefined, 'a generation side that was read never carries the mark');
  assert.equal(words({ hosting: { loadKw: 900, genKw: null, storageKw: null, circuit: 'F0297', substation: 'Sub 1', notes: [] } }), '900 kW load on F0297, Sub 1', 'a utility with one name for each reads as it did');
});
test('A04 compute: the shelf is 75, 150, 350, 500 and 750 kW and 1 MW of IT at the meter; ONE right-sized pod a site, never a row of small ones; only the 1 MW Micro pod repeats; the chiller’s share of the meter load and the pad are said', function () {
  var cfg = A.configOf(null);
  assert.deepStrictEqual(A.MODULARS.map(function (m) { return m.itKw; }), [75, 150, 350, 500, 750, 1000]);
  var c = A.computeOf({ availableKw: 1500, basis: 'measured' }, cfg, {});
  assert.deepStrictEqual(c.shelf.map(function (s) { return s.meterKw; }), [90, 180, 420, 600, 900, 1200]);
  /* beside the pod: a battery on what it leaves (the same battery engine on the kW left), so the pod and that battery are a pair that fits */
  var pr = A.assess({ address: { state: 'OK', zip: '74834' }, transformerKva: 500 }, { now: NOW });
  assert.equal(pr.pairing.leftKw, 220); assert.equal(pr.pairing.bess.kw, 220); assert.equal(pr.pairing.bess.kwh, 880); near(pr.pairing.bess.irrPct, B.bessCase({ powerKw: 220, state: 'OK' }).returns.irrPct); assert.equal(pr.bess.sizing.kw, 400);
  assert.ok(/Beside the 150 kW Nano pod, the 220 kW it leaves carries a 220 kW \/ 880 kWh battery/.test(pr.pairing.words));
  assert.equal(A.assess({ state: 'OK', transformerKva: 750 }, { now: NOW }).pairing, null);            /* a 500 kW pod uses all 600 kW */
  assert.equal(A.assess({ state: 'OK', serviceCapacityKw: 100 }, { now: NOW }).pairing, null);         /* 10 kW left: nothing worth a pad */
  /* submitted for funding as compute + battery, that pair is one amount */
  var pcfg = A.configOf({ portfolioAssessment: { funding: { mode: 'committee', members: [{ name: 'B', email: 'b@x.co' }] } } });
  var pq = A.fundingRequest(pr, ['bess', 'compute']); assert.equal(pq.paired, true); assert.equal(pq.amountUsd, Math.round(pr.compute.economics.capexUsd + pr.pairing.bess.capexUsd)); assert.ok(/on the 220 kW the pod leaves/.test(pq.lines[1].size)); assert.ok(/one amount/.test(pq.words));
  assert.equal(A.fundingRequest(pr, ['bess']).amountUsd, pr.bess.capex.total); assert.equal(A.fundingRequest(pr, ['compute', 'bess', 'supercharger'].slice(0, 2).concat([])).paired, true); assert.ok(pcfg.funding);
  /* 400 kW was four 75 kW skids; it is one 150 kW pod (a 350 needs 420 kW at the meter), with 220 kW left */
  var four = A.computeOf({ availableKw: 400, basis: 'ceiling' }, cfg, {}); assert.equal(four.chosen.key, 'm150'); assert.equal(four.chosen.units, 1); assert.equal(four.chosen.leftKw, 220);
  assert.equal(four.chosen.coolingKw, 30); assert.ok(/30 kW of the 180 kW at the meter is the chiller, pumps and losses/.test(four.cooling.words)); assert.ok(/One pod and its chiller.*not on file/.test(four.space.words));
  assert.deepStrictEqual([90, 180, 420, 600, 800, 900, 1200].map(function (kw) { return A.computeOf({ availableKw: kw, basis: 'measured' }, cfg, {}).chosen.key; }), ['m75', 'm150', 'm350', 'm500', 'm500', 'm750', 'm1000']);
  assert.ok(c.shelf.every(function (u) { return u.units <= 1; }));
  var big = A.computeOf({ availableKw: 3700, basis: 'measured' }, cfg, {}); assert.equal(big.chosen.key, 'm1000'); assert.equal(big.chosen.units, 3); assert.equal(big.chosen.leftKw, 100); assert.ok(/3 pods, each with its own chiller/.test(big.space.words));
  assert.equal(c.chosen.key, 'm1000'); assert.equal(c.chosen.units, 1); assert.equal(c.chosen.leftKw, 300); assert.ok(c.economics.ok && c.economics.gpus > 0 && c.economics.capexUsd > 0);
  assert.ok(c.economics.irrPct != null && /public spot reference/.test(c.economics.irrBasis)); assert.ok(c.economics.notes.some(function (n) { return /screening figure/.test(n); }));
  assert.equal(A.computeOf({ availableKw: 300, basis: 'ceiling' }, cfg, {}).chosen.units, 1); assert.equal(A.computeOf({ availableKw: 300, basis: 'ceiling' }, cfg, {}).chosen.key, 'm150');
  assert.equal(A.computeOf({ availableKw: 5000, basis: 'measured' }, cfg, {}).chosen.units, 4);
  var small = A.computeOf({ availableKw: 60, basis: 'measured' }, cfg, {}); assert.equal(small.fits, false); assert.equal(small.needKw, 90); assert.ok(/does not carry the smallest unit/.test(small.words));
  assert.equal(A.computeOf({ availableKw: null }, cfg, {}).fits, false);
  /* the engine's notes naming a partner never reach this answer */
  assert.ok(!/Lightsmith/.test(JSON.stringify(c)));
});
test('A05 the assessment: three ALTERNATIVE uses on the same free power, the recommendation, the grade, and nothing sized on nothing', function () {
  var a = A.assess({ name: 'Yard', state: 'OK', serviceCapacityKw: 1500, existingPeakKw: 300 }, { now: NOW });
  assert.equal(a.power.availableKw, 1200); assert.equal(a.confidence.grade, 'A');
  assert.equal(a.compute.chosen.key, 'm1000'); assert.equal(a.bess.sizing.kw, 1200); assert.equal(a.bess.sizing.kwh, 4800); assert.equal(a.supercharger.sizing.posts, 8);
  assert.equal(a.supercharger.inputs.startYear, 2027);
  assert.deepStrictEqual(a.recommend.fits.map(function (f) { return f.use; }), ['compute', 'bess', 'supercharger']); assert.ok(a.recommend.best);
  assert.ok(/alternatives, not a stack/.test(a.note));
  var none = A.assess({ name: 'Nothing', state: 'OK' }, { now: NOW });
  assert.equal(none.compute.fits, false); assert.equal(none.bess.ok, false); assert.equal(none.supercharger.ok, false); assert.equal(none.recommend.fits.length, 0); assert.equal(none.confidence.grade, 'D');
  var small = A.assess({ state: 'OK', transformerKva: 300 }, { now: NOW });
  assert.equal(small.power.availableKw, 240); assert.equal(small.compute.chosen.units, 1); assert.equal(small.compute.chosen.key, 'm150'); assert.equal(small.supercharger.ok, false); assert.ok(small.bess.ok);
});
test('A06 readiness: forty-nine items in eight sections; public data and imported facts only SCREEN an item, a person’s mark makes it done, and the score counts done alone', function () {
  assert.equal(A.CHECKLIST.length, 8); assert.equal(A.ITEM_KEYS.length, 49);
  var site = { state: 'OK', serviceCapacityKw: 1500, existingPeakKw: 300, termYearsRemaining: 7.3 };
  var screen = { complete: true, at: NOW, located: { usable: true }, power: { substation: 'Enid North', kv: 69, distanceMi: 2.1 }, utility: { name: 'OG&E' },
    fiber: { carriersRead: true, carriers: ['Cox', 'AT&T'], symmetric1g: true, carrierHotel: 'OKC IX', carrierHotelMi: 80 }, hosting: { coverage: 'none' } };
  var parcel = { ok: true, zoning: 'C-2', acres: 2.31, county: 'Garfield', owner: 'Yard LLC', at: NOW };
  var a = A.assess(site, { screen: screen, parcel: parcel, now: NOW }), R = a.readiness;
  function item(k) { var hit; R.sections.forEach(function (s) { s.items.forEach(function (i) { if (i.key === k) hit = i; }); }); return hit; }
  assert.equal(R.total, 49); assert.equal(R.pct, 0); assert.equal(R.done, 0); assert.ok(R.screened >= 9, R.screened); assert.equal(R.label, 'Screened');
  assert.equal(item('zoning-designation').state, 'screened'); assert.ok(/Zoned C-2/.test(item('zoning-designation').words)); assert.equal(item('zoning-designation').source, 'Parcel record');
  assert.ok(/7.3 years left/.test(item('control-evidence').words)); assert.ok(/2 carriers/.test(item('conn-fiber').words)); assert.ok(/Enid North, 69 kV, 2.1 mi · OG&E/.test(item('power-evidence').words));
  assert.equal(item('env-flood').state, 'open'); assert.equal(item('power-capacity').state, 'screened');
  /* a mark: done counts, na leaves the count, the label moves */
  var b = A.assess(site, { screen: screen, parcel: parcel, now: NOW, marks: { 'zoning-designation': { state: 'done', note: 'Zoning letter on file', by: 'pat', at: NOW }, 'env-air': { state: 'na' } } });
  assert.equal(b.readiness.done, 1); assert.equal(b.readiness.applicable, 48); assert.equal(b.readiness.pct, 2); assert.equal(b.readiness.label, 'In diligence');
  /* a ceiling never screens the capacity item: it is a hint on an open item */
  var c = A.assess({ state: 'OK', serviceCapacityKw: 1500 }, { now: NOW }); var pc; c.readiness.sections.forEach(function (s) { s.items.forEach(function (i) { if (i.key === 'power-capacity') pc = i; }); });
  assert.equal(pc.state, 'open'); assert.ok(/ceiling only/i.test(pc.words));
});
test('A07 the verifications: power first, then the will-serve, control, zoning and fiber; an approximate address is named; a site not yet screened says so', function () {
  var a = A.assess({ state: 'OK', serviceCapacityKw: 1500 }, { now: NOW }), keys = a.verify.map(function (v) { return v.key; });
  assert.deepStrictEqual(keys.slice(0, 2), ['power-peak', 'power-kva']); assert.ok(keys.indexOf('will-serve') > 1 && keys.indexOf('screen') > 0);
  var b = A.assess({ state: 'OK', transformerKva: 500, existingPeakKw: 100 }, { now: NOW, screen: { complete: true, located: { usable: false, approximate: true }, utility: { name: 'OG&E' } } });
  assert.ok(b.verify.some(function (v) { return v.key === 'address'; })); assert.ok(b.verify.some(function (v) { return /OG&E/.test(v.label); })); assert.ok(!b.verify.some(function (v) { return v.key === 'screen' || v.key === 'power-peak' || v.key === 'power-kva'; }));
});
test('A08 the approval: one use or a hybrid, in a fixed order, its project kinds; an unknown use refused; none withdraws', function () {
  var d = A.decisionOf({ uses: ['supercharger', 'compute'], note: 'go' }, { by: 'pat', now: NOW });
  assert.equal(d.status, 'approved'); assert.deepStrictEqual(d.uses, ['compute', 'supercharger']); assert.equal(d.label, 'Compute + Fast charging'); assert.deepStrictEqual(d.scopes, ['compute', 'dcfc']); assert.equal(d.hybrid, true);
  assert.equal(A.decisionOf({ uses: 'bess' }).label, 'Battery storage'); assert.equal(A.decisionOf({ uses: [] }).status, 'withdrawn');
  assert.throws(function () { A.decisionOf({ uses: ['solar'] }); }, /not compute, bess or supercharger/);
});
test('A09 the list row: the answer without its yearly tables or the checklist’s items, stale when a fact it rests on changes', function () {
  var site = { state: 'OK', serviceCapacityKw: 1500 }, stored = { result: A.assess(site, { now: NOW }), by: 'pat' };
  var row = A.listView(stored, site, {});
  assert.equal(row.stale, false); assert.ok(!row.bess.projections && !row.supercharger.projections && !row.readiness.sections[0].items); assert.equal(row.readiness.sections.length, 8);
  assert.ok(JSON.stringify(row).length < 12000, JSON.stringify(row).length);
  assert.equal(A.listView(stored, { state: 'OK', serviceCapacityKw: 1500, existingPeakKw: 400 }, {}).stale, true);
  assert.equal(A.listView(null, site, {}), null); assert.equal(A.listView({}, site, {}), null);
  assert.equal(A.listView({ decision: A.decisionOf({ uses: ['bess'] }) }, site, {}).decision.label, 'Battery storage');
});

test('A10 compute: under 1 MW is a Nano pod and 1 MW and up a Micro pod; electricity is the site’s own price, else the rate book for its ZIP, else its state; a site nothing places says the engine’s default', function () {
  assert.equal(A.klassOf(75).key, 'nano'); assert.equal(A.klassOf(350).label, 'Nano pod'); assert.equal(A.klassOf(1000).key, 'micro'); assert.equal(A.klassOf(1770).label, 'Micro pod');
  var r = A.assess({ address: { state: 'OK', zip: '74834' }, transformerKva: 1500 }, { now: NOW }), c = r.compute, e = c.economics;
  assert.equal(c.chosen.klass, 'micro'); assert.equal(c.chosen.klassLabel, 'Micro pod'); assert.deepStrictEqual(c.shelf.map(function (u) { return u.klass; }), ['nano', 'nano', 'nano', 'nano', 'nano', 'micro']);
  assert.equal(e.basis, 'spot'); assert.equal(e.electricity.source, 'zip'); near(e.electricity.perKwh, 0.0805, 0.00001); assert.ok(/OG&E/.test(e.electricity.utility));
  near(e.irrPct, 55.19); assert.equal(e.paybackMonths, 26); assert.ok(e.notes.some(function (n) { return /planning rates for ZIP 74834/.test(n); }));
  var own = A.rateOf({ state: 'OK', powerPricePerKwh: 0.11 }); assert.equal(own.source, 'site'); assert.equal(own.perKwh, 0.11);
  assert.equal(A.rateOf({ state: 'OK' }).source, 'state'); assert.equal(A.rateOf({}), null);
  var none = A.assess({ serviceCapacityKw: 1500 }, { now: NOW }).compute.economics; assert.equal(none.electricity.source, 'default'); assert.ok(none.notes.some(function (n) { return /engine’s default/.test(n); }));
  /* a dearer ZIP returns less than a cheaper one on the same unit */
  var ca = A.assess({ address: { state: 'CA', zip: '94105' }, serviceCapacityKw: 1500 }, { now: NOW }).compute.economics; assert.ok(ca.electricity.perKwh > e.electricity.perKwh && ca.irrPct < e.irrPct, ca.irrPct + ' vs ' + e.irrPct);
});
test('A11 the compute pro forma on the offtake partner’s stated figures: $35M and about $26M a year for 1 MW, the utility at THIS site’s rate with the partner’s $4M case beside it, through the one contract engine; only where the workspace asks for it', function () {
  var cfg = A.configOf({ portfolioAssessment: { compute: { basis: 'partner' } } }), site = { address: { state: 'OK', zip: '74834' }, transformerKva: 1500 };
  var e = A.assess(site, { now: NOW, config: cfg }).compute.economics, pf = e.proforma;
  assert.equal(e.basis, 'partner'); assert.equal(e.priceBasis, 'partner ref'); assert.equal(e.capexUsd, 35000000); assert.equal(e.gpus, 504); assert.equal(e.chipset.key, 'gb200');
  assert.equal(pf.partner, 'Lightsmith Energy'); assert.equal(pf.verified, false); assert.equal(pf.revenuePerYear, 26000000); assert.equal(pf.partnerFeePerYear, 2600000); assert.equal(pf.utilityBasis, 'site');
  near(pf.utilityPerYear, 840634, 1); near(e.irrPct, 70.71); assert.equal(e.paybackMonths, 22);
  near(pf.asStated.utilityPerYear, 4054706, 1); near(pf.asStated.irrPct, 54.03); assert.equal(pf.asStated.paybackMonths, 26);     /* their own case sits inside the 25–55% and ~2 years they stated */
  near(pf.ebitdaPerYear, pf.revenuePerYear - pf.partnerFeePerYear - pf.utilityPerYear - pf.otherOperatingPerYear, 2);   /* each line is rounded to the dollar */
  assert.ok(e.notes.some(function (n) { return /as stated and unverified/.test(n); }) && e.notes.some(function (n) { return /not a contract: the offtake/.test(n); }) && e.notes.some(function (n) { return /Ask what it covers/.test(n); }));
  /* a Nano pod is that reference scaled by its IT load, and says so; the 75 kW skid stays the skid */
  var nano = A.assess({ address: { state: 'OK', zip: '74834' }, transformerKva: 750 }, { now: NOW, config: cfg }).compute; assert.equal(nano.chosen.key, 'm500'); assert.equal(nano.economics.capexUsd, 17500000); assert.equal(nano.economics.proforma.revenuePerYear, 13000000); assert.ok(nano.economics.notes.some(function (n) { return /scaled by its IT load/.test(n); }));
  assert.equal(A.assess({ address: { state: 'OK' }, serviceCapacityKw: 100 }, { now: NOW, config: cfg }).compute.economics.basis, 'spot');
  /* no rate on file: the partner's own utility figure is the case, said */
  var nr = A.assess({ serviceCapacityKw: 1500 }, { now: NOW, config: cfg }).compute.economics; assert.equal(nr.proforma.utilityBasis, 'stated'); near(nr.irrPct, 54.03);
  /* the workspace's own figures replace the stated ones; without the setting nothing prices on the partner */
  var own = A.configOf({ portfolioAssessment: { compute: { basis: 'partner', reference: { revenueUsdPerMwYear: 20000000 } } } });
  var o = A.assess(site, { now: NOW, config: own }).compute.economics; assert.equal(o.proforma.revenuePerYear, 20000000); assert.ok(o.irrPct < e.irrPct); assert.ok(o.notes.some(function (n) { return /1 of those figures are this workspace’s own/.test(n); }));
  assert.equal(A.assess(site, { now: NOW }).compute.economics.basis, 'spot'); assert.equal(A.configOf({ portfolioAssessment: { compute: { basis: 'anything' } } }).compute.basis, null);
});
test('A12 a utility-side upgrade request: the power asked for (a shelf unit’s, or a figure) more than the site has, who asks, where it stands; it sizes nothing today and says what it would carry; granted, declined and withdrawn are marks', function () {
  var ctx = { by: 'pat', now: NOW, limitKw: 600, partner: 'Francis Energy' }, up = A.upgradeOf(null, { unit: 'm1000', note: 'for the Micro pod' }, ctx);
  assert.equal(up.status, 'requested'); assert.equal(up.targetKw, 1200); assert.equal(up.unit, 'm1000'); assert.equal(up.askedBy, 'Francis Energy'); assert.equal(up.requestedBy, 'pat'); assert.equal(up.history.length, 1);
  assert.equal(A.upgradeOf(null, { targetKw: 2000, askedBy: 'the host' }, ctx).askedBy, 'the host');
  assert.throws(function () { A.upgradeOf(null, { targetKw: 500 }, ctx); }, /already has 600 kW on file/); assert.throws(function () { A.upgradeOf(null, {}, ctx); }, /how much power/); assert.throws(function () { A.upgradeOf(null, { unit: 'm9' }, ctx); }, /not a unit/);
  assert.throws(function () { A.upgradeOf(null, { status: 'granted' }, ctx); }, /no upgrade request/); assert.throws(function () { A.upgradeOf(up, { status: 'maybe' }, ctx); }, /requested, granted, declined or withdrawn/);
  var site = { address: { state: 'OK', zip: '74834' }, transformerKva: 750, portfolioPartner: 'Francis Energy' }, r = A.assess(site, { now: NOW, upgrade: up });
  assert.equal(r.power.availableKw, 600); assert.equal(r.compute.chosen.key, 'm500');                         /* today's size is today's power */
  assert.equal(r.upgrade.status, 'requested'); assert.equal(r.upgrade.addKw, 600); assert.equal(r.upgrade.compute.label, '1 MW'); assert.equal(r.upgrade.compute.klass, 'micro'); assert.ok(r.upgrade.compute.irrPct > 0);
  assert.ok(/Nothing is sized on it until the utility grants it/.test(r.upgrade.words)); assert.equal(r.verify[0].key, 'upgrade');
  var item = null; r.readiness.sections.forEach(function (s) { s.items.forEach(function (i) { if (i.key === 'power-interconnection') item = i; }); }); assert.equal(item.state, 'screened'); assert.ok(/upgrade to 1,200 kW is requested through Francis Energy/.test(item.words));
  var gr = A.upgradeOf(up, { status: 'granted' }, { by: 'ann', now: NOW }); assert.equal(gr.status, 'granted'); assert.equal(gr.targetKw, 1200); assert.equal(gr.requestedBy, 'pat'); assert.equal(gr.history.length, 2);
  var rg = A.assess(site, { now: NOW, upgrade: gr }); assert.equal(rg.power.availableKw, 600); assert.ok(/Record the new service/.test(rg.upgrade.words)); assert.equal(rg.verify[0].key, 'upgrade-record');
  var wd = A.upgradeOf(gr, { status: 'withdrawn' }, ctx); assert.equal(A.assess(site, { now: NOW, upgrade: wd }).upgrade, null); assert.equal(wd.history.length, 3);
  /* THE UPGRADE TO ASK FOR is derived for every sized site under 1 MW, and is never a mark: what 1 MW is short by, what the next size up needs, the compute that would follow */
  var adv = A.assess({ address: { state: 'OK', zip: '74834' }, transformerKva: 500 }, { now: NOW }).upgradeAdvice;          /* 400 kW: one 150 kW pod today */
  assert.equal(adv.unit, 'm1000'); assert.equal(adv.needKw, 1200); assert.equal(adv.shortKw, 800); assert.equal(adv.targetKw, 1200); assert.equal(adv.next.unit, 'm350'); assert.equal(adv.next.shortKw, 20); assert.ok(adv.compute.irrPct > 0);
  assert.ok(/400 kW carries a 150 kW Nano pod today.*800 kW more.*20 kW more would already carry a 350 kW Nano pod.*Nothing has been asked of the utility yet/.test(adv.words));
  var peaky = A.assess({ state: 'OK', transformerKva: 750, existingPeakKw: 150 }, { now: NOW }).upgradeAdvice; assert.equal(peaky.shortKw, 750); assert.equal(peaky.targetKw, 1350);   /* the site's own load is on the same service */
  assert.equal(A.assess({ state: 'OK', transformerKva: 1500 }, { now: NOW }).upgradeAdvice, null);          /* it carries the Micro pod */
  assert.equal(A.assess({ state: 'OK' }, { now: NOW }).upgradeAdvice, null);                               /* not sized: its power first */
  assert.equal(r.upgradeAdvice, null); assert.equal(A.assess(site, { now: NOW, upgrade: wd }).upgradeAdvice.shortKw, 600);   /* a mark replaces the advice; withdrawn, it is back */
  assert.equal(A.upgradeOf(null, { unit: 'm1000' }, { limitKw: 600, availableKw: 450 }).targetKw, 1350);
  /* the row is stale when the mark changes, and carries it */
  var stored = { result: r, upgrade: up }; assert.equal(A.listView(stored, site, {}).stale, false); assert.equal(A.listView(stored, site, {}).upgrade.targetKw, 1200); assert.equal(A.listView({ result: r, upgrade: gr }, site, {}).stale, true);
});
test('A13 the funding list: only where the workspace names a committee; screened first, submitted with what it is for and the figure off the assessment, decided by a member of the committee alone; a decline says why', function () {
  var cfg = A.configOf({ portfolioAssessment: { funding: { mode: 'committee', name: 'Finance committee', members: [{ name: 'Barry D', email: 'Barry@acme-sites.com' }, { name: 'Eli N', email: 'eli@acme-sites.com' }, { email: 'not an address' }, { name: 'Twice', email: 'eli@acme-sites.com' }] } } });
  assert.equal(cfg.funding.members.length, 2); assert.equal(cfg.funding.members[0].email, 'barry@acme-sites.com'); assert.equal(A.configOf({ portfolioAssessment: { funding: { mode: 'committee', members: [] } } }).funding, null); assert.equal(A.configOf({}).funding, null);
  assert.deepStrictEqual(A.fundingInfo(cfg, 'pat@acme-sites.com'), { mode: 'committee', name: 'Finance committee', members: ['Barry D', 'Eli N'], canDecide: false }); assert.equal(A.fundingInfo(cfg, 'ELI@acme-sites.com').canDecide, true); assert.equal(A.fundingInfo(A.configOf({}), 'x'), null);
  var res = A.assess({ address: { state: 'OK', zip: '74834' }, transformerKva: 1500 }, { now: NOW }), base = { by: 'pat@acme-sites.com', now: NOW, config: cfg, result: res, screened: true };
  assert.throws(function () { A.fundingChange(null, 'submit', { uses: ['compute'] }, { config: A.configOf({}), result: res, screened: true }); }, /no funding list/);
  assert.throws(function () { A.fundingChange(null, 'submit', { uses: ['compute'] }, Object.assign({}, base, { screened: false })); }, /Screen the site first/);
  assert.throws(function () { A.fundingChange(null, 'submit', { uses: ['compute'] }, Object.assign({}, base, { result: null })); }, /Run the assessment first/);
  assert.throws(function () { A.fundingChange(null, 'submit', { uses: [] }, base); }, /what the funding is for/); assert.throws(function () { A.fundingChange(null, 'submit', { uses: ['solar'] }, base); }, /not compute, bess or supercharger/);
  assert.throws(function () { A.fundingChange(null, 'submit', { uses: ['bess'] }, Object.assign({}, base, { canEdit: false })); }, /not submit/);
  var f = A.fundingChange(null, 'submit', { uses: ['compute'], note: 'first batch' }, base);
  assert.equal(f.status, 'submitted'); assert.equal(f.amountUsd, res.compute.economics.capexUsd); assert.equal(f.lines[0].size, '1 MW Micro pod'); assert.equal(f.submittedBy, 'pat@acme-sites.com'); assert.equal(f.decision, null);
  var hy = A.fundingChange(null, 'submit', { uses: ['supercharger', 'bess'] }, base); assert.equal(hy.amountUsd, null); assert.equal(hy.label, 'Battery storage + Fast charging'); assert.equal(hy.lines.length, 2); assert.ok(/no single amount/.test(hy.words));
  var small = A.assess({ state: 'OK', serviceCapacityKw: 100 }, { now: NOW }); assert.throws(function () { A.fundingChange(null, 'submit', { uses: ['supercharger'] }, Object.assign({}, base, { result: small })); }, /Fast charging does not fit/);
  assert.throws(function () { A.fundingChange(f, 'decide', { decision: 'approved' }, base); }, function (e) { return e.status === 403 && /decided by Finance committee \(Barry D, Eli N\)/.test(e.message); });
  var eli = Object.assign({}, base, { by: 'eli@acme-sites.com' });
  assert.throws(function () { A.fundingChange(f, 'decide', { decision: 'declined' }, eli); }, /Say why/); assert.throws(function () { A.fundingChange(f, 'decide', { decision: 'maybe' }, eli); }, /approved or declined/); assert.throws(function () { A.fundingChange(null, 'decide', { decision: 'approved' }, eli); }, /not been submitted/);
  var ok = A.fundingChange(f, 'decide', { decision: 'approved', note: 'go' }, eli); assert.equal(ok.status, 'approved'); assert.equal(ok.decision.name, 'Eli N'); assert.equal(ok.decision.by, 'eli@acme-sites.com'); assert.equal(ok.history.length, 2);
  assert.throws(function () { A.fundingChange(ok, 'submit', { uses: ['compute'] }, base); }, /already approved/); assert.throws(function () { A.fundingChange(ok, 'withdraw', {}, base); }, /committee has decided/);
  var no = A.fundingChange(ok, 'decide', { decision: 'declined', note: 'power is a ceiling' }, eli); assert.equal(no.status, 'declined'); assert.equal(A.fundingChange(no, 'submit', { uses: ['compute'] }, base).status, 'submitted');
  assert.equal(A.fundingChange(f, 'withdraw', {}, base).status, 'withdrawn'); assert.equal(A.fundingView(A.fundingChange(f, 'withdraw', {}, base)), null);
  /* an approval made in a connected app (2026-11-10): only where the settings name one; the linked record, marked after the link, by a committee member */
  assert.throws(function () { A.fundingChange(f, 'link', { ref: 'card-77' }, base); }, function (e) { return e.status === 409 && /here only/.test(e.message); });
  var H = 'a'.repeat(64), cfgA = A.configOf({ portfolioAssessment: { funding: { mode: 'committee', members: [{ name: 'Eli N', email: 'eli@acme-sites.com' }], attest: { source: 'Asana', keyHash: H } } } });
  assert.deepStrictEqual(cfgA.funding.attest, { source: 'Asana', keyHash: H }); assert.equal(A.configOf({ portfolioAssessment: { funding: { mode: 'committee', members: [{ email: 'eli@acme-sites.com' }], attest: { keyHash: 'short' } } } }).funding.attest, undefined);
  assert.equal(A.fundingInfo(cfgA, 'x').alsoIn, 'Asana'); assert.ok(JSON.stringify(A.fundingInfo(cfgA, 'x')).indexOf(H) < 0);
  var bA = Object.assign({}, base, { config: cfgA }), T0 = Date.parse(NOW), iso = function (ms) { return new Date(ms).toISOString(); };
  var lk = A.fundingChange(f, 'link', { ref: 'card-77' }, bA); assert.equal(lk.status, 'submitted'); assert.equal(lk.attest.ref, 'card-77'); assert.equal(A.fundingView(lk).attest.ref, 'card-77');
  assert.throws(function () { A.fundingChange(f, 'link', { ref: 'no spaces allowed' }, bA); }, /linked by the id/);
  assert.throws(function () { A.fundingChange(f, 'attest', { ref: 'card-77', email: 'eli@acme-sites.com', completedAt: iso(T0) }, bA); }, /not the record/);
  assert.throws(function () { A.fundingChange(lk, 'attest', { ref: 'card-78', email: 'eli@acme-sites.com', completedAt: iso(T0) }, bA); }, /not the record/);
  assert.throws(function () { A.fundingChange(lk, 'attest', { ref: 'card-77', email: 'pat@acme-sites.com', name: 'Pat', completedAt: iso(T0) }, bA); }, function (e) { return e.status === 403 && /Pat is not on the committee/.test(e.message); });
  assert.throws(function () { A.fundingChange(lk, 'attest', { ref: 'card-77', email: 'eli@acme-sites.com', completedAt: iso(T0 - 1000) }, bA); }, /before this request was linked/);
  assert.throws(function () { A.fundingChange(lk, 'attest', { ref: 'card-77', email: 'eli@acme-sites.com', completedAt: iso(T0 + 3600000) }, bA); }, /future/);
  var at = A.fundingChange(lk, 'attest', { ref: 'card-77', email: 'ELI@acme-sites.com', completedAt: iso(T0 + 1000) }, bA);
  assert.equal(at.status, 'approved'); assert.equal(at.decision.by, 'eli@acme-sites.com'); assert.equal(at.decision.via, 'Asana'); assert.equal(at.decision.attested.ref, 'card-77'); assert.equal(A.fundingView(at).decision.via, 'Asana'); assert.equal(A.fundingView(at).attest, undefined);
  assert.throws(function () { A.fundingChange(at, 'attest', { ref: 'card-77', email: 'eli@acme-sites.com', completedAt: iso(T0 + 2000) }, bA); }, /has decided/);
  assert.equal(A.fundingChange(at, 'decide', { decision: 'declined', note: 'on second thought' }, Object.assign({}, bA, { by: 'eli@acme-sites.com' })).decision.via, undefined);
  var v = A.fundingView(ok); assert.equal(v.status, 'approved'); assert.equal(v.decision.name, 'Eli N'); assert.ok(!('history' in v));
  assert.equal(A.listView({ result: res, funding: ok }, { address: { state: 'OK', zip: '74834' }, transformerKva: 1500 }, {}).funding.status, 'approved');
});

test('A14 the workspace’s own gates, read off the record in its order: power against the transformer it prefers, the lease against the years it wants, the pathway picked, its hurdle and its committee, the checklist, its review; OPEN is never failed; no settings, no gates', function () {
  var cfg = A.configOf({ portfolioAssessment: { gates: { minKva: 500, minLeaseYears: 5, irrHurdlePct: 25 }, review: { members: [{ name: 'Barry', email: 'barry@x.co' }, { name: 'Eli', email: 'eli@x.co' }, { name: 'Tom', email: 'tom@x.co' }, { name: 'Seth', email: 'seth@x.co' }] },
    funding: { mode: 'committee', members: [{ name: 'Barry', email: 'barry@x.co' }, { name: 'Eli', email: 'eli@x.co' }] } } });
  assert.deepStrictEqual(cfg.gates, { minKva: 500, minLeaseYears: 5, irrHurdlePct: 25 }); assert.equal(cfg.review.name, 'Executive Review'); assert.equal(cfg.review.members.length, 4);
  assert.equal(A.configOf({}).gates, null); assert.equal(A.configOf({}).review, null); assert.equal(A.configOf({ portfolioAssessment: { gates: { minKva: -1 } } }).gates, null);
  function gate(g, k) { return g.list.filter(function (x) { return x.key === k; })[0]; }
  var small = { address: { state: 'OK', zip: '74834' }, transformerKva: 300, termYearsRemaining: 2.6 }, rs = A.assess(small, { now: NOW, config: cfg }), g = A.gatesOf(small, rs, cfg, {});
  assert.deepStrictEqual(g.list.map(function (x) { return x.key; }), ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6']);
  assert.equal(gate(g, 'G1').state, 'fail'); assert.ok(/300 kVA: under the 500 kVA preferred/.test(gate(g, 'G1').words)); assert.equal(gate(g, 'G2').state, 'fail'); assert.ok(/2\.6 years left: under the 5 years wanted/.test(gate(g, 'G2').words));
  assert.equal(g.screen, 'fail'); assert.deepStrictEqual(g.failed, ['G1', 'G2']); assert.equal(gate(g, 'G3').state, 'open'); assert.equal(gate(g, 'G5').state, 'open'); assert.equal(gate(g, 'G6').state, 'open'); assert.ok(/waiting on Barry, Eli, Tom, Seth/.test(gate(g, 'G6').words));
  /* a site that passes the screen; nothing on file is OPEN, never failed */
  var good = { address: { state: 'OK', zip: '74834' }, transformerKva: 1000, termYearsRemaining: 7.7 }, rg = A.assess(good, { now: NOW, config: cfg }), gg = A.gatesOf(good, rg, cfg, {});
  assert.equal(gate(gg, 'G1').state, 'pass'); assert.equal(gate(gg, 'G2').state, 'pass'); assert.equal(gg.screen, 'pass');
  var blank = { state: 'OK' }, gb = A.gatesOf(blank, A.assess(blank, { now: NOW, config: cfg }), cfg, {}); assert.equal(gate(gb, 'G1').state, 'open'); assert.equal(gate(gb, 'G2').state, 'open'); assert.equal(gb.screen, 'open'); assert.deepStrictEqual(gb.failed, []);
  var svc = { state: 'OK', serviceCapacityKw: 400, termYearsRemaining: 6 }; assert.equal(gate(A.gatesOf(svc, A.assess(svc, { now: NOW, config: cfg }), cfg, {}), 'G1').state, 'pass');   /* 400 kW of service is 500 kVA at the continuous rating */
  /* G3 and G4 follow the pathway and the committee */
  var fd = A.fundingChange(null, 'submit', { uses: ['bess'] }, { by: 'pat@x.co', now: NOW, config: cfg, result: rg, screened: true }), g3 = A.gatesOf(good, rg, cfg, { funding: fd });
  assert.equal(gate(g3, 'G3').state, 'pass'); assert.equal(gate(g3, 'G4').state, 'fail'); assert.ok(/is under the 25% hurdle; with finance committee/.test(gate(g3, 'G4').words));     /* the battery's screening return is under 25% */
  var fc = A.fundingChange(null, 'submit', { uses: ['compute'] }, { by: 'pat@x.co', now: NOW, config: cfg, result: rg, screened: true });
  assert.equal(gate(A.gatesOf(good, rg, cfg, { funding: fc }), 'G4').state, 'open');                                                                                               /* clears the hurdle, waiting on the committee */
  var ok = A.fundingChange(fc, 'decide', { decision: 'approved' }, { by: 'eli@x.co', now: NOW, config: cfg }); assert.equal(gate(A.gatesOf(good, rg, cfg, { funding: ok }), 'G4').state, 'pass');
  var no = A.fundingChange(fc, 'decide', { decision: 'declined', note: 'not this one' }, { by: 'eli@x.co', now: NOW, config: cfg }); assert.equal(gate(A.gatesOf(good, rg, cfg, { funding: no }), 'G4').state, 'fail');
  var noHurdle = A.configOf({ portfolioAssessment: { gates: { minKva: 500 } } }), gn = A.gatesOf(good, rg, noHurdle, {}); assert.deepStrictEqual(gn.list.map(function (x) { return x.key; }), ['G0', 'G1', 'G3', 'G5']);
  /* G5: every applicable item with evidence */
  var marks = {}; A.ITEM_KEYS.forEach(function (k) { marks[k] = { state: 'done' }; }); assert.equal(gate(A.gatesOf(good, A.assess(good, { now: NOW, config: cfg, marks: marks }), cfg, {}), 'G5').state, 'pass');
  /* THE REVIEW: a member's vote; the decision is EVERY member's, the same way; anybody else is refused */
  var ctx = { now: NOW, config: cfg }, rv = A.reviewChange(null, { vote: 'own', note: 'keep it' }, Object.assign({ by: 'Tom@x.co' }, ctx));
  var v1 = A.reviewView(rv, cfg); assert.equal(v1.outcome, null); assert.equal(v1.cast, 1); assert.deepStrictEqual(v1.waiting, ['Barry', 'Eli', 'Seth']);
  ['barry@x.co', 'eli@x.co', 'seth@x.co'].forEach(function (e) { rv = A.reviewChange(rv, { vote: 'own' }, Object.assign({ by: e }, ctx)); });
  var v4 = A.reviewView(rv, cfg); assert.equal(v4.outcome, 'own'); assert.equal(v4.outcomeLabel, 'Own and operate'); assert.ok(/all 4 agreed/.test(v4.words)); assert.equal(gate(A.gatesOf(good, rg, cfg, { review: rv }), 'G6').state, 'pass');
  rv = A.reviewChange(rv, { vote: 'flip' }, Object.assign({ by: 'seth@x.co' }, ctx)); var vs = A.reviewView(rv, cfg); assert.equal(vs.outcome, null); assert.equal(vs.split, true); assert.ok(/split/.test(vs.words));
  rv = A.reviewChange(rv, { vote: 'clear' }, Object.assign({ by: 'seth@x.co' }, ctx)); assert.deepStrictEqual(A.reviewView(rv, cfg).waiting, ['Seth']); assert.equal(rv.history.length, 6);
  assert.throws(function () { A.reviewChange(rv, { vote: 'own' }, Object.assign({ by: 'pat@x.co' }, ctx)); }, function (e) { return e.status === 403 && /Executive Review is Barry, Eli, Tom, Seth\. Only they vote/.test(e.message); });
  assert.throws(function () { A.reviewChange(rv, { vote: 'maybe' }, Object.assign({ by: 'tom@x.co' }, ctx)); }, /own .* or flip/); assert.throws(function () { A.reviewChange(null, { vote: 'own' }, { by: 'tom@x.co', config: A.configOf({}) }); }, /no review board/);
  assert.deepStrictEqual(A.reviewInfo(cfg, 'seth@x.co'), { name: 'Executive Review', members: ['Barry', 'Eli', 'Tom', 'Seth'], canVote: true, me: 'Seth' }); assert.equal(A.reviewInfo(cfg, 'pat@x.co').canVote, false); assert.equal(A.reviewInfo(A.configOf({}), 'x'), null);
  /* the row carries both; a workspace with neither setting carries neither */
  var row = A.listView({ result: rg, review: rv }, good, { config: cfg }); assert.equal(row.gates.of, 7); assert.equal(row.review.cast, 3);
  assert.equal(A.listView({ result: rg }, good, {}).gates, null); assert.equal(A.listView({ result: rg }, good, {}).review, null); assert.equal(A.gatesOf(good, rg, A.configOf({}), {}), null);
});

test('A15 closing a site: purchased from the partner, the host agreement assigned to us, a lease of the length the workspace needs; a shorter lease is recorded and said, never rounded up; site control closes when all three stand, and the lease gate reads the new lease', function () {
  var cfg = A.configOf({ portfolioAssessment: { gates: { minKva: 500, minLeaseYears: 5 }, closing: { minLeaseYears: 15, agreement: 'SHA' } } }), ctx = { by: 'pat', now: NOW, config: cfg };
  assert.deepStrictEqual(cfg.closing, { minLeaseYears: 15, agreement: 'SHA' }); assert.equal(A.configOf({}).closing, null); assert.equal(A.configOf({ portfolioAssessment: { closing: { minLeaseYears: 0 } } }).closing, null);
  var site = { address: { state: 'OK', zip: '74834' }, transformerKva: 500, termYearsRemaining: 7.3, portfolioPartner: 'Francis Energy' }, res = A.assess(site, { now: NOW, config: cfg });
  var v0 = A.closingView(null, cfg, site); assert.equal(v0.done, 0); assert.equal(v0.complete, false); assert.deepStrictEqual(v0.waiting, ['purchase', 'assignment', 'lease']);
  assert.equal(v0.steps[0].label, 'Purchased from Francis Energy'); assert.ok(/Francis Energy has to get it signed over/.test(v0.steps[1].words)); assert.ok(/7\.3 years are left on the agreement on file/.test(v0.steps[2].words));
  function gate(g, k) { return g.list.filter(function (x) { return x.key === k; })[0]; }
  var g0 = A.gatesOf(site, res, cfg, {}); assert.equal(gate(g0, 'G0').state, 'open'); assert.ok(/0 of 3 closing steps done/.test(gate(g0, 'G0').words)); assert.equal(gate(g0, 'G2').state, 'pass');      /* 7.3 years clears the 5-year screen */
  var c = A.closingChange(null, { step: 'purchase', note: 'batch one' }, ctx); c = A.closingChange(c, { step: 'assignment' }, ctx);
  assert.throws(function () { A.closingChange(c, { step: 'lease' }, ctx); }, /how many years the lease runs \(the workspace needs 15 or more\)/); assert.throws(function () { A.closingChange(c, { step: 'deed' }, ctx); }, /purchase, assignment or lease/);
  assert.throws(function () { A.closingChange(c, { step: 'purchase' }, Object.assign({}, ctx, { canEdit: false })); }, /not mark them/); assert.throws(function () { A.closingChange(null, { step: 'purchase' }, { config: A.configOf({}) }); }, /no closing steps/);
  c = A.closingChange(c, { step: 'lease', years: 10 }, ctx); var v10 = A.closingView(c, cfg, site);
  assert.equal(v10.done, 2); assert.equal(v10.complete, false); assert.equal(v10.steps[2].short, true); assert.ok(/a longer lease \(10 of 15 years\)/.test(v10.words)); assert.equal(gate(A.gatesOf(site, res, cfg, { closing: c }), 'G0').state, 'open');
  c = A.closingChange(c, { step: 'lease', years: 20 }, ctx); var v20 = A.closingView(c, cfg, site), g20 = A.gatesOf(site, res, cfg, { closing: c });
  assert.equal(v20.complete, true); assert.equal(v20.leaseYears, 20); assert.ok(/Closed: purchased, the SHA assigned, a 20-year lease in place/.test(v20.words)); assert.equal(gate(g20, 'G0').state, 'pass'); assert.ok(/20-year lease recorded at closing/.test(gate(g20, 'G2').words));
  var back = A.closingChange(c, { step: 'assignment', done: false }, ctx); assert.equal(A.closingView(back, cfg, site).complete, false); assert.equal(back.history.length, 5); assert.equal(back.purchase.note, 'batch one');
  assert.equal(A.listView({ result: res, closing: c }, site, { config: cfg }).closing.complete, true); assert.equal(A.listView({ result: res }, site, {}).closing, null);
  /* a workspace with only closing steps still has a site-control gate */
  var only = A.configOf({ portfolioAssessment: { closing: { minLeaseYears: 20 } } }); assert.deepStrictEqual(A.gatesOf(site, res, only, {}).list.map(function (x) { return x.key; }), ['G0', 'G3', 'G5']); assert.equal(only.closing.agreement, 'site host agreement');
});

/* ── D: the door ────────────────────────────────────────────────────────── */
/* a 500 × 300 ft lot (about 3.44 acres) turned 20° off north at the Chandler point, and a 120 × 80 ft store on it */
function lotPoint(x, y) { var a = 20 * Math.PI / 180, X = x * Math.cos(a) - y * Math.sin(a), Y = x * Math.sin(a) + y * Math.cos(a); return [35.7 + Y / 364000, -96.88 + X / (364000 * Math.cos(35.7 * Math.PI / 180))]; }
function rectRing(x, y, w, h) { return [lotPoint(x, y), lotPoint(x + w, y), lotPoint(x + w, y + h), lotPoint(x, y + h)]; }
var LOT = rectRing(0, 0, 500, 300), STORE = rectRing(40, 40, 120, 80);
function world(opts) {
  opts = opts || {};
  var db = new FD.DB(), calls = { atlas: 0, network: 0, hosting: 0, parcel: 0 };
  db.seed(O, { name: 'Acme Sites', status: 'active' });
  db.seed(O + '/billing/current', Object.assign({ tier: 'enterprise' }, opts.billing || {}));
  db.seed(O + '/sites/s1', { name: 'Williams Food', address: '1812 E 1st St', city: 'Chandler', state: 'OK', serviceCapacityKw: 1500, termYearsRemaining: 7.3, status: 'Operational', revision: 2, updatedAt: '2026-11-01T00:00:00.000Z', siteScopes: ['dcfc'] });
  db.seed(O + '/sites/s2', { name: 'OK Lawn & Pest', address: '426 S Main St', city: 'McAlester', state: 'OK', transformerKva: 150, existingPeakKw: 40, revision: 1 });
  db.seed(O + '/sites/s3', { name: 'No facts', city: 'Tulsa', state: 'OK', revision: 1 });
  var deps = { A: { httpError: httpError }, now: function () { return NOW; }, env: {},
    handlers: function () {
      return { atlas: function () { calls.atlas++; return Promise.resolve(opts.atlasDown ? { status: 502, body: { error: 'down' } } : { status: 200, body: { lat: 35.7, lng: -96.88, geocode: { precision: 'exact' }, substations: [{ name: 'Chandler', distanceKm: 3.2, voltageKv: 69 }], sources: { substations: 'HIFLD' } } }); },
        network: function () { calls.network++; return Promise.resolve({ status: 200, body: { fcc: { status: 'ok', providers: [{ name: 'Cox', down: 1000, up: 1000 }] }, facilities: { nearestMajor: { name: 'OKC IX', mi: 44 } }, fiber: { lateral: { mi: 1.2, to: 'OKC IX' } } } }); },
        hosting: function () { calls.hosting++; return Promise.resolve({ status: 200, body: { utility: { key: 'oge', display: 'OG&E' }, coverage: 'none' } }); },
        parcel: function (body) { calls.parcel++; calls.parcelBody = body; return Promise.resolve(opts.parcelMiss ? { status: 200, body: { ok: false, reason: 'no parcel record here' } } : { status: 200, body: { ok: true, ring: opts.ring || LOT, apn: '0001-22', owner: 'Williams Family LP', acres: 3.456, zoning: 'C-3', county: 'Lincoln', source: 'regrid' } }); },
        structures: function (ring) { calls.structures = (calls.structures || 0) + 1; calls.structuresRing = ring; return Promise.resolve(opts.structuresDown ? { ok: false, reason: 'FEMA USA Structures did not answer (timeout)' } : { ok: true, list: opts.buildings || [{ ring: STORE }], source: 'FEMA USA Structures' }); } };
    } };
  var door = DOOR.make(deps), root = db.collection('omega_orgs').doc(ORG);
  function ctx(b, extra) { return Object.assign({ db: db, org: ORG, root: root, caller: PAT, by: PAT.email, b: b, site: b.site || null, canEdit: true, req: { headers: { authorization: 'Bearer t' } } }, extra || {}); }
  function audits(a) { var n = []; db.data.forEach(function (v, k) { if (k.indexOf('omega_audit/') === 0 && v.action === a) n.push(v); }); return n; }
  return { db: db, door: door, root: root, calls: calls, audits: audits, site: function (id) { return db.data.get(O + '/sites/' + id); }, post: function (b, extra) { return door.post(ctx(b, extra)); }, ctx: ctx };
}
test('D01 Run: every chosen site assessed from its facts, stored on the site, one audit row; the facts, the revision and updatedAt untouched; a viewer refused', async function () {
  var w = world(), r = await w.post({ action: 'assess-run', ids: ['s1', 's2', 's3', 'gone'] });
  assert.equal(r.ran, 3); assert.equal(r.sized, 2); assert.deepStrictEqual(r.missing, ['gone']); assert.ok(/3 sites assessed; 1 with no power figure/.test(r.note));
  var s1 = w.site('s1'), a = s1.assessment;
  assert.equal(a.result.power.availableKw, 1500); assert.equal(a.result.power.basis, 'ceiling'); assert.equal(a.result.compute.chosen.key, 'm1000'); assert.equal(a.result.supercharger.sizing.posts, 8); assert.equal(a.by, PAT.email); assert.equal(a.at, NOW);
  assert.equal(s1.revision, 2); assert.equal(s1.updatedAt, '2026-11-01T00:00:00.000Z'); assert.equal(s1.serviceCapacityKw, 1500);
  assert.equal(w.site('s2').assessment.result.power.availableKw, 80); assert.equal(w.site('s2').assessment.result.power.basis, 'measured'); assert.equal(w.site('s2').assessment.result.compute.fits, false);
  assert.equal(w.site('s3').assessment.result.power.availableKw, null);
  assert.equal(w.audits('sitecrm-assess-run').length, 1); assert.equal(w.audits('sitecrm-assess-run')[0].sites, 3);
  await rejects(w.post({ action: 'assess-run', ids: ['s1'] }, { canEdit: false }), 403, /read the assessment/);
  await rejects(w.post({ action: 'assess-run', ids: [] }), 400); var many = []; for (var i = 0; i <= DOOR.RUN_CAP; i++) many.push('x' + i); await rejects(w.post({ action: 'assess-run', ids: many }), 400, /At most 50/);
  assert.ok(DOOR.owns('assess-run') && DOOR.owns('assess-approve') && !DOOR.owns('site-save') && !DOOR.owns('diligence-gate'));
});
test('D02 the screens: a job, the Grid Atlas a phase, then the network and the parcel; what they find lands on the site and the assessment is run again on it', async function () {
  var w = world(), st = await w.post({ action: 'assess-screen-start', ids: ['s1'] });
  assert.equal(st.job.total, 1); assert.equal(st.job.status, 'paused'); assert.equal(st.job.kind, 'assess-screen');
  var a = await w.post({ action: 'assess-screen-step', jobId: st.job.id });
  assert.equal(a.phase, 'grid'); assert.equal(a.item.status, 'running'); assert.equal(w.calls.atlas, 1); assert.equal(w.calls.network, 0); assert.equal(w.site('s1').assessment, undefined);
  var b = await w.post({ action: 'assess-screen-step', jobId: st.job.id });
  assert.equal(b.job.status, 'complete'); assert.equal(b.item.status, 'done'); assert.equal(b.item.parcel, true); assert.equal(w.calls.network, 1); assert.equal(w.calls.hosting, 1); assert.equal(w.calls.parcel, 1);
  assert.deepStrictEqual(w.calls.parcelBody, { lat: 35.7, lng: -96.88, near: true });
  var s = w.site('s1').assessment;
  assert.equal(s.screen.complete, true); assert.equal(s.screen.power.substation, 'Chandler'); assert.equal(s.screen.utility.name, 'OG&E'); assert.deepStrictEqual(s.screen.fiber.carriers, ['Cox']);
  var kept = Object.assign({}, s.parcel); delete kept.space;
  assert.deepStrictEqual(kept, { ok: true, apn: '0001-22', owner: 'Williams Family LP', acres: 3.46, zoning: 'C-3', county: 'Lincoln', source: 'regrid', at: NOW });
  /* the lot is measured while its outline is in hand, and the outline itself is never kept */
  assert.equal(s.parcel.space.ok, true); assert.equal(s.parcel.space.lotSqFt, 150000); assert.equal(s.parcel.space.buildings.count, 1); assert.equal(s.parcel.ring, undefined); assert.ok(!/"ring"/.test(JSON.stringify(s)));
  assert.equal(w.calls.structures, 1); assert.equal(s.result.space.measured, true); assert.equal(s.result.space.uses.compute.fits, true);
  assert.equal(s.result.power.utility, 'OG&E'); assert.equal(s.result.confidence.screened, true); assert.ok(s.result.readiness.screened >= 8);
  assert.ok(!s.result.verify.some(function (v) { return v.key === 'screen'; }));
  assert.equal(w.audits('sitecrm-assess-screen').length, 1); assert.equal(w.site('s1').diligence, undefined);
  /* fresh: a second start screens nothing unless forced */
  var again = await w.post({ action: 'assess-screen-start', ids: ['s1'] }); assert.deepStrictEqual(again.skippedFresh, ['s1']); assert.equal(again.job.total, 0);
  assert.equal((await w.post({ action: 'assess-screen-start', ids: ['s1'], force: true })).job.total, 1);
  await rejects(w.post({ action: 'assess-screen-start', ids: ['nope'] }), 404); await rejects(w.post({ action: 'assess-screen-step', jobId: 'nope' }), 404);
});
test('D03 a screen that cannot answer is an answer: the atlas down fails the site and screens nothing; a parcel miss is kept as a miss; a site with no street address is said', async function () {
  var w = world({ atlasDown: true }), st = await w.post({ action: 'assess-screen-start', ids: ['s1'] }), r = await w.post({ action: 'assess-screen-step', jobId: st.job.id });
  assert.equal(r.item.status, 'failed'); assert.deepStrictEqual(r.item.errors, ['grid-atlas']); assert.equal(w.calls.parcel, 0);
  assert.equal(w.site('s1').assessment.screen.located, null); assert.equal(w.site('s1').assessment.result.power.availableKw, 1500);
  /* a screen that located nothing learnt nothing: the next Run screens the site again instead of keeping it a week */
  var retry = await w.post({ action: 'assess-screen-start', ids: ['s1'] }); assert.deepStrictEqual(retry.skippedFresh, []); assert.equal(retry.job.total, 1);
  var m = world({ parcelMiss: true }), s2 = await m.post({ action: 'assess-screen-start', ids: ['s1', 's3'] });
  await m.post({ action: 'assess-screen-step', jobId: s2.job.id }); await m.post({ action: 'assess-screen-step', jobId: s2.job.id });
  assert.equal(m.site('s1').assessment.parcel.ok, false); assert.ok(/no public parcel layer covers this point/.test(m.site('s1').assessment.parcel.reason));
  var last = await m.post({ action: 'assess-screen-step', jobId: s2.job.id });
  assert.equal(last.job.status, 'complete'); assert.equal(m.site('s3').assessment.screen.errors[0].source, 'location');
});
test('D04 where the diligence is on, the same screen lands on diligence.screen by the diligence’s own rule', async function () {
  var w = world({ billing: { toolOverrides: { 'portfolio-diligence': true } } }), st = await w.post({ action: 'assess-screen-start', ids: ['s1'] });
  await w.post({ action: 'assess-screen-step', jobId: st.job.id }); await w.post({ action: 'assess-screen-step', jobId: st.job.id });
  var s = w.site('s1'); assert.ok(DG.enabled({ toolOverrides: { 'portfolio-diligence': true } }));
  assert.equal(s.diligence.screen.power.substation, 'Chandler'); assert.equal(s.assessment.screen.power.substation, 'Chandler');
});
test('D05 a readiness item marked by a person: stored with who and when, the score follows, audited; an unknown item or state refused', async function () {
  var w = world(); await w.post({ action: 'assess-run', ids: ['s1'] });
  var r = await w.post({ action: 'assess-check', site: 's1', item: 'power-evidence', state: 'done', note: 'Will-serve letter from OG&E, 2026-11-02' });
  assert.equal(r.readiness.done, 1); assert.equal(r.readiness.pct, 2); assert.ok(!r.verify.some(function (v) { return v.key === 'will-serve'; }));
  var a = w.site('s1').assessment; assert.deepStrictEqual(a.checklist['power-evidence'], { state: 'done', note: 'Will-serve letter from OG&E, 2026-11-02', by: PAT.email, at: NOW });
  assert.equal(w.audits('sitecrm-assess-check')[0].to, 'done');
  await w.post({ action: 'assess-check', site: 's1', item: 'power-evidence', state: 'open' }); assert.equal(w.site('s1').assessment.checklist['power-evidence'], undefined); assert.equal(w.site('s1').assessment.result.readiness.done, 0);
  await rejects(w.post({ action: 'assess-check', site: 's1', item: 'made-up', state: 'done' }), 400); await rejects(w.post({ action: 'assess-check', site: 's1', item: 'env-flood', state: 'maybe' }), 400);
  await rejects(w.post({ action: 'assess-check', item: 'env-flood', state: 'done' }), 400, /Which site/);
});
test('D06 approve for pre-development: the decision, the status and the project kinds on each site, audited; a use the assessment does not show fitting is named; [] withdraws', async function () {
  var w = world(); await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  var r = await w.post({ action: 'assess-approve', ids: ['s1', 's2'], uses: ['compute', 'bess'], note: 'Francis batch one' });
  assert.equal(r.count, 2); assert.equal(r.label, 'Compute + Battery storage'); assert.ok(/2 sites approved for pre-development: Compute \+ Battery storage/.test(r.note));
  assert.ok(r.notFitting.some(function (x) { return x.siteId === 's2' && x.use === 'compute'; }) && /does not show compute fitting OK Lawn/.test(r.note));
  var s1 = w.site('s1'); assert.equal(s1.status, 'Pre-development'); assert.deepStrictEqual(s1.siteScopes, ['dcfc', 'compute', 'bess']); assert.equal(s1.assessment.decision.status, 'approved'); assert.equal(s1.assessment.decision.by, PAT.email);
  assert.equal(s1.revision, 2); assert.ok(s1.assessment.result);
  assert.equal(w.audits('sitecrm-assess-approve').length, 2);
  var one = await w.post({ action: 'assess-approve', site: 's1', uses: [] });
  /* a withdrawal puts back the status the site had (Operational), never a blank; one that had none goes back to none */
  assert.equal(one.status, 'withdrawn'); assert.equal(w.site('s1').status, 'Operational'); assert.equal(w.site('s1').assessment.statusBefore, undefined); assert.equal(w.site('s1').assessment.decision.status, 'withdrawn'); assert.equal(w.site('s2').status, 'Pre-development'); assert.equal(w.site('s2').assessment.statusBefore, '');
  await w.post({ action: 'assess-approve', site: 's1', uses: ['bess'] }); await w.post({ action: 'assess-approve', site: 's1', uses: ['compute'] });       /* changed while approved: the first status is the one kept */
  assert.equal(w.site('s1').assessment.statusBefore, 'Operational'); await w.post({ action: 'assess-approve', site: 's1', uses: [] }); assert.equal(w.site('s1').status, 'Operational');
  await w.post({ action: 'assess-approve', site: 's2', uses: [] }); assert.equal(w.site('s2').status, '');
  await rejects(w.post({ action: 'assess-approve', ids: ['s1'], uses: ['solar'] }), 400);
  await rejects(w.post({ action: 'assess-approve', ids: ['s1'], uses: ['bess'] }, { canEdit: false }), 403);
});
test('D07 the reads: the register’s row carries no yearly table; one site’s view carries them all, recomputed, and says when the stored answer is stale', async function () {
  var w = world(); await w.post({ action: 'assess-run', ids: ['s1'] }); await w.post({ action: 'assess-approve', site: 's1', uses: ['supercharger'] });
  var rows = await w.door.listJoin({ root: w.root }, [{ id: 's1', data: function () { return w.site('s1'); } }, { id: 's3', data: function () { return w.site('s3'); } }]);
  assert.equal(rows.s1.power.availableKw, 1500); assert.ok(!rows.s1.bess.projections); assert.equal(rows.s1.decision.label, 'Fast charging'); assert.equal(rows.s1.stale, false); assert.equal(rows.s3, null);
  var full = await w.door.fullView({ root: w.root }, { id: 's1' }, w.site('s1'));
  assert.equal(full.result.bess.projections.length, 10); assert.equal(full.result.supercharger.projections.length, 15); assert.equal(full.result.readiness.sections[3].items.length, 8); assert.equal(full.stale, false); assert.equal(full.decision.label, 'Fast charging');
  var changed = Object.assign({}, w.site('s1'), { existingPeakKw: 500 });
  var f2 = await w.door.fullView({ root: w.root }, { id: 's1' }, changed); assert.equal(f2.stale, true); assert.equal(f2.result.power.availableKw, 1000);
  assert.equal((await w.door.listJoin({ root: w.root }, [{ id: 's1', data: function () { return changed; } }])).s1.stale, true);
});

test('D08 a utility-side upgrade request through the door: marked on one site or many, the answer assessed again with what it would carry, audited; a figure the site already has is refused per site; a viewer refused', async function () {
  var w = world(); await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  var r = await w.post({ action: 'assess-upgrade', site: 's2', unit: 'm350', note: 'ask Francis' });
  assert.equal(r.status, 'requested'); assert.equal(r.upgrade.targetKw, 460); assert.equal(r.upgrade.compute.label, '350 kW');   /* 420 kW free on top of the 40 kW the site already draws */ assert.ok(/marked as requested on 1 site/.test(r.note));
  var s2 = w.site('s2'); assert.equal(s2.assessment.upgrade.status, 'requested'); assert.equal(s2.assessment.result.upgrade.targetKw, 460); assert.equal(s2.assessment.result.power.availableKw, 80); assert.equal(s2.revision, 1);
  assert.equal(w.audits('sitecrm-assess-upgrade').length, 1); assert.equal(w.audits('sitecrm-assess-upgrade')[0].targetKw, 460);
  assert.equal(w.site('s1').assessment.result.upgradeAdvice, null); assert.equal(w.site('s2').assessment.result.upgradeAdvice, null);   /* s1 carries the Micro pod; s2 has its mark */
  var many = await w.post({ action: 'assess-upgrade', ids: ['s1', 's2', 'gone'], targetKw: 1300 });      /* s1 already has 1,500 kW: refused by name; s2 moves to 1,300 */
  assert.equal(many.count, 1); assert.equal(many.refused.length, 2); assert.ok(/Williams Food \(The site already has 1,500 kW on file/.test(many.note)); assert.equal(w.site('s2').assessment.upgrade.targetKw, 1300);
  await rejects(w.post({ action: 'assess-upgrade', site: 's1', targetKw: 1300 }), 400, /already has 1,500 kW/);
  var g = await w.post({ action: 'assess-upgrade', site: 's2', status: 'granted' }); assert.ok(/Record the new service/.test(g.note)); assert.equal(w.site('s2').assessment.result.upgrade.status, 'granted');
  await w.post({ action: 'assess-upgrade', site: 's2', status: 'withdrawn' }); assert.equal(w.site('s2').assessment.result.upgrade, null); assert.equal(w.site('s2').assessment.upgrade.history.length, 4);
  await rejects(w.post({ action: 'assess-upgrade', site: 's2', status: 'granted' }), 409, /no upgrade request/);
  await rejects(w.post({ action: 'assess-upgrade', site: 's2', unit: 'm350' }, { canEdit: false }), 403);
});
test('D09 the funding list through the door: 409 where the workspace names no committee; a site not screened is refused by name; a submitted site carries the figure assessed NOW; only a committee member on a verified address decides; every step audited', async function () {
  var plain = world(); await plain.post({ action: 'assess-run', ids: ['s1'] }); await rejects(plain.post({ action: 'assess-fund-submit', site: 's1', uses: ['compute'] }), 409, /no funding list/);
  assert.equal(await plain.door.info(plain.ctx({})), null); assert.equal(await plain.door.fundingMode({ root: plain.root }), false);
  var FUND = { portfolioAssessment: { funding: { mode: 'committee', name: 'Finance committee', members: [{ name: 'Barry D', email: 'barry@acme-sites.com' }, { name: 'Eli N', email: 'eli@acme-sites.com' }] } } };
  var w = world({ billing: FUND }); await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  assert.equal(await w.door.fundingMode({ root: w.root }), true); assert.deepStrictEqual((await w.door.info(w.ctx({}))).members, ['Barry D', 'Eli N']); assert.equal((await w.door.info(w.ctx({}))).canDecide, false);
  await rejects(w.post({ action: 'assess-fund-submit', site: 's1', uses: ['compute'] }), 409, /Screen the site first/);
  var st = await w.post({ action: 'assess-screen-start', ids: ['s1'] }); for (var i = 0; i < 6 && w.db.data.get(O + '/site_jobs/' + st.job.id).status !== 'complete'; i++) await w.post({ action: 'assess-screen-step', jobId: st.job.id });
  assert.equal(w.site('s1').assessment.screen.complete, true);
  var both = await w.post({ action: 'assess-fund-submit', ids: ['s1', 's2'], uses: ['compute'], note: 'batch one' });           /* s2 is not screened, and compute does not fit it */
  assert.equal(both.count, 1); assert.equal(both.refused[0].siteId, 's2'); assert.ok(/1 site submitted to finance committee for funding\. 1 not changed: OK Lawn & Pest \(Screen the site first/.test(both.note));
  var fd = w.site('s1').assessment.funding; assert.equal(fd.status, 'submitted'); assert.equal(fd.amountUsd, w.site('s1').assessment.result.compute.economics.capexUsd); assert.equal(fd.submittedBy, PAT.email); assert.equal(fd.note, 'batch one');
  assert.equal(w.audits('sitecrm-assess-fund-submit').length, 1); assert.equal(w.site('s1').revision, 2);
  await rejects(w.post({ action: 'assess-fund-decide', site: 's1', decision: 'approved' }), 403, /decided by Finance committee \(Barry D, Eli N\)/);                      /* an editor is not the committee */
  var ELI = { uid: 'u-eli', email: 'eli@acme-sites.com', orgId: ORG, staff: false, claims: { email_verified: true } };
  await rejects(w.post({ action: 'assess-fund-decide', site: 's1', decision: 'approved' }, { caller: Object.assign({}, ELI, { claims: {} }), by: ELI.email }), 403, /Confirm your email address/);   /* the name alone is not enough */
  await rejects(w.post({ action: 'assess-fund-decide', site: 's1', decision: 'approved' }, { caller: { uid: 'u-staff', email: 'ops@clearsky-usa.com', staff: true, claims: { email_verified: true } }, by: 'ops@clearsky-usa.com' }), 403);   /* nor is staff */
  assert.equal((await w.door.info(w.ctx({}, { caller: ELI, by: ELI.email }))).canDecide, true);
  await rejects(w.post({ action: 'assess-fund-decide', site: 's1', decision: 'declined' }, { caller: ELI, by: ELI.email }), 400, /Say why/);
  var ok = await w.post({ action: 'assess-fund-decide', site: 's1', decision: 'approved', note: 'go' }, { caller: ELI, by: ELI.email, canEdit: false });
  assert.equal(ok.funding.status, 'approved'); assert.equal(ok.funding.decision.name, 'Eli N'); assert.ok(/Funding approved on 1 site/.test(ok.note)); assert.equal(w.site('s1').assessment.funding.history.length, 2);
  assert.equal(w.audits('sitecrm-assess-fund-decide').length, 1); assert.equal(w.audits('sitecrm-assess-fund-decide')[0].by, ELI.email);
  await rejects(w.post({ action: 'assess-fund-withdraw', site: 's1' }), 409, /committee has decided/);
  var rows = await w.door.listJoin({ root: w.root }, [{ id: 's1', data: function () { return w.site('s1'); } }]); assert.equal(rows.s1.funding.status, 'approved'); assert.equal(rows.s1.confidence.screened, true);
  var full = await w.door.fullView({ root: w.root }, { id: 's1' }, w.site('s1')); assert.equal(full.funding.status, 'approved'); assert.equal(full.fundingHistory.length, 2);
});

test('D10 the review through the door: 409 with no board in the settings; a member’s vote on a verified address is stored and audited, nobody else’s is taken (an editor, staff, an unverified member); the decision appears when all have voted', async function () {
  var plain = world(); await plain.post({ action: 'assess-run', ids: ['s1'] }); await rejects(plain.post({ action: 'assess-review-vote', site: 's1', vote: 'own' }), 409, /no review board/); assert.equal(await plain.door.reviewInfo(plain.ctx({})), null);
  var SET = { portfolioAssessment: { gates: { minKva: 500, minLeaseYears: 5 }, review: { members: [{ name: 'Barry', email: 'barry@acme-sites.com' }, { name: 'Tom', email: 'tom@acme-sites.com' }] } } };
  var w = world({ billing: SET }); await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  function as(name, extra) { var who = { uid: 'u-' + name, email: name + '@acme-sites.com', orgId: ORG, staff: false, claims: { email_verified: true } }; return Object.assign({ caller: who, by: who.email }, extra || {}); }
  await rejects(w.post({ action: 'assess-review-vote', site: 's1', vote: 'own' }), 403, /Executive Review is Barry, Tom\. Only they vote/);
  await rejects(w.post({ action: 'assess-review-vote', site: 's1', vote: 'own' }, { caller: { uid: 'u-s', email: 'ops@clearsky-usa.com', staff: true, claims: { email_verified: true } }, by: 'ops@clearsky-usa.com' }), 403);
  await rejects(w.post({ action: 'assess-review-vote', site: 's1', vote: 'own' }, { caller: { uid: 'u-b', email: 'barry@acme-sites.com', orgId: ORG, claims: {} }, by: 'barry@acme-sites.com' }), 403, /Confirm your email address/);
  await rejects(w.post({ action: 'assess-review-vote', site: 's1', vote: 'later' }, as('tom')), 400);
  var one = await w.post({ action: 'assess-review-vote', site: 's1', vote: 'own', note: 'the best of the batch' }, as('tom', { canEdit: false }));
  assert.equal(one.review.outcome, null); assert.equal(one.review.cast, 1); assert.ok(/Your vote \(own and operate\) is recorded on 1 site/.test(one.note));
  var both = await w.post({ action: 'assess-review-vote', ids: ['s1', 's2', 'gone'], vote: 'own' }, as('barry'));
  assert.equal(both.count, 2); assert.equal(both.refused.length, 1);
  var s1 = w.site('s1'), rows = await w.door.listJoin({ root: w.root }, [{ id: 's1', data: function () { return s1; } }, { id: 's2', data: function () { return w.site('s2'); } }]);
  assert.equal(rows.s1.review.outcome, 'own'); assert.equal(rows.s2.review.outcome, null); assert.equal(rows.s1.gates.list.filter(function (x) { return x.key === 'G6'; })[0].state, 'pass');
  assert.equal(rows.s1.gates.list.filter(function (x) { return x.key === 'G1'; })[0].state, 'pass'); assert.equal(rows.s2.gates.list.filter(function (x) { return x.key === 'G1'; })[0].state, 'fail');     /* 1,500 kW of service; a 150 kVA transformer */
  assert.equal(rows.s1.gates.list.filter(function (x) { return x.key === 'G2'; })[0].state, 'pass'); assert.equal(rows.s2.gates.list.filter(function (x) { return x.key === 'G2'; })[0].state, 'open');
  assert.equal(w.audits('sitecrm-assess-review-vote').length, 3); assert.equal(s1.revision, 2); assert.ok(s1.assessment.review.votes['tom@acme-sites_com']);
  var full = await w.door.fullView({ root: w.root }, { id: 's1' }, s1); assert.equal(full.review.outcome, 'own'); assert.equal(full.gates.of, 6);   /* G0, G1, G2, G3, G5, G6: no hurdle and no committee here, so no G4 */
  assert.deepStrictEqual(await w.door.reviewInfo(w.ctx({}, as('tom'))), { name: 'Executive Review', members: ['Barry', 'Tom'], canVote: true, me: 'Tom' }); assert.equal((await w.door.reviewInfo(w.ctx({}))).canVote, false);
});

test('D11 a closing step through the door: 409 with none in the settings; an editor records a step on one site or many, stored with who and when and audited; a lease needs its years; a viewer is refused', async function () {
  var plain = world(); await plain.post({ action: 'assess-run', ids: ['s1'] }); await rejects(plain.post({ action: 'assess-closing', site: 's1', step: 'purchase' }), 409, /no closing steps/);
  var w = world({ billing: { portfolioAssessment: { gates: { minLeaseYears: 5 }, closing: { minLeaseYears: 15, agreement: 'SHA' } } } }); await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  var many = await w.post({ action: 'assess-closing', ids: ['s1', 's2', 'gone'], step: 'purchase' }); assert.equal(many.count, 2); assert.equal(many.refused.length, 1); assert.ok(/Recorded the purchase on 2 sites/.test(many.note));
  var as = await w.post({ action: 'assess-closing', site: 's1', step: 'assignment', note: 'signed 11/9' }); assert.equal(as.closing.done, 2); assert.ok(/Recorded the SHA assignment on 1 site/.test(as.note));
  await rejects(w.post({ action: 'assess-closing', site: 's1', step: 'lease' }), 400, /how many years/);
  var le = await w.post({ action: 'assess-closing', site: 's1', step: 'lease', years: 20 }); assert.equal(le.closing.complete, true); assert.ok(/the lease \(20 years\)/.test(le.note));
  var s1 = w.site('s1'); assert.equal(s1.assessment.closing.lease.years, 20); assert.equal(s1.assessment.closing.assignment.by, PAT.email); assert.equal(s1.revision, 2); assert.equal(s1.termYearsRemaining, 7.3);      /* the site's own fact is not rewritten */
  var rows = await w.door.listJoin({ root: w.root }, [{ id: 's1', data: function () { return w.site('s1'); } }, { id: 's2', data: function () { return w.site('s2'); } }]);
  assert.equal(rows.s1.closing.complete, true); assert.equal(rows.s2.closing.done, 1); assert.equal(rows.s1.gates.list[0].state, 'pass'); assert.equal(rows.s2.gates.list[0].state, 'open');
  var undo = await w.post({ action: 'assess-closing', site: 's1', step: 'lease', done: false }); assert.equal(undo.closing.complete, false); assert.ok(/Took back the lease/.test(undo.note));
  assert.equal(w.audits('sitecrm-assess-closing').length, 5); assert.equal((await w.door.fullView({ root: w.root }, { id: 's1' }, w.site('s1'))).closingHistory.length, 4);
  await rejects(w.post({ action: 'assess-closing', site: 's1', step: 'purchase' }, { canEdit: false }), 403);
});

/* ── BY CHIP (2026-11-11, Tommy, of the pod maker's product overview: "Let's
   base it off the chips this is the first real spec sheet we have received
   and it's very detailed") ── */
var PS = require('../../api/_lib/pod-spec');
function chips(extra) { return A.configOf({ portfolioAssessment: { compute: Object.assign({ basis: 'chips' }, extra || {}) } }); }
test('C01 the pod’s sheet is ONE record: what a pod carries by chip, the 1 MW connection its maker asks for whatever is racked, and the heat read off the sheet’s own table', function () {
  assert.equal(PS.POD.ppue, 1.091); assert.equal(PS.POD.coolingKw, 1000); assert.equal(PS.POD.site.maxPods, 4); assert.equal(PS.POD.commercial.priced, false);
  /* the site is screened on the connection (1,000 kW a pod, every chip); the chip's own peak is what it draws */
  assert.deepStrictEqual(PS.PLATFORMS.map(function (p) { var m = PS.atMeter(p); return [p.key, p.gpus, p.itKw, m.needKw, m.peakKw]; }),
    [['rtx6000', 432, 430, 1000, 469], ['gb300', 288, 600, 1000, 742], ['vr-maxq', 288, 748, 1000, 816], ['vr-maxp', 288, 908, 1000, 991]]);
  var S = PS.POD.siting; assert.equal(S.connectionKw, 1000); assert.deepStrictEqual(S.transformerKva, { min: 1250, max: 1500 }); assert.deepStrictEqual(S.footprintFt, { l: 20, w: 8 }); assert.equal(S.weightTonnes, 17); assert.equal(S.fibre.minGbps, 10);
  assert.equal(S.transformerKva.min * A.CONTINUOUS, S.connectionKw, 'the maker’s 1.25 MVA is this assessment’s own 0.8 continuous rule for 1 MW');
  assert.equal(PS.QUESTIONS.length, 12); assert.equal(PS.platformFor('gb300').key, 'gb300'); assert.equal(PS.platformFor('vr-maxp').key, 'vr-maxp'); assert.equal(PS.platformFor('h100'), null);
  var g = PS.thermalOf(PS.platform('gb300')); assert.deepStrictEqual(g.rows.map(function (r) { return r.share; }), [1, 0.89]); assert.equal(g.derates, true); assert.ok(/Full power to about 39\.4 °C/.test(g.words));
  var v = PS.thermalOf(PS.platform('vr-maxp')); assert.deepStrictEqual(v.rows.map(function (r) { return r.share; }), [0.97, 0.48]);
  var x = PS.thermalOf(PS.platform('rtx6000')); assert.equal(x.derates, false); assert.ok(/gives no figure/.test(x.words));
  var req = PS.requirements(2).join(' | ');
  assert.ok(/carrying 1,000 kW continuous whatever is racked/.test(req)); assert.ok(/1\.25 to 1\.5 MVA a pod/.test(req)); assert.ok(/415Y\/240 V/.test(req) && /480Y\/277 V as its standard configuration: confirm which/.test(req));
  assert.ok(/20 × 8 ft and 20 ft tall \(two stacked containers\), 17 metric tons in service on four corners of 6 to 9 tons each/.test(req)); assert.ok(/four ground screws/.test(req)); assert.ok(/10 Gbps at least, 100 Gbps or better preferred/.test(req)); assert.ok(/No price is on the sheet/.test(req));
});
test('C02 off by default: a workspace that does not ask keeps the shelf and its hash; asking is `compute.basis: chips`, and its own figures are read by the pod’s keys only', function () {
  var plain = A.configOf(null), c = chips({ pod: { prices: { gb300: 4.5, h100: 3, 'vr-maxp': 0 }, costUsd: { gb300: 21000000, rtx6000: 5 } } });
  assert.equal(plain.compute.basis, null); assert.equal(A.computeOf({ availableKw: 1500, basis: 'measured' }, plain, {}).chosen.key, 'm1000'); assert.equal(A.computeOf({ availableKw: 1500, basis: 'measured' }, plain, {}).byChip, undefined);
  assert.equal(c.compute.basis, 'chips'); assert.deepStrictEqual(c.compute.pod, { prices: { gb300: 4.5 }, costUsd: { gb300: 21000000 } });
  var site = { serviceCapacityKw: 1500, state: 'OK' };
  assert.notEqual(A.inputHashOf(site, null, null, chips(), null), A.inputHashOf(site, null, null, plain, null));
  assert.deepStrictEqual(A.unitsOf(plain).map(function (u) { return u.needKw; }), [90, 180, 420, 600, 900, 1200]); assert.deepStrictEqual(A.unitsOf(chips()).map(function (u) { return u.needKw; }), [1000, 1000, 1000, 1000]);
});
test('C03 sized by chip on the connection the maker asks for: 1,000 kW free a pod whatever is racked, one to four pods, every configuration priced on its own GPUs and its own draw', function () {
  var cfg = chips(), site = { address: { state: 'OK', zip: '74834' } };
  var none = A.computeOf({ availableKw: 900, basis: 'measured' }, cfg, site); assert.equal(none.fits, false); assert.equal(none.needKw, 1000); assert.ok(/does not carry a pod: the lightest configuration \(RTX PRO 6000, 430 kW of IT\) needs 1,000 kW/.test(none.words));
  var c = A.computeOf({ availableKw: 1000, basis: 'measured', transformerKva: 1000 }, cfg, site);
  assert.equal(c.byChip, true); assert.equal(c.pue, 1.091); assert.deepStrictEqual(c.shelf.map(function (u) { return [u.key, u.meterKw, u.units]; }).sort(), [['gb300', 1000, 1], ['rtx6000', 1000, 1], ['vr-maxp', 1000, 1], ['vr-maxq', 1000, 1]]);
  assert.equal(c.chosen.key, 'rtx6000'); assert.equal(c.chosen.units, 1); assert.equal(c.chosen.gpus, 432); assert.equal(c.chosen.itKw, 430); assert.equal(c.chosen.meterKw, 1000); assert.equal(c.chosen.leftKw, 0); assert.ok(/highest screening return/.test(c.chosen.why));
  assert.ok(/One pod of 432 RTX PRO 6000 GPUs \(430 kW of IT, on the 1,000 kW a pod its maker asks for\) on 1,000 kW free/.test(c.words));
  var e = c.economics; assert.ok(e.ok); assert.equal(e.basis, 'chips'); assert.equal(e.gpus, 432); assert.equal(e.itKw, 430); assert.equal(e.priceBasis, 'spot'); assert.equal(e.capexBasis, 'estimate'); assert.ok(e.irrPct > 0); assert.ok(e.capexUsd > 0);
  assert.ok(e.notes.some(function (n) { return /not an offer/.test(n); })); assert.ok(e.notes.some(function (n) { return /the maker’s sheet carries no price/.test(n); })); assert.ok(e.notes.some(function (n) { return /hours capped by heat/.test(n); }));
  assert.ok(e.notes.some(function (n) { return /a connection carrying 1,000 kW continuous a pod, whatever is racked in it/.test(n) && /draws about 469 kW at its peak/.test(n) && /counted on what it draws, not on the connection/.test(n); }));
  assert.ok(/^Baseline: /.test(e.notes[0])); assert.equal(c.pod.baseline, PS.POD.baseline.words);
  /* the transformer the maker asks for, against the one on file */
  assert.equal(c.transformer.state, 'short'); assert.equal(c.transformer.needKva, 1250); assert.ok(/1,000 kVA is on file: short of it/.test(c.transformer.words));
  assert.equal(A.computeOf({ availableKw: 1000, basis: 'measured', transformerKva: 1500 }, cfg, site).transformer.state, 'ok'); assert.equal(A.computeOf({ availableKw: 1000, basis: 'measured' }, cfg, site).transformer.state, 'unknown');
  var gb = c.shelf.filter(function (u) { return u.key === 'gb300'; })[0], vr = c.shelf.filter(function (u) { return u.key === 'vr-maxp'; })[0]; assert.equal(gb.priced, true); assert.equal(gb.irrPct, null); assert.ok(gb.capexUsd > 0); assert.equal(vr.priced, false); assert.equal(vr.capexUsd, null);
  var big = A.computeOf({ availableKw: 6000, basis: 'measured' }, cfg, site); assert.equal(big.chosen.units, 4); assert.ok(big.shelf.every(function (u) { return u.units === 4; })); assert.ok(/one to 4 stand-alone pods/.test(big.more)); assert.equal(big.transformer.needKva, 5000);
  assert.ok(/4 pods on one prepared area, each 20 × 8 ft on a pad of at least 21 × 9 ft, 17 metric tons in service, 2 m \(6\.56 ft\) between pods/.test(big.space.words)); assert.ok(/no chiller and no water/.test(big.cooling.words));
});
test('C04 the workspace’s own chip, its own price and the pod’s own cost: the named chip is the answer, priced on the figure set, and said to be the workspace’s', function () {
  var site = { address: { state: 'AZ', zip: '85201' } }, c = A.computeOf({ availableKw: 1500, basis: 'measured' }, chips({ chipset: 'gb300', pod: { prices: { gb300: 4.5 } } }), site), e = c.economics;
  assert.equal(c.chosen.key, 'gb300'); assert.equal(c.chosen.why, 'this workspace’s chip'); assert.equal(c.chosen.units, 1); assert.equal(c.chosen.leftKw, 500);
  assert.equal(e.pricePerGpuHour, 4.5); assert.equal(e.priceBasis, 'workspace price'); assert.ok(/the workspace’s own price/.test(e.irrBasis)); assert.ok(e.irrPct > 0); assert.equal(e.gpus, 288);
  var q = A.computeOf({ availableKw: 1500, basis: 'measured' }, chips({ chipset: 'gb300', pod: { prices: { gb300: 4.5 }, costUsd: { gb300: 30000000 } } }), site).economics;
  assert.equal(q.capexUsd, 30000000); assert.equal(q.capexBasis, 'entered'); assert.ok(q.irrPct < e.irrPct); assert.ok(q.notes.some(function (n) { return /this workspace’s own figure for the pod/.test(n); }));
  /* a site short of the connection carries no pod, and the upgrade to ask for is the 1,000 kW the named chip's pod needs */
  var r = A.assess({ address: { state: 'AZ', zip: '85201' }, serviceCapacityKw: 600, existingPeakKw: 0 }, { config: chips({ chipset: 'gb300' }), now: NOW });
  assert.equal(r.compute.fits, false); assert.equal(r.upgradeAdvice.unit, 'gb300'); assert.equal(r.upgradeAdvice.needKw, 1000); assert.equal(r.upgradeAdvice.shortKw, 400); assert.ok(/carries no pod today\. A 600 kW GB300 NVL72 pod needs 1,000 kW free/.test(r.upgradeAdvice.words));
  var p = A.assess({ address: { state: 'AZ', zip: '85201' }, serviceCapacityKw: 1500, existingPeakKw: 0 }, { config: chips({ chipset: 'gb300' }), now: NOW });
  assert.equal(p.pairing.leftKw, 500); assert.ok(/Beside the 600 kW GB300 NVL72 pod/.test(p.pairing.words)); assert.equal(p.recommend.fits[0].size, '600 kW GB300 NVL72');
});
test('C05 the readiness, the verifications and the maker’s own questions follow the pod: no water, two routes, the footprint and weight, the supply, the transformer, and what is on file of what the maker asks', function () {
  var site = { address: { line1: '1812 E 1st St', city: 'Chandler', state: 'AZ', zip: '85201' }, serviceCapacityKw: 1000, existingPeakKw: 0, powerPricePerKwh: 0.09 };
  var r = A.assess(site, { config: chips({ chipset: 'gb300' }), now: NOW });
  function item(k) { var hit = null; r.readiness.sections.forEach(function (s) { s.items.forEach(function (i) { if (i.key === k) hit = i; }); }); return hit; }
  assert.equal(item('physical-cooling').state, 'screened'); assert.equal(item('physical-cooling').source, 'Pod specification'); assert.ok(/no water supply or discharge/.test(item('physical-cooling').words));
  assert.equal(item('conn-diversity').state, 'open'); assert.ok(/two carriers, or one carrier with a physically separate second route/.test(item('conn-diversity').words));
  assert.ok(/20 × 8 ft on a pad of at least 21 × 9 ft, 17 metric tons in service/.test(item('physical-area').words)); assert.ok(/415Y\/240 V/.test(item('power-oneline').words) && /confirm which/.test(item('power-oneline').words));
  assert.ok(/17 metric tons in service on four corners of 6 to 9 tons each/.test(item('physical-geotech').words)); assert.ok(/20 ft tall/.test(item('zoning-setbacks').words)); assert.ok(/10 Gbps at least and prefers 100 Gbps/.test(item('conn-bandwidth').words));
  assert.ok(/two 20 ft container sections/.test(item('physical-access').words)); assert.ok(/No transformer size is on file/.test(item('power-protection').words));
  assert.ok(r.compute.thermal.derates); assert.ok(r.verify.some(function (v) { return v.key === 'pod-ambient' && /39\.4 °C/.test(v.label); })); assert.ok(r.verify.some(function (v) { return v.key === 'pod-routes'; }));
  assert.equal(r.verify[0].key, 'pod-transformer'); assert.ok(/asks for 1,250 kVA or more, and none is on file/.test(r.verify[0].label)); assert.ok(r.compute.requirements.length >= 7);
  /* the maker's twelve questions, against the record: read, never invented */
  var k = r.compute.asks, by = {}; k.list.forEach(function (q) { by[q.key] = q; }); assert.equal(k.of, 12); assert.equal(k.onFile + k.screened + k.missing, 12);
  assert.equal(by['power-price'].state, 'on-file'); assert.ok(/\$0\.09 a kWh on the site record; demand, standing charge and minimum take are not/.test(by['power-price'].words));
  assert.equal(by.capacity.state, 'on-file'); assert.equal(by.timing.state, 'screened'); assert.equal(by.address.state, 'on-file'); assert.ok(/1812 E 1st St, Chandler, AZ, 85201/.test(by.address.words));
  ['facility-charge', 'pad', 'service', 'site-control', 'fibre', 'security', 'remote-hands', 'map'].forEach(function (q) { assert.equal(by[q].state, 'missing', q); });
  assert.ok(/3 of the 12 answers the pod’s maker asks for are on file, 1 more are screened from public data, 8 are missing/.test(k.words));
  /* a ceiling is screened, never on file; a site with nothing has nothing */
  var ceil = A.assess({ address: { state: 'OK', zip: '74834' }, transformerKva: 1500 }, { config: chips(), now: NOW }).compute.asks, cb = {}; ceil.list.forEach(function (q) { cb[q.key] = q; });
  assert.equal(cb.capacity.state, 'screened'); assert.equal(cb['power-price'].state, 'screened'); assert.equal(cb.service.state, 'screened'); assert.equal(cb.timing.state, 'missing');
  /* the RTX pod is not capped on the sheet: no ambient verification is invented for it */
  var x = A.assess({ address: { state: 'AZ', zip: '85201' }, serviceCapacityKw: 1000, existingPeakKw: 0 }, { config: chips(), now: NOW }); assert.ok(!x.verify.some(function (v) { return v.key === 'pod-ambient'; }));
  /* the register's row carries the chips and the tally, not the requirements or the list */
  var row = A.listView({ result: r }, site, { config: chips({ chipset: 'gb300' }) });
  assert.equal(row.compute.requirements, undefined); assert.equal(row.compute.asks.list, undefined); assert.equal(row.compute.asks.of, 12); assert.equal(row.compute.shelf.length, 4); assert.equal(row.stale, false);
});
test('C06 through the door: a workspace on the chip basis is run and stored by chip, and an upgrade request names a pod configuration, never a unit of the other shelf', async function () {
  var w = world({ billing: { portfolioAssessment: { compute: { basis: 'chips' } } } });
  await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  var a = w.site('s1').assessment.result; assert.equal(a.compute.byChip, true); assert.equal(a.compute.chosen.key, 'rtx6000'); assert.equal(a.compute.chosen.units, 1); assert.equal(a.compute.pod.maker, 'Runware'); assert.equal(a.compute.asks.of, 12);
  assert.equal(w.site('s2').assessment.result.compute.fits, false);
  var up = await w.post({ action: 'assess-upgrade', site: 's2', unit: 'gb300' }); assert.equal(w.site('s2').assessment.upgrade.targetKw, 1040);   /* 120 kW limit, 80 free: 1,000 short by 920 */
  assert.equal(w.site('s2').assessment.result.upgrade.compute.label, '600 kW GB300 NVL72'); assert.ok(up);
  await rejects(w.post({ action: 'assess-upgrade', site: 's2', unit: 'm350' }), 400, /not a unit on the compute shelf/);
});

/* ── SPACE ON THE LOT (2026-11-21, Tommy: "We need to have a space analysis on the sites as well based on the parcel") ── */
var SP = require('../../api/_lib/portfolio/assess-space'), ST = require('../../api/_lib/portfolio/structures'), CCt = require('../../api/_lib/compute-contract');
test('S01 the lot is measured: its area, the buildings on it, and what is clear of the lot line and of them, in the lot’s own orientation; only a summary is kept', function () {
  var m = SP.measure(LOT, { ok: true, list: [{ ring: STORE }], source: 'FEMA USA Structures' });
  assert.equal(m.ok, true); assert.equal(m.lotSqFt, 150000); assert.deepStrictEqual(m.buildings, { read: true, count: 1, sqFt: 9600, source: 'FEMA USA Structures' }); assert.equal(m.openSqFt, 140400);
  assert.equal(m.setbackFt, 10); assert.equal(m.buildingClearFt, 10); assert.ok(m.clear.sqFt > 110000 && m.clear.sqFt < 140400, m.clear.sqFt);
  /* a lot turned 20° is measured square to itself: east of the store's clearance the whole depth is clear */
  assert.ok(m.clear.rect.wFt >= 300 && m.clear.rect.dFt >= 270, JSON.stringify(m.clear.rect)); assert.equal(m.ring, undefined); assert.ok(JSON.stringify(m).length < 900);
  assert.equal(SP.fitsIn(m, 50, 60), true); assert.equal(SP.fitsIn(m, 60, 50), true); assert.equal(SP.fitsIn(m, 600, 50), false); assert.equal(SP.fitsIn(null, 50, 60), null);
  /* a building takes its ground: the same lot covered by one building has nothing clear */
  var full = SP.measure(LOT, { ok: true, list: [{ ring: rectRing(5, 5, 490, 290) }], source: 'x' }); assert.equal(full.clear.rect, null); assert.equal(SP.fitsIn(full, 21, 9), false);
  /* buildings not read is said, never read as none */
  var nb = SP.measure(LOT, { ok: false, reason: 'FEMA USA Structures did not answer (timeout)' }); assert.equal(nb.buildings.read, false); assert.ok(/did not answer/.test(nb.buildings.reason)); assert.equal(nb.openSqFt, 150000);
  /* the workspace's own assumptions move it; a lot with no outline is an answer, not a throw */
  assert.ok(SP.measure(LOT, null, { setbackFt: 50 }).clear.sqFt < SP.measure(LOT, null, { setbackFt: 10 }).clear.sqFt);
  assert.equal(SP.measure([[1, 2]], null).ok, false); assert.equal(SP.measure([[1, 2], [3, 4], [5, 6]], null).ok, false);
});
test('S02 the pad each unit needs is its maker’s own figure: the pod’s 21 × 9 ft, the container and its coolers on 50 × 60 ft, the skid; a unit with none is judged against the container’s as an upper bound', function () {
  assert.deepStrictEqual(CCt.PARTNER.brief.site.footprintFt, { w: 50, d: 60 }); assert.equal(CCt.PARTNER.brief.capital, undefined); assert.equal(CCt.PARTNER.brief.revenue, undefined);
  var plain = A.configOf(null), chip = chips();
  function need(kw, cfg) { return SP.computeNeed(A.computeOf({ availableKw: kw, basis: 'measured' }, cfg, {})); }
  assert.deepStrictEqual(need(1500, plain).pad, { wFt: 50, dFt: 60 }); assert.equal(need(1500, plain).basis, 'maker'); assert.deepStrictEqual(need(3700, plain).pad, { wFt: 150, dFt: 60 });
  assert.deepStrictEqual(need(90, plain).pad, { wFt: 28, dFt: 7.25 }); assert.equal(need(500, plain).basis, 'upper-bound'); assert.ok(/No footprint is on file for a 350 kW unit/.test(need(500, plain).words));
  assert.deepStrictEqual(need(1000, chip).pad, { wFt: 9, dFt: 21 }); assert.deepStrictEqual(need(2000, chip).pad, { wFt: 24.6, dFt: 21 }); assert.equal(need(500, chip), null); assert.equal(need(50, plain), null);
  assert.equal(plain.space, undefined); assert.deepStrictEqual(A.configOf({ portfolioAssessment: { space: { setbackFt: 25, buildingClearFt: 999 } } }).space, { setbackFt: 25 });
});
test('S06 a lot with no parcel says WHY: no public layer here, and whether the licensed source was asked, is off, or is not on the plan', function () {
  var DR = require('../../api/_lib/portfolio/assess-door'), now = '2026-11-23T00:00:00.000Z';
  var off = DR.parcelOf({ status: 200, body: { ok: false, reason: 'no parcel record here', tried: [], licensed: 'not-configured' } }, now);
  assert.ok(off.ok === false && /no public parcel layer covers this point/.test(off.reason) && /licensed parcel source is not switched on/.test(off.reason), off.reason);
  var plan = DR.parcelOf({ status: 200, body: { ok: false, reason: 'no parcel record here', tried: [], licensed: 'not-on-plan' } }, now);
  assert.ok(/not on this workspace’s plan/.test(plan.reason), plan.reason);
  var asked = DR.parcelOf({ status: 200, body: { ok: false, reason: 'no parcel record here', tried: ['regrid', 'maricopa'], licensed: 'asked', note: 'maricopa timed out' } }, now);
  assert.ok(/public parcel layer here \(maricopa\) has none/.test(asked.reason) && /licensed parcel source has none either/.test(asked.reason) && /maricopa timed out/.test(asked.reason), asked.reason);
  /* and the space answer carries it to the register, as "No parcel record: …" */
  var sp = require('../../api/_lib/portfolio/assess-space').spaceOf(off, {});
  assert.ok(sp.ok === false && sp.measured === false && /^No parcel record: no public parcel layer/.test(sp.words), sp.words);
});

test('S03 the answer carries the space: the lot, the buildings, the clear ground and whether the compute unit’s pad fits; the battery and the dispensers are said not to be judged; the checklist and the verifications follow', function () {
  var site = { address: { state: 'OK', zip: '74834' }, serviceCapacityKw: 1500 };
  var parcel = { ok: true, acres: 3.44, zoning: 'C-3', at: NOW, space: SP.measure(LOT, { ok: true, list: [{ ring: STORE }], source: 'FEMA USA Structures' }) };
  var r = A.assess(site, { parcel: parcel, now: NOW }), sp = r.space;
  assert.equal(sp.measured, true); assert.equal(sp.lotSqFt, 150000); assert.equal(sp.buildings.coveragePct, 6); assert.equal(sp.uses.compute.fits, true); assert.equal(sp.uses.compute.lotPct, 2);
  assert.ok(/A lot of 150,000 sq ft \(3\.44 acres\), 1 building on 9,600 sq ft \(6% of it\)\. Clear of the lot line by 10 ft and of the buildings by 10 ft/.test(sp.words));
  assert.equal(sp.uses.bess.fits, null); assert.ok(/not on file, so it is not judged/.test(sp.uses.bess.words)); assert.equal(sp.uses.supercharger.stalls, 8); assert.equal(sp.uses.supercharger.fits, null);
  assert.ok(sp.notes.some(function (n) { return /Paving, parking stalls, drive aisles/.test(n); })); assert.ok(sp.notes.some(function (n) { return /assumptions, not the jurisdiction’s rule/.test(n); }));
  function item(res, k) { var hit = null; res.readiness.sections.forEach(function (s) { s.items.forEach(function (i) { if (i.key === k) hit = i; }); }); return hit; }
  assert.equal(item(r, 'physical-area').state, 'screened'); assert.equal(item(r, 'physical-area').source, 'Parcel record and building footprints'); assert.ok(/largest rectangle about/.test(item(r, 'physical-expansion').words));
  /* a lot the container does not fit on: said, the checklist item stays open, and the verification leads */
  var tight = { ok: true, acres: 0.1, at: NOW, space: SP.measure(rectRing(0, 0, 70, 60), { ok: true, list: [], source: 'FEMA USA Structures' }) }, t = A.assess(site, { parcel: tight, now: NOW });
  assert.equal(t.space.uses.compute.fits, false); assert.ok(/No clear rectangle that size is on the record \(the largest is about 48 × 36 ft\)/.test(t.space.uses.compute.words)); assert.equal(item(t, 'physical-area').state, 'open'); assert.equal(t.verify[0].key, 'space');
  /* buildings not read: judged on the lot line alone, and said to be an upper bound */
  var nb = A.assess(site, { parcel: { ok: true, acres: 3.44, at: NOW, space: SP.measure(LOT, { ok: false, reason: 'FEMA USA Structures did not answer (timeout)' }) }, now: NOW });
  assert.equal(nb.space.uses.compute.fits, true); assert.equal(nb.space.uses.compute.upperBound, true); assert.ok(/judged without the buildings/.test(nb.space.uses.compute.words)); assert.ok(nb.space.notes.some(function (n) { return /upper bound/.test(n); }));
  /* a parcel read before the lot was measured: its area and no judgement; no parcel: said */
  var old = A.assess(site, { parcel: { ok: true, acres: 3.44, at: NOW }, now: NOW }); assert.equal(old.space.measured, false); assert.equal(old.space.uses.compute.fits, null); assert.ok(old.verify.some(function (v) { return v.key === 'space-read'; }));
  assert.equal(A.assess(site, { now: NOW }).space.ok, false);
  /* the register's row keeps the verdict and drops the notes; an answer made before this change is not stale for it */
  var row = A.listView({ result: r, parcel: parcel }, site, {}); assert.equal(row.space.notes, undefined); assert.deepStrictEqual(Object.keys(row.space.uses), ['compute']); assert.equal(row.space.uses.compute.fits, true); assert.equal(row.stale, false);
});
test('S04 the buildings are read from the public structures service for the lot’s own box, the ones whose middle is on the lot kept; a service that does not answer is said', async function () {
  var seen = null, far = rectRing(900, 900, 50, 50);
  function esri(ring) { return { attributes: { SQFEET: 9600 }, geometry: { rings: [ring.concat([ring[0]]).map(function (p) { return [p[1], p[0]]; })] } }; }
  var ok = await ST.find(LOT, function (u) { seen = u; return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ features: [esri(STORE), esri(far)] }); } }); });
  assert.equal(ok.ok, true); assert.equal(ok.list.length, 1); assert.equal(ok.list[0].sqFt, 9600); assert.equal(ok.source, 'FEMA USA Structures');
  assert.ok(/USA_Structures_View/.test(seen)); assert.ok(!/resultRecordCount/.test(seen)); assert.ok(/geometryType=esriGeometryEnvelope/.test(seen));
  var down = await ST.find(LOT, function () { return Promise.resolve({ ok: false, status: 503 }); }); assert.equal(down.ok, false); assert.ok(/did not answer \(status 503\)/.test(down.reason));
  var refused = await ST.find(LOT, function () { return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ error: { code: 400 } }); } }); }); assert.equal(refused.ok, false);
  assert.equal((await ST.find([[1, 2]], function () { throw new Error('never asked'); })).ok, false);
});
test('S05 through the door: the lot alone is read again for a site already screened, without the grid screen; a lookup that fails never replaces a parcel on file; a viewer is refused', async function () {
  var w = world();
  var none = await w.post({ action: 'assess-space', ids: ['s1', 'gone'] }); assert.deepStrictEqual(none.skipped, ['s1']); assert.deepStrictEqual(none.missing, ['gone']); assert.equal(none.read, 0); assert.ok(/not located yet/.test(none.note));
  /* a site screened before the lot was measured */
  var d = w.site('s1'); d.assessment = { screen: { complete: true, at: NOW, located: { usable: true, lat: 35.7, lng: -96.88 } }, parcel: { ok: true, acres: 3.46, zoning: 'C-3', at: NOW } };
  var r = await w.post({ action: 'assess-space', site: 's1' });
  assert.equal(r.measured, 1); assert.equal(w.calls.atlas, 0); assert.equal(w.calls.parcel, 1); assert.deepStrictEqual(w.calls.parcelBody, { lat: 35.7, lng: -96.88, near: true }); assert.equal(w.calls.structures, 1);
  var a = w.site('s1').assessment; assert.equal(a.parcel.space.lotSqFt, 150000); assert.equal(a.result.space.uses.compute.fits, true); assert.equal(w.audits('sitecrm-assess-space').length, 1); assert.equal(w.site('s1').revision, 2);
  /* the structures service down: measured on the lot line, said */
  var w2 = world({ structuresDown: true }); w2.site('s1').assessment = { screen: { complete: true, at: NOW, located: { usable: true, lat: 35.7, lng: -96.88 } } };
  await w2.post({ action: 'assess-space', site: 's1' }); assert.equal(w2.site('s1').assessment.parcel.space.buildings.read, false); assert.equal(w2.site('s1').assessment.result.space.uses.compute.upperBound, true);
  /* the parcel lookup misses: the parcel on file stays */
  var w3 = world({ parcelMiss: true }); w3.site('s1').assessment = { screen: { complete: true, at: NOW, located: { usable: true, lat: 35.7, lng: -96.88 } }, parcel: { ok: true, acres: 3.46, at: NOW } };
  var m = await w3.post({ action: 'assess-space', site: 's1' }); assert.equal(m.measured, 0); assert.equal(w3.site('s1').assessment.parcel.acres, 3.46);
  await rejects(w.post({ action: 'assess-space', site: 's1' }, { canEdit: false }), 403);
});

/* ── THE PARTNER'S FIGURES AS WRITTEN, and THE SPACE SCORE (2026-11-21, Tommy: "add that as something we can look at and
   score in the portfolio … use these numbers to update the logic and engine for IRR calculation on compute").
   The figures below are STAND-INS: the partner's own are the workspace's settings and are never in the repository. ── */
function written(extra, ref) {
  return A.configOf({ portfolioAssessment: { compute: Object.assign({ basis: 'partner', termMonths: 72, pue: 1.1, reference: Object.assign({ chipset: 'gb300', unit: { label: 'Stand-in container', capexUsd: 30000000, gpus: 300, itKw: 700, sitePowerKw: 1000, racks: 5 },
    pricePerGpuHour: 6, priceChangePctYear: -10, insurancePctOfCapitalYear: 1, fixedUsdYear: 30000, uptimePct: 100, residualPct: 0, leanOperating: true, electricityEscalationPct: 0, electricityPerKwh: 0.1, statedIrrPct: 30, statedPaybackYears: 2.5, source: 'a stand-in brief' }, ref || {}) }, extra || {}) } });
}
test('W01 the partner’s figures as written run the partner basis: the unit as sold on the site power it asks for, the price falling each year, its fee off gross, only the lines its model counts, and no value at the end', function () {
  var cfg = written(), site = { address: { state: 'OK', zip: '74834' } }, c = A.computeOf({ availableKw: 1000, basis: 'measured' }, cfg, site), e = c.economics;
  /* the shelf's top unit is the partner's: 700 kW of IT on the 1,000 kW it asks for; the Nano sizes under it stay */
  assert.deepStrictEqual(c.shelf.map(function (u) { return [u.key, u.itKw, u.meterKw]; }), [['m75', 75, 83], ['m150', 150, 165], ['m350', 350, 385], ['m500', 500, 550], ['m1000', 700, 1000]]);
  assert.equal(c.chosen.key, 'm1000'); assert.equal(c.chosen.klass, 'micro'); assert.ok(/700 kW of IT \(1,000 kW of site power, as the partner’s unit asks\)/.test(c.words));
  assert.ok(e.ok); assert.equal(e.written, true); assert.equal(e.gpus, 300); assert.equal(e.capexUsd, 30000000); assert.equal(e.pricePerGpuHour, 6); assert.equal(e.priceChangePctYear, -10);
  var pf = e.proforma; near(pf.revenuePerYear, 300 * 6 * 8760, 1); near(pf.revenueLastYear, 300 * 6 * 8760 * Math.pow(0.9, 5), 1); near(pf.partnerFeePerYear, 300 * 6 * 8760 * 0.1, 1);
  near(pf.otherOperatingPerYear, 0.01 * 30000000 + 30000, 12); assert.equal(pf.utilityBasis, 'site'); near(pf.asStated.utilityPerYear, 700 * 1.1 * 8760 * 0.1, 1);
  /* both conventions, the same cash: monthly reads higher than year-end, and the year-end figure is the yearly sums’ own IRR */
  assert.ok(e.irrPct > e.irrYearEndPct && e.irrYearEndPct > 0, e.irrPct + ' / ' + e.irrYearEndPct);
  var cash = [], y1 = 300 * 6 * 8760; for (var y = 0; y < 6; y++) cash.push(y1 * Math.pow(0.9, y) * 0.9 - 700 * 1.1 * 8760 * 0.1 - 330000);
  var npv = -30000000; cash.forEach(function (v, i) { npv += v / Math.pow(1 + pf.stated.engineYearEndPct / 100, i + 1); }); assert.ok(Math.abs(npv) < 30000, 'year-end IRR on the stated power price: npv ' + npv);
  assert.ok(e.notes.some(function (n) { return /as written in its own brief \(a stand-in brief\), modeled and unverified/.test(n); })); assert.ok(e.notes.some(function (n) { return /falling 10% each year after/.test(n); }));
  assert.ok(e.notes.some(function (n) { return /timing alone: the cash is identical/.test(n); })); assert.ok(e.notes.some(function (n) { return /own brief states 30% and a 2\.5-year payback/.test(n); }));
  /* a Nano pod is the unit by its IT load, said; an incomplete record is no record: the megawatt reference stands */
  var n = A.computeOf({ availableKw: 400, basis: 'measured' }, cfg, site); assert.equal(n.chosen.key, 'm350'); assert.equal(n.economics.gpus, 150); assert.equal(n.economics.capexUsd, 15000000); assert.ok(n.economics.notes.some(function (x) { return /scaled by its IT load \(× 0\.5\)/.test(x); }));
  var half = written(null, { pricePerGpuHour: null }); assert.equal(A.computeOf({ availableKw: 1500, basis: 'measured' }, half, site).economics.written, undefined); assert.equal(A.computeOf({ availableKw: 1500, basis: 'measured' }, half, site).chosen.itKw, 1000);
  /* a workspace not on the partner basis never reads it, and no figure of the partner's brief is in core */
  assert.equal(A.computeOf({ availableKw: 1500, basis: 'measured' }, A.configOf({ portfolioAssessment: { compute: { reference: written().compute.reference } } }), site).economics.basis, 'spot');
  assert.equal(CCt.PARTNER.brief.capital, undefined); assert.equal(written().compute.reference.unit.capexUsd, 30000000);
});
test('W02 the contract engine carries a price that falls each contract year, to 30% a year', function () {
  function rev(esc) { var o = CCt.contractCase({ chipset: 'gb300', units: 1, unit: { label: 'u', kw: 800, itKw: 700, gpus: 300, costUsd: 30000000 }, contract: { termMonths: 36, pricePerGpuHour: 6, escalatorPct: esc, partner: false }, site: { route: 'own' }, operating: { uptime: 1 } }, {}); return o.lines.map(function (y) { return y.revenue; }); }
  var f = rev(-15); near(f[1] / f[0], 0.85, 0.0001); near(f[2] / f[0], 0.7225, 0.0001); var g = rev(-30); near(g[1] / g[0], 0.7, 0.0001); var out = rev(-40); near(out[1] / out[0], 1, 0.0001);
});
test('W03 the space score: 60 and up fits, rising with the clear ground to 100; under 40 does not fit, by how near the largest rectangle comes; an upper bound is held at 70; not judged is no score', function () {
  var site = { address: { state: 'OK', zip: '74834' }, serviceCapacityKw: 1500 };
  function scoreFor(ring, built) { return A.assess(site, { parcel: { ok: true, acres: 1, at: NOW, space: SP.measure(ring, built) }, now: NOW }).space.score; }
  var big = scoreFor(LOT, { ok: true, list: [{ ring: STORE }], source: 'F' }); assert.equal(big.points, 100); assert.equal(big.grade, 'Ample'); assert.equal(big.upperBound, false);
  var mid = scoreFor(rectRing(0, 0, 120, 100), { ok: true, list: [], source: 'F' }); assert.ok(mid.points >= 66 && mid.points <= 69, mid.points); assert.equal(mid.grade, 'Fits'); assert.ok(/pads’ worth of clear ground/.test(mid.words));
  var no = scoreFor(rectRing(0, 0, 70, 60), { ok: true, list: [], source: 'F' }); assert.ok(no.points >= 20 && no.points < 40, no.points); assert.equal(no.grade, 'No room'); assert.ok(/the largest covers \d+% of it/.test(no.words));
  var ub = scoreFor(LOT, { ok: false, reason: 'down' }); assert.equal(ub.points, 70); assert.equal(ub.upperBound, true); assert.ok(/held at 70 because the judgement is an upper bound/.test(ub.words));
  assert.equal(A.assess(site, { parcel: { ok: true, acres: 1, at: NOW }, now: NOW }).space.score, undefined); assert.equal(SP.scoreOf(null, { sqFt: 3000 }, null, false), null);
  /* the register's row keeps the score, so the list sorts on it */
  var p = { ok: true, acres: 1, at: NOW, space: SP.measure(LOT, { ok: true, list: [{ ring: STORE }], source: 'F' }) }, row = A.listView({ result: A.assess(site, { parcel: p, now: NOW }), parcel: p }, site, {});
  assert.equal(row.space.score.points, 100); assert.equal(row.space.uses.compute.fits, true);
});

/* ── THE SOLUTIONS (2026-11-21, Tommy: "we should show a runware system set up and a lightsmith energy and an armada …
   we should be able to select that based on the site") ── */
test('V01 every solution is sized on the site by its own rule and shown side by side: the pod by chip, the partner’s container, the one published Armada unit, and the units by size', function () {
  assert.deepStrictEqual(A.SOLUTIONS.map(function (s) { return s.key; }), ['runware', 'lightsmith', 'armada', 'omega']); assert.equal(A.ARMADA.itKw, 1770); assert.deepStrictEqual(A.ARMADA.footprintFt, { w: 119, d: 45 });
  function at(kw, ctx) { return A.assess({ address: { state: 'OK', zip: '74834' }, serviceCapacityKw: kw, existingPeakKw: 0 }, Object.assign({ now: NOW }, ctx || {})); }
  var small = at(400).solutions, by = {}; small.list.forEach(function (x) { by[x.key] = x; });
  assert.equal(by.runware.fits, false); assert.equal(by.runware.needKw, 1000); assert.equal(by.armada.fits, false); assert.equal(by.armada.needKw, 2124); assert.equal(by.lightsmith.fits, true); assert.equal(by.omega.fits, true); assert.equal(by.omega.size, '150 kW');
  assert.equal(small.picked, 'omega'); assert.equal(small.isDefault, true); assert.ok(/2 of the 4 solutions fit this site’s power/.test(small.words) && /not like for like/.test(small.words));
  var big = at(2500), bb = {}; big.solutions.list.forEach(function (x) { bb[x.key] = x; });
  assert.ok(big.solutions.list.every(function (x) { return x.fits; })); assert.equal(bb.runware.size, '2 × 430 kW RTX PRO 6000'); assert.equal(bb.runware.gpus, 864); assert.equal(bb.armada.size, '1.77 MW'); assert.equal(bb.lightsmith.priceBasis, 'partner ref'); assert.equal(bb.omega.picked, true);
  assert.deepStrictEqual(bb.runware.chips.map(function (c) { return c.key; }).sort(), ['gb300', 'rtx6000', 'vr-maxp', 'vr-maxq']); assert.ok(bb.armada.irrPct != null && bb.armada.capexBasis === 'estimate');
  /* the row in use is the site's own compute answer, not a second run of it */
  assert.equal(bb.omega.irrPct, big.compute.economics.irrPct); assert.equal(bb.omega.size, '2 × 1 MW');
  /* the workspace's own basis is the default */
  assert.equal(at(2500, { config: chips() }).solutions.picked, 'runware'); assert.equal(at(2500, { config: A.configOf({ portfolioAssessment: { compute: { basis: 'partner' } } }) }).solutions.picked, 'lightsmith');
});
test('V02 a site’s pick makes that solution its compute answer: the unit, the return, the space and the upgrade follow it; a chip is picked for the pod alone; the hash moves so a stored answer reads stale', function () {
  var site = { address: { state: 'OK', zip: '74834' }, serviceCapacityKw: 2500, existingPeakKw: 0 }, parcel = { ok: true, acres: 3.44, at: NOW, space: SP.measure(LOT, { ok: true, list: [{ ring: STORE }], source: 'F' }) };
  var a = A.assess(site, { now: NOW, parcel: parcel, solution: A.solutionChange({ solution: 'armada' }, { by: 'pat', now: NOW }) });
  assert.equal(a.compute.chosen.key, 'a1770'); assert.equal(a.compute.chosen.meterKw, 2124); assert.equal(a.solutions.picked, 'armada'); assert.equal(a.solutions.isDefault, false); assert.deepStrictEqual(a.solutions.pickedBy, { by: 'pat', at: NOW });
  assert.ok(/Armada Leviathan as published \(armada\.ai\/product\/leviathan\)/.test(a.compute.economics.notes[0]) && /Its chips and its price are not on file/.test(a.compute.economics.notes[0]));
  assert.deepStrictEqual(a.space.uses.compute.needFt, { wFt: 119, dFt: 45 }); assert.equal(a.space.uses.compute.fits, true); assert.ok(/Armada’s published figure/.test(a.space.uses.compute.words));
  var r = A.assess(site, { now: NOW, solution: A.solutionChange({ solution: 'runware', chip: 'gb300' }, {}) });
  assert.equal(r.compute.byChip, true); assert.equal(r.compute.chosen.key, 'gb300'); assert.equal(r.compute.chosen.why, 'the chip picked for this site'); assert.equal(r.compute.chosen.units, 2); assert.equal(r.compute.asks.of, 12);
  var l = A.assess(site, { now: NOW, solution: { key: 'lightsmith' } }); assert.equal(l.compute.economics.basis, 'partner'); assert.equal(l.solutions.picked, 'lightsmith');
  /* the pick is validated, and default withdraws it */
  assert.equal(A.solutionChange({ solution: 'default' }, {}), null); assert.equal(A.solutionChange({ solution: '' }, {}), null);
  assert.throws(function () { A.solutionChange({ solution: 'acme' }, {}); }, /A solution is one of runware, lightsmith, armada, omega/); assert.throws(function () { A.solutionChange({ solution: 'armada', chip: 'gb300' }, {}); }, /Only the pod is picked by chip/);
  assert.throws(function () { A.solutionChange({ solution: 'runware', chip: 'h100' }, {}); }, /A chip is one of/);
  assert.equal(A.assess(site, { now: NOW, solution: { key: 'acme' } }).solutions.picked, 'omega');
  var plain = A.assess(site, { now: NOW }); assert.notEqual(a.inputHash, plain.inputHash); assert.notEqual(r.inputHash, a.inputHash);
  assert.equal(A.listView({ result: plain }, site, {}).stale, false); assert.equal(A.listView({ result: plain, solution: { key: 'armada' } }, site, {}).stale, true);
  var row = A.listView({ result: a, parcel: parcel, solution: { key: 'armada' } }, site, {}); assert.equal(row.stale, false); assert.equal(row.solutions.picked, 'armada'); assert.equal(row.solutions.list.length, 4); assert.equal(row.solutions.list[0].about, undefined);
});
test('V03 through the door: a solution is picked for one site or many, stored with who and when, audited, and withdrawn by `default`; a viewer is refused', async function () {
  var w = world(); await w.post({ action: 'assess-run', ids: ['s1', 's2'] });
  var r = await w.post({ action: 'assess-solution', site: 's1', solution: 'runware', chip: 'gb300' });
  assert.equal(r.sites, 1); assert.ok(/1 site set to Runware Sonic Pod \(gb300\)/.test(r.note)); var a = w.site('s1').assessment;
  assert.deepStrictEqual(a.solution, { key: 'runware', chip: 'gb300', name: 'Runware Sonic Pod', by: PAT.email, at: NOW }); assert.equal(a.result.compute.chosen.key, 'gb300'); assert.equal(a.result.solutions.picked, 'runware'); assert.equal(w.site('s1').revision, 2);
  /* a later run keeps the pick */
  await w.post({ action: 'assess-run', ids: ['s1'] }); assert.equal(w.site('s1').assessment.result.compute.chosen.key, 'gb300');
  var many = await w.post({ action: 'assess-solution', ids: ['s1', 's2', 'gone'], solution: 'omega' }); assert.equal(many.sites, 2); assert.deepStrictEqual(many.missing, ['gone']); assert.equal(w.site('s2').assessment.solution.key, 'omega');
  var back = await w.post({ action: 'assess-solution', site: 's1', solution: 'default' }); assert.ok(/back on the workspace’s own solution/.test(back.note)); assert.equal(w.site('s1').assessment.solution, undefined); assert.equal(w.site('s1').assessment.result.compute.chosen.key, 'm1000');
  var au = w.audits('sitecrm-assess-solution'); assert.equal(au.length, 4); assert.equal(au[0].to, 'runware:gb300'); assert.equal(au[3].from, 'omega'); assert.equal(au[3].to, null);
  await rejects(w.post({ action: 'assess-solution', site: 's1', solution: 'acme' }), 400, /A solution is one of/); await rejects(w.post({ action: 'assess-solution', site: 's1', solution: 'armada' }, { canEdit: false }), 403);
});

(async function () {
  for (var i = 0; i < queue.length; i++) {
    try { await queue[i][1](); passed++; console.log('PASS ' + queue[i][0]); }
    catch (e) { failed++; console.log('FAIL ' + queue[i][0] + '\n     ' + (e && e.stack || e)); }
  }
  console.log('site assessment: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
