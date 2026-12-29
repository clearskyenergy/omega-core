#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The client proposal from Omega Maximus, run end to end in Chromium: the
 * real editor page (editor-v2.html), its Outputs › Client proposal dialog
 * (omega-editor-v2-proposal.js), and the customer's page (quote.html), with
 * the REAL server doors behind /api/ on the Firestore double
 * (scripts/_lib/firestore-double.js; api/_lib/admin mocked as the endpoint
 * tests mock it): api/customer-quote.js and api/maximus-access.js.
 *
 *   Signed out   the dialog says to sign in, and asks the server nothing
 *   No module    a workspace without Omega Maximus is told so, with the way
 *                to the Modules page (the server's own answer)
 *   No address   the editor's sample parcel: Preview saves the drawing and
 *                the server refuses it in words; nothing is written
 *   Preview      the address found, the customer typed: the drawing is saved
 *                to the workspace first, the server prices it, the deck is
 *                drawn in the dialog (system table, plan on the imagery
 *                export, legend), the seller's figures beside it and never
 *                in it; the three parts; a typed total
 *   Save         the record (source 'design'), the project's mirror
 *                (maximusQuote, never prime.quote), the Quote Desk link
 *   Print        each part through the deck's own print frame; Download
 *   Send         a link, shown once; the proposal reads sent
 *   Changed      a unit placed and the drawing saved: the dialog says the
 *                drawing changed; Send saves a new revision first
 *   Customer     quote.html on that link: the deck, the three parts, then
 *                Approve; the dialog then reads approved and says no Omega
 *                Logic order was made; none was
 *   Phone        390 px: the saved project reopened, the dialog (its form
 *                and its proposal tab) and the customer's page, with no
 *                sideways scroll
 *
 * Every outside request is answered from a fixture or refused: nothing here
 * reaches the network. PROPOSAL_SHOTS=<dir> saves a screenshot of each
 * screen. Fails on a page error, a browser dialog, an unexpected server
 * error, sideways scroll, or a step that does not land.
 */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http');
var ROOT = path.join(__dirname, '..'), HOST = '127.0.0.1', fails = 0, checks = 0;
var SHOTS = process.env.PROPOSAL_SHOTS || '';
function ok(name, cond, detail) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (detail !== undefined ? ' ' + String(JSON.stringify(detail)).slice(0, 700) : '')); } }
delete process.env.MAIL_USER; delete process.env.MAIL_PASS; delete process.env.MAIL_FROM; delete process.env.TENANT_WILDCARD_LIVE; delete process.env.PUBLIC_BASE_URL;

/* ── the server: the real doors on the Firestore double ─────────────── */
var F = require('./_lib/firestore-double');
var DB = new F.DB(); DB.serial = true;
var ORG = 'sunwave.example', PLAIN = 'plain.example';
var CALLERS = {
  rep: { uid: 'rep-1', email: 'riley@sunwave.example', orgId: ORG, staff: false, claims: { email_verified: true, name: 'Riley Rep' } },
  nomod: { uid: 'rep-2', email: 'pat@plain.example', orgId: PLAIN, staff: false, claims: { email_verified: true, name: 'Pat Plain' } }
};
function httpError(st, m) { var e = new Error(m); e.status = st; return e; }
function safeOrg(v) { var s = String(v == null ? '' : v).trim().toLowerCase(); return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : ''; }
async function isTenantAdmin(c, org) { if (c.staff) return true; if (c.orgId !== org) return false; var s = await DB.doc('omega_orgs/' + org + '/members/' + c.uid).get(); var d = s.exists ? s.data() : null; return !!d && d.status !== 'disabled' && (d.role === 'owner' || d.role === 'admin'); }
F.mock('../api/_lib/admin', { handler: function (fn) { return fn; }, httpError: httpError, db: function () { return DB; }, init: function () { return {}; },
  authenticate: function (req) { var m = /^Bearer double-token-(rep|nomod)$/.exec((req.headers || {}).authorization || ''); return m ? Promise.resolve(JSON.parse(JSON.stringify(CALLERS[m[1]]))) : Promise.reject(httpError(401, 'missing bearer token')); },
  safeOrg: safeOrg, orgOf: function (e) { return safeOrg(String(e || '').split('@')[1]); }, isDegraded: function () { return false; }, isTenantAdmin: isTenantAdmin,
  clientAdmin: async function (c, org) { if (!(await isTenantAdmin(c, org))) return false; var s = await DB.doc('omega_orgs/' + org).get(); return s.exists && (s.data() || {}).status === 'active'; },
  canActInOrg: async function (c, org) { return c.staff || c.orgId === org; },
  billingOf: async function (org) { var s = await DB.doc('omega_orgs/' + org + '/billing/current').get(); return s.exists ? s.data() : { tier: 'standard', addons: [], toolOverrides: {} }; },
  FieldValue: function () { return { serverTimestamp: function () { return Date.now(); } }; } });
var QUOTE = require('../api/customer-quote'), ACCESS = require('../api/maximus-access');
var EC = require('../api/_lib/editor-cost'), DQ = require('../api/_lib/design-quote');
var chromium = require(process.env.PLAYWRIGHT || 'playwright').chromium;

DB.seed('omega_orgs/' + ORG, { name: 'Sunwave Energy', slug: 'sunwave', status: 'active', domains: [] });
/* a legacy Standard plan that bought Omega Maximus as an add-on: the tool switched on */
DB.seed('omega_orgs/' + ORG + '/billing/current', { tier: 'standard', toolOverrides: { siteplantrial: true } });
DB.seed('omega_orgs/' + ORG + '/members/rep-1', { role: 'admin', status: 'active', name: 'Riley Rep', email: CALLERS.rep.email });
DB.seed('omega_orgs/' + PLAIN, { name: 'Plain Co', slug: 'plain', status: 'active', domains: [] });
DB.seed('omega_orgs/' + PLAIN + '/billing/current', { tier: 'standard' });
DB.seed('omega_orgs/' + PLAIN + '/members/rep-2', { role: 'admin', status: 'active', name: 'Pat Plain', email: CALLERS.nomod.email });

var IP = 0, serverErrs = [], calls = { quote: [], access: [], imagery: 0, commit: 0, update: 0 };
function door(handler, method, body, query, auth) {
  var req = { method: method, headers: { 'x-forwarded-for': '10.2.0.' + (++IP % 250), 'user-agent': 'render', authorization: auth || '' }, body: body || {}, query: query || {} };
  var res = { setHeader: function () {} };
  return Promise.resolve().then(function () { return handler(req, res); }).then(function (b) { return { status: 200, body: b }; },
    function (e) { if (!e.status) serverErrs.push(String(e && e.stack || e).slice(0, 500)); return { status: e.status || 500, body: { error: e.message } }; });
}
function keysOf(prefix) { var out = []; DB.data.forEach(function (v, k) { if (k.indexOf(prefix) === 0) out.push(k); }); return out; }
function quotesFor(pid) { return keysOf('customer_quotes/').filter(function (k) { return /^customer_quotes\/qt-[a-f0-9]{16}$/.test(k) && DB.data.get(k).projectId === pid; }).map(function (k) { return DB.data.get(k); }); }

/* ── static files: the repository root, with the two clean addresses the pages use ── */
var TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg' };
var CLEAN = { '/editor-v2': '/editor-v2.html', '/quote': '/quote.html' };
var server = http.createServer(function (req, res) {
  var p = new URL(req.url, 'http://localhost').pathname; p = CLEAN[p] || p;
  var file = path.resolve(ROOT, '.' + p);
  if (file.indexOf(ROOT + path.sep) !== 0 || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
/* a 1×1 PNG (one muted ground colour) stands in for every aerial image */
var PNG = (function () {
  var zlib = require('zlib'), T = [], n, c, k;
  for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  function crc(b) { var x = 0xFFFFFFFF, i; for (i = 0; i < b.length; i++) x = T[(x ^ b[i]) & 255] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; }
  function chunk(type, data) { var len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type, 'ascii'), data]), sum = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); sum.writeUInt32BE(crc(body), 0); return Buffer.concat([len, body, sum]); }
  var head = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);                     /* 1 × 1, 8-bit RGB */
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 0x5E, 0x66, 0x52]))), chunk('IEND', Buffer.alloc(0))]);
})();

/* Firestore's REST value encoding, as the editor's first save writes it */
function decoded(v) { if (v.mapValue) return unpack(v.mapValue.fields || {}); if (v.arrayValue) return (v.arrayValue.values || []).map(decoded); if ('nullValue' in v) return null; return v.stringValue !== undefined ? v.stringValue : v.doubleValue !== undefined ? v.doubleValue : v.integerValue !== undefined ? Number(v.integerValue) : v.booleanValue; }
function unpack(f) { var o = {}; Object.keys(f).forEach(function (k) { o[k] = decoded(f[k]); }); return o; }

/* the page's sign-in and workspace: the Firebase compat surface the editor
   uses (omega-editor-v2-auth.js, omega-editor-v2-workspace.js), its reads
   and writes carried to the same Firestore double the doors run on */
function firebaseStub(who) {
  var u = { uid: who.uid, email: who.email, getIdToken: function () { return Promise.resolve(who.token); }, getIdTokenResult: function () { return Promise.resolve({ claims: { orgId: who.orgId } }); } };
  function ref(col, id) {
    return { id: id,
      get: function () { return fetch('/__fs/get?col=' + encodeURIComponent(col) + '&id=' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (d) { return { exists: !!d, id: id, data: function () { return d; } }; }); },
      update: function (data) { return fetch('/__fs/update?col=' + encodeURIComponent(col) + '&id=' + encodeURIComponent(id), { method: 'POST', body: JSON.stringify(data) }).then(function (r) { if (!r.ok) throw new Error('update refused'); }); } };
  }
  var db = { collection: function (col) { return { doc: function (id) { return ref(col, id); },
      where: function () { return { get: function () { return fetch('/__fs/list?col=' + encodeURIComponent(col)).then(function (r) { return r.json(); }).then(function (all) { return { forEach: function (fn) { Object.keys(all).forEach(function (k) { fn({ id: k, data: function () { return all[k]; } }); }); } }; }); } }; } }; },
    runTransaction: function (fn) { var ops = [], tx = { get: function (r) { return r.get(); }, update: function (r, d) { ops.push([r, d]); }, set: function (r, d) { ops.push([r, d]); } };
      return Promise.resolve(fn(tx)).then(function (out) { return ops.reduce(function (p, o) { return p.then(function () { return o[0].update(o[1]); }); }, Promise.resolve()).then(function () { return out; }); }); } };
  var auth = { currentUser: u, setPersistence: function () { return Promise.resolve(); }, getRedirectResult: function () { return Promise.resolve(null); },
    onAuthStateChanged: function (cb) { setTimeout(function () { cb(u); }, 0); return function () {}; }, signOut: function () { return Promise.resolve(); } };
  var fb = { apps: [{}], initializeApp: function () { return {}; }, auth: function () { return auth; }, firestore: function () { return db; } };
  fb.auth.Auth = { Persistence: { LOCAL: 'local' } }; fb.auth.GoogleAuthProvider = function () {};
  fb.firestore.FieldValue = { arrayUnion: function (x) { return [x]; }, serverTimestamp: function () { return Date.now(); } };
  window.firebase = fb;
  /* the editor's own sign-in module answers with this person from here on */
  window.OmegaEditorV2Auth.whenReady = function () { return Promise.resolve(u); };
  window.OmegaEditorV2Auth.idToken = function () { return Promise.resolve(who.token); };
}

async function wire(ctx, base, errors, label) {
  await ctx.route('**/*', async function (route) {
    var rq = route.request(), url = rq.url(), u = new URL(url);
    try {
      if (u.hostname === 'firestore.googleapis.com') {
        var w = rq.postDataJSON().writes[0], key = w.update.name.split('/documents/')[1];
        calls.commit++;
        if (DB.data.has(key)) return route.fulfill({ status: 409, json: { error: 'exists' } });
        DB.seed(key, unpack(w.update.fields));
        return route.fulfill({ json: { writeResults: [{}] } });
      }
      if (u.hostname === 'nominatim.openstreetmap.org') return route.fulfill({ json: [{ lat: '33.4152', lon: '-111.8315', display_name: '500 E Main St, Mesa, AZ 85203' }] });
      if (u.hostname === 'server.arcgisonline.com') { if (/\/export/.test(u.pathname)) calls.imagery++; return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); }
      if (url.indexOf(base) !== 0) return route.abort();
      if (u.pathname === '/__fs/get') { var d = DB.data.get(u.searchParams.get('col') + '/' + u.searchParams.get('id')); return route.fulfill({ json: d === undefined ? null : d }); }
      if (u.pathname === '/__fs/list') { var all = {}; keysOf(u.searchParams.get('col') + '/').forEach(function (k) { if (k.split('/').length === 2) all[k.split('/')[1]] = DB.data.get(k); }); return route.fulfill({ json: all }); }
      if (u.pathname === '/__fs/update') { calls.update++; await DB.doc(u.searchParams.get('col') + '/' + u.searchParams.get('id')).update(JSON.parse(rq.postData() || '{}')); return route.fulfill({ json: { ok: true } }); }
      if (u.pathname === '/api/customer-quote') {
        var body = rq.method() === 'POST' ? (rq.postDataJSON() || {}) : null, query = {};
        u.searchParams.forEach(function (v, k) { query[k] = v; });
        var a = await door(QUOTE, rq.method(), body, query, rq.headers().authorization || '');
        calls.quote.push({ method: rq.method(), body: body, query: query, status: a.status, error: a.body && a.body.error, auth: !!rq.headers().authorization });
        return route.fulfill({ status: a.status, json: a.body });
      }
      if (u.pathname === '/api/maximus-access') { var m = await door(ACCESS, 'GET', null, {}, rq.headers().authorization || ''); calls.access.push(m); return route.fulfill({ status: m.status, json: m.body }); }
      if (u.pathname.indexOf('/api/') === 0) return route.abort();
      return route.continue();
    } catch (e) { errors.push(label + ' route ' + url.slice(0, 120) + ': ' + (e && e.message)); return route.abort(); }
  });
}
function watch(page, errors, label) {
  page.on('pageerror', function (e) { errors.push(label + ': ' + e.message); });
  page.on('dialog', function (d) { errors.push(label + ': a browser dialog was raised (' + d.type() + '): ' + d.message().slice(0, 120)); d.dismiss().catch(function () {}); });
}
async function until(page, fn, arg, ms) { try { return (await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: ms || 15000 })).jsonValue(); } catch (e) { return null; } }
async function text(page, sel) { return page.evaluate(function (s) { var e = document.querySelector(s); return e ? e.textContent : null; }, sel); }
async function shot(page, name) { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }
async function shotOf(page, sel, name) { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); var e = await page.$(sel); if (e) await e.screenshot({ path: path.join(SHOTS, name + '.png') }); }
/* the proposal in the dialog is drawn in a frame of its own (no script runs in it): read it from the page */
function inDeck(sel) { var f = document.getElementById('mxp-frame'), d = f && f.contentDocument; return d ? d.querySelectorAll(sel).length : 0; }
async function deckHas(page, sel) { return (await page.evaluate(inDeck, sel)) > 0; }
async function deckText(page) { return page.evaluate(function () { var f = document.getElementById('mxp-frame'), d = f && f.contentDocument; return d && d.body ? d.body.textContent : ''; }); }
async function deckHtmlOf(page) { return page.evaluate(function () { var f = document.getElementById('mxp-frame'), d = f && f.contentDocument; return d && d.body ? d.body.innerHTML : ''; }); }
function cents(s) { return Math.round(Number(String(s || '').replace(/[^0-9.]/g, '')) * 100); }
/* nothing on the page is wider than the window, and the dialog's panes do not scroll sideways */
function sideways() {
  var out = [], w = window.innerWidth, d = document.documentElement;
  if (d.scrollWidth > w + 1) out.push('page ' + d.scrollWidth + ' > ' + w);
  var dlg = document.getElementById('mxp');
  if (dlg && dlg.open) {
    var r = dlg.getBoundingClientRect();
    if (r.left < -1 || r.right > w + 1) out.push('dialog ' + Math.round(r.left) + '..' + Math.round(r.right));
    ['.mxp-form', '.mxp-view', '.mxp-foot', '.mxp-state', '.mxp-head'].forEach(function (s) { var e = dlg.querySelector(s); if (e && e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1) out.push(s + ' ' + e.scrollWidth + ' > ' + e.clientWidth); });
    var fr = document.getElementById('mxp-frame'), fd = fr && fr.offsetParent !== null ? fr.contentDocument : null;
    if (fd && fd.documentElement.scrollWidth > fd.documentElement.clientWidth + 1) out.push('the proposal frame ' + fd.documentElement.scrollWidth + ' > ' + fd.documentElement.clientWidth);
    if (fd && fd.body && Math.abs(fd.body.getBoundingClientRect().height - fr.getBoundingClientRect().height) > 3) out.push('the proposal frame is ' + Math.round(fr.getBoundingClientRect().height) + ' tall for ' + Math.round(fd.body.getBoundingClientRect().height));
    Array.prototype.forEach.call(dlg.querySelectorAll('input,textarea,button,a,select'), function (e) { if (e.offsetParent === null) return; var b = e.getBoundingClientRect(); if (b.width && (b.right > w + 1 || b.left < -1)) out.push((e.id || e.tagName) + ' at ' + Math.round(b.left) + '..' + Math.round(b.right)); });
  }
  return out;
}
async function openEditor(ctx, base, errors, label, who, query) {
  var page = await ctx.newPage();
  watch(page, errors, label);
  await page.goto(base + '/editor-v2.html' + (query || ''));
  await page.waitForFunction(function () { return !!window.OmegaEditorV2App && !!window.OmegaEditorV2Proposal && !document.documentElement.classList.contains('omega-loading'); }, null, { timeout: 30000 });
  /* signed in once the page has booted, as scripts/render-editor-v2.js does
     (the Firebase SDK is not loaded here: nothing leaves this machine) */
  if (who) await page.evaluate(firebaseStub, who);
  return page;
}
/* Outputs › Client proposal, as a person reaches it (the side panel is a drawer on a phone) */
async function openProposal(page) {
  await page.click('#stages [data-stage="outputs"]');
  if (!(await page.isVisible('#btn-proposal'))) await page.click('#btn-side');
  await page.waitForSelector('#btn-proposal', { state: 'visible', timeout: 5000 });
  var box = await page.$eval('#btn-proposal', function (e) { var r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: window.innerWidth }; });
  if (box.r > box.w || box.l < 0) await page.waitForTimeout(350);          /* the drawer slides in */
  await page.click('#btn-proposal');
  await page.waitForFunction(function () { var d = document.getElementById('mxp'); return d && d.open; }, null, { timeout: 5000 });
}
async function closeProposal(page) {
  await page.click('#mxp .mxp-x');
  await page.waitForFunction(function () { var d = document.getElementById('mxp'); return d && !d.open; }, null, { timeout: 5000 });
}
async function fillCustomer(page) {
  await page.fill('#mxp-name', 'Dana Ruiz'); await page.fill('#mxp-company', 'Riverside Cold Chain'); await page.fill('#mxp-email', 'dana@riverside.example'); await page.fill('#mxp-phone', '480-555-0142');
  await page.fill('#mxp-line1', '500 E Main St'); await page.fill('#mxp-city', 'Mesa'); await page.fill('#mxp-state', 'AZ'); await page.fill('#mxp-zip', '85203');
}

(async function () {
  var browser, errors = [];
  try {
    await new Promise(function (resolve) { server.listen(0, HOST, resolve); });
    var base = 'http://' + HOST + ':' + server.address().port;
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    var REP = { uid: 'rep-1', email: CALLERS.rep.email, orgId: ORG, token: 'double-token-rep' };

    /* ── signed out ── */
    var anon = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await wire(anon, base, errors, 'signed-out');
    var p0 = await openEditor(anon, base, errors, 'signed-out', null);
    await openProposal(p0);
    var gate0 = await until(p0, function () { var g = document.getElementById('mxp-gate'); return g && !g.hidden ? g.textContent : null; });
    ok('signed out: the dialog says to sign in', /Sign in to send a proposal/.test(gate0 || '') && /signed in|Sign in from the editor/.test(gate0 || ''), gate0);
    ok('and shows no form, no price and no send', !(await p0.isVisible('#mxp-form')) && !(await p0.isVisible('#mxp-view')) && !(await p0.isVisible('#mxp-send')) && !(await p0.isVisible('#mxp-preview')) && await p0.isVisible('#mxp-gate'));
    ok('and asked the server nothing', calls.quote.length === 0 && calls.access.length === 0, calls);
    await shot(p0, '01-signed-out');
    /* ── no Omega Maximus on the plan (the dialog's own gate, on the server's answer) ── */
    await p0.evaluate(function () {
      document.getElementById('mxp').close();
      window.OmegaEditorV2Proposal.open({ doc: { name: 'x', address: '1 Main St', entities: [] }, save: function () { return Promise.resolve(false); }, saved: function () { return false; },
        token: function () { return Promise.resolve('double-token-nomod'); }, setStatus: function () {}, download: function () {}, fileBase: function () { return 'x'; } });
    });
    var gate1 = await until(p0, function () { var g = document.getElementById('mxp-gate'); return g && !g.hidden && /Omega Maximus/.test(g.textContent) ? g.textContent : null; });
    ok('no Omega Maximus: the dialog says it is not on the plan, in the server’s words', /Omega Maximus is not on this workspace’s plan/.test(gate1 || '') && /Opt in on the Modules page/.test(gate1 || ''), gate1);
    ok('the notice is a small card, not an empty sheet', await p0.evaluate(function () { var r = document.getElementById('mxp').getBoundingClientRect(); return r.height < 420 && r.width <= 560 && r.top > 100; }), await p0.evaluate(function () { var r = document.getElementById('mxp').getBoundingClientRect(); return [r.width, r.height, r.top]; }));
    ok('with the way to the Modules page, and no form', await p0.evaluate(function () { var a = document.querySelector('#mxp-gate a'); return !!a && a.getAttribute('href') === '/workspace#module-maximus'; }) && !(await p0.isVisible('#mxp-form')) && !(await p0.isVisible('#mxp-save')));
    ok('the server was asked once, and no proposal was read or priced', calls.access.length === 1 && calls.access[0].body.held === false && calls.quote.length === 0, calls.access);
    await shot(p0, '02-no-module');
    await anon.close();

    /* ── the rep, at a desk ── */
    var desk = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    await wire(desk, base, errors, 'desk');
    var page = await openEditor(desk, base, errors, 'desk', REP);

    /* the sample parcel has no address: saved, refused in words, nothing written */
    await openProposal(page);
    await until(page, function () { return document.getElementById('mxp-company').value ? 1 : null; });
    ok('the form starts from who the drawing was made for', await page.inputValue('#mxp-company') === 'Sample customer' && await page.inputValue('#mxp-markup') === '20' && await page.inputValue('#mxp-days') === '30',
      { company: await page.inputValue('#mxp-company') });
    ok('nothing saved yet: it says so', /Not started/.test(await text(page, '#mxp-bar')) && /No proposal yet/.test(await text(page, '#mxp-view')), await text(page, '#mxp-bar'));
    await fillCustomer(page);
    await page.click('#mxp-preview');
    var noAddr = await until(page, function () { var m = document.getElementById('mxp-msg'); return m && /err/.test(m.className) ? m.textContent : null; });
    ok('the editor’s sample parcel has no address: Preview is refused in words', /no site address/.test(noAddr || '') && /Find on the map/.test(noAddr || ''), noAddr);
    var pids = keysOf('projects/');
    ok('the drawing was saved to the workspace first (the server prices the saved drawing)', pids.length === 1 && DB.data.get(pids[0]).editor === 'v2' && DB.data.get(pids[0]).orgId === ORG && calls.commit === 1, pids);
    ok('and no proposal was written', keysOf('customer_quotes/').length === 0 && !DB.data.get(pids[0]).maximusQuote);
    var PID = pids[0].split('/')[1];
    await closeProposal(page);

    /* the site's address, found on the map */
    await page.click('#stages [data-stage="site"]');
    await page.fill('#site-address-go', '500 E Main St, Mesa, AZ 85203');
    await page.click('#site-address-find');
    ok('the address is found', !!(await until(page, function () { return /Anchor set/.test(document.getElementById('status').textContent) ? 1 : null; })), await text(page, '#status'));

    /* ── preview ── */
    await openProposal(page);
    ok('unsaved changes are said before anything is priced', /not saved to your workspace yet/.test(await text(page, '#mxp-unsaved') || ''), await text(page, '#mxp-bar'));
    await fillCustomer(page);
    var before = calls.quote.length;
    await page.click('#mxp-preview');
    var sell = await until(page, function () { var s = document.getElementById('mxp-sell'); return s && /^\$[\d,]+$/.test(s.textContent) && (function () { var f = document.getElementById('mxp-frame'), d = f && f.contentDocument; return d && d.querySelector('.oqd svg[data-plan="design"]'); })() ? s.textContent : null; }, null, 20000);
    var prevCall = calls.quote.slice(before).filter(function (c) { return c.body && c.body.action === 'preview'; })[0] || {};
    var proj = DB.data.get('projects/' + PID);
    ok('Preview saved the drawing again (its address) before pricing', calls.update >= 1 && proj.address === '500 E Main St, Mesa, AZ 85203' && proj.editorV2 && proj.editorV2.address === proj.address, { updates: calls.update, address: proj.address });
    ok('the body names the customer, the markup and the terms, and never a drawing, a quantity or a price',
      prevCall.status === 200 && prevCall.body.source === 'design' && prevCall.body.projectId === PID && prevCall.body.pricing.markupPct === 20 && Object.keys(prevCall.body).sort().join() === 'action,customer,pricing,projectId,source,terms', prevCall.body && Object.keys(prevCall.body));
    var read = DQ.read(proj), expectCost = Math.round(EC.rollup(DQ.quantitiesOf(read.doc, ORG)).totals.total) * 100, expectSell = Math.round(expectCost * 1.2 / 100) * 100;
    ok('the price is the server’s: the saved drawing through the one roll-up, plus the markup', cents(sell) === expectSell && cents(await text(page, '#mxp-cost')) === expectCost, { sell: sell, expectSell: expectSell, cost: await text(page, '#mxp-cost'), expectCost: expectCost });
    ok('the margin is beside it, for the seller', cents((await text(page, '#mxp-margin')).split('·')[0]) === expectSell - expectCost && /20%/.test(await text(page, '#mxp-markup-shown')), await text(page, '#mxp-margin'));
    ok('and it says no order is made automatically', /No Omega Logic order is made automatically/.test(await text(page, '#mxp-fulfil') || ''), await text(page, '#mxp-fulfil'));
    var dText = await deckText(page), deckHtml = await deckHtmlOf(page);
    ok('the deck is drawn in the dialog: the seller, the customer, the site, the system as a table', /Sunwave Energy/.test(dText) && /Riverside Cold Chain/.test(dText) && /500 E Main St, Mesa, AZ 85203/.test(dText) && /data-role="design-system"/.test(deckHtml) && /Battery storage/.test(dText) && /Solar array, ground mount/.test(dText), dText.slice(0, 300));
    ok('in a frame of its own that runs no script, so the page’s styles never reach the customer’s document', await page.evaluate(function () { var f = document.getElementById('mxp-frame'); return f.getAttribute('sandbox') === 'allow-same-origin' && !f.contentDocument.querySelector('script') && f.contentDocument.querySelector('header.oqd-head, .oqd-head') && getComputedStyle(f.contentDocument.querySelector('.oqd-head')).height !== getComputedStyle(document.querySelector('header')).height; }));
    ok('the plan on the imagery export, with its credit and a legend', /data-role="imagery"/.test(deckHtml) && /Imagery © Esri/.test(dText) && /class="oqd-legend"/.test(deckHtml) && calls.imagery >= 1, calls.imagery);
    ok('the customer’s document carries the price and never the cost or the margin', dText.indexOf(sell) >= 0 && dText.indexOf(await text(page, '#mxp-cost')) < 0 && !/margin|markup|contingency/i.test(dText));
    ok('the units are drawn where the drawing has them', await page.evaluate(inDeck, 'svg[data-plan="design"] [data-role="unit"]') >= 5 && await page.evaluate(inDeck, 'svg[data-plan="design"] [data-role="lot"]') >= 1);
    ok('it reads as a preview, not saved', /Preview · not saved/.test(await text(page, '#mxp-bar')) && keysOf('customer_quotes/').length === 0, await text(page, '#mxp-bar'));
    ok('the standard exclusions are shown once the server has listed them', /Sales and use taxes/.test(await page.inputValue('#mxp-ex')), await page.inputValue('#mxp-ex'));
    ok('nothing runs off the side (desk)', (await page.evaluate(sideways)).length === 0, await page.evaluate(sideways));
    await shot(page, '03-preview-desk');
    await shotOf(page, '#mxp-deck', '03-preview-deck');
    /* the three parts */
    await page.click('#mxp [data-part="quote"]');
    ok('Quote: the system and the price, no plan', await deckHas(page, '.oqd-part-quote [data-role="design-system"]') && !(await deckHas(page, 'svg')) && /Total price/.test(await deckText(page)));
    await page.click('#mxp [data-part="sitemap"]');
    ok('Site map: the plan and what is on it, no money', await deckHas(page, '.oqd-part-sitemap svg[data-plan="design"]') && await deckHas(page, '[data-role="design-schedule"]') && (await deckText(page)).indexOf(sell) < 0);
    ok('nothing runs off the side (desk, site map)', (await page.evaluate(sideways)).length === 0, await page.evaluate(sideways));
    await shotOf(page, '#mxp-deck', '04-sitemap-deck');
    await page.click('#mxp [data-part="proposal"]');
    /* a total typed by hand */
    await page.fill('#mxp-total', '2,400,000');
    ok('typing a total selects it', await page.isChecked('#mxp-mode-total'));
    await page.click('#mxp-preview');
    var typed = await until(page, function () { var s = document.getElementById('mxp-sell'); return s && s.textContent === '$2,400,000' ? s.textContent : null; });
    ok('a typed total is the price, and the margin follows from the server’s cost', typed === '$2,400,000' && cents((await text(page, '#mxp-margin')).split('·')[0]) === 240000000 - expectCost, await text(page, '#mxp-margin'));
    await page.fill('#mxp-markup', '25');
    ok('typing a markup selects it again', await page.isChecked('#mxp-mode-markup'));
    await page.fill('#mxp-pay', '30% on order, balance on energisation'); await page.fill('#mxp-notes', 'Includes one year of monitoring.');

    /* ── save ── */
    await page.click('#mxp-save');
    var savedMsg = await until(page, function () { var m = document.getElementById('mxp-msg'); return m && /^Saved as /.test(m.textContent) ? m.textContent : null; }, null, 20000);
    var recs = quotesFor(PID), rec = recs[0] || {}, sell25 = Math.round(expectCost * 1.25 / 100) * 100;
    ok('Save keeps the proposal: one record, from a drawing, for this project', !!savedMsg && recs.length === 1 && rec.source === 'design' && rec.orgId === ORG && rec.status === 'draft' && rec.rev === 1 && rec.unit === null && rec.layout === null, { msg: savedMsg, n: recs.length, source: rec.source });
    ok('priced on the server at the markup typed', rec.pricing && rec.pricing.sellCents === sell25 && rec.pricing.markupPct === 25 && rec.cost.totalCents.base === expectCost && cents(await text(page, '#mxp-sell')) === sell25, rec.pricing);
    ok('the record carries the system and the sanitised plan', rec.design && rec.design.system.kind === 'design' && rec.design.plan.features.length >= 8 && rec.layoutHash === read.hash, rec.design && rec.design.plan.features.length);
    var mirror = DB.data.get('projects/' + PID).maximusQuote;
    ok('the project carries the proposal’s mirror on its own key, never Prime’s', mirror && mirror.id === rec.id && mirror.status === 'draft' && !DB.data.get('projects/' + PID).prime, mirror);
    ok('the drawing itself was not touched by the proposal', JSON.stringify(DB.data.get('projects/' + PID).editorV2) === JSON.stringify(proj.editorV2));
    ok('the dialog reads Draft, with the number', /Draft · not sent/.test(await text(page, '#mxp-status')) && (await text(page, '#mxp-bar')).indexOf(rec.quoteNo) >= 0, await text(page, '#mxp-bar'));
    ok('and links to the Quote Desk', await page.getAttribute('#mxp-desk', 'href') === '/rfq.html#customer-' + rec.id, await page.getAttribute('#mxp-desk', 'href'));
    ok('the terms typed are on the proposal', /30% on order, balance on energisation/.test(await deckText(page)) && /Includes one year of monitoring/.test(await deckText(page)));
    await shot(page, '05-saved-desk');

    /* ── print, download ── */
    await page.click('#mxp-print');
    var printed = await until(page, function () { var f = document.getElementById('omega-quote-deck-print'); try { var d = f && f.contentDocument; return d && d.querySelector('.oqd') && d.querySelector('svg[data-plan="design"]') ? d.title : null; } catch (e) { return null; } }, null, 8000);
    ok('Print prints the same deck, plan included', !!printed && printed.indexOf(rec.quoteNo) >= 0, printed);
    await page.click('#mxp [data-part="sitemap"]'); await page.click('#mxp-print');
    var printedMap = await until(page, function () { var f = document.getElementById('omega-quote-deck-print'); try { var d = f && f.contentDocument; return d && d.querySelector('.oqd-part-sitemap [data-role="design-schedule"]') ? d.title : null; } catch (e) { return null; } }, null, 8000);
    ok('the site map prints on its own', /^Site map /.test(printedMap || ''), printedMap);
    await page.click('#mxp [data-part="quote"]'); await page.click('#mxp-print');
    var printedQuote = await until(page, function () { var f = document.getElementById('omega-quote-deck-print'); try { var d = f && f.contentDocument; return d && d.querySelector('.oqd-part-quote') && !d.querySelector('svg') ? d.title : null; } catch (e) { return null; } }, null, 8000);
    ok('and so does the quote', !!printedQuote, printedQuote);
    await page.click('#mxp [data-part="proposal"]');
    var dl = page.waitForEvent('download', { timeout: 8000 }).catch(function () { return null; });
    await page.click('#mxp-download');
    var file = await dl, saved = file ? fs.readFileSync(await file.path(), 'utf8') : '';
    ok('Download gives the proposal as a page of its own', !!file && /-proposal\.html$/.test(file.suggestedFilename()) && /^<!doctype html>/i.test(saved) && /data-plan="design"/.test(saved) && saved.indexOf(rec.quoteNo) > 0 && saved.indexOf(await text(page, '#mxp-cost')) < 0, file && file.suggestedFilename());

    /* ── send: a link, shown once ── */
    before = calls.quote.length;
    await page.click('#mxp-send');
    await page.waitForSelector('#mxp-sendpanel', { state: 'visible', timeout: 5000 });
    ok('Send asks how, on the page', await page.isChecked('#mxp-deliver-email') && /Email the link to dana@riverside\.example/.test(await text(page, '#mxp-sendpanel')) && calls.quote.slice(before).every(function (c) { return c.method === 'GET'; }), await text(page, '#mxp-sendpanel'));
    await shot(page, '06-send-desk');
    await page.check('#mxp-deliver-link');
    await page.click('#mxp-send-now');
    var link1 = await until(page, function () { var i = document.getElementById('mxp-link'); return i && i.value ? i.value : null; });
    var sendCall = calls.quote.slice(before).filter(function (c) { return c.body && c.body.action === 'send'; })[0] || {};
    ok('the link is made and shown once', /\/quote\?id=qt-[a-f0-9]{16}&key=[a-f0-9]{48}$/.test(link1 || '') && sendCall.status === 200 && sendCall.body.deliver === 'link' && /^snd_[a-z0-9]+$/.test(sendCall.body.sendId), { link: link1, send: sendCall.body });
    ok('the proposal reads sent', /Sent · not opened yet/.test(await text(page, '#mxp-status')) && DB.data.get('customer_quotes/' + rec.id).status === 'sent' && DB.data.get('projects/' + PID).maximusQuote.status === 'sent', await text(page, '#mxp-status'));
    ok('the record keeps only the key’s hash', JSON.stringify(DB.data.get('customer_quotes/' + rec.id)).indexOf((/key=([a-f0-9]{48})$/.exec(link1 || '') || [])[1] || 'x') < 0);
    await closeProposal(page);

    /* ── the drawing changes: a charger placed, the drawing saved ── */
    await page.click('#stages [data-stage="design"]');
    await page.click('[data-equip="charger"]');
    var cv = await page.$eval('#cv', function (c) { var r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    var nUnits = await page.evaluate(function () { return OmegaEditorV2App.debug().units.length; });
    await page.mouse.move(cv.x + cv.w * 0.5, cv.y + cv.h * 0.5); await page.mouse.click(cv.x + cv.w * 0.62, cv.y + cv.h * 0.3);
    await page.keyboard.press('Escape');
    ok('a charger is placed on the drawing', await page.evaluate(function () { return OmegaEditorV2App.debug().units.length; }) === nUnits + 1, nUnits);
    await page.click('#btn-save');
    await until(page, function () { return document.getElementById('save-state').textContent === 'Saved to workspace' ? 1 : null; });
    await openProposal(page);
    var staleWords = await until(page, function () { var s = document.getElementById('mxp-stale'); return s ? s.textContent : null; });
    ok('the saved proposal is loaded, and it says the drawing changed since it was priced', /drawing changed since this was priced; save it again/.test(staleWords || '') && /Sent · not opened yet/.test(await text(page, '#mxp-status')) && await page.inputValue('#mxp-company') === 'Riverside Cold Chain' && await page.inputValue('#mxp-markup') === '25', staleWords);
    ok('its form is the saved one', await page.inputValue('#mxp-pay') === '30% on order, balance on energisation' && await page.inputValue('#mxp-email') === 'dana@riverside.example' && await page.isChecked('#mxp-mode-markup'));
    before = calls.quote.length;
    await page.click('#mxp-send');
    await page.waitForSelector('#mxp-sendpanel', { state: 'visible', timeout: 15000 });
    var rec2 = DB.data.get('customer_quotes/' + rec.id), after = calls.quote.slice(before).filter(function (c) { return c.body; }).map(function (c) { return c.body.action; });
    ok('Send saves it again first: re-priced on the changed drawing, a new revision, a draft', after.join() === 'save' && rec2.rev === 2 && rec2.status === 'draft' && rec2.pricing.sellCents > sell25 && rec2.design.system.sizes.chargerCount === 1 && rec2.layoutHash !== rec.layoutHash, { after: after, rev: rec2.rev, sell: rec2.pricing && rec2.pricing.sellCents });
    ok('the old link no longer opens', (await door(QUOTE, 'GET', null, { id: rec.id, key: (/key=([a-f0-9]{48})$/.exec(link1) || [])[1] }, '')).status !== 200);
    await page.check('#mxp-deliver-link');
    await page.fill('#mxp-message', 'Dana, the revised layout with the charger you asked for.');
    await page.click('#mxp-send-now');
    var link2 = await until(page, function (old) { var i = document.getElementById('mxp-link'); return i && i.value && i.value !== old ? i.value : null; }, link1);
    ok('a new link for the new revision', /\/quote\?id=qt-[a-f0-9]{16}&key=[a-f0-9]{48}$/.test(link2 || '') && link2 !== link1 && !(await page.$('#mxp-stale')), link2);
    await closeProposal(page);

    /* ── the customer: on a phone first, then at a desk, where they approve ── */
    var quoteUrl = base + new URL(link2).pathname + new URL(link2).search;
    var phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await wire(phone, base, errors, 'phone');
    var cq = await phone.newPage(); watch(cq, errors, 'customer-phone');
    await cq.goto(quoteUrl);
    var cdeck = await until(cq, function () { var d = document.querySelector('#deck .oqd'); return d && d.querySelector('svg[data-plan="design"]') ? d.textContent : null; }, null, 15000);
    ok('the customer’s page draws the design proposal on a phone', !!cdeck && /Riverside Cold Chain/.test(cdeck) && /Scope of work/.test(cdeck) && /EV charger|charger/i.test(cdeck), cdeck && cdeck.slice(0, 200));
    ok('with the price, and no cost, margin or markup', cdeck.indexOf('$' + (rec2.pricing.sellCents / 100).toLocaleString('en-US')) >= 0 && cdeck.indexOf('$' + (rec2.cost.totalCents.base / 100).toLocaleString('en-US')) < 0 && !/margin|markup|contingency/i.test(await text(cq, 'body')));
    ok('no sideways scroll on the customer’s phone', await cq.evaluate(function () { return document.documentElement.scrollWidth <= window.innerWidth + 1; }), await cq.evaluate(function () { return [document.documentElement.scrollWidth, window.innerWidth]; }));
    await shot(cq, '07-customer-phone');
    await cq.click('#parts [data-part="sitemap"]');
    ok('Site map on the phone: the plan and its schedule', await cq.evaluate(function () { var d = document.getElementById('deck'); return !!d.querySelector('.oqd-part-sitemap svg[data-plan="design"]') && !!d.querySelector('[data-role="design-schedule"]') && document.documentElement.scrollWidth <= window.innerWidth + 1; }));
    await cq.evaluate(function () { var s = document.querySelector('#deck .oqd-planbox'); if (s) s.scrollIntoView(); });
    await shot(cq, '08-customer-phone-sitemap');
    await cq.click('#parts [data-part="quote"]');
    ok('Quote on the phone: no plan', await cq.evaluate(function () { var d = document.getElementById('deck'); return !!d.querySelector('.oqd-part-quote') && !d.querySelector('svg') && document.documentElement.scrollWidth <= window.innerWidth + 1; }));
    ok('the proposal reads viewed once the customer opened it', DB.data.get('customer_quotes/' + rec.id).status === 'viewed');
    await phone.close();
    var cd = await desk.newPage(); watch(cd, errors, 'customer-desk');
    await cd.goto(quoteUrl);
    await until(cd, function () { return document.querySelector('#deck .oqd svg[data-plan="design"]') ? 1 : null; });
    ok('no sideways scroll on the customer’s desk', await cd.evaluate(function () { return document.documentElement.scrollWidth <= window.innerWidth + 1; }));
    await shot(cd, '09-customer-desk');
    var orders0 = keysOf('orders/').length;
    await cd.fill('#ap-name', 'Dana Ruiz'); await cd.fill('#ap-title', 'Director of Facilities'); await cd.check('#ap-agree'); await cd.click('#ap-go');
    var chip = await until(cd, function () { var s = document.getElementById('state'); return s && /Approved/.test(s.textContent) ? s.textContent : null; });
    var rec3 = DB.data.get('customer_quotes/' + rec.id);
    ok('the customer approves on the page', chip === 'Approved' && rec3.status === 'approved' && rec3.acceptance.approvedBy.name === 'Dana Ruiz', chip);
    ok('no Omega Logic order is made for a drawing’s proposal', keysOf('orders/').length === orders0 && !rec3.handoff && DB.data.get('projects/' + PID).maximusQuote.status === 'approved', rec3.handoff);
    await cd.close();

    /* ── back in the editor: approved, and what that means ── */
    await openProposal(page);
    var appr = await until(page, function () { var a = document.getElementById('mxp-approved'); return a ? a.textContent : null; });
    ok('the dialog reads approved, by whom, and that no order was made automatically', /Approved by Dana Ruiz/.test(appr || '') && /No Omega Logic order is made automatically/.test(appr || '') && /Approved/.test(await text(page, '#mxp-status')), appr);
    await shot(page, '10-approved-desk');
    await closeProposal(page);

    /* ── the rep, on a phone: the saved project reopened ── */
    var hand = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
    await wire(hand, base, errors, 'rep-phone');
    var ph = await openEditor(hand, base, errors, 'rep-phone', REP);
    await ph.click('#btn-open');
    await ph.getByRole('button', { name: 'Open from workspace', exact: true }).click();
    await ph.locator('#open-list button').filter({ hasText: 'Sample industrial site' }).first().click();
    ok('the saved project opens on the phone', !!(await until(ph, function (n) { return OmegaEditorV2App.debug().units.length === n && !document.getElementById('dlg-open').open ? 1 : null; }, nUnits + 1)), await text(ph, '#status'));
    await openProposal(ph);
    await until(ph, function () { return document.getElementById('mxp-status') ? 1 : null; });
    ok('the proposal is loaded on the phone: its form first', await ph.inputValue('#mxp-company') === 'Riverside Cold Chain' && await ph.isVisible('#mxp-form') && !(await ph.isVisible('#mxp-view')) && await ph.isVisible('#mxp-tab-view'));
    ok('nothing runs off the side (phone, details)', (await ph.evaluate(sideways)).length === 0, await ph.evaluate(sideways));
    ok('the dialog fills the phone and its buttons are reachable', await ph.evaluate(function () { var r = document.getElementById('mxp').getBoundingClientRect(), b = document.getElementById('mxp-save').getBoundingClientRect(); return r.width >= 370 && r.bottom <= window.innerHeight + 1 && b.bottom <= window.innerHeight + 1 && b.height >= 30; }),
      await ph.evaluate(function () { var r = document.getElementById('mxp').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, window.innerWidth, window.innerHeight]; }));
    await shot(ph, '11-phone-details');
    await ph.click('#mxp-tab-view');
    ok('the Proposal tab shows the deck and the seller’s figures', await ph.isVisible('#mxp-deck') && await ph.isVisible('#mxp-rep') && !(await ph.isVisible('#mxp-form')) && await deckHas(ph, 'svg[data-plan="design"]'));
    ok('nothing runs off the side (phone, proposal)', (await ph.evaluate(sideways)).length === 0, await ph.evaluate(sideways));
    await shot(ph, '12-phone-proposal');
    await ph.click('#mxp [data-part="sitemap"]');
    ok('the site map part on the phone', await deckHas(ph, '.oqd-part-sitemap [data-role="design-schedule"]') && (await ph.evaluate(sideways)).length === 0, await ph.evaluate(sideways));
    /* a new proposal from the approved one: Save starts another */
    await ph.click('#mxp-tab-form');
    before = calls.quote.length;
    await ph.click('#mxp-preview');
    var phPrev = await until(ph, function () { var c = document.querySelector('#mxp-bar .mxp-chip'); return c && /Preview · not saved|Approved/.test(c.textContent) && document.getElementById('mxp').getAttribute('data-tab') === 'view' ? c.textContent : null; }, null, 20000);
    ok('Preview works on the phone and turns to the proposal', !!phPrev && calls.quote.slice(before).some(function (c) { return c.body && c.body.action === 'preview' && c.status === 200 && !c.body.id; }), phPrev);
    ok('nothing runs off the side (phone, after a preview)', (await ph.evaluate(sideways)).length === 0, await ph.evaluate(sideways));
    await hand.close();

    ok('every proposal call from the editor carried the rep’s sign-in', calls.quote.filter(function (c) { return c.body && /^(preview|save|send)$/.test(c.body.action); }).every(function (c) { return c.auth; }));
    ok('no unexpected server error', serverErrs.length === 0, serverErrs);
    ok('no page error and no browser dialog', errors.length === 0, errors);
  } catch (e) {
    fails++; console.log('FAIL the run stopped: ' + (e && e.stack || e));
    if (errors.length) console.log('page errors: ' + JSON.stringify(errors).slice(0, 1500));
    if (serverErrs.length) console.log('server errors: ' + JSON.stringify(serverErrs).slice(0, 1500));
  } finally {
    if (browser) await browser.close().catch(function () {});
    server.close();
  }
  console.log(fails ? ('render-maximus-proposal: ' + fails + ' of ' + checks + ' checks FAILED') : ('render-maximus-proposal: ' + checks + ' checks passed'));
  process.exit(fails ? 1 : 0);
})();
