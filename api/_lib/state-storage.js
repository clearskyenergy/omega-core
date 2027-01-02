/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   ════════════════════════════════════════════════════════════════════════
   api/_lib/state-storage.js — WHAT A STATE PAYS A BATTERY, AND WHICH ONE IT
   PAYS (server only, pure, ES5)
   ════════════════════════════════════════════════════════════════════════
   2027-01-01, Thomas: "get it done, and you should be focused on the Garden
   State ... Energy Program and new jersey state incentives for their bess".

   New Jersey's Garden State Energy Storage Program is not a rebate. Its
   distributed block pays per kW a YEAR for what the battery discharged in
   the utility's events, only behind the meter of a smaller customer; its
   transmission block was bid for and is awarded out. So it is neither a row
   of value-stack.js INCENTIVE_BOOK (one-time money) nor a rate to add to
   every site. This file is the ONE record of the programme and the ONE judge
   of whether a given battery is in it. Site Finder's price (api/price-site),
   the feasibility studies, the deck, the three gates and the VPP simulator
   (vpp-sim.js PROGRAMS) all read it; none carries a second copy of a figure.

   The honesty rule. An amount is COUNTED only where every eligibility fact
   is on file: the battery's side of the meter, the host's peak and the
   utility. One missing, and the amount is said with what would settle it and
   added to nothing. A bill that has not passed is named and never priced.

   Every figure below was read in the document named beside it on READ. The
   incentive scout (.claude/agents/incentive-scout.md) keeps the dates true.
   ════════════════════════════════════════════════════════════════════════ */
'use strict';

var VERSION = 'state-storage-v2';
var READ = '2027-01-01', READ_WORDS = 'January 1, 2027';

/* ── NEW JERSEY ──────────────────────────────────────────────────────── */
var ORDER = {
  url: 'https://www.nj.gov/bpu/pdf/boardorders/2026/20261112/8A%20ORDER%20PowerUp%20NJ%20Program.pdf',
  ref: 'New Jersey Board of Public Utilities, PowerUp NJ order of November 12, 2026 (agenda item 8A, dockets QO26100658, QO26030099 and QO26040116), read ' + READ_WORDS + '.'
};
/* Phase 2, Block 1: the distributed block */
var BLOCK1 = {
  id: 'nj.gsesp.block1', name: 'Garden State Energy Storage Program, Block 1',
  usdPerKwYear: 200, existingUsdPerKwYear: 100, years: 10,
  /* the longest event the order allows, and the most in a year; the payment is on the LOWEST hour of each event */
  eventHours: 3, eventsPerYear: 35,
  /* who can take Basic Generation Service at the residential and small commercial price: a peak load share under this */
  hostPeakKw: 500,
  newMw: 150, existingMw: 100,
  utilities: [
    { key: 'pseg', name: 'PSE&G', re: /pse\s*&?\s*g\b|public service (electric|elec)/i, newMw: 73 },
    { key: 'jcpl', name: 'JCP&L', re: /jcp\s*&?\s*l\b|jersey central/i, newMw: 52 },
    { key: 'ace', name: 'Atlantic City Electric', re: /atlantic city elec|^ace$/i, newMw: 21 },
    { key: 'reco', name: 'Rockland Electric', re: /rockland elec|^reco$/i, newMw: 4 }],
  filingsDue: '2027-02-12', opensWithinDays: 60,
  ref: ORDER.ref, url: ORDER.url,
  peakRef: 'The 500 kW line is the supply auction\'s: customers under it take the BGS-RSCP price (Board notice, docket ER26040105, September 3, 2026).',
  peakUrl: 'https://www.nj.gov/bpu/pdf/publicnotice/ER26040105%20PSEG%20BGS%20Public%20Hearing%20Notice%209.3.26.pdf'
};
/* The same order's other programme, for a whole site's drop in load rather than for a battery. It is the one a customer over the 500 kW line
   may be able to join: the order keeps larger businesses out of Block 1 and answers that they "may participate under the technology-neutral
   eligibility rules" here. No utility's rate or eligible classes are filed yet, so it is never counted for a site. */
var INTERIM = {
  id: 'nj.powerup.vpp', name: 'PowerUp NJ virtual power plant program', from: 'October 1, 2027', to: 'September 30, 2029', loUsdPerKw: 100, hiUsdPerKw: 200,
  ref: ORDER.ref, url: ORDER.url
};
/* Phase 1: the transmission block, bid for and awarded */
var PHASE1 = {
  id: 'nj.gsesp.phase1', name: 'Garden State Energy Storage Program, Phase 1 (transmission scale)', minMw: 5, awardedMw: 1165, targetMw: 1000,
  ref: 'P.L.2025, c.136 (5 MW or more on PJM\'s transmission system); Board of Public Utilities award order of December 16, 2026 (agenda item 8E), read ' + READ_WORDS + '.',
  url: 'https://www.nj.gov/bpu/pdf/boardorders/2026/20261216/8E%20ORDER%20Program%20Phase%201%20Tranche%202%20Award.pdf'
};
var BILL = {
  id: 'nj.a1072', name: 'Assembly bill A1072, a wider storage program',
  ref: 'New Jersey Legislature, A1072 (2026 session) history and the Assembly Appropriations Committee statement of June 23, 2026, read ' + READ_WORDS + '.',
  url: 'https://www.njleg.state.nj.us/bill-search/2026/A1072'
};
var CPACE = {
  id: 'nj.cpace', name: 'Garden State C-PACE financing',
  ref: 'New Jersey Economic Development Authority, C-PACE Program Guidelines of December 2025, sections 2.03D and 3.01, read ' + READ_WORDS + '.',
  url: 'https://www.njeda.gov/wp-content/uploads/2026/01/C-PACE-Program-Guidelines-Dec-2025-FINAL-1-2.pdf'
};
var PROPERTY_TAX = {
  id: 'nj.propertytax', name: 'Property tax exemption for renewable energy systems',
  ref: 'N.J.S.A. 54:4-3.113a and 3.113b (P.L.2008, c.90), read ' + READ_WORDS + '.',
  url: 'https://pub.njleg.gov/bills/2008/PL08/90_.PDF'
};
var CSI = {
  id: 'nj.csi', name: 'Competitive Solar Incentive, storage paired with solar',
  ref: 'Board of Public Utilities, fourth solicitation award order of June 30, 2026 (agenda item 8M), read ' + READ_WORDS + '.',
  url: 'https://www.nj.gov/bpu/pdf/boardorders/2026/20260630/8M%20ORDER%20CSI%20Fourth%20Solicitation%20Awards.pdf'
};

var USABLE = 0.9;        /* of nameplate kWh: the depth of discharge vpp-sim.js dispatches on */
var PERFORMANCE = 0.9;   /* the planning performance vpp-sim.js simulates at */

function num(v) { if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null; var n = Number(v); return isFinite(n) ? n : null; }
function n0(v) { return Math.round(v).toLocaleString('en-US'); }
function usd(v) { return '$' + n0(v); }
/* A figure a person reads: to the nearest hundred dollars. */
function usdAbout(v) { return '$' + n0(Math.round(v / 100) * 100); }

/* ── WHICH SIDE OF THE METER, AND HOW BIG THE HOST IS ─────────────────────
   A person's answer on the site. Nothing in the public record says either. */
function sideOf(v) { var s = String(v == null ? '' : v).trim().toUpperCase(); return s === 'BTM' ? 'BTM' : s === 'FTM' || s === 'FOM' ? 'FTM' : ''; }

/* What the battery scores when an event runs the full three hours: an event is
   paid on its lowest hour, so a battery with fewer hours holds a lower kW. A
   shorter event scores it higher; the full three are assumed, never fewer. */
function share(kw, kwh) {
  kw = num(kw); kwh = num(kwh);
  if (!(kw > 0) || !(kwh > 0)) return null;
  return Math.min(1, kwh * USABLE / (BLOCK1.eventHours * kw));
}
function block1Usd(kw, kwh) {
  var s = share(kw, kwh);
  if (s == null) return null;
  return { share: s, maxUsd: kw * BLOCK1.usdPerKwYear * s, usd: kw * BLOCK1.usdPerKwYear * s * PERFORMANCE };
}
function utilityOf(name, key) {
  var k = String(key == null ? '' : key).trim().toLowerCase(), n = String(name == null ? '' : name).trim(), i;
  for (i = 0; i < BLOCK1.utilities.length; i++) if (k && BLOCK1.utilities[i].key === k) return BLOCK1.utilities[i];
  for (i = 0; i < BLOCK1.utilities.length; i++) if (n && BLOCK1.utilities[i].re.test(n)) return BLOCK1.utilities[i];
  return null;
}

/* ── judge ────────────────────────────────────────────────────────────────
   inp: { state, utility (a name), utilityKey, meter ('BTM' | 'FTM' | ''), hostPeakKw, kw, kwh, now }
   → null where the state has no record here, else
     { v, state, title, read, verdict: 'eligible' | 'not-eligible' | 'depends' | 'ask',
       headline, brief (the published rate, no figure for the site), line (the same in one sentence, for a list of what is not counted),
       amount: { usd, maxUsd, years, share } | null  (the amount Block 1 would pay THIS battery),
       counted (true only where every fact is on file and it qualifies),
       needs[], conditions[], next[], overLine (a host too big for Block 1), ownBill (what it has instead, in one sentence), programs[] } */
function judge(inp) {
  inp = inp || {};
  if (String(inp.state == null ? '' : inp.state).trim().toUpperCase() !== 'NJ') return null;
  var side = sideOf(inp.meter), peak = num(inp.hostPeakKw), kw = num(inp.kw), kwh = num(inp.kwh);
  if (peak != null && peak <= 0) peak = null;
  var named = String(inp.utility == null ? '' : inp.utility).trim().slice(0, 80), u = utilityOf(named, inp.utilityKey);
  /* A battery bigger than its host's load sends the rest to the grid, which needs the utility's permission. Until that is on file the
     payment is worked out on the host's own peak: an event is scored on what the battery discharged, and without export it cannot be more. */
  var over = kw > 0 && peak != null && kw > peak, paidKw = over ? peak : kw;
  var amt = block1Usd(paidKw, kwh), B = BLOCK1, needs = [], verdict, head, big = false;
  var size = paidKw > 0 ? n0(paidKw) + ' kW' + (over ? ' (the host\'s own peak)' : '') : '', rate = usd(B.usdPerKwYear) + ' per kW a year for ' + B.years + ' years';
  var pays = amt ? 'about ' + usdAbout(amt.usd) + ' a year for ' + B.years + ' years' : 'up to ' + rate;

  if (side === 'FTM') {
    verdict = 'not-eligible';
    head = 'No New Jersey payment is open to a front-of-the-meter battery today. Block 1 is for batteries behind a customer\'s meter.';
  } else if (named && !u) {
    verdict = 'not-eligible';
    head = 'Block 1 is run by PSE&G, JCP&L, Atlantic City Electric and Rockland Electric. ' + named + ' is not one of them, so its customers cannot enroll.';
  } else if (peak != null && peak >= B.hostPeakKw) {   /* on either side of the meter: in front of it no battery is in the block */
    verdict = 'not-eligible';
    big = side !== 'FTM';
    head = 'The host\'s peak of ' + n0(peak) + ' kW is over the line for Block 1, New Jersey\'s storage payment, which takes customers whose peak load share is under ' + B.hostPeakKw + ' kW. The Board left larger ones out because most can already save by running a battery at the peak hours on their own bill.';
  } else {
    if (!side) needs.push('which side of the meter the battery connects on');
    if (peak == null) needs.push('the host\'s peak load share, from its supply bill');
    if (!u) needs.push('the serving utility');
    if (!amt) needs.push('the battery\'s size in kW and kWh');
    if (needs.length) {
      verdict = 'depends';
      head = (amt ? 'Could pay this battery ' + pays : 'Pays ' + pays) + ', if it sits behind the meter of a customer under ' + B.hostPeakKw + ' kW of peak load. Still needed: ' + needs.join('; ') + '.';
    } else {
      verdict = 'eligible';
      head = 'This battery fits Block 1: ' + pays + '. Enrollment is not open yet.' + (over ? ' That counts ' + n0(peak) + ' of its ' + n0(kw) + ' kW: the rest is more than the host uses and would need permission to export.' : '');
    }
  }
  var fits = verdict === 'eligible', off = verdict === 'not-eligible';
  /* the same answer with the published rate and no figure for this site: what a document that states no revenue says */
  var brief = off ? head : 'New Jersey\'s storage payment (Block 1: up to ' + rate + ') ' + (fits ? 'fits this battery. Enrollment is not open yet.' : 'is for a battery behind the meter of a customer under ' + B.hostPeakKw + ' kW of peak load. Still needed: ' + needs.join('; ') + '.');

  var conditions = [
    'Paid on performance: each event is scored on its lowest hour, up to ' + B.eventHours + ' hours an event and ' + B.eventsPerYear + ' events a year. ' + (amt && amt.share < 1 ? 'This battery holds ' + Math.round(amt.share * 100) + '% of its kW for three hours, which is what it scores when an event runs that long.' : 'A battery of about 3.4 hours or more can score 100%.'),
    'A battery enrolled in Block 1 cannot also be paid by PJM or a demand response program for the same service, so PJM capacity is not added to it.',
    'The payment goes to the company that enrolls the battery. The host\'s share is set in their agreement.',
    'A battery with a data center or other new large load contracted for the same capacity cannot enroll.',
    'Discharge beyond what the host is using is export and needs the utility\'s permission, so a battery bigger than the host\'s peak is counted on the peak. Exported energy earns nothing else unless the battery is paired with solar.'];
  /* what a host over the line has instead: its own bill, then the order's other programme */
  var ownBill = big ? 'A host this size saves on its own bill: a battery that runs at the peak hours can lower its capacity, transmission and demand charges. Its bills and interval data say by how much.' : '';
  var next = big ? [
    'Get twelve months of delivery and supply bills and the interval data for every meter. They show what a battery saves, and whether any meter on its own is under ' + B.hostPeakKw + ' kW.',
    'Watch ' + (u ? u.name + '\'s' : 'the utility\'s') + ' filing, due February 12, 2027: it proposes the rate and the customers for the virtual power plant program.'] : off ? [] : [
    'Ask the host for a supply bill: the peak load share on it must be under ' + B.hostPeakKw + ' kW.',
    'Watch the utility\'s filing, due ' + 'February 12, 2027. Enrollment opens within ' + B.opensWithinDays + ' days of the Board approving it, first come, first served' + (u ? '; ' + u.name + ' has ' + u.newMw + ' MW for new batteries' : '') + '.',
    'Line up a DER provider, the company that enrolls and dispatches the battery, to apply. The battery is expected in service within about 12 months of its reservation.'];

  var programs = [
    { id: B.id, name: B.name, status: 'Approved, not open yet', fits: fits ? 'yes' : off ? 'no' : 'depends', pays: rate.charAt(0).toUpperCase() + rate.slice(1) + ' for a new battery, at full performance',
      words: head, ref: B.ref, url: B.url },
    { id: INTERIM.id, name: INTERIM.name, status: 'Approved, not open yet', fits: side === 'FTM' || (named && !u) ? 'no' : 'depends',
      pays: 'The Board asked for pay in line with the storage payment, ' + usd(INTERIM.loUsdPerKw) + ' to ' + usd(INTERIM.hiUsdPerKw) + ' per kW. Each utility proposes its own rate',
      words: 'Pays a whole site for the load it drops when the utility calls, ' + INTERIM.from + ' to ' + INTERIM.to + '. Larger businesses may take part, under the rules each utility files by February 12, 2027. A battery joins only as part of a site that a site aggregator enrolls, and not while it is in Block 1.', ref: INTERIM.ref, url: INTERIM.url },
    { id: PHASE1.id, name: PHASE1.name, status: 'Awarded out', fits: 'no', pays: 'Fixed yearly payments for 15 years, by bid',
      words: 'For ' + PHASE1.minMw + ' MW or more connected to PJM\'s transmission system. ' + n0(PHASE1.awardedMw) + ' MW is awarded against a ' + n0(PHASE1.targetMw) + ' MW target, so nothing is open to bid on.', ref: PHASE1.ref, url: PHASE1.url },
    { id: BILL.id, name: BILL.name, status: 'Not law', fits: 'depends', pays: 'Nothing today',
      words: 'It would pay both customer batteries and front-of-the-meter ones on the distribution system. The Assembly passed it on June 30, 2026; it has been in the Senate Budget and Appropriations Committee since September 28, 2026.', ref: BILL.ref, url: BILL.url },
    { id: CPACE.id, name: CPACE.name, status: 'Open, a loan', fits: 'depends', pays: 'Long-term financing repaid through a property assessment, not a payment',
      words: 'Covers battery storage on commercial property in a municipality that has opted in. The battery must store energy from a renewable system or EV chargers, unless the Authority finds a critical resilience need, so a battery charged only from the grid does not fit by itself.', ref: CPACE.ref, url: CPACE.url },
    { id: PROPERTY_TAX.id, name: PROPERTY_TAX.name, status: 'In law, ask the assessor', fits: 'depends', pays: 'The added assessed value is exempt',
      words: 'The law covers equipment that produces renewable energy on site for the building. A battery on its own does not produce energy, so the exemption is not assumed. Ask the municipal assessor, above all where it is paired with solar.', ref: PROPERTY_TAX.ref, url: PROPERTY_TAX.url },
    { id: CSI.id, name: CSI.name, status: 'By solicitation', fits: 'no', pays: 'A bid price added to a large solar award',
      words: 'Only for storage built with a grid-supply solar farm. No storage bid was made in the fourth solicitation. A battery on its own cannot apply.', ref: CSI.ref, url: CSI.url }];

  return { v: VERSION, state: 'NJ', title: 'New Jersey storage incentives', read: READ, readWords: READ_WORDS, verdict: verdict, headline: head, brief: brief,
    line: 'Garden State Energy Storage Program — ' + head, counted: fits,
    amount: amt && !off ? { usd: Math.round(amt.usd), maxUsd: Math.round(amt.maxUsd), years: B.years, share: Math.round(amt.share * 1000) / 1000 } : null,
    meter: side, hostPeakKw: peak, overHost: over, utility: u ? u.name : named, size: size, needs: needs, conditions: off ? [] : conditions, next: next, overLine: big, ownBill: ownBill, programs: programs };
}

/* The counted amount as one stream of value-stack.js, or null. */
function stream(j) {
  if (!j || !j.counted || !j.amount) return null;
  return { id: BLOCK1.id, name: 'Garden State storage payment (Block 1)', usd: j.amount.usd, tier: 'planning', years: j.amount.years,
    how: j.size + ' at ' + usd(BLOCK1.usdPerKwYear) + ' / kW-year × ' + Math.round(j.amount.share * 100) + '% held for three hours × ' + Math.round(PERFORMANCE * 100) + '% planning performance, for ' + BLOCK1.years + ' years. Enrollment is not open yet.',
    ref: BLOCK1.ref, url: BLOCK1.url };
}

module.exports = { VERSION: VERSION, READ: READ, BLOCK1: BLOCK1, INTERIM: INTERIM, PHASE1: PHASE1, USABLE: USABLE, PERFORMANCE: PERFORMANCE, judge: judge, stream: stream, share: share, sideOf: sideOf, utilityOf: utilityOf };
