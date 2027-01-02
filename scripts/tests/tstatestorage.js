/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   WHAT NEW JERSEY PAYS A BATTERY (api/_lib/state-storage.js, 2027-01-01): the record against the order it was read in, the judge's
   every answer, and every reader of it: the value stack, the price, the simulator, the studies, the deck, the three gates and the
   older calculators that once carried a one-time rebate New Jersey does not pay. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
var S = require('../../api/_lib/state-storage'), V = require('../../api/_lib/value-stack'), SIM = require('../../api/_lib/vpp-sim');
var F = require('../../api/_lib/feasibility'), DK = require('../../api/_lib/feasibility-deck');
/* the price's own arithmetic needs no database: a machine without firebase-admin (the CI unit job) still runs it */
var Module = require('module'), load = Module._load;
Module._load = function (name) { if (name === 'firebase-admin') { try { return load.apply(this, arguments); } catch (e) { return {}; } } return load.apply(this, arguments); };
var P = require('../../api/price-site')._helpers;
Module._load = load;
var pass = 0, fail = 0;
function ok(n, c, d) { if (c) pass++; else { fail++; console.error('FAIL ' + n + (d !== undefined ? '\n  ' + (typeof d === 'string' ? d : JSON.stringify(d)) : '')); } }
function J(x) { return S.judge(Object.assign({ state: 'NJ', utility: 'PSE&G', kw: 100, kwh: 400 }, x)); }

/* 1. the record: the Board's order of November 12, 2026 */
ok('the rate, the term, the event, the host and the megawatts as ordered', S.BLOCK1.usdPerKwYear === 200 && S.BLOCK1.existingUsdPerKwYear === 100 && S.BLOCK1.years === 10 && S.BLOCK1.eventHours === 3 && S.BLOCK1.eventsPerYear === 35 && S.BLOCK1.hostPeakKw === 500);
ok('the four utilities\' shares add up to the block', S.BLOCK1.utilities.reduce(function (a, u) { return a + u.newMw; }, 0) === S.BLOCK1.newMw);
ok('no other state has a record: null, never a guess', ['IL', 'PA', 'NY', '', null].every(function (s) { return S.judge({ state: s, kw: 100, kwh: 400 }) === null; }));

/* 2. the judge */
var yes = J({ meter: 'BTM', hostPeakKw: 320 });
ok('behind the meter of a host under 500 kW, in an investor-owned territory: counted', yes.verdict === 'eligible' && yes.counted && yes.amount.usd === 18000 && yes.amount.maxUsd === 20000 && yes.amount.years === 10, yes.amount);
ok('and never said to be open', /Enrollment is not open yet/.test(yes.headline) && /February 12, 2027/.test(yes.next.join(' ')) && yes.programs[0].status === 'Approved, not open yet');
ok('one fact missing: said with the amount, named, not counted', [J({}), J({ meter: 'BTM' }), J({ hostPeakKw: 320 }), J({ meter: 'BTM', hostPeakKw: 320, utility: '' })].every(function (j) { return j.verdict === 'depends' && !j.counted && j.needs.length && S.stream(j) === null; }));
ok('front of the meter: no', J({ meter: 'FTM' }).verdict === 'not-eligible' && J({ meter: 'FOM' }).verdict === 'not-eligible' && J({ meter: 'FTM' }).amount === null);
ok('500 kW is over the line, 499 is not', J({ meter: 'BTM', hostPeakKw: 500 }).verdict === 'not-eligible' && J({ meter: 'BTM', hostPeakKw: 499 }).verdict === 'eligible');
ok('a host over the line is out whichever side is chosen', J({ hostPeakKw: 900 }).verdict === 'not-eligible');
var big = J({ meter: 'BTM', hostPeakKw: 3000 }), vpp = function (j) { return j.programs.filter(function (p) { return p.id === 'nj.powerup.vpp'; })[0]; };
ok('a host over the line is told why, what it has instead, and what to get', /most can already save by running a battery at the peak hours/.test(big.headline) && big.overLine && /saves on its own bill/.test(big.ownBill) && /interval data for every meter/.test(big.next[0]) && /PSE&G's filing, due February 12, 2027/.test(big.next[1]), big.next);
ok('and that is never counted or priced for the site', big.amount === null && !big.counted && S.stream(big) === null && !/\$/.test(big.ownBill + big.next.join(' ')));
ok('a host under it is told nothing of the kind', !yes.overLine && yes.ownBill === '' && /peak load share on it must be under 500 kW/.test(yes.next[0]));
ok('the order\'s other program is named for a larger host, and is not open in front of the meter or off the four utilities', vpp(big).fits === 'depends' && vpp(big).status === 'Approved, not open yet' && /Larger businesses may take part/.test(vpp(big).words) && vpp(J({ meter: 'FTM' })).fits === 'no' && vpp(J({ utility: 'Borough of Madison' })).fits === 'no');
ok('municipal and cooperative utilities are not in it', ['Vineland Municipal Electric Utility', 'Sussex Rural Electric Cooperative', 'Borough of Madison'].every(function (u) { return J({ utility: u, meter: 'BTM', hostPeakKw: 100 }).verdict === 'not-eligible'; }));
ok('the four utilities are known by any name the platform gives them', ['PSE&G', 'PUBLIC SERVICE ELEC & GAS CO', 'JCP&L', 'Jersey Central Power & Light', 'Atlantic City Electric', 'Rockland Electric'].every(function (u) { return S.utilityOf(u); }) && S.utilityOf('', 'jcpl').name === 'JCP&L');
ok('a two-hour battery is paid on the lowest hour of a three-hour event', J({ meter: 'BTM', hostPeakKw: 320, kwh: 200 }).amount.maxUsd === 12000 && /60% of its kW/.test(J({ meter: 'BTM', hostPeakKw: 320, kwh: 200 }).conditions[0]));
var ov = J({ meter: 'BTM', hostPeakKw: 320, kw: 600, kwh: 2400 });
ok('a battery bigger than its host is paid on the host\'s peak until export is allowed, and says so', ov.amount.usd === 57600 && /counts 320 of its 600 kW/.test(ov.headline) && /320 kW \(the host's own peak\)/.test(S.stream(ov).how), ov.headline);
ok('a zero or a word is no peak', J({ meter: 'BTM', hostPeakKw: 0 }).verdict === 'depends' && J({ meter: 'BTM', hostPeakKw: 'big' }).verdict === 'depends');
ok('a bill that has not passed is named as not law and pays nothing', yes.programs.some(function (p) { return p.id === 'nj.a1072' && p.status === 'Not law' && p.pays === 'Nothing today'; }));
ok('every programme has its document', yes.programs.length === 7 && yes.programs.every(function (p) { return /^https:\/\//.test(p.url) && /read January 1, 2027/.test(p.ref) && p.words && p.pays; }));

/* 3. the stack: one of the two for the same service, and never another state's output changed */
var base = { kw: 100, hours: 4, demandLoPerKwMonth: 8, demandHiPerKwMonth: 14 }, st = V.stack(Object.assign({}, base, { program: S.stream(yes), demandKw: 40 }));
ok('the payment is counted instead of PJM capacity, which is said', st.streams.map(function (x) { return x.id; }).sort().join() === 'demand,nj.gsesp.block1' && /cannot also be paid by PJM/.test(st.missing.join(' ')));
ok('demand charges are avoided on the host\'s own peak, not the battery\'s size', st.streams.filter(function (x) { return x.id === 'demand'; })[0].usd === 40 * 8 * 12);
ok('nothing new asked: the stack it always was', JSON.stringify(V.stack(base)) === JSON.stringify(V.stack(Object.assign({}, base, { program: null, demandKw: null, demandMissing: '' }))));

/* 4. the price */
function price(site) { return P.finish({ staff: false }, 'example.com', { kw: 100, hours: 4, site: site }, { rates: null, installer: null, supplier: null }); }
var NJS = { state: 'NJ', utility: 'PSE&G', meter: 'BTM', hostPeakKw: 320 };
(async function () {
  var a = (await price(NJS)).financial, b = (await price({ state: 'NJ', utility: 'PSE&G' })).financial, c = (await price({ state: 'NJ', utility: 'PSE&G', meter: 'FTM' })).financial, il = (await price({ state: 'IL', meter: 'BTM', hostPeakKw: 320 })).financial;
  function ids(f) { return f.stack.streams.map(function (x) { return x.id; }).sort().join(); }
  ok('a site that fits is priced on the payment', ids(a) === 'demand,nj.gsesp.block1' && a.programs.counted, ids(a));
  ok('undecided: the payment is said and not counted', ids(b) === 'demand,pjm.capacity' && b.programs.verdict === 'depends' && /Garden State Energy Storage Program/.test(b.stack.missing.join(' ')), ids(b));
  ok('front of the meter: no payment and no customer bill to shave', ids(c) === 'pjm.capacity' && /front-of-the-meter battery is not behind a customer/.test(c.stack.missing.join(' ')), ids(c));
  ok('Illinois is untouched by either answer', il.programs === undefined && ids(il).indexOf('nj.') < 0 && /SDVPP/.test(JSON.stringify(il)));
  /* past year ten only what is left of the stack is counted */
  var y = a.netCostUsd / a.stack.perYear, rest = a.stack.perYear - a.programs.amount.usd;
  ok('the payback stops counting the payment after its ten years', y <= 10 ? a.paybackYears === y : Math.abs(a.paybackYears - (10 + (a.netCostUsd - 10 * a.stack.perYear) / rest)) < 1e-6, [y, a.paybackYears]);
  ok('a longer payback than the straight division, when it runs past the term', y <= 10 || a.paybackYears > y);

  /* 5. the simulator */
  var row = SIM.PROGRAMS.filter(function (p) { return p.id === S.BLOCK1.id; })[0];
  ok('the simulator\'s row is the record\'s own figures', row && row.perKwYear === 200 && row.minHours === 3 && row.underPeakKw === 500 && row.group === 'pjm-cap' && row.states.join() === 'NJ');
  function grid(z, o) { var r = SIM.simulate(Object.assign({ zip: z, segment: 'commercial', battery: { kw: 100, kwh: 400 } }, o)); return { on: r.streams.filter(function (x) { return x.category === 'grid' && x.counted; }).map(function (x) { return x.id; }).join(), miss: r.missing.join(' ') }; }
  ok('New Jersey picks it, over PJM and never beside it', grid('08837').on === 'nj.gsesp.block1', grid('08837').on);
  ok('Pennsylvania and Illinois do not have it', grid('19103').on.indexOf('nj.') < 0 && grid('60431').on.indexOf('nj.') < 0);
  var big = grid('08837', { load: { annualKwh: 9000000 } });
  ok('a host over 500 kW is refused with the reason', big.on.indexOf('nj.') < 0 && /Only for customers under 500 kW/.test(big.miss), big);

  /* 6. the studies and the deck */
  function study(card, lvl, scope) { return F.compose({ level: lvl || 0, scope: scope || '', now: '2027-01-01T00:00:00Z', card: Object.assign({ state: 'NJ', address: '110 Test Ave, Edison, NJ', size: { kw: 100, kwh: 400 } }, card), screen: { utility: { key: 'pseg', name: 'PSE&G', display: 'PSE&G' } } }); }
  var s0 = study({}), s1 = study({ meter: 'BTM', hostPeakKw: 320 }, 1), sIl = F.compose({ level: 0, now: '2027-01-01T00:00:00Z', card: { state: 'IL', address: 'x' } });
  ok('the study carries the judgement, and asks for what decides it', s0.incentives && s0.incentives.verdict === 'depends' && /Meter side and the host/.test(JSON.stringify(s0.gaps)), s0.gaps);
  ok('a site that fits is a strength', s1.incentives.verdict === 'eligible' && /fits this battery/.test(s1.summary.strengths.join(' ')) && !/Meter side and the host/.test(JSON.stringify(s1.gaps)));
  ok('incentives are no longer said to be unread, and still are where the state has no record', !/incentives are not read/.test(JSON.stringify(s0)) && /workforce and incentives are not read/.test(JSON.stringify(sIl)) && sIl.incentives === undefined);
  var deck = DK.slides(s1, { brand: 'Test Capital' }), dj = JSON.stringify(deck.slides);
  ok('the deck has the state\'s slide, with the rate and the source', /New Jersey storage incentives/.test(dj) && /\$200 per kW a year for 10 years/.test(dj) && /Board of Public Utilities/.test(dj));
  ok('and no revenue figure for the site', dj.indexOf('18,000') < 0 && dj.indexOf('20,000') < 0);
  ok('a deck outside New Jersey has no such slide', DK.slides(F.compose({ level: 1, now: '2027-01-01T00:00:00Z', card: { state: 'IL', address: 'x' } }), {}).slides.length === deck.slides.length - 1);
  deck.slides.forEach(function (sl, i) { sl.els.forEach(function (x) { if (x.t !== 'table') return; var h = x.rows.reduce(function (t, r) { return t + (r.h || 0); }, 0); ok('slide ' + (i + 1) + ': the table stands above the footer', x.y + h <= 7.1, x.y + h); }); });
  var q = study({ meter: 'BTM', hostPeakKw: 320 }, 0, 'bess'), cols = JSON.stringify(q.qualification);
  ok('the three gates carry it too', q.qualification.incentives && q.qualification.incentives.counted && /Garden State Energy Storage Program, Block 1/.test(JSON.stringify(q.qualification.reference)), cols.slice(0, 200));

  /* 7. the older calculators: New Jersey pays no rebate per kWh */
  function src(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
  var apt = /NJ:\{inc_rate:[^\n]*/.exec(src('apartment-bess.html'))[0], fl = /\{c:"NJ"[^\n]*/.exec(src('fleet-simulator-3d.html'))[0], vs = src('valuestack.html').match(/NJBPU:\{[^}]*\}/g);
  ok('apartment calculator: no upfront money', /inc_rate:0,inc_basis:"none"/.test(apt) && /upfront_kw:null,cap_site:null,vpp_kw:140/.test(apt) && /No upfront rebate/.test(apt), apt);
  ok('its yearly figure is the record\'s for the unit it names', Math.round(S.share(5, 13) * 200 * S.PERFORMANCE) === 140);
  ok('fleet simulator: no rebate', /inc:0/.test(fl) && /vpp:180/.test(fl), fl);
  ok('value-stack calculator: yearly per kW, at the record\'s rate, in all three territories', vs.length === 3 && vs.every(function (x) { return /r:200,u:"\$\/kW-yr"/.test(x) && !/one:1/.test(x); }), vs);
  console.log('tstatestorage: ' + pass + ' passed, ' + fail + ' failed'); process.exitCode = fail ? 1 : 0;
})();
