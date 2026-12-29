/* scripts/tests/thostagreement.js — the site host agreement: blanks filled from what was typed, on the tenant's paper.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   A stand-in agreement and stand-in parties only: the real document and every party's details are files on the Mac. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
var HA = require('../_lib/host-agreement'), CLI = require('../host-agreement');
var JSZip = require('../../vendor/screening-jszip.min.js');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; } function eq(a, b, m) { assert.deepStrictEqual(a, b, m); n++; }
function p() { return '<w:p>' + [].map.call(arguments, function (t) { return '<w:r><w:t>' + t + '</w:t></w:r>'; }).join('') + '</w:p>'; }
var DOC = '<w:body>' + [
  p('Effective Date:'), p('[●]'),
  p('Site Host (Legal Name &amp; Entity):'), p('[●]'),
  p('Property Address &amp; Parcel ID (APN):'), p('[Property Address], [City, State ZIP]  |  APN: [●]'),
  p('Deployment Configuration:'), p('☐ Front (FTM/FOM)    ☐ Behind (BTM)    ☐ Compute'),
  p('Term Structure Election:'), p('☐ Option 1    ☐ Option 2'),
  p('This Agreement is entered into as of the Effective Date by Stand-In Developer Co, a [State] [limited liability company / corporation] ("SDC").'),
  p('7(b) ', 'Ground Lease. ', 'SDC shall pay $[●] per square foot multiplied by [●] square feet, totaling $[●] per year, escalating ([●]%).'),
  p('7(c) ', 'BTM. ', 'the fixed annual host fee ($[●] per year) and/or the shared percentage ([●]%)'),
  p('Stand-In Developer CoAttn: Pat Standin[Street Address][City, State ZIP]Email: pat@standin.example'),
  p('Company: [●]Attn: [●]Address: [●]City, State ZIP: [●]Email: [●]Phone: [●]Secondary: [Name / Phone / Email]'),
  p('Years 11–20 Performance Terms (if Option 2):'), p('[Specify, e.g., [●]% of margin with $[●] floor]'),
  p('BTM Compensation / Savings (Section 7(c)):'), p('☐ N/A (FTM Deployment)   ☐ Fixed Annual Host Fee: $[●] / yr   ☐ Savings Share: [●]%'),
  p('Legal Name on Bank Account:'), p('[●]'),
  p('ABA Bank Routing Number (9 digits):'), p('[●]'),
  p('Grantor (Site Host / Property Owner):'), p('[●]'),
  p('Unrelated clause that mentions SDC and a [bracket] of its own.')
].join('') + '</w:body>';
function text(xml) { return (xml.match(/<w:p>[\s\S]*?<\/w:p>/g) || []).map(HA.textOf); }
var FROM = { name: 'Stand-In Developer Co', short: 'SDC', attn: 'Pat Standin', email: 'pat@standin.example', phone: '(555) 010-0000', web: 'www.standin.example' };

/* 1. the fill */
var r = HA.fill(DOC, { fom: true, effectiveDate: '2027-01-15', hostLegalName: 'Host & Sons LLC', propertyAddress: '1 Test St', propertyCityStateZip: 'Elgin, IL 60120', apn: '06-30',
  termOption: '2', ratePerSqFt: '6.5', footprintSqFt: '12000', years11to20: '10% of net margin, $50,000 floor' }, { entityState: 'Delaware', entityType: 'limited liability company' });
var T = text(r.xml);
eq(T[1], 'January 15, 2027', 'a date is written out');
eq(T[3], 'Host & Sons LLC', 'the host, with its ampersand intact'); ok(/Host &amp; Sons/.test(r.xml), 'and escaped in the file');
eq(T[5], '1 Test St, Elgin, IL 60120  |  APN: 06-30');
eq(T[7], '☑ Front (FTM/FOM)    ☐ Behind (BTM)    ☐ Compute', 'only the marked configuration is ticked');
eq(T[9], '☐ Option 1    ☑ Option 2');
ok(/a Delaware limited liability company \("SDC"\)/.test(T[10]), 'the developer\u2019s entity comes from the tenant\u2019s details');
ok(/\$6\.50 per square foot multiplied by 12,000 square feet, totaling \$78,000 per year, escalating \(\[●\]%\)/.test(T[11]), 'rent = rate × footprint; an escalation nobody typed stays blank');
ok(r.derived.length === 1 && /6\.50 × 12,000 sq ft = \$78,000/.test(r.derived[0]), 'and the one sum worked out is said');
eq(T[12], '7(c) BTM. the fixed annual host fee ($[●] per year) and/or the shared percentage ([●]%)', 'BTM money nobody typed is left as printed');
ok(/^Company: Host & Sons LLCAttn: \[●\]/.test(T[14]) && /\[Name \/ Phone \/ Email\]$/.test(T[14]), 'the notice block takes the host; the rest stays blank');
eq(T[16], '10% of net margin, $50,000 floor', 'the performance terms replace their prompt whole');
eq(T[18], '☑ N/A (FTM Deployment)   ☐ Fixed Annual Host Fee: $[●] / yr   ☐ Savings Share: [●]%');
eq(T[20], '[●]', 'the bank account name is never filled'); eq(T[22], '[●]', 'nor the routing number');
eq(T[24], 'Host & Sons LLC', 'the easement\u2019s grantor is the host');
eq(T[25], 'Unrelated clause that mentions SDC and a [bracket] of its own.', 'a paragraph with no rule is not touched');
ok(r.unfilled.indexOf('escalationPct') >= 0 && r.unfilled.indexOf('hostEmail') >= 0 && r.unfilled.indexOf('ratePerSqFt') < 0, 'what is still blank is reported by field');
var typed = HA.fill(DOC, { ratePerSqFt: 6, footprintSqFt: 1000, baseAnnualRent: '7,250' });
ok(/totaling \$7,250 per year/.test(text(typed.xml)[11]) && !typed.derived.length, 'a rent that was typed is never worked out over');
var empty = HA.fill(DOC, {});
eq(text(empty.xml), text(DOC), 'nothing typed changes nothing');
var btm = HA.fill(DOC, { btm: true, btmFixedFee: 12000, btmSharePct: 15 });
eq(text(btm.xml)[18], '☐ N/A (FTM Deployment)   ☑ Fixed Annual Host Fee: $12,000 / yr   ☑ Savings Share: 15%');
ok(/\(\$12,000 per year\) and\/or the shared percentage \(15%\)/.test(text(btm.xml)[12]));

/* 2. another tenant's paper */
var TEN = { name: 'Other Capital', legalName: 'Other Capital LLC', short: 'Other', attn: 'Sam Other', web: 'www.other.example' };
var b = HA.rebrand(r.xml, FROM, TEN), B = text(b);
ok(!/Stand-In|SDC|standin|Pat Standin/.test(b), 'no detail of the first party is left');
ok(/Other Capital LLC, a Delaware limited liability company \("Other"\)/.test(B[10]));
eq(B[13], 'Other Capital LLCAttn: Sam Other[Street Address][City, State ZIP]Email: [●]', 'a detail the tenant has not put on file is a blank, never the first party\u2019s');
eq(HA.rebrand(r.xml, FROM, { legalName: 'Stand-In Developer Co' }), r.xml, 'the party it was written for keeps its own paper');
ok(!/drawing/.test(HA.dropPictures('<w:hdr><w:p><w:r><w:drawing><a:blip/></w:drawing></w:r></w:p></w:hdr>')), 'the first party\u2019s mark goes with its name');

/* 3. the form */
ok(!HA.FIELDS.some(function (f) { return /bank|routing|account number|ein|tax id/i.test(f.label); }), 'the form has no banking field');

/* 4. the CLI, on a real zip */
(async function () {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thostagreement-')), zip = new JSZip();
  zip.file('word/document.xml', DOC); zip.file('word/header1.xml', '<w:hdr>' + p('STAND-IN DEVELOPER CO') + '<w:drawing><a:blip/></w:drawing></w:hdr>'); zip.file('[Content_Types].xml', '<Types/>');
  var tpl = path.join(dir, 'agreement.docx'); fs.writeFileSync(tpl, await zip.generateAsync({ type: 'nodebuffer' }));
  var before = fs.readFileSync(tpl).toString('base64');
  var built = await CLI.build(fs.readFileSync(tpl), { writtenFor: FROM, tenant: TEN, terms: { fom: true, hostLegalName: 'Host LLC' } });
  var z = await JSZip.loadAsync(built.buffer), doc = await z.file('word/document.xml').async('string'), hdr = await z.file('word/header1.xml').async('string');
  ok(built.rebranded && /Host LLC/.test(doc) && /OTHER CAPITAL LLC/.test(hdr) && !/drawing/.test(hdr), 'the document is filled and on the tenant\u2019s paper, header included');
  eq(fs.readFileSync(tpl).toString('base64'), before, 'the template is never changed');
  var own = await CLI.build(fs.readFileSync(tpl), { writtenFor: FROM, tenant: { name: 'Stand-In Developer Co', legalName: 'Stand-In Developer Co LLC', short: 'SDC' }, terms: { fom: true } });
  var oz = await JSZip.loadAsync(own.buffer), od = await oz.file('word/document.xml').async('string'), oh = await oz.file('word/header1.xml').async('string');
  ok(!own.rebranded && /drawing/.test(oh) && /STAND-IN DEVELOPER CO</.test(oh), 'a legal name longer than the trade name is the same party: its letterhead and mark stay');
  ok(/by Stand-In Developer Co LLC, a/.test(od) && !/LLC LLC/.test(od) && !/Stand-In Developer Co(?! LLC)/.test(od), 'and the contract names the legal entity, once');
  var vals = path.join(dir, 'v.json'); fs.writeFileSync(vals, JSON.stringify({ writtenFor: FROM, tenant: { legalName: 'Stand-In Developer Co' }, site: { name: '1 Test St: Elgin/IL' }, terms: { fom: true } }));
  var out = JSON.parse(cp.execFileSync(process.execPath, [path.join(__dirname, '..', 'host-agreement.js'), '--template', tpl, '--values', vals, '--out', path.join(dir, 'out')], { encoding: 'utf8' }));
  ok(out.ok && !out.rebranded && /^DRAFT Site Host Agreement - 1 Test St Elgin IL\.docx$/.test(out.name) && fs.existsSync(out.file), 'the file is a DRAFT named for the site, with a safe name');
  ok(out.unfilled.indexOf('Effective date') >= 0, 'and the blanks left are named in the form\u2019s own words');
  var f = JSON.parse(cp.execFileSync(process.execPath, [path.join(__dirname, '..', 'host-agreement.js'), '--fields'], { encoding: 'utf8' }));
  eq(f.fields.length, HA.FIELDS.length, 'the form is served from the one list');
  var src = fs.readFileSync(path.join(__dirname, '..', '_lib', 'host-agreement.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'host-agreement.js'), 'utf8');
  ok(!/wolf|solela|\(\d{3}\) \d{3}-\d{4}|@[a-z]+\.(com|example)/i.test(src), 'no party is named in the source');
  console.log('thostagreement: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
