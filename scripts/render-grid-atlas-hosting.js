#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * Grid Atlas draws the utility's own hosting capacity at the pin, in the
 * REAL grid-atlas.html in Chromium (2026-12-10, Tommy: "i want to make sure
 * this data all gets reflected ... when we use the grid atlas"). Signed in
 * on the Firebase double; every outside service answers empty; the national
 * door's answer is composed by the REAL api/hosting-capacity.js compose().
 *   Pepco   a pin where the utility's map answers: each side it publishes,
 *           the circuit, "not published" for the queue, never a confirmation,
 *           the At a glance line, and the battery checklist's hosting item
 *   WV      a pin where no utility publishes a figure: Verify, the door's
 *           own sentence, no kW
 *   down    the door does not answer: said, nothing assumed
 *   phone   390 px: nothing scrolled sideways
 * Asked once a pin, as the signed-in person. Fails on a page error.
 *   PLAYWRIGHT_MODULE=… LEAFLET_DIR=… node scripts/render-grid-atlas-hosting.js
 */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http');
var FD = require('./_lib/firebase-double'), F = require('./_lib/firestore-double');
F.mock('../api/_lib/admin', { handler: function (fn) { return fn; }, httpError: function (s, m) { var e = new Error(m); e.status = s; return e; },
  db: function () { return null; }, isDegraded: function () { return true; } });
var HC = require('../api/hosting-capacity')._helpers, HS = require('../api/_lib/hosting-sources');
var chromium = require(process.env.PLAYWRIGHT_MODULE || process.env.PLAYWRIGHT || 'playwright').chromium;
var ROOT = path.join(__dirname, '..'), HOST = '127.0.0.1', fails = 0, checks = 0;
function ok(name, cond, detail) {
  checks++;
  if (!cond) { fails++; console.log('FAIL ' + name + (detail !== undefined ? ' ' + JSON.stringify(detail).slice(0, 900) : '')); }
  else console.log('ok   ' + name);
}
var PEPCO = { lat: 38.9, lng: -77.0 }, WV = { lat: 38.35, lng: -81.63 }, DOWN = { lat: 40.0, lng: -90.0 };
function answer(lat) {
  var e = HS.byKey('pepco');
  if (lat > 38.6) return HC.compose({}, 'storage', { candidates: [{ registryKey: 'pepco', display: e.display, eiaId: e.eiaIds[0] }], states: ['MD'], confident: true, source: 't' },
    [{ entry: e, r: { outcome: 'features', circuits: [{ id: '15001', name: '', substation: 'Sub 1', kv: 13, genKw: 900, loadKw: 2400, storageKw: 900, basis: 'storage', publishedKw: 900, queuedKw: null, queueNetted: false, band: null, upstream: {}, distanceM: 12, refreshed: '2026-10', notes: ['a restriction applies'] }],
      source: { key: 'pepco', label: 'Pepco hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 12, refreshed: '2026-10' } } }], [], lat, -77);
  return HC.compose({}, 'storage', { candidates: [{ registryKey: 'appalachian', display: 'Appalachian Power', eiaId: '733' }], states: ['WV'], confident: true, source: 't' }, [], [], lat, -81.63);
}
var srv = http.createServer(function (req, res) {
  var u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname), file = path.resolve(ROOT, '.' + p);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  var mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.geojson': 'application/json' };
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
var USER = { uid: 'atlas-rep', email: 'rep@clearsky-usa.com', displayName: 'Atlas Rep', emailVerified: true };
var DOCS = { 'omega_orgs/clearsky-usa.com': { name: 'ClearSky Energy', status: 'active' }, 'termsAcceptances/atlas-rep': { version: '2026-09-23' } };

async function open(browser, base, viewport, asks, errs) {
  var ctx = await browser.newContext({ viewport: viewport });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, function (r) {
    var url = r.request().url(), m = /cdnjs\.cloudflare\.com\/ajax\/libs\/leaflet\/[^/]+\/(.+)$/.exec(url);
    if (m) {
      var local = process.env.LEAFLET_DIR && path.join(process.env.LEAFLET_DIR, path.basename(m[1]).replace('.min.', '.'));
      if (local && fs.existsSync(local)) return r.fulfill({ status: 200, contentType: /\.css$/.test(local) ? 'text/css' : 'text/javascript', body: fs.readFileSync(local) });
      return r['continue']();
    }
    if (/\.css(\?|$)|fonts\.googleapis/.test(url)) return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (/\.js(\?|$)/.test(url)) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (/\.(png|jpg|jpeg|pbf)(\?|$)|\/tile\//.test(url)) return r.abort();
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{"features":[]}' });
  });
  await ctx.route(base + '/api/**', function (r) {
    var req = r.request(), u = new URL(req.url());
    function json(s, o) { return r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) }); }
    if (u.pathname === '/api/hosting-capacity') {
      var b = req.postDataJSON(); asks.push({ lat: b.lat, lng: b.lng, mode: b.mode, auth: req.headers().authorization || '' });
      if (b.lat === DOWN.lat) return json(503, { error: 'offline' });
      return json(200, JSON.parse(JSON.stringify(answer(b.lat))));
    }
    return json(503, { error: 'offline' });
  });
  await ctx.addInitScript(FD.source());
  await ctx.addInitScript(function (cfg) { window.FirebaseDouble.install(window, cfg); }, { user: USER, docs: DOCS, latency: 5, authDomain: HOST });
  var p = await ctx.newPage();
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(base + '/grid-atlas.html?profile=bess', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(function () { return window.OmegaFiberAtlasHost && window.OmegaFiberAtlasHost.map && window.OmegaGridVerdict && window.firebase && firebase.auth().currentUser; }, null, { timeout: 60000 });
  return { ctx: ctx, page: p };
}
var HEAD = 'Utility hosting capacity at this point';
/* the block's own text: from its heading to the next section of the pin analysis */
function panelText(p) {
  return p.evaluate(function (head) {
    var t = document.body.innerText.replace(/\s+/g, ' ').replace(/’/g, "'"), i = t.indexOf(head);
    return i < 0 ? '' : t.slice(i, i + 1400);
  }, HEAD);
}
/* a pin is a click on the map, as a person drops one (the page's functions are not global) */
async function pin(p, at) {
  await p.evaluate(function (ll) { var m = window.OmegaFiberAtlasHost.map; m.setView([ll.lat, ll.lng], 12, { animate: false }); m.fire('click', { latlng: L.latLng(ll.lat, ll.lng) }); }, at);
  await p.waitForFunction(function (head) { var t = document.getElementById('panel').textContent; return t.indexOf(head) >= 0 && t.indexOf('Asking the serving utility') < 0; }, HEAD, { timeout: 30000 });
  await p.waitForTimeout(400);
  /* the detail sections are closed until asked for: open them, as a person would */
  await p.evaluate(function () { var g = document.getElementById('gAll'); if (g && /Show all/.test(g.textContent)) g.click(); });
  await p.waitForTimeout(150);
}

(async function () {
  await new Promise(function (r) { srv.listen(0, HOST, r); });
  var base = 'http://' + HOST + ':' + srv.address().port, asks = [], errs = [];
  var browser = await chromium.launch({ executablePath: process.env.CHROME || chromium.executablePath() });
  try {
    var d = await open(browser, base, { width: 1360, height: 900 }, asks, errs), p = d.page;
    await pin(p, PEPCO);
    var t = await panelText(p);
    ok('Pepco: the storage and load figures are the utility\'s own', /Storage hosting[\s\S]*900 kW/.test(t) && /Load hosting[\s\S]*2,400 kW/.test(t), t.slice(0, 600));
    ok('Pepco: the queue is "not published", never a zero', /Queue on the circuit[\s\S]{0,40}not published/.test(t));
    ok('Pepco: a published figure is never a confirmation', /NOT a will-serve letter or a study/.test(t));
    ok('Pepco: the source and the utility\'s own map', /Source: Pepco hosting capacity/.test(t) && /Check it on Pepco's hosting capacity map/.test(t));
    var whole = await p.evaluate(function () { return document.body.innerText.replace(/\s+/g, ' '); });
    ok('Pepco: At a glance carries the figure', /Pepco: 900 kW storage, 2,400 kW load on 15001/.test(whole));
    ok('Pepco: the battery checklist\'s hosting item is conditional, not a pass', /NOT confirmed capacity/.test(whole));
    await pin(p, PEPCO);
    ok('asked once a pin, as the signed-in person, for storage', asks.length === 1 && asks[0].mode === 'storage' && /^Bearer /.test(asks[0].auth), asks);
    if (process.env.SHOT_DIR) await p.screenshot({ path: path.join(process.env.SHOT_DIR, 'grid-atlas-hosting.png') });
    await pin(p, WV);
    t = await panelText(p);
    ok('WV: Verify with the utility, the door\'s own sentence', /Verify with Appalachian Power\. No hosting capacity figure was read from the utility's own feed/.test(t), t.slice(0, 600));
    ok('WV: no kW anywhere in the block', !/\d\s?kW/.test(t), t.slice(0, 600));
    await pin(p, DOWN);
    t = await panelText(p);
    ok('down: said, nothing assumed', /did not answer[\s\S]*Nothing is assumed: verify with the utility/.test(t), t.slice(0, 400));
    await d.ctx.close();
    var m = await open(browser, base, { width: 390, height: 844 }, asks, errs);
    await pin(m.page, PEPCO);
    ok('phone: the figure shows', /900 kW/.test(await panelText(m.page)));
    ok('phone: nothing scrolls sideways', await m.page.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth + 1; }));
    await m.ctx.close();
    ok('no page error', errs.length === 0, errs);
  } finally { await browser.close(); srv.close(); }
  console.log((fails ? 'FAILED ' : 'grid atlas hosting: ') + (checks - fails) + ' of ' + checks + ' passed');
  process.exitCode = fails ? 1 : 0;
})().catch(function (e) { console.error(e); process.exitCode = 1; srv.close(); });
