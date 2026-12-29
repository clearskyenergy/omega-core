#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The Site Host Agreement: the pure library (api/_lib/site-host-agreement.js),
 * the standard form it fills (api/_lib/site-host-form.js) and the renderer
 * (omega-sha-doc.js). No database, no network.
 *
 *  1 the form's shape: 24 sections, Exhibits A to D, the clause counts of the
 *    form it was generated from
 *  2 tokens fill, in sentence case and in capitals; a blank prints as a blank
 *  3 the wording is the form's own (sentences that carry no party's detail)
 *  4 the benchmark sentence is there only when both figures are
 *  5 the rent is the rate times the square feet unless it is typed
 *  6 a clause is changed by its id, listed as changed, and put back
 *  7 what is still blank
 *  8 the fingerprint moves with any field, clause, signer or plan
 *  9 the status machine, the keys, signing, declining, voiding
 * 10 the views, key by key: a signer never gets a key, an ip hash or history
 * 11 no bank detail has anywhere to go
 * 12 what the drawing and the workspace already know, each with its source
 * 13 the renderer: the whole document, escaped, marked until executed
 * 14 the shipped files: ES5, no browser popup, the notice
 * 15 NOTHING of the company whose form this was is in any file of the
 *    feature. Stand-in names only; the check holds hashes, never the words.
 */
'use strict';
var assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto');
var ROOT = path.join(__dirname, '../..');
var S = require('../../api/_lib/site-host-agreement'), FORM = require('../../api/_lib/site-host-form');
var DOC = require('../../omega-sha-doc.js'), D = require('../../omega-editor-v2-doc.js');
var count = 0;
function ok(c, m) { assert.ok(c, m); count++; }
function eq(a, b, m) { assert.deepEqual(a, b, m); count++; }
function refused(fn, status, re, label) {
  var err = null;
  try { fn(); } catch (e) { err = e; }
  if (!err) assert.fail('expected ' + status + ': ' + label);
  assert.equal(err.status, status, label + ' \u2192 ' + err.message);
  if (re) assert.match(err.message, re, label);
  count++; return err;
}
function read(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }

/* ── stand-ins ── */
var DEV_NAME = 'Northgate Storage Partners, LLC', DEV_SHORT = 'Northgate';
function full(extra) {
  return Object.assign({
    'dev.name': DEV_NAME, 'dev.short': DEV_SHORT, 'dev.entityState': 'Delaware', 'dev.entityType': 'limited liability company', 'dev.attn': 'Riley Stone',
    'dev.email': 'notices@northgate.example', 'dev.phone': '(555) 010-0100', 'dev.website': 'www.northgate.example', 'dev.street': '100 Harbor Way, Suite 4', 'dev.cityStateZip': 'Wilmington, DE 19801',
    'host.name': 'Harbor Cold Storage LLC, an Arizona limited liability company', 'host.attn': 'Dana Ruiz', 'host.street': '29 W Main St', 'host.cityStateZip': 'Mesa, AZ 85201',
    'host.email': 'office@harborcold.example', 'host.phone': '(555) 010-0111',
    'effectiveDate': '2027-01-15', 'term.option': '1', 'property.address': '29 W Main St', 'property.cityStateZip': 'Mesa, AZ 85201', 'property.apn': '138-45-001', 'config.ftm': true,
    'bess.mw': 1, 'bess.mwh': 2, 'bess.count': 2, 'bess.model': 'Acme Cube 1000', 'site.sqft': 3200, 'utility.provider': 'Salt River Project', 'utility.poi': '12.47 kV pad-mount at the north lot line',
    'rent.rate': 4.5, 'rent.escalationPct': 2, 'legal.cap': 2500, 'law.state': 'Arizona', 'law.venue': 'Maricopa County, Arizona', 'law.mediation': 'Phoenix, Arizona'
  }, extra || {});
}
var SIGNERS = { developer: { name: 'Riley Stone', title: 'Managing Member', email: 'riley@northgate.example' }, host: { name: 'Dana Ruiz', title: 'Owner', email: 'dana@harborcold.example' } };
var BY = { uid: 'u1', email: 'riley@northgate.example', name: 'Riley Stone' }, ID = 'sha-0123456789abcdef', ORG = 'northgate.example';
function draft(fields, extra) {
  extra = extra || {};
  var c = S.compose({ fields: fields === undefined ? full() : fields, clauses: extra.clauses, signers: extra.signers === undefined ? SIGNERS : extra.signers, includePlan: extra.includePlan });
  return S.save(S.fresh(ID, ORG, { id: 'p1', name: 'Mesa cold store' }, BY, 1000), c, extra.plan || null, BY, 1001);
}
function clause(doc, id) {
  var all = [doc.opening].concat(doc.recitals.items), found = null;
  doc.sections.forEach(function (s) { all = all.concat(s.clauses); });
  doc.exhibits.forEach(function (x) { all = all.concat(x.paras); });
  all.push(doc.witness);
  all.forEach(function (c) { if (c.id === id) found = c; });
  return found;
}
function keys() { return { developer: S.token(), host: S.token() }; }
/* every string of a document, joined: the JSON's own braces are not text */
function wordsOf(v, out) {
  out = out || [];
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { wordsOf(v[k], out); });
  return out;
}

/* ── 1. the form's shape ── */
eq(FORM.sections.length, 24, '24 sections');
eq(FORM.sections.map(function (s) { return s.n; }), Array.from({ length: 24 }, function (_, i) { return i + 1; }), 'numbered 1 to 24, in order');
var allClauses = []; FORM.sections.forEach(function (s) { allClauses = allClauses.concat(s.clauses); });
eq(allClauses.length, 78, '78 clauses in the sections, as in the form it was generated from');
eq(allClauses.filter(function (c) { return c.ref; }).length, 46, '46 lettered clauses');
eq(allClauses.filter(function (c) { return /^2d\d+$/.test(c.id); }).length, 11, '11 definitions');
eq(FORM.recitals.items.length, 6, '6 recitals');
eq(FORM.exhibits.map(function (x) { return x.key; }), ['A', 'B', 'C', 'D'], 'Exhibits A to D');
eq(FORM.exhibits.map(function (x) { return x.rows.length; }), [8, 13, 8, 6], 'the exhibit tables\u2019 rows');
eq(FORM.cover.length, 8, 'the cover table');
eq(FORM.sections.filter(function (s) { return s.table; }).map(function (s) { return [s.n, s.table]; }), [[22, 'notices']], 'the notices table sits in Section 22');
eq(FORM.signatures.lines, ['By:', 'Printed Name:', 'Title:', 'Date:'], 'the signature lines');
/* a lettered clause keeps its own letter: 7(b) leads "7(b) …" */
ok(allClauses.filter(function (c) { return c.ref; }).every(function (c) { return c.lead.indexOf(c.ref) === 0 && /^\d+\([a-z]\)$/.test(c.ref) && c.id === c.ref.replace(/[()]/g, ''); }), 'section numbers and clause letters are kept');
var TERMS = S.terms(), termIds = TERMS.map(function (t) { return t.id; });
eq(TERMS.length, 1 + 6 + 78 + 1 + 5, 'every clause can be opened: the opening, recitals, sections, the witness line, the exhibit notes');
eq(new Set(termIds).size, termIds.length, 'clause ids are unique');
ok(['7b', '14a', 'r3'].every(function (id) { return termIds.indexOf(id) >= 0; }), 'ids like 7b, 14a, r3');

/* ── 2. tokens ── */
var rec = draft(), doc = S.documentOf(rec), text = wordsOf(doc).join('\n');
ok(text.indexOf('{{') < 0 && text.indexOf('}}') < 0, 'every token of the form is filled');
ok(text.indexOf(S.BLANK) >= 0, 'a blank nobody filled still prints as a blank (the utility account, here)');
ok(doc.opening.text.indexOf('by and between ' + DEV_NAME + ', a Delaware limited liability company ("' + DEV_SHORT + '"), and the Site Host identified above ("Site Host"). ' + DEV_SHORT + ' and Site Host may be referred to') > 0, 'the developer\u2019s name, state, entity and short name fill the opening');
eq(doc.sections[3].title, 'NORTHGATE\u2019S GENERAL OBLIGATIONS FOR THE SYSTEM AND SERVICES'.replace('\u2019', '\''), 'a heading in capitals takes the short name in capitals');
eq(doc.signatures.heads, ['NORTHGATE STORAGE PARTNERS, LLC ("NORTHGATE")', 'SITE HOST'], 'the signature block\u2019s heads');
eq(doc.header.name, 'NORTHGATE STORAGE PARTNERS, LLC', 'the letterhead');
eq(doc.cover[0].text, 'January 15, 2027', 'a date reads as a date');
ok(doc.cover[3].text.indexOf('\u2612 Front-of-the-Meter (FTM/FOM)    \u2610 Behind-the-Meter (BTM)') === 0, 'a tick box is ticked or not');
ok(doc.cover[4].text.indexOf('\u2612 Option 1') === 0 && doc.cover[4].text.indexOf('\u2610 Option 2') > 0, 'the term election is ticked');
ok(doc.cover[7].text === DEV_NAME + ' ("' + DEV_SHORT + '")  |  Attn: Riley Stone  |  notices@northgate.example  |  (555) 010-0100', 'the developer row of the cover');
var empty = S.documentOf(draft({}, { signers: {} })), emptyText = wordsOf(empty).join('\n');
ok(emptyText.indexOf('{{') < 0 && emptyText.indexOf('}}') < 0, 'an empty agreement has no token left either');
ok(empty.opening.text.indexOf('by and between ' + S.BLANK + ', a [State] [limited liability company / corporation] ("' + S.BLANK + '")') > 0, 'the form\u2019s own bracket prompts stand where nothing is typed');
/* one pass: what a person typed is never read as a token */
var typed = S.documentOf(draft(full({ 'host.name': 'Harbor {{dev.name}} LLC' })));
eq(typed.cover[1].text, 'Harbor {{dev.name}} LLC', 'a typed value is never expanded');

/* ── 3. the wording is the form's own ── */
eq(clause(doc, '1').text, 'The Parties agree that the foregoing Recitals are true, correct, and accurate and are incorporated into and made a substantive part of this Agreement.', 'Section 1');
eq(clause(doc, '2d10').lead + clause(doc, '2d10').text, '"Project Site" means the specific portion of the Property (identified by square footage and site plan in Exhibit B) designated for the installation, operation, maintenance, security, and access of the System.', 'a definition');
eq(clause(doc, '5e').lead + clause(doc, '5e').text, '5(e) No Uninstallation. Will not, and will not permit any third party to, disconnect, shut down (except in an immediate life-safety emergency via the designated emergency disconnect), or uninstall the System.', '5(e)');
eq(clause(doc, '19').text, 'During the Term of this Agreement, neither Party shall use the other Party\'s name, logos, trademarks, or service marks in any press release, case study, or public marketing materials without the other Party\'s prior written approval, which shall not be unreasonably withheld or delayed.', 'Section 19');
eq(doc.witness.text, 'IN WITNESS WHEREOF, the Parties have caused this Site Host Agreement to be executed by their duly authorized representatives as of the Effective Date.', 'the witness line');
eq(doc.title + ' / ' + doc.subtitle, 'SITE HOST AGREEMENT / Modular Battery Energy Storage System (BESS) & Optional Modular Compute Deployment', 'the title and subtitle');
eq(doc.exhibits[0].rows[3], { label: 'Safety & Code Certifications:', text: 'UL 9540, UL 9540A thermal-runaway tested, NFPA 855 compliant, IEEE 1547 interconnection certified' }, 'an Exhibit A row');

/* ── 4. the benchmark sentence ── */
var b7 = clause(doc, '7b').text;
ok(b7.indexOf('square footage (the exact negotiated rate of $4.50 per square foot multiplied by 3,200 square feet, totaling $14,400 per year, set forth in Exhibit B, the "Base Annual Rent")') > 0, '7(b) with no benchmark: the parenthetical is left out');
ok(b7.indexOf('benchmark') < 0, 'and the word is gone');
var bench = S.documentOf(draft(full({ 'benchmark.low': 4.25, 'benchmark.high': 5.75 })));
ok(clause(bench, '7b').text.indexOf('square footage (' + DEV_SHORT + '\'s standard market benchmark averages $4.25 to $5.75 per square foot per year, with the exact negotiated rate of $4.50 per square foot') > 0, '7(b) with both figures: the form\u2019s own sentence');
ok(JSON.stringify(bench.exhibits[1]).indexOf('$4.25') > 0 === (JSON.stringify(FORM.exhibits[1]).indexOf('benchmark.low') > 0), 'Exhibit B carries it wherever the form does');
var half = S.documentOf(draft(full({ 'benchmark.low': 4.25 })));
ok(clause(half, '7b').text.indexOf('benchmark') < 0, 'one figure alone is no benchmark');
ok(wordsOf(bench).join('\n').indexOf('{{') < 0 && wordsOf(half).join('\n').indexOf('{{') < 0, 'no marker is left behind');

/* ── 5. the rent ── */
eq(S.rentAnnual(S.flatOf(rec.fields)), 14400, 'rate \u00d7 square feet');
eq(S.senderView(rec).derived, { 'rent.annual': 14400 }, 'the page is told what was worked out');
var typedRent = draft(full({ 'rent.annual': 15000 }));
ok(clause(S.documentOf(typedRent), '7b').text.indexOf('totaling $15,000 per year') > 0, 'a typed rent wins');
eq(S.senderView(typedRent).derived, {}, 'and nothing is derived then');
ok(doc.exhibits[1].rows[7].text === '$4.50 per sq. ft. / year\nBase Annual Rent (Lump Sum): $14,400 / year   |   Annual Escalation (if Option 1): 2%', 'Exhibit B\u2019s rent row');

/* ── 6. clauses by id ── */
var OV = { '7b': 'For FTM/FOM deployments, {{dev.short}} shall pay Site Host ${{rent.annual}} per year, in advance.', '14a': 'The Term is ten (10) years from the COD.', 'r3': 'WHEREAS, the Parties have agreed a custom recital;' };
var changed = draft(full(), { clauses: OV }), cdoc = S.documentOf(changed);
eq(clause(cdoc, '7b').text, 'For FTM/FOM deployments, Northgate shall pay Site Host $14,400 per year, in advance.', 'a changed clause still takes the form\u2019s values');
ok(clause(cdoc, '7b').changed && clause(cdoc, '14a').changed && clause(cdoc, 'r3').changed && !clause(cdoc, '7a').changed, 'each is marked changed, the others not');
eq(clause(cdoc, '7b').lead, '7(b) Option A \u2014 Front-of-the-Meter (FTM/FOM) Annual Ground Lease. ', 'the clause keeps its number, letter and heading');
eq(S.changedOf(changed).map(function (c) { return c.id; }), ['r3', '7b', '14a'], 'the changed list, in document order');
eq(S.senderView(changed).changed.map(function (c) { return c.ref; }), ['Recital 3', '7(b)', '14(a)'], 'and by reference for a person');
var std7b = TERMS.filter(function (t) { return t.id === '7b'; })[0].standard;
eq(draft(full(), { clauses: { '7b': std7b, '14a': '   ' } }).clauses, {}, 'the standard wording, or nothing, is no change');
eq(S.documentOf(draft(full(), { clauses: {} })), doc, 'put back to standard is the standard document');
refused(function () { S.compose({ clauses: { '99z': 'x' } }); }, 400, /Unknown clause/, 'an unknown clause id');
refused(function () { S.compose({ clauses: { '__proto__x': 'x' } }); }, 400, /Unknown clause/, 'an id that is not a clause');
refused(function () { S.compose({ clauses: { '7b': 42 } }); }, 400, /text/, 'a clause that is not text');
refused(function () { S.compose({ clauses: { '7b': new Array(30000).join('x') } }); }, 400, /too long/, 'a clause far too long');
ok(clause(S.documentOf(draft(full(), { clauses: { '19': 'See {{nothing.here}} and {{line}}.' } })), '19').text.indexOf('{{nothing.here}}') > 0, 'a token the form does not have is left as typed');

/* ── 7. what is still blank ── */
eq(S.blanksOf(rec), [], 'nothing blank on a complete FTM agreement');
var eb = S.blanksOf(draft({}, { signers: {} })).map(function (b) { return b.key; });
ok(['dev.name', 'host.name', 'effectiveDate', 'term.option', 'property.apn', 'bess.mw', 'site.sqft', 'legal.cap', 'law.state', 'config', 'signers.developer.email', 'signers.host.name'].every(function (k) { return eb.indexOf(k) >= 0; }), 'an empty agreement lists them');
ok(eb.indexOf('rent.rate') < 0 && eb.indexOf('compute.modules') < 0 && eb.indexOf('host.emergency') < 0, 'and never one the deal does not need');
eq(S.blanksOf(draft(full({ 'rent.rate': '', 'rent.escalationPct': '' }))).map(function (b) { return b.key; }), ['rent.rate', 'rent.annual', 'rent.escalationPct'], 'FTM on Option 1 needs the rate, the rent and the escalation');
eq(S.blanksOf(draft(full({ 'term.option': '2', 'rent.escalationPct': '' }))).map(function (b) { return b.key; }), ['perf.terms'], 'Option 2 needs its performance terms, not the escalation');
eq(S.blanksOf(draft(full({ 'config.ftm': false, 'config.btm': true, 'rent.rate': '' }))).map(function (b) { return b.key; }), ['btm'], 'BTM needs a fee or a share');
eq(S.blanksOf(draft(full({ 'config.ftm': false, 'config.btm': true, 'rent.rate': '', 'btm.sharePct': 12 }))), [], 'a share answers it');
eq(S.blanksOf(draft(full({ 'config.compute': true }))).map(function (b) { return b.key; }), ['compute.modules', 'compute.itLoad', 'compute.itUnit', 'compute.cooling', 'compute.fiber', 'fiber.provider', 'computePay'], 'compute brings its own');
eq(S.blanksOf(draft(full(), { signers: { developer: SIGNERS.developer, host: { name: 'Dana Ruiz' } } })).map(function (b) { return b.label; }), ['Site Host signatory: title', 'Site Host signatory: email'], 'a signer with no title or email');
refused(function () { S.compose({ fields: { 'dev.email': 'not an email' } }); }, 400, /not an email/, 'a bad email');
refused(function () { S.compose({ fields: { 'effectiveDate': '2027-02-30' } }); }, 400, /not a date/, 'a date that does not exist');
refused(function () { S.compose({ fields: { 'bess.mw': -1 } }); }, 400, /must be a number/, 'a negative size');
refused(function () { S.compose({ fields: { 'term.option': '3' } }); }, 400, /not one of the choices/, 'a choice that is not offered');
refused(function () { S.compose({ signers: { witness: {} } }); }, 400, /Unsupported signer/, 'a third signer');

/* ── 8. the fingerprint ── */
ok(/^[a-f0-9]{64}$/.test(rec.contentHash), 'sha256');
eq(draft().contentHash, rec.contentHash, 'the same content is the same fingerprint');
var seen = {}; seen[rec.contentHash] = 'base';
S.FIELDS.forEach(function (d) {
  var cur = S.flatOf(rec.fields)[d.key], next;
  if (d.t === 'bool') next = !cur;
  else if (d.t === 'choice') next = d.options[d.options.length - 1][0] === cur ? d.options[0][0] : d.options[d.options.length - 1][0];
  else if (d.t === 'date') next = '2028-03-09';
  else if (d.t === 'email') next = 'other@changed.example';
  else if (d.t === 'text' || d.t === 'para') next = 'Changed ' + d.key;
  else next = (cur || 0) + 3;
  var o = {}; o[d.key] = next;
  var h = draft(full(o)).contentHash;
  assert.ok(!seen[h], 'changing ' + d.key + ' moves the fingerprint (it matched ' + seen[h] + ')');
  seen[h] = d.key;
});
count++;
ok(!seen[changed.contentHash] && draft(full(), { clauses: { '7b': OV['7b'] + ' ' + 'More.' } }).contentHash !== changed.contentHash, 'a clause change moves it, and a further word moves it again');
ok(draft(full(), { signers: { developer: SIGNERS.developer, host: { name: 'Dana Ruiz', title: 'Owner', email: 'd.ruiz@harborcold.example' } } }).contentHash !== rec.contentHash, 'a signer change moves it');
var PLAN = { v: 1, unit: 'ft', lot: [0, 0, 400, 0, 400, 300, 0, 300], units: [{ label: 'BESS 1', key: 'bess', ring: [100, 100, 128, 100, 128, 110, 100, 110] }], fences: [{ r: [90, 90, 138, 90, 138, 120, 90, 120] }], pads: [], buildings: [] };
var withPlan = draft(full(), { plan: PLAN });
ok(withPlan.contentHash !== rec.contentHash, 'the plan is part of what is signed');
ok(draft(full(), { plan: PLAN, includePlan: false }).contentHash === rec.contentHash && draft(full(), { plan: PLAN, includePlan: false }).plan === null, 'a plan left out is not stored and not signed');
var shuffled = {}; Object.keys(full()).reverse().forEach(function (k) { shuffled[k] = full()[k]; });
eq(draft(shuffled).contentHash, rec.contentHash, 'the order the fields arrive in changes nothing');
eq(S.stable({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}', 'keys sorted at every depth');

/* ── 9. the status machine, keys, signing ── */
eq(rec.status, 'draft');
eq(S.MOVES, { draft: ['out', 'voided'], out: ['draft', 'executed', 'declined', 'voided'], declined: ['draft', 'voided'], executed: [], voided: [] }, 'the moves');
var K1 = keys(), out = S.send(withPlan, K1, BY, 2000, 'send-1');
ok(/^[a-f0-9]{48}$/.test(K1.developer) && K1.developer !== K1.host, 'a 48-hex key a signer');
eq(out.status, 'out');
ok(typeof out.sealed === 'string' && S.sha256(out.sealed) === out.contentHash && S.intact(out), 'sending seals the content; the fingerprint is its sha256');
eq(out.contentHash, withPlan.contentHash, 'and it is the fingerprint the draft showed');
var stored = JSON.stringify(out);
ok(stored.indexOf(K1.developer) < 0 && stored.indexOf(K1.host) < 0, 'no key is stored');
eq([out.links.developer.keyHash, out.links.host.keyHash], [S.hashKey(K1.developer), S.hashKey(K1.host)], 'only its sha256');
eq(S.roleOfKey(out, K1.developer), { role: 'developer', mode: 'sign' });
eq(S.roleOfKey(out, K1.host), { role: 'host', mode: 'sign' });
eq(S.roleOfKey(out, S.token()), null, 'another key opens nothing');
eq(S.roleOfKey(out, K1.host.toUpperCase()), null, 'nor a key that is not 48 lower-case hex');
ok(S.verifyKey(K1.host, out.links.host.keyHash) && !S.verifyKey(K1.host, out.links.developer.keyHash) && !S.verifyKey('', out.links.host.keyHash) && !S.verifyKey(K1.host, null), 'verifyKey');
ok(/timingSafeEqual/.test(read('api/_lib/site-host-agreement.js')), 'compared in constant time');
var v1 = S.viewed(out, 'host', 2100);
eq(v1.links.host.viewedAt, 2100, 'the first view is recorded');
eq(S.viewed(v1, 'host', 2200), null, 'once');
var SIG = { name: 'Dana Ruiz', title: 'Owner', signature: 'Dana Ruiz', consent: true, contentHash: out.contentHash };
var META = { at: 3000, ipHash: S.ipHash('203.0.113.9', ORG), userAgent: 'TestBrowser/1', via: 'link' };
refused(function () { S.sign(out, 'host', Object.assign({}, SIG, { consent: 'true' }), META); }, 400, /agree to sign/, 'consent is the literal true');
refused(function () { S.sign(out, 'host', Object.assign({}, SIG, { consent: 1 }), META); }, 400, /agree to sign/, 'not 1');
refused(function () { S.sign(out, 'host', Object.assign({}, SIG, { name: ' ' }), META); }, 400, /full name/, 'a name');
refused(function () { S.sign(out, 'host', Object.assign({}, SIG, { title: '' }), META); }, 400, /title/, 'a title');
refused(function () { S.sign(out, 'host', Object.assign({}, SIG, { signature: '' }), META); }, 400, /signature/, 'a signature');
refused(function () { S.sign(out, 'host', Object.assign({}, SIG, { contentHash: rec.contentHash }), META); }, 409, /changed after you opened it/, 'a fingerprint that is not this document\u2019s');
refused(function () { S.sign(out, 'witness', SIG, META); }, 400, /Unknown signer/, 'a role that does not sign');
refused(function () { S.sign(withPlan, 'host', Object.assign({}, SIG, { contentHash: withPlan.contentHash }), META); }, 409, /a draft and cannot be signed/, 'a draft is not signed');
var tampered = JSON.parse(JSON.stringify(out)); tampered.sealed = tampered.sealed.replace('14,400', '1,440');
ok(!S.intact(tampered), 'a stored copy that was altered no longer matches');
refused(function () { S.sign(tampered, 'host', SIG, META); }, 409, /does not match its fingerprint/, 'and cannot be signed');
var s1 = S.sign(out, 'host', SIG, META);
eq(s1.status, 'out', 'one signature leaves it out');
eq(s1.signatures.host, { name: 'Dana Ruiz', title: 'Owner', signature: 'Dana Ruiz', consent: true, at: 3000, ipHash: META.ipHash, userAgent: 'TestBrowser/1', contentHash: out.contentHash, via: 'link', uid: null, email: 'dana@harborcold.example' }, 'what a signature records');
refused(function () { S.sign(s1, 'host', SIG, META); }, 409, /already signed for the Site Host/, 'nobody signs twice');
refused(function () { S.decline(s1, 'host', 'changed my mind', META); }, 409, /already signed/, 'or declines after signing');
var s2 = S.sign(s1, 'developer', { name: 'Riley Stone', title: 'Managing Member', signature: 'R. Stone', consent: true, contentHash: out.contentHash }, { at: 4000, ipHash: 'x', userAgent: 'ua', via: 'workspace', uid: 'u1', email: 'riley@northgate.example' });
eq([s2.status, s2.executedAt], ['executed', 4000], 'the last signature executes it');
eq(s2.events.map(function (e) { return e.what; }), ['created', 'sent', 'signed', 'signed', 'executed'], 'the history only grows');
refused(function () { S.save(s2, S.compose({ fields: full(), signers: SIGNERS }), null, BY, 5000); }, 409, /signed by both parties and cannot be changed/, 'an executed agreement is never edited');
refused(function () { S.cancel(s2, 'oops', BY, 5000); }, 409, /cannot be voided here/, 'nor voided');
refused(function () { S.send(s2, keys(), BY, 5000, 'x'); }, 409, /cannot become/, 'nor sent again');
refused(function () { S.sign(s2, 'host', SIG, META); }, 409, /already signed by both/, 'nor signed again');
var cert = S.certificate(s2);
eq([cert.id, cert.fingerprint, cert.algorithm, cert.executedAt], [ID, out.contentHash, 'SHA-256', 4000], 'the certificate');
eq(cert.signers.map(function (s) { return [s.roleLabel, s.party, s.name, s.title, s.signedAt, s.email, s.via]; }), [
  ['Developer', DEV_NAME, 'Riley Stone', 'Managing Member', 4000, 'riley@northgate.example', 'Signed in to the developer\'s workspace'],
  ['Site Host', 'Harbor Cold Storage LLC, an Arizona limited liability company', 'Dana Ruiz', 'Owner', 3000, 'dana@harborcold.example', 'The link emailed to this address']], 'who signed, as whom, when and how');
eq(S.certificate(s1), null, 'no certificate before both have signed');
/* a copy key opens the executed copy and signs nothing */
var CK = keys(), s3 = S.withCopyKeys(s2, CK);
eq(S.roleOfKey(s3, CK.host), { role: 'host', mode: 'copy' });
eq(S.roleOfKey(s3, K1.host), { role: 'host', mode: 'sign' }, 'the signing link still opens the copy');
ok(JSON.stringify(s3).indexOf(CK.host) < 0, 'and is stored as a hash too');
/* editing after a send: a draft again, the links dead, the signature gone */
var edited = S.save(s1, S.compose({ fields: full({ 'rent.rate': 5 }), signers: SIGNERS }), PLAN, BY, 6000);
eq([edited.status, edited.links, edited.sealed, edited.signatures], ['draft', null, null, { developer: null, host: null }], 'edit after send returns to draft');
eq(S.roleOfKey(edited, K1.host), null, 'and the links that were mailed open nothing');
ok(edited.contentHash !== out.contentHash, 'with a new fingerprint');
eq(edited.events[edited.events.length - 1].what, 'edited');
/* a re-send keeps the content and the signature; the old links die */
var K2 = keys(), again = S.send(s1, K2, BY, 7000, 'send-2');
eq([again.status, again.contentHash, again.sendCount, !!again.signatures.host], ['out', out.contentHash, 2, true], 'sent again: the same document, the signature kept');
eq([S.roleOfKey(again, K1.host), S.roleOfKey(again, K2.host)], [null, { role: 'host', mode: 'sign' }], 'only the new link opens it');
refused(function () { S.send(tampered, keys(), BY, 7000, 'x'); }, 409, /does not match its fingerprint/, 'an altered copy is not sent again');
refused(function () { S.send(draft(full(), { signers: { developer: SIGNERS.developer, host: { name: 'Same', title: 'Owner', email: SIGNERS.developer.email } } }), keys(), BY, 1, 'x'); }, 400, /different email addresses/, 'one address cannot be both signers');
refused(function () { S.send(draft(full(), { signers: { developer: SIGNERS.developer } }), keys(), BY, 1, 'x'); }, 400, /Site Host signatory's email/, 'a signer with no address');
refused(function () { S.send(rec, { developer: 'short', host: S.token() }, BY, 1, 'x'); }, 500, /Invalid link/, 'a key that is not a key');
refused(function () { S.decline(out, 'host', ' ', { at: 8000 }); }, 400, /Say why you are declining/, 'a decline says why');
var dec = S.decline(out, 'host', 'The rate is not what we discussed.', { at: 8000, ipHash: 'x' });
eq([dec.status, dec.declined.role, dec.declined.reason], ['declined', 'host', 'The rate is not what we discussed.']);
refused(function () { S.sign(dec, 'developer', SIG, META); }, 409, /declined and cannot be signed/, 'a declined agreement is not signed');
eq(S.save(dec, S.compose({ fields: full(), signers: SIGNERS }), null, BY, 9000).status, 'draft', 'it is edited and goes out again');
var gone = S.cancel(out, 'Deal off', BY, 9000);
eq([gone.status, gone.links, gone.voided.reason], ['voided', null, 'Deal off']);
eq(S.roleOfKey(gone, K1.host), null, 'a voided agreement\u2019s links are dead');
refused(function () { S.save(gone, S.compose({}), null, BY, 9500); }, 409, /voided and cannot be changed/, 'and it stays voided');
refused(function () { S.cancel(gone, '', BY, 9600); }, 409, /cannot become/, 'once');
ok(S.validId(S.newId()) && !S.validId('sha-XYZ') && !S.validId('qt-0123456789abcdef'), 'ids are sha- and 16 hex');

/* ── 10. the views ── */
var hostView = S.signerView(v1, 'host', 'sign', { name: 'Northgate', accent: '#1F4E79', attribution: 'Prepared with OMEGA' }), hv = JSON.stringify(hostView);
eq(Object.keys(hostView).sort(), ['certificate', 'declined', 'document', 'executedAt', 'fingerprint', 'form', 'id', 'parties', 'plan', 'seller', 'sentAt', 'signatures', 'status', 'you'].sort(), 'a signer\u2019s view, key by key');
function keysOf(v, out) {
  out = out || {};
  if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { if (!Array.isArray(v)) out[k] = 1; keysOf(v[k], out); });
  return out;
}
var hk = keysOf(hostView);
['keyHash', 'copyHash', 'ipHash', 'userAgent', 'events', 'links', 'sealed', 'createdBy', 'updatedBy', 'uid', 'orgId', 'email', 'via', 'contentHash', 'reason', 'sendCount', 'sentBy'].forEach(function (k) {
  assert.ok(!hk[k], 'the Site Host\u2019s view never carries a key called ' + k);
});
[out.links.developer.keyHash, out.links.host.keyHash, 'riley@northgate.example'].forEach(function (w) {
  assert.ok(hv.indexOf(w) < 0, 'the Site Host\u2019s view never carries ' + w);
});
count++;
eq(hostView.you, { role: 'host', roleLabel: 'Site Host', name: 'Dana Ruiz', title: 'Owner', signed: false, canSign: true });
eq(hostView.parties.map(function (p) { return [p.roleLabel, p.party, p.signer, p.signedAt]; }), [['Developer', DEV_NAME, { name: 'Riley Stone', title: 'Managing Member' }, null], ['Site Host', 'Harbor Cold Storage LLC, an Arizona limited liability company', { name: 'Dana Ruiz', title: 'Owner' }, null]]);
eq(hostView.document, JSON.parse(out.sealed).document, 'what a signer reads is the sealed text');
eq(hostView.plan, PLAN, 'with its plan');
var devAfter = S.signerView(s1, 'developer', 'sign', null), da = JSON.stringify(devAfter);
ok(da.indexOf(META.ipHash) < 0 && da.indexOf('TestBrowser') < 0 && da.indexOf('dana@harborcold.example') < 0, 'the other signer\u2019s ip hash, browser and address are never shown');
eq(devAfter.signatures.host, { name: 'Dana Ruiz', title: 'Owner', signature: 'Dana Ruiz', at: 3000 }, 'only the signature itself');
eq(S.signerView(s3, 'host', 'copy', null).you.canSign, false, 'a copy link never signs');
ok(S.signerView(s3, 'host', 'copy', null).certificate && S.signerView(s3, 'host', 'copy', null).status === 'executed', 'the executed copy carries its certificate');
eq(S.signerView(dec, 'developer', 'sign', null).declined, { roleLabel: 'Site Host', at: 8000 }, 'a decline shows who and when, not the words');
eq(S.signerView(gone, 'host', 'sign', null).document, null, 'a voided agreement shows nothing');
var sv = S.senderView(s1), svt = JSON.stringify(sv);
ok(svt.indexOf('keyHash') < 0 && svt.indexOf('copyHash') < 0 && svt.indexOf('ipHash') < 0 && svt.indexOf(out.links.host.keyHash) < 0 && svt.indexOf(META.ipHash) < 0, 'the sender never gets a key hash or an ip hash either');
eq(sv.links.map(function (l) { return [l.role, l.email, l.sentAt, l.viewedAt, l.signedAt]; }), [['developer', 'riley@northgate.example', 2000, null, null], ['host', 'dana@harborcold.example', 2000, null, 3000]], 'where it stands, for the sender');
ok(sv.sealed === true && sv.intact === true && sv.events.length === 3 && sv.fields['dev.name'] === DEV_NAME, 'and its own record');
var pv = S.previewView(S.compose({ fields: full(), signers: SIGNERS }), null, null);
eq([pv.status, pv.preview, pv.blanks.length, pv.fingerprint.length, pv.certificate], ['draft', true, 0, 64, null], 'a preview is a draft nobody stored');
eq(S.listView(s2), { id: ID, status: 'executed', projectId: 'p1', projectName: 'Mesa cold store', host: 'Harbor Cold Storage LLC, an Arizona limited liability company', property: '29 W Main St', signed: { developer: true, host: true }, updatedAt: 4000, sentAt: 2000, executedAt: 4000 }, 'a row of the list');

/* ── 11. no bank detail has anywhere to go ── */
ok(S.FIELDS.every(function (d) { return !/bank|routing|aba\b|iban|swift|ach\b|ein\b|tax id/i.test(d.key + ' ' + d.label); }), 'no field of the form is a bank detail');
refused(function () { S.compose({ fields: { 'bank.routing': '021000021' } }); }, 400, /Unsupported field/, 'a routing number has no field');
refused(function () { S.compose({ fields: { 'host.account': '123456789' } }); }, 400, /Unsupported field/, 'nor an account number');
var exC = doc.exhibits[2], otherC = S.documentOf(draft(full({ 'host.name': 'Somebody Else Inc.', 'host.email': 'x@y.example', 'utility.account': '998877' }))).exhibits[2];
eq(exC.rows, otherC.rows, 'Exhibit C reads the same whatever was typed: nothing fills it');
ok(exC.rows.every(function (r) { return r.text.replace(/[_\s|:]|Name|Title|Date|\u2610|Business Checking|Business Savings/g, '') === ''; }), 'its rows are lines and two unticked boxes');
ok(/completed by the Site Host by hand on the executed copy and delivered to Northgate separately\. Bank details are not collected, transmitted or stored through this platform\./.test(exC.platformNote), 'and the document says so');
eq(doc.exhibits.filter(function (x) { return x.platformNote; }).map(function (x) { return x.key; }), ['C'], 'on Exhibit C alone');

/* ── 12. what is already known, and where from ── */
function drawing() {
  var d = D.create(); d.address = '29 W Main St, Mesa, AZ 85201';
  d.entities.push({ id: 'lot', type: 'polygon', layer: 'site', closed: true, pts: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }], label: 'Parcel 138-45-001', parcel: { apn: '138-45-001', acres: 2.75, county: 'Maricopa', source: 'county' } });
  d.entities.push({ id: 'b1', type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 1', x: 100, y: 100, w: 28, h: 10, rot: 0, kw: 500, kwh: 1000, mfr: 'Acme', model: 'Cube 1000', pad: { on: true } });
  d.entities.push({ id: 'b2', type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 2', x: 100, y: 130, w: 28, h: 10, rot: 0, kw: 500, kwh: 1000, mfr: 'Acme', model: 'Cube 1000' });
  d.entities.push({ id: 'o1', type: 'obstruction', layer: 'site', closed: true, pts: [{ x: 250, y: 50 }, { x: 380, y: 50 }, { x: 380, y: 200 }, { x: 250, y: 200 }], label: 'Warehouse', building: { heightFt: 29 } });
  var st = D.createState(d); D.guard(st, ['b1', 'b2'], {});
  return st.doc;
}
var PROJECT = { id: 'p1', name: 'Mesa cold store', address: '29 W Main St, Mesa, AZ 85201', orgId: ORG, editor: 'v2', editorV2: D.serialize(drawing()) };
var BRAND = { name: 'Northgate', tagline: 'Storage where the grid needs it', company: { legalName: DEV_NAME, address: { line1: '100 Harbor Way', line2: 'Suite 4', city: 'Wilmington', state: 'DE', postalCode: '19801' }, phone: '(555) 010-0100', email: 'notices@northgate.example', website: 'https://northgate.example' } };
var pre = S.prefill(PROJECT, { name: 'Northgate' }, BRAND, null);
eq([pre.fields['dev.name'], pre.sources['dev.name']], [DEV_NAME, 'from your company record'], 'the developer is the workspace\u2019s own company');
eq([pre.fields['dev.street'], pre.fields['dev.cityStateZip'], pre.fields['dev.email'], pre.fields['dev.phone']], ['100 Harbor Way, Suite 4', 'Wilmington, DE 19801', 'notices@northgate.example', '(555) 010-0100']);
eq([pre.fields['dev.tagline'], pre.sources['dev.tagline']], ['Storage where the grid needs it', 'from your workspace record'], 'the line under the name is the workspace\u2019s own');
eq([pre.fields['dev.short'], pre.sources['dev.short']], ['Developer', 'a neutral word; put your own short name'], 'no short name is invented');
eq([pre.fields['property.address'], pre.fields['property.cityStateZip'], pre.sources['property.address']], ['29 W Main St', 'Mesa, AZ 85201', 'from the drawing']);
eq([pre.fields['property.apn'], pre.sources['property.apn']], ['138-45-001', 'from the parcel record']);
eq([pre.fields['bess.mw'], pre.fields['bess.mwh'], pre.fields['bess.count'], pre.fields['bess.model'], pre.sources['bess.model']], [1, 2, 2, 'Acme Cube 1000', 'from the drawing']);
ok(pre.fields['site.sqft'] > 1000 && pre.sources['site.sqft'] === 'from the drawing: the fenced yard', 'the Project Site is the fenced yard that was drawn');
eq([pre.fields['law.state'], pre.sources['law.state']], ['Arizona', 'suggested from the site address']);
ok(pre.hasDrawing && !('host.name' in pre.fields) && !('rent.rate' in pre.fields) && !('config.ftm' in pre.fields), 'the Site Host, the money and the configuration are never guessed');
ok(Object.keys(pre.fields).every(function (k) { return pre.sources[k]; }), 'every prefilled field says where it came from');
eq(S.compose({ fields: pre.fields }).fields.dev.name, DEV_NAME, 'and what is prefilled composes');
/* the workspace's last agreement fills the developer's block where the record is silent */
var last = draft(full({ 'dev.attn': 'Riley Stone', 'dev.entityState': 'Delaware', 'benchmark.low': 4.25, 'benchmark.high': 5.75 }));
var pre2 = S.prefill(PROJECT, { name: 'Northgate' }, BRAND, last);
eq([pre2.fields['dev.entityState'], pre2.sources['dev.entityState'], pre2.fields['dev.short'], pre2.sources['dev.short']], ['Delaware', 'from your last agreement', DEV_SHORT, 'from your last agreement']);
eq([pre2.fields['benchmark.low'], pre2.fields['benchmark.high'], pre2.sources['benchmark.high']], [4.25, 5.75, 'from your last agreement'], 'its own benchmark is its own to keep');
eq([pre2.signers.developer, pre2.signerSources.developer], [SIGNERS.developer, 'from your last agreement'], 'and who signs for it');
eq(pre2.sources['dev.name'], 'from your company record', 'the company record still comes first');
ok(!('host.name' in pre2.fields) && pre2.signers.host.email === '' && !('rent.rate' in pre2.fields), 'the last deal\u2019s Site Host and rent are never carried over');
var bare = S.prefill({ id: 'p9', address: '' }, null, null, null);
eq([bare.fields, bare.hasDrawing], [{ 'dev.short': 'Developer' }, false], 'a project with nothing known prefills nothing');
/* the plan: feet, north up, built from the saved drawing only */
var plan = S.planOf(PROJECT);
eq([plan.v, plan.unit, plan.lot, plan.units.length, plan.fences.length, plan.pads.length, plan.buildings.length], [1, 'ft', [0, 0, 400, 0, 400, 300, 0, 300], 2, 1, 1, 1], 'Schedule B-1: the lot, the units, the yard, the pad, the building');
eq(plan.units[0], { label: 'BESS 1', key: 'bess', ring: [86, 95, 114, 95, 114, 105, 86, 105] }, 'a unit at its true footprint');
ok(JSON.stringify(plan).indexOf('Maricopa') < 0 && JSON.stringify(plan).indexOf('acres') < 0 && JSON.stringify(plan).indexOf('heightFt') < 0, 'line work only: no parcel record rides on it');
ok(JSON.stringify(plan).indexOf('[[') < 0, 'no array of arrays (the database refuses one)');
eq(S.planOf({ id: 'p9' }), null, 'no drawing, no plan');
/* the plan's names: six units in a row, shoulder to shoulder, and no two names share space */
(function () {
  function bx(x, y, w, h) { return [x, y, x + w, y, x + w, y + h, x, y + h]; }
  var tight = { v: 1, unit: 'ft', lot: [-400, -300, 60, -300, 60, 60, -400, 60], fences: [], pads: [], buildings: [], units: [
    { label: 'BESS', ring: bx(-70, -10, 20, 8) }, { label: 'Step-up transformer', ring: bx(-38, -9, 8, 6) }, { label: 'AC disconnect', ring: bx(-22, -7, 3, 2) },
    { label: 'Switchgear', ring: bx(-16, -8, 10, 4) }, { label: 'Revenue meter', ring: bx(4, -7, 2, 2) }, { label: 'Utility point of interconnection', ring: bx(11, -8, 4, 4) }] };
  var svg = DOC.plan(tight).split('data-plan="site"')[1] || '', re = /<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="middle" font-size="8.5"[^>]*>([^<]*)<\/text>/g, m, list = [], i, k;
  while ((m = re.exec(svg))) list.push({ x: +m[1], y: +m[2], w: m[3].length * 8.5 * 0.5 });
  eq(list.length, 6, 'every unit on the detail is named');
  for (i = 0; i < list.length; i++) for (k = i + 1; k < list.length; k++) ok(!(Math.abs(list[i].x - list[k].x) < (list[i].w + list[k].w) / 2 && Math.abs(list[i].y - list[k].y) < 9), 'two names never share space');
  ok(svg.lastIndexOf('PROJECT SITE (DETAIL)') > svg.lastIndexOf('fill-opacity=".92"'), 'the title, scale bar and north arrow sit on a backing the lot line cannot cross');
})();
eq(S.planOf({ id: 'p9', editorV2: { schema: 'something/else', entities: [] } }), null, 'a drawing of another kind is not read');
eq([S.stateOf('1 Main St, Springfield, IL 62701'), S.stateOf('1 Main St, Springfield, IL, USA'), S.stateOf('Somewhere')], ['Illinois', 'Illinois', '']);

/* ── 13. the renderer ── */
var view = S.senderView(withPlan), html = DOC.body(view);
eq((html.match(/data-section="/g) || []).length, 24, 'every section is drawn');
eq((html.match(/data-exhibit="[^"]+"/g) || []).map(function (m) { return m.slice(14, -1); }), ['A', 'B', 'B-1', 'C', 'D'], 'Exhibits A to D, Schedule B-1 after B');
eq((html.match(/data-clause="/g) || []).length, 91, 'every clause');
ok(/class="sha-doc sha-marked" data-status="draft"/.test(html) && html.indexOf('>DRAFT<') > 0, 'a draft says DRAFT across it');
ok(html.indexOf('NORTHGATE STORAGE PARTNERS, LLC') > 0 && html.indexOf('SITE HOST AGREEMENT') > 0 && html.indexOf('sha-subtitle') > 0, 'the letterhead, the title and the subtitle');
ok(html.indexOf('<span class="sha-box sha-on"') > 0 && html.indexOf('<span class="sha-box" aria-label="not ticked">') > 0, 'tick boxes are drawn, ticked and not');
ok(html.indexOf('<span class="sha-blank">') > 0 && html.indexOf('<span class="sha-line">') > 0, 'a blank is marked; a line to complete by hand is a line');
ok(/<span class="sha-n">7\.<\/span>SITE HOST COMPENSATION/.test(html), 'numbered section headings');
ok(html.indexOf('<span class="sha-lead">7(b) Option A') > 0, 'lettered clauses with their bold lead');
ok(html.indexOf('data-signatures="1"') > 0 && html.indexOf('data-signer="developer"') > 0 && html.indexOf('data-signer="host"') > 0, 'the two-column signature block');
ok(html.indexOf('class="sha-val sha-pre">Riley Stone<') > 0 && html.indexOf('sha-script') < 0, 'unsigned: the printed names, blank signature lines');
ok(html.indexOf('data-bank-note="1"') > 0 && html.indexOf('Bank details are not collected') > 0, 'Exhibit C says bank details are completed by hand');
var svg = html.slice(html.indexOf('data-plan="property"'), html.indexOf('sha-legend'));
ok(/<svg[^>]+viewBox="0 0 720 \d+"/.test(svg) && svg.indexOf('>N<') > 0 && / ft<\/text>/.test(svg) && (svg.match(/<polygon/g) || []).length >= 4, 'Schedule B-1 is line work with a north arrow and a scale bar');
ok(svg.indexOf('<image') < 0 && html.indexOf('<img') < 0, 'and no imagery');
ok(html.indexOf('data-plan="site"') > 0, 'a small yard on a large lot is drawn again, close up');
ok(DOC.body(S.senderView(rec)).indexOf('<svg') < 0, 'no plan, no drawing');
/* north is up: the lot's north edge (y = 300) is drawn above its south edge */
var lotPts = /<polygon points="([^"]+)" fill="#FCFBF7"/.exec(svg)[1].split(' ').map(function (p) { return p.split(',').map(Number); });
ok(lotPts[0][1] > lotPts[2][1] && lotPts[0][0] < lotPts[1][0], 'north up, east right');
/* every string is escaped */
var evil = draft(full({ 'host.name': '<img src=x onerror=alert(1)> & "Co"', 'site.rules': '</td><script>bad()</script>' }), { clauses: { '19': '<b onmouseover=x>Publicity</b> {{host.name}}' }, signers: { developer: SIGNERS.developer, host: { name: '<svg onload=1>', title: '"><i>', email: 'dana@harborcold.example' } } });
var eh = DOC.body(S.senderView(evil));
ok(eh.indexOf('<img') < 0 && eh.indexOf('<script') < 0 && eh.indexOf('<b onmouseover') < 0 && eh.indexOf('<svg onload') < 0 && eh.indexOf('<i>') < 0, 'nothing typed is ever markup');
ok(eh.indexOf('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Co&quot;') > 0 && eh.indexOf('&lt;script&gt;bad()&lt;/script&gt;') > 0, 'it prints as text');
/* out, then executed */
var oh = DOC.body(S.signerView(s1, 'developer', 'sign', null));
ok(oh.indexOf('>FOR SIGNATURE<') > 0 && oh.indexOf('data-status="out"') > 0, 'out for signature says so');
ok(/data-signer="host">.*?class="sha-val sha-script">Dana Ruiz</.test(oh) && oh.indexOf('Signed electronically January 1, 1970') > 0, 'a recorded signature is drawn in a script hand with its date');
ok(/data-signer="developer">.*?class="sha-val">&nbsp;</.test(oh), 'the other column still has its blank line');
ok(oh.indexOf('data-certificate') < 0, 'no certificate yet');
var xh = DOC.body(S.signerView(s3, 'host', 'copy', null));
ok(xh.indexOf('sha-marked') < 0 && xh.indexOf('sha-wm') < 0 && xh.indexOf('data-status="executed"') > 0, 'the executed copy carries no watermark');
ok(xh.indexOf('data-certificate="1"') > 0 && xh.indexOf(out.contentHash) > 0 && xh.indexOf('SIGNATURE CERTIFICATE') > 0 && xh.indexOf('not a notarisation') > 0, 'and its certificate, with the fingerprint and what it is not');
ok((xh.match(/sha-script/g) || []).length === 2, 'both signatures');
ok(DOC.body(S.signerView(gone, 'host', 'sign', null)).indexOf('cannot be shown') > 0, 'a view with no document draws nothing');
var whole = DOC.document(view);
ok(whole.indexOf('<!DOCTYPE html>') === 0 && /@page\{size:letter;margin:\.85in/.test(whole) && whole.indexOf('name="referrer" content="no-referrer"') > 0, 'a whole US-Letter document');
ok(whole.indexOf('Page " counter(page) " of " counter(pages)') > 0 && whole.indexOf('SITE HOST AGREEMENT  |  MODULAR BESS') > 0, 'with the running header and page numbers');
ok(DOC.document(S.senderView(evil)).indexOf('<img') < 0, 'escaped there too');
var rsrc = read('omega-sha-doc.js');
ok(!/\bfetch\s*\(|XMLHttpRequest|\.innerHTML/.test(rsrc), 'the renderer fetches nothing');
ok(!/\brent\b|sqft|annual|benchmark|\* *100\b|toFixed/i.test(rsrc), 'and does no arithmetic on money: it prints what the server filled');
eq(typeof DOC.print, 'function'); ok(DOC.css().indexOf('.sha-doc') === 0, 'its styles are scoped');

/* ── 14. the shipped files ── */
var OWN = ['api/_lib/site-host-agreement.js', 'api/_lib/site-host-form.js', 'api/site-host-agreement.js', 'omega-sha-doc.js', 'agreement.html', 'omega-editor-v2-agreement.js',
  'scripts/tests/tsitehostagreement.js', 'scripts/test-site-host-agreement.js', 'scripts/render-site-host-agreement.js'];
OWN.forEach(function (f) { assert.ok(fs.existsSync(path.join(ROOT, f)), f + ' exists'); assert.ok(read(f).slice(0, 400).indexOf('\u00a9 2025\u20132026 ClearSky Energy Solutions LLC. Proprietary and Confidential.') >= 0, f + ' carries the notice'); });
count++;
var page = read('agreement.html'), inline = (/<script>([\s\S]*?)<\/script>/.exec(page) || [])[1] || '', dialog = read('omega-editor-v2-agreement.js');
[['omega-sha-doc.js', rsrc], ['omega-editor-v2-agreement.js', dialog], ['agreement.html (script)', inline]].forEach(function (p) {
  var code = p[1].replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/=>|\bconst\s|\blet\s|`|\basync\s|\bawait\s|\bclass\s/.test(code), p[0] + ' is ES5');
  assert.ok(!/\b(confirm|alert|prompt)\s*\(/.test(code), p[0] + ' never asks through a browser popup');
});
count++;
ok(inline.length > 2000 && /<meta name="referrer" content="no-referrer">/.test(page) && /<meta name="robots" content="noindex,nofollow">/.test(page), 'the public page sends no referrer and is not indexed');
ok(!/firebase|omega-tenant|omega-brand|omega-sso|https?:\/\/[a-z]/i.test(page.replace(/<!--[\s\S]*?-->/g, '').replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')), 'no tenant runtime, no Firebase, no third-party address');
ok(/Exhibit C \(bank details for payment\) is <b>not<\/b> filled in here/.test(page) && /not a notarisation/.test(page) && /Exhibit D/.test(page), 'it says what signing here is, and that bank details go by hand');
ok(/OmegaEditorV2Agreement = \{ open: open/.test(dialog) && /\/workspace#module-maximus/.test(dialog) && /Exhibit C/.test(dialog), 'the dialog exposes open(ctx), names the module and says where bank details go');
var door = read('api/site-host-agreement.js');
ok(/withModuleAnyPlan\(caller, 'maximus'/.test(door) && /Cache-Control', 'no-store'/.test(door), 'the door asks for Omega Maximus and is never cached');

/* ── 15. nothing of the company whose form this was ──
   The form was generated from one developer's own agreement. Its name (which
   is also inside its email address and its website), its short name, its
   signatory, the line under its letterhead and its rent benchmark must be
   in NO file of this feature. This check knows them only as salted hashes:
   each file is lower-cased and stripped to letters and digits, and every
   run of the right length is compared. Its phone number is deliberately
   NOT listed: ten digits are few enough that a hash of them could be worked
   back out, so no fingerprint of it is kept; the form test below holds the
   {{dev.phone}} token where it stood. */
var SALT = 'site-host-form/literals/1:';
function hh(s) { return crypto.createHash('sha256').update(SALT + s).digest('hex').slice(0, 24); }
function fnv(s, from, n) { var x = 2166136261, i; for (i = from; i < from + n; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x >>> 0; }
var RUNS = [
  { what: 'the company name (also its email and website)', n: 22, f: 3198542529, h: 'abde5e240c2d400f5aa09a0a' },
  { what: 'the first two words of the company name', n: 14, f: 4279016398, h: 'c46d55cf3bc058ad8f5541ae' },
  { what: 'the person', n: 12, f: 248153445, h: '84759ba3e7c0dcd5fc927327' },
  { what: 'the person\u2019s surname', n: 6, f: 3633337853, h: '5e16ea566687370c4bfb9def' },
  { what: 'the line under the letterhead', n: 71, f: 4165527373, h: 'c95bd42f5853447df25042af' }
];
var WORDS = [{ what: 'the short name', h: '4f1925191089837494f32f14' }];
var DECIMALS = [{ what: 'the low benchmark figure', h: '9b2927b041afd7efdb851642' }, { what: 'the high benchmark figure', h: '4440910addc86d1b080bc4eb' }];
function literalsIn(textOfFile) {
  var lower = textOfFile.toLowerCase(), sq = lower.replace(/[^a-z0-9]/g, ''), found = [], i, k, r;
  for (k = 0; k < RUNS.length; k++) {
    r = RUNS[k];
    for (i = 0; i + r.n <= sq.length; i++) if (fnv(sq, i, r.n) === r.f && hh(sq.substr(i, r.n)) === r.h) { found.push(r.what); break; }
  }
  var words = {}, decs = {};
  (lower.match(/[a-z0-9]+/g) || []).forEach(function (w) { words[w] = 1; });
  (lower.match(/(?<![\d.])\d+\.\d\d(?!\d)/g) || []).forEach(function (w) { decs[w] = 1; });
  WORDS.forEach(function (w) { if (Object.keys(words).some(function (x) { return x.length <= 6 && hh(x) === w.h; })) found.push(w.what); });
  DECIMALS.forEach(function (w) { if (Object.keys(decs).some(function (x) { return hh(x) === w.h; })) found.push(w.what); });
  return found;
}
OWN.forEach(function (f) { assert.deepEqual(literalsIn(read(f)), [], f + ' carries a detail of the company whose form this was'); });
count++;
/* the check can see: a stand-in planted in a copy of a file is found, spaced, cased or joined */
function plant(what, n, value) { var r = { what: what, n: value.toLowerCase().replace(/[^a-z0-9]/g, '').length, f: 0, h: '' }; r.f = fnv(value.toLowerCase().replace(/[^a-z0-9]/g, ''), 0, r.n); r.h = hh(value.toLowerCase().replace(/[^a-z0-9]/g, '')); return r; }
var keep = RUNS.slice(), keepW = WORDS.slice(), keepD = DECIMALS.slice();
RUNS.push(plant('a planted company', 0, 'Zebra Quarry Holdings')); RUNS.push(plant('a planted phone', 0, '(555) 019-9321'));
WORDS.push({ what: 'a planted short name', h: hh('zqh') }); DECIMALS.push({ what: 'a planted figure', h: hh('3.33') });
eq(literalsIn('/* notes */ var a = "ZEBRA QUARRY HOLDINGS, LLC";'), ['a planted company'], 'the name in capitals');
eq(literalsIn('mailto:ops@zebra-quarry-holdings.example'), ['a planted company'], 'inside an email address');
eq(literalsIn('call 555.019.9321 today'), ['a planted phone'], 'a phone number however it is punctuated');
eq(literalsIn('("ZQH") shall pay $3.33 per square foot'), ['a planted short name', 'a planted figure'], 'the short name as a word, and the figure');
eq(literalsIn('zqhx 13.33 3.330 nothing here'), [], 'and not a longer word or another number');
RUNS.length = keep.length; WORDS.length = keepW.length; DECIMALS.length = keepD.length;
/* the form holds tokens where those details were */
var formSrc = read('api/_lib/site-host-form.js');
ok(formSrc.indexOf('{{dev.name}}') > 0 && formSrc.indexOf('{{dev.short}}') > 0 && formSrc.indexOf('{{DEV.SHORT}}') > 0 && formSrc.indexOf('{{dev.email}}') > 0 && formSrc.indexOf('{{dev.phone}}') > 0 && formSrc.indexOf('{{dev.attn}}') > 0 && formSrc.indexOf('{{dev.website}}') > 0, 'the developer is tokens');
ok(formSrc.indexOf('{{#benchmark}}') > 0 && formSrc.indexOf('{{benchmark.low}}') > 0 && formSrc.indexOf('{{benchmark.high}}') > 0, 'the benchmark is two optional fields');
/* an unnamed blank is a [●] in the wording itself: one inside a named blank's own placeholder (the
   form's bracketed instruction for that blank, kept as written) is that blank's, and the header explains the mark */
var formData = formSrc.slice(formSrc.indexOf('*/') + 2).replace(/\{\{[^{}]*\}\}/g, '');
ok(formSrc.indexOf('@') < 0 && formData.indexOf('[\u25cf]') < 0 && formData.indexOf('\u25cf') < 0, 'no address and no unnamed blank is left in the form');
ok(/\{\{perf\.terms\|\[Specify [^{}]*\[\u25cf\]% [^{}]*\]\}\}/.test(formSrc), 'a named blank keeps the form\u2019s own instruction as its placeholder');

console.log('tsitehostagreement: ' + count + ' assertions passed');
