/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
/* ==========================================================================
   omega-grid-verdict.js  ·  the ONE browser client of POST /api/grid-verdict
                             and POST /api/hosting-capacity
   --------------------------------------------------------------------------
   Site Map's Grid panel (omega-grid-panel.js), Site Plan's Grid Atlas layer
   (omega-editor-v2-grid.js) and Omega Prime (omega-prime.html) ask the same
   question — does the circuit under this parcel have room for this unit? —
   and must never answer it two ways. All three ask the national door here
   (hosting(), 2026-10-17), which names the
   serving utility, its coverage and its circuit together, and write the
   answer onto a project here in one shape — grid.substation, grid.circuit,
   grid.verdict (docs/GUIDED-SITE-FLOW.md) — through fromHosting(), with the
   source named from the answer rather than assumed to be ComEd's. Where no
   figure is read, or more than one utility is mapped, all three list who
   may serve the point and what each publishes through whoServes(), in the
   same words and order. The verdict itself is the server's
   (api/_lib/grid-verdict.js); nothing in this file judges anything.
   circuitBody(), ask(), fields() and the two source lines below are the
   ComEd-probe path, kept for a page that still reads ComEd's map itself
   (Prime v2, #346).

   ES5. No dependencies beyond fetch and, for ask(), the Firebase compat
   auth already on the page.
   ========================================================================== */
(function (root) {
  'use strict';

  /* One row of OmegaComEdLayers.probePoint's answer → the request's circuit. */
  function circuitBody(probe, i, utility) {
    var row = probe && probe.rows ? probe.rows[i || 0] : null;
    if (!row) return null;
    return { utility: utility || probe.utility || '', id: row.feeder || '', substation: row.sub || '',
             publishedKw: row.bess == null || isNaN(row.bess) ? null : row.bess, queuedKw: row.queue || 0,
             addressResolved: !!probe.addressResolved, grain: probe.grain || '' };
  }

  function token() {
    var Auth = root.OmegaEditorV2Auth;
    if (Auth && typeof Auth.idToken === 'function') {
      return Auth.idToken().then(function (t) {
        if (t) return t;
        return Promise.reject(new Error('Sign in to check the grid.'));
      });
    }
    try {
      var u = root.firebase && root.firebase.auth && root.firebase.auth().currentUser;
      if (u) return u.getIdToken();
    } catch (e) {}
    return Promise.reject(new Error('Sign in to check the grid.'));
  }

  /* body: { unit:{kw,kwh,name}, substation:{name,kv,km}, circuit } */
  function ask(body) {
    return token().then(function (t) {
      return root.fetch('/api/grid-verdict', { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(body) });
    }).then(function (res) {
      return res.json()['catch'](function () { return {}; }).then(function (j) {
        if (!res.ok) throw new Error(j.error || ('The grid verdict returned ' + res.status));
        return j;
      });
    });
  }

  /* The answer → what goes on the project record. `probe` and `i` name the
     source row so the record says where the figures came from. */
  function fields(a, probe, i, at) {
    if (!a || !a.verdict) return null;
    at = at || new Date().toISOString();
    var s = a.substation, c = a.circuit || {}, row = probe && probe.rows ? probe.rows[i || 0] : null;
    return {
      substation: s ? { name: s.name, kv: s.kv, miles: s.miles, km: s.km, chip: s.chip, state: s.state, source: 'grid-atlas-service' } : null,
      circuit: (c.publishedKw != null || c.id) ? {
        utility: c.utility || '', id: c.id || '', substation: c.substation || '',
        publishedKw: c.publishedKw, queuedKw: c.queuedKw, netKw: c.netKw, headroomKw: c.headroomKw,
        addressResolved: !!c.addressResolved, grain: c.grain || '', at: at,
        source: probe && probe.layerId != null ? ('comed-hosting-capacity layer ' + probe.layerId + (row && row.refreshed ? ' · queue ' + row.refreshed : '')) : ''
      } : null,
      verdict: { key: a.verdict.key, label: a.verdict.label, say: a.verdict.say,
                 unitKw: a.unit && a.unit.kw, unitName: a.unit && a.unit.name, version: a.version, at: at }
    };
  }

  /* ── the national door (DESIGN C6): POST /api/hosting-capacity ─────────
     The server identifies the serving utility at the point, reads its
     PUBLISHED hosting capacity where one exists, and judges it with the same
     engine; the page only renders `coverage`, `note`, `verify` and the
     judged answer. body: { lat, lng, unit:{kw,kwh,name},
     substation:{name,kv,km}, mode:'storage' } */
  function call(method, url, body) {
    return token().then(function (t) {
      var o = { method: method, headers: { Authorization: 'Bearer ' + t } };
      if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
      return root.fetch(url, o);
    }).then(function (res) {
      return res.json()['catch'](function () { return {}; }).then(function (j) {
        if (!res.ok) throw new Error(j.error || ('The hosting capacity check returned ' + res.status));
        return j;
      });
    });
  }
  function hosting(body) { return call('POST', '/api/hosting-capacity', body); }
  function coverage() { return call('GET', '/api/hosting-capacity?coverage=1', null); }

  /* The words a page shows beside the utility's name for each coverage case
     (the answer's `note` is the full sentence, always the server's). Omega
     Prime's words, so Site Map's Grid panel never names a case another way;
     scripts/tests/tgridverdict.js holds Prime's copy to this one. */
  var COVERAGE = { read: 'hosting capacity', 'none-here': 'no circuit mapped at this point', 'no-public-map': 'publishes no hosting capacity',
    'account-required': 'map behind an account', 'not-wired': 'map not read by OMEGA yet', unreachable: 'map did not answer', outside: 'no utility on record' };

  /* Who may serve this point and what each publishes (2026-10-20): the
     door's own list, territory.candidates, each with the registry's words,
     the route its utility offers instead of a map and its own pages
     (api/_lib/hosting-sources.js publication()). Omega Prime's Circuit step,
     Site Map's Grid panel and Site Plan's layer each draw this one answer in
     their own markup, so the words and the order are the same on all three.
     Drawn as it comes; nothing is judged here. null where a figure was read
     and only one utility is mapped. Otherwise the strong candidates are
     listed (the weak ones when nothing else is mapped), and the ones the
     maps name that cannot be the point's fold away, each with its reason. A
     link is https only. The page's own "Check it on …" link already carries
     the read utility's page, so that page is not repeated here, and the
     read utility's route is not either: the note above already says it. */
  var WHO = { one: 'Who serves this point', many: 'More than one utility is mapped at this point.', here: ' — the one read here',
    confirm: 'Confirm the utility with the customer’s bill.', fold: 'Also on the territory maps, not this point', weak: 'a weak match', instead: '. Instead: ' };
  function https(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : ''; }
  function whoServes(res) {
    var t = res && res.territory;
    if (!t || !t.candidates || !t.candidates.length) return null;
    if (res.coverage === 'read' && (t.confident || t.candidates.length < 2)) return null;
    var chosen = res.utility && res.utility.eiaId, strong = [], weak = [];
    t.candidates.forEach(function (c) { (c.weak ? weak : strong).push(c); });
    var shown = strong.length ? strong : weak, folded = strong.length ? weak : [];
    var many = !t.confident && t.candidates.length > 1;
    var mine = res.verify && res.verify.viewerUrl;
    function item(c) {
      var h = c.hosting || {}, links = [];
      [h.link, h.check].forEach(function (l) {
        var u = l && https(l.url);
        if (u && !(l === h.link && u === mine && c.eiaId === chosen)) links.push({ url: u, label: l.label || '' });
      });
      var says = h.says ? h.says.charAt(0).toUpperCase() + h.says.slice(1) : '';
      var route = h.route && !(c.eiaId && c.eiaId === chosen && res.note) ? WHO.instead + h.route : '';
      return { name: c.display || c.name || '', mark: many && c.eiaId && c.eiaId === chosen ? WHO.here : '',
               why: c.why && !c.weak ? c.why : '', says: says ? says + route + '.' : '', links: links };
    }
    return { many: many, head: many ? WHO.many : WHO.one, items: shown.map(item), confirm: many ? WHO.confirm : '',
             fold: folded.length ? { title: WHO.fold + ' (' + folded.length + ')',
                                     items: folded.map(function (c) { return { name: c.display || c.name || '', why: c.why || WHO.weak }; }) } : null };
  }

  /* A CIRCUIT'S NAMES AS ITS UTILITY PRINTS THEM (2026-12-29, Tommy, with
     ComEd's own map beside ours for 480-484 W 16th St in Chicago Heights: "we
     show the subtation and the feeder etc we are not giving accurate
     deatils"). ComEd names a circuit and its substation twice: Feeder (F575)
     with Feeder Alias (F3563), and Substation (TDC457) with Substation Alias
     (S0589). On ComEd the door's `substation` is the ALIAS (every stored
     record keys on it), so it is never printed as the substation: the name
     ComEd gives rides beside it (`substationName`), and a record kept before
     the names were carried says "alias". Our earlier word for the Feeder
     Alias, "queue report F3563", reads as the alias it is. Every other
     utility prints as it did. ONE rule for Omega Prime's Circuit step, Site
     Map's Grid Check, Site Plan's layer and the proposal's site line
     (api/customer-quote.js requires this file). */
  function names(c, utilityKey) {
    c = c || {};
    function s(v) { return v == null ? '' : String(v).replace(/^\s+|\s+$/g, ''); }
    var id = s(c.id || c.feeder), name = s(c.name), alias = s(c.alias), sub = s(c.substation), subName = s(c.substationName);
    var old = /^queue report\s+(\S+)$/i.exec(name);
    var comed = utilityKey === 'comed' || c.utilityKey === 'comed' || !!old || /^(comed|commonwealth edison)$/i.test(s(c.utility));
    if (!alias && old) alias = old[1];
    if (alias === id) alias = '';
    var other = !id ? '' : (alias ? 'alias ' + alias : (old || name === id ? '' : name));
    if (subName && subName === sub) sub = '';
    var aliasOnly = !subName && !!sub && comed;
    return { id: id, lead: id || name, other: other,
      substation: subName ? subName + (sub ? ' (alias ' + sub + ')' : '') : (aliasOnly ? 'alias ' + sub : sub),
      aliasOnly: aliasOnly, profile: s(c.batteryProfile) };
  }
  /* the names the door gives, kept on a record only where it gives them */
  function keepNames(out, best) {
    if (best && best.alias) out.alias = best.alias;
    if (best && best.substationName) out.substationName = best.substationName;
    if (best && best.batteryProfile) out.batteryProfile = best.batteryProfile;
    return out;
  }

  /* A BATTERY JUDGED ON THE LOAD SIDE (2026-12-29, Tommy, asked whether Omega
     Prime, Grid Check and the portfolio screen should judge a battery on net
     load as the Site Finder does: "Yes, use net load"). Where the door's
     verdict says so (its circuit's `sized: 'load'`), the record's
     publishedKw, queuedKw, netKw, headroomKw and band ARE the load side's,
     and it keeps what stands beside them: what the generation side has
     (gen: as published, its queue and that queue's rule, a restriction where
     one binds, what is left), what could be sent back (exportKw, export), a
     queue of load its utility shows beside the figure, and the net of the
     both-ways figure a record held before (bothKw). Only then, so no other
     record changes shape. The server's figures; nothing is worked out here. */
  function keepSized(out, c) {
    if (!c || c.sized !== 'load') return out;
    var g = c.gen || null;
    out.sized = 'load';
    out.gen = g ? { kw: g.kw, leftKw: g.leftKw, queuedKw: g.queuedKw == null ? null : g.queuedKw, queue: g.queue || '',
                    capKw: g.capKw == null ? null : g.capKw, capBinds: g.capBinds === true, band: g.band || null } : null;
    out.exportKw = c.exportKw == null ? null : c.exportKw;
    out['export'] = c['export'] || null;
    if (c.loadQueueBesideKw != null) out.loadQueueBesideKw = c.loadQueueBesideKw;
    if (c.genUnanswered === true) out.genUnanswered = true;
    out.bothKw = c.both && c.both.netKw != null ? c.both.netKw : null;
    return out;
  }

  /* The door's answer → the project's grid record (substation, circuit,
     verdict), with the source named from the answer, not assumed. */
  function fromHosting(res, at) {
    if (!res || !res.verdict || !res.verdict.verdict) return null;
    at = at || new Date().toISOString();
    var a = res.verdict, s = a.substation, c = a.circuit || {}, src = res.source || null, u = res.utility || null;
    var best = res.circuits && res.best != null ? res.circuits[res.best] : null;
    var words = src ? [src.label, src.layer, src.refreshed ? 'refreshed ' + src.refreshed : ''].filter(function (x) { return !!x; }).join(' · ') : '';
    return {
      substation: s ? { name: s.name, kv: s.kv, miles: s.miles, km: s.km, chip: s.chip, state: s.state, source: 'grid-atlas-service' } : null,
      circuit: (c.publishedKw != null || c.id) ? keepSized(keepNames({
        utility: c.utility || (u && u.display) || '', id: c.id || '', substation: c.substation || '',
        publishedKw: c.publishedKw, queuedKw: c.queuedKw == null ? null : c.queuedKw, netKw: c.netKw, headroomKw: c.headroomKw == null ? null : c.headroomKw,
        addressResolved: !!c.addressResolved, grain: c.grain || '', at: at, source: words,
        basis: c.basis || (best && best.basis) || null, queueNetted: !!c.queueNetted, band: c.band || null,
        utilityKey: (u && u.key) || null, eiaId: (u && u.eiaId) || null, coverage: res.coverage || null,
        ledgerId: (best && best.ledgerId) || null
      }, best && (!c.id || best.id === c.id) ? best : null), c) : null,
      verdict: cautioned({ key: a.verdict.key, label: a.verdict.label, say: a.verdict.say,
                 unitKw: a.unit && a.unit.kw, unitName: a.unit && a.unit.name, version: a.version, at: at }, a.verdict)
    };
  }
  /* a fit with a condition (the unit fits the load side; the generation side does not carry it, or is not
     known): kept on the record only where the verdict says so */
  function cautioned(out, v) { if (v && v.caution === true) out.caution = true; return out; }

  /* The C6 summary a project keeps beside its grid record (prime.hosting):
     who serves the point, what is published there, and where to verify. */
  function hostingSummary(res, at) {
    if (!res) return null;
    var best = res.circuits && res.best != null ? res.circuits[res.best] : null, up = (best && best.upstream) || {};
    return {
      utility: res.utility ? { key: res.utility.key || null, display: res.utility.display || '', eiaId: res.utility.eiaId || null } : null,
      coverage: res.coverage || null,
      source: res.source ? { key: res.source.key || null, label: res.source.label || '', grain: res.source.grain || '', refreshed: res.source.refreshed || null,
                             addressResolved: !!res.source.addressResolved, distanceM: res.source.distanceM == null ? null : res.source.distanceM } : null,
      circuit: best ? keepNames({ id: best.id || '', name: best.name || '', substation: best.substation || '', kv: best.kv == null ? null : best.kv,
                        basis: best.basis || null, publishedKw: best.publishedKw == null ? null : best.publishedKw,
                        queuedKw: best.queuedKw == null ? null : best.queuedKw, queueNetted: !!best.queueNetted, band: best.band || null,
                        genKw: best.genKw == null ? null : best.genKw, loadKw: best.loadKw == null ? null : best.loadKw,
                        storageKw: best.storageKw == null ? null : best.storageKw,
                        upstream: { transformerKw: up.transformerKw == null ? null : up.transformerKw, bankKw: up.bankKw == null ? null : up.bankKw,
                                    substationKw: up.substationKw == null ? null : up.substationKw, pnode: up.pnode || null } }, best) : null,
      verify: res.verify ? { viewerUrl: res.verify.viewerUrl || '', label: res.verify.label || '' } : null,
      note: res.note || '',
      at: at || new Date().toISOString()
    };
  }

  /* The sentences Prime v2 prints under the circuit (omega-prime-v2.js
     circuitSourceLine and hostingSourceLine), for the ComEd-probe path.
     Site Plan's layer moved onto the door and words its source from the
     door's answer. */
  function circuitSourceLine(verdict, probe) {
    var row = probe && probe.rows ? probe.rows[0] : null;
    var a = verdict || {};
    var v = a.verdict || {};
    var line = 'Source: ComEd hosting-capacity service, resolved at the point';
    if (probe && probe.layerId != null) line += ' (layer ' + probe.layerId + ')';
    line += '; the battery figure is ComEd\'s BESS_HC and the queue its Feeder_Q, which ComEd does not subtract';
    if (row && row.refreshed) line += '. Queue refreshed ' + row.refreshed;
    line += '. Verdict: OMEGA grid verdict (' + (a.version || '') + ')';
    if (v.at) line += '. Asked ' + v.at;
    return line + '.';
  }

  function hostingSourceLine(screen, verdict) {
    var s = screen || {};
    var kind = s.publishedKind === 'generation' ? 'generation capacity' : (s.publishedKind === 'pv' ? 'PV hosting capacity, which is not a battery figure' : 'no published kilowatts');
    var when = s.asOf ? 'as of ' + s.asOf : 'the layer did not stamp a date';
    var asked = verdict && verdict.verdict && verdict.verdict.at ? ' Asked ' + verdict.verdict.at + '.' : '';
    return 'Source: ' + (s.utility || 'Utility') + ' (' + (s.sourceId || '') + ', ' + (s.grain || 'feeder') + '), ' + kind + ', ' + when
      + '. Registry verified ' + (s.verified || 'not recorded') + '. Not resolved at the parcel.'
      + ' Verdict: OMEGA grid verdict (' + ((verdict && verdict.version) || '') + ').' + asked;
  }

  root.OmegaGridVerdict = {
    circuitBody: circuitBody, ask: ask, fields: fields,
    hosting: hosting, coverage: coverage, fromHosting: fromHosting, hostingSummary: hostingSummary, COVERAGE: COVERAGE, whoServes: whoServes, names: names,
    circuitSourceLine: circuitSourceLine, hostingSourceLine: hostingSourceLine
  };
})(typeof window !== 'undefined' ? window : this);
