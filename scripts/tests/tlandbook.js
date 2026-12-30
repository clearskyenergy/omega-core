/* scripts/tests/tlandbook.js — the land book: one ladder, one status, the lease and its site-control checklist.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Stand-in terms only: a counterparty's clauses and dates are never in the repository. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
var LB = require('../_lib/land-book'), LS = require('../_lib/land-screen'), CLI = require('../land-book');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; }
var TERMS = { contract: 'Stand-in capacity contract', zones: ['COMED'], maxIcapKw: 1000, leaseThrough: { COMED: '2099-05-31' }, caps: { COMED: 3000 },
  siteControl: [{ key: 'access', label: 'Stand-in right of access' }, { key: 'assign', label: 'Stand-in survives a sale' }] };
var BASE = { id: 'P1', address: '1 Test Rd', county: 'Will', state: 'IL', apn: '1', lat: 41.5, lng: -88.1, acres: 6, zoning: 'I-2', floodZone: 'X', utility: 'ComEd', substation: 'S', subLat: 41.505, subLng: -88.1, subKv: 34.5, owner: 'O LLC', ownerMailing: 'PO Box 1' };
function row(o) { return Object.assign({}, BASE, o || {}); }
var screen = LS.screen([row(), row({ id: 'P2' }), row({ id: 'GAP', owner: '' }), row({ id: 'OUT', acres: 0.2 })], TERMS);
var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tlandbook-'));
fs.writeFileSync(path.join(dir, 'screen.json'), JSON.stringify(screen));
var termsPath = path.join(dir, 'terms.json'); fs.writeFileSync(termsPath, JSON.stringify(TERMS));
var apprDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tlandbook-appr-')), apprPath = path.join(apprDir, 'approvals.jsonl');
var clock = 0;
function run(args, who) { clock++; return CLI.main(['--dir', dir, '--terms', termsPath, '--approvals', apprPath].concat(args), who === 'thomas' ? { LAND_BOOK_BY: 'thomas' } : {}, '2027-01-' + String(clock).padStart(2, '0') + 'T12:00:00Z'); }
function book() { return JSON.parse(run(['--json']).out); }
function parcel(id) { return book().parcels.filter(function (p) { return p.id === id; })[0]; }

/* 1 with no log, a parcel stands where the screen puts it */
var v = book();
ok(v.parcels.length === 4 && parcel('P1').stage === 'screened' && parcel('GAP').stage === 'identified' && parcel('OUT').stage === 'out', 'screened, identified and out are read off the screen');
ok(v.counts.screened === 2 && v.counts.identified === 1 && v.counts.out === 1 && v.stages.length === 9 && v.siteControl.length === 2, 'counts, the ladder and the checklist come with the book');
ok(!fs.existsSync(path.join(dir, 'book.jsonl')), 'reading writes nothing');
ok(parcel('P1').lat === 41.5 && parcel('P1').lng === -88.1, 'a parcel carries its point off the sheet, so a study or a drawing of it is of that property');
ok((function () { var s2 = LS.screen([row({ id: 'NOPT', lat: '', lng: '' })], TERMS), p2 = LB.view(s2, [], TERMS, '2027-01-01').parcels[0]; return p2.lat === null && p2.lng === null; })(), 'and a parcel with no point on the sheet has none: never a zero');
ok(LB.snapOf(row()).lat === 41.5 && LB.snapOf(row()).lng === -88.1, 'the point rides with a stage event, so a parcel that leaves the sheet keeps it');
/* the lot's clear ground reaches the book only where the screen asked for it, and a blank stays a blank */
ok(parcel('P1').usableAcres === null && parcel('P1').usableNote === '', 'terms that do not ask for usable ground carry no figure: null, never a zero');
(function () {
  var T2 = Object.assign({}, TERMS, { screen: { minAcres: 0.25, minUsableAcres: 0.4 } });
  var s3 = LS.screen([row({ id: 'U1', acres: 1, usableAcres: 0.62, usableNote: 'stand-in sentence' }), row({ id: 'U2', acres: 1 }), row({ id: 'U3', acres: 1, usableAcres: 0 })], T2), b3 = LB.view(s3, [], T2, '2027-01-01');
  function at(id) { return b3.parcels.filter(function (p) { return p.id === id; })[0]; }
  ok(at('U1').usableAcres === 0.62 && at('U1').usableNote === 'stand-in sentence' && at('U1').stage === 'screened', 'a measured lot carries its figure and its sentence into the book');
  ok(at('U2').usableAcres === null && at('U2').stage === 'identified' && /usable ground/.test(at('U2').missing.join(' ')), 'an unmeasured lot has no figure and the book names what is missing');
  ok(at('U3').usableAcres === 0 && at('U3').stage === 'out', 'a lot measured with nothing clear is a zero, and is out');
  ok(LB.snapOf(s3.rows.filter(function (r) { return r.id === 'U1'; })[0]).usableAcres === 0.62, 'and the figure rides with a stage event');
})();

/* 2 the desk cannot set what is Thomas's, and nobody is contacted before the letter is approved */
var r = run(['--id', 'P1', '--stage', 'letter-approved']);
ok(r.code === 3 && /Thomas's to set/.test(r.out), 'the desk cannot approve its own letter: ' + r.out.trim());
ok(run(['--id', 'P1', '--stage', 'contacted', '--note', 'mailed']).code === 3, 'no contact before the letter is approved');
ok(run(['--id', 'P1', '--contact', 'call', '--note', 'rang the owner']).code === 3, 'nor a call recorded');
ok(run(['--id', 'P1', '--stage', 'screened']).code === 3 && run(['--id', 'P1', '--stage', 'sold']).code === 3, 'a derived stage and an unknown one are refused');
ok(run(['--id', 'GAP', '--stage', 'letter-approved'], 'thomas').code === 3 && run(['--id', 'OUT', '--stage', 'letter-approved'], 'thomas').code === 3, 'a parcel that does not pass the screen does not move, even for Thomas');
ok(run(['--id', 'NOPE', '--note', 'hello there']).code === 3, 'a parcel that is not on the screen is refused');
ok(run(['--stage', 'talking']).code === 2 && CLI.main([], {}).code === 2, 'usage errors are usage errors');

/* 3 the road, step by step */
ok(run(['--id', 'P1', '--stage', 'letter-approved'], 'thomas').code === 0 && parcel('P1').stage === 'letter-approved', 'Thomas approves the letter');
ok(run(['--id', 'P1', '--stage', 'contacted', '--note', 'Letter mailed']).code === 0, 'then the desk records the letter going out');
ok(run(['--id', 'P1', '--contact', 'call', '--note', 'Owner called back, open to a lease']).code === 0 && run(['--id', 'P1', '--stage', 'talking']).code === 0, 'a contact, then talking');
ok(run(['--id', 'P1', '--next', 'Send the one-page summary', '--due', '2027-01-03']).code === 0, 'a next step with a date');
var p = parcel('P1');
ok(p.stage === 'talking' && p.contacts === 1 && p.next.due === '2027-01-03' && p.late === true && book().due === 1, 'the next step is late once its date has passed');
ok(run(['--id', 'P1', '--stage', 'diligence']).code === 3 && run(['--id', 'P1', '--stage', 'loi']).code === 3, 'no diligence before an LOI, and the LOI is Thomas\'s');
ok(run(['--id', 'P1', '--stage', 'loi'], 'thomas').code === 0 && run(['--id', 'P1', '--stage', 'diligence']).code === 0, 'Thomas approves the terms; the desk records diligence');
ok(run(['--id', 'P1', '--stage', 'lease-drafted']).code === 3, 'a lease is not "drafted" before its kind is recorded');
ok(run(['--id', 'P1', '--lease-kind', 'handshake']).code === 3 && run(['--id', 'P1', '--lease-kind', 'option']).code === 0 && run(['--id', 'P1', '--stage', 'lease-drafted']).code === 0, 'the kind is one of the list');

/* 4 signed: a document, a term that reaches the contract's date, and every site-control item */
var s1 = run(['--id', 'P1', '--stage', 'signed'], 'thomas');
ok(s1.code === 3 && /no lease document on file/.test(s1.out) && /term is not recorded/.test(s1.out) && /Stand-in right of access/.test(s1.out), 'every gap is named: ' + s1.out.trim().slice(0, 160));
ok(run(['--id', 'P1', '--check', 'access', '--note', 's. 4']).code === 3, 'an item is ticked against a document, not from memory');
ok(run(['--id', 'P1', '--lease-doc', 'Drive: stand-in option v1', '--lease-through', '2098-12-31']).code === 0, 'the document and its term');
ok(run(['--id', 'P1', '--check', 'access', '--note', 's. 4']).code === 0 && run(['--id', 'P1', '--check', 'nope']).code === 3, 'a real item is ticked; an unknown one is refused');
var s2 = run(['--id', 'P1', '--stage', 'signed'], 'thomas');
ok(s2.code === 3 && /short of 2099-05-31/.test(s2.out) && /survives a sale/.test(s2.out) && !/right of access/.test(s2.out), 'the term is short and one item is open: ' + s2.out.trim().slice(0, 200));
ok(run(['--id', 'P1', '--lease-through', '2099-05-31', '--check', 'assign']).code === 0 && run(['--id', 'P1', '--stage', 'signed']).code === 3, 'complete, and still not the desk\'s to sign');
ok(run(['--id', 'P1', '--stage', 'signed'], 'thomas').code === 0, 'Thomas records the signature');
p = parcel('P1');
ok(p.stage === 'signed' && p.lease.done === 2 && p.lease.of === 2 && p.lease.gaps.length === 0 && p.lease.docs.length === 1 && p.history.length >= 12, 'the lease card is complete and the history is whole');
ok(p.history.every(function (h) { return h.at && h.by; }) && p.history.filter(function (h) { return h.by === 'thomas'; }).length === 3, 'every line says who and when; three are Thomas\'s');
var z = book().zones[0];
ok(z.zone === 'COMED' && z.signed === 1 && z.signedKw === 1000 && z.capKw === 3000 && z.screened === 2, 'the zone table: what is signed against the cap on file');

/* 5 closing, moving back, and a parcel that leaves the screen */
ok(run(['--id', 'P2', '--stage', 'dropped']).code === 3 && run(['--id', 'P2', '--stage', 'dropped', '--note', 'Wetland on the survey']).code === 0 && parcel('P2').stage === 'dropped' && /Wetland/.test(parcel('P2').closedWhy), 'a close needs its reason');
ok(run(['--id', 'P2', '--stage', 'letter-approved'], 'thomas').code === 0 && parcel('P2').stage === 'letter-approved', 'a closed parcel is reopened by moving it');
ok(run(['--id', 'P2', '--stage', 'contacted', '--note', 'Mailed']).code === 0 && run(['--id', 'P2', '--stage', 'letter-approved'], 'thomas').code === 3 && run(['--id', 'P2', '--stage', 'letter-approved', '--note', 'Wrong address, letter returned'], 'thomas').code === 0, 'moving back needs a note');
fs.writeFileSync(path.join(dir, 'screen.json'), JSON.stringify(LS.screen([row({ id: 'P2' })], TERMS)));
ok(parcel('P1').stage === 'signed' && parcel('P1').onScreen === false && book().parcels.length === 2, 'a parcel with history stays in the book when it leaves the sheet');

/* 6 the log is append-only, and a broken line is counted, not fatal */
var lines = fs.readFileSync(path.join(dir, 'book.jsonl'), 'utf8').trim().split('\n');
fs.appendFileSync(path.join(dir, 'book.jsonl'), 'not json\n');
ok(lines.length >= 11 && book().badLines === 1 && parcel('P1').stage === 'signed', 'one line a change; a broken line is counted: ' + lines.length);
ok(lines.every(function (l) { var e = JSON.parse(l); return e.id && e.at && e.by && e.type; }), 'every line carries the parcel, the time and who');
var md = run(['--summary']).out;
ok(/Signed 1/.test(md) && /COMED: 1 signed \(1000 kW\) of a 3000 kW cap/.test(md) && /never a promise of interconnection/.test(md) && fs.existsSync(path.join(dir, 'pipeline.md')), 'the summary');

/* 6b an approval is never a line a desk can write: Thomas's stages live in a file outside the desk's folder */
var deskLines = fs.readFileSync(path.join(dir, 'book.jsonl'), 'utf8'), apprLines = fs.readFileSync(apprPath, 'utf8').trim().split('\n').map(function (l) { return JSON.parse(l); });
ok(!/"stage":"(letter-approved|loi|signed)"/.test(deskLines) && apprLines.length >= 5 && apprLines.every(function (e) { return e.type === 'stage' && e.by === 'thomas'; }), 'the desk\'s log holds none of Thomas\'s stages; the approvals file holds only those');
fs.appendFileSync(path.join(dir, 'book.jsonl'), JSON.stringify({ id: 'P2', at: '2027-03-01T00:00:00Z', by: 'thomas', type: 'stage', stage: 'signed' }) + '\n');
ok(parcel('P2').stage !== 'signed' && book().claimed === 1, 'a line in the desk\'s log claiming Thomas\'s stage is ignored and counted');
ok(CLI.main(['--dir', dir, '--terms', termsPath, '--id', 'P2', '--stage', 'loi'], { LAND_BOOK_BY: 'thomas' }, '2027-03-02T00:00:00Z').code === 3, 'without the approvals file even Thomas\'s stage is not written');
ok(JSON.parse(CLI.main(['--dir', dir, '--terms', termsPath, '--json'], {}, '2027-03-02T00:00:00Z').out).parcels.filter(function (p) { return p.id === 'P1'; })[0].stage !== 'signed', 'read without the approvals file, nothing of Thomas\'s is assumed');

/* 7 the rule in isolation, and no counterparty's figures in the source */
ok(LB.judge({ id: 'x', type: 'stage', stage: 'signed' }, { row: { verdict: 'screen-pass' }, by: 'desk' }).ok === false && LB.standing(null, { verdict: 'needs-facts' }) === 'identified', 'judge and standing');
ok(LB.controlItems({}).length === 0 && LB.judge({ id: 'x', type: 'lease', check: { key: 'access' } }, { row: { verdict: 'screen-pass' }, terms: {} }).ok === false, 'no checklist is invented when the terms file lists none');
var src = fs.readFileSync(path.join(__dirname, '..', '_lib', 'land-book.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'land-book.js'), 'utf8');
ok(!/\$\s?\d|per UCAP|telemetry|SCADA|PJM registration/i.test(src.replace(/--due 2027-01-12|2099-05-31/g, '')), 'no price and no clause of the contract in the source');
console.log('tlandbook: ' + n + ' checks passed');
