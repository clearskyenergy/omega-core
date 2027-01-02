/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   bess-qualification.js — A BATTERY SITE'S THREE GATES, JUDGED FROM WHAT WAS READ
   (2026-12-27, Tommy, of a developer's lead-qualification template: "I need the
   battery feasibility 0 study to do this. I need it to be able to go through all
   this qualifications … it needs to use all the APIs and data we have from grid
   atlas and from site finder and the parcel information … so that we can get
   through these gates"; and of the board the sites are tracked on: "if we approve
   a site send it to Monday and track it and it would input all this data").

   The workflow is three gates. Gate 1, lead and site qualification, is fifteen
   checks; Gate 2, the analyst's site design and the zoning, permitting and design
   (ZPD) review, is two; the Final Gate, after the lease is signed, is five. This
   file answers each from the readings the Feasibility 0 study already holds (the
   utility's published capacity, the parcel, the lot's clear ground, flood) and
   the ones api/_lib/site-vicinity.js adds (the jurisdiction, hydrants and roads,
   corridors on the lot, the neighbours, wetlands, soils, terrain, EPA's
   register), and writes the row the tracking board takes.

   PURE. judge() computes; nothing here reads a network or a database.

   THE HONESTY RULE is the platform's own, check by check:
     pass         only on a reading that can answer the check's own question,
                  and it still says who confirms it;
     conditional  read, and something a person has to clear;
     risk         a figure that was READ fails the check (no room for one
                  enclosure on a lot that was read whole, a moratorium reported
                  in force in the lot's own jurisdiction);
     open         a document or a decision only a person produces (a survey, a
                  title commitment, the host's terms): the public record says
                  what it can meanwhile and never stands in for it;
     unknown      the service did not answer. Never a pass, never a zero.
   The gate's verdict is never a plain "Go": the furthest a first screen reaches
   is "Conditional Go". "No-Go" and "On Hold" are given only on a `risk`.

   HOSTING CAPACITY IS NEVER A NO-GO ON ITS OWN (2026-12-29, Tommy, of 480-484 W
   16th St in Chicago Heights, where the study read 0 kW and ComEd's own map
   published 790 kW of net load capacity: "the tool must never auto-declare a
   site No-Go from hosting capacity alone. Hosting capacity is verified
   manually first"). A utility's published map is an estimate. A capacity
   figure that was read and is under the floor is `conditional`, with the
   utility's own map and a pre-application report as what clears it, and the
   verdict is "Active / Screening" (key `verify`): the site waits for a person,
   it is not ruled out. The figure is the side the study judges a battery on
   (feasibility.powerOf: the load side where the Site Finder sizes it there),
   and both sides are said. A generation side with nothing left is a condition
   on a battery that would export, never the stop.

   WHAT IS NOT IN THIS FILE: a developer's commercial terms. The rent it offers,
   its lease options, the programme's prices and its per-site maximum are the
   contract's and the workspace's own, and no column that carries one is written
   from here (the board's columns for them are left for a person).

   THE FIGURES A CHECK IS JUDGED AGAINST are public codes and statutes, in ONE
   table below (CODE, REFERENCE), each with its source, REPORTED as read on the
   date in READ. They are the model code and the statute as published: the code a
   jurisdiction adopted, and its amendments, are the authority's own answer. */
'use strict';

var subName = require('../../omega-prime-project.js').subName;  /* a federal record with a number for a name, in words */
var ST = require('./state-storage');                     /* what a state pays a battery (New Jersey), the ONE record */
var SF = require('./site-fit');                          /* the ONE rectangle packer */
var ZW = require('../../omega-zoning-watch.js');         /* the zoning and legislation tracker's own match and standing */

/* 2: a capacity figure READ under the floor is no longer a No-Go (2026-12-29, the owner's rule: hosting capacity is
   verified manually first, and the tool never rules a site out on a published figure alone). It is a condition, the
   site stays in screening, and the capacity check says what to verify and with whom. A No-Go is the lot's alone. */
var VERSION = 2;
var READ = '2026-12-26';

var CODE = {
  hydrantFt: 400,                                                           /* model IFC 507.5.1 */
  laneFt: 20, laneHydrantFt: 26, laneReachFt: 150, laneClearFtIn: '13 ft 6 in', laneLb: 75000, deadEndFt: 150,   /* model IFC 503 and Appendix D */
  clearFt: 10, barrierFt: 3, remoteFt: 100,                                 /* IFC 1207.8, on NFPA 855 (2023) */
  containerLb: [94800, 102000]                                              /* a 20 ft battery container, as shipped */
};
/* A state's own siting statute for storage on land a county zones. One entry today. */
var STATUTES = {
  IL: { cite: '55 ILCS 5/5-12024', act: 'Public Act 104-0458', effective: '2026-06-01', overKw: 1000, homeFt: 150, lineFt: 50, hearingDays: 60, decisionDays: 30, permitDays: 60,
    label: 'Unincorporated County (5-12024)' }
};
/* A STATE'S OWN RULES A SITE MEETS, beyond a county siting statute (2027-01-01, New Jersey: its studies read Illinois's
   noise limit, Illinois's one-call clock and Illinois's engineer's stamp). Each is the published rule, reported as read
   on `read`; a state with no entry says it is the authority's answer, never another state's figure. `municipal`: every
   acre is in a municipality that zones it, townships included, and a county zones nothing. */
var STATE_RULES = {
  NJ: { read: '2027-01-01', municipal: true, label: 'Suburban Municipality',
    zoned: 'In New Jersey a township is a municipality and zones its own land (Municipal Land Use Law, N.J.S.A. 40:55D). The county reviews a site plan only for its own roads and drainage.',
    use: { acres: 10, cite: 'N.J.S.A. 40:55D-66.11 and 66.16, as amended by P.L.2026, c.84 (effective September 9, 2026)',
      words: 'State law makes battery storage a permitted use in every industrial or commercial district on 10 or more contiguous acres under one owner, and in every municipality on a rooftop, landfill, brownfield, contaminated site, mining site or closed resource extraction site',
      rest: 'Anywhere else the municipality\'s ordinance decides, and where it does not permit storage the project needs a use variance. The law settles the use, not the site plan: counsel confirms how it reads on this lot.' },
    clock: { months: 6, words: 'A use variance with its site plan is decided within 120 days of a complete application, and final site plan within 45 days more: about 6 months at the statute\'s outside dates (N.J.S.A. 40:55D-76 and 50). Where the use is permitted, preliminary approval is 45 days at 10 acres or less and 95 above (40:55D-46). Applicants often agree to more time, and the construction permit follows.' },
    oneCall: 'New Jersey One Call (811)', oneCallWords: ' (3 to 10 business days before any digging, N.J.S.A. 48:2-82; ask whether it takes a design request)',
    owner: 'New Jersey\'s public parcel layer withholds the owner\'s name: the municipal tax assessor, or the deed on record with the county clerk or register, names the owner.',
    environmental: 'New Jersey: wetlands carry a transition area of up to 150 ft, and NJDEP\'s letter of interpretation is what settles them; the state\'s flood hazard area can reach past FEMA\'s. Stormwater rules apply from 1 acre disturbed or a quarter acre of new impervious surface, and a soil erosion plan above 5,000 sq ft disturbed. ',
    utility: 'New Jersey\'s rules (N.J.A.C. 14:8-5) set the steps: a pre-application (PAVE) report for a system over 500 kW, $300, within 15 business days and not binding. Level 2 is up to 2 MW of export on certified equipment, up to $50 plus $1 per kW. Level 3 is the rest, up to $100 plus $10 per kW with a $10,000 cap and the studies at cost: completeness in 15 business days, an impact study in 30, a facilities study in 45. ',
    zpd: ['Site plan: preliminary and final approval by the planning board, or by the board of adjustment with a use variance; the county planning board where the lot is on a county road or drains to one.',
      'Construction and fire codes: New Jersey\'s own editions (Uniform Construction Code and Uniform Fire Code), which the municipality\'s construction and fire officials apply.',
      'Stormwater and soil: N.J.A.C. 7:8 from 1 acre disturbed or a quarter acre of new impervious surface; a soil conservation district\'s certified plan above 5,000 sq ft disturbed.',
      'Noise: at a residential lot line, 65 dBA by day and 50 dBA from 10 pm to 7 am, and 45 dB at night in the 1,000 Hz band (N.J.A.C. 7:29-1.2), measured or modelled for the inverters and the cooling.'] }
};
function rulesOf(st) { return STATE_RULES[st] || null; }
/* Illinois counties whose stormwater rule has a published threshold a battery pad can cross. */
var STORMWATER = {
  '17031': 'Cook County (MWRD): runoff and volume control at 0.50 acre or more of non-residential development, detention at 3.0 acres or more.',
  '17097': 'Lake County: a permit above 1 acre of new impervious area.',
  '17043': 'DuPage County: detention at an impervious increase of 25,000 sq ft.'
};
var REFERENCE = [
  { topic: 'Fire hydrants', figure: 'On-site hydrants may be required where any part of the facility is more than 400 ft from a hydrant, measured along the fire apparatus route.', source: 'Model International Fire Code 507.5.1' },
  { topic: 'Fire apparatus access', figure: 'A road 20 ft wide and unobstructed (26 ft where a hydrant is on it), 13 ft 6 in of vertical clearance, within 150 ft of the equipment, a surface that carries a 75,000 lb apparatus, and a turnaround on a dead end over 150 ft.', source: 'Model International Fire Code 503 and Appendix D' },
  { topic: 'Outdoor battery clearances', figure: 'At least 10 ft from lot lines, public ways, buildings, stored combustibles and hazardous materials; 3 ft with a 1-hour fire barrier; more than 100 ft from every exposure is a remote installation.', source: 'International Fire Code 1207.8, on NFPA 855 (2023)' },
  { state: 'IL', topic: 'Illinois, land a county zones: standalone storage over 1,000 kW', figure: '150 ft from occupied community buildings and nonparticipating residences; 50 ft from nonparticipating property lines and public road rights-of-way. A hearing within 60 days of filing, a decision within 30 days after it, a building permit within 60 days. A county may not be stricter than the statute, and may not ban storage in agricultural or industrial districts. UL 1973 and UL 9540 listing is required.', source: '55 ILCS 5/5-12024 (Public Act 104-0458, effective June 1, 2026)' },
  { state: 'IL', topic: 'Illinois municipalities', figure: 'Not covered by 5-12024. The city\'s or village\'s own zoning controls, and it may adopt a moratorium.', source: '55 ILCS 5/5-12024 reaches counties only' },
  { topic: 'Listing and fire testing', figure: 'UL 1973 and UL 9540 listing; NFPA 855 (2026) asks for UL 9540A and witnessed large-scale fire testing.', source: 'NFPA 855' },
  { state: 'NJ', topic: 'New Jersey, where battery storage is a permitted use', figure: 'In every industrial or commercial district on 10 or more contiguous acres under one owner; in every municipality on a rooftop, landfill, brownfield, contaminated site, mining site or closed resource extraction site. Elsewhere the municipality\'s own ordinance decides.', source: 'N.J.S.A. 40:55D-66.11 and 66.16, as amended by P.L.2026, c.84 (effective September 9, 2026)' },
  { state: 'NJ', topic: 'New Jersey, land use decisions', figure: 'From a complete application: preliminary site plan 45 days at 10 acres or less and 95 above, final 45, a use variance with its site plan 120. Silence past the date is approval.', source: 'N.J.S.A. 40:55D-46, 50 and 76' },
  { state: 'NJ', topic: 'New Jersey interconnection', figure: 'Pre-application (PAVE) report for a system over 500 kW: $300, 15 business days, not binding. Level 1: 50 kW or less with 25 kW or less of export. Level 2: up to 2 MW of export on certified equipment, up to $50 plus $1 per kW. Level 3: the rest, up to $100 plus $10 per kW, capped at $10,000, plus study costs; impact study 30 business days, facilities study 45.', source: 'N.J.A.C. 14:8-5, as amended July 7, 2025 and January 5, 2026' },
  { state: 'NJ', topic: 'Underground facilities, New Jersey', figure: 'New Jersey One Call (811) is notified 3 to 10 business days before any digging. A title or ALTA survey and a private locate clear easements and private lines.', source: 'N.J.S.A. 48:2-82' },
  { state: 'NJ', topic: 'Noise, New Jersey', figure: 'At a residential property line: 65 dBA from 7 am to 10 pm, 50 dBA from 10 pm to 7 am; in the 1,000 Hz octave band 60 dB by day and 45 dB at night.', source: 'N.J.A.C. 7:29-1.2' },
  { state: 'NJ', topic: 'Stormwater and soil, New Jersey', figure: 'Stormwater rules from 1 acre disturbed or a quarter acre of new regulated impervious surface. A certified soil erosion and sediment control plan above 5,000 sq ft disturbed.', source: 'N.J.A.C. 7:8-1.2, as reported; N.J.S.A. 4:24-41' },
  { state: 'NJ', topic: 'Wetlands and flood, New Jersey', figure: 'A transition area of 150 ft around exceptional wetlands and 50 ft around intermediate ones; NJDEP\'s letter of interpretation is the official determination. The state\'s flood hazard area can be larger than FEMA\'s.', source: 'N.J.A.C. 7:7A and 7:13, as reported' },
  { state: 'IL', topic: 'Underground facilities, Illinois', figure: 'A planning or design request to the one-call system is answered by the facility owners within 10 days. A title or ALTA survey and a private locate clear easements and private lines.', source: '220 ILCS 50/5.2' },
  { state: 'IL', topic: 'ComEd interconnection', figure: 'Pre-application report $300. Level 2 application $100 plus $1 per kVA, reviewed in 60 business days. Level 4 review 205 business days.', source: 'ComEd\'s published interconnection fees, as reported' },
  { state: 'IL', topic: 'ComEd, behind the meter on 12 kV', figure: 'A system of 1 MW or more needs a ground-fault protection scheme, about $190,000 in ComEd\'s cost guide.', source: 'ComEd\'s cost guide, as reported' },
  { state: 'IL', topic: 'Noise, Illinois', figure: 'At night, from Class C land to Class A (residential) land: 41 dB in the 1,000 Hz octave band. Chicago adds 55 dB(A) at 100 ft from 8 pm to 8 am for stationary mechanical sources.', source: '35 Ill. Adm. Code 901; Chicago Municipal Code' },
  { topic: 'Delivery', figure: 'A 20 ft battery container weighs about 94,800 to 102,000 lb, above the 75,000 lb a fire lane is built for: the delivery route and the crane\'s set-up are checked on their own.', source: 'Makers\' shipping weights, as reported' }
];
/* The planning layout the space check draws. A stated assumption, not a product and not a code determination. */
var FRONT_FT = 75;   /* a road's mapped centreline this near the lot line is the lot's own frontage (half a wide right-of-way) */
var PLAN = { unit: { widthFt: 20, depthFt: 8 }, label: '20 × 8 ft enclosure', kwhPerUnit: 5000, betweenFt: 10, aisleFt: 20, rowsPerBlock: 2,
  /* at or under this a maker may deliver outdoor cabinets on a smaller pad: an enclosure that does not fit is then no finding against the lot */
  cabinetKwh: 1000 };
/* Who zones land outside an incorporated place: the county, except where every acre is in a township or town. */
var TOWNSHIP = { PA: 1, NJ: 1, MI: 1, OH: 1, NY: 1, CT: 1, MA: 1, RI: 1, NH: 1, VT: 1, ME: 1, WI: 1, MN: 1 };

/* ── THE BOARD: one item a site, these columns, in this order ───────────────
   The titles, types and labels are the tracking board's own (the three-gate
   site pipeline); the Monday door matches them to the live board by title. A
   column whose labels carry a contract's price lists only its neutral labels
   here, so nothing from this file can write a price. `skip` columns are a
   person's (the board's people pickers). */
var ST_G1 = ['Not started', 'Pass', 'Fail', 'Conditional', 'N/A'], ST_DOC = ['Yes', 'No', 'Requested', 'N/A'];
var BOARD = {
  groups: { intake: 'Intake & ClearSky Screen', g1: 'Gate 1: Lead & Site Qualification', g2: 'Gate 2: Analyst Site Design & ZPD Review', lease: 'Site Host Agreement / Lease Negotiation',
    fg: 'Final Gate: Post-Lease Diligence & Utility Application', epc: 'EPC Handoff (10%-90% Engineering)', build: 'Construction & Energization', hold: 'Disqualified / On Hold' },
  columns: [
    { title: 'Site ID', type: 'name' },
    { title: 'Address', type: 'location' }, { title: 'City', type: 'text' }, { title: 'State', type: 'dropdown', labels: ['IL', 'OH', 'IN', 'MI', 'NJ', 'PA', 'Other'] }, { title: 'ZIP', type: 'text' },
    { title: 'Owner/entity', type: 'text' }, { title: 'Contact', type: 'text' }, { title: 'Phone', type: 'text' }, { title: 'Email', type: 'text' },
    { title: 'Go/No-Go status', type: 'status', labels: ['Active / Screening', 'Go', 'Conditional Go', 'No-Go', 'On Hold'] },
    { title: 'Available hosting capacity (MW)', type: 'numbers' }, { title: 'Substation', type: 'text' }, { title: 'BTM/FTM', type: 'dropdown', labels: ['FTM', 'BTM'] },
    { title: 'Planned battery MW', type: 'numbers' }, { title: 'Duration hrs', type: 'numbers' }, { title: 'MWh', type: 'numbers' },
    { title: 'In PJM', type: 'status', labels: ['Yes', 'No', 'TBD'] }, { title: 'PJM zone', type: 'dropdown', labels: ['ComEd', 'AEP', 'PSEG', 'PECO', 'Other', 'N/A'] },
    { title: 'ComEd rebate eligible', type: 'status', labels: ['Yes', 'No', 'TBD', 'N/A'] },
    { title: 'Voltus BYOC deal', type: 'status', labels: ['Evaluating', 'No'] }, { title: 'VPP', type: 'status', labels: ['Evaluating', 'No', 'N/A'] },
    { title: 'Next step', type: 'long_text' }, { title: 'Owner (person)', type: 'people', skip: true }, { title: 'Site Folder / ClearSky Link', type: 'link' },
    { title: 'G1: Utility capacity map', type: 'status', labels: ST_G1 }, { title: 'G1: Space & setbacks fit', type: 'status', labels: ST_G1 },
    { title: 'G1: Underground / Google Earth', type: 'status', labels: ST_G1 }, { title: 'G1: Fire hydrant (<=400 ft)', type: 'status', labels: ST_G1 },
    { title: 'G1: Fire truck access', type: 'status', labels: ST_G1 }, { title: 'G1: Permitting & moratoria', type: 'status', labels: ST_G1 },
    { title: 'G1: Est. permit timeline (mos)', type: 'numbers' },
    { title: 'G1: Jurisdiction type', type: 'dropdown', labels: ['Unincorporated County (5-12024)', 'Suburban Municipality', 'Chicago', 'Other'] },
    { title: 'G1: Zoning status', type: 'status', labels: ['Not started', 'By-Right', 'Special Use', 'Blocker / Moratorium', 'TBD'] },
    { title: 'G1: Site host plat', type: 'status', labels: ST_DOC }, { title: 'G1: Title survey', type: 'status', labels: ST_DOC },
    { title: 'G1: Full topo survey', type: 'status', labels: ST_DOC }, { title: 'G1: Geotech study', type: 'status', labels: ST_DOC },
    { title: 'G1: Environmental study needed', type: 'status', labels: ['Yes', 'No', 'TBD'] }, { title: 'G1: Grounding study needed', type: 'status', labels: ['Yes', 'No', 'TBD'] },
    { title: 'G1: Ownership confirmed', type: 'status', labels: ['Not started', 'Confirmed', 'Issue / Pending'] },
    { title: 'G1: Rent / host terms status', type: 'status', labels: ['Not started', 'In negotiation', 'Agreed / LOI', 'Signed', 'Dead'] },
    { title: 'G1: Lease term option', type: 'dropdown', skip: true }, { title: 'G1: Annual rent ($/sq ft)', type: 'numbers', skip: true },
    { title: 'G1: Notes / BTM load & FSL', type: 'long_text' },
    { title: 'G2: Analyst', type: 'people', skip: true }, { title: 'G2: Design review date', type: 'date', skip: true },
    { title: 'G2: Site design fit', type: 'status', labels: ['Not started', 'Pass', 'Fail', 'Conditional'] }, { title: 'G2: ZPD AHJ check', type: 'status', labels: ['Not started', 'Pass', 'Fail', 'Conditional'] },
    { title: 'G2: ZPD open issues', type: 'long_text' },
    { title: 'FG: Nearmap review', type: 'status', labels: ['Not started', 'Done', 'Issues found'] }, { title: 'FG: Paid ZPD report', type: 'status', labels: ['Not started', 'Ordered', 'Received', 'Issues found'] },
    { title: 'FG: Construction estimate ($)', type: 'numbers', skip: true }, { title: 'FG: Pro forma status', type: 'status', labels: ['Not started', 'In progress', 'Approved', 'Failed hurdle'] },
    { title: 'FG: Utility app date', type: 'date', skip: true }, { title: 'FG: Utility first fee ($)', type: 'numbers', skip: true },
    { title: 'FG: Utility app status', type: 'status', labels: ['Not started', 'Pre-app submitted', 'App submitted', 'Fee paid', 'In study', 'Approved'] },
    { title: 'EPC / development partner', type: 'dropdown', labels: ['TBD'] },
    { title: 'EPC / Partner handoff status', type: 'status', labels: ['Not started'] }
  ]
};
var G1_LABEL = { pass: 'Pass', conditional: 'Conditional', risk: 'Fail', open: 'Not started', unknown: 'Not started' };

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 300); }
function num(v) { var x = Number(v); return v == null || v === '' || !isFinite(x) ? null : x; }
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
function kw(n) { return fmt(n) + ' kW'; }
function cap(s) { s = str(s, 900); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
function ok(part) { return !!part && (part.status === 'read' || part.status === 'none'); }
function why(part, fallback) { return part && part.note ? str(part.note, 200) : fallback; }

/* ── who zones the lot ────────────────────────────────────────────────────── */
function jurisdictionOf(j, where) {
  where = where || {};
  var st = str(j && j.state || where.state, 2).toUpperCase();
  if (!j || j.status !== 'read') {
    return { read: false, type: 'unknown', state: st, county: str(where.county, 80), countyFips: str(where.countyFips, 5), place: '', ahj: '', label: '', statute: null,
      words: 'Whether the lot is inside a municipality\'s limits was not read' + (j && j.note ? ' (' + str(j.note, 120).replace(/\.$/, '') + ')' : '') + '. Inside the limits the municipality zones it; ' + (rulesOf(st) && rulesOf(st).municipal ? 'a township is a municipality here and zones its own land' : 'outside, ' + (TOWNSHIP[st] ? 'the township or the county does' : 'the county does')) + '. Confirm with a call.' };
  }
  var county = str(j.county && (j.county.full || j.county.name), 80), fips = str(j.county && j.county.fips, 5), pl = j.place, sub = j.subdivision, out;
  if (j.incorporated && pl) {
    var chicago = st === 'IL' && /^chicago$/i.test(pl.name), kind = /^(city|village|town|borough)$/.test(pl.kind) ? pl.kind : '';
    out = { type: chicago ? 'chicago' : 'municipality', place: str(pl.name, 80), ahj: kind ? cap(kind) + ' of ' + str(pl.name, 80) : str(pl.full || pl.name, 100), label: chicago ? 'Chicago' : 'Suburban Municipality', statute: null };
    out.words = 'The lot is inside the ' + out.ahj + ', which zones it and issues its building permits' + (st === 'IL' ? '. Illinois\' county siting statute does not reach a municipality: its own zoning controls, and it may adopt a moratorium' : '') + '.';
  } else if (TOWNSHIP[st] && sub && sub.name) {
    var tk = /^(township|town|borough|city|village)$/.test(sub.kind) ? sub.kind : 'township';
    out = { type: 'township', place: str(sub.name, 80), ahj: str(sub.name, 80) + ' ' + cap(tk), label: 'Other', statute: null };
    if (rulesOf(st) && rulesOf(st).municipal) { out.label = rulesOf(st).label; out.words = 'The lot is in ' + out.ahj + ' (' + county + '). ' + rulesOf(st).zoned; }
    else out.words = 'The lot is outside every incorporated place, in ' + out.ahj + ' (' + county + '). In ' + st + ' a township normally zones its own land; where it does not, the county does.';
  } else {
    var law = STATUTES[st] || null;
    out = { type: 'unincorporated', place: '', ahj: county, label: law ? law.label : 'Other', statute: law };
    out.words = 'The lot is in unincorporated ' + county + ': the county zones it' + (law ? ', inside the limits ' + law.cite + ' sets for standalone storage over ' + fmt(law.overKw) + ' kW' : '') + '.';
  }
  out.read = true; out.state = st; out.county = county; out.countyFips = fips; out.incorporated = j.incorporated === true; out.source = str(j.source, 60);
  return out;
}
/* the setbacks a statute sets for this lot, for the door to measure the clear ground with; null where none is on file */
function statuteSetbacks(jur) { return jur && jur.statute ? { lineFt: jur.statute.lineFt, homeFt: jur.statute.homeFt, cite: jur.statute.cite } : null; }

/* ── the tracker's measures, sorted by whether they are THIS lot's ────────── */
/* A record's jurisdiction, as a name and the kind of government it is. "City of X" and "Village of X" are incorporated
   places; "X Township" is a township, Michigan's "X Charter Township" included (the Census names the same land plain
   "X", so the word must not be part of the name: a charter township's own moratorium once read as a neighbour's).
   A "Town" is a place in Illinois and a township in New York and New England, so it matches either. */
function placeOfMeasure(r) {
  var j = str(r && r.jurisdiction, 120), m = /^(City|Town|Village|Borough) of (.+)$/i.exec(j);
  if (m) return { name: m[2].toLowerCase(), kind: /^town$/i.test(m[1]) ? 'either' : 'place' };
  m = /^(.+?)(?: Charter)? (Township|Borough|City|Village|Town)$/i.exec(j);
  return m ? { name: m[1].toLowerCase(), kind: /^township$/i.test(m[2]) ? 'township' : /^town$/i.test(m[2]) ? 'either' : 'place' } : null;
}
function measuresOf(data, jur, today) {
  var out = { read: false, covered: false, local: false, own: [], elsewhere: [], unsure: [], lapsed: [], moving: [], zoning: [], state: [], asOf: '' };
  if (!data || !jur || !jur.state) return out;
  var m = ZW.match(data, { state: jur.state, county: jur.countyFips, subject: 'bess', today: today });
  out.read = true; out.covered = m.covered; out.local = /^\d{5}$/.test(jur.countyFips || ''); out.asOf = str(data.builtAt, 10); out.state = m.state.slice(0, 6);
  m.local.forEach(function (r) {
    var st = ZW.standing(r, today), restrictive = r.effect === 'restrictive', here = null;
    if (jur.read) {
      /* where no county zones, whether a county's measure reaches the lot is a person's question */
      if (r.level === 'county' && rulesOf(jur.state) && rulesOf(jur.state).municipal) here = null;
      else if (r.level === 'county') here = jur.type === 'unincorporated' || jur.type === 'township';
      else {
        /* the lot's own government, by name AND kind. The same name on another kind of government (a village inside
           the township it is named for) is a question for a person, never a yes or a no; so is a name not understood. */
        var pm = placeOfMeasure(r), kind = jur.type === 'township' ? 'township' : jur.type === 'unincorporated' ? '' : 'place';
        if (!pm) here = null;
        else if (!kind || pm.name !== str(jur.place, 80).toLowerCase()) here = false;
        else here = pm.kind === 'either' || pm.kind === kind ? true : null;
      }
    }
    var rec = { id: str(r.id, 120), jurisdiction: str(r.jurisdiction, 120), level: str(r.level, 20), title: str(r.title, 200), type: str(r.type, 30), expires: str(r.expires, 10), statusDate: str(r.statusDate, 10), standing: st, here: here };
    if (!restrictive) return;
    if (st === 'lapsed?') { if (here !== false) out.lapsed.push(rec); return; }
    if (st === 'proposed' || st === 'pending' || st === 'watch') { if (here !== false) out.moving.push(rec); return; }
    if (st !== 'enacted' && st !== 'active') return;
    if (r.type !== 'moratorium') { if (here !== false) out.zoning.push(rec); return; }
    (here === true ? out.own : here === false ? out.elsewhere : out.unsure).push(rec);
  });
  return out;
}
/* A county's moratorium adopted before the state's siting statute took effect: the statute bars a county from
   banning storage in agricultural and industrial districts, so the record is a question, not a blocker. */
function preempted(rec, jur) { return !!(jur && jur.statute && rec.level === 'county' && (!rec.statusDate || rec.statusDate < jur.statute.effective)); }

function timelineOf(jur, sizeKw) {
  var law = jur && jur.statute;
  if (law) {
    if (sizeKw != null && sizeKw <= law.overKw) return { months: null, words: 'At or under ' + fmt(law.overKw) + ' kW the statute\'s clock does not apply: the county\'s own process, not estimated.' };
    return { months: Math.round((law.hearingDays + law.decisionDays + law.permitDays) / 30), words: 'A hearing within ' + law.hearingDays + ' days of filing, a decision within ' + law.decisionDays + ' days after it and the building permit within ' + law.permitDays + ' days: about ' + Math.round((law.hearingDays + law.decisionDays + law.permitDays) / 30) + ' months at the statute\'s outside dates (' + law.cite + ')' + (sizeKw == null ? ', for a system over ' + fmt(law.overKw) + ' kW' : '') + '.' };
  }
  var own = jur && jur.read ? rulesOf(jur.state) : null;
  if (own && own.clock) return { months: own.clock.months, words: own.clock.words };
  if (jur && jur.type === 'chicago') return { months: 4, words: 'A special use, where the zoning determination asks for one, typically takes 3 to 4 months; plan review varies.' };
  return { months: null, words: jur && jur.read ? 'The permitting time varies by ' + (jur.type === 'unincorporated' ? 'county' : 'municipality') + ' and is not estimated: ask ' + jur.ahj + '.' : 'Not estimated: the jurisdiction was not read.' };
}

/* ── the planning layout: enclosures in the largest clear rectangle ───────── */
function layoutOf(space) {
  if (!space || space.ok !== true || !space.clear || !space.clear.rect) return { n: 0, rect: null };
  var r = space.clear.rect, c = PLAN.betweenFt;
  /* the rectangle is already clear of the lot line and the buildings, so an enclosure may stand at its edge */
  var p = SF.packRect({ x: 0, y: 0, w: r.wFt + 2 * c, h: r.dFt + 2 * c }, PLAN.unit, { clearanceFt: c, aisleFt: PLAN.aisleFt, rowsPerBlock: PLAN.rowsPerBlock });
  return { n: p.count || 0, rect: r };
}
function designOf(c) {
  var a = layoutOf(c.space), s = c.spaceStatute ? layoutOf(c.spaceStatute) : null, need = c.sizeKwh != null ? Math.max(1, Math.ceil(c.sizeKwh / PLAN.kwhPerUnit)) : null;
  return { unit: PLAN.label, kwhPerUnit: PLAN.kwhPerUnit, betweenFt: PLAN.betweenFt, aisleFt: PLAN.aisleFt, need: need, fit: c.space && c.space.ok ? a.n : null, rect: a.rect,
    clearSqFt: c.space && c.space.ok && c.space.clear ? c.space.clear.sqFt : null, fitStatute: s && c.spaceStatute.ok ? s.n : null, rectStatute: s ? s.rect : null,
    statute: c.jur.statute ? { lineFt: c.jur.statute.lineFt, homeFt: c.jur.statute.homeFt, cite: c.jur.statute.cite } : null,
    words: 'A planning layout, not a design: ' + PLAN.label + 's about ' + fmt(PLAN.kwhPerUnit / 1000) + ' MWh each, ' + PLAN.betweenFt + ' ft apart, two rows to a block and a ' + PLAN.aisleFt + ' ft lane between blocks, in the largest clear rectangle. Inverters, transformers and switchgear are not laid out: the analyst\'s design does that.' };
}

/* ── the checks ───────────────────────────────────────────────────────────── */
/* A note is cut at the end of a sentence, never through a word: half a caveat reads as a whole one. */
var NOTE_CAP = 1200;
function clip(v, n) {
  var s = str(v, 4000); if (s.length <= n) return s;
  var cut = s.slice(0, n), at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(': '));
  return at > n * 0.5 ? cut.slice(0, at + 1) : cut.replace(/\s+\S*$/, '') + '\u2026';
}
function check(n, key, label, record, status, value, note, who, crm) {
  return { n: n, key: key, label: label, record: record, status: status, value: str(value, 240), note: clip(note, NOTE_CAP), who: str(who, 120), crm: crm || [] };
}
function col(title, value) { return { column: title, value: value }; }

/* THE QUEUE BESIDE THE FIGURE (2026-12-29). The study asks the door about a LOAD, so the answer's own `queuedKw` is a
   queue of load, which most utilities do not publish; the DER queue a utility prints on its map (ComEd: Feeder DER in
   Queue) rides on the door's word for a battery at that circuit (hosting.battery). Read from the first alone, ComEd's
   F573 said "queue not published" with 11,610 kW in ComEd's queue. A queue the question did not read is said as not
   read, never as not published. An answer with no such word reads as it always did. */
function queueWords(h) {
  var b = h.battery && typeof h.battery === 'object' && h.battery.sizedOn === 'load' ? h.battery : null, g = h.generation;
  /* the generation side read at a place of its own (grid-screen.js generationOf): its queue is the one to say */
  if (g && num(g.kw) != null && (!b || num(b.genKw) == null)) return num(g.queuedKw) != null ? 'DER queue ' + kw(g.queuedKw) + (g.queue === 'netted' ? ' (already netted)' : g.queue === 'context' ? ' (the feeder\'s, beside this figure)' : '') : 'DER queue not published';
  if (!b) return num(h.queuedKw) != null ? 'queue ' + kw(h.queuedKw) + (h.queueNetted ? ' (already netted)' : '') : 'queue not published';
  var out = [];
  if (num(b.genQueuedKw) != null) out.push('DER queue ' + kw(b.genQueuedKw) + (b.genQueue === 'netted' ? ' (already netted)' : b.genQueue === 'context' ? ' (the feeder\'s, beside this figure)' : ''));
  else out.push(b.genNotAsked === true || b.genUnanswered === true ? 'DER queue not read' : 'DER queue not published');
  if (num(b.queuedKw) != null) out.push('load queue ' + kw(b.queuedKw) + (b.queue === 'netted' ? ' (already netted)' : b.queue === 'context' ? ' (the feeder\'s, beside this figure)' : ''));
  return out.join(' \u00b7 ');
}
function ckCapacity(c) {
  var p = c.power || {}, h = c.hosting, onLoad = p.sizedOn === 'load', crm = [], bits = [], st, note, short = false, util = c.utility || 'the serving utility';
  /* the side the battery is judged on is the study's (feasibility.powerOf); a caller without that word is read as it always was */
  var free = p.batteryKw !== undefined ? p.batteryKw : p.storageKw != null ? p.storageKw : p.loadKw;
  var side = onLoad ? 'of load capacity' : p.storageKw != null ? 'free for storage' : 'free for new load';
  var sub = str(p.substation, 120) || (c.station && c.station.substation ? str(subName(c.station.substation), 100) + ' (nearest transmission substation)' : '');
  if (sub) crm.push(col('Substation', sub));
  /* what clears a capacity question: the utility's own map at the address, then its pre-application report */
  var ask = 'Verify it with ' + util + ': its own hosting-capacity map at the address, then a pre-application report' + (p.circuit ? ' on circuit ' + p.circuit : '') + '.';
  if (free == null) {
    st = 'unknown';
    if (p.genKw != null) { bits.push('load figure not published'); bits.push(kw(p.genKw) + ' of generation capacity'); if (h && h.coverage === 'read') bits.push(queueWords(h)); }
    note = (p.note ? str(p.note, 300) + ' ' : h && h.verify ? str(h.verify, 300) + ' ' : 'No capacity figure was read from the utility\'s published map at this point. ') + 'A pre-application report from ' + util + ' answers it.';
  } else {
    bits.push(kw(free) + ' ' + side);
    /* judged on the load side: the generation side is said beside it, read or not */
    if (onLoad) bits.push(p.genKw != null ? kw(p.genKw) + ' of generation capacity' + (p.genAt ? ' at another point' : '') : 'generation side not read');
    if (p.circuit) bits.push('circuit ' + p.circuit);
    if (p.substation) bits.push(p.substation);
    if (h && h.coverage === 'read') bits.push(queueWords(h));
    crm.push(col('Available hosting capacity (MW)', Math.round(free) / 1000));
    var of = onLoad ? ' of load capacity' : ' free';
    /* what the generation side means for a battery judged on the load side */
    var exp = !onLoad ? '' : p.genFreeKw == null ? ' The generation side was not read: what the battery may discharge to the grid is ' + util + '\'s answer.'
      : p.genFreeKw <= 0 ? ' No generation capacity is free on the circuit' + (p.genKw > 0 ? ' (the queue takes what is published)' : '') + (p.lotOut ? ' where the battery is judged' : '') + ', so this reads as a battery that does not export, or limits its export, up to the load capacity: export needs ' + util + '\'s study.'
      : p.genFreeKw < free ? ' The generation side has ' + kw(p.genFreeKw) + ' free: a battery that exports is held to that, one that does not to the load capacity.'
      : ' The generation side has ' + kw(p.genFreeKw) + ' free, so a battery that exports fits as well.';
    if (free < c.floorKw) {
      /* READ and under the floor: a person verifies it. Never a no-go from a published map alone. */
      st = 'conditional'; short = true;
      note = 'The utility\'s published map shows ' + kw(free) + of + ', under the ' + kw(c.floorKw) + ' floor for a commercial battery (' + p.from + '). A published map is an estimate and does not rule a site out on its own. ' + ask;
    }
    else if (c.sizeKw != null && c.sizeKw > free) { st = 'conditional'; note = 'The planned battery (' + kw(c.sizeKw) + ') is more than the ' + kw(free) + of + ' the circuit shows: size it to the circuit, or ask the utility what an upgrade costs. Published, not a commitment.' + exp; }
    else if (onLoad && (p.genFreeKw == null || p.genFreeKw <= 0)) { st = 'conditional'; note = 'Judged on the load side, what a battery can charge at: ' + kw(free) + ' (' + p.from + ').' + exp + ' Published, not a commitment: the pre-application report confirms the figure, the queue ahead and the upgrade, if any.'; }
    /* the lot under the address is not settled, and it shows less than the point judged on (feasibility.js onLot) */
    else if (p.lotUnsure != null) { st = 'conditional'; note = 'From ' + p.from + '. ' + (p.lotAsk ? str(p.lotAsk, 400) : 'The nearest lot shows ' + kw(p.lotUnsure) + '.') + ' Published, not a commitment.'; }
    else { st = 'pass'; note = 'From ' + p.from + '.' + (onLoad ? ' Judged on the load side, what a battery can charge at.' + exp : '') + ' Published, not a commitment: the utility\'s pre-application report confirms the figure, the queue ahead and the upgrade, if any.'; }
    if (p.lotWords) note += ' ' + str(p.lotWords, 700);
    if (h && h.verify) note += ' ' + str(h.verify, 240);
    if (h && h.coverage === 'read' && h.addressResolved === false) note += ' The circuit was read for the block, not resolved at the address.';
  }
  crm.unshift(col('G1: Utility capacity map', G1_LABEL[st]));
  var out = check(1, 'capacity', 'Utility capacity maps check', 'Substation and feeder, available hosting capacity, feeder and substation queue', st, bits.join(' \u00b7 '), note, c.utility || 'The serving utility', crm);
  /* read, and under the floor: the verdict waits on the utility (verdictOf), it does not rule the site out */
  out.short = short; out.ask = ask;
  return out;
}

function ckSpace(c) {
  var sp = c.space, d = c.design, law = c.jur.statute, st, value = '', note, lotLoose = !!(c.parcel && (c.parcel.partial || c.parcel.nearest));
  if (!sp || sp.ok !== true) {
    st = 'unknown'; note = 'The lot was not measured' + (sp && sp.reason ? ': ' + str(sp.reason, 160) : c.parcel && c.parcel.reason ? ': ' + str(c.parcel.reason, 200) : ': the parcel under the point was not read') + '. Without the lot\'s outline nothing can be laid out.';
  } else {
    var b = sp.buildings || {}, rect = d.rect, applies = !!law && (c.sizeKw == null || c.sizeKw > law.overKw);
    value = fmt(d.clearSqFt || 0) + ' sq ft clear' + (rect ? ', largest rectangle ' + rect.wFt + ' × ' + rect.dFt + ' ft' : '') + ' · room for ' + plural(d.fit, 'enclosure') + (d.need != null ? ' (the planned battery needs about ' + d.need + ')' : '');
    var base = 'Clear of the lot line by ' + sp.setbackFt + ' ft' + (b.read && b.count ? ' and of the ' + plural(b.count, 'building') + ' on the lot by ' + sp.buildingClearFt + ' ft' : '') + ', the fire code\'s clearances' + (b.read && !b.count ? '; no building is on the lot in the building record' : '') + '. ';
    if (!b.read) base += 'The buildings on the lot were not read, so the clear ground is the lot line\'s alone. ';
    if (lotLoose) base += (c.parcel.nearest ? 'The lot is the nearest one to the point, not the one under it' : 'The lot\'s outline is cut by the map tile') + ': confirm the lot first. ';
    if (d.fit === 0) {
      var cabinet = c.sizeKwh != null && c.sizeKwh <= PLAN.cabinetKwh;
      st = b.read && !lotLoose && !cabinet ? 'risk' : 'conditional';
      note = base + 'No ' + PLAN.label + ' fits that clear ground.' + (cabinet ? ' The planned battery is ' + fmt(c.sizeKwh) + ' kWh, which a maker may deliver as outdoor cabinets on a smaller pad: the maker\'s footprint decides, and it is not judged here.' : '');
    }
    else if (d.need != null && d.fit < d.need) { st = 'conditional'; note = base + 'The planned battery needs about ' + plural(d.need, 'enclosure') + ' and the clear ground carries ' + d.fit + ': a smaller system, a denser product, or another lot.'; }
    else if (applies) {
      var cite = law.cite + ' (' + law.lineFt + ' ft from the lot lines and road rights-of-way, ' + law.homeFt + ' ft from a neighbour\'s house or an occupied community building)';
      if (d.fitStatute == null) { st = 'conditional'; note = base + 'The statute\'s setbacks, ' + cite + ', could not be measured: ' + why(c.vic && c.vic.neighbours, 'The buildings around the lot were not read.'); }
      else if (d.fitStatute === 0) { st = 'conditional'; note = base + 'At the statute\'s setbacks, ' + cite + ', no enclosure fits. They are measured from NONPARTICIPATING neighbours: a waiver from each, or a system at or under ' + fmt(law.overKw) + ' kW, is the way through.'; }
      else if (d.need != null && d.fitStatute < d.need) { st = 'conditional'; note = base + 'At the statute\'s setbacks, ' + cite + ', the ground carries ' + plural(d.fitStatute, 'enclosure') + ' and the planned battery needs about ' + d.need + '.'; }
      else { st = 'pass'; note = base + 'It also fits at the statute\'s setbacks, ' + cite + ': room for ' + plural(d.fitStatute, 'enclosure') + (d.rectStatute ? ' in a ' + d.rectStatute.wFt + ' × ' + d.rectStatute.dFt + ' ft rectangle' : '') + ', counting every neighbour as nonparticipating.'; }
    } else {
      st = 'conditional';
      note = base + (law ? 'At or under ' + fmt(law.overKw) + ' kW the statute\'s setbacks do not apply; the county\'s own do, and they are not read.' : 'The zoning district\'s own setbacks are ' + (c.jur.read ? c.jur.ahj + '\'s' : 'the authority\'s') + ' and are not read: the ZPD review in Gate 2 checks them.');
    }
    var nb = c.vic && c.vic.neighbours;
    if (nb && nb.status === 'read') {
      var h = nb.residences, cm = nb.community;
      note += ' Around the lot: ' + (h.count ? plural(h.count, 'residence') + ' within ' + nb.withinFt + ' ft, the nearest ' + h.nearest.ft + ' ft from the lot line to the ' + h.nearest.side : 'no residence within ' + nb.withinFt + ' ft') +
        (cm.count ? '; ' + plural(cm.count, 'school, assembly or government building') + ', the nearest ' + cm.nearest.ft + ' ft' : '') +
        (nb.unrecorded && nb.unrecorded.within150 ? '; ' + plural(nb.unrecorded.within150, 'building') + ' within 150 ft whose use the record does not give (check that none is a home)' : '') +
        (nb.partial ? ' (the building record was cut short: more may stand there)' : '') + ' (FEMA\'s building record).';
    }
    /* THE MAP'S OWN WORD ON COMMUNITY BUILDINGS (2026-12-27): a school, a place of worship, a day care, a library or a
       community centre that OpenStreetMap maps off the lot and inside the setback. The building record classes a
       building by its parcel's land use and misses some of these; where it counted NOTHING within the distance, the
       statute's fit was measured without this one, and a pass on it would be a pass on half the record. */
    var cp = c.vic && c.vic.around && c.vic.around.status === 'read' && c.vic.around.community || null;
    if (cp && cp.list && cp.list.length) {
      var reach = law ? law.homeFt : 150, close = cp.list.filter(function (x) { return !x.on && x.ft < reach; }), first = close[0] || cp.list[0];
      note += ' OpenStreetMap maps ' + (cp.count === 1 ? 'a ' + first.word : plural(cp.count, 'community place')) + ' within ' + fmt(cp.withinFt) + ' ft: ' +
        (first.name ? first.name + ', ' : '') + (cp.count === 1 ? '' : 'a ' + first.word + ', ') + (first.on ? 'on the lot itself' : fmt(first.ft) + ' ft from the lot line to the ' + first.side) + '.';
      var counted = nb && nb.status === 'read' ? (nb.residences.within150 || 0) + (nb.community.within150 || 0) : null;
      if (close.length && st === 'pass' && applies && counted === 0) {
        st = 'conditional';
        note += ' The building record counts no home or community building within ' + reach + ' ft, so the fit above was measured without it: lay the battery out ' + reach + ' ft clear of that building before this is called a fit.';
      }
    }
    note += ' Parking, paving, easements and landscaping are not read: clear ground is the public record\'s.';
  }
  return check(2, 'space', 'Space: a battery within the setbacks', 'Usable area, setback distances', st, value, note, 'The analyst\'s site design (Gate 2)', [col('G1: Space & setbacks fit', G1_LABEL[st])]);
}

function oneCall(c) { return c.jur.type === 'chicago' ? '811 Chicago' : c.jur.state === 'IL' ? 'JULIE' : rulesOf(c.jur.state) ? rulesOf(c.jur.state).oneCall : 'the state\'s 811 one-call centre'; }
function ckUnderground(c) {
  var a = c.vic && c.vic.around, st, value = '', note, follow = ' A planning or design request to ' + oneCall(c) + (c.jur.state === 'IL' ? ' (answered within 10 days)' : rulesOf(c.jur.state) ? rulesOf(c.jur.state).oneCallWords : '') + ', the title or ALTA survey and a private locate clear the ground: none of the three is replaced by a map.';
  if (!a || a.status !== 'read') { st = 'unknown'; note = why(a, 'What is mapped on and beside the lot was not read.') + follow; }
  else {
    var u = a.utilities || [], on = u.filter(function (x) { return x.crosses; }), near = u.filter(function (x) { return !x.crosses; });
    function name(x) { return (x.what ? x.what + ' ' : '') + x.kind + (x.operator ? ' (' + x.operator + ')' : '') + (x.underground ? ', underground' : ''); }
    st = 'conditional';
    if (!u.length) { value = 'Nothing mapped on or within ' + a.nearFt + ' ft of the ' + a.basis; note = 'No pipeline, power line, cable or railway is mapped there. OpenStreetMap maps transmission-scale corridors, never service laterals, distribution mains, drain tile or private lines, so this is not a finding that the ground is clear.'; }
    else {
      value = (on.length ? plural(on.length, 'corridor') + ' mapped across the ' + a.basis : 'None across the ' + a.basis) + (near.length ? ', ' + near.length + ' within ' + a.nearFt + ' ft' : '');
      note = (on.length ? 'Across the ' + a.basis + ': ' + on.slice(0, 3).map(name).join('; ') + '. Each carries an easement the layout has to keep off. ' : '') + (near.length ? 'Beside it: ' + near.slice(0, 3).map(function (x) { return name(x) + ', ' + x.ft + ' ft'; }).join('; ') + '. ' : '') + 'Mapped by OpenStreetMap contributors, not an operator\'s record.';
    }
    if (c.gas && c.gas.mi != null && c.gas.mi <= 0.25) note += ' The nearest mapped gas pipeline is ' + c.gas.mi + ' mi away' + (c.gas.operator ? ' (' + c.gas.operator + ')' : '') + '.';
    note += follow;
  }
  return check(3, 'underground', 'Underground facilities: the desktop review', 'Visible easements, pipelines, utility corridors', st, value, note, 'The one-call system, the surveyor and a private locator', [col('G1: Underground / Google Earth', G1_LABEL[st])]);
}

/* the lot's surroundings for ONE part of them: the map, else the public record read in its place (osm-backup.js) when that holds the part */
function aroundFor(c, key) {
  var a = c.vic && c.vic.around, b = c.vic && c.vic.aroundBackup;
  return a && a.status === 'read' ? a : b && b.status === 'read' && b[key] ? b : a;
}
function ckHydrant(c) {
  var a = aroundFor(c, 'hydrants'), bk = c.vic && c.vic.aroundBackup, by = a && a.hydrantsBy ? 'Published by ' + a.hydrantsBy + ', which confirms it.' : 'Mapped by OpenStreetMap contributors.', st, value = '', note, tail = ' The rule is measured along the fire apparatus route to every part of the facility, and the adopted code is the fire marshal\'s: this is a straight line to the ' + (a && a.basis === 'lot' ? 'lot line' : 'point') + '.';
  if (!a || a.status !== 'read') { st = 'unknown'; note = why(a, 'The hydrants around the lot were not read.') + (bk && bk.hydrantNote ? ' ' + bk.hydrantNote : '') + ' The water utility\'s map, or a look along the street, answers it.'; }
  else {
    var h = a.hydrants;
    if (!h.mapped) { st = 'open'; value = 'None mapped' + (h.searchedFt > 0 ? ' within ' + fmt(h.searchedFt) + ' ft' : ' near the lot'); note = 'No hydrant is mapped near the lot. OpenStreetMap carries a hydrant only where somebody has added it, so this is NOT evidence there is none: check the water utility\'s map or the street, and ask the fire marshal whether an on-site hydrant would be required.'; }
    else if (h.nearestFt <= CODE.hydrantFt) { st = 'pass'; value = 'Nearest mapped hydrant ' + fmt(h.nearestFt) + ' ft · ' + h.within + ' within ' + CODE.hydrantFt + ' ft'; note = 'Inside the model fire code\'s ' + CODE.hydrantFt + ' ft (IFC 507.5.1). ' + by + tail; }
    else { st = 'conditional'; value = 'Nearest mapped hydrant ' + fmt(h.nearestFt) + ' ft'; note = 'Past the model fire code\'s ' + CODE.hydrantFt + ' ft (IFC 507.5.1): an on-site hydrant or a main extension may be asked for. A nearer hydrant may simply not be mapped.' + tail; }
    /* other mapped fire water never passes the check: it is said, so the question to the fire marshal is the right one */
    var fw = (a.fireWater || [])[0];
    if (fw && st !== 'pass') note += ' Also mapped: a ' + fw.word + ' ' + (fw.ft ? fmt(fw.ft) + ' ft from the ' + (a.basis === 'lot' ? 'lot line' : 'point') : 'on the lot') + '. Whether a supply other than a hydrant is accepted is the fire marshal\'s answer.';
  }
  return check(4, 'hydrant', 'Proximity to a fire hydrant', 'Distance to the nearest hydrant along the truck route', st, value, note, 'The fire marshal and the water utility', [col('G1: Fire hydrant (<=400 ft)', G1_LABEL[st])]);
}

function ckAccess(c) {
  var a = aroundFor(c, 'roads'), bk = c.vic && c.vic.aroundBackup === a, st, value = '', note;
  var rule = 'The model fire code asks for a road ' + CODE.laneFt + ' ft wide (' + CODE.laneHydrantFt + ' ft where a hydrant is on it), ' + CODE.laneClearFtIn + ' clear overhead, within ' + CODE.laneReachFt + ' ft of the equipment, carrying ' + fmt(CODE.laneLb) + ' lb, with a turnaround on a dead end over ' + CODE.deadEndFt + ' ft (IFC 503, Appendix D).';
  if (!a || a.status !== 'read') { st = 'unknown'; note = why(a, 'The roads at the lot were not read.') + ' ' + rule; }
  else {
    var r = a.roads.publicRoad, reach = a.roads.reachFt, fronts = !!r && r.ft <= FRONT_FT;
    if (!r) { st = 'conditional'; value = 'No public road mapped within 150 ft'; note = 'No public road is mapped at the lot: access is by a private drive or an easement, which the title work has to show. ' + rule; }
    else {
      var wide = r.widthFt != null ? r.widthFt + ' ft wide (mapped)' : r.lanes != null ? plural(r.lanes, 'lane') + ' mapped' : 'width not mapped';
      value = (r.name || 'An unnamed ' + r.word) + ', a ' + r.word + (fronts ? ' at the lot line' : ' ' + fmt(r.ft) + ' ft away') + ' · ' + wide + (reach != null ? ' · farthest corner of the lot ' + fmt(reach) + ' ft from it' : '');
      var narrow = r.widthFt != null && r.widthFt < CODE.laneFt, deep = reach != null && reach > CODE.laneReachFt;
      if (!fronts) { st = 'conditional'; note = 'The nearest public road is ' + fmt(r.ft) + ' ft from the lot: the way in crosses other land, by an easement the title work has to show. '; }
      else if (narrow) { st = 'conditional'; note = 'The road is mapped at ' + r.widthFt + ' ft, under the ' + CODE.laneFt + ' ft the model code asks for. '; }
      else if (deep || reach == null) { st = 'conditional'; note = (reach == null ? 'How deep the lot runs from the road was not measured. ' : 'Parts of the lot are up to ' + fmt(reach) + ' ft from the road. ') + 'A pad more than ' + CODE.laneReachFt + ' ft in needs its own fire lane to the model code, and a turnaround if that lane dead-ends past ' + CODE.deadEndFt + ' ft. '; }
      else { st = 'pass'; note = 'The lot fronts on a public road and every corner of it is within ' + CODE.laneReachFt + ' ft of that road, so the equipment can be reached from the street wherever the pad sits. ' + (r.widthFt == null ? 'The road\'s width is not on the map: measure it on the site walk. ' : ''); }
      note += rule;
      if (r.surface && !/^(asphalt|concrete|paved|paving_stones|concrete:plates|concrete:lanes|sett|chipseal)$/.test(r.surface)) note += ' The road\'s surface is mapped as ' + r.surface + '.';
      var limit = (a.roads.frontage || []).filter(function (x) { return x.maxWeight || x.maxHeight || x.bridge; })[0];
      if (limit) note += ' ' + (limit.name || 'A road at the lot') + ' is mapped with ' + [limit.maxWeight ? 'a weight limit of ' + limit.maxWeight : '', limit.maxHeight ? 'a height limit of ' + limit.maxHeight : '', !limit.maxWeight && !limit.maxHeight ? 'a bridge' : ''].filter(Boolean).join(' and ') + ': check it against the fire engine and the delivery.';
    }
    if (a.fireStation) note += (bk ? ' Nearest fire or ambulance station on record: ' : ' Nearest mapped fire station: ') + (a.fireStation.name || 'unnamed') + ', ' + a.fireStation.mi + ' mi.';
    note += ' A ' + PLAN.label + ' ships at about ' + fmt(CODE.containerLb[0]) + ' to ' + fmt(CODE.containerLb[1]) + ' lb, above a fire lane\'s ' + fmt(CODE.laneLb) + ' lb: the delivery route and the crane are checked on their own. ' + (bk ? 'Read from ' + a.sources.filter(function (x) { return !/^hydrants/.test(x); }).join(' and ') + ': OpenStreetMap did not answer, and this record has no road widths or posted limits.' : 'Mapped by OpenStreetMap contributors.');
  }
  return check(5, 'access', 'Fire truck access', 'Access road width, reach, turnaround', st, value, note, 'The fire marshal, on the site plan', [col('G1: Fire truck access', G1_LABEL[st])]);
}

function ckPermitting(c) {
  var m = c.measures, t = c.timeline, st, value, note, crm = [];
  function nm(r) { return r.jurisdiction + ': ' + r.title + (r.expires ? ' (reported to run to ' + r.expires + ')' : ''); }
  var ask = ' Ask ' + (c.jur.read ? c.jur.ahj : 'the planning department') + ' whether a moratorium or a pause on battery storage is in force.';
  if (!m.read) { st = 'unknown'; value = ''; note = 'The zoning and legislation tracker was not read.' + ask; }
  else if (!m.covered) { st = 'unknown'; value = ''; note = 'The zoning and legislation tracker does not cover ' + c.jur.state + ' yet, which is not a finding that nothing is in force.' + ask; }
  else if (!m.local) { st = 'unknown'; value = ''; note = 'The county the lot is in was not resolved, so the tracker\'s local measures could not be matched to it.' + ask; }
  else {
    var hard = m.own.filter(function (r) { return !preempted(r, c.jur); }), soft = m.own.filter(function (r) { return preempted(r, c.jur); });
    if (hard.length) { st = 'risk'; value = 'Moratorium reported in force in ' + c.jur.ahj; note = nm(hard[0]) + '. Reported, not verified: confirm with the ' + (c.jur.type === 'unincorporated' ? 'county' : 'municipality') + ' that it still stands, and when it ends, before any outreach.'; }
    else if (soft.length) { st = 'conditional'; value = 'A county moratorium on file, older than the state statute'; note = nm(soft[0]) + '. Since ' + c.jur.statute.effective + ' ' + c.jur.statute.cite + ' bars a county from banning storage in agricultural and industrial districts, even for a time, so it may no longer be enforceable there: confirm with the county.'; }
    else if (m.unsure.length) { st = 'conditional'; value = plural(m.unsure.length, 'moratorium', 'moratoria') + ' reported in this county'; note = nm(m.unsure[0]) + (c.jur.read ? '. The lot is in ' + c.jur.ahj + ': whether that measure reaches it is not settled by the names alone, so confirm it before outreach.' : '. Whether the lot is inside that jurisdiction was not read: confirm it before outreach.'); }
    else if (m.lapsed.length) { st = 'conditional'; value = 'A measure on file, its expiry date passed'; note = nm(m.lapsed[0]) + '. It may have lapsed or been extended: confirm with the jurisdiction.'; }
    else if (m.moving.length) { st = 'conditional'; value = plural(m.moving.length, 'measure') + ' proposed or pending'; note = nm(m.moving[0]) + '. Not in force as reported: watch the docket before committing.'; }
    else { st = 'conditional'; value = 'None on file for ' + (c.jur.read ? c.jur.ahj : 'this county'); note = 'The tracker holds no moratorium on battery storage that reaches this lot. Coverage is incomplete: that is not a finding that none exists.'; }
    if (m.elsewhere.length && st !== 'risk') note += ' In force nearby, in a jurisdiction the lot is NOT inside: ' + m.elsewhere.slice(0, 3).map(function (r) { return r.jurisdiction; }).join(', ') + '.';
    if (m.zoning.length) note += ' A restrictive zoning measure is also on file: ' + nm(m.zoning[0]) + '.';
    note += ' Tracker as of ' + (m.asOf || 'its last build') + '; reported, not a legal status.';
  }
  note += ' Timeline: ' + t.words;
  crm.push(col('G1: Permitting & moratoria', G1_LABEL[st]));
  if (t.months != null) crm.push(col('G1: Est. permit timeline (mos)', t.months));
  return check(6, 'permitting', 'Permitting blockers and estimated timeline', 'Blockers, moratoria, estimated months', st, value + (t.months != null ? (value ? ' · ' : '') + 'about ' + t.months + ' months' : ''), note, c.jur.read ? c.jur.ahj : 'The planning department', crm);
}

function ckZoning(c, permitting) {
  var j = c.jur, law = j.statute, zone = str(c.parcel && c.parcel.ok && c.parcel.zoning || '', 60), st, value, note, label, crm = [];
  var blocked = permitting.status === 'risk';
  if (blocked) { st = 'risk'; label = 'Blocker / Moratorium'; note = 'A moratorium is reported in force here (check 6): nothing is filed until it lifts or is confirmed gone.'; }
  else if (law && (c.sizeKw == null || c.sizeKw > law.overKw)) { st = 'conditional'; label = 'Special Use'; note = 'On land the county zones, a standalone system over ' + fmt(law.overKw) + ' kW is sited under ' + law.cite + ': the county may hold a hearing and attach the statute\'s standards, and may not be stricter than the statute or ban the use in agricultural and industrial districts. Which district this lot is in, and the county\'s conforming ordinance, are its planning department\'s answer.'; }
  else if (j.type === 'chicago') { st = 'open'; label = 'TBD'; note = 'Chicago\'s zoning ordinance has no battery-storage use of its own. Treated as a major utility it is a special use in the B, C and M districts; as a minor one, permitted by right. Get the zoning determination in writing before committing. Chicago also asks for a hazardous-materials use licence for stationary storage.'; }
  else if (j.read && rulesOf(j.state) && rulesOf(j.state).use) {
    var U = rulesOf(j.state).use, ac = c.parcel && c.parcel.ok ? num(c.parcel.acres) : null;
    st = 'open'; label = 'TBD';
    note = U.words + ' (' + U.cite + '). ' + (ac == null ? '' : ac >= U.acres ? 'The parcel record gives this lot ' + ac + ' acres: in an industrial or commercial district it meets that size, and the district is ' + j.ahj + '\'s to confirm in writing. ' : 'The parcel record gives this lot ' + ac + ' acres, under the ' + U.acres + ' that rule needs on its own. ') + U.rest;
  }
  else { st = 'open'; label = j.read ? 'TBD' : ''; note = (j.read ? 'Whether a battery is permitted by right or by special use in this district is ' + j.ahj + '\'s answer, in writing.' : 'The jurisdiction was not read, so nobody is named to ask yet.') + (law ? ' At or under ' + fmt(law.overKw) + ' kW the statute does not apply.' : ''); }
  value = (j.read ? j.ahj : 'Jurisdiction not read') + (zone ? ' · parcel record zoning ' + zone : ' · no zoning on the parcel record');
  note = j.words + ' ' + note + (zone ? ' The district code is the parcel record\'s, not the zoning map\'s.' : '');
  if (j.label) crm.push(col('G1: Jurisdiction type', j.label));
  if (label) crm.push(col('G1: Zoning status', label));
  return check(7, 'zoning', 'Zoning requirements', 'Jurisdiction type, use status (by right or special use)', st, value, note, j.read ? j.ahj + '\'s planning department' : 'The planning department', crm);
}

function ckDocs(c) {
  var p = c.parcel && c.parcel.ok ? c.parcel : null, t = c.vic && c.vic.terrain, s = c.vic && c.vic.soils, out = [];
  out.push(check(8, 'plat', 'Site host plat available', 'Yes, no or requested', 'open',
    p ? 'Parcel ' + (p.apn || 'number not on the record') + (p.acres != null ? ' · ' + p.acres + ' acres' : '') : '', 'Ask the host for the recorded plat. ' + (p ? 'Meanwhile the lot is the ' + (p.source === 'regrid' || p.source === 'regrid-tiles' ? 'licensed parcel source\'s' : p.source === 'nj' ? 'state parcel layer\'s' : 'county parcel layer\'s') + ' outline, which is a tax map and not a plat.' : 'The parcel record was not read.'), 'The site host', []));
  out.push(check(9, 'title', 'Title survey available', 'Yes, no or requested', 'open', '', 'Ask the host for an ALTA/NSPS survey and the title commitment: easements and encumbrances are on neither the parcel record nor any map read here.', 'The site host; surveyor and title company', []));
  var tv = '', tn = 'Ask the host for a boundary and topographic survey. ';
  if (t && t.status === 'read') { tv = t.reliefFt + ' ft of relief across the lot' + (t.gradePct != null ? ', about ' + t.gradePct + '%' : '') + (t.falls ? ', falling to the ' + t.falls : ''); tn += 'Meanwhile: ' + tv + ', at about ' + fmt(t.elevationFt) + ' ft (USGS, ' + t.points + ' points). ' + str(t.note, 200); }
  else tn += why(t, 'The ground\'s elevation was not read.');
  out.push(check(10, 'topo', 'Full survey with topography available', 'Yes, no or requested', 'open', tv, tn, 'The site host; a surveyor', []));
  var sv = '', sn = 'Ask the host for any geotechnical report; a pad design needs borings on the pad. ';
  if (s && s.status === 'read') {
    sv = s.unit + (s.drainage ? ' · ' + s.drainage.toLowerCase() : '');
    sn += 'Meanwhile the soil survey maps ' + s.unit + (s.drainage ? ', ' + s.drainage.toLowerCase() : '') + (s.waterTableIn != null ? ', the water table as shallow as ' + s.waterTableIn + ' in' : '') + (s.bedrockIn != null ? ', bedrock at about ' + s.bedrockIn + ' in' : '') + (s.hydricPct != null && s.hydricPct >= 33 ? ', ' + s.hydricPct + '% hydric' : '') + (s.flooding && !/^none$/i.test(s.flooding) ? ', flooding ' + s.flooding.toLowerCase() : '') + ' (USDA NRCS). ' + str(s.note, 200);
  } else sn += why(s, 'The soil survey was not read.');
  out.push(check(11, 'geotech', 'Geotechnical study available', 'Yes, no or requested', 'open', sv, sn, 'The site host; a geotechnical engineer', []));
  return out;
}

function ckEnvironmental(c) {
  var v = c.vic || {}, w = v.wetlands, r = v.records, s = v.soils, f = c.flood || {}, hits = [], clear = [], gaps = [], st, label;
  if (ok(w)) { if (w.status === 'read' && w.on && w.on.length) hits.push(plural(w.on.length, 'mapped wetland') + ' on the lot' + (w.cover && w.cover.words ? ', ' + w.cover.words : '') + ' (' + w.on.slice(0, 2).map(function (x) { return x.type + (x.acres != null ? ', ' + x.acres + ' ac' + (w.cover && w.cover.words ? ' in all' : '') : ''); }).join('; ') + ')'); else if (w.status === 'read' && w.near && w.near.length) hits.push('a mapped wetland ' + w.near[0].ft + ' ft from the lot (' + w.near[0].type + ')'); else clear.push('no wetland mapped on or within ' + w.withinFt + ' ft'); } else gaps.push('wetlands');
  if (f.read) { if (f.hazard) hits.push('FEMA flood zone ' + f.zone + ', a special flood hazard area'); else clear.push('outside FEMA\'s special flood hazard area (zone ' + f.zone + ')'); } else gaps.push('the flood zone');
  /* a mapped river, stream or canal on or beside the lot is a trigger of its own (a water the Army Corps and the state
     may regulate, and a buffer the layout keeps off); a drain or a ditch is said and never called one. No map, no word. */
  var ar = v.around && v.around.status === 'read' ? v.around : null, ww = ar && ar.water || [], ditch = '';
  if (ar) {
    var open = ww.filter(function (x) { return !x.piped && (x.kind === 'river' || x.kind === 'stream' || x.kind === 'canal'); }), minor = ww.filter(function (x) { return open.indexOf(x) < 0; });
    if (open.length) hits.push((open[0].name || 'a mapped ' + open[0].word) + (open[0].name ? ', a mapped ' + open[0].word + ',' : '') + (open[0].crosses ? ' crossing the lot' : ' ' + open[0].ft + ' ft from the lot') + (open[0].seasonal ? ' (seasonal)' : ''));
    if (minor.length) ditch = 'OpenStreetMap also maps a ' + minor[0].word + (minor[0].piped ? ' in a culvert' : '') + (minor[0].crosses ? ' across the lot' : ' ' + minor[0].ft + ' ft from the lot') + ': farm drainage is often regulated, and drain tile is on no map. ';
  }
  if (ok(r)) { var close = r.status === 'read' ? (r.list || []).filter(function (x) { return x.ft != null && x.ft <= 500; }) : []; if (close.length) hits.push(plural(close.length, 'EPA-registered site') + ' within 500 ft (' + close.slice(0, 2).map(function (x) { return (x.name || 'unnamed') + ', ' + x.label + ', ' + x.ft + ' ft'; }).join('; ') + ')'); else clear.push(r.status === 'read' ? plural((r.list || []).length, 'EPA-registered site') + ' within a quarter mile, none within 500 ft' : 'no EPA-registered site within a quarter mile'); } else gaps.push('EPA\'s register');
  var hydric = s && s.status === 'read' && s.hydricPct != null && s.hydricPct >= 50 ? 'The soil map unit is ' + s.hydricPct + '% hydric, one of the three marks of a wetland: drained farm ground often is, and a delineation may still be asked for. ' : '';
  /* never a pass: a desktop screen cannot say no study is needed, only that one is indicated */
  if (hits.length) { st = 'conditional'; label = 'Yes'; }
  else { st = gaps.length >= 3 ? 'unknown' : 'open'; label = 'TBD'; }
  var note = (hits.length ? 'Mapped: ' + hits.join('; ') + '. A wetland delineation or a Phase I environmental site assessment, as the case may be, is the study to order. ' : '') + (clear.length ? cap(clear.join('; ')) + '. ' : '') + (gaps.length ? 'Not read: ' + gaps.join(', ') + '. ' : '') +
    ditch + hydric + (hits.length ? '' : 'Nothing mapped is not a clean site: the inventory is drawn from aerial photographs and a register knows only what was reported. A Phase I is ordinary diligence before a lease is financed; whether one is ordered now is a person\'s call. ') +
    (rulesOf(c.jur.state) ? rulesOf(c.jur.state).environmental : '') + (c.jur.countyFips && STORMWATER[c.jur.countyFips] ? 'Stormwater: ' + STORMWATER[c.jur.countyFips] : '');
  return check(12, 'environmental', 'Environmental study needed', 'Yes, no or to be decided', st, hits.length ? 'Study indicated: ' + hits.length + ' mapped ' + (hits.length === 1 ? 'trigger' : 'triggers') : gaps.length >= 3 ? '' : gaps.length ? 'Nothing mapped in what was read' : 'Nothing mapped by the desktop screen', note, 'An environmental consultant', [col('G1: Environmental study needed', label)]);
}

function ckGrounding(c) {
  var s = c.vic && c.vic.soils, comed = /comed|commonwealth edison/i.test(c.utility || ''), st, label, value, note;
  if (c.sizeKw == null) { st = 'open'; label = 'TBD'; value = 'Battery not sized'; note = 'Size the battery first. A system that interconnects at medium voltage needs a grounding study on measured soil resistivity; a small low-voltage one may not.'; }
  else if (c.sizeKw >= 1000) { st = 'conditional'; label = 'Yes'; value = kw(c.sizeKw) + ': a medium-voltage interconnection'; note = 'At 1 MW and over the system meets the grid through its own transformer and switchgear, and the ground grid is designed from soil resistivity measured on the pad: a study to commission with the geotechnical work.'; }
  else { st = 'open'; label = 'TBD'; value = kw(c.sizeKw); note = 'Under 1 MW the need turns on the service voltage and the utility\'s protection requirements: the interconnection engineer decides.'; }
  if (comed) note += ' ComEd: a behind-the-meter system of 1 MW or more on a 12 kV circuit needs a ground-fault protection scheme, about $190,000 in its cost guide (as reported).';
  if (s && s.status === 'read' && (s.bedrockIn != null || s.drainage)) note += ' The soil survey maps ' + (s.drainage ? s.drainage.toLowerCase() + ' ground' : 'the ground') + (s.bedrockIn != null ? ' with bedrock at about ' + s.bedrockIn + ' in' : '') + ': a guide to what the resistivity test will meet, never its result.';
  return check(13, 'grounding', 'Grounding study needed', 'Yes, no or to be decided', st, value, note, 'The interconnection engineer', [col('G1: Grounding study needed', label)]);
}

function sameOwner(a, b) {
  function key(s) { return str(s, 160).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(llc|inc|corp|co|company|lp|llp|ltd|trust|the|of|and)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  var x = key(a), y = key(b); return !!x && !!y && (x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0);
}
function ckOwner(c) {
  var p = c.parcel && c.parcel.ok ? c.parcel : null, rec = str(p && p.owner, 160), listed = str(c.card && c.card.owner, 160), st, label, value, note, crm = [];
  if (rec) {
    st = 'conditional'; label = 'Issue / Pending'; value = rec + ' (owner of record)';
    note = 'The owner on the ' + (p.source === 'regrid' || p.source === 'regrid-tiles' ? 'licensed parcel record' : 'county\'s parcel record') + (p.nearest ? ', read for the nearest lot to the point' : '') + '. A tax record is not title: the title commitment confirms who can sign a lease, and for whom.';
    if (listed && !sameOwner(rec, listed)) note += ' The site\'s card names ' + listed + ', which is not the same name: find out which is the owner and which the tenant or the broker.';
  } else if (listed) { st = 'open'; label = 'Issue / Pending'; value = listed + ' (from the site\'s card)'; note = 'The parcel record gave no owner; the name is the one on the site\'s card. Confirm it against the deed on record or a title commitment.'; }
  else { st = 'open'; label = 'Not started'; value = ''; note = 'No owner was read: ' + (c.parcel && c.parcel.reason ? str(c.parcel.reason, 200) : 'the parcel record carries none') + '. ' + (rulesOf(c.jur.state) ? rulesOf(c.jur.state).owner : 'The county assessor or recorder names the owner of record.'); }
  crm.push(col('G1: Ownership confirmed', label));
  if (rec || listed) crm.push(col('Owner/entity', rec || listed));
  return check(14, 'ownership', 'Confirm property ownership', 'Owner of record confirmed', st, value, note, 'The title company', crm);
}

function gate1(c) {
  var perm = ckPermitting(c), list = [ckCapacity(c), ckSpace(c), ckUnderground(c), ckHydrant(c), ckAccess(c), perm, ckZoning(c, perm)].concat(ckDocs(c)).concat([ckEnvironmental(c), ckGrounding(c), ckOwner(c),
    check(15, 'host-terms', 'Negotiate rent and site host terms', 'Rent and agreement status, term option, rent', 'open', '', 'The host\'s terms are a person\'s to open and the workspace\'s own to set: nothing is offered or recorded from this study.', 'The developer and the site host', [col('G1: Rent / host terms status', 'Not started')])]);
  return { key: 'g1', title: BOARD.groups.g1, checks: list, tally: tally(list) };
}
function tally(list) { var t = { pass: 0, conditional: 0, risk: 0, open: 0, unknown: 0 }; list.forEach(function (x) { t[x.status] = (t[x.status] || 0) + 1; }); return t; }

/* the zoning, permitting and design items known for THIS jurisdiction: what the Gate 2 review works through */
function zpdOf(c) {
  var j = c.jur, law = j.statute, out = [], zone = str(c.parcel && c.parcel.ok && c.parcel.zoning || '', 60);
  out.push('Zoning: ' + (zone ? 'the parcel record shows ' + zone + '; ' : '') + 'a written determination from ' + (j.read ? j.ahj : 'the authority') + ' that a battery is permitted there, by right or by special use.');
  if (law) out.push(law.cite + ': ' + law.homeFt + ' ft from nonparticipating residences and occupied community buildings, ' + law.lineFt + ' ft from nonparticipating property lines and road rights-of-way, for a standalone system over ' + fmt(law.overKw) + ' kW; UL 1973 and UL 9540 listing; the county\'s conforming ordinance may not be stricter.');
  if (j.type === 'chicago') out.push('Chicago: major or minor utility (a special use in B, C and M districts if major); a hazardous-materials use licence for stationary storage; 55 dB(A) at 100 ft from 8 pm to 8 am.');
  if (j.type === 'municipality' && j.state === 'IL') out.push('A municipality is outside 5-12024: its own setbacks, height, screening and noise rules, and any moratorium, apply.');
  out.push('Fire code: ' + CODE.clearFt + ' ft from lot lines, public ways, buildings and stored combustibles (' + CODE.barrierFt + ' ft with a 1-hour barrier; over ' + CODE.remoteFt + ' ft from every exposure is remote); a hydrant within ' + CODE.hydrantFt + ' ft; a ' + CODE.laneFt + ' ft fire lane within ' + CODE.laneReachFt + ' ft of the equipment; UL 9540A and large-scale fire testing as the adopted NFPA 855 asks.');
  if (j.countyFips && STORMWATER[j.countyFips]) out.push('Stormwater: ' + STORMWATER[j.countyFips]);
  if (j.state === 'IL') out.push('Noise: 41 dB in the 1,000 Hz band at night at a residential lot line (35 Ill. Adm. Code 901), measured or modelled for the inverters and the cooling.');
  if (j.read && rulesOf(j.state)) { out.push('State land use law: ' + rulesOf(j.state).use.words + ' (' + rulesOf(j.state).use.cite + ').'); rulesOf(j.state).zpd.forEach(function (x) { out.push(x); }); }
  if (c.flood && c.flood.read && c.flood.hazard) out.push('Floodplain: the point is in FEMA zone ' + c.flood.zone + '; a floodplain development permit and an elevated pad.');
  var w = c.vic && c.vic.wetlands; if (w && w.status === 'read' && ((w.on && w.on.length) || (w.near && w.near.length))) out.push('Wetlands: mapped on or beside the lot; a delineation, then the Army Corps and the state on what is regulated.');
  out.push('Delivery: enclosures of about ' + fmt(CODE.containerLb[0]) + ' to ' + fmt(CODE.containerLb[1]) + ' lb against a ' + fmt(CODE.laneLb) + ' lb fire lane; the haul route and the crane pad.');
  return out;
}
function gate2(c, zpd) {
  var d = c.design, brief = d.fit == null ? 'The lot was not measured, so there is no clear ground to hand the analyst yet.' : 'For the analyst: ' + fmt(d.clearSqFt || 0) + ' sq ft clear' + (d.rect ? ', the largest rectangle ' + d.rect.wFt + ' × ' + d.rect.dFt + ' ft' : '') + ', room for ' + plural(d.fit, 'enclosure') + (d.fitStatute != null ? ' (' + d.fitStatute + ' at the statute\'s setbacks)' : '') + '. ' + d.words;
  var list = [
    check(1, 'design', 'Site design review by the analyst', 'Analyst, review date, site fit result', 'open', d.fit != null ? 'Room for ' + plural(d.fit, 'enclosure') + (d.need != null ? '; the planned battery needs about ' + d.need : '') : '', brief, 'The analyst', [col('G2: Site design fit', 'Not started')]),
    check(2, 'zpd', 'Site fit parameters and the known ZPD items for this jurisdiction', 'ZPD items checked, open issues', 'open', plural(zpd.length, 'item') + ' on file for ' + (c.jur.read ? c.jur.ahj : 'this jurisdiction'), 'The zoning, permitting and design items known from the public record for this jurisdiction are listed with this gate. Each is checked against the jurisdiction\'s own code, and the paid ZPD report (the Final Gate) is what settles them.', c.jur.read ? c.jur.ahj : 'The authority having jurisdiction', [col('G2: ZPD AHJ check', 'Not started'), col('G2: ZPD open issues', zpd.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n'))])];
  return { key: 'g2', title: BOARD.groups.g2, checks: list, tally: tally(list) };
}
function finalGate(c) {
  var comed = /comed|commonwealth edison/i.test(c.utility || ''), est = (c.card && Array.isArray(c.card.costs) ? c.card.costs : []).filter(function (x) { return x && /installed cost/i.test(str(x.label, 80)); })[0];
  var list = [
    check(1, 'nearmap', 'Nearmap site review', 'Done or not, findings', 'open', '', 'After the lease is signed: current high-resolution imagery read for what the public record misses (paving, parking, stored material, drainage).', 'The analyst', [col('FG: Nearmap review', 'Not started')]),
    check(2, 'zpd-report', 'Paid ZPD report', 'Ordered or received, findings', 'open', '', 'After the lease is signed: the paid zoning, permitting and design report for this jurisdiction, against the items listed in Gate 2.', 'The ZPD consultant', [col('FG: Paid ZPD report', 'Not started')]),
    check(3, 'estimate', 'Construction estimate', 'Amount', 'open', est ? str(est.value, 40) + ' (screening estimate on the site\'s card)' : '', est ? 'The figure on the card is a screening estimate, not the construction estimate: that comes from the EPC on the analyst\'s design.' : 'Nothing is priced on this site yet. The construction estimate comes from the EPC on the analyst\'s design.', 'The EPC', []),
    check(4, 'proforma', 'Pro forma', 'Status, result', 'open', '', 'Run on the construction estimate, the lease as signed and the program\'s contract terms, which are the contract\'s own and are not restated here.', 'Finance', [col('FG: Pro forma status', 'Not started')]),
    check(5, 'utility-app', 'Apply to the utility and pay the first fee', 'Application date, fee paid, status', 'open', '', (comed ? 'ComEd: a pre-application report is $300; a Level 2 application is $100 plus $1 per kVA and is reviewed in 60 business days; a Level 4 review is 205 business days (as reported: confirm on ComEd\'s interconnection page). ' : rulesOf(c.jur.state) ? rulesOf(c.jur.state).utility + 'The form and the fee in force are on ' + (c.utility || 'the serving utility') + '\'s interconnection page. ' : 'The fee schedule and the review clock are ' + (c.utility || 'the serving utility') + '\'s: read its interconnection tariff. ') + (!c.jur.state || c.jur.state === 'IL' ? 'In Illinois the design documents carry a PE stamp, except Level 1 and Level 2 applications under 1 MW.' : 'Whether the design documents need an engineer\'s seal is on the utility\'s application checklist.'), c.utility || 'The serving utility', [col('FG: Utility app status', 'Not started')])];
  return { key: 'fg', title: BOARD.groups.fg, checks: list, tally: tally(list) };
}

/* ── the verdict the board's Go/No-Go column takes. Never a plain "Go". ───── */
/* the four answers the study gives, and the board group each goes to. 'Go' is on the board too, and is a person's. */
var VERDICT_GROUP = { 'Conditional Go': 'g1', 'No-Go': 'hold', 'On Hold': 'hold', 'Active / Screening': 'intake' };
/* the lot was measured and holds no enclosure, and why that is not yet a No-Go (ckSpace's own three cases) */
function noFitOf(c) {
  var sp = c.space, d = c.design;
  if (!sp || sp.ok !== true || !d || d.fit !== 0) return null;
  var p = c.parcel || {}, b = sp.buildings || {}, head = 'No ' + PLAN.label + ' fits the lot as read: ' + fmt(d.clearSqFt || 0) + ' sq ft is clear of the lot line and the buildings. ';
  if (p.nearest || p.partial) return { reason: head + (p.nearest ? 'It is the nearest lot to the point, not the one under it.' : 'Its outline is cut by the map tile.'),
    ask: 'Confirm which lot is the site\'s, then run the study again on it.', words: 'Settle the lot first: if this is the right one, no enclosure fits it and the site is a No-Go. Nothing here is a commitment by the utility or an approval by the authority.' };
  if (!b.read) return { reason: 'No ' + PLAN.label + ' fits the lot as read: ' + fmt(d.clearSqFt || 0) + ' sq ft is clear of the lot line, and its buildings were not read.',
    ask: 'Confirm the lot line on the county\'s record or a survey.', words: 'Settle the lot first: if its line is right, no enclosure fits it and the site is a No-Go. Nothing here is a commitment by the utility or an approval by the authority.' };
  return { reason: head + 'The planned battery is small enough that a maker may deliver it as outdoor cabinets.',
    ask: 'Get the maker\'s cabinet footprint and clearances, and check them against the lot.', words: 'Settle the footprint first: the site goes on only if the maker\'s cabinets fit the lot. Nothing here is a commitment by the utility or an approval by the authority.' };
}
function verdictOf(g1, c) {
  var by = {}; g1.checks.forEach(function (x) { by[x.key] = x; });
  var cap0 = by.capacity, sp = by.space, pm = by.permitting, reasons = [], key, label, group, noFit = null;
  /* a No-Go is the lot's alone: a lot read whole that fits no enclosure. Never the utility's published capacity. */
  if (sp.status === 'risk') {
    key = 'no-go'; label = 'No-Go'; group = 'hold';
    reasons.push('No ' + PLAN.label + ' fits the lot\'s clear ground at the fire code\'s clearances.');
  } else if (pm.status === 'risk') { key = 'hold'; label = 'On Hold'; group = 'hold'; reasons.push(pm.value + ': ' + pm.note.split(' Tracker as of')[0]); }
  else if (cap0.short) {
    /* capacity read under the floor: the site stays in screening until the utility's answer is in hand */
    key = 'verify'; label = 'Active / Screening'; group = 'intake';
    reasons.push(cap0.note.split(' Verify it with ')[0]);
  }
  else if (cap0.status === 'unknown' || sp.status === 'unknown') {
    key = 'screening'; label = 'Active / Screening'; group = 'intake';
    if (cap0.status === 'unknown') reasons.push('The circuit\'s free capacity was not read, so Gate 1 cannot be judged yet.');
    if (sp.status === 'unknown') reasons.push('The lot was not measured, so whether a battery fits is not known yet.');
  }
  else {
    key = 'conditional'; label = 'Conditional Go'; group = 'g1';
    /* A LOT THAT HOLDS NO ENCLOSURE AS READ LEADS THE ANSWER (2026-12-30, 6100 S King Dr: "Conditional Go", with "room
       for 0 enclosures" in the second row of a table). Not a No-Go while the lot itself is unsettled; never a quiet
       Conditional Go either. The board's status label is unchanged. */
    noFit = noFitOf(c);
    if (noFit) reasons.push(noFit.reason);
    reasons.push('Capacity clears the floor on the utility\'s published figure.');
    var t = g1.tally; reasons.push(t.pass + ' of the 15 checks pass on what was read, ' + t.conditional + ' are conditional, ' + (t.open + t.unknown) + ' wait for a document, a person or a reading.');
  }
  group = VERDICT_GROUP[label];
  var next = noFit ? [noFit.ask] : [];
  if (cap0.short) next.push(cap0.ask);
  else next.push('Ask ' + (c.utility || 'the serving utility') + ' for a pre-application report' + (c.power && c.power.circuit ? ' on circuit ' + c.power.circuit : '') + '.');
  if (pm.status === 'risk' || pm.status === 'conditional') next.push('Confirm with ' + (c.jur.read ? c.jur.ahj : 'the planning department') + ' that no moratorium or pause on battery storage stands.');
  next.push('Get ' + (c.jur.read ? c.jur.ahj + '\'s' : 'the authority\'s') + ' zoning determination in writing.');
  next.push('File a design request with ' + oneCall(c) + ' and ask the host for the plat, the survey and any geotechnical report.');
  next.push('Confirm the owner of record and open the host\'s terms.');
  return { key: key, label: label, headline: noFit ? label + ', but no enclosure fits the lot as read' : label, noFit: !!noFit, group: group, groupTitle: BOARD.groups[group], reasons: reasons, next: next,
    words: noFit ? noFit.words : key === 'conditional' ? 'The site clears the first screen and goes into Gate 1 for a person to finish. Nothing here is a commitment by the utility or an approval by the authority.'
      : key === 'no-go' ? 'That is a figure that was read. A different size, product or lot is a different study.'
      : key === 'verify' ? 'Hosting capacity is verified with the utility before a site is ruled in or out: the site stays in screening until that answer is in hand.'
      : key === 'hold' ? 'Confirm it with the jurisdiction before anything is spent.'
      : 'Read what is missing, then run the study again.' };
}

/* ── the row the board takes ──────────────────────────────────────────────── */
var PJM_ZONE = [[/comed|commonwealth edison/i, 'ComEd'], [/\baep\b|appalachian power|indiana michigan|i&m|ohio power|kentucky power|kingsport|wheeling power/i, 'AEP'], [/pse&g|pseg|public service electric/i, 'PSEG'], [/\bpeco\b/i, 'PECO']];
function marketOf(c) {
  var m = c.market, inPjm = 'TBD', zone = '';
  if (m && m.iso) {
    var sure = m.basis === 'utility' || !m.split;
    if (m.iso === 'pjm' && sure) { inPjm = 'Yes'; zone = 'Other'; for (var i = 0; i < PJM_ZONE.length; i++) if (PJM_ZONE[i][0].test(c.utility || '')) { zone = PJM_ZONE[i][1]; break; } if (!c.utility) zone = ''; }
    else if (m.iso !== 'pjm' && sure) { inPjm = 'No'; zone = 'N/A'; }
  }
  return { inPjm: inPjm, zone: zone };
}
function siteName(card) {
  var a = str(card && card.address, 200), first = a.split(',')[0].trim(), city = str(card && card.city, 60);
  return str((first || a || 'Site') + (city && first.toLowerCase().indexOf(city.toLowerCase()) < 0 ? ', ' + city : ''), 120);
}
function crmOf(c, gates, verdict, zpd) {
  var card = c.card || {}, cols = [], seen = {}, mk = marketOf(c), comed = /comed|commonwealth edison/i.test(c.utility || ''), st = str(c.jur.state || card.state, 2).toUpperCase();
  function put(title, value) { if (value === '' || value == null || seen[title]) return; seen[title] = 1; cols.push({ column: title, value: value }); }
  var lat = num(card.lat), lon = num(card.lon);
  if (lat != null && lon != null) put('Address', { lat: lat, lng: lon, address: str(card.address, 300) }); else put('Address', str(card.address, 300));
  put('City', str(c.jur.place || card.city, 80)); put('State', st ? (['IL', 'OH', 'IN', 'MI', 'NJ', 'PA'].indexOf(st) >= 0 ? st : 'Other') : ''); put('ZIP', str(card.zip, 12));
  var who = card.contact && typeof card.contact === 'object' ? card.contact : {};
  put('Contact', str(who.name, 120)); put('Phone', str(who.phone, 40)); put('Email', str(who.email, 160));
  put('Go/No-Go status', verdict.label);
  var meter = str(card.meter, 3).toUpperCase(); if (meter === 'FTM' || meter === 'BTM') put('BTM/FTM', meter);
  if (c.sizeKw != null) put('Planned battery MW', Math.round(c.sizeKw) / 1000);
  if (c.sizeKw != null && c.sizeKwh != null && c.sizeKw > 0) put('Duration hrs', Math.round(c.sizeKwh / c.sizeKw * 100) / 100);
  if (c.sizeKwh != null) put('MWh', Math.round(c.sizeKwh) / 1000);
  put('In PJM', mk.inPjm); put('PJM zone', mk.zone);
  put('ComEd rebate eligible', c.utility ? (comed ? 'TBD' : 'N/A') : '');
  if (mk.inPjm === 'Yes') put('Voltus BYOC deal', 'Evaluating');
  /* a state that pays a battery itself (state-storage.js): could it pay this one? */
  var paid = c.incentives; put('VPP', paid ? (paid.verdict === 'not-eligible' && !paid.overLine ? 'No' : 'Evaluating') : c.utility ? (comed ? 'Evaluating' : 'N/A') : '');
  put('Next step', verdict.next.slice(0, 3).map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n'));
  gates.forEach(function (g) { g.checks.forEach(function (k) { k.crm.forEach(function (x) { put(x.column, x.value); }); }); });
  var g1 = gates[0], digest = g1.checks.filter(function (k) { return k.n <= 7 || k.n === 12 || k.n === 14; }).map(function (k) { return k.n + '. ' + k.label + ': ' + (k.value || G1_LABEL[k.status]) + '.'; });
  put('G1: Notes / BTM load & FSL', str('Screened ' + str(c.now, 10) + ' from public data and the utility\'s published map; nothing here is confirmed.\n' + (paid ? paid.brief + '\n' : '') + digest.join('\n'), 1900));
  put('EPC / development partner', 'TBD'); put('EPC / Partner handoff status', 'Not started');
  var header = ['Group'].concat(BOARD.columns.map(function (x) { return x.title; })), by = {}, name = siteName(card);
  cols.forEach(function (x) { by[x.column] = x.value; });
  var row = [verdict.groupTitle].concat(BOARD.columns.map(function (x) {
    if (x.type === 'name') return name;
    var v = by[x.title]; if (v == null) return '';
    return typeof v === 'object' ? str(v.address || v.url, 300) : v;
  }));
  return { item: name, group: verdict.group, groupTitle: verdict.groupTitle, columns: cols, header: header, row: row };
}

/* ── judge ────────────────────────────────────────────────────────────────
   inp: { now, card, floorKw, power (feasibility.powerOf), screen (the Grid Atlas screen), flood (feasibility.floodOf),
          parcel, space (the lot at the fire code's clearances), spaceStatute (the lot at a statute's setbacks, or null),
          vicinity (site-vicinity.read, or null), zoningData (data/zoning/measures.json), gas ({ mi, operator } or null) } */
function judge(inp) {
  inp = inp || {};
  var card = inp.card || {}, screen = inp.screen || {}, vic = inp.vicinity || null, size = card.size || null, now = str(inp.now, 30) || new Date().toISOString();
  var where = { state: str(card.state, 2).toUpperCase(), county: str(inp.parcel && inp.parcel.county || card.county, 80), countyFips: str(card.countyFips, 5) };
  var jur = jurisdictionOf(vic && vic.jurisdiction, where);
  var c = { now: now, card: card, floorKw: num(inp.floorKw) != null ? num(inp.floorKw) : 100, power: inp.power || {}, hosting: screen.hosting || null, station: screen.power || null, market: screen.market || null,
    utility: str(screen.utility && screen.utility.name || card.utility, 120), flood: inp.flood || null, parcel: inp.parcel || null, space: inp.space || null, spaceStatute: inp.spaceStatute || null, vic: vic, jur: jur,
    sizeKw: size && num(size.kw) != null && num(size.kw) > 0 ? num(size.kw) : null, sizeKwh: size && num(size.kwh) != null && num(size.kwh) > 0 ? num(size.kwh) : null, gas: inp.gas || null };
  c.measures = measuresOf(inp.zoningData || null, jur, now);
  c.timeline = timelineOf(jur, c.sizeKw);
  c.incentives = ST.judge({ state: jur.state || where.state, utility: c.utility, utilityKey: screen.utility && screen.utility.key, meter: card.meter, hostPeakKw: card.hostPeakKw, kw: c.sizeKw, kwh: c.sizeKwh });
  c.design = designOf(c);
  var zpd = zpdOf(c), g1 = gate1(c), g2 = gate2(c, zpd), fg = finalGate(c), gates = [g1, g2, fg], verdict = verdictOf(g1, c);
  var sources = vic && vic.sources ? Object.keys(vic.sources).filter(function (k) { return vic[k] && vic[k].status !== 'failed'; }).map(function (k) { return vic.sources[k]; }) : [];
  var notRead = vic ? ['jurisdiction', 'around', 'neighbours', 'wetlands', 'soils', 'terrain', 'records'].filter(function (k) { return !vic[k] || vic[k].status === 'failed'; }).map(function (k) { return str(vic[k] && vic[k].note, 200) || k + ' was not read.'; }) : ['The public record around the lot was not read.'];
  return { v: VERSION, at: now, title: 'Battery site qualification', jurisdiction: { read: jur.read, type: jur.type, ahj: jur.ahj, county: jur.county, countyFips: jur.countyFips, state: jur.state, place: jur.place, label: jur.label, words: jur.words, statute: jur.statute ? { cite: jur.statute.cite, overKw: jur.statute.overKw, homeFt: jur.statute.homeFt, lineFt: jur.statute.lineFt } : null },
    timeline: c.timeline, design: c.design, gates: gates, verdict: verdict, zpd: zpd, crm: crmOf(c, gates, verdict, zpd), /* the rules for the lot's own state; every row where the state is not known */
    incentives: c.incentives || undefined,
    reference: REFERENCE.filter(function (x) { return !x.state || !where.state && !jur.state || x.state === (jur.state || where.state); }).concat(c.incentives ? c.incentives.programs.slice(0, 2).map(function (x) { return { state: c.incentives.state, topic: x.name, figure: x.status + '. ' + x.pays + '.', source: x.ref }; }) : []), referenceRead: rulesOf(jur.state || where.state) ? rulesOf(jur.state || where.state).read : READ, sources: sources, notRead: notRead,
    /* what a source's licence asks to be printed with its facts (OpenStreetMap's credit, osm.js): the reader's own, and
       only for a part that was read */
    credits: vic && Array.isArray(vic.credits) ? vic.credits.filter(function (x) { return x && x.line; }) : [],
    disclaimer: 'A screen from public data, the utility\'s published map and the zoning tracker\'s reports. A pass is a reading, not a confirmation: capacity is the utility\'s to confirm, the fire code the fire marshal\'s, zoning the planning department\'s, the ground the surveyor\'s and the one-call system\'s, title the title company\'s. The code figures are the model code and the statute as reported on ' + (rulesOf(jur.state || where.state) ? rulesOf(jur.state || where.state).read : READ) + '; the code a jurisdiction adopted is its own.' };
}

module.exports = { VERSION: VERSION, READ: READ, CODE: CODE, STATUTES: STATUTES, STATE_RULES: STATE_RULES, REFERENCE: REFERENCE, PLAN: PLAN, BOARD: BOARD, VERDICT_GROUP: VERDICT_GROUP, G1_LABEL: G1_LABEL,
  judge: judge, jurisdictionOf: jurisdictionOf, statuteSetbacks: statuteSetbacks, measuresOf: measuresOf, timelineOf: timelineOf, layoutOf: layoutOf, marketOf: marketOf, siteName: siteName };
