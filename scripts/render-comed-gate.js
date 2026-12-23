/* The ComEd Capacity Finder's sign-in gate, in a real browser.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   scripts/tests/tcomedgate.js holds what the gate DOES, on the page's own
   code and with no browser. This holds what a person SEES: the real page is
   loaded in Chromium with the Firebase SDK replaced by
   scripts/_lib/firebase-double.js, on a desktop, two phones and a phone on
   its side, and the
   gate is measured: every control inside the card, none on another, all of
   the card reachable (a phone on its side scrolls it), no sideways scroll,
   with the longest message the gate can show. Then the two ways in are used: Continue with Google (a
   colleague who was never given a password) and a password, followed by a
   sign-out and a second sign-in.

   The page needs Leaflet, which it loads from a CDN; that one request is let
   through (or served from LEAFLET_DIR). Every other outside request is
   answered empty: no utility, map or Firebase service is called. Without
   Playwright, Chromium or Leaflet the check says so and is skipped.

   node scripts/render-comed-gate.js [--shots DIR] [--page FILE]
   --page serves FILE as the page (a copy with one thing taken out, to see
   the check fail). */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
var ROOT = path.join(__dirname, '..');
var PW = process.env.PLAYWRIGHT || (function () { try { return require.resolve('playwright'); } catch (e) { return '/opt/node22/lib/node_modules/playwright'; } })();
var chromium; try { chromium = require(PW).chromium; } catch (e) { console.log('render-comed-gate: Playwright not found (' + PW + '); skipped'); process.exit(0); }
var SANDBOX_CHROME = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
var CHROME = process.env.CHROME || (fs.existsSync(SANDBOX_CHROME) ? SANDBOX_CHROME : chromium.executablePath());
if (!fs.existsSync(CHROME)) { console.log('render-comed-gate: Chromium not found (' + CHROME + '); skipped'); process.exit(0); }
var DOUBLE = fs.readFileSync(path.join(ROOT, 'scripts/_lib/firebase-double.js'), 'utf8');
var SHOTS = (function () { var i = process.argv.indexOf('--shots'); return i > 0 ? path.resolve(process.argv[i + 1]) : null; })();
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
var PAGE = (function () { var i = process.argv.indexOf('--page'); return i > 0 ? path.resolve(process.argv[i + 1]) : path.join(ROOT, 'comed-capacity.html'); })();

var srv = http.createServer(function (req, res) {
  var p = new URL(req.url, 'http://localhost').pathname;
  if (/^\/api\//.test(p)) { res.setHeader('Content-Type', 'application/json'); return res.end('{}'); }
  var file = p === '/comed-capacity.html' ? PAGE : path.resolve(ROOT, '.' + p);
  if ((file !== PAGE && !file.startsWith(ROOT + path.sep)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});

var n = 0;
function check(cond, msg) { assert.ok(cond, msg); n++; }

/* what the gate looks like, measured in the page */
function measure() {
  function box(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }
  var wrap = document.getElementById('authWrap'), card = document.getElementById('authBox');
  var ids = ['authEmail', 'authPass', 'authBtn', 'authGoogle', 'authForgot', 'authMsg'];
  var parts = ids.map(function (id) { var el = document.getElementById(id); return { id: id, box: box(el), cut: el.scrollWidth > el.clientWidth + 1 }; });
  parts.push({ id: 'note', box: box(card.querySelector('.a-note')), cut: false });
  /* a card taller than the screen is allowed only if all of it can be reached: the gate scrolls and the card's top is not cut off */
  wrap.scrollTop = 0;
  var top = box(card).y; wrap.scrollTop = wrap.scrollHeight; var bottom = box(card).b; wrap.scrollTop = 0;
  return { open: getComputedStyle(wrap).display !== 'none', card: box(card), parts: parts, topAtStart: top, bottomAtEnd: bottom,
    vw: window.innerWidth, vh: window.innerHeight,
    /* the tool parks its side panel past the right edge, so the document is wider than the screen by design;
       what matters is whether a person can scroll it sideways, and the page's own overflow rule says not */
    scrolls: document.documentElement.scrollWidth > window.innerWidth + 1 && !/hidden|clip/.test(getComputedStyle(document.documentElement).overflowX),
    msg: document.getElementById('authMsg').textContent, btn: document.getElementById('authBtn').textContent,
    off: { btn: document.getElementById('authBtn').disabled, google: document.getElementById('authGoogle').disabled } };
}
function laidOut(m, where) {
  check(m.open, where + ': the gate is shown');
  check(!m.scrolls, where + ': the page cannot be scrolled sideways');
  check(m.card.x >= 0 && m.card.r <= m.vw + 0.5, where + ': the card is inside the screen from side to side ' + JSON.stringify(m.card) + ' in ' + m.vw);
  check(m.topAtStart >= -0.5 && m.bottomAtEnd <= m.vh + 0.5, where + ': all of the card can be reached, top (' + m.topAtStart + ') and bottom (' + m.bottomAtEnd + ' in ' + m.vh + ')');
  m.parts.forEach(function (p, i) {
    check(p.box.w > 0 && p.box.h >= 0, where + ': ' + p.id + ' is drawn');
    check(p.box.x >= m.card.x - 0.5 && p.box.r <= m.card.r + 0.5 && p.box.y >= m.card.y - 0.5 && p.box.b <= m.card.b + 0.5, where + ': ' + p.id + ' is inside the card');
    check(!p.cut, where + ': the words of ' + p.id + ' are not cut off');
    if (i) check(p.box.y >= m.parts[i - 1].box.b - 0.5, where + ': ' + p.id + ' is below ' + m.parts[i - 1].id + ', not on it (' + p.box.y + ' against ' + m.parts[i - 1].box.b + ')');
  });
}

(async function () {
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  var base = 'http://127.0.0.1:' + srv.address().port;
  var browser = await chromium.launch({ executablePath: CHROME });
  var leaflet = { asked: 0, got: 0 };
  try {
    var SIZES = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }, { name: 'small phone', width: 320, height: 568 }, { name: 'phone on its side', width: 667, height: 375 }];
    for (var s = 0; s < SIZES.length; s++) {
      var size = SIZES[s];
      var ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async function (r) {
        var u = new URL(r.request().url()), type = r.request().resourceType();
        if (u.hostname === 'cdnjs.cloudflare.com' && /\/leaflet\//.test(u.pathname)) {
          leaflet.asked++;
          var local = process.env.LEAFLET_DIR && path.join(process.env.LEAFLET_DIR, path.basename(u.pathname));
          if (local && fs.existsSync(local)) { leaflet.got++; return r.fulfill({ body: fs.readFileSync(local), contentType: /\.css$/.test(local) ? 'text/css' : 'text/javascript' }); }
          try { var resp = await r.fetch({ timeout: 20000 }); if (resp.ok()) leaflet.got++; return r.fulfill({ response: resp }); } catch (e) { return r.abort(); }
        }
        if (type === 'script') return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
        if (type === 'stylesheet') return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
        if (type === 'image') return r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64') });
        return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      });
      await ctx.addInitScript(DOUBLE);
      await ctx.addInitScript(function () {
        /* signed out; a rep with a password; and what Google hands back is set per step */
        window.__gate = { popupUser: null };
        var d = window.FirebaseDouble.install(window, { docs: {}, latency: 5, accounts: { 'rep@chileasing.com': { email: 'rep@chileasing.com', password: 'right-pass', providerId: 'password' } } });
        d.auth.signInWithPopup = function (provider) {
          d.auth.log.push({ op: 'popup', provider: provider && provider.providerId });
          var u = window.__gate.popupUser;
          if (!u) return Promise.reject({ code: 'auth/popup-closed-by-user' });
          if (u.code) return Promise.reject(u);
          return d.auth._become(u);
        };
      });
      var p = await ctx.newPage(), errors = [], dialogs = [];
      p.on('pageerror', function (e) { errors.push(e.message); });
      p.on('dialog', function (d) { dialogs.push(d.type() + ': ' + d.message()); d.dismiss(); });
      await p.goto(base + '/comed-capacity.html', { waitUntil: 'domcontentloaded' });
      if (!(await p.evaluate(function () { return typeof window.L !== 'undefined'; }))) {
        /* the page is one script that draws a map first: without Leaflet nothing after it runs */
        await p.waitForFunction(function () { return typeof window.L !== 'undefined'; }, null, { timeout: 15000 }).catch(function () {});
      }
      if (!(await p.evaluate(function () { return typeof window.L !== 'undefined'; }))) {
        console.log('render-comed-gate: Leaflet could not be loaded (no network and no LEAFLET_DIR); skipped');
        await ctx.close(); await browser.close(); srv.close(); process.exit(0);
      }
      await p.waitForFunction(function () { return document.getElementById('authWrap').className === 'open'; }, null, { timeout: 15000 });
      var W = size.name;

      /* 1. the gate as it opens */
      var m = await p.evaluate(measure);
      laidOut(m, W);
      check(m.btn === 'Sign in' && !m.off.btn && !m.off.google && m.msg === '', W + ': both buttons are on and nothing is said yet');
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'comed-gate-' + W.replace(/\s+/g, '-') + '.png') });

      /* 2. the longest thing it can say still fits: Google's window was blocked */
      await p.evaluate(function () { window.__gate.popupUser = { code: 'auth/popup-blocked' }; });
      await p.click('#authGoogle');
      await p.waitForFunction(function () { return /blocked the Google window/.test(document.getElementById('authMsg').textContent); }, null, { timeout: 5000 });
      laidOut(await p.evaluate(measure), W + ' (pop-up blocked)');
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'comed-gate-' + W.replace(/\s+/g, '-') + '-message.png') });

      /* 3. an account outside the workspace: named, refused, the gate still whole */
      await p.evaluate(function () { window.__gate.popupUser = { email: 'a.rather.long.personal.address@some-long-mail-host.example.com' }; });
      await p.click('#authGoogle');
      await p.waitForFunction(function () { return /is not on this workspace/.test(document.getElementById('authMsg').textContent); }, null, { timeout: 5000 });
      m = await p.evaluate(measure);
      laidOut(m, W + ' (outside account)');
      check(!m.off.google && !m.off.btn, W + ': after a refusal both buttons are on');

      /* 4. a wrong password */
      await p.fill('#authEmail', 'rep@chileasing.com'); await p.fill('#authPass', 'wrong');
      await p.click('#authBtn');
      await p.waitForFunction(function () { return /^Incorrect email or password/.test(document.getElementById('authMsg').textContent); }, null, { timeout: 5000 });
      m = await p.evaluate(measure);
      laidOut(m, W + ' (wrong password)');
      check(m.btn === 'Sign in' && !m.off.btn, W + ': Sign in is back after a wrong password');

      /* 5. Forgot password? says what is known */
      await p.click('#authForgot');
      await p.waitForFunction(function () { return /^If rep@chileasing\.com has an account here/.test(document.getElementById('authMsg').textContent); }, null, { timeout: 5000 });
      laidOut(await p.evaluate(measure), W + ' (reset)');

      /* 6. Continue with Google, a colleague who was never given a password */
      await p.evaluate(function () { window.__gate.popupUser = { email: 'new.person@solelacapital.com', displayName: 'New Person', emailVerified: true }; });
      await p.click('#authGoogle');
      await p.waitForFunction(function () { return document.getElementById('authWrap').className === ''; }, null, { timeout: 5000 });
      check(await p.evaluate(function () { return getComputedStyle(document.getElementById('authWrap')).display === 'none'; }), W + ': Continue with Google lets a new colleague in and the gate is gone');
      check(!(await p.evaluate(measure)).scrolls, W + ': the tool behind the gate cannot be scrolled sideways');
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'comed-gate-' + W.replace(/\s+/g, '-') + '-in.png') });

      /* 7. sign out, and a password works at once (the button used to stay off) */
      await p.evaluate(function () { return window.__firebaseDouble.auth.signOut(); });
      await p.waitForFunction(function () { return document.getElementById('authWrap').className === 'open'; }, null, { timeout: 5000 });
      await p.fill('#authEmail', 'rep@chileasing.com'); await p.fill('#authPass', 'right-pass');
      await p.click('#authBtn');
      await p.waitForFunction(function () { return document.getElementById('authWrap').className === ''; }, null, { timeout: 5000 });
      await p.evaluate(function () { return window.__firebaseDouble.auth.signOut(); });
      await p.waitForFunction(function () { return document.getElementById('authWrap').className === 'open'; }, null, { timeout: 5000 });
      m = await p.evaluate(measure);
      laidOut(m, W + ' (after a sign-out)');
      check(m.btn === 'Sign in' && !m.off.btn && !m.off.google, W + ': after a sign-out Sign in is on and reads Sign in');
      await p.click('#authBtn');
      await p.waitForFunction(function () { return document.getElementById('authWrap').className === ''; }, null, { timeout: 5000 });
      check(true, W + ': the same person signs in again without reloading');

      var ops = await p.evaluate(function () { return window.__firebaseDouble.auth.log.map(function (x) { return x.op; }); });
      check(ops.indexOf('redirect') < 0 && ops.indexOf('create') < 0, W + ': no redirect and no account made by this page (' + ops.join(',') + ')');
      check(!dialogs.length, W + ': no browser dialog: ' + dialogs.join(' | '));
      check(!errors.length, W + ': no script error: ' + errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
    console.log('render-comed-gate: ' + n + ' checks passed on ' + SIZES.length + ' screens');
  } finally { await browser.close(); srv.close(); }
})().catch(function (e) { console.error('render-comed-gate FAILED: ' + (e && e.message || e)); process.exit(1); });
