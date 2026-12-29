/* /api/site-assign — the mail to the person a Site Finder site is assigned to.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Holds: the assignment is read off the record (never the body), only the
   assigner may ask, nobody outside the workspace is mailed, and one
   assignment is one mail. */
'use strict';
var assert = require('node:assert/strict'), path = require('path');
var ROOT = path.join(__dirname, '..', '..');
var FD = require(path.join(ROOT, 'scripts', '_lib', 'firestore-double.js'));
var checks = 0;
function ok(c, m) { assert.ok(c, m); checks++; }
function eq(a, b, m) { assert.equal(a, b, m); checks++; }

var DB, AUTH, MAILS, MAIL;
var TOMMY = { uid: 'u1', email: 'Tommy@test.com', orgId: 'test.com', staff: false, claims: { name: 'Tommy G' } };
var ANA = { uid: 'u2', email: 'ana@test.com', orgId: 'test.com', staff: false, claims: {} };
function site(extra) {
  return Object.assign({ orgId: 'test.com', siteId: 'site:1,2', saved: true, status: 'target', address: '1 Main St', city: 'Chicago',
    repEmail: 'tommy@test.com', size: { kw: 250, kwh: 1000 },
    assignedTo: { email: 'ana@test.com', name: 'Ana', at: 100, by: 'tommy@test.com' } }, extra || {});
}
function reset(s) {
  DB = new FD.DB(); AUTH = TOMMY; MAILS = []; MAIL = { ok: true };
  DB.seed('sites/test.com__site:1,2', s || site());
  DB.seed('omega_orgs/test.com', { status: 'active' });
}
function httpError(st, m) { var e = new Error(m); e.status = st; return e; }
FD.mock('../api/_lib/admin.js', { handler: function (fn) { return fn; }, httpError: httpError,
  authenticate: function () { return Promise.resolve(Object.assign({}, AUTH)); }, db: function () { return DB; },
  orgOf: function (e) { return String(e).toLowerCase().split('@')[1] || ''; } });
FD.mock('../api/_lib/mail.js', { send: function (to, subject, html, text, opts) { MAILS.push({ to: to, subject: subject, html: html, opts: opts }); return Promise.resolve(MAIL); },
  layout: function (t, b) { return t + b; }, button: function (h) { return h; },
  esc: function (s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); } });
var api = require(path.join(ROOT, 'api', 'site-assign.js'));
function call(body, method) { return api({ method: method || 'POST', headers: {}, body: body }, {}); }
async function refused(body, status, why, method) {
  try { await call(body, method); assert.fail('expected ' + status + ': ' + why); } catch (e) { eq(e.status, status, why + ' → ' + e.message); }
}
function rec() { return DB.data.get('sites/test.com__site:1,2'); }

(async function () {
  reset();
  var r = await call({ siteId: 'site:1,2' });
  ok(r.mailed && r.to === 'ana@test.com' && MAILS.length === 1, 'the assignee is mailed');
  eq(MAILS[0].to, 'ana@test.com'); eq(MAILS[0].opts.replyTo, 'tommy@test.com', 'a reply goes to the person who assigned it');
  ok(/1 Main St/.test(MAILS[0].subject) && /Tommy G assigned you/.test(MAILS[0].html), 'it names the site and who assigned it');
  ok(/Stage: Pre-development · 1 of 13 steps done/.test(MAILS[0].html) && /Next: Owner contacted/.test(MAILS[0].html) && /250 kW \/ 1000 kWh/.test(MAILS[0].html), 'it says where the site stands, from the one pipeline rule');
  ok(/silmarillion\.clearskyomega\.com\/clearsky-sitefinder\.html/.test(MAILS[0].html), 'the link is the workspace\'s home');
  eq(rec().assignNotice.at, 100, 'the assignment is marked as told');
  eq(rec().assignedTo.email, 'ana@test.com', 'the assignment itself is untouched');
  eq(rec().repEmail, 'tommy@test.com');

  r = await call({ siteId: 'site:1,2' });
  ok(!r.mailed && r.why === 'already' && MAILS.length === 1, 'one assignment is one mail');

  reset(); await call({ siteId: 'site:1,2', to: 'stranger@evil.example', assign: { email: 'stranger@evil.example' } });
  eq(MAILS[0].to, 'ana@test.com', 'the body never says who is mailed');

  reset(); AUTH = ANA;
  await refused({ siteId: 'site:1,2' }, 403, 'only the person who assigned it may ask');
  eq(MAILS.length, 0);

  reset(site({ assignedTo: { email: 'tommy@test.com', name: 'Tommy', at: 5, by: 'tommy@test.com' } }));
  r = await call({ siteId: 'site:1,2' }); ok(!r.mailed && r.why === 'self' && !MAILS.length, 'taking a site yourself mails nobody');

  reset(site({ assignedTo: null }));
  r = await call({ siteId: 'site:1,2' }); ok(!r.mailed && r.why === 'unassigned', 'an unassigned site mails nobody');

  reset(site({ saved: false }));
  r = await call({ siteId: 'site:1,2' }); ok(!r.mailed && r.why === 'not-starred', 'a site no longer starred mails nobody');

  reset(site({ assignedTo: { email: 'bob@other.example', name: 'Bob', at: 7, by: 'tommy@test.com' } }));
  r = await call({ siteId: 'site:1,2' }); ok(!r.mailed && r.why === 'outside' && !MAILS.length, 'an address outside the workspace is never mailed');
  DB.seed('team_members/test.com__bob@other.example', { orgId: 'test.com', email: 'bob@other.example' });
  r = await call({ siteId: 'site:1,2' }); ok(r.mailed && MAILS[0].to === 'bob@other.example', 'unless the workspace\'s team already has them');

  reset(); AUTH = { uid: 'x', email: 'eve@other.example', orgId: 'other.example', claims: {} };
  await refused({ siteId: 'site:1,2' }, 404, 'another workspace cannot reach the site');

  reset(site({ assignNotice: { at: 99, day: new Date().toISOString().slice(0, 10), count: 5 } }));
  r = await call({ siteId: 'site:1,2' }); ok(!r.mailed && r.why === 'limit' && !MAILS.length, 'five mails a site a day');

  reset(); MAIL = { skipped: true };
  r = await call({ siteId: 'site:1,2' }); ok(!r.mailed && r.why === 'mail-off', 'no mailbox: said, not pretended');
  ok(rec().assignNotice.at === null, 'and the same assignment can be tried again');
  MAIL = { ok: true }; r = await call({ siteId: 'site:1,2' }); ok(r.mailed, 'which then goes');

  reset(); await refused({}, 400, 'siteId required'); await refused({ siteId: 'site:1,2' }, 405, 'POST only', 'GET');

  console.log('tsiteassign: ' + checks + ' assertions passed');
})().catch(function (e) { console.error(e); process.exit(1); });
