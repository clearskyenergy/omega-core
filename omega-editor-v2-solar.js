/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * Solar design report on the Site Plan. This file asks /api/solar-design
 * and shows the answer. It does not pack modules, size a string, or
 * compute an hour.
 *
 * The year is for the arrays AS DRAWN (2026-12-29): every array and solar
 * block on the drawing is sent, and the server lays each out with the
 * drawing's own rule, so the kW-DC of the year is the kW-DC the drawing
 * shows. It was for a second, denser layout of the first array's outline.
 */
(function (root) {
  'use strict';

  var catalog = null;

  function $(id) { return document.getElementById(id); }

  /* A field the editor's own layout reads, sent so the server reads the
     same thing. Absent stays absent (the preset stands in), null stays null,
     and a value that is not a number is left out, as the layout leaves it. */
  var FIELDS = ['setbackFt', 'gcr', 'tableW', 'tableH', 'maxKwDc', 'kwOverride'];
  function carry(out, e) {
    var i, k, v;
    for (i = 0; i < FIELDS.length; i++) {
      k = FIELDS[i];
      if (e[k] === undefined) continue;
      if (e[k] === null) { out[k] = null; continue; }
      v = +e[k];
      if (isFinite(v)) out[k] = v;
    }
    return out;
  }
  function labelOf(e, n) {
    return String(e.label || e.name || ('Array ' + n)).slice(0, 60);
  }

  /* What the design is asked: EVERY array on the drawing, as drawn (its
     outline and the fields its tables are laid out from), each solar block
     placed as equipment with its kW, and the obstructions on a layer that
     is switched on. The server lays each array out with the drawing's own
     rule, so the year it answers with is for the kW-DC the drawing shows.
     With nothing drawn, the largest outline is sent instead (`boundary`),
     for what it could carry: that answer is never kept as the project's. */
  function payload(doc) {
    var G = root.OmegaEditorV2Geom;
    var D = root.OmegaEditorV2Doc;
    var list = (doc && doc.entities) || [];
    var arrays = [], i, e, host, ring, kw, n = 0, b, area, bestA = -1, boundaryEnt = null;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.type === 'array') {
        n++;
        host = e.boundaryId ? find(list, e.boundaryId) : e;
        ring = host ? G.ringOf(host) : null;
        if (!ring) continue;
        arrays.push(carry({ id: e.id, name: labelOf(e, n), boundary: ring, mount: e.mount || 'fixed-ground' }, e));
      } else if ((e.type === 'equip' || e.type === 'rect') && e.key === 'pv') {
        kw = +e.kw || +e.derKw || 0;
        if (kw > 0) arrays.push({ id: e.id, name: String(e.label || 'Solar PV').slice(0, 60), kwDc: kw, block: true });
      }
    }
    var exclusions = [], assumed = false, obs = D && D.obstructions ? D.obstructions(doc) : [], h;
    for (i = 0; i < obs.length; i++) {
      h = obs[i].heightFt;
      if (!(h > 0)) { h = 15; assumed = true; }
      exclusions.push({ pts: obs[i].pts, heightFt: h });
    }
    var anchor = (doc && doc.anchor) || {};
    var horizon = [];
    if (doc && doc.solar && doc.solar.horizon) horizon = doc.solar.horizon;
    else if (doc && doc.horizon) horizon = doc.horizon;
    var body = {
      name: (doc && doc.name) || '',
      lat: anchor.lat,
      lon: anchor.lng != null ? anchor.lng : anchor.lon,
      exclusions: exclusions,
      horizon: horizon,
      assumedHeight: assumed
    };
    if (arrays.length) { body.arrays = arrays; return body; }
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.type !== 'polygon' && e.type !== 'rect') continue;
      b = G.boundsOf(e);
      area = Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);
      if (area > bestA) { bestA = area; boundaryEnt = e; }
    }
    body.boundary = boundaryEnt ? G.ringOf(boundaryEnt) : null;
    body.mount = null;
    body.setbackFt = null;
    body.gcr = null;
    return body;
  }
  function find(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  /* The kW-DC the drawing shows now. */
  function onDrawing(doc) {
    var D = root.OmegaEditorV2Doc;
    return D && D.summary ? (+D.summary(doc).solarKwDc || 0) : 0;
  }

  function ensureDialog() {
    if ($('dlg-solar')) return;
    var dlg = document.createElement('dialog');
    dlg.id = 'dlg-solar';
    dlg.setAttribute('aria-labelledby', 'solar-title');
    dlg.style.width = 'min(640px, calc(100% - 24px))';
    dlg.innerHTML =
      '<form id="solar-form">' +
      '<h2 id="solar-title">Solar design report</h2>' +
      '<p id="solar-lead">The arrays on the drawing are the design. Run it for the strings and the year.</p>' +
      '<div id="solar-summary"></div>' +
      '<details id="solar-advanced"><summary>Module and inverter</summary><div id="solar-picks"></div></details>' +
      '<details id="solar-detail" hidden><summary>Loss tree, months, shading, bill, wiring</summary><pre id="solar-body"></pre></details>' +
      '<p id="solar-error" role="alert"></p>' +
      '<div class="row-actions">' +
      '<button type="button" class="btn" id="solar-close">Close</button>' +
      '<button type="button" class="btn primary" id="solar-run">Run the design</button>' +
      '</div></form>';
    document.body.appendChild(dlg);
    $('solar-close').addEventListener('click', function () { dlg.close(); });
    $('solar-form').addEventListener('submit', function (ev) { ev.preventDefault(); });
  }

  function fillPicks() {
    var host = $('solar-picks');
    if (!host || host.childNodes.length) return;
    host.innerHTML =
      '<label>Module <select data-solar="module"></select></label>' +
      '<label>Inverter <select data-solar="inverter"></select></label>';
    var mods = $('solar-picks').querySelector('[data-solar="module"]');
    var invs = $('solar-picks').querySelector('[data-solar="inverter"]');
    function add(sel, key, label) {
      var o = document.createElement('option');
      o.value = key;
      o.textContent = label;
      sel.appendChild(o);
    }
    if (!catalog) {
      add(mods, 'jinko-jkm640', 'Jinko 640 W');
      add(invs, 'cps-125', 'CPS 125 kW');
      return;
    }
    var i, m;
    for (i = 0; i < catalog.modules.length; i++) {
      m = catalog.modules[i];
      add(mods, m.key, m.manufacturer + ' ' + m.watts + ' W');
    }
    for (i = 0; i < catalog.inverters.length; i++) {
      m = catalog.inverters[i];
      add(invs, m.key, m.name);
    }
  }

  function loadCatalog() {
    if (catalog) return Promise.resolve(catalog);
    return fetch('/api/solar-design').then(function (res) {
      return res.json();
    }).then(function (body) {
      catalog = body && body.catalog;
      fillPicks();
    }, function () { fillPicks(); });
  }

  function ask(body) {
    var headers = { 'Content-Type': 'application/json' };
    var Auth = root.OmegaEditorV2Auth;
    var user = !Auth && root.firebase && root.firebase.auth && root.firebase.auth().currentUser;
    var tokenP = Auth ? Auth.idToken() : (user ? user.getIdToken() : Promise.resolve(''));
    return tokenP.then(function (token) {
      if (token) headers.Authorization = 'Bearer ' + token;
      return fetch('/api/solar-design', { method: 'POST', headers: headers, body: JSON.stringify(body) });
    }).then(function (res) {
      return res.json().then(function (json) {
        return { status: res.status, ok: res.ok, body: json };
      }, function () { return { status: res.status, ok: false, body: null }; });
    }, function () { return { status: 0, ok: false, body: null }; });
  }

  function show(ctx) {
    ensureDialog();
    var lead = $('solar-lead');
    var sum = $('solar-summary');
    var err = $('solar-error');
    var detail = $('solar-detail');
    var run = $('solar-run');
    lead.textContent = 'The arrays on the drawing are the design. Run it for the strings and the year.';
    sum.textContent = '';
    err.textContent = '';
    detail.hidden = true;
    run.disabled = false;
    run.textContent = 'Run the design';
    loadCatalog();
    run.onclick = function () { go(ctx); };
    $('dlg-solar').showModal();
  }

  function go(ctx) {
    var doc = ctx.getDoc();
    var body = payload(doc);
    var err = $('solar-error');
    var run = $('solar-run');
    err.textContent = '';
    if (body.lat == null || body.lon == null) {
      err.textContent = 'Set the site anchor, then run the design.';
      return;
    }
    var potential = !body.arrays;
    if (potential && (!body.boundary || body.boundary.length < 3)) {
      err.textContent = 'Draw an array, then run the design.';
      return;
    }
    var picks = $('solar-picks');
    if (picks) {
      var mk = picks.querySelector('[data-solar="module"]');
      var ik = picks.querySelector('[data-solar="inverter"]');
      if (mk && mk.value) body.moduleKey = mk.value;
      if (ik && ik.value) body.inverterKey = ik.value;
    }
    var assumed = body.assumedHeight;
    delete body.assumedHeight;
    run.disabled = true;
    run.textContent = 'Running…';
    if (ctx.setStatus) ctx.setStatus('Running the solar design.');
    ask(body).then(function (res) {
      run.disabled = false;
      run.textContent = 'Run the design';
      if (!res.ok || !res.body || res.body.ok === false) {
        var msg = (res.body && (res.body.reason || res.body.error)) || 'The design did not run.';
        if (res.status === 401 || res.status === 403 || res.status === 0) msg = 'Sign in on the workspace, then run the design again.';
        err.textContent = msg;
        if (ctx.setStatus) ctx.setStatus(msg, true);
        return;
      }
      paint(ctx, res.body, assumed, potential);
    });
  }

  /* Why a run covers less (or more) than the drawing shows, in a sentence. */
  function gapWords(rep) {
    var s = (rep && rep.summary) || {}, left = (rep && rep.left) || [], bits = [], i;
    for (i = 0; i < left.length; i++) bits.push(left[i].name + ' (' + left[i].kwDc + ' kW-DC) is not in it. ' + left[i].reason);
    if (!bits.length && s.moduleName) bits.push('With ' + s.moduleName + ' the same tables carry ' + s.kwDc + ' kW-DC.');
    return bits.join(' ');
  }

  function paint(ctx, rep, assumed, potential) {
    var s = rep.summary || {};
    var price = rep.pricing && rep.pricing.perWdc != null ? ('$' + Number(rep.pricing.perWdc).toFixed(2) + '/W') : 'price not on file';
    var lines = [
      s.mountLabel + ' · ' + s.kwDc + ' kW-DC · ' + s.kwAc + ' kW-AC',
      Math.round(s.acKwh).toLocaleString() + ' kWh year 1 · ' + Math.round(s.specificYield) + ' kWh/kW',
      'P50 ' + Math.round(s.p50).toLocaleString() + ' kWh · P90 ' + Math.round(s.p90).toLocaleString() + ' kWh',
      price
    ];
    var shown = onDrawing(ctx.getDoc());
    var changed = !potential && Math.abs(shown - (+s.drawnKwDc || 0)) > 0.05;
    if (potential) lines.unshift('Nothing is drawn yet. This is what the largest outline could carry.');
    else if (changed) lines.unshift('The drawing now shows ' + shown + ' kW-DC and this run read ' + s.drawnKwDc + '. Run it again.');
    else if (!s.asDrawn) lines.unshift('The drawing shows ' + s.drawnKwDc + ' kW-DC. ' + gapWords(rep));
    else lines.unshift('As drawn: ' + s.drawnKwDc + ' kW-DC' + (s.arrays > 1 ? (', ' + s.arrays + ' arrays') : '') + '.');
    if (assumed) lines.push('An obstruction had no height. Shade used 15 ft.');
    $('solar-summary').textContent = lines.join('\n');
    $('solar-lead').textContent = potential
      ? 'This is not on the project: draw the array, and the year is run on the array as drawn.'
      : 'Year 1 is on the drawing. The detail is the same report.';
    $('solar-body').textContent = rep.text || '';
    $('solar-detail').hidden = false;
    $('solar-run').textContent = 'Run again';
    if (potential) {
      if (ctx.setStatus) ctx.setStatus('The outline could carry ' + s.kwDc + ' kW-DC. Draw the array to put a year on the project.');
      return;
    }
    if (ctx.setMeta) ctx.setMeta({ solarDesign: metaOf(rep) });
    if (ctx.setStatus) ctx.setStatus(s.kwDc + ' kW-DC · ' + Math.round(s.specificYield) + ' kWh/kW · P90 ' + Math.round(s.p90).toLocaleString() + ' kWh.');
  }

  /* What the project keeps from a run: the year, the yield and the price,
     never the 8,760 or the module corners. It keeps the kW-DC the drawing
     showed when it ran (drawnKwDc) beside the kW-DC the year covers, and
     each array's own year, so every reader can tell a year for the drawing
     as it stands from one that is not. */
  function metaOf(rep) {
    var s = (rep && rep.summary) || {};
    var arrays = ((rep && rep.arrays) || []).slice(0, 40).map(function (a) {
      return { id: a.id, name: a.name, kwDc: a.kwDc, acKwh: a.acKwh, specificYield: a.specificYield };
    });
    var left = ((rep && rep.left) || []).slice(0, 40).map(function (a) { return { name: a.name, kwDc: a.kwDc, reason: a.reason }; });
    return {
      version: rep && rep.version || null,
      basis: (rep && rep.basis) || 'outline',
      drawnKwDc: s.drawnKwDc != null ? s.drawnKwDc : null,
      asDrawn: s.asDrawn === true,
      moduleName: s.moduleName || null,
      arrays: arrays,
      left: left,
      kwDc: s.kwDc,
      kwAc: s.kwAc,
      acKwh: s.acKwh,
      specificYield: s.specificYield,
      p50: s.p50,
      p90: s.p90,
      perWdc: rep && rep.pricing ? rep.pricing.perWdc : null,
      at: new Date().toISOString()
    };
  }

  /* Run's road: the same request with the default module and inverter, no
     dialog. Resolves { ok, meta, error } and never rejects. */
  function design(doc) {
    var body = payload(doc);
    delete body.assumedHeight;
    if (body.lat == null || body.lon == null) return Promise.resolve({ ok: false, error: 'Set the site point on the map to run the solar design.' });
    /* Run puts a year on the project only for what is drawn */
    if (!body.arrays) return Promise.resolve({ ok: false, error: 'Draw an array to run the solar design.' });
    return ask(body).then(function (res) {
      if (!res.ok || !res.body || res.body.ok === false) {
        var msg = (res.body && (res.body.reason || res.body.error)) || 'The solar design did not run.';
        if (res.status === 401 || res.status === 403) msg = 'Sign in to run the solar design.';
        if (res.status === 0) msg = 'The solar design did not answer. Check the connection and run again.';
        return { ok: false, error: msg };
      }
      var meta = metaOf(res.body), note = '';
      if (!meta.asDrawn) note = 'The solar year covers ' + meta.kwDc + ' of the ' + meta.drawnKwDc + ' kW-DC on the drawing. ' + gapWords(res.body);
      return { ok: true, meta: meta, note: note };
    });
  }

  /* The report opens from Run › Generation (open()). attach() keeps the
     editor's context; a menu, when one is passed, also gets an item. */
  var attached = null;
  function open() {
    if (!attached) return false;
    show(attached);
    return true;
  }
  function attach(ctx) {
    if (typeof document === 'undefined') return;
    attached = ctx || null;
    var menu = ctx && ctx.menu;
    if (!menu) { ensureDialog(); return; }
    if (menu.querySelector('[data-solar-report]')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.setAttribute('data-solar-report', '1');
    btn.textContent = 'Solar design report';
    var bom = menu.querySelector('[data-output="bom"]');
    if (bom && bom.nextSibling) menu.insertBefore(btn, bom.nextSibling);
    else menu.appendChild(btn);
    btn.addEventListener('click', function () {
      var outputs = $('outputs-menu');
      if (outputs) outputs.hidden = true;
      var opener = $('btn-outputs');
      if (opener) opener.setAttribute('aria-expanded', 'false');
      show(ctx);
    });
    ensureDialog();
  }

  root.OmegaEditorV2Solar = { attach: attach, open: open, design: design, payload: payload, metaOf: metaOf, VERSION: 'editor-v2-solar/3' };
})(typeof window !== 'undefined' ? window : global);
