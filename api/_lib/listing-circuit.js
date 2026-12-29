/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   THE UTILITY'S ANSWER FOR ONE LISTING, KEPT WITH THE LISTING.

   Illinois listings get their circuit from a background pass over ComEd's
   map (circuit-attribution.js). No other utility's terms allow that: the
   registry (hosting-sources.js, each entry's termsNote) holds them to single
   lookups a person asks for. So outside ComEd a listing is read when a person
   OPENS it: api/site-catalog.js `circuit` asks the national door
   (api/hosting-capacity.js run(), in-process, under the door's own gate) for
   that one point, and what came back is kept here, beside the catalogue, so
   the listing's pin, card, search and export carry the utility, the circuit
   and what is left on it for everybody in the workspace afterwards.

   A reading is NOT written into the catalogue: a publish rewrites every page
   of a set, and two people opening two listings would race. It lives in a few
   small documents next to it (toolData/{org}/tools/sitefinderReads[__set]_N,
   by a hash of the listing id) and is laid over the rows as they are read.
   A row the ComEd pass attributed keeps ComEd's answer; a reading taken at
   another position than the row now has (a re-import moved the pin) is not
   applied.

   THE BACKGROUND PASS (2026-12-09, Tommy: "the blue dots have no circuit
   read yet, that needs to be fixed ... to reflect the real time data ... for
   how much load capacity is there"). Where every wired utility of a state
   is on BULK below, the scheduled worker reads that state's listings the
   same way, a few a tick, so the dots carry their kW without anybody opening
   them (api/site-catalog.js readListings). BULK is an allowlist, by registry
   key. Its first seven publish these layers as open public services with no
   stated bar on automated reads. Ohio, Michigan and North Carolina were added
   on the owner's word the day they were wired (2026-12-09, Tommy, told that
   none of those maps states a rule on automated reads, that each is marked
   for legal review in the registry and that Duke's website terms forbid
   robots: "add it all"); the registry's `terms: 'review'` on each still
   stands. I&M's entry covers Michigan and Indiana, so Indiana's listings are
   asked too: I&M maps Michigan only, so an Indiana listing is named and reads
   no published circuit. A utility whose terms forbid bulk extraction on their
   face is never on it (Ameren Illinois, SCE, SDG&E), and ComEd keeps its own
   pass. A reading older than REFRESH_DAYS is taken again.

   Never kept: an answer the utility's map did not give (unreachable), one
   whose territory was a rough guess, one with a side that did not answer,
   and any utility whose terms forbid storing its figures (the registry's
   `cache: false`, SDG&E).

   Pure apart from load() and save(), which take the Firestore handle. */
'use strict';
var HS = require('./hosting-sources');

/* SHARDS was 8 until 2026-12-09: 8 x 1,800 is 14,400 readings a set, and Ohio is 15,160
   listings, so its read would have dropped its oldest readings and asked for them again
   for ever. 16 holds 28,800. A reading kept under the old count stays where it is and is
   still read (load reads every document and the newer copy wins). */
/* MAX_PER_SHARD was 1,800 until 2026-12-10: 1,800 full readings are just over the 1 MiB a document holds. 16 x 1,500 is
   24,000 readings a set, and with an even hash Ohio is about 950 a document. */
var KIND = 'sitefinder-circuit-reads', SHARDS = 16, MAX_PER_SHARD = 1500, VERSION = 1;
/* A Firestore document holds 1 MiB. A document is kept under this many bytes of readings whatever the count: a write past
   the limit is refused whole, and one refused document would stop a set's pass for good. */
var MAX_DOC_BYTES = 960000;
/* The registry a reading was taken under, kept on it (`hs`): a "no published capacity"
   answer is only as good as the registry that gave it. */
var REG = String(HS.VERSION || '').replace(/^hosting-sources-/, '').slice(0, 16);
var BULK = ['pepco', 'delmarva', 'potomac-edison', 'pseg', 'jcpl', 'ace', 'reco',
  /* SMECO, switched on and put here on the owner's word the same day ("Yes, switch SMECO on"): solar only, its October 2024 map */ 'smeco',
  /* BGE, PECO and Dominion, wired and put here on the owner's word the same day (2026-12-10, Tommy: "dont need permission
     just do lookups ... get the data put it into the tool and basically just recreate it"). Each entry's termsNote
     quotes the utility's own terms; legal sign-off is still owed. One point lookup per listing, as every utility here. */
  'bge', 'peco', 'dominion',
  /* Ohio */ 'ohio-edison', 'cei', 'toledo-edison', 'aep-ohio', 'duke-ohio', 'aes-ohio',
  /* Michigan (and I&M's Indiana) */ 'im', 'consumers', 'dte',
  /* North Carolina */ 'duke-carolinas', 'duke-progress'], REFRESH_DAYS = 30, RETRY_DAYS = 1;
/* What the background pass writes for a listing whose utility's map did not
   answer: that it was asked, so the pass moves on to the next listing and
   comes back in RETRY_DAYS. It is never laid over the row: the listing
   still reads "not read yet", which is the truth. */
var MISSED = 'unreachable';
function missed(lat, lon, at) {
  return { v: VERSION, at: at || new Date().toISOString(), lat: r4(lat), lon: r4(lon), coverage: MISSED, utility: '', utilityKey: '', eiaId: '', confident: false, others: 0, circuit: null };
}

function docId(set, n) { return READS.docId(set, n); }
/* THE HASH MUST BE EXACT (2026-12-10, Tommy: "i dont see the wv data yet"). This was
   `(h * 16777619) >>> 0`: a product past 2^53 loses its low bits in a JavaScript number, so
   the hash's low bits were mostly zero and `% 16` sent a third of every set to document 0, a
   third to document 8 and most of the rest to 4 and 12. Ohio's 15,161 listings put 3,414 in
   one document of 1,800: 4,832 readings were dropped as fast as they were kept, the set
   never finished, and the pass, which walks the sets in order, never reached Pennsylvania,
   Tennessee, Virginia or West Virginia. Math.imul is the 32-bit product. A reading kept
   under the old hash stays where it is and is still read (load reads every document, the
   newer copy wins); it moves to its own document the next time it is kept. */
function shard(id) {
  var h = 2166136261, s = String(id), i;
  for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h % SHARDS;
}
function str(v, n) { return v == null ? '' : String(v).slice(0, n); }
function kw(v) { var x = Number(v); return v == null || v === '' || !isFinite(x) ? null : Math.round(x); }
function https(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u).slice(0, 300) : ''; }
function r4(v) { return Math.round(Number(v) * 1e4) / 1e4; }

/* The states the background pass reads: every state the registry knows where no
   wired utility is off BULK. That is a state whose wired maps are all on the
   list, AND a state where no utility's map is wired at all (2026-12-09, Tommy:
   "all of pjm should have that hosting capacity map information so that the
   energy cards are active and accurate"). In such a state the door reads no
   utility's map: it names who serves the point off the public territory layers
   and says that utility publishes nothing, which is what the card then shows,
   in place of a dot that reads "not read yet" until somebody opens it. A state
   with a wired utility that is not on BULK stays out (Illinois: ComEd keeps its
   own pass and Ameren forbids bots; California, Connecticut, Massachusetts). */
function bulkStates() {
  var known = {}, barred = {};
  HS.ENTRIES.forEach(function (e) {
    (e.states || []).forEach(function (st) {
      known[st] = true;
      if (e.status === 'verified' && (BULK.indexOf(e.key) < 0 || e.cache === false)) barred[st] = true;
    });
  });
  return Object.keys(known).filter(function (st) { return !barred[st]; }).sort();
}

/* What a finished set was read FOR: the states the pass read when it marked the set. A set
   walked before its state was added (Ohio was marked "nothing to read" an hour before its
   utilities joined BULK) is walked again when this changes. */
function signature() { return 'v' + VERSION + ':' + REG + ':' + bulkStates().join(','); }
/* The states where some utility's map is wired: there, an answer with no figure kept
   under an older registry is asked again (SMECO was switched on an hour after 1,071
   Maryland listings had been told their utility published nothing here). */
function wiredStates() {
  var o = {};
  HS.ENTRIES.forEach(function (e) { if (e.status === 'verified' || e.station) (e.states || []).forEach(function (st) { o[st] = true; }); });
  return o;
}

/* May this answer be kept? */
function storable(answer) {
  var a = answer || {}, t = a.territory || {};
  if (!a.coverage || a.coverage === 'unreachable') return false;
  if (t.approximate) return false;
  if (a.body && a.body.sideUnanswered) return false;
  var key = (a.source && a.source.key) || (a.utility && a.utility.key);
  var entry = key ? HS.byKey(key) : null;
  /* `cache: false` bars keeping what a utility's MAP said (SDG&E). An answer that only
     names a utility whose map is not wired took nothing from that map, and is kept:
     otherwise every listing it serves would read "not read yet" for ever and hold up
     the listings behind it. */
  return !(entry && entry.cache === false && (entry.status === 'verified' || a.coverage === 'read' || (a.circuits && a.circuits.length)));
}

/* The door's answer → the compact record a listing keeps. */
function reading(answer, at) {
  var a = answer || {}, t = a.territory || {}, u = a.utility || null, s = a.source || {}, p = a.point || {};
  var c = a.best != null && a.circuits ? a.circuits[a.best] : null, vc = (a.verdict && a.verdict.circuit) || {};
  var named = (t.candidates || []).filter(function (x) { return x && !x.unassigned && (x.display || x.name); });
  var strong = named.filter(function (x) { return !x.weak; });
  var out = {
    v: VERSION, hs: REG, at: at || new Date().toISOString(), lat: r4(p.lat), lon: r4(p.lng),
    coverage: str(a.coverage, 24), utility: u ? str(u.display || u.name, 80) : '', utilityKey: u ? str(u.key, 40) : '', eiaId: u && u.eiaId ? str(u.eiaId, 12) : '',
    confident: t.confident === true, others: Math.max(0, (strong.length || named.length) - 1), circuit: null
  };
  var pub = c ? kw(c.publishedKw) : null;
  if (a.coverage === 'read' && c && pub != null) {
    var net = kw(vc.netKw);
    out.circuit = {
      id: str(c.id, 40), ledgerId: str(c.ledgerId || c.id, 40), sub: str(c.substation, 80),
      publishedKw: pub, netKw: net == null ? pub : Math.max(0, Math.min(pub, net)),
      queuedKw: kw(c.queuedKw), queueNetted: !!c.queueNetted, basis: str(c.basis, 20),
      genKw: kw(c.genKw), loadKw: kw(c.loadKw), storageKw: kw(c.storageKw),
      grain: str((a.body && a.body.grain) || s.grain, 60), addressResolved: !!s.addressResolved,
      distanceM: kw(s.distanceM), refreshed: str(s.refreshed || c.refreshed, 20)
    };
    /* what the figure is drawn from where no feeder is named (a grid block, a quad, a
       line), and the utility's own range where it publishes one: only when there is one */
    if (!c.id && c.name) out.circuit.name = str(c.name, 48);
    if (c.band && (c.band.minKw != null || c.band.maxKw != null)) out.circuit.band = { lo: kw(c.band.minKw), hi: kw(c.band.maxKw), t: str(c.band.text, 60) };
  }
  /* no circuit figure, and the door read a transmission station beside the answer
     (hosting-sources.js STATIONS): kept small, never a circuit */
  var stn = a.station;
  if (!out.circuit && stn && stn.name && typeof stn.loadMw === 'number' && isFinite(stn.loadMw) && typeof stn.km === 'number' && isFinite(stn.km)) {
    out.station = { k: str(stn.key, 20), n: str(stn.name, 60), st: str(stn.state, 2), kv: (stn.kv || []).slice(0, 4).map(Number).filter(isFinite),
      mw: Math.max(0, Math.round(stn.loadMw * 10) / 10), km: Math.round(stn.km * 10) / 10, on: str(stn.published, 12) };
  }
  return out;
}

/* A stored record, read back: anything that is not one is nothing. */
function valid(x) {
  if (!x || typeof x !== 'object' || x.v !== VERSION || typeof x.at !== 'string' || typeof x.coverage !== 'string') return false;
  if (typeof x.lat !== 'number' || typeof x.lon !== 'number' || !isFinite(x.lat) || !isFinite(x.lon)) return false;
  var c = x.circuit;
  if (c == null) return true;
  return typeof c === 'object' && typeof c.publishedKw === 'number' && isFinite(c.publishedKw) && c.publishedKw >= 0 &&
    typeof c.netKw === 'number' && isFinite(c.netKw) && c.netKw >= 0 && c.netKw <= c.publishedKw && !!(c.ledgerId || c.id);
}

/* Is the reading this row's? Not one the ComEd pass already answered, and
   only at the position it was taken (about 11 m). */
function fits(row, rd) {
  if (!row || row.lat == null || row.lon == null || !valid(rd)) return false;
  if (row.circuit && row.circuit.status === 'attributed' && !row.circuit.national) return false;
  return r4(row.lat) === rd.lat && r4(row.lon) === rd.lon;
}

/* Listings the background pass still has to read: placed at their address,
   in one of those states, not answered by ComEd's pass, and with no reading
   at this position newer than REFRESH_DAYS. */
function due(rows, reads, nowMs, states) {
  states = states || bulkStates(); reads = reads || {};
  var t = nowMs || Date.now(), cutoff = new Date(t - REFRESH_DAYS * 86400000).toISOString(), retry = new Date(t - RETRY_DAYS * 86400000).toISOString(), wired = wiredStates();
  return rows.filter(function (r) {
    if (!r || r.lat == null || r.lon == null || !(r.geocode && r.geocode.status === 'matched')) return false;
    var st = String(r.state || '').trim().toUpperCase();
    if (states.indexOf(st) < 0) return false;
    if (r.circuit && r.circuit.status === 'attributed' && !r.circuit.national) return false;
    var rd = reads[r.id];
    if (!(rd && fits(r, rd) && rd.at >= (rd.coverage === MISSED ? retry : cutoff))) return true;
    /* a figure worked out by a rule the registry has since corrected (HS.REREAD) */
    if (rd.coverage === 'read' && HS.REREAD && HS.REREAD[rd.utilityKey] && String(rd.hs || '') < HS.REREAD[rd.utilityKey]) return true;
    /* no figure, from an older registry, where maps are wired: a utility may have been wired since */
    return rd.coverage !== 'read' && rd.coverage !== MISSED && rd.hs !== REG && !!wired[st];
  });
}

/* ONE FORM FOR EVERY UTILITY (2026-12-09, Tommy: "i want all the utility
   details to be uniform to how comed did it so if you have to translate
   that please do"). A utility's figures under the field names ComEd
   publishes, which the Site Finder's one set of blocks reads: FEEDER, SS_N,
   BESS_HC (storage), PV_HC_kW (generation), EV_HC_kW (load), Feeder_Q,
   BUFF_DIST (feet from the point to the circuit). A side the utility does
   not publish is left out, never zero. */
function comedShape(c) {
  var o = { FEEDER: c.id || '', SS_N: c.sub || '' };
  var bess = c.storageKw != null ? c.storageKw : (c.basis === 'storage' ? c.publishedKw : null);
  if (bess != null) o.BESS_HC = bess;
  if (c.genKw != null) o.PV_HC_kW = c.genKw; else if (c.basis === 'gen') o.PV_HC_kW = c.publishedKw;
  if (c.loadKw != null) o.EV_HC_kW = c.loadKw; else if (c.basis === 'load') o.EV_HC_kW = c.publishedKw;
  if (c.queuedKw != null) o.Feeder_Q = c.queuedKw;
  if (c.distanceM != null) o.BUFF_DIST = Math.round(c.distanceM * 3.28084);
  return o;
}

/* The row as a listing reads once its utility has answered: the same fields
   the ComEd pass writes (feederId, sub, nameplate, queue, circuit), so the
   pins, the search, the export and the page need no second shape. `queue` is
   what the door's engine took off the published figure, so nameplate less
   queue is the door's own net figure; the queue as the utility published it
   rides on circuit.queuedKw (null: not published). A copy; the row is left. */
function applyTo(row, rd) {
  if (!fits(row, rd) || rd.coverage === MISSED) return row;
  var out = {}, k, c = rd.circuit;
  for (k in row) if (Object.prototype.hasOwnProperty.call(row, k)) out[k] = row[k];
  out.utility = { attempted: true, name: rd.utility || '', eiaId: rd.eiaId || '', confident: !!rd.confident, others: rd.others || 0, at: rd.at };
  /* the utility's own map to check it on, and its source's name: the registry's, never stored */
  var e = rd.utilityKey ? HS.byKey(rd.utilityKey) : null, view = e ? https(e.viewerUrl) : '';
  var base = { attempted: true, national: true, at: rd.at, coverage: rd.coverage, utility: rd.utility || '', utilityKey: rd.utilityKey || '',
    verifyUrl: view, verifyLabel: view ? str(e.viewerLabel || (e.display + '\'s map'), 120) : '' };
  if (c) {
    out.feederId = c.ledgerId || c.id; out.sub = c.sub || ''; out.nameplate = c.publishedKw; out.queue = Math.max(0, c.publishedKw - c.netKw);
    base.status = 'attributed'; base.id = c.id; base.addressResolved = !!c.addressResolved; base.grain = c.grain || '';
    base.source = (rd.utility || (e && e.display) || 'The utility') + '\'s published hosting capacity';
    base.service = base.source + (c.refreshed ? ' · refreshed ' + c.refreshed : '');
    base.basis = c.basis || ''; base.queuedKw = c.queuedKw == null ? null : c.queuedKw; base.queueNetted = !!c.queueNetted;
    base.distanceM = c.distanceM == null ? null : c.distanceM; base.refreshed = c.refreshed || '';
    base.name = c.name || ''; base.band = c.band && typeof c.band === 'object' ? { lo: c.band.lo == null ? null : c.band.lo, hi: c.band.hi == null ? null : c.band.hi, t: str(c.band.t, 60) } : null;
    out.published = comedShape(c);
  } else {
    out.feederId = ''; out.sub = ''; out.nameplate = null; out.queue = 0; base.status = 'none';
    var sn = rd.station, src = sn && HS.STATIONS ? HS.STATIONS[sn.k] : null;
    if (sn && src && sn.n && typeof sn.mw === 'number') {
      var sv = https(src.viewerUrl), stn = { key: src.key, name: sn.n, state: sn.st || '', kv: sn.kv || [], loadMw: sn.mw, km: sn.km, published: sn.on || src.published };
      base.station = { utility: src.display, label: src.label, name: stn.name, state: stn.state, kv: stn.kv, loadMw: stn.loadMw, km: stn.km,
        miles: Math.round(stn.km * 0.621371 * 10) / 10, published: stn.published, note: HS.stationWords(src, stn, rd.utility || ''),
        viewerUrl: sv, viewerLabel: sv ? str(src.viewerLabel, 120) : '' };
    }
  }
  base.verify = verifyOf(rd, base);
  out.circuit = base;
  return out;
}

/* IS THE FIGURE CONFIRMED, OR TO VERIFY? (2026-12-10, Tommy: "if the sites are not confirmd it
   should say verify for instance if its not a direct feed from the utility it needs to let us
   know"). A figure is CONFIRMED only when the utility names a feeder, that feeder is
   resolved at the address, the utility itself is not in doubt, and it is one figure from a
   map not over a year old. Anything else carries the reasons, as codes the page words:
     feeder   not resolved at the address, and the figure is an AREA's (a grid cell, a quad) or names nothing
     address  not resolved at the address: the nearest circuit, transformer or line the utility publishes
   A figure the utility ties to its own point AT the address is direct whether or not it names
   a feeder there (PSE&G's service point within 75 m: 4,201 New Jersey listings read "Verify"
   for want of a feeder name the day this shipped, 2026-12-10).
     range    the utility publishes a range; the figure is its low end
     utility  more than one utility may serve the point
     old      the map is over a year old
     station  no circuit figure at all: a transmission station's figure, beside the answer
   [] is a direct, confirmed feed. One rule; the pins and the card read it. */
var VERIFY_OLD_DAYS = 365;
function verifyOf(rd, base) {
  var out = [], c = rd && rd.circuit;
  if (c) {
    if (!c.addressResolved) out.push(!c.id || /grid|cell|quad|block/i.test(String(c.grain || '')) ? 'feeder' : 'address');
    if (c.band) out.push('range');
    if (!rd.confident) out.push('utility');
    var on = Date.parse(c.refreshed || ''), at = Date.parse(rd.at || '');
    if (isFinite(on) && isFinite(at) && at - on > VERIFY_OLD_DAYS * 86400000) out.push('old');
  } else if (base && base.station) out.push('station');
  return out;
}

/* The reasons in a few words, for the export's "Capacity read" column. */
var VERIFY_TEXT = { feeder: 'a grid cell or line section, not a feeder confirmed at the address', address: 'the nearest the utility publishes, not resolved at the address', range: 'the low end of a published range',
  utility: 'the serving utility is not certain', old: 'the map is over a year old', station: 'a transmission station\'s figure, not a circuit' };
function verifyText(codes) {
  return (codes || []).map(function (c) { return VERIFY_TEXT[c] || ''; }).filter(Boolean).join('; ');
}

/* Rows with the readings laid over them. Rows without one are the same objects. */
function overlay(rows, reads) {
  if (!reads) return rows;
  var any = false, k; for (k in reads) { any = true; break; }
  if (!any) return rows;
  return rows.map(function (r) { var rd = r && reads[r.id]; return rd ? applyTo(r, rd) : r; });
}

function root(db, org) { return db.collection('toolData').doc(org).collection('tools'); }

/* A SHARDED STORE beside the catalogue: { listingId: record } in SHARDS small
   documents a set. `spec` = { kind, prefix, valid, max, merge? }: the
   readings below are one; the fiber and water context
   (api/_lib/listing-context.js) is another. A document that is not this
   workspace's, this set's or this kind is skipped, never an error: the
   listings still open without it. One transaction per small document, so two
   people opening two listings, or a person and the background pass, never
   lose one another's; past the cap the oldest go. `merge(old, new)` joins a
   record written a part at a time. */
/* A record is kept as { at, j: its JSON }: two indexed leaves, not its twenty-six. Firestore
   indexes every leaf of a map and allows a document 40,000 index entries, so a document of
   whole readings was full at about 770 of them, well under the 1,800 the cap allows (Ohio is
   948 a document). A record kept whole before this is still read. */
function pack(rd) { return { at: String(rd.at || ''), j: JSON.stringify(rd) }; }
function unpack(x) {
  if (x && typeof x.j === 'string') { try { return JSON.parse(x.j); } catch (e) { return null; } }
  return x;
}
/* About what one kept record costs its document. */
function sizeOf(id, x) {
  return String(id).length + 24 + (x && typeof x.j === 'string' ? x.j.length + String(x.at || '').length : JSON.stringify(x || null).length);
}
function storeOf(spec) {
  function did(set, n) { return (set ? spec.prefix + '__' + set : spec.prefix) + '_' + n; }
  function mine(m, org, set) { return m && m.kind === spec.kind && m.orgId === org && (m.set || '') === set && m.reads && typeof m.reads === 'object'; }
  async function load(db, org, set) {
    set = set || '';
    var refs = [], i; for (i = 0; i < SHARDS; i++) refs.push(root(db, org).doc(did(set, i)));
    var docs = await Promise.all(refs.map(function (r) { return r.get(); })), out = {};
    docs.forEach(function (d) {
      var m = d.exists ? d.data() : null;
      if (!mine(m, org, set)) return;
      Object.keys(m.reads).forEach(function (id) {
        var x = unpack(m.reads[id]), had = out[id];
        if (!spec.valid(x)) return;
        /* two copies (one kept before the store had more documents): the newer, or the two parts joined */
        if (!had) out[id] = x;
        else if (spec.merge) out[id] = String(x.at || '') >= String(had.at || '') ? spec.merge(had, x) : spec.merge(x, had);
        else if (String(x.at || '') > String(had.at || '')) out[id] = x;
      });
    });
    return out;
  }
  /* Returns how many were kept. */
  async function saveMany(db, org, set, byId) {
    set = set || '';
    var groups = {}, kept = 0;
    Object.keys(byId || {}).forEach(function (raw) {
      var id = String(raw).slice(0, 40), rd = byId[raw];
      if (!id || !spec.valid(rd)) return;
      var n = shard(id); (groups[n] = groups[n] || {})[id] = rd; kept++;
    });
    var ns = Object.keys(groups), i;
    for (i = 0; i < ns.length; i++) {
      await (function (n, add) {
        var ref = root(db, org).doc(did(set, n));
        return db.runTransaction(async function (tx) {
          var snap = await tx.get(ref), m = snap.exists ? snap.data() : null, latest = '';
          var reads = mine(m, org, set) ? m.reads : {};
          Object.keys(add).forEach(function (id) {
            var old = unpack(reads[id]);
            reads[id] = pack(spec.merge && spec.valid(old) ? spec.merge(old, add[id]) : add[id]);
            if (add[id].at > latest) latest = add[id].at;
          });
          var ids = Object.keys(reads), bytes = 0, drop = Math.max(0, ids.length - spec.max);
          ids.forEach(function (k) { bytes += sizeOf(k, reads[k]); });
          if (drop || bytes > MAX_DOC_BYTES) {
            ids.sort(function (x, y) { var p = String((reads[x] || {}).at || ''), q = String((reads[y] || {}).at || ''); return p < q ? -1 : p > q ? 1 : 0; });
            /* the oldest go: past the count, and until the document fits */
            for (var d = 0; d < ids.length - 1 && (d < drop || bytes > MAX_DOC_BYTES); d++) { bytes -= sizeOf(ids[d], reads[ids[d]]); delete reads[ids[d]]; }
          }
          tx.set(ref, { kind: spec.kind, orgId: org, set: set, reads: reads, updatedAt: latest });
        });
      })(ns[i], groups[ns[i]]);
    }
    return kept;
  }
  async function save(db, org, set, id, rd) { var o = {}; o[id] = rd; return (await saveMany(db, org, set, o)) === 1; }
  return { docId: did, load: load, saveMany: saveMany, save: save };
}
var READS = storeOf({ kind: KIND, prefix: 'sitefinderReads', valid: valid, max: MAX_PER_SHARD });
var load = READS.load, saveMany = READS.saveMany, save = READS.save;

module.exports = { KIND: KIND, SHARDS: SHARDS, MAX_PER_SHARD: MAX_PER_SHARD, MAX_DOC_BYTES: MAX_DOC_BYTES, VERSION: VERSION, BULK: BULK, REFRESH_DAYS: REFRESH_DAYS, RETRY_DAYS: RETRY_DAYS, missed: missed, bulkStates: bulkStates, signature: signature, REG: REG, due: due, saveMany: saveMany, docId: docId, shard: shard,
  storeOf: storeOf, pack: pack, unpack: unpack, storable: storable, reading: reading, verifyOf: verifyOf, verifyText: verifyText, comedShape: comedShape, valid: valid, fits: fits, applyTo: applyTo, overlay: overlay, load: load, save: save };
