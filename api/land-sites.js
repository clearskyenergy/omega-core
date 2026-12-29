/* ═══════════════════════════════════════════════════════════════════
   /api/land-sites — one tenant's Site Finder CRM, for ClearSky's Landman
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Mission Control's Landman tab works a tenant's sites toward a site host
   agreement. The sites are the tenant's own tracker: the starred sites of
   its Site Finder (`sites/`, omega-site-saves.js), read here and never
   written. Where a site stands is the ONE pipeline's word
   (omega-site-pipeline.js `view`), never a second reading of it.

   GET ?org=<orgId>
   · ClearSky staff only (a verified @clearsky-usa.com address, `caller.staff`);
   · read-only: no site, stage or log is touched from here;
   · the answer is built key by key. A row carries what a lease needs (where
     the site is, whose it is, its utility and battery size, where it stands)
     and nothing else of the record.
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
var A = require('./_lib/admin');
var P = require('../omega-site-pipeline.js');

var MAX = 500;
function lower(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
function str(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 200); }
function num(v) { var x = Number(v); return v == null || v === '' || !isFinite(x) ? null : x; }

/* The street and "City, ST ZIP" of a one-line address, as a contract prints them. An address with no such
   ending is left whole as the street; nothing is guessed. */
function split(addr) {
  var m = /^(.*?),\s*([^,]+,\s*[A-Za-z]{2}(?:\s+\d{5}(?:-\d{4})?)?)\s*$/.exec(addr);
  return m ? { street: m[1], cityStateZip: m[2].replace(/\s+/g, ' ') } : { street: addr, cityStateZip: '' };
}
function row(id, d) {
  var v = P.view(d), size = v.size || {}, at = split(str(d.address || d.addr));
  return {
    street: at.street, cityStateZip: at.cityStateZip,
    mw: num(size.kw) > 0 ? String(Math.round(size.kw) / 1000) : '', mwh: num(size.kwh) > 0 ? String(Math.round(size.kwh) / 1000) : '',
    id: id, siteId: str(d.siteId, 1400), name: str(d.siteName || d.address || d.addr), address: str(d.address || d.addr),
    lat: num(d.lat), lon: num(d.lon), apn: str(d.pin || d.apn, 60), type: str(d.type, 60),
    owner: str(d.ownerName), ownerPhone: str(d.ownerPhone, 40),
    utility: str(d.utility || (d.circuit && d.circuit.utility), 80), feeder: str(d.feeder || d.feederId, 60), substation: str(d.sub, 80),
    kw: num(size.kw), kwh: num(size.kwh),
    stage: v.stage, stageLabel: v.stageLabel, done: v.done, total: v.total, next: v.next ? v.next.label : '',
    assignee: v.assignee ? v.assignee.name : '', rep: str(d.repEmail, 120), updatedAt: num(d.updatedAt)
  };
}

module.exports = A.handler(async function (req, res) {
  if (res && res.setHeader) res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') throw A.httpError(405, 'GET only');
  var caller = await A.authenticate(req);
  if (!caller || caller.staff !== true) throw A.httpError(403, 'ClearSky staff only');
  var org = lower(req.query && req.query.org);
  if (!org || org.length > 120 || !/^[a-z0-9][a-z0-9.\-]*$/.test(org)) throw A.httpError(400, 'org required');
  var db = A.db();
  var rec = await db.collection('omega_orgs').doc(org).get();
  if (!rec.exists) throw A.httpError(404, 'No such workspace');
  var snap = await db.collection('sites').where('orgId', '==', org).limit(MAX + 1).get();
  var rows = [];
  snap.docs.forEach(function (doc) { var d = doc.data() || {}; if (d.orgId === org && d.saved !== false && !d.removed) rows.push(row(doc.id, d)); });
  rows.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  return { ok: true, org: org, name: str((rec.data() || {}).name, 120), stages: P.STAGES.map(function (s) { return { key: s.key, label: s.label }; }),
    sites: rows.slice(0, MAX), more: rows.length > MAX };
});
module.exports._row = row;
