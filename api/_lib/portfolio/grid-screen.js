/* ═══════════════════════════════════════════════════════════════════════════
   api/_lib/portfolio/grid-screen.js — the Grid Atlas screen of a portfolio
   site, from public data, for the diligence
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   (screen.js beside this is the customer portfolio's BESS screening
   disposition; this is a different thing and keeps its own name.)

   What a site's diligence learns from public data before anybody calls the
   utility or a carrier (2026-10-25, "Screen with Grid Atlas"), read through
   the platform's OWN server code, never a second copy of it:
     /api/grid-atlas         the point (geocoded from the address) and the
                             nearest substation, its kV and distance
     /api/network-proximity  fiber at the point (FCC BDC, keyed: carrier
                             names need FCC_BB_KEY), the carrier hotel
                             (PeeringDB, the nearest facility with 100+
                             networks) and the lateral estimate
     /api/hosting-capacity   the serving utility by territory and, where the
                             utility publishes it (ComEd and the registry's
                             others), the circuit's load hosting figure
     api/_lib/utility-rates  the utility by ZIP, only when the territory
                             answer has none and the ZIP is not a fallback
   The door invokes the three handlers in-process with the caller's own
   request headers, the way api/portfolio-enrich.js does, so every one of
   them runs its own sign-in and plan gate. Nothing here reads the three
   geodataviewer fiber layers docs/FIBER-AUDIT.md calls fabricated (no
   server endpoint does), nor a licensed vendor's geometry.

   ONE site in TWO phases, because api/site-crm.js has 60 seconds a call and
   the grid (≤ ~38 s on its OSM path) and the network (≤ ~34 s) together can
   exceed it: phase 'grid' locates the site and reads the substation;
   phase 'network' reads fiber and hosting at the point, in parallel. A
   many-site screen is a job (the register's site_jobs), one phase a step,
   resumable; the FCC lookups are counted against the deployment's daily
   allowance (FCC_DAILY_CAP, the FCC's 100 a day an IP, with room).

   The answer is diligence.screen; diligence.js change('screen') moves the
   power, interconnection and fiber gates to SCREENED on it (never to
   confirmed, never past a person's own state). A value that did not come
   back is null and said, never a zero: an empty carrier list with the key
   unset is "carrier names need the FCC key", not "no fiber".
   ═══════════════════════════════════════════════════════════════════════════ */
'use strict';
var U = require('../utility-rates');
var ISO = require('../../../omega-iso-market.js');   /* the ONE market resolver */

var VERSION = 1, KM_MI = 0.621371, FCC_DAILY_CAP = 90;
var TIMEOUT = { grid: 45000, network: 40000, hosting: 25000 };
var PRECISE = ['exact', 'street'];

function num(v) { return v == null || v === '' || !isFinite(Number(v)) ? null : Number(v); }
function round(n, dp) { if (n == null || !isFinite(n)) return null; var f = Math.pow(10, dp || 0); return Math.round(n * f) / f; }
function str(v, n) { return v == null ? null : (String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 160) || null); }

/* Call one of the platform's own handlers in-process, with a deadline (the
   pattern of api/portfolio-enrich.js). Never throws: a failure is an answer. */
function invoke(handler, req, timeoutMs) {
  return new Promise(function (resolve) {
    var settled = false, status = 200, timer = setTimeout(function () { done({ error: 'timed out' }, 504); }, timeoutMs);
    function done(body, code) { if (settled) return; settled = true; clearTimeout(timer); resolve({ status: code || status, body: body || {} }); }
    var res = { headersSent: false, setHeader: function () {}, status: function (n) { status = n; return res; }, json: function (b) { res.headersSent = true; done(b); return res; }, end: function () { done({}); } };
    try { Promise.resolve(handler(req, res)).catch(function (e) { done({ error: String(e && e.message || e).slice(0, 200) }, e && e.status || 502); }); }
    catch (e) { done({ error: String(e && e.message || e).slice(0, 200) }, e && e.status || 502); }
  });
}

/* Where the site is, as the grid atlas is asked: coordinates when the
   record has them, else the address with its city, state and ZIP. */
function locationOf(site) {
  site = site || {};
  var lat = num(site.lat != null ? site.lat : site.latitude), lng = num(site.lng != null ? site.lng : site.longitude);
  if (lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) return { lat: lat, lng: lng };
  var a = site.address && typeof site.address === 'object' ? site.address : { street: typeof site.address === 'string' ? site.address : null };
  var street = a.street || a.line1 || null, city = a.city || site.city || null, state = a.state || site.state || null, zip = a.zip || site.zip || null;
  var line = [street, city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (!street || !(city || zip)) return { error: 'No street address with a city or ZIP on the record to locate the site' };
  return { address: line.slice(0, 300) };
}

/* ── the three answers, mapped (pure) ──────────────────────────────────── */
function fromAtlas(r) {
  var b = r && r.body || {}, ok = r && r.status === 200 && num(b.lat) != null && num(b.lng) != null;
  if (!ok) return { ok: false, error: b.error ? str(b.error, 200) : 'the grid atlas did not answer (' + (r ? r.status : 'no reply') + ')' };
  var g = b.geocode || null, precision = g ? str(g.precision, 20) : 'coordinates';
  var located = { lat: round(num(b.lat), 6), lng: round(num(b.lng), 6), precision: precision, resolvedAddress: str(b.resolvedAddress, 300), note: g && g.note ? str(g.note, 200) : null,
    usable: !g || PRECISE.indexOf(precision) >= 0, approximate: !!g && PRECISE.indexOf(precision) < 0 };
  var s = Array.isArray(b.substations) && b.substations.length ? b.substations[0] : null;
  return { ok: true, located: located,
    power: s ? { substation: str(s.name, 120) || 'Unnamed substation', kv: num(s.voltageKv), distanceMi: num(s.distanceKm) == null ? null : round(num(s.distanceKm) * KM_MI, 1), owner: str(s.owner, 120) } : null,
    source: b.sources && b.sources.substations ? str(b.sources.substations, 160) : 'Grid Atlas' };
}
function fromNetwork(r) {
  var b = r && r.body || {};
  if (!(r && r.status === 200)) return { ok: false, error: b.error ? str(b.error, 200) : 'the network check did not answer (' + (r ? r.status : 'no reply') + ')' };
  var fcc = b.fcc || {}, st = String(fcc.status || ''), provs = Array.isArray(fcc.providers) ? fcc.providers : [];
  var read = st === 'ok' || st === 'empty', carriers = [];
  provs.forEach(function (p) { var n = str(p && p.name, 80); if (n && carriers.indexOf(n) < 0) carriers.push(n); });
  /* The keyless BDC road names carriers but carries no advertised speeds
     (every down/up is null). 1 Gbps symmetric is then NOT READ — null,
     never a false "no". A read with no fiber providers at all stays an
     honest false: nothing is offered. */
  var speedsRead = provs.some(function (p) { return num(p.down) != null || num(p.up) != null; });
  var sym = !read ? null : provs.length === 0 ? false : speedsRead ? provs.some(function (p) { return num(p.down) >= 1000 && num(p.up) >= 1000; }) : null;
  var why = st === 'skipped' ? 'carrier names need the FCC key' : st === 'failed' ? 'carrier names not read: ' + String(fcc.note || 'the FCC lookup failed').replace(/^not checked\s*[—-]\s*/, '') : null;
  var fac = b.facilities || {}, hotel = fac.nearestMajor || null, lat = b.fiber && b.fiber.lateral;
  /* the nearest MAPPED route from the published inventory (2026-11-11,
     Chandler OK: a wholesale route 1 km from the pin never reached the
     diligence report). routes[] is distance-sorted; proximity only —
     never serviceability, and the words downstream say so. */
  var pfb = b.publicFiber || {}, pr = (Array.isArray(pfb.routes) && pfb.routes[0]) || null;
  return { ok: true, fiber: {
    route: pr ? { operator: str(pr.operator || pr.name, 80), mi: round(num(pr.mapped_distance_m) / 1609.344, 2), status: str(pr.operational_status, 60) } : null,
    routesIn25km: pfb.counts_in_radius ? num(pfb.counts_in_radius.routes) : null,
    carriers: read ? carriers : [], carriersRead: read, carriersStatus: read ? 'read' : st === 'skipped' ? 'needs-key' : st === 'failed' ? 'failed' : 'unknown', carriersNote: why,
    symmetric1g: sym, symmetricCount: sym == null ? null : provs.filter(function (p) { return num(p.down) >= 1000 && num(p.up) >= 1000; }).length,
    lateralMi: lat ? num(lat.mi) : null, lateralTo: lat ? str(lat.to, 160) : null,
    carrierHotel: hotel ? str(hotel.name, 120) : null, carrierHotelMi: hotel ? round(num(hotel.mi), 1) : null,
    verdict: b.fiber && b.fiber.verdict ? str(b.fiber.verdict, 20) : null },
    sources: { fcc: read ? 'FCC broadband data (BDC)' : null, peeringdb: fac.status === 'ok' || hotel ? 'PeeringDB' : null } };
}
/* THE UTILITY'S ANSWER AT THE POINT. The door (api/hosting-capacity.js
   compose) answers { coverage, utility, source, circuits[], best: <an INDEX
   into circuits>, body, verdict, verify, note, territory }. Until 2026-12-10
   this read `best` as the circuit itself, which only a test fixture ever
   was: on the real door the figure was never taken, so a screened site
   never carried its utility's hosting capacity into the assessment or the
   report (Tommy, 2026-12-10: "i want to make sure this data all gets
   reflected into the IRR tool for solela when we run reports and screening
   ... this data is all very important").
   Every side the utility publishes is kept (load, generation, storage), a
   range as the utility's own range, its restrictions as notes, and whether
   the figure is the utility's own feed at this point. Where no figure is
   read the record says so and says to verify with the utility: a utility
   named off a territory map is not a feed. Nothing is estimated. */
function bestOf(b) {
  if (b.best && typeof b.best === 'object') return b.best;
  var i = typeof b.best === 'number' ? b.best : null, cc = Array.isArray(b.circuits) ? b.circuits : [];
  return i != null && cc[i] && typeof cc[i] === 'object' ? cc[i] : null;
}
/* MANY CIRCUITS AT ONE POINT (2026-12-29, 6100 S King Dr: ComEd publishes
   twelve). The door ranks them for the side it is asked about, so `best` of a
   load question is the circuit with the most LOAD and says nothing true about
   a battery (there: 950 kW of load, 0 kW for storage, beside a circuit with
   560). These are the ONE way a circuit is picked for a side: the screen
   below and the feasibility study (api/site-catalog.js) both use them. */
function ckt(v) { return String(str(v, 80) || '').toUpperCase().replace(/\s+/g, ''); }
function picked(resp, i) { return { status: resp.status, body: Object.assign({}, resp.body, { best: i }) }; }
/* the door's answer with `best` moved to the circuit named, when the utility
   publishes that circuit at the point; else the answer as it came */
function circuitFor(resp, id) {
  var b = resp && resp.body, cc = b && Array.isArray(b.circuits) ? b.circuits : [], want = ckt(id), i;
  if (!want || !b || b.coverage !== 'read') return { resp: resp, count: cc.length, card: want ? 'not-published' : '' };
  for (i = 0; i < cc.length; i++) if (cc[i] && (ckt(cc[i].id) === want || ckt(cc[i].name) === want)) return { resp: picked(resp, i), count: cc.length, card: 'used' };
  return { resp: resp, count: cc.length, card: cc.length ? 'not-published' : '' };
}
/* the answer with `best` moved to the circuit with the most of one side */
function mostOf(resp, field) {
  var b = resp && resp.body, cc = b && Array.isArray(b.circuits) ? b.circuits : [], at = -1, i, k;
  if (!b || b.coverage !== 'read') return resp;
  for (i = 0; i < cc.length; i++) { k = cc[i] ? num(cc[i][field]) : null; if (k != null && (at < 0 || k > num(cc[at][field]))) at = i; }
  return at < 0 ? resp : picked(resp, at);
}
/* the load side's answer read for a battery, when the storage side did not
   answer: the circuit named, else the one with the most for storage */
function batteryCircuit(resp, id) {
  var p = circuitFor(resp, id);
  return p.card === 'used' ? p : { resp: mostOf(resp, 'storageKw'), count: p.count, card: p.card };
}
/* The screen's one hosting record from the two questions. The load figure is
   the load circuit's; what a battery can use (storage, generation, the queue)
   is the battery circuit's, and each keeps its circuit's name. Where one
   question is not answered its side is found among the circuits the other one
   read. `sidesApart` marks a record made this way (hostingCurrent). */
function hostingOf(rLoad, rStor) {
  function got(x) { return x.ok && x.hosting.coverage === 'read'; }
  var L = fromHosting(rLoad), S = fromHosting(rStor), base, src;
  if (!got(L) && !got(S)) return L.ok ? L : S.ok ? S : L;
  if (!got(L)) L = fromHosting(mostOf(rStor, 'loadKw'));
  else if (!got(S)) S = fromHosting(batteryCircuit(rLoad).resp);
  src = got(fromHosting(rStor)) ? rStor : rLoad;
  /* a utility that publishes no load figure: the record is the battery's circuit, whole */
  base = L.hosting.loadKw != null ? L : S;
  var h = Object.assign({}, base.hosting), s = S.hosting;
  h.genKw = s.genKw; h.storageKw = s.storageKw;
  h.storageCircuit = s.circuit; h.storageSubstation = s.substation; h.storageQueuedKw = s.queuedKw; h.storageQueueNetted = s.queueNetted;
  if (base !== S && ckt(s.circuit) !== ckt(h.circuit)) h.notes = h.notes.concat(s.notes.filter(function (n) { return h.notes.indexOf(n) < 0; })).slice(0, 4);
  h.circuitsAt = Array.isArray(src.body.circuits) ? src.body.circuits.length : null;
  h.sidesApart = true;
  return { ok: true, utility: base.utility || S.utility || L.utility, hosting: h };
}
function fromHosting(r) {
  var b = r && r.body || {};
  if (!(r && r.status === 200)) return { ok: false, error: b.error ? str(b.error, 200) : 'the hosting check did not answer (' + (r ? r.status : 'no reply') + ')' };
  var u = b.utility || null, c = bestOf(b), src = b.source || {}, t = b.territory || {}, vf = b.verify || null;
  var loadKw = c ? num(c.loadKw) : null, genKw = c ? num(c.genKw) : null, storageKw = c ? num(c.storageKw) : null, pub = c ? num(c.publishedKw) : null;
  /* a one-sided source says which side its figure is (basis) */
  if (c && pub != null) {
    if (loadKw == null && c.basis === 'load') loadKw = pub;
    if (genKw == null && c.basis === 'gen') genKw = pub;
    if (storageKw == null && c.basis === 'storage') storageKw = pub;
  }
  var read = b.coverage === 'read' && !!c && (loadKw != null || genKw != null || storageKw != null || pub != null);
  var link = vf && /^https:\/\/[^\s"'<>]+$/i.test(String(vf.viewerUrl || '')) ? { url: String(vf.viewerUrl).slice(0, 300), label: str(vf.label, 120) } : null;
  var confident = t.confident === true;
  var others = (Array.isArray(t.candidates) ? t.candidates : []).filter(function (x) { return x && !x.weak && !x.unassigned && (x.display || x.name) && !(u && (x.display || x.name) === u.display); })
    .map(function (x) { return str(x.display || x.name, 80); }).slice(0, 4);
  var hosting;
  if (read) {
    var band = c.band && (num(c.band.minKw) != null || num(c.band.maxKw) != null) ? { loKw: num(c.band.minKw), hiKw: num(c.band.maxKw), text: str(c.band.text, 80) } : null;
    hosting = { coverage: 'read', loadKw: loadKw, genKw: genKw, storageKw: storageKw, publishedKw: pub, side: str(c.basis, 20), queuedKw: num(c.queuedKw), queueNetted: c.queueNetted === true,
      band: band, circuit: str(c.id || c.name, 80), substation: str(c.substation, 120), kv: num(c.kv), distanceM: num(src.distanceM != null ? src.distanceM : c.distanceM),
      addressResolved: src.addressResolved === true, grain: str(src.grain, 60), basis: str(c.basis, 160), refreshed: str(src.refreshed || c.refreshed, 40),
      notes: (Array.isArray(c.notes) ? c.notes : []).map(function (n) { return str(n, 240); }).filter(Boolean).slice(0, 4),
      source: src.label ? str(src.label, 160) : null, direct: true, confident: confident, others: others, link: link,
      /* the utility's own feed, but a figure is not a will-serve letter; where
         the territory maps name more than one utility here the bill settles it */
      verify: confident ? null : 'More than one utility is mapped at this point' + (others.length ? ' (' + others.join(', ') + ')' : '') + ': confirm the serving utility with a bill.' };
  } else {
    var who = u && (u.display || u.key) ? str(u.display || u.key, 120) : null;
    hosting = { coverage: str(b.coverage, 40) || 'unknown', note: str(b.note, 300), direct: false, confident: confident, others: others, link: link,
      verify: 'Verify with ' + (who || 'the utility') + ': no hosting capacity figure was read from the utility’s own feed at this point.' };
  }
  return { ok: true,
    utility: u && (u.display || u.key) ? { name: str(u.display || u.key, 120), key: str(u.key, 40), eiaId: str(u.eiaId, 12), basis: 'territory' } : null,
    hosting: hosting };
}
/* A screen taken before 2026-12-10 kept no hosting figure even where the
   utility publishes one (the reader above was wrong), so it is not fresh:
   the next run reads it again. So is one read before 2026-12-29, whose
   storage figure could be another circuit's (hostingOf above). */
function hostingCurrent(sc) { var h = sc && sc.hosting; return !h || (typeof h.direct === 'boolean' && (h.coverage !== 'read' || h.sidesApart === true)); }
/* the utility by ZIP, only when the rate book truly knows the ZIP */
function utilityByZip(zip) {
  var z = String(zip || '').replace(/\D/g, '').slice(0, 5);
  if (z.length < 3) return null;
  var rec = U.lookup(z);
  if (!rec || rec._default || rec._fallback || String(rec.key || '').indexOf('state:') === 0) return null;
  return { name: str(rec.name, 120), key: str(rec.key, 40), eiaId: null, basis: 'zip' };
}
/* a handed-in call that throws or rejects is an answer too, never an escape */
function safe(fn, body) {
  return new Promise(function (resolve) {
    try { Promise.resolve(fn(body)).then(resolve, function (e) { resolve({ status: e && e.status || 502, body: { error: String(e && e.message || e).slice(0, 200) } }); }); }
    catch (e) { resolve({ status: e && e.status || 502, body: { error: String(e && e.message || e).slice(0, 200) } }); }
  });
}
function zipOf(site) { var a = site && site.address && typeof site.address === 'object' ? site.address : {}; return a.zip || (site && site.zip) || null; }
function stateOf(site) { var a = site && site.address && typeof site.address === 'object' ? site.address : {}; return a.state || (site && site.state) || null; }

/* ── one phase of one site (the door's job step) ───────────────────────────
   deps: { atlas(body), network(body), hosting(body) } → Promise<{status,
   body}> (the door binds each to its handler through invoke() with the
   caller's headers), fcc: { keySet, left } (the deployment's own key and
   what is left of today's allowance), now. prior: the screen in progress.
   Answers { screen, phase, done }. */
function step(site, prior, deps, opts) {
  opts = opts || {}; deps = deps || {};
  var now = opts.now || null, s = prior && typeof prior === 'object' ? JSON.parse(JSON.stringify(prior)) : { v: VERSION, phase: null, startedAt: now, notes: [], errors: [], sources: {} };
  s.notes = s.notes || []; s.errors = s.errors || []; s.sources = s.sources || {};
  if (!s.phase) {
    var loc = locationOf(site);
    if (loc.error) { s.errors.push({ source: 'location', message: loc.error }); s.phase = 'done'; s.at = now; return Promise.resolve({ screen: finish(s, site), phase: 'grid', done: true }); }
    return safe(deps.atlas, loc.lat != null ? { lat: loc.lat, lng: loc.lng, radiusKm: 25 } : { address: loc.address, radiusKm: 25 }).then(function (r) {
      var a = fromAtlas(r);
      if (!a.ok) { s.errors.push({ source: 'grid-atlas', message: a.error }); s.phase = 'done'; s.at = now; return { screen: finish(s, site), phase: 'grid', done: true }; }
      s.located = a.located; s.power = a.power; s.sources.substations = a.source;
      if (a.located.approximate) s.notes.push('The address matched only approximately (' + a.located.precision + '): ' + (a.located.note || 'confirm the point') + '. Nothing is screened on it.');
      if (!a.power) s.notes.push('No substation within the atlas’s search radius');
      s.phase = a.located.usable ? 'grid' : 'done';
      if (!a.located.usable) s.at = now;
      return { screen: s.phase === 'done' ? finish(s, site) : s, phase: 'grid', done: s.phase === 'done' };
    });
  }
  if (s.phase === 'grid') {
    var pt = { lat: s.located.lat, lng: s.located.lng }, fcc = deps.fcc || {}, spendFcc = !!fcc.keySet, overBudget = spendFcc && !(num(fcc.left) > 0);
    var net = overBudget ? Promise.resolve({ status: 0, body: { error: 'skipped' } }) : safe(deps.network, pt);
    var host = safe(deps.hosting, { lat: pt.lat, lng: pt.lng, mode: 'load', unit: { kw: num(opts.unitKw) > 0 ? num(opts.unitKw) : 75, kwh: 0, name: 'Compute load' } });
    /* and the battery's side, a question of its own: the door ranks the circuits at a point for the side it is asked about */
    var stor = safe(deps.hosting, { lat: pt.lat, lng: pt.lng, mode: 'storage' });
    return Promise.all([net, host, stor]).then(function (rr) {
      var n = overBudget ? null : fromNetwork(rr[0]), h = hostingOf(rr[1], rr[2]);
      if (overBudget) { s.fiber = { carriers: [], carriersRead: false, carriersStatus: 'limit', carriersNote: 'the FCC lookups for today are used up: carrier names on the next run', symmetric1g: null, lateralMi: null, carrierHotel: null, carrierHotelMi: null }; }
      else if (n.ok) { s.fiber = n.fiber; if (n.sources.fcc) s.sources.fcc = n.sources.fcc; if (n.sources.peeringdb) s.sources.peeringdb = n.sources.peeringdb; s.fccSpent = spendFcc; }
      else s.errors.push({ source: 'network-proximity', message: n.error });
      if (h.ok) { s.hosting = h.hosting; if (h.utility) s.utility = h.utility; if (h.hosting.coverage === 'read' && h.hosting.source) s.sources.hosting = h.hosting.source; }
      else s.errors.push({ source: 'hosting-capacity', message: h.error });
      if (!s.utility) { var z = utilityByZip(zipOf(site)); if (z) { s.utility = z; s.sources.utility = 'the rate book, by ZIP'; } }
      else s.sources.utility = s.utility.basis === 'territory' ? 'the utility territory at the point' : s.sources.utility;
      s.phase = 'done'; s.at = now;
      return { screen: finish(s, site), phase: 'network', done: true };
    });
  }
  return Promise.resolve({ screen: finish(s, site), phase: 'done', done: true });
}
/* the record as diligence.js keeps it */
function finish(s, site) {
  var sources = s.sources || {}, utility = s.utility || null;
  if (!utility) { utility = utilityByZip(zipOf(site)); if (utility) sources.utility = 'the rate book, by ZIP'; }
  /* the wholesale market the site is in: the serving utility's membership
     first, the state's default second, splits said — the ONE resolver
     (omega-iso-market.js). The resolution is stored; the market's RULES
     are derived at read time so they never age inside a record. */
  var mkt = ISO.resolve({ state: stateOf(site), utility: utility && utility.name });
  return { v: VERSION, at: s.at || null, startedAt: s.startedAt || null, located: s.located || null, power: s.power || null,
    fiber: s.fiber || null, hosting: s.hosting || null, utility: utility,
    market: mkt.iso ? { iso: mkt.iso, label: mkt.label, basis: mkt.basis, split: mkt.split, words: mkt.words } : null,
    sources: sources, notes: (s.notes || []).slice(0, 10), errors: (s.errors || []).slice(0, 10), fccSpent: s.fccSpent === true, complete: s.phase === 'done' };
}
/* run both phases (a single site, or a test): the door's job steps instead */
function run(site, deps, opts) {
  return step(site, null, deps, opts).then(function (a) { return a.done ? a.screen : step(site, a.screen, deps, opts).then(function (b) { return b.screen; }); });
}

module.exports = { VERSION: VERSION, FCC_DAILY_CAP: FCC_DAILY_CAP, TIMEOUT: TIMEOUT, invoke: invoke, locationOf: locationOf, fromAtlas: fromAtlas, fromNetwork: fromNetwork, fromHosting: fromHosting, hostingOf: hostingOf, circuitFor: circuitFor, batteryCircuit: batteryCircuit, hostingCurrent: hostingCurrent,
  utilityByZip: utilityByZip, step: step, run: run, finish: finish };
