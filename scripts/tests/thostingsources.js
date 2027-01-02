#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * National hosting capacity (DESIGN C6, 2026-10-17). Offline. Holds:
 *   - the ONE registry (api/_lib/hosting-sources.js): its shape, an explicit
 *     entry (verified, account or none) for every utility the editor's
 *     jurisdiction table names in IL FL GA NJ AZ CA CT MA RI, ComEd named
 *     through comed-service.js and never pasted, and a coverage projection
 *     that carries no URL and no field;
 *   - the parse rules and the adapters, on attribute rows recorded from the
 *     live services on 2026-10-17 (research and verification files), one or
 *     more per verified source, with the kW each must give;
 *   - the territory rules (api/_lib/utility-territory.js) and the door
 *     (api/hosting-capacity.js) run end to end on a fake network and a fake
 *     Firestore: Rockford, Decatur, Phoenix, Panama City, Norwalk, Atlanta,
 *     the cache (7 days, 24 hours, never an error), a bot wall, a moved
 *     service, a timeout, outside the states, outside every territory;
 *   - the door's gate, and the browser client's fromHosting in a VM. */
'use strict';
var assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '../..'), count = 0;
function read(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
function ok(v, m) { assert.ok(v, m); count++; }
function eq(a, b, m) { assert.equal(a, b, m); count++; }
function deq(a, b, m) { assert.deepEqual(a, b, m); count++; }
/* firebase-admin is intercepted at load, as tclientadmin.js and thomeclaim.js
   do: CI runs this with no npm install (tests.yml), and api/_lib/admin.js
   requires it at load. Nothing here reaches Firestore or Auth; the stand-in
   only lets the modules load, the same in CI as on a laptop with
   node_modules. */
var Module = require('module'), _load = Module._load;
function noFirebase() { throw new Error('firebase-admin is a stand-in in this test'); }
var FAKE_ADMIN = { apps: [], initializeApp: function () { FAKE_ADMIN.apps.push({}); }, credential: { cert: function (k) { return k; } }, firestore: noFirebase, auth: noFirebase };
Module._load = function (request) { return request === 'firebase-admin' ? FAKE_ADMIN : _load.apply(this, arguments); };
try { require(path.join(ROOT, 'api/_lib/admin.js')); } finally { Module._load = _load; }
var HS = require(path.join(ROOT, 'api/_lib/hosting-sources'));
var UT = require(path.join(ROOT, 'api/_lib/utility-territory'));
var CS = require(path.join(ROOT, 'api/_lib/comed-service'));
var GV = require(path.join(ROOT, 'api/_lib/grid-verdict'));
var H = require(path.join(ROOT, 'api/hosting-capacity'))._helpers;
var T = HS._t;

/* ── the registry ───────────────────────────────────────────────────── */
var STATUS = ['verified', 'metadata', 'candidate', 'account', 'none'];
var keys = {};
HS.ENTRIES.forEach(function (e) {
  ok(/^[a-z0-9-]+$/.test(e.key) && !keys[e.key], 'a unique key: ' + e.key); keys[e.key] = true;
  ok(e.display && Array.isArray(e.eiaIds) && Array.isArray(e.states) && e.states.length, e.key + ' names, ids, states');
  ok(STATUS.indexOf(e.status) >= 0, e.key + ' status');
  ok(e.verifiedAt === HS.VERIFIED_AT || (e.verifiedAt === HS.AZ_VERIFIED_AT && e.states.indexOf('AZ') >= 0)
    || (e.verifiedAt === HS.TX_VERIFIED_AT && e.states.indexOf('TX') >= 0)
    || (e.verifiedAt === HS.PJM_VERIFIED_AT && e.states.some(function (s) { return HS.PJM_STATES.indexOf(s) >= 0; }))
    /* New Jersey's two that the PJM second pass proved again: PSE&G republished its services, PHI its restrictions */
    || (e.verifiedAt === HS.PJM_VERIFIED_AT && ['pseg', 'ace'].indexOf(e.key) >= 0)
    /* read live and wired on the owner's word, 2026-12-10 */
    || (e.verifiedAt === '2026-12-10' && ['bge', 'peco', 'dominion'].indexOf(e.key) >= 0), e.key + ' verified on ' + e.verifiedAt);
  ok(typeof e.note === 'string' && e.note.length > 20, e.key + ' says something plain');
  ok(e.terms, e.key + ' terms');
  e.eiaIds.forEach(function (id) { ok(/^\d{1,6}$/.test(id), e.key + ' EIA id ' + id); });
  if (e.status === 'verified') {
    ok(['arcgis', 'comed', 'envelio'].indexOf(e.kind) >= 0, e.key + ' kind');
    ok(Array.isArray(e.test) && e.test.length === 2 && Array.isArray(e.bbox), e.key + ' test point and box');
    ok(/^https:\/\//.test(e.viewerUrl), e.key + ' hands the person the utility\'s own map');
    ok(['subtract', 'netted', 'context'].indexOf(e.queue) >= 0, e.key + ' states its queue rule');
    ok(e.units && e.grain && e.publishes, e.key + ' units, grain, what it publishes');
    if (e.kind === 'envelio') ok(/\.envelio\.com$/.test(e.envelio.host), e.key + ' navigator host');
    var specs = [e].concat(e.fallback ? [e.fallback] : []);
    specs.forEach(function (sp) {
      (sp.layers || []).forEach(function (l) {
        ok(l.comed || /^https:\/\/[^/]+\/.+\/(Feature|Map)Server$/.test(l.url), e.key + ' layer url ' + l.url);
        ok(Array.isArray(l.ids) && l.ids.length && l.outFields.length && typeof l.read === 'function', e.key + ' layer ids, fields, reader');
        ok(l.outFields.indexOf('*') < 0, e.key + ' asks for named fields only');
      });
    });
  }
});
ok(HS.ENTRIES.length >= 50, HS.ENTRIES.length + ' entries');
/* every utility the editor's jurisdiction table names, in the nine states, is explicit */
var ed = read('editor.html');
var jur = ed.slice(ed.indexOf('var PQ_JURISDICTION = {'), ed.indexOf('var PQ_JURISDICTION = {') + 20000);
var NAMED = {
  'ComEd': 'comed', 'Ameren Illinois': 'ameren-il', 'Florida Power & Light (FPL)': 'fpl', 'Duke Energy Florida': 'duke-fl', 'Tampa Electric (TECO)': 'teco',
  'Florida Public Utilities': 'fpu', 'JEA': 'jea', 'OUC': 'ouc', 'municipals and co-ops': ['fl-munis', 'fl-coops'], 'Georgia Power': 'georgia-power',
  'EMCs (co-ops)': 'ga-emcs', 'municipals': 'ga-munis', 'PSE&G': 'pseg', 'JCP&L': 'jcpl', 'Atlantic City Electric': 'ace', 'Rockland Electric': 'reco',
  'APS': 'aps', 'Tucson Electric Power': 'tep', 'SRP': 'srp', 'PG&E': 'pge', 'SCE': 'sce', 'SDG&E': 'sdge', 'Eversource CT': 'eversource-ct',
  'United Illuminating': 'ui', 'Eversource': 'eversource-ma', 'National Grid': 'ngrid-ma', 'Unitil': 'unitil-ma', 'Rhode Island Energy': 'ri-energy',
  'Oncor': 'oncor', 'CenterPoint Energy': 'centerpoint', 'AEP Texas': 'aep-texas', 'TNMP': 'tnmp', 'Austin Energy': 'austin-energy', 'CPS Energy': 'cps-energy',
  /* "co-ops" is named in five states: each state's own group */
  'co-ops': { TX: 'tx-coops', VA: 'va-coops', KY: 'ky-coops', MI: 'mi-coops', NC: 'nc-coops' },
  /* PJM, 2026-12-09 */
  'Delmarva Power': 'delmarva', 'Delaware Electric Co-op': 'dec-de', 'Pepco': 'pepco', 'BGE': 'bge', 'Potomac Edison': { MD: 'potomac-edison', WV: 'potomac-edison-wv' },
  'PECO': 'peco', 'PPL Electric': 'ppl', 'Duquesne Light': 'duquesne', 'Met-Ed': 'met-ed', 'PENELEC': 'penelec', 'West Penn Power': 'west-penn',
  /* PJM second pass, 2026-12-09 */
  'AEP Ohio': 'aep-ohio', 'FirstEnergy (Ohio Edison, CEI, Toledo Edison)': ['ohio-edison', 'cei', 'toledo-edison'], 'Duke Energy Ohio': 'duke-ohio', 'AES Ohio': 'aes-ohio',
  'Dominion Energy Virginia': 'dominion', 'Appalachian Power': 'appalachian', 'Mon Power': 'mon-power',
  'AES Indiana': 'aes-indiana', 'Duke Energy Indiana': 'duke-indiana', 'NIPSCO': 'nipsco', 'I&M': 'im', 'CenterPoint Indiana': 'centerpoint-in',
  'LG&E / KU': ['lge', 'ku'], 'Duke Energy Kentucky': 'duke-kentucky', 'Kentucky Power': 'kentucky-power', 'DTE Energy': 'dte', 'Consumers Energy': 'consumers',
  'Duke Energy Carolinas': 'duke-carolinas', 'Duke Energy Progress': 'duke-progress', 'Dominion Energy NC': 'dominion',
  'TVA local power companies (Nashville Electric, MLGW, Knoxville Utilities and others)': 'tn-lpcs' };
HS.STATES.forEach(function (st) {
  var m = new RegExp('\\b' + st + ":\\{utils:\\[([^\\]]*)\\]").exec(jur);
  ok(m, st + ' is in the editor\'s jurisdiction table');
  m[1].split(/',\s*'/).map(function (s) { return s.replace(/^'|'$/g, ''); }).forEach(function (u) {
    var ks = NAMED[u];
    if (ks && typeof ks === 'object' && !Array.isArray(ks)) ks = ks[st];
    ok(ks, st + ': ' + u + ' is mapped to a registry entry');
    [].concat(ks).forEach(function (k) {
      var e = HS.byKey(k);
      ok(e && e.states.indexOf(st) >= 0 && STATUS.indexOf(e.status) >= 0, st + ': ' + u + ' → ' + k + ' (' + (e && e.status) + ')');
    });
  });
});
/* the large public systems too, explicitly */
['ladwp', 'smud', 'iid', 'jea', 'ouc', 'srp', 'cwlp-il', 'vineland', 'pascoag', 'biud', 'ma-mlps', 'ct-munis'].forEach(function (k) { ok(HS.byKey(k), k); });
eq(HS.byKey('georgia-power').status, 'account'); eq(HS.byKey('unitil-ma').status, 'account'); eq(HS.byKey('naperville-il').status, 'candidate');
['fpl', 'duke-fl', 'teco', 'aps', 'srp', 'tep', 'unse', 'midamerican-il'].forEach(function (k) { eq(HS.byKey(k).status, 'none', k + ' publishes nothing'); });
['comed', 'ameren-il', 'pseg', 'jcpl', 'ace', 'reco', 'pge', 'sce', 'sdge', 'ladwp', 'eversource-ct', 'ui', 'eversource-ma', 'ngrid-ma', 'ri-energy'].forEach(function (k) {
  eq(HS.byKey(k).status, 'verified', k + ' verified'); });
/* PJM second pass, 2026-12-09: who publishes a readable map, who publishes one that is not wired, who publishes none */
['ohio-edison', 'cei', 'toledo-edison', 'aep-ohio', 'duke-ohio', 'aes-ohio', 'im', 'consumers', 'dte', 'duke-carolinas', 'duke-progress'].forEach(function (k) {
  var e = HS.byKey(k);
  eq(e.status, 'verified', k + ' verified'); eq(e.verifiedAt, HS.PJM_VERIFIED_AT); eq(e.geometry, 'polygon', k + ' is a grid or an area, asked as one');
  eq(e.terms, 'review', k + ': the terms are not cleared, and say so'); ok(e.termsNote && e.termsNote.length > 60, k + ' says what the utility\'s terms say');
});
['choptank'].forEach(function (k) { eq(HS.byKey(k).status, 'candidate', k + ' is found, not wired'); ok(!HS.byKey(k).layers, k + ' has no layer to ask'); });
/* BGE, PECO and Dominion (2026-12-10, Tommy: "dont need permission just do lookups ... this is public infomration and should b
   accesible they are jsut preventing the resale of this data and we are not selling it"). Wired on the owner's decision. Each
   still quotes the sentence of the utility's own terms that governs, is still marked for legal review, and says who decided. */
var LCB = require('../../api/_lib/listing-circuit');
[['bge', /You will not reproduce or use in any other medium, distribute, or otherwise use the tool or its information for any purpose other than the identification of potential sites/],
  ['peco', /You shall not reproduce, use in any other medium, distribute, or otherwise utilize the tool or its information for any purpose other than the identification of potential sites for additional load/],
  ['dominion', /Any disclosure, copying, publication or distribution of the contents or results of the use of this Tool is prohibited/]].forEach(function (x) {
  var e = HS.byKey(x[0]);
  eq(e.status, 'verified', x[0] + ' is read'); eq(e.verifiedAt, '2026-12-10');
  eq(e.terms, 'review', x[0] + ': the terms are not cleared'); ok(x[1].test(e.termsNote), x[0] + ' still quotes the sentence that governs');
  ok(/read (again )?2026-12-09/.test(e.termsNote), x[0] + ': read that day');
  ok(/Wired 2026-12-10 on the owner's decision/.test(e.termsNote) && /Legal sign-off on that reading is still owed/.test(e.termsNote), x[0] + ' says who decided, and that the legal reading is owed');
  ok(/one point lookup per site/.test(e.termsNote) && /never sold or handed on as data/.test(e.termsNote), x[0] + ': point lookups, never resold');
  ok(e.cache !== false, x[0] + ' is kept, as every wired utility on the background list is');
  ok(LCB.BULK.indexOf(x[0]) >= 0, x[0] + ' is on the background allowlist');
  ok(e.resolvedWithinM === null, x[0] + ' names no feeder, so it never claims the address is resolved');
  ok(Array.isArray(e.test) && Array.isArray(e.bbox) && /^https:\/\//.test(e.viewerUrl), x[0] + ' has a test point and its own map linked');
});
['MD', 'PA', 'VA', 'NC'].forEach(function (st) { ok(LCB.bulkStates().indexOf(st) >= 0, st + ' is read by the background pass'); });
ok(/AUTHORIZED USERS ONLY/.test(HS.byKey('dominion').termsNote) && /Dominion's wording is the widest/.test(HS.byKey('dominion').termsNote), 'Dominion\'s wider wording is said, not softened');
ok(/never read as its top/.test(HS.byKey('dominion').note) && /no line at a point is not a zero/.test(HS.byKey('dominion').note), 'Dominion: a range\'s top is never the figure, and no line is not a zero');
ok(/for LOAD only/.test(HS.byKey('peco').note) && /No generation or storage figure/.test(HS.byKey('peco').note), 'PECO\'s figure is load, and is said to be');
deq(HS.byKey('peco').publishes, { gen: false, load: true, storage: false }); deq(HS.byKey('dominion').publishes, { gen: true, load: false, storage: false }); deq(HS.byKey('bge').publishes, { gen: true, load: true, storage: false });
/* Dominion's lines are asked for without their shape, and only they are */
var domL = HS.byKey('dominion').layers[0], domU = HS.arcgisQuery(domL, 6, 37.666, -77.5064, 60, 'line');
ok(/returnGeometry=false/.test(domU) && !/outSR|maxAllowableOffset|geometryPrecision/.test(domU) && /outFields=LIMIT_VAL%2CLine_Voltage/.test(domU), domU);
ok(/returnGeometry=true/.test(HS.arcgisQuery(HS.byKey('smeco').layers[0], 1, 38.29, -76.63, 60, 'line')), 'every other layer is still asked with its shape');
deq(HS.byKey('bge').layers.map(function (l) { return [l.ids[0], !!l.join, !!l.attrsOnly]; }), [[42, false, false], [1, false, false], [0, true, true]], 'BGE: its finest grid, its load grid, and the restricted feeders as a join');
deq(HS.byKey('peco').layers[0].ids, [1]); deq(HS.byKey('peco').fallback.layers[0].ids, [0]); deq(HS.byKey('peco').fallbackOn, ['empty'], 'PECO: the minor quad, and the major quad only where none is drawn');
/* SMECO: proven by point in the third pass and switched on the same day on the owner's word ("Yes, switch SMECO on"), in one change with
   its place on the Site Finder's background allowlist (a wired Maryland utility off that list would take Maryland out of the background pass). */
var sm = HS.byKey('smeco');
eq(sm.status, 'verified'); ok(require('../../api/_lib/listing-circuit').BULK.indexOf('smeco') >= 0, 'and it is on the background allowlist, so Maryland is still read');
ok(require('../../api/_lib/listing-circuit').bulkStates().indexOf('MD') >= 0, 'Maryland is still a state the background pass reads'); eq(sm.verifiedAt, HS.PJM_VERIFIED_AT); eq(sm.terms, 'review'); ok(/indemnify and hold SMECO/.test(sm.termsNote), 'SMECO\'s indemnity is quoted for review');
eq(sm.kind, 'arcgis'); eq(sm.grain, 'line-section'); eq(sm.geometry, 'line'); deq(sm.radii, [60, 150, 400]); eq(sm.units, 'MW'); eq(sm.queue, 'context');
deq(sm.publishes, { gen: true, load: false, storage: false }, 'SMECO publishes solar (generation) only'); deq(sm.test, [38.2912, -76.6355]); ok(Array.isArray(sm.bbox) && /^https:\/\//.test(sm.viewerUrl));
eq(sm.layers.length, 1); ok(/SMECO_2024_CIRCUITS_101024\/FeatureServer$/.test(sm.layers[0].url)); deq(sm.layers[0].ids, [1]);
deq(sm.layers[0].outFields, ['SubId', 'FeederId', 'SectId', 'MaxCapacity']); deq(sm.layers[0].for, ['storage', 'export'], 'never asked for a load figure');
ok(/Generation \(solar\) only/.test(sm.note) && !/not switched on/.test(sm.note) && /10 MW is the highest value/.test(sm.note) && /October 2024/.test(sm.note), 'SMECO\'s note says what the figure is and how old its map is');
['appalachian', 'mon-power', 'wheeling-power', 'kentucky-power', 'kingsport-power', 'duke-indiana', 'duke-kentucky', 'aes-indiana', 'nipsco', 'centerpoint-in', 'lge', 'ku', 'tn-lpcs',
  'ppl', 'duquesne', 'met-ed', 'penelec', 'penn-power', 'west-penn', 'ugi-pa'].forEach(function (k) { eq(HS.byKey(k).status, 'none', k + ' publishes nothing for a site\'s circuit'); });
ok(/Terms of Use/.test(HS.byKey('bge').termsNote) && HS.byKey('bge').terms === 'review', 'BGE\'s Terms of Use are quoted and still marked for review');
ok(/TRANSMISSION/.test(HS.byKey('lge').note) && /TRANSMISSION/.test(HS.byKey('ku').note), 'LG&E and KU\'s transmission bus map is never a site\'s circuit');
ok(/EV charging requests only/.test(HS.byKey('dominion').note), 'Dominion\'s EV map is not read as a site\'s load capacity');
/* one EIA id, two states: one entry names both */
deq(HS.byKey('im').states, ['IN', 'MI']); deq(HS.byKey('dominion').states, ['VA', 'NC']); deq(HS.byKey('appalachian').states, ['VA', 'WV']);
ok(/MICHIGAN ONLY/.test(HS.byKey('im').note) && /West Virginia is not mapped/.test(HS.byKey('potomac-edison').note), 'the unmapped state is said');
eq(HS.forCandidate({ eiaId: '9324', type: 'INVESTOR OWNED', state: 'IN' }, ['IN']).key, 'im');
/* Potomac Edison's West Virginia side: every point of it is inside Maryland's padded box, so its EIA id finds the Maryland
   entry, whose map has no West Virginia cell. `states` stays Maryland, the state whose map is read; West Virginia has its own row. */
deq(HS.byKey('potomac-edison').states, ['MD']); eq(HS.byKey('potomac-edison-wv').status, 'none'); deq(HS.byKey('potomac-edison-wv').eiaIds, []);
deq(HS.statesAt(39.4562, -77.9639), ['MD', 'VA', 'WV'], 'Martinsburg, West Virginia'); eq(HS.forCandidate({ eiaId: '15263', type: 'INVESTOR OWNED', state: 'PA' }, HS.statesAt(39.4562, -77.9639)).key, 'potomac-edison');
deq(HS.ENTRIES.filter(function (e) { return e.status === 'verified' && e.states.indexOf('WV') >= 0; }), [], 'no West Virginia map is wired');
eq(HS.forCandidate({ eiaId: '999995', type: 'COOPERATIVE', state: 'OH' }, ['OH']).key, 'oh-coops'); eq(HS.forCandidate({ eiaId: '999994', type: 'MUNICIPAL', state: 'MI' }, ['MI']).key, 'mi-munis');
eq(HS.forCandidate({ eiaId: '13216', name: 'NASHVILLE ELECTRIC SERVICE', type: 'MUNICIPAL', state: 'TN' }, ['TN']).key, 'tn-lpcs', 'a TVA local power company is Tennessee\'s group');
eq(HS.forCandidate({ eiaId: '999993', type: 'COOPERATIVE', state: 'TN' }, ['TN', 'KY']).key, 'tn-lpcs'); eq(HS.forCandidate({ eiaId: '999993', type: 'COOPERATIVE', state: 'KY' }, ['TN', 'KY']).key, 'ky-coops');
['OH', 'VA', 'WV', 'IN', 'KY', 'MI', 'NC', 'TN'].forEach(function (s) { ok(HS.STATES.indexOf(s) >= 0 && HS.PJM_STATES.indexOf(s) >= 0, s + ' is researched since the PJM second pass'); });
eq(HS.byKey('sdge').cache, false, 'SDG&E\'s terms forbid replicating its map: never cached');
eq(HS.byEia('7801').key, 'fpl', 'Gulf Power\'s old id is FPL'); eq(HS.byEia('13214').key, 'ri-energy'); eq(HS.byEia('17040').key, 'il-coops');
eq(HS.forCandidate({ eiaId: '12341' }, ['IL']).key, 'midamerican-il'); eq(HS.forCandidate({ eiaId: '14354' }, []), null, 'PacifiCorp outside California is not researched');
eq(HS.forCandidate({ eiaId: '999999', type: 'COOPERATIVE' }, ['GA']).key, 'ga-emcs', 'an unknown co-op falls to its state\'s group');
eq(HS.forCandidate({ eiaId: null, name: 'Bear Valley Electric Service', type: 'INVESTOR OWNED' }, ['CA']).key, 'bear-valley');
/* review hosting:5 — a group answers only for a utility OF its state: the
   row's own STATE when it has one, never the padded box the point falls in */
/* Since 2026-12-09 Delaware and Maryland are researched too: Felton is in New Jersey's padded box AND its own state's
   (and Maryland's, whose box reaches the Delaware line); the EIA id and the row's own state still decide, below. */
deq(HS.statesAt(39.008, -75.578), ['NJ', 'DE', 'MD', 'VA'], 'Felton, Delaware is inside New Jersey\'s padded box, and Delaware\'s, Maryland\'s and (since the second pass) Virginia\'s');
eq(HS.forCandidate({ eiaId: '5070', name: 'DELAWARE ELECTRIC COOPERATIVE', type: 'COOPERATIVE', state: 'DE' }, ['NJ']), null, 'a Delaware co-op is never named Sussex REC');
eq(HS.forCandidate({ eiaId: '999996', name: 'CITY OF DOVER - (DE)', type: 'MUNICIPAL', state: 'DE' }, ['NJ']), null, 'nor a Delaware city a New Jersey borough');
eq(HS.forCandidate({ eiaId: '999998', type: 'COOPERATIVE', state: 'IN' }, ['IL']), null, 'an Indiana co-op inside Illinois\'s box gets no Illinois words');
eq(HS.forCandidate({ eiaId: '999998', type: 'COOPERATIVE', state: 'AL' }, ['GA']), null, 'nor an Alabama co-op the Territorial Act');
eq(HS.forCandidate({ eiaId: '999998', type: 'COOPERATIVE', state: 'IL' }, ['IL']).key, 'il-coops', 'an Illinois co-op the list does not name is still Illinois\'s');
eq(HS.forCandidate({ eiaId: '999997', type: 'COOPERATIVE', state: 'NJ' }, ['NJ']), null, 'Sussex REC is matched by its EIA id only');
eq(HS.forCandidate({ eiaId: '40299', type: 'COOPERATIVE', state: 'NJ' }, ['NJ']).key, 'sussex-rec');
eq(HS.forCandidate({ eiaId: '9726', type: 'INVESTOR OWNED', state: 'OH' }, ['NJ']).key, 'jcpl', 'an EIA id still answers where the national layer tags JCP&L "OH"');
ok(HS.ENTRIES.every(function (e) { return !e.group || e.type === 'group'; }), 'only a group entry carries a group');
/* Michigan's rectangle has to reach the Upper Peninsula's west end and the state's south line, so it holds Chicago:
   an EIA id still decides the utility, and a Michigan group answers only for a Michigan utility */
deq(HS.statesAt(41.88, -87.63), ['IL', 'MI']); eq(HS.forCandidate({ eiaId: '4110', type: 'INVESTOR OWNED', state: 'IL' }, HS.statesAt(41.88, -87.63)).key, 'comed');
eq(HS.forCandidate({ eiaId: '999992', type: 'COOPERATIVE', state: 'IL' }, HS.statesAt(41.88, -87.63)).key, 'il-coops', 'an Illinois co-op in Michigan\'s box is Illinois\'s');
deq(HS.statesAt(31.97, -99.9), ['TX'], 'Texas is researched since 2026-10-28');
deq(HS.statesAt(31.7619, -106.485), ['TX'], 'El Paso is inside Texas\'s padded box'); deq(HS.statesAt(39.74, -104.99), [], 'Denver is outside the researched states');
deq(HS.statesAt(32.3199, -106.7637), [], 'Las Cruces is outside it: EPE\'s New Mexico side is the NMPRC\'s, never answered with Texas\'s rules');

/* ── Arizona, utility by utility (2026-10-20, docs/HOSTING-ARIZONA.md) ─
   No Arizona utility publishes distribution hosting capacity: each entry is
   checked on 2026-10-20, says so in plain words, and hands the person the
   route its utility offers instead and its own pages. */
var AZE = HS.ENTRIES.filter(function (e) { return e.states.indexOf('AZ') >= 0; });
AZE.forEach(function (e) {
  eq(e.verifiedAt, HS.AZ_VERIFIED_AT, e.key + ' checked again on 2026-10-20');
  eq(e.status, 'none', e.key + ': nothing is published in Arizona');
  eq(e.publishes.gen || e.publishes.load || e.publishes.storage, false, e.key + ' publishes nothing');
  if (e.type !== 'group') ok((/^https:\/\//.test(e.viewerUrl || '') || e.noPage === true) && e.route, e.key + ' links its own page (or says it has none) and names its route');
});
ok(/no new load unless no other utility can serve/.test(HS.byKey('scip').route) && /11 May 2026/.test(HS.byKey('scip').note), 'SCIP\'s 2026 notice: no new load where another utility can serve');
ok(/no generation or storage in parallel/.test(HS.byKey('wickenburg').note) && /cannot run on the town/.test(HS.byKey('wickenburg').note), 'Wickenburg takes nothing in parallel: a battery is told so');
['40355', '2469', '19016', '8139', '13961', '12191'].forEach(function (id) {
  eq(HS.byEia(id), null, id + ': a region-sized water district stays out of the registry, so it reads as a water district, never a point\'s utility'); });
eq(HS.byKey('ajo').noPage, true, 'Ajo has no website: said, never a made-up page');
ok(/R14-2-2616/.test(HS.byKey('morenci').route) && /R14-2-2616/.test(HS.byKey('ajo').route), 'Morenci and Ajo are on the ACC\'s list');
ok(/Yuma/.test(HS.byKey('wmidd').note) && /reservation/.test(HS.byKey('cra-es').note), 'the two region-sized district polygons say where they overreach');
['aps', 'tep', 'unse'].forEach(function (k) { ok(/R14-2-2616/.test(HS.byKey(k).route) && /R14-2-2616/.test(HS.byKey(k).note), k + ' answers a Pre-Application Report under the ACC\'s rule'); });
ok(!/R14-2-2616/.test(HS.byKey('srp').route) && /not under the ACC/.test(HS.byKey('srp').note) && /Screen A/.test(HS.byKey('srp').route), 'SRP is not under the ACC\'s rules: its own Screen A');
/* every co-op is on the ACC's list of regulated utilities (2024-07-01), so
   the rule is theirs whatever their manual says; a tribal utility is not */
['trico', 'ssvec', 'navopache', 'mohave', 'graham-county', 'duncan-valley', 'columbus-az', 'garkane-az', 'dixie-az'].forEach(function (k) {
  var e = HS.byKey(k); ok(e && e.type === 'coop' && /R14-2-2616/.test(e.route) && /R14-2-2616/.test(e.note), k + ': an ACC-regulated co-op answers a Pre-Application Report'); });
['ntua', 'gricua', 'toua', 'aha-macav'].forEach(function (k) {
  var e = HS.byKey(k); ok(e && e.type === 'tribal' && /not under the ACC/.test(e.note) && !/R14-2-2616/.test(e.route), k + ': a tribal utility is not under the ACC\'s rules'); });
ok(/\$125/.test(HS.byKey('ssvec').route), 'SSVEC\'s own fee for the report'); ok(/sign-in/.test(HS.byKey('garkane-az').note) && /asset map/.test(HS.byKey('garkane-az').note), 'Garkane\'s map: assets, not capacity, now behind a sign-in');
eq(HS.forCandidate({ eiaId: '58123', type: 'NOT AVAILABLE', state: 'AZ' }, ['AZ', 'CA']).key, 'aha-macav'); eq(HS.forCandidate({ eiaId: '58123', type: 'NOT AVAILABLE' }, ['CA']).key, 'aha-macav', 'Fort Mojave across the river too');
eq(HS.forCandidate({ eiaId: '4071', type: 'COOPERATIVE' }, []), null, 'Columbus in New Mexico is not researched');
eq(HS.forCandidate({ eiaId: '999995', type: 'COOPERATIVE', state: 'AZ' }, ['AZ']).key, 'az-coops', 'an Arizona co-op the list does not name falls to the group');
ok(/transmission/.test(HS.byKey('srp').note), 'SRP\'s OASIS study is said to be transmission-level, never a site\'s circuit');
eq(HS.byKey('srp').check.url, 'https://www.srpnet.com/about/service-area-territory', 'SRP\'s own address lookup');
ok(/^https:\/\/apsc\.maps\.arcgis\.com\/apps\/View\/index\.html\?appid=/.test(HS.byKey('aps').check.url), 'APS\'s own Service Areas Viewer');
ok(/never queries it/.test(HS.byKey('srp').termsNote) && /never queries it/.test(HS.byKey('aps').termsNote), 'the licences say why neither boundary layer is read');
eq(HS.byEia('12351').key, 'mesa'); eq(HS.byKey('mesa').display, 'City of Mesa');
ok(/Electric_Service_Area\.pdf$/.test(HS.byKey('mesa').check.url), 'the city\'s own service-area map');
/* what a person is handed: words, a route, pages — never a service */
deq(Object.keys(HS.publication(HS.byKey('aps'))).sort(), ['check', 'link', 'route', 'says', 'status', 'verifiedAt']);
eq(HS.publication(HS.byKey('aps')).says, 'publishes no hosting capacity'); eq(HS.publication(HS.byKey('comed')).says, 'publishes hosting capacity');
eq(HS.publication(HS.byKey('georgia-power')).says, 'publishes hosting capacity to registered users only');
deq(HS.publication(null), { status: 'unknown', says: 'not researched by OMEGA', route: null, link: null, check: null, verifiedAt: null }, 'an unknown utility is never guessed');
HS.ENTRIES.forEach(function (e) {
  var p = HS.publication(e);
  [p.link, p.check].forEach(function (l) { if (l) ok(/^https:\/\//.test(l.url) && !/\/rest\/services\/|FeatureServer|MapServer/.test(l.url) && l.label, e.key + ' hands a page, never a service: ' + l.url); });
});
/* the licences: SRP's boundary may be used only by SRP's own web app, APS's
   only inside ArcGIS Online, and APS's DG_Locations carries meters */
var regSrc = read('api/_lib/hosting-sources.js') + read('api/_lib/utility-territory.js');
ok(['ICaY8VX3lsUsMBRl', 'SRP_PSA', 'wF9gckwE55J0Ayag', 'CCN_ServiceTerritory', 'DG_Locations/'].every(function (s) { return regSrc.indexOf(s) < 0; }), 'neither SRP\'s nor APS\'s own boundary layer is in the code');

/* ── Texas, utility by utility (2026-10-28, docs/HOSTING-TEXAS.md) ─
   No Texas utility publishes distribution hosting capacity (no PUCT rule,
   no DOE atlas entry, no utility map): each entry is checked on 2026-10-28,
   says so plainly, and hands the person the route its utility offers
   instead, its own pages and the PUCT's own public boundary viewer. */
var TXE = HS.ENTRIES.filter(function (e) { return e.states.indexOf('TX') >= 0; });
ok(TXE.length >= 13, TXE.length + ' Texas entries');
TXE.forEach(function (e) {
  eq(e.verifiedAt, HS.TX_VERIFIED_AT, e.key + ' checked on 2026-10-28');
  eq(e.status, 'none', e.key + ': nothing is published in Texas');
  eq(e.publishes.gen || e.publishes.load || e.publishes.storage, false, e.key + ' publishes nothing');
  ok(/^https:\/\//.test(e.viewerUrl || '') && e.route, e.key + ' links its own page and names its route');
  if (e.type !== 'group') ok(e.check && /experience\.arcgis\.com/.test(e.check.url) && /PUCT/.test(e.check.label), e.key + ' hands the PUCT\'s own boundary viewer');
});
/* the EIA ids, each proven at a live point of the national layer on 2026-10-28 */
eq(HS.byEia('44372').key, 'oncor'); eq(HS.byEia('8901').key, 'centerpoint'); eq(HS.byEia('40051').key, 'tnmp'); eq(HS.byEia('11292').key, 'lpl');
eq(HS.byEia('3278').key, 'aep-texas', 'AEP Texas Central\'s legacy id'); eq(HS.byEia('20404').key, 'aep-texas', 'AEP Texas North\'s legacy id');
eq(HS.byEia('5701').key, 'epe-tx'); eq(HS.byEia('17718').key, 'sps'); eq(HS.byEia('17698').key, 'swepco'); eq(HS.byEia('55937').key, 'entergy-tx');
eq(HS.byEia('1015').key, 'austin-energy'); eq(HS.byEia('16604').key, 'cps-energy');
eq(HS.byEia('14626').key, 'tx-coops', 'Pedernales'); eq(HS.byEia('5078').key, 'tx-coops', 'CoServ (Denton County EC)'); eq(HS.byEia('11501').key, 'tx-coops', 'Magic Valley');
eq(HS.byEia('6958').key, 'tx-munis', 'Garland'); eq(HS.byEia('5063').key, 'tx-munis', 'Denton');
eq(HS.byEia('6173').key, 'tx-coops', 'Fannin County EC: typed NOT AVAILABLE on the layer, named so it never reads as a water district');
eq(HS.byEia('1287').key, 'tx-munis', 'the City of Bartlett\'s electric: same, the Coleman County precedent');
/* the layer tags AEP Texas's rows with AEP's Ohio state code: the EIA id still answers in Texas */
eq(HS.forCandidate({ eiaId: '3278', type: 'INVESTOR OWNED', state: 'OK' }, ['TX']).key, 'aep-texas');
eq(HS.forCandidate({ eiaId: '999994', type: 'COOPERATIVE', state: 'TX' }, ['TX']).key, 'tx-coops', 'a Texas co-op the list does not name falls to the group');
eq(HS.forCandidate({ eiaId: '999993', type: 'MUNICIPAL', state: 'TX' }, ['TX']).key, 'tx-munis');
eq(HS.forCandidate({ eiaId: '999992', type: 'COOPERATIVE', state: 'OK' }, ['TX']), null, 'an Oklahoma co-op inside Texas\'s box gets no Texas words');
/* the routes: the TDUs answer under 16 TAC §25.211/§25.212, never a map */
['oncor', 'centerpoint', 'aep-texas', 'tnmp'].forEach(function (k) { ok(/25\.211/.test(HS.byKey(k).route || HS.byKey(k).note), k + ' names the PUCT\'s interconnection rule'); });
ok(/pre-screen in lieu of a hosting capacity map/.test(HS.byKey('centerpoint').note) && /56211/.test(HS.byKey('centerpoint').note), 'CenterPoint\'s own docket answer is quoted');
ok(/prescreen options/.test(HS.byKey('oncor').note), 'Oncor\'s own page offers a pre-screen');
ok(/Minnesota and Colorado only/.test(HS.byKey('sps').note), 'Xcel\'s maps are other states\'; SPS\'s Texas system has none');
ok(/QUEUE/.test(HS.byKey('epe-tx').note) && /not capacity/.test(HS.byKey('epe-tx').note), 'EPE\'s public queue is never read as capacity');
ok(/likelier utility/.test(HS.byKey('epe-tx').note), 'Rio Grande EC\'s polygon over the city of El Paso says where it overreaches');
ok(/wires company/.test(HS.byKey('oncor').note) && /retail provider/.test(HS.byKey('oncor').note), 'retail choice: the TDU answers, never the provider on the bill');
ok(/March and April 2024/.test(HS.byKey('lpl').note) && /stays the wires company/.test(HS.byKey('lpl').note), 'LP&L is in ERCOT retail choice and keeps the wires');
ok(/refuse scripted reads/.test(HS.byKey('lpl').note), 'LP&L\'s bot wall is said, never papered over');
ok(/IPODG/.test(HS.byKey('entergy-tx').route), 'Entergy Texas\'s own schedule');
ok(/Distributed Generation Manual/.test(HS.byKey('cps-energy').route), 'CPS\'s own manual');
ok(/New Braunfels Utilities is missing/.test(HS.byKey('tx-munis').note), 'a muni the national layer misses is said');
/* the PUCT's own boundary layers are licensed to Platts MSA holders and are never queried */
ok(regSrc.indexOf('N6Lzvtb46cpxThhu') < 0, 'the PUCT\'s Platts-licensed service is not in the code');
ok(/Platts/.test(regSrc), 'and the licence is recorded where the layer would have been wired');
/* geometry: inside or out, and how far the edge is */
var eIn = HS.edgeOf(ring(40, -75, 100), 40, -75); eq(eIn.inside, true); ok(Math.abs(eIn.edgeM - 100) < 1, 'well inside: 100 m to the edge');
var eOut = HS.edgeOf(ring(40 + 150 / 111320, -75, 100), 40, -75); eq(eOut.inside, false); ok(Math.abs(eOut.edgeM - 50) < 1, '50 m outside');
var eHole = HS.edgeOf({ rings: ring(40, -75, 100).rings.concat(ring(40, -75, 30).rings) }, 40, -75); eq(eHole.inside, false, 'a hole is outside'); ok(Math.abs(eHole.edgeM - 30) < 1);
eq(HS.edgeOf({ paths: [[[-75, 40], [-74.9, 40.1]]] }, 40, -75), null, 'a line is not an area'); eq(HS.edgeOf(null, 40, -75), null);

/* ComEd is named through comed-service, never pasted */
var src = read('api/_lib/hosting-sources.js');
ok(src.indexOf('usrsvcs') < 0 && src.indexOf('ComEd_BESS') < 0 && src.indexOf('2ee23dc4') < 0, 'no ComEd URL is pasted in the registry');
ok(/require\('\.\/comed-service'\)/.test(src)); eq(HS.byKey('comed').viewerUrl, CS.REFERER); eq(HS.byKey('comed').radii[0], CS.NEAREST_M, 'ComEd\'s own 46 m rule');
var cq = HS.comedQuery(HS.byKey('comed').layers[0], 42.2711, -89.094);
ok(cq.indexOf(CS.SERVICE + '/75/query?') === 0, 'the ComEd query is comed-service\'s'); ok(/distance=46/.test(cq) && /Queue_RD/.test(cq));
deq(HS.comedHeaders(), CS.headers());
/* the URLs the door may ask are the registry's: no body names one */
var aq = HS.arcgisQuery(HS.byKey('ri-energy').layers[0], 0, 41.8787, -71.3826, 60, 'line');
ok(/\/RI_Hosting_Capacity_2025\/FeatureServer\/0\/query\?/.test(aq) && /outSR=4326/.test(aq) && /geometryType=esriGeometryEnvelope/.test(aq), 'RI asks in WGS84 with an envelope');
ok(!/resultRecordCount/.test(HS.arcgisQuery(HS.byKey('eversource-ct').fallback.layers[0], 0, 41.4, -73.45, 60, 'line')), 'Eversource\'s ArcGIS 10.41 is never sent resultRecordCount');
ok(HS.byKey('eversource-ma').fallback.layers.every(function (l) { return l.outFields.indexOf('DATE_UPDATED') < 0; }), 'the MA legacy map is never asked its date field (it answers nothing)');
ok(/where=REGION%3D'RECO'/.test(HS.arcgisQuery(HS.byKey('reco').layers[0], 0, 41.05, -74.02, 60, 'line')), 'Rockland keeps New Jersey rows');

/* the projection: who and how, never a URL or a field */
var proj = HS.coverage(), pj = JSON.stringify(proj);
eq(proj.length, HS.ENTRIES.length); ok(pj.indexOf('http') < 0 && pj.indexOf('arcgis') < 0 && pj.indexOf('envelio') < 0, 'no URL in the projection');
var fieldNames = {};
HS.ENTRIES.forEach(function (e) { [e].concat(e.fallback ? [e.fallback] : []).forEach(function (sp) { (sp.layers || []).forEach(function (l) { l.outFields.forEach(function (f) { if (f.length > 4) fieldNames[f] = 1; }); }); }); });
Object.keys(fieldNames).forEach(function (f) { ok(pj.indexOf(f) < 0, 'no field in the projection: ' + f); });
deq(Object.keys(proj[0]).sort(), ['display', 'grain', 'key', 'publishes', 'states', 'status', 'type', 'verifiedAt']);

/* ── parse rules ────────────────────────────────────────────────────── */
eq(T.num('.2663'), 0.2663); eq(T.num('Redacted'), null); eq(T.num(''), null); eq(T.num('1,200'), 1200); eq(T.num(null), null); eq(T.num('0.0'), 0);
eq(T.kwString('3630.7 kW'), 3630.7); eq(T.kwString('1.2 MW'), 1200); eq(T.kwString('5526.2'), 5526.2); eq(T.kwString('n/a'), null);
eq(T.toKw('0.38', 'MW'), 380); eq(T.toKw(7045.56, 'kW'), 7045.56); eq(T.toKw('Redacted', 'MW'), null);
deq(T.band('Less than 100 kW AC', 'kW'), { minKw: 0, maxKw: 100, text: 'Less than 100 kW AC' }, 'JCP&L\'s bucket');
deq(T.band('450 - 600', 'kW'), { minKw: 450, maxKw: 600, text: '450 - 600' }); deq(T.band('>7500', 'kW'), { minKw: 7500, maxKw: null, text: '>7500' });
deq(T.band('NO CAPACITY', 'kW'), { minKw: 0, maxKw: 0, text: 'NO CAPACITY' }); eq(T.band('CAPACITY VALUE UNAVAILABLE', 'kW'), null);
deq(T.band('0 - 0.3', 'MW'), { minKw: 0, maxKw: 300, text: '0 - 0.3' });
deq(T.list('A42002, A42004'), ['A42002', 'A42004']); eq(T.kvOf('13.2KV'), 13.2); eq(T.kvOf('4kV'), 4); eq(T.kvOf('4.8-KV'), 4.8); eq(T.kvOf('310'), 69); eq(T.kvOf('300'), 34.5); eq(T.kvOf(''), null);
eq(T.dateOf(1756080000000), '2025-08-25'); eq(T.dateOf('11/21/2025, 11:39 AM'), '2025-11-21'); eq(T.dateOf('2026-10-05 00:00:00'), '2026-10-05'); eq(T.dateOf('08/31/2026'), '2026-08-31'); eq(T.dateOf('Jun 2026'), 'Jun 2026');
/* geometry: a point inside a ring is 0 m; a line 100 m north is about 100 m */
var LAT = 40.0, LNG = -75.0, D = 100 / 111320;
function ring(lat, lng, m) { var a = m / 111320, b = m / (111320 * Math.cos(lat * Math.PI / 180)); return { rings: [[[lng - b, lat - a], [lng + b, lat - a], [lng + b, lat + a], [lng - b, lat + a], [lng - b, lat - a]]] }; }
function line(lat, lng, dm) { var a = dm / 111320; return { paths: [[[lng - 0.001, lat + a], [lng + 0.001, lat + a]]] }; }
function pt(lat, lng, dm) { return { x: lng, y: lat + dm / 111320 }; }
eq(T.distanceM(ring(LAT, LNG, 20), LAT, LNG), 0); ok(Math.abs(T.distanceM(line(LAT, LNG, 100), LAT, LNG) - 100) < 1); ok(Math.abs(T.distanceM({ x: LNG, y: LAT + D }, LAT, LNG) - 100) < 1);
ok(Math.abs(T.distanceM(ring(LAT + 300 / 111320, LNG, 20), LAT, LNG) - 280) < 2, 'a cell 300 m away is 280 m to its edge');

/* ── adapters, on recorded rows ─────────────────────────────────────── */
function norm(key, rowsByLayer, opts) {
  var e = HS.byKey(key), spec = opts && opts.fallback ? e.fallback : e;
  var fbl = rowsByLayer.map(function (x) { return { layer: spec.layers[x[0]], features: x[1] }; });
  return HS.normalize(e, spec, fbl, { lat: (opts && opts.lat) || LAT, lng: (opts && opts.lng) || LNG, mode: (opts && opts.mode) || 'storage' });
}
function F(a, g) { return { attributes: a, geometry: g || null }; }

/* ComEd (Schaumburg; Rockford): BESS_HC is the published two-way figure, Feeder_Q is subtracted */
var ce = norm('comed', [[0, [F({ Feeder: 'E141Y', Feeder_N: 'F3496', SS_N: 'S0531', PV_HC_kW: 102.09, EV_HC_kW: 3860, BESS_HC: 102.09, Feeder_Q: 0, Queue_RD: '08/31/2026' }),
  F({ Feeder: 'R6505', SS_N: 'S0682', PV_HC_kW: 361.81, EV_HC_kW: 1620, BESS_HC: 361.81, Feeder_Q: 165, Queue_RD: '08/31/2026' })]]]);
eq(ce[0].id, 'R6505', 'ComEd ties at distance go to the most room (362 − 165 > 102)'); eq(ce[0].storageKw, 362); eq(ce[0].genKw, 362); eq(ce[0].loadKw, 1620);
eq(ce[0].queuedKw, 165); eq(ce[0].queueNetted, false); eq(ce[0].basis, 'storage'); eq(ce[0].refreshed, '2026-08-31'); eq(ce[0].distanceM, 0);
eq(ce[1].publishedKw, 102); eq(ce[1].substation, 'S0531');

/* Ameren (Decatur): two grids, MW as text, comma lists by position */
var AL = 39.8403, AG = -88.9548;
var am = norm('ameren-il', [
  [0, [F({ FEEDERID: 'L36215', OPERATINGVOLTAGE: '4KV', GENLIMITER: 'RevFlow', MAXGENMW_TXT: '0.73' }, ring(AL, AG, 19)),
       F({ FEEDERID: 'K94603,K94602', OPERATINGVOLTAGE: '12KV,12KV', GENLIMITER: 'RevFlow,MaxVlt', MAXGENMW_TXT: '0.61,0.22' }, ring(AL + 60 / 111320, AG, 19))]],
  [1, [F({ FEEDERID: 'L36215', LOADLIMITER: 'Loading', MAXLOADMW_TXT: '0.99' }, ring(AL, AG, 19)),
       F({ FEEDERID: 'K94604,K94602,K94603,K94601', LOADLIMITER: 'Loading,Loading,Loading,Loading', MAXLOADMW_TXT: '5.04,4.19,4.17,3.65' }, ring(AL + 70 / 111320, AG, 19))]]], { lat: AL, lng: AG });
eq(am[0].id, 'L36215', 'the cell under the point first'); eq(am[0].genKw, 730); eq(am[0].loadKw, 990); eq(am[0].storageKw, 730); eq(am[0].substation, 'L36', 'substation = the first three characters');
eq(am[0].kv, 4); eq(am[0].queuedKw, null, 'Ameren\'s queue is not on the grid'); ok(am[0].notes.indexOf('generation limited by RevFlow') >= 0);
var k3 = am.filter(function (c) { return c.id === 'K94603'; })[0], k2 = am.filter(function (c) { return c.id === 'K94602'; })[0], k4 = am.filter(function (c) { return c.id === 'K94604'; })[0];
eq(k3.storageKw, 610); eq(k2.storageKw, 220); eq(k2.loadKw, 4190, 'position 2 of 4 is K94602\'s'); eq(k4.publishedKw, null, 'a circuit with only its load side near the point is not judged as storage');
ok(k4.notes.some(function (n) { return /only the load side/.test(n); }));
var peoria = norm('ameren-il', [[0, [F({ FEEDERID: 'A42002', OPERATINGVOLTAGE: '13.2KV', GENLIMITER: 'RevFlow', MAXGENMW_TXT: '0.38' }, ring(LAT, LNG, 19))]],
  [1, [F({ FEEDERID: 'A42002', LOADLIMITER: 'Loading', MAXLOADMW_TXT: '0.0' }, ring(LAT, LNG, 19))]]]);
eq(peoria[0].storageKw, 0, 'Peoria A42002: 0.38 MW out, 0.0 MW in → 0'); eq(peoria[0].genKw, 380);

/* PSE&G (New Brunswick and Trenton, read 2026-12-09). PSE&G closed NM_HCM_ServicePoints (499 Token Required) and
   republished on 2026-11-30: generation on NM_HCM_GenerationCapacity, load on NM_HCM_LOAD_EVCapacity, both in kW,
   neither naming a circuit or a station. The binding figure is already net of complete and pending generation;
   a service point PSE&G has not analysed carries nulls and is never a reading. */
var psE = HS.byKey('pseg');
ok(/NM_HCM_GenerationCapacity\/FeatureServer$/.test(psE.layers[0].url) && /NM_HCM_LOAD_EVCapacity\/FeatureServer$/.test(psE.layers[1].url), 'PSE&G is read from the services its own portal uses since 2026-11-30');
ok(!psE.layers.some(function (l) { return /NM_HCM_ServicePoints|\/EVCapacity\//.test(l.url); }), 'the closed service is not asked');
deq(psE.layers[0].ids, [0, 1]); deq(psE.layers[1].ids, [0, 1], 'primary and secondary service points, both sides');
['BASE_CIRCUITID', 'stationname', 'EV_CID', 'CAPACITY_REMAINING', 'UNIFORMLOAD_DISPLAY', 'UniformLoad_Display'].forEach(function (f) {
  ok(psE.layers.every(function (l) { return l.outFields.indexOf(f) < 0; }), 'PSE&G: ' + f + ' is not asked for (gone, or not a capacity)'); });
eq(psE.units, 'kW', 'load is published in kW now, not MW'); eq(psE.queue, 'netted'); eq(psE.verifiedAt, HS.PJM_VERIFIED_AT); deq(psE.publishes, { gen: true, load: true, storage: false });
var ps = norm('pseg', [[0, [F({ VVT_VOLTAGE: '13kV', circuittype: null, circuitavailability: 4572.5, stationavailability: 11439.21, TotalAvailabilitySymbol: 4572.5, PendingSolar: 54, Data_AsOf: 1796026329000 }, pt(LAT, LNG, 12)),
  F({ VVT_VOLTAGE: '26kV', circuittype: null, circuitavailability: null, stationavailability: null, TotalAvailabilitySymbol: null, PendingSolar: null, Data_AsOf: 1796026329000 }, pt(LAT, LNG, 2))]],
  [1, [F({ voltage: '13kV', capacity_remaining: 1270, Data_AsOf: 1795616999000 }, pt(LAT, LNG, 14)), F({ voltage: '13kV', capacity_remaining: null, Data_AsOf: 1795616999000 }, pt(LAT, LNG, 3))]]]);
eq(ps.length, 1, 'a nearer service point with no figure is skipped, never read as 0'); eq(ps[0].id, ''); eq(ps[0].name, 'nearest service point');
eq(ps[0].genKw, 4573, 'New Brunswick: 4,572.5 kW available'); eq(ps[0].loadKw, 1270, '1,270 kW of load, in kW as published (the old service was MW)'); eq(ps[0].storageKw, 1270);
/* PSE&G's load map and its generation map are of different days: a battery is sized on the load figure, and the date beside it is that map's */
eq(ps[0].refreshed, '2026-11-30'); eq(ps[0].sides.load.refreshed, '2026-11-25', 'the load figure keeps the date of its own map');
eq(ps[0].queuedKw, 54); eq(ps[0].queueNetted, true, 'PSE&G nets its pending generation'); eq(ps[0].upstream.substationKw, 11439); eq(ps[0].kv, 13); eq(ps[0].refreshed, '2026-11-30');
var psExp = norm('pseg', [[0, [F({ VVT_VOLTAGE: '13kV', circuittype: 'Network', circuitavailability: 97.18, stationavailability: 16629.03, TotalAvailabilitySymbol: 97.18, PendingSolar: 4024.99, Data_AsOf: 1796026329000 }, pt(LAT, LNG, 10))]],
  [1, [F({ voltage: '13kV', capacity_remaining: -120, Data_AsOf: 1795616999000 }, pt(LAT, LNG, 10))]]], { mode: 'export' });
eq(psExp[0].publishedKw, 97, 'Trenton: 97.18 kW left with 4,025 kW pending, already netted'); eq(psExp[0].basis, 'gen'); eq(psExp[0].queuedKw, 4025); eq(psExp[0].upstream.substationKw, 16629);
eq(psExp[0].loadKw, 0, 'a negative remaining load is clipped to 0'); ok(psExp[0].notes.indexOf('network circuit') >= 0);

/* JCP&L (Morristown): one value per transformer point; under 100 is a bucket */
var jc = norm('jcpl', [[0, [F({ RemainNum: 50, Remaining: 'Less than 100 kW AC' }, pt(LAT, LNG, 20)), F({ RemainNum: 4000, Remaining: '4000 kW AC' }, pt(LAT, LNG, 90))]],
  [1, [F({ remainnum: 5864, remaining: '5864' }, pt(LAT, LNG, 30))]]]);
eq(jc.length, 1, 'no circuit id: the nearest point of each kind'); eq(jc[0].genKw, 0, 'Less than 100 kW AC is judged at its low end'); eq(jc[0].storageKw, 0); eq(jc[0].loadKw, 5864);
var jcx = norm('jcpl', [[0, [F({ RemainNum: 50, Remaining: 'Less than 100 kW AC' }, pt(LAT, LNG, 20))]]], { mode: 'export' });
deq(jcx[0].band, { minKw: 0, maxKw: 100, text: 'Less than 100 kW AC' }); eq(jcx[0].publishedKw, 0); eq(jcx[0].queuedKw, null);
eq(norm('jcpl', [[0, [F({ RemainNum: 4000, Remaining: '4000 kW AC' }, pt(LAT, LNG, 20))]]], { mode: 'export' })[0].publishedKw, 4000);
/* review hosting:2 — the band survives storage mode (the default): the
   smaller side sets the figure and ITS band rides with it, so the verdict
   says "a band of 0–100 kW, judged at its low end", never "0 kW published" */
eq(jc[0].basis, 'storage'); eq(jc[0].publishedKw, 0); deq(jc[0].band, { minKw: 0, maxKw: 100, text: 'Less than 100 kW AC' }, 'storage mode keeps JCP&L\'s <100 kW AC band');
var jcv = GV.judge({ unit: { kw: 500 }, circuit: HS.body(HS.byKey('jcpl'), { addressResolved: false, grainWords: 'the nearest transformer point' }, jc[0], 'storage') });
ok(/published as a band of 0–100 kW, judged at its low end/.test(jcv.verdict.say), jcv.verdict.say); ok(!/0 kW published/.test(jcv.verdict.say), 'never "0 kW published"');
deq(jcv.circuit.band, { minKw: 0, maxKw: 100, text: 'Less than 100 kW AC' });
var jcEv = norm('jcpl', [[0, [F({ RemainNum: 4000, Remaining: '4000 kW AC' }, pt(LAT, LNG, 20))]], [1, [F({ remainnum: 300, remaining: 'Less than 500' }, pt(LAT, LNG, 30))]]]);
eq(jcEv[0].storageKw, 0); deq(jcEv[0].band, { minKw: 0, maxKw: 500, text: 'Less than 500' }, 'the EV map\'s "Less than 500" sets the storage figure and its band rides with it');
var jcTie = norm('jcpl', [[0, [F({ RemainNum: 50, Remaining: 'Less than 100 kW AC' }, pt(LAT, LNG, 20))]], [1, [F({ remainnum: 0, remaining: '0' }, pt(LAT, LNG, 30))]]]);
eq(jcTie[0].publishedKw, 0); eq(jcTie[0].band, null, 'on a tie an exact 0 kW on the other side is the figure, not the band');
var jcBig = norm('jcpl', [[0, [F({ RemainNum: 50, Remaining: 'Less than 100 kW AC' }, pt(LAT, LNG, 20))]], [1, [F({ remainnum: 300, remaining: 'Less than 500' }, pt(LAT, LNG, 30))]]]);
deq(jcBig[0].band, { minKw: 0, maxKw: 100, text: 'Less than 100 kW AC' }, 'two bands with the same low end: the tighter one');

/* ACE (Atlantic City, Glassboro): min(allowable, transformer), the restriction caps it */
var ac = norm('ace', [[0, [F({ FeederID: 'NJ0692', Substation: 'Ontario 12KV', Voltage: 12.9, Allowable_PV_kW: 7045.56, Transformer_Large_Gen_HC: 23500, Total_Pending_Gen_kW: 5.7, Last_Updated: 1790702051000 }, line(LAT, LNG, 20))]]], { mode: 'export' });
eq(ac[0].genKw, 7046, 'NJ0692: 7,046 kW'); eq(ac[0].queuedKw, 6, 'pending 5.7 kW'); eq(ac[0].upstream.transformerKw, 23500); eq(ac[0].refreshed, '2026-09-29'); eq(ac[0].substation, 'Ontario 12KV'); eq(ac[0].kv, 12.9);
var gb = norm('ace', [[0, [F({ FeederID: 'NJ0748', Substation: 'Glassboro', Voltage: 12.9, Allowable_PV_kW: 3353.45, Transformer_Large_Gen_HC: 18904.41, Total_Pending_Gen_kW: 2448.07 }, line(LAT, LNG, 7))]],
  [1, [F({ FEEDERID: 'NJ0748', Restriction_kW: 50, Restriction_Category: 'C' }, line(LAT, LNG, 7))]], [2, [F({ FEEDERID: 'NJ0748', Substation: 'GLASSBORO', Capacity_MW: 5.86 }, line(LAT, LNG, 7))]]]);
eq(gb[0].genKw, 50, 'Glassboro NJ0748 is restricted to 50 kW of new DER'); eq(gb[0].loadKw, 5860); eq(gb[0].storageKw, 50); eq(gb[0].queuedKw, 2448);
ok(gb[0].notes.indexOf('restricted to 50 kW of new DER (category C)') >= 0);
/* review hosting:3 — the restriction caps what the queue LEAVES:
   min(max(0, min(allow, xf) − pending), restriction); it was 0 kW */
eq(gb[0].publishedKw, 50); eq(gb[0].queueNetted, true, 'the queue is already in the restriction: shown, never subtracted again');
ok(gb[0].notes.some(function (n) { return /3,353 kW published less 2,448 kW queued leaves 905 kW, more than the 50 kW restriction/.test(n); }), gb[0].notes);
var gbv = GV.judge({ unit: { kw: 50, name: '50 kW' }, circuit: HS.body(HS.byKey('ace'), { addressResolved: true }, gb[0], 'storage') });
eq(gbv.circuit.netKw, 50, 'Glassboro NJ0748: 3,353 − 2,448 = 905, restricted to 50 → 50 kW, never 0'); eq(gbv.verdict.key, 'fits');
ok(/50 kW published, net of the queue as published \(2,448 kW queued\)/.test(gbv.verdict.say), gbv.verdict.say);
var r500 = norm('ace', [[0, [F({ FeederID: 'NJ0001', Allowable_PV_kW: 5202, Transformer_Large_Gen_HC: 9000, Total_Pending_Gen_kW: 505 }, line(LAT, LNG, 7))]],
  [1, [F({ FEEDERID: 'NJ0001', Restriction_kW: 500, Restriction_Category: 'F' }, line(LAT, LNG, 7))]]], { mode: 'export' });
var r500v = GV.judge({ unit: { kw: 500 }, circuit: HS.body(HS.byKey('ace'), { addressResolved: true }, r500[0], 'export') });
eq(r500v.circuit.netKw, 500, 'min(5,202 − 505, 500) = 500'); eq(r500v.verdict.key, 'fits', 'a 500 kW unit fits a 500 kW restriction (it read "Needs a study")');
var rB = norm('ace', [[0, [F({ FeederID: 'NJ0002', Allowable_PV_kW: 3353, Transformer_Large_Gen_HC: 9000, Total_Pending_Gen_kW: 3200 }, line(LAT, LNG, 7))]],
  [1, [F({ FEEDERID: 'NJ0002', Restriction_kW: 500, Restriction_Category: 'F' }, line(LAT, LNG, 7))]]], { mode: 'export' });
eq(rB[0].publishedKw, 3353, 'where the queue leaves less than the restriction, the figure and the queue stand'); eq(rB[0].queuedKw, 3200); eq(rB[0].queueNetted, false);
eq(GV.judge({ unit: { kw: 100 }, circuit: HS.body(HS.byKey('ace'), { addressResolved: true }, rB[0], 'export') }).circuit.netKw, 153, 'min(3,353 − 3,200, 500) = 153');
var r0 = norm('ace', [[0, [F({ FeederID: 'NJ0041', Allowable_PV_kW: 0, Transformer_Large_Gen_HC: 9000, Total_Pending_Gen_kW: 0 }, line(LAT, LNG, 7))]],
  [1, [F({ FEEDERID: 'NJ0041', Restriction_kW: 0, Restriction_Category: 'A' }, line(LAT, LNG, 7))]]], { mode: 'export' });
eq(r0[0].publishedKw, 0, 'a feeder restricted to 0 kW stays 0'); ok(HS.byKey('ace').layers[1].required && HS.byKey('ace').fallback.layers[1].required, 'the restriction layer is required in both publications');
var gbOld = norm('ace', [[0, [F({ FeederID: 'NJ0748', Allowable_PV_kW: 3363, Transformer_Large_Gen_HC: 18904 }, line(LAT, LNG, 7))]], [1, [F({ FEEDERID: 'NJ0748', Restriction_kW: 50, Restriction_Category: 'C' }, line(LAT, LNG, 7))]]], { fallback: true, mode: 'export' });
eq(gbOld[0].genKw, 50, 'the older ACE publication is capped by the same restriction layer'); eq(HS.byKey('ace').fallback.layers.length, 3); eq(HS.byKey('ace').fallback.stale, true);
var woodstown = norm('ace', [[0, [F({ FeederID: 'NJ0202', Allowable_PV_kW: 2503, Transformer_Large_Gen_HC: 2025 }, line(LAT, LNG, 5))]]], { mode: 'export' });
eq(woodstown[0].genKw, 2025, 'the transformer limit binds (Woodstown)');

/* Pepco and Delmarva (PHI, 2026-12-09): ACE's reader on PHI's own layers; figures as read live that day */
var pp = norm('pepco', [[0, [F({ FeederID: '14860', Substation: 'Rockville', Voltage: 13.8, State: 'MD', Allowable_PV_kW: 12850.880122, Transformer_Large_Gen_HC: 57637.5, Total_Pending_Gen_kW: 27.26, Last_Updated: 1790702051000 }, line(LAT, LNG, 12))]],
  [1, [F({ FEEDERID: '14860', Substation: 'ROCKVILLE SUB. 24', Capacity_MW: 3.13 }, line(LAT, LNG, 12))]]]);
eq(pp[0].genKw, 12851, 'Rockville 14860: 12,851 kW'); eq(pp[0].queuedKw, 27); eq(pp[0].upstream.transformerKw, 57638, 'the transformer limit, rounded as every figure is'); eq(pp[0].loadKw, 3130); eq(pp[0].substation, 'Rockville');
/* 2026-12-10: the queue is generation, so it comes off the generation side.
   Rockville 14860 read 3,130 − 27 = 3,103 kW; 12,851 − 27 leaves far more
   than the 3,130 kW load side, so the battery figure is 3,130 */
eq(pp[0].publishedKw, 3130, 'the load side is the smaller: 3,130 kW'); eq(pp[0].storageKw, 3130); eq(pp[0].queueNetted, true, 'the generation queue is shown, never taken off the load figure');
ok(pp[0].notes.some(function (n) { return /the load side sets the battery figure \(3,130 kW\): the 27 kW queued is generation, which still leaves 12,824 kW/.test(n); }), pp[0].notes);
eq(GV.judge({ unit: { kw: 250 }, circuit: HS.body(HS.byKey('pepco'), { addressResolved: true }, pp[0], 'storage') }).circuit.netKw, 3130, 'Rockville 14860 for a battery: 3,130 kW, not 3,103');
/* the queue leaves LESS generation than the load side: generation sets it */
var ppQ = norm('pepco', [[0, [F({ FeederID: 'X1', Allowable_PV_kW: 5000, Transformer_Large_Gen_HC: 50000, Total_Pending_Gen_kW: 2000 }, line(LAT, LNG, 12))]], [1, [F({ FEEDERID: 'X1', Capacity_MW: 4 }, line(LAT, LNG, 12))]]]);
eq(ppQ[0].publishedKw, 5000); eq(ppQ[0].queuedKw, 2000); eq(ppQ[0].queueNetted, false); eq(ppQ[0].storageKw, 4000, 'the published sides stay as published'); eq(ppQ[0].basis, 'storage');
eq(GV.judge({ unit: { kw: 250 }, circuit: HS.body(HS.byKey('pepco'), {}, ppQ[0], 'storage') }).circuit.netKw, 3000, 'min(5,000 − 2,000, 4,000) = 3,000 (it read 4,000 − 2,000 = 2,000)');
ok(ppQ[0].notes.some(function (n) { return /generation sets the battery figure: 5,000 kW published less 2,000 kW queued leaves 3,000 kW/.test(n); }), ppQ[0].notes);
/* a queue bigger than the load side no longer reads "no capacity" */
var ppBig = norm('pepco', [[0, [F({ FeederID: 'X2', Allowable_PV_kW: 10000, Transformer_Large_Gen_HC: 50000, Total_Pending_Gen_kW: 4000 }, line(LAT, LNG, 12))]], [1, [F({ FEEDERID: 'X2', Capacity_MW: 3 }, line(LAT, LNG, 12))]]]);
eq(GV.judge({ unit: { kw: 250 }, circuit: HS.body(HS.byKey('pepco'), {}, ppBig[0], 'storage') }).circuit.netKw, 3000, '10,000 − 4,000 = 6,000 of generation beside 3,000 of load: 3,000, where it read 0');
/* generation the smaller side: as before, its own queue comes off it */
var ppGen = norm('pepco', [[0, [F({ FeederID: 'X3', Allowable_PV_kW: 2000, Transformer_Large_Gen_HC: 50000, Total_Pending_Gen_kW: 500 }, line(LAT, LNG, 12))]], [1, [F({ FEEDERID: 'X3', Capacity_MW: 6 }, line(LAT, LNG, 12))]]]);
eq(ppGen[0].publishedKw, 2000); eq(ppGen[0].queueNetted, false); eq(GV.judge({ unit: { kw: 250 }, circuit: HS.body(HS.byKey('pepco'), {}, ppGen[0], 'storage') }).circuit.netKw, 1500);
/* a load side of zero is zero whatever the queue (Delmarva DE0143, read live 2026-12-10: 3,893 kW of generation, 0 MW of load) */
var de0143 = norm('delmarva', [[0, [F({ FeederID: 'DE0143', Substation: 'WEST 12KV', Allowable_PV_kW: 3893.02, Transformer_Large_Gen_HC: 37319.13, Total_Pending_Gen_kW: 5.7 }, line(LAT, LNG, 9))]], [2, [F({ FEEDERID: 'DE0143', Substation: 'WEST 12KV SUB', Capacity_MW: 0 }, line(LAT, LNG, 9))]]]);
eq(de0143[0].genKw, 3893); eq(de0143[0].loadKw, 0); eq(de0143[0].storageKw, 0, 'DE0143: no load-serving capacity, so no battery figure, with 3,893 kW of generation beside it');
deq(HS.byKey('pepco').layers[0].ids, [0, 1], 'Pepco is PHI layers 0 and 1'); deq(HS.byKey('pepco').fallback.layers[0].ids, [0, 1]);
ok(!HS.byKey('pepco').layers.some(function (l) { return /PHI_Restrictions/.test(l.url); }), 'PHI\'s restriction service carries no Pepco feeder: none is joined and none claimed');
ok(/no restriction cap is applied/.test(HS.byKey('pepco').note), 'and the note says so');
var dp = norm('delmarva', [[0, [F({ FeederID: 'DE0100', Substation: 'CHRISTIANA', Voltage: 12, State: 'DE', Allowable_PV_kW: 6655.934, Transformer_Large_Gen_HC: 26523.8, Total_Pending_Gen_kW: 0 }, line(LAT, LNG, 9))]]], { mode: 'export' });
eq(dp[0].genKw, 6656, 'Christiana DE0100: 6,656 kW');
var dpR = norm('delmarva', [[0, [F({ FeederID: 'DE2228', Substation: 'Kent', Allowable_PV_kW: 4100, Transformer_Large_Gen_HC: 20000, Total_Pending_Gen_kW: 0 }, line(LAT, LNG, 9))]],
  [1, [F({ FEEDERID: 'DE2228', Restriction_kW: 500, Restriction_Category: 'E' }, line(LAT, LNG, 9))]]], { mode: 'export' });
eq(dpR[0].publishedKw, 500, 'a Delmarva feeder restricted to 500 kW (DE2228, category E, as published) is 500 kW');
ok(HS.byKey('delmarva').layers[1].required && HS.byKey('delmarva').fallback.layers[1].required, 'Delmarva\'s restriction layer is required in both publications');
deq(HS.byKey('delmarva').layers[0].ids, [2, 3], 'Delmarva is PHI layers 2 and 3');
/* 2026-12-09: PHI's own restrictions map reads PHI_Restrictions_10_23_26; the June service stays with the June publication */
['ace', 'delmarva'].forEach(function (k) {
  ok(/PHI_Restrictions_10_23_26\/FeatureServer$/.test(HS.byKey(k).layers[1].url), k + ' joins the restriction service PHI\'s own map uses');
  ok(/PHI_Restrictions_Public\/FeatureServer$/.test(HS.byKey(k).fallback.layers[1].url), k + ': the June publication keeps the June restrictions');
});
['pepco', 'delmarva'].forEach(function (k) {
  eq(HS.byKey(k).layers[0].resolve.webmap, HS.byKey('ace').layers[0].resolve.webmap, k + ' resolves the dated service through PHI\'s one web map');
  eq(HS.byKey(k).queue, 'subtract'); eq(HS.byKey(k).status, 'verified'); eq(HS.byKey(k).verifiedAt, HS.PJM_VERIFIED_AT);
});

/* ── PJM second pass (2026-12-09): rows recorded from each utility's live answer at its test point ── */
var CELL = ring(LAT, LNG, 150);
/* FirstEnergy Ohio (Akron; Toledo): MW; each of the three maps names its own feeder, and only its own figure is read */
var feO = HS.byKey('ohio-edison');
['ohio-edison', 'cei', 'toledo-edison'].forEach(function (k) {
  var e = HS.byKey(k);
  ok(e.layers.every(function (l) { return /Hosting_Polygon_Map_WFL1\/FeatureServer$/.test(l.url); }), k + ' reads FirstEnergy\'s Ohio service');
  deq(e.layers.map(function (l) { return l.ids[0]; }), [3, 4, 5], k + ': battery, generation, load');
  deq(e.layers.map(function (l) { return l.for; }), [['storage'], ['export'], ['load']], k + ': each question is answered from its own map');
  eq(e.queue, 'subtract'); eq(e.units, 'MW'); deq(e.publishes, { gen: true, load: true, storage: true }); deq(e.states, ['OH']);
});
var feB = norm('ohio-edison', [[0, [F({ FEEDER: 'AETNA # COLLEGE ', FEEDER_VOLTAGE: 23, LF_HOSTING_BATTERY: 0.16, LF_HOST_BATTERY_CAUSE: 'Thermal for Load', RATED_CAP_GEN: 0.61, INSERT_DATE: 1792501430000 }, CELL)]]]);
eq(feB[0].id, 'AETNA # COLLEGE'); eq(feB[0].substation, 'AETNA'); eq(feB[0].name, 'COLLEGE'); eq(feB[0].storageKw, 160, 'Akron, the battery map: 0.16 MW'); eq(feB[0].basis, 'storage');
eq(feB[0].genKw, null, 'the battery map gives no generation figure'); eq(feB[0].queuedKw, 610, '0.61 MW in queue'); eq(feB[0].queueNetted, false); eq(feB[0].kv, 23); eq(feB[0].refreshed, '2026-10-20');
ok(feB[0].notes.indexOf('storage limited by Thermal for Load') >= 0);
var feG = norm('ohio-edison', [[1, [F({ FEEDER: 'HIGH # MILL ', FEEDER_VOLTAGE: 4.16, LF_HOSTING_CAPACIT: 0.28, LF_HOST_CAP_CAUSE: 'Ground Fault Overvoltage 3V0', RATED_CAP_GEN: 0, INSERT_DATE: 1792501089000 }, CELL)]]], { mode: 'export' });
eq(feG[0].id, 'HIGH # MILL'); eq(feG[0].publishedKw, 280, 'Akron, the generation map: 0.28 MW on a different feeder'); eq(feG[0].queuedKw, 0); eq(feG[0].kv, 4.16);
var feL = norm('ohio-edison', [[2, [F({ FEEDER: 'CARROLL # BEACON JOURNAL ', FEEDER_VOLTAGE: 4.16, LF_LOAD_CAPACITY: 2.7800000000000002, LF_HOST_LOAD_CAUSE: 'Sub Thermal for Load', REQUESTED_SIZE_DX: 0, INSERT_DATE: 1792501212000 }, CELL)]]], { mode: 'load' });
eq(feL[0].publishedKw, 2780, 'Akron, the load map: 2.78 MW'); eq(feL[0].basis, 'load'); eq(feL[0].substation, 'CARROLL');
var feT = norm('toledo-edison', [[1, [F({ FEEDER: 'DETROIT AVENUE # 1257DT', FEEDER_VOLTAGE: 13.01, LF_HOSTING_CAPACIT: 1.66, LF_HOST_CAP_CAUSE: null, RATED_CAP_GEN: 0.01, INSERT_DATE: 1792501089000 }, CELL)]]], { mode: 'export' });
eq(feT[0].publishedKw, 1660, 'Toledo 1257DT: 1.66 MW'); eq(feT[0].queuedKw, 10);
eq(norm('ohio-edison', [[1, [F({ FEEDER: 'X # Y', FEEDER_VOLTAGE: 12.47, LF_HOSTING_CAPACIT: null, RATED_CAP_GEN: 0 }, CELL)]]], { mode: 'export' }).length, 0, 'a cell with no figure is no circuit');
ok(feO.layers[0].outFields.indexOf('LF_HOSTING_CAPACIT') < 0 && feO.layers[1].outFields.indexOf('LF_HOSTING_BATTERY') < 0, 'a map\'s figure is never read off another map\'s layer');

/* AEP Ohio (Gahanna) and I&M in Michigan (Benton Harbor): kW; 7,500 kW is the top of AEP's analysis */
['aep-ohio', 'im'].forEach(function (k) {
  var e = HS.byKey(k), st = k === 'im' ? 'MI' : 'OH';
  ok(e.layers.every(function (l) { return /PROD_MI_HC_GRID\/FeatureServer$/.test(l.url) && l.where === "STATE_ABBR = '" + st + "'"; }), k + ' filters AEP\'s one grid to ' + st + ', as AEP\'s own map does');
  deq(e.layers.map(function (l) { return l.ids[0]; }), [1, 0], k + ': layer 1 generation, layer 0 load'); eq(e.queue, 'context'); eq(e.units, 'kW');
});
var aep = norm('aep-ohio', [[0, [F({ SUBSTATION: 'BEXLEY', CIRCUITID: '0001009', CIRCUITVOLTAGE: '13.20 kV', PHASING: 'ABC', HCGEN: 1929.6000000000001, ICMAX_CON_GEN: 'Abnormal Voltages', DER_QUEUED_CAPACITY: 5.22, LAST_REFRESH_DATE: '05-27-2026-16:36' }, CELL)]],
  [1, [F({ SUBSTATION: 'BEXLEY', CIRCUITID: '0001009', CIRCUITVOLTAGE: '13.20 kV', HCLOAD: 1985.8, ICMAX_CON_LOAD: 'Abnormal Voltages', LAST_REFRESH_DATE: '05-27-2026-16:36' }, CELL)]]]);
eq(aep[0].id, '0001009'); eq(aep[0].substation, 'BEXLEY'); eq(aep[0].genKw, 1930, 'Bexley 0001009: 1,929.6 kW'); eq(aep[0].loadKw, 1986); eq(aep[0].storageKw, 1930, 'min(gen, load)');
eq(aep[0].queuedKw, null, 'the circuit\'s queue is not taken from a cell\'s figure'); eq(aep[0].upstream.feederQueuedKw, 5); eq(aep[0].kv, 13.2); eq(aep[0].phase, 'ABC');
eq(aep[0].refreshed, '2026-05-27', 'AEP writes its date month-day-year-time');
var imx = norm('im', [[0, [F({ SUBSTATION: 'MAIN STREET', CIRCUITID: '4091422', CIRCUITVOLTAGE: '12.47 kV', PHASING: 'ABC', HCGEN: 7500, ICMAX_CON_GEN: 'No Limiting Constraint', DER_QUEUED_CAPACITY: 0, LAST_REFRESH_DATE: '06-01-2026-14:49' }, CELL)]]], { mode: 'export' });
eq(imx[0].band.minKw, 7500); eq(imx[0].band.maxKw, null); ok(/7,500 kW or more/.test(imx[0].band.text), 'the top of AEP\'s analysis is a floor, never a measured limit');
ok(!imx[0].notes.some(function (n) { return /No Limiting/.test(n); }), '"No Limiting Constraint" is not a limit'); eq(imx[0].refreshed, '2026-06-01');
var imy = norm('im', [[0, [F({ SUBSTATION: 'MAIN STREET', CIRCUITID: '4091421', CIRCUITVOLTAGE: '12.47 kV', PHASING: 'ABC', HCGEN: 6763.2, ICMAX_CON_GEN: 'Abnormal Voltages', DER_QUEUED_CAPACITY: 0, LAST_REFRESH_DATE: '06-01-2026-14:49' }, CELL)]],
  [1, [F({ SUBSTATION: 'MAIN STREET', CIRCUITID: '4091421', CIRCUITVOLTAGE: '12.47 kV', HCLOAD: 5843.6, ICMAX_CON_LOAD: 'Thermal Loading', LAST_REFRESH_DATE: '06-01-2026-14:49' }, CELL)]]]);
eq(imy[0].genKw, 6763, 'Benton Harbor 4091421: 6,763.2 kW'); eq(imy[0].loadKw, 5844); eq(imy[0].storageKw, 5844); eq(imy[0].band, null);

/* Duke Energy Ohio (Blue Ash): MW; a cell lists its circuits and carries the lowest and highest among them */
var dkO = HS.byKey('duke-ohio');
ok(/Ohio_Generation_Map_\w+\/FeatureServer$/.test(dkO.layers[0].url) && /Ohio_Load_Map_\w+\/FeatureServer$/.test(dkO.layers[1].url)); eq(dkO.layers[0].resolve.webmap, 'df06d31c5bf949e78ac515a4ba80ede3');
eq(HS.resolveFromWebmap({ operationalLayers: [{ url: 'https://services3.arcgis.com/oX5r75R7mapdoI2F/arcgis/rest/services/Ohio_Generation_Map_February_2027/FeatureServer/0' }] }, dkO.layers[0].resolve.match),
  'https://services3.arcgis.com/oX5r75R7mapdoI2F/arcgis/rest/services/Ohio_Generation_Map_February_2027/FeatureServer', 'a renamed quarter is found through Duke\'s own web map');
var dko = norm('duke-ohio', [[0, [F({ circuit_ids_v: 'H5020260044, H5020260047', circuit_names_v: 'DEER PARK (26) 2644, DEER PARK (26) 2647', substation_names_v: 'DEER PARK', circuit_voltage_class_v: '15', min_generation_v: 5.4, max_generation_v: 6, gen_in_queue_v: 0, substation_bank_generation_ca_v: 22.4, create_dttm_v: '2026-11-11T13:36:52.405227' }, CELL)]],
  [1, [F({ circuit_ids_v: 'H5020260044, H5020260047', circuit_names_v: 'DEER PARK (26) 2644, DEER PARK (26) 2647', substation_names_v: 'DEER PARK', circuit_voltage_class_v: '15', min_load_v: 0.9, max_load_v: 2.7, spot_load_v: 0, create_dttm_v: '2026-11-11T13:38:20.240148' }, CELL)]]]);
eq(dko.length, 1); eq(dko[0].id, '', 'two circuits in the cell: neither is named as the site\'s'); eq(dko[0].name, '2 circuits in this grid cell'); eq(dko[0].substation, 'DEER PARK');
eq(dko[0].genKw, 5400, 'the low end of 5.4 to 6 MW'); eq(dko[0].loadKw, 900, 'the low end of 0.9 to 2.7 MW'); eq(dko[0].storageKw, 900); eq(dko[0].upstream.bankKw, 22400); eq(dko[0].refreshed, '2026-11-11');
eq(dko[0].queuedKw, null); ok(dko[0].notes.some(function (n) { return /holds 2 circuits/.test(n); }), 'and it is said');
var dko1 = norm('duke-ohio', [[0, [F({ circuit_ids_v: 'H5020260044', circuit_names_v: 'DEER PARK (26) 2644', substation_names_v: 'DEER PARK', circuit_voltage_class_v: '15', min_generation_v: 5.4, max_generation_v: 5.4, gen_in_queue_v: 0.2, substation_bank_generation_ca_v: 22.4, create_dttm_v: '2026-11-11T13:36:52.405227' }, CELL)]]], { mode: 'export' });
eq(dko1[0].id, 'H5020260044', 'one circuit in the cell is named'); eq(dko1[0].publishedKw, 5400); eq(dko1[0].band, null, 'one figure when the lowest and highest agree'); eq(dko1[0].upstream.feederQueuedKw, 200);

/* Duke Energy Carolinas (Matthews) and Progress (Cary): kW, generation only */
['duke-carolinas', 'duke-progress'].forEach(function (k) {
  var e = HS.byKey(k);
  ok(/Carolinas_Generation_Map_\w+\/FeatureServer$/.test(e.layers[0].url)); eq(e.layers[0].resolve.webmap, '649ec434ada548cbad738d966e9650b9'); eq(e.units, 'kW'); eq(e.queue, 'context');
  deq(e.publishes, { gen: true, load: false, storage: false }); deq(e.states, ['NC']);
});
var dkc = norm('duke-carolinas', [[0, [F({ circuit_ids_v: '01102409, 01102412, 01212401', circuit_names: 'Matthews Ret 2409, Matthews Ret 2412, Morning Star Tie 2401', substation_names: 'MATTHEWS RET, MORNING STAR TIE', circuit_voltage_class: '25',
  min_generation_v: 3600, max_generation_v: 9900, gen_in_queue: 1182, substation_bank_generation_capacity: 30000, create_dttm_v: '2026-11-11T17:42:48.954951' }, CELL)]]], { mode: 'export' });
eq(dkc[0].publishedKw, 3600, 'Matthews: 3,600 to 9,900 kW, judged at 3,600'); eq(dkc[0].band.maxKw, 9900); eq(dkc[0].band.text, '3,600 kW to 9,900 kW across this grid cell'); eq(dkc[0].kv, 25);
eq(dkc[0].queuedKw, null); eq(dkc[0].upstream.feederQueuedKw, 1182, 'the circuits\' queue rides beside the figure'); eq(dkc[0].upstream.bankKw, 30000); eq(dkc[0].loadKw, null, 'no load side is published');

/* AES Ohio (Dayton): MW; the queue fields' unit is not established, so they are not asked for */
var aesE = HS.byKey('aes-ohio');
ok(aesE.layers.every(function (l) { return l.outFields.every(function (f) { return !/queue/i.test(f); }); }), 'AES Ohio: no queue field is read');
var aes = norm('aes-ohio', [[0, [F({ si_circuit_id: 'AD1204', si_substation: 'EAKER', si_volt_class: 12.47, ic_max: 9.0066, ic_max_constr: 'No Limiting Constraint' }, CELL)]],
  [1, [F({ si_circuit_id: 'AD1204', si_substation: 'EAKER', si_volt_class: 12.47, ic_max: 3.5894, ic_max_constr: 'Thermal Loading' }, CELL)]]]);
eq(aes[0].id, 'AD1204'); eq(aes[0].substation, 'EAKER'); eq(aes[0].genKw, 9007, 'Eaker AD1204: 9.0066 MW of generation'); eq(aes[0].loadKw, 3589, '3.5894 MW of load'); eq(aes[0].storageKw, 3589);
eq(aes[0].queuedKw, null); deq(aes[0].notes, ['load limited by Thermal Loading']);

/* Consumers Energy (Grand Rapids): MW range per hexagon; one feeder in the cell is named from Consumers' own table */
var cms = norm('consumers', [[0, [F({ min_constraint_value_for_gen: 0.47, min_constraint_for_gen: 'Thermal for Gen', max_constraint_value_for_gen: 2.9,
  data: '[{"feederID":"152309","sub_name":"1523_TRF_2","sub_therm_val":31.82,"phases":"XYZ","basev":12470.0,"max_hc_val":2.9,"max_hc_con":"Thermal for Gen","min_hc_val":0.47,"min_hc_con":"Thermal for Gen","dg_conn_count":4,"dg_conn_kw":15.96,"dg_que_count":0,"dg_que_kw":0.0,"dg_new_count":0,"dg_new_kw":0.0}]',
  last_edited_date: 1794528000000 }, CELL)]]], { mode: 'export' });
eq(cms[0].id, '152309'); eq(cms[0].substation, '1523_TRF_2'); eq(cms[0].kv, 12.47, '12,470 V'); eq(cms[0].publishedKw, 470, 'the lower value, 0.47 MW'); eq(cms[0].band.maxKw, 2900); eq(cms[0].refreshed, '2026-11-13');
eq(cms[0].queuedKw, null, 'no queue is read'); eq(cms[0].loadKw, null);
var cmsBad = norm('consumers', [[0, [F({ min_constraint_value_for_gen: 0.2, min_constraint_for_gen: 'Thermal for Gen', max_constraint_value_for_gen: 8.6, data: '[{"feederID":"1","sub_name":"A"', last_edited_date: 1794528000000 }, CELL)]]], { mode: 'export' });
eq(cmsBad[0].id, '', 'a feeder table that does not parse names no feeder'); eq(cmsBad[0].publishedKw, 200, 'and the cell\'s own range still stands'); eq(cmsBad[0].band.maxKw, 8600);
var cms2 = norm('consumers', [[0, [F({ min_constraint_value_for_gen: 0.2, max_constraint_value_for_gen: 8.6, data: '[{"feederID":"1","sub_name":"A","basev":12470},{"feederID":"2","sub_name":"B","basev":8320}]' }, CELL)]]], { mode: 'export' });
eq(cms2[0].id, '', 'two feeders in a cell: neither is named'); ok(cms2[0].notes.some(function (n) { return /holds 2 feeders/.test(n); }));

/* DTE Electric (Livonia): kW; the map stops at 1 MW; the load side is its EV hosting map */
var dte = norm('dte', [[0, [F({ Circuit__1: 1739836, Voltage__k: 13.2, DER_In_P_1: 0, Hosting__1: 1000, Date_of_La: 1791331200000 }, CELL)]],
  [1, [F({ Circuit_De: 1739836, Voltage: 13.2, EV_Hosting: 0, Category_D: 'Constrained', Last_Updat: 1791331200000 }, CELL)]]]);
eq(dte[0].id, '1739836'); eq(dte[0].genKw, 1000); eq(dte[0].loadKw, 0, 'Livonia 1739836: 0 kW of EV hosting, "Constrained"'); eq(dte[0].storageKw, 0); eq(dte[0].refreshed, '2026-10-07');
ok(dte[0].notes.indexOf('DTE\'s charging category: Constrained') >= 0);
var dteX = norm('dte', [[0, [F({ Circuit__1: 1739836, Voltage__k: 13.2, DER_In_P_1: 0, Hosting__1: 1000, Date_of_La: 1791331200000 }, CELL)]]], { mode: 'export' });
eq(dteX[0].band.minKw, 1000); eq(dteX[0].band.maxKw, null); ok(/1,000 kW or more/.test(dteX[0].band.text), 'DTE maps under 1 MW: 1,000 kW is the top of the map, never a measured limit');
var dte4 = norm('dte', [[0, [F({ Circuit__1: 1739836, Voltage__k: 13.2, DER_In_P_1: 35, Hosting__1: 400, Date_of_La: 1791331200000 }, CELL)]]], { mode: 'export' });
eq(dte4[0].publishedKw, 400); eq(dte4[0].band, null); eq(dte4[0].queuedKw, null); eq(dte4[0].upstream.feederQueuedKw, 35, 'DER in progress rides beside the figure');

/* ── BGE, PECO, Dominion (2026-12-10). The rows are MADE UP in each utility's own field names: none of their figures is in this file. ── */
var bgeN = norm('bge', [[0, [F({ Map_Name: 'T1', Count_: 10, Min_Hosting_Capacity_Remaining_kW: 4000.4, Max_Hosting_Capacity_Remaining_kW: 9000 }, ring(LAT, LNG, 50))]],
  [1, [F({ MAP_NAME: 'S1', Min_FEEDER_AVAIL_CAP_MW_MIN: 1.5, Max_FEEDER_AVAIL_CAP_MW_MIN: 6 }, ring(LAT, LNG, 200))]], [2, []]]);
eq(bgeN.length, 1, 'BGE: one reading, the block'); eq(bgeN[0].id, ''); eq(bgeN[0].cell, 'T1'); eq(bgeN[0].name, 'BGE grid block T1');
eq(bgeN[0].genKw, 4000, 'the low end of the block\'s generation range'); eq(bgeN[0].loadKw, 1500); eq(bgeN[0].storageKw, 1500); eq(bgeN[0].publishedKw, 1500, 'the battery figure is the smaller side, at its low end');
eq(bgeN[0].basis, 'storage'); deq([bgeN[0].band.minKw, bgeN[0].band.maxKw], [1500, 6000], 'and its range rides with it'); eq(bgeN[0].queuedKw, null); eq(bgeN[0].refreshed, '2026-10-15');
ok(bgeN[0].notes.some(function (x) { return /lowest and highest line segment in each grid block \(10 here\)/.test(x); }) && bgeN[0].notes.some(function (x) { return /EV load capacity map of March 2025/.test(x); }), bgeN[0].notes.join(' | '));
var bgeX = norm('bge', [[0, [F({ Map_Name: 'T1', Count_: 10, Min_Hosting_Capacity_Remaining_kW: 4000, Max_Hosting_Capacity_Remaining_kW: 9000 }, ring(LAT, LNG, 50))]], [1, []], [2, []]], { mode: 'export' });
eq(bgeX[0].publishedKw, 4000); eq(bgeX[0].basis, 'gen'); deq([bgeX[0].band.minKw, bgeX[0].band.maxKw], [4000, 9000]);
/* a restricted feeder passing the point caps the figure; of two, the tighter */
var bgeR = norm('bge', [[0, [F({ Map_Name: 'T1', Count_: 3, Min_Hosting_Capacity_Remaining_kW: 4000, Max_Hosting_Capacity_Remaining_kW: 9000 }, ring(LAT, LNG, 50))]],
  [1, [F({ MAP_NAME: 'S1', Min_FEEDER_AVAIL_CAP_MW_MIN: 1.5, Max_FEEDER_AVAIL_CAP_MW_MIN: 6 }, ring(LAT, LNG, 200))]],
  [2, [F({ Feeder: '99001', Substation: 'Test Sub', Rating: 1000 }), F({ Feeder: '99002', Substation: 'Other Sub', Rating: 250 })]]]);
eq(bgeR[0].publishedKw, 250, 'the tighter restriction is the figure'); eq(bgeR[0].band, null, 'a cap is a figure, not a range');
ok(bgeR[0].notes.some(function (x) { return /BGE restricts new generation on feeder 99002 \(Other Sub\) to 250 kW/.test(x) && /whether it serves the address is BGE's to say/.test(x); }), bgeR[0].notes.join(' | '));
/* a spot with a load square and no generation block is still named, and is a load reading */
var bgeL = norm('bge', [[0, []], [1, [F({ MAP_NAME: 'S1', Min_FEEDER_AVAIL_CAP_MW_MIN: 1.5, Max_FEEDER_AVAIL_CAP_MW_MIN: 6 }, ring(LAT, LNG, 200))]], [2, []]]);
eq(bgeL[0].name, 'BGE load square S1'); eq(bgeL[0].cell, 'EV-S1'); eq(bgeL[0].basis, 'load'); eq(bgeL[0].publishedKw, 1500); eq(bgeL[0].genKw, null);
var bgeZ = norm('bge', [[0, [F({ Map_Name: 'T1', Count_: 3, Min_Hosting_Capacity_Remaining_kW: 4000, Max_Hosting_Capacity_Remaining_kW: 9000 }, ring(LAT, LNG, 50))]], [1, []], [2, [F({ Feeder: '99003', Substation: 'S', Rating: 0 })]]]);
eq(bgeZ[0].publishedKw, 0, '"Restricted to 0 kW" is 0');
ok(norm('bge', [[0, [F({ Map_Name: 'T1', Min_Hosting_Capacity_Remaining_kW: null, Max_Hosting_Capacity_Remaining_kW: null }, ring(LAT, LNG, 50))]], [1, []], [2, []]]).length === 0, 'a block with no figure is no reading');
/* PECO: load only, MVA read as kW; the major quad only as the fallback, and it says so */
var pecoN = norm('peco', [[0, [F({ GRID_NAME: 'Q1', NET_AVAILABLE_CAPACITY: 2.5 }, ring(LAT, LNG, 60)), F({ GRID_NAME: 'Q2', NET_AVAILABLE_CAPACITY: 9 }, ring(LAT + 150 / 111320, LNG, 60))]]]);
eq(pecoN[0].cell, 'Q1'); eq(pecoN[0].name, 'PECO quad Q1'); eq(pecoN[0].publishedKw, 2500, 'the quad the point is in, 2.5 MVA as 2,500 kW'); eq(pecoN[0].basis, 'load');
eq(pecoN[0].loadKw, 2500); eq(pecoN[0].genKw, null); eq(pecoN[0].storageKw, null, 'never a battery figure'); eq(pecoN[0].refreshed, '2025-04-29'); eq(pecoN[0].distanceM, 0);
ok(pecoN[0].notes.some(function (x) { return /load capacity map of April 2025/.test(x) && /published in MVA/.test(x); }));
var pecoNeg = norm('peco', [[0, [F({ GRID_NAME: 'Q3', NET_AVAILABLE_CAPACITY: -1.2 }, ring(LAT, LNG, 60))]]]);
eq(pecoNeg[0].publishedKw, 0); ok(pecoNeg[0].notes.some(function (x) { return /negative figure/.test(x); }));
eq(norm('peco', [[0, [F({ GRID_NAME: 'Q1', NET_AVAILABLE_CAPACITY: 2.5 }, ring(LAT, LNG, 60))]]], { mode: 'export' })[0].publishedKw, null, 'PECO has no export figure to give');
var pecoM = norm('peco', [[0, [F({ MAJOR: 'M1', NET_AVAILABLE_CAPACITY: 6 }, ring(LAT, LNG, 800))]]], { fallback: true });
eq(pecoM[0].publishedKw, 6000); eq(pecoM[0].name, 'PECO major quad M1'); ok(pecoM[0].notes.some(function (x) { return /no minor quad is drawn at this point/.test(x); }));
/* Dominion: ranges on lines read without their shape. The low end is the figure, the lowest range of several, never the top */
var domN = norm('dominion', [[0, [F({ LIMIT_VAL: 24, Line_Voltage: 19920 }), F({ LIMIT_VAL: 8, Line_Voltage: 19920 })]]]);
eq(domN.length, 1, 'Dominion: the lines at a point are one reading'); eq(domN[0].publishedKw, 4000, '"Up to 8 MW" is the range above "Up to 4 MW": 4,000 kW, never 8,000');
deq(domN[0].band, { minKw: 4000, maxKw: 8000, text: 'Up to 8 MW' }); eq(domN[0].basis, 'gen'); eq(domN[0].loadKw, null); eq(domN[0].storageKw, null); eq(domN[0].kv, 19.92); eq(domN[0].distanceM, null, 'no distance is claimed');
eq(domN[0].id, ''); eq(domN[0].cell, ''); eq(domN[0].refreshed, '2026-08-11');
ok(domN[0].notes.some(function (x) { return /lines of 2 ranges pass this point \(Up to 8 MW, Up to 24 MW\) and the lowest is shown/.test(x); }), domN[0].notes.join(' | '));
ok(domN[0].notes.some(function (x) { return /Dominion publishes ranges, not figures/.test(x) && /projects not yet connected are not in it/.test(x); }));
[[1, 0, 1000], [4, 1000, 4000], [8, 4000, 8000], [16, 8000, 16000], [20, 16000, 20000], [24, 20000, 24000]].forEach(function (x) {
  var d = norm('dominion', [[0, [F({ LIMIT_VAL: x[0], Line_Voltage: 13200 })]]])[0];
  eq(d.publishedKw, x[1], 'Up to ' + x[0] + ' MW is judged at ' + x[1] + ' kW'); eq(d.band.maxKw, x[2]);
});
eq(norm('dominion', [[0, [F({ LIMIT_VAL: 12, Line_Voltage: 13200 })]]])[0].publishedKw, 0, 'a range Dominion\'s legend does not list is judged at 0, never guessed');
eq(norm('dominion', [[0, [F({ LIMIT_VAL: null }), F({ LIMIT_VAL: 0 })]]]).length, 0);
eq(norm('dominion', [[0, [F({ LIMIT_VAL: 8, Line_Voltage: 19920 })]]], { mode: 'load' })[0].publishedKw, null, 'Dominion has no load figure to give');

/* ── PJM third pass (2026-12-09): SMECO, rows recorded from the live answer at Leonardtown and Hughesville ──
   MW by line section; generation (solar) only; the section nearest the point is its feeder's reading */
var sme = norm('smeco', [[0, [F({ SubId: 'LEONARDTOWN #2', FeederId: 'LEONARDTOWN 5122', SectId: '125.22320C18', MaxCapacity: 3.5 }, line(LAT, LNG, 10)),
  F({ SubId: 'LEONARDTOWN #2', FeederId: 'LEONARDTOWN 5123', SectId: '124.1721910.1C19', MaxCapacity: 1.1 }, line(LAT, LNG, 64))]]], { mode: 'export' });
eq(sme.length, 2); eq(sme[0].id, 'LEONARDTOWN 5122', 'the nearer feeder leads'); eq(sme[0].substation, 'LEONARDTOWN #2'); eq(sme[0].name, 'section 125.22320C18');
eq(sme[0].publishedKw, 3500, 'Leonardtown 5122: 3.5 MW is 3,500 kW'); eq(sme[0].genKw, 3500); eq(sme[0].basis, 'gen'); eq(sme[0].band, null, 'a figure, as SMECO\'s popup prints it');
eq(sme[0].loadKw, null, 'no load side is published'); eq(sme[0].storageKw, null); eq(sme[0].queuedKw, null, 'no queue is published'); eq(sme[0].queueNetted, false);
eq(sme[0].kv, null, 'no voltage is a field, and none is invented'); eq(sme[0].refreshed, '2024-10-29', 'the dated service\'s own date: SMECO\'s October 2024 map'); eq(sme[0].distanceM, 10);
eq(sme[1].id, 'LEONARDTOWN 5123'); eq(sme[1].publishedKw, 1100);
/* a battery asks the same generation figure, and it is still said to be generation */
var smeB = norm('smeco', [[0, [F({ SubId: 'LEONARDTOWN #2', FeederId: 'LEONARDTOWN 5122', SectId: '125.22320C18', MaxCapacity: 3.5 }, line(LAT, LNG, 10))]]]);
eq(smeB[0].publishedKw, 3500); eq(smeB[0].basis, 'gen', 'never a storage figure'); eq(smeB[0].storageKw, null);
/* one feeder, several sections: the NEAREST section's figure, never the feeder's best or worst */
var smeS = norm('smeco', [[0, [F({ SubId: 'HUGHESVILLE #1', FeederId: 'HUGHESVILLE 3013', SectId: '125.A', MaxCapacity: 0.7 }, line(LAT, LNG, 140)),
  F({ SubId: 'HUGHESVILLE #1', FeederId: 'HUGHESVILLE 3013', SectId: '125.14331C18', MaxCapacity: 9.8 }, line(LAT, LNG, 12)),
  F({ SubId: 'HUGHESVILLE #1', FeederId: 'HUGHESVILLE 3013', SectId: '125.B', MaxCapacity: 10 }, line(LAT, LNG, 90))]]], { mode: 'export' });
eq(smeS.length, 1); eq(smeS[0].publishedKw, 9800, 'the section 12 m away, not the 0.7 or the 10 further along the feeder'); eq(smeS[0].name, 'section 125.14331C18'); eq(smeS[0].distanceM, 12);
deq(smeS[0].notes, ['SMECO\'s October 2024 map, on its system as of June 2024: solar connected since then is not in it'], 'the map\'s age rides with the reading, once'); deq(sme[0].notes, smeS[0].notes);
/* 10 MW, the highest value on the map, is the figure SMECO prints: no "or more" is read into it; a zero is a real zero */
var smeT = norm('smeco', [[0, [F({ SubId: 'HUGHESVILLE #2', FeederId: 'HUGHESVILLE 3024', SectId: '124.641159C19', MaxCapacity: 10 }, line(LAT, LNG, 26))]]], { mode: 'export' });
eq(smeT[0].publishedKw, 10000); eq(smeT[0].band, null);
var smeZ = norm('smeco', [[0, [F({ SubId: 'X', FeederId: 'X 1', SectId: '1', MaxCapacity: 0 }, line(LAT, LNG, 20))]]], { mode: 'export' });
eq(smeZ[0].publishedKw, 0, 'a section at 0 reads 0');
var smeN = norm('smeco', [[0, [F({ SubId: 'X', FeederId: 'X 1', SectId: '1', MaxCapacity: null }, line(LAT, LNG, 20))]]], { mode: 'export' });
ok(!smeN.length || smeN[0].publishedKw == null, 'a section with no value is never a zero');
eq(norm('smeco', [[0, [F({ SubId: 'X', FeederId: 'X 1', SectId: '1', MaxCapacity: 4.2 }, line(LAT, LNG, 20))]]], { mode: 'load' }).filter(function (c) { return c.loadKw != null; }).length, 0, 'no load figure is ever made of a solar figure');

/* Rockland (Montvale): section MW; charge and discharge separate; New York rows dropped */
var rc = norm('reco', [[0, [F({ CIRCUIT: '29-9-13', SUBSTATION: '29A', LOCAL_VOLTAGE: 13.2, PV_SECTION: 2.3, QUEUED_DER: 0, HC_REFESH_DATE: 1790899200000 }, line(LAT, LNG, 30))]],
  [1, [F({ CIRCUIT: '29-9-13', SC_SECTION: 2, STORAGE_UPDATEDATE: 1790899200000 }, line(LAT, LNG, 30)), F({ CIRCUIT: '109-3-13', SC_SECTION: 5 }, line(LAT, LNG, 10))]],
  [2, [F({ CIRCUIT: '29-9-13', SD_SECTION: 2.3 }, line(LAT, LNG, 30))]]]);
eq(rc.length, 1, 'a New York storage row without a New Jersey circuit is dropped'); eq(rc[0].genKw, 2300); eq(rc[0].storageKw, 2000, 'min(charge 2.0, discharge 2.3) MW');
/* review hosting:6 changed this one: it was eq(rc[0].queuedKw, 0). QUEUED_DER is
   "Feeder DG In Queue (MW)" beside PV_SECTION, "Section Hosting Capacity",
   so the queue is context, shown beside the figure and never subtracted */
eq(rc[0].queuedKw, null, 'a feeder queue beside a section figure is not taken from it'); eq(rc[0].upstream.feederQueuedKw, 0); eq(rc[0].refreshed, '2026-10-02');
/* feeder 17-2-13 (live): 5 MW queued on the feeder, 2.5 MW on this section;
   subtracting would read every section on the feeder as 0 kW */
eq(HS.byKey('reco').queue, 'context');
var rq = norm('reco', [[0, [F({ CIRCUIT: '17-2-13', SUBSTATION: '17A', LOCAL_VOLTAGE: 13.2, PV_SECTION: 2.5, QUEUED_DER: 5, HC_REFESH_DATE: 1790899200000 }, line(LAT, LNG, 20))]]], { mode: 'export' });
eq(rq[0].publishedKw, 2500); eq(rq[0].queuedKw, null); eq(rq[0].upstream.feederQueuedKw, 5000); ok(rq[0].notes.some(function (n) { return /feeder queue 5,000 kW, shown beside the figure/.test(n); }));
var rqv = GV.judge({ unit: { kw: 500 }, circuit: HS.body(HS.byKey('reco'), { addressResolved: true }, rq[0], 'export') });
eq(rqv.circuit.netKw, 2500, 'Rockland 17-2-13: the section\'s 2,500 kW, the feeder\'s 5 MW queue beside it'); eq(rqv.verdict.key, 'fits');
ok(/no queue is published with this figure, so nothing was subtracted/.test(rqv.verdict.say), rqv.verdict.say);

/* PG&E (San Jose, Fresno): kW; nearest section WITH a value; the feeder queue is context */
var pg = norm('pge', [[0, [F({ FeederId: '082261111', FeederName: 'SAN JOSE B 1111', LoadCapacity_kW: 2363, GenCapacity_kW: 0, voltage_kv: 12, ICA_Analysis_Date: 'Mar 2026' }, line(LAT, LNG, 15))]]]);
eq(pg[0].storageKw, 0, 'SAN JOSE B 1111: load 2,363, generation 0 → 0'); eq(pg[0].name, 'SAN JOSE B 1111'); eq(pg[0].refreshed, 'Mar 2026');
var fr = norm('pge', [[0, [F({ FeederId: '253921105', FeederName: 'MANCHESTER 1105', LoadCapacity_kW: 2174, GenCapacity_kW: 92, GenCapacity_no_OpFlex_kW: 994, voltage_kv: 12 }, line(LAT, LNG, 40)),
  F({ FeederId: '253921110', FeederName: 'MANCHESTER 1110', LoadCapacity_kW: null, GenCapacity_kW: null, GenCapacity_no_OpFlex_kW: null }, line(LAT, LNG, 5))]],
  [1, [F({ FeederID: '253921105', Substation: 'MANCHESTER', Queued_DG: 2873 }, line(LAT, LNG, 40))]]]);
eq(fr[0].id, '253921105', 'the nearest section with a figure leads; a blank one nearer is listed after'); eq(fr[0].storageKw, 92); eq(fr[0].substation, 'MANCHESTER');
eq(fr[0].queuedKw, null, 'a feeder queue beside a section figure is not subtracted'); eq(fr[0].upstream.feederQueuedKw, 2873); ok(fr[0].notes.some(function (n) { return /feeder queue 2,873 kW/.test(n); }));
eq(fr[1].publishedKw, null);
var st = norm('pge', [[0, [F({ FeederId: '253701110', GenCapacity_kW: null, GenCapacity_no_OpFlex_kW: 198, LoadCapacity_kW: 686 }, line(LAT, LNG, 10))]]]);
eq(st[0].genKw, 198); ok(st[0].notes.some(function (n) { return /static-grid/.test(n); }), 'a static-grid figure says so');

/* SCE (Irvine, Ontario): MW strings; OpFlex redacted → static, said */
var sb = norm('sce', [[0, [F({ circuit_name: 'Bardeen', substation_name: 'Cabrillo', uniform_generation: 3.334, uniform_generation_op_flex: 'Redacted', ica_overall_load: '5.09' }, line(LAT, LNG, 20))]]]);
eq(sb[0].storageKw, 3334, 'Bardeen: generation 3.334 MW, load 5.09 MW → 3,334 kW'); eq(sb[0].loadKw, 5090);
var bz = norm('sce', [[0, [F({ circuit_name: 'Ballzak', substation_name: 'Narod', substation_voltage: '66/12 kV', circuit_voltage: '12', uniform_generation: 3.3531, uniform_generation_op_flex: 'Redacted', ica_overall_load: '0.13', changed_date: '12/08/2025' }, line(LAT, LNG, 20))]]]);
eq(bz[0].genKw, 3353); eq(bz[0].storageKw, 130); eq(bz[0].substation, 'Narod 66/12 kV'); eq(bz[0].refreshed, '2025-12-08'); eq(bz[0].queuedKw, null, 'SCE publishes no queue with the section');
eq(norm('sce', [[0, [F({ circuit_name: 'Brittan', uniform_generation: 2.934, uniform_generation_op_flex: '.2663', ica_overall_load: '2.49' }, line(LAT, LNG, 20))]]])[0].genKw, 266, 'the OpFlex figure leads when published');

/* SDG&E (Kearny Mesa): MW grid cells, generation view carries load too */
var sd = norm('sdge', [[0, [F({ VOLTAGE: 12, CIRCUIT_NAME: '1286', SUBID: 'MESA HEIGHTS', ICAWOF_UNIGENERATION: 1.8, ICAWNOF_UNIGENERATION: 10, ICAWOF_UNILOAD: 5.8 }, ring(LAT, LNG, 32))]]]);
eq(sd[0].genKw, 1800); eq(sd[0].storageKw, 1800); eq(sd[0].substation, 'MESA HEIGHTS');

/* LADWP: load only, kVA ranges */
var la = norm('ladwp', [[0, [F({ GISID: 'UGP29271155', Capacity_Range_KW: '>7500', Voltage_Class: '34.5-KV' }, line(LAT, LNG, 60)), F({ GISID: 'OHP2146520', Capacity_Range_KW: '450 - 600', Voltage_Class: '4.8-KV' }, line(LAT, LNG, 8))]]]);
eq(la.length, 1); eq(la[0].basis, 'load', 'LADWP publishes load only'); eq(la[0].publishedKw, 450); deq(la[0].band, { minKw: 450, maxKw: 600, text: '450 - 600' }); eq(la[0].kv, 4.8);
eq(norm('ladwp', [[0, [F({ Capacity_Range_KW: 'NO CAPACITY', Voltage_Class: '34.5-KV' }, line(LAT, LNG, 8))]]])[0].publishedKw, 0);

/* UI (Milford): charge and discharge location figures in kW; the '… kW' string only as a fallback */
var UIA = { Circuit: '3631', Substation: 'MILVON', Operating_Voltage: '13.8', Phase: '3', Transmission_PNode_ID: '4432' };
function ui(o) { var a = {}, k; for (k in UIA) a[k] = UIA[k]; for (k in o) a[k] = o[k]; return a; }
var u1 = norm('ui', [[0, [F(ui({ Calc_Location_HC: 0, Remaining_Load_Capacity: '0.0 kW', Remaining_Capacity__MW_: 15.22, Queued_Capacity__MW_: 0 }), line(LAT, LNG, 20))]],
  [1, [F(ui({ Calc_Location_HC: 5526.2, Remaining_Load_Capacity: '5526.2 kW', Remaining_Capacity__MW_: 72.97758903, DER_in_Queue__MW_: 0 }), line(LAT, LNG, 20))]]]);
eq(u1[0].storageKw, 0, 'Milford 3631: charging 0 kW → 0'); eq(u1[0].genKw, 5526); eq(u1[0].upstream.substationKw, 15220, 'the tighter substation figure'); eq(u1[0].upstream.pnode, 'ISO-NE pnode 4432');
var u2 = norm('ui', [[0, [F(ui({ Circuit: '3642', Calc_Location_HC: 898.73, Remaining_Capacity__MW_: 72.98 }), line(LAT, LNG, 20))]], [1, [F(ui({ Circuit: '3642', Calc_Location_HC: 5492.1 }), line(LAT, LNG, 20))]]]);
eq(u2[0].storageKw, 899, 'charging 898.73 vs discharging 5,492.1 → 899 kW');
var u3 = norm('ui', [[0, [F(ui({ Calc_Location_HC: null, Remaining_Load_Capacity: '3630.7 kW' }), line(LAT, LNG, 20))]], [1, [F(ui({ Calc_Location_HC: 4000 }), line(LAT, LNG, 20))]]]);
eq(u3[0].storageKw, 3631, 'the "3630.7 kW" string is read when the figure is blank');

/* Eversource legacy map (CT): section MW, 0.05 is a placeholder, the EV layer is load */
var ev = norm('eversource-ct', [[0, [F({ CIRCUITID: '147', BULK_SUB_NAME: 'SOUTH_MEADOW_1A', SECTION_OPERATING_VOLTAGE: 22.8, HOSTING_CAPACITY_MW: 3.7, BULK_SUB_HC_MW: 152, IN_QUEUE_DG_KW: 1235, DATE_UPDATED: '11/21/2025, 11:39 AM' }, line(LAT, LNG, 20)),
  F({ CIRCUITID: '11A53', HOSTING_CAPACITY_MW: 0.05 }, line(LAT, LNG, 5))]], [1, [F({ CIRCUIT_NAME: '147', SBSTA_NM: 'SOUTH MEADOW', VOLTAGE: '23', FEEDER_CAPACITY_TO_MAP_MW: 1.7 }, line(LAT, LNG, 20))]]], { fallback: true });
var e147 = ev.filter(function (c) { return c.id === '147'; })[0], e11 = ev.filter(function (c) { return c.id === '11A53'; })[0];
eq(e147.genKw, 3700); eq(e147.loadKw, 1700); eq(e147.storageKw, 1700); eq(e147.upstream.substationKw, 152000); eq(e147.refreshed, '2025-11-21'); eq(e147.queuedKw, null); eq(e147.upstream.feederQueuedKw, 1235);
eq(e11.genKw, null, '0.05 MW is the single-phase placeholder, never 50 kW'); ok(e11.notes.indexOf('single-phase section: not studied') >= 0); eq(ev[0].id, '147');

/* Eversource's navigator (Danbury): seasons, the smallest of each */
function side(b, s, hc, extra) {
  var d = { phase: '3ph', hosting_capacity: hc, line_voltage_in_kv: 13.8, distance_in_meters: 0, section_id: '143398103_UG',
    customer_values: { feeder_name: '11A53', generators_online_in_kw: 532.02, generators_in_queue_in_kw: 52.3, primary_station_name: 'TRIANGLE_11A (BULK)',
      primary_station_hc_in_kw: b === 'gen' ? 83760.3984375 : 9403, date_last_updated: '2026-10-05 00:00:00' } };
  var k; for (k in (extra || {})) d[k] = extra[k];
  return { behavior: b, season: s, data: d };
}
var en = HS.normalize(HS.byKey('eversource-ct'), HS.byKey('eversource-ct'), [{ envelio: [side('gen', 'SUMMER', 800), side('gen', 'WINTER', 810), side('gen', 'SPRING', 820), side('gen', 'AUTUMN', 805),
  side('load', 'SUMMER', 200), side('load', 'WINTER', 200), side('load', 'SPRING', 210), side('load', 'AUTUMN', 200)] }], { lat: LAT, lng: LNG });
eq(en[0].genKw, 800); eq(en[0].loadKw, 200); eq(en[0].storageKw, 200); eq(en[0].id, '11A53'); eq(en[0].substation, 'TRIANGLE_11A (BULK)'); eq(en[0].kv, 13.8);
eq(en[0].refreshed, '2026-10-05'); eq(en[0].upstream.substationKw, 9403); eq(en[0].upstream.feederQueuedKw, 52);
var en1 = HS.normalize(HS.byKey('eversource-ct'), HS.byKey('eversource-ct'), [{ envelio: [side('gen', 'SUMMER', 50, { phase: '1ph' }), side('load', 'SUMMER', 100)] }], { lat: LAT, lng: LNG });
eq(en1[0].genKw, null, 'a single-phase section\'s 50 kW is the placeholder'); eq(en1[0].basis, 'load'); ok(en1[0].notes.indexOf('single-phase section: generation not studied') >= 0);

/* National Grid MA (Haverhill): layer 2 at the point, layer 0 joined for the substation */
var ng = norm('ngrid-ma', [[0, [F({ feeder_cdf: '05_14_31L2', primary_voltage: 13.2, primary_hc: 0.6, distance_to_substation: '3780.9' }, line(LAT, LNG, 12))]],
  [1, [F({ feeder_cdf: '05_14_31L2', Master_CDF: '05_14_31L2', substation_name: 'WATER STREET 31', feeder_voltage: 13.2, feeder_queued_dg: 0, hca_refresh_date: '10/02/2026' }, line(LAT, LNG, 12)),
       F({ feeder_cdf: '05_14_31L1', substation_name: 'WATER STREET 31', feeder_queued_dg: 0 }, line(LAT, LNG, 50))]]]);
eq(ng.length, 1, 'a feeder line with no segment near the point is context, not a circuit'); eq(ng[0].genKw, 600); eq(ng[0].basis, 'gen', 'National Grid publishes generation only');
eq(ng[0].substation, 'WATER STREET 31'); eq(ng[0].refreshed, '2026-10-02'); eq(ng[0].loadKw, null);
var ng10 = norm('ngrid-ma', [[0, [F({ feeder_cdf: '05_07_91W44', primary_hc: 10 }, line(LAT, LNG, 12))]]]);
eq(ng10[0].publishedKw, 10000); eq(ng10[0].band.maxKw, null, '10 MW is the published cap: "10 MW or more"');

/* Rhode Island Energy (Pawtucket; Warwick single phase) */
var ri = norm('ri-energy', [[0, [F({ Network_ID: '107W60', Substation: 'PAWTUCKET', Substation_Bank: 'Pawtucket No.1 #107 T73A', Voltage: 13.8, HC: 2.58, DG_In_Queue: 0.73, Map_Refresh_Date: 1756080000000, Substation_Bank_Anti_Islanding_: 4.67 }, line(LAT, LNG, 15))]],
  [1, [F({ Network_ID: '3F1', Substation: 'APPONAUG', Voltage: 12.47, DG_In_Queue: 0.140472, Map_Refresh_Date: 1756080000000 }, line(LAT, LNG, 5))]]]);
var p107 = ri.filter(function (c) { return c.id === '107W60'; })[0], f3 = ri.filter(function (c) { return c.id === '3F1'; })[0];
eq(p107.genKw, 2580); eq(p107.upstream.bankKw, 4670); eq(p107.refreshed, '2025-08-25'); eq(p107.substation, 'PAWTUCKET (Pawtucket No.1 #107 T73A)');
eq(f3.publishedKw, null, 'single and two phase: no section figure'); ok(f3.notes.indexOf('single or two phase: no section figure published') >= 0); eq(ri[0].id, '107W60');

/* the body the engine reads */
var bd = HS.body(HS.byKey('ace'), { label: 'Atlantic City Electric\'s published hosting capacity', addressResolved: true, grainWords: 'the nearest line section' }, gb[0], 'storage');
/* a two-sided battery figure carries both of its sides to the engine (2026-12-29); a one-sided reading none */
deq(Object.keys(bd).sort(), ['addressResolved', 'band', 'basis', 'genKw', 'grain', 'id', 'loadKw', 'mode', 'publishedKw', 'queueNetted', 'queuedKw', 'source', 'substation', 'utility']);
eq(bd.utility, 'Atlantic City Electric'); eq(bd.publishedKw, 50); eq(bd.loadKw, gb[0].loadKw); eq(bd.genKw, gb[0].genKw);
deq(Object.keys(HS.body(HS.byKey('ngrid-ma'), { addressResolved: true }, ng[0], 'storage')).sort(), ['addressResolved', 'band', 'basis', 'grain', 'id', 'mode', 'publishedKw', 'queueNetted', 'queuedKw', 'source', 'substation', 'utility'], 'a generation-only reading hands the engine no sides');

/* BOTH SIDES SAID (2026-12-29, the regression fixture): ComEd's F575 / F3563 at TDC457 / S0589 in Chicago Heights.
   Net load capacity 790 kW, net generation capacity 0 kW, queue 0, battery profile Yes. The door judged its both-ways
   figure and said "about 0 kW of room" and nothing else; a real site was called a no-go on it. The state stays
   "Needs a study" (never a no-go) and the sentence now says what the load side carries. The December 2026 field
   names (FDR, FDR_N, FDR_Q) are read as ComEd publishes them. */
var f575 = norm('comed', [[0, [F({ FDR: 'F575', FDR_N: 'F3563', SS: 'TDC457', SS_N: 'S0589', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, FDR_Q: 0, FDR_BP: 'Yes', Queue_RD: '11/24/2026' })]]])[0];
eq(f575.id, 'F575'); eq(f575.alias, 'F3563'); eq(f575.substation, 'S0589', 'the substation key is still ComEd\'s alias'); eq(f575.substationName, 'TDC457'); eq(f575.batteryProfile, 'Yes');
eq(f575.loadKw, 790); eq(f575.genKw, 0); eq(f575.storageKw, 0); eq(f575.publishedKw, 0); eq(f575.queuedKw, 0); eq(f575.refreshed, '2026-11-24');
deq(f575.sides.load, { kw: 790, band: null, queuedKw: null, queue: null }); eq(f575.sides.gen.kw, 0); eq(f575.sides.gen.queuedKw, 0); eq(f575.sides.gen.queue, 'subtract');
var b575 = HS.body(HS.byKey('comed'), { label: 'ComEd\'s published hosting capacity', addressResolved: true }, f575, 'storage'), SIDES575 = ' ComEd publishes 790 kW of load capacity and 0 kW of generation capacity on this circuit: a battery that does not export, or limits its export, could charge at up to 790 kW; export needs the utility\'s study.';
var j575 = GV.judge({ unit: { kw: 500 }, circuit: b575 });
eq(j575.verdict.label, 'Needs a study'); eq(j575.circuit.state, 'study'); eq(j575.circuit.netKw, 0); eq(j575.circuit.loadKw, 790); eq(j575.circuit.genKw, 0); eq(j575.circuit.nonExportKw, 790);
eq(j575.verdict.say, 'Circuit F575 has about 0 kW of room: 0 kW published, less 0 kW already queued. That is too little for the 500 kW unit; it needs a study or a service upgrade.' + SIDES575);
eq(GV.judge({ circuit: b575 }).verdict.say, 'Circuit F575 has about 0 kW of room: 0 kW published, less 0 kW already queued. That is too little to offer a unit without a study.' + SIDES575, 'no unit chosen: the same two sides');
ok(!/no-?go/i.test(JSON.stringify(j575)), 'never a no-go');
/* Z13783 / F5715 at TSS137: 2,160 kW of net load capacity beside 357 kW of net generation capacity */
var z137 = norm('comed', [[0, [F({ FDR: 'Z13783', FDR_N: 'F5715', SS: 'TSS137', SS_N: 'S0667', PV_HC_kW: 356.52, EV_HC_kW: 2160, BESS_HC: 356.52, FDR_Q: 0 })]]])[0];
var jz = GV.judge({ unit: { kw: 1000 }, circuit: HS.body(HS.byKey('comed'), { addressResolved: true }, z137, 'storage') });
eq(jz.verdict.label, 'Fits only smaller'); eq(jz.circuit.maxKw, 350); eq(jz.circuit.nonExportKw, 2160);
ok(/a unit up to about 350 kW would\. ComEd publishes 2,160 kW of load capacity and 357 kW of generation capacity on this circuit: a battery that does not export, or limits its export, could charge at up to 2,160 kW; export needs the utility's study\.$/.test(jz.verdict.say), jz.verdict.say);
/* a unit that fits says nothing more, and a circuit whose load side is the smaller one has nothing more to say */
var jf = GV.judge({ unit: { kw: 250 }, circuit: HS.body(HS.byKey('comed'), { addressResolved: true }, z137, 'storage') });
eq(jf.verdict.label, 'Fits'); ok(!/does not export/.test(jf.verdict.say) && jf.circuit.nonExportKw === undefined, 'a fit is not qualified');
var w109 = norm('comed', [[0, [F({ FDR: 'W109', SS_N: 'S1', PV_HC_kW: 232, EV_HC_kW: 0, BESS_HC: 0, FDR_Q: 0 })]]])[0];
ok(!/does not export/.test(GV.judge({ unit: { kw: 500 }, circuit: HS.body(HS.byKey('comed'), { addressResolved: true }, w109, 'storage') }).verdict.say), 'no load side to speak of: nothing is offered on it');
/* an ask for solar or for a load is judged on its own side and is told nothing about batteries */
ok(!/does not export/.test(GV.judge({ unit: { kw: 500 }, circuit: HS.body(HS.byKey('comed'), { addressResolved: true }, norm('comed', [[0, [F({ FDR: 'F575', SS_N: 'S0589', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, FDR_Q: 0 })]]], { mode: 'export' })[0], 'export') }).verdict.say));
var gj = GV.judge({ unit: { kw: 250 }, circuit: HS.body(HS.byKey('ngrid-ma'), { addressResolved: true }, ng[0], 'storage') });
ok(/Published for generation \(export\) only; the charging side is not published for this circuit/.test(gj.verdict.say), 'a generation-only figure never reads as storage');
eq(gj.circuit.queuedKw, null); ok(/no queue is published with this figure, so nothing was subtracted/.test(gj.verdict.say), 'a feeder queue beside a section figure is not taken from it');

/* ── territory ──────────────────────────────────────────────────────── */
eq(UT._t.mapNj({ OBJECTID: 17, NAME: ' ', LABEL: 'Municipal', TYPE: ' ' }).eiaId, '19856', 'the blank Vineland polygon is Vineland');
eq(UT._t.mapNj({ OBJECTID: 26, NAME: 'Municipal- Butler', LABEL: 'Municipal', TYPE: 'MUA' }).eiaId, '2650');
eq(UT._t.mapNj({ LABEL: 'JCP&L', NAME: 'Jersey Central Power & Light' }).eiaId, '9726');
eq(UT._t.mapCec({ Utility: 'Metropolitan Water District of So. Cal', Type: 'POU' }), null, 'a wholesale overlay is not a wires utility');
eq(UT._t.mapCec({ Utility: 'Marin Clean Energy', Type: 'CCA' }), null); eq(UT._t.mapCec({ Utility: 'Southern California Edison', Type: 'IOU', HIFLD_ID: '17609' }).eiaId, '17609');
eq(UT._t.mapCec({ Utility: 'Los Angeles Department of Water & Power', Acronym: 'LADWP', Type: 'POU' }).eiaId, '11208');
eq(UT._t.mapGa({ Utility_Name: 'North Georgia EMC', Utility_Type: 'EMC', CLASSIFICA: 'Wildlife Management Area' }), null, 'an overlay is not a service area');
eq(UT._t.mapGa({ Utility_Name: 'Jackson EMC', Utility_Type: 'EMC', CLASSIFICA: 'EMC' }).eiaId, '9601'); eq(UT._t.mapGa({ Utility_Name: null, Utility_Type: 'Unassigned', CLASSIFICA: 'Unassigned Area B' }).unassigned, true);
deq(UT._t.mapMa({ ELEC: 'Westfield Gas and Electric Light Department, Eversource Energy (NSTAR Electric)' }).map(function (c) { return c.eiaId; }), [null, '54913'], 'a split town names both');
eq(UT._t.mapFl2019({ ID: '7801', NAME: 'GULF POWER CO' }).eiaId, '6452'); eq(UT._t.mapLee({ type: 'LCEC' }).eiaId, '10857');
ok(UT._t.pointUrl(UT.NATIONAL[0], 41.88, -87.63).indexOf('Electricity_Rates_H3_Res5/FeatureServer/7/query?') > 0);
/* the City of Mesa's own electric service area (2026-10-20): asked inside
   Mesa's box only, as an envelope 40 m across with its polygon back */
var MSA = UT.SERVICE_AREAS.filter(function (l) { return l.key === 'mesa-electric-service-area'; })[0];
ok(MSA && MSA.utility.eiaId === '12351' && MSA.nearM === 40 && MSA.states[0] === 'AZ', 'the city\'s own map names the City of Mesa');
var mau = UT._t.areaUrl(MSA, 33.4152, -111.8329);
ok(mau.indexOf('https://gis.mesaaz.gov/mesaaz/rest/services/Geocortex/GCX_ExploreMesa/MapServer/13/query?') === 0 && /returnGeometry=true/.test(mau) && /outSR=4326/.test(mau) && /geometryType=esriGeometryEnvelope/.test(mau), mau);
eq(UT._t.cautionOf('16572', {}), 'Salt River Project\'s boundary encloses Arizona Public Service and City of Mesa islands that the public territory maps cannot separate; confirm the utility with the customer\'s bill.');
eq(UT._t.cautionOf('16572', { '12351': true }), 'Salt River Project\'s boundary encloses Arizona Public Service islands that the public territory maps cannot separate; confirm the utility with the customer\'s bill.', 'an island the city\'s own map settles leaves the caution');
eq(UT._t.cautionOf('803', {}), null);

/* ── the door, end to end on a fake network and a fake Firestore ────── */
function Esri(rows) { return { features: rows.map(function (r) { return { attributes: { NAME: r[1], Utility_ID: r[0], TYPE: r[2], STATE: r[3] || '', HOLDING_CO: r[1], Total_Customer_Count_2024: r[4] || null, Shape__Area: r[5] || null } }; }) }; }
function Places(names) { return { features: names.map(function (n) { return { attributes: { NAME: n + ' city', BASENAME: n } }; }) }; }
function fakeDb() {
  var docs = {}, writes = [];
  return { docs: docs, writes: writes, fn: function () { return { collection: function (c) { return { doc: function (id) { return {
    get: function () { var d = docs[c + '/' + id]; return Promise.resolve({ exists: !!d, data: function () { return d; } }); },
    set: function (d) { writes.push(c + '/' + id); docs[c + '/' + id] = JSON.parse(JSON.stringify(d)); return Promise.resolve(); } }; } }; } }; } };
}
function net(routes) {
  var calls = [];
  function fetchJson(url, opts) {
    calls.push({ url: url, headers: opts && opts.headers });
    for (var i = 0; i < routes.length; i++) if (routes[i][0].test(url)) {
      var r = routes[i][1]; r = typeof r === 'function' ? r(url) : r;
      if (r instanceof Error) return Promise.reject(r);
      return Promise.resolve(JSON.parse(JSON.stringify(r)));
    }
    return Promise.resolve({ features: [] });
  }
  return { calls: calls, fetchJson: fetchJson };
}
var clock = 1790000000000;
function deps(n, db) { return { fetchJson: n.fetchJson, db: db ? db.fn : function () { return null; }, now: function () { return clock; }, log: function () {} }; }
var UNIT = { kw: 250, kwh: 500, name: 'test 250 kW' };
function err(kind) { var e = new Error(kind); if (kind === 'timeout') e.name = 'AbortError'; if (kind === 'blocked') e.blocked = true; return e; }
var COMED = { features: [F({ Feeder: 'R6519', Feeder_N: 'F2724', SS_N: 'S0682', BESS_HC: 0, PV_HC_kW: 0, EV_HC_kW: 4690, Feeder_Q: 0, Queue_RD: '08/31/2026' }),
  F({ Feeder: 'R6514', Feeder_N: 'F2720', SS_N: 'S0682', BESS_HC: 420, PV_HC_kW: 420, EV_HC_kW: 4910, Feeder_Q: 0, Queue_RD: '08/31/2026' })] };
var comedEsc = CS.SERVICE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

var tests = [];
/* Rockford: a Wisconsin co-op beside ComEd; ComEd's map answers, so the wire is ComEd's */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['16196', 'ROCK ENERGY COOPERATIVE', 'COOPERATIVE', 'WI', 18168, 2.4e10], ['4110', 'COMMONWEALTH EDISON CO', 'INVESTOR OWNED', 'IL', 4130749, 6.1e10]])],
    [/tigerweb/, Places(['Rockford'])], [new RegExp('^' + comedEsc + '/75/query\\?'), COMED]]);
  return H.run({ lat: 42.2711, lng: -89.094, unit: UNIT, substation: { name: 'TSS165', kv: 138, km: 2 } }, deps(n)).then(function (r) {
    eq(r.version, 'hosting-v1'); eq(r.coverage, 'read'); eq(r.utility.key, 'comed'); eq(r.utility.display, 'ComEd'); eq(r.utility.eiaId, '4110');
    /* review hosting:1 changed this one: it was eq(…confident, true, 'one map
       answered at the point'). Rock Energy Cooperative is a strong candidate
       with no map to ask, so ComEd's answer cannot rule it out */
    eq(r.territory.confident, false, 'a rival with no map keeps the answer unconfident'); eq(r.territory.evidence, 'hosting-layer');
    ok(/The territory maps also name Rock Energy Cooperative here; confirm the utility with a bill/.test(r.note), r.note);
    deq(r.territory.candidates.map(function (c) { return c.registryKey; }), ['rock-energy', 'comed']);
    deq(r.territory.candidates.map(function (c) { return c.hosting.says; }), ['publishes no hosting capacity', 'publishes hosting capacity'], 'every candidate says what its utility publishes');
    eq(r.territory.candidates[1].hosting.link.url, CS.REFERER, 'with its own page');
    eq(r.best, 0); eq(r.circuits[0].id, 'R6514'); eq(r.body.publishedKw, 420); eq(r.body.basis, 'storage'); eq(r.body.addressResolved, true);
    /* A BATTERY IS JUDGED ON THE LOAD SIDE (2026-12-29: "Yes, use net load"): ComEd's net load capacity, 4,910 kW,
       is the room; the both-ways figure (420 kW, the smaller side) stays on the circuit and rides beside the verdict */
    eq(r.verdict.verdict.key, 'fits'); eq(r.verdict.circuit.netKw, 4910, 'judged on ComEd\'s net load capacity'); eq(r.verdict.substation.name, 'TSS165');
    eq(r.body.sized, 'load'); deq(r.body.load, { kw: 4910, band: null, queuedKw: null, queue: null }); eq(r.body.gen.kw, 420); eq(r.verdict.circuit.sized, 'load');
    eq(r.verdict.circuit.both.netKw, 420, 'the both-ways net, kept'); eq(r.verdict.circuit.exportKw, 420); eq(r.verdict.circuit['export'], 'full'); eq(r.verdict.verdict.caution, undefined, 'the 250 kW unit could export in full');
    eq(r.circuits[0].publishedKw, 420, 'the circuit is as the registry answered it');
    deq(r.battery, { sizedOn: 'load', kw: 4910, publishedKw: 4910, queuedKw: null, queue: null, exportKw: 420, genKw: 420, genQueuedKw: 0, genQueue: 'subtract', capKw: null }, 'and the door says how a battery is sized here');
    ok(/^ComEd publishes hosting capacity; a battery is judged on its load side, and this is that figure for /.test(r.note), r.note);
    eq(r.source.key, 'comed'); eq(r.source.layer, /services\/([^/]+)\/FeatureServer/.exec(CS.SERVICE)[1] + ' layer 75'); eq(r.source.refreshed, '2026-08-31');
    eq(r.verify.viewerUrl, CS.REFERER);
    var cc = n.calls.filter(function (c) { return c.url.indexOf(CS.SERVICE) === 0; });
    eq(cc.length, 1, 'ComEd asked once, at its own 46 m rule'); deq(cc[0].headers, CS.headers(), 'with ComEd\'s Referer, set server-side');
    ok(r.tried.some(function (t) { return t.source === 'comed' && /^features/.test(t.outcome); }));
    ok(JSON.stringify(r).indexOf('usrsvcs') < 0 && JSON.stringify(r).indexOf('https://utility.arcgis') < 0, 'no upstream URL in the answer');
    eq(r.circuits[0].ledgerId, 'R6514', 'ComEd keeps its bare circuit ids for the ledger');
  });
});
/* TWO CIRCUITS AT ONE ADDRESS (2026-12-29: "Yes, use net load"). The registry lists the one with the larger both-ways
   figure first, as it always did. A battery sized on the load side is judged on the one with the most room on THAT
   side, as the Site Finder's own ComEd pass picks it; an export question is answered as before. */
tests.push(function () {
  var TWO = { features: [F({ Feeder: 'R7001', Feeder_N: 'F7001', SS_N: 'S0700', BESS_HC: 420, PV_HC_kW: 420, EV_HC_kW: 1000, Feeder_Q: 0, Queue_RD: '08/31/2026' }),
    F({ Feeder: 'R7002', Feeder_N: 'F7002', SS_N: 'S0700', BESS_HC: 0, PV_HC_kW: 0, EV_HC_kW: 4690, Feeder_Q: 0, Queue_RD: '08/31/2026' })] };
  function two() { return net([[/Electricity_Rates_H3_Res5/, Esri([['4110', 'COMMONWEALTH EDISON CO', 'INVESTOR OWNED', 'IL', 4130749, 6.1e10]])], [/tigerweb/, Places(['Rockford'])], [new RegExp('^' + comedEsc + '/75/query\\?'), TWO]]); }
  return H.run({ lat: 42.2711, lng: -89.094, unit: UNIT }, deps(two())).then(function (r) {
    deq(r.circuits.map(function (c) { return c.id; }), ['R7001', 'R7002'], 'the circuits are listed as the registry always listed them');
    eq(r.best, 1, 'the battery is judged on the circuit with the most load capacity'); eq(r.body.id, 'R7002'); eq(r.verdict.circuit.id, 'R7002');
    eq(r.verdict.circuit.netKw, 4690); eq(r.verdict.verdict.key, 'fits'); eq(r.verdict.verdict.caution, true, 'no generation capacity on it: a condition');
    eq(r.battery.kw, 4690); eq(r.battery.exportKw, 0);
    return H.run({ lat: 42.2711, lng: -89.094, unit: UNIT, mode: 'export' }, deps(two()));
  }).then(function (r) {
    eq(r.best, 0, 'an export question keeps the registry\'s own choice'); eq(r.body.id, 'R7001'); eq(r.body.sized, undefined); eq(r.verdict.circuit.sized, undefined); eq(r.verdict.circuit.netKw, 420);
    ok(/^ComEd publishes hosting capacity; this is its figure for /.test(r.note), r.note);
    eq(r.battery.sizedOn, 'load', 'how a battery is sized at the circuit answered is still said'); eq(r.battery.kw, 1000);
  });
});
/* Decatur: Shelby co-op beside Ameren; Ameren's grids answer */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['56697', 'AMEREN ILLINOIS COMPANY', 'INVESTOR OWNED', 'MO', 1224108, 1.96e11], ['17040', 'SHELBY ELECTRIC COOP, INC', 'COOPERATIVE', 'IL', 10054, 8.3e9]])],
    [/tigerweb/, Places(['Decatur'])],
    [/IL_HC_Grids\/FeatureServer\/0\/query/, { features: [F({ FEEDERID: 'L36215', OPERATINGVOLTAGE: '4KV', GENLIMITER: 'RevFlow', MAXGENMW_TXT: '0.73' }, ring(39.8403, -88.9548, 19))] }],
    [/AIC_LC_Grids\/FeatureServer\/0\/query/, { features: [F({ FEEDERID: 'L36215', LOADLIMITER: 'Loading', MAXLOADMW_TXT: '0.99' }, ring(39.8403, -88.9548, 19))] }]]);
  return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'ameren-il'); eq(r.circuits[0].storageKw, 730); eq(r.body.addressResolved, false, 'a grid cell is never address-resolved');
    ok(/surrounding block/.test(r.verdict.verdict.say)); eq(r.circuits[0].ledgerId, 'ameren-il:L36215', 'a national circuit id is namespaced for the ledger');
    eq(r.territory.candidates[0].registryKey, 'il-coops'); ok(/Ameren Illinois publishes hosting capacity/.test(r.note));
  });
});
/* Phoenix: twelve overlapping polygons; APS is the one, and publishes nothing */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19604', 'USBIA-SAN CARLOS PROJECT', 'FEDERAL', 'AZ', 13341, 1.2e11], ['65261', 'GILA RIVER INDIAN UTILITY AUTHORITY (GRICUA)', 'COOPERATIVE', 'AZ', 3433, 5.4e10],
    ['40355', 'MARICOPA COUNTY M W C DIST #1', 'NOT AVAILABLE', 'AZ', null, 3.4e10], ['2469', 'BUCKEYE WATER C&D DISTRICT', 'NOT AVAILABLE', 'AZ', null, 3.4e10], ['5729', 'ELECTRICAL DIST NO8 MARICOPA', 'POLITICAL SUBDIVISION', 'AZ', 695, 3.4e10],
    ['12351', 'CITY OF MESA - (AZ)', 'MUNICIPAL', 'AZ', 18101, 4.3e9], ['27000', 'WAPA-- WESTERN AREA POWER ADMINISTRATION', 'FEDERAL', 'CO', 223, 2.7e12], ['19016', 'TONOPAH IRRIGATION DISTRICT', 'NOT AVAILABLE', 'AZ', null, 3.4e10],
    ['8139', 'HARQUAHALA VALLEY PWR DISTRICT', 'NOT AVAILABLE', 'AZ', null, 3.4e10], ['14543', "TOHONO O'ODHAM UTILITY AUTHORITY", 'NOT AVAILABLE', 'AZ', null, 8.7e10],
    ['13961', 'OCOTILLO WATER CONSERV. DIST.', 'NOT AVAILABLE', 'AZ', null, 3.4e10], ['803', 'ARIZONA PUBLIC SERVICE CO', 'INVESTOR OWNED', 'AZ', 1400037, 1.3e11]])], [/tigerweb/, Places(['Phoenix'])]]);
  return H.run({ lat: 33.4484, lng: -112.074, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'no-public-map'); eq(r.utility.key, 'aps'); eq(r.territory.confident, true, 'APS is the one non-weak candidate'); eq(r.territory.candidates[0].registryKey, 'aps');
    ok(!r.territory.candidates.some(function (c) { return c.eiaId === '27000'; }), 'WAPA is never a point\'s retail utility');
    ok(r.territory.candidates.filter(function (c) { return c.weak; }).length === r.territory.candidates.length - 1);
    eq(r.circuits.length, 0); eq(r.best, null); eq(r.body, null); eq(r.verdict.verdict.key, 'study'); ok(/R14-2-2616/.test(r.note)); eq(r.verify.viewerUrl, 'https://www.aps.com/dg');
    ok(!n.calls.some(function (c) { return /aps\.com/.test(c.url); }), 'nothing is asked of a utility that publishes nothing');
    ok(!n.calls.some(function (c) { return /GCX_ExploreMesa/.test(c.url); }), 'outside Mesa\'s box the city\'s map is never asked');
    var aps = r.territory.candidates[0].hosting;
    ok(/R14-2-2616/.test(aps.route) && /Service Areas Viewer/.test(aps.check.label) && aps.link.url === 'https://www.aps.com/dg', 'APS: its route, its own lookup and its page');
  });
});
/* Downtown Mesa (Tommy's 29 W Main St; 2026-10-17, then 2026-10-20): the
   City of Mesa's own electric service area map puts the point 1.5 km inside
   the city's area, so the city serves it, with confidence; SRP's boundary
   (which encloses the island) is weak there, and its caution does not apply */
var MESA_ROWS = [['16572', 'SALT RIVER PROJECT', 'POLITICAL SUBDIVISION', 'AZ', 1166094, 9.1e9], ['12351', 'CITY OF MESA - (AZ)', 'MUNICIPAL', 'AZ', 18101, 4.3e9],
  ['5729', 'ELECTRICAL DIST NO8 MARICOPA', 'POLITICAL SUBDIVISION', 'AZ', 695, 3.4e10], ['19016', 'TONOPAH IRRIGATION DISTRICT', 'NOT AVAILABLE', 'AZ', null, 3.4e10]];
var MESA_ESA = /GCX_ExploreMesa\/MapServer\/13\/query/, MESA_PT = { lat: 33.4152, lng: -111.8329 };
function mesaArea(dLatM, halfM) { return { features: [F({ FACILITYID: 'ELSA2' }, ring(MESA_PT.lat + dLatM / 111320, MESA_PT.lng, halfM))] }; }
function who(r, id) { return r.territory.candidates.filter(function (c) { return c.eiaId === id; })[0]; }
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri(MESA_ROWS)], [/tigerweb/, Places(['Mesa'])], [MESA_ESA, mesaArea(0, 1500)]]);
  return H.run({ lat: MESA_PT.lat, lng: MESA_PT.lng, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.territory.confident, true, 'the city\'s own map settles downtown Mesa'); eq(r.coverage, 'no-public-map');
    eq(r.utility.key, 'mesa'); eq(r.utility.display, 'City of Mesa'); eq(r.utility.eiaId, '12351');
    var mesa = who(r, '12351'), srp = who(r, '16572');
    eq(mesa.weak, false); eq(mesa.fromState, true); ok(/inside its own electric service area \(the city's map\)/.test(mesa.why), mesa.why);
    eq(srp.weak, true); ok(/the point is inside the City of Mesa's own electric service area/.test(srp.why), srp.why);
    eq(r.territory.candidates[0].eiaId, '12351', 'the city leads the list');
    eq(r.territory.caution, null); ok(!/islands/.test(r.note), 'SRP\'s caution does not apply where the city\'s own map answered');
    ok(/publishes no hosting capacity/.test(r.note) && /Electric_Service_Area\.pdf/.test(mesa.hosting.check.url), r.note);
    eq(mesa.hosting.says, 'publishes no hosting capacity'); eq(srp.hosting.check.url, 'https://www.srpnet.com/about/service-area-territory');
    eq(r.verdict.verdict.key, 'study'); ok(!/ComEd/.test(JSON.stringify(r)), 'no ComEd wording outside ComEd');
    ok(r.tried.some(function (t) { return t.source === 'mesa-electric-service-area' && /^inside \(1500 m from the edge\)$/.test(t.outcome); }), r.tried);
    var asked = n.calls.filter(function (c) { return MESA_ESA.test(c.url); });
    ok(asked.length === 1 && /returnGeometry=true/.test(asked[0].url) && /geometryType=esriGeometryEnvelope/.test(asked[0].url), 'the city\'s map is asked once, an envelope with its polygon');
    ok(/City of Mesa's electric service area/.test(r.territory.source), r.territory.source);
  });
});
/* 20 m inside the city's line: a geocoded address can land a lot over, so
   the city leads but nothing is confident, and both islands stay in SRP's caution */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri(MESA_ROWS)], [/tigerweb/, Places(['Mesa'])], [MESA_ESA, mesaArea(1520, 1500)]]);
  return H.run({ lat: MESA_PT.lat, lng: MESA_PT.lng, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.territory.confident, false, 'on the edge of the city\'s area nothing is confident'); eq(r.utility.key, 'mesa', 'the city\'s own map still leads');
    ok(/within 40 m of the edge/.test(who(r, '12351').why)); eq(who(r, '16572').weak, false);
    ok(/encloses Arizona Public Service and City of Mesa islands/.test(r.note), r.note);
  });
});
/* Mesa Riverview (in the city, outside its electric area): the city's own
   map says no, so SRP leads and the caution names APS's islands alone */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri(MESA_ROWS)], [/tigerweb/, Places(['Mesa'])], [MESA_ESA, { features: [] }]]);
  return H.run({ lat: 33.437, lng: -111.865, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'srp'); eq(r.territory.confident, false, 'SRP\'s APS islands keep it unconfident');
    var mesa = who(r, '12351');
    eq(mesa.weak, true); ok(/outside the City of Mesa's own electric service area/.test(mesa.why), mesa.why);
    ok(/encloses Arizona Public Service islands/.test(r.note) && !/City of Mesa islands/.test(r.note), r.note);
    eq(r.verify.viewerUrl.indexOf('https://www.srpnet.com/'), 0);
  });
});
/* the city's map down: said in the note, and the answer is never kept */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/Electricity_Rates_H3_Res5/, Esri(MESA_ROWS)], [/tigerweb/, Places(['Mesa'])], [MESA_ESA, err('timeout')]]);
  return H.run({ lat: MESA_PT.lat, lng: MESA_PT.lng, unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.territory.confident, false); eq(r.territory.partial, true);
    ok(/The City of Mesa's own service-area map did not answer/.test(r.note), r.note);
    eq(who(r, '12351').weak, false, 'without its map the city stays a candidate inside the city'); ok(/serves part of the city/.test(who(r, '12351').why));
    ok(/encloses Arizona Public Service and City of Mesa islands/.test(r.note));
    ok(!db.writes.some(function (w) { return /_territory__/.test(w); }), 'a territory answer missing the city\'s map is never kept');
  });
});
/* East Mesa, outside the city's place: City of Mesa is a stand-in there, SRP leads, still never confident */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri(MESA_ROWS)], [/tigerweb/, Places(['Gilbert'])]]);
  return H.run({ lat: 33.3528, lng: -111.789, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'srp'); eq(r.territory.confident, false, 'SRP\'s islands keep it unconfident');
    eq(who(r, '12351').weak, true, 'outside Mesa the city polygon is a stand-in');
    ok(/islands/.test(r.note)); eq(r.verify.viewerUrl.indexOf('https://www.srpnet.com/'), 0);
    ok(n.calls.some(function (c) { return MESA_ESA.test(c.url); }), 'inside Mesa\'s box the city\'s map is asked');
  });
});
/* Panama City: the national layer says Duke alone; the 2019 Florida IOU layer says Gulf Power, now FPL */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['6455', 'DUKE ENERGY FLORIDA, LLC', 'INVESTOR OWNED', 'FL', 2009464, 9.9e10]])], [/tigerweb/, Places(['Panama City'])],
    [/Retail_Service_Territories_FL_InvestorOwned\/FeatureServer\/5/, { features: [{ attributes: { ID: '6455', NAME: 'DUKE ENERGY FLORIDA, LLC' } }, { attributes: { ID: '7801', NAME: 'GULF POWER CO' } }] }]]);
  return H.run({ lat: 30.1588, lng: -85.6602, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'fpl', 'FPL (former Gulf Power), not a lone Duke hit'); eq(r.coverage, 'no-public-map'); eq(r.territory.confident, false);
    ok(/Duke Energy Florida/.test(r.note) && /confirm the utility with a bill/.test(r.note)); ok(/15% of the line section/.test(r.note));
  });
});
/* Norwalk: four utilities on the map; UI's map is empty, Eversource's navigator has no parcel, its legacy map answers */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19497', 'UNITED ILLUMINATING CO', 'INVESTOR OWNED', 'CT', 345877, 5.8e9], ['13825', 'NORWALK THIRD TAXING DISTRICT', 'NOT AVAILABLE', 'CT', null, 1.66e8],
    ['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10], ['17569', 'CITY OF SOUTH NORWALK - (CT)', 'NOT AVAILABLE', 'CT', null, 1.66e8]])], [/tigerweb/, Places(['Norwalk'])],
    [/eversource-ct\.envelio\.com/, { __noContent: true }],
    [/DG_Hosting_CT_Final\/MapServer\/0\/query/, { features: [F({ CIRCUITID: '9S16', BULK_SUB_NAME: 'NORWALK_9S', SECTION_OPERATING_VOLTAGE: 13.8, HOSTING_CAPACITY_MW: 1.6, BULK_SUB_HC_MW: 89.2, IN_QUEUE_DG_KW: 52, DATE_UPDATED: '11/21/2025, 11:39 AM' }, line(41.1177, -73.4082, 25))] }],
    [/EV_HC_Capacity_CT\/MapServer\/0\/query/, { features: [F({ CIRCUIT_NAME: '9S16', SBSTA_NM: 'NORWALK', VOLTAGE: '13.8', FEEDER_CAPACITY_TO_MAP_MW: 0.9 }, line(41.1177, -73.4082, 25))] }]]);
  return H.run({ lat: 41.1177, lng: -73.4082, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'eversource-ct', 'the map that answers decides, not the smallest polygon');
    eq(r.circuits[0].id, '9S16'); eq(r.circuits[0].storageKw, 900); ok(/legacy circuit map/.test(r.source.label)); ok(/older copy/.test(r.note), 'a stale source says so');
    eq(n.calls.filter(function (c) { return /envelio/.test(c.url); }).length, 5, 'the point, then four nearby points, before the legacy map');
    ok(r.tried.some(function (t) { return t.source === 'ui' && t.outcome === 'empty'; }) && r.tried.some(function (t) { return t.source === 'eversource-ct:fallback'; }));
    ok(!n.calls.some(function (c) { return /resultRecordCount/.test(c.url); }));
  });
});
/* Milford: UI's map answers; Eversource's navigator has no parcel, and its slow legacy map is never waited on */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19497', 'UNITED ILLUMINATING CO', 'INVESTOR OWNED', 'CT', 345877, 5.8e9], ['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])],
    [/tigerweb/, Places(['Milford'])], [/eversource-ct\.envelio\.com/, { __noContent: true }],
    [/UI_BESS_HC_CHARGING\/FeatureServer\/0\/query/, { features: [F(ui({ Calc_Location_HC: 898.73 }), line(41.2307, -73.064, 14))] }],
    [/UI_BESS_HC_DISCHARGING\/FeatureServer\/1\/query/, { features: [F(ui({ Calc_Location_HC: 5492.1 }), line(41.2307, -73.064, 14))] }]]);
  return H.run({ lat: 41.2307, lng: -73.064, unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.utility.key, 'ui'); eq(r.circuits[0].storageKw, 899);
    ok(!n.calls.some(function (c) { return /dghostingexternalmapprod/.test(c.url); }), 'the legacy map is not asked when a neighbour\'s map answered');
    ok(!db.writes.some(function (w) { return /eversource-ct__/.test(w); }), 'an answer whose fallback was skipped is not cached');
    ok(db.writes.some(function (w) { return /\/ui__/.test(w); }));
  });
});
/* Atlanta: Georgia Power's map is behind a licence; OMEGA never reads it */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['7140', 'GEORGIA POWER CO', 'INVESTOR OWNED', 'GA', 2804103, 2.2e11]])], [/tigerweb/, Places(['Atlanta'])],
    [/GA_EMCTerritories_SELC_Clip/, { features: [{ attributes: { Utility_Name: 'Georgia Power', Utility_Type: 'IOU', CLASSIFICA: 'GP' } }] }]]);
  return H.run({ lat: 33.749, lng: -84.388, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'account-required'); eq(r.utility.key, 'georgia-power'); ok(/hosting-capacity-tool/.test(r.verify.viewerUrl)); ok(/OMEGA does not read it/.test(r.note));
    ok(!n.calls.some(function (c) { return /gpchstcaptl|southernco/.test(c.url); }));
  });
});
/* the cache: a hit for 7 days (nothing asked again), an empty answer for 24 hours, an error never */
tests.push(function () {
  var db = fakeDb();
  function decatur(failGen) {
    return net([[/Electricity_Rates_H3_Res5/, Esri([['56697', 'AMEREN ILLINOIS COMPANY', 'INVESTOR OWNED', 'IL', 1224108, 1.96e11]])], [/tigerweb/, Places(['Decatur'])],
      [/IL_HC_Grids/, failGen ? err('timeout') : { features: [F({ FEEDERID: 'L36215', MAXGENMW_TXT: '0.73' }, ring(39.8403, -88.9548, 19))] }],
      [/AIC_LC_Grids/, failGen ? err('timeout') : { features: [F({ FEEDERID: 'L36215', MAXLOADMW_TXT: '0.99' }, ring(39.8403, -88.9548, 19))] }]]);
  }
  var bad = decatur(true);
  return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(bad, db)).then(function (r) {
    eq(r.coverage, 'unreachable', 'a timeout is unreachable, never "nothing published"'); ok(/did not answer \(it timed out\)/.test(r.note));
    ok(!db.writes.some(function (w) { return /ameren-il__/.test(w); }), 'an error is never cached');
    var good = decatur(false);
    return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(good, db)).then(function (r2) {
      eq(r2.coverage, 'read'); var id = H.CACHE + '/' + H.cacheId('ameren-il', 39.8403, -88.9548);
      ok(db.docs[id] && db.docs[id].expiresAt === clock + H.HIT_TTL_MS, 'a hit is kept 7 days');
      ok(db.docs[H.CACHE + '/' + H.cacheId('_territory', 39.8403, -88.9548)], 'the territory answer is cached too');
      var again = decatur(false);
      return H.run({ lat: 39.84031, lng: -88.95479, unit: UNIT }, deps(again, db)).then(function (r3) {
        eq(again.calls.length, 0, 'the same ~11 m cell twice asks nothing upstream'); eq(r3.circuits[0].storageKw, 730);
        ok(r3.tried.some(function (t) { return t.source === 'ameren-il' && t.outcome === 'cache (features)'; }));
        clock += H.HIT_TTL_MS + 1;
        var later = decatur(false);
        return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(later, db)).then(function () { ok(later.calls.length > 0, 'a week later it asks again'); });
      });
    });
  }).then(function () {
    var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19497', 'UNITED ILLUMINATING CO', 'INVESTOR OWNED', 'CT', 345877, 5.8e9]])], [/tigerweb/, Places(['New Haven'])]]);
    return H.run({ lat: 41.3083, lng: -72.9279, unit: UNIT }, deps(n, db)).then(function (r) {
      eq(r.coverage, 'none-here', 'downtown New Haven is unmapped'); ok(/not a zero/.test(r.note)); eq(r.utility.key, 'ui');
      var d = db.docs[H.CACHE + '/' + H.cacheId('ui', 41.3083, -72.9279)];
      ok(d && d.result.outcome === 'empty' && d.expiresAt === clock + H.EMPTY_TTL_MS, 'an empty answer is kept 24 hours');
      eq(n.calls.filter(function (c) { return /UI_BESS_HC_CHARGING/.test(c.url); }).length, 6, 'both layers at three widths before saying none here');
    });
  });
});
/* a cache document from another release of the registry is a miss */
tests.push(function () {
  var db = fakeDb();
  db.docs[H.CACHE + '/' + H.cacheId('_territory', 39.8403, -88.9548)] = { v: 'hosting-sources-1999', expiresAt: clock + 1e9, territory: { candidates: [] } };
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['56697', 'AMEREN ILLINOIS COMPANY', 'INVESTOR OWNED', 'IL', 1224108, 1.96e11]])], [/tigerweb/, Places(['Decatur'])]]);
  return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.utility.key, 'ameren-il', 'an old release\'s territory is not served'); ok(n.calls.some(function (c) { return /Electricity_Rates_H3_Res5/.test(c.url); }));
    eq(db.docs[H.CACHE + '/' + H.cacheId('_territory', 39.8403, -88.9548)].v, HS.VERSION, 'rewritten under this release');
  });
});
/* THE TWO SIDES, WHOLE, BESIDE THE ANSWER (2026-12-29). A circuit carries each side as published (its own range,
   its own queue and that queue's rule; the generation side before any restriction), additively: the figure, the
   range, the queue and the verdict are what they were. A probe cached before circuits carried them is a miss. */
tests.push(function () {
  var db = fakeDb();
  function decatur() {
    return net([[/Electricity_Rates_H3_Res5/, Esri([['56697', 'AMEREN ILLINOIS COMPANY', 'INVESTOR OWNED', 'IL', 1224108, 1.96e11]])], [/tigerweb/, Places(['Decatur'])],
      [/IL_HC_Grids/, { features: [F({ FEEDERID: 'L36215', MAXGENMW_TXT: '0.73' }, ring(39.8403, -88.9548, 19))] }],
      [/AIC_LC_Grids/, { features: [F({ FEEDERID: 'L36215', MAXLOADMW_TXT: '0.99' }, ring(39.8403, -88.9548, 19))] }]]);
  }
  var first = decatur();
  return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(first, db)).then(function (r) {
    var c = r.circuits[r.best];
    eq(c.storageKw, 730, 'the battery question is still answered by the smaller side'); eq(c.publishedKw, 730); eq(c.basis, 'storage');
    ok(c.sides && c.sides.load && c.sides.gen, 'each side rides beside it');
    eq(c.sides.load.kw, 990, 'the load side as published'); eq(c.sides.load.band, null); eq(c.sides.load.queuedKw, null, 'no queue of its own is never a zero'); eq(c.sides.load.queue, null);
    eq(c.sides.gen.kw, 730); eq(c.sides.gen.capKw, null); eq(c.sides.own, false, 'the smaller side, worked out here');
    /* a probe kept before the sides: handed back, a load-sized row would have a figure with no side to stand on */
    var id = H.CACHE + '/' + H.cacheId('ameren-il', 39.8403, -88.9548), kept = JSON.parse(JSON.stringify(db.docs[id]));
    kept.result.circuits.forEach(function (x) { delete x.sides; });
    db.docs[id] = kept;
    var again = decatur();
    return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(again, db)).then(function (r2) {
      ok(again.calls.some(function (x) { return /AIC_LC_Grids/.test(x.url); }), 'a cached probe without its sides is read again');
      ok(!again.calls.some(function (x) { return /Electricity_Rates_H3_Res5/.test(x.url); }), 'the territory\'s cache stands');
      ok(r2.circuits[r2.best].sides && db.docs[id].result.circuits[0].sides, 'and kept with them');
      var third = decatur();
      return H.run({ lat: 39.8403, lng: -88.9548, unit: UNIT }, deps(third, db)).then(function () { eq(third.calls.length, 0, 'then it is a hit like any other'); });
    });
  });
});
/* the sides, side by side with what the answer does to them: a subtracted generation queue and a binding DER
   restriction lower the ANSWER (ACE), and the sides still say what was published; a load range that is not the
   smaller side rides whole (BGE's, Duke's and JCP&L's ranges); a utility's own battery figure is `own` */
tests.push(function () {
  function one(parts, entry, mode) {
    return HS.normalize(entry, entry, [{ layer: { read: function (a) { return a.p; } }, features: parts.map(function (p) { return { attributes: { p: p }, geometry: null }; }) }], { lat: 0, lng: 0, mode: mode || 'storage' })[0];
  }
  function P(o) { var p = { id: 'F1', name: '', sub: '', flags: [], upstream: {}, distanceM: 0 }, k; for (k in o) p[k] = o[k]; return p; }
  var sub = { key: 't-sub', display: 'T', queue: 'subtract', publishes: { gen: true, load: true } }, ctx = { key: 't-ctx', display: 'T', queue: 'context', publishes: { gen: true, load: true } };
  var c = one([P({ gen: 3353, load: 5860, genQueue: 2448, capKw: 50, capNote: 'restricted to 50 kW of new DER (category C)' })], sub);
  eq(c.publishedKw, 50, 'the answer is the restriction'); eq(c.genKw, 50);
  eq(c.sides.gen.kw, 3353, 'the generation side as published'); eq(c.sides.gen.queuedKw, 2448); eq(c.sides.gen.queue, 'subtract'); eq(c.sides.gen.capKw, 50); ok(/category C/.test(c.sides.gen.capNote));
  eq(c.sides.load.kw, 5860, 'the load side is not restricted and has no queue'); eq(c.sides.load.queuedKw, null);
  c = one([P({ gen: 500, loadBand: { minKw: 900, maxKw: 2700, text: '900 kW to 2,700 kW across this grid cell' }, genQueue: 40, loadQueue: 300 })], ctx);
  eq(c.publishedKw, 500, 'generation is the smaller side'); eq(c.band, null, 'and the answer carries no range');
  eq(c.sides.load.kw, 900, 'the load side at its low end'); eq(c.sides.load.band.maxKw, 2700, 'with its own range'); eq(c.sides.load.queuedKw, 300, 'and its own queue'); eq(c.sides.load.queue, 'context');
  eq(c.sides.gen.queuedKw, 40); eq(c.sides.gen.queue, 'context'); eq(c.queuedKw, null, 'a context queue is still beside the answer, not in it'); eq(c.upstream.feederQueuedKw, 40);
  c = one([P({ storage: 160, genQueue: 610 })], sub);
  eq(c.sides.own, true, 'a battery map of the utility\'s own'); eq(c.sides.load, null, 'no load side read at this circuit is null, never zero'); eq(c.sides.gen, null);
  c = one([P({ load: 2780, loadQueue: 300 })], sub, 'load');
  eq(c.publishedKw, 2780); eq(c.queuedKw, 300, 'a load question still nets the load queue'); eq(c.sides.load.queuedKw, 300); eq(c.sides.load.queue, 'subtract');
  c = one([P({ charge: 2000, discharge: 2100, gen: 2300 })], ctx);
  eq(c.storageKw, 2000); eq(c.sides.own, false, 'charge and discharge are its two sides, not one battery figure of its own'); eq(c.sides.load.kw, 2000, 'charging is the load side');
});
/* the territory chain stops at its share of the time: three slow national layers never take 24 s */
tests.push(function () {
  var slow = function () { clock += 6000; var e = new Error('timeout'); e.name = 'AbortError'; return e; };
  var n = net([[/Electricity_Rates_H3_Res5|Electric_Retail_Service_Territories/, slow], [/tigerweb/, Places(['Chicago'])], [new RegExp('^' + comedEsc), COMED]]);
  var start = clock;
  return H.run({ lat: 41.8819, lng: -87.6278, unit: UNIT }, deps(n)).then(function (r) {
    ok(r.tried.some(function (t) { return t.source === 'hifld-2021-territories' && /out of time/.test(t.outcome); }), 'the third copy is skipped once the territory\'s share is spent');
    ok(clock - start <= H.TERRITORY_MS + 6000, 'the territory took its share, not 24 s'); eq(r.territory.approximate, true);
  });
});
/* both of Eversource's maps empty: the answer names the wider search */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Hartford'])], [/envelio\.com/, { __noContent: true }]]);
  return H.run({ lat: 41.7637, lng: -72.6851, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'none-here'); ok(/no circuit within 400 m/.test(r.note), r.note);
  });
});
/* SDG&E is never cached (its terms) */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['16609', 'SAN DIEGO GAS & ELECTRIC CO', 'INVESTOR OWNED', 'CA', 1525968, 1.5e10]])], [/tigerweb/, Places(['San Diego'])],
    [/ElectricLoadServingEntities_IOU_POU/, { features: [{ attributes: { Utility: 'San Diego Gas & Electric', Acronym: 'SDG&E', Type: 'IOU', HIFLD_ID: '16609' } }] }],
    [/ICA_MAP_PROD_GenerationCapacityGrids_VW/, { features: [F({ VOLTAGE: 12, CIRCUIT_NAME: '1286', SUBID: 'MESA HEIGHTS', ICAWOF_UNIGENERATION: 1.8, ICAWOF_UNILOAD: 5.8 }, ring(32.825, -117.155, 32))] }]]);
  return H.run({ lat: 32.825, lng: -117.155, unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.circuits[0].storageKw, 1800); ok(!db.writes.some(function (w) { return /sdge/.test(w); }), 'SDG&E\'s answer is never stored');
  });
});
/* SCE's own host answers with a bot wall: the ArcGIS Online copy is read, and the answer says it is older */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['17609', 'SOUTHERN CALIFORNIA EDISON CO', 'INVESTOR OWNED', 'CA', 5e6, 1e11]])], [/tigerweb/, Places(['Irvine'])],
    [/ElectricLoadServingEntities_IOU_POU/, { features: [{ attributes: { Utility: 'Southern California Edison', Acronym: 'SCE', Type: 'IOU', HIFLD_ID: '17609' } }] }],
    [/drpep\.sce\.com/, err('blocked')],
    [/z6hI6KRjKHvhNO0r\/arcgis\/rest\/services\/ICA_Layer\/FeatureServer\/2\/query/, { features: [F({ circuit_name: 'Bardeen', substation_name: 'Cabrillo', uniform_generation: 3.334, ica_overall_load: '5.09', changed_date: '08/08/2025' }, line(33.6846, -117.8265, 20))] }]]);
  return H.run({ lat: 33.6846, lng: -117.8265, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.circuits[0].storageKw, 3334); ok(/ArcGIS Online copy/.test(r.source.label)); eq(r.source.refreshed, '2025-08-08', 'labelled with its own date');
    ok(r.tried.some(function (t) { return t.source === 'sce' && t.outcome === 'blocked'; }), 'an HTML answer is a failure, never a zero');
  });
});
/* ACE's dated service moves: found again through ACE's own web map */
tests.push(function () {
  var moved = 'https://services3.arcgis.com/agWTKEK7X5K1Bx7o/arcgis/rest/services/PHI_Hosting_Capacity1_15_2027/FeatureServer';
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['963', 'ATLANTIC CITY ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 573000, 1e10]])], [/tigerweb/, Places(['Glassboro'])],
    [/mapsdep\.nj\.gov/, { features: [{ attributes: { OBJECTID: 7, NAME: 'Atlantic City Electric', LABEL: 'ACE', TYPE: 'LDC' } }] }],
    [/PHI_Hosting_Capacity10_2_2026/, { error: { code: 400, message: 'Invalid URL' } }],
    [/sharing\/rest\/content\/items\/5a5650aece5f462f9266ac792e4380fb\/data/, { operationalLayers: [{ title: 'old', layers: [{ url: 'https://services3.arcgis.com/agWTKEK7X5K1Bx7o/arcgis/rest/services/PHI_Hosting_Capacity10_2_2026/FeatureServer/4' }] }, { title: 'new', layers: [{ title: 'ACE', url: moved + '/4' }] }] }],
    [/PHI_Hosting_Capacity1_15_2027\/FeatureServer\/4\/query/, { features: [F({ FeederID: 'NJ0748', Substation: 'Glassboro', Allowable_PV_kW: 3353.45, Transformer_Large_Gen_HC: 18904.41, Total_Pending_Gen_kW: 2448.07 }, line(39.7029, -75.1118, 7))] }],
    [/PHI_EV_Load_Serving_Capacity/, { features: [F({ FEEDERID: 'NJ0748', Capacity_MW: 5.86 }, line(39.7029, -75.1118, 7))] }]]);
  return H.run({ lat: 39.7029, lng: -75.1118, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'ace'); eq(r.circuits[0].genKw, 3353); eq(r.circuits[0].storageKw, 3353);
    ok(n.calls.some(function (c) { return c.url.indexOf(moved + '/4/query?') === 0; }), 'the moved service is asked');
    eq(HS.resolveFromWebmap({ operationalLayers: [{ url: 'https://evil.example.com/arcgis/rest/services/PHI_Hosting_Capacity9_9_2099/FeatureServer/4' }] }, HS.byKey('ace').layers[0].resolve.match), null, 'only an ArcGIS Online host is ever followed');
  });
});
/* Dallas (2026-10-28): the national layer names Oncor, TNMP and three co-op
   polygons drawn over the metro (the live rows of 2026-10-28); no Texas
   utility publishes a map and the PUCT's own boundary layers are licence-
   blocked, so every candidate is listed, nothing is confident, and no
   figure is invented. The smallest polygon (a co-op) leads the list — the
   bill or the PUCT's viewer decides (docs/HOSTING-TEXAS.md). */
var DALLAS_ROWS = [['18976', 'TRINITY VALLEY ELEC COOP INC', 'COOPERATIVE', 'TX', 88305, 2.0e10], ['8620', 'HILCO ELECTRIC COOPERATIVE, INC.', 'COOPERATIVE', 'TX', 35322, 1.68e10],
  ['6182', 'FARMERS ELECTRIC COOP, INC - (TX)', 'COOPERATIVE', 'TX', 100359, 2.85e10], ['40051', 'TEXAS-NEW MEXICO POWER CO', 'INVESTOR OWNED', 'TX', null, 1.67e11],
  ['44372', 'ONCOR ELECTRIC DELIVERY COMPANY LLC', 'INVESTOR OWNED', 'TX', null, 3.0e11]];
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri(DALLAS_ROWS)], [/tigerweb/, Places(['Dallas'])]]);
  return H.run({ lat: 32.7767, lng: -96.797, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'no-public-map'); eq(r.territory.confident, false, 'overlapping polygons with no authority layer: never confident');
    eq(r.circuits.length, 0); eq(r.best, null); eq(r.body, null); eq(r.verdict.verdict.key, 'study', 'no figure is invented anywhere in Texas');
    var keys = r.territory.candidates.map(function (c) { return c.registryKey; });
    ok(keys.indexOf('oncor') >= 0 && keys.indexOf('tnmp') >= 0 && keys.indexOf('tx-coops') >= 0, 'Oncor, TNMP and the co-ops are all named: ' + keys);
    var on = r.territory.candidates.filter(function (c) { return c.registryKey === 'oncor'; })[0];
    eq(on.hosting.says, 'publishes no hosting capacity'); ok(/25\.211/.test(on.hosting.route), 'Oncor\'s route rides with it');
    ok(/experience\.arcgis\.com/.test(on.hosting.check.url), 'and the PUCT\'s own boundary viewer');
    ok(/confirm the utility with a bill/.test(r.note), r.note);
    ok(!n.calls.some(function (c) { return /oncor\.com|N6Lzvtb46cpxThhu/.test(c.url); }), 'nothing is asked of a utility that publishes nothing, and never the PUCT\'s Platts-licensed layers');
  });
});
/* Lewisville: the CoServ (Denton County EC) seam beside Oncor and TNMP —
   a seam point lists both sides and never answers one with confidence */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4262', 'COOKE COUNTY ELEC COOP ASSN', 'COOPERATIVE', 'TX', 17997, 1.75e10], ['5078', 'DENTON COUNTY ELEC COOP, INC', 'COOPERATIVE', 'TX', 323783, 2.06e10],
    ['19159', 'TRI-COUNTY ELECTRIC COOP, INC (TX)', 'COOPERATIVE', 'TX', 139316, 5.23e10], ['20948', 'WISE ELECTRIC COOP INC', 'COOPERATIVE', 'TX', 26734, 2.48e10],
    ['40051', 'TEXAS-NEW MEXICO POWER CO', 'INVESTOR OWNED', 'TX', null, 1.67e11], ['44372', 'ONCOR ELECTRIC DELIVERY COMPANY LLC', 'INVESTOR OWNED', 'TX', null, 3.0e11]])],
    [/tigerweb/, Places(['Lewisville'])]]);
  return H.run({ lat: 33.0462, lng: -96.9942, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.territory.confident, false, 'the CoServ/Oncor seam is never answered with confidence');
    var keys = r.territory.candidates.map(function (c) { return c.registryKey; });
    ok(keys.indexOf('tx-coops') >= 0 && keys.indexOf('oncor') >= 0, 'both sides of the seam are listed');
    ok(/confirm the utility with a bill/.test(r.note), r.note);
  });
});
/* Beaumont: Entergy Texas alone on the layer — one strong candidate, so the
   answer is confident, and it says plainly what Entergy offers instead */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['55937', 'ENTERGY TEXAS INC.', 'INVESTOR OWNED', 'TX', 519216, 8.36e10]])], [/tigerweb/, Places(['Beaumont'])]]);
  return H.run({ lat: 30.0802, lng: -94.1266, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'no-public-map'); eq(r.utility.key, 'entergy-tx'); eq(r.utility.display, 'Entergy Texas'); eq(r.utility.eiaId, '55937');
    eq(r.territory.confident, true, 'Entergy Texas is the one candidate at Beaumont');
    eq(r.verdict.verdict.key, 'study'); ok(/IPODG/.test(r.note), r.note); ok(/entergytexas\.com/.test(r.verify.viewerUrl));
    ok(!/ComEd/.test(JSON.stringify(r)), 'no ComEd wording in Texas');
  });
});
/* outside the covered states, and outside every territory */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['15466', 'PUBLIC SERVICE CO OF COLORADO', 'INVESTOR OWNED', 'CO', 1500000, 1e11]])]]);
  return H.run({ lat: 39.7392, lng: -104.9903, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'not-wired'); eq(r.utility.display, 'Public Service CO of Colorado'); eq(r.verify.viewerUrl, HS.DOE_ATLAS); ok(/outside the utilities OMEGA has researched/.test(r.note));
    ok(/IL, FL, GA, NJ, AZ, CA, CT, MA, RI, TX/.test(r.note), 'the note names the ten states off the registry, never a stale copy');
    ok(!n.calls.some(function (c) { return /tigerweb/.test(c.url); }), 'no place lookup outside the covered states');
  }).then(function () {
    var o = net([[/Electricity_Rates_H3_Res5/, { features: [] }]]);
    return H.run({ lat: 25.0, lng: -70.0, unit: UNIT }, deps(o)).then(function (r) { eq(r.coverage, 'outside'); eq(r.utility, null); eq(r.verdict.verdict.key, 'study'); });
  });
});
/* every territory layer down: the registry's own boxes, said so; never cached */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/FeatureServer\/7\/query|Electric_Retail_Service_Territories|tigerweb/, err('timeout')], [new RegExp('^' + comedEsc), COMED]]);
  return H.run({ lat: 41.8819, lng: -87.6278, unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.territory.approximate, true); eq(r.utility.key, 'comed'); eq(r.coverage, 'read'); ok(/rough guess/.test(r.note));
    ok(!db.writes.some(function (w) { return /_territory/.test(w); }), 'an approximate territory is never cached');
  });
});
/* the mode: export reads generation, load reads load */
tests.push(function () {
  eq(H.modeOf('non-export'), 'load'); eq(H.modeOf('pv'), 'export'); eq(H.modeOf(undefined), 'storage'); eq(H.modeOf('junk'), 'storage');
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4110', 'COMMONWEALTH EDISON CO', 'INVESTOR OWNED', 'IL', 4e6, 6e10]])], [/tigerweb/, Places(['Chicago'])], [new RegExp('^' + comedEsc), COMED]]);
  return H.run({ lat: 41.8819, lng: -87.6278, unit: UNIT, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.mode, 'load'); eq(r.circuits[0].basis, 'load'); eq(r.circuits[0].publishedKw, 4910, 'the most load room first'); eq(r.circuits[0].queuedKw, null, 'a generation queue never comes off a load figure');
  });
});

/* ── the review of 2026-10-17 (hosting:0 … hosting:7), on the same fake network ── */
function Njdep(rows) { return { features: rows.map(function (r) { return { attributes: { OBJECTID: r[0], NAME: r[1], LABEL: r[2], TYPE: r[3] || '' } }; }) }; }
var JCPL_SOLAR = /Solar_Accommodation_Limit_2020\/FeatureServer\/0\/query/, JCPL_EV = /HostingCapacityEV\/FeatureServer\/0\/query/;
var BUTLER = [41.0294, -74.3154], BRANCH = [41.1468, -74.7488];
/* hosting:0 — Butler: NJDEP (the state's own layer) names only the borough,
   so JCP&L is weak there; its transformer points 37 m away are never asked
   and never become the wire */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['9726', 'JERSEY CENTRAL POWER & LIGHT CO', 'INVESTOR OWNED', 'OH', 1100000, 8e9]])], [/tigerweb/, Places(['Butler'])],
    [/mapsdep\.nj\.gov/, Njdep([[26, 'Municipal- Butler', 'Municipal', 'MUA']])],
    [JCPL_SOLAR, { features: [F({ RemainNum: 50, Remaining: 'Less than 100 kW AC' }, pt(BUTLER[0], BUTLER[1], 37))] }],
    [JCPL_EV, { features: [F({ remainnum: 1765, remaining: '1765' }, pt(BUTLER[0], BUTLER[1], 37))] }]]);
  return H.run({ lat: BUTLER[0], lng: BUTLER[1], unit: { kw: 500, kwh: 1000, name: '500 kW' } }, deps(n)).then(function (r) {
    var jc = r.territory.candidates.filter(function (c) { return c.registryKey === 'jcpl'; })[0];
    eq(jc.weak, true, 'NJDEP names only Butler here'); ok(/state's own territory layer/.test(jc.why));
    ok(!n.calls.some(function (c) { return JCPL_SOLAR.test(c.url) || JCPL_EV.test(c.url); }), 'a weak candidate\'s map is never asked while a strong one is on the list');
    eq(r.coverage, 'no-public-map'); eq(r.utility.key, 'nj-munis'); eq(r.utility.display, 'Municipal Electric: Butler'); eq(r.utility.eiaId, '2650');
    eq(r.territory.evidence, 'territory'); eq(r.territory.confident, true, 'the state\'s own layer names one utility'); eq(r.circuits.length, 0);
    ok(/A neighbouring utility's figures do not apply/.test(r.note), r.note); ok(!/JCP&L publishes/.test(r.note));
    var weakWire = H.compose({ unit: UNIT }, 'storage', r.territory, [{ entry: HS.byKey('jcpl'), r: { outcome: 'features', circuits: [{ id: '', publishedKw: 0, distanceM: 37, basis: 'storage' }], source: null } }], [], BUTLER[0], BUTLER[1]);
    eq(weakWire.coverage, 'no-public-map', 'and a weak candidate\'s hit, were it ever asked, never becomes the wire over a strong one'); eq(weakWire.utility.key, 'nj-munis');
  });
});
/* hosting:1 — Branchville: NJDEP names JCP&L AND Sussex REC; JCP&L's map
   answers 47 m away, Sussex REC has no map to ask: never confident */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['9726', 'JERSEY CENTRAL POWER & LIGHT CO', 'INVESTOR OWNED', 'OH', 1100000, 8e9], ['40299', 'SUSSEX RURAL ELECTRIC COOP INC', 'COOPERATIVE', 'NJ', 9000, 5e8]])],
    [/tigerweb/, Places(['Branchville'])],
    [/mapsdep\.nj\.gov/, Njdep([[11, 'Jersey Central Power & Light', 'JCP&L', 'LDC'], [15, 'Sussex Rural Electric Cooperative', 'Cooperative', 'Cooperative']])],
    [JCPL_SOLAR, { features: [F({ RemainNum: 703, Remaining: '703 kW AC' }, pt(BRANCH[0], BRANCH[1], 47))] }],
    [JCPL_EV, { features: [F({ remainnum: 2017, remaining: '2017' }, pt(BRANCH[0], BRANCH[1], 47))] }]]);
  return H.run({ lat: BRANCH[0], lng: BRANCH[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'jcpl'); eq(r.circuits[0].storageKw, 703);
    ok(r.territory.candidates.every(function (c) { return !c.weak && c.fromState; }), 'both are on the state\'s own layer');
    eq(r.territory.confident, false, 'Sussex REC has no map, so JCP&L\'s answer cannot prove the point is not the co-op\'s');
    ok(/The territory maps also name Sussex Rural Electric Cooperative here; confirm the utility with a bill/.test(r.note), r.note);
  });
});
/* … and confident when the rival's own map was asked and came back empty
   (an overlap of JCP&L and PSE&G: PSE&G's three widths say nothing is there) */
tests.push(function () {
  var P = [40.52, -74.41];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['9726', 'JERSEY CENTRAL POWER & LIGHT CO', 'INVESTOR OWNED', 'OH', 1100000, 8e9], ['15477', 'PUBLIC SERVICE ELECTRIC & GAS CO', 'INVESTOR OWNED', 'NJ', 2300000, 1e10]])],
    [/tigerweb/, Places(['Edison'])], [/mapsdep\.nj\.gov/, Njdep([[8, 'Jersey Central Power & Light', 'JCP&L'], [40, 'Public Service Electric & Gas', 'PSE&G']])],
    [JCPL_SOLAR, { features: [F({ RemainNum: 703, Remaining: '703 kW AC' }, pt(P[0], P[1], 40))] }], [JCPL_EV, { features: [F({ remainnum: 2017, remaining: '2017' }, pt(P[0], P[1], 40))] }]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'jcpl'); ok(r.tried.some(function (t) { return t.source === 'pseg' && t.outcome === 'empty'; }));
    eq(r.territory.confident, true, 'every rival\'s own map was asked and is empty'); ok(!/also name/.test(r.note));
  });
});
/* hosting:3 — at the door: Glassboro NJ0748 restricted to 50 kW with 2,448 kW pending is 50 kW, never 0 */
var GLASS = [39.7029, -75.1118];
function aceNet(cap) {
  return net([[/Electricity_Rates_H3_Res5/, Esri([['963', 'ATLANTIC CITY ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 573000, 1e10]])], [/tigerweb/, Places(['Glassboro'])],
    [/mapsdep\.nj\.gov/, Njdep([[7, 'Atlantic City Electric', 'ACE', 'LDC']])],
    [/PHI_Restrictions_(10_23_26|Public)\/FeatureServer\/0\/query/, cap],
    [/PHI_Hosting_Capacity(10_2_2026|_Public)\/FeatureServer\/[45]\/query/, { features: [F({ FeederID: 'NJ0748', Substation: 'Glassboro', Allowable_PV_kW: 3353.45, Transformer_Large_Gen_HC: 18904.41, Total_Pending_Gen_kW: 2448.07 }, line(GLASS[0], GLASS[1], 7))] }],
    [/PHI_EV_Load_Serving_Capacity/, { features: [F({ FEEDERID: 'NJ0748', Capacity_MW: 5.86 }, line(GLASS[0], GLASS[1], 7))] }]]);
}
tests.push(function () {
  var n = aceNet({ features: [F({ FEEDERID: 'NJ0748', Restriction_kW: 50, Restriction_Category: 'C' }, line(GLASS[0], GLASS[1], 7))] });
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: { kw: 50, kwh: 100, name: '50 kW' } }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 50); eq(r.circuits[0].queuedKw, 2448);
    /* the both-ways figure is still min(3,353 − 2,448, 50) = 50. A battery is judged on the LOAD side (2026-12-29),
       5,860 kW here, and the restriction on new DER is what the generation side is held to: said, as the export
       condition, never dropped */
    eq(r.verdict.circuit.both.netKw, 50, 'min(3,353 − 2,448, 50) = 50'); eq(r.verdict.circuit.netKw, 5860, 'the load side is the room');
    deq(r.verdict.circuit.gen, { kw: 3353, leftKw: 50, queuedKw: 2448, queue: 'subtract', capKw: 50, capBinds: true, band: null }); eq(r.verdict.circuit.exportKw, 50);
    eq(r.verdict.verdict.key, 'fits'); eq(r.verdict.verdict.caution, undefined, 'a 50 kW unit could export in full inside the restriction');
    ok(/The generation side has about 50 kW of room \(3,353 kW published, less 2,448 kW already queued, held to 50 kW by the utility's restriction on new DER\), so the unit could also export at its full size\.$/.test(r.verdict.verdict.say), r.verdict.verdict.say);
    ok(/restricted to 50 kW of new DER/.test(JSON.stringify(r.circuits[0].notes)));
    eq(r.battery.kw, 5860); eq(r.battery.exportKw, 50); eq(r.battery.capKw, 50);
  });
});
/* the same circuit and a unit the restriction does not carry: it fits the load side WITH A CONDITION, and says the restriction */
tests.push(function () {
  var n = aceNet({ features: [F({ FEEDERID: 'NJ0748', Restriction_kW: 50, Restriction_Category: 'C' }, line(GLASS[0], GLASS[1], 7))] });
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: { kw: 500, kwh: 1000, name: '500 kW' } }, deps(n)).then(function (r) {
    eq(r.verdict.verdict.key, 'fits'); eq(r.verdict.verdict.caution, true, 'a fit with a condition: shown amber'); eq(r.verdict.circuit['export'], 'limited');
    ok(/held to 50 kW by the utility's restriction on new DER\): the unit could export up to that, and more needs the utility's study\. The restriction is the utility's on new DER on this circuit: ask it whether it also holds a battery that does not export\.$/.test(r.verdict.verdict.say), r.verdict.verdict.say);
  });
});
/* hosting:4 (c) — the restriction layer down: ACE's figure is never judged without it, and nothing is kept */
tests.push(function () {
  var db = fakeDb(), n = aceNet(err('error'));
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: { kw: 500, kwh: 1000, name: '500 kW' } }, deps(n, db)).then(function (r) {
    eq(r.coverage, 'unreachable', 'without its restriction ACE would read 905 kW and "Fits" where it allows 50'); ok(r.verdict.verdict.key !== 'fits');
    ok(r.tried.some(function (t) { return t.source === 'ace:fallback'; }), 'the older publication is asked, and needs the restriction too');
    ok(!db.writes.some(function (w) { return /\/ace__/.test(w); }), 'never kept');
  });
});

/* ── A LOAD QUESTION AND A BATTERY (2026-12-29). The portfolio screen and the feasibility study ask the door about
   a LOAD and read `battery` off the same answer. A question reads only its own layers, so what that answer can say
   of a battery goes by what it read (listing-circuit.js questionReads, hosting-sources.js batteryReads):
     - the load figure a battery is sized on, with the generation side read beside it: ComEd (one service);
     - the load figure, the generation side on layers of its own that a load question does not read: it is marked
       NOT ASKED (genNotAsked), never "not published" and never "did not answer" (Atlantic City Electric);
     - a load map a battery question does not read (Rockland's EV headroom, United Illuminating's EV map): no block,
       because that figure is not the one a battery is sized on there;
     - FirstEnergy Ohio: its load map IS what a battery is sized on (LOAD_APART), though a battery question reads its
       battery map. ── */
deq(HS.batteryReads(HS.byKey('comed'), 'load'), { load: true, gen: true }); deq(HS.batteryReads(HS.byKey('comed'), 'export'), { load: true, gen: true });
deq(HS.batteryReads(HS.byKey('ace'), 'load'), { load: true, gen: false }, 'ACE: the generation layers are not a load question\'s');
deq(HS.batteryReads(HS.byKey('ace'), 'export'), { load: false, gen: true }, 'and the load layer is not an export question\'s');
deq(HS.batteryReads(HS.byKey('ace'), 'storage'), { load: true, gen: true }, 'a battery question reads both');
deq(HS.batteryReads(HS.byKey('reco'), 'load'), { load: false, gen: false }, 'Rockland: a load question reads EV headroom, a battery question the charge and discharge sections');
deq(HS.batteryReads(HS.byKey('ui'), 'load'), { load: false, gen: false }, 'United Illuminating: the EV map is not the BESS charging map');
deq(HS.batteryReads(HS.byKey('ohio-edison'), 'load'), { load: false, gen: false }, 'FirstEnergy Ohio by its layers alone: the load map is not the battery map');
deq(HS.batteryReads(HS.byKey('eversource-ct'), 'load'), { load: true, gen: true }, 'the navigator reads every side on any question');
deq(HS.batteryReads(HS.byKey('eversource-ct').fallback, 'load'), { load: true, gen: false }, 'its legacy maps do not');
deq(HS.batteryReads(HS.byKey('peco'), 'load'), { load: true, gen: true }, 'PECO publishes one map for every question (and no generation side: that is "not published")');
deq(HS.batteryReads(HS.byKey('comed'), 'junk'), { load: true, gen: true });
/* the rule itself, on layer sets no utility has today: a map of the QUESTION'S own that a battery question does not
   read is never that battery's side, whatever else is shared */
var SH = { 'for': ['storage', 'export', 'load'] }, LO = { 'for': ['load'] }, EX = { 'for': ['export'] }, GE = { 'for': ['storage', 'export'] }, LD = { 'for': ['storage', 'load'] }, BT = { 'for': ['storage'] };
deq(HS.batteryReads({ layers: [SH, LO] }, 'load'), { load: false, gen: true }, 'a load map of its own beside a shared layer: its figure is not the battery\'s load side');
deq(HS.batteryReads({ layers: [SH, EX] }, 'export'), { load: true, gen: false }, 'and the same for an export map of its own');
deq(HS.batteryReads({ layers: [SH, LO] }, 'export'), { load: true, gen: true }); deq(HS.batteryReads({ layers: [SH] }, 'load'), { load: true, gen: true }); deq(HS.batteryReads({ layers: [] }, 'load'), { load: true, gen: true });
deq(HS.batteryReads({ layers: [GE, LD] }, 'load'), { load: true, gen: false }); deq(HS.batteryReads({ layers: [GE, LD] }, 'export'), { load: false, gen: true });
deq(HS.batteryReads({ layers: [SH, BT] }, 'load'), { load: false, gen: false }, 'a battery map of its own: neither side as a battery question reads it');
deq(HS.batteryReads({ layers: [GE, LD, BT] }, 'storage'), { load: true, gen: true }, 'a battery question reads every layer marked for it');
/* the ONE answer the door and the assessment both ask: on the list, and by what the question reads */
deq(LCB.questionReads('comed', 'load'), { load: true, gen: true }); deq(LCB.questionReads('ace', 'load'), { load: true, gen: false });
deq(LCB.questionReads('reco', 'load'), { load: false, gen: false }); deq(LCB.questionReads('ui', 'load'), { load: false, gen: false });
deq(LCB.questionReads('ohio-edison', 'load'), { load: true, gen: false }, 'the load map is what a battery is sized on at FirstEnergy Ohio (LOAD_APART)');
deq(LCB.questionReads('ohio-edison', 'export'), { load: false, gen: false }); deq(LCB.questionReads('ohio-edison', 'storage'), { load: true, gen: true });
deq(LCB.questionReads('ngrid-ma', 'load'), { load: false, gen: false }, 'a utility whose battery is not sized on the load side: nothing');
deq(LCB.questionReads('', 'load'), { load: false, gen: false }); deq(LCB.questionReads(undefined, 'load'), { load: false, gen: false }); deq(LCB.questionReads('nobody', 'storage'), { load: false, gen: false });
deq(LCB.questionReads('eversource-ct', 'load', HS.byKey('eversource-ct').fallback), { load: true, gen: false });
/* every utility on the list, by what a LOAD question reads of its battery: held here so a layer that moves is seen */
(function () {
  var both = [], loadOnly = [], neither = [];
  LCB.LOAD_SIZED.forEach(function (k) { var r = LCB.questionReads(k, 'load'); (r.load && r.gen ? both : r.load ? loadOnly : neither).push(k); });
  deq(both, ['comed', 'peco', 'pge', 'sce', 'sdge', 'ladwp', 'eversource-ct', 'eversource-ma'], 'a load question reads both sides: ' + both.join(' '));
  deq(loadOnly, ['ameren-il', 'pseg', 'jcpl', 'ace', 'pepco', 'delmarva', 'bge', 'ohio-edison', 'cei', 'toledo-edison', 'aep-ohio', 'duke-ohio', 'aes-ohio', 'im', 'dte'], 'the load side alone, the generation side not asked: ' + loadOnly.join(' '));
  deq(neither, ['reco', 'ui'], 'not the load figure a battery is sized on: ' + neither.join(' '));
})();
/* ACE on a load question: the load side is the battery's; the generation layers and the restriction are never asked, and say so */
tests.push(function () {
  var n = aceNet({ features: [F({ FEEDERID: 'NJ0748', Restriction_kW: 50, Restriction_Category: 'C' }, line(GLASS[0], GLASS[1], 7))] });
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: { kw: 500, kwh: 1000, name: '500 kW' }, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.mode, 'load'); eq(r.circuits[0].publishedKw, 5860); eq(r.circuits[0].basis, 'load');
    ok(!n.calls.some(function (c) { return /PHI_Hosting_Capacity|PHI_Restrictions/.test(c.url); }), 'a load question does not read the generation layers');
    deq(r.battery, { sizedOn: 'load', kw: 5860, publishedKw: 5860, queuedKw: null, queue: null, exportKw: null, genKw: null, genQueuedKw: null, genQueue: null, capKw: null, genNotAsked: true });
    eq(r.battery.genUnanswered, undefined, 'not asked is never "did not answer"');
  });
});
/* the same circuit on a battery question reads both sides: no mark */
tests.push(function () {
  var n = aceNet({ features: [] });
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: { kw: 500, kwh: 1000, name: '500 kW' } }, deps(n)).then(function (r) {
    eq(r.battery.kw, 5860); eq(r.battery.genKw, 3353); eq(r.battery.exportKw, 905); eq(r.battery.genNotAsked, undefined); eq(r.battery.genUnanswered, undefined);
  });
});
/* ComEd on a load question: one service, so the generation side is read beside the load side */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4110', 'COMMONWEALTH EDISON CO', 'INVESTOR OWNED', 'IL', 4e6, 6e10]])], [/tigerweb/, Places(['Chicago'])], [new RegExp('^' + comedEsc), COMED]]);
  return H.run({ lat: 41.8819, lng: -87.6278, unit: UNIT, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.mode, 'load'); eq(r.battery.sizedOn, 'load'); eq(r.battery.kw, r.circuits[r.best].publishedKw);
    ok(r.battery.genKw != null && r.battery.exportKw != null, 'the generation side is on the answer: ' + JSON.stringify(r.battery)); eq(r.battery.genNotAsked, undefined);
  });
});
/* Rockland on a load question: EV headroom is the answer to a load, and is NOT the charging side its battery map
   publishes, so the answer says nothing of a battery */
tests.push(function () {
  var MONT = [41.0468, -74.0229];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['16213', 'ROCKLAND ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 73000, 5e8]])], [/tigerweb/, Places(['Montvale'])],
    [/mapsdep\.nj\.gov/, Njdep([[3, 'Rockland Electric Company', 'Rockland Electric', 'LDC']])],
    [/ORU_NodalHCV_Prod\/FeatureServer\/0\/query/, { features: [F({ CIRCUIT: '29-9-13', SUBSTATION: '29A', LOCAL_VOLTAGE: 13.2, PV_SECTION: 2.3, QUEUED_DER: 0, HC_REFESH_DATE: 1790899200000 }, line(MONT[0], MONT[1], 20))] }],
    [/ORU_EVM_Feeders_Prod\/FeatureServer\/0\/query/, { features: [F({ CIRCUIT: '29-9-13', EV_HEADROOM: 3.1 }, line(MONT[0], MONT[1], 20))] }],
    [/ORU_EV_Storage_Prod\/FeatureServer\/0\/query/, { features: [F({ CIRCUIT: '29-9-13', SC_SECTION: 2, STORAGE_UPDATEDATE: 1790899200000 }, line(MONT[0], MONT[1], 20))] }],
    [/ORU_EV_Storage_Prod\/FeatureServer\/1\/query/, { features: [F({ CIRCUIT: '29-9-13', SD_SECTION: 2.3 }, line(MONT[0], MONT[1], 20))] }]]);
  return H.run({ lat: MONT[0], lng: MONT[1], unit: UNIT, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'reco'); eq(r.circuits[0].publishedKw, 3100, 'the load question\'s answer is the EV headroom');
    ok(!n.calls.some(function (c) { return /ORU_EV_Storage_Prod/.test(c.url); }), 'a load question does not read the storage layers');
    eq(r.battery, null, 'EV headroom is never called the battery\'s load side');
    return H.run({ lat: MONT[0], lng: MONT[1], unit: UNIT }, deps(n));
  }).then(function (r) {
    /* a battery question reads the charge and discharge sections: the load side there is the CHARGE figure */
    eq(r.mode, 'storage'); eq(r.battery.sizedOn, 'load'); eq(r.battery.kw, 2000, 'the charging section, 2.0 MW'); eq(r.battery.genNotAsked, undefined);
  });
});
/* United Illuminating on a load question: the EV map, not the BESS charging map */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19497', 'UNITED ILLUMINATING CO', 'INVESTOR OWNED', 'CT', 345877, 5.8e9]])], [/tigerweb/, Places(['Milford'])],
    [/UI_EV_HC\/FeatureServer\/[01]\/query/, { features: [F(ui({ Calc_Location_HC: 1500 }), line(41.2307, -73.064, 14))] }],
    [/UI_BESS_HC_CHARGING\/FeatureServer\/0\/query/, { features: [F(ui({ Calc_Location_HC: 898.73 }), line(41.2307, -73.064, 14))] }],
    [/UI_BESS_HC_DISCHARGING\/FeatureServer\/1\/query/, { features: [F(ui({ Calc_Location_HC: 5492.1 }), line(41.2307, -73.064, 14))] }]]);
  return H.run({ lat: 41.2307, lng: -73.064, unit: UNIT, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'ui'); eq(r.circuits[0].publishedKw, 1500);
    ok(!n.calls.some(function (c) { return /UI_BESS_HC/.test(c.url); }), 'a load question does not read the BESS maps');
    eq(r.battery, null, 'the EV map\'s figure is never called the battery\'s load side');
    return H.run({ lat: 41.2307, lng: -73.064, unit: UNIT }, deps(n));
  }).then(function (r) { eq(r.battery.sizedOn, 'load'); eq(r.battery.kw, 899, 'a battery question: the charging map'); eq(r.battery.exportKw, 5492); });
});
/* FirstEnergy Ohio on a load question: its load map is what a battery is sized on there (LOAD_APART); the generation
   map is its own and is not asked. On a battery question the door reads its battery map, which has no load side. */
tests.push(function () {
  var AK = [41.0814, -81.5190];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['13998', 'OHIO EDISON CO', 'INVESTOR OWNED', 'OH', 1050000, 3e10]])], [/tigerweb/, Places(['Akron'])],
    [/Hosting_Polygon_Map_WFL1\/FeatureServer\/5\/query/, { features: [F({ FEEDER: 'CARROLL # BEACON JOURNAL ', FEEDER_VOLTAGE: 4.16, LF_LOAD_CAPACITY: 2.78, LF_HOST_LOAD_CAUSE: 'Sub Thermal for Load', REQUESTED_SIZE_DX: 0, INSERT_DATE: 1792501212000 }, ring(AK[0], AK[1], 150))] }],
    [/Hosting_Polygon_Map_WFL1\/FeatureServer\/3\/query/, { features: [F({ FEEDER: 'CARROLL # BEACON JOURNAL ', FEEDER_VOLTAGE: 4.16, LF_HOSTING_BATTERY: 0.16, LF_HOST_BATTERY_CAUSE: 'Thermal for Load', RATED_CAP_GEN: 0.61, INSERT_DATE: 1792501430000 }, ring(AK[0], AK[1], 150))] }]]);
  return H.run({ lat: AK[0], lng: AK[1], unit: UNIT, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'ohio-edison'); eq(r.circuits[0].publishedKw, 2780);
    ok(!n.calls.some(function (c) { return /FeatureServer\/[34]\/query/.test(c.url); }), 'a load question reads the load map alone');
    deq(r.battery, { sizedOn: 'load', kw: 2780, publishedKw: 2780, queuedKw: 0, queue: 'subtract', exportKw: null, genKw: null, genQueuedKw: null, genQueue: null, capKw: null, genNotAsked: true });
    return H.run({ lat: AK[0], lng: AK[1], unit: UNIT }, deps(n));
  }).then(function (r) {
    eq(r.mode, 'storage'); eq(r.circuits[0].storageKw, 160); eq(r.battery, null, 'the battery map has no load side: judged as it always was');
    eq(r.body.sized, undefined); eq(r.verdict.circuit.sized, undefined);
  });
});
/* Eversource (CT) on a load question, answered by its LEGACY maps: the generation map there is its own and is not asked */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Norwalk'])],
    [/eversource-ct\.envelio\.com/, { __noContent: true }],
    [/DG_Hosting_CT_Final\/MapServer\/0\/query/, { features: [F({ CIRCUITID: '9S16', BULK_SUB_NAME: 'NORWALK_9S', SECTION_OPERATING_VOLTAGE: 13.8, HOSTING_CAPACITY_MW: 1.6, BULK_SUB_HC_MW: 89.2, IN_QUEUE_DG_KW: 52, DATE_UPDATED: '11/21/2025, 11:39 AM' }, line(41.1177, -73.4082, 25))] }],
    [/EV_HC_Capacity_CT\/MapServer\/0\/query/, { features: [F({ CIRCUIT_NAME: '9S16', SBSTA_NM: 'NORWALK', VOLTAGE: '13.8', FEEDER_CAPACITY_TO_MAP_MW: 0.9 }, line(41.1177, -73.4082, 25))] }]]);
  return H.run({ lat: 41.1177, lng: -73.4082, unit: UNIT, mode: 'load' }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.utility.key, 'eversource-ct'); ok(/legacy circuit map/.test(r.source.label), r.source.label); eq(r.source.fallback, undefined, 'which map answered is never a public field');
    ok(!n.calls.some(function (c) { return /DG_Hosting_CT_Final/.test(c.url); }), 'a load question does not read the legacy generation map');
    eq(r.battery.sizedOn, 'load'); eq(r.battery.kw, 900); eq(r.battery.exportKw, null); eq(r.battery.genNotAsked, true, 'the legacy maps keep the generation side on a map of its own');
  });
});
/* hosting:4 (a) — a search the time budget cut short is a timeout, never an
   "empty" kept for a day (Norwalk: the legacy EV layer takes 15 s) */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Norwalk'])],
    [/eversource-ct\.envelio\.com/, { __noContent: true }], [/EV_HC_Capacity_CT\/MapServer\/0\/query/, function () { clock += H.SOURCE_MS; return err('timeout'); }]]);
  return H.run({ lat: 41.0979, lng: -73.4204, unit: UNIT }, deps(n, db)).then(function (r) {
    ok(r.tried.some(function (t) { return t.source === 'eversource-ct:fallback' && t.outcome === 'timeout'; }), 'out of time before 150 m and 400 m were asked: a timeout');
    eq(n.calls.filter(function (c) { return /DG_Hosting_CT_Final/.test(c.url); }).length, 1, 'the wider radii were never asked');
    eq(r.coverage, 'unreachable'); ok(/timed out/.test(r.note), r.note); ok(!/no circuit within/.test(r.note), 'never "nothing here"');
    ok(!db.writes.some(function (w) { return /eversource-ct__/.test(w); }), 'a timed-out legacy layer is never kept');
  });
});
/* hosting:4 (b) — one side's layer failed: the answer is read, said to be partial, and never kept */
tests.push(function () {
  var db = fakeDb(), P = [41.7637, -72.6851];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Hartford'])],
    [/eversource-ct\.envelio\.com/, { __noContent: true }],
    [/DG_Hosting_CT_Final\/MapServer\/0\/query/, { features: [F({ CIRCUITID: '147', BULK_SUB_NAME: 'SOUTH_MEADOW_1A', SECTION_OPERATING_VOLTAGE: 22.8, HOSTING_CAPACITY_MW: 1.6, IN_QUEUE_DG_KW: 52 }, line(P[0], P[1], 20))] }],
    [/EV_HC_Capacity_CT\/MapServer\/0\/query/, err('error')]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.circuits[0].basis, 'gen'); eq(r.circuits[0].publishedKw, 1600);
    ok(/its charging side did not, so ask again for the storage figure/.test(r.note), r.note); ok(!/the charging side is not published\./.test(r.note), 'a side that did not answer is never "not published"');
    ok(r.tried.some(function (t) { return t.source === 'eversource-ct:fallback' && /\(partial\)$/.test(t.outcome); }));
    ok(!db.writes.some(function (w) { return /eversource-ct__/.test(w); }), 'a partial reading is never kept');
  });
});
/* hosting:4 (b2) — the OTHER side's layer failed (2026-12-29: "Yes, use net load"). The load side answered and the
   generation layer did not: the battery is judged on the load side, and what it could send back is said not to have
   answered, never "not published", in the sentence and on the battery block. Never kept. */
tests.push(function () {
  var db = fakeDb(), P = [41.7637, -72.6851];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Hartford'])],
    [/eversource-ct\.envelio\.com/, { __noContent: true }],
    [/DG_Hosting_CT_Final\/MapServer\/0\/query/, err('error')],
    [/EV_HC_Capacity_CT\/MapServer\/0\/query/, { features: [F({ CIRCUIT_NAME: '147', SBSTA_NM: 'SOUTH MEADOW', VOLTAGE: '22.8', FEEDER_CAPACITY_TO_MAP_MW: 4.2 }, line(P[0], P[1], 20))] }]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.circuits[0].basis, 'load'); eq(r.circuits[0].publishedKw, 4200);
    eq(r.body.sized, 'load'); eq(r.body.sideUnanswered, true, 'the generation layer is published and did not answer');
    eq(r.verdict.circuit.netKw, 4200); eq(r.verdict.circuit['export'], 'unknown'); eq(r.verdict.circuit.exportKw, null); eq(r.verdict.verdict.key, 'fits'); eq(r.verdict.verdict.caution, true);
    ok(/The generation side did not answer this time, so what the circuit can take back is not known yet; ask again\.$/.test(r.verdict.circuit.say), r.verdict.circuit.say);
    ok(!/No generation figure is published/.test(r.verdict.circuit.say), 'a side that did not answer is never "not published"');
    deq(r.battery, { sizedOn: 'load', kw: 4200, publishedKw: 4200, queuedKw: null, queue: null, exportKw: null, genKw: null, genQueuedKw: null, genQueue: null, capKw: null, genUnanswered: true });
    ok(r.tried.some(function (t) { return t.source === 'eversource-ct:fallback' && /\(partial\)$/.test(t.outcome); }));
    ok(!db.writes.some(function (w) { return /eversource-ct__/.test(w); }), 'a partial reading is never kept');
  });
});
/* hosting:4 (d) — a season that did not answer: the navigator's figure is the smallest of fewer seasons, so it is partial and never kept */
tests.push(function () {
  var db = fakeDb(), P = [41.3948, -73.454];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Danbury'])],
    [/parcels\/from_lat_lng/, { data: { parcel_id: 77, name: 'P77' } }],
    [/parcel_sidebar_general_tab\/77\/\?behavior=load&voltage_level=3&category=WINTER/, err('error')],
    [/parcel_sidebar_general_tab\/77\/\?behavior=gen/, side('gen', 'X', 800)], [/parcel_sidebar_general_tab\/77\/\?behavior=load/, side('load', 'X', 200)]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.circuits[0].storageKw, 200); ok(r.tried.some(function (t) { return t.source === 'eversource-ct' && t.outcome === 'features 1 (partial)'; }), JSON.stringify(r.tried));
    ok(/Part of its map did not answer, so this reading may be incomplete and is not kept/.test(r.note), r.note);
    ok(!db.writes.some(function (w) { return /eversource-ct__/.test(w); }), 'never kept');
  });
});
/* hosting:7 — once the budget is (all but) spent no further navigator batch
   is sent: the first four seasons leave 100 ms, and the next four are not
   sent with it (nor with nothing, which within() refuses on its own) */
tests.push(function () {
  var db = fakeDb(), P = [41.3948, -73.454];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4176', 'CONNECTICUT LIGHT & POWER CO', 'INVESTOR OWNED', 'CT', 1290878, 2.3e10]])], [/tigerweb/, Places(['Danbury'])],
    [/parcels\/from_lat_lng/, { data: { parcel_id: 77 } }],
    [/parcel_sidebar_general_tab/, function (u) { clock += (H.SOURCE_MS - 100) / 4; return /behavior=gen/.test(u) ? side('gen', 'X', 800) : side('load', 'X', 200); }]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n, db)).then(function (r) {
    eq(n.calls.filter(function (c) { return /parcel_sidebar_general_tab/.test(c.url); }).length, 4, 'the first four seasons used the budget; the next four are never sent');
    eq(r.circuits[0].basis, 'gen'); ok(/its charging side did not/.test(r.note), r.note);
    ok(!db.writes.some(function (w) { return /eversource-ct__/.test(w); }), 'a reading the budget cut short is never kept');
  });
});
/* hosting:4 (e) — an older copy read because the current map FAILED is kept an hour, not a week */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['17609', 'SOUTHERN CALIFORNIA EDISON CO', 'INVESTOR OWNED', 'CA', 5e6, 1e11]])], [/tigerweb/, Places(['Irvine'])],
    [/ElectricLoadServingEntities_IOU_POU/, { features: [{ attributes: { Utility: 'Southern California Edison', Acronym: 'SCE', Type: 'IOU', HIFLD_ID: '17609' } }] }],
    [/drpep\.sce\.com/, err('blocked')],
    [/z6hI6KRjKHvhNO0r\/arcgis\/rest\/services\/ICA_Layer\/FeatureServer\/2\/query/, { features: [F({ circuit_name: 'Bardeen', uniform_generation: 3.334, ica_overall_load: '5.09', changed_date: '08/08/2025' }, line(33.6846, -117.8265, 20))] }]]);
  return H.run({ lat: 33.6846, lng: -117.8265, unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.coverage, 'read'); var d = db.docs[H.CACHE + '/' + H.cacheId('sce', 33.6846, -117.8265)];
    ok(d && d.expiresAt === clock + H.STALE_TTL_MS && H.STALE_TTL_MS === 3600000, 'kept an hour, so SCE\'s own map is read again soon');
  });
});
/* hosting:4 (f) — the state's own territory layer did not answer: the answer stands on the rest, is said so, and is never kept */
tests.push(function () {
  var db = fakeDb();
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['963', 'ATLANTIC CITY ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 573000, 1e10]])], [/tigerweb/, Places(['Glassboro'])], [/mapsdep\.nj\.gov/, err('timeout')]]);
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: UNIT }, deps(n, db)).then(function (r) {
    eq(r.territory.partial, true); ok(!db.writes.some(function (w) { return /_territory__/.test(w); }), 'a territory missing the state\'s authority is never kept');
    ok(/The state's own territory layer did not answer/.test(r.note), r.note); eq(r.utility.key, 'ace');
    return UT.at(GLASS[0], GLASS[1], { fetchJson: n.fetchJson }).then(function (t) { eq(t.partial, true); deq(t.failed, ['njdep-territories']); });
  }).then(function () {
    var m = net([[/Electricity_Rates_H3_Res5/, Esri([['963', 'ATLANTIC CITY ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 573000, 1e10]])], [/tigerweb/, err('error')], [/mapsdep\.nj\.gov/, Njdep([[7, 'Atlantic City Electric', 'ACE']])]]);
    return UT.at(GLASS[0], GLASS[1], { fetchJson: m.fetchJson }).then(function (t) { eq(t.partial, true, 'Census places failing is partial too'); deq(t.failed, ['census-places']); });
  }).then(function () {
    var k = net([[/Electricity_Rates_H3_Res5/, Esri([['963', 'ATLANTIC CITY ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 573000, 1e10]])], [/tigerweb/, Places(['Glassboro'])], [/mapsdep\.nj\.gov/, Njdep([[7, 'Atlantic City Electric', 'ACE']])]]);
    return UT.at(GLASS[0], GLASS[1], { fetchJson: k.fetchJson }).then(function (t) { eq(t.partial, false); deq(t.failed, []); });
  });
});
/* hosting:5 — Felton, Delaware (inside New Jersey's padded box): Delaware Electric Cooperative is named by its own name, never as Sussex REC */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['5070', 'DELAWARE ELECTRIC COOPERATIVE', 'COOPERATIVE', 'DE', 106000, 8.5e9], ['5027', 'DELMARVA POWER', 'INVESTOR OWNED', 'DE', 540000, 2.4e10]])],
    [/tigerweb/, Places(['Felton'])], [/mapsdep\.nj\.gov/, { features: [] }]]);
  return H.run({ lat: 39.008, lng: -75.578, unit: UNIT }, deps(n)).then(function (r) {
    /* Since 2026-12-09 Delaware is researched: the co-op has its own entry, which says it publishes tiers and no figure, and hands its own page. */
    eq(r.utility.display, 'Delaware Electric Cooperative'); eq(r.utility.key, 'dec-de'); eq(r.coverage, 'no-public-map');
    eq(r.verify.viewerUrl, 'https://www.delaware.coop/energy-savings-programs/solar-interconnections');
    eq(r.territory.candidates[0].registryKey, 'dec-de'); eq(r.territory.candidates[0].state, 'DE'); eq(r.territory.candidates[0].hosting.verifiedAt, HS.PJM_VERIFIED_AT);
    ok(!/Sussex|sussexrec|34\.5 kV/i.test(JSON.stringify(r)), 'never Sussex REC, its note or its link');
  });
});
/* hosting:7 — at the door: a request with no budget left is never sent (ACE's
   dated service says "moved" only once the whole budget is gone: its web map
   is not asked with nothing left) */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['963', 'ATLANTIC CITY ELECTRIC CO', 'INVESTOR OWNED', 'NJ', 573000, 1e10]])], [/tigerweb/, Places(['Glassboro'])],
    [/mapsdep\.nj\.gov/, Njdep([[7, 'Atlantic City Electric', 'ACE', 'LDC']])],
    [/PHI_Hosting_Capacity10_2_2026/, function () { clock += H.SOURCE_MS; return { error: { code: 400, message: 'Invalid URL' } }; }]]);
  return H.run({ lat: GLASS[0], lng: GLASS[1], unit: UNIT }, deps(n)).then(function (r) {
    ok(!n.calls.some(function (c) { return /sharing\/rest\/content\/items/.test(c.url); }), 'no request is sent with no time left');
    eq(r.utility.key, 'ace');
  });
});
/* hosting:7 — the transport: no time left is no request (never the 8 s default); a little is at least 250 ms */
tests.push(function () {
  var real = global.fetch, sent = 0;
  global.fetch = function (u, o) { sent++; return new Promise(function (res, rej) { o.signal.addEventListener('abort', function () { var e = new Error('aborted'); e.name = 'AbortError'; rej(e); }); }); };
  var t0 = Date.now();
  return H.liveFetchJson('https://x.test/none', { timeoutMs: 0 }).then(function () { throw new Error('should refuse'); }, function (e) {
    eq(sent, 0, 'a request with no budget left is never sent'); eq(e.timeout, true); ok(Date.now() - t0 < 200, 'and nothing waits 8 s');
    var t1 = Date.now();
    return H.liveFetchJson('https://x.test/little', { timeoutMs: 1 }).then(function () { throw new Error('should abort'); }, function (e2) {
      var waited = Date.now() - t1;
      eq(sent, 1); eq(e2.name, 'AbortError'); ok(waited >= 240 && waited < 2000, 'a little time left is at least 250 ms, never 8 s: ' + waited + ' ms');
    });
  }).then(function () {
    var asked = [];
    return UT.at(GLASS[0], GLASS[1], { fetchJson: function (u, o) { asked.push(o.timeoutMs); return Promise.resolve({ features: [] }); }, timeoutMs: 0 }).then(function () {
      ok(asked.length && asked.every(function (ms) { return ms === 0; }), 'the territory never turns timeoutMs 0 into 8 s');
    });
  }).then(function () { global.fetch = real; }, function (e) { global.fetch = real; throw e; });
});

/* ── the door's gate (the same regexes tgridverdict holds for /api/grid-verdict) ── */
var door = read('api/hosting-capacity.js');
ok(/req\.method !== 'POST' && req\.method !== 'GET'/.test(door)); ok(/A\.authenticate\(req\)/.test(door)); ok(/caller\.orgId \|\| caller\.staff/.test(door));
ok(/withCaller\(caller, MODULES, \{ produce: false \}\)/.test(door)); ok(/\['gridatlas', 'siteintel', 'sitefinder', 'compute'\]/.test(door), 'the set /api/grid-atlas asks');
ok(/rateLimit\('hosting:'/.test(door)); ok(/'Cache-Control', 'no-store'/.test(door)); ok(/GV\.judge\(/.test(door), 'the one engine, in-process');
ok(door.indexOf('SMALLEST_OFFER_KW') < 0 && door.indexOf('THIN_SHARE') < 0, 'no verdict rule copied into the door');
ok(door.indexOf('usrsvcs') < 0 && door.indexOf('ComEd_BESS') < 0, 'no ComEd URL pasted in the door');
/* the transport: a bot wall's HTML is `blocked` with no body kept; a 204 is no content; a bad status names only the status */
tests.push(function () {
  var real = global.fetch, answers = [
    { status: 200, ok: true, text: function () { return Promise.resolve('<html><script>incapsula secret-token</script></html>'); } },
    { status: 204, ok: true, text: function () { return Promise.resolve(''); } },
    { status: 502, ok: false, text: function () { return Promise.resolve('{"message":"upstream secret"}'); } }];
  global.fetch = function () { return Promise.resolve(answers.shift()); };
  return H.liveFetchJson('https://x.test/a', { timeoutMs: 1000 }).then(function () { throw new Error('should refuse'); }, function (e) {
    eq(e.blocked, true); ok(String(e.message + JSON.stringify(e)).indexOf('secret') < 0, 'nothing of the body is kept');
    return H.liveFetchJson('https://x.test/b', { timeoutMs: 1000 });
  }).then(function (j) {
    deq(j, { __noContent: true });
    return H.liveFetchJson('https://x.test/c', { timeoutMs: 1000 }).then(function () { throw new Error('should refuse'); }, function (e) {
      eq(e.status, 502); ok(String(e.message + JSON.stringify(e)).indexOf('secret') < 0);
    });
  }).then(function () { global.fetch = real; }, function (e) { global.fetch = real; throw e; });
});
eq(H.MODULES.join(','), 'gridatlas,siteintel,sitefinder,compute'); eq(H.TOTAL_MS, 20000); eq(H.SOURCE_MS, 8000);

/* ── the browser client, in a VM ────────────────────────────────────── */
tests.push(function () {
  var posted = [];
  var ctx = { console: console, Promise: Promise, JSON: JSON, Date: Date,
    firebase: { auth: function () { return { currentUser: { getIdToken: function () { return Promise.resolve('tok'); } } }; } },
    fetch: function (url, opts) { posted.push({ url: url, opts: opts }); return Promise.resolve({ ok: true, json: function () { return Promise.resolve(RESP); } }); } };
  ctx.window = ctx; vm.createContext(ctx);
  var RESP = null;
  vm.runInContext(read('omega-grid-verdict.js'), ctx, { filename: 'omega-grid-verdict.js' });
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4110', 'COMMONWEALTH EDISON CO', 'INVESTOR OWNED', 'IL', 4e6, 6e10]])], [/tigerweb/, Places(['Rockford'])], [new RegExp('^' + comedEsc), COMED]]);
  return H.run({ lat: 42.2711, lng: -89.094, unit: UNIT, substation: { name: 'TSS165', kv: 138, km: 2 } }, deps(n)).then(function (r) {
    RESP = JSON.parse(JSON.stringify(r));
    return ctx.OmegaGridVerdict.hosting({ lat: 42.2711, lng: -89.094, unit: UNIT });
  }).then(function (a) {
    eq(posted[0].url, '/api/hosting-capacity'); eq(posted[0].opts.method, 'POST'); eq(posted[0].opts.headers.Authorization, 'Bearer tok');
    deq(JSON.parse(posted[0].opts.body), { lat: 42.2711, lng: -89.094, unit: UNIT });
    var g = ctx.OmegaGridVerdict.fromHosting(a, 'T');
    deq(Object.keys(g).sort(), ['circuit', 'substation', 'verdict'], 'the same record fields() makes');
    deq(Object.keys(g.substation).sort(), ['chip', 'km', 'kv', 'miles', 'name', 'source', 'state']);
    eq(g.circuit.utility, 'ComEd'); eq(g.circuit.id, 'R6514'); eq(g.circuit.netKw, 4910, 'the record\'s room is the load side\'s'); eq(g.circuit.basis, 'storage'); eq(g.circuit.coverage, 'read'); eq(g.circuit.eiaId, '4110');
    eq(g.circuit.sized, 'load'); eq(g.circuit.publishedKw, 4910); eq(g.circuit.bothKw, 420, 'the both-ways net a record held before'); eq(g.circuit.exportKw, 420); eq(g.circuit['export'], 'full');
    deq(JSON.parse(JSON.stringify(g.circuit.gen)), { kw: 420, leftKw: 420, queuedKw: 0, queue: 'subtract', capKw: null, capBinds: false, band: null });
    ok(/^ComEd's published hosting capacity · ComEd_BESS_Hosting_Capacity_[A-Z]{3}20\d\d layer 75 · refreshed 2026-08-31$/.test(g.circuit.source), 'the source named from the answer');
    eq(g.verdict.key, 'fits'); eq(g.verdict.at, 'T'); eq(g.circuit.at, 'T');
    var s = ctx.OmegaGridVerdict.hostingSummary(a, 'T');
    eq(s.utility.key, 'comed'); eq(s.coverage, 'read'); eq(s.circuit.id, 'R6514'); eq(s.verify.viewerUrl, CS.REFERER); ok(s.note);
    ok(JSON.stringify(s).indexOf('undefined') < 0 && (function walk(o) { for (var k in o) { if (o[k] === undefined) return false; if (o[k] && typeof o[k] === 'object' && !walk(o[k])) return false; } return true; })(s), 'nothing undefined for Firestore');
    eq(ctx.OmegaGridVerdict.fromHosting(null), null);
    var none = ctx.OmegaGridVerdict.fromHosting({ coverage: 'no-public-map', utility: { key: 'aps', display: 'Arizona Public Service' }, verdict: GV.judge({ unit: UNIT }), circuits: [], best: null }, 'T');
    eq(none.circuit, null, 'no circuit, none recorded'); eq(none.verdict.key, 'study');
    return ctx.OmegaGridVerdict.coverage();
  }).then(function () {
    eq(posted[1].url, '/api/hosting-capacity?coverage=1'); eq(posted[1].opts.method, 'GET');
    var client = read('omega-grid-verdict.js');
    ['SMALLEST_OFFER_KW', 'THIN_SHARE', 'maxKm', 'minKv'].forEach(function (t) { ok(client.indexOf(t) < 0, 'no rule in the browser client: ' + t); });
    /* a utility's field is never READ in the browser: the server maps it.
       main's provenance sentence (circuitSourceLine) may name ComEd's
       BESS_HC and Feeder_Q in words, never as a key or a property */
    ['Allowable_PV_kW', 'BESS_HC', 'MAXGENMW_TXT', 'Feeder_Q'].forEach(function (t) {
      ok(!new RegExp('[.\\[]\\s*[\'"]?' + t + '\\b|[\'"]' + t + '[\'"]\\s*[\\]:]|\\b' + t + '\\s*:').test(client), 'no field read in the browser client: ' + t);
    });
    var probe = 'var a = x.BESS_HC; b = y["Feeder_Q"]; c = { MAXGENMW_TXT: 1 };';
    ok(['BESS_HC', 'Feeder_Q', 'MAXGENMW_TXT'].every(function (t) { return new RegExp('[.\\[]\\s*[\'"]?' + t + '\\b|[\'"]' + t + '[\'"]\\s*[\\]:]|\\b' + t + '\\s*:').test(probe); }), 'and the check catches a read, a quoted key and an object key');
  });
});

/* PJM (2026-12-09) — the real door on a fake network, with the figures read live that day */
var ROCK = [39.084, -77.153], WILM = [39.7459, -75.5466], FRED = [39.4143, -77.4105];
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['15270', 'POTOMAC ELECTRIC POWER CO', 'INVESTOR OWNED', 'DC', 949732, 1.7e9]])], [/tigerweb/, Places(['Rockville'])],
    [/PHI_Hosting_Capacity(10_2_2026|_Public)\/FeatureServer\/[01]\/query/, { features: [F({ FeederID: '14860', Substation: 'Rockville', Voltage: 13.8, State: 'MD', Allowable_PV_kW: 12850.880122, Transformer_Large_Gen_HC: 57637.5, Total_Pending_Gen_kW: 27.26, Last_Updated: 1790702051000 }, line(ROCK[0], ROCK[1], 12))] }],
    [/PHI_EV_Load_Serving_Capacity/, { features: [F({ FEEDERID: '14860', Capacity_MW: 3.13 }, line(ROCK[0], ROCK[1], 12))] }]]);
  return H.run({ lat: ROCK[0], lng: ROCK[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'pepco'); eq(r.coverage, 'read'); eq(r.circuits[0].genKw, 12851, 'Rockville 14860: 12,851 kW of generation'); eq(r.circuits[0].publishedKw, 3130, 'a battery is the smaller side: 3.13 MW of EV load'); eq(r.circuits[0].basis, 'storage'); eq(r.circuits[0].queuedKw, 27);
    eq(r.verdict.verdict.key, 'fits', 'a 250 kW unit on 3,130 kW');
    ok(!n.calls.some(function (c) { return /PHI_Restrictions/.test(c.url); }), 'no restriction is asked for Pepco: PHI publishes none for it');
    ok(!n.calls.some(function (c) { return /FeatureServer\/[2-5]\/query/.test(c.url) && /PHI_Hosting/.test(c.url); }), 'only Pepco\'s own layers are read');
  });
});
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['5027', 'DELMARVA POWER', 'INVESTOR OWNED', 'DE', 554699, 2.4e10]])], [/tigerweb/, Places(['Wilmington'])], [/mapsdep\.nj\.gov/, { features: [] }],
    [/PHI_Restrictions_(10_23_26|Public)\/FeatureServer\/0\/query/, { features: [F({ FEEDERID: 'DE0100', Restriction_kW: 0, Restriction_Category: 'A' }, line(WILM[0], WILM[1], 9))] }],
    [/PHI_Hosting_Capacity(10_2_2026|_Public)\/FeatureServer\/[23]\/query/, { features: [F({ FeederID: 'DE0100', Substation: 'CHRISTIANA', Voltage: 12, State: 'DE', Allowable_PV_kW: 6655.934, Transformer_Large_Gen_HC: 26523.8, Total_Pending_Gen_kW: 0 }, line(WILM[0], WILM[1], 9))] }],
    [/PHI_EV_Load_Serving_Capacity/, { features: [F({ FEEDERID: 'DE0100', Capacity_MW: 2.9 }, line(WILM[0], WILM[1], 9))] }]]);
  return H.run({ lat: WILM[0], lng: WILM[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'delmarva', 'Wilmington is inside New Jersey\'s padded box, and Delmarva by its EIA id');
    eq(r.circuits[0].publishedKw, 0, 'a Delmarva feeder restricted to 0 kW reads 0, never 6,656');
    /* A battery is judged on the load side (2026-12-29): 2,900 kW here. The restriction is never dropped: the
       generation side is held to 0 kW by it and says so, the fit is a condition (amber, never a clean fit), and
       the words ask the utility whether its restriction also holds a battery that does not export */
    eq(r.verdict.circuit.netKw, 2900); eq(r.verdict.circuit.both.netKw, 0); eq(r.verdict.circuit.exportKw, 0); eq(r.verdict.circuit['export'], 'none');
    eq(r.verdict.verdict.key, 'fits'); eq(r.verdict.verdict.caution, true, 'never a clean fit on a restricted feeder');
    ok(/The generation side has no room \(6,656 kW published, none queued, held to 0 kW by the utility's restriction on new DER\)/.test(r.verdict.verdict.say) && /ask it whether it also holds a battery that does not export\.$/.test(r.verdict.verdict.say), r.verdict.verdict.say);
    ok(/restricted to 0 kW of new DER/.test(JSON.stringify(r.circuits[0].notes)), JSON.stringify(r.circuits[0].notes));
  });
});
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['15263', 'THE POTOMAC EDISON COMPANY', 'INVESTOR OWNED', 'PA', 448509, 1.9e10]])], [/tigerweb/, Places(['Frederick'])],
    [/Hosting_Capacity_MD_WFL1\/FeatureServer\/1\/query/, { features: [F({ FEEDER: 'FREDERICK A # CARROLL STREET ', FEEDER_VOLTAGE: 12.47, LF_HOSTING_CAPACIT: 2.28, RATED_CAP_GEN: 0.03, IN_SERVICE_GEN: 0.117, LF_HOST_CAP_CAUSE: 'Ground Fault Overvoltage 3V0', INSERT_DATE: 1795440546000 },
      { rings: [[[FRED[1] - 0.002, FRED[0] - 0.002], [FRED[1] + 0.002, FRED[0] - 0.002], [FRED[1] + 0.002, FRED[0] + 0.002], [FRED[1] - 0.002, FRED[0] + 0.002], [FRED[1] - 0.002, FRED[0] - 0.002]]] })] }]]);
  return H.run({ lat: FRED[0], lng: FRED[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'potomac-edison', 'the national layer tags Potomac Edison "PA"; its EIA id still decides');
    eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 2280, 'Carroll Street: 2.28 MW'); eq(r.circuits[0].queuedKw, 30); eq(r.circuits[0].substation, 'FREDERICK A');
    ok(JSON.stringify(r.circuits[0]).indexOf('3V0') >= 0, 'the limiting factor rides with the figure'); eq(r.circuits[0].refreshed, '2026-11-23');
  });
});

/* ── PJM second pass at the door (2026-12-09) ── */
/* PSE&G, New Brunswick: both sides answer from the republished services; nothing is left half-read */
tests.push(function () {
  var NB = [40.4862, -74.4518];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['15477', 'PUBLIC SERVICE ELECTRIC & GAS CO', 'INVESTOR OWNED', 'NJ', 2300000, 1e10]])], [/tigerweb/, Places(['New Brunswick'])],
    [/NM_HCM_GenerationCapacity\/FeatureServer\/1\/query/, { features: [F({ VVT_VOLTAGE: '13kV', circuittype: null, circuitavailability: 4572.5, stationavailability: 11439.21, TotalAvailabilitySymbol: 4572.5, PendingSolar: 54, Data_AsOf: 1796026329000 }, pt(NB[0], NB[1], 12))] }],
    [/NM_HCM_LOAD_EVCapacity\/FeatureServer\/1\/query/, { features: [F({ voltage: '13kV', capacity_remaining: 1270, Data_AsOf: 1795616999000 }, pt(NB[0], NB[1], 12))] }]]);
  return H.run({ lat: NB[0], lng: NB[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'pseg'); eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 1270, 'min(4,573 out, 1,270 in)'); eq(r.circuits[0].queueNetted, true);
    ok(!r.sideUnanswered, 'no side is left unanswered'); ok(!n.calls.some(function (c) { return /NM_HCM_ServicePoints/.test(c.url); }), 'the closed service is never asked');
  });
});
/* AEP Ohio, Gahanna: AEP's one grid, asked for Ohio's cells only */
tests.push(function () {
  var GA = [40.0192, -82.8793];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['14006', 'OHIO POWER CO', 'INVESTOR OWNED', 'OH', 1500000, 6e10]])], [/tigerweb/, Places(['Gahanna'])],
    [/PROD_MI_HC_GRID\/FeatureServer\/1\/query/, { features: [F({ SUBSTATION: 'BEXLEY', CIRCUITID: '0001009', CIRCUITVOLTAGE: '13.20 kV', PHASING: 'ABC', HCGEN: 1929.6000000000001, ICMAX_CON_GEN: 'Abnormal Voltages', DER_QUEUED_CAPACITY: 5.22, LAST_REFRESH_DATE: '05-27-2026-16:36' }, ring(GA[0], GA[1], 150))] }],
    [/PROD_MI_HC_GRID\/FeatureServer\/0\/query/, { features: [F({ SUBSTATION: 'BEXLEY', CIRCUITID: '0001009', CIRCUITVOLTAGE: '13.20 kV', HCLOAD: 1985.8, ICMAX_CON_LOAD: 'Abnormal Voltages', LAST_REFRESH_DATE: '05-27-2026-16:36' }, ring(GA[0], GA[1], 150))] }]]);
  return H.run({ lat: GA[0], lng: GA[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'aep-ohio'); eq(r.coverage, 'read'); eq(r.circuits[0].id, '0001009'); eq(r.circuits[0].publishedKw, 1930); eq(r.circuits[0].queuedKw, null);
    var asked = n.calls.filter(function (c) { return /PROD_MI_HC_GRID/.test(c.url); });
    ok(asked.length && asked.every(function (c) { return decodeURIComponent(c.url).indexOf("where=STATE_ABBR = 'OH'") >= 0; }), 'every read carries Ohio\'s filter');
  });
});
/* I&M in Indiana: the same company, and only Michigan is mapped: no cell, never a zero */
tests.push(function () {
  var FW = [41.0793, -85.1394];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['9324', 'INDIANA MICHIGAN POWER CO', 'INVESTOR OWNED', 'IN', 600000, 2e10]])], [/tigerweb/, Places(['Fort Wayne'])]]);
  return H.run({ lat: FW[0], lng: FW[1], unit: UNIT }, deps(n)).then(function (r) {
    /* 2026-12-10: it read "no circuit within 150 m … unmapped sections read this way" after six empty queries */
    eq(r.utility.key, 'im'); eq(r.coverage, 'no-public-map', 'Fort Wayne: I&M publishes nothing for Indiana'); eq(r.circuits.length, 0);
    ok(/publishes hosting capacity for Michigan only/.test(r.note) && /no published figure for an Indiana site/.test(r.note), r.note);
    eq(n.calls.filter(function (c) { return /PROD_MI_HC_GRID/.test(c.url); }).length, 0, 'Michigan\'s cells are not asked about an Indiana point');
    ok(r.verify && /indianamichiganpower/.test(r.verify.viewerUrl), 'its own page is still the link');
  });
});
/* I&M in Michigan: both national territory copies leave it out (read live
   2026-12-10 at Benton Harbor: Midwest Energy Cooperative and the City of
   Niles), so its map was never asked in the one state it covers */
tests.push(function () {
  var BH = [42.1167, -86.4542];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['13604', 'CITY OF NILES - (MI)', 'MUNICIPAL', 'MI', 8000, 1e8], ['12377', 'MIDWEST ENERGY COOPERATIVE', 'COOPERATIVE', 'MI', 36000, 9e9]])], [/tigerweb/, Places(['Benton Harbor'])],
    [/PROD_MI_HC_GRID\/FeatureServer\/1\/query/, { features: [F({ SUBSTATION: 'MAIN STREET', CIRCUITID: '4091421', CIRCUITVOLTAGE: '12.47 kV', PHASING: 'ABC', HCGEN: 6763.2, ICMAX_CON_GEN: 'Abnormal Voltages', DER_QUEUED_CAPACITY: 0, LAST_REFRESH_DATE: '06-01-2026-14:49' }, ring(BH[0], BH[1], 150))] }],
    [/PROD_MI_HC_GRID\/FeatureServer\/0\/query/, { features: [F({ SUBSTATION: 'MAIN STREET', CIRCUITID: '4091421', CIRCUITVOLTAGE: '12.47 kV', HCLOAD: 5843.6, ICMAX_CON_LOAD: 'Thermal Loading', LAST_REFRESH_DATE: '06-01-2026-14:49' }, ring(BH[0], BH[1], 150))] }]]);
  return H.run({ lat: BH[0], lng: BH[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'im', 'Benton Harbor is asked of I&M'); eq(r.coverage, 'read'); eq(r.circuits[0].id, '4091421'); eq(r.circuits[0].genKw, 6763); eq(r.circuits[0].loadKw, 5844); eq(r.circuits[0].publishedKw, 5844);
    eq(r.territory.confident, false, 'the co-op the territory map names has no map to rule it out');
    ok(/also name Midwest Energy Cooperative here; confirm the utility with a bill/.test(r.note), r.note);
    ok(r.territory.candidates.some(function (c) { return c.registryKey === 'im' && /leaves Indiana Michigan Power out of Michigan/.test(c.why || ''); }), 'and the candidate says why it is there');
  });
});
/* Wyandotte's national polygon covers downtown Detroit, Dearborn and Livonia (read live 2026-12-10): a stand-in, weak outside the city itself */
tests.push(function () {
  var rows = Esri([['21048', 'WYANDOTTE MUNICIPAL SERV COMM', 'MUNICIPAL', 'MI', 12000, 4e9], ['5109', 'DTE ELECTRIC COMPANY', 'INVESTOR OWNED', 'MI', 2200000, 2e10]]);
  var det = net([[/Electricity_Rates_H3_Res5/, rows], [/tigerweb/, Places(['Detroit'])]]), wy = net([[/Electricity_Rates_H3_Res5/, rows], [/tigerweb/, Places(['Wyandotte'])]]);
  return UT.at(42.3528, -83.0625, { fetchJson: det.fetchJson }).then(function (t) {
    var w = t.candidates.filter(function (c) { return c.eiaId === '21048'; })[0];
    ok(w && w.weak, 'in Detroit, Wyandotte\'s polygon names nobody'); eq(t.confident, true, 'so DTE is the utility'); eq(t.candidates[0].registryKey, 'dte');
    return UT.at(42.2142, -83.1499, { fetchJson: wy.fetchJson });
  }).then(function (t) {
    var w = t.candidates.filter(function (c) { return c.eiaId === '21048'; })[0];
    ok(w && !w.weak, 'inside Wyandotte it stays a candidate'); eq(t.confident, false);
  });
});
/* West Virginia's two stand-ins (read live 2026-12-10): Black Diamond Power's county-sized polygon named it at Kanawha Boulevard in
   Charleston and in Beckley, and Hagerstown's city utility was named in Martinsburg, another state */
tests.push(function () {
  var wv = Esri([['1764', 'BLACK DIAMOND POWER CO', 'INVESTOR OWNED', 'WV', 4000, 5e9], ['733', 'APPALACHIAN POWER CO', 'INVESTOR OWNED', 'WV', 400000, 4e10]]);
  var pan = Esri([['7908', 'HAGERSTOWN LIGHT DEPARTMENT', 'MUNICIPAL', 'MD', 17000, 3e9], ['15263', 'THE POTOMAC EDISON COMPANY', 'INVESTOR OWNED', 'WV', 150000, 2e10]]);
  var ch = net([[/Electricity_Rates_H3_Res5/, wv], [/tigerweb/, Places(['Charleston'])]]), mb = net([[/Electricity_Rates_H3_Res5/, pan], [/tigerweb/, Places(['Martinsburg'])]]),
    hg = net([[/Electricity_Rates_H3_Res5/, pan], [/tigerweb/, Places(['Hagerstown'])]]);
  return UT.at(38.3498, -81.6326, { fetchJson: ch.fetchJson }).then(function (t) {
    var b = t.candidates.filter(function (c) { return c.eiaId === '1764'; })[0];
    ok(b && b.weak, 'in Charleston, Black Diamond\'s polygon names nobody'); eq(t.confident, true, 'so Appalachian Power is the utility'); eq(t.candidates[0].registryKey, 'appalachian');
    return UT.at(39.4562, -77.9639, { fetchJson: mb.fetchJson });
  }).then(function (t) {
    var h = t.candidates.filter(function (c) { return c.eiaId === '7908'; })[0];
    ok(h && h.weak, 'in Martinsburg, Hagerstown\'s polygon names nobody'); eq(t.candidates[0].eiaId, '15263', 'Potomac Edison is first');
    return UT.at(39.6418, -77.7200, { fetchJson: hg.fetchJson });
  }).then(function (t) {
    var h = t.candidates.filter(function (c) { return c.eiaId === '7908'; })[0];
    ok(h && !h.weak, 'inside Hagerstown it stays a candidate');
  });
});
/* the gap is Michigan's corner only: an Ohio point, and a Michigan point outside the box, gain nothing */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['4254', 'CONSUMERS ENERGY CO', 'INVESTOR OWNED', 'MI', 1800000, 9e10]])], [/tigerweb/, Places(['Lansing'])]]);
  return UT.at(42.7325, -84.5555, { fetchJson: n.fetchJson }).then(function (t) {
    ok(!t.candidates.some(function (c) { return c.registryKey === 'im'; }), 'Lansing does not gain I&M');
    eq(UT.GAPS.length, 1); eq(UT.GAPS[0].utility.eiaId, '9324');
  });
});
/* Duke Energy Carolinas, Matthews: a range, judged at its low end; generation only */
tests.push(function () {
  var MT = [35.1168, -80.7237];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['5416', 'DUKE ENERGY CAROLINAS, LLC', 'INVESTOR OWNED', 'NC', 2800000, 6e10]])], [/tigerweb/, Places(['Matthews'])],
    [/Carolinas_Generation_Map_Nov_2026\/FeatureServer\/0\/query/, { features: [F({ circuit_ids_v: '01102409, 01102412, 01212401', circuit_names: 'Matthews Ret 2409, Matthews Ret 2412, Morning Star Tie 2401', substation_names: 'MATTHEWS RET, MORNING STAR TIE', circuit_voltage_class: '25',
      min_generation_v: 3600, max_generation_v: 9900, gen_in_queue: 1182, substation_bank_generation_capacity: 30000, create_dttm_v: '2026-11-11T17:42:48.954951' }, ring(MT[0], MT[1], 150))] }]]);
  return H.run({ lat: MT[0], lng: MT[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'duke-carolinas'); eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 3600); eq(r.circuits[0].band.maxKw, 9900);
    ok(/generation \(export\) only/.test(r.note), r.note);
  });
});
/* Dominion at the door: the range at the point, asked without geometry, kept under the point (no feeder is named) */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19876', 'VIRGINIA ELECTRIC & POWER CO', 'INVESTOR OWNED', 'VA', 2700000, 8e10]])], [/tigerweb/, Places(['Richmond'])],
    [/Primary_Hosting_Capacity_Available_EB\/FeatureServer\/6\/query/, { features: [F({ LIMIT_VAL: 16, Line_Voltage: 19920 }), F({ LIMIT_VAL: 4, Line_Voltage: 19920 })] }]]);
  return H.run({ lat: 37.5407, lng: -77.4360, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'dominion'); eq(r.coverage, 'read'); eq(r.circuits.length, 1); eq(r.circuits[0].publishedKw, 1000, '"Up to 4 MW", the lower of the two ranges, at its low end');
    eq(r.circuits[0].basis, 'gen'); eq(r.circuits[0].ledgerId, 'dominion:@37.541,-77.436', 'keyed by the point: every Dominion listing is not one circuit');
    ok(/generation \(export\) only/.test(r.note), r.note); eq(r.source.addressResolved, false);
    ok(r.circuits[0].notes.some(function (x) { return /a line passes within about 60 m of this point; its exact distance is not read/.test(x); }), r.circuits[0].notes.join(' | '));
    var asked = n.calls.filter(function (c) { return /DmE6Z8jKWf8lv84J/.test(c.url); });
    eq(asked.length, 1, 'one point lookup'); ok(/returnGeometry=false/.test(asked[0].url), 'attributes only: ' + asked[0].url);
  });
});
/* no line within any radius: not a zero */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['19876', 'VIRGINIA ELECTRIC & POWER CO', 'INVESTOR OWNED', 'VA', 2700000, 8e10]])], [/tigerweb/, Places(['Richmond'])]]);
  return H.run({ lat: 37.5407, lng: -77.4360, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'dominion'); eq(r.coverage, 'none-here'); ok(/it is not a zero/.test(r.note), r.note);
    eq(n.calls.filter(function (c) { return /DmE6Z8jKWf8lv84J/.test(c.url); }).length, 3, 'asked at 60, 150 and 400 m');
  });
});
/* BGE at the door: the block's range, the load side beside it, the restricted feeders asked, keyed by BGE's own block name */
tests.push(function () {
  var B = [39.2904, -76.6122];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['1167', 'BALTIMORE GAS & ELECTRIC CO', 'INVESTOR OWNED', 'MD', 1300000, 6e9]])], [/tigerweb/, Places(['Baltimore'])],
    [/BGE_HOSTING_CAPACITY_AGOL\/FeatureServer\/42\/query/, { features: [F({ Map_Name: 'T1', Count_: 10, Min_Hosting_Capacity_Remaining_kW: 4000, Max_Hosting_Capacity_Remaining_kW: 9000 }, ring(B[0], B[1], 50))] }],
    [/BGE_EV_Load_Capacity\/FeatureServer\/1\/query/, { features: [F({ MAP_NAME: 'S1', Min_FEEDER_AVAIL_CAP_MW_MIN: 1.5, Max_FEEDER_AVAIL_CAP_MW_MIN: 6 }, ring(B[0], B[1], 200))] }]]);
  return H.run({ lat: B[0], lng: B[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'bge'); eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 1500); eq(r.circuits[0].basis, 'storage'); eq(r.circuits[0].ledgerId, 'bge:T1', 'keyed by BGE\'s own block');
    var rf = n.calls.filter(function (c) { return /BGE_Restricted_Feeders/.test(c.url); });
    eq(rf.length, 1, 'the restricted feeders are asked'); ok(/returnGeometry=false/.test(rf[0].url));
    ok(LCB.storable(r), 'kept'); var rd = LCB.reading(r, '2026-12-10T12:00:00.000Z');
    eq(rd.circuit.name, 'BGE grid block T1'); deq(rd.circuit.band, { lo: 1500, hi: 6000, t: '1,500 kW to 6,000 kW across this grid cell' }, 'the reading keeps the block\'s name and its range');
  });
});
/* PECO at the door: the minor quad; where none is drawn, the major quad, said to be one */
tests.push(function () {
  var P = [39.9526, -75.1652];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['14940', 'PECO ENERGY CO', 'INVESTOR OWNED', 'PA', 1700000, 5e9]])], [/tigerweb/, Places(['Philadelphia'])],
    [/PECO_Available_Distribution_Capacity_Map\/FeatureServer\/1\/query/, { features: [F({ GRID_NAME: 'Q1', NET_AVAILABLE_CAPACITY: 2.5 }, ring(P[0], P[1], 60))] }]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'peco'); eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 2500); eq(r.circuits[0].basis, 'load'); eq(r.circuits[0].ledgerId, 'peco:Q1');
    ok(/load \(charging\) only/.test(r.note), r.note);
    ok(!n.calls.some(function (c) { return /PECO_Available_Distribution_Capacity_Map\/FeatureServer\/0\//.test(c.url); }), 'the major quad is not asked when the minor quad answers');
  });
});
tests.push(function () {
  var P = [39.9526, -75.1652];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['14940', 'PECO ENERGY CO', 'INVESTOR OWNED', 'PA', 1700000, 5e9]])], [/tigerweb/, Places(['Philadelphia'])],
    [/PECO_Available_Distribution_Capacity_Map\/FeatureServer\/0\/query/, { features: [F({ MAJOR: 'M1', NET_AVAILABLE_CAPACITY: 6 }, ring(P[0], P[1], 800))] }]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'peco'); eq(r.coverage, 'read'); eq(r.circuits[0].publishedKw, 6000); eq(r.circuits[0].ledgerId, 'peco:M1');
    ok(r.circuits[0].notes.some(function (x) { return /no minor quad is drawn at this point/.test(x); }));
  });
});
/* Nashville (a TVA local power company) and Appalachian Power in West Virginia: said plainly, nothing asked */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['13216', 'NASHVILLE ELECTRIC SERVICE', 'MUNICIPAL', 'TN', 430000, 2e9]])], [/tigerweb/, Places(['Nashville-Davidson'])]]);
  return H.run({ lat: 36.1627, lng: -86.7816, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'tn-lpcs'); eq(r.coverage, 'no-public-map'); ok(/local power compan/.test(r.note), r.note);
  });
});
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['733', 'APPALACHIAN POWER CO', 'INVESTOR OWNED', 'VA', 950000, 9e10]])], [/tigerweb/, Places(['Charleston'])]]);
  return H.run({ lat: 38.3498, lng: -81.6326, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.utility.key, 'appalachian', 'the national layer tags Appalachian Power "VA"; in Charleston, West Virginia its EIA id still decides'); eq(r.coverage, 'no-public-map');
  });
});

/* A TRANSMISSION STATION WHERE NO CIRCUIT MAP EXISTS (2026-12-10, Tommy: "i dont see the wv data yet ... if its not a direct
   feed from the utility it needs to let us know"). AEP's public transmission service carries a load hosting limit per bus;
   the door reads the nearest station BESIDE an answer that has no circuit figure. Made-up rows in AEP's field names. */
var TX = /Transmission_Capacity_Data\/FeatureServer\/0\/query/;
function bus(name, kv, mw, lat, lng, st, lt) { return { attributes: { Station_Name: name, Bus_KV: kv, Station_Load_Hosting_Limit__MW_: mw, Limit_Type: lt || 'Thermal', STATE: st || 'WV', Lat: lat, Long: lng } }; }
tests.push(function () {
  var S = HS.STATIONS['aep-tx'], P = [38.3498, -81.6326];
  ok(S && /^https:\/\/services\.arcgis\.com\//.test(S.url) && S.termsNote && S.terms === 'review' && S.verifiedAt === '2026-12-10' && /^https:\/\//.test(S.viewerUrl));
  HS.ENTRIES.forEach(function (e) { if (e.station) { ok(HS.STATIONS[e.station], e.key + ' names a station source the registry holds'); eq(e.holding, 'AEP', e.key + ': only AEP\'s companies read AEP\'s stations'); } });
  deq(HS.ENTRIES.filter(function (e) { return e.station; }).map(function (e) { return e.key; }).sort(), ['appalachian', 'im', 'kentucky-power', 'kingsport-power', 'wheeling-power']);
  ok(!HS.byKey('mon-power').station && !HS.byKey('aep-ohio').station, 'Mon Power is FirstEnergy\'s; AEP Ohio has its own circuit map');
  var q = HS.stationQuery(S, P[0], P[1]);
  ok(/geometry=-81\.6326%2C38\.3498/.test(q) && /distance=40&units=esriSRUnit_Kilometer/.test(q) && /returnGeometry=false/.test(q) && /outSR=4326/.test(q), 'one point lookup, the stations in reach, never the whole layer: ' + q);
  /* buses are grouped by station; the nearest station answers; a row with no position or no figure is not a station */
  var body = { features: [bus('FAR', 138, 300, 38.60, -81.63), bus('NEAR', 138, 81.44, 38.36, -81.63), bus('NEAR', 345, 81.44, 38.36, -81.63, 'WV', 'Low Voltage'), bus('NOWHERE', 138, 50, null, null), bus('NOFIG', 138, null, 38.35, -81.63)] };
  var st = HS.stationsFrom(S, body, P[0], P[1]);
  eq(st.name, 'NEAR'); deq(st.kv, [138, 345]); eq(st.loadMw, 81.4); eq(st.limitType, 'Thermal, Low Voltage'); eq(st.count, 2); eq(st.state, 'WV'); ok(st.km > 1 && st.km < 1.3, String(st.km)); eq(st.published, '2026-10-13');
  eq(HS.stationsFrom(S, { features: [] }, P[0], P[1]), null); eq(HS.stationsFrom(S, null, P[0], P[1]), null);
  eq(HS.stationsFrom(S, { features: [bus('BEYOND', 138, 10, 39.5, -81.63)] }, P[0], P[1]), null, 'past its reach is no station');
  eq(HS.stationWords(S, st, 'Appalachian Power'), 'No circuit figure is published here. The nearest AEP transmission station is NEAR (138/345 kV), about 0.7 miles away: AEP publishes a load hosting limit of 81.4 MW there (2026-10-13). This is a transmission station, not the distribution circuit at this address; it is a load figure, not a battery or export figure; and nothing says this site is served from it. Verify with Appalachian Power.');
  /* the door: Charleston, West Virginia */
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['733', 'APPALACHIAN POWER CO', 'INVESTOR OWNED', 'VA', 950000, 9e10]])], [/tigerweb/, Places(['Charleston'])], [TX, body]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'no-public-map', 'the answer is still "no circuit map": a station is never a circuit'); eq(r.circuits.length, 0); eq(r.best, null);
    eq(r.station.name, 'NEAR'); eq(r.station.loadMw, 81.4); eq(r.station.utility, 'AEP'); eq(r.station.servingUtility, 'Appalachian Power'); ok(/^https:\/\//.test(r.station.viewerUrl));
    ok(/Verify with Appalachian Power\.$/.test(r.station.note), r.station.note);
    ok(r.tried.some(function (t) { return t.source === 'aep-tx' && t.outcome === 'station'; }), 'and the request log says it was asked');
    eq(n.calls.filter(function (c) { return TX.test(c.url); }).length, 1, 'once');
  });
});
/* the station service down, or nothing in reach: the answer stands without it and says what happened */
tests.push(function () {
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['733', 'APPALACHIAN POWER CO', 'INVESTOR OWNED', 'VA', 950000, 9e10]])], [/tigerweb/, Places(['Charleston'])], [TX, { error: { code: 400, message: 'Cannot perform query.' } }]]);
  return H.run({ lat: 38.3498, lng: -81.6326, unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'no-public-map'); eq(r.station, undefined); ok(r.tried.some(function (t) { return t.source === 'aep-tx' && t.outcome === 'service error'; }));
    var n2 = net([[/Electricity_Rates_H3_Res5/, Esri([['733', 'APPALACHIAN POWER CO', 'INVESTOR OWNED', 'VA', 950000, 9e10]])], [/tigerweb/, Places(['Charleston'])]]);
    return H.run({ lat: 38.3498, lng: -81.6326, unit: UNIT }, deps(n2)).then(function (r2) {
      eq(r2.station, undefined); ok(r2.tried.some(function (t) { return t.source === 'aep-tx' && t.outcome === 'none in reach'; }));
    });
  });
});
/* never asked where a circuit figure was read (PECO), nor for a utility that is not AEP's (Nashville) */
tests.push(function () {
  var P = [39.9526, -75.1652];
  var n = net([[/Electricity_Rates_H3_Res5/, Esri([['14940', 'PECO ENERGY CO', 'INVESTOR OWNED', 'PA', 1700000, 5e9]])], [/tigerweb/, Places(['Philadelphia'])],
    [/PECO_Available_Distribution_Capacity_Map\/FeatureServer\/1\/query/, { features: [F({ GRID_NAME: 'Q1', NET_AVAILABLE_CAPACITY: 2.5 }, ring(P[0], P[1], 60))] }], [TX, { features: [bus('X', 138, 10, P[0], P[1])] }]]);
  return H.run({ lat: P[0], lng: P[1], unit: UNIT }, deps(n)).then(function (r) {
    eq(r.coverage, 'read'); eq(r.station, undefined); ok(!n.calls.some(function (c) { return TX.test(c.url); }), 'a circuit was read: no station is asked');
    var n2 = net([[/Electricity_Rates_H3_Res5/, Esri([['13216', 'NASHVILLE ELECTRIC SERVICE', 'MUNICIPAL', 'TN', 430000, 2e9]])], [/tigerweb/, Places(['Nashville-Davidson'])], [TX, { features: [bus('X', 138, 10, 36.1627, -86.7816, 'TN')] }]]);
    return H.run({ lat: 36.1627, lng: -86.7816, unit: UNIT }, deps(n2)).then(function (r2) {
      eq(r2.station, undefined); ok(!n2.calls.some(function (c) { return TX.test(c.url); }), 'Nashville is not AEP\'s: its stations are not asked');
    });
  });
});

/* run in order */
tests.reduce(function (p, t) { return p.then(t); }, Promise.resolve()).then(function () {
  console.log('thostingsources: ' + count + ' assertions passed');
}).catch(function (e) { console.error(e); process.exit(1); });
