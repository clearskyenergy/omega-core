/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * client-portal.js — the ONE rule of a client's onboarding portal (pure).
 *
 * ClearSky takes a client on through one private page: Welcome, Agreement,
 * First invoice, Details, Files, then the project's progress. Mission
 * Control's Clients screen makes and follows it; client.html is what the
 * client sees; api/client-portal.js reads, writes, mails and takes payment.
 *
 *   draft  being written; no link opens it
 *   open   the client has a link. Until they sign, an edit makes it a draft
 *          again and the links stop working. Once they sign, the agreement,
 *          the client and the invoice can no longer change
 *   closed the links stop working; nothing is deleted
 *
 * What is signed is sealed: the agreement's words, its terms, the client and
 * the invoice lines, as one text with a SHA-256 fingerprint. Both signatures
 * carry that fingerprint. A signature is a typed name with consent, the time
 * and the link or account used; it is not an identity check or a
 * notarisation, and the page says so.
 *
 * Read, never invented: a blank the writer left ([●]) refuses the send, and a
 * progress stage is done only because a person marked it done.
 */
'use strict';
var S = require('./site-host-agreement');
var BLANK = '[\u25CF]';
var LIMITS = { lines: 8, chips: 6, questions: 14, requests: 14, stages: 8, updates: 60, messages: 80, team: 6, files: 40, links: 12, history: 200, maxCents: 25000000, minCents: 100 };

function fail(message, status) { var e = new Error(message); e.status = status || 400; throw e; }
function str(v, n) { return S.str(v, n); }
function para(v, n) { return S.para(v, n); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function list(v, max, what) { if (v == null) return []; if (!Array.isArray(v)) fail(what + ' must be a list'); if (v.length > max) fail('At most ' + max + ' ' + what.toLowerCase()); return v; }
function newId() { return 'cp-' + S.token().slice(0, 16); }
function validId(v) { return typeof v === 'string' && /^cp-[a-f0-9]{16}$/.test(v); }
function fileId() { return 'f-' + S.token().slice(0, 16); }
function money(cents) { return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function first(name) { return str(name, 120).split(' ')[0] || ''; }
function slug(v, i) { return (str(v, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'item') + '-' + (i + 1); }
function day(v) { var d = str(v, 10); if (!d) return ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d + 'T12:00:00Z')) || new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) !== d) fail('A date reads YYYY-MM-DD'); return d; }

/* ── what a writer starts from ─────────────────────────────────────── */
var QUESTIONS = [
  { label: 'Legal business name', type: 'text', required: true },
  { label: 'Business address', type: 'long', required: true },
  { label: 'Best phone number', type: 'phone', required: true },
  { label: 'Who should invoices go to? (email)', type: 'email', required: false },
  { label: 'Electric utility', type: 'text', required: false },
  { label: 'Site address, or addresses, for this project', type: 'long', required: false },
  { label: 'Best days and times for a kickoff call', type: 'text', required: false },
  { label: 'Anything we should know before we start?', type: 'long', required: false }
];
var REQUESTS = [
  { label: 'Electric bills, last 12 months', hint: 'PDF from the utility\u2019s website is best', required: true },
  { label: 'Site plan or survey', hint: 'Any drawing you have', required: false },
  { label: 'Photos of the electric service', hint: 'Meter, main panel, transformer', required: false },
  { label: 'W-9', hint: '', required: false },
  { label: 'Certificate of insurance', hint: '', required: false }
];
var STAGES = ['Document review', 'First draft', 'Your review', 'Delivery'];
/* headings and blanks only: the words of an agreement are the writer's */
var OUTLINE = ['1. What we will do', BLANK, '', '2. What we need from you', BLANK, '', '3. Fees and payment', 'The first invoice is shown on the next step of this page. ' + BLANK, '', '4. Start, length and ending', BLANK, '', '5. Confidentiality', BLANK, '', '6. Who owns the work', BLANK, '', '7. Limits of liability', BLANK, '', '8. Governing law', BLANK].join('\n');
function starter() { return { questions: clone(QUESTIONS), requests: clone(REQUESTS), stages: STAGES.map(function (s) { return { label: s, due: '' }; }), outline: OUTLINE, blank: BLANK, limits: { maxUploadMb: 3 } }; }

/* ── what a writer sends ───────────────────────────────────────────── */
var TYPES = ['text', 'long', 'email', 'phone', 'date', 'choice'];
function compose(input) {
  input = input || {};
  var c = input.client || {}, a = input.agreement || {}, out = {};
  out.client = { name: str(c.name, 120), company: str(c.company, 160), email: S.email(c.email) || '' };
  if (!out.client.name) fail('Who is the client? Type their name.');
  if (!out.client.email) fail('Type the client\u2019s email address.');
  out.title = str(input.title, 160); if (!out.title) fail('Name the project or service.');
  out.welcome = para(input.welcome, 1200);
  out.agreement = { title: str(a.title, 120) || 'Engagement letter', chips: list(a.chips, LIMITS.chips, 'Key terms').map(function (x) { return str(x, 60); }).filter(Boolean), body: para(a.body, 60000) };
  if (!out.agreement.body) fail('Write or paste the agreement the client will sign.');
  out.lines = list(input.lines, LIMITS.lines, 'Invoice lines').map(function (l) {
    var label = str(l && l.label, 140), n = Number(l && l.cents);
    if (!label) fail('Every invoice line needs a description.');
    if (!Number.isInteger(n) || n <= 0) fail('\u201c' + label + '\u201d needs an amount above zero.');
    return { label: label, cents: n };
  });
  out.cents = out.lines.reduce(function (n, l) { return n + l.cents; }, 0);
  if (out.lines.length && out.cents < LIMITS.minCents) fail('An invoice is at least ' + money(LIMITS.minCents) + '.');
  if (out.cents > LIMITS.maxCents) fail('An invoice paid here is at most ' + money(LIMITS.maxCents) + '. Bill a larger one another way.');
  out.questions = list(input.questions, LIMITS.questions, 'Questions').map(function (q, i) {
    var label = str(q && q.label, 200), type = str(q && q.type, 10) || 'text', o;
    if (!label) fail('Every question needs its words.');
    if (TYPES.indexOf(type) < 0) fail('Unknown kind of question.');
    o = { key: slug(label, i), label: label, type: type, required: !!(q && q.required === true) };
    if (type === 'choice') { o.options = list(q.options, 8, 'Choices').map(function (x) { return str(x, 60); }).filter(Boolean); if (o.options.length < 2) fail('\u201c' + label + '\u201d needs at least two choices.'); }
    return o;
  });
  out.requests = list(input.requests, LIMITS.requests, 'Files to ask for').map(request);
  out.stages = stages(input.stages);
  out.team = team(input.team);
  return out;
}
function request(q, i) { var label = str(q && q.label, 120); if (!label) fail('Every file you ask for needs a name.'); return { key: slug(label, i), label: label, hint: str(q && q.hint, 160), required: !!(q && q.required === true) }; }
function stages(v) {
  return list(v, LIMITS.stages, 'Stages').map(function (s) {
    var label = str(s && s.label, 60), state = str(s && s.state, 8) || 'todo';
    if (!label) fail('Every stage needs a name.');
    if (['todo', 'doing', 'done'].indexOf(state) < 0) fail('A stage is to do, under way or done.');
    return { label: label, due: day(s && s.due), state: state };
  });
}
function team(v) { return list(v, LIMITS.team, 'Team').map(function (p) { return { name: str(p && p.name, 80), role: str(p && p.role, 80) }; }).filter(function (p) { return p.name; }); }

/* ── the seal ──────────────────────────────────────────────────────── */
function sealOf(r) {
  return S.stable({ v: 1, id: r.id, client: r.client, title: r.title, agreement: { title: r.agreement.title, chips: r.agreement.chips, body: r.agreement.body }, lines: r.invoice.lines, cents: r.invoice.cents });
}
function intact(r) { return !!(r.sealed && S.sha256(r.sealed) === r.contentHash && sealOf(r) === r.sealed); }

/* ── the record ────────────────────────────────────────────────────── */
function who(by) { return { uid: str(by && by.uid, 128) || null, email: str(by && by.email, 254).toLowerCase(), name: str(by && by.name, 120) }; }
/* `client` marks what the client did: those are what Mission Control reports */
function event(r, kind, at, text, client) { r.history = (r.history || []).concat([{ kind: kind, at: at, text: str(text, 240), client: client === true }]).slice(-LIMITS.history); }
function signed(r) { return !!(r.agreement && r.agreement.client); }
function fresh(id, orgId, by, now) { return { id: id, orgId: orgId, status: 'draft', createdAt: now, createdBy: who(by), history: [], links: [], messages: [], updates: [], files: [], answers: {} }; }
function save(rec, composed, by, now) {
  var r = clone(rec), was = r.status;
  if (was === 'closed') fail('This portal is closed.', 409);
  if (signed(r)) fail('The client has signed, so the agreement, the client and the invoice can no longer change. You can still update progress, ask for another file or reply.', 409);
  r.client = composed.client; r.title = composed.title; r.welcome = composed.welcome;
  r.agreement = Object.assign({}, composed.agreement, { firm: null, client: null });
  r.invoice = { lines: composed.lines, cents: composed.cents, state: composed.cents ? 'open' : 'none', attempt: 0 };
  r.questions = composed.questions; r.requests = composed.requests; r.stages = composed.stages; r.team = composed.team;
  r.status = 'draft'; r.links = []; r.sealed = ''; r.contentHash = ''; r.startedAt = null;
  if (was === 'open') event(r, 'reopened', now, 'Edited before it was signed: a draft again');
  r.updatedAt = now; r.updatedBy = who(by);
  return r;
}
function blanks(r) { var m = [r.agreement.body].concat(r.agreement.chips, [r.welcome || '']).join('\n').split(BLANK).length - 1; return m; }
function signature(input, hash) {
  input = input || {};
  if (input.consent !== true) fail('Tick the box to agree to sign electronically.');
  var name = str(input.name, 120), title = str(input.title, 120), sig = str(input.signature, 120);
  if (!name) fail('Type your full name.');
  if (!title) fail('Type your title. An individual writes Owner.');
  if (!sig) fail('Type your signature.');
  return { name: name, title: title, signature: sig, consent: true, contentHash: hash };
}
function addLink(r, key, now) { if (!S.validKey(key)) fail('No link key'); r.links = (r.links || []).concat([{ hash: S.hashKey(key), at: now }]).slice(-LIMITS.links); }
function send(rec, sig, key, by, now, sendId) {
  var r = clone(rec), n = blanks(r);
  if (r.status !== 'draft') fail(r.status === 'open' ? 'This portal is already with the client.' : 'This portal is closed.', 409);
  if (n) fail('There ' + (n === 1 ? 'is a blank' : 'are ' + n + ' blanks') + ' (' + BLANK + ') left to fill in before this goes out.', 409);
  r.sealed = sealOf(r); r.contentHash = S.sha256(r.sealed);
  r.agreement.firm = Object.assign(signature(sig, r.contentHash), { at: now, uid: who(by).uid, email: who(by).email });
  r.status = 'open'; r.sentAt = now; r.sentBy = who(by); r.lastSendId = sendId; r.links = []; addLink(r, key, now);
  event(r, 'sent', now, 'Sent to ' + r.client.name); r.updatedAt = now;
  return r;
}
function opens(r, key) {
  if (!r || r.status !== 'open' || !S.validKey(key)) return false;
  return (r.links || []).some(function (l) { return S.verifyKey(key, l.hash); });
}
function needSigned(r) { if (r.status !== 'open') fail('This portal is not open.', 409); if (!signed(r)) fail('Please sign the agreement first.', 409); }

/* ── what the client does ──────────────────────────────────────────── */
function start(rec, now) { var r = clone(rec); if (!r.startedAt) { r.startedAt = now; event(r, 'opened', now, 'Opened the portal', true); r.updatedAt = now; } return r; }
function sign(rec, input, meta) {
  var r = clone(rec), s;
  if (r.status !== 'open') fail('This portal is not open.', 409);
  if (signed(r)) fail('You have already signed this agreement.', 409);
  if (str(input && input.contentHash, 64) !== r.contentHash) fail('The agreement changed after you opened it. Reload the page and read it again before signing.', 409);
  if (!intact(r)) fail('This agreement cannot be signed: its stored copy does not match its fingerprint. Ask us to send it again.', 409);
  s = signature(input, r.contentHash);
  r.agreement.client = Object.assign(s, { at: meta.at, ipHash: str(meta.ipHash, 64), userAgent: str(meta.userAgent, 300), via: 'link', email: r.client.email });
  if (!r.startedAt) r.startedAt = meta.at;
  event(r, 'signed', meta.at, 'Signed the ' + r.agreement.title.toLowerCase(), true); r.updatedAt = meta.at;
  return r;
}
/* A social security or card number does not belong on this page, and a typed
   one would sit in a record people read. */
function luhn(d) { var n = 0, i, x; for (i = 0; i < d.length; i++) { x = Number(d[d.length - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9; } n += x; } return n % 10 === 0; }
function sensitive(t) {
  t = String(t || '');
  if (/\b\d{3}[- ]\d{2}[- ]\d{4}\b/.test(t)) return true;
  return (t.match(/\d(?:[ -]?\d){12,18}/g) || []).some(function (m) { var d = m.replace(/\D/g, ''); return /^[3-6]/.test(d) && luhn(d); });
}
function noSecrets(t) { if (sensitive(t)) fail('That looks like a social security or card number. Please leave it out: we never need it here.'); return t; }
function details(rec, input, now) {
  var r = clone(rec), out = {};
  needSigned(r);
  (r.questions || []).forEach(function (q) {
    var v = q.type === 'long' ? para(input && input[q.key], 2000) : str(input && input[q.key], 300);
    if (!v) { if (q.required) fail('Please answer \u201c' + q.label + '\u201d.'); return; }
    if (q.type === 'email' && !S.email(v)) fail('\u201c' + q.label + '\u201d needs an email address.');
    if (q.type === 'phone' && v.replace(/\D/g, '').length < 7) fail('\u201c' + q.label + '\u201d needs a phone number.');
    if (q.type === 'date') day(v);
    if (q.type === 'choice' && q.options.indexOf(v) < 0) fail('Choose one of the answers for \u201c' + q.label + '\u201d.');
    out[q.key] = noSecrets(v);
  });
  r.answers = out; event(r, 'details', now, r.detailsAt ? 'Changed their details' : 'Filled in their details', true); r.detailsAt = now; r.updatedAt = now;
  return r;
}
function liveFiles(r) { return (r.files || []).filter(function (f) { return f.state === 'stored' && !f.removed; }); }
function reserve(rec, key, file, id, path, now) {
  var r = clone(rec), q = (r.requests || []).filter(function (x) { return x.key === key; })[0], same;
  needSigned(r);
  if (!q) fail('We did not ask for that file.');
  same = liveFiles(r).filter(function (f) { return f.key === key && f.sha256 === file.sha256; })[0];
  if (same) return { record: r, duplicate: same.id };
  if ((r.files || []).length >= LIMITS.files) fail('That is ' + LIMITS.files + ' files. Please email us the rest.', 409);
  r.files = (r.files || []).concat([{ id: id, key: key, label: q.label, name: file.name, type: file.type, size: file.size, sha256: file.sha256, path: path, at: now, state: 'pending' }]);
  return { record: r, duplicate: null };
}
function fileState(rec, id, state, now) {
  var r = clone(rec), f = (r.files || []).filter(function (x) { return x.id === id; })[0];
  if (!f) fail('File not found', 404);
  f.state = state; if (state === 'stored') { event(r, 'file', now, 'Uploaded ' + f.label, true); r.updatedAt = now; }
  return r;
}
/* taken off the client's page; the stored copy and its row are kept */
function removeFile(rec, id, now) {
  var r = clone(rec), f = liveFiles(r).filter(function (x) { return x.id === id; })[0];
  needSigned(r); if (!f) fail('File not found', 404);
  f.removed = now; event(r, 'file-removed', now, 'Took back ' + f.label, true); r.updatedAt = now;
  return r;
}
function missing(r) { var have = {}; liveFiles(r).forEach(function (f) { have[f.key] = 1; }); return (r.requests || []).filter(function (q) { return !have[q.key]; }); }
function filesDone(rec, now) {
  var r = clone(rec), need;
  needSigned(r); need = missing(r).filter(function (q) { return q.required; });
  if (need.length) fail('We still need: ' + need.map(function (q) { return q.label; }).join('; ') + '. If you do not have it, tell us with \u201cAsk a question\u201d.');
  r.filesAt = now; event(r, 'files', now, 'Finished sending files', true); r.updatedAt = now;
  return r;
}
function message(rec, from, text, now, by) {
  var r = clone(rec), t = noSecrets(para(text, 2000));
  if (r.status !== 'open') fail('This portal is not open.', 409);
  if (t.length < 2) fail('Write your message first.');
  if ((r.messages || []).length >= LIMITS.messages) fail('This conversation is full; please use email.', 409);
  r.messages = (r.messages || []).concat([{ from: from === 'firm' ? 'firm' : 'client', text: t, at: now, name: from === 'firm' ? who(by).name || who(by).email : r.client.name }]);
  event(r, from === 'firm' ? 'reply' : 'question', now, from === 'firm' ? 'Replied to the client' : 'Asked: ' + t, from !== 'firm'); r.updatedAt = now;
  return r;
}

/* ── the invoice ───────────────────────────────────────────────────── */
function payable(r) {
  needSigned(r);
  if (r.invoice.state === 'none') fail('There is no invoice on this portal.', 409);
  if (r.invoice.state === 'paid') fail('This invoice is already paid.', 409);
  if (r.invoice.state === 'processing') fail('Your bank transfer is already on its way.', 409);
}
function sessionOpened(rec, s, live, now) { var r = clone(rec); payable(r); r.invoice.sessionId = s.id; r.invoice.livemode = live; r.invoice.attempt = (r.invoice.attempt || 0) + 1; r.invoice.openedAt = now; return r; }
/* What Stripe says about our checkout, decided here and nowhere else. A sum,
   currency, client or mode that is not ours never marks anything paid. */
function judgeSession(r, s, live) {
  var md = (s && s.metadata) || {}, pi = s && s.payment_intent && typeof s.payment_intent === 'object' ? s.payment_intent : null;
  if (!s || s.id !== r.invoice.sessionId || md.omegaClient !== r.id) return 'foreign';
  if (s.livemode !== live || String(s.currency || '').toLowerCase() !== 'usd' || s.amount_total !== r.invoice.cents) return 'foreign';
  if (s.payment_status === 'paid') return 'paid';
  if (s.status === 'complete') return pi && (pi.status === 'requires_payment_method' || pi.status === 'canceled') ? 'failed' : 'processing';
  if (s.status === 'expired') return 'expired';
  return 'open';
}
/* The portal a Stripe event is about, or null: the webhook asks this rule before
   its workspace paths, and loads the door only when the answer is a portal. */
function eventPortal(evt) { var o = evt && evt.data && evt.data.object, id = o && o.metadata && o.metadata.omegaClient; return validId(id) ? id : null; }
function applySession(rec, verdict, now) {
  var r = clone(rec), v = r.invoice;
  if (v.state === 'paid' || v.state === 'none') return { record: r, changed: false };
  if (verdict === 'paid') { v.state = 'paid'; v.paidAt = now; v.how = 'stripe'; event(r, 'paid', now, 'Paid ' + money(v.cents) + (v.livemode === false ? ' (Stripe TEST mode: no money moved)' : ''), true); }
  else if (verdict === 'processing') { if (v.state === 'processing') return { record: r, changed: false }; v.state = 'processing'; event(r, 'processing', now, 'Started a bank transfer of ' + money(v.cents), true); }
  else if (verdict === 'failed' || verdict === 'expired') { if (!v.sessionId) return { record: r, changed: false }; v.sessionId = null; if (v.state === 'processing') event(r, 'pay-failed', now, 'The bank transfer did not go through', true); v.state = 'open'; }
  else return { record: r, changed: false };
  r.updatedAt = now;
  return { record: r, changed: true };
}
function markPaid(rec, note, by, now) {
  var r = clone(rec), t = str(note, 240);
  payable(r); if (t.length < 5) fail('Say how it was paid, for example \u201cCheck 1042, received today\u201d.');
  r.invoice.state = 'paid'; r.invoice.paidAt = now; r.invoice.how = 'hand'; r.invoice.note = t; r.invoice.by = who(by);
  event(r, 'paid', now, 'Payment recorded by hand: ' + t); r.updatedAt = now;
  return r;
}

/* ── what we do after ──────────────────────────────────────────────── */
function progress(rec, input, by, now) {
  var r = clone(rec), t = para(input && input.update, 1000);
  if (r.status !== 'open') fail('Send the portal first.', 409);
  if (input.stages !== undefined) r.stages = stages(input.stages);
  if (input.team !== undefined) r.team = team(input.team);
  if (t) r.updates = (r.updates || []).concat([{ text: t, at: now, name: who(by).name || who(by).email }]).slice(-LIMITS.updates);
  event(r, 'progress', now, t ? 'Update posted: ' + t : 'Progress changed'); r.updatedAt = now;
  return r;
}
function ask(rec, q, now) {
  var r = clone(rec);
  if (r.status !== 'open') fail('Send the portal first.', 409);
  if ((r.requests || []).length >= LIMITS.requests) fail('At most ' + LIMITS.requests + ' files can be asked for.');
  var item = request(q, r.requests.length);
  r.requests = r.requests.concat([item]); r.filesAt = null; event(r, 'asked', now, 'Asked for: ' + item.label); r.updatedAt = now;
  return r;
}
function relink(rec, key, now) { var r = clone(rec); if (r.status !== 'open') fail('Send the portal first.', 409); addLink(r, key, now); r.updatedAt = now; return r; }
function close(rec, by, now) { var r = clone(rec); if (r.status === 'closed') fail('Already closed.', 409); r.status = 'closed'; r.links = []; r.closedAt = now; r.closedBy = who(by); event(r, 'closed', now, 'Portal closed'); r.updatedAt = now; return r; }

/* ── where it stands ───────────────────────────────────────────────── */
function steps(r) {
  var out = [{ key: 'welcome', label: 'Welcome', done: !!r.startedAt }, { key: 'agreement', label: 'Agreement', done: signed(r) }];
  if (r.invoice && r.invoice.cents) out.push({ key: 'payment', label: 'Payment', done: r.invoice.state === 'paid' || r.invoice.state === 'processing' });
  if ((r.questions || []).length) out.push({ key: 'details', label: 'Details', done: !!r.detailsAt });
  if ((r.requests || []).length) out.push({ key: 'files', label: 'Files', done: !!r.filesAt });
  out.push({ key: 'project', label: 'Project', done: false });
  return out;
}
function onboarded(r) { return steps(r).every(function (s) { return s.done || s.key === 'project'; }); }
/* the first stage is the onboarding itself, and it is done when it is */
function track(r) { var on = onboarded(r); return [{ label: 'Onboarding', due: '', state: on ? 'done' : 'doing' }].concat(r.stages || []); }
function begun(r) { return (r.stages || []).some(function (s) { return s.state !== 'todo'; }); }
/* one line for our side, and whether it is ours to act on */
function standing(r, now) {
  var DAY = 864e5, last = (r.messages || []).slice(-1)[0], next = steps(r).filter(function (s) { return !s.done; })[0], n = first(r.client && r.client.name);
  function days(t) { return Math.floor((now - t) / DAY); }
  if (r.status === 'draft') return { label: 'Draft, not sent', tone: 'dim', yours: false };
  if (r.status === 'closed') return { label: 'Closed', tone: 'dim', yours: false };
  if (last && last.from === 'client') return { label: n + ' asked a question', tone: 'warn', yours: true, act: 'Answer ' + n, why: last.text };
  if (!r.startedAt) return days(r.sentAt) >= 3 ? { label: 'Not opened in ' + days(r.sentAt) + ' days', tone: 'warn', yours: true, act: 'Nudge ' + n, why: 'The link was sent and has not been opened.' } : { label: 'Sent, not opened yet', tone: 'info', yours: false };
  if (next.key !== 'project') {
    var since = days(r.updatedAt), word = { agreement: 'to sign', payment: 'to pay ' + money(r.invoice.cents), details: 'to fill in details', files: 'to send files' }[next.key] || 'to continue';
    return since >= 4 ? { label: 'Stopped at ' + next.label + ' for ' + since + ' days', tone: 'warn', yours: true, act: 'Nudge ' + n, why: 'Waiting for ' + n + ' ' + word + '.' } : { label: 'Waiting for ' + n + ' ' + word, tone: 'info', yours: false };
  }
  if ((r.stages || []).length && !begun(r)) return { label: 'Ready to start', tone: 'warn', yours: true, act: 'Start the work', why: n + ' has finished every step.' };
  var t = track(r), d = t.filter(function (s) { return s.state === 'done'; }).length, now_ = t.filter(function (s) { return s.state === 'doing'; })[0];
  return d === t.length ? { label: 'All stages done', tone: 'good', yours: false } : { label: (now_ ? now_.label : 'Under way') + ' \u00b7 ' + d + ' of ' + t.length + ' done', tone: 'good', yours: false };
}

/* ── the views, key by key ─────────────────────────────────────────── */
function sigView(s) { return s ? { name: s.name, title: s.title, signature: s.signature, at: s.at } : null; }
function fileView(f) { return { id: f.id, key: f.key, label: f.label, name: f.name, size: f.size, at: f.at }; }
function clientView(r, brand, opts) {
  opts = opts || {}; brand = brand || {};
  return {
    id: r.id, title: r.title, welcome: r.welcome || '', you: { name: r.client.name, first: first(r.client.name), company: r.client.company },
    seller: { name: brand.name || '', logoUrl: brand.logoUrl || '', attribution: brand.attribution || '' },
    steps: steps(r), onboarded: onboarded(r),
    agreement: { title: r.agreement.title, chips: r.agreement.chips, body: r.agreement.body, fingerprint: r.contentHash, firm: sigView(r.agreement.firm), client: sigView(r.agreement.client) },
    invoice: { lines: r.invoice.lines.map(function (l) { return { label: l.label, amount: money(l.cents) }; }), total: r.invoice.cents ? money(r.invoice.cents) : '', state: r.invoice.state, paidAt: r.invoice.paidAt || null, canPay: opts.canPay === true && signed(r) && r.invoice.state === 'open', test: opts.test === true },
    questions: (r.questions || []).map(function (q) { return { key: q.key, label: q.label, type: q.type, required: q.required, options: q.options || null }; }), answers: r.answers || {}, detailsAt: r.detailsAt || null,
    requests: (r.requests || []).map(function (q) { return { key: q.key, label: q.label, hint: q.hint, required: q.required }; }), files: liveFiles(r).map(fileView), filesAt: r.filesAt || null,
    stages: track(r).map(function (s) { return { label: s.label, due: s.due, state: s.state }; }),
    updates: (r.updates || []).slice(-12).reverse().map(function (u) { return { text: u.text, at: u.at, name: u.name }; }),
    team: (r.team || []).map(function (p) { return { name: p.name, role: p.role }; }),
    messages: (r.messages || []).map(function (m) { return { from: m.from, text: m.text, at: m.at, name: m.name }; })
  };
}
function staffView(r, now) {
  return {
    id: r.id, status: r.status, client: r.client, title: r.title, welcome: r.welcome || '', signed: signed(r), steps: steps(r), standing: standing(r, now),
    agreement: { title: r.agreement.title, chips: r.agreement.chips, body: r.agreement.body, fingerprint: r.contentHash || '', firm: sigView(r.agreement.firm), client: sigView(r.agreement.client) },
    invoice: { lines: r.invoice.lines, cents: r.invoice.cents, total: r.invoice.cents ? money(r.invoice.cents) : '', state: r.invoice.state, paidAt: r.invoice.paidAt || null, how: r.invoice.how || null, note: r.invoice.note || '', test: r.invoice.livemode === false },
    questions: r.questions, answers: r.answers || {}, detailsAt: r.detailsAt || null, requests: r.requests, files: liveFiles(r).map(fileView), filesAt: r.filesAt || null, missing: missing(r).map(function (q) { return q.label; }),
    stages: r.stages, team: r.team, updates: (r.updates || []).slice().reverse(), messages: r.messages || [],
    history: (r.history || []).slice().reverse().map(function (h) { return { at: h.at, text: h.text, client: h.client }; }),
    sentAt: r.sentAt || null, sentBy: (r.sentBy && r.sentBy.email) || '', updatedAt: r.updatedAt
  };
}
function rowView(r, now) {
  var st = steps(r);
  return { id: r.id, status: r.status, client: { name: r.client.name, company: r.client.company }, title: r.title, standing: standing(r, now), steps: st.map(function (s) { return { key: s.key, label: s.label, done: s.done }; }), total: r.invoice.cents ? money(r.invoice.cents) : '', invoice: r.invoice.state, updatedAt: r.updatedAt };
}
/* what clients did lately, for Home's running line */
function eventsOf(rows, since) {
  var out = [];
  rows.forEach(function (r) { (r.history || []).forEach(function (h, i) { if (h.client && h.at >= since) out.push({ id: r.id + '-' + h.at + '-' + i, portalId: r.id, at: h.at, kind: h.kind, who: (r.client && (r.client.company || r.client.name)) || '', text: h.text }); }); });
  return out.sort(function (a, b) { return b.at - a.at; }).slice(0, 40);
}

module.exports = { BLANK: BLANK, LIMITS: LIMITS, starter: starter, compose: compose, fresh: fresh, save: save, send: send, blanks: blanks, opens: opens, start: start, sign: sign, signed: signed, intact: intact,
  details: details, reserve: reserve, fileState: fileState, removeFile: removeFile, liveFiles: liveFiles, filesDone: filesDone, message: message, payable: payable, sessionOpened: sessionOpened, judgeSession: judgeSession, eventPortal: eventPortal,
  applySession: applySession, markPaid: markPaid, progress: progress, ask: ask, relink: relink, close: close, steps: steps, onboarded: onboarded, standing: standing, sensitive: sensitive,
  clientView: clientView, staffView: staffView, rowView: rowView, eventsOf: eventsOf, newId: newId, validId: validId, fileId: fileId, money: money, first: first };
