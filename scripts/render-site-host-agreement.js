#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The Site Host Agreement, run end to end in Chromium with the network
 * blocked: the REAL door (api/site-host-agreement.js) on the Firestore
 * double (scripts/_lib/firestore-double.js, api/_lib/admin mocked as the
 * endpoint tests mock it) behind /api/, the real pages in front of it.
 *
 *   Desktop  Omega Maximus (editor-v2.html) → Outputs → Site host agreement.
 *            A drawing that is not saved is saved first, through the
 *            editor's own save. The form opens filled from the workspace's
 *            company record and the drawing, each with its source; a party
 *            and the signers are typed, a clause is reworded, put back and
 *            reworded again, and the document on the right follows the
 *            server's preview. Save, Download (a complete HTML document),
 *            Print (a hidden frame), Send as links (no mailbox on this
 *            server), Sign as developer. The Site Host opens agreement.html
 *            on their own link with no sign-in, signs, and reads the
 *            executed copy with its certificate; the editor then shows the
 *            same. A wrong key and a cut link open nothing.
 *   Phone    390 x 844, the same road: the dialog fills the screen, Form and
 *            Document take turns, the next site starts from the workspace's
 *            last agreement, it is sent with blanks by email (a stand-in
 *            SMTP transport), and both signers sign on a phone from their
 *            own emailed links; the decline form opens and goes back.
 *
 * Fails on a page error, a browser dialog, a server error, sideways scroll,
 * a control off the screen, or a step that does not land. Nothing leaves the
 * machine: every request off this server is refused, but for the editor's
 * one Firestore write, which is answered here. SHA_SHOTS=<dir> saves a
 * screenshot of each screen; without it nothing is written anywhere.
 * Every name here is a stand-in.
 */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http'), assert = require('node:assert/strict');
var ROOT = path.join(__dirname, '..'), HOST = '127.0.0.1', SHOTS = process.env.SHA_SHOTS || '';
var checks = 0;
function ok(c, m) { assert.ok(c, m); checks++; }
function eq(a, b, m) { assert.deepEqual(a, b, m); checks++; }

/* ── the server: the real door on the Firestore double ──────────────── */
delete process.env.MAIL_USER; process.env.MAIL_PASS = 'test-pass'; delete process.env.MAIL_FROM; delete process.env.PUBLIC_BASE_URL; delete process.env.TENANT_WILDCARD_LIVE;
var SENT = [];
var nm = require.resolve('nodemailer', { paths: [path.join(ROOT, 'api', '_lib')] });
require.cache[nm] = { id: nm, filename: nm, loaded: true, exports: { createTransport: function () { return { sendMail: function (msg) { SENT.push(msg); return Promise.resolve({ messageId: 'm' + SENT.length }); } }; } } };

var F = require('./_lib/firestore-double');
var DB = new F.DB(); DB.serial = true;
var ORG = 'northgate.example', DEV_NAME = 'Northgate Storage Partners, LLC', HOST_NAME = 'Harbor Cold Storage LLC, an Arizona limited liability company';
var REP = { uid: 'u1', email: 'riley@northgate.example', orgId: ORG, staff: false, claims: { email_verified: true, name: 'Riley Stone' } };
function httpError(st, m) { var e = new Error(m); e.status = st; return e; }
function safeOrg(v) { var s = String(v == null ? '' : v).trim().toLowerCase(); return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : ''; }
async function isTenantAdmin(c, org) { if (c.staff) return true; if (c.orgId !== org) return false; var s = await DB.doc('omega_orgs/' + org + '/members/' + c.uid).get(); var d = s.exists ? s.data() : null; return !!d && d.status !== 'disabled' && (d.role === 'owner' || d.role === 'admin'); }
F.mock('../api/_lib/admin', { handler: function (fn) { return fn; }, httpError: httpError, db: function () { return DB; }, init: function () { return {}; },
  authenticate: function (req) { return (req.headers || {}).authorization === 'Bearer rep-token' ? Promise.resolve(JSON.parse(JSON.stringify(REP))) : Promise.reject(httpError(401, 'missing bearer token')); },
  safeOrg: safeOrg, orgOf: function (e) { return safeOrg(String(e || '').split('@')[1]); }, isDegraded: function () { return false; }, isTenantAdmin: isTenantAdmin,
  clientAdmin: async function (c, org) { if (!(await isTenantAdmin(c, org))) return false; var s = await DB.doc('omega_orgs/' + org).get(); return s.exists && (s.data() || {}).status === 'active'; },
  canActInOrg: async function (c, org) { return c.staff || c.orgId === org; },
  billingOf: async function (org) { var s = await DB.doc('omega_orgs/' + org + '/billing/current').get(); return s.exists ? s.data() : {}; },
  FieldValue: function () { return { serverTimestamp: function () { return Date.now(); } }; } });
var DOOR = require('../api/site-host-agreement');

DB.seed('omega_orgs/' + ORG, { name: 'Northgate', slug: 'northgate', status: 'active', domains: [], colors: { primary: '#1f4e79' }, exportBrand: { tagline: 'Storage where the grid needs it' },
  company: { legalName: DEV_NAME, address: { line1: '100 Harbor Way', line2: 'Suite 4', city: 'Wilmington', state: 'DE', postalCode: '19801', country: 'US' }, phone: '(555) 010-0100', email: 'notices@northgate.example', website: 'https://northgate.example' } });
DB.seed('omega_orgs/' + ORG + '/billing/current', { tier: 'standard', toolOverrides: { siteplantrial: true } });
DB.seed('omega_orgs/' + ORG + '/members/u1', { role: 'admin', status: 'active', name: 'Riley Stone', email: REP.email });

var serverErrs = [], calls = [];
var MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function readBody(req) { return new Promise(function (resolve) { var b = []; req.on('data', function (c) { b.push(c); }); req.on('end', function () { resolve(Buffer.concat(b).toString('utf8')); }); }); }
var server = http.createServer(function (req, res) {
  var u = new URL(req.url, 'http://' + HOST), p = u.pathname;
  function json(status, body, headers) { res.writeHead(status, Object.assign({ 'Content-Type': 'application/json' }, headers || {})); res.end(JSON.stringify(body)); }
  if (p === '/api/site-host-agreement') {
    return readBody(req).then(function (raw) {
      var body = {}, query = {}, headers = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch (e) { body = null; }
      u.searchParams.forEach(function (v, k) { query[k] = v; });
      var out = { setHeader: function (k, v) { headers[k] = v; } };
      calls.push(req.method + ' ' + (query.projectId ? 'project' : query.key ? 'public' : query.id ? 'id' : (body && body.action) || ''));
      return Promise.resolve().then(function () { return DOOR({ method: req.method, headers: req.headers, body: body, query: query, socket: req.socket }, out); })
        .then(function (b) { json(200, b, headers); }, function (e) { if (!e.status || e.status >= 500) serverErrs.push(String(e && e.stack || e).slice(0, 600)); json(e.status || 500, { error: e.message }, headers); });
    });
  }
  /* the editor asks whether the workspace holds Omega Maximus; this one does */
  if (p === '/api/maximus-access') return json(200, { held: true });
  if (p.indexOf('/api/') === 0) return json(404, { error: 'not served in this check' });
  /* vercel.json cleanUrls: /agreement is agreement.html */
  var file = path.resolve(ROOT, '.' + p);
  if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html';
  if (file.indexOf(ROOT + path.sep) !== 0 || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(file));
});

/* ── the browser ────────────────────────────────────────────────────── */
var chromium = require(process.env.PLAYWRIGHT || 'playwright').chromium;
var base = '', pageErrs = [], dialogs = [], blocked = {}, shotN = 0;
function decoded(v) { if (v.mapValue) return unpack(v.mapValue.fields || {}); if (v.arrayValue) return (v.arrayValue.values || []).map(decoded); if ('nullValue' in v) return null; return v.stringValue !== undefined ? v.stringValue : v.doubleValue !== undefined ? v.doubleValue : v.booleanValue !== undefined ? v.booleanValue : null; }
function unpack(v) { var o = {}; Object.keys(v).forEach(function (k) { o[k] = decoded(v[k]); }); return o; }
async function watch(page, who) {
  page.on('pageerror', function (e) { pageErrs.push(who + ': ' + e.message); });
  page.on('dialog', function (d) { dialogs.push(who + ': ' + d.type() + ' ' + d.message()); d.dismiss().catch(function () {}); });
  await page.route('**/*', function (route) {
    var url = route.request().url();
    if (url.indexOf(base) === 0) return route.continue();
    /* the editor's first save of a drawing is one Firestore write: answered here, into the double */
    if (url.indexOf('https://firestore.googleapis.com/') === 0 && /:commit$/.test(url) && route.request().headers().authorization === 'Bearer rep-token') {
      var w = route.request().postDataJSON().writes[0], key = w.update.name.split('/documents/')[1];
      if (DB.data.has(key)) return route.fulfill({ status: 409, json: { error: 'exists' } });
      DB.seed(key, unpack(w.update.fields));
      return route.fulfill({ json: { writeResults: [{}] } });
    }
    var h = ''; try { h = new URL(url).host; } catch (e) { h = url.slice(0, 40); }
    blocked[h] = (blocked[h] || 0) + 1;
    return route.abort();
  });
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, String(++shotN).padStart(2, '0') + '-' + name + '.png') });
}
async function fullShot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, String(++shotN).padStart(2, '0') + '-' + name + '.png'), fullPage: true });
}
/* nothing wider than the screen, anywhere on the page */
async function noSideways(page, label) {
  var m = await page.evaluate(function () {
    var d = document.documentElement, wide = [], all = document.querySelectorAll('main *, #doc *'), i, r;
    /* a shape inside a drawing is cut off by the drawing's own frame: the frame is what is measured */
    for (i = 0; i < all.length; i++) { if (all[i].ownerSVGElement) continue; r = all[i].getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && getComputedStyle(all[i]).position !== 'fixed') wide.push(all[i].tagName + '.' + all[i].getAttribute('class') + ' ' + Math.round(r.right)); }
    return { w: innerWidth, page: d.scrollWidth, body: document.body.scrollWidth, wide: wide.slice(0, 5) };
  });
  ok(m.page <= m.w + 1 && m.body <= m.w + 1, label + ': the page does not scroll sideways ' + JSON.stringify(m));
  eq(m.wide, [], label + ': nothing reaches past the right edge');
}
/* the dialog is on the screen, and so is every control in it */
async function dialogFits(page, label) {
  var m = await page.evaluate(function () {
    var d = document.getElementById('sha-ed'), r = d.getBoundingClientRect(), out = { w: innerWidth, h: innerHeight, box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], lost: [], scroll: [] };
    var ctl = d.querySelectorAll('.she-top button, .she-seg button, .she-tabs button, .she-bar button, .she-form input, .she-form select, .she-form textarea, .she-form button'), i, b;
    for (i = 0; i < ctl.length; i++) { b = ctl[i].getBoundingClientRect(); if (!b.width) continue; if (b.left < -1 || b.right > innerWidth + 1) out.lost.push((ctl[i].id || ctl[i].textContent || ctl[i].tagName).slice(0, 30) + ' ' + Math.round(b.left) + '..' + Math.round(b.right)); }
    ['.she-form', '.she-right', '.she-bar', '.she-tabs', '.she-top'].forEach(function (s) { var e = d.querySelector(s); if (e && e.getBoundingClientRect().width && e.scrollWidth > e.clientWidth + 1) out.scroll.push(s + ' ' + e.scrollWidth + '>' + e.clientWidth); });
    out.doc = document.documentElement.scrollWidth;
    return out;
  });
  ok(m.box[0] >= 0 && m.box[1] >= 0 && m.box[2] <= m.w + 1 && m.box[3] <= m.h + 1, label + ': the dialog is on the screen ' + JSON.stringify(m.box));
  eq(m.lost, [], label + ': every control in the dialog is on the screen');
  eq(m.scroll, [], label + ': no part of the dialog scrolls sideways');
  return m;
}
/* the agreement reads the same wherever it is drawn: the page around it (the
   editor styles p, h2 and header for itself) must not restyle it */
async function docReads(page, root, label) {
  var m = await page.evaluate(function (root) {
    var d = document.querySelector(root + ' .sha-doc'), head = d.querySelector('.sha-head'), last = head.querySelector('.sha-contact') || head.querySelector('.sha-tag') || head.querySelector('.sha-name');
    var p = d.querySelector('.sha-p'), cs = getComputedStyle(p), ds = getComputedStyle(d), h = head.getBoundingClientRect(), c = last.getBoundingClientRect(), mk = head.querySelector('.sha-mark').getBoundingClientRect(), nm = head.querySelector('.sha-name').getBoundingClientRect();
    return { ruleUnderTheLetterhead: h.bottom >= c.bottom + 2, markBesideTheName: mk.right <= nm.left && mk.top < nm.bottom, paragraphColour: cs.color, ink: ds.color, paragraphSize: cs.fontSize, size: ds.fontSize,
      recitalIndent: parseFloat(getComputedStyle(d.querySelector('.sha-recital')).marginLeft) > 5, sectionColour: getComputedStyle(d.querySelector('.sha-sec')).color };
  }, root);
  eq([m.ruleUnderTheLetterhead, m.markBesideTheName, m.paragraphColour, m.paragraphSize, m.recitalIndent, m.ink, m.sectionColour], [true, true, m.ink, m.size, true, 'rgb(34, 34, 34)', 'rgb(27, 36, 48)'], label + ': the agreement reads as it does on paper ' + JSON.stringify(m));
}
function msg(page) { return page.locator('#sha-ed .she-msg'); }
async function said(page, re, label) {
  try { await page.waitForFunction(function (src) { var m = document.querySelector('#sha-ed .she-msg'); return !!m && new RegExp(src).test(m.textContent); }, re.source, { timeout: 15000 }); }
  catch (e) { assert.fail(label + ': the dialog said \u201c' + (await msg(page).textContent().catch(function () { return ''; })) + '\u201d, expected ' + re); }
  checks++;
}
/* fill what a tab holds of `values`; says which keys it filled */
async function fillTab(page, tab, values, done) {
  await page.click('#sha-ed [data-tab="' + tab + '"]');
  var keys = Object.keys(values), i, sel, kind;
  for (i = 0; i < keys.length; i++) {
    sel = '#sha-ed #she-' + keys[i].replace(/\./g, '-');
    if (!(await page.locator(sel).count())) continue;
    kind = await page.locator(sel).evaluate(function (e) { return e.tagName === 'SELECT' ? 'select' : e.type; });
    if (kind === 'checkbox') await page.setChecked(sel, !!values[keys[i]]);
    else if (kind === 'select') await page.selectOption(sel, String(values[keys[i]]));
    else await page.fill(sel, String(values[keys[i]]));
    done[keys[i]] = tab;
  }
}
/* the editor, signed in as the rep, at the Outputs panel */
async function openEditor(ctx, who) {
  var page = await ctx.newPage();
  await watch(page, who);
  await page.goto(base + '/editor-v2.html');
  await page.waitForFunction(function () { return !!window.OmegaEditorV2App && !!window.OmegaEditorV2Agreement && !!window.OmegaShaDoc; });
  /* the OMEGA mark holds the page until it is known (at most 4 s) */
  await page.waitForFunction(function () { return !document.documentElement.classList.contains('omega-loading'); }, null, { timeout: 20000 });
  await page.evaluate(function (rep) {
    var u = { uid: rep.uid, email: rep.email, emailVerified: true, getIdToken: function () { return Promise.resolve('rep-token'); }, getIdTokenResult: function () { return Promise.resolve({ claims: { orgId: rep.orgId, email_verified: true } }); } };
    var db = { collection: function () { return { doc: function (id) { return { get: function () { return Promise.resolve({ exists: false, id: id, data: function () { return null; } }); } }; } }; } };
    window.firebase = { auth: function () { return { currentUser: u }; }, firestore: function () { return db; } };
    window.OmegaEditorV2Auth.whenReady = function () { return Promise.resolve(u); };
    window.OmegaEditorV2Auth.idToken = function () { return Promise.resolve('rep-token'); };
  }, REP);
  return page;
}
/* Outputs → Site host agreement. The editor's own chrome is clicked in the
   DOM (its phone layout is the editor check's to judge, not this one's). */
async function openDialog(page) {
  await page.evaluate(function () { document.querySelector('#stages [data-stage="outputs"]').click(); });
  await page.waitForSelector('#btn-agreement', { state: 'attached' });
  await page.evaluate(function () { document.getElementById('btn-agreement').click(); });
  await page.waitForFunction(function () { var d = document.getElementById('sha-ed'); return !!d && d.open; });
}
function local(url) { return base + url.replace(/^https:\/\/[^/]+/, ''); }
function agreements() { var out = []; DB.data.forEach(function (v, k) { if (/^site_host_agreements\/[^/]+$/.test(k)) out.push(v); }); return out; }
function urlIn(m) { return /https:\/\/[a-z0-9.-]+\/agreement\?id=sha-[a-f0-9]{16}&key=[a-f0-9]{48}/.exec(m.text)[0]; }

var PARTY = { 'dev.short': 'Northgate', 'dev.entityState': 'Delaware', 'dev.entityType': 'limited liability company', 'dev.attn': 'Riley Stone',
  'host.name': HOST_NAME, 'host.attn': 'Dana Ruiz', 'host.street': '29 W Main St', 'host.cityStateZip': 'Mesa, AZ 85201', 'host.email': 'office@harborcold.example', 'host.phone': '(555) 010-0111' };
var REST = { 'effectiveDate': '2027-01-15', 'term.option': '1', 'property.address': '29 W Main St', 'property.cityStateZip': 'Mesa, AZ 85201', 'property.apn': '138-45-001', 'config.ftm': true,
  'bess.model': 'Acme Cube 1000', 'site.sqft': '3200', 'utility.provider': 'Salt River Project', 'utility.poi': '12.47 kV pad-mount at the north lot line',
  'rent.rate': '4.50', 'rent.escalationPct': '2', 'legal.cap': '2500', 'law.state': 'Arizona', 'law.venue': 'Maricopa County, Arizona', 'law.mediation': 'Phoenix, Arizona' };
var NEW_19 = 'Neither Party issues a press release about this Agreement without the other Party\u2019s written consent.';

async function desktop(browser) {
  var ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  var page = await openEditor(ctx, 'editor');
  await openDialog(page);

  /* a drawing that is not in the workspace yet is saved first, by the editor's own save */
  await page.waitForFunction(function () { return /has not been saved to your workspace yet/.test(document.getElementById('sha-ed').textContent); });
  ok(/prepared from the drawing saved to your workspace/.test(await page.locator('#sha-ed .she-empty').innerText()), 'it says what the agreement is made from');
  await shot(page, 'desktop-not-saved');
  await page.click('#sha-ed .she-empty button.she-pri');
  await page.waitForSelector('#sha-ed .she-form');
  var projects = []; DB.data.forEach(function (v, k) { if (/^projects\//.test(k)) projects.push([k, v]); });
  eq([projects.length, projects[0][1].orgId, projects[0][1].editor, !!projects[0][1].editorV2], [1, ORG, 'v2', true], 'the drawing was saved to the workspace by the editor itself');
  var projectId = projects[0][0].split('/')[1];

  /* the form: what the records and the drawing already say, with where each came from */
  await page.waitForSelector('#sha-ed .she-right .sha-doc[data-status="draft"]');
  ok(/Site host agreement \u2014 Sample industrial site/.test(await page.locator('#sha-ed-title').textContent()), 'the dialog is this project\u2019s');
  eq(await page.locator('#sha-ed .she-chip').textContent(), 'Draft \u00b7 not saved yet');
  eq(await page.inputValue('#she-dev-name'), DEV_NAME, 'the developer is the workspace\u2019s own company');
  ok(/from your company record/.test(await page.locator('#sha-ed .she-f[data-field="dev.name"] .she-src').textContent()), 'and it says so');
  eq([await page.inputValue('#she-dev-email'), await page.inputValue('#she-dev-street'), await page.inputValue('#she-dev-cityStateZip')], ['notices@northgate.example', '100 Harbor Way, Suite 4', 'Wilmington, DE 19801']);
  eq(await page.inputValue('#she-host-name'), '', 'the Site Host is never guessed');
  await page.click('#sha-ed [data-tab="site"]');
  eq([await page.inputValue('#she-bess-mw'), await page.inputValue('#she-bess-mwh'), await page.inputValue('#she-bess-count')], ['0.5', '1', '1'], 'the system is the drawing\u2019s');
  ok(/from the drawing/.test(await page.locator('#sha-ed .she-f[data-field="bess.mw"] .she-src').textContent()), 'and says so');
  ok(await page.isChecked('#she-include-plan'), 'the site plan is attached unless it is taken off');
  var first = await page.evaluate(function () { var d = document.querySelector('#sha-ed .she-right .sha-doc'); return { sections: d.querySelectorAll('[data-section]').length, exhibits: [].map.call(d.querySelectorAll('[data-exhibit]'), function (e) { return e.getAttribute('data-exhibit'); }), blanks: d.querySelectorAll('.sha-blank').length, plan: !!d.querySelector('[data-plan] svg'), bank: !!d.querySelector('[data-bank-note]'), text: d.innerText }; });
  eq([first.sections, first.exhibits, first.plan, first.bank], [24, ['A', 'B', 'B-1', 'C', 'D'], true, true], 'the document on the right: 24 sections, the exhibits, the plan off the drawing');
  ok(first.blanks > 10 && first.text.indexOf(DEV_NAME) >= 0 && /DRAFT/.test(first.text) === false, 'the developer filled in, the rest still blank');
  ok(Number(await page.locator('#sha-ed [data-tab="send"] .she-count').textContent()) > 10, 'the Send tab counts the blanks');
  await dialogFits(page, 'desktop form');
  await docReads(page, '#sha-ed .she-right', 'in the editor');
  await shot(page, 'desktop-form');

  /* a party and the signers */
  var done = {};
  await fillTab(page, 'parties', PARTY, done);
  await page.fill('#she-signer-developer-name', 'Riley Stone'); await page.fill('#she-signer-developer-title', 'Managing Member'); await page.fill('#she-signer-developer-email', 'riley@northgate.example');
  await page.fill('#she-signer-host-name', 'Dana Ruiz'); await page.fill('#she-signer-host-title', 'Owner'); await page.fill('#she-signer-host-email', 'dana@harborcold.example');
  eq(Object.keys(done).sort(), Object.keys(PARTY).sort(), 'every party field is on the Parties tab');
  await page.waitForFunction(function (n) { var d = document.querySelector('#sha-ed .she-right .sha-doc'); return !!d && d.innerText.indexOf(n) >= 0 && d.innerText.indexOf('Dana Ruiz') >= 0; }, HOST_NAME);
  eq(await page.locator('#sha-ed .she-chip').textContent(), 'Draft \u00b7 not saved yet');
  await shot(page, 'desktop-party');
  await fillTab(page, 'site', REST, done); await fillTab(page, 'money', REST, done); await fillTab(page, 'legal', REST, done);
  eq(Object.keys(done).length, Object.keys(PARTY).length + Object.keys(REST).length, 'every blank typed here has its field on a tab');
  ok(/Exhibit C \(the Site Host\u2019s bank details\) is never filled in here/.test(await page.locator('#sha-ed .she-form').innerText()), 'the Legal tab says the bank details are never asked for');
  var formIds = await page.evaluate(function () { return [].map.call(document.querySelectorAll('#sha-ed input, #sha-ed select, #sha-ed textarea'), function (e) { return e.id + ' ' + (e.getAttribute('aria-label') || ''); }).join('|'); });
  ok(!/bank|routing|account/i.test(formIds), 'no field of the form asks for a bank detail');

  /* a clause: reworded, put back, reworded */
  await page.click('#sha-ed [data-tab="terms"]');
  ok(/Every clause is the standard form\./.test(await page.locator('#sha-ed [data-changed-summary]').textContent()), 'every clause starts as the standard form');
  eq(await page.locator('#sha-ed [data-clause-row]').count(), 91, 'every clause of the form can be opened');
  var heads = await page.locator('#sha-ed details.she-g > summary').allTextContents();
  ok(heads.length > 24 && heads.join('|').indexOf('{{') < 0 && heads.join('|').indexOf('Section 4 \u2014 NORTHGATE\u2019S GENERAL OBLIGATIONS') + heads.join('|').indexOf("Section 4 \u2014 NORTHGATE'S GENERAL OBLIGATIONS") > -2, 'a section heading names the developer as the form has it, never a token: ' + heads[4]);
  await page.locator('#sha-ed details.she-g', { has: page.locator('[data-clause-row="19"]') }).locator('summary').click();
  await page.click('#sha-ed [data-clause-row="19"] > button');
  var ta = page.locator('#sha-ed [data-clause-row="19"] textarea');
  var standard = await ta.inputValue();
  ok(standard.length > 40 && await page.locator('#sha-ed [data-clause-row="19"] .she-row button').isDisabled(), 'it opens on the standard wording, with nothing to put back');
  await ta.fill(NEW_19);
  eq(await page.locator('#sha-ed [data-clause-row="19"] > button .she-badge').count(), 1, 'the clause is marked changed as it is typed');
  await page.waitForFunction(function (t) { var c = document.querySelector('#sha-ed .she-right [data-clause="19"]'); return !!c && c.textContent.indexOf(t) >= 0 && /sha-changed/.test(c.className); }, NEW_19);
  await page.click('#sha-ed [data-clause-row="19"] .she-row button');
  ok(/Every clause is the standard form\./.test(await page.locator('#sha-ed [data-changed-summary]').textContent()), 'Put back to standard puts it back');
  await page.waitForFunction(function (t) { var c = document.querySelector('#sha-ed .she-right [data-clause="19"]'); return !!c && c.textContent.indexOf(t) < 0 && !/sha-changed/.test(c.className); }, NEW_19);
  eq(await page.locator('#sha-ed [data-clause-row="19"] textarea').inputValue(), standard, 'word for word');
  await page.locator('#sha-ed [data-clause-row="19"] textarea').fill(NEW_19);
  await page.waitForFunction(function (t) { var c = document.querySelector('#sha-ed .she-right [data-clause="19"]'); return !!c && c.textContent.indexOf(t) >= 0; }, NEW_19);
  await page.click('#sha-ed [data-tab="money"]'); await page.click('#sha-ed [data-tab="terms"]');
  ok(/1 clause differs from the standard form: 19\./.test(await page.locator('#sha-ed [data-changed-summary]').textContent()), 'the Terms tab lists what differs');
  await shot(page, 'desktop-clause');

  /* the preview is the server's: complete, the rent worked out there */
  await page.click('#sha-ed [data-tab="send"]');
  await page.waitForSelector('#sha-ed [data-blanks="0"]');
  eq(await page.locator('#sha-ed [data-tab="send"] .she-count').count(), 0, 'no blank left to count');
  var prev = await page.evaluate(function () { var d = document.querySelector('#sha-ed .she-right .sha-doc'); return { blanks: d.querySelectorAll('.sha-blank').length, text: d.innerText, marked: /sha-marked/.test(d.className), status: d.getAttribute('data-status') }; });
  ok(/\$4\.50 per square foot multiplied by 3,200 square feet, totaling \$14,400 per year/.test(prev.text), 'the rent is the server\u2019s arithmetic');
  /* what is still marked is in the options this deal does not take (behind the meter, compute) */
  ok(prev.blanks < first.blanks && !/by and between \[/.test(prev.text) && !/totaling \$\[/.test(prev.text), 'every blank this deal needs is filled: ' + prev.blanks + ' of ' + first.blanks + ' marks left');
  eq([prev.marked, prev.status], [true, 'draft'], 'a complete draft, marked as a draft');
  ok(/Mail is not configured/.test(await page.locator('#sha-ed .she-form').innerText()), 'with no mailbox the page says the links are shared by hand');
  eq(agreements().length, 0, 'and nothing is stored until it is saved');

  /* save */
  await page.click('#sha-ed [data-act="save"]');
  await said(page, /^Draft saved\.$/, 'save');
  eq(await page.locator('#sha-ed .she-chip').textContent(), 'Draft');
  var rec = agreements()[0];
  eq([agreements().length, rec.status, rec.projectId, rec.fields.host.name, rec.clauses['19'], rec.signers.host.email, !!rec.plan], [1, 'draft', projectId, HOST_NAME, NEW_19, 'dana@harborcold.example', true], 'the draft is on the server');
  ok(/Site host agreement saved\./.test(await page.locator('#status').textContent()), 'and the editor\u2019s status line says so');

  /* download: a whole document that opens by itself */
  var dl = page.waitForEvent('download');
  await page.click('#sha-ed [data-act="download"]');
  var file = await dl, html = fs.readFileSync(await file.path(), 'utf8');
  ok(/-site-host-agreement\.html$/.test(file.suggestedFilename()), 'Download names the file: ' + file.suggestedFilename());
  ok(html.indexOf('<!DOCTYPE html>') === 0 && html.indexOf('@page{size:letter') > 0 && html.indexOf('Harbor Cold Storage LLC') > 0 && html.indexOf('Neither Party issues a press release about this Agreement') > 0 && !/<script/i.test(html), 'a complete HTML document, with no script in it');
  /* print: the same document in a hidden frame */
  await page.click('#sha-ed [data-act="print"]');
  await page.waitForFunction(function () { var f = document.querySelector('iframe[title="Site Host Agreement"]'); return !!f && !!f.contentDocument && !!f.contentDocument.querySelector('.sha-doc [data-section="24"]'); });
  checks++;
  /* the frame takes the focus when it prints and is removed after it: a signature typed before
     then can land in the frame and not in the box, so the print is finished first */
  await page.waitForFunction(function () { return !document.querySelector('iframe[title="Site Host Agreement"]'); }, null, { timeout: 15000 });
  checks++;

  /* send: links to share, each signer's own */
  await page.click('#sha-ed [data-do="send"]');
  await said(page, /^Out for signature\. Share each link with its signer\.$/, 'send');
  eq(await page.locator('#sha-ed .she-chip').textContent(), 'Out for signature');
  var links = await page.locator('#sha-ed .she-link-row input').evaluateAll(function (l) { return l.map(function (i) { return [i.getAttribute('aria-label'), i.value]; }); });
  eq(links.map(function (l) { return l[0]; }), ['Developer link', 'Site Host link'], 'two links, named');
  ok(links.every(function (l) { return /^https:\/\/silmarillion\.clearskyomega\.com\/agreement\?id=sha-[a-f0-9]{16}&key=[a-f0-9]{48}$/.test(l[1]); }) && links[0][1] !== links[1][1], 'each its own');
  ok(/Not opened yet[\s\S]*Not signed yet/.test(await page.locator('#sha-ed .she-who[data-link-role="host"]').innerText()), 'Where it stands: the Site Host has not opened it');
  ok(JSON.stringify(agreements()[0]).indexOf(/key=([a-f0-9]{48})/.exec(links[1][1])[1]) < 0, 'the key is not on the record');
  ok(/FOR SIGNATURE/.test(await page.locator('#sha-ed .she-right .sha-doc .sha-wm').textContent()), 'the document now reads For signature');
  await dialogFits(page, 'desktop sent');
  await shot(page, 'desktop-sent');

  /* the developer signs inside the editor */
  await page.waitForSelector('#sha-ed [data-sign-box="mine"]');
  eq([await page.inputValue('#she-sign-name'), await page.inputValue('#she-sign-title')], ['Riley Stone', 'Managing Member']);
  await page.fill('#she-sign-sig', 'Riley Stone');
  await page.click('#sha-ed [data-do="sign"]');
  await said(page, /^Tick the box to agree to sign electronically\.$/, 'no consent');
  eq(agreements()[0].signatures.developer, null, 'nothing is signed without it');
  await page.check('#she-sign-consent');
  await page.click('#sha-ed [data-do="sign"]');
  await said(page, /^Signed for the developer\. Waiting for the Site Host\./, 'developer signs');
  eq([agreements()[0].signatures.developer.via, agreements()[0].signatures.developer.signature, agreements()[0].status], ['workspace', 'Riley Stone', 'out']);
  eq(await page.locator('#sha-ed .she-right .sha-script').count(), 1, 'the signature is on the document');
  await shot(page, 'desktop-developer-signed');

  /* the Site Host: their own link, no sign-in */
  var guest = await browser.newContext({ viewport: { width: 1280, height: 900 } }), hp = await guest.newPage();
  await watch(hp, 'site host');
  await hp.goto(local(links[1][1]));
  await hp.waitForSelector('#doc .sha-doc');
  var seen = await hp.evaluate(function () {
    function vis(id) { var e = document.getElementById(id); return !!e && !e.hasAttribute('hidden') && e.getBoundingClientRect().height > 0; }
    return { title: document.title, seller: document.getElementById('seller').textContent, state: document.getElementById('state').textContent, chip: document.getElementById('chip').textContent,
      parties: [].map.call(document.querySelectorAll('#parties .party'), function (p) { return p.innerText.replace(/\s+/g, ' '); }), fp: document.getElementById('fp').textContent,
      panel: vis('panel'), jump: vis('jump'), print: vis('print'), about: document.getElementById('about').innerText, foot: document.getElementById('foot').textContent,
      inputs: [].map.call(document.querySelectorAll('input, textarea, select'), function (e) { return e.id; }), scripts: [].map.call(document.scripts, function (s) { return s.getAttribute('src') || 'inline'; }),
      status: document.querySelector('#doc .sha-doc').getAttribute('data-status'), bank: document.querySelector('#doc [data-bank-note]').innerText, signed: document.querySelectorAll('#doc .sha-script').length,
      referrer: document.querySelector('meta[name=referrer]').content, name: document.getElementById('s-name').value, role: document.getElementById('s-title').value, text: document.getElementById('doc').innerText };
  });
  eq([seen.title, seen.seller, seen.chip, seen.status, seen.referrer], ['Site Host Agreement \u2014 Northgate', 'Northgate \u00b7 Site Host Agreement', 'For signature', 'out', 'no-referrer'], 'the Site Host\u2019s page, under the seller\u2019s name');
  ok(/Please read the agreement below/.test(seen.state) && seen.panel && seen.jump && seen.print, 'it asks them to read, then sign');
  ok(/^Developer .*Northgate Storage Partners, LLC .*Riley Stone, Managing Member .*Signed /i.test(seen.parties[0]) && /^Site Host \u00b7 you .*Harbor Cold Storage LLC.*Dana Ruiz, Owner .*Not signed yet/i.test(seen.parties[1]), 'who signs, and who has: ' + JSON.stringify(seen.parties));
  eq([seen.fp, seen.name, seen.role, seen.signed], [agreements()[0].contentHash, 'Dana Ruiz', 'Owner', 1], 'the fingerprint of what they are reading, their name and title ready');
  eq(seen.inputs, ['s-name', 's-title', 's-sig', 's-consent', 'd-reason'], 'the page asks for a name, a title, a signature and consent, and nothing else');
  eq(seen.scripts, ['/omega-sha-doc.js', 'inline'], 'and loads the renderer alone: no sign-in, no tenant runtime');
  ok(/Bank details are not collected, transmitted or stored through this platform/.test(seen.bank) && /Exhibit C \(bank details for payment\) is not filled in here/.test(seen.about) && /not a notarisation/.test(seen.about), 'it says what signing here is, and that Exhibit C is completed by hand');
  ok(seen.text.indexOf(NEW_19) > 0 && /\$4\.50 per square foot/.test(seen.text) && seen.foot === 'Prepared with ClearSky-OMEGA', 'they read the wording as changed for this deal');
  eq(agreements()[0].links.host.viewedAt > 0, true, 'the view is recorded');
  await noSideways(hp, 'desktop signing page');
  await docReads(hp, '#doc', 'on the signing page');
  await fullShot(hp, 'desktop-site-host-reads');
  await hp.click('#jump');
  await hp.click('#s-go');
  eq(await hp.locator('#panel-err').textContent(), 'Type your signature.');
  await hp.fill('#s-sig', 'Dana M. Ruiz');
  eq(await hp.locator('#s-prev').textContent(), 'Dana M. Ruiz', 'the signature is shown as it is typed');
  await hp.click('#s-go');
  eq(await hp.locator('#panel-err').textContent(), 'Tick the box to agree to sign electronically.');
  eq(agreements()[0].signatures.host, null, 'nothing is signed without consent');
  await hp.check('#s-consent');
  await shot(hp, 'desktop-site-host-signs');
  await hp.click('#s-go');
  await hp.waitForFunction(function () { return document.getElementById('chip').textContent === 'Signed by both parties'; });
  var after = await hp.evaluate(function () { var d = document.querySelector('#doc .sha-doc'), c = d.querySelector('[data-certificate]'); return { state: document.getElementById('state').textContent, panel: document.getElementById('panel').hasAttribute('hidden'), jump: document.getElementById('jump').hasAttribute('hidden'), marked: /sha-marked/.test(d.className), status: d.getAttribute('data-status'), scripts: d.querySelectorAll('.sha-script').length, cert: c ? c.innerText : '', top: scrollY }; });
  ok(/Both parties have signed\. This is the executed copy, with its signature certificate at the end/.test(after.state) && after.panel && after.jump, 'signed: the executed copy, nothing left to sign');
  eq([after.marked, after.status, after.scripts, after.top], [false, 'executed', 2, 0], 'both signatures on it, no watermark');
  var done1 = agreements()[0];
  ok(/SIGNATURE CERTIFICATE/.test(after.cert) && after.cert.indexOf(done1.contentHash) >= 0 && /Dana Ruiz/.test(after.cert) && /Riley Stone/.test(after.cert) && /not a notarisation/.test(after.cert), 'with its certificate: the fingerprint and who signed');
  eq([done1.status, done1.signatures.host.signature, done1.signatures.host.via, done1.signatures.host.contentHash], ['executed', 'Dana M. Ruiz', 'link', done1.contentHash], 'executed on the server');
  eq(require('../api/_lib/site-host-agreement').sha256(done1.sealed), done1.contentHash, 'and what was sealed still matches its fingerprint');
  await noSideways(hp, 'desktop executed copy');
  await fullShot(hp, 'desktop-executed');
  await hp.evaluate(function () { document.querySelector('#doc .sha-sig').scrollIntoView(); });
  await shot(hp, 'desktop-executed-signatures');
  var exC = await hp.evaluate(function () {
    var x = document.querySelector('#doc [data-exhibit="C"]'); x.scrollIntoView();
    var r = x.getBoundingClientRect(), at = document.elementFromPoint(innerWidth / 2, Math.min(innerHeight - 20, r.top + r.height / 2)), lines = x.querySelectorAll('.sha-line').length;
    return { on: !!at && x.contains(at), lines: lines, typed: x.querySelectorAll('input, textarea, select').length, text: x.innerText };
  });
  ok(exC.on && exC.lines >= 6 && exC.typed === 0 && /delivered to .* separately/i.test(exC.text) && !/\d{9}/.test(exC.text), 'Exhibit C on the executed copy is lines to complete by hand, with no bank detail on it: ' + exC.lines + ' lines');
  await hp.waitForTimeout(300);
  await shot(hp, 'desktop-executed-exhibit-c');
  await hp.evaluate(function () { document.querySelector('#doc [data-certificate]').scrollIntoView(); });
  await shot(hp, 'desktop-executed-certificate');
  await hp.evaluate(function () { scrollTo(0, 0); });
  await hp.click('#print');
  await hp.waitForFunction(function () { var f = document.querySelector('iframe[title="Site Host Agreement"]'); return !!f && !!f.contentDocument && !!f.contentDocument.querySelector('.sha-doc [data-certificate]'); });
  await hp.reload();
  await hp.waitForSelector('#doc .sha-doc[data-status="executed"]');
  ok(await hp.locator('#panel').isHidden(), 'the link that signed opens the executed copy afterwards');
  /* a wrong key, a cut link */
  await hp.goto(base + '/agreement?id=' + done1.id + '&key=' + '0'.repeat(48));
  await hp.waitForFunction(function () { return /no longer active/.test(document.getElementById('state').textContent); });
  ok(await hp.locator('#doc').isHidden() && await hp.locator('#who').isHidden() && await hp.locator('#panel').isHidden(), 'a wrong key opens nothing');
  await hp.goto(base + '/agreement?id=' + done1.id);
  await hp.waitForFunction(function () { return /This link is not complete/.test(document.getElementById('state').textContent); });
  ok(await hp.locator('#doc').isHidden(), 'nor does a link with no key');
  await guest.close();

  /* back in the editor: closed and opened again, it is the executed copy */
  await page.click('#sha-ed .she-x');
  await page.waitForFunction(function () { return !document.getElementById('sha-ed').open; });
  await openDialog(page);
  await page.waitForFunction(function () { var c = document.querySelector('#sha-ed .she-chip'); return !!c && c.textContent === 'Signed by both parties'; });
  await page.click('#sha-ed [data-tab="send"]');
  ok(/Signed by both parties on /.test(await page.locator('#sha-ed .she-form .she-banner').first().textContent()), 'the editor shows it signed');
  eq([await page.isDisabled('#sha-ed [data-act="save"]'), await page.isDisabled('#sha-ed [data-act="send"]'), await page.isDisabled('#sha-ed [data-act="sign"]'), await page.isDisabled('#sha-ed [data-act="download"]')], [true, true, true, false], 'nothing on it can be changed; it can be printed and downloaded');
  ok(await page.locator('#sha-ed .she-right [data-certificate]').count() === 1 && await page.locator('#sha-ed [data-do="again"]').count() === 1, 'with the certificate, and a way to start the next one');
  await page.click('#sha-ed [data-tab="parties"]');
  ok(await page.isDisabled('#she-host-name'), 'its fields are locked');
  eq(await page.locator('#sha-ed .she-src:not([hidden])').count(), 0, 'and a closed agreement does not say where a draft’s values came from');
  await shot(page, 'desktop-editor-executed');
  await ctx.close();
  return done1;
}

async function phone(browser, last) {
  process.env.MAIL_USER = 'support@clearsky-usa.com'; SENT = [];
  var ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true });
  var page = await openEditor(ctx, 'editor (phone)');
  await openDialog(page);
  await page.waitForFunction(function () { return /has not been saved to your workspace yet/.test(document.getElementById('sha-ed').textContent); });
  var box = await page.evaluate(function () { var r = document.getElementById('sha-ed').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), innerWidth, innerHeight]; });
  eq(box.slice(0, 4), [0, 0, box[4], box[5]], 'on a phone the dialog is the whole screen');
  await page.tap('#sha-ed .she-empty button.she-pri');
  await page.waitForSelector('#sha-ed .she-form');
  await page.waitForSelector('#sha-ed .she-right .sha-doc', { state: 'attached' });
  eq(await page.getAttribute('#sha-ed', 'data-pane'), 'form');
  ok(await page.locator('#sha-ed .she-right').isHidden() && await page.locator('#sha-ed .she-seg').isVisible(), 'the form first; the document is one tap away');

  /* the next site starts from the workspace's last agreement */
  eq([await page.inputValue('#she-dev-name'), await page.inputValue('#she-dev-entityState'), await page.inputValue('#she-dev-short'), await page.inputValue('#she-signer-developer-name'), await page.inputValue('#she-signer-developer-email')],
    [DEV_NAME, 'Delaware', 'Northgate', 'Riley Stone', 'riley@northgate.example'], 'the developer\u2019s block comes from the last agreement');
  ok(/from your last agreement/.test(await page.locator('#sha-ed .she-f[data-field="dev.entityState"] .she-src').textContent()), 'and says so');
  eq([await page.inputValue('#she-host-name'), await page.inputValue('#she-signer-host-email')], ['', ''], 'never the last deal\u2019s Site Host');
  await dialogFits(page, 'phone form');
  await shot(page, 'phone-form');
  await page.fill('#she-host-name', 'Mill Avenue Depot Inc.');
  await page.fill('#she-signer-host-name', 'Sam Okafor'); await page.fill('#she-signer-host-title', 'President'); await page.fill('#she-signer-host-email', 'sam@millavenue.example');
  await page.tap('#sha-ed [data-pane-btn="doc"]');
  await page.waitForFunction(function () { var d = document.querySelector('#sha-ed .she-right .sha-doc'); return !!d && d.innerText.indexOf('Mill Avenue Depot Inc.') >= 0; });
  ok(await page.locator('#sha-ed .she-left').isHidden() && await page.locator('#sha-ed .she-right').isVisible(), 'Document shows the agreement in the form\u2019s place');
  var narrow = await page.evaluate(function () { var d = document.querySelector('#sha-ed .she-right .sha-doc'), r = d.getBoundingClientRect(), wide = [], all = d.querySelectorAll('*'), i, b; for (i = 0; i < all.length; i++) { if (all[i].ownerSVGElement) continue; b = all[i].getBoundingClientRect(); if (b.width && b.right > innerWidth + 1) wide.push(all[i].tagName + '.' + all[i].getAttribute('class') + ' ' + Math.round(b.right)); } return { w: Math.round(r.width), right: Math.round(r.right), vw: innerWidth, wide: wide.slice(0, 5) }; });
  ok(narrow.right <= narrow.vw && narrow.w > 300, 'the document fits the phone: ' + JSON.stringify(narrow));
  eq(narrow.wide, [], 'no table or plan of it reaches past the edge');
  await dialogFits(page, 'phone document');
  await docReads(page, '#sha-ed .she-right', 'in the editor on a phone');
  await shot(page, 'phone-document');
  await page.tap('#sha-ed [data-pane-btn="form"]');

  /* sent with blanks, by email */
  await page.tap('#sha-ed [data-act="send"]');
  await page.waitForSelector('#sha-ed [data-blanks]');
  var n = Number(await page.getAttribute('#sha-ed [data-blanks]', 'data-blanks'));
  ok(n > 5 && await page.locator('#sha-ed .she-list li').count() === n, 'the blanks still open are listed: ' + n);
  await page.tap('#sha-ed [data-do="send"]');
  await said(page, /^Fill the blanks listed here, or tick the box to send it with them left open\.$/, 'blanks');
  eq([agreements().length, SENT.length], [1, 0], 'nothing is sent with blanks unless that is asked for');
  await page.tap('#she-allow-blanks');
  eq(await msg(page).textContent(), '', 'ticking it answers the warning');
  await page.fill('#she-message', 'Sam, the open lines are for us to fill in together.');
  await dialogFits(page, 'phone send');
  await shot(page, 'phone-send');
  await page.tap('#sha-ed [data-do="send"]');
  await said(page, /^Sent\. Each signer has been emailed their own link\./, 'send by email');
  eq(SENT.map(function (m) { return m.to; }), ['riley@northgate.example', 'sam@millavenue.example'], 'each signer is mailed');
  ok(SENT[1].html.indexOf('Sam, the open lines are for us to fill in together.') > 0 && await page.locator('#sha-ed .she-link-row').count() === 0, 'with the note; no link is shown when it was mailed');
  var rec = agreements().filter(function (a) { return a.id !== last.id; })[0];
  eq([agreements().length, rec.status, rec.fields.host.name, rec.fields.dev.entityState], [2, 'out', 'Mill Avenue Depot Inc.', 'Delaware'], 'saved, then sent, in one tap');
  await dialogFits(page, 'phone sent');
  await shot(page, 'phone-sent');
  await ctx.close();

  /* the Site Host on a phone */
  var guest = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), hp = await guest.newPage();
  await watch(hp, 'site host (phone)');
  await hp.goto(local(urlIn(SENT[1])));
  await hp.waitForSelector('#doc .sha-doc');
  eq([await hp.locator('#chip').textContent(), await hp.inputValue('#s-name'), await hp.inputValue('#s-title')], ['For signature', 'Sam Okafor', 'President']);
  ok(await hp.locator('#doc .sha-blank').count() > 5 && await hp.locator('#doc [data-plan] svg').count() >= 1, 'the open blanks are marked; the plan is attached');
  await noSideways(hp, 'phone signing page');
  await docReads(hp, '#doc', 'on the signing page on a phone');
  await fullShot(hp, 'phone-site-host-reads');
  await hp.tap('#jump');
  await hp.tap('#s-decline-open');
  ok(await hp.locator('#decline-form').isVisible() && await hp.locator('#sign-form').isHidden() && await hp.locator('#panel-title').textContent() === 'Decline to sign', 'Decline to sign asks why');
  await hp.tap('#d-go');
  ok(/Say in a few words why you are declining/.test(await hp.locator('#panel-err').textContent()) && rec.id && agreements().filter(function (a) { return a.id === rec.id; })[0].status === 'out', 'and declines nothing without a reason');
  await hp.tap('#d-back');
  ok(await hp.locator('#sign-form').isVisible() && await hp.locator('#decline-form').isHidden(), 'Go back returns to signing');
  await hp.fill('#s-sig', 'Sam Okafor'); await hp.check('#s-consent');
  await noSideways(hp, 'phone signing form');
  await shot(hp, 'phone-site-host-signs');
  await hp.tap('#s-go');
  await hp.waitForFunction(function () { return /You have signed\. The other party has not signed yet/.test(document.getElementById('state').textContent); });
  ok(await hp.locator('#panel').isHidden() && await hp.locator('#chip').textContent() === 'For signature', 'signed; waiting for the developer');
  ok(SENT.length === 3 && /^Signed by the Site Host: /.test(SENT[2].subject) && SENT[2].to === 'riley@northgate.example', 'the sender is told');
  /* the developer's signatory, from their own emailed link, on a phone */
  await hp.goto(local(urlIn(SENT[0])));
  await hp.waitForSelector('#doc .sha-doc');
  ok(/Developer \u00b7 you/i.test(await hp.locator('#parties .party[data-role="developer"]').innerText()) && /Signed /.test(await hp.locator('#parties .party[data-role="host"] .st').textContent()), 'the developer\u2019s link: the Site Host has signed');
  await hp.fill('#s-sig', 'Riley Stone'); await hp.check('#s-consent'); await hp.tap('#s-go');
  await hp.waitForFunction(function () { return document.getElementById('chip').textContent === 'Signed by both parties'; });
  var end = agreements().filter(function (a) { return a.id === rec.id; })[0];
  eq([end.status, end.signatures.developer.via, end.signatures.host.via], ['executed', 'link', 'link'], 'executed, both by link');
  ok(await hp.locator('#doc [data-certificate]').count() === 1 && await hp.locator('#doc .sha-script').count() === 2, 'the executed copy, with its certificate');
  await noSideways(hp, 'phone executed copy');
  await fullShot(hp, 'phone-executed');
  await shot(hp, 'phone-executed-top');
  await hp.evaluate(function () { document.querySelector('#doc .sha-sig').scrollIntoView(); });
  await shot(hp, 'phone-executed-signatures');
  await hp.evaluate(function () { document.querySelector('#doc [data-certificate]').scrollIntoView(); });
  await shot(hp, 'phone-executed-certificate');
  await hp.evaluate(function () { scrollTo(0, 0); });
  eq(SENT.slice(3).map(function (m) { return [m.to, /signed by both parties/.test(m.subject)]; }), [['riley@northgate.example', true], ['sam@millavenue.example', true]], 'each party is mailed a link to the executed copy');
  await hp.goto(local(urlIn(SENT[4])));
  await hp.waitForSelector('#doc .sha-doc[data-status="executed"]');
  ok(await hp.locator('#panel').isHidden() && /Both parties have signed/.test(await hp.locator('#state').textContent()), 'and that link opens it, with nothing to sign');
  await noSideways(hp, 'phone copy link');
  await guest.close();
}

(async function () {
  var browser;
  try {
    eq(JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).cleanUrls, true, 'vercel.json serves /agreement as agreement.html');
    await new Promise(function (resolve) { server.listen(0, HOST, resolve); });
    base = 'http://' + HOST + ':' + server.address().port;
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    var last = await desktop(browser);
    await phone(browser, last);
    eq(pageErrs, [], 'no page error');
    eq(dialogs, [], 'no browser dialog: everything is asked on the page');
    eq(serverErrs, [], 'no server error');
    ok(calls.indexOf('POST preview') >= 0 && calls.indexOf('GET public') >= 0 && calls.indexOf('POST sign-developer') >= 0 && calls.indexOf('POST sign') >= 0, 'the pages went through the real door');
    console.log('render-site-host-agreement: ' + checks + ' checks passed (desktop 1440 and 390 px; ' + calls.length + ' calls to the door; off-site requests refused: ' + (Object.keys(blocked).sort().join(', ') || 'none') + ')' + (SHOTS ? '; screenshots in ' + SHOTS : ''));
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(function (e) { console.error(e); process.exitCode = 1; });
