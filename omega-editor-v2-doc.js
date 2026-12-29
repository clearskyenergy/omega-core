/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * omega-editor-v2-doc.js — the Site Plan document, its layers and its undo.
 *
 * Geometry stays in omega-editor-v2-geom.js. Customer stays in
 * omega-editor-v2-assign.js. This file is the drawing: entities, layers,
 * selection helpers and a snapshot undo stack. Array tables are computed
 * when asked, never stored, so undo stays the size of the drawing.
 */
(function (root) {
  'use strict';

  var G = root.OmegaEditorV2Geom || (typeof require === 'function' ? require('./omega-editor-v2-geom.js') : null);
  var A = root.OmegaEditorV2Assign || (typeof require === 'function' ? require('./omega-editor-v2-assign.js') : null);

  var SCHEMA = 'omega.editor-v2/1';
  var HISTORY_LIMIT = 80;

  var LAYERS = [
    { id: 'site', name: 'Site', color: '#1F4E79' },
    { id: 'setback', name: 'Setbacks', color: '#B45309' },
    { id: 'obstruction', name: 'Obstructions', color: '#B91C1C' },
    { id: 'array', name: 'Arrays', color: '#1D4ED8' },
    { id: 'equipment', name: 'Equipment', color: '#0F766E' },
    { id: 'conduit', name: 'Conduit', color: '#6D28D9' },
    { id: 'annotation', name: 'Notes', color: '#334155' },
    { id: 'dimension', name: 'Dimensions', color: '#0F172A' }
  ];

  var EQUIP = {
    bess:        { label: 'BESS', w: 20, h: 8, kw: 0, kwh: 0 },
    pcs:         { label: 'PCS / inverter', w: 8, h: 4, kw: 0, kwh: 0 },
    transformer: { label: 'Transformer', w: 8, h: 6, kw: 0, kwh: 0 },
    meter:       { label: 'Meter', w: 2, h: 1.5, kw: 0, kwh: 0 },
    poi:         { label: 'Point of interconnection', w: 4, h: 4, kw: 0, kwh: 0 },
    charger:     { label: 'EV charger', w: 3, h: 2, kw: 0, kwh: 0 },
    bollard:     { label: 'Bollard', w: 0.5, h: 0.5, kw: 0, kwh: 0 }
  };

  function uid(prefix) {
    var s = '', i;
    for (i = 0; i < 12; i++) s += Math.floor(Math.random() * 16).toString(16);
    return (prefix || 'e') + '_' + s;
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function layers() {
    return LAYERS.map(function (l) {
      return { id: l.id, name: l.name, color: l.color, visible: true, locked: false };
    });
  }
  function layerById(doc, id) {
    var i, list = doc.layers || [];
    for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function find(doc, id) {
    var i, list = doc.entities || [];
    for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function create(seed) {
    seed = seed || {};
    var doc = {
      schema: SCHEMA,
      projectId: seed.projectId || uid('p'),
      remoteProjectId: seed.remoteProjectId || null,
      orgId: seed.orgId || null,
      workspaceRevision: seed.workspaceRevision || 0,
      name: seed.name || 'Untitled site',
      address: seed.address || '',
      anchor: seed.anchor || { lat: 41.8781, lng: -87.6298 },
      gridFt: seed.gridFt > 0 ? seed.gridFt : 5,
      angleStep: 90,
      layers: seed.layers || layers(),
      entities: seed.entities || [],
      assignment: A.normalize(seed.assignment || A.empty())
    };
    /* A guided build's electrical record, title-block facts and kind
       travel with the document. Dropping them on restore would make the
       next permit set forget what the build just wrote. */
    ['screen','billKwh','billName','costTotal','revenueYear1','netCost','siteScreen','designVerified','valueStack','grid','milestones','costLines','costRun','lastRun','solarDesign','state','city','zip'].forEach(function (key) {
      if (seed[key] !== undefined) doc[key] = clone(seed[key]);
    });
    if (seed.electrical) doc.electrical = clone(seed.electrical);
    if (seed.drawing) doc.drawing = clone(seed.drawing);
    if (seed.guided) doc.guided = clone(seed.guided);
    return doc;
  }

  function createState(doc) {
    return {
      doc: doc || create(),
      past: [],
      future: [],
      selection: []
    };
  }

  function commit(state, doc, selection) {
    /* a security fence follows the units it guards, in the same step */
    syncGuards(doc);
    state.past.push(clone(state.doc));
    if (state.past.length > HISTORY_LIMIT) state.past.shift();
    state.future = [];
    state.doc = doc;
    if (selection) state.selection = selection.slice();
    return state;
  }
  /* Undo and redo swap a clone of the whole document: entities of every
     type (including conduit runs), layers, and the customer assignment.
     A redo must not restore one list and leave another behind. */
  function undo(state) {
    if (!state.past.length) return false;
    state.future.push(clone(state.doc));
    state.doc = state.past.pop();
    state.selection = [];
    return true;
  }
  function redo(state) {
    if (!state.future.length) return false;
    state.past.push(clone(state.doc));
    state.doc = state.future.pop();
    state.selection = [];
    return true;
  }

  function withEntities(doc, entities) {
    var next = clone(doc);
    next.entities = entities;
    return next;
  }

  function add(state, entity) {
    var doc = clone(state.doc);
    entity = clone(entity);
    if (!entity.id) entity.id = uid('e');
    doc.entities.push(entity);
    commit(state, doc, [entity.id]);
    return entity.id;
  }
  function patch(state, id, fields) {
    var doc = clone(state.doc), i, hit = false;
    for (i = 0; i < doc.entities.length; i++) {
      if (doc.entities[i].id === id) {
        var k;
        for (k in fields) if (fields.hasOwnProperty(k)) doc.entities[i][k] = fields[k];
        hit = true;
      }
    }
    if (!hit) return false;
    commit(state, doc, state.selection.slice());
    return true;
  }
  function remove(state, ids) {
    var drop = {}, i, next = [];
    for (i = 0; i < ids.length; i++) drop[ids[i]] = true;
    for (i = 0; i < state.doc.entities.length; i++) if (!drop[state.doc.entities[i].id]) next.push(clone(state.doc.entities[i]));
    commit(state, withEntities(state.doc, next), []);
    return true;
  }
  function replaceAll(state, entities, selection) {
    commit(state, withEntities(state.doc, entities), selection || state.selection);
  }

  function groupIds(doc, ids) {
    var wanted = {}, i, e, gid, extra = {};
    for (i = 0; i < ids.length; i++) wanted[ids[i]] = true;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (wanted[e.id] && e.groupId) extra[e.groupId] = true;
    }
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.groupId && extra[e.groupId]) wanted[e.id] = true;
    }
    var out = [];
    for (gid in wanted) if (wanted.hasOwnProperty(gid)) out.push(gid);
    return out;
  }

  function applyShift(state, ids, fn) {
    var want = {}, i, list;
    ids = groupIds(state.doc, ids);
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    list = state.doc.entities.map(function (e) {
      if (!want[e.id]) return clone(e);
      var layer = layerById(state.doc, e.layer);
      if (layer && layer.locked) return clone(e);
      return fn(clone(e));
    });
    replaceAll(state, list, ids);
  }
  function move(state, ids, dx, dy) {
    applyShift(state, ids, function (e) { return G.moveEntity(e, dx, dy); });
  }
  function rotate(state, ids, origin, degrees) {
    applyShift(state, ids, function (e) { return G.rotateEntity(e, origin, degrees); });
  }
  function duplicate(state, ids, dx, dy) {
    var want = {}, copies = [], i, e, idMap = {}, nid;
    ids = withGuards(state.doc, groupIds(state.doc, ids));
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    var list = state.doc.entities.map(clone);
    for (i = 0; i < state.doc.entities.length; i++) {
      e = state.doc.entities[i];
      if (!want[e.id]) continue;
      nid = uid('e');
      idMap[e.id] = nid;
      var c = G.moveEntity(e, dx, dy);
      c.id = nid;
      copies.push(c);
    }
    for (i = 0; i < copies.length; i++) {
      if (copies[i].boundaryId && idMap[copies[i].boundaryId]) copies[i].boundaryId = idMap[copies[i].boundaryId];
      if (copies[i].groupId) copies[i].groupId = 'g_' + copies[i].groupId;
    }
    remapGuards(copies, idMap);
    replaceAll(state, list.concat(copies), copies.map(function (c) { return c.id; }));
  }
  function group(state, ids) {
    if (!ids || ids.length < 2) return false;
    var gid = uid('g'), want = {}, list, i;
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    list = state.doc.entities.map(function (e) {
      var c = clone(e);
      if (want[c.id]) c.groupId = gid;
      return c;
    });
    replaceAll(state, list, ids.slice());
    return gid;
  }
  function ungroup(state, ids) {
    var want = {}, gids = {}, i, e, list;
    ids = groupIds(state.doc, ids);
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    for (i = 0; i < state.doc.entities.length; i++) {
      e = state.doc.entities[i];
      if (want[e.id] && e.groupId) gids[e.groupId] = true;
    }
    list = state.doc.entities.map(function (ent) {
      var c = clone(ent);
      if (c.groupId && gids[c.groupId]) c.groupId = null;
      return c;
    });
    replaceAll(state, list, ids);
  }
  function align(state, ids, mode) {
    var items = [], i, e, shifts, list, want = {};
    ids = groupIds(state.doc, ids);
    for (i = 0; i < ids.length; i++) {
      e = find(state.doc, ids[i]);
      if (e) items.push({ id: e.id, box: G.boundsOf(e) });
    }
    shifts = G.align(items, mode);
    /* nothing to line up is not a change: no undo step, nothing unsaved */
    if (items.length < 2 || !moved(shifts)) return 0;
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    list = state.doc.entities.map(function (ent) {
      if (!shifts[ent.id]) return clone(ent);
      return G.moveEntity(ent, shifts[ent.id].dx, shifts[ent.id].dy);
    });
    replaceAll(state, list, ids);
    return moved(shifts);
  }
  function moved(shifts) {
    var k, n = 0;
    for (k in shifts) if (shifts.hasOwnProperty(k) && shifts[k] && (Math.abs(shifts[k].dx) > 1e-9 || Math.abs(shifts[k].dy) > 1e-9)) n++;
    return n;
  }
  function distribute(state, ids, axis) {
    var items = [], i, shifts, list;
    ids = groupIds(state.doc, ids);
    for (i = 0; i < ids.length; i++) {
      var e = find(state.doc, ids[i]);
      if (e) items.push({ id: e.id, box: G.boundsOf(e) });
    }
    shifts = G.distribute(items, axis);
    if (items.length < 3 || !moved(shifts)) return 0;
    list = state.doc.entities.map(function (ent) {
      if (!shifts[ent.id]) return clone(ent);
      return G.moveEntity(ent, shifts[ent.id].dx, shifts[ent.id].dy);
    });
    replaceAll(state, list, ids);
    return moved(shifts);
  }

  /* What stands on the drawing and takes ground from an array: the
     obstructions on a layer that is switched on, each with its ring and the
     height it carries (a building's own, where its source gave one). ONE
     list: the table fill keeps off these rings, and the solar design's shade
     reads the same ones, so a layer switched off is off for both. */
  function obstructions(doc) {
    var out = [], i, e, ring, h;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type !== 'obstruction') continue;
      var layer = layerById(doc, e.layer);
      if (layer && layer.visible === false) continue;
      ring = G.ringOf(e);
      if (!ring) continue;
      h = +e.heightFt > 0 ? +e.heightFt : (e.building && +e.building.heightFt > 0 ? +e.building.heightFt : null);
      out.push({ id: e.id, pts: ring, heightFt: h });
    }
    return out;
  }
  function exclusions(doc) {
    var list = obstructions(doc), out = [], i;
    for (i = 0; i < list.length; i++) out.push(list[i].pts);
    return out;
  }
  function boundaryEntity(doc, arrayEnt) {
    if (arrayEnt.boundaryId) return find(doc, arrayEnt.boundaryId);
    return arrayEnt;
  }
  /* The array as drawn. The rule is the geometry module's (layoutArray),
     which the solar design reads too. */
  function arrayLayout(doc, arrayEnt) {
    var host = boundaryEntity(doc, arrayEnt);
    var ring = host ? G.ringOf(host) : null;
    if (!ring) return { ok: false, reason: 'The boundary for this array is missing.' };
    return G.layoutArray(ring, exclusions(doc), arrayEnt);
  }

  /* ── Site protection for a unit (2026-12-29) ─────────────────────────
     A battery (or any unit) may stand on a concrete pad and inside a
     security fence, and both are the person's to size or to leave off: a
     site may not need the slab, or not one that big, and the clearance is
     the fire code's or the owner's, never one figure for every site.

       e.pad   { on, marginFt, w, h }   on the unit. Absent or on:false is
                                        no pad. w/h typed by hand win over
                                        the margin.
       fence.guard { ids[], clearFt, bollards, bollardOffsetFt,
                     bollardSpacingFt } on a closed `fence` entity. Its
                                        points are DERIVED from the units it
                                        names (their pads included) every
                                        time the document changes, so it is
                                        never dragged out of true; it goes
                                        when its last unit goes.

     The defaults are Site Map's own (pad margin 2 ft, fence 10.5 ft clear,
     bollards 2.33 ft off at 3 ft), so a site reads the same in both
     editors. */
  var PROTECT = { padMarginFt: 2, fenceClearFt: 10.5, bollardOffsetFt: 2.33, bollardSpacingFt: 3 };
  function amount(v, fallback, max) {
    var n = parseFloat(v);
    if (!isFinite(n) || n < 0) return fallback;
    return Math.min(n, max);
  }
  function r1(n) { return Math.round(n * 10) / 10; }
  function padOf(e) {
    if (!e || e.type !== 'equip' || !e.pad || e.pad.on === false) return null;
    var m = amount(e.pad.marginFt, PROTECT.padMarginFt, 50);
    var w = +e.pad.w > 0 ? Math.min(+e.pad.w, 1000) : (+e.w || 0) + 2 * m;
    var h = +e.pad.h > 0 ? Math.min(+e.pad.h, 1000) : (+e.h || 0) + 2 * m;
    if (!(w > 0) || !(h > 0)) return null;
    return { w: r1(w), h: r1(h), marginFt: m, custom: +e.pad.w > 0 || +e.pad.h > 0, sqFt: Math.round(w * h) };
  }
  /* the pad as a rectangle the geometry reads: centred on the unit, turned with it */
  function padRect(e) {
    var p = padOf(e);
    return p ? { x: +e.x || 0, y: +e.y || 0, w: p.w, h: p.h, rot: +e.rot || 0 } : null;
  }
  /* what a unit covers on the ground: its pad when it has one */
  function footprint(e) {
    return G.rectCorners(padRect(e) || e);
  }
  function guardBox(doc, fence, growFt) {
    var g = fence && fence.guard, ids = (g && g.ids) || [], i, k, e, c;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (i = 0; i < ids.length; i++) {
      e = find(doc, ids[i]);
      if (!e || e.type !== 'equip') continue;
      c = footprint(e);
      for (k = 0; k < c.length; k++) {
        if (c[k].x < minX) minX = c[k].x; if (c[k].x > maxX) maxX = c[k].x;
        if (c[k].y < minY) minY = c[k].y; if (c[k].y > maxY) maxY = c[k].y;
      }
    }
    if (!isFinite(minX)) return null;
    return { minX: r1(minX - growFt), minY: r1(minY - growFt), maxX: r1(maxX + growFt), maxY: r1(maxY + growFt) };
  }
  function boxRing(b) {
    return [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }];
  }
  function guardClear(fence) {
    return amount(fence && fence.guard && fence.guard.clearFt, PROTECT.fenceClearFt, 200);
  }
  function guardRing(doc, fence) {
    var b = guardBox(doc, fence, guardClear(fence));
    return b ? boxRing(b) : null;
  }
  /* The bollards a guard carries: evenly spaced round the units, the offset
     off their footprint, never further apart than the spacing asked for. */
  function guardBollards(doc, fence) {
    var g = fence && fence.guard, out = [];
    if (!g || !g.bollards) return out;
    var off = amount(g.bollardOffsetFt, PROTECT.bollardOffsetFt, 50);
    var gap = Math.max(1, amount(g.bollardSpacingFt, PROTECT.bollardSpacingFt, 50));
    var b = guardBox(doc, fence, off);
    if (!b) return out;
    var ring = boxRing(b), i, k, a, z, len, n;
    for (i = 0; i < 4; i++) {
      a = ring[i]; z = ring[(i + 1) % 4];
      len = Math.abs(z.x - a.x) + Math.abs(z.y - a.y);
      n = Math.max(1, Math.ceil(len / gap));
      for (k = 0; k < n; k++) out.push({ x: r1(a.x + (z.x - a.x) * k / n), y: r1(a.y + (z.y - a.y) * k / n) });
    }
    return out;
  }
  /* A copied guard fence guards the COPIES of its units. Copied without
     them it is a plain fence: two fences never guard one unit. */
  function remapGuards(copies, idMap) {
    var i, k, g, ids;
    for (i = 0; i < copies.length; i++) {
      g = copies[i].type === 'fence' ? copies[i].guard : null;
      if (!g) continue;
      ids = [];
      for (k = 0; k < (g.ids || []).length; k++) if (idMap[g.ids[k]]) ids.push(idMap[g.ids[k]]);
      if (ids.length) g.ids = ids;
      else delete copies[i].guard;
    }
    return copies;
  }
  /* A unit's security fence is the unit's: copied or duplicated, the fence
     comes with it when EVERY unit it guards is in the set (a yard round
     several units is not copied by copying one of them). */
  function withGuards(doc, ids) {
    var want = {}, out = ids.slice(), i, k, e, all;
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type !== 'fence' || !e.guard || want[e.id]) continue;
      all = (e.guard.ids || []).length > 0;
      for (k = 0; all && k < e.guard.ids.length; k++) if (!want[e.guard.ids[k]]) all = false;
      if (all) out.push(e.id);
    }
    return out;
  }
  /* the guard fence a unit stands inside, if any */
  function guardOf(doc, id) {
    var i, e;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type === 'fence' && e.guard && e.guard.ids && e.guard.ids.indexOf(id) >= 0) return e;
    }
    return null;
  }
  function syncGuards(doc) {
    if (!doc || !doc.entities) return doc;
    var keep = null, i, k, e, live, ring;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type !== 'fence' || !e.guard) { if (keep) keep.push(e); continue; }
      live = [];
      for (k = 0; k < (e.guard.ids || []).length; k++) {
        var u = find(doc, e.guard.ids[k]);
        if (u && u.type === 'equip' && live.indexOf(u.id) < 0) live.push(u.id);
      }
      if (!live.length) {
        /* its last unit is gone: the fence goes with it */
        if (!keep) keep = doc.entities.slice(0, i);
        continue;
      }
      e.guard.ids = live;
      ring = guardRing(doc, e);
      if (ring) { e.pts = ring; e.closed = true; }
      if (keep) keep.push(e);
    }
    if (keep) doc.entities = keep;
    return doc;
  }
  /* Put a security fence round these units (one fence, one yard). A unit
     already inside another guard moves to this one. */
  function guard(state, ids, opts) {
    var doc = clone(state.doc), want = [], i, k, e;
    opts = opts || {};
    for (i = 0; i < ids.length; i++) {
      e = find(doc, ids[i]);
      if (e && e.type === 'equip' && want.indexOf(e.id) < 0) want.push(e.id);
    }
    if (!want.length) return null;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type !== 'fence' || !e.guard) continue;
      for (k = 0; k < want.length; k++) {
        var at = (e.guard.ids || []).indexOf(want[k]);
        if (at >= 0) e.guard.ids.splice(at, 1);
      }
    }
    var fence = {
      id: uid('e'), type: 'fence', layer: 'site', closed: true, pts: [],
      guard: {
        ids: want,
        clearFt: amount(opts.clearFt, PROTECT.fenceClearFt, 200),
        bollards: !!opts.bollards,
        bollardOffsetFt: PROTECT.bollardOffsetFt,
        bollardSpacingFt: PROTECT.bollardSpacingFt
      }
    };
    doc.entities.push(fence);
    commit(state, doc, state.selection.slice());
    return fence.id;
  }
  function patchGuard(state, fenceId, fields) {
    var doc = clone(state.doc), e = find(doc, fenceId), k;
    if (!e || !e.guard) return false;
    for (k in fields) if (fields.hasOwnProperty(k)) e.guard[k] = fields[k];
    commit(state, doc, state.selection.slice());
    return true;
  }
  /* what protection the drawing carries, for the takeoff and the run */
  function protection(doc) {
    var pads = 0, padSqFt = 0, fences = 0, fenceFt = 0, bollards = 0, i, e, p, k;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type === 'equip') {
        p = padOf(e);
        if (p) { pads++; padSqFt += p.sqFt; }
      } else if (e.type === 'fence' && e.guard && e.pts && e.pts.length > 1) {
        fences++;
        for (k = 0; k < e.pts.length; k++) fenceFt += G.dist(e.pts[k], e.pts[(k + 1) % e.pts.length]);
        bollards += guardBollards(doc, e).length;
      }
    }
    return { pads: pads, padSqFt: padSqFt, fences: fences, fenceFt: Math.round(fenceFt), bollards: bollards };
  }

  function summary(doc) {
    var solarKw = 0, solarAc = 0, tables = 0, modules = 0, arrays = 0;
    var bessKw = 0, bessKwh = 0, bessN = 0, chargers = 0, chargerKw = 0, derKw = 0, one;
    var i, e, lay;
    for (i = 0; i < doc.entities.length; i++) {
      e = doc.entities[i];
      if (e.type === 'array') {
        lay = arrayLayout(doc, e);
        if (lay.ok) {
          arrays++;
          solarKw += lay.kw;
          solarAc += lay.kwAc;
          tables += lay.tableCount;
          modules += lay.moduleCount;
        }
      } else if (e.type === 'equip' && e.key === 'bess') {
        bessN++;
        bessKw += +e.kw || 0;
        bessKwh += +e.kwh || 0;
      } else if (e.type === 'equip' && e.key === 'charger') {
        chargers++;
        chargerKw += +e.kw || 0;
      } else if ((e.type === 'equip' || e.type === 'rect') && (e.key === 'pv' || e.key === 'wind' || e.key === 'genset')) {
        one = +e.kw || +e.derKw || 0;
        derKw += one;
        if (e.key === 'pv') solarKw += one;
      }
    }
    return {
      solarKwDc: Math.round(solarKw * 10) / 10,
      solarKwAc: Math.round(solarAc),
      tableCount: tables,
      moduleCount: modules,
      arrayCount: arrays,
      bessKw: bessKw,
      bessKwh: bessKwh,
      bessCount: bessN,
      chargerCount: chargers,
      /* 8 stalls at 7.7 kW read 61.6, never 61.60000000000001 */
      chargerKw: Math.round(chargerKw * 10) / 10,
      derKw: derKw,
      entityCount: doc.entities.length
    };
  }

  function setMeta(state, fields) {
    var doc = clone(state.doc), k;
    for (k in fields) if (fields.hasOwnProperty(k) && k !== 'entities' && k !== 'schema') doc[k] = fields[k];
    if (fields.assignment) doc.assignment = A.normalize(fields.assignment);
    commit(state, doc, state.selection.slice());
  }

  function serialize(doc) { return clone(doc); }
  function restore(raw) {
    if (!raw || raw.schema !== SCHEMA) throw new Error('This file is not an Omega Maximus drawing.');
    var doc = create(raw);
    doc.projectId = raw.projectId || doc.projectId;
    doc.entities = clone(raw.entities || []);
    doc.layers = raw.layers && raw.layers.length ? clone(raw.layers) : layers();
    doc.assignment = A.normalize(raw.assignment || A.empty());
    return doc;
  }

  var api = {
    SCHEMA: SCHEMA,
    LAYERS: LAYERS,
    EQUIP: EQUIP,
    uid: uid,
    clone: clone,
    create: create,
    createState: createState,
    commit: commit,
    undo: undo,
    redo: redo,
    add: add,
    patch: patch,
    remove: remove,
    move: move,
    rotate: rotate,
    duplicate: duplicate,
    group: group,
    ungroup: ungroup,
    align: align,
    distribute: distribute,
    groupIds: groupIds,
    find: find,
    layerById: layerById,
    arrayLayout: arrayLayout,
    obstructions: obstructions,
    boundaryEntity: boundaryEntity,
    PROTECT: PROTECT,
    padOf: padOf,
    padRect: padRect,
    footprint: footprint,
    guard: guard,
    patchGuard: patchGuard,
    guardOf: guardOf,
    guardRing: guardRing,
    guardBollards: guardBollards,
    syncGuards: syncGuards,
    remapGuards: remapGuards,
    withGuards: withGuards,
    protection: protection,
    summary: summary,
    setMeta: setMeta,
    serialize: serialize,
    restore: restore,
    VERSION: 'editor-v2-doc/1'
  };
  root.OmegaEditorV2Doc = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : global);
