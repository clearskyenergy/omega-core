/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   GET /api/hosting-layer?s=&w=&n=&e=&z=&side=load|gen

   The published hosting capacity map for a map view, outside ComEd: the
   shapes each wired utility publishes there, each with its kW, for the Site
   Finder to draw under its pins as ComEd's layer is drawn (2026-12-10).
   api/_lib/hosting-layer.js says which utilities, which layers and how a
   feature becomes a row; this file only asks and answers.

   THE GATE is the national door's (/api/hosting-capacity): a signed-in
   member of a workspace, or staff, holding a module that carries Grid Atlas.
   90 views a minute a person. A view wider than the layer's floor is
   answered `zoom: true` with nothing asked.

   NOTHING UPSTREAM IS ECHOED: a source is a utility's name, an outcome word
   and its own public page. A map that did not answer is said per source and
   the others still draw; it is never "nothing published here".

   A dated service that was renamed is found again through the utility's own
   web map, the way the national door finds it (its cached answer is read
   first; this file writes nothing). */
'use strict';
var A = require('./_lib/admin'), HS = require('./_lib/hosting-sources'), HL = require('./_lib/hosting-layer');

var MODULES = ['gridatlas', 'siteintel', 'sitefinder', 'compute'];
var SOURCE_MS = 9000, PER_MINUTE = 90, CACHE = 'hosting_cache';
var UA = 'ClearSky-OMEGA hosting capacity (https://clearskyomega.com)';

function liveFetchJson(url, ms) {
  var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, ms || SOURCE_MS);
  return fetch(url, { method: 'GET', headers: { Accept: 'application/json', 'User-Agent': UA }, signal: ctl.signal, redirect: 'error' }).then(function (r) {
    return r.text().then(function (t) {
      var j; try { j = JSON.parse(t); } catch (e) { var b = new Error('not JSON'); b.blocked = true; throw b; }
      if (!r.ok) { var x = new Error('HTTP ' + r.status); x.status = r.status; throw x; }
      return j;
    });
  }).then(function (j) { clearTimeout(timer); return j; }, function (e) { clearTimeout(timer); throw e; });
}
function gone(j) {
  var e = j && j.error; if (!e) return false;
  return e.code === 400 || e.code === 404 || e.code === 499 || /not found|invalid url|does not exist/i.test(String(e.message || ''));
}
function outcomeOf(err) {
  if (err && (err.name === 'AbortError' || err.timeout)) return 'timeout';
  if (err && err.blocked) return 'blocked';
  return 'error';
}
/* the national door's cached "this service moved to …", read only */
function cachedResolve(deps, key) {
  return Promise.resolve().then(function () {
    var db = deps.db && deps.db(); if (!db) return null;
    return db.collection(CACHE).doc('_resolve_' + key).get();
  }).then(function (s) {
    var d = s && s.exists ? (typeof s.data === 'function' ? s.data() : s.data) : null;
    return d && d.v === HS.VERSION && d.expiresAt > deps.now() && /^https:\/\//.test(String(d.url || '')) ? d.url : null;
  }, function () { return null; });
}
function askOne(src, view, deps, side) {
  return deps.fetchJson(src.url, SOURCE_MS).then(function (j) {
    if (!gone(j) || !src.layer.resolve) return j;
    return cachedResolve(deps, src.key).then(function (url) {
      if (url) return url;
      return deps.fetchJson(HS.webmapData(src.layer.resolve.webmap), 4000).then(function (w) { return HS.resolveFromWebmap(w, src.layer.resolve.match); }, function () { return null; });
    }).then(function (url) {
      if (!url || url === src.layer.url) return j;
      var moved = {}; moved[src.key] = url;
      var again = HL.plan(view, moved, side).filter(function (p) { return p.key === src.key && p.id === src.id; })[0];
      return again ? deps.fetchJson(again.url, SOURCE_MS) : j;
    });
  }).then(function (j) {
    if (!j || typeof j !== 'object' || j.error) return { src: src, outcome: 'service error', rows: [], truncated: false };
    var s = HL.shape(src, j, view);
    return { src: src, outcome: 'ok', rows: s.rows, truncated: s.truncated };
  }, function (e) { return { src: src, outcome: outcomeOf(e), rows: [], truncated: false }; });
}

function run(q, deps) {
  var view = HL.viewOf(q);
  if (!view) throw A.httpError(400, 's, w, n and e are required: the map view, in degrees');
  if (HL.tooWide(view, q.z)) return Promise.resolve({ version: HL.VERSION, zoom: true, minZoom: HL.MIN_ZOOM, sources: [], rows: [] });
  var side = q.side === 'load' ? 'load' : 'gen', todo = HL.plan(view, null, side);
  /* a wired utility whose map cannot be asked for by view (Dominion): one count, and it is named only where it has lines */
  var counts = Promise.all(HL.undrawn(view).map(function (u) {
    return deps.fetchJson(u.url, SOURCE_MS).then(function (j) { return j && j.count > 0 ? u.source : null; }, function () { return null; });
  }));
  return Promise.all([Promise.all(todo.map(function (src) { return askOne(src, view, deps, side); })), counts]).then(function (both) {
    var got = both[0], rows = [], sources = [];
    got.forEach(function (g, i) {
      sources.push(HL.describe(g.src, g.outcome, g.rows.length, g.truncated));
      g.rows.forEach(function (r) { r.u = i; rows.push(r); });
    });
    both[1].forEach(function (u) { if (u) sources.push(u); });
    return { version: HL.VERSION, zoom: false, sources: sources, rows: rows };
  });
}

module.exports = A.handler(function (req, res) {
  if (req.method !== 'GET') throw A.httpError(405, 'GET only');
  return A.authenticate(req).then(function (caller) {
    if (!caller || !(caller.orgId || caller.staff)) throw A.httpError(403, 'A workspace sign-in is required');
    return require('./_lib/package-access').withCaller(caller, MODULES, { produce: false }).then(function () {
      require('./_lib/embed').rateLimit('hosting-layer:' + (caller.uid || caller.email || caller.orgId), PER_MINUTE);
      return run(req.query || {}, { fetchJson: liveFetchJson, now: Date.now, db: function () { return A.isDegraded && A.isDegraded() ? null : A.db(); } });
    }).then(function (out) {
      /* the same view again (a toggle, a pan back) is answered from the browser */
      res.setHeader('Cache-Control', out.sources.some(function (s) { return s.outcome !== 'ok' && s.outcome !== 'not drawn'; }) ? 'no-store' : 'private, max-age=600');
      return out;
    });
  });
});
module.exports._helpers = { run: run, liveFetchJson: liveFetchJson };
