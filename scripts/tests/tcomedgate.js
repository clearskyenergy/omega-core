/* The ComEd Capacity Finder's sign-in gate, run off comed-capacity.html itself.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   2026-12-23. The Support desk reported that a new person at an allowed
   domain had no way in: the gate took a password and nothing else, nobody
   makes a password account for a new colleague, and "Forgot password?" said
   a reset email was sent whether or not the address had an account (the
   sign-in service answers "sent" either way). The gate now offers Continue
   with Google, says what it knows about a reset, and comes back usable after
   a sign-out.

   What is held here, on the page's own markup and its own AUTH + BOOT block
   (cut out of the file, never copied), against the repository's Firebase
   stand-in:
     - who may come in: four domains (Wolf Industrial Partners' since
       2026-12-29), the same on every host, judged in one place, and an account outside them is named, refused and signed
       out, whichever way it signed in;
     - Google is a pop-up, never a redirect, and asks which account;
     - the page makes no password account (an address nobody proved would be
       inside a workspace whose rules go by the email domain);
     - every message says what happened and what to do next.

   node scripts/tests/tcomedgate.js */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '..', '..');
var FILE = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'comed-capacity.html');
var src = fs.readFileSync(FILE, 'utf8');
var D = require(path.join(ROOT, 'scripts', '_lib', 'firebase-double.js'));

var pass = 0, fail = 0;
function ok(msg, c, got) { if (c) { pass++; return; } fail++; console.log('  FAIL ' + msg + (got !== undefined ? '  got: ' + JSON.stringify(got) : '')); }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms || 30); }); }

/* ── the page's own pieces ─────────────────────────────────────────────── */
var gate = /<div id="authWrap">[\s\S]*?\n<\/div>\n/.exec(src);
var a = src.indexOf('/* Domains that may use this tool.'), b = src.indexOf('/* Clear the pre-Firestore cache once.');
if (!gate || a < 0 || b < a) { console.log('  FAIL comed-capacity.html no longer carries the sign-in gate or its AUTH + BOOT block where this test cuts them'); process.exit(1); }
var MARKUP = gate[0], BLOCK = src.slice(a, b);

function attr(tag, name) { var m = new RegExp('\\b' + name + '="([^"]*)"').exec(tag); return m ? m[1] : null; }
var TAGS = {};
(MARKUP.match(/<[a-z]+\b[^>]*\bid="[^"]+"[^>]*>/g) || []).forEach(function (t) { TAGS[attr(t, 'id')] = t; });

/* One page: the gate's elements (only the ids the markup really has), the
   block's outer names as the page declares them, and no Firebase until the
   test says it has loaded. */
function page(cfg) {
  var els = {};
  Object.keys(TAGS).forEach(function (id) {
    var listeners = {};
    els[id] = { id: id, tag: /^<([a-z]+)/.exec(TAGS[id])[1], className: attr(TAGS[id], 'class') || '', textContent: '', value: '', disabled: false, onclick: null,
      addEventListener: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      fire: function (type, ev) { (listeners[type] || []).forEach(function (fn) { fn(ev || {}); }); } };
  });
  els.authBtn.textContent = 'Sign in';
  var calls = { repLoad: 0, crmLoad: 0 };
  var box = { location: { hostname: (cfg && cfg.host) || 'silmarillion.clearskyomega.com' }, console: console, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise,
    document: { getElementById: function (id) { return els[id] || null; } },
    repLoad: function () { calls.repLoad++; }, paintChip: function () {}, crmRefresh: function () {}, diag: function () {},
    crmLoad: function (fn) { calls.crmLoad++; if (fn) fn(); } };
  box.window = box;
  vm.createContext(box);
  vm.runInContext('var fsDb=null, fsAuth=null, fsUser=null, fsUnsub=null, ORG="", FS_READY=false, REP="", CRM={data:{}};\n'.replace('ORG=""', 'ORG=' + JSON.stringify((cfg && cfg.org) || '')) + BLOCK +
    '\nfsInit();\nthis.__t={ state:function(){ return { user: fsUser&&fsUser.email, ready: FS_READY, org: ORG }; }, allowed: domainAllowed, list: ALLOWED_DOMAINS };', box, { filename: 'comed-capacity.html (AUTH + BOOT)' });
  var P = { els: els, calls: calls, t: box.__t, auth: null,
    /* the SDK and /config.js arrive: fsInit's next look finds them */
    load: function () {
      var d = D.install(box, Object.assign({ latency: 1 }, cfg || {}));
      box.CLEARSKY_CONFIG = { firebase: { apiKey: 'k', authDomain: 'clearsky-portal.firebaseapp.com', projectId: 'p' } };
      P.auth = d.auth;
      return wait(180);
    },
    msg: function () { return els.authMsg.textContent; },
    open: function () { return els.authWrap.className === 'open'; },
    ops: function () { return P.auth.log.map(function (x) { return x.op; }); },
    type: function (email, pass) { els.authEmail.value = email || ''; els.authPass.value = pass || ''; }
  };
  return P;
}
var SOLELA = { email: 'new.person@solelacapital.com', displayName: 'New Person', emailVerified: true };
var REP = { email: 'rep@chileasing.com', password: 'right-pass', providerId: 'password' };

(async function () {
  /* ── 1. the markup ───────────────────────────────────────────────────── */
  ['authWrap', 'authBox', 'authEmail', 'authPass', 'authBtn', 'authGoogle', 'authForgot', 'authMsg'].forEach(function (id) { ok('the gate has #' + id, !!TAGS[id]); });
  ok('Continue with Google is a button that submits nothing', /^<button\b/.test(TAGS.authGoogle || '') && attr(TAGS.authGoogle || '', 'type') === 'button' && /Continue with Google/.test(MARKUP));
  ok('the gate tells a new person what to do', /New here\? Continue with Google using your work account\./.test(MARKUP));
  ok('the message line is announced to a screen reader', attr(TAGS.authMsg || '', 'aria-live') === 'polite');
  ok('the page makes no password account: an address nobody proved would be inside a workspace whose rules go by the email domain', !/createUserWithEmailAndPassword/.test(src));
  ok('Google is never a redirect on this page (its auth helper is on another site, and the result would be lost)', !/signInWithRedirect/.test(src));
  ok('the old words are gone: a reset was never known to be sent', !/Reset email sent to/.test(src) && !/Could not send the reset email\./.test(src));

  /* ── 2. who may come in ───────────── ─────────────────────────────────── */
  var p = page();
  ok('the four domains, and no other', JSON.stringify(Array.prototype.slice.call(p.t.list)) === JSON.stringify(['solelacapital.com', 'chileasing.com', 'wolfindustrialpartners.com', 'clearsky-usa.com']), p.t.list);
  ok('a domain is read whatever its case, and a look-alike is not let in', p.t.allowed('A@SolelaCapital.com') && !p.t.allowed('a@solelacapital.com.evil.io') && !p.t.allowed('a@notsolelacapital.com') && !p.t.allowed('solelacapital.com') && !p.t.allowed(''));

  /* ── 2b. the card names the workspace whose host it is on ────────────── */
  function card(q) { return [q.els.authMark.textContent, q.els.authName.textContent, q.els.authDomain.textContent, q.els.authEmail.placeholder]; }
  var SOL = JSON.stringify(['S', 'Solela LLC', '@solelacapital.com', 'you@solelacapital.com']), WOLF = JSON.stringify(['W', 'Wolf Industrial Partners', '@wolfindustrialpartners.com', 'you@wolfindustrialpartners.com']);
  ['silmarillion.clearskyomega.com', 'portal.solelacapital.com', 'wip.clearskyomega.com.evil.io'].forEach(function (h) { var q = page({ host: h }); ok(h + ' reads Solela', JSON.stringify(card(q)) === SOL, card(q)); });
  ['wip.clearskyomega.com', 'WIP-workspace-theta.vercel.app'].forEach(function (h) { var q = page({ host: h }); ok(h + ' reads Wolf Industrial Partners', JSON.stringify(card(q)) === WOLF, card(q)); ok(h + ' admits the same domains as every host', JSON.stringify(q.t.list) === JSON.stringify(p.t.list)); });
  var w = page({ host: 'wip.clearskyomega.com', org: 'solelacapital.com', popupUser: { email: 'new.person@wolfindustrialpartners.com', emailVerified: true } }); await w.load();
  w.els.authGoogle.onclick(); await wait();
  ok('a Wolf Industrial Partners account is in, in its own workspace whatever ?org= says', !w.open() && w.t.state().ready === true && w.t.state().org === 'wolfindustrialpartners.com', w.t.state());
  w = page({ host: 'wip.clearskyomega.com', popupUser: { email: 'someone@gmail.com' } }); await w.load();
  w.els.authGoogle.onclick(); await wait();
  ok('there, an outside account is told which address to use', w.open() && w.msg() === 'someone@gmail.com is not on this workspace. Use your @wolfindustrialpartners.com account.', w.msg());

  /* ── 3. a click before Firebase has loaded says so and breaks nothing ── */
  var threw = null;
  try {
    p.type('rep@chileasing.com', 'x'); p.els.authBtn.onclick();
    ok('Sign in before the page is ready says so', p.msg() === 'Still loading. Try again in a moment.', p.msg());
    p.els.authMsg.textContent = ''; p.els.authGoogle.onclick();
    ok('Continue with Google before the page is ready says so', p.msg() === 'Still loading. Try again in a moment.', p.msg());
    p.els.authMsg.textContent = ''; p.els.authForgot.onclick();
    ok('Forgot password? before the page is ready says so', p.msg() === 'Still loading. Try again in a moment.', p.msg());
  } catch (e) { threw = e; }
  ok('none of them throws', !threw, threw && String(threw.message));
  ok('and the buttons are left usable', !p.els.authBtn.disabled && !p.els.authGoogle.disabled && p.els.authBtn.textContent === 'Sign in');

  /* ── 4. signed out, the gate is up ───────────────────────────────────── */
  await p.load();
  ok('signed out: the gate is shown and nothing is loaded', p.open() && p.t.state().ready === false && p.calls.crmLoad === 0, p.t.state());

  /* ── 5. Google, a work account at an allowed domain ──────────────────── */
  p = page({ popupUser: SOLELA }); await p.load();
  p.els.authGoogle.onclick(); await wait();
  var pop = p.auth.log.filter(function (x) { return x.op === 'popup'; });
  ok('one pop-up, to Google, asking which account', pop.length === 1 && pop[0].provider === 'google.com' && pop[0].params && pop[0].params.prompt === 'select_account', pop);
  ok('a colleague who was never given a password is in', !p.open() && p.t.state().user === SOLELA.email && p.t.state().ready === true && p.t.state().org === 'solelacapital.com', p.t.state());
  ok('their pipeline is loaded once', p.calls.crmLoad === 1 && p.calls.repLoad === 1, p.calls);
  ok('no message is left on the gate', p.msg() === '', p.msg());
  ok('nothing but the pop-up was asked of the sign-in service', JSON.stringify(p.ops()) === '["popup"]', p.ops());

  /* ── 6. Google, an account outside the allowed domains ───────────────── */
  p = page({ popupUser: { email: 'someone@gmail.com' } }); await p.load();
  p.els.authGoogle.onclick(); await wait();
  ok('an outside account is named and refused', /^someone@gmail\.com is not on this workspace\. Use your @solelacapital\.com account\.$/.test(p.msg()), p.msg());
  ok('it is signed out, the gate stays up and nothing is loaded', p.ops().indexOf('signOut') > 0 && p.open() && p.t.state().user === null && p.t.state().ready === false && p.calls.crmLoad === 0, { ops: p.ops(), state: p.t.state() });
  ok('the buttons are usable again', !p.els.authGoogle.disabled && !p.els.authBtn.disabled);

  /* ── 7. Google that does not finish ──────────────────────────────────── */
  p = page(); await p.load();                       /* no popupUser: the person closed the window */
  p.els.authGoogle.onclick();
  ok('the button is off while the window is open', p.els.authGoogle.disabled === true);
  await wait();
  ok('closing the Google window says nothing', p.msg() === '' && p.open(), p.msg());
  ok('and the button comes back', p.els.authGoogle.disabled === false);
  var SAID = {
    'auth/popup-blocked': /^Your browser blocked the Google window\. Allow pop-ups for this site and try again, or sign in with your password\.$/,
    'auth/operation-not-supported-in-this-environment': /^Your browser blocked the Google window\./,
    'auth/unauthorized-domain': /^Google sign-in is not switched on at this address yet\. Sign in with your email and password\.$/,
    'auth/network-request-failed': /^Could not reach Google\. Check your connection and try again\.$/,
    'auth/account-exists-with-different-credential': /^That address already has a password here\./,
    'auth/user-disabled': /^That account has been switched off\. Ask your workspace administrator\.$/,
    'auth/internal-error': /^Google sign-in did not finish\. Try again, or sign in with your password\.$/
  };
  for (var code in SAID) {
    p.els.authMsg.textContent = '';
    p.auth.signInWithPopup = (function (c) { return function () { return Promise.reject({ code: c, message: 'Firebase: Error (' + c + ').' }); }; })(code);
    p.els.authGoogle.onclick(); await wait();
    ok(code + ' is said in plain words, never as the SDK put it', SAID[code].test(p.msg()) && !/Firebase|auth\//.test(p.msg()), p.msg());
    ok(code + ' leaves the button usable', p.els.authGoogle.disabled === false);
  }
  p.els.authMsg.textContent = '';
  p.auth.signInWithPopup = function () { throw new Error('boom'); };
  var threw2 = null; try { p.els.authGoogle.onclick(); } catch (e) { threw2 = e; }
  ok('a sign-in call that throws outright is caught and said', !threw2 && /^Google sign-in did not finish\./.test(p.msg()) && p.els.authGoogle.disabled === false, p.msg());

  /* ── 8. a password, as before ────────────────────────────────────────── */
  p = page({ accounts: { 'rep@chileasing.com': REP } }); await p.load();
  p.type('', ''); p.els.authBtn.onclick();
  ok('nothing typed: asked for both', p.msg() === 'Enter your email and password.', p.msg());
  p.type('rep@gmail.com', 'x'); p.els.authBtn.onclick();
  ok('an outside address is refused before anything is sent', p.msg() === 'Use your @solelacapital.com account.' && p.ops().length === 0, { msg: p.msg(), ops: p.ops() });
  p.type('rep@chileasing.com', 'wrong'); p.els.authBtn.onclick();
  ok('the button says it is working', p.els.authBtn.disabled === true && p.els.authBtn.textContent === 'Signing in\u2026');
  await wait();
  ok('a wrong password says so, and names the way in that needs none', p.msg() === 'Incorrect email or password. No password yet? Continue with Google.', p.msg());
  ok('and the button is back', p.els.authBtn.disabled === false && p.els.authBtn.textContent === 'Sign in');
  p.type('nobody@solelacapital.com', 'whatever'); p.els.authBtn.onclick(); await wait();
  ok('no account reads the same as a wrong password (the service does not say which)', p.msg() === 'Incorrect email or password. No password yet? Continue with Google.', p.msg());
  p.type(' rep@chileasing.com ', 'right-pass'); p.els.authPass.fire('keydown', { key: 'Enter' }); await wait();
  ok('the right password, sent with Enter, is in', !p.open() && p.t.state().user === 'rep@chileasing.com' && p.t.state().ready === true && p.t.state().org === 'chileasing.com', p.t.state());

  /* ── 9. signing out leaves a gate that works ─────────────────────────── */
  ok('(the password button was left off and reading "Signing in" by that sign-in)', p.els.authBtn.disabled === true);
  await p.auth.signOut(); await wait();
  ok('after a sign-out the gate is back', p.open() && p.t.state().user === null && p.t.state().ready === false, p.t.state());
  ok('with Sign in switched on and reading Sign in', p.els.authBtn.disabled === false && p.els.authBtn.textContent === 'Sign in', { disabled: p.els.authBtn.disabled, text: p.els.authBtn.textContent });
  p.type('rep@chileasing.com', 'right-pass'); p.els.authBtn.onclick(); await wait();
  ok('and the same person can sign in again without reloading', !p.open() && p.t.state().user === 'rep@chileasing.com', p.t.state());

  /* ── 10. Forgot password? ────────────────────────────────────────────── */
  p = page(); await p.load();
  p.type('', ''); p.els.authForgot.onclick();
  ok('no address: asked for it', p.msg() === 'Enter your email above first.' && p.ops().length === 0, p.msg());
  p.type('x@gmail.com', ''); p.els.authForgot.onclick();
  ok('an outside address is refused and nothing is asked of the service', p.msg() === 'Use your @solelacapital.com account.' && p.ops().length === 0, p.msg());
  p.type('nobody@solelacapital.com', ''); p.els.authForgot.onclick(); await wait();
  ok('the service was asked once, for that address', JSON.stringify(p.auth.log) === JSON.stringify([{ op: 'reset', email: 'nobody@solelacapital.com' }]), p.auth.log);
  ok('the answer never claims a mail was sent: the service says "sent" for an address with no account too', /^If nobody@solelacapital\.com has an account here, a reset email is on its way\./.test(p.msg()) && /continue with Google\.$/.test(p.msg()), p.msg());
  ok('and it is not shown as an error', / ok$/.test(p.els.authMsg.className), p.els.authMsg.className);
  var RESET = {
    'auth/invalid-email': /^That email address looks invalid\.$/,
    'auth/too-many-requests': /^Too many attempts\. Try again in a few minutes\.$/,
    'auth/user-not-found': /^There is no account for nobody@solelacapital\.com yet\. Continue with Google using your work account\.$/,
    'auth/network-request-failed': /^Could not reach the sign-in service\. Check your connection and try again\.$/,
    'auth/internal-error': /^The reset email could not be sent just now\. Try again in a minute, or continue with Google\.$/
  };
  for (var rc in RESET) {
    p.els.authMsg.textContent = '';
    p.auth.sendPasswordResetEmail = (function (c) { return function () { return Promise.reject({ code: c, message: 'Firebase: Error (' + c + ').' }); }; })(rc);
    p.els.authForgot.onclick(); await wait();
    ok('a reset refused with ' + rc + ' says what to do', RESET[rc].test(p.msg()) && !/Firebase|auth\//.test(p.msg()) && !/ ok$/.test(p.els.authMsg.className), p.msg());
  }

  /* ── 11. somebody already signed in never sees the gate ──────────────── */
  p = page({ user: { email: 'tom@clearsky-usa.com', emailVerified: true } }); await p.load();
  ok('a signed-in colleague goes straight in', !p.open() && p.t.state().user === 'tom@clearsky-usa.com' && p.t.state().org === 'clearsky-usa.com', p.t.state());
  p = page({ user: { email: 'stranger@example.org' } }); await p.load(); await wait();
  ok('a signed-in stranger is named, signed out and kept at the gate', p.open() && /^stranger@example\.org is not on this workspace\./.test(p.msg()) && p.ops().indexOf('signOut') >= 0 && p.t.state().ready === false, { msg: p.msg(), ops: p.ops() });

  console.log('comed capacity gate: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('  FAIL the test itself stopped: ' + (e && e.stack || e)); process.exit(1); });
