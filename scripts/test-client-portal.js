#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The client portal's door (/api/client-portal), end to end on the Firestore
 * double, with the real mail module on a stand-in SMTP transport, a stand-in
 * Storage bucket and a stand-in Stripe Checkout:
 *
 *  1 who may: only a verified ClearSky person; a link opens one portal
 *  2 writing one: an allowlist, blanks refused, two people never overwrite
 *  3 sending: ours signed first, one link mailed, only its hash stored, a
 *    repeat sends nothing, a failed mail puts the draft back
 *  4 signing: consent, the exact words shown, once; then nothing changes it
 *  5 paying: the invoice as signed, one page at a time, paid only on Stripe's
 *    own word; a wrong sum, client or mode never counts; by hand; expiry
 *  6 details and files: no card or social security number, files by their
 *    bytes, never deleted, read back by staff only
 *  7 questions, progress, more files, links, closing
 *  8 whose move it is, and what the client's page is never given
 *
 * Every name here is a stand-in. Nothing reaches the network.
 */
'use strict';
var assert = require('node:assert/strict'), path = require('path');
var ROOT = path.join(__dirname, '..'), F = require('./_lib/firestore-double'), count = 0;
function ok(c, m) { assert.ok(c, m); count++; }
function eq(a, b, m) { assert.deepEqual(a, b, m); count++; }
async function refused(fn, status, re, label) { var err = null; try { await fn(); } catch (e) { err = e; } if (!err) assert.fail('expected ' + status + ': ' + label); assert.equal(err.status, status, label + ' \u2192 ' + err.message); if (re) assert.match(err.message, re, label); count++; }

var NOW = Date.parse('2027-01-11T15:00:00Z'), DAY = 864e5; Date.now = function () { return NOW; };
function tick(ms) { NOW += ms || 61000; }
process.env.MAIL_USER = 'support@clearsky-usa.com'; process.env.MAIL_PASS = 'test-pass'; delete process.env.MAIL_FROM; delete process.env.TENANT_WILDCARD_LIVE; process.env.STRIPE_SECRET_KEY = 'sk_live_stand_in';
var SENT = [], MAIL_FAIL = false, MAILER = { createTransport: function () { return { sendMail: function (m) { if (MAIL_FAIL) return Promise.reject(new Error('smtp down')); SENT.push(m); return Promise.resolve({ messageId: 'm' }); } }; } };
/* the stand-in answers whether or not the real package is installed (CI installs none) */
var ModuleLoad = require('module'), realLoad = ModuleLoad._load; ModuleLoad._load = function (name) { return name === 'nodemailer' ? MAILER : realLoad.apply(this, arguments); };
var DB, CALLER;
function httpError(s, m) { var e = new Error(m); e.status = s; return e; }
F.mock('../api/_lib/admin', { handler: function (fn) { return fn; }, httpError: httpError, db: function () { return DB; }, init: function () { return {}; }, safeOrg: String, orgOf: function (e) { return String(e).split('@')[1]; }, isDegraded: function () { return false; },
  authenticate: function () { return CALLER ? Promise.resolve(Object.assign({}, CALLER)) : Promise.reject(httpError(401, 'missing bearer token')); }, FieldValue: function () { return {}; } });
var BUCKET = {}, STORE_FAIL = false, I = require('../api/_lib/po-intake');
I.bucket = function () { return { file: function (p) { return { save: async function (b, o) { if (STORE_FAIL) throw new Error('storage down'); BUCKET[p] = { bytes: b, opts: o }; }, download: async function () { return [BUCKET[p].bytes]; } }; } }; };
var api = require('../api/client-portal'), P = require('../api/_lib/client-portal'), Checkout = require('./_lib/checkout-double'), STRIPE;

var TOM = { uid: 's1', email: 'ops@clearsky-usa.com', staff: true, claims: { name: 'Riley Stone' } }, OUT = { uid: 'x', email: 'pat@elsewhere.example', staff: false, claims: {} };
function reset() { DB = new F.DB(); DB.serial = true; SENT = []; MAIL_FAIL = STORE_FAIL = false; BUCKET = {}; STRIPE = Checkout(true); api.deps = { stripe: STRIPE.client }; process.env.STRIPE_SECRET_KEY = 'sk_live_stand_in'; process.env.MAIL_USER = 'support@clearsky-usa.com'; DB.seed('omega_orgs/clearsky-usa.com', { name: 'ClearSky', slug: 'clearsky', status: 'active' }); }
var IP = 0, HEAD = {}, ENDED = null, RES = { setHeader: function (k, v) { HEAD[k] = v; }, end: function (b) { ENDED = b; } };
function req(method, body, query) { return { method: method, headers: { 'x-forwarded-for': '10.0.' + (++IP >> 8) + '.' + (IP & 255), 'user-agent': 'TestBrowser/1' }, body: body || {}, query: query || {} }; }
function staff(body, who) { CALLER = who === undefined ? TOM : who; return api(req('POST', body), RES); }
function read(q, who) { CALLER = who === undefined ? TOM : who; return api(req('GET', null, q), RES); }
function client(l, action, extra) { CALLER = null; return api(req('POST', Object.assign({ action: action, id: l.id, key: l.key }, extra || {})), RES); }
function look(l) { CALLER = null; return api(req('GET', null, { id: l.id, key: l.key }), RES).then(function (r) { return r.portal; }); }
function linkIn(text) { var m = /https:\/\/[a-z0-9.-]+\/client\?id=(cp-[a-f0-9]{16})&key=([a-f0-9]{48})/.exec(text); return { url: m[0], id: m[1], key: m[2] }; }
function rec(id) { return DB.data.get('client_portals/' + id); }
function audits(a) { var n = 0; DB.data.forEach(function (v, k) { if (/^omega_audit\//.test(k) && v.action === 'client-portal-' + a) n++; }); return n; }
function body(x) { return Object.assign({ action: 'save', client: { name: 'Jen Okafor', company: 'Harbor Cold Storage', email: 'Jen@harborcold.example' }, title: 'Battery feasibility study', welcome: '', agreement: { title: 'Engagement letter', chips: ['6-month term', ' '], body: '1. What we will do\nA study of one site.\n\n2. Fees\nAs the first invoice.' },
  lines: [{ label: 'Setup', cents: 50000 }, { label: 'First month', cents: 95000 }], questions: [{ label: 'Legal business name', type: 'text', required: true }, { label: 'Best phone', type: 'phone' }, { label: 'Meet by', type: 'choice', options: ['Video', 'Phone'] }], requests: [{ label: 'Electric bills', required: true }, { label: 'W-9' }], stages: [{ label: 'First draft', due: '2027-02-01' }, { label: 'Delivery' }], team: [{ name: 'Riley Stone', role: 'Lead' }] }, x || {}); }
var SIG = { name: 'Riley Stone', title: 'Manager', signature: 'Riley Stone', consent: true }, sid = 0;
async function sent(x) { var s = await staff(body(x)), r = await staff({ action: 'send', id: s.portal.id, sendId: 'send-test-' + (++sid), sign: SIG, deliver: 'link' }); return linkIn(r.link); }
async function signed(x) { var l = await sent(x), v = await look(l); await client(l, 'sign', { name: 'Jen Okafor', title: 'Owner', signature: 'Jen Okafor', consent: true, contentHash: v.agreement.fingerprint }); return l; }
var PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');

(async function () {
  /* 1 */
  reset();
  await refused(function () { return read({}, null); }, 401, null, 'signed out');
  await refused(function () { return read({}, OUT); }, 403, /ClearSky/, 'another workspace');
  await refused(function () { return staff(body(), OUT); }, 403, null, 'nor write');
  await refused(function () { return staff(body(), Object.assign({}, OUT, { claims: { role: 'staff' } })); }, 403, null, 'a claim is not staff');
  var list = await read({}); eq([list.portals, list.events, list.pay, list.mail], [[], [], 'live', true]); ok(list.starter.outline.indexOf('[\u25CF]') > 0 && list.starter.questions.length > 4, 'something to start from');
  eq([HEAD['Cache-Control'], HEAD['Referrer-Policy']], ['no-store', 'no-referrer']);
  await refused(function () { return look({ id: 'cp-0123456789abcdef', key: 'a'.repeat(48) }); }, 404, /no longer active/, 'a link that was never made');
  await refused(function () { CALLER = null; return api(req('GET', null, { id: 'cp-0123456789abcdef', key: '' }), RES); }, 404, null, 'an empty key is a key, and a wrong one');
  await refused(function () { return staff({ action: 'toString' }); }, 400, /Unknown/, 'not an action');

  /* 2 */
  var s = await staff(body()), id = s.portal.id;
  eq([s.portal.status, s.portal.client.email, s.portal.invoice.total, s.portal.agreement.chips, s.portal.standing.label], ['draft', 'jen@harborcold.example', '$1,450.00', ['6-month term'], 'Draft, not sent']);
  for (var bad of [[{ client: { name: 'Jen', email: 'not-an-address' } }, /email address/], [{ title: '' }, /Name the project/], [{ agreement: { body: ' ' } }, /agreement/], [{ lines: [{ label: 'x', cents: 10.5 }] }, /above zero/], [{ lines: [{ label: 'x', cents: -5 }] }, /above zero/], [{ lines: [{ label: 'x', cents: 26000000 }] }, /at most/], [{ questions: [{ label: 'q', type: 'choice', options: ['one'] }] }, /two choices/], [{ stages: [{ label: 'x', due: '2027-02-31' }] }, /YYYY/], [{ surprise: 1 }, /Unsupported/]])
    await (function (b) { return refused(function () { return staff(body(b[0])); }, 400, b[1], JSON.stringify(b[0])); })(bad);
  tick(); var e1 = await staff(body({ id: id, title: 'Battery study', updatedAt: s.portal.updatedAt }));
  await refused(function () { return staff(body({ id: id, updatedAt: s.portal.updatedAt })); }, 409, /somewhere else/, 'an older copy never overwrites');
  eq(e1.portal.title, 'Battery study');

  /* 3 */
  var blank = await staff(body({ agreement: { title: 'A', body: '1. Scope\n[\u25CF]' } }));
  await refused(function () { return staff({ action: 'send', id: blank.portal.id, sendId: 'send-blank-1', sign: SIG }); }, 409, /blank/, 'a blank is not sent');
  await refused(function () { return staff({ action: 'send', id: id, sendId: 'send-none-1', sign: Object.assign({}, SIG, { consent: 'yes' }) }); }, 400, /Tick/, 'our signature needs consent');
  await refused(function () { return look({ id: id, key: 'a'.repeat(48) }); }, 404, null, 'a draft opens to nobody');
  MAIL_FAIL = true; await refused(function () { return staff({ action: 'send', id: id, sendId: 'send-fail-1', sign: SIG }); }, 502, /Nothing went out/, 'mail down'); MAIL_FAIL = false;
  eq([rec(id).status, rec(id).links.length], ['draft', 0], 'and it is a draft again');
  tick(); var out = await staff({ action: 'send', id: id, sendId: 'send-real-1', sign: SIG, message: 'Good to meet you' });
  eq([out.deliver, out.link, SENT.length, SENT[0].to], ['email', null, 1, 'jen@harborcold.example']); ok(/Good to meet you/.test(SENT[0].text));
  var L = linkIn(SENT[0].text); ok(JSON.stringify(rec(id)).indexOf(L.key) < 0 && rec(id).links[0].hash.length === 64, 'only a hash of the key is kept');
  ok((await staff({ action: 'send', id: id, sendId: 'send-real-1', sign: SIG })).repeat && SENT.length === 1, 'a retry sends nothing');
  await refused(function () { return look({ id: id, key: L.key.replace(/^./, L.key[0] === 'a' ? 'b' : 'a') }); }, 404, null, 'a wrong key');
  await refused(function () { return look({ id: 'cp-0123456789abcdef', key: L.key }); }, 404, null, 'on another portal');

  /* 4 */
  var v = await look(L);
  eq([v.you.first, v.steps.map(function (x) { return x.key; }).join(), v.agreement.firm.name, v.agreement.client, v.invoice.canPay], ['Jen', 'welcome,agreement,payment,details,files,project', 'Riley Stone', null, false]);
  ['uid', 'ops@clearsky', 'hash"', 'ipHash', 'userAgent', 'history', 'links', 'sealed', 'orgId', 'createdBy'].forEach(function (w) { ok(JSON.stringify(v).indexOf(w) < 0, 'the client is never given ' + w); });
  eq(rec(id).startedAt, null, 'opening the page is not starting it (a mail scanner opens links)');
  await client(L, 'start'); ok(rec(id).startedAt);
  for (var early of [['pay'], ['details', { answers: {} }], ['files-done'], ['upload', { request: 'electric-bills-1', file: { name: 'a.pdf', base64: PDF } }]]) await (function (x) { return refused(function () { return client(L, x[0], x[1]); }, 409, /sign the agreement/, x[0] + ' before signing'); })(early);
  var J = { name: 'Jen Okafor', title: 'Owner', signature: 'Jen Okafor', consent: true, contentHash: v.agreement.fingerprint };
  await refused(function () { return client(L, 'sign', Object.assign({}, J, { consent: 'true' })); }, 400, /Tick/, 'consent is the literal true');
  await refused(function () { return client(L, 'sign', Object.assign({}, J, { contentHash: 'f'.repeat(64) })); }, 409, /changed/, 'other words');
  await refused(function () { return client(L, 'sign', Object.assign({}, J, { price: 1 })); }, 400, /Unsupported/, 'a body is an allowlist');
  var was = rec(id); DB.seed('client_portals/' + id, Object.assign({}, was, { agreement: Object.assign({}, was.agreement, { body: 'tampered' }) }));
  await refused(function () { return client(L, 'sign', J); }, 409, /fingerprint/, 'a record that no longer matches its seal'); DB.seed('client_portals/' + id, was);
  tick(); v = (await client(L, 'sign', J)).portal;
  eq([v.agreement.client.signature, v.steps[1].done, v.invoice.canPay, audits('sign')], ['Jen Okafor', true, true, 1]);
  ok(/signed the engagement letter/.test(SENT[1].subject) && SENT[1].to === 'ops@clearsky-usa.com' && SENT[1].text.indexOf(L.key) < 0, 'we are told, without the client\u2019s link');
  ok(rec(id).agreement.client.ipHash && !/10\.0\./.test(JSON.stringify(rec(id))), 'an address is kept only as a hash');
  await refused(function () { return client(L, 'sign', J); }, 409, /already signed/, 'once');
  await refused(function () { return staff(body({ id: id })); }, 409, /can no longer change/, 'and we cannot change what was signed');
  /* an edit before it is signed kills the link */
  var E = await sent(); await staff(body({ id: E.id })); await refused(function () { return look(E); }, 404, null, 'an edited portal closes its old link'); eq(rec(E.id).agreement.firm, null, 'and our signature is off it');

  /* 5 */
  var pay = await client(L, 'pay'), call = STRIPE.calls[0].params;
  eq([pay.url, call.mode, call.customer_email, call.line_items.map(function (l) { return l.price_data.unit_amount; }), call.metadata], ['https://checkout.stripe.com/c/pay/cs_1', 'payment', 'jen@harborcold.example', [50000, 95000], { omegaClient: id }]);
  ok(JSON.stringify(call).indexOf(L.key) < 0 && /\/client\?id=cp-[a-f0-9]+&pay=done$/.test(call.success_url), 'Stripe is never given the key');
  eq([(await client(L, 'pay')).url, STRIPE.calls.length], [pay.url, 1], 'the open page is used again');
  eq((await client(L, 'paid')).portal.invoice.state, 'open', 'coming back is not paying');
  var S1 = STRIPE.pay('cs_1');
  for (var wrong of [{ amount_total: 100 }, { currency: 'eur' }, { livemode: false }, { metadata: { omegaClient: 'cp-0123456789abcdef' } }]) { var keep = Object.assign({}, S1); Object.assign(S1, wrong); eq((await client(L, 'paid')).portal.invoice.state, 'open', 'never counted: ' + JSON.stringify(wrong)); Object.assign(S1, keep); }
  STRIPE.down = true; eq((await client(L, 'paid')).portal.invoice.state, 'open', 'Stripe unread is not paid'); await refused(function () { return client(L, 'pay'); }, 502, /Nothing was charged/, 'nor a second page'); STRIPE.down = false;
  SENT = []; eq(await api.webhook(id), { portal: id, state: 'paid' }); eq([SENT.length, SENT[0].subject], [1, 'Jen Okafor (Harbor Cold Storage) paid $1,450.00']);
  await api.webhook(id); eq([SENT.length, rec(id).history.filter(function (h) { return h.kind === 'paid'; }).length], [1, 1], 'told once');
  await refused(function () { return client(L, 'pay'); }, 409, /already paid/, 'never twice');
  eq([P.eventPortal({ data: { object: { metadata: { omegaClient: id } } } }), P.eventPortal({ data: { object: { metadata: { orgId: 'x.example' } } } }), P.eventPortal({})], [id, null, null]);
  var B = await signed(); await client(B, 'pay'); STRIPE.transfer(); eq((await client(B, 'paid')).portal.invoice.state, 'processing', 'a bank transfer is on its way');
  await refused(function () { return client(B, 'pay'); }, 409, /on its way/, 'no second payment meanwhile'); STRIPE.last().payment_intent.status = 'requires_payment_method';
  eq((await staff({ action: 'check-payment', id: B.id })).portal.invoice.state, 'open', 'a transfer that failed is owed again'); await client(B, 'pay'); eq(STRIPE.calls.length, 3, 'on a new page');
  STRIPE.last().status = 'expired'; ok((await client(B, 'pay')).url && STRIPE.calls.length === 4, 'an expired page is replaced');
  await refused(function () { return staff({ action: 'mark-paid', id: B.id, note: 'ok' }); }, 400, /how it was paid/, 'by hand says how');
  var hand = await staff({ action: 'mark-paid', id: B.id, note: 'Check 1042, received today' }); eq([hand.portal.invoice.state, hand.portal.invoice.how, STRIPE.last().status], ['paid', 'hand', 'expired'], 'and the open page can no longer take money');
  var race = await signed(); await client(race, 'pay'); STRIPE.pay(); await refused(function () { return staff({ action: 'mark-paid', id: race.id, note: 'Check 7, received' }); }, 409, /already paid/, 'paid by card a moment before');
  /* a test-mode key, then the live one */
  process.env.STRIPE_SECRET_KEY = 'sk_test_x'; STRIPE = Checkout(false); api.deps = { stripe: STRIPE.client }; var T = await signed(); v = await look(T); ok(v.invoice.test); await client(T, 'pay');
  process.env.STRIPE_SECRET_KEY = 'sk_live_x'; STRIPE = Checkout(true); api.deps = { stripe: STRIPE.client }; ok((await client(T, 'pay')).url && rec(T.id).invoice.livemode === true, 'a test page never stands in for money');
  api.deps = null; delete process.env.STRIPE_SECRET_KEY; var N = await signed(); eq((await look(N)).invoice.canPay, false); await refused(function () { return client(N, 'pay'); }, 503, /by email/, 'no Stripe, said plainly');
  var U = await signed({ lines: [] }); eq((await look(U)).steps.map(function (x) { return x.key; }).indexOf('payment'), -1, 'nothing to pay, no step');
  api.deps = { stripe: { checkout: { sessions: { create: async function () { return { id: 'cs_x', url: 'https://checkout.stripe.com.evil.example/x' }; } } } } }; process.env.STRIPE_SECRET_KEY = 'sk_live_x';
  await refused(function () { return client(N, 'pay'); }, 502, null, 'only Stripe\u2019s own page');

  /* Stripe's own notice, through the real webhook file: ours is recorded on the portal and touches no workspace */
  STRIPE = Checkout(true); api.deps = { stripe: STRIPE.client }; var H = await signed(); await client(H, 'pay'); STRIPE.pay();
  var Module = require('module'), load = Module._load, EVT = { id: 'evt_1', type: 'checkout.session.completed', created: 1, data: { object: { id: 'cs_1', object: 'checkout.session', customer: 'cus_x', metadata: { omegaClient: H.id } } } };
  Module._load = function (r) { return r === 'stripe' ? function () { return { webhooks: { constructEvent: function (b, sig) { if (sig !== 'signed') throw new Error('bad'); return EVT; } } }; } : load.apply(this, arguments); };
  var hook = require('../api/stripe-webhook'), orgs = function () { return JSON.stringify([].concat.apply([], [Array.from(DB.data.entries()).filter(function (x) { return /^omega_orgs\//.test(x[0]); })])); }, before = orgs();
  function deliver(sig) { return new Promise(function (done, no) { var rs = { statusCode: 200, status: function (c) { this.statusCode = c; return this; }, json: function (j) { done([this.statusCode, j]); }, send: function (j) { done([this.statusCode, j]); }, end: function () { done([this.statusCode]); }, setHeader: function () {} }, rq = require('stream').Readable.from([Buffer.from('{}')]); rq.method = 'POST'; rq.headers = { 'stripe-signature': sig }; Promise.resolve(hook(rq, rs)).catch(no); }); }
  eq((await deliver('forged'))[0], 400, 'an unsigned notice is refused'); eq(rec(H.id).invoice.state, 'open');
  eq(await deliver('signed'), [200, { received: true, client: { portal: H.id, state: 'paid' } }]); eq([rec(H.id).invoice.state, orgs() === before], ['paid', true]);
  Module._load = load; delete process.env.STRIPE_SECRET_KEY; api.deps = null;

  /* 6 */
  await refused(function () { return client(L, 'details', { answers: {} }); }, 400, /Legal business name/, 'what must be answered');
  for (var no of ['My SSN is 123-45-6789', 'card 4242 4242 4242 4242']) await (function (t) { return refused(function () { return client(L, 'details', { answers: { 'legal-business-name-1': t } }); }, 400, /leave it out/, t); })(no);
  await refused(function () { return client(L, 'details', { answers: { 'legal-business-name-1': 'Harbor', 'meet-by-3': 'Pigeon' } }); }, 400, /Choose one/, 'a choice that was not offered');
  v = (await client(L, 'details', { answers: { 'legal-business-name-1': 'Harbor Cold Storage LLC', 'best-phone-2': '(555) 010-0111', 'meet-by-3': 'Video', other: 'x' } })).portal; eq([v.answers.other, v.answers['meet-by-3'], v.steps[3].done], [undefined, 'Video', true]);
  ok(!P.sensitive('Account 123456789012, meter 9876543210, call 555-010-0111 on 2027-01-11'), 'an account, meter or phone number is fine');
  var up = { request: 'electric-bills-1', file: { name: 'Bills 2026.pdf', base64: PDF } };
  await refused(function () { return client(L, 'files-done'); }, 400, /Electric bills/, 'a file we must have');
  await refused(function () { return client(L, 'upload', { request: 'electric-bills-1', file: { name: 'a.pdf', base64: Buffer.from('<script>').toString('base64') } }); }, 400, null, 'a file is what its bytes say');
  await refused(function () { return client(L, 'upload', { request: 'nope', file: up.file }); }, 400, /did not ask/, 'only what was asked for');
  STORE_FAIL = true; await refused(function () { return client(L, 'upload', up); }, 502, /try again/, 'storage down'); STORE_FAIL = false; eq((await look(L)).files.length, 0, 'a file that did not land is not shown');
  v = (await client(L, 'upload', up)).portal; eq([v.files.length, v.files[0].name, v.files[0].path], [1, 'Bills 2026.pdf', undefined]); eq((await client(L, 'upload', up)).portal.files.length, 1, 'the same file twice is one file');
  var stored = Object.keys(BUCKET); ok(stored.length === 1 && stored[0].indexOf('client-portals/' + id + '/') === 0 && BUCKET[stored[0]].opts.metadata.contentDisposition === 'attachment');
  await read({ id: id, file: v.files[0].id }); ok(/^attachment/.test(HEAD['Content-Disposition']) && HEAD['X-Content-Type-Options'] === 'nosniff' && ENDED.length > 10);
  await refused(function () { return read({ id: id, file: v.files[0].id }, OUT); }, 403, null, 'files are ours to read');
  v = (await client(L, 'remove-file', { file: v.files[0].id })).portal; eq([v.files.length, Object.keys(BUCKET).length], [0, 1], 'taken off the page, never deleted'); await client(L, 'upload', up);
  SENT = []; v = (await client(L, 'files-done')).portal; ok(v.onboarded && /finished every step/.test(SENT[0].subject)); eq(v.stages.map(function (x) { return x.state; }), ['done', 'todo', 'todo'], 'onboarding is the first stage');
  var big = Buffer.alloc(3 * 1024 * 1024 + 10); big.write('%PDF-1.4'); await refused(function () { return client(L, 'upload', { request: 'w-9-2', file: { name: 'big.pdf', base64: big.toString('base64') } }); }, 400, /3 MB/, 'a file too large');
  var mid = Buffer.alloc(2600000, 1); mid.write('%PDF-1.4'); v = (await client(L, 'upload', { request: 'w-9-2', file: { name: 'scan.pdf', base64: mid.toString('base64') } })).portal; eq([v.files[v.files.length - 1].name, v.files[v.files.length - 1].size, BUCKET[Object.keys(BUCKET).pop()].bytes.length], ['scan.pdf', 2600000, 2600000], 'a large PDF, whole');
  mid[2599999] = 200; var m1 = mid.toString('base64'); mid[2599999] = 201; await client(L, 'upload', { request: 'w-9-2', file: { name: 'b.pdf', base64: m1 } }); var two = (await client(L, 'upload', { request: 'w-9-2', file: { name: 'c.pdf', base64: mid.toString('base64') } })).portal.files.filter(function (f) { return /^[bc]\.pdf$/.test(f.name); }); eq(two.length, 2, 'two files a byte apart are two files'); for (var tf of two) await client(L, 'remove-file', { file: tf.id });
  mid.write('MZxxxxxxx'); await refused(function () { return client(L, 'upload', { request: 'w-9-2', file: { name: 'scan.pdf', base64: mid.toString('base64') } }); }, 400, /PDF or a photo/, 'a large file that only says it is one'); await client(L, 'remove-file', { file: v.files[v.files.length - 1].id });

  /* 7 */
  eq((await read({ id: id })).portal.standing, { label: 'Ready to start', tone: 'warn', yours: true, act: 'Start the work', why: 'Jen has finished every step.' });
  SENT = []; await client(L, 'message', { text: 'Can we start sooner?' }); eq([SENT.length, (await read({})).portals.filter(function (p) { return p.id === id; })[0].standing.act], [1, 'Answer Jen']);
  var rep = await staff({ action: 'reply', id: id, text: 'Yes, Monday.' }), L2 = linkIn(SENT[1].text); eq([rep.portal.standing.act, (await look(L2)).messages.length, (await look(L)).messages.length], ['Start the work', 2, 2], 'the mailed link and the first one both work');
  var pr = await staff({ action: 'progress', id: id, stages: [{ label: 'First draft', state: 'done' }, { label: 'Delivery', state: 'doing', due: '2027-03-01' }], update: 'Draft ready' }); eq([pr.portal.standing.label, (await look(L)).updates[0].text], ['Delivery \u00b7 2 of 3 done', 'Draft ready']);
  MAIL_FAIL = true; pr = await staff({ action: 'progress', id: id, update: 'Two', notify: true }); ok(/Saved, but the email/.test(pr.warning) && pr.portal.updates.length === 2, 'a mail that fails never undoes the update'); MAIL_FAIL = false;
  var more = await staff({ action: 'ask', id: id, request: { label: 'Roof plan', required: true }, notify: false }); eq(more.portal.missing, ['W-9', 'Roof plan']); eq((await look(L)).onboarded, false, 'one more file is asked for');
  for (var k = 0; k < 8; k++) await staff({ action: 'link', id: id, deliver: 'link' }).catch(function () { }); await refused(function () { return staff({ action: 'link', id: id, deliver: 'link' }); }, 429, /tomorrow/, 'links are counted'); ok(rec(id).links.length <= P.LIMITS.links);
  await staff({ action: 'close', id: id }); await refused(function () { return look(L); }, 404, /ask us for a new one/, 'closed'); await refused(function () { return client(L2, 'message', { text: 'hello' }); }, 404, null, 'every link'); ok(rec(id).agreement.client && rec(id).files.length, 'and nothing was deleted');

  /* 8 */
  reset(); var W = await sent(); eq(rec(W.id).status, 'open'); var st = async function () { return (await read({ id: W.id })).portal.standing; };
  eq((await st()).yours, false); NOW += 3 * DAY; eq([(await st()).act, (await st()).label], ['Nudge Jen', 'Not opened in 3 days']); await client(W, 'start'); eq((await st()).label, 'Waiting for Jen to sign'); NOW += 4 * DAY; eq((await st()).label, 'Stopped at Agreement for 4 days');
  var ev = (await read({})).events; eq([ev.length, ev[0].who, ev[0].text], [1, 'Harbor Cold Storage', 'Opened the portal'], 'what clients did, and not what we did');
  delete process.env.MAIL_USER; await refused(function () { return staff({ action: 'link', id: W.id, deliver: 'email' }); }, 409, /Copy the link/, 'no mail, said plainly'); eq((await read({})).mail, false);
  /* 9: no mailbox on the server: the same words, ready to send from a person's own */
  SENT = []; var by = await staff({ action: 'link', id: W.id, deliver: 'link' }); eq([by.letter.to, /client portal/.test(by.letter.subject), by.letter.text.indexOf(by.link) > 0, SENT.length], ['jen@harborcold.example', true, true, 0]); ok((await look(linkIn(by.letter.text))).you.first === 'Jen', 'the link in it opens');
  var re = await staff({ action: 'reply', id: W.id, text: 'Yes, Monday works.' }); eq([re.warning, re.letter.to], [null, 'jen@harborcold.example']); ok(/Yes, Monday works/.test(re.letter.text) && JSON.stringify(rec(W.id)).indexOf(re.link.split('key=')[1]) < 0, 'a reply is written for them, and its key is not kept');
  var quiet = await staff({ action: 'progress', id: W.id, stages: rec(W.id).stages, update: 'Started', notify: false }); eq([quiet.link, quiet.letter], [null, null], 'nobody is written to unless asked');
  process.env.MAIL_USER = 'support@clearsky-usa.com';

  /* 10: a payment shows on the list with no webhook at all */
  reset(); W = await sent(); await client(W, 'start'); var pv = await look(W); await client(W, 'sign', { name: 'Jen Okafor', title: 'Owner', signature: 'Jen Okafor', consent: true, contentHash: pv.agreement.fingerprint }); await client(W, 'pay'); SENT = [];
  NOW += 61000; await read({}); eq(rec(W.id).invoice.state, 'open', 'not paid until Stripe says so');
  STRIPE.pay(); await read({}); eq(rec(W.id).invoice.state, 'open', 'asked at most once a minute'); NOW += 61000; STRIPE.down = true; eq((await read({})).portals.length, 1, 'Stripe down, and the list still answers'); STRIPE.down = false;
  NOW += 61000; await read({}); eq([rec(W.id).invoice.state, SENT.length], ['paid', 1], 'paid, and said once'); NOW += 61000; await read({}); eq(SENT.length, 1);
  reset(); W = await sent(); await client(W, 'start'); pv = await look(W); await client(W, 'sign', { name: 'Jen Okafor', title: 'Owner', signature: 'Jen Okafor', consent: true, contentHash: pv.agreement.fingerprint }); await client(W, 'pay');
  NOW += 61000; api.deps.listWait = 30; STRIPE.client.checkout.sessions.retrieve = function () { return new Promise(function () {}); }; eq((await read({})).portals.length, 1, 'a Stripe that never answers does not hold the list');
  console.log('test-client-portal: ' + count + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
