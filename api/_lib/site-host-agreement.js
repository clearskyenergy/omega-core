/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * site-host-agreement.js — the ONE rule of a Site Host Agreement.
 *
 * Omega Maximus pushes out, for the site that was drawn, the agreement a
 * developer signs with the owner of the ground: the standard form
 * (./site-host-form.js, the form's own wording, as data), the blanks filled
 * from what the drawing and the workspace already know, any clause changed
 * for this one deal, and the two people who sign. This file is pure: no
 * Firestore, no network, and no clock it is not handed. api/site-host-
 * agreement.js is the one door.
 *
 *   FIELDS, schema()            every blank, with its validator
 *   compose(raw)                a request body -> the content of a record
 *   prefill(project, org,       what the drawing and the workspace's own
 *           brand, last)        records already say, each with its source.
 *                               Read, never invented: a blank stays blank.
 *   planOf(project)             Schedule B-1: line work in FEET, built key by
 *                               key from the saved drawing, capped. No imagery.
 *   documentOf(rec)             the whole agreement, every token filled
 *   blanksOf(rec)               what is still [●], by label
 *   hashOf / seal               the document fingerprint (sha256)
 *   save / send / view / sign / decline / cancel    the status machine:
 *                               draft -> out -> executed, or declined, voided.
 *                               Editing a sent agreement returns it to draft
 *                               and its links and signatures are gone.
 *   senderView / signerView     built KEY BY KEY. A signer never receives a
 *                               key hash, an ip hash, the other signer's
 *                               link state or the workspace's history.
 *
 * What a signature here is: the name, title and typed signature a person
 * gave, their explicit consent to sign electronically, when, from which
 * link (the address it was mailed to) or which signed-in account, and the
 * fingerprint of exactly what they were shown. It is not an identity check
 * beyond the emailed link, not a sealed PDF and not a notarisation.
 *
 * NEVER HERE: bank details. Exhibit C is printed as lines the Site Host
 * completes by hand on the executed copy; no field of this file can hold
 * an account or routing number.
 */
'use strict';
var crypto = require('crypto');
var FORM = require('./site-host-form');
/* the drawing's own libraries, each named in a literal require so the deploy
   carries it (the doc library asks for assign only inside its wrapper) */
var G = require('../../omega-editor-v2-geom.js');
require('../../omega-editor-v2-assign.js');
var D = require('../../omega-editor-v2-doc.js');
var BUILD = require('../../omega-editor-v2-buildable.js');

var VERSION = 'site-host-agreement/1';
var BLANK = '[\u25cf]', LINE = '________________________', BOX_ON = '\u2612', BOX_OFF = '\u2610';
var ROLES = ['developer', 'host'];
var ROLE_LABEL = { developer: 'Developer', host: 'Site Host' };
var CLAUSE_MAX = 12000, OVERRIDES_MAX = 120000, EVENTS_MAX = 250;
var EXHIBIT_C_NOTE = 'To be completed by the Site Host by hand on the executed copy and delivered to {{dev.short}} separately. Bank details are not collected, transmitted or stored through this platform.';
var SCHEDULE_B1 = { title: 'SCHEDULE B-1  \u2014  SITE PLAN', note: 'Depiction of the Property and the designated Project Site. Line work in feet from the site drawing; not a survey.', none: 'Site plan to be attached.' };

function fail(message, status) { var e = new Error(message); e.status = status || 400; throw e; }

/* ── validators ────────────────────────────────────────────────────── */
function str(v, max) {
  if (v == null) return '';
  return String(v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 200);
}
/* a paragraph keeps its line breaks and its spacing; nothing else that is
   not printable survives */
function para(v, max) {
  if (v == null) return '';
  return String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').replace(/^\s+|\s+$/g, '').slice(0, max || 600);
}
function num(v, lo, hi, dp) {
  if (v == null || v === '') return null;
  var n = typeof v === 'number' ? v : Number(String(v).replace(/[$,%\s]/g, ''));
  if (!isFinite(n) || n < lo || n > hi) return undefined;
  var k = Math.pow(10, dp == null ? 2 : dp);
  return Math.round(n * k) / k;
}
function email(v) {
  var s = str(v, 254).toLowerCase();
  if (!s) return '';
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}
function isoDate(v) {
  var s = str(v, 10);
  if (!s) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  var t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  if (+m[1] < 2000 || +m[1] > 2100) return null;
  return s;
}
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function longDate(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : '';
}
function grouped(whole) { return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function fmtNum(n) {
  var s = String(Math.round(n * 1000) / 1000).split('.');
  return grouped(s[0]) + (s[1] ? '.' + s[1] : '');
}
/* a rate per square foot always shows its cents, as the form prints it */
function fmtRate(n) { var c = Math.round(n * 100), whole = Math.floor(c / 100), cents = c - whole * 100; return grouped(whole) + '.' + (cents < 10 ? '0' : '') + cents; }
function fmtMoney(n) {
  var c = Math.round(n * 100), whole = Math.floor(c / 100), cents = c - whole * 100;
  return grouped(whole) + (cents ? '.' + (cents < 10 ? '0' : '') + cents : '');
}

/* ── the blanks ────────────────────────────────────────────────────────
   t: text | para | email | date | bool | choice | money | num | int | pct
   need: always | ftm | btm | compute | opt1 (FTM on Option 1) | opt2 | no */
var GROUPS = [
  { key: 'developer', label: 'Developer', part: 'Parties' },
  { key: 'host', label: 'Site Host', part: 'Parties' },
  { key: 'site', label: 'Site & system (Exhibits A and B)', part: 'Site & system' },
  { key: 'utility', label: 'Utility & interconnection', part: 'Site & system' },
  { key: 'compute', label: 'Optional modular compute', part: 'Site & system' },
  { key: 'term', label: 'Term', part: 'Term & compensation' },
  { key: 'money', label: 'Compensation', part: 'Term & compensation' },
  { key: 'legal', label: 'Legal', part: 'Legal' }
];
var FIELDS = [
  { key: 'dev.name', g: 'developer', label: 'Developer legal name', t: 'text', max: 160, need: 'always' },
  { key: 'dev.short', g: 'developer', label: 'Developer short name used in the agreement', t: 'text', max: 40, need: 'always' },
  { key: 'dev.entityState', g: 'developer', label: 'Developer state of formation', t: 'text', max: 60, need: 'always' },
  { key: 'dev.entityType', g: 'developer', label: 'Developer entity type', t: 'text', max: 80, need: 'always', hint: 'limited liability company, corporation' },
  { key: 'dev.tagline', g: 'developer', label: 'Line under the name (letterhead)', t: 'text', max: 160, need: 'no' },
  { key: 'dev.attn', g: 'developer', label: 'Developer contact (Attn)', t: 'text', max: 120, need: 'always' },
  { key: 'dev.email', g: 'developer', label: 'Developer email for notices', t: 'email', need: 'always' },
  { key: 'dev.phone', g: 'developer', label: 'Developer phone', t: 'text', max: 40, need: 'always' },
  { key: 'dev.website', g: 'developer', label: 'Developer website', t: 'text', max: 120, need: 'no' },
  { key: 'dev.street', g: 'developer', label: 'Developer street address', t: 'text', max: 160, need: 'always' },
  { key: 'dev.cityStateZip', g: 'developer', label: 'Developer city, state, ZIP', t: 'text', max: 120, need: 'always' },

  { key: 'host.name', g: 'host', label: 'Site Host legal name and entity', t: 'text', max: 200, need: 'always' },
  { key: 'host.attn', g: 'host', label: 'Site Host contact (Attn)', t: 'text', max: 120, need: 'always' },
  { key: 'host.street', g: 'host', label: 'Site Host address', t: 'text', max: 160, need: 'always' },
  { key: 'host.cityStateZip', g: 'host', label: 'Site Host city, state, ZIP', t: 'text', max: 120, need: 'always' },
  { key: 'host.email', g: 'host', label: 'Site Host email for notices', t: 'email', need: 'always' },
  { key: 'host.phone', g: 'host', label: 'Site Host phone', t: 'text', max: 40, need: 'always' },
  { key: 'host.emergency', g: 'host', label: 'Secondary / emergency contact', t: 'text', max: 200, need: 'no' },

  { key: 'effectiveDate', g: 'term', label: 'Effective date', t: 'date', need: 'always' },
  { key: 'term.option', g: 'term', label: 'Term structure election', t: 'choice', need: 'always',
    options: [['1', 'Option 1: 15-year initial term + 5-year extension'], ['2', 'Option 2: 20-year term (years 1\u201310 locked, 11\u201320 performance-linked)']] },

  { key: 'property.address', g: 'site', label: 'Property address', t: 'text', max: 200, need: 'always' },
  { key: 'property.cityStateZip', g: 'site', label: 'Property city, state, ZIP', t: 'text', max: 120, need: 'always' },
  { key: 'property.apn', g: 'site', label: 'Parcel ID (APN)', t: 'text', max: 80, need: 'always' },
  { key: 'config.ftm', g: 'site', label: 'Front-of-the-Meter (FTM/FOM)', t: 'bool', need: 'no' },
  { key: 'config.btm', g: 'site', label: 'Behind-the-Meter (BTM)', t: 'bool', need: 'no' },
  { key: 'config.compute', g: 'site', label: 'Optional modular compute co-location', t: 'bool', need: 'no' },
  { key: 'bess.mw', g: 'site', label: 'BESS power (MW)', t: 'num', lo: 0, hi: 5000, dp: 3, need: 'always' },
  { key: 'bess.mwh', g: 'site', label: 'BESS energy (MWh)', t: 'num', lo: 0, hi: 50000, dp: 3, need: 'always' },
  { key: 'bess.count', g: 'site', label: 'Number of modular enclosures / skids', t: 'int', lo: 0, hi: 10000, need: 'always' },
  { key: 'bess.model', g: 'site', label: 'Equipment manufacturer and model', t: 'text', max: 200, need: 'always' },
  { key: 'site.sqft', g: 'site', label: 'Project Site footprint (square feet)', t: 'int', lo: 0, hi: 50000000, need: 'always' },
  { key: 'tech.notes', g: 'site', label: 'Additional technical notes / drawings', t: 'para', max: 600, need: 'no' },
  { key: 'site.rules', g: 'site', label: 'Special site rules / access notes', t: 'para', max: 600, need: 'no' },

  { key: 'utility.provider', g: 'utility', label: 'Electric utility provider', t: 'text', max: 120, need: 'always' },
  { key: 'utility.account', g: 'utility', label: 'Existing utility account #', t: 'text', max: 60, need: 'no' },
  { key: 'utility.meter', g: 'utility', label: 'Existing meter #', t: 'text', max: 60, need: 'no' },
  { key: 'utility.poi', g: 'utility', label: 'Interconnection point and voltage', t: 'text', max: 200, need: 'always' },

  { key: 'compute.modules', g: 'compute', label: 'Containerized compute modules', t: 'text', max: 60, need: 'compute' },
  { key: 'compute.itLoad', g: 'compute', label: 'IT load capacity', t: 'num', lo: 0, hi: 1000000, dp: 3, need: 'compute' },
  { key: 'compute.itUnit', g: 'compute', label: 'IT load unit', t: 'choice', need: 'compute', options: [['kW', 'kW'], ['MW', 'MW']] },
  { key: 'compute.cooling', g: 'compute', label: 'Cooling', t: 'choice', need: 'compute', options: [['Air', 'Air'], ['Liquid', 'Liquid']] },
  { key: 'compute.fiber', g: 'compute', label: 'Fiber backhaul', t: 'text', max: 160, need: 'compute' },
  { key: 'fiber.provider', g: 'compute', label: 'Fiber / telecom provider', t: 'text', max: 160, need: 'compute' },

  { key: 'rent.rate', g: 'money', label: 'FTM/FOM ground lease rate ($ per sq. ft. per year)', t: 'money', per: true, lo: 0, hi: 10000, need: 'ftm' },
  { key: 'rent.annual', g: 'money', label: 'Base Annual Rent ($ per year)', t: 'money', lo: 0, hi: 1000000000, need: 'ftm', hint: 'Left blank, it is the rate \u00d7 the Project Site square feet.' },
  { key: 'rent.escalationPct', g: 'money', label: 'Annual escalation, Option 1 (%)', t: 'pct', lo: 0, hi: 100, need: 'opt1' },
  { key: 'benchmark.low', g: 'money', label: 'Your market benchmark, low ($ per sq. ft.)', t: 'money', per: true, lo: 0, hi: 10000, need: 'no', hint: 'Optional. Leave both blank and the benchmark sentence is left out.' },
  { key: 'benchmark.high', g: 'money', label: 'Your market benchmark, high ($ per sq. ft.)', t: 'money', per: true, lo: 0, hi: 10000, need: 'no' },
  { key: 'perf.terms', g: 'money', label: 'Years 11\u201320 performance terms (Option 2)', t: 'para', max: 600, need: 'opt2' },
  { key: 'btm.fee', g: 'money', label: 'BTM fixed annual host fee ($ per year)', t: 'money', lo: 0, hi: 1000000000, need: 'no' },
  { key: 'btm.sharePct', g: 'money', label: 'BTM net demand / energy savings share (%)', t: 'pct', lo: 0, hi: 100, need: 'no' },
  { key: 'compute.fee', g: 'money', label: 'Compute annual lease / hosting fee ($ per year)', t: 'money', lo: 0, hi: 1000000000, need: 'no' },
  { key: 'compute.rate', g: 'money', label: 'Compute lease rate ($ per sq. ft.)', t: 'money', per: true, lo: 0, hi: 10000, need: 'no' },

  { key: 'legal.cap', g: 'legal', label: 'Independent legal review cap ($)', t: 'money', lo: 0, hi: 10000000, need: 'always' },
  { key: 'law.state', g: 'legal', label: 'Governing law (state)', t: 'text', max: 60, need: 'always' },
  { key: 'law.venue', g: 'legal', label: 'Venue (county, state)', t: 'text', max: 120, need: 'always' },
  { key: 'law.mediation', g: 'legal', label: 'Mediation location (city, state)', t: 'text', max: 120, need: 'always' },
  { key: 'easement.legal', g: 'legal', label: 'Exhibit D: burdened property (legal description)', t: 'para', max: 600, need: 'no' },
  { key: 'easement.area', g: 'legal', label: 'Exhibit D: easement area', t: 'para', max: 600, need: 'no' }
];
var DEF = {};
FIELDS.forEach(function (d) { DEF[d.key] = d; });

function blankOf(d) { return d.t === 'bool' ? false : (d.t === 'money' || d.t === 'num' || d.t === 'int' || d.t === 'pct') ? null : ''; }
function isBlank(d, v) { return d.t === 'bool' ? v !== true : (v == null || v === ''); }
function cleanOne(d, v) {
  var out, i;
  if (d.t === 'bool') return v === true || v === 'true' || v === 'on' || v === 1;
  if (d.t === 'text') return str(v, d.max);
  if (d.t === 'para') return para(v, d.max);
  if (d.t === 'email') { out = email(v); if (out === null) fail(d.label + ' is not an email address.'); return out; }
  if (d.t === 'date') { out = isoDate(v); if (out === null) fail(d.label + ' is not a date.'); return out; }
  if (d.t === 'choice') {
    out = str(v, 40);
    if (!out) return '';
    for (i = 0; i < d.options.length; i++) if (d.options[i][0] === out) return out;
    fail(d.label + ' is not one of the choices.');
  }
  out = num(v, d.lo, d.hi, d.t === 'int' ? 0 : d.dp);
  if (out === undefined) fail(d.label + ' must be a number from ' + fmtNum(d.lo) + ' to ' + fmtNum(d.hi) + '.');
  return out;
}
/* a flat { 'dev.name': … } in, every field out, nothing else */
function cleanFields(raw) {
  raw = raw || {};
  if (typeof raw !== 'object' || Array.isArray(raw)) fail('The fields of an agreement are an object.');
  Object.keys(raw).forEach(function (k) { if (!DEF[k]) fail('Unsupported field: ' + str(k, 60)); });
  var out = {};
  FIELDS.forEach(function (d) { out[d.key] = Object.prototype.hasOwnProperty.call(raw, d.key) ? cleanOne(d, raw[d.key]) : blankOf(d); });
  return out;
}
/* stored nested (dev: { name }) so no stored key carries a dot */
function nest(flat) {
  var out = {};
  Object.keys(flat).forEach(function (k) {
    var p = k.split('.');
    if (p.length === 1) out[k] = flat[k];
    else { if (!out[p[0]] || typeof out[p[0]] !== 'object') out[p[0]] = {}; out[p[0]][p[1]] = flat[k]; }
  });
  return out;
}
function flatOf(nested) {
  var out = {};
  nested = nested || {};
  FIELDS.forEach(function (d) {
    var p = d.key.split('.'), v = p.length === 1 ? nested[p[0]] : (nested[p[0]] && typeof nested[p[0]] === 'object' ? nested[p[0]][p[1]] : undefined);
    out[d.key] = v === undefined || v === null ? blankOf(d) : v;
  });
  return out;
}
function schema() {
  return {
    groups: GROUPS.map(function (g) { return { key: g.key, label: g.label, part: g.part }; }),
    fields: FIELDS.map(function (d) {
      var o = { key: d.key, group: d.g, label: d.label, type: d.t, need: d.need };
      if (d.max) o.max = d.max;
      if (d.hint) o.hint = d.hint;
      if (d.options) o.options = d.options.map(function (p) { return { value: p[0], label: p[1] }; });
      if (d.lo != null) { o.min = d.lo; o.max = d.hi; }
      return o;
    }),
    signers: ROLES.map(function (r) { return { role: r, label: ROLE_LABEL[r] + ' signatory' }; })
  };
}

/* ── the clauses ───────────────────────────────────────────────────── */
var CLAUSES = {}, TERMS = [];
(function () {
  function add(c, ref, title, group) {
    CLAUSES[c.id] = c;
    TERMS.push({ id: c.id, ref: ref, title: title, group: group, standard: c.text });
  }
  add(FORM.opening, 'Opening', 'Opening paragraph', 'Opening and recitals');
  FORM.recitals.items.forEach(function (c, i) { add(c, 'Recital ' + (i + 1), str(c.lead, 40).replace(/,$/, ''), 'Opening and recitals'); });
  FORM.sections.forEach(function (s) {
    var group = 'Section ' + s.n + ' \u2014 ' + s.title, plain = 0;
    s.clauses.forEach(function (c) {
      if (c.ref) add(c, c.ref, str(c.lead.slice(c.ref.length), 120).replace(/\.$/, ''), group);
      else if (/^2d/.test(c.id)) add(c, '2', 'Definition: ' + str(c.lead, 80), group);
      else { plain++; add(c, String(s.n), plain === 1 ? 'Section ' + s.n : 'Section ' + s.n + ', paragraph ' + plain, group); }
    });
  });
  add(FORM.witness, 'Signature', 'In witness whereof', 'Signature page and exhibits');
  FORM.exhibits.forEach(function (x) {
    x.paras.forEach(function (c, i) { add(c, 'Exhibit ' + x.key, i ? 'Exhibit ' + x.key + ', paragraph ' + (i + 1) : 'Exhibit ' + x.key + ', note', 'Signature page and exhibits'); });
  });
})();
function terms() { return TERMS.map(function (t) { return { id: t.id, ref: t.ref, title: t.title, group: t.group, standard: t.standard }; }); }
function cleanClauses(raw) {
  var out = {}, total = 0;
  if (raw == null) return out;
  if (typeof raw !== 'object' || Array.isArray(raw)) fail('The changed clauses of an agreement are an object.');
  Object.keys(raw).forEach(function (id) {
    var c = Object.prototype.hasOwnProperty.call(CLAUSES, id) ? CLAUSES[id] : null;
    if (!c) fail('Unknown clause: ' + str(id, 40));
    if (raw[id] != null && typeof raw[id] !== 'string') fail('A clause is text.');
    if (String(raw[id] || '').length > CLAUSE_MAX * 2) fail('Clause ' + id + ' is too long.');
    var text = para(raw[id], CLAUSE_MAX);
    if (!text || text === para(c.text, CLAUSE_MAX)) return;      /* as the form has it */
    total += text.length;
    out[id] = text;
  });
  if (total > OVERRIDES_MAX) fail('Too much changed text for one agreement. Shorten the changed clauses.');
  return out;
}
function changedOf(rec) {
  var ov = (rec && rec.clauses) || {};
  return TERMS.filter(function (t) { return typeof ov[t.id] === 'string' && ov[t.id]; }).map(function (t) { return { id: t.id, ref: t.ref, title: t.title }; });
}

/* ── the people who sign ───────────────────────────────────────────── */
function cleanSigner(raw, label) {
  raw = raw || {};
  var e = email(raw.email);
  if (e === null) fail('The ' + label + ' signatory\'s email is not an email address.');
  return { name: str(raw.name, 120), title: str(raw.title, 120), email: e };
}
function cleanSigners(raw) {
  raw = raw || {};
  if (typeof raw !== 'object' || Array.isArray(raw)) fail('The signers of an agreement are an object.');
  Object.keys(raw).forEach(function (k) { if (ROLES.indexOf(k) < 0) fail('Unsupported signer: ' + str(k, 40)); });
  return { developer: cleanSigner(raw.developer, 'developer'), host: cleanSigner(raw.host, 'Site Host') };
}

/* ── compose: a body -> the content of a record ────────────────────── */
function compose(raw) {
  raw = raw || {};
  return {
    fields: nest(cleanFields(raw.fields)),
    clauses: cleanClauses(raw.clauses),
    signers: cleanSigners(raw.signers),
    includePlan: raw.includePlan !== false
  };
}

/* ── filling the form ──────────────────────────────────────────────── */
function rentAnnual(f) {
  if (f['rent.annual'] != null) return f['rent.annual'];
  if (f['rent.rate'] != null && f['site.sqft'] != null) return Math.round(f['rent.rate'] * f['site.sqft'] * 100) / 100;
  return null;
}
function derivedOf(f) {
  var out = {};
  if (f['rent.annual'] == null && rentAnnual(f) != null) out['rent.annual'] = rentAnnual(f);
  return out;
}
function boolOf(f, key) {
  var chosen = f['config.ftm'] === true || f['config.btm'] === true;
  switch (key) {
    case 'term.opt1': return f['term.option'] === '1';
    case 'term.opt2': return f['term.option'] === '2';
    case 'compute.included': return f['config.compute'] === true;
    case 'compute.notIncluded': return chosen && f['config.compute'] !== true;
    case 'btm.na': return f['config.ftm'] === true && f['config.btm'] !== true;
    case 'btm.fixed': return f['config.btm'] === true && f['btm.fee'] != null;
    case 'btm.share': return f['config.btm'] === true && f['btm.sharePct'] != null;
    case 'computePay.na': return chosen && f['config.compute'] !== true;
    case 'computePay.fee': return f['config.compute'] === true && (f['compute.fee'] != null || f['compute.rate'] != null);
    default: return f[key] === true;
  }
}
function textOf(f, key) {
  var d = DEF[key], v = key === 'rent.annual' ? rentAnnual(f) : f[key];
  if (!d || v == null || v === '' || v === false) return '';
  if (d.t === 'date') return longDate(v);
  if (d.t === 'money') return d.per ? fmtRate(v) : fmtMoney(v);
  if (d.t === 'num' || d.t === 'int' || d.t === 'pct') return fmtNum(v);
  return String(v);
}
var TOKEN = /\{\{(x:)?([A-Za-z][A-Za-z0-9.]*)(?:\|((?:(?!\}\})[\s\S])*))?\}\}/g;
var BENCH = /\{\{#benchmark\}\}([\s\S]*?)\{\{\/benchmark\}\}/g;
/* One pass: a value that was typed is never read as a token. */
function fill(tpl, f) {
  var bench = f['benchmark.low'] != null && f['benchmark.high'] != null;
  return String(tpl == null ? '' : tpl).replace(BENCH, function (all, inner) { return bench ? inner : ''; }).replace(TOKEN, function (all, x, key, dflt) {
    if (x) return boolOf(f, key) ? BOX_ON : BOX_OFF;
    if (key === 'line') return LINE;
    var up = key === 'DEV.NAME' || key === 'DEV.SHORT', k = up ? key.toLowerCase() : key;
    if (!DEF[k]) return all;                          /* not a blank of this form: left as typed */
    var val = textOf(f, k);
    if (!val) return dflt != null ? dflt : BLANK;
    return up ? val.toUpperCase() : val;
  });
}

function clauseOut(c, rec, f) {
  var ov = rec.clauses && rec.clauses[c.id], changed = typeof ov === 'string' && ov !== '';
  var out = { id: c.id, lead: fill(c.lead || '', f), text: fill(changed ? ov : c.text, f), changed: changed };
  if (c.note) out.note = true;
  return out;
}
/* The whole agreement with every token filled. No signature and no status:
   this is the CONTENT, what a fingerprint is taken of. */
function documentOf(rec) {
  var f = flatOf(rec.fields), contact = [textOf(f, 'dev.website'), textOf(f, 'dev.email'), textOf(f, 'dev.phone')].filter(Boolean);
  var s = rec.signers || {};
  return {
    form: FORM.version,
    header: { name: fill('{{DEV.NAME}}', f), tagline: textOf(f, 'dev.tagline'), contact: contact },
    running: FORM.running,
    footer: [textOf(f, 'dev.name')].concat(contact).filter(Boolean).join('  \u2022  '),
    title: FORM.title,
    subtitle: FORM.subtitle,
    cover: FORM.cover.map(function (r) { return { label: r.label, text: fill(r.text, f) }; }),
    opening: clauseOut(FORM.opening, rec, f),
    recitals: { title: FORM.recitals.title, items: FORM.recitals.items.map(function (c) { return clauseOut(c, rec, f); }) },
    sections: FORM.sections.map(function (sec) {
      var o = { n: sec.n, title: fill(sec.title, f), clauses: sec.clauses.map(function (c) { return clauseOut(c, rec, f); }) };
      if (sec.table === 'notices') o.notices = { heads: FORM.notices.heads.map(function (h) { return fill(h, f); }), cells: FORM.notices.cells.map(function (c) { return fill(c, f); }) };
      return o;
    }),
    witness: clauseOut(FORM.witness, rec, f),
    signatures: {
      heads: FORM.signatures.heads.map(function (h) { return fill(h, f); }),
      lines: FORM.signatures.lines.slice(),
      printed: {
        developer: { name: str(s.developer && s.developer.name, 120), title: str(s.developer && s.developer.title, 120) },
        host: { name: str(s.host && s.host.name, 120), title: str(s.host && s.host.title, 120) }
      }
    },
    exhibits: FORM.exhibits.map(function (x) {
      var o = {
        key: x.key, title: fill(x.title, f),
        paras: x.paras.map(function (c) { return clauseOut(c, rec, f); }),
        head: x.head.slice(),
        rows: x.rows.map(function (r) { return { label: r.label, text: fill(r.text, f) }; })
      };
      if (x.key === 'C') o.platformNote = fill(EXHIBIT_C_NOTE, f);
      return o;
    }),
    scheduleB1: { title: SCHEDULE_B1.title, note: rec.plan ? SCHEDULE_B1.note : SCHEDULE_B1.none }
  };
}

/* ── what is still blank ───────────────────────────────────────────── */
function blanksOf(rec) {
  var f = flatOf(rec.fields), out = [], s = rec.signers || {};
  var ftm = f['config.ftm'] === true, btm = f['config.btm'] === true, comp = f['config.compute'] === true;
  function wanted(d) {
    if (d.need === 'always') return true;
    if (d.need === 'ftm') return ftm;
    if (d.need === 'btm') return btm;
    if (d.need === 'compute') return comp;
    if (d.need === 'opt1') return ftm && f['term.option'] === '1';
    if (d.need === 'opt2') return f['term.option'] === '2';
    return false;
  }
  FIELDS.forEach(function (d) {
    if (!wanted(d)) return;
    if (d.key === 'rent.annual' ? rentAnnual(f) == null : isBlank(d, f[d.key])) out.push({ key: d.key, label: d.label });
  });
  if (!ftm && !btm) out.push({ key: 'config', label: 'Deployment configuration (FTM/FOM or BTM)' });
  if (btm && f['btm.fee'] == null && f['btm.sharePct'] == null) out.push({ key: 'btm', label: 'BTM compensation (a fixed fee or a savings share)' });
  if (comp && f['compute.fee'] == null && f['compute.rate'] == null) out.push({ key: 'computePay', label: 'Modular compute compensation (a fee or a rate)' });
  ROLES.forEach(function (r) {
    var p = s[r] || {};
    if (!p.name) out.push({ key: 'signers.' + r + '.name', label: ROLE_LABEL[r] + ' signatory: name' });
    if (!p.title) out.push({ key: 'signers.' + r + '.title', label: ROLE_LABEL[r] + ' signatory: title' });
    if (!p.email) out.push({ key: 'signers.' + r + '.email', label: ROLE_LABEL[r] + ' signatory: email' });
  });
  return out;
}

/* ── Schedule B-1: the plan, in feet ───────────────────────────────── */
var PLAN_CAP = { lot: 300, units: 150, fences: 30, fencePts: 100, pads: 150, buildings: 40, buildingPts: 80 };
function r1(n) { return Math.round(n * 10) / 10; }
function flatRing(ring, cap) {
  var out = [], i, p, n = Math.min(ring.length, cap);
  for (i = 0; i < n; i++) {
    p = ring[i];
    if (!p || !isFinite(+p.x) || !isFinite(+p.y) || Math.abs(+p.x) > 1e6 || Math.abs(+p.y) > 1e6) return null;
    out.push(r1(+p.x), r1(+p.y));
  }
  return out.length >= 6 ? out : null;
}
function drawingOf(project) {
  try {
    if (!project || !project.editorV2 || project.editorV2.schema !== D.SCHEMA) return null;
    return D.restore(JSON.parse(JSON.stringify(project.editorV2)));
  } catch (e) { return null; }
}
function ringArea(ring) { return ring && ring.length >= 3 ? G.area(ring) : 0; }
function yardsOf(doc) {
  var out = [], i, e, ring;
  for (i = 0; i < doc.entities.length; i++) {
    e = doc.entities[i];
    if (e.type !== 'fence') continue;
    ring = e.guard ? D.guardRing(doc, e) : null;
    if (!ring && e.closed && e.pts && e.pts.length >= 3) ring = e.pts;
    if (ring && ring.length >= 3) out.push(ring);
  }
  return out;
}
/* The plan is built here, key by key, from the SAVED drawing: never from a
   request body. North is +y, as the drawing has it; the page turns it. */
function planOf(project) {
  var doc = drawingOf(project);
  if (!doc) return null;
  var out = { v: 1, unit: 'ft', lot: null, units: [], fences: [], pads: [], buildings: [] };
  var lot = BUILD.lotOf(doc), ring, i, e, list = doc.entities || [], yards;
  if (lot) { ring = G.ringOf(lot); ring = ring && flatRing(ring, PLAN_CAP.lot); if (ring) out.lot = ring; }
  for (i = 0; i < list.length; i++) {
    e = list[i];
    if (e.type === 'equip' && +e.w > 0 && +e.h > 0) {
      if (out.units.length < PLAN_CAP.units) { ring = flatRing(G.rectCorners(e), 4); if (ring) out.units.push({ label: str(e.label || e.key, 40), key: str(e.key, 24), ring: ring }); }
      if (D.padRect(e) && out.pads.length < PLAN_CAP.pads) { ring = flatRing(G.rectCorners(D.padRect(e)), 4); if (ring) out.pads.push(ring); }
    } else if (e.type === 'obstruction' && out.buildings.length < PLAN_CAP.buildings) {
      ring = G.ringOf(e); ring = ring && flatRing(ring, PLAN_CAP.buildingPts);
      if (ring) out.buildings.push(ring);
    }
  }
  yards = yardsOf(doc);
  for (i = 0; i < yards.length && out.fences.length < PLAN_CAP.fences; i++) { ring = flatRing(yards[i], PLAN_CAP.fencePts); if (ring) out.fences.push(ring); }
  /* Firestore holds no array of arrays: the rings ride as { r: [...] } */
  out.pads = out.pads.map(function (r) { return { r: r }; });
  out.fences = out.fences.map(function (r) { return { r: r }; });
  out.buildings = out.buildings.map(function (r) { return { r: r }; });
  if (!out.lot && !out.units.length) return null;
  return out;
}

/* ── prefill: what is already known, and where from ────────────────── */
var STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
function stateOf(address) {
  var m = /,\s*([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/.exec(address || '') || /,\s*([A-Z]{2})\s*(?:,\s*(?:USA|United States))?\s*$/.exec(address || '');
  return m && STATES[m[1]] ? STATES[m[1]] : '';
}
function splitAddress(address) {
  var a = str(address, 240).replace(/,\s*(USA|United States)\s*$/i, ''), i = a.indexOf(',');
  if (!a) return { street: '', rest: '' };
  return i < 0 ? { street: a, rest: '' } : { street: a.slice(0, i).trim(), rest: a.slice(i + 1).trim() };
}
var SRC = {
  drawing: 'from the drawing', parcel: 'from the parcel record', company: 'from your company record',
  workspace: 'from your workspace record', last: 'from your last agreement', address: 'suggested from the site address',
  yard: 'from the drawing: the fenced yard', padsOnly: 'from the drawing: the concrete pads', neutral: 'a neutral word; put your own short name'
};
function prefill(project, org, brand, last) {
  var f = {}, src = {}, signers = { developer: { name: '', title: '', email: '' }, host: { name: '', title: '', email: '' } }, signerSrc = {};
  function put(key, value, source) {
    var d = DEF[key], v;
    if (!d || (f[key] != null && f[key] !== '' && f[key] !== false)) return;
    try { v = cleanOne(d, value); } catch (e) { return; }           /* a record that does not validate is not carried */
    if (isBlank(d, v) || ((d.t === 'num' || d.t === 'int' || d.t === 'money') && !(v > 0))) return;
    f[key] = v; src[key] = source;
  }
  /* 1. the workspace's own company record, then its brand */
  var c = (brand && brand.company) || null, a = (c && c.address) || {};
  if (c) {
    put('dev.name', c.legalName, SRC.company);
    put('dev.street', [a.line1, a.line2].filter(Boolean).join(', '), SRC.company);
    put('dev.cityStateZip', [a.city, [a.state, a.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', '), SRC.company);
    put('dev.phone', c.phone, SRC.company);
    put('dev.email', c.email, SRC.company);
    put('dev.website', c.website, SRC.company);
  }
  if (org && org.name) put('dev.name', org.name, SRC.workspace);
  put('dev.tagline', (brand && brand.tagline) || (org && org.exportBrand && org.exportBrand.tagline), SRC.workspace);
  /* 2. the workspace's most recent agreement: the developer's own block */
  var lf = last && last.fields ? flatOf(last.fields) : null, ls = last && last.signers && last.signers.developer;
  if (lf) {
    FIELDS.forEach(function (d) { if (d.g === 'developer' || d.key === 'benchmark.low' || d.key === 'benchmark.high') put(d.key, lf[d.key], SRC.last); });
  }
  if (ls && (ls.name || ls.email)) {
    signers.developer = { name: str(ls.name, 120), title: str(ls.title, 120), email: email(ls.email) || '' };
    signerSrc.developer = SRC.last;
  }
  put('dev.short', 'Developer', SRC.neutral);
  /* 3. the drawing */
  var doc = drawingOf(project), address = str((doc && doc.address) || (project && project.address), 240), parts = splitAddress(address);
  put('property.address', parts.street, SRC.drawing);
  put('property.cityStateZip', parts.rest, SRC.drawing);
  put('law.state', stateOf(address), SRC.address);
  if (doc) {
    var lot = BUILD.lotOf(doc), sum = D.summary(doc), list = doc.entities || [], names = {}, nameList = [], racks = 0, rackKw = 0, i, e, n, yards, area = 0, prot;
    if (lot && lot.parcel && lot.parcel.apn) put('property.apn', lot.parcel.apn, SRC.parcel);
    if (sum && sum.bessCount > 0) {
      put('bess.count', sum.bessCount, SRC.drawing);
      put('bess.mw', sum.bessKw / 1000, SRC.drawing);
      put('bess.mwh', sum.bessKwh / 1000, SRC.drawing);
    }
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.type !== 'equip') continue;
      if (e.key === 'bess') { n = str([e.mfr, e.model].filter(Boolean).join(' '), 200); if (n && !names[n]) { names[n] = 1; nameList.push(n); } }
      if (e.key === 'racks' || e.key === 'compute') { racks++; if (+e.kw > 0) rackKw += +e.kw; }
    }
    if (nameList.length === 1) put('bess.model', nameList[0], SRC.drawing);     /* two makes on one drawing: a person says which */
    if (racks > 0) {
      put('config.compute', true, SRC.drawing);
      put('compute.modules', String(racks), SRC.drawing);
      if (rackKw > 0) { put('compute.itLoad', rackKw, SRC.drawing); put('compute.itUnit', 'kW', SRC.drawing); }
    }
    yards = yardsOf(doc);
    for (i = 0; i < yards.length; i++) area += ringArea(yards[i]);
    if (area > 0) put('site.sqft', Math.round(area), SRC.yard);
    else { prot = D.protection(doc); if (prot && prot.padSqFt > 0) put('site.sqft', prot.padSqFt, SRC.padsOnly); }
  }
  var fields = {};
  FIELDS.forEach(function (d) { if (Object.prototype.hasOwnProperty.call(f, d.key)) fields[d.key] = f[d.key]; });
  return { fields: fields, sources: src, signers: signers, signerSources: signerSrc, hasDrawing: !!doc };
}

/* ── ids, keys, fingerprints ───────────────────────────────────────── */
function newId() { return 'sha-' + crypto.randomBytes(8).toString('hex'); }
function validId(v) { return typeof v === 'string' && /^sha-[a-f0-9]{16}$/.test(v); }
function token() { return crypto.randomBytes(24).toString('hex'); }
function validKey(v) { return typeof v === 'string' && /^[a-f0-9]{48}$/.test(v); }
function hashKey(key) { return crypto.createHash('sha256').update(String(key || '')).digest('hex'); }
function verifyKey(key, hash) {
  if (!validKey(key) || typeof hash !== 'string' || hash.length !== 64) return false;
  var a = Buffer.from(hashKey(key), 'hex'), b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function ipHash(ip, orgId) { return crypto.createHash('sha256').update(String(ip || '') + ':' + String(orgId || '')).digest('hex').slice(0, 32); }
/* keys sorted at every depth, so the same content is the same text */
function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
}
function sha256(s) { return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex'); }
/* The content: every field as filled, the effective text of every clause
   (inside the document), the people who sign and the plan. */
function contentOf(rec) {
  var s = rec.signers || {};
  return {
    v: VERSION,
    id: rec.id || null,
    fields: flatOf(rec.fields),
    document: documentOf(rec),
    signers: {
      developer: { name: str(s.developer && s.developer.name, 120), title: str(s.developer && s.developer.title, 120), email: str(s.developer && s.developer.email, 254) },
      host: { name: str(s.host && s.host.name, 120), title: str(s.host && s.host.title, 120), email: str(s.host && s.host.email, 254) }
    },
    plan: rec.plan || null
  };
}
function sealOf(rec) { return stable(contentOf(rec)); }
function hashOf(rec) { return sha256(sealOf(rec)); }
/* what a sent agreement shows: the sealed text, never a re-fill from a
   form that may have moved on since */
function sealedContent(rec) {
  if (rec && typeof rec.sealed === 'string' && rec.sealed) { try { return JSON.parse(rec.sealed); } catch (e) { /* falls through to the live content */ } }
  return null;
}
function intact(rec) { return !!(rec && typeof rec.sealed === 'string' && rec.sealed && sha256(rec.sealed) === rec.contentHash); }

/* ── the record and its status machine ─────────────────────────────── */
var STATUSES = ['draft', 'out', 'executed', 'declined', 'voided'];
var MOVES = { draft: ['out', 'voided'], out: ['draft', 'executed', 'declined', 'voided'], declined: ['draft', 'voided'], executed: [], voided: [] };
var STATUS_WORD = { draft: 'a draft', out: 'out for signature', executed: 'signed by both parties', declined: 'declined', voided: 'voided' };
function transition(from, to) {
  if (STATUSES.indexOf(to) < 0) fail('Unknown status.');
  if ((MOVES[from] || []).indexOf(to) < 0) fail('This agreement is ' + (STATUS_WORD[from] || from) + '; it cannot become ' + (STATUS_WORD[to] || to) + '.', 409);
  return to;
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function who(by) { by = by || {}; return { uid: str(by.uid, 128), email: str(by.email, 254).toLowerCase(), name: str(by.name, 120) }; }
function event(rec, what, at, extra) {
  var e = { at: at, what: what, role: null, by: null, note: null }, k;
  extra = extra || {};
  for (k in e) if (Object.prototype.hasOwnProperty.call(extra, k) && extra[k] != null) e[k] = extra[k];
  rec.events = (rec.events || []).concat([e]);
  return rec;
}
function fresh(id, orgId, project, by, at) {
  if (!validId(id)) fail('Invalid agreement.');
  return {
    id: id, v: VERSION, form: FORM.version, orgId: orgId,
    projectId: project && project.id ? str(project.id, 128) : null,
    projectName: str(project && project.name, 160),
    status: 'draft',
    fields: nest(cleanFields({})), clauses: {}, signers: cleanSigners({}), includePlan: true, plan: null,
    contentHash: null, sealed: null, links: null, signatures: { developer: null, host: null },
    sendCount: 0, lastSendId: null, sentAt: null, sentBy: null,
    executedAt: null, declined: null, voided: null,
    events: [{ at: at, what: 'created', role: null, by: who(by).email || null, note: null }],
    createdAt: at, createdBy: who(by), updatedAt: at, updatedBy: who(by)
  };
}
/* Save: the content replaces what was there. A sent or declined agreement
   that is edited is a draft again; its links and signatures are gone. */
function save(rec, composed, plan, by, at) {
  var out = clone(rec), was = out.status;
  if (was === 'executed') fail('This agreement is signed by both parties and cannot be changed. Start a new one, or an amendment.', 409);
  if (was === 'voided') fail('This agreement was voided and cannot be changed. Start a new one.', 409);
  out.fields = composed.fields; out.clauses = composed.clauses; out.signers = composed.signers;
  out.includePlan = composed.includePlan !== false;
  out.plan = out.includePlan ? (plan || null) : null;
  if (was !== 'draft') {
    out.status = transition(was, 'draft');
    out.links = null; out.sealed = null; out.signatures = { developer: null, host: null }; out.declined = null;
    event(out, 'edited', at, { by: who(by).email, note: was === 'out' ? 'Returned to draft. The links sent earlier no longer open it.' : 'Returned to draft.' });
  }
  out.form = FORM.version;
  out.contentHash = hashOf(out);
  out.updatedAt = at; out.updatedBy = who(by);
  return out;
}
/* Send: seal the content, one key a signer. A re-send of an agreement that
   is already out keeps its content and its signatures; the old links die. */
function send(rec, keys, by, at, sendId) {
  var out = clone(rec), was = out.status, s = out.signers || {};
  if (was !== 'draft' && was !== 'out') transition(was, 'out');
  ROLES.forEach(function (r) {
    if (!s[r] || !s[r].email) fail('Add the ' + ROLE_LABEL[r] + ' signatory\'s email before sending.');
    if (!validKey(keys && keys[r])) fail('Invalid link.', 500);
  });
  if (s.developer.email === s.host.email) fail('The two signatories need different email addresses: each link is one person\'s.');
  if ((out.events || []).length >= EVENTS_MAX) fail('This agreement has a long history. Start a new one from the same project.', 409);
  if (was === 'draft') {
    out.status = transition('draft', 'out');
    out.sealed = sealOf(out);
    out.contentHash = sha256(out.sealed);
    out.signatures = { developer: null, host: null };
  } else if (!intact(out)) fail('This agreement\'s stored copy does not match its fingerprint. Save it again before sending.', 409);
  out.links = {};
  ROLES.forEach(function (r) {
    out.links[r] = { keyHash: hashKey(keys[r]), copyHash: null, email: s[r].email, sentAt: at, viewedAt: null };
  });
  out.sendCount = (out.sendCount || 0) + 1; out.lastSendId = sendId || null;
  out.sentAt = at; out.sentBy = who(by); out.declined = null;
  event(out, was === 'out' ? 'resent' : 'sent', at, { by: who(by).email });
  out.updatedAt = at; out.updatedBy = who(by);
  return out;
}
/* Whose key is this? Every hash is compared, in constant time each. */
function roleOfKey(rec, key) {
  var found = null, l = (rec && rec.links) || {};
  ROLES.forEach(function (r) {
    var link = l[r] || {}, a = verifyKey(key, link.keyHash), b = verifyKey(key, link.copyHash);
    if (a && !found) found = { role: r, mode: 'sign' };
    else if (b && !found) found = { role: r, mode: 'copy' };
  });
  return found;
}
function viewed(rec, role, at) {
  var out = clone(rec);
  if (!out.links || !out.links[role] || out.links[role].viewedAt) return null;       /* nothing to record */
  out.links[role].viewedAt = at;
  event(out, 'viewed', at, { role: role });
  return out;
}
function sign(rec, role, input, meta) {
  var out = clone(rec);
  input = input || {}; meta = meta || {};
  if (ROLES.indexOf(role) < 0) fail('Unknown signer.');
  if (out.status === 'executed') fail('This agreement is already signed by both parties.', 409);
  if (out.status !== 'out') fail('This agreement is ' + (STATUS_WORD[out.status] || out.status) + ' and cannot be signed.', 409);
  if (out.signatures && out.signatures[role]) fail('This agreement is already signed for the ' + ROLE_LABEL[role] + '.', 409);
  if (input.consent !== true) fail('Tick the box to agree to sign this agreement electronically.');
  var name = str(input.name, 120), title = str(input.title, 120), signature = str(input.signature, 120);
  if (!name) fail('Type your full name.');
  if (!title) fail('Type your title. An individual owner writes Owner.');
  if (!signature) fail('Type your signature.');
  if (str(input.contentHash, 64) !== out.contentHash) fail('This agreement changed after you opened it. Reload the page and read it again before signing.', 409);
  if (!intact(out)) fail('This agreement cannot be signed: its stored copy does not match its fingerprint. Ask the sender to send it again.', 409);
  out.signatures = out.signatures || { developer: null, host: null };
  out.signatures[role] = {
    name: name, title: title, signature: signature, consent: true, at: meta.at,
    ipHash: str(meta.ipHash, 64), userAgent: str(meta.userAgent, 300), contentHash: out.contentHash,
    via: meta.via === 'workspace' ? 'workspace' : 'link',
    uid: meta.uid ? str(meta.uid, 128) : null,
    email: str(meta.email || (out.links && out.links[role] && out.links[role].email), 254).toLowerCase()
  };
  event(out, 'signed', meta.at, { role: role });
  if (out.signatures.developer && out.signatures.host) {
    out.status = transition('out', 'executed');
    out.executedAt = meta.at;
    event(out, 'executed', meta.at);
  }
  out.updatedAt = meta.at;
  return out;
}
/* once executed, each party gets a link that only opens the signed copy */
function withCopyKeys(rec, keys) {
  var out = clone(rec);
  ROLES.forEach(function (r) { if (out.links && out.links[r] && validKey(keys && keys[r])) out.links[r].copyHash = hashKey(keys[r]); });
  return out;
}
function decline(rec, role, reason, meta) {
  var out = clone(rec);
  meta = meta || {};
  if (out.status !== 'out') fail('This agreement is ' + (STATUS_WORD[out.status] || out.status) + ' and cannot be declined.', 409);
  if (out.signatures && out.signatures[role]) fail('You have already signed this agreement. Ask the sender to void it.', 409);
  var why = para(reason, 600);
  if (why.length < 3) fail('Say why you are declining, in a few words, so the sender knows what to change.');
  out.status = transition('out', 'declined');
  out.declined = { role: role, at: meta.at, reason: why, ipHash: str(meta.ipHash, 64) };
  event(out, 'declined', meta.at, { role: role });
  out.updatedAt = meta.at;
  return out;
}
function cancel(rec, reason, by, at) {
  var out = clone(rec);
  if (out.status === 'executed') fail('This agreement is signed by both parties. It cannot be voided here; the parties end or amend it under its own terms.', 409);
  out.status = transition(out.status, 'voided');
  out.voided = { at: at, by: who(by), reason: para(reason, 600) };
  out.links = null;
  event(out, 'voided', at, { by: who(by).email });
  out.updatedAt = at; out.updatedBy = who(by);
  return out;
}

/* ── views, key by key ─────────────────────────────────────────────── */
function shownContent(rec) {
  var sealed = rec.status === 'draft' ? null : sealedContent(rec);
  return sealed || contentOf(rec);
}
function sigOut(s) { return s ? { name: s.name, title: s.title, signature: s.signature, at: s.at } : null; }
function partyNames(content) {
  var f = content.fields || {};
  return { developer: str(f['dev.name'], 160), host: str(f['host.name'], 200) };
}
function certificate(rec) {
  if (!rec || rec.status !== 'executed') return null;
  var names = partyNames(shownContent(rec)), sg = rec.signatures || {}, links = rec.links || {};
  var shown = { sent: 1, resent: 1, signed: 1, executed: 1 };
  return {
    id: rec.id, fingerprint: rec.contentHash, algorithm: 'SHA-256', form: rec.form || FORM.version, executedAt: rec.executedAt,
    signers: ROLES.map(function (r) {
      var s = sg[r] || {};
      return {
        role: r, roleLabel: ROLE_LABEL[r], party: names[r], name: s.name || '', title: s.title || '', signedAt: s.at || null,
        email: s.email || (links[r] && links[r].email) || '',
        via: s.via === 'workspace' ? 'Signed in to the developer\'s workspace' : 'The link emailed to this address'
      };
    }),
    events: (rec.events || []).filter(function (e) { return shown[e.what]; }).map(function (e) { return { at: e.at, what: e.what, role: e.role || null }; })
  };
}
function signerView(rec, role, mode, brand) {
  var c = shownContent(rec), names = partyNames(c), sg = rec.signatures || {}, mine = (rec.signers || {})[role] || {};
  var live = rec.status === 'out' || rec.status === 'executed';
  var out = {
    id: rec.id, status: rec.status, form: rec.form || FORM.version, fingerprint: rec.contentHash,
    you: {
      role: role, roleLabel: ROLE_LABEL[role], name: str(mine.name, 120), title: str(mine.title, 120),
      signed: !!sg[role], canSign: rec.status === 'out' && mode === 'sign' && !sg[role]
    },
    parties: ROLES.map(function (r) {
      var p = (c.signers || {})[r] || {};
      return { role: r, roleLabel: ROLE_LABEL[r], party: names[r], signer: { name: str(p.name, 120), title: str(p.title, 120) }, signedAt: sg[r] ? sg[r].at : null };
    }),
    document: live || rec.status === 'declined' ? c.document : null,
    plan: live || rec.status === 'declined' ? (c.plan || null) : null,
    signatures: { developer: sigOut(sg.developer), host: sigOut(sg.host) },
    certificate: certificate(rec),
    sentAt: rec.sentAt || null, executedAt: rec.executedAt || null,
    declined: rec.status === 'declined' && rec.declined ? { roleLabel: ROLE_LABEL[rec.declined.role] || '', at: rec.declined.at } : null,
    seller: { name: str(brand && brand.name, 160) || names.developer, accent: str(brand && brand.accent, 9), attribution: str(brand && brand.attribution, 120) }
  };
  return out;
}
function senderView(rec) {
  var c = shownContent(rec), sg = rec.signatures || {}, links = rec.links || {}, f = flatOf(rec.fields);
  function sigFull(s) { return s ? { name: s.name, title: s.title, signature: s.signature, at: s.at, via: s.via, email: s.email || '', userAgent: s.userAgent || '', contentHash: s.contentHash } : null; }
  return {
    id: rec.id, status: rec.status, form: rec.form || FORM.version, projectId: rec.projectId || null, projectName: rec.projectName || '',
    fields: f, derived: derivedOf(f), clauses: clone(rec.clauses || {}), changed: changedOf(rec),
    signers: clone(rec.signers || cleanSigners({})), includePlan: rec.includePlan !== false,
    blanks: blanksOf(rec),
    fingerprint: rec.contentHash || null, sealed: rec.status !== 'draft' && !!rec.sealed, intact: rec.status === 'draft' ? null : intact(rec),
    document: c.document, plan: c.plan || null,
    links: ROLES.map(function (r) {
      var l = links[r] || null;
      return { role: r, roleLabel: ROLE_LABEL[r], email: l ? l.email : ((rec.signers || {})[r] || {}).email || '', sentAt: l ? l.sentAt : null, viewedAt: l ? l.viewedAt : null, signedAt: sg[r] ? sg[r].at : null };
    }),
    signatures: { developer: sigFull(sg.developer), host: sigFull(sg.host) },
    certificate: certificate(rec),
    declined: rec.declined ? { roleLabel: ROLE_LABEL[rec.declined.role] || '', at: rec.declined.at, reason: rec.declined.reason || '' } : null,
    voided: rec.voided ? { at: rec.voided.at, by: (rec.voided.by && rec.voided.by.email) || '', reason: rec.voided.reason || '' } : null,
    sendCount: rec.sendCount || 0, sentAt: rec.sentAt || null, sentBy: (rec.sentBy && rec.sentBy.email) || '', executedAt: rec.executedAt || null,
    events: (rec.events || []).map(function (e) { return { at: e.at, what: e.what, role: e.role || null, by: e.by || null, note: e.note || null }; }),
    createdAt: rec.createdAt || null, createdBy: (rec.createdBy && rec.createdBy.email) || '', updatedAt: rec.updatedAt || null, updatedBy: (rec.updatedBy && rec.updatedBy.email) || ''
  };
}
/* a preview is a view of a record that was never stored */
function previewView(composed, plan, id) {
  var rec = { id: id || null, status: 'draft', fields: composed.fields, clauses: composed.clauses, signers: composed.signers, includePlan: composed.includePlan, plan: composed.includePlan ? (plan || null) : null, signatures: { developer: null, host: null } };
  var f = flatOf(rec.fields);
  return { status: 'draft', preview: true, fields: f, derived: derivedOf(f), clauses: clone(rec.clauses), changed: changedOf(rec), signers: clone(rec.signers), includePlan: rec.includePlan, blanks: blanksOf(rec), fingerprint: hashOf(rec), document: documentOf(rec), plan: rec.plan, signatures: { developer: null, host: null }, certificate: null };
}
function listView(rec) {
  var f = flatOf(rec.fields), sg = rec.signatures || {};
  return {
    id: rec.id, status: rec.status, projectId: rec.projectId || null, projectName: rec.projectName || '', host: str(f['host.name'], 200), property: str(f['property.address'], 200),
    signed: { developer: !!sg.developer, host: !!sg.host }, updatedAt: rec.updatedAt || null, sentAt: rec.sentAt || null, executedAt: rec.executedAt || null
  };
}

module.exports = {
  VERSION: VERSION, FORM_VERSION: FORM.version, ROLES: ROLES, ROLE_LABEL: ROLE_LABEL, STATUSES: STATUSES, MOVES: MOVES, BLANK: BLANK,
  FIELDS: FIELDS, GROUPS: GROUPS, CLAUSE_MAX: CLAUSE_MAX, EVENTS_MAX: EVENTS_MAX, SOURCES: SRC,
  fail: fail, str: str, para: para, num: num, email: email, isoDate: isoDate, longDate: longDate, fmtMoney: fmtMoney, fmtNum: fmtNum,
  schema: schema, terms: terms, cleanFields: cleanFields, cleanClauses: cleanClauses, cleanSigners: cleanSigners, nest: nest, flatOf: flatOf,
  compose: compose, fill: fill, rentAnnual: rentAnnual, documentOf: documentOf, blanksOf: blanksOf, changedOf: changedOf,
  planOf: planOf, prefill: prefill, stateOf: stateOf, splitAddress: splitAddress,
  newId: newId, validId: validId, token: token, validKey: validKey, hashKey: hashKey, verifyKey: verifyKey, ipHash: ipHash,
  stable: stable, sha256: sha256, contentOf: contentOf, sealOf: sealOf, hashOf: hashOf, intact: intact,
  transition: transition, fresh: fresh, save: save, send: send, roleOfKey: roleOfKey, viewed: viewed, sign: sign, withCopyKeys: withCopyKeys,
  decline: decline, cancel: cancel,
  certificate: certificate, signerView: signerView, senderView: senderView, previewView: previewView, listView: listView
};
