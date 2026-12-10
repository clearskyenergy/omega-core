/* ═════════════════════════════════════════════════════════════════════════
   /api/site-assign — tell a person a Site Finder site is now theirs
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   The Site Finder's pipeline (omega-site-pipeline.js) writes the assignment
   itself, on sites/{id}.assignedTo, under the rules. This door only MAILS
   the person, once per assignment, and it reads the assignment off the
   record: the body names a site and nothing else.

   POST { siteId }
   · the caller's own workspace only (the site is found by orgId + siteId);
   · only the person who made the assignment (assignedTo.by) may ask;
   · assigning a site to yourself mails nobody;
   · the assignee must be this workspace's: its email domain, or a
     team_members row for it. Nobody outside is ever mailed from here;
   · once per assignment (assignNotice.at === assignedTo.at, claimed in a
     transaction), and at most five mails a site a day.
   Answers { mailed: true } or { mailed: false, why }.
   ═════════════════════════════════════════════════════════════════════════ */
'use strict';
var A = require('./_lib/admin'), M = require('./_lib/mail'), K = require('./_lib/kit');
var P = require('../omega-site-pipeline.js');

var PER_DAY = 5;
function lower(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
function day(ts) { return new Date(ts).toISOString().slice(0, 10); }

module.exports = A.handler(async function (req, res) {
  if (res && res.setHeader) res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') throw A.httpError(405, 'POST only');
  var caller = await A.authenticate(req), db = A.db(), b = req.body || {};
  var org = lower(caller.orgId), me = lower(caller.email), siteId = String(b.siteId || '');
  if (!org || !me) throw A.httpError(401, 'Sign in first');
  if (!siteId || siteId.length > 1400) throw A.httpError(400, 'siteId required');

  var found = await db.collection('sites').where('orgId', '==', org).where('siteId', '==', siteId).limit(2).get();
  if (!found.docs.length) throw A.httpError(404, 'No such site in this workspace');
  if (found.docs.length > 1) throw A.httpError(409, 'More than one record matches this site');
  var ref = found.docs[0].ref, now = Date.now();

  var claim = await db.runTransaction(async function (tx) {
    var snap = await tx.get(ref), d = snap.exists ? snap.data() : null;
    if (!d || d.orgId !== org || d.saved === false) return { why: 'not-starred' };
    var a = d.assignedTo;
    if (!a || !a.email) return { why: 'unassigned' };
    if (lower(a.by) !== me) throw A.httpError(403, 'Only the person who assigned the site may send this');
    var to = lower(a.email);
    if (to === me) return { why: 'self' };
    var n = d.assignNotice || {};
    if (n.at === a.at) return { why: 'already' };
    var count = n.day === day(now) ? (n.count || 0) : 0;
    if (count >= PER_DAY) return { why: 'limit' };
    if (A.orgOf(to) !== org) {
      var member = await tx.get(db.collection('team_members').doc(org + '__' + to));
      if (!member.exists || (member.data() || {}).orgId !== org) return { why: 'outside' };
    }
    tx.update(ref, { assignNotice: { at: a.at, to: to, by: me, ts: now, day: day(now), count: count + 1 } });
    return { to: to, name: a.name || to, site: d };
  });
  if (!claim.to) return { ok: true, mailed: false, why: claim.why };

  var orgSnap = await db.collection('omega_orgs').doc(org).get();
  var host = K.home(orgSnap.exists ? orgSnap.data() : {}, { wildcard: process.env.TENANT_WILDCARD_LIVE === 'true' });
  var d = claim.site, v = P.view(d), where = d.address || d.siteName || siteId;
  var by = (caller.claims && caller.claims.name) || me;
  var link = 'https://' + host + '/clearsky-sitefinder.html';
  var html = M.layout('A site is yours: ' + where,
    '<p>' + M.esc(by) + ' assigned you this site in the Site Finder.</p>'
    + '<p><b>' + M.esc(where) + '</b>' + (d.city ? ', ' + M.esc(d.city) : '') + '<br>'
    + 'Stage: ' + M.esc(v.stageLabel) + ' · ' + v.done + ' of ' + v.total + ' steps done'
    + (v.next ? '<br>Next: ' + M.esc(v.next.label) : '')
    + (v.size && v.size.kw ? '<br>Battery: ' + Math.round(v.size.kw) + ' kW' + (v.size.kwh ? ' / ' + Math.round(v.size.kwh) + ' kWh' : '') : '')
    + '</p><p>Open the Site Finder and choose <b>Starred sites</b>, then <b>Mine</b>.</p>'
    + M.button(link, 'Open the Site Finder'));
  var sent;
  try { sent = await M.send(claim.to, 'A site is yours: ' + where, html, null, { replyTo: me }); }
  catch (e) { sent = { error: e.message || 'mail failed' }; }
  if (!sent || sent.skipped || sent.error) {
    /* Not mailed: give the claim back so the same assignment can be tried again. */
    await ref.update({ 'assignNotice.at': null });
    return { ok: true, mailed: false, why: sent && sent.error ? 'mail-failed' : 'mail-off' };
  }
  return { ok: true, mailed: true, to: claim.to };
});
