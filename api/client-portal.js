/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * client-portal.js — the ONE door of a client's onboarding portal.
 *
 * Every rule is api/_lib/client-portal.js (pure). This file reads, writes,
 * mails, stores files and asks Stripe.
 *
 *   client_portals/{cp-<16 hex>}      Admin SDK only
 *   Storage client-portals/{id}/…     no rule opens it; read back through here
 *
 * CLEARSKY STAFF (a verified ClearSky address, caller.staff; from Mission
 * Control's Clients screen). It is ClearSky's own book of clients and money
 * goes to ClearSky's own Stripe, so no tenant has a door here:
 *   GET  (nothing)     the list, what clients did lately, what a new one starts from
 *   GET  ?id=          one portal
 *   GET  ?id=&file=    one of the client's files, as an attachment
 *   POST save          a draft; an unsigned portal that is saved is a draft again
 *   POST send          signs for ClearSky, seals the agreement, mails the client their link
 *   POST link          another link to the same portal (mailed, or to copy)
 *   POST progress      stages, team and an update; optionally mailed
 *   POST reply · ask · mark-paid · check-payment · close
 *
 * THE CLIENT (no sign-in: the 48-character key in their link is the
 * credential; only its sha256 is stored):
 *   GET  ?id=&key=
 *   POST start · sign · pay · paid · details · upload · remove-file ·
 *        files-done · message
 *
 * PAYMENT is a Stripe Checkout page for exactly the invoice that was signed.
 * A card number never touches this server. Paid is what Stripe says when it is
 * read back (api/_lib/client-portal.js judgeSession): on the client's return,
 * when staff open the portal, and on the webhook. The link key is never put
 * in the address Stripe is given.
 */
'use strict';
var crypto = require('crypto');
var A = require('./_lib/admin'), P = require('./_lib/client-portal'), S = require('./_lib/site-host-agreement'), C = require('./_lib/crm'), I = require('./_lib/po-intake');
var DECK = require('./_lib/deck-brand'), MAIL = require('./_lib/mail'), KIT = require('./_lib/kit'), E = require('./_lib/embed'), SC = require('./_lib/stripe-customer');

var ORG = 'clearsky-usa.com', LIST_MAX = 300, LINKS_A_DAY = 10, UPLOAD_MB = 3, RECENT = 14 * 864e5;
var GONE = 'This link is no longer active. Please ask us for a new one.';
var STAFF_FIELDS = {
  save: ['id', 'client', 'title', 'welcome', 'agreement', 'lines', 'questions', 'requests', 'stages', 'team', 'updatedAt'],
  send: ['id', 'sendId', 'sign', 'deliver', 'message', 'updatedAt'], link: ['id', 'deliver', 'message'],
  progress: ['id', 'stages', 'team', 'update', 'notify'], reply: ['id', 'text'], ask: ['id', 'request', 'notify'],
  'mark-paid': ['id', 'note'], 'check-payment': ['id'], close: ['id']
};
var CLIENT_FIELDS = {
  start: [], sign: ['name', 'title', 'signature', 'consent', 'contentHash'], pay: [], paid: [], details: ['answers'],
  upload: ['request', 'file'], 'remove-file': ['file'], 'files-done': [], message: ['text']
};

function fail(status, message) { throw A.httpError(status, message); }
function coll(db) { return db.collection('client_portals'); }
function data(s) { return s && s.exists ? (s.data() || {}) : null; }
function str(v, n) { return S.str(v, n); }
function ip(req) { var h = req.headers || {}; return String(h['x-forwarded-for'] || h['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim().slice(0, 64); }
function audit(tx, db, action, r, by, now, extra) { tx.create(db.collection('omega_audit').doc(), Object.assign({ action: 'client-portal-' + action, orgId: r.orgId, portalId: r.id, by: by, at: new Date(now).toISOString() }, extra || {})); }
function stripeClient() { var d = module.exports.deps; return d && d.stripe ? d.stripe : SC.client(); }
function live() { return SC.mode() === 'live'; }

async function brandOf(db) {
  var org = data(await db.collection('omega_orgs').doc(ORG).get()), b = DECK.brandOf(org || { name: 'ClearSky Energy Solutions' }, ORG, null), c = b.colors || {};
  return { host: KIT.home(org || {}, { wildcard: process.env.TENANT_WILDCARD_LIVE === 'true' }), name: b.name, logoUrl: b.logoUrl, attribution: '', accent: c.primary || c.accent || '' };
}
function linkOf(brand, id, key) { return 'https://' + brand.host + '/client?id=' + encodeURIComponent(id) + '&key=' + key; }
/* one change, read and written in one transaction */
function change(db, id, fn, action, by, now) {
  var ref = coll(db).doc(id);
  return db.runTransaction(async function (tx) {
    var cur = data(await tx.get(ref));
    if (!cur) fail(404, 'Portal not found');
    var next = fn(cur);
    tx.set(ref, next);
    if (action) audit(tx, db, action, next, by, now);
    return next;
  });
}

/* ── mail ──────────────────────────────────────────────────────────── */
async function mail(to, subject, title, html, text, brand, replyTo) {
  try {
    var got = await MAIL.send(to, subject, MAIL.wlLayout({ name: brand.name, accent: brand.accent }, title, html), text, { replyTo: replyTo || undefined });
    return !got || got.skipped || got.ok === false ? { ok: false, error: str(got && got.error, 200) || 'mail is not configured here' } : { ok: true };
  } catch (e) { return { ok: false, error: str(e && e.message, 200) }; }
}
function note(text) { return text ? '<p style="border-left:3px solid #cbd5e1;padding-left:12px;color:#334155">' + MAIL.esc(text).replace(/\n/g, '<br>') + '</p>' : ''; }
function wordsTo(r, url, o) { return 'Hi ' + P.first(r.client.name) + ',\n\n' + o.line + '\n\n' + (o.message ? o.message + '\n\n' : '') + o.button + ': ' + url + '\n\nThis link is private to you; please do not forward it.'; }
/* the same email for a person to send from their own mailbox: what Mission
   Control opens when the server has none, or when they asked for the link */
function letter(r, url, o) { return { to: r.client.email, subject: o.subject, text: wordsTo(r, url, o) }; }
function toClient(r, url, brand, o) {
  var hi = P.first(r.client.name);
  return mail(r.client.email, o.subject, o.title, '<p>Hi ' + MAIL.esc(hi) + ',</p><p>' + MAIL.esc(o.line) + '</p>' + note(o.message) + MAIL.button(url, o.button, brand.accent)
    + '<p style="color:#64748b;font-size:13px">This link is private to you: anyone who has it can open your portal, so please do not forward it. You can come back to it any time.</p>',
    wordsTo(r, url, o), brand, r.sentBy && r.sentBy.email);
}
/* our side hears what the client did; a mail that fails never undoes it */
async function tellUs(db, r, what, detail) {
  try {
    var to = S.email(r.sentBy && r.sentBy.email); if (!to) return;
    var brand = await brandOf(db), who = r.client.name + (r.client.company ? ' (' + r.client.company + ')' : '');
    await mail(to, who + ' ' + what, who + ' ' + what, '<p>' + MAIL.esc(r.title) + '</p>' + note(detail) + MAIL.button('https://' + brand.host + '/mission?view=clients&portal=' + r.id, 'Open in Mission Control', brand.accent),
      who + ' ' + what + '\n' + r.title + (detail ? '\n\n' + detail : '') + '\n\nhttps://' + brand.host + '/mission?view=clients&portal=' + r.id, brand, r.client.email);
  } catch (e) { console.error('[client-portal] tell us', e && e.message); }
}

/* ── payment ───────────────────────────────────────────────────────── */
async function readSession(r) {
  var stripe = stripeClient();
  if (!stripe || !r.invoice || !r.invoice.sessionId || r.invoice.state === 'paid') return null;
  return stripe.checkout.sessions.retrieve(r.invoice.sessionId, { expand: ['payment_intent'] });
}
/* reads our checkout back and records what it says, once */
async function settle(db, r, now) {
  var s, verdict, paid = false, next;
  /* a payment page left over from Stripe's test mode, now that the key is live: nothing on it is money */
  if (r.invoice && r.invoice.sessionId && r.invoice.livemode === false && r.invoice.state !== 'paid' && live()) {
    return { record: await change(db, r.id, function (cur) { return cur.invoice.livemode === false ? P.applySession(cur, 'expired', now).record : cur; }) };
  }
  try { s = await readSession(r); } catch (e) { console.error('[client-portal] checkout read', e && e.message); return { record: r, unread: true }; }
  if (!s) return { record: r };
  verdict = P.judgeSession(r, s, live());
  if (verdict === 'foreign') { console.error('[client-portal] a checkout does not match its portal', r.id); return { record: r, foreign: true }; }
  if (verdict === 'open') return { record: r, url: checkoutUrl(s.url) };
  next = await change(db, r.id, function (cur) {
    if (!cur.invoice || cur.invoice.sessionId !== s.id) return cur;
    var out = P.applySession(cur, verdict, now); paid = out.changed && verdict === 'paid'; return out.record;
  });
  if (paid) await tellUs(db, next, 'paid ' + P.money(next.invoice.cents), next.invoice.livemode === false ? 'Stripe TEST mode: no money moved.' : '');
  return { record: next };
}
/* the list asks Stripe about payment pages still open, so a payment shows on
   Home and Clients even when the webhook never says so: ten at a time, each at
   most once a minute, and never holds the list up for more than LIST_WAIT */
var LOOKED = {}, LIST_WAIT = 4000;
function settleOpen(db, rows, now) {
  var due = rows.filter(function (r) { return r.status === 'open' && r.invoice && r.invoice.sessionId && r.invoice.state !== 'paid' && !(now - LOOKED[r.id] < 60000); }).sort(function (a, b) { return (LOOKED[a.id] || 0) - (LOOKED[b.id] || 0); }).slice(0, 10);
  if (!due.length) return Promise.resolve();
  var timer, late = new Promise(function (ok) { timer = setTimeout(ok, module.exports.deps && module.exports.deps.listWait || LIST_WAIT); });
  return Promise.race([late, Promise.all(due.map(async function (r) {
    LOOKED[r.id] = now;
    try { rows[rows.indexOf(r)] = (await settle(db, r, now)).record; } catch (e) { console.error('[client-portal] list check', e && e.message); }
  }))]).then(function () { clearTimeout(timer); });
}
function checkoutUrl(u) { try { var x = new URL(u); return x.protocol === 'https:' && x.hostname === 'checkout.stripe.com' && !x.username && !x.password ? x.href : null; } catch (e) { return null; } }
async function pay(db, r, now) {
  var stripe = stripeClient(), brand, back, got, s, url, attempt;
  P.payable(r);
  if (!stripe) fail(503, 'Card payment is not available right now. Please continue; we will send payment details by email.');
  got = await settle(db, r, now); r = got.record;
  if (got.unread) fail(502, 'The payment page could not be checked. Nothing was charged; please try again in a minute.');
  if (got.foreign) fail(409, 'We need to look at this invoice before it can be paid. Please send us a message.');
  if (got.url) return { url: got.url };
  P.payable(r);
  brand = await brandOf(db); back = 'https://' + brand.host + '/client?id=' + r.id + '&pay='; attempt = (r.invoice.attempt || 0) + 1;
  s = await stripe.checkout.sessions.create({
    mode: 'payment', customer_email: r.client.email, client_reference_id: r.id,
    line_items: r.invoice.lines.map(function (l) { return { quantity: 1, price_data: { currency: 'usd', unit_amount: l.cents, product_data: { name: l.label } } }; }),
    invoice_creation: { enabled: true, invoice_data: { description: r.title, metadata: { omegaClient: r.id } } },
    payment_intent_data: { description: brand.name + ': ' + r.title, metadata: { omegaClient: r.id } },
    metadata: { omegaClient: r.id }, success_url: back + 'done', cancel_url: back + 'back'
  }, { idempotencyKey: 'omega-client:' + r.id + ':' + r.contentHash.slice(0, 16) + ':' + attempt });
  url = checkoutUrl(s && s.url);
  if (!url) fail(502, 'The payment page could not be opened. Nothing was charged; please try again.');
  await change(db, r.id, function (cur) {
    if (cur.invoice.sessionId === s.id) return cur;
    if (cur.invoice.sessionId) fail(409, 'A payment page is already open for this invoice. Reload and try again.');
    return P.sessionOpened(cur, s, live(), now);
  });
  return { url: url };
}
/* an open checkout must not take money for something settled another way */
async function endCheckout(r) {
  if (!r.invoice || !r.invoice.sessionId || r.invoice.state === 'paid') return;
  var stripe = stripeClient(), s;
  if (!stripe) fail(503, 'Stripe is not reachable here, and this client has a payment page open. Try again when it is.');
  s = await stripe.checkout.sessions.retrieve(r.invoice.sessionId);
  if (s && s.status === 'open') await stripe.checkout.sessions.expire(r.invoice.sessionId);
}
/* api/stripe-webhook.js calls this for a portal's event, which is only the wake-up. */
async function webhook(id) {
  var db = A.db(), r = data(await coll(db).doc(id).get()), got;
  if (!r) return { portal: id, ignored: 'no such portal' };
  got = await settle(db, r, Date.now());
  if (got.unread) fail(502, 'checkout not read');
  return { portal: id, state: got.record.invoice.state };
}

/* ── staff ─────────────────────────────────────────────────────────── */
async function load(db, id) {
  if (!P.validId(id)) fail(400, 'Invalid portal id');
  var r = data(await coll(db).doc(id).get());
  if (!r || r.orgId !== ORG) fail(404, 'Portal not found');
  return r;
}
async function staffGet(db, q, res, now) {
  if (!q.id) {
    var rows = [], snap = await coll(db).where('orgId', '==', ORG).limit(LIST_MAX + 1).get();
    snap.forEach(function (d) { rows.push(d.data() || {}); });
    await settleOpen(db, rows, now);
    rows.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    return { ok: true, portals: rows.slice(0, LIST_MAX).map(function (r) { return P.rowView(r, now); }), truncated: rows.length > LIST_MAX, events: P.eventsOf(rows, now - RECENT), starter: P.starter(), pay: SC.mode(), mail: MAIL.configured() };
  }
  var r = await load(db, str(q.id, 40));
  if (q.file) {
    var f = P.liveFiles(r).filter(function (x) { return x.id === q.file; })[0];
    if (!f || String(f.path).indexOf('client-portals/' + r.id + '/') !== 0) fail(404, 'File not found');
    var got = await I.bucket().file(f.path).download();
    res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Content-Disposition', C.disposition(f.name)); res.end(got[0]);
    return;
  }
  if (r.status === 'open' && r.invoice.sessionId) r = (await settle(db, r, now)).record;
  return { ok: true, portal: P.staffView(r, now) };
}
function delivery(v) { if (v === undefined || v === null) return MAIL.configured() ? 'email' : 'link'; if (v !== 'email' && v !== 'link') fail(400, 'deliver must be email or link'); if (v === 'email' && !MAIL.configured()) fail(409, 'Mail is not set up here. Copy the link and send it yourself.'); return v; }
/* a fresh link, counted: every one is another way into the portal */
function countLink(r, now) { var d = new Date(now).toISOString().slice(0, 10), n = r.linkDay && r.linkDay.day === d ? r.linkDay.count : 0; if (n >= LINKS_A_DAY) fail(429, 'This client has been sent ' + n + ' links today. Try again tomorrow.'); r.linkDay = { day: d, count: n + 1 }; return r; }
async function staffPost(db, caller, b, now) {
  var by = { uid: caller.uid, email: caller.email, name: (caller.claims && caller.claims.name) || '' }, a = b.action, r, next, key, brand, m, deliver, warning = null;
  if (a === 'save') {
    var composed = P.compose(b);
    if (b.id) next = await change(db, (await load(db, str(b.id, 40))).id, function (cur) { if (b.updatedAt != null && Number(b.updatedAt) !== cur.updatedAt) fail(409, 'This portal changed somewhere else. Open it again before saving, so nothing is overwritten.'); return P.save(cur, composed, by, now); }, 'save', by.email, now);
    else {
      next = P.save(P.fresh(P.newId(), ORG, by, now), composed, by, now);
      await db.runTransaction(async function (tx) { tx.create(coll(db).doc(next.id), next); audit(tx, db, 'create', next, by.email, now); });
    }
    return { ok: true, portal: P.staffView(next, now) };
  }
  r = await load(db, str(b.id, 40));
  if (a === 'send') {
    var sendId = str(b.sendId, 64); if (!/^[A-Za-z0-9_-]{8,64}$/.test(sendId)) fail(400, 'sendId required');
    if (r.lastSendId === sendId) return { ok: true, repeat: true, portal: P.staffView(r, now) };
    deliver = delivery(b.deliver); key = S.token(); brand = await brandOf(db);
    next = await change(db, r.id, function (cur) { if (b.updatedAt != null && Number(b.updatedAt) !== cur.updatedAt) fail(409, 'This portal changed somewhere else. Open it again, read it, then send it.'); return countLink(P.send(cur, b.sign, key, by, now, sendId), now); }, 'send', by.email, now);
    var url = linkOf(brand, r.id, key), hello = { subject: 'Welcome to ' + brand.name + ': let\u2019s get you set up', title: 'Welcome, ' + P.first(next.client.name), line: 'Everything we need to start ' + next.title + ' is in one place. It takes about five minutes.', message: S.para(b.message, 2000), button: 'Get started' };
    if (deliver === 'email') {
      m = await toClient(next, url, brand, hello);
      if (!m.ok) {
        await change(db, r.id, function (cur) { return cur.lastSendId === sendId && !P.signed(cur) ? Object.assign({}, r, { updatedAt: now + 1 }) : cur; });
        fail(502, 'The email to ' + next.client.email + ' could not be sent (' + m.error + '). Nothing went out. Try again, or copy the link instead.');
      }
    }
    return { ok: true, deliver: deliver, link: deliver === 'link' ? url : null, letter: deliver === 'link' ? letter(next, url, hello) : null, portal: P.staffView(next, now) };
  }
  if (a === 'link') {
    deliver = delivery(b.deliver); key = S.token(); brand = await brandOf(db);
    next = await change(db, r.id, function (cur) { return countLink(P.relink(cur, key, now), now); }, 'link', by.email, now);
    var to = linkOf(brand, r.id, key), again = { subject: brand.name + ': your client portal', title: 'Your client portal', line: 'Here is your link to pick up where you left off with ' + next.title + '.', message: S.para(b.message, 2000), button: 'Open your portal' };
    if (deliver === 'email') { m = await toClient(next, to, brand, again); if (!m.ok) fail(502, 'The email could not be sent (' + m.error + '). Copy the link instead.'); }
    return { ok: true, deliver: deliver, link: deliver === 'link' ? to : null, letter: deliver === 'link' ? letter(next, to, again) : null, portal: P.staffView(next, now) };
  }
  /* what follows can mail the client a link of its own; the change stands if the mail does not go */
  async function andTell(fn, action, o, wanted) {
    key = S.token();
    next = await change(db, r.id, function (cur) { var x = fn(cur); return wanted ? countLink(P.relink(x, key, now), now) : x; }, action, by.email, now);
    var link = null, mine = null, words;
    if (wanted) { brand = await brandOf(db); words = Object.assign({ button: 'Open your portal' }, o(brand)); }
    if (wanted && !MAIL.configured()) { link = linkOf(brand, r.id, key); mine = letter(next, link, words); }
    else if (wanted) { m = await toClient(next, linkOf(brand, r.id, key), brand, words); if (!m.ok) warning = 'Saved, but the email could not be sent (' + m.error + ').'; }
    return { ok: true, warning: warning, link: link, letter: mine, portal: P.staffView(next, now) };
  }
  if (a === 'progress') return andTell(function (c) { return P.progress(c, b, by, now); }, 'progress', function (br) { return { subject: br.name + ': an update on ' + r.title, title: 'An update on your project', line: 'There is news on ' + r.title + '.', message: S.para(b.update, 1000) }; }, b.notify === true);
  if (a === 'reply') return andTell(function (c) { return P.message(c, 'firm', b.text, now, by); }, 'reply', function (br) { return { subject: br.name + ' replied to you', title: 'A reply to your question', line: 'We answered you on ' + r.title + '.', message: S.para(b.text, 2000) }; }, true);
  if (a === 'ask') return andTell(function (c) { return P.ask(c, b.request, now); }, 'ask', function (br) { return { subject: br.name + ': one more file, please', title: 'We need one more file', line: 'To keep ' + r.title + ' moving, please send us: ' + str(b.request && b.request.label, 120) + '.' }; }, b.notify === true);
  if (a === 'check-payment') { var st = await settle(db, r, now); if (st.unread) fail(502, 'Stripe could not be read. Try again in a minute.'); return { ok: true, portal: P.staffView(st.record, now) }; }
  if (a === 'mark-paid') { r = (await settle(db, r, now)).record; P.markPaid(r, b.note, by, now); await endCheckout(r); next = await change(db, r.id, function (cur) { return P.markPaid(cur, b.note, by, now); }, 'mark-paid', by.email, now); return { ok: true, portal: P.staffView(next, now) }; }
  if (a === 'close') { await endCheckout(r); next = await change(db, r.id, function (cur) { return P.close(cur, by, now); }, 'close', by.email, now); return { ok: true, portal: P.staffView(next, now) }; }
}

/* The CRM's judge of a file (by its bytes) takes 2 MB. A PDF or a photo is
   known by how it begins, so a larger one, up to what one request carries, is
   judged by that same function on its beginning; Excel, Word and text are
   judged whole and keep the 2 MB. */
function fileOf(input) {
  var b64 = input && typeof input.base64 === 'string' ? input.base64 : '', bytes, head;
  if (b64.length * 3 / 4 <= C.MAX_BYTES) return C.fileInput(input);
  if (b64.length > Math.ceil(UPLOAD_MB * 1048576 / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) fail(400, 'That file is larger than ' + UPLOAD_MB + ' MB.');
  bytes = Buffer.from(b64, 'base64');
  try { head = C.fileInput({ name: input.name, base64: bytes.subarray(0, 1024).toString('base64') }); } catch (e) { head = null; }
  if (!head || ['pdf', 'png', 'jpg'].indexOf(head.ext) < 0) fail(400, 'A file over 2 MB must be a PDF or a photo.');
  return Object.assign(head, { bytes: bytes, size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
}

/* ── the client ────────────────────────────────────────────────────── */
async function clientView(db, r) { var st = SC.mode(); return { ok: true, portal: P.clientView(r, await brandOf(db), { canPay: !!stripeClient(), test: st === 'test' }) }; }
async function opened(db, id, key) {
  if (!P.validId(id) || !S.validKey(key)) fail(404, GONE);
  var r = data(await coll(db).doc(id).get());
  if (!P.opens(r, key)) fail(404, GONE);
  return r;
}
async function clientPost(db, req, b, now) {
  var a = b.action, r = await opened(db, str(b.id, 40), str(b.key, 64)), next = r, email = r.client.email;
  /* the key is checked again on the record the change is made to */
  function mine(fn) { return function (cur) { if (!P.opens(cur, b.key)) fail(404, GONE); return fn(cur); }; }
  if (a === 'start') next = await change(db, r.id, mine(function (c) { return P.start(c, now); }));
  else if (a === 'sign') { next = await change(db, r.id, mine(function (c) { return P.sign(c, b, { at: now, ipHash: S.ipHash(ip(req), r.orgId), userAgent: (req.headers || {})['user-agent'] }); }), 'sign', email, now); await tellUs(db, next, 'signed the ' + next.agreement.title.toLowerCase()); }
  else if (a === 'pay') { var p = await pay(db, r, now); return { ok: true, url: p.url }; }
  else if (a === 'paid') next = (await settle(db, r, now)).record;
  else if (a === 'details') { next = await change(db, r.id, mine(function (c) { return P.details(c, b.answers, now); })); if (!r.detailsAt) await tellUs(db, next, 'filled in their details'); }
  else if (a === 'message') { next = await change(db, r.id, mine(function (c) { return P.message(c, 'client', b.text, now); })); await tellUs(db, next, 'asked a question', S.para(b.text, 2000)); }
  else if (a === 'files-done') { next = await change(db, r.id, mine(function (c) { return P.filesDone(c, now); })); if (P.onboarded(next)) await tellUs(db, next, 'finished every step', 'You can start the work.'); }
  else if (a === 'remove-file') next = await change(db, r.id, mine(function (c) { return P.removeFile(c, str(b.file, 40), now); }), 'remove-file', email, now);
  else if (a === 'upload') {
    var file = fileOf(b.file), id = P.fileId(), path = 'client-portals/' + r.id + '/' + id + '.' + file.ext, dup = null;
    next = await change(db, r.id, mine(function (c) { var got = P.reserve(c, str(b.request, 60), file, id, path, now); dup = got.duplicate; return got.record; }));
    if (!dup) {
      try { await I.bucket().file(path).save(file.bytes, { resumable: false, contentType: 'application/octet-stream', metadata: { cacheControl: 'private, no-store', contentDisposition: 'attachment' } }); }
      catch (e) { console.error('[client-portal] store', e && e.message); await change(db, r.id, function (c) { return P.fileState(c, id, 'failed', now); }); fail(502, 'That file could not be saved. Please try again.'); }
      next = await change(db, r.id, function (c) { return P.fileState(c, id, 'stored', now); }, 'upload', email, now);
    }
  }
  return clientView(db, next);
}

module.exports = A.handler(async function (req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'GET' && req.method !== 'POST') fail(405, 'GET or POST required');
  var now = Date.now(), b = req.method === 'GET' ? (req.query || {}) : req.body, db;
  if (!b || typeof b !== 'object' || Array.isArray(b)) fail(400, 'a JSON object is required');
  db = A.db();
  /* the client's side runs before sign-in: the key is the credential */
  if (b.key !== undefined) {
    if (req.method === 'GET') { E.rateLimit('cp-view:' + ip(req), 90); return clientView(db, await opened(db, str(b.id, 40), str(b.key, 64))); }
    if (!Object.prototype.hasOwnProperty.call(CLIENT_FIELDS, b.action)) fail(400, 'Unknown action');
    if (Object.keys(b).some(function (k) { return ['action', 'id', 'key'].concat(CLIENT_FIELDS[b.action]).indexOf(k) < 0; })) fail(400, 'Unsupported field');
    E.rateLimit('cp-act:' + ip(req), 40);
    return clientPost(db, req, b, now);
  }
  var caller = await A.authenticate(req);
  if (!caller || caller.staff !== true) fail(403, 'Client portals are ClearSky\u2019s own; sign in with a verified ClearSky address.');
  if (req.method === 'GET') return staffGet(db, b, res, now);
  if (!Object.prototype.hasOwnProperty.call(STAFF_FIELDS, b.action)) fail(400, 'Unknown action');
  if (Object.keys(b).some(function (k) { return k !== 'action' && STAFF_FIELDS[b.action].indexOf(k) < 0; })) fail(400, 'Unsupported field');
  return staffPost(db, caller, b, now);
});
module.exports.webhook = webhook;
/* tests hand in a Stripe double here */
module.exports.deps = null;
