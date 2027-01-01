/* Site finder — "Price this site" prices in place.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   The point of this test is the WIRING, not the arithmetic: tcostparity.js
   already proves omega-cost-model.js and the estimator agree to the cent.
   What broke here before was the path — a button that opened a second tool,
   and a handler that called a function nobody had written. So this asserts
   that the sitefinder's price button runs the inline path, that the inline
   path calls something the file actually defines, and that the model answers
   the two shapes the page can hand it: a circuit-derived size, and the
   stated assumption used when no circuit is attributed. */
'use strict';
var fs = require('fs'), path = require('path'), assert = require('assert');
var ROOT = path.join(__dirname, '..', '..');
var html = fs.readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
var fails = 0;
function ok(name, fn) {
  try { fn(); console.log('  ✓ ' + name); }
  catch (e) { fails++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

console.log('price-this-site');

/* The two entry points answer two different questions and must not drift
   back into each other. The CARD screens a site without leaving the map;
   the DRAWER hands it to the estimator for a proper review — the nine
   drivers, the schedule, and Print/PDF. Collapsing either into the other
   is a regression, in one direction or the other, so both are pinned. */
ok('the drawer button opens the estimator, already costed', function () {
  var seg = html.slice(html.indexOf('var cs = document.getElementById("costSite")'));
  seg = seg.slice(0, 420);
  assert(/costInEstimator\(r\)/.test(seg),
    'the drawer button does not open the estimator');
  assert(/if \(!_estimates\[r\.id\]\) priceInPlace\(r\)/.test(seg),
    'it opens the estimator without pricing first, so the packet carries no figure');
});

ok('the drawer offers the estimator, not two equal unlabelled buttons', function () {
  /* Matched on the closing tag: the label is built by concatenation, so
     ">Open the estimator<" never appears contiguously in the source. */
  assert(/Open the estimator<\/button>/.test(html),
    'the primary action is not named "Open the estimator"');
  assert(!/<button id="dPacket"/.test(html),
    'Download the packet is still a button competing with the estimator');
});

ok('the card button prices in place too', function () {
  var m = html.match(/data-cost-id"\)\][\s\S]{0,600}?priceInPlace\(cr\)/);
  assert(m, 'the card [data-cost-id] handler does not reach priceInPlace');
});

ok('every function the price path calls is defined in this file', function () {
  var body = html.slice(html.indexOf('function computeEstimate'));
  body = body.slice(0, body.indexOf('\n  function costInEstimator'));
  /* Strip comments and string literals FIRST. Scanning raw source made this
     read English prose as code — a comment containing "... stores (the)"
     was reported as a call to an undefined stores(). The check is worth
     keeping; the tokenizer had to stop being naive. */
  var code = body
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
  var called = {}, m, re = /([A-Za-z_$][\w$]*)\s*\(/g;
  while ((m = re.exec(code))) called[m[1]] = 1;
  ['function', 'if', 'return', 'catch', 'typeof', 'price', 'Math', 'Date',
   'toLocaleString'].forEach(function (k) { delete called[k]; });
  var missing = Object.keys(called).filter(function (n) {
    if (/^(function|if|for|while|switch|catch|return|typeof|new)$/.test(n)) return false;
    if (/^(String|Number|Object|Array|JSON|Error|fetch|parseInt|parseFloat|isFinite|isNaN)$/.test(n)) return false;
    if (new RegExp('function\\s+' + n + '\\s*\\(').test(html)) return false;
    if (new RegExp('\\b' + n + '\\s*=\\s*function').test(html)) return false;
    if (new RegExp('\\.' + n + '\\s*\\(').test(code)) return false;   /* a method */
    return true;
  });
  assert.deepStrictEqual(missing, [],
    'priceInPlace calls ' + missing.join(', ') + ' — not defined anywhere in the file');
});

ok('the card handler does not call the isOpen() that never existed', function () {
  assert(!/\bisOpen\s*\(/.test(html), 'isOpen( is still referenced');
});

/* ── the two shapes the model is asked for ─────────────────────────────── */
var M = require(path.join(ROOT, 'api/_lib/cost-model.js'));
var UNKNOWN = {
  volt: '', poiFt: null, padArea: null, soil: '', ahj: '', labor: '',
  utilityUpgrade: '', carryUpgrade: false, quoteDate: ''
};
function priced(kw, hours, extra) {
  var input = { kw: kw, hours: hours };
  Object.keys(UNKNOWN).forEach(function (k) { input[k] = UNKNOWN[k]; });
  if (extra) Object.keys(extra).forEach(function (k) { input[k] = extra[k]; });
  return M.price(input);
}

ok('the stated assumption (1 MW / 2 h, nothing answered) prices', function () {
  var e = priced(1000, 2);
  assert(e && e.total, 'no estimate came back');
  assert(e.total.base > 0, 'base is ' + e.total.base);
  assert(e.total.lo < e.total.base && e.total.base < e.total.hi,
    'the band does not straddle the base: ' + JSON.stringify(e.total));
  assert.strictEqual(e.kwh, 2000, 'kWh is ' + e.kwh);
});

ok('a circuit-derived size prices, and bigger costs more per site', function () {
  var small = priced(1000, 2), big = priced(4000, 2);
  assert(big.total.base > small.total.base, 'a 4 MW site is not dearer than 1 MW');
  assert(big.perKwh.base < small.perKwh.base,
    'four times the energy is not cheaper per kWh — check the scaling');
});

ok('480 V, which is the only driver this page can answer, moves the number',
  function () {
    var unknown = priced(1000, 2), at480 = priced(1000, 2, { volt: '480' });
    assert(at480.total.base !== unknown.total.base,
      'declaring 480 V changed nothing, so the page is passing it nowhere');
  });

ok('the tool never quotes a number without its class', function () {
  var body = html.slice(html.indexOf('function computeEstimate'), html.indexOf('function persistEstimate'));
  assert(/!est.accuracy/.test(body) && /!est.estimateClass/.test(body), 'reject incomplete responses');
  assert(/getIdToken/.test(body) && /Bearer /.test(body) && /api\/price-site/.test(body), 'authenticated server pricing');
  assert(!/CM.price|Class 5|accuracyLow:/.test(body), 'no local pricing or classification fallback');
});

ok('the packet carries the estimate, class and band together', function () {
  var pk = html.slice(html.indexOf('function sitePacket'));
  pk = pk.slice(0, pk.indexOf('\n  function downloadPacket'));
  assert(/estimate: \(function \(\)/.test(pk), 'the packet has no estimate section');
  ['estimateClass', 'accuracyLow', 'accuracyHigh', 'stillUnanswered', 'notAQuote']
    .forEach(function (k) {
      assert(pk.indexOf(k) > 0, 'the packet estimate omits ' + k);
    });
});

ok('exporting a packet waits for server pricing', function () {
  var dp = html.slice(html.indexOf('function downloadPacket'), html.indexOf('  /* ── COST THIS SITE'));
  assert(/priceInPlace\(r\).then/.test(dp), 'await pricing before export');
  assert(/if\(est\) downloadPacket\(r\)/.test(dp), 'do not export on failed pricing');
});

ok('the packet path cannot recurse back into itself', function () {
  var ce = html.slice(html.indexOf('function computeEstimate'));
  ce = ce.slice(0, ce.indexOf('\n  function priceInPlace'));
  assert(!/costInEstimator\(|downloadPacket\(/.test(ce),
    'computeEstimate falls back, and its fallback chain ends at downloadPacket');
});

/* ── THE DEPENDENCY, NOT JUST THE CODE PATH ───────────────────────────
   Every test above passed while this feature was completely broken in the
   browser: the page never loaded omega-cost-model.js, so window.OmegaCostModel
   was undefined, computeEstimate() returned null, and every press fell
   through to opening the estimator in another tab — the exact behaviour the
   inline pricing existed to remove.

   The tests checked that the code CALLED the model. Nothing checked that
   the model was there to call. Any page that prices against a shared
   library must load it, and that is now asserted rather than assumed. */
['clearsky-sitefinder.html', 'clearsky-cost-estimator.html'].forEach(function (f) {
  ok(f + ' loads the cost model it prices with', function () {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert(/OmegaCostModel/.test(src), f + ' does not use the model at all');
    assert(/<script[^>]+src="\/?omega-cost-model\.js"/.test(src),
      f + ' calls OmegaCostModel but never loads omega-cost-model.js — '
        + 'the global will be undefined in a browser');
  });
});

ok('the site finder prices from the org quote, not just the generic rate', function () {
  var body = html.slice(html.indexOf('function computeEstimate'), html.indexOf('function persistEstimate'));
  assert(/api\/price-site/.test(body), 'server resolves the org quote');
  assert(!/ratesFromVendor|dcPerKwh|vendorTier/.test(html), 'no client rate conversion or evidence classification');
});

ok('the finder never WRITES the org pricing', function () {
  /* It is a consumer. A screen that could quietly edit the organisation's
     battery pricing is a screen nobody should trust. */
  var seg = html.slice(html.indexOf('function loadOrgPricing'));
  seg = seg.slice(0, seg.indexOf('\n  function computeEstimate'));
  assert(!/\.set\(|\.update\(|saveToolData/.test(seg),
    'loadOrgPricing can write to the org record');
});

ok('phase is suggested from the load, and never auto-confirmed', function () {
  assert(/function phaseSuggest/.test(html), 'no phase suggestion exists');
  var use = html.slice(html.indexOf('var use = document.getElementById("phSugUse")'));
  use = use.slice(0, 320);
  assert(/setPhase\(r\.id, use\.getAttribute\("data-phsug"\), false/.test(use),
    'accepting the suggestion marks it CONFIRMED — a tool\'s opinion is not a meter photo');
});

ok('phase is never used to guess the interconnection voltage', function () {
  /* Comments stripped: the removal is explained in one, and a note about a
     mistake must not read as the mistake. */
  var code = html.replace(/\/\*[\s\S]*?\*\//g, ' ')
                 .replace(/<!--[\s\S]*?-->/g, ' ');
  assert(!/3p480/.test(code),
    'the dead "3p480" phase test is back; phase does not determine voltage — '
      + 'three-phase service can be 208 V, 480 V or a primary tie');
});

/* ── THE HANDOFF ITSELF ───────────────────────────────────────────────
   The packet used to travel in sessionStorage, which a new tab only
   inherits when it was opened by window.open WITH an opener. A pop-up
   blocker, a middle-click, or a browser that turns the pop-up into a
   same-tab navigation all break that, and the estimator lands on a URL
   naming a key that does not exist in its world: "NO PACKET". */
ok('the packet travels in localStorage, which every tab can read', function () {
  var seg = html.slice(html.indexOf('function costInEstimator'));
  seg = seg.slice(0, seg.indexOf('\n  /* Shown in the drawer'));
  assert(/localStorage\.setItem\(key/.test(seg),
    'the packet is not written where a second tab can read it');
  assert(!/sessionStorage\.setItem/.test(seg),
    'it is still writing the packet to sessionStorage');
});

ok('a blocked pop-up keeps the packet and offers a link', function () {
  var seg = html.slice(html.indexOf('function costInEstimator'));
  seg = seg.slice(0, seg.indexOf('\n  /* Shown in the drawer'));
  assert(!/removeItem/.test(seg),
    'a blocked pop-up still throws the packet away');
  assert(/packetLink\(url\)/.test(seg),
    'a blocked pop-up leaves the rep with no way through');
});

ok('stale packets are pruned rather than accumulated', function () {
  assert(/function prunePackets/.test(html), 'nothing prunes old packets');
  assert(/prunePackets\(\);[\s\S]{0,120}var key = "cs-packet-"/.test(html),
    'pruning does not run when a packet is written');
});

ok('the estimator reads localStorage first and still accepts the old shelf',
  function () {
    var est = fs.readFileSync(path.join(ROOT, 'clearsky-cost-estimator.html'), 'utf8');
    var seg = est.slice(est.indexOf('function adoptHandoff'));
    seg = seg.slice(0, seg.indexOf('loadPacket(obj)'));
    assert(/localStorage\.getItem\(q\)/.test(seg), 'the estimator ignores localStorage');
    assert(/sessionStorage\.getItem\(q\)/.test(seg),
      'the sessionStorage fallback is gone, so a tab opened by the old build breaks');
    assert(/localStorage\.removeItem\(q\)/.test(seg),
      'the adopted packet is not cleared, so the next open gets a stale site');
  });

ok('the printed estimate keeps the schedule', function () {
  /* The Gantt scrolls inside .gWrap on screen. On paper there is nothing to
     scroll, so an auto overflow cuts the chart at the page width and the
     weeks past that edge vanish with no sign they were there. */
  var est = fs.readFileSync(path.join(ROOT, 'clearsky-cost-estimator.html'), 'utf8');
  var pr = est.slice(est.indexOf('@media print{'));
  pr = pr.slice(0, pr.indexOf('\n  }'));
  assert(/\.gWrap\{overflow:visible\}/.test(pr),
    'the Gantt is still clipped in print');
  assert(/\.gRow\{break-inside:avoid\}/.test(pr),
    'schedule rows can split across a page break');
});

/* ── STRAIGHT INTO THE COMED MAP ──────────────────────────────────────
   Wanting the utility's map for the site you are looking at used to mean
   copying the address into a second tool by hand, for a point this page
   already knows to five decimal places. */
ok('the drawer links into the ComEd map with the site on the URL', function () {
  assert(/function comedUrl/.test(html), 'nothing builds a ComEd link');
  var fn = html.slice(html.indexOf('function comedUrl'));
  fn = fn.slice(0, fn.indexOf('\n  function gridAtlasHtml'));
  ['addr=', 'lat=', 'lon=', 'org=', 'return='].forEach(function (k) {
    assert(fn.indexOf(k) > 0, 'the ComEd link omits ' + k);
  });
  assert(/\/comed-capacity\?/.test(fn), 'it does not point at the ComEd tool');
});

ok('coordinates are sent, not just the address', function () {
  /* Address-only would put the site through a geocoder a second time, and a
     second geocode of the same string lands a block away often enough to
     matter when the question is what the grid looks like at ONE point. */
  var est = fs.readFileSync(path.join(ROOT, 'comed-capacity.html'), 'utf8');
  var seg = est.slice(est.indexOf('ARRIVING FROM THE SITE FINDER'));
  seg = seg.slice(0, 2000);
  assert(/isFinite\(lat\)&&isFinite\(lon\)/.test(seg),
    'the ComEd tool does not prefer the coordinates it was handed');
  assert(/analyze\(L\.latLng\(lat,lon\)\)/.test(seg),
    'it centres on the point without analysing it');
  assert(/\}\s*else if\(addr\)\{\s*geocode\(addr\)/.test(seg),
    'an address-only link is not honoured');
  assert(/getElementById\("q"\)\.value=addr/.test(seg),
    'the address is not put in the search box, so the rep cannot see what is loaded');
});

ok('the two grid sources are not both styled as the primary action', function () {
  /* One is the utility's published hosting capacity; the other is national
     transmission data and is NOT circuit capacity. A rep who reads the
     second as the first has a number that does not mean what they think. */
  assert(/id="gaRun"[\s\S]{0,80}class="ghost"|class="ghost" id="gaRun"/.test(html),
    'the national-data button still reads as a primary action');
});

/* ── EVERY DELEGATED CONTROL HAS A LISTENER THAT CAN SEE IT ───────────
   The click handler was bound to #cards alone while three controls were
   rendered into the DRAWER: the Grid Atlas lookup, the duration buttons in
   the sizer, and "reset to the full circuit". Their clicks landed on an
   element the listener never saw, so all three did nothing — no error, no
   console message, just furniture that looks like a button.

   This checks the property rather than the three instances: every
   data-* action the page renders must be reachable from a container that
   actually has the handler. */
ok('the delegated click handler is bound to the drawer as well as the list',
  function () {
    assert(/function onDelegatedClick/.test(html),
      'the handler is still an anonymous function bound to one container');
    assert(/getElementById\("cards"\)\.addEventListener\("click", onDelegatedClick\)/.test(html),
      'the list no longer gets the handler');
    assert(/getElementById\("dBody"\)[\s\S]{0,120}addEventListener\("click", onDelegatedClick\)/.test(html),
      'the DRAWER does not get the handler, so its buttons are inert');
  });

ok('every drawer action the page renders is one the handler answers', function () {
  /* Rendered actions vs handled actions, compared as sets. A new control
     added to the drawer without a branch here shows up as a failure rather
     than as a button nobody notices is dead. */
  var rendered = {}, m;
  var re = /data-(ga-id|hrs|szreset|cost-id|star|hide|phsug)=/g;
  while ((m = re.exec(html))) rendered['data-' + m[1]] = true;
  var missing = Object.keys(rendered).filter(function (a) {
    if (html.indexOf('closest("[' + a + ']")') > 0) return false;
    if (html.indexOf('getAttribute("' + a + '")') > 0) return false;
    return true;
  });
  assert.deepStrictEqual(missing, [],
    'rendered but never handled: ' + missing.join(', '));
});

/* ── ONE DURATION DEFAULT, READ FROM ONE PLACE ────────────────────────
   The finder and the estimator each used to carry their own literal 2. A
   default that lives in two files is a default that will eventually be two
   different defaults, and every kWh figure on the platform depends on it. */
ok('the site finder takes its duration default from the shared model', function () {
  assert(/window\.OmegaCostModel && window\.OmegaCostModel\.DEFAULT_HOURS/.test(html),
    'the finder does not read DEFAULT_HOURS from the cost model');
  assert(!/hours:\s*2\b/.test(html),
    'a hard-coded 2-hour default is still in the site finder');
  assert(!/at 2 h\b/.test(html.replace(/\/\*[\s\S]*?\*\//g, ' ')),
    'a visible "at 2 h" string survives in the site finder');
});

ok('the model exports the default AFTER declaring it', function () {
  global.window = global;
  var metadata = require(path.join(ROOT, 'omega-cost-model.js'));
  assert.strictEqual(metadata.DEFAULT_HOURS, M.DEFAULT_HOURS);
  assert.strictEqual(metadata.price, undefined);
  assert.strictEqual(metadata.MODEL, undefined);
  assert.strictEqual(metadata.ratesFromVendor, undefined);
});

/* ── WHAT COULD ACTUALLY GO HERE ──────────────────────────────────────
   The panel said what the circuit allows and what it would cost, and never
   what a rep could BUY. The gap between those is where the surprise lives:
   a supplier sells a 5 MWh block, so a site with room for 3.8 MWh has one
   real option and it is not 3.8 MWh. */
ok('the drawer offers battery options sized to the opportunity', function () {
  assert(/function fitOptions\b/.test(html), 'nothing computes what fits');
  assert(/fitOptionsHtml\(r\) \+/.test(html),
    'the block is not rendered into the drawer');
  var fn = html.slice(html.indexOf('function fitOptions('));
  fn = fn.slice(0, fn.indexOf('function fitOptionsHtml'));
  /* fitOptions reads vendorsForFit(), which prefers the organisation's own
     records and falls back to the shipped datasheet. Checking both halves
     rather than grepping fitOptions for _orgVendors, which moved. */
  assert(/vendorsForFit\(\)/.test(fn),
    'options are not built from the resolved supplier set');
  var vf = html.slice(html.indexOf('function vendorsForFit'));
  vf = vf.slice(0, vf.indexOf('function fitOptions('));
  assert(/_orgVendors/.test(vf),
    'options are not built from the organisation\'s own supplier records');
  assert(/productsOf\(v\)/.test(fn),
    'the supplier product list is ignored, so every option is a fiction');
});

ok('no product name is hard-coded into the fit LOGIC', function () {
  /* The rule was "ship no catalogue", and it conflated two things. A PRICE
     is confidential and this repository is public, so prices still never
     ship. A published DATASHEET is marketing material the manufacturer
     puts on its own website, and refusing to ship it cost the card its
     product names: a site already sized at 3.3 MWh could only say "no
     product picked yet". The catalogue ships as DATA, in its own module,
     and the logic still knows no brands. */
  var fn = html.slice(html.indexOf('function fitOptions('));
  fn = fn.slice(0, fn.indexOf('function fitOptionsHtml'));
  assert(!/\b(CATL|Gotion|Tesla|Megapack|Sungrow|BYD)\b/.test(fn),
    'a product name is hard-coded into the fit logic');
  assert(/if \(!priced && !prods\.length\) continue/.test(fn),
    'a supplier with nothing on file still produces an option');
});

ok('the shipped catalogue carries specs and never a price', function () {
  var cat = fs.readFileSync(path.join(ROOT, 'omega-bess-catalog.js'), 'utf8');
  var code = cat.replace(/\/\*[\s\S]*?\*\//g, ' ');
  assert(!/dcPerKwh:\s*[0-9]/.test(code) && !/perKwh:\s*[0-9]/.test(code),
    'a price shipped in the catalogue — this repository is public');
  assert(/ESD1280-05P5068/.test(code), 'the catalogue has no products');
  assert(/source:/.test(code) && /asOf:/.test(code),
    'the catalogue does not say where its specs came from or when');
});

ok('an org list beats the shipped one, never the other way round', function () {
  var fn = html.slice(html.indexOf('function vendorsForFit'));
  fn = fn.slice(0, fn.indexOf('function fitOptions('));
  assert(/if \(!any && window\.OmegaBessCatalog\)/.test(fn),
    'the shipped catalogue can override what the organisation configured');
});

ok('a default is labelled as a default, not as a decision', function () {
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  assert(/fromCatalog \?/.test(dh),
    'a catalogue-sourced product is not distinguished from a chosen one');
});

ok('the recommendation is right-sized, not maximised', function () {
  /* "Give me the max" is what was asked for and taking it literally
     produced two containers on an 826 kW circuit — 6.5 hours nobody
     requested, a second foundation, a second set of terminations. One
     3.4 MWh unit gives 4.1 h. The card recommends the configuration
     closest to the default duration; the maximum survives as a note. */
  var fn = html.slice(html.indexOf('function fitOptions(r)'));
  fn = fn.slice(0, fn.indexOf('function mergeOpt'));
  /* The rule now lives in OmegaBessCatalog.fit (scripts/test-catalog-fit.js
     proves it): sized to the TARGET, fewest units first, then closest. A
     3 MWh need is one 3.4 MWh container, not four cabinets. */
  assert(/OmegaBessCatalog\.fit\(prods, pick\.kw, targetKwh/.test(fn),
    'the pick is not sized against the target through the shared fit rule');
  assert(/\(a\.units \|\| 0\) !== \(b\.units \|\| 0\)/.test(fn) && /a\.ratio >= 1 \? a\.ratio - 1/.test(fn),
    'the list is not ordered fewest units first, then closest to the target');
  assert(/biggest/.test(fn),
    'the maximum is no longer computed at all — it is still a real question');
});

ok('the maximum is bounded, and says by what', function () {
  /* The circuit caps kW and does not cap kWh at all, so "the maximum
     battery" has no bound from the wire. Two bounds are used instead and
     both are printed — a maximum is only meaningful beside what limited
     it. Without the unit cap the arithmetic favours the smallest product,
     because many small units always tile closer to a ceiling than one big
     one, and it would recommend thirty cabinets. */
  var fn = html.slice(html.indexOf('function fitOptions(r)'));
  fn = fn.slice(0, fn.indexOf('function mergeOpt'));
  assert(/MAX_FIT_HOURS/.test(fn) && /MAX_FIT_UNITS/.test(fn),
    'the maximum is unbounded');
  assert(/maxUnits: MAX_FIT_UNITS/.test(fn),
    'the unit cap is not handed to the fit rule, so the smallest product could tile its way in');
  assert(/biggest \|\| kMax > biggest\.kwh/.test(fn),
    'the largest configuration is not tracked, so the panel cannot answer '
    + '"how big could this go"');
  var ui = html.slice(html.indexOf('function fitOptionsHtml'));
  ui = ui.slice(0, ui.indexOf('function computeEstimate'));
  assert(/caps power, not energy/.test(ui),
    'the panel does not explain why the wire is not the bound');
  assert(/f\.maxHours/.test(ui) && /f\.maxUnits/.test(ui),
    'the two bounds are applied but never shown, so the maximum looks arbitrary');
});

ok('usable energy is reported beside nominal', function () {
  /* They differ by enough to matter — 2,703 nominal against 2,528 usable on
     one of these — and a revenue case runs on the usable figure. */
  var ui = html.slice(html.indexOf('function fitOptionsHtml'));
  ui = ui.slice(0, ui.indexOf('function computeEstimate'));
  assert(/usableKwh/.test(ui) && /revenue case runs on/.test(ui),
    'usable energy is not distinguished from nominal');
});

ok('a hold can be any whole kW, not a multiple of 25', function () {
  /* step="25" with min="1" made the valid values 1, 26, 51 … so the browser
     refused 944 — the exact figure the panel had just said was available. */
  assert(/id="rKw" type="number" min="1" step="1"/.test(html),
    'the hold field still rejects the number the panel offers');
});

/* ── THE ADDRESS LOOKUP IS NOT AN ENRICHED RECORD ─────────────────────
   enrich() attaches claims and mine to every row a search builds. The
   address lookup builds its own record by hand — no parcel, no ledger rows
   — and has neither. liveClaims read r.claims.length on the first line, so
   searching an address threw inside drawerHtml and the drawer half-drew.
   Address search is the front door of this tool. */
ok('record arrays are read through a guard, never bare', function () {
  /* Comments stripped: the fix is explained in one, and an explanation of a
     bug must not read as the bug. This is the third test in this file to
     learn that lesson. */
  var code = html.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  assert(/function claimsOf\(r\)/.test(code) && /function mineOf\(r\)/.test(code),
    'the guards are gone');
  assert(!/\br\.claims\.length/.test(code),
    'a bare r.claims.length is back — the address lookup will throw again');
  assert(!/\br\.mine\.length/.test(code),
    'a bare r.mine.length is back');
});

ok('the address lookup is normalised the same way every other record is', function () {
  var seg = html.slice(html.indexOf('function showViability'), html.indexOf('function showViability') + 2400);
  assert(/rec = enrich\(rec\)/.test(seg), 'lookup uses the common normalizer');
});

ok('the card names the battery that fits', function () {
  /* It reaches the card through the decision strip now — one surface
     instead of two stacked ones. fitLineHtml was removed rather than left
     as an unused second path to the same fact. */
  assert(/function fitBest\(r\)/.test(html), 'nothing picks a best-fit option');
  assert(!/fitLineHtml/.test(html), 'the superseded card line is back as dead code');
  var src = html.slice(html.indexOf('function fitBest'), html.indexOf('function selectedInstaller'));
  assert(/fitOptions\(r\)/.test(src),
    'the card uses a different source from the drawer, so they can disagree');
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  /* The row is now gated on a SIZE existing rather than on a product being
     loaded — a site with a circuit always has a size, and that size is what
     the rebate and the cost are already computed from. What must never
     appear is a row apologising for missing data: with no circuit there is
     no size and no row at all. */
  assert(/if \(shownKwh\) \{/.test(dh),
    'the battery row is not gated on there being a size to show — a row of '
    + 'apologies down a list of twenty sites is worse than no row');
  assert(!/no supplier pricing on file[\s\S]{0,40}rows\.push/.test(dh),
    'the strip apologises for missing pricing in a data row');
});

ok('the hand-built lookup record still lacks those fields', function () {
  /* If it ever gains them the guards stay anyway, but this is the reason
     they exist and it is worth failing loudly if the shape changes. */
  var rec = html.slice(html.indexOf('id: "addr:" + lat.toFixed(5)'));
  rec = rec.slice(0, rec.indexOf('ST.sel = rec'));
  assert(!/\bclaims:/.test(rec) && !/\bmine:/.test(rec),
    'the lookup record now sets claims/mine — re-check the guards are still needed');
});

/* ── GO / NO-GO ON THE CARD ───────────────────────────────────────────
   A rep scanning twenty cards is making one decision about each: is this
   worth an hour. Everything needed for it was already on the page, spread
   across four sections and a drawer. */
ok('the card carries a decision strip, not another score', function () {
  assert(/function decision\(r\)/.test(html) && /function decisionHtml\(r\)/.test(html),
    'no decision strip');
  assert(/decisionHtml\(r\) \+/.test(html), 'it is not rendered on the card');
  /* Scoped to decision() itself. Helpers live between it and decisionHtml
     now, and a slice that swallows them made "v / 1000" in a money
     formatter read as a score calculation. */
  var fn = html.slice(html.indexOf('function decision(r)'));
  fn = fn.slice(0, fn.indexOf('\n  /* ═'));
  assert(/blockers\s*=\s*\[\]/.test(fn) && /opens\s*=\s*\[\]/.test(fn),
    'it does not separate blockers from open questions');
  assert(!/\bscore\b|\/\s*100\b/.test(fn),
    'the strip computes a score — there is already one, answering a different '
    + 'question, and a single number hides which of five problems a site has');
});

ok('hosting capacity alone is never a hard stop', function () {
  /* It was the one hard stop: "a site nobody can interconnect is not a deal". The figure it stood on is a
     published estimate, and this page read the wrong one (the smaller of ComEd's two sides) and called a
     site with 790 kW of net load capacity a no-go. 2026-12-29, Tommy: "the tool must never auto-declare a
     site No-Go from hosting capacity alone. Hosting capacity is verified manually first." A circuit that
     reads as having nothing left is under review (capStop): what was read, what to check, whom to ask. */
  var fn = html.slice(html.indexOf('function decision(r)'));
  fn = fn.slice(0, fn.indexOf('function nextStep('));
  var blockerPushes = (fn.match(/blockers\.push/g) || []).length;
  assert(blockerPushes === 0,
    'there are ' + blockerPushes + ' kinds of hard stop; hosting capacity alone is never one');
  assert(/stop = capStop\(r\)/.test(fn), 'a circuit with nothing left is not put under review');
  var cs = html.slice(html.indexOf('function capStop(r)'));
  cs = cs.slice(0, cs.indexOf('function verifyMapLink'));
  assert(/oversubscribed/.test(cs), 'an oversubscribed circuit is not called out');
  assert(/Under review/.test(cs) && !/Not this one|No capacity|Nothing to do here/.test(cs.replace(/\/\*[\s\S]*?\*\//g, '')),
    'a circuit with nothing left reads as a no-go');
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  assert(!/"no"/.test(dh.slice(0, dh.indexOf('var head'))), 'the verdict can still be drawn as a no');
  assert(/verifyMapLink\(r\)/.test(dh), 'the verdict does not link the utility\'s own map to verify on');
});

ok('it names the battery and the installer the team actually chose', function () {
  assert(/function selectedInstaller/.test(html), 'the selected installer is not read');
  var fn = html.slice(html.indexOf('function selectedInstaller'));
  fn = fn.slice(0, fn.indexOf('function decision(r)'));
  assert(/_orgInstSel/.test(fn),
    'it does not use the estimator selection, so the card could name a different EPC');
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  assert(/fitBest\(r\)/.test(dh), 'the battery on the strip is not the fitted one');
});

/* ── THE CARD IS FOR THE CUSTOMER ─────────────────────────────────────
   It read "Class 5 — concept screening · phase assumed, not checked". Every
   word true, none of it actionable by a building owner. They are asking
   four things: how big, what it costs, what comes back, what happens next. */
ok('the card answers the four questions a customer actually asks', function () {
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  ['Battery', 'Cost to build', 'Net cost', 'Pays back in', 'Earns']
    .forEach(function (label) {
      assert(dh.indexOf(label) > 0, 'the card does not show "' + label + '"');
    });
  assert(/dcnNext/.test(dh), 'there is no next step');
});

ok('the next step is ONE action, chosen from what is missing', function () {
  var ns = html.slice(html.indexOf('function nextStep'));
  ns = ns.slice(0, ns.indexOf('function decisionHtml'));
  var returns = (ns.match(/return "/g) || []).length;
  assert(returns >= 5, 'the next step does not adapt to what is actually missing');
  assert(!/\bor\b.*\bor\b/.test(ns),
    'a next step offering several options is not a next step');
});

ok('NO state rebate is claimed for a commercial site', function () {
  var dh = html.slice(html.indexOf('function decisionHtml'), html.indexOf('function valueStackHtml'));
  assert(/financial.incentives/.test(dh) && /\.short \|\|/.test(dh), 'show returned incentives and conditions');
  assert(!/VS.incentives|ITC_RATE|rebatePerKwh/.test(dh), 'no browser incentive calculation');
});

ok('the AACE class keeps a plain-English twin', function () {
  assert(/estimateClassPlain/.test(html),
    'the class has no plain-language version, so the card speaks cost engineering');
  assert(/estimateClassPlain \|\| /.test(html),
    'the plain version is not preferred where a person reads it');
});

/* ── THE CARD SHOWS THE SIZE IT PRICED ────────────────────────────────
   The ComEd rebate is $250 per kWh OF THIS BATTERY. A card that printed an
   $826k rebate and no kWh was asking to be trusted on arithmetic it would
   not show — and the battery row only appeared once a supplier product was
   loaded, which is not when the rest of the card starts computing. */
ok('the battery size shows whether or not a product is loaded', function () {
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  assert(!/if \(fit\) \{[\s\S]{0,80}rows\.push\(\["Battery"/.test(dh),
    'the battery row is still behind a product being loaded');
  assert(/est \? est\.kwh : pk\.kwh/.test(dh),
    'with no product it does not fall back to the size everything else uses');
  assert(/no product picked yet/.test(dh),
    'a sized-but-unproducted battery is not distinguished from a real one');
});

ok('the rebate and the shown size come from the same kWh', function () {
  var request = html.slice(html.indexOf('function pricingRequest'), html.indexOf('function computeEstimate'));
  assert(/hours:fit \? fit.hours/.test(request), 'price the selected product duration');
  var dh = html.slice(html.indexOf('function decisionHtml'), html.indexOf('function valueStackHtml'));
  assert(/financial.incentives/.test(dh), 'render incentives from the same server result');
});

ok('the confirmation folds instead of filling the card', function () {
  /* It must be present — a rebate covering the whole project cannot reach a
     customer unchecked — but four lines of conditions on a card scanned
     twenty at a time gets scrolled past, which is worse than folded. */
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  assert(/<details class="dcnFlag"/.test(dh), 'the warning is not collapsible');
  assert(/data-noselect="1"[\s\S]{0,120}<summary/.test(dh),
    'opening the warning would also open the site');
  assert(dh.indexOf('_cardFlag = ""') > 0, 'the flag is not cleared after rendering');
});

/* ── THE CARD AND THE MAP ARE TWO VIEWS OF ONE SITE ───────────────────
   Selecting a card highlighted its pin and left the map where it was, so
   on a list spanning two miles the highlighted pin was often off screen. */
ok('picking a card moves the map to it', function () {
  assert(/function panToSite\(r\)/.test(html), 'nothing pans to a selected site');
  assert(/if \(!fromMap\) panToSite\(r\)/.test(html),
    'select() does not pan, or pans when the click came FROM the map');
});

ok('a programmatic pan does not re-run the viewport search', function () {
  /* "Search as I move" is on by default. Following a card to its pin would
     otherwise rebuild the list under the rep and quite possibly drop the
     card they just clicked — the list is viewport-filtered. */
  /* The handler that searches, not the first on the page: the map has other moveend listeners. */
  var me = html.split('map.on("moveend"').slice(1).map(function (x) { return x.slice(0, 900); })
    .filter(function (x) { return x.indexOf('run(false)') >= 0; })[0];
  assert(me, 'no moveend handler runs the viewport search');
  assert(/if \(_panningToSite\) \{ _panningToSite = false; return; \}/.test(me),
    'a tool-driven pan is treated as the rep moving the map');
  var pt = html.slice(html.indexOf('function panToSite'));
  pt = pt.slice(0, pt.indexOf('function select(id, fromMap)'));
  assert(/setTimeout\(function \(\) \{ _panningToSite = false/.test(pt),
    'the suppression flag can survive a pan that never fires, swallowing '
    + 'the next real move');
});

ok('a site already on screen is left alone', function () {
  /* Yanking the map under somebody who can already see the pin is its own
     annoyance. */
  var pt = html.slice(html.indexOf('function panToSite'));
  pt = pt.slice(0, pt.indexOf('function select(id, fromMap)'));
  assert(/getBounds\(\)\.pad\(-0\.18\)\.contains\(ll\)/.test(pt),
    'it re-centres even when the site is already visible');
  assert(/ST\.view === "list"/.test(pt),
    'it tries to pan a map that is not on screen');
});

ok('the product line is not clipped', function () {
  /* It carries the model number. Clipping it to one line hid exactly the
     thing somebody was looking for, and read as though no product had
     been picked at all. */
  assert(!/\.dcnX\{[^}]*text-overflow:ellipsis/.test(html),
    'the product column still truncates');
  assert(/\.dcnX\{[^}]*overflow-wrap:anywhere/.test(html),
    'the product column cannot wrap');
});

ok('under a megawatt the card says kWh', function () {
  /* "0.8 MWh" against a model called ESD1267-05P760-G reads as a mismatch
     and sends somebody hunting an 800 kWh product that does not exist. */
  var dh = html.slice(html.indexOf('function decisionHtml'));
  dh = dh.slice(0, dh.indexOf('function fitOptionsHtml'));
  assert(/shownKwh < 1000 \?/.test(dh),
    'a sub-megawatt battery is still rounded to MWh');
});

(async function testAsyncPricing() {
  var vm = require('vm'), pending = [], saved = [], currentKw = 500, isSaved = true;
  var user = {uid:'fixture-user', getIdToken:function(){return Promise.resolve('fixture-token');}};
  var auth = {currentUser:user}, firebase = {auth:function(){return auth;}};
  var host = {innerHTML:'', getAttribute:function(){return 'site:fixture';}};
  var ctx = {window:{firebase:firebase, OmegaSiteSaves:{
      isSaved:function(){return isSaved;},
      patch:function(id, fields, cb){saved.push({id:id, fields:fields});cb(null, fields);}
    }}, firebase:firebase, ORG:'tenant.example', ST:{sel:null},
    _estimates:{}, COST_IN:'estimate', ASSUMED_KW:1000, ASSUMED_HOURS:4,
    document:{getElementById:function(){return host;}},
    sizePick:function(){return {kw:currentKw,hours:4};}, fitBest:function(){return {hours:6};},
    render:function(){}, openDrawer:function(){}, renderCostBack:function(){}, esc:String,
    fetch:function(url,options){return new Promise(function(resolve){pending.push({url:url,options:options,resolve:resolve});});}
  };
  vm.createContext(ctx);
  var start = html.indexOf('  var _priceRequests = {}');
  var end = html.indexOf('  /* The old route,', start);
  assert(start >= 0 && end > start, 'async pricing functions are present');
  ctx.utilityName = function () { return 'ComEd'; };
  var hk = html.indexOf('  function hookupOf(r)'); vm.runInContext(html.slice(hk, html.indexOf('  function setHookup(', hk)), ctx);
  vm.runInContext(html.slice(start,end),ctx);
  /* the utility goes as its NAME (2027-01-01: the whole record was sent and read back as "object Object") */
  assert.strictEqual(ctx.pricingRequest({id:'a',utility:{name:'PSE&G',confident:true}}).site.utility,'PSE&G');
  assert.strictEqual(ctx.pricingRequest({id:'a',utility:{name:'PSE&G',confident:false}}).site.utilityUnsure,true);
  assert.strictEqual(ctx.pricingRequest({id:'a',feederId:'F1'}).site.utility,'ComEd');
  assert.strictEqual(ctx.pricingRequest({id:'a',hookup:{meter:'BTM',hostPeakKw:'320'}}).site.hostPeakKw,320);
  var site = {id:'site:fixture',addr:'Fixture',feederId:'feeder',approx:false};
  function response(kw){return {total:{lo:90,base:100,hi:120}, accuracy:{aace:5},
    estimateClass:'Class 5',kw:kw,kwh:kw*6,hours:6,financial:{netCostUsd:75}};}
  function resolve(index,body,ok){pending[index].resolve({ok:ok !== false,json:function(){return Promise.resolve(body);}});}
  var first = ctx.priceInPlace(site);
  assert.strictEqual(ctx.priceInPlace(site),first,'duplicate requests share the same promise');
  await Promise.resolve();
  assert.strictEqual(pending.length,1);
  assert.strictEqual(pending[0].url,'/api/price-site');
  assert.strictEqual(pending[0].options.headers.Authorization,'Bearer fixture-token');
  assert.strictEqual(JSON.parse(pending[0].options.body).hours,6,'selected product duration reaches server');
  resolve(0,response(500));
  var estimate = await first;
  assert.strictEqual(ctx._estimates[site.id],estimate);
  assert.strictEqual(saved.length,1);
  assert.strictEqual(saved[0].fields.estimate.financial.netCostUsd,75,'financial response persists unchanged');
  var stale = ctx.priceInPlace(site);
  await Promise.resolve(); currentKw = 750; resolve(1,response(500));
  assert.strictEqual(await stale,null,'size changes discard late responses');
  assert.strictEqual(saved.length,1,'stale responses are not persisted');
  assert.strictEqual(ctx._priceRequests[site.id],undefined,'stale request does not block retries');
  isSaved = false;
  var unsaved = ctx.priceInPlace(site); await Promise.resolve(); resolve(2,response(750)); await unsaved;
  assert.strictEqual(saved.length,1,'unsaved sites are not created implicitly');
  var denied = ctx.priceInPlace(site); await Promise.resolve(); resolve(3,{error:'Access denied'},false);
  assert.strictEqual(await denied,null);
  assert.strictEqual(ctx._estimates[site.id],undefined,'denied pricing clears old totals');
  assert(/Access denied/.test(host.innerHTML));
  auth.currentUser = null;
  assert.strictEqual(await ctx.priceInPlace(site),null);
  assert.strictEqual(pending.length,4,'signed-out pricing never calls endpoint');
  auth.currentUser = user;
  var changedOrg = ctx.priceInPlace(site); await Promise.resolve(); ctx.ORG='other.example';
  resolve(4,response(750));
  assert.strictEqual(await changedOrg,null,'org changes discard in-flight pricing');
  console.log('  ✓ actual async pricing: bearer auth, dedupe, saved response, stale-size rejection, failures and org changes');
})().catch(function(e){fails++;console.error(e);}).then(function(){
  console.log(fails ? '\n' + fails + ' failed' : '\nall passed');
  process.exit(fails ? 1 : 0);
});
