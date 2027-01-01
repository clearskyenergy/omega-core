/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * site-host-agreement.js — the ONE door of a Site Host Agreement.
 *
 * Omega Maximus sends, for the site that was drawn, the agreement a developer
 * signs with the owner of the ground. Everything it says and every rule is
 * api/_lib/site-host-agreement.js (pure); this file reads, writes and mails.
 *
 *   site_host_agreements/{sha-<16 hex>}          Admin SDK only
 *   site_host_agreements/{id}/sends/{sendId}     one row a send (idempotent)
 *   omega_orgs/{org}/agreement_counters/{…}      the daily send limits
 *
 * SIGNED IN (the project's own workspace; a verified email, or an owner or
 * administrator of an active client; never a viewer for a change):
 *   GET  ?projectId=     what the drawing and the workspace already know
 *                        (each with its source), the form, and the project's
 *                        latest agreement
 *   GET  ?id=            one agreement, as the workspace sees it
 *   GET  ?list=1         the workspace's agreements
 *   POST preview         the document as it would read; nothing is stored
 *   POST save            a draft. A sent agreement that is saved is a draft
 *                        again and the links that were mailed stop opening it
 *   POST send            seals the content, mails each signer their OWN link.
 *                        Refused while a blank is left unless allowBlanks is
 *                        the literal true. 5 a day an agreement, 50 a
 *                        workspace; a repeat of the same sendId sends nothing
 *   POST sign-developer  the developer's signatory signs from inside the
 *                        editor: a verified email, that person's own account
 *   POST void            the links stop opening it
 * Creating (the prefill, preview, save, send) needs Omega Maximus on the
 * plan: package-access.withModuleAnyPlan(caller, 'maximus').
 *
 * PUBLIC (no sign-in; the 48-hex key in the link is the credential, one per
 * signer per send, only its sha256 stored, compared in constant time):
 *   GET  ?id=&key=       the agreement for that signer; the first view is
 *                        recorded
 *   POST sign            name, title, typed signature, consent === true and
 *                        the fingerprint the page showed. A fingerprint that
 *                        is no longer current is refused
 *   POST decline         with a reason
 * When the last signer signs the agreement is executed and each party is
 * mailed a link that opens the executed copy.
 *
 * NEVER: a bank detail. No field of the form holds one (Exhibit C is lines
 * to complete by hand), and a body that names any other key is refused.
 * A white-labelled workspace with no verified sending address of its own is
 * never mailed from ClearSky's mailbox: it gets the links to share by hand.
 */
'use strict';
var A = require('./_lib/admin'), S = require('./_lib/site-host-agreement');
var DOCX = require('./_lib/sha-docx');
var DECK = require('./_lib/deck-brand'), MAIL = require('./_lib/mail'), WL = require('./_lib/whitelabel'), KIT = require('./_lib/kit'), E = require('./_lib/embed');
var PUBLIC_DOMAINS = require('./_lib/public-domains'), PA = require('./_lib/package-access');

var CLOSED = ['pending', 'suspended', 'cancelled'], STALE_MS = 10 * 60 * 1000;
var PER_AGREEMENT_DAY = 5, PER_ORG_DAY = 50, LIST_MAX = 300;
var GONE = 'This link is no longer active. Ask the sender for a new one.';
var TENANT_ACTIONS = ['preview', 'word', 'save', 'send', 'void', 'sign-developer'], PUBLIC_ACTIONS = ['sign', 'decline'];
var FIELDS = {
  preview: ['action', 'projectId', 'id', 'fields', 'clauses', 'signers', 'includePlan'],
  word: ['action', 'projectId', 'id', 'fields', 'clauses', 'signers', 'includePlan'],
  save: ['action', 'projectId', 'id', 'fields', 'clauses', 'signers', 'includePlan', 'updatedAt'],
  send: ['action', 'id', 'sendId', 'allowBlanks', 'deliver', 'message', 'updatedAt'],
  'void': ['action', 'id', 'reason'],
  'sign-developer': ['action', 'id', 'name', 'title', 'signature', 'consent', 'contentHash'],
  sign: ['action', 'id', 'key', 'name', 'title', 'signature', 'consent', 'contentHash'],
  decline: ['action', 'id', 'key', 'reason']
};

function fail(status, message) { throw A.httpError(status, message); }
function coll(db) { return db.collection('site_host_agreements'); }
function data(s) { return s && s.exists ? (s.data() || {}) : null; }
function str(v, n) { return S.str(v, n); }
function clientIp(req) { var h = req.headers || {}; return String(h['x-forwarded-for'] || h['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim().slice(0, 64); }
function verified(caller) { return !!(caller.claims && caller.claims.email_verified === true); }
function home(orgRec) { return KIT.home(orgRec || {}, { wildcard: process.env.TENANT_WILDCARD_LIVE === 'true' }); }
function agreementUrl(orgRec, id, key) { return 'https://' + home(orgRec) + '/agreement?id=' + encodeURIComponent(id) + '&key=' + key; }
function gate(caller, org) { return PA.withModuleAnyPlan(caller, 'maximus', { orgId: org, produce: false }); }
function audit(tx, db, action, r, by, now, extra) {
  tx.create(db.collection('omega_audit').doc(), Object.assign({ action: action, orgId: r.orgId, agreementId: r.id, projectId: r.projectId || null, by: by, at: new Date(now).toISOString() }, extra || {}));
}

/* ── whose it is, and who may ──────────────────────────────────────── */
async function ownProject(db, caller, projectId) {
  projectId = str(projectId, 128);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(projectId)) fail(400, 'projectId required');
  var project = data(await db.collection('projects').doc(projectId).get());
  if (!project) fail(404, 'Project not found. Save the drawing to your workspace first.');
  var org = A.safeOrg(project.orgId);
  if (!org) fail(409, 'This project has no workspace on its record, so no agreement can go out in anyone\u2019s name.');
  if (!caller.staff && caller.orgId !== org) fail(403, 'Only the project\u2019s own workspace prepares its site host agreement.');
  return { id: projectId, project: project, org: org };
}
async function ownAgreement(db, caller, id) {
  if (!S.validId(id)) fail(400, 'Invalid agreement id');
  var r = data(await coll(db).doc(id).get());
  if (!r) fail(404, 'Agreement not found');
  if (!caller.staff && caller.orgId !== r.orgId) fail(403, 'Only the workspace that made this agreement may open it.');
  return r;
}
async function standing(db, caller, org, write) {
  if (caller.staff) return { member: null, viewer: false };
  /* a public mailbox domain is never a workspace (a personal workspace is
     keyed by its slug through the orgId claim, so it is unaffected) */
  if (PUBLIC_DOMAINS.indexOf(org) >= 0) fail(403, 'A site host agreement belongs to a company workspace; sign in with your work email, or ask for a personal workspace to be set up.');
  if (!verified(caller) && !(await A.clientAdmin(caller, org))) {
    fail(403, 'Verify your email address to open site host agreements: they carry the other party\u2019s details and the terms of the deal. An owner or administrator of an active workspace may open them without it.');
  }
  var m = data(await db.collection('omega_orgs').doc(org).collection('members').doc(caller.uid).get());
  if (m && m.status && m.status !== 'active') fail(403, 'Your membership of this workspace is not active.');
  var viewer = !!m && m.role === 'viewer';
  if (write && viewer) fail(403, 'A viewer cannot change, send or sign agreements; ask an owner, administrator or member of the workspace.');
  return { member: m, viewer: viewer };
}
function byOf(caller, st) { return { uid: caller.uid, email: caller.email, name: (st && st.member && st.member.name) || (caller.claims && caller.claims.name) || '' }; }

/* the seller's letterhead and the brand a mail wears: one rule, deck-brand */
async function sellerOf(db, org, orgRec) {
  var profile = null;
  try { profile = data(await db.collection('omega_orgs').doc(org).collection('billing').doc('profile').get()); } catch (e) { profile = null; }
  var b = DECK.brandOf(orgRec || {}, org, null, { profile: profile }), wl = orgRec && orgRec.whiteLabel, on = WL.isOn(wl);
  return {
    brand: b, name: b.name, whiteLabel: on,
    accent: (b.colors && (b.colors.primary || b.colors.accent)) || DECK.hex(wl && wl.accent) || '',
    attribution: on ? b.attribution : 'Prepared with ' + b.platformName,
    supportEmail: on ? (S.email(wl.supportEmail) || '') : '',
    mailFrom: on ? (S.email(wl.embed && wl.embed.mailFrom) || '') : ''
  };
}
function mailBrand(seller) { return { name: seller.name, accent: seller.accent, supportEmail: seller.supportEmail || (seller.brand.company && seller.brand.company.email) || '', attribution: seller.attribution }; }
async function rowsOf(db, org) {
  var snap = await coll(db).where('orgId', '==', org).limit(LIST_MAX).get(), out = [];
  snap.forEach(function (d) { out.push(d.data() || {}); });
  out.sort(function (a, b) { return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0); });
  return out;
}

/* ── GET, signed in ────────────────────────────────────────────────── */
async function forProject(db, caller, q) {
  var P = await ownProject(db, caller, q.projectId), st = await standing(db, caller, P.org, false);
  await gate(caller, P.org);
  var orgRec = data(await db.collection('omega_orgs').doc(P.org).get());
  var seller = await sellerOf(db, P.org, orgRec), rows = await rowsOf(db, P.org);
  var mine = rows.filter(function (r) { return r.projectId === P.id && r.status !== 'voided'; })[0] || null;
  var project = Object.assign({}, P.project, { id: P.id });
  /* "your last agreement" is another one, never this project's own */
  var last = rows.filter(function (r) { return !mine || r.id !== mine.id; })[0] || null;
  var pre = S.prefill(project, orgRec, seller.brand, last);
  return {
    ok: true, schema: S.schema(), terms: S.terms(),
    project: { id: P.id, name: str(P.project.name, 160) },
    prefill: { fields: pre.fields, sources: pre.sources, signers: pre.signers, signerSources: pre.signerSources, hasDrawing: pre.hasDrawing, hasPlan: !!S.planOf(project) },
    agreement: mine ? S.senderView(mine) : null,
    seller: { name: seller.name, whiteLabel: seller.whiteLabel, canEmail: canEmail(seller).ok, emailNote: canEmail(seller).why },
    you: { email: String(caller.email || '').toLowerCase(), verified: verified(caller), canWrite: !st.viewer }
  };
}
async function tenantGet(db, caller, q) {
  if (q.projectId) return forProject(db, caller, q);
  if (q.id) {
    var r = await ownAgreement(db, caller, str(q.id, 40));
    await standing(db, caller, r.orgId, false);
    return { ok: true, agreement: S.senderView(r) };
  }
  if (q.list) {
    var org = caller.staff && q.org ? A.safeOrg(q.org) : caller.orgId;
    if (!org) fail(400, 'No workspace');
    await standing(db, caller, org, false);
    return { ok: true, agreements: (await rowsOf(db, org)).map(S.listView) };
  }
  fail(400, 'projectId, id or list required');
}

/* ── preview and save ──────────────────────────────────────────────── */
async function compose(db, caller, input, now, write) {
  var existing = input.id ? await ownAgreement(db, caller, str(input.id, 40)) : null;
  var P = await ownProject(db, caller, existing ? existing.projectId : input.projectId);
  if (existing && existing.orgId !== P.org) fail(409, 'This agreement and its project are in different workspaces.');
  var st = await standing(db, caller, P.org, write);
  await gate(caller, P.org);
  E.rateLimit('sha-compose:' + caller.uid, write ? 60 : 240);
  var composed = S.compose({ fields: input.fields, clauses: input.clauses, signers: input.signers, includePlan: input.includePlan });
  var plan = composed.includePlan ? S.planOf(Object.assign({}, P.project, { id: P.id })) : null;
  if (!write) return { ok: true, preview: S.previewView(composed, plan, existing && existing.id) };
  var by = byOf(caller, st), ref = coll(db).doc(existing ? existing.id : S.newId());
  var next = await db.runTransaction(async function (tx) {
    var cur = existing ? data(await tx.get(ref)) : null;
    if (existing && !cur) fail(404, 'Agreement not found');
    if (cur && input.updatedAt != null && Number(input.updatedAt) !== cur.updatedAt) fail(409, 'This agreement was changed somewhere else. Reload it before saving, so nothing is overwritten.');
    var base = cur || S.fresh(ref.id, P.org, { id: P.id, name: P.project.name }, by, now);
    var out = S.save(base, composed, plan, by, now);
    tx.set(ref, out);
    if (cur && cur.status !== 'draft') audit(tx, db, 'site-host-agreement-reopened', out, caller.email, now, { was: cur.status });
    return out;
  });
  return { ok: true, agreement: S.senderView(next), returnedToDraft: !!(existing && existing.status !== 'draft') };
}

/* the same agreement as a Word file, to edit and to have reviewed. Stores
   nothing. A sent or signed agreement is written from what was SEALED, never
   from the form as it stands, so the file is the document the links open. */
async function word(db, caller, input, now) {
  var view, rec = input.id ? await ownAgreement(db, caller, str(input.id, 40)) : null;
  if (rec && rec.status !== 'draft') {
    await standing(db, caller, rec.orgId, false);
    await gate(caller, rec.orgId);
    E.rateLimit('sha-compose:' + caller.uid, 240);
    view = S.senderView(rec);
  } else view = (await compose(db, caller, input, now, false)).preview;
  return { ok: true, name: DOCX.nameOf(view), docx: (await DOCX.build(view)).toString('base64') };
}

/* ── mail ──────────────────────────────────────────────────────────── */
function canEmail(seller) {
  if (seller.whiteLabel && !seller.mailFrom) return { ok: false, why: 'This workspace is white-labelled and has no verified sending address of its own, so the links are given to you to share by hand.' };
  if (!MAIL.configured()) return { ok: false, why: 'Mail is not configured on this deployment, so the links are given to you to share by hand.' };
  return { ok: true, why: '' };
}
function propertyLine(r) { var f = S.flatOf(r.fields); return [f['property.address'], f['property.cityStateZip']].filter(Boolean).join(', '); }
function lines(text) { return MAIL.esc(text).replace(/\n/g, '<br>'); }
async function mailOne(to, subject, title, bodyHtml, text, seller, replyTo) {
  try {
    var got = await MAIL.send(to, subject, MAIL.wlLayout(mailBrand(seller), title, bodyHtml), text, { replyTo: replyTo || undefined, from: seller.mailFrom || undefined });
    if (!got || got.skipped || got.ok === false) return { ok: false, error: str(got && got.error, 200) || 'not sent' };
    return { ok: true, id: got.id || null };
  } catch (e) { return { ok: false, error: str(e && e.message, 200) }; }
}
function inviteMail(r, role, url, seller, message, replyTo) {
  var s = r.signers[role], f = S.flatOf(r.fields), other = role === 'developer' ? f['host.name'] : f['dev.name'], where = propertyLine(r);
  var title = 'Site Host Agreement for your signature';
  var html = '<p>' + MAIL.esc(s.name ? s.name + ',' : 'Hello,') + '</p>' +
    '<p>' + MAIL.esc(seller.name) + ' has sent you a Site Host Agreement to review and sign' + (where ? ' for ' + MAIL.esc(where) : '') + (other ? ', between ' + MAIL.esc(f['dev.name'] || seller.name) + ' and ' + MAIL.esc(f['host.name'] || 'the Site Host') : '') + '.</p>' +
    (message ? '<p style="border-left:3px solid #cbd5e1;padding-left:12px;color:#334155">' + lines(message) + '</p>' : '') +
    MAIL.button(url, 'Review and sign', seller.accent) +
    '<p style="color:#64748b;font-size:13px">This link is yours alone: it opens the agreement as the ' + MAIL.esc(S.ROLE_LABEL[role]) + '\u2019s signatory. Do not forward it. You can read the whole agreement, print it, and sign or decline on that page. Document fingerprint: ' + MAIL.esc(String(r.contentHash).slice(0, 16)) + '\u2026</p>';
  var text = (s.name ? s.name + ',\n\n' : '') + seller.name + ' has sent you a Site Host Agreement to review and sign' + (where ? ' for ' + where : '') + '.\n\n' + (message ? message + '\n\n' : '') + 'Review and sign: ' + url + '\n\nThis link is yours alone; do not forward it.';
  return mailOne(s.email, seller.name + ': Site Host Agreement for your signature' + (where ? ' \u2014 ' + where : ''), title, html, text, seller, replyTo);
}
/* executed: a link that only opens the signed copy, to each party; the
   sender is told. A failure here is a warning: the agreement IS signed. */
async function finish(db, r, orgRec) {
  var warnings = [], seller, keys = { developer: S.token(), host: S.token() }, ref = coll(db).doc(r.id), where = propertyLine(r);
  try {
    seller = await sellerOf(db, r.orgId, orgRec);
    await db.runTransaction(async function (tx) {
      var cur = data(await tx.get(ref));
      if (cur && cur.status === 'executed' && cur.contentHash === r.contentHash) tx.set(ref, S.withCopyKeys(cur, keys));
    });
    if (!canEmail(seller).ok) return { warnings: ['The executed copy was not emailed (' + canEmail(seller).why + ') Each party\u2019s own link opens it.'] };
    var jobs = S.ROLES.map(function (role) {
      var s = r.signers[role], url = agreementUrl(orgRec, r.id, keys[role]);
      var html = '<p>' + MAIL.esc(s.name ? s.name + ',' : 'Hello,') + '</p><p>Both parties have signed the Site Host Agreement' + (where ? ' for ' + MAIL.esc(where) : '') + '. Your copy, with the signature certificate, is at the link below. Print or save it for your records.</p>' +
        MAIL.button(url, 'Open the signed agreement', seller.accent) +
        '<p style="color:#64748b;font-size:13px">Document fingerprint (SHA-256): ' + MAIL.esc(r.contentHash) + '</p>';
      return mailOne(s.email, seller.name + ': Site Host Agreement signed by both parties' + (where ? ' \u2014 ' + where : ''), 'Signed by both parties', html,
        'Both parties have signed the Site Host Agreement' + (where ? ' for ' + where : '') + '.\n\nOpen the signed agreement: ' + url + '\n\nDocument fingerprint (SHA-256): ' + r.contentHash, seller, r.sentBy && r.sentBy.email);
    });
    var sender = S.email(r.sentBy && r.sentBy.email);
    if (sender && sender !== r.signers.developer.email) {
      jobs.push(mailOne(sender, 'Signed by both parties: Site Host Agreement' + (where ? ' \u2014 ' + where : ''), 'Signed by both parties',
        '<p>Both parties have signed the Site Host Agreement' + (where ? ' for ' + MAIL.esc(where) : '') + '. Open the project in Omega Maximus, Outputs, Site host agreement, for the executed copy and its certificate.</p>',
        'Both parties have signed the Site Host Agreement' + (where ? ' for ' + where : '') + '. Open the project in Omega Maximus for the executed copy.', seller));
    }
    (await Promise.all(jobs)).forEach(function (m) { if (!m.ok) warnings.push('One notice could not be emailed (' + m.error + ').'); });
  } catch (e) { console.error('[site-host-agreement] finish', e && e.message); warnings.push('The executed copy could not be emailed. Each party\u2019s own link opens it.'); }
  return { warnings: warnings };
}
/* a signature or a decline that leaves the agreement open: the sender hears */
async function tellSender(db, r, orgRec, what) {
  try {
    var sender = S.email(r.sentBy && r.sentBy.email), seller = await sellerOf(db, r.orgId, orgRec), where = propertyLine(r);
    if (!sender || !canEmail(seller).ok) return;
    await mailOne(sender, what + ': Site Host Agreement' + (where ? ' \u2014 ' + where : ''), what,
      '<p>' + MAIL.esc(what) + (where ? ' for ' + MAIL.esc(where) : '') + '. Open the project in Omega Maximus, Outputs, Site host agreement, to see where it stands.</p>',
      what + (where ? ' for ' + where : '') + '. Open the project in Omega Maximus to see where it stands.', seller);
  } catch (e) { console.error('[site-host-agreement] tell sender', e && e.message); }
}

/* ── send ──────────────────────────────────────────────────────────── */
async function send(db, caller, input, now) {
  var r = await ownAgreement(db, caller, str(input.id, 40)), org = r.orgId;
  var orgRec = data(await db.collection('omega_orgs').doc(org).get());
  var st = await standing(db, caller, org, true);
  await gate(caller, org);
  if (orgRec && orgRec.status && CLOSED.indexOf(orgRec.status) >= 0) fail(403, 'This workspace is ' + orgRec.status + ', so it cannot send agreements.');
  if (!caller.staff && !orgRec) fail(403, 'Sending an agreement needs an OMEGA workspace on record for ' + org + '; ask ClearSky to set it up.');
  if (r.status !== 'draft' && r.status !== 'out') fail(409, r.status === 'executed' ? 'This agreement is already signed by both parties.' : 'This agreement is ' + r.status + '; save it again to reopen it, then send it.');
  if (input.updatedAt != null && Number(input.updatedAt) !== r.updatedAt) fail(409, 'This agreement was changed somewhere else. Reload it, read it again, then send it.');
  var blanks = S.blanksOf(r);
  if (blanks.length && input.allowBlanks !== true) {
    fail(409, 'This agreement still has ' + blanks.length + ' blank' + (blanks.length === 1 ? '' : 's') + ': ' + blanks.slice(0, 6).map(function (b) { return b.label; }).join('; ') + (blanks.length > 6 ? '; and ' + (blanks.length - 6) + ' more' : '') + '. Fill them in, or tick Send with blanks.');
  }
  var seller = await sellerOf(db, org, orgRec), mailOk = canEmail(seller);
  var deliver = input.deliver == null ? (mailOk.ok ? 'email' : 'link') : input.deliver;
  if (deliver !== 'email' && deliver !== 'link') fail(400, 'deliver must be email or link');
  if (deliver === 'email' && !mailOk.ok) fail(409, mailOk.why + ' Send it as links instead.');
  var sendId = str(input.sendId, 64);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sendId)) fail(400, 'sendId required (8\u201364 letters, digits, - or _)');
  var message = S.para(input.message, 2000), by = byOf(caller, st);
  var keys = { developer: S.token(), host: S.token() }, next = S.send(r, keys, by, now, sendId);
  var day = new Date(now).toISOString().slice(0, 10), ref = coll(db).doc(r.id), sref = ref.collection('sends').doc(sendId);
  var counters = db.collection('omega_orgs').doc(org).collection('agreement_counters'), ac = counters.doc('a-' + r.id + '-' + day), oc = counters.doc('send-' + day);
  var repeat = await db.runTransaction(async function (tx) {
    var got = data(await tx.get(sref));
    if (got && got.state === 'sent') return got;
    if (got && got.state === 'sending' && now - (Number(got.startedAt) || 0) < STALE_MS) fail(409, 'This agreement is already being sent; give it a minute, then reopen it to see whether it went.');
    var cur = data(await tx.get(ref)), a = data(await tx.get(ac)) || {}, b = data(await tx.get(oc)) || {};
    if (!cur || cur.updatedAt !== r.updatedAt) fail(409, 'This agreement changed while it was being sent; reload it and send again.');
    var an = Number(a.count) || 0, on = Number(b.count) || 0;
    if (!caller.staff && an >= PER_AGREEMENT_DAY) fail(429, 'This agreement has been sent ' + an + ' times today; try again tomorrow.');
    if (!caller.staff && on >= PER_ORG_DAY) fail(429, 'This workspace has sent ' + on + ' agreements today; try again tomorrow.');
    tx.set(sref, { state: 'sending', startedAt: now, by: caller.email, deliver: deliver });
    tx.set(ac, { count: an + 1, day: day, updatedAt: now });
    tx.set(oc, { count: on + 1, day: day, updatedAt: now });
    tx.set(ref, next);
    return null;
  });
  if (repeat) {
    return { ok: true, repeat: true, links: null, note: 'Already sent with this send id; nothing was sent again. A link is shown only once: send again for new ones.', agreement: S.senderView(data(await ref.get()) || r) };
  }
  var urls = S.ROLES.map(function (role) { return { role: role, roleLabel: S.ROLE_LABEL[role], email: next.signers[role].email, url: agreementUrl(orgRec, r.id, keys[role]) }; });
  if (deliver === 'email') {
    var failed = null, i, m;
    for (i = 0; i < urls.length && !failed; i++) {
      m = await inviteMail(next, urls[i].role, urls[i].url, seller, message, S.email(caller.email));
      if (!m.ok) failed = { to: urls[i].email, error: m.error };
    }
    if (failed) {
      /* not everybody received a link: put the agreement back as it was */
      try {
        await db.runTransaction(async function (tx) {
          var cur = data(await tx.get(ref));
          if (cur && cur.lastSendId === sendId) tx.set(ref, r);
          tx.set(sref, { state: 'failed', startedAt: now, by: caller.email, deliver: deliver, error: failed.error, failedAt: Date.now() });
        });
      } catch (e2) { console.error('[site-host-agreement] restore after mail failure', e2 && e2.message); }
      fail(502, 'The email to ' + failed.to + ' could not be sent (' + failed.error + '). Nothing is out for signature, and a link that was already delivered no longer opens. Try again in a minute, or send it as links.');
    }
  }
  /* sent: from here a failure is a warning, never an error (an error would invite a second send) */
  var warning = null;
  try {
    await db.runTransaction(async function (tx) {
      tx.set(sref, { state: 'sent', startedAt: now, sentAt: Date.now(), by: caller.email, deliver: deliver });
      audit(tx, db, 'site-host-agreement-send', next, caller.email, now, { deliver: deliver, to: urls.map(function (u) { return u.email; }), fingerprint: next.contentHash, blanks: blanks.length });
    });
  } catch (e) { console.error('[site-host-agreement] record send', e && e.message); warning = 'Sent. The send could not be recorded in the audit log.'; }
  return { ok: true, deliver: deliver, links: deliver === 'link' ? urls : null, warning: warning, agreement: S.senderView(next) };
}

/* ── void, sign as the developer ───────────────────────────────────── */
async function cancel(db, caller, input, now) {
  var r = await ownAgreement(db, caller, str(input.id, 40)), st = await standing(db, caller, r.orgId, true), ref = coll(db).doc(r.id);
  var next = await db.runTransaction(async function (tx) {
    var cur = data(await tx.get(ref));
    if (!cur) fail(404, 'Agreement not found');
    var out = S.cancel(cur, input.reason, byOf(caller, st), now);
    tx.set(ref, out);
    audit(tx, db, 'site-host-agreement-void', out, caller.email, now, { was: cur.status });
    return out;
  });
  return { ok: true, agreement: S.senderView(next) };
}
function sigInput(b) { return { name: b.name, title: b.title, signature: b.signature, consent: b.consent, contentHash: b.contentHash }; }
async function signDeveloper(db, caller, req, input, now) {
  var r = await ownAgreement(db, caller, str(input.id, 40));
  await standing(db, caller, r.orgId, true);
  /* a signature is one person's: their own verified account, never staff
     acting for a tenant and never an address nobody proved */
  if (!verified(caller)) fail(403, 'Verify your email address before signing: a signature is recorded against your account.');
  var want = r.signers && r.signers.developer && r.signers.developer.email, me = String(caller.email || '').toLowerCase();
  if (!want || want !== me) fail(403, 'Only ' + (want || 'the developer\u2019s signatory') + ', the developer\u2019s signatory named on this agreement, signs it here. Change the signatory and send it again, or have them sign from their own link.');
  E.rateLimit('sha-sign:' + caller.uid, 10);
  var ref = coll(db).doc(r.id);
  var next = await db.runTransaction(async function (tx) {
    var cur = data(await tx.get(ref));
    if (!cur) fail(404, 'Agreement not found');
    var out = S.sign(cur, 'developer', sigInput(input), { at: now, ipHash: S.ipHash(clientIp(req), cur.orgId), userAgent: (req.headers || {})['user-agent'], via: 'workspace', uid: caller.uid, email: me });
    tx.set(ref, out);
    audit(tx, db, 'site-host-agreement-sign', out, me, now, { role: 'developer', via: 'workspace', fingerprint: out.contentHash });
    return out;
  });
  var done = next.status === 'executed' ? await finish(db, next, data(await db.collection('omega_orgs').doc(next.orgId).get())) : { warnings: [] };
  return { ok: true, warning: done.warnings.join(' ') || null, agreement: S.senderView(data(await ref.get()) || next) };
}

/* ── public: the key is the credential ─────────────────────────────── */
function opened(r, id, key) {
  var found = r ? S.roleOfKey(r, key) : null;
  if (!r || r.id !== id || !found || r.status === 'voided' || r.status === 'draft') fail(404, GONE);
  return found;
}
function publicIds(q) {
  var id = str(q.id, 40), key = str(q.key, 64);
  if (!S.validId(id) || !S.validKey(key)) fail(404, GONE);
  return { id: id, key: key };
}
async function brandFor(db, r) {
  try { var orgRec = data(await db.collection('omega_orgs').doc(r.orgId).get()), s = await sellerOf(db, r.orgId, orgRec); return { orgRec: orgRec, brand: { name: s.name, accent: s.accent, attribution: s.attribution } }; }
  catch (e) { return { orgRec: null, brand: null }; }
}
async function publicView(db, req, q, now) {
  var ip = clientIp(req), p = publicIds(q), ref = coll(db).doc(p.id);
  E.rateLimit('sha-view:' + ip, 60);
  var got = await db.runTransaction(async function (tx) {
    var r = data(await tx.get(ref)), found = opened(r, p.id, p.key);
    var seen = found.mode === 'sign' && r.status === 'out' ? S.viewed(r, found.role, now) : null;
    if (seen) tx.set(ref, seen);
    return { r: seen || r, found: found };
  });
  var b = await brandFor(db, got.r);
  return { ok: true, agreement: S.signerView(got.r, got.found.role, got.found.mode, b.brand) };
}
async function publicSign(db, req, b, now) {
  var ip = clientIp(req), p = publicIds(b), ref = coll(db).doc(p.id);
  E.rateLimit('sha-sign:' + ip, 10);
  var got = await db.runTransaction(async function (tx) {
    var r = data(await tx.get(ref)), found = opened(r, p.id, p.key);
    if (found.mode !== 'sign') fail(403, 'This link opens the signed copy only.');
    var out = S.sign(r, found.role, sigInput(b), { at: now, ipHash: S.ipHash(ip, r.orgId), userAgent: (req.headers || {})['user-agent'], via: 'link' });
    tx.set(ref, out);
    audit(tx, db, 'site-host-agreement-sign', out, out.signatures[found.role].email || found.role, now, { role: found.role, via: 'link', fingerprint: out.contentHash });
    return { r: out, found: found };
  });
  var brand = await brandFor(db, got.r), warning = null;
  if (got.r.status === 'executed') warning = (await finish(db, got.r, brand.orgRec)).warnings.join(' ') || null;
  else await tellSender(db, got.r, brand.orgRec, 'Signed by the ' + S.ROLE_LABEL[got.found.role]);
  return { ok: true, warning: warning, agreement: S.signerView(got.r, got.found.role, got.found.mode, brand.brand) };
}
async function publicDecline(db, req, b, now) {
  var ip = clientIp(req), p = publicIds(b), ref = coll(db).doc(p.id);
  E.rateLimit('sha-sign:' + ip, 10);
  var got = await db.runTransaction(async function (tx) {
    var r = data(await tx.get(ref)), found = opened(r, p.id, p.key);
    if (found.mode !== 'sign') fail(403, 'This link opens the signed copy only.');
    var out = S.decline(r, found.role, b.reason, { at: now, ipHash: S.ipHash(ip, r.orgId) });
    tx.set(ref, out);
    audit(tx, db, 'site-host-agreement-decline', out, found.role, now, { role: found.role });
    return { r: out, found: found };
  });
  var brand = await brandFor(db, got.r);
  await tellSender(db, got.r, brand.orgRec, 'Declined by the ' + S.ROLE_LABEL[got.found.role]);
  return { ok: true, agreement: S.signerView(got.r, got.found.role, got.found.mode, brand.brand) };
}

module.exports = A.handler(async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'GET' && req.method !== 'POST') fail(405, 'GET or POST required');
  var now = Date.now(), input = req.method === 'GET' ? (req.query || {}) : req.body;
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, 'a JSON object is required');
  var db = A.db();
  /* the public branch runs BEFORE sign-in: the key is the credential */
  if (req.method === 'GET' && input.key) return publicView(db, req, input, now);
  if (req.method === 'POST') {
    var action = input.action;
    if (TENANT_ACTIONS.indexOf(action) < 0 && PUBLIC_ACTIONS.indexOf(action) < 0) fail(400, 'action must be one of ' + TENANT_ACTIONS.concat(PUBLIC_ACTIONS).join(', '));
    if (Object.keys(input).some(function (k) { return FIELDS[action].indexOf(k) < 0; })) fail(400, 'Unsupported field');
    if (action === 'sign') return publicSign(db, req, input, now);
    if (action === 'decline') return publicDecline(db, req, input, now);
  }
  var caller = await A.authenticate(req);
  if (req.method === 'GET') return tenantGet(db, caller, input);
  switch (input.action) {
    case 'preview': return compose(db, caller, input, now, false);
    case 'word': return word(db, caller, input, now);
    case 'save': return compose(db, caller, input, now, true);
    case 'send': return send(db, caller, input, now);
    case 'void': return cancel(db, caller, input, now);
    case 'sign-developer': return signDeveloper(db, caller, req, input, now);
  }
});
module.exports._limits = { PER_AGREEMENT_DAY: PER_AGREEMENT_DAY, PER_ORG_DAY: PER_ORG_DAY };
