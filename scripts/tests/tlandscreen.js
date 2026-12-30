/* scripts/tests/tlandscreen.js — the land desk's screen.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Stand-in terms only: the contract's own figures are never in the repository. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var LS = require('../_lib/land-screen');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; }
var TERMS = { contract: 'Stand-in capacity contract', zones: ['ZZA', 'ComEd'], maxIcapKw: 1234, leaseThrough: { COMED: '2099-05-31' }, caps: { COMED: 5000 } };
var BASE = { id: 'p1', address: '1 Test Rd', county: 'Will', state: 'IL', apn: '01-02', lat: 41.5, lng: -88.1, acres: 6, zoning: 'I-2', floodZone: 'X', utility: 'ComEd', substation: 'Test Sub', subLat: 41.505, subLng: -88.1, subKv: 34.5, owner: 'Test Land LLC', ownerMailing: 'PO Box 1', source: 'https://example.test/parcel' };
function row(o) { var r = {}; Object.keys(BASE).forEach(function (k) { r[k] = BASE[k]; }); Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; }); return r; }
var T = LS.cleanTerms(TERMS);

/* 1 a complete parcel inside the terms passes, at the terms' own per-site figure */
var p = LS.screenRow(row(), T);
ok(p.verdict === 'screen-pass' && p.zone === 'COMED' && p.zoneBasis === 'utility', 'pass, zone read off the utility');
ok(p.siteKw === 1234 && p.leaseThrough === '2099-05-31', 'the per-site maximum and the lease date are the terms file\'s');
ok(Math.abs(p.substationMiles - 0.35) < 0.02, 'distance to the substation in miles: ' + p.substationMiles);

/* 2 a blank is a blank: never defaulted, each one named */
var b = LS.screenRow(row({ acres: '', floodZone: '', owner: '', pjmZone: '', utility: 'Some Co-op' }), T);
ok(b.verdict === 'needs-facts' && b.missing.length === 4, 'four blanks, four names: ' + b.missing.join(' | '));
ok(/PJM zone/.test(b.missing.join()) && /acreage/.test(b.missing.join()) && /flood/.test(b.missing.join()) && /owner of record/.test(b.missing.join()), 'the missing facts are named');
ok(LS.screenRow(row({ ownerMailing: '' }), T).missing.join() === 'owner mailing address', 'an owner with no mailing address still needs one');
ok(LS.screenRow(row({ acres: '0' }), T).verdict === 'out', 'a recorded zero is a fact, not a blank');

/* 3 out, with the reason */
ok(/not one the contract buys in/.test(LS.screenRow(row({ pjmZone: 'PSEG' }), T).reasons.join()), 'a zone outside the terms');
ok(/under the 2 ac screen/.test(LS.screenRow(row({ acres: 1.2 }), T).reasons.join()), 'too small');
ok(/over the 1 mi screen/.test(LS.screenRow(row({ subLat: 41.6 }), T).reasons.join()), 'too far from the substation');
ok(/FEMA zone AE/.test(LS.screenRow(row({ floodZone: 'ae' }), T).reasons.join()), 'in the floodplain');
ok(LS.screenRow(row({ acres: 1.2 }), T).siteKw === 0, 'an out parcel carries no kW');

/* 4 the screening assumptions are the terms file's to change */
var wide = LS.cleanTerms({ zones: ['COMED'], screen: { minAcres: 1, maxSubstationMiles: 10 } });
ok(LS.screenRow(row({ acres: 1.2, subLat: 41.6 }), wide).verdict === 'screen-pass', 'a wider screen passes it');
ok(LS.cleanTerms({}).maxIcapKw === null && LS.cleanTerms({}).zones.length === 0, 'no terms, no figures invented');
ok(LS.screenRow(row(), LS.cleanTerms({})).siteKw === null, 'no per-site figure without terms');

/* 5 the zone map names only a zone's own company */
ok(LS.zoneOf({ utility: 'Appalachian Power' }).zone === 'AEP' && LS.zoneOf({ utility: 'Dominion Energy Virginia' }).zone === 'DOM', 'AEP and Dominion companies');
ok(LS.zoneOf({ utility: 'Northern Virginia Electric Cooperative' }).zone === '', 'a co-op inside a zone is not guessed');
ok(LS.zoneOf({ utility: 'ComEd', pjmZone: 'aep' }).basis === 'recorded', 'a recorded zone wins over the utility');

/* 6 ranking, the zone table and the files */
var res = LS.screen([row({ id: 'far', subLat: 41.512 }), row({ id: 'out', acres: 0.5 }), row({ id: 'near' }), row({ id: 'gap', owner: '' })], TERMS);
ok(res.rows.map(function (r) { return r.id; }).join() === 'near,far,gap,out', 'passes nearest first, then gaps, then out: ' + res.rows.map(function (r) { return r.id; }).join());
var z = res.zones[0];
ok(z.zone === 'COMED' && z.pass === 2 && z.passKw === 2468 && z.capKw === 5000 && z.needsFacts === 1 && z.out === 1, 'the zone table counts and carries the cap on file');
var md = LS.summary(res);
ok(/2 screen-pass, 1 needs-facts, 1 out/.test(md) && /not judged here/.test(md) && /Screening assumptions/.test(md) && !/qualified/i.test(md), 'the summary says what it is and never "qualified"');
var csv = LS.toCsv(res.rows), back = LS.parseCsv(csv);
ok(back.length === 4 && back[0].id === 'near' && back[3].reasons.indexOf('under the 2 ac screen') > 0, 'CSV round trip');
ok(LS.parseCsv('a,b\r\n"x, ""y""",2\r\n')[0].a === 'x, "y"', 'quoted cells');

/* 7 no counterparty's figures in the repository */
var src = fs.readFileSync(path.join(__dirname, '..', '_lib', 'land-screen.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'land-screen.js'), 'utf8');
ok(!/\$\s?\d|\b5,?000\s?kW\b|per UCAP/i.test(src), 'no price, no cap and no per-site figure in the source');

/* 8 usable ground (2026-12-29): asked only when the terms carry the threshold. A stand-in threshold, never the desk's
   own; the zones are the stand-in terms' above. */
var PLAIN = { zones: TERMS.zones }, USABLE = { zones: TERMS.zones, screen: { minUsableAcres: 0.4 } }, TU = LS.cleanTerms(USABLE);
/* 8a terms that do not carry it screen exactly as they did: the cells on the sheet change nothing and are not carried */
ok(!('minUsableAcres' in LS.cleanTerms(PLAIN).screen) && !('minUsableAcres' in LS.cleanTerms({ screen: { minUsableAcres: '' } }).screen) && TU.screen.minUsableAcres === 0.4, 'the threshold is on the terms only when the terms file carries it: a blank is not a threshold');
var cells = { usableAcres: 0.01, usableNote: 'a sentence', usableAt: '2026-01-05T00:00:00Z' };
var offRes = LS.screen([row(cells), row({ id: 'p2', usableAcres: '' })], PLAIN), offSame = LS.screen([row(), row({ id: 'p2' })], PLAIN);
ok(offRes.rows[0].verdict === 'screen-pass' && offRes.rows[1].verdict === 'screen-pass' && !('usableAcres' in offRes.rows[0]), 'without the threshold a tiny figure and a blank both pass, and no usable key rides the row');
ok(JSON.stringify(offRes) === JSON.stringify(offSame) && LS.toCsv(offRes.rows) === LS.toCsv(offSame.rows) && LS.summary(offRes) === LS.summary(offSame), 'the three files are the files of a sheet that never had the cells');
ok(LS.toCsv(offRes.rows).split('\n')[0] === LS.OUT_COLUMNS.join(',') && !/usable/i.test(JSON.stringify(offRes) + LS.toCsv(offRes.rows) + LS.summary(offRes)), 'and none of them mentions usable ground');
/* 8b with the threshold: a blank is a missing fact, named with how to get it */
var ub = LS.screenRow(row(), TU);
ok(ub.verdict === 'needs-facts' && ub.reasons.length === 0 && ub.missing.length === 1 && /^usable ground: .*not been measured/.test(ub.missing[0]) && /--space/.test(ub.missing[0]) && ub.usableAcres === null, 'a blank is needs-facts: ' + ub.missing.join(' | '));
/* 8c the lot's size never stands in for it */
var big = LS.screenRow(row({ acres: 500 }), TU);
ok(big.verdict === 'needs-facts' && big.acres === 500 && big.usableAcres === null && /usable ground/.test(big.missing.join()), 'a lot of any size with no usable figure still needs the fact');
/* 8d under the threshold is out, with the figure and the threshold */
var uo = LS.screenRow(row({ usableAcres: 0.39 }), TU);
ok(uo.verdict === 'out' && uo.reasons.length === 1 && /^0\.39 ac of usable ground is under the 0\.4 ac screen$/.test(uo.reasons[0]) && uo.siteKw === 0, 'under: ' + uo.reasons.join(' | '));
ok(LS.screenRow(row({ usableAcres: '0' }), TU).verdict === 'out' && /^0 ac of usable ground/.test(LS.screenRow(row({ usableAcres: '0' }), TU).reasons[0]), 'a measured zero is a fact: out, never a blank');
/* 8e at the threshold or over it is not out for that reason */
var at = LS.screenRow(row({ usableAcres: 0.4 }), TU), over = LS.screenRow(row({ usableAcres: '1.25' }), TU);
ok(at.verdict === 'screen-pass' && over.verdict === 'screen-pass' && at.missing.length === 0 && over.usableAcres === 1.25, 'at the threshold, and over it, passes');
/* 8f the lot-size screen is its own rule, still the terms file's to change */
var small = LS.screenRow(row({ acres: 1, usableAcres: 0.6 }), TU);
ok(small.verdict === 'out' && small.reasons.length === 1 && /^1 ac is under the 2 ac screen$/.test(small.reasons[0]), 'a small lot with enough clear ground is still out on the lot-size screen: ' + small.reasons.join(' | '));
ok(LS.screenRow(row({ acres: 1, usableAcres: 0.6 }), LS.cleanTerms({ zones: TERMS.zones, screen: { minAcres: 0.5, minUsableAcres: 0.4 } })).verdict === 'screen-pass', 'until the terms file lowers that screen');
/* 8g the figure, its sentence and its time are carried to the rows, the table and the summary, only when asked */
var onRes = LS.screen([row({ id: 'thin', usableAcres: 0.1 }), row({ id: 'none' }), row({ id: 'wide', usableAcres: 2.5, usableNote: 'a sentence, with a comma', usableAt: '2026-01-05T00:00:00Z' })], USABLE);
ok(onRes.rows.map(function (r) { return r.id + ':' + r.verdict; }).join() === 'wide:screen-pass,none:needs-facts,thin:out' && onRes.terms.screen.minUsableAcres === 0.4, 'pass, gap, out: ' + onRes.rows.map(function (r) { return r.id + ':' + r.verdict; }).join());
var onCsv = LS.toCsv(onRes.rows), head = onCsv.split('\n')[0].split(','), onBack = LS.parseCsv(onCsv);
ok(head.length === LS.OUT_COLUMNS.length + 3 && head.indexOf('usableAcres') === head.indexOf('acres') + 1 && head.indexOf('usableNote') === head.indexOf('powerAt') + 1 && head.indexOf('usableAt') === head.indexOf('usableNote') + 1, 'the table gains the three columns, the figure beside the acreage');
ok(onBack[0].usableAcres === '2.5' && onBack[0].usableNote === 'a sentence, with a comma' && onBack[0].usableAt === '2026-01-05T00:00:00Z' && onBack[1].usableAcres === '' && onBack[2].usableAcres === '0.1', 'and carries them; a blank stays a blank, never a zero');
var onMd = LS.summary(onRes);
ok(/Usable ground \(the desk’s assumption too\): at least 0\.4 ac clear of the lot line and of the buildings/.test(onMd) && /2 of 3 parcels carry a figure/.test(onMd) && /total acreage never stands in for it/.test(onMd) && !/qualified/i.test(onMd), 'the summary says the assumption where it is applied');
ok(/wide · screen-pass · \S+ · 6 ac · 2\.5 ac usable · /.test(onMd) && /none · needs-facts · \S+ · 6 ac · usable ground not measured · /.test(onMd) && /thin · out · .*0\.1 ac of usable ground is under the 0\.4 ac screen/.test(onMd), 'and each parcel\'s line says its figure, or that it has none');
/* 8h the sheet knows the three cells: the template, the rewrite and the intake's merge keep them */
ok(LS.IN_COLUMNS.slice(-3).join() === 'usableAcres,usableNote,usableAt' && LS.IN_COLUMNS.indexOf('powerAt') === LS.IN_COLUMNS.length - 4, 'the template ends with them, after the power check\'s day');
var sheet = LS.parseCsv(LS.toSheet([{ id: 'k1', usableAcres: 0.52, usableNote: 'clear, by the record', usableAt: '2026-01-05T00:00:00Z', mine: 'kept' }]));
ok(sheet[0].usableAcres === '0.52' && sheet[0].usableNote === 'clear, by the record' && sheet[0].mine === 'kept', 'a rewritten sheet keeps them, and a person\'s own column');
var merged = LS.merge([{ id: 'k1', apn: '9', state: 'IL', county: 'Will', usableAcres: '0.52', usableNote: 'n', usableAt: 't' }], [{ id: 'k1', apn: '9', state: 'IL', county: 'Will', acres: 3 }, { id: 'k2', apn: '8', state: 'IL', county: 'Will' }]);
ok(merged.rows.length === 2 && merged.rows[0].usableAcres === '0.52' && merged.rows[0].usableAt === 't' && merged.rows[0].acres === 3 && !merged.rows[1].usableAcres, 'an intake fills the row\'s blanks and leaves its lot figure; a new parcel arrives with none');
console.log('tlandscreen: ' + n + ' checks passed');
