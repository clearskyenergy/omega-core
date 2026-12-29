/* /api/land-sites — a tenant's Site Finder CRM, read for ClearSky's Landman.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var assert = require('assert'), path = require('path');
var ROOT = path.join(__dirname, '..', '..'), FD = require(path.join(ROOT, 'scripts', '_lib', 'firestore-double'));
var n = 0; function ok(c, m) { assert.ok(c, m); n++; } function eq(a, b, m) { assert.deepStrictEqual(a, b, m); n++; }
var DB = new FD.DB(), AUTH = { uid: 't', email: 'tom@clearsky-usa.com', staff: true };
function httpError(st, m) { var e = new Error(m); e.status = st; return e; }
FD.mock('../api/_lib/admin.js', { handler: function (fn) { return fn; }, httpError: httpError,
  authenticate: function () { return Promise.resolve(AUTH && Object.assign({}, AUTH)); }, db: function () { return DB; } });
var api = require(path.join(ROOT, 'api', 'land-sites.js'));
function call(org, method) { return api({ method: method || 'GET', headers: {}, query: { org: org } }, {}); }
async function refused(fn, status, why) { try { await fn(); assert.fail('expected ' + status + ': ' + why); } catch (e) { eq(e.status, status, why + ' → ' + e.message); } }
DB.seed('omega_orgs/ten.example', { name: 'Ten Co', status: 'active' });
DB.seed('omega_orgs/other.example', { name: 'Other' });
DB.seed('sites/ten.example__a', { orgId: 'ten.example', siteId: 'a', saved: true, address: '1 Main St, Elgin, IL 60120', lat: 42, lon: -88, pin: '06-30', ownerName: 'Acme LLC', ownerPhone: '555',
  utility: 'ComEd', feeder: 'W109', size: { kw: 5000, kwh: 20000 }, crm: { stage: 'dev', steps: { owner: { at: 5, by: 'x@ten.example' } } }, assignedTo: { email: 'ana@ten.example', name: 'Ana' },
  repEmail: 'rep@ten.example', updatedAt: 10, notes: 'private note', activity: [{ at: 1, text: 'secret' }], lastSale: { price: 1 } });
DB.seed('sites/ten.example__b', { orgId: 'ten.example', siteId: 'b', saved: true, address: '2 Main St', updatedAt: 20 });
DB.seed('sites/ten.example__gone', { orgId: 'ten.example', siteId: 'gone', saved: false, address: 'Unstarred', updatedAt: 30 });
DB.seed('sites/other.example__z', { orgId: 'other.example', siteId: 'z', saved: true, address: 'Not theirs', updatedAt: 40 });
(async function () {
  var r = await call('Ten.Example');
  eq(r.sites.map(function (s) { return s.id; }), ['ten.example__b', 'ten.example__a'], 'the tenant\u2019s starred sites, newest first; never another tenant\u2019s, never an unstarred one');
  var a = r.sites[1];
  eq([a.address, a.apn, a.owner, a.utility, a.feeder, a.kw, a.kwh, a.assignee, a.lat, a.lon], ['1 Main St, Elgin, IL 60120', '06-30', 'Acme LLC', 'ComEd', 'W109', 5000, 20000, 'Ana', 42, -88]);
  eq([a.street, a.cityStateZip, a.mw, a.mwh], ['1 Main St', 'Elgin, IL 60120', '5', '20'], 'the form\u2019s starting values: the address as a contract prints it, the size in MW');
  eq([r.sites[0].street, r.sites[0].cityStateZip, r.sites[0].mw], ['2 Main St', '', ''], 'an address with no city and state is left whole; no size is no figure');
  ok(a.stage === 'dev' && a.total === 13 && a.done >= 1 && typeof a.next === 'string', 'where it stands is the one pipeline\u2019s reading');
  ok(!/private note|secret|lastSale/.test(JSON.stringify(r)), 'notes, the log and the rest of the record do not cross');
  eq(r.name, 'Ten Co'); ok(r.stages.length === 6, 'with the pipeline\u2019s own stages');
  var before = JSON.stringify(DB.data.get('sites/ten.example__a'));
  await call('ten.example'); eq(JSON.stringify(DB.data.get('sites/ten.example__a')), before, 'reading writes nothing');
  await refused(function () { return call('nobody.example'); }, 404, 'a workspace that does not exist');
  await refused(function () { return call(''); }, 400, 'no org'); await refused(function () { return call('../x'); }, 400, 'not an org id');
  await refused(function () { return call('ten.example', 'POST'); }, 405, 'read-only');
  AUTH = { uid: 'u', email: 'ana@ten.example', orgId: 'ten.example', staff: false };
  await refused(function () { return call('ten.example'); }, 403, 'the tenant\u2019s own person is not staff');
  AUTH = { uid: 'u', email: 'x@clearsky-usa.com', role: 'staff' };
  await refused(function () { return call('ten.example'); }, 403, 'an old role claim is not staff: caller.staff decides');
  console.log('tlandsites: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
