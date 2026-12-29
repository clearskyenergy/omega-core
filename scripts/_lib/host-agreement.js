/* scripts/_lib/host-agreement.js — fill a site host agreement's blanks, and put it on a tenant's paper.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Pure: strings in, strings out. The agreement itself is a FILE on the Mac
   (inputs/land/), never the repository's, and so is every party's detail;
   this file knows only the SHAPE of the form: a blank is "[●]", a bracketed
   prompt "[Property Address]" or a box "☐", and a blank is found by the
   label printed in the cell before it or by words of its own paragraph.

   The rules of the fill:
   · a value nobody typed leaves the blank exactly as the document prints it,
     and is reported (`unfilled`), never guessed;
   · nothing of the agreement's wording is changed, added or removed;
   · the host's banking exhibit is never filled from here (no field for it);
   · one sum is worked out, and said: the base annual rent is the rate per
     square foot times the footprint when the rent itself is left blank;
   · on another tenant's paper (`rebrand`) every detail of the party the
     document was written for is replaced, and a detail the tenant has not
     put on file becomes a blank, never the first party's. */
'use strict';

var TOKEN = /\[●\]|☐|\[[^\[\]]+\]/g;
var BLANK = '[●]';

/* THE form: the one list the page draws and the fill reads. `from` names the
   field of a tracker row (/api/land-sites) a blank form starts from. */
var FIELDS = [
  { key: 'fom', group: 'Deployment', label: 'Front-of-the-meter (FTM / FOM)', kind: 'check' },
  { key: 'btm', group: 'Deployment', label: 'Behind-the-meter (BTM)', kind: 'check' },
  { key: 'compute', group: 'Deployment', label: 'Modular compute co-location', kind: 'check' },
  { key: 'effectiveDate', group: 'Parties', label: 'Effective date', kind: 'date' },
  { key: 'hostLegalName', group: 'Parties', label: 'Site host (legal name and entity)', from: 'owner' },
  { key: 'hostAttn', group: 'Parties', label: 'Site host, attention' },
  { key: 'hostAddress', group: 'Parties', label: 'Site host address' },
  { key: 'hostCityStateZip', group: 'Parties', label: 'Site host city, state, ZIP' },
  { key: 'hostEmail', group: 'Parties', label: 'Site host email' },
  { key: 'hostPhone', group: 'Parties', label: 'Site host phone', from: 'ownerPhone' },
  { key: 'hostSecondary', group: 'Parties', label: 'Secondary / emergency contact' },
  { key: 'propertyAddress', group: 'Property', label: 'Property address (street)', from: 'street' },
  { key: 'propertyCityStateZip', group: 'Property', label: 'Property city, state, ZIP', from: 'cityStateZip' },
  { key: 'apn', group: 'Property', label: 'Parcel ID (APN)', from: 'apn' },
  { key: 'utility', group: 'Property', label: 'Electric utility provider', from: 'utility' },
  { key: 'utilityAccount', group: 'Property', label: 'Utility account #' },
  { key: 'utilityMeter', group: 'Property', label: 'Utility meter #' },
  { key: 'interconnection', group: 'Property', label: 'Interconnection point and voltage' },
  { key: 'fiber', group: 'Property', label: 'Fiber / telecom provider' },
  { key: 'accessNotes', group: 'Property', label: 'Special site rules / access notes', kind: 'text' },
  { key: 'mw', group: 'System', label: 'Power (MW)', kind: 'number', from: 'mw' },
  { key: 'mwh', group: 'System', label: 'Energy (MWh)', kind: 'number', from: 'mwh' },
  { key: 'enclosures', group: 'System', label: 'Modular enclosures / skids', kind: 'number' },
  { key: 'equipment', group: 'System', label: 'Equipment manufacturer and model' },
  { key: 'footprintSqFt', group: 'System', label: 'Project site footprint (sq ft)', kind: 'number' },
  { key: 'computeModules', group: 'System', label: 'Compute: containerized modules' },
  { key: 'computeItLoad', group: 'System', label: 'Compute: IT load capacity' },
  { key: 'computeCooling', group: 'System', label: 'Compute: cooling', kind: 'choice', choices: ['', 'Air', 'Liquid'] },
  { key: 'computeFiber', group: 'System', label: 'Compute: fiber backhaul' },
  { key: 'termOption', group: 'Term', label: 'Term structure', kind: 'choice', choices: ['', '1', '2'],
    words: { '1': 'Option 1 · 15 years + 5-year extension', '2': 'Option 2 · 20 years (1–10 locked, 11–20 performance-linked)' } },
  { key: 'governingState', group: 'Term', label: 'Governing law (state)' },
  { key: 'venueCounty', group: 'Term', label: 'Venue (county, state)' },
  { key: 'mediationCity', group: 'Term', label: 'Mediation (city, state)' },
  { key: 'legalReviewCap', group: 'Term', label: 'Independent legal review cap ($)', kind: 'money' },
  { key: 'ratePerSqFt', group: 'Payments', label: 'FTM/FOM ground lease rate ($ per sq ft a year)', kind: 'money' },
  { key: 'baseAnnualRent', group: 'Payments', label: 'Base annual rent ($ a year; blank = rate × footprint)', kind: 'money' },
  { key: 'escalationPct', group: 'Payments', label: 'Annual escalation (%), option 1', kind: 'number' },
  { key: 'years11to20', group: 'Payments', label: 'Years 11–20 performance terms, option 2', kind: 'text' },
  { key: 'btmFixedFee', group: 'Payments', label: 'BTM fixed annual host fee ($ a year)', kind: 'money' },
  { key: 'btmSharePct', group: 'Payments', label: 'BTM share of net demand / energy savings (%)', kind: 'number' },
  { key: 'computeAnnualFee', group: 'Payments', label: 'Compute incremental annual fee ($ a year)', kind: 'money' },
  { key: 'computePerSqFt', group: 'Payments', label: 'Compute fee ($ per sq ft)', kind: 'money' }
];
var BY_KEY = {}; FIELDS.forEach(function (f) { BY_KEY[f.key] = f; });

function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function num(v) { var s = str(v).replace(/[$,%\s]/g, ''); if (s === '') return null; var n = Number(s); return isFinite(n) ? n : null; }
function money(v) {
  var n = num(v); if (n === null) return '';
  var cents = Math.round(n * 100) % 100 !== 0;
  return n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
}
function plain(v) { var n = num(v); return n === null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 3 }); }
function day(v) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v)); if (!m) return str(v);
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1];
}
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function unesc(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }

/* The typed values, cleaned and as the agreement prints them. */
function values(input) {
  var t = input || {}, v = {};
  FIELDS.forEach(function (f) {
    var raw = t[f.key];
    if (f.kind === 'check') v[f.key] = raw === true || raw === 'true' || raw === 1 || raw === '1';
    else if (f.kind === 'money') v[f.key] = money(raw);
    else if (f.kind === 'number') v[f.key] = plain(raw);
    else if (f.kind === 'date') v[f.key] = day(raw);
    else if (f.kind === 'choice') v[f.key] = f.choices.indexOf(str(raw)) >= 0 ? str(raw) : '';
    else v[f.key] = str(raw).slice(0, f.kind === 'text' ? 1200 : 240);
  });
  v.derived = [];
  if (!v.baseAnnualRent && num(t.ratePerSqFt) !== null && num(t.footprintSqFt) !== null) {
    v.baseAnnualRent = money(num(t.ratePerSqFt) * num(t.footprintSqFt));
    v.derived.push('Base annual rent is the rate times the footprint: $' + v.ratePerSqFt + ' × ' + v.footprintSqFt + ' sq ft = $' + v.baseAnnualRent + ' a year.');
  }
  return v;
}

/* Each rule: where (the label before the paragraph, or its own words) and what its blanks take, in order.
   A slot is [field key, value]; true / false is a box; null leaves the blank alone. */
function rules(v, party) {
  var p = party || {}, both = v.fom && v.btm;
  var s = function (k) { return [k, v[k]]; }, box = function (on) { return [null, !!on]; };
  return [
    { label: /^Effective Date:/, slots: [s('effectiveDate')] },
    { label: /^Site Host \(Legal Name/, slots: [s('hostLegalName')] },
    { label: /^Property Address & Parcel ID/, slots: [s('propertyAddress'), s('propertyCityStateZip'), s('apn')] },
    { label: /^Deployment Configuration:/, slots: [box(v.fom), box(v.btm), box(v.compute)] },
    { label: /^(Term Structure Election|Elected Term Structure)/, slots: [box(v.termOption === '1'), box(v.termOption === '2')] },
    { own: /independent legal review of this Agreement \(up to/, slots: [s('legalReviewCap')] },
    { own: /entered into as of the Effective Date/, slots: [['entityState', str(p.entityState)], ['entityType', str(p.entityType)]] },
    { own: /^4\(f\)/, slots: [s('legalReviewCap')] },
    { own: /^7\(b\)/, slots: [s('ratePerSqFt'), s('footprintSqFt'), s('baseAnnualRent'), s('escalationPct')] },
    { own: /^7\(c\)/, slots: [s('btmFixedFee'), s('btmSharePct')] },
    { own: /^7\(d\)/, slots: [s('computeAnnualFee'), s('computePerSqFt')] },
    { own: /governed by, and construed/, slots: [s('governingState'), s('venueCounty'), s('mediationCity')] },
    { own: /\[Street Address\]/, slots: [['partyStreet', str(p.street)], ['partyCityStateZip', str(p.cityStateZip)]] },
    { own: /^Company: /, slots: [s('hostLegalName'), s('hostAttn'), s('hostAddress'), s('hostCityStateZip'), s('hostEmail'), s('hostPhone'), s('hostSecondary')] },
    { label: /^Modular BESS Power/, slots: [s('mw'), s('mwh'), s('enclosures')] },
    { label: /^Equipment Manufacturer/, slots: [s('equipment')] },
    { label: /^Optional Modular Compute Specs/, slots: [box(!v.compute && (v.fom || v.btm)), box(v.compute), s('computeModules'), s('computeItLoad'), s('computeCooling'), s('computeFiber')] },
    { label: /^(Estimated|Designated) Project Site Footprint/, slots: [s('footprintSqFt')] },
    { label: /^Electric Utility Provider/, slots: [s('utility')] },
    { label: /^Existing Utility Account/, slots: [s('utilityAccount'), s('utilityMeter')] },
    { label: /^Interconnection Point/, slots: [s('interconnection')] },
    { label: /^Fiber \/ Telecom/, slots: [s('fiber')] },
    { label: /^FTM\/FOM Ground Lease Rate/, slots: [s('ratePerSqFt'), s('baseAnnualRent'), s('escalationPct')] },
    { label: /^Years 11.20 Performance/, whole: s('years11to20') },
    { label: /^BTM Compensation/, slots: [box(v.fom && !both && !v.btm), box(v.btm && !!v.btmFixedFee), s('btmFixedFee'), box(v.btm && !!v.btmSharePct), s('btmSharePct')] },
    { label: /^Modular Compute Compensation/, slots: [box(!v.compute && (v.fom || v.btm)), box(v.compute && !!(v.computeAnnualFee || v.computePerSqFt)), s('computeAnnualFee'), s('computePerSqFt')] },
    { label: /^Independent Legal Review Cap/, slots: [s('legalReviewCap')] },
    { label: /^Special Site Rules/, slots: [s('accessNotes')] },
    { label: /^Grantor/, slots: [s('hostLegalName')] }
  ];
}

var PARA = /<w:p[ >][\s\S]*?<\/w:p>/g, TEXT = /(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g;
function textOf(para) { var out = '', m; TEXT.lastIndex = 0; while ((m = TEXT.exec(para))) out += m[2]; return unesc(out); }

/* Fill one document part. Answers { xml, filled[], unfilled[] } by field key. */
function fill(xml, input, party) {
  var v = values(input), R = rules(v, party), label = '', filled = {}, unfilled = {};
  var out = String(xml).replace(PARA, function (para) {
    var own = textOf(para).trim();
    if (!own) return para;
    var rule = null, i;
    for (i = 0; i < R.length; i++) if ((R[i].own && R[i].own.test(own)) || (R[i].label && R[i].label.test(label))) { rule = R[i]; break; }
    label = own;
    if (!rule) return para;
    if (rule.whole) {
      if (!rule.whole[1]) { unfilled[rule.whole[0]] = 1; return para; }
      filled[rule.whole[0]] = 1;
      var first = true;
      return para.replace(TEXT, function (m, a, t, z) { if (first) { first = false; return '<w:t xml:space="preserve">' + esc(rule.whole[1]) + z; } return a + z; });
    }
    var n = 0;
    return para.replace(TEXT, function (m, a, t, z) {
      var done = unesc(t).replace(TOKEN, function (tok) {
        var slot = rule.slots[n++];
        if (!slot) return tok;
        if (slot[1] === true) return tok === '☐' ? '☑' : tok;
        if (slot[1] === false || slot[1] == null || slot[1] === '') { if (slot[0] && tok !== '☐') unfilled[slot[0]] = 1; return tok; }
        if (tok === '☐') return tok;
        filled[slot[0]] = 1;
        return slot[1];
      });
      return a + esc(done) + z;
    });
  });
  Object.keys(filled).forEach(function (k) { delete unfilled[k]; });
  return { xml: out, filled: Object.keys(filled), unfilled: Object.keys(unfilled), derived: v.derived };
}

/* Put a part on another party's paper. `from` is who the document was written
   for (its own words: name, short, attn, email, phone, web); `to` is the tenant.
   A detail the tenant has not put on file becomes a blank. */
function rebrand(xml, from, to) {
  var f = from || {}, t = to || {};
  if (!str(f.name) || str(f.name) === str(t.legalName || t.name)) return String(xml);
  var name = str(t.legalName || t.name) || BLANK, short = str(t.short) || name;
  var pairs = [];
  ['email', 'web', 'phone', 'attn'].forEach(function (k) { if (str(f[k])) pairs.push([str(f[k]), str(t[k]) || BLANK]); });
  if (str(f.web) && /^www\./.test(str(f.web))) pairs.push([str(f.web).replace(/^www\./, ''), str(t.web).replace(/^www\./, '') || BLANK]);
  pairs.push([str(f.name).toUpperCase(), name.toUpperCase()]);
  pairs.push([str(f.name), name]);
  function lit(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  return String(xml).replace(TEXT, function (m, a, t0, z) {
    var s = unesc(t0);
    pairs.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
    if (str(f.short)) s = s.replace(new RegExp('\\b' + lit(str(f.short)) + '\\b', 'g'), short);
    return a + esc(s) + z;
  });
}
/* Is the tenant the party the document was written for? Its trade name on the
   document and its legal name on file ("… LLC") are one party. */
function sameParty(from, to) {
  var n = str((from || {}).name), t = to || {};
  return !n || n === str(t.name) || n === str(t.legalName);
}
/* On its own paper only the contract's words take the legal name; the
   letterhead (capitals) and the mark stay as they are. */
function legalName(xml, from, to) {
  var n = str((from || {}).name), legal = str((to || {}).legalName);
  if (!n || !legal || legal === n) return String(xml);
  return String(xml).replace(TEXT, function (m, a, t0, z) {
    return a + esc(unesc(t0).split(legal).join(n).split(n).join(legal)) + z;
  });
}
/* Another party's mark never rides on a tenant's paper: the header's picture goes with the name. */
function dropPictures(xml) { return String(xml).replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, '').replace(/<w:pict>[\s\S]*?<\/w:pict>/g, ''); }

module.exports = { FIELDS: FIELDS, BLANK: BLANK, values: values, fill: fill, rebrand: rebrand, sameParty: sameParty, legalName: legalName, dropPictures: dropPictures, textOf: textOf, money: money };
