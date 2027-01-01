#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The Site Host Agreement's door (/api/site-host-agreement), end to end on
 * the Firestore double:
 *
 *  1 what the drawing and the workspace already know, each with its source
 *  2 who may: signed out, no Omega Maximus, another workspace, a viewer, an
 *    unverified address, a disabled member, a public mailbox domain
 *  3 preview stores nothing; a body is an allowlist; no bank detail has a key
 *  4 save: a draft, the plan from the SAVED drawing, an edit that does not
 *    overwrite somebody else's
 *  5 send: refused with blanks unless allowBlanks is the literal true; each
 *    signer mailed their OWN link; only a hash of a key is stored; a repeat of
 *    the same sendId sends nothing
 *  6 the public view (no sign-in): the first view recorded, nothing of the
 *    other signer, a wrong, malformed or old key opens nothing
 *  7 signing: consent, a stale fingerprint, the Site Host by link, the
 *    developer from inside the editor (their own verified account only)
 *  8 executed: the certificate, a link to the signed copy to each party, and
 *    never edited, voided, sent or signed again
 *  9 an edit after a send is a draft again and the mailed links are dead
 * 10 decline, void
 * 11 the limits: five sends an agreement a day, fifty a workspace
 * 12 a mail that fails puts the agreement back; a white label with no
 *    sending address of its own gets links to share
 * 13 the list, the workspace's last agreement as the next one's prefill, staff
 *
 * Mail is the real api/_lib/mail.js on a stand-in SMTP transport; the access
 * rule is the real package-access on the double. Nothing reaches the network
 * or a live database. Every name here is a stand-in.
 */
'use strict';
var assert = require('node:assert/strict'), path = require('path');
var ROOT = path.join(__dirname, '..');
var F = require('./_lib/firestore-double');
var count = 0;
function ok(c, m) { assert.ok(c, m); count++; }
function eq(a, b, m) { assert.deepEqual(a, b, m); count++; }
async function refused(fn, status, re, label) {
  var err = null;
  try { await fn(); } catch (e) { err = e; }
  if (!err) assert.fail('expected ' + status + ': ' + label);
  assert.equal(err.status, status, label + ' \u2192 ' + err.message);
  if (re) assert.match(err.message, re, label);
  count++; return err;
}

/* ── the clock (the per-minute limiter, the daily counters) ── */
var NOW = Date.parse('2027-01-11T15:00:00Z');
Date.now = function () { return NOW; };
function tick(ms) { NOW += ms == null ? 61000 : ms; }
function day() { return new Date(NOW).toISOString().slice(0, 10); }

/* ── SMTP stand-in: the real mail module, a fake transport ── */
process.env.MAIL_USER = 'support@clearsky-usa.com'; process.env.MAIL_PASS = 'test-pass'; delete process.env.MAIL_FROM; delete process.env.PUBLIC_BASE_URL; delete process.env.TENANT_WILDCARD_LIVE;
var SENT = [], MAIL_FAIL = null;
var nm = require.resolve('nodemailer', { paths: [path.join(ROOT, 'api', '_lib')] });
require.cache[nm] = { id: nm, filename: nm, loaded: true, exports: { createTransport: function () { return { sendMail: function (msg) {
  if (MAIL_FAIL && (MAIL_FAIL === true || msg.to === MAIL_FAIL)) return Promise.reject(new Error('smtp down'));
  SENT.push(msg); return Promise.resolve({ messageId: 'm' + SENT.length });
} }; } } };

/* ── admin: the real rules on the double ── */
var DB, CALLER;
function httpError(st, m) { var e = new Error(m); e.status = st; return e; }
function safeOrg(v) { var s = String(v == null ? '' : v).trim().toLowerCase(); if (!s || s.length > 253 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s)) return ''; return s; }
async function isTenantAdmin(c, org) { if (c.staff) return true; if (c.orgId !== org) return false; var s = await DB.doc('omega_orgs/' + org + '/members/' + c.uid).get(); var d = s.exists ? s.data() : null; return !!d && d.status !== 'disabled' && (d.role === 'owner' || d.role === 'admin'); }
F.mock('../api/_lib/admin', { handler: function (fn) { return fn; }, httpError: httpError, db: function () { return DB; }, init: function () { return {}; },
  authenticate: function () { return CALLER ? Promise.resolve(Object.assign({}, CALLER)) : Promise.reject(httpError(401, 'missing bearer token')); },
  safeOrg: safeOrg, orgOf: function (e) { return safeOrg(String(e || '').split('@')[1]); }, isDegraded: function () { return false; },
  isTenantAdmin: isTenantAdmin,
  clientAdmin: async function (c, org) { if (c.staff) return true; if (!(await isTenantAdmin(c, org))) return false; var s = await DB.doc('omega_orgs/' + org).get(); return s.exists && (s.data() || {}).status === 'active'; },
  canActInOrg: async function (c, org) { return c.staff || c.orgId === org; },
  billingOf: async function (org) { var s = await DB.doc('omega_orgs/' + org + '/billing/current').get(); return s.exists ? s.data() : {}; },
  FieldValue: function () { return { serverTimestamp: function () { return 'TS'; } }; } });

var S = require('../api/_lib/site-host-agreement'), D = require('../omega-editor-v2-doc.js'), DOC = require('../omega-sha-doc.js');
var api = require('../api/site-host-agreement');

/* ── the workspaces (stand-ins) ── */
var ORG = 'northgate.example', OTHER = 'elsewhere.example', DEV_NAME = 'Northgate Storage Partners, LLC';
var COMPANY = { legalName: DEV_NAME, address: { line1: '100 Harbor Way', line2: 'Suite 4', city: 'Wilmington', state: 'DE', postalCode: '19801', country: 'US' }, phone: '(555) 010-0100', email: 'notices@northgate.example', website: 'https://northgate.example' };
var REP = { uid: 'u1', email: 'riley@northgate.example', orgId: ORG, staff: false, claims: { email_verified: true, name: 'Token Name' } };
var VIEWER = { uid: 'u2', email: 'val@northgate.example', orgId: ORG, staff: false, claims: { email_verified: true } };
var GONE_MEMBER = { uid: 'u3', email: 'gus@northgate.example', orgId: ORG, staff: false, claims: { email_verified: true } };
var UNVERIFIED = { uid: 'u4', email: 'max@northgate.example', orgId: ORG, staff: false, claims: { email_verified: false } };
var COLLEAGUE = { uid: 'u5', email: 'casey@northgate.example', orgId: ORG, staff: false, claims: { email_verified: true } };
var UNVERIFIED_ADMIN = { uid: 'u6', email: 'ada@northgate.example', orgId: ORG, staff: false, claims: {} };
var STAFF = { uid: 's1', email: 'ops@clearsky-usa.com', orgId: 'clearsky-usa.com', staff: true, claims: { email_verified: true } };
var OUTSIDER = { uid: 'o1', email: 'pat@elsewhere.example', orgId: OTHER, staff: false, claims: { email_verified: true } };
var MAILBOX = { uid: 'g1', email: 'someone@gmail.com', orgId: 'gmail.com', staff: false, claims: { email_verified: true } };
var HOST_EMAIL = 'dana@harborcold.example';
var SIGNERS = { developer: { name: 'Riley Stone', title: 'Managing Member', email: 'riley@northgate.example' }, host: { name: 'Dana Ruiz', title: 'Owner', email: HOST_EMAIL } };

function drawing() {
  var d = D.create(); d.address = '29 W Main St, Mesa, AZ 85201';
  d.entities.push({ id: 'lot', type: 'polygon', layer: 'site', closed: true, pts: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }], label: 'Parcel 138-45-001', parcel: { apn: '138-45-001', acres: 2.75, source: 'county' } });
  d.entities.push({ id: 'b1', type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 1', x: 100, y: 100, w: 28, h: 10, rot: 0, kw: 500, kwh: 1000, mfr: 'Acme', model: 'Cube 1000', pad: { on: true } });
  d.entities.push({ id: 'b2', type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 2', x: 100, y: 130, w: 28, h: 10, rot: 0, kw: 500, kwh: 1000, mfr: 'Acme', model: 'Cube 1000' });
  var st = D.createState(d); D.guard(st, ['b1', 'b2'], {});
  return st.doc;
}
function projectDoc(org, extra) { return Object.assign({ name: 'Mesa cold store', address: '29 W Main St, Mesa, AZ 85201', orgId: org, editor: 'v2', editorV2: D.serialize(drawing()), updatedAt: 1 }, extra || {}); }
function reset() {
  DB = new F.DB(); DB.serial = true; SENT = []; MAIL_FAIL = null; CALLER = REP;
  process.env.MAIL_USER = 'support@clearsky-usa.com';
  DB.seed('omega_orgs/' + ORG, { name: 'Northgate', slug: 'northgate', status: 'active', vertical: 'developer', domains: ['northgate.clearskyomega.com'], colors: { primary: '#1f4e79' }, exportBrand: { tagline: 'Storage where the grid needs it' }, company: COMPANY });
  DB.seed('omega_orgs/' + ORG + '/billing/current', { tier: 'standard', toolOverrides: { siteplantrial: true } });
  DB.seed('omega_orgs/' + ORG + '/members/u1', { role: 'admin', status: 'active', name: 'Riley Stone' });
  DB.seed('omega_orgs/' + ORG + '/members/u2', { role: 'viewer', status: 'active' });
  DB.seed('omega_orgs/' + ORG + '/members/u3', { role: 'member', status: 'disabled' });
  DB.seed('omega_orgs/' + ORG + '/members/u4', { role: 'member', status: 'active' });
  DB.seed('omega_orgs/' + ORG + '/members/u5', { role: 'member', status: 'active', name: 'Casey Lane' });
  DB.seed('omega_orgs/' + ORG + '/members/u6', { role: 'admin', status: 'active', name: 'Ada Admin' });
  DB.seed('omega_orgs/' + OTHER, { name: 'Elsewhere', slug: 'elsewhere', status: 'active' });
  DB.seed('omega_orgs/' + OTHER + '/billing/current', { tier: 'standard' });
  DB.seed('projects/p1', projectDoc(ORG));
  DB.seed('projects/p2', projectDoc(ORG, { name: 'Tempe depot', address: '900 S Mill Ave, Tempe, AZ 85281', editorV2: null }));
  DB.seed('projects/px', projectDoc(OTHER));
  DB.seed('projects/pnone', projectDoc(ORG, { orgId: '' }));
  DB.seed('projects/pg', projectDoc('gmail.com'));
}
var IP = 0;
function req(method, body, query) { return { method: method, headers: { 'x-forwarded-for': '10.0.0.' + (++IP % 250), 'user-agent': 'TestBrowser/1' }, body: body || {}, query: query || {} }; }
var HEADERS = {};
var RES = { setHeader: function (k, v) { HEADERS[k] = v; } };
function post(body, who) { CALLER = who === undefined ? REP : who; return api(req('POST', body), RES); }
function get(query, who) { CALLER = who === undefined ? REP : who; return api(req('GET', null, query), RES); }
function pub(body) { CALLER = null; return api(req('POST', body), RES); }
function view(id, key) { CALLER = null; return api(req('GET', null, { id: id, key: key }), RES); }
function keyOf(url) { return /key=([a-f0-9]{48})$/.exec(url)[1]; }
function urlIn(msg) { return /https:\/\/[a-z0-9.-]+\/agreement\?id=sha-[a-f0-9]{16}&key=[a-f0-9]{48}/.exec(msg.text)[0]; }
var SID = 0; function sid() { return 'send-test-' + (++SID); }
function rec(id) { return DB.data.get('site_host_agreements/' + id); }
function stored() { var out = []; DB.data.forEach(function (v, k) { if (/^site_host_agreements\/[^/]+$/.test(k)) out.push(v); }); return out; }
function audits(action) { var out = []; DB.data.forEach(function (v, k) { if (/^omega_audit\//.test(k) && v.action === action) out.push(v); }); return out; }

function full(extra) {
  return Object.assign({
    'dev.name': DEV_NAME, 'dev.short': 'Northgate', 'dev.entityState': 'Delaware', 'dev.entityType': 'limited liability company', 'dev.attn': 'Riley Stone',
    'dev.email': 'notices@northgate.example', 'dev.phone': '(555) 010-0100', 'dev.website': 'www.northgate.example', 'dev.street': '100 Harbor Way, Suite 4', 'dev.cityStateZip': 'Wilmington, DE 19801',
    'host.name': 'Harbor Cold Storage LLC, an Arizona limited liability company', 'host.attn': 'Dana Ruiz', 'host.street': '29 W Main St', 'host.cityStateZip': 'Mesa, AZ 85201',
    'host.email': 'office@harborcold.example', 'host.phone': '(555) 010-0111',
    'effectiveDate': '2027-01-15', 'term.option': '1', 'property.address': '29 W Main St', 'property.cityStateZip': 'Mesa, AZ 85201', 'property.apn': '138-45-001', 'config.ftm': true,
    'bess.mw': 1, 'bess.mwh': 2, 'bess.count': 2, 'bess.model': 'Acme Cube 1000', 'site.sqft': 3200, 'utility.provider': 'Salt River Project', 'utility.poi': '12.47 kV pad-mount at the north lot line',
    'rent.rate': 4.5, 'rent.escalationPct': 2, 'legal.cap': 2500, 'law.state': 'Arizona', 'law.venue': 'Maricopa County, Arizona', 'law.mediation': 'Phoenix, Arizona'
  }, extra || {});
}
function saveBody(extra) { return Object.assign({ action: 'save', projectId: 'p1', fields: full(), signers: JSON.parse(JSON.stringify(SIGNERS)) }, extra || {}); }
function sig(view, extra) { return Object.assign({ name: view.you.name, title: view.you.title, signature: view.you.name, consent: true, contentHash: view.fingerprint }, extra || {}); }
/* save, then send as links: the id and both signers' keys */
async function out(extra, who) {
  var s = await post(saveBody(extra), who), sent = await post({ action: 'send', id: s.agreement.id, sendId: sid(), deliver: 'link' }, who);
  return { id: s.agreement.id, fingerprint: sent.agreement.fingerprint, dev: keyOf(sent.links[0].url), host: keyOf(sent.links[1].url), sent: sent };
}

async function run() {
  /* ══ 1 · what is already known ══ */
  reset();
  await refused(function () { return get({ projectId: 'p1' }, null); }, 401, /bearer/, 'signed out');
  var first = await get({ projectId: 'p1' });
  eq(HEADERS['Cache-Control'], 'no-store', 'never cached');
  eq(HEADERS['Referrer-Policy'], 'no-referrer');
  eq([first.ok, first.agreement, first.project], [true, null, { id: 'p1', name: 'Mesa cold store' }], 'no agreement yet');
  eq([first.prefill.fields['dev.name'], first.prefill.sources['dev.name']], [DEV_NAME, 'from your company record'], 'the developer is the workspace\u2019s own company');
  eq([first.prefill.fields['dev.email'], first.prefill.fields['dev.street'], first.prefill.fields['dev.cityStateZip']], ['notices@northgate.example', '100 Harbor Way, Suite 4', 'Wilmington, DE 19801']);
  eq([first.prefill.fields['dev.tagline'], first.prefill.sources['dev.tagline']], ['Storage where the grid needs it', 'from your workspace record']);
  eq([first.prefill.fields['property.address'], first.prefill.fields['property.apn'], first.prefill.fields['bess.mw'], first.prefill.fields['bess.mwh'], first.prefill.fields['bess.count'], first.prefill.fields['bess.model']], ['29 W Main St', '138-45-001', 1, 2, 2, 'Acme Cube 1000'], 'the site and the system come off the drawing');
  eq(first.prefill.sources['site.sqft'], 'from the drawing: the fenced yard');
  ok(first.prefill.hasDrawing && first.prefill.hasPlan && !('host.name' in first.prefill.fields), 'the Site Host is never guessed');
  eq([first.schema.fields.length, first.schema.groups.length, first.terms.length], [S.FIELDS.length, 8, 91], 'the form: its blanks and every clause that can be changed');
  eq(first.seller, { name: 'Northgate', whiteLabel: false, canEmail: true, emailNote: '' });
  eq(first.you, { email: 'riley@northgate.example', verified: true, canWrite: true });
  ok(!JSON.stringify(first.schema).match(/bank|routing|account number/i), 'no blank of the form is a bank detail');

  /* ══ 2 · who may ══ */
  await refused(function () { return get({ projectId: 'p1' }, OUTSIDER); }, 403, /own workspace/, 'another workspace');
  await refused(function () { return get({ projectId: 'px' }, OUTSIDER); }, 403, /Omega Maximus is not on this workspace's plan\. Opt in on the Modules page\./, 'a workspace without Omega Maximus');
  await refused(function () { return post({ action: 'preview', projectId: 'px', fields: {} }, OUTSIDER); }, 403, /Omega Maximus/, 'nor a preview');
  await refused(function () { return post({ action: 'save', projectId: 'px', fields: {} }, OUTSIDER); }, 403, /Omega Maximus/, 'nor a draft');
  eq(stored().length, 0, 'nothing was made');
  await refused(function () { return get({ projectId: 'p1' }, UNVERIFIED); }, 403, /Verify your email/, 'an unverified member');
  ok((await get({ projectId: 'p1' }, UNVERIFIED_ADMIN)).ok, 'an administrator of an active client opens it without the email link');
  await refused(function () { return get({ projectId: 'p1' }, GONE_MEMBER); }, 403, /not active/, 'a disabled member');
  var asViewer = await get({ projectId: 'p1' }, VIEWER);
  eq(asViewer.you.canWrite, false, 'a viewer reads');
  await refused(function () { return post(saveBody(), VIEWER); }, 403, /viewer cannot change/, 'and changes nothing');
  await refused(function () { return get({ projectId: 'pg' }, MAILBOX); }, 403, /company workspace/, 'a public mailbox domain is never a workspace');
  await refused(function () { return get({ projectId: 'nope' }); }, 404, /Save the drawing/, 'a project that is not saved');
  await refused(function () { return get({ projectId: 'pnone' }, STAFF); }, 409, /no workspace on its record/, 'a project with no workspace');
  await refused(function () { return get({ projectId: '../x' }); }, 400, /projectId/, 'a project id that is not one');
  await refused(function () { return get({}); }, 400, /projectId, id or list/, 'a GET that asks for nothing');
  await refused(function () { CALLER = REP; return api({ method: 'PUT', headers: {}, body: {} }, RES); }, 405, /GET or POST/, 'another method');
  await refused(function () { return post({ action: 'delete', id: 'x' }); }, 400, /action must be one of/, 'an action that does not exist');
  DB.seed('omega_orgs/' + ORG + '/billing/current', { tier: 'standard' });
  await refused(function () { return get({ projectId: 'p1' }); }, 403, /Omega Maximus is not on this workspace's plan/, 'the add-on gone, the door shuts');
  DB.seed('omega_orgs/' + ORG + '/billing/current', { packaged: true, packagingState: 'paid', modules: ['lite'], accessUntil: NOW + 30 * 86400000, pricebookVersion: require('../api/_lib/pricebook').VERSION });
  await refused(function () { return get({ projectId: 'p1' }); }, 403, /Omega Maximus is not in this workspace's package/, 'a package without the module');
  DB.seed('omega_orgs/' + ORG + '/billing/current', { tier: 'standard', toolOverrides: { siteplantrial: true } });
  ok((await get({ projectId: 'px' }, STAFF)).ok, 'ClearSky staff pass the plan');

  /* ══ 3 · preview ══ */
  var pv = await post({ action: 'preview', projectId: 'p1', fields: full(), signers: SIGNERS, clauses: { '19': 'Neither Party publishes anything about this Agreement.' } });
  eq([pv.ok, pv.preview.preview, pv.preview.status, pv.preview.blanks, pv.preview.changed.map(function (c) { return c.ref; })], [true, true, 'draft', [], ['19']], 'a preview: the document as it would read');
  eq(pv.preview.document.sections[18].clauses[0], { id: '19', lead: '', text: 'Neither Party publishes anything about this Agreement.', changed: true });
  ok(pv.preview.plan && pv.preview.plan.units.length === 2 && pv.preview.plan.lot.length === 8, 'with the plan off the saved drawing');
  ok(DOC.body(pv.preview).indexOf('data-section="24"') > 0, 'and it renders');
  eq(stored().length, 0, 'a preview stores nothing');
  /* the Word file (Tommy, 2027-01-01): the same words, editable, and stored nowhere */
  var wd = await post({ action: 'word', projectId: 'p1', fields: full(), signers: SIGNERS, clauses: { '19': 'Neither Party publishes anything about this Agreement.' } });
  var JZ = require('../vendor/screening-jszip.min.js'), zip = await JZ.loadAsync(Buffer.from(wd.docx, 'base64')), xml = await zip.file('word/document.xml').async('string');
  var words = function (x) { return x.replace(/<w:br\/>/g, ' ').replace(/<\/w:p>/g, ' ').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' '); }, W = words(xml);
  ok(/^Site Host Agreement - .* - DRAFT\.docx$/.test(wd.name), 'named for the property, and a draft');
  var want = []; pv.preview.document.sections.forEach(function (x) { want.push(x.title); x.clauses.forEach(function (c) { want.push((c.lead || '') + c.text); }); }); pv.preview.document.exhibits.forEach(function (x) { want.push(x.title); x.rows.forEach(function (r) { want.push(r.label, r.text); }); });
  eq(want.filter(function (t) { return W.indexOf(t.replace(/\s+/g, ' ').trim()) < 0; }), [], 'every heading, clause and exhibit row is in the Word file, word for word');
  eq([(xml.match(/<wps:wsp>/g) || []).length >= 3, /w:left w:val="single"/.test(xml), /DRAFT for review/.test(W), stored().length], [true, true, true, 0], 'with the plan, the changed clause marked, called a draft, and nothing stored');
  ok(/w:highlight w:val="yellow"/.test(await (await JZ.loadAsync(Buffer.from((await post({ action: 'word', projectId: 'p1' })).docx, 'base64'))).file('word/document.xml').async('string')), 'what is not filled in is highlighted');
  await refused(function () { return post({ action: 'word', projectId: 'px', fields: {} }, OUTSIDER); }, 403, /Omega Maximus/, 'and the same gate');
  var bare = await post({ action: 'preview', projectId: 'p1' });
  ok(bare.preview.blanks.length > 20 && bare.preview.plan, 'an empty preview lists its blanks');
  eq((await post({ action: 'preview', projectId: 'p1', includePlan: false })).preview.plan, null, 'the plan can be left out');
  await refused(function () { return post({ action: 'preview', projectId: 'p1', fields: full(), plan: { v: 1, units: [] } }); }, 400, /Unsupported field/, 'a plan is never taken from a body');
  await refused(function () { return post({ action: 'preview', projectId: 'p1', bank: { routing: '021000021' } }); }, 400, /Unsupported field/, 'a bank block has no key');
  await refused(function () { return post({ action: 'preview', projectId: 'p1', fields: { 'bank.routing': '021000021' } }); }, 400, /Unsupported field: bank\.routing/, 'nor a routing number among the blanks');
  await refused(function () { return post({ action: 'save', projectId: 'p1', fields: { 'host.accountNumber': '000123456789' } }); }, 400, /Unsupported field/, 'nor an account number');
  await refused(function () { return post({ action: 'preview', projectId: 'p1', clauses: { nope: 'x' } }); }, 400, /Unknown clause/, 'a clause that is not in the form');
  await refused(function () { return post({ action: 'preview', projectId: 'p1', fields: { 'host.email': 'nope' } }); }, 400, /not an email/, 'a field that does not validate');
  await refused(function () { return post({ action: 'preview', projectId: 'p1', status: 'executed' }); }, 400, /Unsupported field/, 'a status is never taken from a body');
  eq(stored().length, 0, 'none of that stored anything');

  /* ══ 4 · save ══ */
  var saved = await post(saveBody()), id = saved.agreement.id, r0 = rec(id);
  ok(S.validId(id) && saved.returnedToDraft === false, 'a draft with its own id');
  eq([r0.status, r0.orgId, r0.projectId, r0.projectName, r0.createdBy.email, r0.createdBy.name, r0.links, r0.sealed], ['draft', ORG, 'p1', 'Mesa cold store', 'riley@northgate.example', 'Riley Stone', null, null]);
  eq([r0.fields.dev.name, r0.fields.host.name, r0.fields.rent.rate, r0.signers.host.email], [DEV_NAME, 'Harbor Cold Storage LLC, an Arizona limited liability company', 4.5, HOST_EMAIL], 'the blanks, as typed');
  ok(r0.plan && r0.plan.units.length === 2 && r0.plan.fences.length === 1, 'the plan is the saved drawing\u2019s');
  eq([saved.agreement.status, saved.agreement.blanks, saved.agreement.derived, saved.agreement.fingerprint], ['draft', [], { 'rent.annual': 14400 }, r0.contentHash]);
  eq((await get({ projectId: 'p1' })).agreement.id, id, 'the project opens on its agreement');
  eq((await get({ id: id })).agreement.fields['host.name'], 'Harbor Cold Storage LLC, an Arizona limited liability company', 'and by id');
  await refused(function () { return get({ id: id }, OUTSIDER); }, 403, /workspace that made this agreement/, 'another workspace cannot open it');
  await refused(function () { return get({ id: 'sha-zz' }); }, 400, /Invalid agreement id/, 'an id that is not one');
  await refused(function () { return get({ id: 'sha-0000000000000000' }); }, 404, /not found/, 'an agreement that does not exist');
  tick(1000);
  var edit = await post(saveBody({ id: id, updatedAt: saved.agreement.updatedAt, fields: full({ 'rent.rate': 5 }) }));
  eq([edit.agreement.id, edit.agreement.derived['rent.annual'], stored().length], [id, 16000, 1], 'an edit is the same agreement');
  ok(edit.agreement.fingerprint !== saved.agreement.fingerprint, 'with a new fingerprint');
  await refused(function () { return post(saveBody({ id: id, updatedAt: saved.agreement.updatedAt })); }, 409, /changed somewhere else/, 'an edit made on a stale copy overwrites nothing');
  /* the drawing changes; the next save carries the new plan */
  var moved = drawing(); moved.entities.filter(function (e) { return e.id === 'b2'; })[0].x = 180;
  DB.seed('projects/p1', projectDoc(ORG, { editorV2: D.serialize(moved) }));
  tick(1000);
  var replan = await post(saveBody({ id: id }));
  ok(replan.agreement.plan.units[1].ring[0] !== r0.plan.units[1].ring[0] && replan.agreement.fingerprint !== saved.agreement.fingerprint, 'the plan follows the saved drawing');
  DB.seed('projects/p1', projectDoc(ORG));
  eq((await post(saveBody({ id: id }))).agreement.fingerprint, saved.agreement.fingerprint, 'the same content again is the same fingerprint');

  /* ══ 5 · send ══ */
  tick();
  var gappy = await post(saveBody({ projectId: 'p2', fields: full({ 'host.phone': '', 'law.venue': '' }), signers: { developer: SIGNERS.developer, host: { name: 'Dana Ruiz', title: '', email: HOST_EMAIL } } }));
  eq(gappy.agreement.blanks.map(function (b) { return b.key; }), ['host.phone', 'law.venue', 'signers.host.title'], 'three blanks');
  ok(gappy.agreement.plan === null, 'a project with no drawing has no plan');
  var noBlank = await refused(function () { return post({ action: 'send', id: gappy.agreement.id, sendId: sid() }); }, 409, /still has 3 blanks: Site Host phone; Venue \(county, state\); Site Host signatory: title\. Fill them in, or tick Send with blanks\./, 'send with blanks is refused and names them');
  ok(noBlank && SENT.length === 0 && rec(gappy.agreement.id).status === 'draft', 'and nothing went out');
  await refused(function () { return post({ action: 'send', id: gappy.agreement.id, sendId: sid(), allowBlanks: 'true' }); }, 409, /still has 3 blanks/, 'allowBlanks is the literal true');
  var withBlanks = await post({ action: 'send', id: gappy.agreement.id, sendId: sid(), allowBlanks: true });
  eq([withBlanks.ok, withBlanks.deliver, withBlanks.links, withBlanks.agreement.status, SENT.length], [true, 'email', null, 'out', 2], 'with allowBlanks it goes, by email');
  eq(audits('site-host-agreement-send')[0].blanks, 3, 'and the audit says how many were blank');
  SENT = [];
  await refused(function () { return post({ action: 'send', id: id }); }, 400, /sendId required/, 'a send needs its id');
  await refused(function () { return post({ action: 'send', id: id, sendId: sid(), deliver: 'fax' }); }, 400, /email or link/, 'email or link');
  await refused(function () { return post({ action: 'send', id: id, sendId: sid() }, VIEWER); }, 403, /viewer cannot/, 'a viewer does not send');
  await refused(function () { return post({ action: 'send', id: id, sendId: sid() }, OUTSIDER); }, 403, /workspace that made/, 'nor another workspace');
  var S1 = sid(), sent = await post({ action: 'send', id: id, sendId: S1, message: 'Dana, as discussed on Tuesday.\nRiley' }), r1 = rec(id);
  eq([sent.ok, sent.deliver, sent.links, sent.warning, sent.agreement.status, sent.agreement.sealed, sent.agreement.intact], [true, 'email', null, null, 'out', true, true], 'sent');
  eq(SENT.map(function (m) { return m.to; }), ['riley@northgate.example', HOST_EMAIL], 'each signer is mailed');
  var devUrl = urlIn(SENT[0]), hostUrl = urlIn(SENT[1]), devKey = keyOf(devUrl), hostKey = keyOf(hostUrl);
  ok(devKey !== hostKey && devUrl.indexOf('https://silmarillion.clearskyomega.com/agreement?id=' + id + '&key=') === 0, 'their OWN link, on the host people are sent to');
  ok(SENT[1].html.indexOf(devKey) < 0 && SENT[0].html.indexOf(hostKey) < 0 && SENT[1].text.indexOf(devKey) < 0, 'never the other signer\u2019s');
  eq([SENT[1].replyTo, SENT[1].subject], ['riley@northgate.example', 'Northgate: Site Host Agreement for your signature \u2014 29 W Main St, Mesa, AZ 85201'], 'a reply goes to the person who sent it');
  ok(SENT[1].html.indexOf('Dana, as discussed on Tuesday.<br>Riley') > 0 && SENT[1].html.indexOf('Review and sign') > 0 && SENT[1].html.indexOf(r1.contentHash.slice(0, 16)) > 0, 'the note, the button and the fingerprint');
  ok(SENT[1].html.indexOf('ClearSky') < 0 || SENT[1].html.indexOf('Prepared with') > 0, 'under the seller\u2019s name');
  var raw = JSON.stringify(r1);
  ok(raw.indexOf(devKey) < 0 && raw.indexOf(hostKey) < 0 && JSON.stringify(sent).indexOf(hostKey) < 0, 'no key is stored, or handed back when it was mailed');
  eq([r1.links.host.keyHash, r1.links.developer.keyHash], [S.hashKey(hostKey), S.hashKey(devKey)], 'only its sha256');
  eq(DB.data.get('site_host_agreements/' + id + '/sends/' + S1).state, 'sent');
  eq([DB.data.get('omega_orgs/' + ORG + '/agreement_counters/a-' + id + '-' + day()).count, DB.data.get('omega_orgs/' + ORG + '/agreement_counters/send-' + day()).count], [1, 2], 'counted, for the agreement and the workspace');
  var again = await post({ action: 'send', id: id, sendId: S1 });
  eq([again.repeat, again.links, SENT.length, rec(id).sendCount], [true, null, 2, 1], 'the same sendId again sends nothing');
  ok(S.roleOfKey(rec(id), hostKey), 'and the links still open');
  /* Exhibit C in what was sealed: lines, whatever was typed anywhere */
  var sealedDoc = JSON.parse(r1.sealed).document, exC = sealedDoc.exhibits[2];
  ok(exC.rows.every(function (row) { return row.text.replace(/[_\s|:]|Name|Title|Date|\u2610|Business Checking|Business Savings/g, '') === ''; }), 'Exhibit C went out as lines to complete by hand');
  ok(/Bank details are not collected, transmitted or stored through this platform/.test(exC.platformNote), 'and says so');
  ok(Object.keys(r1.fields).every(function (k) { return ['dev', 'host', 'effectiveDate', 'term', 'property', 'config', 'bess', 'site', 'tech', 'utility', 'compute', 'fiber', 'rent', 'benchmark', 'perf', 'btm', 'legal', 'law', 'easement'].indexOf(k) >= 0; }), 'what is stored is the form\u2019s own blanks and nothing else');

  /* ══ 6 · the public view ══ */
  var hv = await view(id, hostKey), a = hv.agreement;
  eq(HEADERS['Cache-Control'], 'no-store', 'a public answer is never cached');
  eq([a.id, a.status, a.fingerprint, a.you], [id, 'out', r1.contentHash, { role: 'host', roleLabel: 'Site Host', name: 'Dana Ruiz', title: 'Owner', signed: false, canSign: true }], 'the Site Host opens it with no sign-in');
  eq(a.seller, { name: 'Northgate', accent: '#1F4E79', attribution: 'Prepared with ClearSky-OMEGA' }, 'under the seller\u2019s name and colour');
  eq(a.document, sealedDoc, 'and reads the sealed text');
  var at = JSON.stringify(hv);
  ['keyHash', 'copyHash', 'ipHash', '"events"', '"links"', '"sealed"', devKey, hostKey, r1.links.developer.keyHash, r1.links.host.keyHash, 'riley@northgate.example', '"orgId"', '"createdBy"'].forEach(function (w) { assert.ok(at.indexOf(w) < 0, 'the public view never carries ' + w); });
  count++;
  eq([rec(id).links.host.viewedAt, rec(id).links.developer.viewedAt], [NOW, null], 'the first view is recorded');
  var seenAt = NOW; tick(5000);
  await view(id, hostKey);
  eq(rec(id).links.host.viewedAt, seenAt, 'once');
  eq((await get({ id: id })).agreement.links.map(function (l) { return [l.role, l.viewedAt]; }), [['developer', null], ['host', seenAt]], 'the sender sees who has opened it');
  ok(DOC.body(a).indexOf('>FOR SIGNATURE<') > 0, 'it reads FOR SIGNATURE');
  var GONE = /no longer active\. Ask the sender for a new one/;
  await refused(function () { return view(id, S.token()); }, 404, GONE, 'a key that is not this agreement\u2019s');
  await refused(function () { return view(id, 'abc'); }, 404, GONE, 'a key that is not a key');
  await refused(function () { return view(id, hostKey.toUpperCase()); }, 404, GONE, 'a key in capitals');
  await refused(function () { return view('sha-0000000000000000', hostKey); }, 404, GONE, 'the right key on another id');
  await refused(function () { return view(gappy.agreement.id, hostKey); }, 404, GONE, 'the right key on another agreement');
  await refused(function () { return view('../' + id, hostKey); }, 404, GONE, 'an id that is not an id');

  /* ══ 7 · signing ══ */
  await refused(function () { return pub({ action: 'sign', id: id, key: hostKey, name: 'Dana Ruiz', title: 'Owner', signature: 'Dana Ruiz', consent: 'yes', contentHash: a.fingerprint }); }, 400, /Tick the box to agree to sign/, 'no consent, no signature');
  await refused(function () { return pub({ action: 'sign', id: id, key: hostKey, name: 'Dana Ruiz', title: 'Owner', signature: 'Dana Ruiz', contentHash: a.fingerprint }); }, 400, /agree to sign/, 'consent left out');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: hostKey }, sig(a, { signature: ' ' }))); }, 400, /Type your signature/, 'no typed signature');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: hostKey }, sig(a, { contentHash: edit.agreement.fingerprint }))); }, 409, /changed after you opened it\. Reload the page and read it again/, 'a fingerprint that is no longer this document\u2019s');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: S.token() }, sig(a))); }, 404, GONE, 'a wrong key signs nothing');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: hostKey, role: 'developer' }, sig(a))); }, 400, /Unsupported field/, 'a signer cannot name a role');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: hostKey, bankAccount: '123' }, sig(a))); }, 400, /Unsupported field/, 'or send anything else');
  eq(rec(id).signatures, { developer: null, host: null }, 'nothing was signed');
  SENT = [];
  var signed = await pub(Object.assign({ action: 'sign', id: id, key: hostKey }, sig(a, { signature: 'Dana M. Ruiz' }))), r2 = rec(id);
  eq([signed.ok, signed.warning, signed.agreement.status, signed.agreement.you.signed, signed.agreement.you.canSign], [true, null, 'out', true, false], 'the Site Host signs');
  eq(Object.keys(r2.signatures.host).sort(), ['at', 'consent', 'contentHash', 'email', 'ipHash', 'name', 'signature', 'title', 'uid', 'userAgent', 'via'], 'what a signature records');
  eq([r2.signatures.host.name, r2.signatures.host.title, r2.signatures.host.signature, r2.signatures.host.consent, r2.signatures.host.at, r2.signatures.host.userAgent, r2.signatures.host.contentHash, r2.signatures.host.via, r2.signatures.host.email],
    ['Dana Ruiz', 'Owner', 'Dana M. Ruiz', true, NOW, 'TestBrowser/1', r1.contentHash, 'link', HOST_EMAIL]);
  ok(/^[a-f0-9]{32}$/.test(r2.signatures.host.ipHash) && raw.indexOf('10.0.0.') < 0 && JSON.stringify(r2).indexOf('10.0.0.') < 0, 'the address is kept only as a hash');
  ok(JSON.stringify(signed).indexOf(r2.signatures.host.ipHash) < 0, 'and is never handed back');
  eq(SENT.map(function (m) { return [m.to, m.subject]; }), [['riley@northgate.example', 'Signed by the Site Host: Site Host Agreement \u2014 29 W Main St, Mesa, AZ 85201']], 'the sender hears');
  eq(audits('site-host-agreement-sign').map(function (x) { return [x.role, x.via, x.by, x.fingerprint]; }), [['host', 'link', HOST_EMAIL, r1.contentHash]]);
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: hostKey }, sig(a))); }, 409, /already signed for the Site Host/, 'nobody signs twice');
  await refused(function () { return pub({ action: 'decline', id: id, key: hostKey, reason: 'Second thoughts.' }); }, 409, /already signed/, 'or declines after signing');
  var devSees = (await view(id, devKey)).agreement;
  eq([devSees.you.role, devSees.you.canSign, devSees.signatures.host, devSees.parties[1].signedAt], ['developer', true, { name: 'Dana Ruiz', title: 'Owner', signature: 'Dana M. Ruiz', at: r2.signatures.host.at }, r2.signatures.host.at], 'the developer\u2019s signatory sees that the Site Host has signed, and nothing else about them');
  ok(JSON.stringify(devSees).indexOf(HOST_EMAIL) < 0 && JSON.stringify(devSees).indexOf('TestBrowser') < 0, 'not their address or their browser');
  /* the developer signs from inside the editor: that person's own verified account */
  var mine = (await get({ id: id })).agreement;
  var devSig = { action: 'sign-developer', id: id, name: 'Riley Stone', title: 'Managing Member', signature: 'Riley Stone', consent: true, contentHash: mine.fingerprint };
  await refused(function () { return post(devSig, COLLEAGUE); }, 403, /Only riley@northgate\.example, the developer\u2019s signatory named on this agreement, signs it here/, 'a colleague does not sign for the signatory');
  await refused(function () { return post(devSig, STAFF); }, 403, /Only riley@northgate\.example/, 'nor ClearSky staff');
  await refused(function () { return post(devSig, Object.assign({}, REP, { claims: {} })); }, 403, /Verify your email address before signing/, 'nor an address nobody proved');
  await refused(function () { return post(devSig, VIEWER); }, 403, /viewer cannot/, 'nor a viewer');
  await refused(function () { return post(Object.assign({}, devSig, { consent: false })); }, 400, /agree to sign/, 'consent inside the editor too');
  await refused(function () { return post(Object.assign({}, devSig, { contentHash: edit.agreement.fingerprint })); }, 409, /changed after you opened it/, 'and the current fingerprint');
  SENT = []; tick(2000);
  var done = await post(devSig), r3 = rec(id);

  /* ══ 8 · executed ══ */
  eq([done.ok, done.warning, done.agreement.status, done.agreement.executedAt, r3.status], [true, null, 'executed', NOW, 'executed'], 'the last signature executes it');
  eq([r3.signatures.developer.via, r3.signatures.developer.uid, r3.signatures.developer.email, r3.signatures.developer.signature], ['workspace', 'u1', 'riley@northgate.example', 'Riley Stone']);
  var cert = done.agreement.certificate;
  eq([cert.id, cert.fingerprint, cert.algorithm, cert.executedAt], [id, r1.contentHash, 'SHA-256', NOW], 'the certificate: the document\u2019s fingerprint');
  eq(cert.signers.map(function (s) { return [s.roleLabel, s.party, s.name, s.title, s.email, s.via]; }), [
    ['Developer', DEV_NAME, 'Riley Stone', 'Managing Member', 'riley@northgate.example', 'Signed in to the developer\'s workspace'],
    ['Site Host', 'Harbor Cold Storage LLC, an Arizona limited liability company', 'Dana Ruiz', 'Owner', HOST_EMAIL, 'The link emailed to this address']], 'who signed, as whom and how');
  ok(JSON.stringify(cert).indexOf('ipHash') < 0 && JSON.stringify(done).indexOf(r3.signatures.host.ipHash) < 0, 'never an ip hash');
  eq(SENT.map(function (m) { return [m.to, m.subject]; }), [['riley@northgate.example', 'Northgate: Site Host Agreement signed by both parties \u2014 29 W Main St, Mesa, AZ 85201'], [HOST_EMAIL, 'Northgate: Site Host Agreement signed by both parties \u2014 29 W Main St, Mesa, AZ 85201']], 'each party is mailed a link to the executed copy');
  var copyHost = keyOf(urlIn(SENT[1])), copyDev = keyOf(urlIn(SENT[0]));
  ok(copyHost !== hostKey && copyHost !== copyDev && JSON.stringify(r3).indexOf(copyHost) < 0 && r3.links.host.copyHash === S.hashKey(copyHost), 'a new key, stored as a hash');
  ok(SENT[1].html.indexOf(r1.contentHash) > 0, 'with the fingerprint');
  var copy = (await view(id, copyHost)).agreement;
  eq([copy.status, copy.you.canSign, copy.you.signed, copy.certificate.fingerprint, copy.document], ['executed', false, true, r1.contentHash, sealedDoc], 'it opens the executed copy: the same text that was sent');
  var copyHtml = DOC.body(copy);
  ok(copyHtml.indexOf('data-certificate="1"') > 0 && copyHtml.indexOf('sha-marked') < 0 && (copyHtml.match(/sha-script/g) || []).length === 2 && copyHtml.indexOf('Dana M. Ruiz') > 0, 'with both signatures and the certificate, no watermark');
  eq((await view(id, hostKey)).agreement.status, 'executed', 'the link that was signed from opens it too');
  eq([rec(id).links.host.viewedAt, rec(id).updatedAt], [seenAt, r3.updatedAt], 'and a view of the executed copy changes nothing');
  var standing = JSON.stringify(rec(id));
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: copyHost }, sig(a))); }, 403, /opens the signed copy only/, 'a copy link signs nothing');
  await refused(function () { return pub({ action: 'decline', id: id, key: copyHost, reason: 'No thanks.' }); }, 403, /signed copy only/, 'and declines nothing');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: id, key: devKey }, sig(devSees))); }, 409, /already signed by both/, 'an executed agreement is not signed again');
  await refused(function () { return post(saveBody({ id: id })); }, 409, /signed by both parties and cannot be changed/, 'or edited');
  await refused(function () { return post({ action: 'void', id: id, reason: 'oops' }); }, 409, /cannot be voided here/, 'or voided');
  await refused(function () { return post({ action: 'send', id: id, sendId: sid() }); }, 409, /already signed by both parties/, 'or sent again');
  eq(JSON.stringify(rec(id)), standing, 'the record stands, byte for byte');
  eq(S.sha256(rec(id).sealed), rec(id).contentHash, 'and still matches its fingerprint');

  /* ══ 9 · an edit after a send ══ */
  tick();
  var o = await out({ projectId: 'p2' });
  eq(o.sent.links.map(function (l) { return [l.role, l.roleLabel, l.email]; }), [['developer', 'Developer', 'riley@northgate.example'], ['host', 'Site Host', HOST_EMAIL]], 'sent as links: each signer\u2019s, to share by hand');
  ok(JSON.stringify(rec(o.id)).indexOf(o.host) < 0, 'shown once, never stored');
  var hostView = (await view(o.id, o.host)).agreement;
  var signedHost = await pub(Object.assign({ action: 'sign', id: o.id, key: o.host }, sig(hostView)));
  eq(signedHost.agreement.you.signed, true);
  tick(1000);
  var reopened = await post(saveBody({ projectId: 'p2', id: o.id, fields: full({ 'rent.rate': 6.25 }) })), r4 = rec(o.id);
  eq([reopened.returnedToDraft, reopened.agreement.status, r4.links, r4.sealed, r4.signatures], [true, 'draft', null, null, { developer: null, host: null }], 'an edit after a send: a draft again, the signature gone');
  eq(audits('site-host-agreement-reopened').map(function (x) { return [x.agreementId, x.was]; }), [[o.id, 'out']]);
  await refused(function () { return view(o.id, o.host); }, 404, GONE, 'the link that was shared is dead');
  await refused(function () { return view(o.id, o.dev); }, 404, GONE, 'both of them');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: o.id, key: o.host }, sig(hostView))); }, 404, GONE, 'and signs nothing');
  var o2 = await post({ action: 'send', id: o.id, sendId: sid(), deliver: 'link' }), newHost = keyOf(o2.links[1].url);
  var fresh = (await view(o.id, newHost)).agreement;
  ok(fresh.fingerprint !== hostView.fingerprint && fresh.you.signed === false && fresh.document.exhibits[1].rows[7].text.indexOf('$6.25 per sq. ft.') === 0, 'the new link opens the new text, unsigned');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: o.id, key: newHost }, sig(hostView))); }, 409, /changed after you opened it/, 'a signature made on the old text is refused');
  /* sent again while out: the old link dies, a signature already made is kept */
  await pub(Object.assign({ action: 'sign', id: o.id, key: newHost }, sig(fresh)));
  tick(1000);
  var o3 = await post({ action: 'send', id: o.id, sendId: sid(), deliver: 'link' }), newerHost = keyOf(o3.links[1].url);
  await refused(function () { return view(o.id, newHost); }, 404, GONE, 'an old key after a new send');
  eq([(await view(o.id, newerHost)).agreement.you.signed, rec(o.id).sendCount, o3.agreement.fingerprint], [true, 3, fresh.fingerprint], 'the same document, the signature kept');

  /* ══ 10 · decline, void ══ */
  SENT = [];
  var declinedBy = keyOf(o3.links[0].url);
  await refused(function () { return pub({ action: 'decline', id: o.id, key: declinedBy, reason: '' }); }, 400, /why/i, 'a decline says why');
  var dec = await pub({ action: 'decline', id: o.id, key: declinedBy, reason: 'Our board wants a shorter term.' });
  eq([dec.agreement.status, dec.agreement.declined.roleLabel, rec(o.id).declined.reason, rec(o.id).status], ['declined', 'Developer', 'Our board wants a shorter term.', 'declined']);
  eq(SENT.map(function (m) { return m.subject; }), ['Declined by the Developer: Site Host Agreement \u2014 29 W Main St, Mesa, AZ 85201'], 'the sender hears');
  eq((await get({ id: o.id })).agreement.declined.reason, 'Our board wants a shorter term.', 'and reads why');
  ok(!('reason' in (await view(o.id, newerHost)).agreement.declined), 'the other signer sees that it was declined, not the words');
  await refused(function () { return pub(Object.assign({ action: 'sign', id: o.id, key: newerHost }, sig(fresh))); }, 409, /declined and cannot be signed/, 'a declined agreement is not signed');
  await refused(function () { return post({ action: 'send', id: o.id, sendId: sid() }); }, 409, /declined; save it again to reopen it/, 'nor sent as it stands');
  await refused(function () { return post({ action: 'void', id: o.id, reason: 'x' }, VIEWER); }, 403, /viewer cannot/, 'a viewer does not void');
  var voided = await post({ action: 'void', id: o.id, reason: 'Deal off.' });
  eq([voided.agreement.status, voided.agreement.voided.reason, rec(o.id).links], ['voided', 'Deal off.', null]);
  await refused(function () { return view(o.id, newerHost); }, 404, GONE, 'a voided agreement\u2019s link opens nothing');
  await refused(function () { return post(saveBody({ projectId: 'p2', id: o.id })); }, 409, /voided and cannot be changed/, 'and it stays voided');
  eq((await get({ projectId: 'p2' })).agreement.id, gappy.agreement.id, 'the project opens on its live agreement, not the voided one');

  /* ══ 11 · the limits ══ */
  reset(); tick(86400000);
  var lim = await post(saveBody()), n;
  for (n = 0; n < 5; n++) { tick(1000); await post({ action: 'send', id: lim.agreement.id, sendId: sid(), deliver: 'link' }); }
  await refused(function () { return post({ action: 'send', id: lim.agreement.id, sendId: sid(), deliver: 'link' }); }, 429, /sent 5 times today; try again tomorrow/, 'five sends an agreement a day');
  ok((await post({ action: 'send', id: lim.agreement.id, sendId: sid(), deliver: 'link' }, STAFF)).ok, 'staff are not counted out');
  eq(api._limits, { PER_AGREEMENT_DAY: 5, PER_ORG_DAY: 50 });
  var lim2 = await post(saveBody({ projectId: 'p2' }));
  DB.seed('omega_orgs/' + ORG + '/agreement_counters/send-' + day(), { count: 50, day: day() });
  await refused(function () { return post({ action: 'send', id: lim2.agreement.id, sendId: sid(), deliver: 'link' }); }, 429, /workspace has sent 50 agreements today/, 'fifty a workspace a day');
  eq(rec(lim2.agreement.id).status, 'draft', 'and the agreement is still a draft');
  tick(86400000);
  ok((await post({ action: 'send', id: lim2.agreement.id, sendId: sid(), deliver: 'link' })).ok, 'tomorrow it goes');

  /* ══ 12 · mail ══ */
  reset(); tick(86400000);
  var m1 = await post(saveBody()), MS = sid();
  MAIL_FAIL = HOST_EMAIL;
  await refused(function () { return post({ action: 'send', id: m1.agreement.id, sendId: MS }); }, 502, /email to dana@harborcold\.example could not be sent \(smtp down\)\. Nothing is out for signature/, 'a mail that fails');
  eq([rec(m1.agreement.id).status, rec(m1.agreement.id).links, DB.data.get('site_host_agreements/' + m1.agreement.id + '/sends/' + MS).state], ['draft', null, 'failed'], 'puts the agreement back as it was');
  var half = SENT.filter(function (m) { return m.to === 'riley@northgate.example'; });
  eq(half.length, 1, 'one signer had been mailed');
  await refused(function () { return view(m1.agreement.id, keyOf(urlIn(half[0]))); }, 404, /no longer active/, 'and that link opens nothing');
  MAIL_FAIL = null; SENT = []; tick();
  var m2 = await post({ action: 'send', id: m1.agreement.id, sendId: MS });
  eq([m2.ok, m2.repeat, SENT.length, rec(m1.agreement.id).status], [true, undefined, 2, 'out'], 'the same send, tried again, goes');
  /* executed while mail is down: signed all the same, with a warning */
  var mk = { dev: keyOf(urlIn(SENT[0])), host: keyOf(urlIn(SENT[1])) }, mv = (await view(m1.agreement.id, mk.host)).agreement;
  await pub(Object.assign({ action: 'sign', id: m1.agreement.id, key: mk.host }, sig(mv)));
  MAIL_FAIL = true;
  var mdone = await pub(Object.assign({ action: 'sign', id: m1.agreement.id, key: mk.dev }, sig((await view(m1.agreement.id, mk.dev)).agreement)));
  eq([mdone.agreement.status, rec(m1.agreement.id).status], ['executed', 'executed'], 'a notice that fails never undoes a signature');
  ok(/could not be emailed/.test(mdone.warning), 'it is a warning');
  eq((await view(m1.agreement.id, mk.host)).agreement.status, 'executed', 'and each party\u2019s own link opens the signed copy');
  MAIL_FAIL = null;
  /* no mailbox on the deployment: links to share */
  delete process.env.MAIL_USER;
  var noMail = await get({ projectId: 'p2' });
  eq([noMail.seller.canEmail, /Mail is not configured/.test(noMail.seller.emailNote)], [false, true], 'no mailbox: the page is told');
  var m3 = await post(saveBody({ projectId: 'p2' }));
  await refused(function () { return post({ action: 'send', id: m3.agreement.id, sendId: sid(), deliver: 'email' }); }, 409, /Mail is not configured.*Send it as links instead/, 'email is refused');
  var m4 = await post({ action: 'send', id: m3.agreement.id, sendId: sid() });
  eq([m4.deliver, m4.links.length], ['link', 2], 'and the default is links');
  process.env.MAIL_USER = 'support@clearsky-usa.com';
  /* a white label with no sending address of its own is never mailed from ours */
  reset(); tick(86400000);
  DB.seed('omega_orgs/' + ORG, { name: 'Northgate', slug: 'northgate', status: 'active', domains: ['agreements.northgate.example'], hostAttached: true, company: COMPANY, whiteLabel: { enabled: true, platformName: 'Northgate Studio', attribution: 'none', supportEmail: 'help@northgate.example' } });
  var wl = await get({ projectId: 'p1' });
  eq([wl.seller.whiteLabel, wl.seller.canEmail, /white-labelled and has no verified sending address/.test(wl.seller.emailNote)], [true, false, true]);
  var w1 = await post(saveBody()), w2 = await post({ action: 'send', id: w1.agreement.id, sendId: sid() });
  eq([w2.deliver, SENT.length], ['link', 0], 'nothing is mailed');
  ok(w2.links[1].url.indexOf('https://agreements.northgate.example/agreement?id=') === 0, 'the link is on the workspace\u2019s own attached host');
  var wv = (await view(w1.agreement.id, keyOf(w2.links[1].url))).agreement;
  ok(JSON.stringify(wv.seller).indexOf('ClearSky') < 0 && JSON.stringify(wv.seller).indexOf('OMEGA') < 0, 'and the page wears no name of ours');
  var orgNow = DB.data.get('omega_orgs/' + ORG); orgNow.whiteLabel.embed = { mailFrom: 'agreements@northgate.example' }; DB.seed('omega_orgs/' + ORG, orgNow);
  tick(1000);
  var w3 = await post({ action: 'send', id: w1.agreement.id, sendId: sid() });
  eq([w3.deliver, SENT.length, SENT[0].from], ['email', 2, 'agreements@northgate.example'], 'with its own verified address it is mailed from that address');
  ok(SENT[1].html.indexOf('ClearSky') < 0 && SENT[1].html.indexOf('OMEGA') < 0 && SENT[1].html.indexOf('csebuilders') < 0, 'under its own name alone');
  /* a closed workspace sends nothing */
  orgNow.status = 'suspended'; DB.seed('omega_orgs/' + ORG, orgNow);
  await refused(function () { return post({ action: 'send', id: w1.agreement.id, sendId: sid() }); }, 403, /suspended, so it cannot send/, 'a suspended workspace does not send');

  /* ══ 13 · the list, the last agreement, staff ══ */
  reset(); tick(86400000);
  var l1 = await post(saveBody({ fields: full({ 'benchmark.low': 4.25, 'benchmark.high': 5.75 }) }));
  tick(1000);
  var own = await get({ projectId: 'p1' });
  ok(own.agreement.id === l1.agreement.id && Object.keys(own.prefill.sources).every(function (k) { return own.prefill.sources[k] !== 'from your last agreement'; }) && !own.prefill.signerSources.developer, 'a project’s own agreement is never called “your last agreement”');
  var next = await get({ projectId: 'p2' });
  eq([next.agreement, next.prefill.fields['dev.entityState'], next.prefill.sources['dev.entityState'], next.prefill.fields['dev.short'], next.prefill.fields['dev.attn']], [null, 'Delaware', 'from your last agreement', 'Northgate', 'Riley Stone'], 'the next site\u2019s agreement starts from the workspace\u2019s last one');
  eq([next.prefill.fields['benchmark.low'], next.prefill.fields['benchmark.high'], next.prefill.signers.developer, next.prefill.signerSources.developer], [4.25, 5.75, SIGNERS.developer, 'from your last agreement'], 'its own benchmark and its own signatory');
  ok(!('host.name' in next.prefill.fields) && next.prefill.signers.host.email === '' && !('rent.rate' in next.prefill.fields) && next.prefill.fields['property.address'] === '900 S Mill Ave', 'never the last deal\u2019s Site Host or rent; the site is this project\u2019s');
  var l2 = await post(saveBody({ projectId: 'p2', fields: full({ 'host.name': 'Mill Avenue Depot Inc.', 'property.address': '900 S Mill Ave' }) }));
  var list = await get({ list: '1' });
  eq(list.agreements.map(function (x) { return [x.id, x.status, x.projectId, x.host, x.property]; }), [[l2.agreement.id, 'draft', 'p2', 'Mill Avenue Depot Inc.', '900 S Mill Ave'], [l1.agreement.id, 'draft', 'p1', 'Harbor Cold Storage LLC, an Arizona limited liability company', '29 W Main St']], 'the workspace\u2019s agreements, newest first');
  eq((await get({ list: '1' }, OUTSIDER)).agreements, [], 'another workspace sees none of them');
  eq((await get({ list: '1', org: ORG }, STAFF)).agreements.length, 2, 'staff open a workspace\u2019s list');
  ok((await get({ id: l1.agreement.id }, STAFF)).agreement.id === l1.agreement.id, 'and an agreement');
  await refused(function () { return get({ list: '1' }, null); }, 401, /bearer/, 'signed out, nothing');
  /* nothing a browser sent ever reached the record as a key of its own */
  stored().forEach(function (r) {
    assert.deepEqual(Object.keys(r).sort(), ['clauses', 'contentHash', 'createdAt', 'createdBy', 'declined', 'events', 'executedAt', 'fields', 'form', 'id', 'includePlan', 'lastSendId', 'links', 'orgId', 'plan', 'projectId', 'projectName', 'sealed', 'sendCount', 'sentAt', 'sentBy', 'signatures', 'signers', 'status', 'updatedAt', 'updatedBy', 'v', 'voided'].sort(), 'a record is these keys and no others');
  });
  count++;

  console.log('test-site-host-agreement: ' + count + ' assertions passed');
}
run().catch(function (e) { console.error(e); process.exit(1); });
