/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var A = require('./_lib/admin'), W = require('./_lib/logic-workflow'), crypto = require('crypto');
/* The listing catalogue finishes its own map here, one pass a tick (api/site-catalog.js
   runNextPass): the other utilities' published hosting capacity for the listings outside
   ComEd (readNextCatalogue), ComEd's circuit and capacity for Illinois, the utility's name
   for every listing left, and places and parcels, in a rotation where capacity comes first
   and a pass with nothing to do gives up its turn. Bounded so the orders above keep their
   share of the function's 60 s.

   EVERY MINUTE (2026-12-09, Tommy: "we need the hosting capacity information from the
   utilities in the tool please asap"): a second schedule calls this with `?catalogue=1`,
   which does the catalogue's pass and nothing else (no order, no billing: their cadence is
   unchanged), and stands down on the minutes the five-minute tick runs. A lease
   (`worker_leases/catalogue`, Admin SDK only: no rule opens it) keeps two passes from ever
   working at once; it lapses by itself, because the function is stopped at 60 s.

   TWO LANES (later the same day): `?catalogue=read` runs the other utilities' capacity
   read alone, every minute, under its own lease (`worker_leases/catalogue-read`), beside
   the rotation of ComEd, names and parcels above. It never stands down: the five-minute
   tick does not run the read. */
var SC = require('./site-catalog')._helpers;
var LEASE_MS = 58000;
function leaseDoc(lane) { return lane === 'read' ? 'catalogue-read' : 'catalogue'; }
async function lease(db, now, lane) {
  var ref = db.collection('worker_leases').doc(leaseDoc(lane));
  return db.runTransaction(async function (tx) {
    var s = await tx.get(ref), d = s.exists ? s.data() : null;
    if (d && Number(d.until) > now) return false;
    tx.set(ref, { until: now + LEASE_MS, at: new Date(now).toISOString() });
    return true;
  });
}
async function cataloguePass(minute, deps, lane) {
  deps = deps || {};
  var db = deps.db || A.db(), now = deps.now ? deps.now() : Date.now(), held = false;
  try {
    held = await lease(db, now, lane);
    if (!held) return { busy: true };
    return await (deps.run || SC.runNextPass)(db, minute, undefined, lane);
  } catch (e) { return { error: String(e && e.message || e) }; }
  finally { if (held) { try { await db.collection('worker_leases').doc(leaseDoc(lane)).set({ until: 0, at: new Date().toISOString() }); } catch (e) {} } }
}
module.exports = A.handler(async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') throw A.httpError(405, 'GET only');
  var secret = process.env.CRON_SECRET;
  var wanted = Buffer.from('Bearer ' + (secret || '')), got = Buffer.from(req.headers.authorization || '');
  if (!secret || got.length !== wanted.length || !crypto.timingSafeEqual(got, wanted)) throw A.httpError(401, 'Worker authorization required');
  var minute = Math.floor(Date.now() / 60000);
  var which = String((req.query && req.query.catalogue) || (/[?&]catalogue=([a-z0-9]+)/.exec(String(req.url || '')) || [])[1] || '');
  /* One line a tick says what the pass did (which sets, how many asked and kept, and why any
     failed): Vercel's log is the only place a stalled pass can be seen from (2026-12-09:
     Maryland's read kept nothing for two hours and the log was empty). No listing data. */
  function said(lane, r) { try { console.log('[catalogue ' + lane + ']', JSON.stringify(r).slice(0, 900)); } catch (e) {} return r; }
  if (which === 'read') return { ok: true, catalogue: said('read', await cataloguePass(minute, null, 'read')) };
  if (which) {
    if (minute % 5 === 0) return { ok: true, catalogue: null, standDown: true };
    return { ok: true, catalogue: said('rows', await cataloguePass(minute)) };
  }
  var rows = await A.db().collection('orders').where('logic.nextRunAt', '<=', Date.now()).orderBy('logic.nextRunAt').limit(3).get();
  var results = await Promise.all(rows.docs.map(async function (s) { return { orderId: s.id, result: await W.processOrder(s.id) }; }));
  var packaging = await require('./_lib/package-billing-runner').tick(A.db(), Date.now());
  var catalogue = null;
  if (packaging.disabled || packaging.busy || !packaging.results || !packaging.results.length) catalogue = await cataloguePass(minute);
  return { ok: true, results: results, catalogue: catalogue, packaging: packaging };
});
module.exports._helpers = { cataloguePass: cataloguePass, lease: lease, LEASE_MS: LEASE_MS };
