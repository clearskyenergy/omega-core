/* scripts/_lib/land-book.js — the land book: where each parcel stands on the road to a signed site host lease.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-22: "a landman tab as well specific to getting land leases
   and contracts for site host leases for bess". The screen (land-screen.js)
   says which parcels are worth a call. THIS says what has happened since:
   ONE ladder a parcel climbs, ONE status (its stage, never a second one), the
   lease it is heading for, and the site-control checklist the capacity
   contract asks of that lease.

   The book is an append-only log, one JSON line an event; the state is
   DERIVED by replaying it, so nothing is ever edited or lost and every stage
   keeps who moved it and when. The first two stages are not in the log at
   all: a parcel is `identified` by being on the sheet and `screened` by
   passing the screen, so the book can never disagree with the screen.

   What a desk may not do is refused HERE, not asked for in a note:
     * the first letter, the terms of an offer and a signature are Thomas's
       (`letter-approved`, `loi`, `signed`);
     * nobody is `contacted` before the letter is approved;
     * `signed` needs a lease on file whose term reaches the date the
       contract needs for that zone, and every site-control item ticked.
   The site-control items and the dates are the terms FILE's. No figure and no
   clause of a counterparty's contract is in this file. */
'use strict';

var STAGES = [
  { key: 'identified',      label: 'Identified',      gate: 'Identify',  who: 'derived', what: 'On the sheet; facts still missing' },
  { key: 'screened',        label: 'Screened',        gate: 'Qualify',   who: 'derived', what: 'Passes the screen; owner of record on file' },
  { key: 'letter-approved', label: 'Letter approved', gate: 'Qualify',   who: 'thomas',  what: 'Thomas approved the first letter' },
  { key: 'contacted',       label: 'Contacted',       gate: 'Qualify',   who: 'desk',    what: 'The approved letter went out' },
  { key: 'talking',         label: 'Talking',         gate: 'Qualify',   who: 'desk',    what: 'The owner answered' },
  { key: 'loi',             label: 'LOI out',         gate: 'LOI',       who: 'thomas',  what: 'Thomas approved the terms; the LOI is with the owner' },
  { key: 'diligence',       label: 'Diligence',       gate: 'Diligence', who: 'desk',    what: 'LOI signed; title, survey and site checks under way' },
  { key: 'lease-drafted',   label: 'Lease drafted',   gate: 'SHA',       who: 'desk',    what: 'The site host lease is drafted and with Legal' },
  { key: 'signed',          label: 'Signed',          gate: 'SHA',       who: 'thomas',  what: 'Site control held' }
];
var CLOSED = [
  { key: 'declined', label: 'Owner declined', what: 'The owner said no' },
  { key: 'dropped',  label: 'Dropped',        what: 'We passed on it' }
];
var ORDER = {}; STAGES.forEach(function (s, i) { ORDER[s.key] = i; });
var BY_KEY = {}; STAGES.concat(CLOSED).forEach(function (s) { BY_KEY[s.key] = s; });
var LEASE_KINDS = ['option', 'ground-lease', 'easement', 'license'];
var CONTACT = ['letter', 'call', 'email', 'meeting'];
function str(v) { return v == null ? '' : String(v).trim(); }
function day(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(v)); return m ? m[0] : ''; }

/* the site-control items the terms file lists: [{ key, label }] */
function controlItems(terms) {
  var list = terms && Array.isArray(terms.siteControl) ? terms.siteControl : [];
  return list.map(function (x) { return { key: str(x && x.key).toLowerCase().replace(/[^a-z0-9-]/g, ''), label: str(x && x.label) }; }).filter(function (x) { return x.key && x.label; });
}

function blank(id) {
  return { id: id, stage: '', stageAt: '', closed: '', closedWhy: '', reached: {}, next: null, notes: [], contacts: [], snap: null,
    lease: { kind: '', termThrough: '', docs: [], checks: {} }, history: [] };
}
/* replay: events → { id: state }. An event that does not parse or names nothing is skipped and counted. */
function reduce(events) {
  var by = {}, skipped = 0;
  (events || []).forEach(function (e) {
    var id = str(e && e.id); if (!id || !e.type) { skipped++; return; }
    var s = by[id] || (by[id] = blank(id)), at = str(e.at), who = str(e.by) || 'desk';
    /* what the parcel was when a stage was set: a parcel that later leaves the sheet still counts for what it is */
    if (e.snap && typeof e.snap === 'object') s.snap = e.snap;
    if (e.type === 'stage') {
      if (ORDER[e.stage] != null) { s.stage = e.stage; s.stageAt = at; s.closed = ''; s.closedWhy = ''; if (!s.reached[e.stage]) s.reached[e.stage] = { at: at, by: who }; }
      else if (BY_KEY[e.stage]) { s.closed = e.stage; s.closedWhy = str(e.note); s.stageAt = at; }
      else { skipped++; return; }
    } else if (e.type === 'note') s.notes.push({ at: at, by: who, text: str(e.text) });
    else if (e.type === 'next') s.next = str(e.text) ? { text: str(e.text), due: day(e.due), at: at, by: who } : null;
    else if (e.type === 'contact') s.contacts.push({ at: at, by: who, channel: str(e.channel), text: str(e.text) });
    else if (e.type === 'lease') {
      if (e.kind != null) s.lease.kind = str(e.kind);
      if (e.termThrough != null) s.lease.termThrough = day(e.termThrough);
      if (str(e.doc)) s.lease.docs.push({ ref: str(e.doc), at: at, by: who });
      if (e.check && str(e.check.key)) s.lease.checks[str(e.check.key)] = e.check.done === false ? null : { at: at, by: who, note: str(e.check.note) };
    } else { skipped++; return; }
    s.history.push({ at: at, by: who, type: e.type, text: line(e) });
  });
  return { parcels: by, skipped: skipped };
}
function line(e) {
  if (e.type === 'stage') return (BY_KEY[e.stage] ? BY_KEY[e.stage].label : e.stage) + (str(e.note) ? ': ' + str(e.note) : '');
  if (e.type === 'note') return str(e.text);
  if (e.type === 'next') return str(e.text) ? 'Next: ' + str(e.text) + (day(e.due) ? ' (by ' + day(e.due) + ')' : '') : 'Next step cleared';
  if (e.type === 'contact') return str(e.channel) + (str(e.text) ? ': ' + str(e.text) : '');
  if (e.type === 'lease') return ['Lease', e.kind != null ? 'kind ' + str(e.kind) : '', e.termThrough != null ? 'through ' + day(e.termThrough) : '', str(e.doc) ? 'document ' + str(e.doc) : '',
    e.check ? (e.check.done === false ? 'unticked ' : 'ticked ') + str(e.check.key) + (str(e.check.note) ? ' (' + str(e.check.note) + ')' : '') : ''].filter(Boolean).join(' · ');
  return '';
}

/* where a parcel stands: the book's stage if it has one, else what the screen says */
function standing(state, row) {
  if (state && state.closed) return state.closed;
  if (state && state.stage) return state.stage;
  if (!row) return 'identified';
  return row.verdict === 'screen-pass' ? 'screened' : row.verdict === 'out' ? 'out' : 'identified';
}
function leaseGaps(state, row, terms) {
  var gaps = [], L = state && state.lease || blank('').lease, need = row && day(row.leaseThrough);
  if (!L.kind) gaps.push('the kind of agreement is not recorded');
  if (!L.docs.length) gaps.push('no lease document on file');
  if (!L.termThrough) gaps.push('the lease term is not recorded');
  else if (need && L.termThrough < need) gaps.push('the lease runs through ' + L.termThrough + ', short of ' + need + ' which the contract needs in this zone');
  controlItems(terms).forEach(function (c) { if (!L.checks[c.key]) gaps.push('not confirmed in the lease: ' + c.label); });
  return gaps;
}

/* May this event be written? → { ok } or { ok: false, why }. ctx: { state, row, terms, by } */
function judge(e, ctx) {
  ctx = ctx || {};
  var s = ctx.state || blank(str(e.id)), row = ctx.row || s.snap || null, by = str(ctx.by) || 'desk', boss = by === 'thomas';
  if (!str(e.id)) return no('name the parcel');
  if (!row && !ctx.state) return no('that parcel is not on the screen: run the intake and the screen first');
  if (e.type === 'stage') {
    var st = BY_KEY[e.stage];
    if (!st) return no('"' + str(e.stage) + '" is not a stage: ' + STAGES.concat(CLOSED).map(function (x) { return x.key; }).join(', '));
    if (st.who === 'derived') return no('"' + st.label + '" is read off the screen, never set by hand');
    if (ORDER[e.stage] == null) return str(e.note).length >= 5 ? yes() : no('say why in a few words (--note)');
    if (st.who === 'thomas' && !boss) return no('"' + st.label + '" is Thomas\'s to set: ask for it as an APPROVAL');
    var now = standing(s, row);
    if (now === 'out' || (now === 'identified' && !s.stage)) return no('this parcel does not pass the screen yet (' + (row && row.verdict || 'not screened') + '): it cannot move until it does');
    var cur = ORDER[s.stage] != null ? ORDER[s.stage] : ORDER.screened, to = ORDER[e.stage];
    if (to < cur && str(e.note).length < 5) return no('moving a parcel back needs a note saying why');
    if (to >= ORDER.contacted && !s.reached['letter-approved'] && e.stage !== 'letter-approved') return no('no owner is contacted before Thomas has approved the first letter');
    if (to > ORDER.loi && !s.reached.loi) return no('diligence and the lease follow an LOI Thomas approved');
    if (e.stage === 'lease-drafted' && !s.lease.kind) return no('record the kind of agreement first (--lease-kind ' + LEASE_KINDS.join('|') + ')');
    if (e.stage === 'signed') { var g = leaseGaps(s, row, ctx.terms); if (g.length) return no('not signed yet: ' + g.join('; ')); }
    return yes();
  }
  if (e.type === 'note') return str(e.text).length >= 3 ? yes() : no('the note is empty');
  if (e.type === 'next') return yes();
  if (e.type === 'contact') {
    if (CONTACT.indexOf(str(e.channel)) < 0) return no('the channel is one of ' + CONTACT.join(', '));
    if (!s.reached['letter-approved']) return no('no contact is recorded before Thomas has approved the first letter');
    return str(e.text).length >= 3 ? yes() : no('say what was said (--note)');
  }
  if (e.type === 'lease') {
    if (e.kind != null && LEASE_KINDS.indexOf(str(e.kind)) < 0) return no('the kind is one of ' + LEASE_KINDS.join(', '));
    if (e.termThrough != null && !day(e.termThrough)) return no('the term is a date, YYYY-MM-DD');
    if (e.check) {
      var items = controlItems(ctx.terms).map(function (c) { return c.key; });
      if (!items.length) return no('the terms file lists no site-control items to tick');
      if (items.indexOf(str(e.check.key)) < 0) return no('"' + str(e.check.key) + '" is not a site-control item: ' + items.join(', '));
      if (e.check.done !== false && !s.lease.docs.length) return no('tick an item against a lease document on file (--lease-doc first)');
    }
    return yes();
  }
  return no('unknown event');
  function yes() { return { ok: true }; }
  function no(why) { return { ok: false, why: why }; }
}

/* the book a page or a desk reads: every parcel on the screen, joined with where it stands */
function view(screen, events, terms, today) {
  var red = reduce(events), rows = screen && Array.isArray(screen.rows) ? screen.rows : [], items = controlItems(terms), seen = {}, parcels = [];
  function one(sheetRow, s) {
    var row = sheetRow || (s && s.snap) || null;
    var where = standing(s, sheetRow), L = s ? s.lease : blank('').lease, st = BY_KEY[where];
    var checks = items.map(function (c) { var t = L.checks[c.key]; return { key: c.key, label: c.label, done: !!t, at: t ? t.at : '', by: t ? t.by : '', note: t ? t.note : '' }; });
    var late = !!(s && s.next && s.next.due && today && s.next.due < day(today));
    return { id: sheetRow ? sheetRow.id : s.id, stage: where, stageLabel: st ? st.label : (where === 'out' ? 'Out' : where), stageAt: s ? s.stageAt : '', gate: st && st.gate || '',
      closedWhy: s ? s.closedWhy : '', onScreen: !!sheetRow,
      address: row ? row.address : '', county: row ? row.county : '', state: row ? row.state : '', apn: row ? row.apn : '', zone: row ? row.zone : '', acres: row ? row.acres : null,
      /* where the parcel is, off the sheet: a study or a drawing of it is located by this point, never by a street
         address that may resolve to the town (2026-12-29). Null when the sheet has none: never a guess. */
      lat: row && isFinite(Number(row.lat)) && row.lat !== '' && row.lat != null ? Number(row.lat) : null, lng: row && isFinite(Number(row.lng)) && row.lng !== '' && row.lng != null ? Number(row.lng) : null,
      /* the lot's clear ground, where the screen asked for it (terms.screen.minUsableAcres): the figure the power
         check's --space measured or a person wrote, and its one sentence. Null when it was not asked or not
         measured: never a zero, and the lot's acreage above never stands in for it. */
      usableAcres: row && row.usableAcres != null && row.usableAcres !== '' && isFinite(Number(row.usableAcres)) ? Number(row.usableAcres) : null, usableNote: row && row.usableNote ? String(row.usableNote) : '',
      verdict: row ? row.verdict || '' : '', reasons: row && row.reasons || [], missing: row && row.missing || [],
      substation: row ? row.substation : '', subKv: row ? row.subKv : null, substationMiles: row ? row.substationMiles : null,
      utility: row ? row.utility : '', power: row ? row.power : '', hostingKw: row ? row.hostingKw : null, hostingAsOf: row ? row.hostingAsOf : '',
      zoning: row ? row.zoning : '', floodZone: row ? row.floodZone : '', owner: row ? row.owner : '', ownerMailing: row ? row.ownerMailing : '',
      siteKw: row ? row.siteKw : null, leaseThrough: row ? row.leaseThrough : '',
      next: s ? s.next : null, late: late, contacts: s ? s.contacts.length : 0, lastContact: s && s.contacts.length ? s.contacts[s.contacts.length - 1] : null,
      lease: { kind: L.kind, termThrough: L.termThrough, docs: L.docs, checks: checks, done: checks.filter(function (c) { return c.done; }).length, of: checks.length,
        gaps: ORDER[where] >= ORDER.loi ? leaseGaps(s, row, terms) : [] },
      notes: s ? s.notes.slice(-12) : [], history: s ? s.history.slice(-40) : [] };
  }
  rows.forEach(function (r) { seen[String(r.id)] = true; parcels.push(one(r, red.parcels[String(r.id)] || null)); });
  Object.keys(red.parcels).forEach(function (id) { if (!seen[id]) parcels.push(one(null, red.parcels[id])); });
  var counts = {}; STAGES.concat(CLOSED).forEach(function (s) { counts[s.key] = 0; }); counts.out = 0;
  parcels.forEach(function (p) { counts[p.stage] = (counts[p.stage] || 0) + 1; });
  /* the zone table: what is held against what the contract buys */
  var zones = {};
  parcels.forEach(function (p) {
    if (!p.zone) return;
    var z = zones[p.zone] || (zones[p.zone] = { zone: p.zone, capKw: null, leaseThrough: p.leaseThrough || '', screened: 0, inTalks: 0, signed: 0, signedKw: 0, pipelineKw: 0 });
    var i = ORDER[p.stage];
    if (i == null) return;
    if (i >= ORDER.screened) z.screened++;
    if (i >= ORDER.contacted && i < ORDER.signed) { z.inTalks++; z.pipelineKw += p.siteKw || 0; }
    if (p.stage === 'signed') { z.signed++; z.signedKw += p.siteKw || 0; }
  });
  ((screen && screen.zones) || []).forEach(function (z) { if (zones[z.zone]) zones[z.zone].capKw = z.capKw == null ? null : z.capKw; });
  var rank = function (p) { return ORDER[p.stage] != null ? ORDER[p.stage] : p.stage === 'out' ? -2 : -1; };
  parcels.sort(function (a, b) { return rank(b) - rank(a) || (a.late === b.late ? 0 : a.late ? -1 : 1) || String(a.id).localeCompare(String(b.id)); });
  return { v: 1, at: today || '', stages: STAGES, closed: CLOSED, leaseKinds: LEASE_KINDS, contactChannels: CONTACT, siteControl: items,
    contract: terms && str(terms.contract) || '', counts: counts, zones: Object.keys(zones).sort().map(function (k) { return zones[k]; }),
    parcels: parcels, leases: parcels.filter(function (p) { return ORDER[p.stage] >= ORDER.loi; }).length, skipped: red.skipped,
    due: parcels.filter(function (p) { return p.late; }).length };
}

function summary(v) {
  var L = ['# Land pipeline' + (v.at ? ' · ' + String(v.at).slice(0, 10) : ''), ''];
  L.push(v.stages.map(function (s) { return s.label + ' ' + (v.counts[s.key] || 0); }).join(' · ') + ' · Declined ' + (v.counts.declined || 0) + ' · Dropped ' + (v.counts.dropped || 0) + ' · Out ' + (v.counts.out || 0));
  L.push('');
  v.zones.forEach(function (z) {
    L.push('- ' + z.zone + ': ' + z.signed + ' signed (' + z.signedKw + ' kW)' + (z.capKw != null ? ' of a ' + z.capKw + ' kW cap' : ', cap not on file') + ' · ' + z.inTalks + ' in talks (' + z.pipelineKw + ' kW) · ' + z.screened + ' past the screen');
  });
  var open = v.parcels.filter(function (p) { return ORDER[p.stage] >= ORDER['letter-approved'] && p.stage !== 'signed'; });
  if (open.length) { L.push(''); L.push('## Open'); open.forEach(function (p) { L.push('- ' + p.id + ' · ' + p.stageLabel + ' · ' + (p.owner || 'owner not on file') + (p.next ? ' · next: ' + p.next.text + (p.next.due ? ' by ' + p.next.due : '') + (p.late ? ' (LATE)' : '') : ' · no next step set') + (p.lease.gaps.length ? ' · lease: ' + p.lease.gaps.length + ' open' : '')); }); }
  L.push(''); L.push('A stage is where the paper stands. It is never a promise of interconnection: that is the utility’s to say.');
  return L.join('\n') + '\n';
}

/* the facts a stage event carries with it, off the screen's row */
var SNAP = ['address', 'county', 'state', 'apn', 'lat', 'lng', 'zone', 'acres', 'usableAcres', 'usableNote', 'substation', 'subKv', 'substationMiles', 'utility', 'power', 'hostingKw', 'hostingAsOf', 'zoning', 'floodZone', 'owner', 'ownerMailing', 'siteKw', 'leaseThrough', 'verdict'];
function snapOf(row) { if (!row) return null; var o = {}; SNAP.forEach(function (k) { if (row[k] != null && row[k] !== '') o[k] = row[k]; }); return o; }

module.exports = { snapOf: snapOf, STAGES: STAGES, CLOSED: CLOSED, LEASE_KINDS: LEASE_KINDS, CONTACT: CONTACT, reduce: reduce, judge: judge, view: view, summary: summary, standing: standing, leaseGaps: leaseGaps, controlItems: controlItems };
