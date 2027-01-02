/* scripts/tests/tsitepackage.js — the Land desk's site package: what the drawing is asked to draw, what the owner pitch says, the files and the refusals.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Stand-ins only: a made-up site, made-up tenants, a made-up drawing. The real parties, their terms and their sites are files on the Mac.
   No network here. The sheets themselves are drawn by the editor's modules (teditorv2tenpct.js) and the layout is held by tcabinetfit.js. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
var ROOT = path.join(__dirname, '..', '..');
var SP = require('../_lib/site-package'), DK = require('../_lib/site-package-deck'), CLI = require('../site-package'), DRAW = require('../_lib/site-package-drawing');
var HA = require('../_lib/host-agreement'), PPTX = require('../../api/_lib/pptx.js');
var JSZip = require('../../vendor/screening-jszip.min.js');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; } function eq(a, b, m) { assert.deepStrictEqual(a, b, m); n++; }
/* a run that stops before its last line has not passed, whatever code it stops with */
var done = false; process.on('exit', function (code) { if (!done && code === 0) { console.error('tsitepackage stopped before its end'); process.exitCode = 1; } });
function refused(fn, re, m) { var e = null; try { fn(); } catch (x) { e = x; } ok(e && e.refused === true && re.test(e.message), m + (e ? ' (' + e.message + ')' : ' (nothing was refused)')); }
function has(list, re) { return list.some(function (x) { return re.test(x); }); }
/* every number a text carries, as a number: 2,000 is 2000 and 00001 is 1 */
function nums(v) { return (String(v).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(function (x) { return Number(x.replace(/,/g, '')); }); }
function strays(words, inputs) { var known = {}; nums(inputs).forEach(function (x) { known[x] = 1; }); return nums(words.join('\n')).filter(function (x) { return !known[x]; }); }

var SITE = { id: 'yard-1', name: 'Sample yard', address: '100 Sample Rd, Exampleton, ZZ 00001', lat: 41.5, lon: -88.25, acres: 3.5, owner: 'EXAMPLE HOLDINGS LLC', utility: 'Example Power', substation: 'Example Sub' };
var TENANTS = { tenants: [
  { key: 'acme', name: 'Acme Storage Partners', legalName: 'Acme Storage Partners LLC', attn: 'Pat Example', email: 'pat@acme.example', phone: '555 010 2000', web: 'acme.example' },
  { key: 'bare', name: 'Bare Co' }, { key: 'nameless', name: ' ' }] };
var SHEETS = [['CO 0.0', 'COVER SHEET', true], ['GN 0.1', 'GENERAL NOTES', false], ['EE 1.0', 'SITE LAYOUT', true], ['EE 1.1', 'BESS LAYOUT', true], ['EE 1.2', 'AC SINGLE LINE DIAGRAM', false], ['EE 1.3', 'AC THREE LINE DIAGRAM', false], ['DS 1.0', 'TECHNICAL SPECIFICATION SHEET', false]];
var UNITS = [['bess', 'BESS', 20, 8], ['transformer', 'XFMR-1', 8, 6], ['disco', 'AC disc', 3, 2], ['panel', 'Switchgear', 10, 4], ['meter', 'Meter', 2, 1.5], ['poi', 'POI', 4, 4]];
/* whose photograph a sheet prints, in the sheet's own words: the cover's in capitals, the two layouts' as the aerial module credits the detailed photo */
var NATIONAL = 'U.S. GEOLOGICAL SURVEY, THE NATIONAL MAP. PUBLIC DOMAIN.', DETAILED = 'Esri World Imagery. (c) Esri and its data providers.';
var CREDITS = { 'CO 0.0': NATIONAL, 'EE 1.0': DETAILED, 'EE 1.1': DETAILED };
/* a drawing's own summary, as scripts/_lib/site-package-drawing.js hands it back */
function summary(facts, more) {
  return Object.assign({ size: 'ANSI D', sheets: SHEETS.map(function (r) { return { number: r[0], title: r[1], wantsPhoto: r[2], photo: r[2], credit: CREDITS[r[0]] || '', text: { n: 100, over: [], struck: [], out: [] } }; }),
    facts: Object.assign({ kw: 1000, kwh: 4000, hours: 4, bessCount: 16, equipCount: 21, footSqFt: 273, lotAcres: 3.52 }, facts || {}),
    units: UNITS.map(function (u) { return { key: u[0], label: u[1], count: 1, w: u[2], h: u[3], same: true }; }),
    lots: [{ apn: 'TEST-LOT-1', source: 'the parcel record at the point (Stand-in County, ZZ)' }], lot: { byNumber: false, missing: [], left: [], acres: 3.5, nearest: false, nearestFt: null },
    buildings: { read: true, count: 1, given: false }, hazards: { source: 'OpenStreetMap', osm: true, read: { roads: true, water: true, pipelines: true }, on: [] },
    placed: { cabinets: 16, lotFt: 42, buildingFt: 25, given: false, turned: false, clearFt: 10, tried: [{ clearFt: 10, fit: 300 }] },
    typed: { utility: true, apn: true, parcelOwner: true, developer: true, address: true, customer: true }, photoOnSite: true, siteCredit: DETAILED, siteSheet: 'EE 1.0 SITE LAYOUT', bessSheet: 'EE 1.1 BESS LAYOUT', errors: [] }, more || {});
}
var DAY = '2026-12-29', FROM = { at: DAY, siteFrom: 'site.json', tenantFrom: 'the tenant\'s file', pictures: { site: true, bess: true } };
function deckOf(raw, key, d, o) { return SP.deck(SP.site(raw), SP.tenant(TENANTS, key), d, Object.assign({}, FROM, o || {})); }
function slideOf(m, key) { return m.slides.filter(function (x) { return x.key === key; })[0]; }
function face(m, key) { return SP.wordsOf({ slides: [slideOf(m, key)] }, true).join('\n'); }

/* ── 1. the site is read strictly: a blank stays a blank ─────────────── */
var s0 = SP.site(SITE);
eq([s0.id, s0.name, s0.lat, s0.lon, s0.acres, s0.owner, s0.kind, s0.batteryKw, s0.batteryKwh, s0.terms], ['yard-1', 'Sample yard', 41.5, -88.25, 3.5, 'EXAMPLE HOLDINGS LLC', '', null, null, {}], 'what is on file is read, and what is not stays blank');
var bare = SP.site({ address: '1 Example Way, Exampleton' });
eq([bare.name, bare.id, bare.lat, bare.lon, bare.acres, bare.owner, bare.utility, bare.batteryKw, bare.kind], ['1 Example Way, Exampleton', '1-example-way-exampleton', null, null, null, '', '', null, ''], 'a site with only an address: nothing is defaulted');
eq(SP.site({ name: 'x', lat: '41.5', lng: '-88.25' }).lon, -88.25, 'lng is read as lon');
eq(SP.site({ address: 'x', kind: 'fom', terms: { ratePerSqFt: ' 1.25 ', blank: '  ', deep: { a: 1 } } }).terms, { ratePerSqFt: ' 1.25 ' }, 'terms: only what was typed, as typed');
eq(SP.onFile(s0), ['address', 'coordinates', 'acres', 'owner of record', 'utility', 'substation'], 'what is on file is named by its field');
refused(function () { SP.site([]); }, /not a JSON object/, 'a site file that is not an object is refused');
refused(function () { SP.site({ address: 'x', lat: 41.5 }); }, /one coordinate and not the other/, 'one coordinate without the other is refused');
refused(function () { SP.site({ address: 'x', lat: 95, lon: 10 }); }, /not a place/, 'coordinates that are not a place are refused');
refused(function () { SP.site({ address: 'x', lat: 0, lon: 0 }); }, /not a place/, 'and so is 0, 0');
refused(function () { SP.site({ address: 'x', kind: 'both' }); }, /FOM or BTM/, 'a mark that is neither FOM nor BTM is refused');
refused(function () { SP.site({ address: 'x', terms: ['1.25'] }); }, /terms/, 'terms that are not the agreement\u2019s fields are refused');
refused(function () { SP.site({ address: 'x', acres: '-2' }); }, /acres .* not a number above zero/, 'acres below zero are refused, never read as blank');
refused(function () { SP.site({ address: 'x', batteryKw: 'big' }); }, /batteryKw .* not a number above zero/, 'a battery size that is not a number is refused');
refused(function () { SP.site({ name: 'Nowhere' }); }, /no address and no coordinates/, 'a site with nothing to locate is refused');

/* ── 2. a parcel of the land book ────────────────────────────────────── */
var SCREEN = { at: '2026-12-20T10:00:00Z', rows: [
  { id: 'ZZ-TEST-1', address: '', county: 'Stand-in', state: 'ZZ', apn: '01-02-003', acres: 4.2, owner: 'EXAMPLE FARMS LLC', utility: 'Example Power', substation: 'Example Sub', lat: 41.5, lng: -88.25, verdict: 'screen-pass', siteKw: 5000 },
  { id: 'ZZ-TEST-2', address: '7 Sample Ln, Exampleton, ZZ 00001', county: 'Stand-in', state: 'ZZ', lat: 41.6, lng: -88.3, verdict: 'out', reasons: ['under the acres the contract takes'] },
  { id: 'ZZ-TEST-3', address: '9 Sample Ln, Exampleton, ZZ 00001', lat: 41.7, lng: -88.4, verdict: 'needs-facts', missing: ['owner', 'zoning'] }] };
var fp = SP.fromParcel(SCREEN, 'zz-test-1'), sp1 = SP.site(fp.raw);
eq([sp1.id, sp1.name, sp1.apn, sp1.acres, sp1.owner, sp1.lat, sp1.lon], ['ZZ-TEST-1', 'Parcel 01-02-003, Stand-in County, ZZ', '01-02-003', 4.2, 'EXAMPLE FARMS LLC', 41.5, -88.25], 'a parcel with no street address is named by its parcel number and county');
eq([sp1.batteryKw, sp1.batteryKwh, sp1.kind], [null, null, ''], 'the screen\u2019s per-site figure is the contract\u2019s, never this parcel\u2019s battery size');
ok(has(fp.read, /5,000 kW\) is the contract's largest battery a site, not a size set for this parcel: it is not drawn/), 'and that is said');
ok(has(fp.read, /^land book screen of 2026-12-20: parcel ZZ-TEST-1, verdict screen-pass$/), 'the read says which screen');
ok(has(SP.fromParcel(SCREEN, 'ZZ-TEST-2').gaps, /puts this parcel OUT: under the acres the contract takes/), 'a parcel the screen put out says so in the gaps');
ok(has(SP.fromParcel(SCREEN, 'ZZ-TEST-3').gaps, /needs facts: owner, zoning/), 'and one that needs facts names them');
refused(function () { SP.fromParcel(SCREEN, 'ZZ-NOPE'); }, /No parcel "ZZ-NOPE" is in the land book's screen \(3 parcels there\)/, 'a parcel that is not in the book is refused');
refused(function () { SP.fromParcel({}, 'ZZ-TEST-1'); }, /no screen/, 'and so is a book with no screen');

/* ── 3. the tenant: a file on the Mac, never a default ───────────────── */
var acme = SP.tenant(TENANTS, 'ACME');
eq([acme.key, acme.name, acme.attn, acme.phone, acme.web], ['acme', 'Acme Storage Partners', 'Pat Example', '555 010 2000', 'acme.example'], 'the tenant is read by its key');
eq(SP.tenant(TENANTS, ''), null, 'no key, no tenant: none is assumed');
refused(function () { SP.tenant(TENANTS, 'nobody'); }, /No tenant "nobody" is on file\. The keys on file: acme, bare, nameless\./, 'an unknown tenant is refused, with the keys that are on file');
refused(function () { SP.tenant(TENANTS, 'nameless'); }, /has no name on file/, 'a tenant with no name is refused: the name is the brand');
refused(function () { SP.tenant({}, 'acme'); }, /no tenants list/, 'a file with no tenants is refused');

/* ── 4. what the set is asked to draw: never a default battery ────────── */
var p0 = SP.plan(s0, acme);
eq([p0.battery, p0.tag], [null, 'NO BATTERY SIZED'], 'no size on file: no battery is drawn at any size, and every sheet is tagged');
ok(has(p0.gaps, /^battery size not on file: the set shows the lot as it stands, tagged NO BATTERY SIZED\. No battery is drawn\.$/) && has(p0.notes, /^NO BATTERY IS SIZED FOR THIS SITE\. /), 'said in the gaps and on the sheets: ' + p0.gaps.join(' | '));
ok(has(p0.gaps, /^FOM or BTM not on file: the set does not name the arrangement\.$/) && !has(p0.notes, /METER/), 'and no arrangement is assumed');
eq([p0.name, p0.address, p0.jobNo, p0.customer, p0.electrical, p0.tenPct], ['Sample yard', SITE.address, 'yard-1', 'Acme Storage Partners', { utility: 'Example Power', apn: '' }, { developer: 'Acme Storage Partners', preparedBy: 'ClearSky Energy Solutions LLC', parcelOwner: 'EXAMPLE HOLDINGS LLC' }],
  'the client and the developer are the tenant, the host is the owner of record, the utility is the site\u2019s');
var p1 = SP.plan(SP.site(Object.assign({}, SITE, { batteryKw: 1890, batteryKwh: 7560, kind: 'FOM' })), null);
eq([p1.battery, p1.tag, p1.customer, p1.tenPct.developer], [{ kw: 1890, kwh: 7560, cabinets: 31 }, 'PROPOSED SIZE', '', ''], 'the size on file in whole cabinets, rounded up; with no tenant nobody is named; not confirmed, so proposed');
ok(has(p1.notes, /^PROPOSED SIZE, NOT CONFIRMED\. 31 CABINETS OF 62\.5 kW \/ 250 kWh, HELD BY THEIR CONTROLS TO 1,890 kW \/ 7,560 kWh\.$/) && has(p1.notes, /IN FRONT OF THE CUSTOMER'S METER, ON ITS OWN SERVICE\. THE METER AND THE POINT OF INTERCONNECTION ARE NOT LOCATED YET\.$/), 'the sheets say what the cabinets are held to, and that the meter is not located: ' + p1.notes.join(' | '));
ok(has(p1.read, /^battery: 1,890 kW \/ 7,560 kWh, on file for the site; 31 cabinets/) && has(p1.read, /^arrangement: Front of the meter, from the site's FOM mark$/), 'and the read says they are the record\u2019s');
var pc = SP.plan(SP.site(Object.assign({}, SITE, { batteryKw: 2000, batteryKwh: 8000, confirmed: true })), acme);
eq([pc.tag, pc.battery.cabinets, pc.gaps.filter(function (g) { return /confirmed/.test(g); })], ['', 32, []], 'a size a person confirmed carries no tag');
ok(!has(pc.notes, /HELD|PROPOSED/), 'and cabinets that make the size exactly are held to nothing');
var p2 = SP.plan(SP.site(Object.assign({}, SITE, { batteryKw: 500 })), acme);
ok(p2.battery.kwh === 2000 && p2.battery.cabinets === 8 && has(p2.gaps, /^battery kWh not on file: drawn at the cabinet's own 4 hours, 2,000 kWh\.$/), 'kW alone: the hours are the cabinet\u2019s own, and that is said');
var p3 = SP.plan(SP.site(Object.assign({}, SITE, { batteryKwh: 8000 })), acme);
ok(p3.battery === null && has(p3.gaps, /No battery is drawn\. The 8,000 kWh on file is not drawn without its kW\./), 'kWh alone is not drawn without its kW');
eq(SP.plan(SP.site(Object.assign({}, SITE, { batteryKw: 500, batteryKwh: 4000 })), acme).battery.cabinets, 16, 'an energy that needs more cabinets than the power does is what counts them');
eq([SP.site(Object.assign({}, SITE, { kind: 'Front-of-the-Meter (FTM)' })).kind, SP.site(Object.assign({}, SITE, { kind: 'Behind-the-Meter (BTM)' })).kind, SP.site(Object.assign({}, SITE, { kind: 'FTM' })).kind], ['FOM', 'BTM', 'FOM'], 'the tracker\u2019s own words for the two arrangements are read');
refused(function () { SP.site(Object.assign({}, SITE, { lots: [[[1, 2]]] })); }, /lots on the site file is not a list of outlines/, 'an outline that is not one is refused');
refused(function () { SP.site(Object.assign({}, SITE, { cabinet: { kw: 100 } })); }, /The cabinet on the site file needs its/, 'and so is a cabinet with no size');

var pn = SP.plan(SP.site({ address: '9 Sample Ct, Exampleton, ZZ 00001', lat: 41.5, lon: -88.25, apn: '09-99-999' }), acme);
ok(pn.name === 'Parcel 09-99-999' && pn.address === '9 Sample Ct, Exampleton, ZZ 00001' && has(pn.gaps, /^project name not on file: the set is titled by its parcel number\.$/), 'a site with no name of its own is titled by its parcel number, so the cover does not print the address twice: ' + pn.name);
var pa = SP.plan(SP.site({ address: '9 Sample Ct, Exampleton, ZZ 00001', lat: 41.5, lon: -88.25 }), acme);
ok(pa.name === '9 Sample Ct, Exampleton, ZZ 00001' && has(pa.gaps, /^project name not on file: the set is titled by its address, so the cover prints the address twice\.$/), 'with no parcel number either the address stands, and that is said');
ok(p0.name === 'Sample yard' && !has(p0.gaps, /project name/), 'a name on file is the project\u2019s name, and no gap');

/* ── 5. what the finished drawing says of itself ─────────────────────── */
var d0 = SP.drawn(s0, p0, summary());
ok(has(d0.read, /^drawing: the Omega Maximus 10% design set, 7 sheets, ANSI D, made by the editor's own sheet modules$/), 'the read names the set and who made it');
ok(has(d0.read, /^lot line: the parcel record at the point \(Stand-in County, ZZ\), parcel number TEST-LOT-1, 3\.5 acres on the record\. A tax map, not a survey$/), 'the lot line is the parcel record, and a tax map');
ok(has(d0.read, /^buildings: 1 on or beside the lot, FEMA USA Structures$/) && has(d0.read, /^placement: 16 cabinets, laid out by rule in double rows, 42 ft from the lot line and 25 ft from the nearest building on record, measured$/) && has(d0.read, /^room: 300 cabinets fit at 10 ft clear/) && has(d0.read, /^aerial photograph: U\.S\. Geological Survey, The National Map \(CO 0\.0\); Esri World Imagery \(EE 1\.0, EE 1\.1\)$/), 'the buildings, the placement and the photograph are read, each photograph by the source its own sheet credits');
ok(has(d0.read, /^kept clear of: nothing mapped on the lot, from OpenStreetMap\. Map data \u00a9 OpenStreetMap contributors, available under the Open Database License: https:/), 'the roads, water and pipes are read, with the map\u2019s credit');
var hz = function (h) { return SP.drawn(s0, p0, summary(null, { hazards: h })); };
var pipe = hz({ source: 'OpenStreetMap', osm: true, read: { roads: true, water: true, pipelines: true }, on: [{ kind: 'pipeline', word: 'a pipeline', halfFt: 25, names: ['Example Pipe Co'] }, { kind: 'aisle', word: 'a parking aisle', halfFt: 0, names: [] }] });
ok(has(pipe.read, /^kept clear of: a pipeline \(Example Pipe Co\), 25 ft each side, from OpenStreetMap/) && has(pipe.gaps, /^a pipeline is mapped on this lot: its easement is on the title, not on the map\. Settle it/) && has(pipe.gaps, /parking aisles are mapped and the layout does not keep off them/), 'a pipeline on the lot is kept off and is a gap to settle; the lot\u2019s own parking is said');
ok(has(hz({ source: 'the Census Bureau\'s roads', osm: false, read: { roads: true, water: true, pipelines: true }, on: [] }).gaps, /^OpenStreetMap did not answer: .* leave out private drives, ponds and local pipes\. Look at the aerial\.$/) && has(hz(null).gaps, /^the map of roads and water and pipelines did not answer/), 'a map that did not answer is never read as clear ground');
var tightFit = SP.drawn(s0, p0, summary(null, { placed: { cabinets: 16, lotFt: 5.2, buildingFt: null, given: true, clearFt: null, tried: [] } }));
ok(has(tightFit.read, /^placement: 16 cabinets, where the site file puts them, 5\.2 ft from the lot line, measured$/) && has(tightFit.gaps, /closer than 10 ft .* the fire marshal must accept it/) && !has(d0.gaps, /fire marshal/), 'less than 10 ft clear is said, with who must accept it');
var fallback = summary(); fallback.sheets[2].credit = fallback.sheets[3].credit = 'U.S. Geological Survey, The National Map. Public domain.';
ok(has(SP.drawn(s0, p0, fallback).read, /^aerial photograph: U\.S\. Geological Survey, The National Map \(CO 0\.0, EE 1\.0, EE 1\.1\)$/), 'where the detailed photograph did not answer and the national one stood in, every sheet is the national photograph\u2019s');
var uncredited = summary(); uncredited.sheets[3].credit = '';
var du = SP.drawn(s0, p0, uncredited);
ok(has(du.read, /^aerial photograph: U\.S\. Geological Survey, The National Map \(CO 0\.0\); Esri World Imagery \(EE 1\.0\); source not read off the sheet \(EE 1\.1\)$/) && has(du.gaps, /^the credit of the photograph on EE 1\.1 could not be read off the sheet: check it there before the drawing is used\.$/), 'a photograph whose credit could not be read is a gap, never given a source');
var other = summary(); other.sheets[0].credit = 'Some Other Survey.';
ok(has(SP.drawn(s0, p0, other).read, /^aerial photograph: Some Other Survey \(CO 0\.0\); Esri World Imagery \(EE 1\.0, EE 1\.1\)$/), 'a source the editor does not ask today is named in the sheet\u2019s own words');
ok(has(d0.gaps, /the set's other fields .* each prints "Not on the project"\. The battery units on each meter and the protection settings are not on file either, so the single-line shows one system and no settings table\.$/), 'the fields nobody has on file are said to print "Not on the project", and the single-line to show one system');
ok(!has(d0.gaps, /lot line|parcel number|not on file, so the set prints/), 'and nothing else is called a gap: ' + d0.gaps.join(' | '));
ok(has(SP.drawn(SP.site(Object.assign({}, SITE, { apn: '09-99-999' })), p0, summary()).gaps, /parcel number on file \(09-99-999\) is not the one the parcel record gives at the point \(TEST-LOT-1\)/), 'a parcel number that is not the record\u2019s at the point is a gap');
ok(!has(SP.drawn(SP.site(Object.assign({}, SITE, { apn: 'test lot 1' })), p0, summary()).gaps, /parcel number on file/), 'the same number written another way is not');
ok(has(SP.drawn(s0, p0, summary({ lotAcres: 5.1 })).gaps, /the lot as drawn measures 5\.1 acres; the record on file says 3\.5\./), 'a lot that measures unlike the record is a gap');
ok(has(SP.drawn(s0, p0, summary(null, { lot: { acres: 1, nearest: true, nearestFt: 60 } })).gaps, /the point is on no lot: the nearest lot, 60 ft away, was drawn/), 'the nearest lot, when the point is on none, is said');
var byNo = SP.drawn(SP.site(Object.assign({}, SITE, { apn: '1-1, 1-2, 1-3' })), p0, summary(null, { lots: [{ apn: '1-1', source: 'the county\'s parcel map, by number' }, { apn: '1-2' }], lot: { byNumber: true, missing: ['13'], left: ['1-9'] } }));
ok(has(byNo.read, /^lot lines: the county's parcel map, by number, parcel numbers 1-1, 1-2\. A tax map/) && has(byNo.gaps, /^parcel number 13 on file was not found on the county's map: it is not drawn/) && has(byNo.gaps, /^parcel 1-9 on file does not adjoin/) && !has(byNo.gaps, /is not the one the parcel record gives/), 'several lots by number: which were drawn, which were not found, which do not adjoin');
var none = SP.drawn(s0, p0, summary(null, { buildings: { read: true, count: 0 } })), silent = SP.drawn(s0, p0, summary(null, { buildings: { read: false, count: 0 } }));
ok(has(none.gaps, /^buildings: FEMA's record has none on this lot\. Look at the aerial/) && has(silent.gaps, /^buildings: the record did not answer, so the layout was checked against the lot line alone/) && !has(none.read.concat(silent.read), /^buildings:/), 'no building on record and no answer are two different things, and neither is called clear');
ok(has(SP.drawn(s0, p0, summary(null, { buildings: { read: true, count: 2, given: true } })).read, /^buildings: 2 outlines on the site file$/), 'outlines a person gave are said to be that');
var blank = summary(); blank.sheets[3].flat = true;
var db = SP.drawn(s0, p0, blank);
ok(has(db.gaps, /^the photo service answered EE 1\.1 with a blank picture \(it has nothing at that scale\): the sheet shows the linework alone and still prints the imagery credit\.$/), 'a photo of one flat colour is said to be blank: ' + db.gaps.filter(function (g) { return /blank/.test(g); }).join(' | '));
ok(has(db.read, /^aerial photograph: U\.S\. Geological Survey, The National Map \(CO 0\.0\); Esri World Imagery \(EE 1\.0\)$/), 'and is not counted as an aerial');
blank.sheets[0].flat = true; blank.sheets[2].flat = true;
ok(has(SP.drawn(s0, p0, blank).gaps, /answered CO 0\.0, EE 1\.0, EE 1\.1 with a blank picture .* those sheets show the linework alone and still print the imagery credit\.$/) && !has(SP.drawn(s0, p0, blank).read, /^aerial photograph/), 'all blank: no aerial is read at all');
ok(has(SP.drawn(s0, p0, summary(null, { marked: { site: true, bess: false } })).gaps, /^the units could not be matched on the equipment layout sheet, so the deck points at nothing there\.$/) &&
  has(SP.drawn(s0, p0, summary(null, { marked: { site: false, bess: false } })).gaps, /^the units could not be matched on the layout sheets, /) && !has(SP.drawn(s0, p0, summary(null, { marked: { site: true, bess: true } })).gaps, /could not be matched/), 'units that could not be found on a sheet picture are a gap, and the deck points at nothing there');
/* the lettering: every sheet's text is measured where the browser drew it, and a fault is a gap that names its sheet */
ok(has(d0.read, /^lettering: all 700 pieces of text on the 7 sheets, measured as drawn: none is printed over another, struck through by a line or off its sheet$/) && !has(d0.gaps, /lettering|label/), 'clean lettering is read as measured, and is no gap');
var crowd = summary(); crowd.sheets[2].text = { n: 100, over: ['BESS-1 / XFMR-1', 'C1 6.1 ft / C3 6.1 ft', 'C4 / C5 6.1 ft', 'M / POI'], struck: [], out: [] };
var dc = SP.drawn(s0, p0, crowd);
ok(has(dc.gaps, /^lettering on EE 1\.0: text is printed over text in 4 places \("BESS-1 \/ XFMR-1", "C1 6\.1 ft \/ C3 6\.1 ft", "C4 \/ C5 6\.1 ft" and 1 more\)\. Look at the sheet before the drawing is used\.$/), 'text printed over text is a gap that names the sheet and the words: ' + dc.gaps.filter(function (g) { return /lettering/.test(g); }).join(' | '));
ok(!has(dc.read, /^lettering:/), 'and the set is then not read as clean');
var cut = summary(); cut.sheets[4].text = { n: 90, over: [], struck: ['480 V 3-ph'], out: [] }; cut.sheets[6].text = { n: 90, over: [], struck: [], out: ['A long line', 'Another'] };
var dk = SP.drawn(s0, p0, cut);
ok(has(dk.gaps, /^lettering on EE 1\.2: a line runs through 1 piece of text, or the text runs out of its box \("480 V 3-ph"\)\. Look at the sheet/) && has(dk.gaps, /^lettering on DS 1\.0: 2 pieces of text run off the sheet \("A long line", "Another"\)\. Look at the sheet/), 'so is text a line runs through, and text off the sheet');
var unread = summary(); delete unread.sheets[4].text;
ok(has(SP.drawn(s0, p0, unread).gaps, /^the lettering of EE 1\.2 was not measured\.$/) && !has(SP.drawn(s0, p0, unread).read, /^lettering:/), 'a sheet that was not measured is said, and nothing is called clean');
var noPhoto = summary(); noPhoto.sheets[2].photo = false;
ok(has(SP.drawn(s0, p0, noPhoto).gaps, /^no aerial photograph answered for EE 1\.0: the sheet says so\.$/), 'a photograph that did not answer is a gap');
ok(has(SP.drawn(s0, p0, summary(null, { typed: { address: true } })).gaps, /^not on file, so the set prints "Not on the project": utility, parcel number, parcel owner or host, developer\.$/), 'what was not typed is listed');
ok(has(SP.drawn(s0, p0, summary(null, { errors: ['boom'] })).gaps, /the sheets reported an error while drawing: boom/), 'an error the sheets reported is a gap');
var big = SP.site(Object.assign({}, SITE, { batteryKw: 30000, batteryKwh: 120000 }));
ok(has(SP.drawn(big, SP.plan(big, acme), summary({ kw: 20000, kwh: 80000 })).gaps, /the battery on file is 30,000 kW \/ 120,000 kWh; the sheets say 20,000 kW \/ 80,000 kWh\./), 'sheets that do not say the size on file are a gap');

/* where the units are on a sheet picture: the drawing's feet (north up) to the picture, and nothing pointed at that was not found */
var INFO = { units: [{ key: 'bess' }, { key: 'poi' }], views: { site: { box: { minX: -300, minY: -200, maxX: 300, maxY: 200 } }, bess: { box: { minX: 60, minY: 120, maxX: 260, maxY: 220 } } },
  equip: [{ unit: 0, minX: 100, minY: 150, maxX: 120, maxY: 158, square: true }, { unit: 0, minX: 100, minY: 160, maxX: 120, maxY: 168, square: true }, { unit: 1, minX: 200, minY: 150, maxX: 204, maxY: 154, square: true }] };
var AREA = { x: 100, y: 50, w: 1200, h: 800 }, lay = DRAW.layout(INFO, 'site', AREA);
eq(lay.want[0], { x0: 900, y0: 134, x1: 940, y1: 150 }, 'a unit north-east of the middle is looked for up and to the right on the sheet: north is up, a foot is a foot');
var put = lay.place(3);
eq([put.clip, put.system, put.marks], [{ x: 100, y: 50, width: 1200, height: 800 }, { x0: 0.66667, y0: 0.08, x1: 0.84, y1: 0.125 }, [{ x0: 0.66667, y0: 0.08, x1: 0.7, y1: 0.125 }, { x0: 0.83333, y0: 0.115, x1: 0.84, y1: 0.125 }]],
  'found, every one: the site picture is the whole plan, the system is the units\u2019 own extent and each kind of unit has its mark, as fractions of the picture');
eq([lay.place(2).system, lay.place(2).marks, lay.place(0).marks, lay.place(2).clip], [null, [], [], put.clip], 'one unit not found where the feet say it stands: nothing is pointed at, and the picture is still cut');
var turned = DRAW.layout(Object.assign({}, INFO, { equip: INFO.equip.map(function (e) { return Object.assign({}, e, { square: false }); }) }), 'site', AREA);
eq([turned.want, turned.place(0).system], [[], null], 'units that do not stand square cannot be looked for, so nothing is pointed at');
eq(DRAW.layout(Object.assign({}, INFO, { views: {} }), 'site', AREA).place(0).marks, [], 'and a sheet with no view of the units points at nothing');
var close = DRAW.layout(INFO, 'bess', AREA).place(3), cc = close.clip;
ok(cc.width < AREA.w && cc.height < AREA.h && cc.x >= AREA.x && cc.y >= AREA.y && cc.x + cc.width <= AREA.x + AREA.w && cc.y + cc.height <= AREA.y + AREA.h && cc.width / cc.height <= 3.01, 'the equipment picture is cut close round the units, inside the plan, never thinner than a third of its width: ' + JSON.stringify(cc));
ok(close.system.x0 > 0 && close.system.x1 < 1 && close.system.y0 > 0 && close.system.y1 < 1 && close.marks[0].x0 < close.marks[1].x0 && close.marks[0].y0 < close.marks[1].y0, 'with a margin round them, the west unit to the left and the northmost on top');

/* ── 6. the owner pitch deck: its words ──────────────────────────────── */
refused(function () { SP.deck(s0, null, summary(), FROM); }, /No tenant was named, so there is no owner pitch deck: its brand is the tenant's name and nothing else, and there is no default/, 'no tenant, no deck: refused in words, and no default brand');
var A = deckOf(SITE, 'acme', summary());
eq(A.slides.map(function (x) { return x.key; }), ['cover', 'who', 'property', 'build', 'receive', 'how', 'need', 'next'], 'the eight slides, in order');
eq(A.slides.map(function (x) { return x.title; }), ['Battery energy storage on your property', 'Who we are', 'Your property', 'What we would build', 'What you receive', 'How it works', 'What we need from you', 'Next step and contact'], 'and their titles');
eq([A.brand, A.footer, A.date, A.title], ['Acme Storage Partners', 'DRAFT. Not sent. For Thomas\'s approval before anything goes to the owner.', 'December 29, 2026', 'Owner pitch - DRAFT'], 'the brand is the tenant\u2019s name; the footer says what this is');
var cover = slideOf(A, 'cover');
eq([cover.brand, cover.place, cover.preparedFor, cover.date, cover.draft], ['Acme Storage Partners', SITE.address, 'Prepared for EXAMPLE HOLDINGS LLC', 'December 29, 2026', 'DRAFT'], 'the cover: the tenant, the address, the owner of record, the date, DRAFT');
ok(A.slides.every(function (x) { return x.notes.length >= 1 && x.notes.some(function (l) { return /^(Read|Missing):/.test(l); }); }), 'every slide\u2019s notes say what was read and what is missing');
ok(has(cover.notes, /the tenant's name from the tenant's file; the address from site\.json/) && has(cover.notes, /First contact with an owner is Thomas's approval/), 'the cover\u2019s notes say where each line is from, and whose approval first contact is');
var who = slideOf(A, 'who');
eq(who.blocks.map(function (b) { return [b.t, b.label || '', b.value || '']; }).slice(0, 6), [['fact', 'Company', 'Acme Storage Partners'], ['fact', 'Legal name', 'Acme Storage Partners LLC'], ['fact', 'Contact', 'Pat Example'], ['fact', 'Email', 'pat@acme.example'], ['fact', 'Phone', '555 010 2000'], ['fact', 'Web', 'acme.example']], 'who we are: only what the tenant\u2019s file holds');
ok(who.blocks.length === 7 && who.blocks[6].t === 'todo' && /^To write \(Thomas\): who we are/.test(who.blocks[6].text), 'and the rest is a marked line for Thomas to write, never a claim');
ok(/3\.5 acres, on the record/.test(face(A, 'property')) && /273 sq ft of equipment pads/.test(face(A, 'property')) && /TEST-LOT-1/.test(face(A, 'property')), 'your property: the record\u2019s acres, the drawing\u2019s footprint, the parcel number');
eq([slideOf(A, 'property').picture, slideOf(A, 'build').picture], ['site', 'bess'], 'the two plans are the drawing\u2019s own sheets');
ok(/ Aerial: Esri World Imagery\. \(c\) Esri and its data providers\.$/.test(slideOf(A, 'property').caption) && /a tax map and not a survey/.test(slideOf(A, 'property').caption), 'the photograph is credited in its own sheet\u2019s words and the lot line is called what it is');
ok(/ Aerial: U\.S\. Geological Survey, The National Map\. Public domain\.$/.test(slideOf(deckOf(SITE, 'acme', summary(null, { siteCredit: 'U.S. Geological Survey, The National Map. Public domain.' })), 'property').caption), 'the national photograph is credited as its sheet credits it');
var nocredit = deckOf(SITE, 'acme', summary(null, { siteCredit: '' }));
ok(/ The aerial is credited on the drawing's site layout sheet\.$/.test(slideOf(nocredit, 'property').caption) && has(nocredit.gaps, /^the aerial's credit could not be read off the site layout sheet: put it on the deck's caption before the deck is used\.$/) && !has(A.gaps, /aerial's credit/), 'a credit that could not be read is never made up: the caption points at the sheet and the gap says to put it on');
var four = summary(); four.units[0].count = 16;
var A4 = deckOf(SITE, 'acme', four);
ok(slideOf(A4, 'build').blocks.filter(function (b) { return b.t === 'bullet'; })[0].text.split(':')[0] === '16 \u00d7 battery storage cabinet' && slideOf(A4, 'build').blocks.filter(function (b) { return b.t === 'bullet'; }).length === 6, 'the cabinets of one battery are one line, counted as drawn');
var build = slideOf(A, 'build');
eq(build.blocks.filter(function (b) { return b.t === 'bullet'; }).map(function (b) { return b.text.split(':')[0]; }), ['1 \u00d7 battery storage cabinet', '1 \u00d7 transformer', '1 \u00d7 AC disconnect', '1 \u00d7 switchgear', '1 \u00d7 revenue meter', '1 \u00d7 point of interconnection'], 'what we would build: the units on the drawing, in plain words');
ok(build.blocks.some(function (b) { return b.t === 'fill' && b.label === 'Battery size'; }) && !/1,000|4,000|kWh/.test(face(A, 'build')), 'a battery size that is not on file is a blank line, whatever the drawing says');
ok(has(build.notes, /The drawing shows 1,000 kW \/ 4,000 kWh, which is not the figure on file, so the deck leaves the line blank/) && has(A.gaps, /battery size not on file in full: a blank line on the deck\./), 'and the notes and the gaps say so');
ok(!/decibel|dB|efficien|fire|safe|quiet|noise|year warranty|MWh a year/i.test(face(A, 'build')), 'no performance, noise or safety claim');
var recv = slideOf(A, 'receive');
eq(recv.blocks.map(function (b) { return b.t + ':' + (b.label || ''); }).slice(0, 4), ['fill:Rent', 'fill:Term', 'fill:Escalator', 'todo:'], 'what you receive, with no terms on file: three blank lines and a line for Thomas');
eq(nums(face(A, 'receive')), [], 'and not one number');
ok(has(A.gaps, /^lease terms not on file: blank lines on "What you receive"\.$/), 'said in the gaps');
eq(nums(face(A, 'how') + face(A, 'need')), [], 'how it works and what we need: the steps, and no duration');
eq(slideOf(A, 'how').blocks.map(function (b) { return b.text.split(':')[0]; }), ['Letter of intent', 'Diligence', 'Lease', 'Permits and interconnection', 'Construction', 'Operation'], 'the six steps, in order');
ok(/letter of authorization/i.test(face(A, 'need')) && /site survey/i.test(face(A, 'need')) && /signed letter of intent/i.test(face(A, 'need')), 'the three things asked of the owner');
ok(/Pat Example/.test(face(A, 'next')) && /pat@acme\.example/.test(face(A, 'next')), 'the contact is the tenant\u2019s, from the file');

/* a battery, a mark and terms on file */
var siteB = Object.assign({}, SITE, { batteryKw: 2000, batteryKwh: 8000, kind: 'FOM', terms: { termOption: '2', ratePerSqFt: '1.25', footprintSqFt: '2500', escalationPct: '2.5', bonus: '777' } });
var sumB = summary({ kw: 2000, kwh: 8000, hours: 4 }), B = deckOf(siteB, 'acme', sumB);
ok(/2,000 kW \/ 8,000 kWh/.test(face(B, 'build')) && /Front of the meter/.test(face(B, 'build')), 'a battery and a mark on file, drawn as filed, are printed');
var rb = slideOf(B, 'receive');
eq(rb.blocks.map(function (b) { return [b.t, b.label || b.text, b.value || '']; }).slice(1, 6), [['mark', 'Proposed, subject to the signed agreement', ''], ['fact', 'Term (proposed)', 'Option 2 \u00b7 20 years (1\u201310 locked, 11\u201320 performance-linked)'],
  ['fact', 'Ground lease rate (proposed)', '$1.25 per sq ft a year'], ['fact', 'Project site footprint (proposed)', '2,500 sq ft'], ['fact', 'Annual escalation (proposed)', '2.5%']], 'terms on file are printed as proposed, subject to the signed agreement, each as typed');
ok(!/3,125|3125/.test(SP.wordsOf(B).join('\n')), 'the rent the agreement would work out from them is never printed: it was not typed');
ok(!/777/.test(SP.wordsOf(B, true).join('\n')) && has(B.gaps, /^terms on file that the deck does not print: bonus\.$/), 'a term the deck does not know is not printed, and that is said');
ok(/The signed agreement governs\. Nothing on this page is an offer\./.test(face(B, 'receive')), 'and the slide says it is no offer');
var plain = deckOf(Object.assign({}, SITE, { terms: { rent: 'Twelve thousand dollars a year', term: 'Twenty years', escalator: 'Two percent a year' } }), 'acme', summary());
eq(slideOf(plain, 'receive').blocks.filter(function (b) { return b.t === 'fact'; }).map(function (b) { return [b.label, b.value]; }), [['Rent (proposed)', 'Twelve thousand dollars a year'], ['Term (proposed)', 'Twenty years'], ['Escalator (proposed)', 'Two percent a year']], 'rent, term and escalator in plain words are printed as typed');
/* which arrangement it is, in plain words, the way Thomas puts it: only when the site is marked, and never with a figure of its own */
eq([rb.blocks[0].t, rb.blocks[0].label, rb.blocks[0].value], ['fact', 'Front of the meter', 'A lease payment for the space the system stands on, and nothing else for you to do.'], 'front of the meter: a lease payment for the space, and nothing else for the owner to do');
ok(has(rb.notes, /^Read: the site is marked FOM in site\.json\. Front of the meter is said the way Thomas puts it: a lease payment for the space and nothing else for the owner to do\. No figure is given unless it is in the site's terms\./) && has(rb.notes, /what is asked of the owner before the lease is on "What we need from you"/), 'the notes say where the mark was read and what "nothing else to do" does not cover');
ok(!/utility bill|Behind the meter/.test(SP.wordsOf(B, true).join('\n')), 'a front-of-the-meter deck says nothing of the owner\u2019s bill');
var siteM = Object.assign({}, SITE, { kind: 'BTM' }), M = deckOf(siteM, 'acme', summary()), rm = slideOf(M, 'receive');
eq(rm.blocks.map(function (b) { return [b.t, b.label || '', b.value || '']; }).slice(0, 4), [['fact', 'Behind the meter', 'We lease the space the system stands on, and the system may also lower your own utility bill.'], ['fill', 'Rent', ''], ['fill', 'Term', ''], ['fill', 'Escalator', '']],
  'behind the meter: we still lease the space, and it may also lower the owner\u2019s own utility bill; with no terms on file the lines stay blank');
eq(nums(face(M, 'receive')), [], 'and it is said without one figure');
ok(has(rm.notes, /^Read: the site is marked BTM in site\.json\. Behind the meter is said the way Thomas puts it: it may also lower the owner's own utility bill, and we still lease the space\. No figure is given unless it is in the site's terms\. No saving is promised\.$/), 'the notes say no saving is promised');
ok(/Behind the meter: the system connects on the property's side of the utility meter/.test(face(M, 'build')) && !/nothing else for you to do|Front of the meter/.test(SP.wordsOf(M, true).join('\n')), 'the build slide names the same arrangement, and the other one\u2019s words are nowhere');
var M2 = deckOf(Object.assign({}, siteM, { terms: { btmSharePct: '20', btmFixedFee: '6000' } }), 'acme', summary());
eq(slideOf(M2, 'receive').blocks.map(function (b) { return [b.t, b.label || b.text, b.value || '']; }).slice(0, 4), [['fact', 'Behind the meter', 'We lease the space the system stands on, and the system may also lower your own utility bill.'], ['mark', 'Proposed, subject to the signed agreement', ''],
  ['fact', 'Fixed annual host fee (proposed)', '$6,000 a year'], ['fact', 'Share of net demand and energy savings (proposed)', '20%']], 'a figure reaches the slide only from the site\u2019s terms, as proposed');
/* no mark on file: the deck is as it was, the arrangement not named */
ok(!/Front of the meter|Behind the meter|utility bill|lease payment|nothing else for you to do/.test(SP.wordsOf(A, true).join('\n')) && !slideOf(A, 'build').blocks.some(function (b) { return b.label === 'Arrangement'; }), 'with no mark on file no arrangement is named on any slide');
ok(has(slideOf(A, 'build').notes, /^Missing: FOM or BTM is not on file, so the arrangement is not named\.$/) && !has(slideOf(A, 'receive').notes, /is marked/), 'and the notes say it is not on file');
eq(slideOf(A, 'receive').blocks.map(function (b) { return b.t + ':' + (b.label || ''); }), ['fill:Rent', 'fill:Term', 'fill:Escalator', 'todo:', 'para:'], 'its "What you receive" is the three blank lines, the line for Thomas and the no-offer line, nothing more');
/* a battery on file that is not the battery drawn stays off the deck */
var C = deckOf(Object.assign({}, SITE, { batteryKw: 30000, batteryKwh: 120000 }), 'acme', summary({ kw: 20000, kwh: 80000 }));
ok(!/20,000|30,000|80,000|120,000/.test(face(C, 'build')) && has(slideOf(C, 'build').notes, /which is not the figure on file/), 'a battery drawn unlike the one on file is a blank line too');

/* where the system is on the pictures: only what the drawing itself proved */
var MARKS = UNITS.map(function (u, i) { return { x0: 0.05 + i * 0.15, y0: 0.4, x1: 0.15 + i * 0.15, y1: 0.6 }; }), SYSTEM = { x0: 0.4, y0: 0.2, x1: 0.6, y1: 0.24 };
var G = deckOf(SITE, 'acme', summary(), { pictures: { site: { system: SYSTEM }, bess: { marks: MARKS } } });
eq([slideOf(G, 'property').marker, slideOf(G, 'build').keyed, slideOf(A, 'property').marker, slideOf(A, 'build').keyed], ['System, as drawn', true, '', false], 'the system is marked and the units are tagged only when the picture says where they are');
ok(/The box marks where the system stands on the drawing\./.test(slideOf(G, 'property').caption) && /The numbered tags match the list\./.test(slideOf(G, 'build').caption) && !/box marks|numbered tags/.test(slideOf(A, 'property').caption + slideOf(A, 'build').caption), 'and the captions say so only then');
ok(has(slideOf(A, 'property').notes, /^Missing: a mark on the picture for where the system stands/) && !has(slideOf(G, 'property').notes, /^Missing: a mark/), 'a picture with no mark is said in the notes');
eq(slideOf(G, 'build').blocks.filter(function (b) { return b.t === 'bullet'; }).map(function (b) { return b.n; }), [1, 2, 3, 4, 5, 6], 'each unit line has its number');
eq(slideOf(deckOf(SITE, 'acme', summary(), { pictures: { site: true, bess: { marks: MARKS.slice(0, 3) } } }), 'build').keyed, false, 'marks that are not one a kind of unit are not used');
ok(/where the system could stand on the lot, off the buildings on record\. Its place is a concept and can move\./.test(face(A, 'property')) && has(slideOf(A, 'property').notes, /It knows nothing of parking, trees, slopes, setbacks, easements or access: look at the aerial\./), 'the placement is a concept, and the notes say what it was not judged against');
var H = deckOf(SITE, 'acme', summary(null, { buildings: { read: false, count: 0 } }));
ok(/where the system could stand on the lot\. Its place/.test(face(H, 'property')) && !/buildings on record/.test(face(H, 'property')) && has(slideOf(H, 'property').notes, /^Missing: the building footprints did not answer, so the placement was checked against the parcel line alone/), 'buildings that did not answer are never claimed cleared');
ok(!/clear ground|Obstruction/.test(SP.wordsOf(A).concat(SP.wordsOf(H), SP.wordsOf(G)).join('\n')), 'the owner is never told the ground is clear');

/* little on file */
var D = deckOf({ name: 'Sample field', address: 'Sample Rd, Exampleton', lat: 41.5, lon: -88.25 }, 'bare', null, { pictures: {} });
ok(slideOf(D, 'cover').preparedFor === 'Prepared for the property owner' && has(D.gaps, /owner of record not on file: the deck is prepared for "the property owner"\./), 'no owner on file: "the property owner", and it is said');
eq(slideOf(D, 'who').blocks.map(function (b) { return b.t + ':' + (b.label || ''); }), ['fact:Company', 'fill:Contact', 'fill:Email', 'fill:Phone', 'fill:Web', 'todo:'], 'a tenant with only a name: its contact lines are blanks to fill');
ok(has(D.gaps, /the tenant's contact name, email, phone, web address are not on file: blank lines on the deck\./), 'said in the gaps');
ok(slideOf(D, 'property').blocks.some(function (b) { return b.t === 'fill' && b.label === 'Lot (acres)'; }) && slideOf(D, 'property').picture === '' && slideOf(D, 'build').picture === '', 'no drawing and no acres: a blank line, and no picture');
eq(strays(SP.wordsOf(D), 'December 29, 2026'), [], 'the deck\u2019s own words carry no number at all: with nothing numeric on file, the date is the only one');
var E = deckOf({ name: 'Sample field', address: '7 Sample Ln, Exampleton, ZZ 00001', lat: 41.5, lon: -88.25 }, 'acme', summary({ lotAcres: 2.76 }));
ok(/2\.76 acres, measured from the parcel line as drawn/.test(face(E, 'property')), 'no acres on file: the lot line\u2019s own measure, said to be that');
var F = deckOf(SITE, 'acme', summary({ kw: null, kwh: null }, { units: [], placed: null }), { pictures: { site: true } });
ok(slideOf(F, 'property').blocks.some(function (b) { return b.t === 'todo' && /To review: where the system would stand\. No battery is sized or drawn yet/.test(b.text); }) && has(slideOf(F, 'build').notes, /no battery is sized, so none is drawn/) && !/could stand/.test(face(F, 'property')), 'no battery sized: the owner is told of no layout');

/* no number that was not in the input, and no brand but the tenant's */
[['nothing numeric but the record', SITE, 'acme', summary(), A, ''], ['a battery and terms on file', siteB, 'acme', sumB, B, HA.FIELDS.filter(function (f) { return f.key === 'termOption'; })[0].words['2']],
  ['a battery the planner could not draw', Object.assign({}, SITE, { batteryKw: 30000, batteryKwh: 120000 }), 'acme', summary({ kw: 20000, kwh: 80000 }), C, ''], ['no acres on file', { name: 'Sample field', address: '7 Sample Ln, Exampleton, ZZ 00001', lat: 41.5, lon: -88.25 }, 'acme', summary({ lotAcres: 2.76 }), E, ''],
  ['behind the meter, no terms', siteM, 'acme', summary(), M, ''], ['behind the meter, its own terms', Object.assign({}, siteM, { terms: { btmSharePct: '20', btmFixedFee: '6000' } }), 'acme', summary(), M2, '6,000']
].forEach(function (c) {
  var inputs = JSON.stringify([c[1], TENANTS.tenants.filter(function (t) { return t.key === c[2]; })[0], c[3]]) + ' December 29, 2026 ' + c[5];
  eq(strays(SP.wordsOf(c[4]), inputs), [], 'no number in the deck that was not in the site, the tenant\u2019s file, the drawing or the date (' + c[0] + ')');
  ok(!/clearsky|omega|maximus|silmarillion/i.test(SP.wordsOf(c[4]).join('\n')), 'and no brand but the tenant\u2019s (' + c[0] + ')');
});
ok(SP.wordsOf(A).length > SP.wordsOf(A, true).length && !/Read:|Missing:/.test(SP.wordsOf(A, true).join('\n')), 'the notes are the presenter\u2019s: none of them is on a slide\u2019s face');

/* ── 7. the source ───────────────────────────────────────────────────── */
['scripts/site-package.js', 'scripts/_lib/site-package.js', 'scripts/_lib/site-package-deck.js', 'scripts/_lib/site-package-drawing.js', 'scripts/_lib/cabinet-fit.js', 'scripts/_lib/lot-hazards.js'].forEach(function (f) {
  var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  ok(src.split('\n').slice(0, 3).join('\n').indexOf('\u00a9 2025\u20132026 ClearSky Energy Solutions LLC. Proprietary and Confidential.') >= 0, f + ' carries the notice');
  ok(!/wolf|solela|\bWIP\b|\(\d{3}\) \d{3}-\d{4}|@[a-z]+\.(com|example)/i.test(src), 'no party is named in ' + f);
  ok(!/process\.exit\s*\(/.test(src) && !/process\.env/.test(src), f + ' never calls process.exit() and reads no key');
});
var cliSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'site-package.js'), 'utf8');
var libSrc = fs.readFileSync(path.join(ROOT, 'scripts', '_lib', 'site-package.js'), 'utf8'), drawSrc = fs.readFileSync(path.join(ROOT, 'scripts', '_lib', 'site-package-drawing.js'), 'utf8');
ok(!/require\(['"](fs|http|https|child_process|playwright)['"]\)/.test(libSrc) && !/fetch\(/.test(libSrc), 'the words and the judgement are pure: no disk, no network, no browser');
ok((cliSrc.match(/require\([^)]*\bapi\b[^)]*\)/g) || []).every(function (x) { return /pptx/.test(x); }) && (drawSrc + libSrc).match(/require\([^)]*\)/g).every(function (x) { return !/\bapi\b|verify-token|firebase/.test(x) || /_lib\/osm'/.test(x); }), 'the platform\u2019s engines are reached through scripts/_lib/site-engines.js and nowhere else');
ok(/require\('\.\/_lib\/site-engines'\)\.make\(/.test(cliSrc) && /e\.parcel\(/.test(cliSrc) && /\.lotsAround\(/.test(cliSrc) && /\.footprints\(/.test(cliSrc) && /\.hazards\(/.test(cliSrc), 'the lots, the buildings and the roads are the engines\u2019 own');
ok(!/sendMail|nodemailer|mail\.send|gmail|\.post\(|method:\s*'POST'/i.test(cliSrc + libSrc + drawSrc), 'nothing here sends, mails or posts');

/* ── 8. the files ────────────────────────────────────────────────────── */
var PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
function pic(sheet) { return { data: Buffer.from(PNG), ext: 'png', w: 2600, h: 2100, sheet: sheet, photo: true }; }
function tagsBalance(xml) {
  var re = /<\?[^>]*\?>|<(\/?)([A-Za-z_][\w:.\-]*)(?:\s[^<>]*?)?(\/?)>/g, stack = [], m;
  while ((m = re.exec(xml))) { if (!m[2]) continue; if (m[1]) { if (stack.pop() !== m[2]) return false; } else if (!m[3]) stack.push(m[2]); }
  return stack.length === 0;
}
function textOf(xml) { return (xml.match(/<a:t(?: [^>]*)?>[\s\S]*?<\/a:t>/g) || []).map(function (t) { return t.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }); }
async function open(buf) {
  var z = await JSZip.loadAsync(buf), out = {}, names = Object.keys(z.files).filter(function (k) { return !z.files[k].dir; }), i;
  for (i = 0; i < names.length; i++) out[names[i]] = /\.(xml|rels)$/.test(names[i]) ? await z.file(names[i]).async('string') : await z.file(names[i]).async('nodebuffer');
  return out;
}
function count(parts, re) { return Object.keys(parts).filter(function (k) { return re.test(k); }).length; }

(async function () {
  var ownerDeck = DK.owner(B, { site: pic('EE 1.0 SITE LAYOUT'), bess: pic('EE 1.1 BESS LAYOUT') }); ownerDeck.at = '2026-12-29T15:00:00Z';
  var buf = await PPTX.build(ownerDeck), parts = await open(buf);
  ok(buf.slice(0, 2).toString() === 'PK' && parts['[Content_Types].xml'] && parts['ppt/presentation.xml'] && parts['_rels/.rels'], 'the owner pitch is a real .pptx: a zip with its parts');
  eq([count(parts, /^ppt\/slides\/slide\d+\.xml$/), count(parts, /^ppt\/notesSlides\/notesSlide\d+\.xml$/), count(parts, /^ppt\/notesMasters\/notesMaster1\.xml$/), count(parts, /^ppt\/media\/image\d+\.png$/)], [8, 8, 1, 2], 'eight slides, each with speaker notes, and the two plans');
  ok(Object.keys(parts).filter(function (k) { return /\.(xml|rels)$/.test(k); }).every(function (k) { return tagsBalance(parts[k]); }), 'every part is well-formed');
  eq(B.slides.map(function (x, i) { return textOf(parts['ppt/slides/slide' + (i + 1) + '.xml']).indexOf(x.title) >= 0; }), [true, true, true, true, true, true, true, true], 'each slide carries its title, in order');
  ok(B.slides.every(function (x, i) { var t = textOf(parts['ppt/slides/slide' + (i + 1) + '.xml']); return t.indexOf(SP.FOOTER) >= 0 && t.indexOf('DRAFT') >= 0 && t.indexOf('Acme Storage Partners') >= 0; }), 'every slide wears the tenant\u2019s name, DRAFT, and the footer that says it is not sent and is for Thomas\u2019s approval');
  ok(B.slides.every(function (x, i) { var t = textOf(parts['ppt/notesSlides/notesSlide' + (i + 1) + '.xml']); return x.notes.every(function (l) { return t.indexOf(l) >= 0; }) && t.indexOf(SP.FOOTER) >= 0; }), 'every slide\u2019s notes are in the file, with the footer');
  ok(/<p:pic>/.test(parts['ppt/slides/slide3.xml']) && /<p:pic>/.test(parts['ppt/slides/slide4.xml']) && !/<p:pic>/.test(parts['ppt/slides/slide5.xml']), 'the plans are pictures on their two slides');
  ok(/<p:sp>/.test(parts['ppt/slides/slide5.xml']) && !/<p:pic>/.test(parts['ppt/slides/slide1.xml']) && textOf(parts['ppt/slides/slide5.xml']).indexOf('$1.25 per sq ft a year') >= 0, 'the words are text in shapes, so they stay editable');
  var all = []; Object.keys(parts).forEach(function (k) { if (/^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(k)) all = all.concat(textOf(parts[k])); });
  eq(strays(all, JSON.stringify([siteB, TENANTS.tenants[0], sumB]) + ' December 29, 2026 ' + HA.FIELDS.filter(function (f) { return f.key === 'termOption'; })[0].words['2']), [], 'the written file carries no number that was not in the input');
  ok(!/clearsky|omega|maximus/i.test(all.join('\n')) && !/clearsky|omega/i.test(parts['docProps/core.xml']), 'and no name but the tenant\u2019s, in the slides, the notes or the file\u2019s properties');
  ok(/<dc:title>Owner pitch - DRAFT - Acme Storage Partners<\/dc:title>/.test(parts['docProps/core.xml']), 'the file\u2019s title says DRAFT');
  var noPics = await open(await PPTX.build(DK.owner(D, {})));
  eq([count(noPics, /^ppt\/slides\/slide\d+\.xml$/), count(noPics, /^ppt\/media\//)], [8, 0], 'with no drawing the deck is still its eight slides, with no picture');
  ok(!/clearsky|omega/i.test(DK.owner.toString() + fs.readFileSync(path.join(ROOT, 'scripts', '_lib', 'site-package-deck.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'the layout holds no brand of its own');

  /* the system's mark and the units' numbered tags: shapes on the pictures, placed from the drawing's own fractions */
  var named = function (els, re) { return els.filter(function (e) { return re.test(e.name || ''); }); };
  var apart = function (a, b) { return a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6; };
  var inside = function (e, f) { return e.x >= f.x - 1e-6 && e.y >= f.y - 1e-6 && e.x + e.w <= f.x + f.w + 1e-6 && e.y + e.h <= f.y + f.h + 1e-6; };
  var markedDeck = DK.owner(G, { site: Object.assign(pic('EE 1.0 SITE LAYOUT'), { system: SYSTEM }), bess: Object.assign(pic('EE 1.1 BESS LAYOUT'), { w: 2400, h: 800, marks: MARKS }) });
  var e3 = markedDeck.slides[2].els, e4 = markedDeck.slides[3].els, f3 = named(e3, /^Site layout$/)[0], f4 = named(e4, /^Equipment layout$/)[0];
  var box = named(e3, /^System outline$/)[0], lab = named(e3, /^System label$/)[0];
  ok(box && lab && inside(box, f3) && inside(lab, f3) && apart(box, lab) && lab.paras[0].text === 'System, as drawn', 'the system is outlined on the site picture, with its words beside the outline');
  ok(box.x <= f3.x + SYSTEM.x0 * f3.w && box.x + box.w >= f3.x + SYSTEM.x1 * f3.w && box.y <= f3.y + SYSTEM.y0 * f3.h && box.y + box.h >= f3.y + SYSTEM.y1 * f3.h && box.h >= 0.3 && !box.fill, 'the outline holds the whole of where the drawing says the system stands, is never too small to see, and hides nothing');
  ok(Math.abs((box.x + box.w / 2) - (f3.x + (SYSTEM.x0 + SYSTEM.x1) / 2 * f3.w)) < 1e-6 && Math.abs((box.y + box.h / 2) - (f3.y + (SYSTEM.y0 + SYSTEM.y1) / 2 * f3.h)) < 1e-6, 'and is centred there: up on the picture is up on the drawing');
  var tags = named(e4, /^Tag \d+$/), onPic = tags.filter(function (e) { return e.x >= f4.x; }), onList = tags.filter(function (e) { return e.x < f4.x; });
  eq([onPic.map(function (e) { return e.name; }), onList.map(function (e) { return e.name; })], [['Tag 1', 'Tag 2', 'Tag 3', 'Tag 4', 'Tag 5', 'Tag 6'], ['Tag 1', 'Tag 2', 'Tag 3', 'Tag 4', 'Tag 5', 'Tag 6']], 'each kind of unit wears its number twice: on its line and on the picture');
  ok(onPic.every(function (e, i) { var m = MARKS[i]; return inside(e, f4) && Math.abs((e.x + e.w / 2) - (f4.x + (m.x0 + m.x1) / 2 * f4.w)) < 1e-6 && e.y + e.h <= f4.y + m.y0 * f4.h + 1e-6; }), 'a tag sits over its own unit, just above it, inside the picture');
  ok(onPic.every(function (a, i) { return onPic.every(function (b, j) { return i === j || apart(a, b); }); }), 'and no tag is on another');
  var tightMarks = MARKS.map(function (m, i) { return i < 3 ? { x0: 0.5 + i * 0.012, y0: 0.45, x1: 0.51 + i * 0.012, y1: 0.55 } : m; });
  var tightTags = named(DK.owner(G, { site: pic('x'), bess: Object.assign(pic('y'), { w: 2400, h: 800, marks: tightMarks }) }).slides[3].els, /^Tag \d+$/).filter(function (e) { return e.x >= f4.x; });
  ok(tightTags.length === 6 && tightTags.every(function (a, i) { return tightTags.every(function (b, j) { return i === j || apart(a, b); }) && inside(a, f4); }), 'units that stand close together get tags that step clear of each other');
  ok(named(DK.owner(G, { site: pic('x'), bess: pic('y') }).slides[3].els, /^Tag \d+$/).length === 0 && named(DK.owner(G, { site: pic('x'), bess: pic('y') }).slides[2].els, /^System/).length === 0, 'a picture that does not say where the units are gets no tag and no outline, whatever the content asks');
  var mk = await open(await PPTX.build(markedDeck)), mkAll = []; Object.keys(mk).forEach(function (k) { if (/^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(k)) mkAll = mkAll.concat(textOf(mk[k])); });
  ok(/name="System outline"/.test(mk['ppt/slides/slide3.xml']) && /name="System label"/.test(mk['ppt/slides/slide3.xml']) && (mk['ppt/slides/slide4.xml'].match(/name="Tag \d+"/g) || []).length === 12 && Object.keys(mk).every(function (k) { return !/\.(xml|rels)$/.test(k) || tagsBalance(mk[k]); }), 'they are shapes in the file, so a person can move them');
  eq(strays(mkAll, JSON.stringify([SITE, TENANTS.tenants[0], summary()]) + ' December 29, 2026').filter(function (x) { return [1, 2, 3, 4, 5, 6].indexOf(x) < 0; }), [], 'the tags\u2019 own numbers are the only ones the file adds');

  /* the Mac's own preview repeats connector lines and rounded shapes on later slides and does not draw a hairline: the decks use neither */
  var shapes = []; [markedDeck, ownerDeck, DK.owner(D, {})].forEach(function (dk) { dk.slides.forEach(function (sl) { shapes = shapes.concat(sl.els); }); });
  ok(shapes.length > 150 && shapes.every(function (e) { return e.t !== 'line' && e.t !== 'poly' && !e.round; }) && !/<p:cxnSp>|roundRect|custGeom/.test(Object.keys(mk).filter(function (k) { return /^ppt\/slides\/slide\d+\.xml$/.test(k); }).map(function (k) { return mk[k]; }).join('')), 'every rule, tag and outline is a plain rectangle: ' + shapes.length + ' shapes');
  ok(shapes.filter(function (e) { return e.t === 'rect' && e.fill && !e.paras && e.h < 0.05; }).every(function (e) { return e.h >= 1 / 72 - 1e-9; }) && shapes.some(function (e) { return /\(line to fill\)$/.test(e.name || ''); }), 'a rule is a point or more thick, the blank lines to fill among them');

  /* the writer's speaker notes: only where a slide has them, and a deck without any is as it always was */
  var plainDeck = await open(await PPTX.build({ title: 'x', slides: [{ els: [{ t: 'text', x: 1, y: 1, w: 3, h: 1, text: 'one' }] }, { els: [] }] }));
  ok(count(plainDeck, /notes/i) === 0 && !/notesMaster/.test(plainDeck['ppt/presentation.xml'] + plainDeck['ppt/_rels/presentation.xml.rels'] + plainDeck['[Content_Types].xml']), 'a deck with no notes carries no notes part');
  eq((plainDeck['ppt/_rels/presentation.xml.rels'].match(/<Relationship /g) || []).length, 4, 'and its relationships are the master, the theme and its slides');
  var some = await open(await PPTX.build({ title: 'x', slides: [{ els: [{ t: 'image', x: 0, y: 0, w: 1, h: 1, data: Buffer.from(PNG), ext: 'png' }], notes: 'first line\nsecond <line> & more' }, { els: [] }] }));
  eq([count(some, /^ppt\/notesSlides\/notesSlide1\.xml$/), count(some, /^ppt\/notesSlides\/notesSlide2\.xml$/)], [1, 0], 'notes are written for the slide that has them and no other');
  eq(textOf(some['ppt/notesSlides/notesSlide1.xml']), ['first line', 'second <line> & more'], 'a line a paragraph, escaped');
  ok(/Id="rId2"[^>]*Target="\.\.\/media\/image1\.png"/.test(some['ppt/slides/_rels/slide1.xml.rels']) && /Id="rId3"[^>]*notesSlide1\.xml/.test(some['ppt/slides/_rels/slide1.xml.rels']), 'the picture keeps its relationship id; the notes come after it');
  ok(/<p:notesMasterIdLst><p:notesMasterId r:id="rId5"\/><\/p:notesMasterIdLst><p:sldIdLst>/.test(some['ppt/presentation.xml']) && /Id="rId5"[^>]*notesMasters\/notesMaster1\.xml/.test(some['ppt/_rels/presentation.xml.rels']), 'the notes master is the presentation\u2019s last relationship');
  ok(/notesMaster\+xml/.test(some['[Content_Types].xml']) && /notesSlide\+xml/.test(some['[Content_Types].xml']) && /theme2\.xml/.test(some['[Content_Types].xml']) && !!some['ppt/theme/theme2.xml'], 'and each new part has its content type');

  /* the 10% set's PowerPoint is the editor's own sheet module's: nothing here lays a sheet on a slide */
  eq(Object.keys(DK).sort(), ['COLORS', 'owner'], 'the deck module lays out the owner pitch and nothing else');
  var cliSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'site-package.js'), 'utf8'), drawSrc = fs.readFileSync(path.join(ROOT, 'scripts', '_lib', 'site-package-drawing.js'), 'utf8');
  ok(/put\('drawing-pptx', SP\.NAMES\.sheets, dr\.pptx\)/.test(cliSrc) && (cliSrc.match(/PPTX\.build\(/g) || []).length === 1 && /put\('deck-pptx', SP\.NAMES\.deck, await PPTX\.build\(deck\)\)/.test(cliSrc), 'the CLI writes the set\u2019s PowerPoint as the drawing handed it down, and builds one deck only, the owner\u2019s');
  ok(/S\.toPptx\(built\)/.test(drawSrc) && !/require\([^)]*pptx/.test(drawSrc) && !/JSZip/.test(drawSrc), 'the driver takes it from the sheet module and has no PowerPoint writer of its own');

  /* ── 9. the CLI ──────────────────────────────────────────────────────── */
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tsitepackage-')), home = path.join(tmp, 'home'), empty = path.join(tmp, 'empty');
  fs.mkdirSync(path.join(home, 'inputs', 'land'), { recursive: true }); fs.mkdirSync(path.join(home, 'data', 'land'), { recursive: true }); fs.mkdirSync(empty);
  fs.writeFileSync(path.join(home, 'inputs', 'land', 'agreement.json'), JSON.stringify(TENANTS));
  fs.writeFileSync(path.join(home, 'data', 'land', 'screen.json'), JSON.stringify(SCREEN));
  function file(name, obj) { var f = path.join(tmp, name); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; }
  /* a lot and a building round the point, so nothing is looked up */
  var LOT = [[-88.2510, 41.4995], [-88.2490, 41.4995], [-88.2490, 41.5005], [-88.2510, 41.5005]], BLD = [[-88.2506, 41.4998], [-88.2502, 41.4998], [-88.2502, 41.5001], [-88.2506, 41.5001]];
  var CLEAR = { source: 'OpenStreetMap', osm: true, read: { roads: true, water: true, pipelines: true }, list: [] };
  var still = function () { return { hazards: function () { return Promise.resolve(CLEAR); }, close: function () {} }; };
  var siteFile = file('site.json', Object.assign({}, SITE, { lots: [LOT], buildings: [BLD] })), seen = [], grounds = [];
  var PAGE_PPTX = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(' stand-in for the page\u2019s own PowerPoint of the set, kept as it came down')]);
  function drawing(sum, more) { return function (p, g) { seen.push(p); grounds.push(g); return Promise.resolve(Object.assign({ pdf: Buffer.from('%PDF-1.4 stand-in'), pptx: PAGE_PPTX, dxf: Buffer.from('0\nSECTION\nstand-in'), record: {},
    sheets: SHEETS.map(function (r) { return { number: r[0], title: r[1], w: 3400, h: 2200, png: Buffer.from(PNG), wantsPhoto: r[2], photo: r[2] }; }),
    pictures: { site: pic('EE 1.0 SITE LAYOUT'), bess: pic('EE 1.1 BESS LAYOUT') }, summary: sum || summary() }, more || {})); }; }
  var NOW = '2026-12-29T15:00:00Z';

  var r1 = await CLI.run({ site: siteFile, tenant: 'acme', home: home, now: NOW }, { engines: still, draw: drawing() });
  eq([r1.ok, r1.dir, r1.site, r1.tenant], [true, path.join(home, 'data', 'land', 'packages', '2026-12-29-sample-yard'), { id: 'yard-1', name: 'Sample yard', address: SITE.address }, 'acme'], 'the answer: the folder under the home, by day and site; the site; the tenant');
  eq(r1.files.map(function (f) { return f.kind; }), ['drawing-pdf', 'drawing-dxf', 'sheet-png', 'sheet-png', 'sheet-png', 'sheet-png', 'sheet-png', 'sheet-png', 'sheet-png', 'drawing-pptx', 'deck-pptx', 'manifest'], 'the files, by kind');
  eq(r1.files.map(function (f) { return f.name; }).filter(function (x) { return !/^Sheet/.test(x); }), ['10 Percent Design.pdf', '10 Percent Design.dxf', '10 Percent Design.pptx', 'Owner pitch - DRAFT.pptx', 'package.json'], 'and their names');
  eq(r1.files.filter(function (f) { return f.kind === 'sheet-png'; }).map(function (f) { return f.name; })[2], 'Sheet 3 - EE 1.0 SITE LAYOUT.png', 'a sheet\u2019s picture is named for its sheet');
  ok(r1.files.every(function (f) { return fs.statSync(path.join(r1.dir, f.name)).size === f.bytes && f.bytes > 0; }), 'every file is on disk at the size the answer gives, the manifest included');
  var man = JSON.parse(fs.readFileSync(path.join(r1.dir, 'package.json'), 'utf8'));
  eq(Object.keys(man).sort(), ['approvals', 'at', 'dir', 'files', 'gaps', 'ok', 'read', 'site', 'status', 'tenant'], 'the manifest: the answer\u2019s fields, and when, the status and the approvals');
  eq([man.status, man.at, man.approvals], ['draft', '2026-12-29T15:00:00.000Z', ['first contact with an owner', 'any number']], 'it is a draft, and the approvals that stand are named');
  eq([man.ok, man.dir, man.site, man.tenant, man.files, man.read, man.gaps], [r1.ok, r1.dir, r1.site, r1.tenant, r1.files, r1.read, r1.gaps], 'and the rest is the answer\u2019s, word for word');
  ok(has(r1.read, /^site yard-1, from site\.json: address, coordinates, acres, owner of record, utility, substation$/) && has(r1.read, /^tenant acme, from agreement\.json: name, attn, email, phone, web$/) && has(r1.read, /^located by the coordinates on file$/), 'what was read, and from where: ' + r1.read.slice(0, 3).join(' | '));
  ok(has(r1.gaps, /^battery size not on file: the set shows the lot as it stands/) && has(r1.gaps, /^lease terms not on file/) && has(r1.gaps, /^who we are: only the tenant's name/), 'what is missing: the battery size, the terms, the company\u2019s own words');
  eq([seen.length, seen[0].battery, seen[0].customer, grounds[0].lots.map(function (l) { return l.ring; }), grounds[0].buildings, grounds[0].hazards.osm], [1, null, 'Acme Storage Partners', [LOT], [BLD], true], 'the set was asked for once, for this site, on the outlines on file, with no battery nobody sized');
  var deckParts = await open(fs.readFileSync(path.join(r1.dir, 'Owner pitch - DRAFT.pptx')));
  eq([count(deckParts, /^ppt\/slides\/slide\d+\.xml$/), count(deckParts, /^ppt\/notesSlides\/notesSlide\d+\.xml$/)], [8, 8], 'the owner deck on disk: eight slides, each with its notes');
  eq(fs.readFileSync(path.join(r1.dir, '10 Percent Design.pdf')).toString(), '%PDF-1.4 stand-in', 'the PDF is the sheets\u2019 own export, byte for byte');
  ok(Buffer.compare(fs.readFileSync(path.join(r1.dir, '10 Percent Design.pptx')), PAGE_PPTX) === 0, 'and so is the set\u2019s PowerPoint: the file the page handed down, not a deck assembled here');

  /* no tenant: the drawing is still made, and the deck is refused in words */
  var r2 = await CLI.run({ site: siteFile, home: home, out: path.join(tmp, 'no-tenant'), now: NOW }, { engines: still, draw: drawing() });
  ok(r2.ok && r2.tenant === '' && !r2.files.some(function (f) { return f.kind === 'deck-pptx'; }) && r2.files.some(function (f) { return f.kind === 'drawing-pdf'; }), 'with no tenant the drawing is made and there is no deck');
  ok(has(r2.gaps, /^no owner pitch deck: No tenant was named, so there is no owner pitch deck: its brand is the tenant's name and nothing else, and there is no default\. Name one with --tenant\.$/), 'and the gaps say why, in words');
  eq([seen[1].customer, seen[1].tenPct.developer], ['', ''], 'nobody is named on the drawing either');
  var r3 = await CLI.run({ site: siteFile, only: 'drawing', home: home, out: path.join(tmp, 'only-drawing'), now: NOW }, { engines: still, draw: drawing() });
  ok(r3.ok && !r3.files.some(function (f) { return f.kind === 'deck-pptx'; }) && !has(r3.gaps, /owner pitch deck/), '--only drawing asks for no deck, so none is missed');
  var r4 = await CLI.run({ site: siteFile, tenant: 'acme', only: 'deck', home: home, out: path.join(tmp, 'only-deck'), now: NOW }, { engines: still, draw: drawing() });
  eq(r4.files.map(function (f) { return f.kind; }), ['deck-pptx', 'manifest'], '--only deck writes the deck and the manifest');
  var before = seen.length, e5 = null;
  try { await CLI.run({ site: siteFile, only: 'deck', home: home, out: path.join(tmp, 'x'), now: NOW }, { engines: still, draw: drawing() }); } catch (e) { e5 = e; }
  ok(e5 && e5.refused && e5.message === SP.NO_TENANT && seen.length === before && !fs.existsSync(path.join(tmp, 'x')), '--only deck with no tenant is refused before anything is drawn or written');

  /* a later run into the same folder keeps what it did not rewrite, and says so */
  var r6 = await CLI.run({ site: siteFile, only: 'drawing', home: home, now: '2026-12-29T18:00:00Z' }, { engines: still, draw: drawing() });
  ok(r6.dir === r1.dir && r6.files.some(function (f) { return f.kind === 'deck-pptx'; }) && has(r6.gaps, /^Owner pitch - DRAFT\.pptx is from an earlier run \(2026-12-29\): this run did not rewrite it\.$/), 'a file an earlier run left is still listed, and said to be earlier');

  /* every outline is its own lot, so the sheets add all of them up */
  var fiveFile = file('five.json', Object.assign({}, SITE, { apn: 'A-1, A-2', lots: [LOT, LOT.map(function (q) { return [q[0] + 0.002, q[1]]; })], buildings: [] })), partFile = file('part.json', Object.assign({}, SITE, { apn: 'A-1', lots: [LOT, LOT.map(function (q) { return [q[0] + 0.002, q[1]]; })], buildings: [] }));
  await CLI.run({ site: fiveFile, only: 'drawing', home: home, out: path.join(tmp, 'five'), now: NOW }, { engines: still, draw: drawing() });
  await CLI.run({ site: partFile, only: 'drawing', home: home, out: path.join(tmp, 'part'), now: NOW }, { engines: still, draw: drawing() });
  eq(grounds.slice(-2).map(function (g) { return g.lots.map(function (l) { return l.apn; }); }), [['A-1', 'A-2'], ['A-1, part 1', 'A-1, part 2']], 'two outlines never share a parcel number');

  /* sheets that hand no PowerPoint down */
  var rNo = await CLI.run({ site: siteFile, tenant: 'acme', home: home, out: path.join(tmp, 'no-pptx'), now: NOW }, { engines: still, draw: drawing(null, { pptx: null }) });
  ok(!rNo.files.some(function (f) { return f.kind === 'drawing-pptx'; }) && !fs.existsSync(path.join(rNo.dir, '10 Percent Design.pptx')) && has(rNo.gaps, /^the sheets handed down no PowerPoint of the set, so 10 Percent Design\.pptx is not in the folder\.$/), 'sheets that hand no PowerPoint down leave none in the folder, and the gaps say so: none is made up here');

  /* a battery given on the command line stands over the file, and is said */
  var r7 = await CLI.run({ site: siteFile, tenant: 'acme', kw: '2000', kwh: '8000', kind: 'fom', home: home, out: path.join(tmp, 'given'), now: NOW }, { engines: still, draw: drawing(summary({ kw: 2000, kwh: 8000, hours: 4 })) });
  eq(seen[seen.length - 1].battery, { kw: 2000, kwh: 8000, cabinets: 32 }, 'a battery and a mark given for the run are what the set is asked for');
  ok(has(r7.read, /^given on the command line for this run, not read from the record: battery kW, battery kWh, FOM or BTM$/) && !has(r7.gaps, /battery size not on file/), 'and the read says they were given, not read');

  /* a parcel of the land book: its lots are found by its number on the county's map */
  var sq = function (w, e) { return [[w, 41.4995], [e, 41.4995], [e, 41.5005], [w, 41.5005], [w, 41.4995]]; };
  function county(o) { return function () { return Object.assign(still(), { parcel: function () { return Promise.resolve({ status: 200, body: o.at || { ok: false } }); }, lotsAround: function () { return Promise.resolve({ lots: o.lots || [], failed: [] }); }, footprints: function () { return Promise.resolve(o.buildings || { ok: true, list: [], near: [], partial: false }); }, hazards: function () { return Promise.resolve(o.hazards || CLEAR); } }); }; }
  var TWO = [{ id: '01-02-003', source: 'zz', rings: [sq(-88.2510, -88.2500)] }, { id: '01-02-004', source: 'zz', rings: [sq(-88.2500, -88.2490)] }, { id: '09-09-009', source: 'zz', rings: [sq(-88.2490, -88.2480)] }];
  var r8 = await CLI.run({ parcel: 'ZZ-TEST-1', tenant: 'acme', home: home, now: NOW }, { engines: county({ lots: TWO }), draw: drawing() }), g8 = grounds[grounds.length - 1];
  eq([r8.site.id, r8.site.name, path.basename(r8.dir)], ['ZZ-TEST-1', 'Parcel 01-02-003, Stand-in County, ZZ', '2026-12-29-parcel-01-02-003-stand-in-county-zz'], 'a parcel is read from the book\u2019s screen under the home');
  eq([g8.lots.length, g8.lots[0].apn, g8.lot.byNumber, g8.said], [1, '01-02-003', true, { read: true, count: 0, given: false }], 'its lot is the one its number names, never the one beside it');
  ok(has(r8.read, /^site ZZ-TEST-1, from the land book:/) && has(r8.read, /it is not drawn$/) && has(r8.gaps, /battery size not on file/) && seen[seen.length - 1].battery === null, 'its battery is not the screen\u2019s per-site figure: none is drawn, and that is said');
  var twoFile = file('two.json', Object.assign({}, SITE, { apn: '01-02-003, 01-02-004, 01-02-777' }));
  await CLI.run({ site: twoFile, only: 'drawing', home: home, out: path.join(tmp, 'two'), now: NOW }, { engines: county({ lots: TWO }), draw: drawing() }); g8 = grounds[grounds.length - 1];
  eq([g8.lots.map(function (l) { return l.apn; }), g8.lot.missing.length], [['01-02-003', '01-02-004'], 1], 'a property on two lots is drawn on both, and the number the county does not have is kept as missing');
  /* 2027-01-02: one lot with a hole in it, and a lot in two pieces, were called "Lot 1" and "Lot 2" */
  var hole = [[-88.2506, 41.4998], [-88.2504, 41.4998], [-88.2504, 41.5002], [-88.2506, 41.5002], [-88.2506, 41.4998]];
  await CLI.run({ site: file('hole.json', Object.assign({}, SITE, { apn: 'Block 12 Lot 3' })), only: 'drawing', home: home, out: path.join(tmp, 'hole'), now: NOW }, { engines: county({ lots: [{ id: '0711_12_3', source: 'nj', rings: [sq(-88.2510, -88.2500), hole] }] }), draw: drawing() });
  eq(grounds[grounds.length - 1].lots.map(function (l) { return l.apn; }), ['0711_12_3'], 'a lot with a hole is one lot, under its own number');
  await CLI.run({ site: file('parts.json', Object.assign({}, SITE, { apn: 'Block 12 Lots 3, 4' })), only: 'drawing', home: home, out: path.join(tmp, 'parts'), now: NOW }, { engines: county({ lots: [{ id: '0711_12_3', source: 'nj', rings: [sq(-88.2510, -88.2500), sq(-88.2530, -88.2520)] }, { id: '0711_12_4', source: 'nj', rings: [sq(-88.2500, -88.2490)] }] }), draw: drawing() });
  eq(grounds[grounds.length - 1].lots.map(function (l) { return l.apn; }), ['0711_12_3, part 1', '0711_12_3, part 2', '0711_12_4'], 'pieces keep the number of the lot they belong to');
  var noLotFile = file('nolot.json', SITE), eL = null, near = { ok: true, apn: 'NB-1', nearest: true, nearestFt: 40, ring: [[41.4995, -88.2510], [41.4995, -88.2490], [41.5005, -88.2490], [41.5005, -88.2510]] }, wasL = seen.length;
  try { await CLI.run({ site: noLotFile, only: 'drawing', home: home, out: path.join(tmp, 'nolot'), now: NOW }, { engines: county({ at: near }), draw: drawing() }); } catch (e) { eL = e; }
  ok(eL && eL.refused && /^The lot was not found, so nothing was drawn: the point is on no lot, and the nearest one \(NB-1, 40 ft away\) may be a neighbour's\. /.test(eL.message) && seen.length === wasL && !fs.existsSync(path.join(tmp, 'nolot')), 'the nearest lot is never taken for the site\u2019s by itself: ' + (eL && eL.message));
  await CLI.run({ site: noLotFile, only: 'drawing', near: true, home: home, out: path.join(tmp, 'nolot'), now: NOW }, { engines: county({ at: near }), draw: drawing() }); g8 = grounds[grounds.length - 1];
  eq([g8.lot.nearest, g8.lot.nearestFt, g8.lots[0].apn], [true, 40, 'NB-1'], '--near takes it, and it is carried as the nearest');

  /* --only fit: a count, no file, and no battery needed */
  var wasF = seen.length, rf = await CLI.run({ site: siteFile, only: 'fit', kw: '2000', home: home, now: NOW }, { engines: still, draw: drawing() });
  ok(rf.ok && rf.whole === true && rf.dir === undefined && rf.fit.need === 32 && rf.fit.cabinets.map(function (x) { return x.clearFt; }).join() === '10,5,3' && rf.fit.cabinets[0].fit > 100 && /Kept off the roads, water and pipelines on the map\./.test(rf.fit.note) && seen.length === wasF, 'the cabinets that fit at each clearance, with nothing drawn or written: ' + JSON.stringify(rf.fit.cabinets));
  var rs = await CLI.run({ site: noLotFile, only: 'fit', near: true, home: home, now: NOW }, { engines: county({ at: near, buildings: { ok: false }, hazards: { source: 'x', osm: false, read: { roads: true, water: true, pipelines: true }, list: [] } }), draw: drawing() });
  ok(rs.whole === false && has(rs.gaps, /the building record did not answer in full/) && /were not all read/.test(rs.fit.note), 'a count on half the records is said not to be a measurement yet');

  /* an address alone is located by the Dev Co run's own rule */
  var closed = 0, asked = [];
  function engines(g) { return function () { return { hazards: function () { return Promise.resolve(CLEAR); }, footprints: function () { return Promise.resolve({ ok: true, list: [], near: [] }); }, parcel: function () { return Promise.resolve({ status: 200, body: { ok: true, apn: 'AT-1', acres: 2, ring: [[41.2495, -88.5010], [41.2495, -88.4990], [41.2505, -88.4990], [41.2505, -88.5010]] } }); }, geocode: function (a) { asked.push(a); return Promise.resolve(g); }, close: function () { closed++; } }; }; }
  var addrFile = file('addr.json', { name: 'Sample field', address: '7 Sample Ln, Exampleton, ZZ 00001' }), e9 = null, was = seen.length;
  try { await CLI.run({ site: addrFile, tenant: 'acme', home: home, out: path.join(tmp, 'y'), now: NOW }, { engines: engines({ lat: 41, lng: -88, precision: 'city', resolved: 'Exampleton, ZZ', provider: 'stand-in' }), draw: drawing() }); } catch (e) { e9 = e; }
  ok(e9 && e9.refused && /^The address resolved only to its city \(Exampleton, ZZ\), not to the property itself\. A drawing there would be of another property\./.test(e9.message), 'an address that resolves only to a town is refused: ' + (e9 && e9.message));
  ok(seen.length === was && closed === 1 && !fs.existsSync(path.join(tmp, 'y')), 'nothing is drawn or written, and the engines are closed');
  var r10 = await CLI.run({ site: addrFile, tenant: 'acme', home: home, out: path.join(tmp, 'z'), now: NOW }, { engines: engines({ lat: 41.25, lng: -88.5, precision: 'exact', resolved: '7 Sample Ln, Exampleton, ZZ', provider: 'stand-in' }), draw: drawing() });
  eq([grounds[grounds.length - 1].lots[0].apn, asked[asked.length - 1], closed], ['AT-1', '7 Sample Ln, Exampleton, ZZ 00001', 2], 'an address that resolves to the property is drawn on the lot at that point');
  ok(has(r10.read, /^located by address match \(stand-in\): 7 Sample Ln, Exampleton, ZZ$/), 'and the read says how it was located');
  var FR = require('../feasibility-run');
  ok(typeof FR.locate === 'function' && /require\('\.\/feasibility-run'\)\.locate\(/.test(cliSrc) && !/precision\s*[!=]==?/.test(cliSrc), 'the rule is feasibility-run\u2019s own locate(), reused and not copied');

  /* the answer on stdout, through main() */
  var wrote = [], aside = [], real = process.stdout.write, realErr = process.stderr.write, sayBefore = console.log, answerFile = path.join(tmp, 'answers', 'a.json'), code;
  /* the engines say each lookup on console.log as they make it (the parcel reader's own line): the stand-in does the same */
  var chatty = function (p) { console.log('[parcel] stand-in at', 41.5, -88.25); console.info('a second line'); return drawing()(p, {}); };
  process.stdout.write = function (x) { wrote.push(String(x)); return true; };
  process.stderr.write = function (x) { aside.push(String(x)); return true; };
  try { code = await CLI.main(['--site', siteFile, '--tenant', 'acme', '--home', home, '--out', path.join(tmp, 'main'), '--answer', answerFile], { engines: still, draw: chatty }); } finally { process.stdout.write = real; process.stderr.write = realErr; }
  var ans = JSON.parse(wrote.join(''));
  eq([code, wrote.length, /\n$/.test(wrote[0]), Object.keys(ans).sort()], [0, 1, true, ['dir', 'files', 'gaps', 'ok', 'read', 'site', 'tenant']], 'main prints one JSON object, the answer, and returns 0');
  ok(/^\[parcel\] stand-in at 41\.5 -88\.25\n/.test(aside.join('')) && /a second line\n/.test(aside.join('')) && console.log === sayBefore, 'what an engine says while it works goes to stderr, never into the answer, and console.log is put back: ' + JSON.stringify(aside));
  eq(JSON.parse(fs.readFileSync(answerFile, 'utf8')), ans, '--answer writes the same answer to a file');

  /* the refusals, through the real command: none of them reaches a browser or the network */
  function cli(args) { var r = cp.spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'site-package.js')].concat(args), { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr, json: JSON.parse(r.stdout) }; }
  var c = cli([]);
  ok(c.code === 2 && c.json.ok === false && /Name the site: --site <file\.json>, or --parcel <id>/.test(c.json.error) && c.out.split('\n').length === 2 && c.err === '', 'no site named: an error in words, exit 2, one line of JSON');
  c = cli(['--site', path.join(tmp, 'nope.json')]); ok(c.code === 2 && /The site file could not be read/.test(c.json.error), 'a site file that is not there: exit 2');
  c = cli(['--site', file('broken.json', '{ not json')]); ok(c.code === 2 && /The site file is not JSON/.test(c.json.error), 'a site file that is not JSON: exit 2');
  c = cli(['--site', siteFile, '--only', 'sheets']); ok(c.code === 2 && /--only takes drawing, deck or fit/.test(c.json.error), 'an --only it does not know: exit 2');
  c = cli(['--site', siteFile, '--parcel', 'ZZ-TEST-1']); ok(c.code === 2 && /not both/.test(c.json.error), '--site and --parcel together: exit 2');
  c = cli(['--site', siteFile, '--only', 'deck', '--home', home]); eq([c.code, c.json], [1, { ok: false, refused: SP.NO_TENANT }], 'the deck with no tenant: refused in words, exit 1');
  c = cli(['--site', siteFile, '--tenant', 'nobody', '--home', home]); ok(c.code === 1 && /^No tenant "nobody" is on file\. The keys on file: acme, bare, nameless\.$/.test(c.json.refused), 'an unknown tenant: refused, exit 1');
  c = cli(['--site', siteFile, '--tenant', 'acme', '--home', empty]); ok(c.code === 1 && /^The tenants are not on file: there is no .*agreement\.json\.$/.test(c.json.refused), 'no tenants file under the home: refused, exit 1');
  c = cli(['--site', file('kind.json', Object.assign({}, SITE, { kind: 'both' })), '--home', home]); ok(c.code === 1 && /It is FOM or BTM/.test(c.json.refused), 'a site file with a value its field does not take: refused, exit 1');
  c = cli(['--parcel', 'ZZ-NOPE', '--home', home]); ok(c.code === 1 && /^No parcel "ZZ-NOPE" is in the land book's screen/.test(c.json.refused), 'a parcel that is not in the book: refused, exit 1');
  c = cli(['--parcel', 'ZZ-TEST-1', '--home', empty]); ok(c.code === 1 && /^The land book has no screen at /.test(c.json.refused), 'no screen under the home: refused, exit 1');
  var refusedFile = path.join(tmp, 'answers', 'r.json');
  c = cli(['--site', siteFile, '--kw', '-5', '--home', home, '--answer', refusedFile]); ok(c.code === 1 && /batteryKw .* not a number above zero/.test(c.json.refused), 'a battery size that is not one: refused, exit 1');
  eq(JSON.parse(fs.readFileSync(refusedFile, 'utf8')), c.json, 'and --answer carries a refusal too');
  fs.rmSync(tmp, { recursive: true, force: true });

  done = true;
  console.log('tsitepackage: ' + n + ' checks passed');
})().catch(function (e) { console.error(e && e.stack || e); process.exitCode = 1; });
