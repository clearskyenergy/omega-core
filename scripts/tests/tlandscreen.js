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
console.log('tlandscreen: ' + n + ' checks passed');
