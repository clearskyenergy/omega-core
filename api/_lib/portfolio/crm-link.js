/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   crm-link.js — a portfolio site, sent to the CRM (2026-12-10).

   Tommy: "we can send sites from the irr and screeing area i.e the
   portfolio tool to the CRM and that it all gets tracked in the crm on
   sites we approve to basically pre dev and develope".

   The CRM is the Site Finder's starred list: top-level `sites/{org__id}`,
   tracked by omega-site-pipeline.js. A portfolio site lives elsewhere
   (`omega_orgs/{org}/sites/{id}`, Admin SDK only). Sending one makes ONE
   CRM record for it, `sites/{org}__pf-{id}`, in the shape
   omega-site-saves.js writes, at Pre-development, with a first log row
   saying where it came from. It is made once: a second send, or an approval
   after a send, adds a log row and never a second record, and never moves a
   stage a person has set. A site un-starred in the CRM is starred again.

   The portfolio site keeps `crmLink { siteId, at, by }`: a pointer, never a
   fact, revision or updatedAt. Nothing here reads or writes money.

   Mounted on api/site-crm.js: POST `send-to-crm { ids[] | site }`, and
   called by the assessment's approval (assess-door.js) after it commits. */
'use strict';

var P = require('../../../omega-site-pipeline.js');   /* the ONE list of stages and the log's cap */
var BR = require('./site-bridge');

var ACTIONS = ['send-to-crm'], CAP = 200;
function owns(action) { return ACTIONS.indexOf(String(action || '')) >= 0; }
function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 200); }
function num(v) { var x = Number(v); return v == null || v === '' || !isFinite(x) ? null : x; }
function crmId(id) { return 'pf-' + id; }
function docId(org, id) { return org + '__' + crmId(id); }

/* the address in one line, from either shape the register keeps */
function lineOf(flat) {
  var a = flat.address;
  if (typeof a === 'string') return str(a, 300);
  if (a && typeof a === 'object') {
    var l = str(a.line1 || a.street || a.line || a.formatted, 200);
    var rest = [str(a.city, 80), [str(a.state, 20), str(a.zip, 12)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    if (l && rest && l.toLowerCase().indexOf(str(a.city, 80).toLowerCase() || '\u0000') < 0) return l + ', ' + rest;
    return l || rest;
  }
  return '';
}
/* where the site is: its own coordinates, else what a screen located */
function pointOf(flat, data) {
  var lat = num(flat.lat != null ? flat.lat : flat.latitude), lon = num(flat.lng != null ? flat.lng : flat.lon != null ? flat.lon : flat.longitude);
  var a = data && data.assessment, d = data && data.diligence;
  var loc = (a && a.screen && a.screen.located) || (d && d.screen && d.screen.located) || null;
  if ((lat == null || lon == null) && loc) { lat = num(loc.lat); lon = num(loc.lng); }
  return lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: lat, lon: lon } : null;
}
function rowOf(who, now, text) { return { ts: now, by: who.email, name: who.name, kind: 'portfolio', t: str(text, 300) }; }
function logPlus(log, row) { var out = (Array.isArray(log) ? log : []).concat([row]); return out.length > P.LOG_MAX ? out.slice(out.length - P.LOG_MAX) : out; }

/* PURE: the CRM record for a portfolio site that has none. */
function recordFor(org, id, data, who, now, why) {
  var flat = BR.flatten(BR.normalize(id, data || {})), pt = pointOf(flat, data), line = lineOf(flat), name = str(flat.name, 200);
  var size = data && data.assessment && data.assessment.decision && data.assessment.decision.status === 'approved' ? data.assessment.decision : null;
  var doc = {
    orgId: org, siteId: crmId(id), saved: true, savedVia: 'portfolio', portfolioSiteId: id,
    savedAt: now, updatedAt: now, createdAt: now, identifiedAt: now, status: 'target',
    address: line || name || id, siteName: name || line || id,
    repEmail: who.email, repName: who.name,
    crm: { stage: 'predev', stageAt: now, stageBy: who.email },
    activity: [rowOf(who, now, why || 'Sent from the portfolio')]
  };
  if (flat.city) doc.city = str(flat.city, 80);
  if (flat.state) doc.state = str(flat.state, 20);
  if (flat.zip) doc.zip = str(flat.zip, 12);
  if (pt) { doc.lat = pt.lat; doc.lon = pt.lon; }
  if (flat.utility) doc.utility = str(flat.utility, 120);
  if (flat.portfolioPartner) doc.portfolioPartner = str(flat.portfolioPartner, 120);
  if (size && size.label) doc.approvedFor = str(size.label, 120);
  return doc;
}

function make(deps) {
  var A = deps.A;
  function fail(s, m) { return A && A.httpError ? A.httpError(s, m) : Object.assign(new Error(m), { status: s }); }
  function whoOf(c) {
    var email = String(c.by || '').toLowerCase(), name = str(c.caller && (c.caller.name || c.caller.displayName), 80) || email.split('@')[0];
    return { email: email, name: name };
  }
  /* ids → { sent, already, missing }. `why` is the log row's words. `quiet`
     adds no row to a record that already exists (a plain re-send). */
  async function send(c, ids, why, opts) {
    var who = whoOf(c), now = deps.now(), out = { sent: [], already: [], missing: [], archived: [] };
    if (!who.email) throw fail(401, 'Sign in');
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], pref = c.root.collection('sites').doc(id), cref = c.db.collection('sites').doc(docId(c.org, id));
      /* one site at a time, each its own transaction: the CRM record, its log row and the pointer together */
      var r = await c.db.runTransaction(async function (tx) {
        var ps = await tx.get(pref), cs = await tx.get(cref);
        if (!ps.exists) return 'missing';
        var data = ps.data() || {};
        if (BR.lifecycleOf && BR.lifecycleOf(data) === 'archived') return 'archived';
        var link = { siteId: crmId(id), at: now, by: who.email };
        if (!cs.exists) {
          tx.set(cref, JSON.parse(JSON.stringify(recordFor(c.org, id, data, who, now, why))));
          tx.update(pref, { crmLink: link });
          return 'sent';
        }
        var cur = cs.data() || {}, patch = {}, back = cur.saved === false;
        if (back) { patch.saved = true; patch.savedAt = now; }
        if (back || !(opts && opts.quiet)) {
          patch.activity = logPlus(cur.activity, rowOf(who, now, back ? (why || 'Sent from the portfolio') + ' (starred again)' : why || 'Sent from the portfolio again'));
          patch.updatedAt = now;
          tx.update(cref, patch);
        }
        if (!data.crmLink) tx.update(pref, { crmLink: link });
        return back ? 'sent' : 'already';
      });
      out[r].push(id);
    }
    return out;
  }
  /* a log row on the CRM record of each site that has one; never makes one */
  async function note(c, ids, text) {
    var who = whoOf(c), now = deps.now(), n = 0;
    for (var i = 0; i < ids.length; i++) {
      var cref = c.db.collection('sites').doc(docId(c.org, ids[i]));
      n += await c.db.runTransaction(async function (tx) {
        var cs = await tx.get(cref);
        if (!cs.exists) return 0;
        tx.update(cref, { activity: logPlus((cs.data() || {}).activity, rowOf(who, now, text)), updatedAt: now });
        return 1;
      });
    }
    return n;
  }
  async function post(c) {
    if (c.mustEdit) c.mustEdit(c);
    var ids = c.site && !Array.isArray(c.b.ids) ? [c.site]
      : (Array.isArray(c.b.ids) ? c.b.ids.map(String).filter(function (x, i, a) { return /^[A-Za-z0-9_.-]{1,120}$/.test(x) && a.indexOf(x) === i; }) : []);
    if (!ids.length) throw fail(400, 'Choose the sites');
    if (ids.length > CAP) throw fail(400, 'At most ' + CAP + ' sites a call');
    var r = await send(c, ids, 'Sent from the portfolio', { quiet: true });
    var bits = [];
    if (r.sent.length) bits.push(r.sent.length + ' site' + (r.sent.length === 1 ? '' : 's') + ' sent to the CRM at Pre-development');
    if (r.already.length) bits.push(r.already.length + ' already in the CRM');
    if (r.archived.length) bits.push(r.archived.length + ' archived, not sent');
    if (r.missing.length) bits.push(r.missing.length + ' not found');
    return Object.assign({ ok: true, note: bits.join(' · ') + '.', crm: '/clearsky-sitefinder.html#crm' }, r);
  }
  return { owns: owns, post: post, send: send, note: note };
}

module.exports = { make: make, owns: owns, recordFor: recordFor, crmId: crmId, docId: docId, lineOf: lineOf, pointOf: pointOf, ACTIONS: ACTIONS };
