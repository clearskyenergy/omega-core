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
/* WHOSE BATTERY FIGURE IS THE LOAD SIDE (2026-12-29, Tommy, of 939 Bunker Hill Rd
   on ComEd's H321, generation 0 kW and load 2,810 kW: "Use net load"; and, asked
   whether to put the other utilities that publish a load side on the same rule
   before anything shipped: "Extend to others first"). The door answers a battery
   with the smaller of the two sides a utility publishes, less its queue, and a
   row here took that figure: H321 was a 0 kW circuit. For a utility on this list
   the row's figure is the LOAD side as that utility publishes it at the point:

     - one figure: that figure. A range (JCP&L's "Less than 100 kW AC"; the
       lowest and highest in a BGE, Duke Ohio or LADWP cell): its low end, and
       the range stays on the row (circuit.band), so the card says it is one.
     - a queue comes off the side it is waiting on. The queue a utility
       publishes with a hosting figure is generation waiting to connect, so it
       is never taken off the load side. A queue of LOAD (FirstEnergy Ohio's
       load in queue) comes off the load side where that utility's own rule
       subtracts a queue, and rides beside it where the rule shows one beside
       (Duke Ohio, United Illuminating): circuit.loadQueuedKw, .loadQueue.
     - a restriction on new DER (ACE, Delmarva, BGE's restricted feeders) is a
       fact about the generation side. It is said there, never the size.

   What the generation side has rides beside the figure (circuit.gen: as
   published, its queue and that queue's rule, what the rule leaves, a
   restriction where one binds) and so does a battery figure of the utility's
   own (circuit.both: FirstEnergy Ohio's battery map; charge and discharge on
   Rockland and United Illuminating), for the card to say as a condition.

   THE LIST IS EVERY UTILITY THE REGISTRY READS A LOAD SIDE FROM (its verified
   entries with publishes.load; tests/listing-circuit.test.js holds the two
   together, so a utility wired tomorrow fails there until somebody has read
   what its load side is). ComEd's own pass applies the same rule
   (circuit-attribution.js sizeOf), and so does its map's reader in the browser
   (omega-comed-layers.js sizeOf). A utility that publishes no load side
   (Potomac Edison, SMECO, Dominion, Consumers, Duke in the Carolinas, National
   Grid, Rhode Island Energy) keeps the figure it publishes, and its card says
   "Generation side only".

   The door hands each circuit's two sides over whole, beside its answer
   (hosting-sources.js sidesOf), and a reading keeps them (ls, gs, own).

   THE DOOR READS THIS LIST TOO (2026-12-29, Tommy, asked whether Omega Prime,
   Grid Check and the portfolio screen should judge a battery on net load as
   the Site Finder does: "Yes, use net load"). For a utility on it the door's
   battery VERDICT is judged on the load side as well (api/hosting-capacity.js
   compose, grid-verdict.js), by the same rule: the figure as published, a
   queue of load off it where the utility's rule subtracts one, the
   generation side said beside it. The circuits it answers with are as they
   were (the both-ways figure, the two sides whole), and so is a reading: the
   door's own net of the both-ways figure now rides on its verdict as `both`,
   which circuitOf reads. tests/listing-circuit.test.js holds a row's size to
   the door's judged room, utility by utility. The three whose load side is a
   map of its own (LOAD_APART) are the exception: the door answers a battery
   there from the utility's own battery map, and only this file asks the load
   map beside it. */
var LOAD_SIZED = ['comed',
  /* Illinois */ 'ameren-il',
  /* New Jersey */ 'pseg', 'jcpl', 'ace', 'reco',
  /* DC, Maryland, Delaware, Pennsylvania */ 'pepco', 'delmarva', 'bge', 'peco',
  /* Ohio, Michigan */ 'ohio-edison', 'cei', 'toledo-edison', 'aep-ohio', 'duke-ohio', 'aes-ohio', 'im', 'dte',
  /* California */ 'pge', 'sce', 'sdge', 'ladwp',
  /* Connecticut, Massachusetts */ 'eversource-ct', 'ui', 'eversource-ma'];
/* ... OF WHICH THESE ARE SIZED ON IT ONLY FROM A READING THAT CARRIES THE LOAD SIDE
   WHOLE. Their load side can be a range, or has a queue of its own, and a reading
   kept before 2026-12-29 holds neither unless load happened to be the smaller
   side. Such a reading keeps the figure it had and is read again (due). Every
   other utility's load side is one figure with no queue of its own, so the
   loadKw an older reading already holds is that side whole and the row is sized
   on it the day this ships. */
var LOAD_WHOLE = ['jcpl', 'bge', 'duke-ohio', 'ui', 'ohio-edison', 'cei', 'toledo-edison'];
/* ... AND THESE PUBLISH THE LOAD SIDE ON A MAP OF ITS OWN. FirstEnergy Ohio's
   battery, generation and load maps each name their own feeder for a cell, so the
   door answers a battery question from the battery map alone and reads no load
   side there (hosting-sources.js FE_OH_LAYERS). Whoever sizes on the load side
   asks the door its load question as well (api/site-catalog.js), and the reading
   keeps that circuit beside the battery map's (ls.id, .lid, .sub). Where the two
   maps name different feeders the row stands on the LOAD map's circuit, because
   that is the wire its figure belongs to, and the battery map's circuit and
   figure ride beside it (circuit.both). */
var LOAD_APART = ['ohio-edison', 'cei', 'toledo-edison'];
function loadSized(key) { return LOAD_SIZED.indexOf(String(key || '')) >= 0; }
/* WHAT A QUESTION'S ANSWER SAYS OF A BATTERY (2026-12-29). The door answers
   one question: a battery's, a load's or an export's. The portfolio screen
   and the feasibility study ask about a LOAD and read a battery off the same
   answer, which is right only where that question reads what a battery
   question reads (hosting-sources.js batteryReads):

     load  the load figure in the answer is the one a battery is sized on.
           False for a utility not on LOAD_SIZED, and for one whose battery
           sides are on maps of their own that a load question does not read
           (Rockland, United Illuminating). True for FirstEnergy Ohio on a
           load question: its load map IS what a battery is sized on there
           (LOAD_APART), though a battery question reads its battery map.
     gen   the question reads the generation side. False where that side is
           on layers of its own: it was not asked, never "not published".

   `spec`: the registry entry's fallback where that is what answered. */
function questionReads(key, mode, spec) {
  var e = HS.byKey(String(key || ''));
  if (!e || !loadSized(e.key)) return { load: false, gen: false };
  var r = HS.batteryReads(spec || e, mode);
  if (mode === 'load' && LOAD_APART.indexOf(e.key) >= 0) r.load = true;
  return r;
}
/* Is the door to be asked its load question beside this answer? Only where the
   utility's own map answered or was read as empty at the point: an answer that
   is not kept is not worth a second lookup. */
function asksLoad(answer) {
  var a = answer || {}, u = a.utility || {};
  return (LOAD_APART.indexOf(String(u.key || '')) >= 0 && (a.coverage === 'read' || a.coverage === 'none-here') || genAlone(a)) && storable(a);
}
/* A GENERATION POINT WITH NO LOAD BESIDE IT (2027-01-02, a New Jersey address: a card offered a battery 5,827 kW, which
   is what JCP&L says a transformer 45 m off can take from solar, while the nearest load figure, 290 m off, was 0). A
   utility that publishes unnamed points, its two sides on layers of their own, can answer a battery question from a
   place only the generation layer knows, and never look further for the load. Its load question, asked beside, does. A
   NAMED circuit with a blank load was read on both layers already: that is its answer. `a`: the door's answer. */
function loadLayerApart(key) { return loadSized(key) && LOAD_APART.indexOf(String(key)) < 0 && !questionReads(key, 'load').gen; }
function genAlone(a) {
  var c = typeof a.best === 'number' && Array.isArray(a.circuits) ? a.circuits[a.best] : null;
  return !!(a.coverage === 'read' && c && !c.id && c.basis === 'gen' && c.sides && !c.sides.load && loadLayerApart(String(a.utility && a.utility.key || '')));
}
/* IS THE DOOR TO BE ASKED ABOUT THE BATTERY BESIDE A LOAD ANSWER? (2027-01-01,
   New Jersey.) One load question carries both of a battery's sides at ComEd.
   PSE&G, JCP&L and Atlantic City Electric publish the generation side on
   layers a load question does not read, and Rockland publishes what a battery
   charges at apart from its EV headroom, so a study that asked only about a
   load said "the generation side was not read" in the whole state, where the
   utilities publish it. True where the utility's battery is sized on the load
   side and this answer does not carry both sides. Never for FirstEnergy Ohio
   (LOAD_APART): its battery map is not a load side, so it adds nothing. */
function asksBattery(answer) {
  var a = answer || {}, key = String(a.utility && a.utility.key || '');
  if (a.coverage !== 'read' || !loadSized(key) || LOAD_APART.indexOf(key) >= 0) return false;
  var q = questionReads(key, 'load');   /* ComEd, PECO: the load question read both sides already */
  return !(q.load && q.gen);
}
/* The circuit an answer stands on. An unnamed point (PSE&G, JCP&L) is the
   ledger's own key for it: the utility and the place. */
function standsOn(answer) {
  var a = answer || {}, c = typeof a.best === 'number' && Array.isArray(a.circuits) ? a.circuits[a.best] : null;
  return c ? { id: str(c.id || c.name, 80), ledger: str(c.ledgerId, 40), loadKw: kw(c.loadKw) } : null;
}
/* The load answer with the battery's own word laid on it, where the second
   answer is the SAME utility's, for the SAME circuit, and carries the load side
   a battery is sized on. Anything else leaves the first answer's load as it was:
   two circuits are never read as one. A second answer that stands on a place with
   a generation side alone (2027-01-02: a blank load at Atlantic City Electric,
   JCP&L's two sets of points) rides beside as `generation`, with the place it was
   read at, so a figure the utility publishes is never called unread. */
function withBattery(answer, second) {
  var b = second && second.battery, x = standsOn(answer), y = standsOn(second);
  if (!second || String(answer.utility && answer.utility.key || '') !== String(second.utility && second.utility.key || '')) return answer;
  if (second.source && second.source.stale === true) answer = Object.assign({}, answer, { source: Object.assign({}, answer.source, { stale: true }) });
  if (!b && second.coverage === 'read' && second.generation && kw(second.generation.kw) != null) {
    return Object.assign({}, answer, { generation: Object.assign({}, second.generation, { same: !!(x && y && x.id && x.id === y.id && !/^nearest /i.test(x.id)) }) });
  }
  if (!b || b.sizedOn !== 'load' || kw(b.kw) == null || !x || !y) return answer;
  if (!x.ledger || x.ledger !== y.ledger || x.id !== y.id) return answer;
  /* a battery already read at this circuit keeps its charge figure: the two questions read one layer, and where they differ nothing is merged */
  if (answer.battery && kw(answer.battery.publishedKw) !== kw(b.publishedKw)) return answer;
  return Object.assign({}, answer, { battery: b });
}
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
/* ':load1' (2026-12-29): the readings that have to be taken again to be sized on the load side (due, unsized)
   sit in sets already marked finished, and a finished set is not walked until its mark lapses. */
function signature() { return 'v' + VERSION + ':' + REG + ':' + bulkStates().join(',') + ':load1'; }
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

/* A range as a reading keeps it, or null. */
function bandOf(b) {
  if (!b || typeof b !== 'object') return null;
  var lo = kw(b.minKw != null ? b.minKw : b.lo), hi = kw(b.maxKw != null ? b.maxKw : b.hi);
  return lo == null && hi == null ? null : { lo: lo, hi: hi, t: str(b.text != null ? b.text : b.t, 60) };
}
/* One side as the door hands it over whole (hosting-sources.js sidesOf) → what a
   reading keeps of it: the figure, its own queue with the rule that queue
   follows, its own range, and a DER restriction on it. Only what is there. */
function sideOf(x) {
  if (!x || typeof x !== 'object' || kw(x.kw) == null) return null;
  var o = { kw: kw(x.kw) }, b = bandOf(x.band);
  if (kw(x.queuedKw) != null) { o.q = kw(x.queuedKw); o.qm = x.queue === 'context' || x.queue === 'netted' ? x.queue : 'subtract'; }
  if (b) o.band = b;
  if (kw(x.capKw) != null) { o.cap = kw(x.capKw); if (x.capNote) o.note = str(x.capNote, 160); }
  return o;
}
/* The circuit a door answer is about → the compact record, or null where it read no figure. */
function circuitOf(a) {
  a = a || {};
  var s = a.source || {}, c = a.best != null && a.circuits ? a.circuits[a.best] : null, vc = (a.verdict && a.verdict.circuit) || {};
  var pub = c ? kw(c.publishedKw) : null;
  if (!(a.coverage === 'read' && c && pub != null)) return null;
  /* the door's own net of the figure THIS CIRCUIT carries. Where the door judges a battery on the load side its
     verdict's room is that side's, and the net of the both-ways figure rides beside it (both, 2026-12-29) */
  var net = kw((vc.sized === 'load' ? (vc.both || {}) : vc).netKw);
  var out = {
    id: str(c.id, 40), ledgerId: str(c.ledgerId || c.id, 40), sub: str(c.substation, 80),
    publishedKw: pub, netKw: net == null ? pub : Math.max(0, Math.min(pub, net)),
    queuedKw: kw(c.queuedKw), queueNetted: !!c.queueNetted, basis: str(c.basis, 20),
    genKw: kw(c.genKw), loadKw: kw(c.loadKw), storageKw: kw(c.storageKw),
    grain: str((a.body && a.body.grain) || s.grain, 60), addressResolved: !!s.addressResolved,
    distanceM: kw(s.distanceM), refreshed: str(s.refreshed || c.refreshed, 20)
  };
  /* what the figure is drawn from where no feeder is named (a grid block, a quad, a
     line), and the utility's own range where it publishes one: only when there is one */
  if (!c.id && c.name) out.name = str(c.name, 48);
  /* the circuit's and the substation's second names and the battery profile, where the utility publishes them
     (ComEd: Feeder Alias, Substation beside Substation Alias, Battery Profile exists?) */
  if (c.alias) out.fa = str(c.alias, 40);
  if (c.substationName) out.sn = str(c.substationName, 40);
  if (c.batteryProfile) out.bp = str(c.batteryProfile, 8);
  if (c.band && (c.band.minKw != null || c.band.maxKw != null)) out.band = { lo: kw(c.band.minKw), hi: kw(c.band.maxKw), t: str(c.band.text, 60) };
  /* the two sides whole, where the door handed them over (2026-12-29): ls the load
     side, gs the generation side as published, own where the storage figure is the
     utility's own. null: read, and no such side at this circuit. A key that is not
     there: an answer from before the door carried them. */
  var sd = c.sides;
  if (sd && typeof sd === 'object') { out.ls = sideOf(sd.load); out.gs = sideOf(sd.gen); if (sd.own) out.own = 1; }
  /* ONE SIDE'S MAP DID NOT ANSWER (the door's sideUnanswered: a one-sided figure, from a utility that publishes
     the other side too). That side is not "none here": its key is left off and the reading says which (un). Such
     an answer is never kept (storable); the card that asked is laid from it once, and says so. */
  var un = a.body && a.body.sideUnanswered ? (out.basis === 'load' ? 'gen' : out.basis === 'gen' ? 'load' : '') : '';
  /* ... and so is a load side missing from a stand-in map that was read because the utility's current map
     FAILED (source.afterFailure), where that utility publishes a load side: the stand-in may simply not carry
     it (Eversource's legacy map). This one IS kept, like any stand-in's figure, and is asked again (unsized). */
  var e = s.key ? HS.byKey(s.key) : null;
  if (!un && s.afterFailure === true && out.ls === null && out.basis === 'gen' && e && e.publishes && e.publishes.load) un = 'load';
  if (un === 'load') delete out.ls; else if (un === 'gen') delete out.gs;
  if (un) out.un = un;
  return out;
}
/* The door's answer → the compact record a listing keeps. `loadAnswer`: the door's
   answer to its LOAD question at the same point, where the utility publishes that
   side on a map of its own (asksLoad). */
function reading(answer, at, loadAnswer) {
  var a = answer || {}, t = a.territory || {}, u = a.utility || null, p = a.point || {};
  var named = (t.candidates || []).filter(function (x) { return x && !x.unassigned && (x.display || x.name); });
  var strong = named.filter(function (x) { return !x.weak; });
  var out = {
    v: VERSION, hs: REG, at: at || new Date().toISOString(), lat: r4(p.lat), lon: r4(p.lng),
    coverage: str(a.coverage, 24), utility: u ? str(u.display || u.name, 80) : '', utilityKey: u ? str(u.key, 40) : '', eiaId: u && u.eiaId ? str(u.eiaId, 12) : '',
    confident: t.confident === true, others: Math.max(0, (strong.length || named.length) - 1), circuit: circuitOf(a)
  };
  /* THE LOAD MAP, ASKED BESIDE (LOAD_APART). Kept only from the same utility, the
     same point, and an answer that would itself be kept. Its circuit is the load
     side: beside the battery map's circuit, with the feeder IT names; or, where
     the battery map shows nothing here and the load map does, the circuit itself.
     A load map with no figure here leaves ls null (asked, and none); one that did
     not answer leaves the key off, so the listing is asked again (due). */
  var la = loadAnswer, lu = la && la.utility;
  /* its battery map reads no load side at all: that is not "no load side here" */
  if (out.circuit && LOAD_APART.indexOf(out.utilityKey) >= 0) delete out.circuit.ls;
  if (la && asksLoad(a) && lu && lu.key === out.utilityKey && storable(la) &&
      la.point && r4(la.point.lat) === out.lat && r4(la.point.lng) === out.lon) {
    var lc = circuitOf(la), lb = la.best != null && la.circuits ? la.circuits[la.best] : null;
    if (genAlone(a)) {
      /* on the same ledger only (the address's own unnamed points): a feeder's load is never this one's */
      if (lc && lc.basis === 'load' && out.circuit && lc.ledgerId === out.circuit.ledgerId) {
        out.circuit.ls = (lb && lb.sides && sideOf(lb.sides.load)) || { kw: lc.publishedKw };
        if (lc.distanceM != null) out.circuit.ls.d = lc.distanceM;
      }
      if (la.coverage === 'none-here' || la.coverage === 'read') out.lm = 1;
    } else if (lc && lc.basis === 'load') {
      var side = (lb && lb.sides && sideOf(lb.sides.load)) || { kw: lc.publishedKw };
      if (!out.circuit) { out.circuit = lc; out.circuit.ls = side; out.coverage = 'read'; if (out.circuit.gs === undefined) out.circuit.gs = null; }
      else {
        side.id = lc.id; side.lid = lc.ledgerId; side.sub = lc.sub; if (lc.name) side.name = lc.name;
        side.d = lc.distanceM; side.on = lc.refreshed; side.ar = lc.addressResolved ? 1 : 0;
        out.circuit.ls = side;
      }
    } else if (la.coverage === 'none-here' || la.coverage === 'read') {
      /* asked, and the load map shows nothing here: said once, not asked again until the reading is */
      if (out.circuit) out.circuit.ls = null; else out.lm = 1;
    }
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
    /* a figure that cannot be sized on the load side until it is read with that side whole (LOAD_WHOLE), and,
       where the load side is a map of its own, a listing whose battery map showed nothing while that map was
       never asked. Not again within RETRY_DAYS: a load map that did not answer is asked tomorrow, not every tick. */
    if (rd.at < retry && unsized(rd)) return true;
    /* no figure, from an older registry, where maps are wired: a utility may have been wired since */
    return rd.coverage !== 'read' && rd.coverage !== MISSED && rd.hs !== REG && !!wired[st];
  });
}

/* Has this reading still to be read with its load side whole? */
function unsized(rd) {
  var key = String((rd && rd.utilityKey) || ''), c = rd && rd.circuit;
  if (!loadSized(key)) return false;
  /* a figure with no load side on it: one that needs the side whole, or one whose load side did not answer */
  /* a generation point alone, where the load question was never asked beside it (genAlone) */
  if (c && !c.id && c.ls === null && c.basis === 'gen' && rd.coverage === 'read' && rd.lm !== 1 && loadLayerApart(key)) return true;
  if (c) return rd.coverage === 'read' && c.ls === undefined && c.basis !== 'load' && (c.un === 'load' || LOAD_WHOLE.indexOf(key) >= 0);
  return LOAD_APART.indexOf(key) >= 0 && rd.coverage === 'none-here' && rd.lm !== 1;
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
  /* ComEd's own second names, under ComEd's own field names: Feeder Alias, Substation, Battery Profile exists? */
  if (c.fa) o.Feeder_N = c.fa;
  if (c.sn) o.SS = c.sn;
  if (c.bp) o.FDR_BP = c.bp;
  var bess = c.storageKw != null ? c.storageKw : (c.basis === 'storage' ? c.publishedKw : null);
  if (bess != null) o.BESS_HC = bess;
  if (c.genKw != null) o.PV_HC_kW = c.genKw; else if (c.basis === 'gen') o.PV_HC_kW = c.publishedKw;
  if (c.loadKw != null) o.EV_HC_kW = c.loadKw; else if (c.basis === 'load') o.EV_HC_kW = c.publishedKw;
  if (c.queuedKw != null) o.Feeder_Q = c.queuedKw;
  if (c.distanceM != null) o.BUFF_DIST = Math.round(c.distanceM * 3.28084);
  return o;
}

/* THE LOAD SIDE A ROW IS SIZED ON, or null (the row then keeps the door's own
   figure). { kw, taken, q, qm, band, apart }: the figure as published (a range's
   low end), what comes off it (a queue of load, where the utility's rule
   subtracts one; never the generation queue), that queue and its rule, the
   side's own range, and, where the load side came from a map of its own that
   names another circuit than the battery map's, that circuit. */
function loadSide(rd) {
  var c = rd && rd.circuit, key = rd && rd.utilityKey;
  if (!c || !loadSized(key)) return null;
  var ls = c.ls, s = null;
  if (ls && typeof ls === 'object' && typeof ls.kw === 'number' && isFinite(ls.kw) && ls.kw >= 0) s = ls;
  else if (ls === undefined && c.un !== 'load') {
    /* A READING KEPT BEFORE THE LOAD SIDE WAS KEPT WHOLE. A figure that already IS the
       load side (a load-only map; a circuit with no generation figure) is that side
       as the door read it: its own range, and whatever the door took off it. */
    if (c.basis === 'load') return { kw: c.publishedKw, taken: Math.max(0, c.publishedKw - c.netKw), q: c.queuedKw == null ? null : c.queuedKw, qm: c.queuedKw == null ? '' : 'subtract', band: bandOf(c.band), apart: null };
    /* Otherwise the loadKw it holds is enough only for a utility whose load side is
       one figure with no queue of its own (not LOAD_WHOLE). */
    if (LOAD_WHOLE.indexOf(key) < 0 && c.loadKw != null) s = { kw: c.loadKw };
  }
  if (!s) return null;
  var q = typeof s.q === 'number' && isFinite(s.q) && s.q >= 0 ? s.q : null, qm = q == null ? '' : (s.qm === 'context' || s.qm === 'netted' ? s.qm : 'subtract');
  var apart = s.lid && s.lid !== (c.ledgerId || c.id) ? { id: str(s.id, 40), lid: str(s.lid, 40), sub: str(s.sub, 80), name: str(s.name, 48),
    distanceM: s.d == null ? null : s.d, refreshed: str(s.on, 20), addressResolved: !!s.ar } : null;
  return { kw: s.kw, taken: qm === 'subtract' && q > 0 ? Math.min(s.kw, q) : 0, q: q, qm: qm, band: bandOf(s.band), apart: apart };
}
/* WHAT THE GENERATION SIDE HAS, beside a figure that is the load side, or null
   where no generation figure was read at this circuit. kw: as published.
   queuedKw / queue: its queue and the rule that queue follows here (subtract:
   taken off; context: a feeder's queue shown beside a section's figure; netted:
   the utility already took it off). leftKw: what that rule leaves, and no more
   than a DER restriction where one binds (capKw, note). Nothing here sizes the
   row.

   A READING KEPT BEFORE THE SIDES WERE KEPT WHOLE says what its own fields can:
   its generation figure (already lowered to a restriction that bound), the queue
   the door took off (a feeder's queue shown beside a section's figure was never
   kept, so none is said), and what is left: the door's own net figure wherever
   its answer was the generation side, else the figure less a queue its utility
   subtracts. `rule`: that utility's queue rule, the registry's. */
function genSide(c, rule) {
  var g = c.gs, q, qm, left, o, b;
  if (g === undefined) {
    if (c.un === 'gen' || c.genKw == null || c.basis === 'load') return null;
    q = c.queuedKw == null ? null : c.queuedKw; qm = q == null ? '' : (rule === 'netted' ? 'netted' : 'subtract');
    left = c.basis === 'storage' && c.publishedKw === c.genKw ? c.netKw : (qm === 'subtract' ? Math.max(0, c.genKw - q) : c.genKw);
    return { kw: c.genKw, leftKw: left, queuedKw: q, queue: qm };
  }
  if (!g || typeof g.kw !== 'number') return null;
  q = typeof g.q === 'number' && g.q >= 0 ? g.q : null; qm = q == null ? '' : (g.qm === 'context' || g.qm === 'netted' ? g.qm : 'subtract');
  left = qm === 'subtract' ? Math.max(0, g.kw - q) : g.kw; o = { kw: g.kw, leftKw: left, queuedKw: q, queue: qm }; b = bandOf(g.band);
  if (typeof g.cap === 'number' && g.cap >= 0) { o.capKw = g.cap; o.note = str(g.note, 160); if (left > g.cap) { o.leftKw = g.cap; o.capBinds = true; } }
  if (b) o.band = b;
  return o;
}
/* A BATTERY FIGURE OF THE UTILITY'S OWN, both ways, beside a figure that is the
   load side: FirstEnergy Ohio's battery map, the smaller of charge and discharge
   where a utility publishes those. leftKw: what the door's own rule leaves of it.
   `other`: it stands on another circuit than the row's (the battery map names its
   own feeder for the cell). null where the both-ways figure is only the smaller
   of the two sides above, which the card can read off them. */
function bothWays(c, apart) {
  if (c.basis !== 'storage' || c.storageKw == null) return null;
  if (!apart && !c.own) return null;
  var o = { kw: c.storageKw, leftKw: c.netKw, queuedKw: c.queuedKw == null ? null : c.queuedKw, queueNetted: !!c.queueNetted };
  if (apart) { o.other = true; o.id = c.id || ''; o.sub = c.sub || ''; o.name = c.name || ''; }
  return o;
}

/* The row as a listing reads once its utility has answered: the same fields
   the ComEd pass writes (feederId, sub, nameplate, queue, circuit), so the
   pins, the search, the export and the page need no second shape. `queue` is
   what the door's engine took off the published figure, so nameplate less
   queue is the door's own net figure; the queue as the utility published it
   rides on circuit.queuedKw (null: not published). For a utility whose battery
   is sized on the load side (LOAD_SIZED) the figure is that side as published,
   `queue` is only a queue of load its utility subtracts, and circuit.sized says
   so; circuit.gen and circuit.both carry what stands beside it. A copy; the
   row is left. */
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
    var L = loadSide(rd), ap = L && L.apart;
    out.feederId = ap ? ap.lid : (c.ledgerId || c.id); out.sub = ap ? ap.sub : (c.sub || '');
    if (L) { out.nameplate = L.kw; out.queue = L.taken; }
    else { out.nameplate = c.publishedKw; out.queue = Math.max(0, c.publishedKw - c.netKw); }
    base.sized = L ? 'load' : '';
    base.status = 'attributed'; base.id = ap ? ap.id : c.id; base.addressResolved = ap ? ap.addressResolved : !!c.addressResolved; base.grain = c.grain || '';
    base.source = (rd.utility || (e && e.display) || 'The utility') + '\'s published hosting capacity';
    var refreshed = ap ? ap.refreshed : (c.refreshed || '');
    base.service = base.source + (refreshed ? ' · refreshed ' + refreshed : '');
    /* a row that stands on the load map's own circuit is a load-side reading; the queue beside it is that side's */
    base.basis = ap ? 'load' : (c.basis || '');
    base.queuedKw = ap ? L.q : (c.queuedKw == null ? null : c.queuedKw); base.queueNetted = ap ? false : !!c.queueNetted;
    base.distanceM = ap ? ap.distanceM : (c.distanceM == null ? null : c.distanceM); base.refreshed = refreshed;
    base.name = ap ? ap.name : (c.name || '');
    /* the range the FIGURE is the low end of: the load side's own on a row sized on it */
    base.band = L ? L.band : bandOf(c.band);
    if (L) {
      base.loadQueuedKw = L.q; base.loadQueue = L.qm;
      base.gen = ap ? null : genSide(c, e && e.queue);
      base.both = bothWays(c, ap);
      /* the load figure is from another point than the one the row stands on (genAlone): how far it is from the address */
      if (!ap && rd.circuit.ls && rd.circuit.ls.d != null && (c.distanceM == null || Math.abs(rd.circuit.ls.d - c.distanceM) > 10)) base.loadAtM = rd.circuit.ls.d;
      /* the generation side's map did not answer for this card: not "none published" */
      if (c.un === 'gen') base.genUnanswered = true;
      /* its generation side is on a map of its own, which a battery's question does not read: not "none published"
         either. The utility's own battery figure (both) is what speaks for discharging there. */
      if (!base.gen && LOAD_APART.indexOf(String(rd.utilityKey || '')) >= 0) base.genApart = true;
    } else if (unsized(rd)) {
      /* its utility publishes a load side and this reading does not carry it (kept before the rule, or the load
         side's map did not answer): the figure is the door's own until it is read again, and the card says so */
      base.loadPending = true;
    }
    out.published = publishedOf(c, L, base.gen);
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
/* The utility's record for the row, in the one form (comedShape). On a row sized
   on its load side: the load side as it sized the row, the generation side AS
   PUBLISHED (before any restriction, which the card says beside it) with its
   queue whatever rule that follows, and a queue of load under its own name
   (Load_Q), never as Feeder_Q, which every reader takes for generation. A row
   on the load map's own circuit carries that circuit and its load side alone:
   the battery map's figure belongs to another wire (circuit.both). */
function publishedOf(c, L, gen) {
  if (!L) return comedShape(c);
  var o;
  if (L.apart) {
    o = { FEEDER: L.apart.id || '', SS_N: L.apart.sub || '' };
    if (L.apart.distanceM != null) o.BUFF_DIST = Math.round(L.apart.distanceM * 3.28084);
  } else {
    o = comedShape(c);
    if (c.basis === 'load') delete o.Feeder_Q;
    if (gen) { o.PV_HC_kW = gen.kw; if (gen.queuedKw != null) o.Feeder_Q = gen.queuedKw; }
  }
  o.EV_HC_kW = L.kw;
  if (L.q != null) o.Load_Q = L.q;
  return o;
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
    var at = base && base.status === 'attributed' ? { resolved: base.addressResolved, id: base.id } : { resolved: c.addressResolved, id: c.id };
    if (!at.resolved) out.push(!at.id || /grid|cell|quad|block/i.test(String(c.grain || '')) ? 'feeder' : 'address');
    /* the range the row's own figure is the low end of (the load side's, on a row sized on it) */
    if (base && base.status === 'attributed' ? base.band : c.band) out.push('range');
    if (!rd.confident) out.push('utility');
    var on = Date.parse((base && base.status === 'attributed' && base.refreshed) || c.refreshed || ''), taken = Date.parse(rd.at || '');
    if (isFinite(on) && isFinite(taken) && taken - on > VERIFY_OLD_DAYS * 86400000) out.push('old');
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

module.exports = { KIND: KIND, SHARDS: SHARDS, MAX_PER_SHARD: MAX_PER_SHARD, MAX_DOC_BYTES: MAX_DOC_BYTES, VERSION: VERSION, BULK: BULK, LOAD_SIZED: LOAD_SIZED, LOAD_WHOLE: LOAD_WHOLE, LOAD_APART: LOAD_APART, loadSized: loadSized, questionReads: questionReads, asksLoad: asksLoad, asksBattery: asksBattery, withBattery: withBattery, loadSide: loadSide, genSide: genSide, unsized: unsized, REFRESH_DAYS: REFRESH_DAYS, RETRY_DAYS: RETRY_DAYS, missed: missed, bulkStates: bulkStates, signature: signature, REG: REG, due: due, saveMany: saveMany, docId: docId, shard: shard,
  storeOf: storeOf, pack: pack, unpack: unpack, storable: storable, reading: reading, verifyOf: verifyOf, verifyText: verifyText, comedShape: comedShape, valid: valid, fits: fits, applyTo: applyTo, overlay: overlay, load: load, save: save };
