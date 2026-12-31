#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The client portal, walked end to end in Chromium at a laptop and a phone,
 * with the REAL door (/api/client-portal) on the Firestore double, a stand-in
 * Stripe Checkout, Storage bucket and SMTP transport:
 *
 *   Mission Control  Clients → New client → written, checked, signed, sent
 *   client.html      Welcome → Agreement → Payment (Stripe's page stands in)
 *                    → Details → Files → the project page, and a question
 *   Mission Control  the question answered, progress posted, a file read back,
 *                    the row on what needs doing; the client's page shows it
 *   and              a link that is wrong or closed, unsent words kept, an
 *                    upload that is too large, Pay later, a failed read
 *
 * Fails on a page error, a browser dialog, text on text, text out of its box,
 * sideways scroll, a control too small for a finger, a request that leaves the
 * machine, or the key turning up in an address it should not. Every name is a
 * stand-in. --shots <dir> keeps a picture of each step; --only laptop|phone
 * walks one (the check is both).
 */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http'), playwright = require('playwright');
var ROOT = path.join(__dirname, '..'), F = require('./_lib/firestore-double'), LAYOUT = require('./_lib/layout-checks'), Checkout = require('./_lib/checkout-double');
var SHOTS = (function () { var i = process.argv.indexOf('--shots'); return i > 0 ? process.argv[i + 1] : ''; })(), ONLY = (function () { var i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1] : ''; })(), bad = 0, n = 0;
function ok(c, m, d) { if (c) { n++; return; } bad++; console.error('FAIL ' + m + (d === undefined ? '' : ' — ' + JSON.stringify(d).slice(0, 900))); }

process.env.MAIL_USER = 'support@clearsky-usa.com'; process.env.MAIL_PASS = 'x'; delete process.env.MAIL_FROM; delete process.env.TENANT_WILDCARD_LIVE; process.env.STRIPE_SECRET_KEY = 'sk_live_stand_in';
var SENT = [], MAILER = { createTransport: function () { return { sendMail: function (m) { SENT.push(m); return Promise.resolve({ messageId: 'm' }); } }; } };
/* the stand-in answers whether or not the real package is installed (CI installs none) */
var ModuleLoad = require('module'), realLoad = ModuleLoad._load; ModuleLoad._load = function (name) { return name === 'nodemailer' ? MAILER : realLoad.apply(this, arguments); };
var DB, STRIPE, BUCKET = {};
function httpError(s, m) { var e = new Error(m); e.status = s; return e; }
F.mock('../api/_lib/admin', { handler: function (fn) { return fn; }, httpError: httpError, db: function () { return DB; }, init: function () { return {}; }, safeOrg: String, orgOf: String, isDegraded: function () { return false; }, FieldValue: function () { return {}; },
  authenticate: function (req) { return req.headers.authorization === 'Bearer staff-token' ? Promise.resolve({ uid: 'tom', email: 'tom@clearsky-usa.com', staff: true, claims: { name: 'Tom Standin' } }) : Promise.reject(httpError(401, 'invalid token')); } });
require('../api/_lib/po-intake').bucket = function () { return { file: function (p) { return { save: async function (b) { BUCKET[p] = b; }, download: async function () { return [BUCKET[p]]; } }; } }; };
var DOOR = require('../api/client-portal');
var MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }, BREAK = false;
var server = http.createServer(function (req, res) {
  var u = new URL(req.url, 'http://x'), parts = [];
  function json(code, j) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); }
  if (u.pathname === '/api/client-portal') {
    if (BREAK) return json(500, { error: 'the database did not answer' });
    req.on('data', function (c) { parts.push(c); }); req.on('end', function () {
      var q = {}; u.searchParams.forEach(function (v, k) { q[k] = v; });
      Promise.resolve().then(function () { return DOOR({ method: req.method, query: q, headers: req.headers, socket: req.socket, body: parts.length ? JSON.parse(Buffer.concat(parts)) : {} }, res); }).then(function (o) { if (!res.writableEnded) json(200, o); }, function (e) { if (!e.status) console.error(e); json(e.status || 500, { error: e.message }); });
    }); return;
  }
  if (u.pathname.indexOf('/api/') === 0) return json(404, { error: 'not in this check' });
  var file = path.join(ROOT, u.pathname === '/client' ? '/client.html' : decodeURIComponent(u.pathname));
  if (file.indexOf(ROOT) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
var FB = {
  app: 'export function initializeApp(c){return {name:"[DEFAULT]",options:c};} export function getApps(){return [];} export function getApp(){return {};}',
  auth: 'const user={uid:"tom",email:"tom@clearsky-usa.com",emailVerified:true,displayName:"Tom Standin",getIdToken:async()=>"staff-token"};const auth={currentUser:user};export function getAuth(){return auth;} export function onAuthStateChanged(a,cb){setTimeout(()=>cb(user),0);return ()=>{};} export function signInWithPopup(){return Promise.resolve({user});} export function signOut(){return Promise.resolve();} export class GoogleAuthProvider{}',
  store: 'export function getFirestore(){return {};} export function doc(){return {};} export async function getDoc(){return {exists:()=>false,data:()=>({})};} export async function setDoc(){}'
};
var TWIN = JSON.stringify({ counts: { backlog: 0, drafts: 0, meetings: 0, queued: 0, people: 0 }, spend: {}, schedule: [], todos: [], draftList: [], people: [], routines: [], features: [], runs: [], feed: [] }), BOOK = JSON.stringify({ totals: { orgs: 0 }, orgs: [], clients: [], finance: {}, deals: {} });
var PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

(async function () {
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var base = 'http://127.0.0.1:' + server.address().port, browser = await playwright.chromium.launch();
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (var v of [{ name: 'laptop', w: 1440, h: 900 }, { name: 'phone', w: 390, h: 844, touch: true }]) if (!ONLY || ONLY === v.name) await walk(v);
  async function walk(v) {
    DB = new F.DB(); DB.serial = true; SENT.length = 0; STRIPE = Checkout(true); DOOR.deps = { stripe: STRIPE.client }; DB.seed('omega_orgs/clearsky-usa.com', { name: 'ClearSky', slug: 'clearsky', status: 'active' });
    var out = [], errs = [], away = [];
    function T(m) { return v.name + ': ' + m; }
    async function open(kind) {
      var ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: !!v.touch, acceptDownloads: true }), pg = await ctx.newPage(); ctx.setDefaultTimeout(10000);
      pg.on('pageerror', function (e) { errs.push(kind + ': ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }); pg.on('dialog', function (d) { errs.push(kind + ': a browser dialog, ' + d.message()); d.dismiss(); });
      await pg.route('**/*', function (r) {
        var u = r.request().url(), c = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,authorization' }, js = function (b) { return r.fulfill({ status: 200, contentType: 'text/javascript', body: b }); };
        if (u.indexOf(base) === 0 || /^(blob|data):/.test(u)) return r.continue();
        if (/^https:\/\/checkout\.stripe\.com\//.test(u)) return r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Stripe stands in</h1>' });
        if (kind === 'client') { away.push(u); return r.abort(); }
        if (/firebase-app\.js/.test(u)) return js(FB.app); if (/firebase-auth\.js/.test(u)) return js(FB.auth); if (/firebase-firestore\.js/.test(u)) return js(FB.store);
        if (/twinChat/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: c, body: /business/.test(u) ? BOOK : TWIN });
        return r.abort();
      });
      return pg;
    }
    async function look(pg, sel, what, shot) {
      await pg.waitForTimeout(120);
      var on = await pg.evaluate(LAYOUT.TEXT_COLLISIONS, sel), sp = await pg.evaluate(LAYOUT.SPILLS, sel), wide = await pg.evaluate(function (s) { var d = document.documentElement, e = document.querySelector(s); return Math.max(d.scrollWidth - innerWidth, e.scrollWidth - e.clientWidth); }, sel);
      ok(!on.length && !sp.length && wide <= 1, T(what + ': no text on text, none out of its box, nothing sideways'), { on: on, out: sp, wide: wide });
      if (v.touch) { var small = await pg.evaluate(function (s) { return [].filter.call(document.querySelectorAll(s + ' button,' + s + ' input:not([type=checkbox]):not([type=file]),' + s + ' select'), function (b) { var r = b.getBoundingClientRect(); return r.width && r.height < (b.closest('.steps') ? 20 : b.closest('li') ? 28 : 36); }).map(function (b) { return (b.textContent || b.placeholder) + ' ' + Math.round(b.getBoundingClientRect().height); }); }, sel); ok(!small.length, T(what + ': nothing too small for a finger'), small); }
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, v.name + '-' + (shot || what.replace(/[^a-z0-9]+/gi, '-').toLowerCase()) + '.png') });
    }
    /* a window sits in the middle of the screen, and a box a person types into is wide enough to read */
    async function boxes(what) {
      var got = await M.evaluate(function () { var d = document.querySelector('dialog[open]'), r = d.getBoundingClientRect(); return { off: Math.abs(r.left - (innerWidth - r.right)), thin: [].filter.call(d.querySelectorAll('input[aria-label]:not([hidden])'), function (i) { var w = i.getBoundingClientRect().width; return w && w < 90; }).map(function (i) { return i.getAttribute('aria-label'); }) }; });
      ok(got.off <= 20 && !got.thin.length, T(what + ': centred, and every box is wide enough'), got);
    }
    function txt(pg, sel) { return pg.evaluate(function (s) { var e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel); }

    /* ── our side writes and sends one ── */
    var M = await open('mission'), D = 'dialog.officeDialog[open]';
    BREAK = true; await M.goto(base + '/mission.html?view=clients'); await M.waitForFunction(function () { return /could not be read/.test(document.getElementById('cpNote').textContent); });
    ok(/the database did not answer/.test(await txt(M, '#cpNote')) && await M.isDisabled('#cpNew') && !/No client here/.test(await txt(M, '#cpList')), T('a failed read is said, never an empty list'));
    BREAK = false; await M.evaluate(function () { return loadPortals(true); }).catch(function () { return M.reload(); }); await M.waitForSelector('#cpNew:not([disabled])');
    ok(/No client here yet/.test(await txt(M, '#cpList')), T('an empty list says so')); await look(M, '.view[data-view="clients"]', 'clients empty');
    await M.click('#cpNew'); var fill = function (label, val) { return M.locator(D + ' label.officeField', { hasText: label }).first().locator('input,textarea').fill(val); };
    await fill('Client’s name', 'Jen Okafor'); await fill('Company', 'Harbor Cold Storage'); await fill('Email', 'jen@harborcold.example'); await fill('Project or service', 'Battery feasibility study'); await fill('Key terms', '6-month term, 30-day notice');
    await M.keyboard.press('Escape'); ok(await M.locator(D).count() === 1 && /not saved/.test(await txt(M, D)), T('Escape does not drop typed words'));
    await M.click('#cpSaveSend'); await M.waitForSelector('#cpSendGo'); await look(M, D, 'review to send'); var S = M.locator(D);
    await S.locator('label.officeField', { hasText: 'Your title' }).locator('input').fill('Manager'); await S.locator('label.officeField', { hasText: 'Type your signature' }).locator('input').fill('Tom Standin'); await M.check('#cpAgree'); await M.click('#cpSendGo');
    await M.waitForFunction(function () { return /blank/.test(document.querySelector('dialog[open] .officeFeedback').textContent); }); ok(SENT.length === 0, T('an outline with blanks left is not sent'));
    await S.locator('button', { hasText: 'Go back and edit' }).click(); await M.waitForSelector('#cpSave');
    await fill('The words the client signs', '1. What we will do\nWe study one site for a battery and give you a written report with a yes or a no.\n\n2. What we need from you\nTwelve months of electric bills and access to the electric room for one visit.\n\n3. Fees and payment\nThe first invoice is due when you sign. It covers the setup and the first month.\n\n4. Ending\nEither of us may end this with 30 days’ notice in writing.');
    await M.click(D + ' button:has-text("Add a line")'); await M.locator(D + ' input[aria-label="What it is for"]').last().fill('Setup'); await M.locator(D + ' input[aria-label="Amount in dollars"]').last().fill('500');
    await M.click(D + ' button:has-text("Add a line")'); await M.locator(D + ' input[aria-label="What it is for"]').last().fill('First month'); await M.locator(D + ' input[aria-label="Amount in dollars"]').last().fill('nine');
    await M.click('#cpSave'); ok(/First month” needs an amount/.test(await txt(M, D + ' .officeFeedback')), T('an amount that is not one is refused in words')); await M.locator(D + ' input[aria-label="Amount in dollars"]').last().fill('950.00');
    await M.evaluate(function () { document.querySelectorAll('dialog[open] details').forEach(function (d) { d.open = true; }); }); await look(M, D, 'new client'); await boxes('new client');
    await M.click('#cpSaveSend'); await M.waitForSelector('#cpSendGo'); ok(/First invoice: \$1,450\.00/.test(await txt(M, D)), T('what is signed is shown before it is sent'));
    await S.locator('label.officeField', { hasText: 'Your title' }).locator('input').fill('Manager'); await S.locator('label.officeField', { hasText: 'Type your signature' }).locator('input').fill('Tom Standin'); await M.check('#cpAgree'); await M.click('#cpSendGo'); await M.waitForSelector(D + ' .landMsg.ok');
    ok(SENT.length === 1 && SENT[0].to === 'jen@harborcold.example', T('one email to the client')); await look(M, D, 'sent record');
    var link = /https:\/\/[^/]+(\/client\?id=(cp-[a-f0-9]{16})&key=([a-f0-9]{48}))/.exec(SENT[0].text), id = link[2], key = link[3];

    /* ── the client ── */
    var C = await open('client'), go = function (t) { return C.locator('main .acts button', { hasText: t }).first().click(); }, h1 = function (re) { return C.waitForFunction(function (s) { var h = document.querySelector('h1'); return h && new RegExp(s).test(h.textContent); }, re, { timeout: 8000 }); };
    await C.goto(base + '/client?id=' + id + '&key=' + key.replace(/^./, key[0] === 'a' ? 'b' : 'a')); await h1('link has closed'); ok(/ask us for a new one/.test(await txt(C, 'main')) && !/Harbor|Jen/.test(await txt(C, 'body')), T('a wrong link opens nothing and names nobody'));
    await C.goto(base + '/client'); await h1('not complete');
    await C.goto(base + link[1]); await h1('Welcome, Jen'); ok(/Sign your agreement Pay your first invoice Tell us a few details Share a few files/.test(await txt(C, 'main')), T('what there is to do'), await txt(C, 'main')); await look(C, '#main', '1 welcome');
    ok(await C.locator('#steps button:disabled').count() === 4, T('nothing past the agreement opens before it is signed'));
    var hd = await C.evaluate(LAYOUT.TEXT_COLLISIONS, '#top'); ok(!hd.length, T('nothing overlaps in the header'), hd); await go('Get started'); await h1('Your agreement'); await look(C, '#main', '2 agreement');
    await go('Sign agreement'); ok(/Type your title/.test(await txt(C, '.msg')), T('what is missing is said by the button'));
    await C.fill('#sTitle', 'Owner'); await C.fill('#sSig', 'Jen Okafor'); await go('Sign agreement'); ok(/Tick the box/.test(await txt(C, '.msg')), T('consent is asked for')); await C.check('#sOk'); await C.locator('.sigs').scrollIntoViewIfNeeded(); await look(C, '#main', '2 signing');
    await go('Sign agreement'); await h1('first invoice'); ok(/\$1,450\.00/.test(await txt(C, 'main')) && /Setup \$500\.00 First month \$950\.00/.test(await txt(C, 'main')), T('the invoice that was signed'), await txt(C, 'main')); await look(C, '#main', '3 invoice');
    await go('Pay later'); await h1('few details'); await C.click('#steps li:nth-child(3) button'); await h1('first invoice');
    await go('Pay \\$1,450.00'.replace('\\', '')); await C.waitForURL(/checkout\.stripe\.com/); ok(JSON.stringify(STRIPE.calls).indexOf(key) < 0, T('Stripe is never given the key'));
    STRIPE.pay(); await C.goto(base + '/client?id=' + id + '&pay=done'); await h1('Thank you'); ok(/Payment received/.test(await txt(C, 'main')) && !/pay=|key=/.test(C.url()), T('back from Stripe, and the address is clean'), C.url()); await look(C, '#main', '3 paid');
    await go('Continue'); await h1('few details'); ok(await C.inputValue('#q0') === 'Harbor Cold Storage', T('what we know is filled in')); await go('Continue'); await C.waitForSelector('.msg'); ok(/Please answer/.test(await txt(C, '.msg')), T('what must be answered is named'));
    await C.fill('#q1', '29 W Main St\nMesa, AZ 85201'); await C.fill('#q2', '(555) 010-0111'); await C.fill('#q7', 'my card is 4242 4242 4242 4242'); await go('Continue'); await C.waitForSelector('.msg'); ok(/leave it out/.test(await txt(C, '.msg')) && await C.inputValue('#q2') === '(555) 010-0111', T('a card number is refused and nothing typed is lost')); await C.fill('#q7', 'The gate code changes on Mondays'); await look(C, '#main', '4 details');
    await go('Continue'); await h1('few files'); var box = C.locator('.askf[data-key="electric-bills-last-12-months-1"]');
    await go('everything'); await C.waitForSelector('.msg'); ok(/We still need: Electric bills/.test(await txt(C, '.msg')), T('a file we must have is named'));
    await box.locator('input[type=file]').setInputFiles([{ name: 'Bills 2026.pdf', mimeType: 'application/pdf', buffer: PDF }, { name: 'huge.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(3200000, 32) }]); await C.waitForSelector('.askf.has'); await C.waitForSelector('.msg'); ok(/huge\.pdf” is 3\.1 MB\. The limit is 3 MB/.test(await txt(C, '.msg')) && /Bills 2026\.pdf/.test(await box.innerText()), T('one lands, the one too large is said'), await txt(C, '.msg')); await look(C, '#main', '5 files');
    await go('everything'); await h1('working on your project'); ok(/1 of 5 stages done/.test(await txt(C, 'main')), T('progress is counted, not invented'), await txt(C, 'main'));
    await C.click('#askOpen'); await C.fill('#askX', 'Can we start before the holiday?'); await look(C, '#ask', 'ask'); await C.click('#askGo'); await C.waitForSelector('.say.me'); ok(/Sent\. We/.test(await txt(C, '.msg.ok')), T('the question is on the page'));

    /* ── our side answers ── */
    await M.goto(base + '/mission.html?view=home'); await M.waitForFunction(function () { return /Answer Jen/.test(document.getElementById('hmNeeds').textContent); }, null, { timeout: 15000 }); ok(/Can we start before the holiday/.test(await txt(M, '#hmNeeds')), T('Home says who is waiting and why'));
    ok(/Harbor Cold Storage/.test(await txt(M, '.hmCard[data-card="clients"]')), T('and the Clients card names them'));
    await M.locator('#hmNeeds .hmAsk', { hasText: 'Answer Jen' }).locator('button').click(); await M.waitForSelector(D); await look(M, D, 'record'); await boxes('record');
    ok(/29 W Main St/.test(await txt(M, D)) && /paid today|paid .* through Stripe/.test(await txt(M, D)) && /Not sent: Site plan/.test(await txt(M, D)), T('answers, payment and files in one place'), (await txt(M, D)).slice(0, 900));
    var dl = M.waitForEvent('download'); await M.click(D + ' button:has-text("Download")'); ok((await dl).suggestedFilename() === 'Bills 2026.pdf', T('the file comes back under its own name'));
    await fill('Reply', 'Yes, we start Monday.'); await M.click(D + ' button:has-text("Send reply")'); await M.waitForSelector(D + ' .landMsg.ok'); ok(/Yes, we start Monday/.test(await txt(M, D)), T('the reply is on the record'));
    await M.locator(D + ' select[aria-label="How far along"]').first().selectOption('done'); await M.locator(D + ' select[aria-label="How far along"]').nth(1).selectOption('doing'); await M.locator(D + ' input[type=date]').nth(1).fill('2027-02-01'); await fill('Post an update', 'Your bills are in and the first draft is under way.'); await M.click('#cpProgress'); await M.waitForFunction(function () { return /Progress saved/.test(document.querySelector('dialog[open]').textContent); });
    await M.click(D + ' .officeClose'); await M.waitForFunction(function () { return !document.querySelector('dialog[open]') && /First draft · 2 of 5 done/.test(document.getElementById('cpList').textContent); }); await look(M, '.view[data-view="clients"]', 'clients list');
    await C.goto(base + link[1]); await h1('working on your project'); ok(/2 of 5 stages done/.test(await txt(C, 'main')) && /first draft is under way/.test(await txt(C, 'main')) && /Yes, we start Monday/.test(await txt(C, 'main')) && /Planned for Feb 1/.test(await txt(C, 'main')), T('the client sees it on the first link'), await txt(C, 'main')); await look(C, '#main', '6 project'); var gaps = await C.evaluate(function () { return [].map.call(document.querySelectorAll('.track li'), function (l) { return getComputedStyle(l).marginBottom; }); }); ok(gaps.every(function (g) { return g === gaps[0]; }), T('stages are evenly spaced'), gaps);
    if (SHOTS) await C.screenshot({ path: path.join(SHOTS, v.name + '-6-project-full.png'), fullPage: true });
    /* no mailbox on the server: the reply is written, and opens in the person's own mail */
    var mailbox = process.env.MAIL_USER; delete process.env.MAIL_USER; await M.goto(base + '/mission.html?view=clients&portal=' + id); await M.waitForSelector(D); await fill('Reply', 'See you Monday & Tuesday.'); await M.click(D + ' button:has-text("Send reply")'); await M.waitForSelector('#cpLetter');
    var href = await M.getAttribute('#cpLetter', 'href'); ok(/^mailto:jen@harborcold\.example\?subject=/.test(href) && /See you Monday & Tuesday\.[\s\S]*\/client\?id=cp-/.test(new URL(href).searchParams.get('body')), T('the written email opens with the right words'), href); ok(/One step left/.test(await txt(M, D)), T('and says it is not sent yet')); await look(M, D, 'written email'); await boxes('written email'); process.env.MAIL_USER = mailbox;
    /* the notice's own link opens the record; closing takes two presses and shuts the client's page */
    await M.goto(base + '/mission.html?view=clients&portal=' + id); await M.waitForSelector(D); await M.click(D + ' button:has-text("Close portal")'); ok(DB.data.get('client_portals/' + id).status === 'open', T('one press does not close')); await M.click(D + ' button:has-text("Press again")'); await M.waitForFunction(function () { return /no longer works/.test(document.querySelector('dialog[open]').textContent); });
    await C.reload(); await h1('link has closed');
    ok(!errs.length, T('no page error and no browser dialog'), errs); ok(!away.length, T('the client’s page asks nobody but us'), away); console.log('  ok  ' + v.name);
  }
  await browser.close(); server.close();
  if (bad) { console.error('render-client-portal: ' + bad + ' FAILED'); process.exitCode = 1; } else console.log('render-client-portal: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
