/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * omega-editor-v2-app.js — Omega Maximus ("editor maximum"; Site Plan while it
 * was built), the editor beside Site Map at /editor-v2.
 *
 * Drawing state lives in omega-editor-v2-doc.js. This file is the page:
 * the canvas, the command line, save-on-this-computer, and the customer
 * dialog. Sections are Site, Design, Analyze, Outputs, and Funding.
 * Sign-in is omega-editor-v2-auth.js: the same Firebase project and
 * persisted session as Site Map. This file does not write a workspace.
 */
(function (root) {
  'use strict';

  var G, D, A, B, X, R;
  var state, tool = 'select', equipKey = null, mapOn = true, dirty = false, savedOnce = false, saving = false, lastSaveLocation = 'local';
  var editSeq = 0, runEdit = -1;
  var snaps = { grid: true, endpoint: true, midpoint: true, edge: true, angle: false };
  var view = { cx: 200, cy: 140, pxPerFt: 1.5 };
  var gridView = null, gridFit = false;
  var draft = null, drag = null, box = null, pan = null, space = false, held = null;
  var clipboard = null, pasteN = 0, lastSnap = null, cursor = null;
  var lockedOut = false;   /* Omega Maximus is not on the plan: the lock card is the page */
  var raf = 0, cssW = 1, cssH = 1, dpr = 1, propSig = '';
  var tiles = {}, mapNote = '', mapAt = null, recoverTimer = 0, section = 'design';
  /* Parcel lines: their own tiles over the photo, the point the card is
     about (the site point, or the map centre when asked), the source the
     tiles were built from, and the anchor last looked up. */
  var ptiles = {}, parcelSrc = '', parcelAt = null, parcelCard = true, parcelKey = '';
  var PROJECTS = 'omega.editorV2.projects';

  var POINT_TOOL = {
    line: 1, polyline: 1, rect: 1, circle: 1, dim: 1, dist: 1, text: 1, callout: 1,
    obstruction: 1, fence: 1, conduit: 1, equip: 1, move: 1
  };
  var COMMAND = {
    L: 'line', LINE: 'line', PL: 'polyline', PLINE: 'polyline', POLYLINE: 'polyline',
    REC: 'rect', RECT: 'rect', RECTANGLE: 'rect', C: 'circle', CIRCLE: 'circle',
    DIM: 'dim', DIST: 'dist', DI: 'dist', TEXT: 'text', T: 'text',
    OFFSET: 'offset', FENCE: 'fence', CONDUIT: 'conduit', PAN: 'pan',
    SELECT: 'select', V: 'select', MOVE: 'move', M: 'move',
    ERASE: 'erase', E: 'erase', U: 'undo', UNDO: 'undo', REDO: 'redo',
    ARRAY: 'array', FIT: 'zoom-ext', Z: 'zoom-ext', HELP: 'help', NEW: 'new',
    '3D': 'view3d', VIEW3D: 'view3d', '2D': 'view2d', PLAN: 'view2d'
  };

  var PROMPT = {
    select: 'Select an object. Drag left to right to enclose, right to left to cross.',
    pan: 'Drag to pan. The wheel zooms at the cursor.',
    line: 'Line: click the first point, or type 10,20.',
    polyline: 'Polyline: click points. Enter finishes, C closes.',
    rect: 'Rectangle: click two opposite corners.',
    circle: 'Circle: click the center, then the radius, or type the radius.',
    dim: 'Dimension: click the two points to measure.',
    dist: 'Measure: click two points. Nothing is added to the drawing.',
    text: 'Text: click where the note goes, then type it and press Enter.',
    callout: 'Callout: click the point, click the label, then type the words.',
    offset: 'Setback: select a closed shape, then type the distance in feet.',
    obstruction: 'Obstruction: click the corners. Enter closes the shape.',
    fence: 'Fence: click points. Enter finishes.',
    conduit: 'Conduit: click points. Enter finishes.',
    equip: 'Click to place the equipment.',
    move: 'Move: click a base point, then a destination.'
  };

  function $(id) { return document.getElementById(id); }
  function boot() {
    G = root.OmegaEditorV2Geom;
    D = root.OmegaEditorV2Doc;
    A = root.OmegaEditorV2Assign;
    B = root.OmegaEditorV2Bridge;
    X = root.OmegaEditorV2Export;
    R = root.OmegaEditorV2Recovery;
    if (!G || !D || !A || !B || !X || !R) {
      setStatus('The drawing libraries did not load.', true);
      return;
    }
    state = D.createState(sample());
    if (root.OmegaEditorV2Solar && root.OmegaEditorV2Solar.attach) {
      root.OmegaEditorV2Solar.attach({
        getDoc: function () { return state.doc; },
        setMeta: function (meta) { D.setMeta(state, meta); afterChange(); },
        setStatus: setStatus
      });
    }
    bind();
    resize();
    fit(false);
    refresh();
    var recovering = offerRecovery(null, null);
    if (root.OmegaEditorV2Hooks) {
      root.OmegaEditorV2Hooks.register('permit', function (ctx) {
        if (ctx && ctx.reason === 'build') return true;
        openOutputs('permit');
        return true;
      });
      root.OmegaEditorV2Hooks.register('sld', function (ctx) {
        if (ctx && ctx.reason === 'build') return true;
        openOutputs('sld');
        return true;
      });
    }
    if (!recovering) setStatus('Sample site loaded.');
    checkAccess();
    if (root.OmegaEditorV2Auth && root.OmegaEditorV2Auth.onSignIn) root.OmegaEditorV2Auth.onSignIn(function () { checkAccess(); });
    /* Parcel lines are a view setting this browser remembers. */
    if (root.OmegaEditorV2Parcels && root.OmegaEditorV2Parcels.remembered()) setParcels(true);
    /* Icons too; and Google's satellite starts under the drawing */
    setIcons(rememberedIcons());
    if (root.OmegaEditorV2Satellite) root.OmegaEditorV2Satellite.start($('gsat'), function () { layoutMap(); requestDraw(); });
    var projectParam = /[?&]id=([A-Za-z0-9_-]+)/.exec(location.search);
    if (projectParam && !recovering) loadWorkspace(projectParam[1]);
    if (root.OmegaEditorV2Hooks) root.OmegaEditorV2Hooks.register('funding', function () { pushMarketplace(); return true; });
    var Bld = root.OmegaEditorV2Build;
    if (Bld && Bld.resume) {
      if (recovering) {
        $('dlg-recover').addEventListener('close', function once() {
          $('dlg-recover').removeEventListener('close', once);
          Bld.resume(state, placedCtx());
        });
      } else Bld.resume(state, placedCtx());
    }
    $('cmd').focus();
    if (root.OmegaEditorV2Hooks && root.OmegaEditorV2View3D) {
      root.OmegaEditorV2Hooks.register('view3d', function (ctx) {
        if (ctx && ctx.reason === 'build') return true;
        open3d();
        return true;
      });
    }
  }

  function sample() {
    var doc = D.create({
      name: 'Sample industrial site',
      address: 'Sample parcel',
      anchor: { lat: 33.306, lng: -112.074 },
      assignment: {
        customerName: 'Sample customer',
        stakeholders: [
          { role: 'contact', name: 'Site contact', company: 'Sample customer' },
          { role: 'sales', name: 'Sales', company: 'ClearSky' },
          { role: 'installer', company: 'Sample installer' }
        ]
      }
    });
    var parcel = { id: D.uid('e'), type: 'polygon', layer: 'site', closed: true, pts: [
      { x: 0, y: 0 }, { x: 420, y: 0 }, { x: 420, y: 280 }, { x: 0, y: 280 }
    ]};
    doc.entities.push(parcel);
    doc.entities.push({
      id: D.uid('e'), type: 'array', layer: 'array', boundaryId: parcel.id,
      mount: 'fixed-ground', setbackFt: 15
    });
    doc.entities.push({
      id: D.uid('e'), type: 'obstruction', layer: 'obstruction', closed: true,
      pts: [{ x: 300, y: 170 }, { x: 390, y: 170 }, { x: 390, y: 245 }, { x: 300, y: 245 }]
    });
    doc.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS', x: 48, y: 36, w: 28, h: 10, rot: 0, kw: 500, kwh: 1000 });
    doc.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'pcs', label: 'PCS', x: 78, y: 36, w: 8, h: 4, rot: 0, kw: 250, kwh: 0 });
    /* the transformer and the meter stand in the setback strip by the lot
       line, far enough apart for their names: at y 18 and 16 they stood on
       the first row of tables */
    doc.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'transformer', label: 'Transformer', x: 84, y: 8, w: 8, h: 6, rot: 0 });
    doc.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'meter', label: 'Meter', x: 40, y: 8, w: 3, h: 2, rot: 0 });
    doc.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'poi', label: 'POI', x: 12, y: 12, w: 4, h: 4, rot: 0 });
    doc.entities.push({
      id: D.uid('e'), type: 'conduit', layer: 'conduit', spec: 'RMC',
      pts: [{ x: 12, y: 12 }, { x: 12, y: 36 }, { x: 48, y: 36 }]
    });
    doc.entities.push({ id: D.uid('e'), type: 'dim', layer: 'dimension', a: { x: 0, y: 0 }, b: { x: 420, y: 0 }, offset: -14 });
    doc.entities.push({
      id: D.uid('e'), type: 'callout', layer: 'annotation',
      target: { x: 345, y: 200 }, anchor: { x: 250, y: 255 }, text: 'Existing building'
    });
    return doc;
  }

  function bind() {
    window.addEventListener('resize', function () { resize(); requestDraw(); });
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', function (ev) { if (ev.key === ' ') space = false; });
    $('cmd').addEventListener('keydown', onCommandKey);
    $('project-name').addEventListener('change', function () {
      D.setMeta(state, { name: this.value.trim() || 'Untitled site' });
      afterChange();
    });
    $('btn-save').addEventListener('click', saveWorkspace);
    $('btn-local-save').addEventListener('click', saveLocal);
    $('btn-feedback').addEventListener('click', sendFeedback);
    $('btn-open').addEventListener('click', openDialog);
    $('btn-new').addEventListener('click', function () { confirmDirty(blank); });
    $('btn-help').addEventListener('click', function () { $('dlg-help').showModal(); });
    $('help-close').addEventListener('click', function () { $('dlg-help').close(); });
    $('open-close').addEventListener('click', function () { $('dlg-open').close(); });
    var stages = document.querySelectorAll('#stages button');
    for (var s = 0; s < stages.length; s++) stages[s].addEventListener('click', function () { setSection(this.getAttribute('data-stage')); });
    $('next-action').addEventListener('click', function () { nextStep().run(); });
    $('site-yes').addEventListener('click', siteYes);
    /* the site address, the first thing on the Site tab: Enter or the button
       (kept from taking the field's focus, so its first click lands) */
    $('site-address-go').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); locate(this.value); } });
    $('site-address-find').addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    $('site-address-find').addEventListener('click', function () { locate($('site-address-go').value); });
    $('site-parcels').addEventListener('click', function () { var P = root.OmegaEditorV2Parcels; if (P) setParcels(!P.enabled()); });
    $('site-buildings').addEventListener('click', function () { findBuildings(false); });
    bindBuildable();
    $('dlg-market').addEventListener('close', onMarketClose);
    $('site-no').addEventListener('click', function () { $('site-no-box').hidden = false; $('site-reason').focus(); });
    $('site-reason-save').addEventListener('click', siteNoSave);
    $('build-cancel').addEventListener('click', function () {
      if (root.OmegaEditorV2Build && root.OmegaEditorV2Build.clearDraft) root.OmegaEditorV2Build.clearDraft();
      $('dlg-build').close();
    });
    $('side').addEventListener('change', onSideChange);
    $('btn-side').addEventListener('click', function () {
      var side = $('side'), open = side.classList.toggle('open');
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    $('customer-btn').addEventListener('click', openCustomer);
    $('btn-add-party').addEventListener('click', function () { addPartyRow({ role: 'contact' }); });
    $('cust-cancel').addEventListener('click', function () { $('dlg-customer').close(); });
    $('cust-form').addEventListener('submit', saveCustomer);
    $('file-import').addEventListener('change', onImport);
    var buttons = document.querySelectorAll('[data-tool],[data-act],[data-equip],[data-hook],[data-build],[data-output]');
    for (var i = 0; i < buttons.length; i++) buttons[i].addEventListener('click', onButton);
    $('analyze-close').addEventListener('click', function () { setSection('design'); });
    $('outputs-close').addEventListener('click', function () { setSection('design'); });
    $('parcel-detail-close').addEventListener('click', function () { parcelCard = false; paintParcelCard(); });
    $('parcel-use').addEventListener('click', useParcel);
    $('parcel-here').addEventListener('click', parcelHere);
    if (root.OmegaEditorV2Parcels) root.OmegaEditorV2Parcels.onChange(function () { layoutMap(); paintParcelCard(); requestDraw(); });
    if ($('grid-detail-close') && root.OmegaEditorV2Grid) {
      $('grid-detail-close').addEventListener('click', function () { root.OmegaEditorV2Grid.hideCard(); paintGridCard(); });
    }
    if ($('grid-detail-back') && root.OmegaEditorV2Grid) {
      $('grid-detail-back').addEventListener('click', function () { root.OmegaEditorV2Grid.clearPick(); paintGridCard(); });
    }
    if (root.OmegaEditorV2Grid) {
      root.OmegaEditorV2Grid.onChange(function () {
        var Grid = root.OmegaEditorV2Grid;
        if (Grid.enabled()) {
          var focus = Grid.focus();
          if (focus && !gridFit) {
            if (!gridView) gridView = { cx: view.cx, cy: view.cy, pxPerFt: view.pxPerFt };
            gridFit = true;
            fitGridFocus(focus);
          }
        } else if (gridView) {
          view.cx = gridView.cx;
          view.cy = gridView.cy;
          view.pxPerFt = gridView.pxPerFt;
          gridView = null;
          gridFit = false;
          layoutMap();
        }
        refreshLayers();
        paintGridCard();
        requestDraw();
        if (section === 'analyze' && root.OmegaEditorV2Analyze) root.OmegaEditorV2Analyze.show(state);
      });
    }
    var cv = $('cv');
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointerleave', function () { cursor = null; requestDraw(); });
    cv.addEventListener('wheel', onWheel, { passive: false });
    /* The ribbon is one long strip, longer than a laptop is wide: a mouse
       wheel rolls along it (a trackpad already swipes sideways), so View and
       its Icons switch are a roll away, not hidden past the edge. */
    $('ribbon-main').addEventListener('wheel', function (ev) {
      var rb = $('ribbon-main'), dy = ev.deltaMode === 1 ? ev.deltaY * 32 : ev.deltaY, was = rb.scrollLeft;
      if (ev.ctrlKey || ev.shiftKey || !dy || Math.abs(ev.deltaY) <= Math.abs(ev.deltaX) || rb.scrollWidth <= rb.clientWidth) return;
      rb.scrollLeft = was + dy;
      if (rb.scrollLeft !== was) ev.preventDefault();
    }, { passive: false });
    /* the stage never scrolls (editor-v2.html #stage): where the browser
       has no overflow:clip, a scroll is put back at once */
    $('stage').addEventListener('scroll', function () { var st = $('stage'); if (st.scrollLeft || st.scrollTop) { st.scrollLeft = 0; st.scrollTop = 0; } });
    cv.addEventListener('contextmenu', function (ev) {
      ev.preventDefault();
      if (held) { heldTurn(); return; }
      if (draft && (draft.mode === 'polyline' || draft.mode === 'fence' || draft.mode === 'conduit' || draft.mode === 'obstruction')) finishChain(false);
    });
    $('dlg-confirm').addEventListener('close', onConfirmClose);
    $('recover-restore').addEventListener('click', restoreDraft);
    $('recover-discard').addEventListener('click', discardDraft);
    window.addEventListener('beforeunload', function (ev) {
      if (!R.shouldWarnOnClose(dirty, saving)) return;
      ev.preventDefault();
      ev.returnValue = '';
    });
  }

  var confirmNext = null;
  function confirmDirty(next) {
    if (!dirty) { next(); return; }
    confirmNext = next;
    $('confirm-copy').textContent = '“' + (state.doc.name || 'This project') + '” has unsaved changes on this computer.';
    $('dlg-confirm').showModal();
  }
  function onConfirmClose() {
    var v = $('dlg-confirm').returnValue, next = confirmNext;
    confirmNext = null;
    if (!next) return;
    if (v === 'save') { saveWorkspace().then(function (ok) { if (ok) next(); }); }
    else if (v === 'discard') { R.drop(localStorage); next(); }
  }

  function onButton(ev) {
    var b = ev.currentTarget;
    var act = b.getAttribute('data-act');
    var eq = b.getAttribute('data-equip');
    var tl = b.getAttribute('data-tool');
    var hook = b.getAttribute('data-hook');
    var buildId = b.getAttribute('data-build');
    var output = b.getAttribute('data-output');
    if (output) { previewOutput(output); return; }
    if (buildId) { openBuild(buildId); return; }
    if (hook) { invokeHook(hook); return; }
    if (tl) setTool(tl);
    else if (eq) setEquip(eq);
    else if (act) runAct(act);
  }

  function setTool(name) {
    if (held) { held = null; paintBuildPrompt(); }
    tool = name;
    equipKey = null;
    draft = name === 'offset' ? { mode: 'offset', pts: [] } : null;
    paintTools();
    setStatus(PROMPT[name] || PROMPT.select);
    requestDraw();
    $('cmd').focus();
  }
  function setEquip(key) {
    if (held) { held = null; paintBuildPrompt(); }
    tool = 'equip';
    equipKey = key;
    draft = null;
    paintTools();
    var spec = D.EQUIP[key] || { label: key };
    setStatus('Click to place a ' + spec.label + '. Press Esc when you are done.');
    $('cmd').focus();
  }
  function paintTools() {
    var nodes = document.querySelectorAll('[data-tool]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-pressed', nodes[i].getAttribute('data-tool') === tool ? 'true' : 'false');
    }
    $('cv').className = 'tool-' + tool + (pan ? ' is-panning' : '');
  }

  function runAct(act) {
    /* each says what it did: the line before it ("Erased.") is no longer true */
    var was = state.selection.slice();
    if (act === 'undo') { if (D.undo(state)) { keepSelection(was); afterChange(); refreshProps(true); setStatus('Undone. Redo puts it back.'); } else setStatus('Nothing to undo.'); }
    else if (act === 'redo') { if (D.redo(state)) { keepSelection(was); afterChange(); refreshProps(true); setStatus('Redone.'); } else setStatus('Nothing to redo.'); }
    else if (act === 'erase') erase();
    else if (act === 'array') fillArray();
    else if (act === 'group') doGroup();
    else if (act === 'ungroup') doUngroup();
    else if (act.indexOf('align-') === 0) doAlign(act.slice(6));
    else if (act === 'dist-x') doDistribute();
    else if (act === 'zoom-ext') fit(true);
    else if (act === 'map') { mapOn = !mapOn; pressed('map', mapOn); requestDraw(); layoutMap(); setStatus(mapOn ? 'Aerial photo on.' : 'Aerial photo off. The drawing is still to scale.'); }
    else if (act === 'snap-grid') { snaps.grid = !snaps.grid; pressed('snap-grid', snaps.grid); setStatus(snaps.grid ? 'Grid snap on.' : 'Grid snap off.'); }
    else if (act === 'snap-end') { toggleOsnap(); }
    else if (act === 'ortho') { snaps.angle = !snaps.angle; pressed('ortho', snaps.angle); setStatus(snaps.angle ? 'Ortho on.' : 'Ortho off.'); }
    else if (act === 'icons') { setIcons(!iconsOn); setStatus(iconsOn ? 'Icons on: each piece is drawn as what it is.' : 'Icons off: each piece is its outline.'); }
    else if (act === 'png') exportPng();
    else if (act === 'pdf') exportPdf();
    else if (act === 'dxf') exportDxf();
    else if (act === 'json') exportJson();
    else if (act === 'import') $('file-import').click();
    else if (act === 'copy') copySel();
    else if (act === 'delete') erase();
    else if (act === 'paste') paste();
    else if (act === 'outputs') setSection(section === 'outputs' ? 'design' : 'outputs');
    else if (act === 'run') runNumbers();
    else if (act === 'quote') setSection('funding');
    else if (act === 'view3d') open3d();
    else if (act === 'view2d' && view3dOpen()) root.OmegaEditorV2View3D.close();
  }
  function view3dOpen() {
    var V = root.OmegaEditorV2View3D;
    return !!(V && V.isOpen && V.isOpen());
  }
  function mark3d(on) {
    var b = $('btn-3d');
    if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    pressed('view3d', on);
  }
  function open3d() {
    var V = root.OmegaEditorV2View3D;
    if (!V) { setStatus('The 3D view did not load.', true); return; }
    if (V.isOpen()) { V.close(); return; }
    var opened = V.open({
      doc: state.doc,
      selection: state.selection.slice(),
      summary: D.summary(state.doc),
      host: $('workspace'),
      onSelection: function (ids) { state.selection = (ids || []).slice(); },
      onClose: function (ids, civil) {
        mark3d(false);
        if (ids) state.selection = ids.slice();
        if (civil && civil.source === 'usgs-3dep') state.doc.civil3d = civil;
        refresh();
        setStatus('Back on the plan.');
      }
    });
    if (!opened || opened.ok === false) {
      mark3d(false);
      setStatus('The 3D view did not open.', true);
      return;
    }
    mark3d(true);
    setStatus('3D. Drag to look around the site. Type 2D to return to the plan.');
  }
  /* Icons: a view setting this browser remembers */
  var iconsOn = false, ICONS_PREF = 'omegaMaximusIcons';
  function rememberedIcons() { try { return root.localStorage.getItem(ICONS_PREF) === '1'; } catch (e) { return false; } }
  function setIcons(on) {
    iconsOn = !!on;
    try { root.localStorage.setItem(ICONS_PREF, iconsOn ? '1' : '0'); } catch (e) { /* this visit only */ }
    pressed('icons', iconsOn);
    requestDraw();
  }
  function pressed(act, on) {
    var nodes = document.querySelectorAll('[data-act="' + act + '"]');
    for (var i = 0; i < nodes.length; i++) nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function toggleOsnap() {
    var on = !(snaps.endpoint && snaps.midpoint && snaps.edge);
    snaps.endpoint = snaps.midpoint = snaps.edge = on;
    pressed('snap-end', on);
    setStatus(on ? 'Endpoint, midpoint and edge snaps are on.' : 'Object snaps are off.');
  }

  function onKey(ev) {
    if (lockedOut) return;
    if (ev.key === ' ') {
      var tag = ev.target && ev.target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') { space = true; ev.preventDefault(); }
    }
    if (fieldTyping(ev) && ev.target.id !== 'cmd') return;
    if (held && heldKey(ev)) return;
    var meta = ev.ctrlKey || ev.metaKey;
    if (meta && (ev.key === 'z' || ev.key === 'Z') && !ev.shiftKey) {
      if (ev.target.id === 'cmd' && $('cmd').value) return;
      ev.preventDefault(); runAct('undo');
    } else if (meta && (ev.key === 'y' || ev.key === 'Y' || (ev.shiftKey && (ev.key === 'z' || ev.key === 'Z')))) {
      ev.preventDefault(); runAct('redo');
    } else if (meta && (ev.key === 's' || ev.key === 'S')) { ev.preventDefault(); saveWorkspace(); }
    else if (meta && (ev.key === 'c' || ev.key === 'C') && ev.target.id !== 'cmd') { copySel(); }
    else if (meta && (ev.key === 'v' || ev.key === 'V') && ev.target.id !== 'cmd') { ev.preventDefault(); paste(); }
    else if (meta && (ev.key === 'd' || ev.key === 'D')) { ev.preventDefault(); doDuplicate(); }
    else if (meta && (ev.key === 'g' || ev.key === 'G')) {
      ev.preventDefault();
      if (ev.shiftKey) runAct('ungroup'); else doGroup();
    } else if (meta && (ev.key === 'a' || ev.key === 'A') && ev.target.id !== 'cmd') {
      ev.preventDefault();
      state.selection = state.doc.entities.map(function (e) { return e.id; });
      refresh();
      setStatus(state.selection.length ? state.selection.length + ' selected. Esc clears the selection.' : 'Nothing on the drawing to select.');
    } else if (ev.key === 'Escape') {
      if (view3dOpen() || (ev.target && ev.target.id === 'cmd')) return;
      cancel();
    } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && ev.target.id !== 'cmd' && !fieldTyping(ev)) {
      if (view3dOpen()) return;
      ev.preventDefault(); erase();
    } else if (ev.key === 'F3') { ev.preventDefault(); toggleOsnap(); }
    else if (ev.key === 'F7') { ev.preventDefault(); runAct('snap-grid'); }
    else if (ev.key === 'F8') { ev.preventDefault(); runAct('ortho'); }
    else if (ev.key === '?' && ev.target.id !== 'cmd') $('dlg-help').showModal();
    else if (ev.key === 'Enter' && ev.target.id !== 'cmd') finishChain(false);
    /* Typing goes to the command line. A click on the plan takes the cursor
       out of it, so "Second point." and "type the distance" were answered
       by keys that went nowhere. */
    else if (!meta && !ev.altKey && ev.key && ev.key.length === 1 && ev.key !== ' ' && ev.target.id !== 'cmd' &&
             !view3dOpen() && !document.querySelector('dialog[open]')) $('cmd').focus();
  }
  function fieldTyping(ev) {
    var t = ev.target;
    if (!t || !t.tagName) return false;
    return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
  }
  function onCommandKey(ev) {
    /* a held build: Esc puts it away, Enter on an empty line puts it down */
    if (held && (ev.key === 'Escape' || (ev.key === 'Enter' && !$('cmd').value.trim()))) { heldKey(ev); ev.stopPropagation(); return; }
    if (ev.key === 'Enter') { ev.preventDefault(); submit($('cmd').value); $('cmd').value = ''; }
    else if (ev.key === 'Escape') {
      ev.preventDefault();
      if (view3dOpen()) { root.OmegaEditorV2View3D.close(); return; }
      cancel();
    }
  }
  function submit(raw) {
    var s = String(raw || '').trim();
    if (view3dOpen()) {
      var back = s.toUpperCase();
      if (back === '2D' || back === 'PLAN' || back === 'CLOSE') { root.OmegaEditorV2View3D.close(); return; }
      if (back === '3D' || back === 'VIEW3D') return;
      if (back === 'HELP') { $('dlg-help').showModal(); return; }
      if (!s) return;
      setStatus('Type 2D to return to the plan.', true);
      return;
    }
    if (draft && draft.wait === 'text') { commitText(s); return; }
    if ((tool === 'offset' || (draft && draft.mode === 'offset')) && isFinite(parseFloat(s)) && s.indexOf(',') < 0 && s.indexOf('<') < 0) {
      doOffset(parseFloat(s));
      return;
    }
    if (draft && draft.pts && draft.pts.length && s.toUpperCase() === 'C' && (draft.mode === 'polyline' || draft.mode === 'fence' || draft.mode === 'conduit')) {
      finishChain(true); return;
    }
    // A point is accepted on the first keystroke. The tool does not have to
    // be waiting on a click before 10,20, 25<45 or @5,0 means a coordinate.
    var pointTool = POINT_TOOL[tool] || (draft && draft.mode && POINT_TOOL[draft.mode]);
    if (pointTool && s) {
      var base = draft && draft.pts && draft.pts.length ? draft.pts[draft.pts.length - 1] : null;
      var parsed = G.parseEntry(s, base, cursor);
      if (!parsed.error) { acceptPoint(parsed.point); return; }
      if (draft && draft.pts && draft.pts.length && !COMMAND[s.toUpperCase()]) {
        setStatus(parsed.error, true);
        return;
      }
    }
    if (!s) { finishChain(false); return; }
    var word = s.toUpperCase();
    var map = COMMAND;
    if (map[word] === 'view3d') { open3d(); return; }
    if (map[word] === 'view2d') return;
    if (map[word] === 'undo' || map[word] === 'redo' || map[word] === 'erase' || map[word] === 'array' || map[word] === 'zoom-ext') runAct(map[word] === 'zoom-ext' ? 'zoom-ext' : map[word]);
    else if (map[word] === 'help') $('dlg-help').showModal();
    else if (map[word] === 'new') confirmDirty(blank);
    else if (word === 'BUILD') openBuild();
    else if (word === 'RUN') runNumbers();
    else if (word === 'SITE') setSection('site');
    else if (map[word]) setTool(map[word]);
    else setStatus('Unknown command “' + s + '”. Type HELP for the list.', true);
  }

  function cancel() {
    if (held) { heldAway(); return; }
    if ($('grid-detail') && !$('grid-detail').hidden && root.OmegaEditorV2Grid) {
      root.OmegaEditorV2Grid.hideCard();
      paintGridCard();
      return;
    }
    draft = null;
    box = null;
    drag = null;
    if (tool !== 'select' && tool !== 'pan') setTool('select');
    else { state.selection = []; setStatus(PROMPT.select); refresh(); }
  }

  /* Setback: a click picks the closed shape under it, then the distance is
     typed. The prompt said "select a closed shape" and a click did nothing. */
  function pickOffsetShape(p) {
    var e = hitAt(p);
    if (!e || e.type === 'array' || !G.ringOf(e)) {
      setStatus('Click a closed shape (the lot line, a rectangle), then type the setback distance.', true);
      return;
    }
    state.selection = [e.id];
    refresh();
    setStatus('Shape picked. Type the setback distance in feet and press Enter.');
    if ($('cmd')) $('cmd').focus();
  }
  function acceptPoint(p) {
    if (tool === 'equip' && equipKey) { placeEquip(p); return; }
    if (tool === 'offset') { pickOffsetShape(p); return; }
    if (!draft || draft.mode === 'offset') {
      if (tool === 'select') return;
      draft = { mode: tool, pts: [], wait: null };
    }
    var mode = draft.mode;
    if (mode === 'line') {
      draft.pts.push(p);
      if (draft.pts.length === 1) { setStatus('Next point, or type a length.'); requestDraw(); return; }
      var from = draft.pts[0];
      D.add(state, { type: 'line', layer: 'site', a: from, b: p });
      afterChange();
      draft = { mode: 'line', pts: [p] };
      setStatus('Next point, or Enter to stop. Last segment ' + G.formatFeet(G.dist(from, p)) + '.');
      return;
    }
    if (mode === 'polyline' || mode === 'fence' || mode === 'conduit' || mode === 'obstruction') {
      draft.pts.push(p);
      setStatus('Next point. Enter finishes' + (mode === 'obstruction' ? ' and closes.' : ', C closes.'));
      requestDraw();
      return;
    }
    if (mode === 'rect' || mode === 'circle' || mode === 'dim' || mode === 'dist' || mode === 'move') {
      draft.pts.push(p);
      if (draft.pts.length < 2) { setStatus('Second point.'); requestDraw(); return; }
      finishTwo(mode, draft.pts[0], draft.pts[1]);
      return;
    }
    if (mode === 'text') {
      draft.pts = [p];
      draft.wait = 'text';
      setStatus('Type the note and press Enter.');
      return;
    }
    if (mode === 'callout') {
      draft.pts.push(p);
      if (draft.pts.length < 2) { setStatus('Click where the words should sit.'); requestDraw(); return; }
      draft.wait = 'text';
      setStatus('Type the callout and press Enter.');
      return;
    }
  }

  function finishTwo(mode, a, b) {
    if (mode === 'rect') {
      var w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      if (w < 0.5 || h < 0.5) { setStatus('That rectangle is too small.', true); draft = { mode: 'rect', pts: [] }; return; }
      D.add(state, { type: 'rect', layer: 'site', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: w, h: h, rot: 0 });
      setStatus('Rectangle ' + G.formatFeet(w) + ' by ' + G.formatFeet(h) + '. Click for another, or Esc to stop.');
    } else if (mode === 'circle') {
      var r = G.dist(a, b);
      if (r < 0.25) { setStatus('Type a radius, or click farther out.', true); draft = { mode: 'circle', pts: [a] }; return; }
      D.add(state, { type: 'circle', layer: 'site', x: a.x, y: a.y, r: r });
      setStatus('Circle, radius ' + G.formatFeet(r) + '. Click for another, or Esc to stop.');
    } else if (mode === 'dim') {
      D.add(state, { type: 'dim', layer: 'dimension', a: a, b: b, offset: 8 });
      setStatus(G.formatFeet(G.dist(a, b)) + '.');
    } else if (mode === 'dist') {
      setStatus('Distance ' + G.formatFeet(G.dist(a, b)) + ' · ' + G.dist(a, b).toFixed(2) + ' ft · angle ' + angleOf(a, b).toFixed(1) + '°.');
      draft = null;
      requestDraw();
      return;
    } else if (mode === 'move') {
      if (!state.selection.length) { setStatus('Select objects before Move.', true); draft = null; return; }
      D.move(state, state.selection, b.x - a.x, b.y - a.y);
      setStatus('Moved ' + G.formatFeet(G.dist(a, b)) + '.');
    }
    draft = null;
    afterChange();
  }
  function angleOf(a, b) {
    var d = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    return d < 0 ? d + 360 : d;
  }
  function finishChain(close) {
    if (!draft || !draft.pts) return;
    var mode = draft.mode, pts = draft.pts.slice();
    if (mode === 'line') { draft = null; setTool('select'); return; }
    if (mode !== 'polyline' && mode !== 'fence' && mode !== 'conduit' && mode !== 'obstruction') return;
    if (mode === 'obstruction') close = true;
    if (pts.length < (close ? 3 : 2)) { setStatus('Need more points.', true); return; }
    var type = mode === 'polyline' ? 'polyline' : mode;
    var layer = mode === 'obstruction' ? 'obstruction' : mode === 'conduit' ? 'conduit' : 'site';
    D.add(state, { type: type, layer: layer, pts: pts, closed: !!close, spec: mode === 'conduit' ? 'RMC' : undefined });
    draft = null;
    afterChange();
    setStatus(close ? 'Closed.' : 'Finished.');
  }
  function commitText(s) {
    if (!s) { setStatus('The note was empty.', true); return; }
    if (draft.mode === 'text') {
      D.add(state, { type: 'text', layer: 'annotation', x: draft.pts[0].x, y: draft.pts[0].y, text: s, h: 2 });
    } else if (draft.mode === 'callout') {
      D.add(state, { type: 'callout', layer: 'annotation', target: draft.pts[0], anchor: draft.pts[1], text: s });
    }
    var what = draft.mode === 'callout' ? 'Callout' : 'Note';
    draft = null;
    afterChange();
    setStatus(what + ' added. Click for another, or Esc to stop.');
  }
  function placeEquip(p) {
    var spec = D.EQUIP[equipKey];
    if (!spec) return;
    D.add(state, {
      type: 'equip', layer: 'equipment', key: equipKey, label: spec.label,
      x: p.x, y: p.y, w: spec.w, h: spec.h, rot: 0, kw: spec.kw, kwh: spec.kwh
    });
    afterChange();
    setStatus(spec.label + ' placed. Click to place another, or Esc to stop.');
  }

  function doOffset(distFt) {
    var e = D.find(state.doc, state.selection[0]);
    var ring = e && G.ringOf(e);
    if (!ring) { setStatus('Select a closed shape first.', true); return; }
    var res = G.offsetPolygon(ring, distFt);
    if (!res.ok) { setStatus(res.reason, true); return; }
    D.add(state, { type: 'setback', layer: 'setback', closed: true, pts: res.pts, distance: distFt, sourceId: e.id });
    afterChange();
    setStatus('Setback of ' + distFt + ' ft added.');
  }
  function fillArray() {
    var e = D.find(state.doc, state.selection[0]);
    var ring = e && G.ringOf(e);
    if (!ring) { setStatus('Select a closed boundary, then Fill array.', true); return; }
    if (e.type === 'array') { setStatus('That is already an array. Select the boundary around it.', true); return; }
    var id, i, existing;
    for (i = 0; i < state.doc.entities.length; i++) {
      existing = state.doc.entities[i];
      if (existing.type === 'array' && existing.boundaryId === e.id) {
        setStatus('This boundary already has an array. Select the array to change its mount or setback.', true);
        return;
      }
    }
    id = D.add(state, { type: 'array', layer: 'array', boundaryId: e.id, mount: 'fixed-ground' });
    var lay = D.arrayLayout(state.doc, D.find(state.doc, id));
    afterChange();
    if (!lay.ok) setStatus(lay.reason, true);
    else if (!lay.tableCount) setStatus('No tables fit. Reduce the setback or enlarge the boundary.', true);
    else setStatus(lay.tableCount + ' tables · ' + lay.moduleCount + ' modules · ' + lay.kw + ' kW-DC.');
  }
  function erase() {
    if (!state.selection.length) { setStatus('Nothing selected.', true); return; }
    /* a locked layer holds what is on it: it could not be dragged, and
       Delete took it away all the same */
    var ids = D.groupIds(state.doc, state.selection), free = [], kept = 0, i, e, lay;
    for (i = 0; i < ids.length; i++) {
      e = D.find(state.doc, ids[i]);
      lay = e && D.layerById(state.doc, e.layer);
      if (lay && lay.locked) kept++; else free.push(ids[i]);
    }
    if (!free.length) { setStatus('That layer is locked. Unlock it in Layers to erase what is on it.', true); return; }
    D.remove(state, free);
    afterChange();
    setStatus(kept ? 'Erased ' + free.length + '. ' + kept + ' on a locked layer stayed.' : 'Erased.');
  }
  function keepSelection(was) {
    /* undo and redo keep what was selected when it is still on the
       drawing, so its Properties stay open on the value that changed back */
    var keep = [], i;
    for (i = 0; i < was.length; i++) if (D.find(state.doc, was[i])) keep.push(was[i]);
    state.selection = keep;
  }
  function countWords(n) { return n + (n === 1 ? ' object' : ' objects'); }
  function doGroup() {
    if (state.selection.length < 2) { setStatus('Select at least two objects to group.', true); return; }
    var n = state.selection.length;
    D.group(state, state.selection);
    afterChange();
    setStatus(countWords(n) + ' grouped: a click on one selects them all. Ctrl+Shift+G ungroups.');
  }
  function doUngroup() {
    var ids = D.groupIds(state.doc, state.selection), i, e, any = false;
    for (i = 0; i < ids.length; i++) { e = D.find(state.doc, ids[i]); if (e && e.groupId) any = true; }
    if (!any) { setStatus(state.selection.length ? 'Nothing selected is in a group.' : 'Select a group to ungroup it.', true); return; }
    D.ungroup(state, state.selection);
    afterChange();
    setStatus('Ungrouped. Click one piece to select it by itself and see its Properties.');
  }
  function doAlign(mode) {
    var names = { left: 'left', right: 'right', top: 'top', bottom: 'bottom' };
    if (!names[mode]) mode = 'bottom';
    if (D.groupIds(state.doc, state.selection).length < 2) { setStatus('Select at least two objects to align.', true); return; }
    var n = D.align(state, state.selection, mode);
    if (!n) { setStatus('Their ' + names[mode] + ' edges already line up.'); return; }
    afterChange();
    setStatus('Aligned on the ' + names[mode] + ' edge. ' + countWords(n) + ' moved.');
  }
  function doDistribute() {
    if (D.groupIds(state.doc, state.selection).length < 3) { setStatus('Select at least three objects to space them evenly.', true); return; }
    var n = D.distribute(state, state.selection, 'x');
    if (!n) { setStatus('They are already evenly spaced.'); return; }
    afterChange();
    setStatus('Spaced evenly, left to right. ' + countWords(n) + ' moved.');
  }
  function doDuplicate() {
    if (!state.selection.length) { setStatus('Nothing selected.', true); return; }
    D.duplicate(state, state.selection, 10, 10);
    afterChange();
    /* a unit's own security fence comes with it and is said, not counted */
    var yards = 0, i, c;
    for (i = 0; i < state.selection.length; i++) { c = D.find(state.doc, state.selection[i]); if (c && c.type === 'fence' && c.guard) yards++; }
    var n = state.selection.length - yards || state.selection.length;
    setStatus(countWords(n) + ' duplicated' + (yards && n !== state.selection.length ? ' with ' + (yards === 1 ? 'its security fence' : 'their security fences') : '') + ', 10 ft over. ' + (n === 1 ? 'It is selected: drag to move it.' : 'They are selected: drag to move them.'));
  }
  function copySel() {
    /* a unit's own security fence is copied with it */
    var ids = D.withGuards(state.doc, D.groupIds(state.doc, state.selection)), want = {}, i;
    for (i = 0; i < ids.length; i++) want[ids[i]] = true;
    clipboard = [];
    for (i = 0; i < state.doc.entities.length; i++) if (want[state.doc.entities[i].id]) clipboard.push(D.clone(state.doc.entities[i]));
    pasteN = 0;
    setStatus(clipboard.length ? clipboard.length + ' copied.' : 'Nothing selected.', !clipboard.length);
  }
  function paste() {
    if (!clipboard || !clipboard.length) { setStatus('Nothing copied.', true); return; }
    pasteN++;
    var gmap = {}, idMap = {}, copies = [], i, c, id;
    for (i = 0; i < clipboard.length; i++) {
      c = G.moveEntity(clipboard[i], 10 * pasteN, 10 * pasteN);
      c.id = D.uid('e');
      idMap[clipboard[i].id] = c.id;
      if (c.groupId) {
        if (!gmap[c.groupId]) gmap[c.groupId] = D.uid('g');
        c.groupId = gmap[c.groupId];
      }
      copies.push(c);
    }
    D.remapGuards(copies, idMap);
    var doc = D.clone(state.doc);
    doc.entities = doc.entities.concat(copies);
    D.commit(state, doc, copies.map(function (ent) { return ent.id; }));
    afterChange();
    setStatus(copies.length + ' pasted, ' + 10 * pasteN + ' ft over. ' + (copies.length === 1 ? 'It is selected: drag to move it.' : 'They are selected: drag to move them.'));
  }

  function blank() {
    state = D.createState(D.create({ name: 'Untitled site', anchor: state.doc.anchor }));
    dirty = false;
    savedOnce = false;
    draft = null;
    tool = 'select';
    fit(false);
    refresh();
    /* a new project starts where a site starts: its address */
    setSection('site');
    if ($('site-address-go')) $('site-address-go').focus();
    setStatus('New project. Type the site address, then Find on the map. Nothing is saved until you press Save.');
  }

  /* ── pointer ───────────────────────────────────────────────────────── */
  function resize() {
    var stage = $('stage');
    cssW = stage.clientWidth || 1;
    cssH = stage.clientHeight || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cv = $('cv'), w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    layoutMap();
    /* Setting a canvas size clears it, even to the same size. A section
       change or a closed dialog used to clear the drawing here and leave the
       repaint to a later frame, so it read as gone (handoff A1). Resize only
       when the size changes, and repaint at once when it does. */
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      draw();
    } else requestDraw();
  }
  function screenToWorld(sx, sy) {
    return {
      x: view.cx + (sx - cssW / 2) / view.pxPerFt,
      y: view.cy + (cssH / 2 - sy) / view.pxPerFt
    };
  }
  function worldToScreen(p) {
    return {
      x: cssW / 2 + (p.x - view.cx) * view.pxPerFt,
      y: cssH / 2 - (p.y - view.cy) * view.pxPerFt
    };
  }
  function eventPoint(ev) {
    var r = $('cv').getBoundingClientRect();
    return screenToWorld(ev.clientX - r.left, ev.clientY - r.top);
  }
  function snapOf(p, ev) {
    var flags = {
      grid: snaps.grid, endpoint: snaps.endpoint, midpoint: snaps.midpoint,
      edge: snaps.edge, angle: snaps.angle
    };
    if (ev && ev.shiftKey) flags.angle = !flags.angle;
    var base = draft && draft.pts && draft.pts.length ? draft.pts[draft.pts.length - 1] : null;
    if (!base) flags.angle = false;
    var segs = [], i, e, layer, parts, k;
    for (i = 0; i < state.doc.entities.length; i++) {
      e = state.doc.entities[i];
      if (e.type === 'array') continue;
      layer = D.layerById(state.doc, e.layer);
      if (layer && (layer.visible === false || layer.locked)) continue;
      parts = G.entitySegments(e);
      for (k = 0; k < parts.length; k++) segs.push(parts[k]);
    }
    if (!G.finitePoint(p)) return { point: { x: p && p.x, y: p && p.y }, kind: 'free' };
    var cadHit = G.snapCad(root.CAD, p, segs, {
      endpoint: flags.endpoint, midpoint: flags.midpoint, edge: flags.edge, intersection: true,
      gridFt: state.doc.gridFt || 5, pxPerFt: view.pxPerFt, tolPx: 12, base: base
    });
    if (cadHit && cadHit.kind !== 'free') return cadHit;
    return G.snap(p, {
      flags: flags, segments: segs, gridFt: state.doc.gridFt || 5,
      pxPerFt: view.pxPerFt, tolPx: 12, base: base, angleStep: flags.angle && snaps.angle === false ? 90 : (state.doc.angleStep || 90)
    });
  }

  function onDown(ev) {
    if (ev.button === 1 || space || tool === 'pan') {
      pan = { x: ev.clientX, y: ev.clientY, cx: view.cx, cy: view.cy };
      $('cv').setPointerCapture(ev.pointerId);
      paintTools();
      return;
    }
    if (ev.button !== 0) return;
    /* a held build goes down where it is, under the pointer; a finger has
       no pointer to follow, so a tap moves it there and a tap on it puts
       it down */
    if (held) {
      var at = eventPoint(ev);
      if (ev.pointerType === 'touch' || ev.pointerType === 'pen') {
        var hb = planBox(heldPlan()), tol = 12 / (view.pxPerFt || 1);
        if (!hb || at.x < hb.minX - tol || at.x > hb.maxX + tol || at.y < hb.minY - tol || at.y > hb.maxY + tol) { heldFollow(at); requestDraw(); return; }
        heldDrop(false);
        return;
      }
      heldFollow(at); heldDrop(false);
      return;
    }
    var raw = eventPoint(ev);
    var sn = snapOf(raw, ev);
    lastSnap = sn;
    var p = sn.point;
    $('cv').setPointerCapture(ev.pointerId);
    if (tool === 'select' && !ev.altKey) {
      var hit = hitAt(p);
      var ghit = !hit && root.OmegaEditorV2Grid ? root.OmegaEditorV2Grid.hitAt(p, 12 / (view.pxPerFt || 1)) : null;
      if (ghit) { root.OmegaEditorV2Grid.pick(ghit); return; }
      if (hit) {
        var ids = ev.shiftKey ? toggleSel(hit.id) : (state.selection.indexOf(hit.id) >= 0 ? state.selection.slice() : D.groupIds(state.doc, [hit.id]));
        if (!ev.shiftKey && state.selection.indexOf(hit.id) < 0) state.selection = ids;
        else if (ev.shiftKey) state.selection = ids;
        drag = { ids: state.selection.slice(), snapshot: D.clone(state.doc), start: p, moved: false };
        refresh();
        return;
      }
      if (!ev.shiftKey) state.selection = [];
      box = { a: p, b: p, shift: !!ev.shiftKey, base: state.selection.slice() };
      refresh();
      return;
    }
    acceptPoint(p);
  }
  function toggleSel(id) {
    var ids = D.groupIds(state.doc, [id]), sel = state.selection.slice(), i, at;
    for (i = 0; i < ids.length; i++) {
      at = sel.indexOf(ids[i]);
      if (at >= 0) sel.splice(at, 1); else sel.push(ids[i]);
    }
    return sel;
  }
  function hitAt(p) {
    var tol = 8 / view.pxPerFt, i, e, layer, lay, t;
    for (i = state.doc.entities.length - 1; i >= 0; i--) {
      e = state.doc.entities[i];
      layer = D.layerById(state.doc, e.layer);
      if (layer && layer.visible === false) continue;
      if (e.type === 'array') {
        lay = D.arrayLayout(state.doc, e);
        if (lay.ok) {
          for (t = 0; t < lay.tables.length; t++) {
            if (p.x >= lay.tables[t].x && p.x <= lay.tables[t].x + lay.tables[t].w &&
                p.y >= lay.tables[t].y && p.y <= lay.tables[t].y + lay.tables[t].h) return e;
          }
        }
        continue;
      }
      /* a security fence is picked by its line: the units inside it are
         what a click inside it is for */
      if (e.type === 'fence' && e.guard) {
        if (e.pts && e.pts.length > 1 && G.distToPolyEdges(p.x, p.y, e.pts) <= tol) return e;
        continue;
      }
      if (G.hitEntity(e, p, tol)) return e;
    }
    return null;
  }
  function onMove(ev) {
    var raw = eventPoint(ev);
    cursor = raw;
    if (pan) {
      view.cx = pan.cx - (ev.clientX - pan.x) / view.pxPerFt;
      view.cy = pan.cy + (ev.clientY - pan.y) / view.pxPerFt;
      layoutMap();
      requestDraw();
      writeCoords(raw, null);
      return;
    }
    if (held) { heldFollow(raw); writeCoords(raw, null); requestDraw(); return; }
    var sn = snapOf(raw, ev);
    lastSnap = sn;
    writeCoords(sn.point, sn.kind);
    if (drag) {
      var dx = sn.point.x - drag.start.x, dy = sn.point.y - drag.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.05) drag.moved = true;
      applyDrag(dx, dy);
      requestDraw();
      return;
    }
    if (box) { box.b = sn.point; requestDraw(); return; }
    requestDraw();
  }
  function applyDrag(dx, dy) {
    var want = {}, i;
    for (i = 0; i < drag.ids.length; i++) want[drag.ids[i]] = true;
    state.doc.entities = drag.snapshot.entities.map(function (e) {
      if (!want[e.id]) return D.clone(e);
      var layer = D.layerById(state.doc, e.layer);
      if (layer && layer.locked) return D.clone(e);
      return G.moveEntity(e, dx, dy);
    });
    /* the security fence follows its units while they are dragged, and
       stays round them when it is the fence that was dragged */
    D.syncGuards(state.doc);
  }
  function onUp(ev) {
    if (pan) { pan = null; paintTools(); layoutMap(); return; }
    if (drag) {
      if (drag.moved) {
        state.past.push(drag.snapshot);
        if (state.past.length > 80) state.past.shift();
        state.future = [];
        editSeq++;
        dirty = true;
        scheduleRecovery();
        saveLabel();
        setStatus('Moved ' + countWords(drag.ids.length) + '. Undo puts ' + (drag.ids.length === 1 ? 'it' : 'them') + ' back.');
      } else {
        state.doc.entities = drag.snapshot.entities;
      }
      drag = null;
      refresh();
      return;
    }
    if (box) {
      var crossing = box.b.x < box.a.x;
      var ids = G.boxSelect(state.doc.entities, box.a, box.b, crossing);
      state.selection = box.shift ? unique(box.base.concat(ids)) : ids;
      var dragged = Math.abs(box.b.x - box.a.x) * view.pxPerFt > 4 || Math.abs(box.b.y - box.a.y) * view.pxPerFt > 4;
      box = null;
      refresh();
      if (dragged) setStatus(state.selection.length ? state.selection.length + ' selected. Esc clears the selection.' : 'Nothing in that box. Drag right to left to pick what the box only touches.');
    }
  }
  function unique(list) {
    var seen = {}, out = [], i;
    for (i = 0; i < list.length; i++) if (!seen[list[i]]) { seen[list[i]] = true; out.push(list[i]); }
    return out;
  }
  function onWheel(ev) {
    ev.preventDefault();
    var r = $('cv').getBoundingClientRect();
    var sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    var before = screenToWorld(sx, sy);
    var factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
    view.pxPerFt = Math.max(0.02, Math.min(80, view.pxPerFt * factor));
    var after = screenToWorld(sx, sy);
    view.cx += before.x - after.x;
    view.cy += before.y - after.y;
    layoutMap();
    requestDraw();
  }
  function boundsOfDrawing() {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, i, b, any = false;
    for (i = 0; i < state.doc.entities.length; i++) {
      b = G.boundsOf(state.doc.entities[i]);
      if (!isFinite(b.minX)) continue;
      any = true;
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    if (!any) { minX = -20; minY = -20; maxX = 200; maxY = 120; }
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }
  function fitGridFocus(p) {
    var b = boundsOfDrawing();
    if (p.x < b.minX) b.minX = p.x;
    if (p.y < b.minY) b.minY = p.y;
    if (p.x > b.maxX) b.maxX = p.x;
    if (p.y > b.maxY) b.maxY = p.y;
    var padX = (b.maxX - b.minX) * 0.08 + 40;
    var padY = (b.maxY - b.minY) * 0.08 + 40;
    b.minX -= padX; b.minY -= padY; b.maxX += padX; b.maxY += padY;
    view.cx = (b.minX + b.maxX) / 2;
    view.cy = (b.minY + b.maxY) / 2;
    view.pxPerFt = Math.max(0.02, Math.min(cssW / (b.maxX - b.minX || 1), cssH / (b.maxY - b.minY || 1)));
    layoutMap();
    requestDraw();
  }
  /* Zoom to some entities with room around them: a placed build gets three
     quarters of its size on each side, a lot line (padRatio) a little. */
  function fitTo(ids, padRatio) {
    var want = {}, i, b, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, any = false;
    for (i = 0; i < (ids || []).length; i++) want[ids[i]] = 1;
    for (i = 0; i < state.doc.entities.length; i++) {
      if (!want[state.doc.entities[i].id]) continue;
      b = G.boundsOf(state.doc.entities[i]);
      if (!isFinite(b.minX) || !isFinite(b.maxY)) continue;
      any = true;
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    if (!any) { fit(false); return; }
    var pad = Math.max(40, Math.max(maxX - minX, maxY - minY) * (padRatio == null ? 0.75 : padRatio));
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    view.cx = (minX + maxX) / 2;
    view.cy = (minY + maxY) / 2;
    view.pxPerFt = Math.max(0.02, Math.min(cssW / (maxX - minX || 1), cssH / (maxY - minY || 1)));
    layoutMap();
    requestDraw();
  }
  function fit(announce) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, i, b, any = false;
    for (i = 0; i < state.doc.entities.length; i++) {
      b = G.boundsOf(state.doc.entities[i]);
      if (!isFinite(b.minX)) continue;
      any = true;
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    if (!any) { minX = -20; minY = -20; maxX = 200; maxY = 120; }
    var pad = 30;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    view.cx = (minX + maxX) / 2;
    view.cy = (minY + maxY) / 2;
    view.pxPerFt = Math.max(0.02, Math.min(cssW / (maxX - minX || 1), cssH / (maxY - minY || 1)));
    layoutMap();
    requestDraw();
    if (announce) setStatus(any ? 'Zoomed to the drawing.' : 'Nothing is drawn yet. This is the empty sheet.');
  }

  /* ── paint ─────────────────────────────────────────────────────────── */
  function requestDraw() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; draw(); });
  }
  function draw() {
    var cv = $('cv'), ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    if (!mapOn) { ctx.fillStyle = '#E4E1D8'; ctx.fillRect(0, 0, cssW, cssH); }
    drawGrid(ctx);
    if (root.OmegaEditorV2Grid) root.OmegaEditorV2Grid.draw(ctx, worldToScreen);
    if (root.OmegaEditorV2Parcels) root.OmegaEditorV2Parcels.draw(ctx, worldToScreen, state.doc.anchor);
    drawBuildable(ctx);
    drawEntities(ctx, false);
    drawHeld(ctx);
    drawEquipGhost(ctx);
    drawDraft(ctx);
    drawSelection(ctx);
    drawSnap(ctx);
    drawChrome(ctx);
  }
  function drawGrid(ctx) {
    var g = state.doc.gridFt || 5;
    var stepPx = g * view.pxPerFt;
    if (stepPx < 8) return;
    var a = screenToWorld(0, cssH), b = screenToWorld(cssW, 0);
    var x0 = Math.floor(Math.min(a.x, b.x) / g) * g;
    var y0 = Math.floor(Math.min(a.y, b.y) / g) * g;
    var x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(22,32,43,.12)';
    ctx.lineWidth = 1;
    var x, y, s;
    for (x = x0; x <= x1; x += g) {
      if (Math.round(x / g) % 5 === 0) continue;
      s = worldToScreen({ x: x, y: 0 });
      ctx.moveTo(s.x, 0); ctx.lineTo(s.x, cssH);
    }
    for (y = y0; y <= y1; y += g) {
      if (Math.round(y / g) % 5 === 0) continue;
      s = worldToScreen({ x: 0, y: y });
      ctx.moveTo(0, s.y); ctx.lineTo(cssW, s.y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(22,32,43,.28)';
    for (x = x0; x <= x1; x += g) {
      if (Math.round(x / g) % 5 !== 0) continue;
      s = worldToScreen({ x: x, y: 0 });
      ctx.moveTo(s.x, 0); ctx.lineTo(s.x, cssH);
    }
    for (y = y0; y <= y1; y += g) {
      if (Math.round(y / g) % 5 !== 0) continue;
      s = worldToScreen({ x: 0, y: y });
      ctx.moveTo(0, s.y); ctx.lineTo(cssW, s.y);
    }
    ctx.stroke();
  }
  function layerColor(e) {
    var l = D.layerById(state.doc, e.layer);
    return (l && l.color) || '#16202B';
  }
  function visible(e) {
    var l = D.layerById(state.doc, e.layer);
    return !l || l.visible !== false;
  }
  function drawEntities(ctx, exporting) {
    var i;
    names = { fixed: [], boxes: [] };
    try {
      for (i = 0; i < state.doc.entities.length; i++) {
        if (!visible(state.doc.entities[i])) continue;
        drawOne(ctx, state.doc.entities[i], exporting);
      }
      drawNames(ctx, names);
    } finally { names = null; }
  }
  function poly(ctx, pts, close) {
    if (!pts || !pts.length) return;
    var s = worldToScreen(pts[0]), i;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    for (i = 1; i < pts.length; i++) { s = worldToScreen(pts[i]); ctx.lineTo(s.x, s.y); }
    if (close) ctx.closePath();
  }
  function drawOne(ctx, e) {
    var base = ctx.globalAlpha;
    ctx.save();
    ctx.lineWidth = e.type === 'dim' ? 1 : 1.4;
    ctx.strokeStyle = layerColor(e);
    ctx.fillStyle = layerColor(e);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (e.type === 'line') {
      poly(ctx, [e.a, e.b], false); ctx.stroke();
    } else if (e.type === 'dim') drawDim(ctx, e);
    else if (e.type === 'circle') {
      var c = worldToScreen({ x: e.x, y: e.y });
      ctx.beginPath(); ctx.arc(c.x, c.y, e.r * view.pxPerFt, 0, Math.PI * 2); ctx.stroke();
    } else if (e.type === 'rect' || e.type === 'equip' || e.type === 'parking') {
      /* the concrete pad a unit stands on, to scale, under it */
      var slab = e.type === 'equip' ? D.padRect(e) : null;
      if (slab) {
        ctx.save();
        poly(ctx, G.rectCorners(slab), true);
        ctx.fillStyle = '#D6D3D1'; ctx.strokeStyle = '#57534E';
        ctx.globalAlpha = base * 0.62; ctx.fill();
        ctx.globalAlpha = base * 0.9; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
      poly(ctx, G.rectCorners(e), true);
      /* gear reads on the photo: a firmer fill and line than a lot or a stall */
      ctx.globalAlpha = base * (e.type === 'equip' ? (iconsOn ? 0.2 : 0.32) : 0.04);
      ctx.fill(); ctx.globalAlpha = base;
      if (e.type === 'equip') ctx.lineWidth = 1.8;
      ctx.stroke();
      /* View › Icons: the unit's Site Map icon on its footprint */
      if (e.type === 'equip' && iconsOn && root.OmegaEditorV2Icons) root.OmegaEditorV2Icons.draw(ctx, e, worldToScreen({ x: e.x, y: e.y }), view.pxPerFt, requestDraw);
      if (e.label) nameBox(ctx, e);
    } else if (e.type === 'text') label(ctx, { x: e.x, y: e.y }, e.text || '');
    else if (e.type === 'callout') {
      poly(ctx, [e.target, e.anchor], false); ctx.stroke();
      var tip = worldToScreen(e.target);
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2); ctx.fill();
      label(ctx, e.anchor, e.text || '');
    } else if (e.type === 'obstruction') {
      poly(ctx, e.pts, true);
      ctx.save(); ctx.clip();
      ctx.globalAlpha = base * 0.18; ctx.fill();
      ctx.globalAlpha = base * 0.45; hatch(ctx); ctx.restore();
      /* Canvas paths are not saved/restored: hatch replaced the polygon. */
      poly(ctx, e.pts, true);
      ctx.setLineDash([5, 4]); ctx.stroke();
    } else if (e.type === 'setback') {
      poly(ctx, e.pts, true); ctx.setLineDash([8, 5]); ctx.stroke();
    } else if (e.type === 'array') drawArray(ctx, e);
    else if (e.pts && e.pts.length) {
      if (e.type === 'fence' && e.guard) drawGuard(ctx, e, base);
      else { poly(ctx, e.pts, !!(e.closed || e.type === 'polygon')); ctx.stroke(); }
    }
    ctx.restore();
  }
  function hatch(ctx) {
    ctx.beginPath();
    var s;
    for (s = -cssH; s < cssW + cssH; s += 8) { ctx.moveTo(s, 0); ctx.lineTo(s - cssH, cssH); }
    ctx.stroke();
  }
  /* ── names, painted after every shape and never on one another ──────
     A guided build's gear stands a few feet apart, and each name used to
     be painted on its own box in drawing order, so the next one covered
     the last ("B Step-u AC Utility point…"; Tommy, 2026-10-20: "clean up
     how you show the guided build"). Text, callouts, dimensions and array
     notes stay where they belong; a box's name goes inside it when it
     fits, else just above, below or beside it, in full or in short (XFMR,
     SWGR, POI), clear of the other names and gear; else it is left off at
     this zoom (zoom in, or select it: the Properties panel names it). The
     selected and the biggest are named first. */
  var names = null;
  var SHORT_NAMES = {
    'utility point of interconnection': 'POI', 'point of interconnection': 'POI', 'point of connection': 'POC',
    'step-up transformer': 'XFMR', 'step-down transformer': 'XFMR', 'service transformer': 'XFMR', 'utility transformer': 'XFMR',
    'utility service transformer': 'XFMR', 'transformer': 'XFMR', 'solid-state transformer': 'SST',
    'switchgear': 'SWGR', 'main switchgear': 'SWGR', 'mv switchgear': 'MV SWGR', 'ac disconnect': 'DISC',
    'static transfer switch': 'STS', 'standby generator': 'GEN', 'revenue meter': 'M', 'meter': 'M', 'panelboard': 'PNL',
    'pcs / inverter skid': 'PCS', 'solar inverter': 'INV', 'pv inverter': 'INV', 'ems cabinet': 'EMS', 'bess container': 'BESS',
    'bess ac block': 'BESS', 'battery': 'BESS', 'cooling plant': 'COOL', 'compute racks': 'RACKS', 'der collector': 'COLL', 'grid substation': 'SUB'
  };
  function shortName(text) {
    var t = String(text || '').trim(), m = /^(.*?)\s+([A-Z]|\d+)$/.exec(t), base = m ? m[1] : t, tail = m ? m[2] : '';
    var k = SHORT_NAMES[base.toLowerCase()];
    if (k) return k + (tail ? ' ' + tail : '');
    if (/^dcfc$/i.test(base) && tail) return 'D' + tail;
    if (/^level 2$/i.test(base) && tail) return 'L' + tail;
    return t.length > 10 ? t.slice(0, 8) + '\u2026' : '';
  }
  function nameBox(ctx, e) {
    if (!names) { label(ctx, { x: e.x, y: e.y }, e.label); return; }
    names.boxes.push(e);
  }
  function tagAt(ctx, cx, cy, text) {
    var w = ctx.measureText(text).width + 8;
    return { x0: cx - w / 2, y0: cy - 8, x1: cx + w / 2, y1: cy + 8, cx: cx, cy: cy, text: text };
  }
  function paintTag(ctx, r) {
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    ctx.fillStyle = '#16202B';
    ctx.fillText(r.text, r.cx, r.cy);
  }
  function overlaps(r, list, skip) {
    for (var i = 0; i < list.length; i++) {
      if (list[i] === skip) continue;
      if (r.x0 < list[i].x1 && r.x1 > list[i].x0 && r.y0 < list[i].y1 && r.y1 > list[i].y0) return true;
    }
    return false;
  }
  /* A security fence round a unit: the fence line with its posts, the
     bollards it carries, and, while it or a unit inside it is selected, its
     size and clearance (never a name on top of the gear the rest of the
     time). */
  function drawGuard(ctx, e, base) {
    var i, s, sel = state.selection.indexOf(e.id) >= 0, ids = (e.guard && e.guard.ids) || [];
    for (i = 0; i < ids.length && !sel; i++) if (state.selection.indexOf(ids[i]) >= 0) sel = true;
    ctx.save();
    ctx.strokeStyle = '#44403C';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 3, 2, 3]);
    poly(ctx, e.pts, true); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#44403C';
    for (i = 0; i < e.pts.length; i++) {
      s = worldToScreen(e.pts[i]);
      ctx.fillRect(s.x - 2.5, s.y - 2.5, 5, 5);
    }
    var posts = D.guardBollards(state.doc, e), r = Math.max(1.8, Math.min(5, 0.3 * view.pxPerFt));
    ctx.fillStyle = '#D97706'; ctx.strokeStyle = '#7C2D12'; ctx.lineWidth = 0.8;
    for (i = 0; i < posts.length; i++) {
      s = worldToScreen(posts[i]);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = base;
    if (sel && e.pts.length === 4) {
      var w = Math.abs(e.pts[1].x - e.pts[0].x), h = Math.abs(e.pts[3].y - e.pts[0].y);
      label(ctx, { x: (e.pts[0].x + e.pts[1].x) / 2, y: Math.min(e.pts[0].y, e.pts[3].y) - 11 / view.pxPerFt },
        'Security fence ' + feetWord(w) + ' \u00d7 ' + feetWord(h) + ' \u00b7 ' + feetWord(guardClearOf(e)) + ' clear');
    }
  }
  function feetWord(n) { return (Math.round(n * 10) / 10) + ' ft'; }
  function guardClearOf(e) {
    var n = parseFloat(e && e.guard && e.guard.clearFt);
    return isFinite(n) && n >= 0 ? n : D.PROTECT.fenceClearFt;
  }
  function drawNames(ctx, q) {
    var taken = [], boxes = [], sel = {}, i, k, e, c, s, b, r;
    for (i = 0; i < state.selection.length; i++) sel[state.selection[i]] = 1;
    ctx.save();
    ctx.font = '12px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < q.fixed.length; i++) {
      s = worldToScreen(q.fixed[i].p);
      r = tagAt(ctx, s.x, s.y, q.fixed[i].text);
      paintTag(ctx, r);
      taken.push(r);
    }
    for (i = 0; i < q.boxes.length; i++) {
      e = q.boxes[i];
      c = G.rectCorners(e);
      b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, e: e };
      for (k = 0; k < c.length; k++) {
        s = worldToScreen(c[k]);
        if (s.x < b.x0) b.x0 = s.x; if (s.x > b.x1) b.x1 = s.x;
        if (s.y < b.y0) b.y0 = s.y; if (s.y > b.y1) b.y1 = s.y;
      }
      if (b.x1 < -60 || b.x0 > cssW + 60 || b.y1 < -20 || b.y0 > cssH + 20) continue;
      if (b.x1 - b.x0 < 3 && b.y1 - b.y0 < 3) continue;
      b.pri = (sel[e.id] ? 1e9 : 0) + (b.x1 - b.x0) * (b.y1 - b.y0);
      boxes.push(b);
    }
    boxes.sort(function (a, z) { return z.pri - a.pri; });
    /* the gear the names keep off: small boxes, not a lot drawn as a rectangle */
    var gear = boxes.filter(function (g) { return g.e.type === 'equip' && g.x1 - g.x0 < 240 && g.y1 - g.y0 < 240; });
    for (i = 0; i < boxes.length; i++) placeName(ctx, boxes[i], taken, gear);
    ctx.restore();
  }
  function placeName(ctx, b, taken, gear) {
    var full = String(b.e.label).trim(), short = shortName(full), tries = [], i, j, w, spots, r;
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    /* with Icons on, the name sits under the unit's icon, as on Site Map */
    var Ic = iconsOn && b.e.type === 'equip' && root.OmegaEditorV2Icons, half = Ic ? Ic.size(b.e, view.pxPerFt) / 2 : 0;
    var top = Math.min(b.y0, cy - half), bottom = Math.max(b.y1, cy + half), left = Math.min(b.x0, cx - half), right = Math.max(b.x1, cx + half);
    tries.push([full, true]);
    if (short && short !== full) tries.push([short, true]);
    tries.push([full, false]);
    if (short && short !== full) tries.push([short, false]);
    for (i = 0; i < tries.length; i++) {
      w = ctx.measureText(tries[i][0]).width + 8;
      spots = [];
      if (!Ic && b.x1 - b.x0 >= w && b.y1 - b.y0 >= 16) spots.push([cx, cy, true]);
      if (Ic) spots.push([cx, bottom + 11, false], [cx, top - 11, false]);
      else spots.push([cx, top - 11, false], [cx, bottom + 11, false]);
      spots.push([right + 4 + w / 2, cy, false], [left - 4 - w / 2, cy, false]);
      for (j = 0; j < spots.length; j++) {
        r = tagAt(ctx, spots[j][0], spots[j][1], tries[i][0]);
        if (overlaps(r, taken)) continue;
        if (tries[i][1] && !spots[j][2] && overlaps(r, gear, b)) continue;
        paintTag(ctx, r);
        taken.push(r);
        return true;
      }
    }
    return false;
  }
  function label(ctx, p, text) {
    if (names) { if (text) names.fixed.push({ p: p, text: text }); return; }
    var s = worldToScreen(p);
    ctx.save();
    ctx.font = '12px ' + getComputedStyle(document.body).fontFamily;
    ctx.fillStyle = '#16202B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var w = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(255,255,255,.88)';
    ctx.fillRect(s.x - w / 2 - 4, s.y - 8, w + 8, 16);
    ctx.fillStyle = '#16202B';
    ctx.fillText(text, s.x, s.y);
    ctx.restore();
  }
  function drawDim(ctx, e) {
    var dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, L = Math.sqrt(dx * dx + dy * dy) || 1;
    var off = e.offset || 8, nx = -dy / L * off, ny = dx / L * off;
    var a2 = { x: e.a.x + nx, y: e.a.y + ny }, b2 = { x: e.b.x + nx, y: e.b.y + ny };
    ctx.strokeStyle = '#0F172A';
    poly(ctx, [e.a, a2], false); ctx.stroke();
    poly(ctx, [e.b, b2], false); ctx.stroke();
    poly(ctx, [a2, b2], false); ctx.stroke();
    label(ctx, { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 }, G.formatFeet(G.dist(e.a, e.b)));
  }
  function drawArray(ctx, e) {
    var lay = D.arrayLayout(state.doc, e);
    var host = D.find(state.doc, e.boundaryId);
    var ring = G.ringOf(host || e);
    if (!lay.ok) return;
    ctx.save();
    ctx.strokeStyle = '#1D4ED8';
    ctx.fillStyle = 'rgba(37,99,235,.28)';
    ctx.lineWidth = 1;
    if (lay.densityOnly) {
      if (ring) { poly(ctx, ring, true); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1; }
    } else {
      var i, t, pts;
      for (i = 0; i < lay.tables.length; i++) {
        t = lay.tables[i];
        pts = [{ x: t.x, y: t.y }, { x: t.x + t.w, y: t.y }, { x: t.x + t.w, y: t.y + t.h }, { x: t.x, y: t.y + t.h }];
        poly(ctx, pts, true); ctx.fill(); ctx.stroke();
      }
    }
    if (ring) {
      var bb = G.bbox(ring);
      label(ctx, { x: bb.cx, y: bb.cy }, lay.kw + ' kW-DC · ' + lay.tableCount + ' tables');
    }
    ctx.restore();
  }
  function drawDraft(ctx) {
    if (!draft || !draft.pts || !draft.pts.length || !cursor) return;
    var sn = lastSnap ? lastSnap.point : cursor;
    var pts = draft.pts.concat([sn]);
    ctx.save();
    ctx.strokeStyle = '#2B5FA8';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.25;
    if (draft.mode === 'rect' && draft.pts.length === 1) {
      var a = draft.pts[0];
      poly(ctx, [{ x: a.x, y: a.y }, { x: sn.x, y: a.y }, { x: sn.x, y: sn.y }, { x: a.x, y: sn.y }], true);
      ctx.stroke();
    } else if (draft.mode === 'circle' && draft.pts.length === 1) {
      var c = worldToScreen(draft.pts[0]), r = G.dist(draft.pts[0], sn) * view.pxPerFt;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
    } else {
      poly(ctx, pts, false); ctx.stroke();
    }
    ctx.restore();
  }
  function drawSelection(ctx) {
    var i, e, b, a, c;
    ctx.save();
    ctx.strokeStyle = '#2B5FA8';
    ctx.fillStyle = '#2B5FA8';
    ctx.lineWidth = 1.5;
    for (i = 0; i < state.selection.length; i++) {
      e = D.find(state.doc, state.selection[i]);
      if (!e) continue;
      b = G.boundsOf(e);
      a = worldToScreen({ x: b.minX, y: b.maxY });
      c = worldToScreen({ x: b.maxX, y: b.minY });
      ctx.strokeRect(a.x - 3, a.y - 3, c.x - a.x + 6, c.y - a.y + 6);
    }
    if (box) {
      a = worldToScreen(box.a); c = worldToScreen(box.b);
      ctx.setLineDash(box.b.x < box.a.x ? [4, 3] : []);
      ctx.strokeStyle = '#1F4E79';
      ctx.strokeRect(Math.min(a.x, c.x), Math.min(a.y, c.y), Math.abs(c.x - a.x), Math.abs(c.y - a.y));
    }
    ctx.restore();
  }
  function drawSnap(ctx) {
    if (!lastSnap || !cursor || lastSnap.kind === 'free' || lastSnap.kind === 'grid') return;
    var s = worldToScreen(lastSnap.point);
    ctx.save();
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(s.x - 5, s.y - 5, 10, 10);
    ctx.restore();
  }
  function drawChrome(ctx) {
    var px = 120, ft = px / view.pxPerFt, nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000], i, use = 10;
    for (i = 0; i < nice.length; i++) if (Math.abs(nice[i] - ft) < Math.abs(use - ft)) use = nice[i];
    var w = use * view.pxPerFt;
    /* above Google's logo when its photo is under the drawing */
    var b = cssH - (mapAt && mapAt.source === 'google' ? 30 : 0);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(12, b - 36, w + 16, 24);
    ctx.strokeStyle = '#16202B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, b - 22); ctx.lineTo(20 + w, b - 22);
    ctx.moveTo(20, b - 26); ctx.lineTo(20, b - 18);
    ctx.moveTo(20 + w, b - 26); ctx.lineTo(20 + w, b - 18);
    ctx.stroke();
    ctx.fillStyle = '#16202B';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.formatFeet(use), 20 + w / 2, b - 28);
    ctx.textAlign = 'left';
    var nx = cssW - 36, ny = 36;
    ctx.beginPath();
    ctx.moveTo(nx, ny - 16); ctx.lineTo(nx - 6, ny + 8); ctx.lineTo(nx + 6, ny + 8); ctx.closePath();
    ctx.fill();
    ctx.fillText('N', nx - 4, ny + 20);
    if (mapNote) ctx.fillText(mapNote, 16, 18);
    ctx.restore();
  }
  function setLive(text) {
    var el = $('status');
    if (el.getAttribute('data-sticky') === '1') return;
    el.textContent = text;
  }

  /* ── map ───────────────────────────────────────────────────────────── */
  /* The tiles a view needs at zoom z, with a tile's margin all round. */
  function tilesFor(z) {
    var corners = [screenToWorld(0, 0), screenToWorld(cssW, 0), screenToWorld(0, cssH), screenToWorld(cssW, cssH)];
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, i, ll, t, x, y;
    for (i = 0; i < corners.length; i++) {
      ll = G.ftToLatLng(corners[i].x, corners[i].y, state.doc.anchor);
      t = latLngToTile(ll.lat, ll.lng, z);
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.y < minY) minY = t.y;
      if (t.y > maxY) maxY = t.y;
    }
    var need = {}, count = 0;
    for (x = minX - 1; x <= maxX + 1; x++) {
      for (y = minY - 1; y <= maxY + 1; y++) {
        need[z + '/' + y + '/' + x] = { z: z, x: x, y: y };
        count++;
      }
    }
    return { need: need, count: count };
  }
  /* The photo at the scale drawn, at the screen's own pixels (a Retina
     screen gets the next zoom level, so the photo is sharp). Zoomed out past
     what the screen holds in tiles at their own size, it steps one level
     coarser at a time (each level halves the tiles across), down to county
     scale, so a whole lot keeps its photo: it used to go blank past 24
     tiles, and a 12-acre lot read "Zoom in to load aerial imagery" (Tommy,
     2026-10-20: "i cant see the map if im zoomed out"). */
  var PHOTO_MIN_Z = 12, PHOTO_MAX_Z = 19;
  function layoutMap() {
    var host = $('map'), Sat = root.OmegaEditorV2Satellite;
    if (!mapOn) { host.style.display = 'none'; if (Sat) Sat.hide(); mapNote = ''; mapAt = null; layoutParcels(null); return; }
    /* Google's satellite where it can (sharp to the deepest level it has),
       Esri's tiles under it for the PNG export and wherever Google cannot */
    var google = !!(Sat && Sat.frame(G.ftToLatLng(view.cx, view.cy, state.doc.anchor), view.pxPerFt, cssW, cssH, state.doc.anchor));
    host.style.display = 'block';
    host.style.visibility = google ? 'hidden' : 'visible';
    var z = Math.round(G.zoomForScale(state.doc.anchor.lat, view.pxPerFt * dpr));
    if (z < PHOTO_MIN_Z) z = PHOTO_MIN_Z;
    if (z > PHOTO_MAX_Z) z = PHOTO_MAX_Z;
    var most = (Math.ceil(cssW * dpr / 256) + 3) * (Math.ceil(cssH * dpr / 256) + 3), set = tilesFor(z);
    while (set.count > most && z > PHOTO_MIN_Z) { z--; set = tilesFor(z); }
    if (set.count > most) {
      mapNote = google ? '' : 'Zoom in to load aerial imagery.';
      mapAt = { z: z, tiles: 0, source: google ? 'google' : 'esri' };
      host.style.display = 'none';
      layoutParcels(null);
      return;
    }
    mapNote = '';
    mapAt = { z: z, tiles: set.count, source: google ? 'google' : 'esri' };
    var need = set.need, k;
    for (k in tiles) if (tiles.hasOwnProperty(k) && !need[k]) {
      if (tiles[k].img.parentNode) tiles[k].img.parentNode.removeChild(tiles[k].img);
      delete tiles[k];
    }
    for (k in need) if (need.hasOwnProperty(k)) {
      if (!tiles[k]) tiles[k] = loadTile(need[k], k);
      placeTile(tiles[k]);
    }
    layoutParcels(need);
  }
  function latLngToTile(lat, lng, z) {
    var n = Math.pow(2, z);
    var x = Math.floor((lng + 180) / 360 * n);
    var r = lat * Math.PI / 180;
    var y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
    return { x: x, y: y };
  }
  function tileNW(x, y, z) {
    var n = Math.pow(2, z);
    var lng = x / n * 360 - 180;
    var lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
    return { lat: lat, lng: lng };
  }
  function loadTile(spec, key) {
    var img = document.createElement('img');
    img.alt = '';
    img.crossOrigin = 'anonymous';
    img.draggable = false;
    var node = { img: img, spec: spec, ready: false, failed: false };
    img.onload = function () { node.ready = true; requestDraw(); };
    img.onerror = function () { node.failed = true; img.style.visibility = 'hidden'; mapNote = 'Aerial imagery did not load. The drawing is still to scale.'; };
    img.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + spec.z + '/' + spec.y + '/' + spec.x;
    $('map').appendChild(img);
    return node;
  }
  function placeTile(node) { placeBox(node.img, node.spec); }
  /* One web-mercator tile's box on the screen, for the photo and the
     parcel lines alike. */
  function placeBox(el, spec) {
    var nw = tileNW(spec.x, spec.y, spec.z);
    var se = tileNW(spec.x + 1, spec.y + 1, spec.z);
    var a = worldToScreen(G.latLngToFt(nw.lat, nw.lng, state.doc.anchor));
    var b = worldToScreen(G.latLngToFt(se.lat, se.lng, state.doc.anchor));
    el.style.left = Math.min(a.x, b.x) + 'px';
    el.style.top = Math.min(a.y, b.y) + 'px';
    el.style.width = Math.abs(b.x - a.x) + 'px';
    el.style.height = Math.abs(b.y - a.y) + 'px';
  }

  /* ── panels ────────────────────────────────────────────────────────── */
  function refresh() {
    followParcelAnchor();
    var siteAddr = $('site-address-go');
    if (siteAddr && document.activeElement !== siteAddr) siteAddr.value = /^sample parcel$/i.test(state.doc.address || '') ? '' : (state.doc.address || '');
    refreshTakeoff();
    refreshCustomer();
    refreshLayers();
    refreshProps(false);
    paintGridCard();
    paintParcelCard();
    paintSiteParcels();
    paintBuildable();
    saveLabel();
    $('project-name').value = state.doc.name || '';
    paintNext();
    if (!cursor) {
      var scaled = view.pxPerFt > 0 && isFinite(view.pxPerFt);
      $('coords').textContent = 'E — ' + (scaled ? 'ft' : 'px') + '   N — ' + (scaled ? 'ft' : 'px');
    }
    requestDraw();
    layoutMap();
    paintBuildPrompt();
  }
  function afterChange() {
    editSeq++;
    dirty = true;
    refresh();
    scheduleRecovery();
    if (root.OmegaEditorV2Design) root.OmegaEditorV2Design.publish(root.OmegaEditorV2Design.fromDoc(state.doc));
    if (root.OmegaEditorV2Outputs) OmegaEditorV2Outputs.sync(state.doc);
    if (section === 'analyze' && root.OmegaEditorV2Analyze) root.OmegaEditorV2Analyze.show(state);
    if (section === 'funding' && root.OmegaEditorV2Analyze) root.OmegaEditorV2Analyze.showFunding(state);
    if (view3dOpen() && root.OmegaEditorV2View3D.sync) root.OmegaEditorV2View3D.sync(state.doc, D.summary(state.doc));
  }
  function refreshTakeoff() {
    var s = D.summary(state.doc);
    $('kw-dc').innerHTML = '';
    $('kw-dc').appendChild(document.createTextNode(String(s.solarKwDc)));
    var unit = document.createElement('span');
    unit.textContent = 'kW-DC';
    $('kw-dc').appendChild(unit);
    var kv = $('takeoff-kv');
    kv.innerHTML = '';
    row(kv, 'kW-AC', s.solarKwAc);
    row(kv, 'Tables', s.tableCount);
    row(kv, 'Modules', s.moduleCount);
    row(kv, 'Storage', s.bessKw + ' kW / ' + s.bessKwh + ' kWh');
    row(kv, 'Chargers', s.chargerKw > 0 ? (s.chargerCount + ' · ' + s.chargerKw + ' kW') : String(s.chargerCount));
    if (s.derKw > 0) row(kv, 'Generation', Math.round(s.derKw) + ' kW');
    var built = $('takeoff-build');
    if (built) {
      var line = state.doc.build && state.doc.build.summary && state.doc.build.summary.line;
      built.hidden = !line;
      built.textContent = line || '';
    }
    $('cv').setAttribute('aria-label', 'Site drawing. ' + s.solarKwDc + ' kilowatts DC, ' + s.tableCount + ' tables, ' + s.bessKw + ' kilowatts of storage.');
  }
  function row(host, k, v) {
    var a = document.createElement('span'), b = document.createElement('b');
    a.textContent = k; b.textContent = String(v);
    host.appendChild(a); host.appendChild(b);
  }
  function refreshCustomer() {
    var s = A.summary(state.doc.assignment || A.empty());
    $('customer-label').textContent = s.label;
    $('customer-btn').title = s.linked ? 'Linked to customer ' + s.customerId : 'No CRM id yet';
    if (state.doc.clientDrift) setStatus('The project list still has a different customer name. Saving the customer here will make them match.', true);
  }
  /* Rebuilt only when something it shows changed: a rebuild between a
     button's press and its release drops the click (the blur of a field
     being saved refreshes the panels). */
  var layerSig = '';
  function refreshLayers() {
    var host = $('layers');
    var Grid = root.OmegaEditorV2Grid, Pc = root.OmegaEditorV2Parcels;
    var sig = JSON.stringify(state.doc.layers) + '|' + (Grid && Grid.enabled() ? 1 : 0) + '|' + (Pc && Pc.enabled() ? 1 : 0);
    if (sig === layerSig && host.firstChild) return;
    layerSig = sig;
    host.innerHTML = '';
    var i, layer, line, mark, name, eye, lock;
    for (i = 0; i < state.doc.layers.length; i++) {
      layer = state.doc.layers[i];
      line = document.createElement('div');
      line.className = 'layer';
      mark = document.createElement('i');
      mark.className = 'swatch';
      mark.style.background = layer.color;
      name = document.createElement('span');
      name.textContent = layer.name;
      eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'btn quiet';
      eye.textContent = layer.visible === false ? 'Show' : 'Hide';
      eye.setAttribute('aria-pressed', layer.visible === false ? 'false' : 'true');
      eye.setAttribute('data-layer', layer.id);
      eye.addEventListener('click', onLayerVis);
      lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'btn quiet';
      lock.textContent = layer.locked ? 'Unlock' : 'Lock';
      lock.setAttribute('data-layer', layer.id);
      lock.addEventListener('click', onLayerLock);
      line.appendChild(mark); line.appendChild(name); line.appendChild(eye); line.appendChild(lock);
      host.appendChild(line);
    }
    appendGridLayer(host);
    appendParcelLayer(host);
  }
  function appendParcelLayer(host) {
    var P = root.OmegaEditorV2Parcels;
    if (!P) return;
    var line = document.createElement('div');
    line.className = 'layer';
    line.id = 'layer-parcels';
    var mark = document.createElement('i');
    mark.className = 'swatch';
    mark.style.background = P.INK;
    var name = document.createElement('span');
    name.textContent = 'Parcel lines';
    var eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'btn quiet';
    eye.id = 'layer-parcels-toggle';
    eye.textContent = P.enabled() ? 'Hide' : 'Show';
    eye.setAttribute('aria-pressed', P.enabled() ? 'true' : 'false');
    eye.addEventListener('click', function () { setParcels(!P.enabled()); });
    line.appendChild(mark); line.appendChild(name); line.appendChild(eye);
    var grid = $('layer-grid-atlas');
    if (grid && grid.parentNode === host) host.insertBefore(line, grid.nextSibling);
    else if (host.firstChild) host.insertBefore(line, host.firstChild);
    else host.appendChild(line);
  }

  /* ── Omega Maximus is a module ─────────────────────────────────────────
     A signed-in workspace that has not bought it sees the price and Opt in
     instead of the editor. Every Maximus door on the server refuses it
     either way (package-access withModuleAnyPlan); this only says so up
     front. Signed out, nothing is asked: the server features ask for a
     sign-in themselves. */
  function checkAccess() {
    var Auth = root.OmegaEditorV2Auth;
    if (!Auth || typeof Auth.idToken !== 'function' || typeof root.fetch !== 'function') return;
    Auth.idToken().then(function (tok) {
      if (!tok) return null;
      return root.fetch('/api/maximus-access', { headers: { Authorization: 'Bearer ' + tok } }).then(function (r) {
        return r.ok ? r.json() : null;
      });
    }).then(function (a) {
      var el = $('maximus-lock');
      if (!el || !a) return;
      if (a.held !== false) { el.hidden = true; lockEditor(false); return; }
      $('maximus-lock-copy').textContent = a.reason || 'Omega Maximus is not on this workspace\'s plan.';
      $('maximus-lock-price').textContent = a.price ? 'Omega Maximus is ' + a.price + '.' : '';
      if (a.optIn && /^\/[A-Za-z0-9#/_-]*$/.test(a.optIn)) $('maximus-lock-optin').setAttribute('href', a.optIn);
      el.hidden = false;
      lockEditor(true);
      $('maximus-lock-optin').focus();
    }, function () {});
  }
  /* The card said "instead of the editor" and the editor behind it still
     took Ctrl+A, Delete and the Tab key. Locked, the page behind is inert
     and the shortcuts stand down. */
  function lockEditor(on) {
    var kids = document.body.children, i;
    lockedOut = !!on;
    for (i = 0; i < kids.length; i++) {
      if (kids[i].id === 'maximus-lock' || kids[i].tagName === 'SCRIPT') continue;
      if (on) kids[i].setAttribute('inert', ''); else kids[i].removeAttribute('inert');
    }
  }

  /* ── parcel lines (omega-editor-v2-parcels.js) ─────────────────────── */
  function setParcels(on) {
    var P = root.OmegaEditorV2Parcels;
    if (!P) return;
    parcelCard = true;
    parcelAt = null;
    parcelKey = on ? anchorKey() : '';
    if (on && !mapOn) { mapOn = true; pressed('map', true); }
    P.setEnabled(on, state.doc.anchor);
    refreshLayers();
    layoutMap();
    paintParcelCard();
    paintSiteParcels();
    requestDraw();
  }
  /* The Site tab's own switch for the same layer, beside Find on the map. */
  function paintSiteParcels() {
    var b = $('site-parcels'), P = root.OmegaEditorV2Parcels;
    if (!b) return;
    b.hidden = !P;
    if (!P) return;
    var on = P.enabled();
    b.textContent = on ? 'Hide parcel lines' : 'Show parcel lines';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function anchorKey() {
    var a = state.doc.anchor || {};
    return (+a.lat).toFixed(5) + ',' + (+a.lng).toFixed(5);
  }
  /* A new site point (an address found, a project opened) is looked up once. */
  function followParcelAnchor() {
    var P = root.OmegaEditorV2Parcels;
    if (!P || !P.enabled()) return;
    var k = anchorKey();
    if (k === parcelKey) return;
    parcelKey = k;
    parcelAt = null;
    parcelCard = true;
    P.lookup(state.doc.anchor.lat, state.doc.anchor.lng);
  }
  function parcelPoint() {
    return parcelAt || { lat: +state.doc.anchor.lat, lng: +state.doc.anchor.lng };
  }
  function paintParcelCard() {
    var el = $('parcel-detail'), P = root.OmegaEditorV2Parcels;
    if (!el || !P) return;
    var at = parcelPoint(), card = P.card(at.lat, at.lng);
    el.hidden = !(card.visible && parcelCard);
    if (el.hidden) return;
    $('parcel-detail-title').textContent = card.title;
    var body = $('parcel-detail-body'), i, p;
    body.innerHTML = '';
    if (parcelAt) { p = document.createElement('p'); p.className = 'src'; p.textContent = 'At the map centre.'; body.appendChild(p); }
    for (i = 0; i < card.lines.length; i++) {
      p = document.createElement('p');
      if (card.lines[i].source) p.className = 'src';
      p.textContent = card.lines[i].text;
      body.appendChild(p);
    }
    var use = $('parcel-use');
    use.hidden = !card.parcel || parcelUsed(card.parcel);
    $('parcel-here').disabled = !!card.busy;
  }
  function parcelUsed(rec) {
    var i, e;
    for (i = 0; i < state.doc.entities.length; i++) {
      e = state.doc.entities[i];
      if (e.parcel && rec && e.parcel.apn && e.parcel.apn === rec.apn && e.parcel.source === rec.source) return true;
    }
    return false;
  }
  function useParcel() {
    var P = root.OmegaEditorV2Parcels;
    if (!P) return;
    var at = parcelPoint(), rec = P.foundAt(at.lat, at.lng);
    var ent = rec ? P.toEntity(rec, state.doc.anchor) : null;
    if (!ent) { setStatus('Look up a parcel first.', true); return; }
    D.add(state, ent);
    afterChange();
    fitTo([ent.id], 0.08);
    paintParcelCard();
    var said = 'The parcel is the lot line now' + (rec.apn ? ' (APN ' + rec.apn + ')' : '') + '. It is a tax map, not a survey: confirm it before you design to it.';
    setStatus(said);
    /* and the buildings already on it, said after the lot line */
    findBuildings(true, said);
  }
  /* ── the buildings on the lot (omega-editor-v2-buildings.js) ──────────
     The lot is the biggest polygon or rectangle on the site layer (the one
     a guided build takes); without one, there is nothing to look on. The
     footprints are added as obstructions in one step: Undo takes them back. */
  var buildingsSeq = 0;
  /* ── Buildable area (Site tab) ─────────────────────────────────────
     omega-editor-v2-buildable.js holds the rule; this asks, shows the
     breakdown and shades the answer on the plan. The measure is kept for
     the drawing it answered (the document and the edit count), so a pan or
     a redraw never recomputes it. */
  var buildable = { doc: null, seq: -1, res: null, grid: null, gridKey: '', shade: true, limit: 5, reading: false, said: '' };
  function buildableKey() {
    var B = root.OmegaEditorV2Buildable, lot = B ? B.lotOf(state.doc) : null, a = state.doc.anchor || {};
    if (!lot) return '';
    var b = G.boundsOf(lot);
    return [lot.id, b.minX, b.minY, b.maxX, b.maxY, (+a.lat || 0).toFixed(5), (+a.lng || 0).toFixed(5)].join('|');
  }
  function buildableMeasure() {
    var B = root.OmegaEditorV2Buildable;
    if (!B) return null;
    if (buildable.doc === state.doc && buildable.seq === editSeq && buildable.res) return buildable.res;
    /* a ground read for another lot, or the lot moved, is not this lot's */
    if (buildable.grid && buildable.gridKey !== buildableKey()) { buildable.grid = null; buildable.said = ''; }
    buildable.doc = state.doc; buildable.seq = editSeq;
    buildable.res = B.measure(state.doc, buildable.grid ? { slope: { grid: buildable.grid, limitPct: buildable.limit } } : { slope: { limitPct: buildable.limit } });
    return buildable.res;
  }
  function buildableShown() {
    return buildable.shade && (section === 'site');
  }
  function bindBuildable() {
    var B = root.OmegaEditorV2Buildable;
    if (!B || !$('buildable-setback')) return;
    try {
      if (localStorage.getItem('omegaMaximusBuildableShade') === '0') buildable.shade = false;
      var lim = parseFloat(localStorage.getItem('omegaMaximusSlopePct'));
      if (lim > 0 && lim <= 100) buildable.limit = lim;
    } catch (e) {}
    $('buildable-slope').value = String(buildable.limit);
    $('buildable-setback').addEventListener('change', function () {
      var v = String($('buildable-setback').value).trim(), res = B.setSetback(state, v === '' ? 0 : v);
      if (!res.ok) { setStatus(res.reason, true); paintBuildable(true); return; }
      afterChange();
      setStatus(res.setbackFt > 0 ? 'Setback of ' + feetWord(res.setbackFt) + ' from the lot line.' : (res.removed ? 'Setback removed.' : 'No setback.'));
    });
    $('buildable-slope').addEventListener('change', function () {
      var n = parseFloat($('buildable-slope').value);
      if (!(n > 0) || n > 100) { setStatus('The steepest ground to build on is a slope from 0.5 to 100%.', true); $('buildable-slope').value = String(buildable.limit); return; }
      buildable.limit = n; buildable.res = null;
      try { localStorage.setItem('omegaMaximusSlopePct', String(n)); } catch (e) {}
      paintBuildable(true); requestDraw();
    });
    $('buildable-shade').addEventListener('click', function () {
      buildable.shade = !buildable.shade;
      try { localStorage.setItem('omegaMaximusBuildableShade', buildable.shade ? '1' : '0'); } catch (e) {}
      paintBuildable(true); requestDraw();
    });
    $('buildable-read').addEventListener('click', function () {
      if (buildable.reading) return;
      var key = buildableKey();
      buildable.reading = true; buildable.said = '';
      paintBuildable(true);
      setStatus('Reading the ground under the lot from USGS 3DEP…');
      B.loadSlope(state.doc).then(function (grid) {
        buildable.reading = false;
        if (key !== buildableKey()) { buildable.said = 'The lot changed while the ground was being read. Read it again.'; paintBuildable(true); return; }
        buildable.grid = grid; buildable.gridKey = key; buildable.res = null;
        paintBuildable(true); requestDraw();
        var r = buildableMeasure();
        setStatus(r && r.ok ? 'Ground read. Steepest ' + r.slope.maxPct + '%; ' + r.slope.steepSqFt.toLocaleString() + ' sq ft is over ' + r.slope.limitPct + '%.' : 'Ground read.');
      }, function (err) {
        buildable.reading = false;
        buildable.said = 'The ground slope was not read: ' + (err && err.message ? err.message : 'the elevation service did not answer.') + ' Nothing is taken off for slope.';
        paintBuildable(true);
        setStatus('The ground slope was not read. The buildable area does not take slope off.', true);
      });
    });
  }
  function paintBuildable(force) {
    var B = root.OmegaEditorV2Buildable, kv = $('buildable-kv');
    if (!B || !kv) return;
    if (section !== 'site' && !force) return;
    var r = buildableMeasure(), i;
    var shade = $('buildable-shade'), read = $('buildable-read'), sb = $('buildable-setback');
    shade.setAttribute('aria-pressed', buildable.shade ? 'true' : 'false');
    shade.textContent = buildable.shade ? 'Shaded on the plan' : 'Shade it on the plan';
    read.disabled = buildable.reading || !r || !r.ok;
    read.textContent = buildable.reading ? 'Reading the ground…' : (buildable.grid ? 'Read the ground again' : 'Read the ground slope');
    kv.innerHTML = '';
    if (!r || !r.ok) {
      sb.disabled = true;
      $('buildable-note').textContent = r ? r.reason : '';
      return;
    }
    sb.disabled = false;
    if (document.activeElement !== sb) sb.value = r.setbackFt ? String(r.setbackFt) : '';
    function line(label, sqFt, minus, strong) {
      var a = document.createElement('span'), b = document.createElement('b');
      a.textContent = label;
      b.textContent = (minus && sqFt ? '\u2212 ' : '') + sqFt.toLocaleString() + ' sq ft';
      if (strong) { a.style.fontWeight = '700'; a.style.color = 'var(--ink)'; b.id = 'buildable-net'; }
      kv.appendChild(a); kv.appendChild(b);
    }
    line('Lot (' + B.acres(r.lotSqFt) + ' ac)', r.lotSqFt);
    line(r.setbackFt ? 'Setback, ' + feetWord(r.setbackFt) : 'Setback, none drawn', r.setbackSqFt, true);
    var nb = 0, ob = 0, bs = 0, os = 0;
    for (i = 0; i < r.excluded.length; i++) { if (r.excluded[i].building) { nb++; bs += r.excluded[i].sqFt; } else { ob++; os += r.excluded[i].sqFt; } }
    if (nb) line(nb === 1 ? 'Building' : nb + ' buildings', bs, true);
    if (ob) line(ob === 1 ? 'Obstruction' : ob + ' obstructions', os, true);
    if (!nb && !ob) line('Buildings and obstructions', 0, true);
    if (r.slope.read) line('Ground over ' + r.slope.limitPct + '%', r.slope.steepSqFt, true);
    line('Buildable (' + B.acres(r.buildableSqFt) + ' ac, ' + r.pctOfLot + '% of the lot)', r.buildableSqFt, false, true);
    if (r.placedSqFt) { line('Units, yards and array tables', r.placedSqFt, true); line('Still open', r.openSqFt); }
    var say = [];
    if (r.slope.read) say.push('Ground from USGS 3DEP (about 10 m posts), steepest ' + r.slope.maxPct + '%' + (r.slope.covered < 100 ? ', read for ' + r.slope.covered + '% of the area' : '') + '.');
    else say.push(buildable.said || 'Slope is not taken off until the ground is read.');
    say.push(r.note);
    $('buildable-note').textContent = say.join(' ');
  }
  function drawBuildable(ctx) {
    if (!buildableShown()) return;
    var r = buildableMeasure(), i, k, s, a, b;
    if (!r || !r.ok || !r.ring || r.ring.length < 3) return;
    function trace(ring) {
      s = worldToScreen(ring[0]); ctx.moveTo(s.x, s.y);
      for (k = 1; k < ring.length; k++) { s = worldToScreen(ring[k]); ctx.lineTo(s.x, s.y); }
      ctx.closePath();
    }
    ctx.save();
    /* everything drawn here stays inside the setback line */
    ctx.beginPath(); trace(r.ring); ctx.clip();
    ctx.beginPath(); trace(r.ring);
    for (i = 0; i < r.holes.length; i++) trace(r.holes[i]);
    ctx.fillStyle = 'rgba(22,163,74,.20)';
    ctx.fill('evenodd');
    if (r.steep.length) {
      ctx.fillStyle = 'rgba(220,38,38,.34)';
      for (i = 0; i < r.steep.length; i++) {
        a = worldToScreen({ x: r.steep[i].x, y: r.steep[i].y + r.steep[i].h });
        b = worldToScreen({ x: r.steep[i].x + r.steep[i].w, y: r.steep[i].y });
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); trace(r.ring);
    ctx.strokeStyle = 'rgba(21,128,61,.9)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.stroke();
    ctx.restore();
  }
  function lotRing() {
    var list = state.doc.entities, best = null, bestA = -1, i, e, b, a;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if ((e.type !== 'polygon' && e.type !== 'rect') || e.layer !== 'site') continue;
      b = G.boundsOf(e); a = (b.maxX - b.minX) * (b.maxY - b.minY);
      if (a > bestA) { bestA = a; best = e; }
    }
    var ring = best ? G.ringOf(best) : null;
    return ring ? ring.map(function (p) { var ll = G.ftToLatLng(p.x, p.y, state.doc.anchor); return [ll.lat, ll.lng]; }) : null;
  }
  function findBuildings(auto, lead) {
    var B = root.OmegaEditorV2Buildings, ring = lotRing(), seq = ++buildingsSeq, btn = $('site-buildings');
    lead = lead ? lead + ' ' : '';
    if (!B) return;
    if (!ring) { if (!auto) setStatus('Set the lot line first: Show parcel lines, then Use as site boundary, or draw it.', true); return; }
    if (btn) btn.disabled = true;
    if (!auto) setStatus('Looking for the buildings on the lot\u2026');
    var anchor = { lat: +state.doc.anchor.lat, lng: +state.doc.anchor.lng };
    B.find(ring).then(function (r) {
      if (btn) btn.disabled = false;
      if (seq !== buildingsSeq || anchor.lat !== +state.doc.anchor.lat || anchor.lng !== +state.doc.anchor.lng) return;
      var add = B.toEntities(r.buildings, state.doc.anchor, state.doc.entities);
      if (add.length) {
        var doc = D.clone(state.doc), ids = [];
        add.forEach(function (e) { e.id = D.uid('e'); doc.entities.push(e); ids.push(e.id); });
        D.commit(state, doc, []);
        afterChange();
        requestDraw();
      }
      if (r.buildings.length && !add.length) { if (!auto) setStatus('The buildings on the lot are already drawn.'); return; }
      if (!r.buildings.length && r.reason && r.reason !== 'none') { setStatus(lead + r.reason + ' Draw buildings with Obstruction.', !auto); return; }
      setStatus(lead + B.describe(r.buildings, r.source || ''));
    }, function () {
      if (btn) btn.disabled = false;
      setStatus(lead + 'The building footprints did not answer. Draw buildings with Obstruction.', !auto);
    });
  }
  function parcelHere() {
    var P = root.OmegaEditorV2Parcels;
    if (!P) return;
    var c = G.ftToLatLng(view.cx, view.cy, state.doc.anchor);
    parcelAt = { lat: c.lat, lng: c.lng };
    parcelCard = true;
    P.lookup(c.lat, c.lng);
    paintParcelCard();
  }
  function layoutParcels(need) {
    var host = $('map-parcels'), P = root.OmegaEditorV2Parcels, k, t;
    if (!host) return;
    if (!need || !P || !P.enabled()) { host.style.display = 'none'; return; }
    host.style.display = 'block';
    var src = P.source();
    if (src !== parcelSrc) {
      for (k in ptiles) if (ptiles.hasOwnProperty(k) && ptiles[k].el && ptiles[k].el.parentNode) ptiles[k].el.parentNode.removeChild(ptiles[k].el);
      ptiles = {};
      parcelSrc = src;
    }
    for (k in ptiles) if (ptiles.hasOwnProperty(k) && !need[k]) {
      if (ptiles[k].el && ptiles[k].el.parentNode) ptiles[k].el.parentNode.removeChild(ptiles[k].el);
      delete ptiles[k];
    }
    for (k in need) if (need.hasOwnProperty(k)) {
      if (!ptiles[k]) {
        t = P.tileNode(need[k]);
        ptiles[k] = { el: t, spec: need[k] };
        if (t) host.appendChild(t);
      }
      if (ptiles[k].el) placeBox(ptiles[k].el, need[k]);
    }
  }
  function appendGridLayer(host) {
    var Grid = root.OmegaEditorV2Grid;
    if (!Grid) return;
    var line = document.createElement('div');
    line.className = 'layer';
    line.id = 'layer-grid-atlas';
    var mark = document.createElement('i');
    mark.className = 'swatch';
    mark.style.background = Grid.COLORS.substation;
    var name = document.createElement('span');
    name.textContent = 'Grid Atlas';
    var eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'btn quiet';
    eye.id = 'layer-grid-atlas-toggle';
    eye.textContent = Grid.enabled() ? 'Hide' : 'Show';
    eye.setAttribute('aria-pressed', Grid.enabled() ? 'true' : 'false');
    eye.addEventListener('click', function () {
      Grid.setEnabled(!Grid.enabled(), state.doc, D.summary(state.doc));
    });
    line.appendChild(mark); line.appendChild(name); line.appendChild(eye);
    if (host.firstChild) host.insertBefore(line, host.firstChild);
    else host.appendChild(line);
  }
  function paintGridCard() {
    var el = $('grid-detail');
    var Grid = root.OmegaEditorV2Grid;
    if (!el || !Grid) return;
    var card = Grid.card();
    el.hidden = !card.visible;
    var back = $('grid-detail-back');
    if (back) back.hidden = !card.back;
    if (!card.visible) return;
    $('grid-detail-title').textContent = card.title || 'Grid Atlas';
    var body = $('grid-detail-body');
    body.innerHTML = '';
    var i, j, p, row, fold, sum;
    for (i = 0; i < card.lines.length; i++) {
      row = card.lines[i];
      /* the utilities the territory maps name that cannot be the point's:
         one fold, each with its reason (the grid layer's who-serves list) */
      if (row.fold) {
        fold = document.createElement('details');
        fold.className = 'who-fold';
        sum = document.createElement('summary');
        sum.textContent = row.text;
        fold.appendChild(sum);
        for (j = 0; j < row.fold.length; j++) {
          p = document.createElement('p');
          p.textContent = row.fold[j].text;
          fold.appendChild(p);
        }
        body.appendChild(fold);
        continue;
      }
      p = document.createElement('p');
      if (row.source) p.className = 'src';
      else if (row.who) p.className = 'who-' + row.who;
      /* the utility's own map, from the hosting answer: https only, new tab */
      if (row.href && /^https:\/\/[^\s"'<>]+$/i.test(String(row.href))) {
        var a = document.createElement('a'), words = String(row.text), cut = words.search(/\S+$/), tail = document.createElement('span');
        a.href = row.href;
        a.target = '_blank';
        a.rel = 'noopener';
        /* the last word stays beside the arrow, so a ↗ never starts a line */
        tail.style.whiteSpace = 'nowrap';
        tail.textContent = (cut < 0 ? '' : words.slice(cut)) + ' ↗';
        a.appendChild(document.createTextNode(cut < 0 ? words : words.slice(0, cut)));
        a.appendChild(tail);
        p.appendChild(a);
      } else if (row.bold && String(row.text).indexOf(row.bold) === 0) {
        var b = document.createElement('b');
        b.textContent = row.bold;
        p.appendChild(b);
        p.appendChild(document.createTextNode(String(row.text).slice(row.bold.length)));
      } else p.textContent = row.text;
      body.appendChild(p);
    }
  }
  function onLayerVis(ev) { toggleLayer(ev.currentTarget.getAttribute('data-layer'), 'visible'); }
  function onLayerLock(ev) { toggleLayer(ev.currentTarget.getAttribute('data-layer'), 'locked'); }
  function toggleLayer(id, key) {
    var doc = D.clone(state.doc), layer = D.layerById(doc, id);
    if (!layer) return;
    layer[key] = key === 'visible' ? layer.visible === false : !layer.locked;
    D.commit(state, doc, state.selection.slice());
    afterChange();
    setStatus((layer.name || 'Layer') + (key === 'visible'
      ? (layer.visible === false ? ' hidden. It is still in the drawing.' : ' shown.')
      : (layer.locked ? ' locked. What is on it cannot be moved or erased.' : ' unlocked.')));
  }
  function refreshProps(force) {
    var sig = state.selection.join(',') + ':' + state.doc.entities.length + ':' + (state.doc.address || '');
    if (!force && sig === propSig) return;
    if (!force && $('props').contains(document.activeElement)) return;
    propSig = sig;
    var host = $('props');
    host.innerHTML = '';
    var addr = field(host, 'Address', state.doc.address || '', function (v) {
      if (v === (state.doc.address || '')) return;
      D.setMeta(state, { address: v }); afterChange();
    });
    addr.id = 'site-address';
    addr.placeholder = 'Street, city, state ZIP — or latitude, longitude';
    /* Enter finds the site. Find address keeps the field focused on press:
       a blur saves the address, which rebuilt this panel and dropped the
       button before its click landed, so the first click found nothing. */
    addr.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); locate(addr.value); }
    });
    var find = document.createElement('button');
    find.type = 'button'; find.className = 'btn'; find.textContent = 'Find address';
    find.id = 'site-find';
    find.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    find.addEventListener('click', function () { locate(addr.value); });
    host.appendChild(find);
    field(host, 'Grid (ft)', String(state.doc.gridFt || 5), function (v) {
      var n = parseFloat(v);
      if (!(n > 0) || n > 500) { setStatus('Grid size must be between 0 and 500 ft.', true); return; }
      D.setMeta(state, { gridFt: n }); afterChange();
    });
    if (state.selection.length === 1) entityProps(host, D.find(state.doc, state.selection[0]));
    else if (state.selection.length > 1) {
      var p = document.createElement('p');
      p.textContent = state.selection.length + ' objects selected. Align and distribute use the edges of each one.';
      host.appendChild(p);
      yardProps(host);
    }
  }
  function field(host, label, value, onchange) {
    var wrap = document.createElement('label');
    wrap.className = 'field';
    wrap.appendChild(document.createTextNode(label));
    var input = document.createElement('input');
    input.value = value;
    input.addEventListener('change', function () { onchange(input.value); });
    wrap.appendChild(input);
    host.appendChild(wrap);
    return input;
  }
  function entityProps(host, e) {
    if (!e) return;
    var title = document.createElement('p');
    title.id = 'props-title';
    title.textContent = e.type === 'equip' ? (e.label || e.key)
      : (e.type === 'fence' && e.guard) ? 'Security fence'
      : (e.type === 'obstruction' && e.building) ? 'Building'
      : (TYPE_NAMES[e.type] || e.type);
    host.appendChild(title);
    if (e.type === 'equip') {
      unitField(host, 'Width (ft)', e, 'w', 0.1, 2000, 'Width needs a size from 0.1 to 2,000 ft.');
      unitField(host, 'Depth (ft)', e, 'h', 0.1, 2000, 'Depth needs a size from 0.1 to 2,000 ft.');
      unitField(host, 'Rotation (°)', e, 'rot', -360, 360, 'Rotation needs an angle from -360 to 360.');
      if (e.key === 'bess' || e.key === 'charger' || e.key === 'pcs') {
        unitField(host, 'kW', e, 'kw', 0, 1000000, 'kW needs a figure from 0 to 1,000,000.');
      }
      if (e.key === 'bess') unitField(host, 'kWh', e, 'kwh', 0, 10000000, 'kWh needs a figure from 0 to 10,000,000.');
      if (e.key !== 'bollard' && e.key !== 'poi') protectionProps(host, e);
    }
    if (e.type === 'fence' && e.guard) guardProps(host, e, null);
    if (e.type === 'array') {
      var lay = D.arrayLayout(state.doc, e);
      var note = document.createElement('p');
      note.id = 'array-note';
      note.textContent = arrayWords(lay);
      host.appendChild(note);
      var sel = document.createElement('select');
      var mounts = ['fixed-ground', 'tracker-1ax', 'rooftop', 'carport'], i, opt;
      for (i = 0; i < mounts.length; i++) {
        opt = document.createElement('option');
        opt.value = mounts[i];
        opt.textContent = G.PRESETS[mounts[i]].label;
        if ((e.mount || 'fixed-ground') === mounts[i]) opt.selected = true;
        sel.appendChild(opt);
      }
      /* each change says what the array is now: the panel kept the old
         count while the plan and the Takeoff showed the new one */
      sel.id = 'array-mount';
      sel.addEventListener('change', function () {
        D.patch(state, e.id, { mount: sel.value, setbackFt: null });
        afterChange(); refreshProps(true); arraySaid(e.id);
      });
      var mwrap = document.createElement('label');
      mwrap.className = 'field';
      mwrap.appendChild(document.createTextNode('Mount'));
      mwrap.appendChild(sel);
      host.appendChild(mwrap);
      numField(host, 'Setback (ft)', e.setbackFt == null ? (lay.setbackFt || 0) : e.setbackFt, function (n) {
        if (n < 0 || n > 2000) { setStatus('Setback needs a distance from 0 to 2,000 ft.', true); refreshProps(true); return; }
        D.patch(state, e.id, { setbackFt: n }); afterChange(); arraySaid(e.id);
      });
      numField(host, 'kW-DC, if you want to type it', e.kwOverride || '', function (n) {
        if (n < 0 || n > 5000000) { setStatus('kW-DC needs a figure from 0 to 5,000,000, or leave it blank.', true); refreshProps(true); return; }
        D.patch(state, e.id, { kwOverride: n > 0 ? n : null }); afterChange(); arraySaid(e.id);
      }, true);
    }
    if ((e.type === 'polyline' || e.type === 'conduit' || (e.type === 'fence' && !e.guard)) && e.pts && e.pts.length > 1) {
      var run = 0, k;
      for (k = 1; k < e.pts.length; k++) run += G.dist(e.pts[k - 1], e.pts[k]);
      if (e.closed) run += G.dist(e.pts[e.pts.length - 1], e.pts[0]);
      var runP = document.createElement('p');
      runP.textContent = 'Length ' + G.formatFeet(run);
      host.appendChild(runP);
    }
    if (e.type === 'line' || e.type === 'dim') {
      var p = document.createElement('p');
      p.textContent = G.formatFeet(G.dist(e.a, e.b));
      host.appendChild(p);
    }
    if (e.type === 'polygon' || e.type === 'rect' || e.type === 'obstruction' || e.type === 'setback') {
      var ring = G.ringOf(e);
      if (ring) {
        var area = document.createElement('p');
        area.textContent = 'Area ' + Math.round(G.area(ring)).toLocaleString() + ' sq ft';
        host.appendChild(area);
      }
    }
  }
  /* ── Site protection: the concrete pad and the security fence ────────
     Both are the person's to size or to leave off (2026-12-29, Tommy: "we
     may not need it or it may not need to be that big"; "modify the size of
     the security perimeter"). The document holds the rule
     (omega-editor-v2-doc.js); this only asks and shows. */
  function subhead(host, text) {
    var h = document.createElement('p');
    h.className = 'props-sub';
    h.textContent = text;
    host.appendChild(h);
    return h;
  }
  function note(host, text, id) {
    var p = document.createElement('p');
    p.className = 'props-note';
    if (id) p.id = id;
    p.textContent = text;
    host.appendChild(p);
    return p;
  }
  function checkField(host, label, checked, onchange) {
    var wrap = document.createElement('label');
    wrap.className = 'check';
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!checked;
    input.addEventListener('change', function () { onchange(input.checked); });
    wrap.appendChild(input);
    wrap.appendChild(document.createTextNode(label));
    host.appendChild(wrap);
    return input;
  }
  /* a typed distance: zero or more, never past the limit */
  function feetField(host, label, value, max, onchange, allowBlank, id) {
    var input = field(host, label, value === '' || value == null ? '' : String(value), function (v) {
      if (allowBlank && String(v).trim() === '') { onchange(null); return; }
      var n = parseFloat(v);
      if (!isFinite(n) || n < 0 || n > max) { setStatus(label + ' needs a number from 0 to ' + max + '.', true); refreshProps(true); return; }
      onchange(n);
    });
    input.inputMode = 'decimal';
    if (id) input.id = id;
    return input;
  }
  function protectionProps(host, e) {
    var pad = D.padOf(e), fence = D.guardOf(state.doc, e.id);
    subhead(host, 'Site protection');
    function setPad(next, said) {
      D.patch(state, e.id, { pad: next });
      afterChange(); refreshProps(true);
      if (said) setStatus(said);
    }
    checkField(host, 'Concrete pad under it', !!pad, function (on) {
      var next = D.clone(e.pad || {});
      next.on = on;
      if (on && next.marginFt == null) next.marginFt = D.PROTECT.padMarginFt;
      setPad(next, on ? 'Concrete pad added under ' + (e.label || 'the unit') + '. Set its margin or type its size.' : 'No concrete pad under ' + (e.label || 'this unit') + '.');
    }).id = 'prot-pad';
    if (pad) {
      feetField(host, 'Pad margin round the unit (ft)', pad.marginFt, 50, function (n) {
        setPad({ on: true, marginFt: n, w: null, h: null }, 'Pad fitted to the unit with ' + feetWord(n) + ' of margin.');
      }, false, 'prot-pad-margin');
      feetField(host, 'Pad width (ft), if you want to type it', pad.custom && e.pad.w > 0 ? pad.w : '', 1000, function (n) {
        var next = D.clone(e.pad); next.on = true; next.w = n > 0 ? n : null;
        setPad(next, n > 0 ? 'Pad width set by hand.' : 'Pad width follows the margin again.');
      }, true, 'prot-pad-w');
      feetField(host, 'Pad depth (ft), if you want to type it', pad.custom && e.pad.h > 0 ? pad.h : '', 1000, function (n) {
        var next = D.clone(e.pad); next.on = true; next.h = n > 0 ? n : null;
        setPad(next, n > 0 ? 'Pad depth set by hand.' : 'Pad depth follows the margin again.');
      }, true, 'prot-pad-h');
      note(host, 'Pad ' + feetWord(pad.w) + ' \u00d7 ' + feetWord(pad.h) + ' \u00b7 ' + pad.sqFt.toLocaleString() + ' sq ft of slab' + (pad.custom ? ' \u00b7 sized by hand' : ''), 'prot-pad-note');
    }
    checkField(host, 'Security fence round it', !!fence, function (on) {
      if (on) {
        D.guard(state, [e.id], {});
        afterChange(); refreshProps(true);
        setStatus('Security fence added, ' + feetWord(D.PROTECT.fenceClearFt) + ' clear of the unit. Type the clearance the site needs.');
      } else if (fence) {
        D.remove(state, [fence.id]);
        state.selection = [e.id];
        afterChange(); refreshProps(true);
        setStatus('Security fence removed.');
      }
    }).id = 'prot-fence';
    if (fence) guardProps(host, fence, e);
  }
  function guardProps(host, fence, unit) {
    var n = (fence.guard.ids || []).length, w = 0, h = 0, run = 0, k;
    if (!unit) subhead(host, 'Security fence round ' + n + ' unit' + (n === 1 ? '' : 's'));
    feetField(host, 'Fence clearance from the unit' + (n === 1 ? '' : 's') + ' (ft)', guardClearOf(fence), 200, function (v) {
      D.patchGuard(state, fence.id, { clearFt: v });
      afterChange(); refreshProps(true);
      setStatus('Security fence now ' + feetWord(v) + ' clear.');
    }, false, 'prot-fence-clear');
    checkField(host, 'Bollards inside the fence', !!fence.guard.bollards, function (on) {
      D.patchGuard(state, fence.id, { bollards: on });
      afterChange(); refreshProps(true);
      setStatus(on ? 'Bollards added round the unit' + (n === 1 ? '' : 's') + '.' : 'Bollards removed.');
    }).id = 'prot-bollards';
    if (fence.guard.bollards) {
      feetField(host, 'Bollard spacing (ft)', fence.guard.bollardSpacingFt == null ? D.PROTECT.bollardSpacingFt : fence.guard.bollardSpacingFt, 50, function (v) {
        if (v < 1) { setStatus('Bollards are spaced 1 ft or more apart.', true); refreshProps(true); return; }
        D.patchGuard(state, fence.id, { bollardSpacingFt: v });
        afterChange(); refreshProps(true);
      }, false, 'prot-bollard-gap');
    }
    if (fence.pts && fence.pts.length === 4) {
      w = Math.abs(fence.pts[1].x - fence.pts[0].x); h = Math.abs(fence.pts[3].y - fence.pts[0].y);
      for (k = 0; k < 4; k++) run += G.dist(fence.pts[k], fence.pts[(k + 1) % 4]);
      var posts = D.guardBollards(state.doc, fence).length;
      note(host, 'Fence ' + feetWord(w) + ' \u00d7 ' + feetWord(h) + ' \u00b7 ' + Math.round(run).toLocaleString() + ' ft of fence'
        + (n > 1 ? ' \u00b7 ' + n + ' units inside' : '') + (posts ? ' \u00b7 ' + posts + ' bollards' : ''), 'prot-fence-note');
    }
  }
  /* several units selected: one fence, one yard */
  function yardProps(host) {
    var ids = [], i, e;
    for (i = 0; i < state.selection.length; i++) {
      e = D.find(state.doc, state.selection[i]);
      if (e && e.type === 'equip' && e.key !== 'bollard' && e.key !== 'poi') ids.push(e.id);
    }
    if (!ids.length) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.id = 'prot-yard';
    b.textContent = 'Fence ' + (ids.length === 1 ? 'this unit' : 'these ' + ids.length + ' units') + ' in as one yard';
    b.addEventListener('click', function () {
      D.guard(state, ids, {});
      afterChange(); refreshProps(true);
      setStatus('One security fence round ' + ids.length + ' unit' + (ids.length === 1 ? '' : 's') + ', ' + feetWord(D.PROTECT.fenceClearFt) + ' clear. Select the fence to change the clearance.');
    });
    host.appendChild(b);
  }
  function numField(host, label, value, onchange, allowBlank) {
    field(host, label, value === 0 ? '0' : String(value == null ? '' : value), function (v) {
      if (allowBlank && String(v).trim() === '') { onchange(0); return; }
      var n = parseFloat(v);
      /* a refused entry goes back to what the drawing holds */
      if (!isFinite(n)) { setStatus(label + ' needs a number.', true); refreshProps(true); return; }
      onchange(n);
    });
  }
  /* What a person reads for each kind of object, never the record's key */
  var TYPE_NAMES = {
    line: 'Line', polyline: 'Polyline', polygon: 'Closed shape', rect: 'Rectangle', circle: 'Circle',
    dim: 'Dimension', text: 'Note', callout: 'Callout', array: 'Solar array', conduit: 'Conduit',
    fence: 'Fence', obstruction: 'Obstruction', setback: 'Setback line', parking: 'Parking'
  };
  /* A unit's size and nameplate. A figure that cannot be drawn or priced
     (zero or negative width, a negative kW) is refused: -5 ft was stored and
     the Takeoff read "Storage -10 kW". */
  function unitField(host, label, e, key, min, max, why) {
    numField(host, label, e[key] || 0, function (n) {
      if (n < min || n > max) { setStatus(why, true); refreshProps(true); return; }
      var f = {};
      f[key] = n;
      D.patch(state, e.id, f);
      afterChange();
      setStatus(label + ' is ' + n + ' now.');
    });
  }
  function arrayWords(lay) {
    if (!lay.ok) return lay.reason;
    if (!lay.tableCount && !lay.kw) return 'No tables fit. Reduce the setback or enlarge the boundary.';
    return lay.tableCount + ' tables · ' + lay.moduleCount + ' modules · ' + lay.kw + ' kW-DC' + (lay.kwSource === 'entered' ? ' (entered)' : '');
  }
  function arraySaid(id) {
    var a = D.find(state.doc, id), lay = a && D.arrayLayout(state.doc, a), note = $('array-note');
    if (!lay) return;
    if (note) note.textContent = arrayWords(lay);
    var none = !lay.ok || (!lay.tableCount && !lay.kw);
    setStatus(arrayWords(lay) + (none ? '' : '.'), none);
  }

  function locate(q) {
    q = String(q || '').trim();
    var m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q);
    if (m) { setAnchor(parseFloat(m[1]), parseFloat(m[2]), q); return; }
    if (!q) { setStatus('Type an address, or latitude, longitude.', true); return; }
    setStatus('Looking up that address…');
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q))
      .then(function (r) { if (!r.ok) throw new Error('search failed'); return r.json(); })
      .then(function (rows) {
        if (!rows || !rows.length) { setStatus('No match. Type latitude, longitude instead.', true); return; }
        setAnchor(parseFloat(rows[0].lat), parseFloat(rows[0].lon), q);
      })
      .catch(function () {
        setStatus('Address search did not answer. Type latitude, longitude, for example 33.45, -112.07.', true);
      });
  }
  function setAnchor(lat, lng, address) {
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      setStatus('That is not a latitude and longitude.', true); return;
    }
    D.setMeta(state, { anchor: { lat: lat, lng: lng }, address: address || state.doc.address });
    afterChange();
    /* show where it landed: an empty drawing opens on the block around the
       point (it used to open on one roof, 280 ft across); a drawing that
       moved with it is shown whole over its new photo */
    if (!state.doc.entities.length) frameAround(0, 0, SITE_VIEW_FT);
    else fit(false);
    if (root.OmegaEditorV2Grid && root.OmegaEditorV2Grid.enabled()) {
      gridFit = false;
      root.OmegaEditorV2Grid.reload(state.doc, D.summary(state.doc));
    }
    setStatus('Anchor set. The aerial photo is scaled to this latitude.');
  }
  /* A view about `ft` feet across, centred on a point of the drawing. */
  var SITE_VIEW_FT = 700;
  function frameAround(x, y, ft) {
    view.cx = x;
    view.cy = y;
    view.pxPerFt = Math.max(0.02, Math.min(cssW / ft, cssH / (ft * 0.6)));
    layoutMap();
    requestDraw();
  }

  function writeCoords(p, kind) {
    var scaled = view.pxPerFt > 0 && isFinite(view.pxPerFt);
    var text = G.coordReadout(p, scaled);
    if (kind && kind !== 'free' && text !== '—') text += '   ' + kind;
    $('coords').textContent = text;
  }
  function setStatus(text, isError) {
    var el = $('status');
    el.textContent = text;
    el.className = isError ? 'is-err' : '';
    el.setAttribute('data-sticky', '1');
  }
  function saveLabel() {
    var el = $('save-state');
    el.textContent = dirty ? 'Unsaved' : (savedOnce ? (lastSaveLocation === 'workspace' ? 'Saved to workspace' : 'Saved here') : 'Not saved');
    el.className = !dirty && savedOnce ? 'is-ok' : '';
  }

  /* ── persistence and export. This browser only. ────────────────────── */
  function scheduleRecovery() {
    if (recoverTimer) clearTimeout(recoverTimer);
    recoverTimer = setTimeout(writeRecovery, 400);
  }
  function writeRecovery() {
    if (!dirty) { R.drop(localStorage); return; }
    var packed = R.write(localStorage, state.doc);
    if (!packed.ok) {
      setStatus('This drawing is too large to keep a recovery copy. Save a project file before you close the tab.', true);
    }
  }
  function sendFeedback() {
    /* asked on the page: an embedded browser answers a browser prompt
       "cancel" without showing it, so the button did nothing there */
    var old = $('dlg-feedback');
    if (old) { if (old.open) return; old.parentNode.removeChild(old); }
    var dlg = document.createElement('dialog'), form = document.createElement('form'), title = document.createElement('h2');
    var lead = document.createElement('p'), box = document.createElement('textarea'), err = document.createElement('p');
    var row = document.createElement('div'), no = document.createElement('button'), send = document.createElement('button');
    dlg.id = 'dlg-feedback'; dlg.setAttribute('aria-labelledby', 'feedback-title');
    form.className = 'sheet';
    title.id = 'feedback-title'; title.textContent = 'Send feedback';
    lead.textContent = 'What worked, or what should we improve in Omega Maximus? It is kept with this project, so the project is saved to your workspace first.';
    box.id = 'feedback-text'; box.rows = 5; box.maxLength = 2000; box.setAttribute('aria-label', 'Your feedback');
    box.style.cssText = 'display:block;width:100%;border:1px solid var(--line);border-radius:6px;padding:8px;font:inherit;color:inherit;resize:vertical';
    err.id = 'feedback-error'; err.setAttribute('role', 'alert'); err.style.cssText = 'color:var(--danger);min-height:1.2em;margin:8px 0 0';
    row.className = 'row-actions';
    no.type = 'button'; no.className = 'btn'; no.id = 'feedback-cancel'; no.textContent = 'Cancel';
    send.type = 'submit'; send.className = 'btn primary'; send.id = 'feedback-send'; send.textContent = 'Send';
    row.appendChild(no); row.appendChild(send);
    form.appendChild(title); form.appendChild(lead); form.appendChild(box); form.appendChild(err); form.appendChild(row);
    dlg.appendChild(form); document.body.appendChild(dlg);
    no.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', function () { if (dlg.parentNode) dlg.parentNode.removeChild(dlg); });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var message = box.value.trim();
      if (!message) { err.textContent = 'Type a few words first.'; box.focus(); return; }
      send.disabled = true; err.textContent = '';
      saveWorkspace().then(function (ok) {
        if (!ok) throw new Error('The project was not saved, so the feedback was not sent. Sign in, then send it again.');
        return root.OmegaEditorV2Workspace.feedback(state.doc, message);
      }).then(function () {
        dlg.close();
        setStatus('Feedback saved with your project. Thank you.');
      }).catch(function (e) { err.textContent = (e && e.message) || 'The feedback did not send.'; send.disabled = false; });
    });
    dlg.showModal();
    box.focus();
  }
  function quoteDialog() {
    var dlg=document.createElement('dialog'), form=document.createElement('form'), title=document.createElement('h2');
    title.textContent='Review the bill of materials';form.appendChild(title);
    var info=document.createElement('p');info.textContent='Enter the published SKU for each item you want quoted. Only checked lines are sent. Pricing and supplier routing happen in OMEGA.';form.appendChild(info);
    var rows=[];
    state.doc.entities.forEach(function(e){
      if(e.type!=='equip' && e.type!=='array')return;
      var row=document.createElement('p'), use=document.createElement('input'), sku=document.createElement('input'), qty=document.createElement('input');
      use.type='checkbox';use.checked=!!e.sku;sku.placeholder='Published SKU';sku.value=e.sku||'';sku.maxLength=120;
      qty.type='number';qty.min='1';qty.step='1';qty.value=e.type==='array'?D.arrayLayout(state.doc,e).moduleCount||1:1;qty.style.width='75px';
      row.appendChild(use);row.appendChild(document.createTextNode(' '+(e.label||e.key||'Solar modules')+' '));row.appendChild(sku);row.appendChild(qty);form.appendChild(row);
      rows.push({e:e,use:use,sku:sku,qty:qty});
    });
    var status=document.createElement('p'), send=document.createElement('button'), cancel=document.createElement('button');
    send.type='submit';send.textContent='Send quote request';cancel.type='button';cancel.textContent='Close';cancel.onclick=function(){dlg.close();};
    form.appendChild(status);form.appendChild(send);form.appendChild(cancel);dlg.appendChild(form);document.body.appendChild(dlg);
    dlg.addEventListener('close',function(){dlg.remove();});
    form.onsubmit=function(ev){ev.preventDefault();var bom=[];
      rows.forEach(function(r){if(r.use.checked)bom.push({sku:r.sku.value.trim(),description:r.e.label||r.e.key||'Solar modules',qty:+r.qty.value,unit:'ea',manufacturer:r.e.mfr||'',category:r.e.key||'solar'});});
      if(!bom.length || bom.some(function(r){return !r.sku || !(r.qty>0) || r.qty%1;})){status.textContent='Select at least one item with a SKU and whole quantity.';return;}
      send.disabled=true;
      saveWorkspace().then(function(ok){if(!ok)throw new Error('Save the project before sending the quote request.');return root.OmegaEditorV2Workspace.quote(state.doc,bom);})
        .then(function(j){
          status.textContent=(j.rfqId?'Quote request '+j.rfqId+' sent. ':'')+(j.orders&&j.orders.length?j.orders.length+' linked Logic order(s). ':'')+(j.unmatched&&j.unmatched.length?j.unmatched.length+' line(s) need catalog matching.':'');
          if(!j.rfqId && !(j.orders&&j.orders.length))status.textContent='No supplier or published catalog product matched. Check the SKUs before retrying.';
          (j.orders||[]).forEach(function(o){if(o.href){var a=document.createElement('a');a.href=o.href;a.textContent='Open order in Logic';form.appendChild(a);}});
        }).catch(function(e){status.textContent=e.message;send.disabled=false;});
    };dlg.showModal();
  }
  function saveWorkspace() {
    if (saving) return Promise.resolve(false);
    var doc = state.doc, seq = editSeq;
    saving = true; setStatus('Saving to your workspace…');
    return root.OmegaEditorV2Workspace.save(doc).then(function (result) {
      if (state.doc !== doc) return false;
      doc.remoteProjectId = result.id; doc.orgId = result.orgId; doc.workspaceRevision = result.revision;
      dirty = editSeq !== seq; savedOnce = true; lastSaveLocation = 'workspace';
      if (!dirty) R.drop(localStorage);
      saveLabel();
      history.replaceState(null, '', '/editor-v2?id=' + encodeURIComponent(result.id));
      setStatus(dirty ? 'Saved. Your newer edits still need saving.' : 'Saved to your workspace.');
      return !dirty;
    }).catch(function (e) { setStatus(e.message || 'Save failed. Your drawing is still here.', true); return false; })
      .then(function (ok) { saving = false; return ok; });
  }
  function loadWorkspace(id) {
    var seq = editSeq;
    setStatus('Opening workspace project…');
    return root.OmegaEditorV2Workspace.open(id).then(function (record) {
      if (seq !== editSeq) { setStatus('The project arrived after you edited. Save your draft, then open it again.', true); return; }
      openRecord(record, record.updatedAt);
    }).catch(function (e) { setStatus(e.message || 'Project could not be opened.', true); });
  }
  function handoff(target) {
    saveWorkspace().then(function (ok) { if (ok) location.href = root.OmegaEditorV2Workspace.href(state.doc, target); });
  }
  /* Asked on the page, never in a browser popup: an embedded browser (the
     Claude app's pane, a kiosk) answers window.confirm "no" without showing
     it, and the button did nothing. */
  function pushMarketplace() {
    var dlg = $('dlg-market');
    dlg.returnValue = '';
    dlg.showModal();
  }
  function onMarketClose() {
    if ($('dlg-market').returnValue === 'submit') submitMarketplace();
  }
  function submitMarketplace() {
    saveWorkspace().then(function (ok) {
      if (!ok) return;
      setStatus('Submitting to marketplace…');
      return root.OmegaEditorV2Workspace.marketplace(state.doc).then(function (id) {
        setStatus('Submitted to marketplace: ' + id + '.');
      });
    }).catch(function (e) { setStatus(e.message || 'Marketplace submission failed.', true); });
  }
  function saveLocal() {
    var record, savedAt;
    try { record = B.project(state.doc); }
    catch (err) { setStatus(err.message || 'Could not build the project record.', true); return; }
    saving = true;
    try {
      var all = JSON.parse(localStorage.getItem(PROJECTS) || '{}');
      savedAt = Date.now();
      all[state.doc.projectId] = { savedAt: savedAt, name: state.doc.name, client: record.client, record: record };
      localStorage.setItem(PROJECTS, JSON.stringify(all));
      R.drop(localStorage);
      dirty = false;
      savedOnce = true; lastSaveLocation = 'local';
      saveLabel();
      setStatus('Saved on this computer as project ' + state.doc.projectId + '.');
    } catch (err) {
      setStatus('Could not save in this browser. Download the project file instead.', true);
      exportJson();
    }
    saving = false;
  }
  function openDialog() {
    var list = $('open-list'), all, ids, i, li, btn;
    list.innerHTML = '';
    try { all = JSON.parse(localStorage.getItem(PROJECTS) || '{}'); } catch (e) { all = {}; }
    ids = Object.keys(all);
    if (!ids.length) {
      li = document.createElement('li');
      li.textContent = 'No projects saved on this computer yet.';
      list.appendChild(li);
    }
    for (i = 0; i < ids.length; i++) {
      li = document.createElement('li');
      btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = (all[ids[i]].name || 'Untitled') + (all[ids[i]].client ? ' · ' + all[ids[i]].client : '');
      btn.setAttribute('data-id', ids[i]);
      btn.addEventListener('click', function (ev) {
        var id = ev.currentTarget.getAttribute('data-id');
        $('dlg-open').close();
        confirmDirty(function () { openRecord(all[id].record, all[id].savedAt); });
      });
      li.appendChild(btn);
      list.appendChild(li);
    }
    var cloud = document.createElement('button'); cloud.type='button'; cloud.textContent='Open from workspace';
    cloud.addEventListener('click', function () {
      cloud.disabled=true; cloud.textContent='Loading workspace…';
      root.OmegaEditorV2Workspace.list().then(function (items) {
        cloud.textContent=items.length ? 'Workspace projects' : 'No Omega Maximus projects in this workspace yet.';
        items.forEach(function (item) {
          var li=document.createElement('li'), b=document.createElement('button'); b.type='button'; b.textContent=item.name||item.id;
          b.onclick=function(){ $('dlg-open').close(); confirmDirty(function(){loadWorkspace(item.id);}); }; li.appendChild(b); list.prepend(li);
        });
      }).catch(function(e){cloud.disabled=false;cloud.textContent=e.message;});
    });
    list.prepend(cloud);
    $('dlg-open').showModal();
  }
  function openRecord(record, savedAt) {
    var seq = editSeq;
    try {
      var doc = B.fromRecord(record);
      state = D.createState(doc);
      /* An edit that landed while this open was in flight stays unsaved.
         The open itself, with no such edit, is the saved copy. */
      dirty = R.loadKeepsDirty(editSeq !== seq);
      savedOnce = !dirty; lastSaveLocation = doc.remoteProjectId ? 'workspace' : 'local';
      draft = null;
      fit(false);
      refresh();
      if (!dirty && offerRecovery(doc.projectId, savedAt)) return;
      setStatus(dirty
        ? 'Opened “' + (doc.name || 'project') + '”. Edits made while it was opening are still unsaved.'
        : 'Opened “' + (doc.name || 'project') + '”.');
    } catch (err) {
      setStatus(err.message || 'That file could not be opened.', true);
    }
  }

  var pendingDraft = null;
  function savedAtOf(id) {
    try {
      var all = JSON.parse(localStorage.getItem(PROJECTS) || '{}');
      return all[id] && all[id].savedAt != null ? all[id].savedAt : null;
    } catch (e) { return null; }
  }
  function offerRecovery(projectId, savedAt) {
    var draftRec = R.read(localStorage);
    if (!draftRec) return false;
    var ctx = { now: Date.now() };
    if (projectId) {
      ctx.projectId = projectId;
      ctx.savedAt = savedAt == null ? null : savedAt;
    } else {
      ctx.projectId = draftRec.projectId;
      ctx.savedAt = savedAtOf(draftRec.projectId);
    }
    var decision = R.offer(draftRec, ctx);
    if (!decision.offer) return false;
    pendingDraft = draftRec;
    $('recover-copy').textContent = '“' + (draftRec.name || 'A drawing') + '” was still unsaved on this computer. Restore puts it back. Discard leaves what is on screen.';
    $('dlg-recover').showModal();
    return true;
  }
  function restoreDraft() {
    var draftRec = pendingDraft;
    pendingDraft = null;
    $('dlg-recover').close();
    if (!draftRec) return;
    var seq = editSeq;
    try {
      state = D.createState(D.restore(draftRec.doc));
      dirty = true;
      if (R.loadKeepsDirty(editSeq !== seq)) dirty = true;
      savedOnce = false;
      draft = null;
      fit(false);
      refresh();
      setStatus('Restored unsaved work. It is not saved until you press Save.');
    } catch (err) {
      setStatus(err.message || 'That recovery copy could not be opened.', true);
    }
  }
  function discardDraft() {
    pendingDraft = null;
    R.drop(localStorage);
    $('dlg-recover').close();
    setStatus('Discarded the unsaved copy on this computer.');
  }

  function download(name, mime, data) {
    var blob, bytes, i;
    if (data instanceof Blob) blob = data;
    else if (typeof data === 'string' && data.lastIndexOf('%PDF-', 0) === 0) {
      /* a PDF is built as a string of bytes (its photo is JPEG bytes). Text
         is not: a project file with a dash or a middle dot in it was cut to
         one byte a character here and could not be opened again. */
      bytes = new Uint8Array(data.length);
      for (i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i) & 255;
      blob = new Blob([bytes], { type: mime });
    } else blob = new Blob([data], { type: mime });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.parentNode.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function fileBase() {
    return (state.doc.name || 'site-plan').replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '') || 'site-plan';
  }
  function exportJson() {
    try { download(fileBase() + '.json', 'application/json', JSON.stringify(B.project(state.doc), null, 2)); }
    catch (err) { setStatus(err.message, true); }
  }
  function exportDxf() { download(fileBase() + '.dxf', 'application/dxf', X.toDxf(state.doc)); }
  function exportPdf() { download(fileBase() + '.pdf', 'application/pdf', X.toPdf(state.doc, D.summary(state.doc))); }
  function exportPng() {
    var cv = document.createElement('canvas');
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#E4E1D8';
    ctx.fillRect(0, 0, cssW, cssH);
    var failed = false, k, node, a, b, nw, se;
    if (mapOn) {
      for (k in tiles) if (tiles.hasOwnProperty(k)) {
        node = tiles[k];
        if (!node.ready || node.failed) continue;
        try {
          nw = tileNW(node.spec.x, node.spec.y, node.spec.z);
          se = tileNW(node.spec.x + 1, node.spec.y + 1, node.spec.z);
          a = worldToScreen(G.latLngToFt(nw.lat, nw.lng, state.doc.anchor));
          b = worldToScreen(G.latLngToFt(se.lat, se.lng, state.doc.anchor));
          ctx.drawImage(node.img, Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        } catch (err) { failed = true; }
      }
    }
    drawGrid(ctx);
    drawEntities(ctx, true);
    drawChrome(ctx);
    if (failed) setStatus('The aerial photo could not be included. The PNG is the linework.', true);
    cv.toBlob(function (blob) {
      if (!blob) { setStatus('Could not build the PNG.', true); return; }
      download(fileBase() + '.png', 'image/png', blob);
    }, 'image/png');
  }
  function onImport(ev) {
    var file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { setStatus('Could not read that file.', true); };
    reader.onload = function () {
      var text = String(reader.result || '');
      if (/\.dxf$/i.test(file.name) || text.indexOf('SECTION') >= 0 && text.indexOf('EOF') >= 0 && text.indexOf('{') !== 0) {
        importDxf(text); return;
      }
      try {
        var json = JSON.parse(text);
        if (json.editorV2 || json.schema === 'omega.project/1') openRecord(json.schema ? json : { editorV2: json.editorV2, assignment: json.assignment, client: json.client });
        else if (json.schema === D.SCHEMA) {
          state = D.createState(D.restore(json));
          dirty = true; fit(false); refresh();
          setStatus('Opened the drawing.');
        } else setStatus('That JSON is not an Omega Maximus drawing or a project record.', true);
      } catch (err) { setStatus('Could not read that file. Use a project JSON or a DXF.', true); }
    };
    reader.readAsText(file);
  }
  function importDxf(text) {
    var parsed = X.fromDxf(text);
    if (!parsed.entities.length) { setStatus('No lines or polylines were found in that DXF.', true); return; }
    var doc = D.clone(state.doc);
    doc.entities = doc.entities.concat(parsed.entities);
    D.commit(state, doc, parsed.entities.map(function (e) { return e.id; }));
    afterChange();
    fit(false);
    setStatus('Imported ' + parsed.entities.length + ' objects from DXF.');
  }

  /* ── customer dialog ───────────────────────────────────────────────── */
  function openCustomer() {
    var a = state.doc.assignment || A.empty();
    $('cust-name').value = a.customerName || '';
    $('cust-id').value = a.customerId || '';
    $('cust-error').textContent = '';
    var list = $('party-list');
    list.innerHTML = '';
    var rows = a.stakeholders && a.stakeholders.length ? a.stakeholders : [{ role: 'contact' }];
    for (var i = 0; i < rows.length; i++) addPartyRow(rows[i]);
    $('dlg-customer').showModal();
    $('cust-name').focus();
  }
  function addPartyRow(row) {
    row = row || { role: 'contact' };
    var line = document.createElement('div');
    line.className = 'party';
    var role = document.createElement('select');
    var roles = A.ROLES, i, opt;
    for (i = 0; i < roles.length; i++) {
      opt = document.createElement('option');
      opt.value = roles[i];
      opt.textContent = A.ROLE_LABEL[roles[i]];
      if (row.role === roles[i]) opt.selected = true;
      role.appendChild(opt);
    }
    var name = document.createElement('input');
    name.placeholder = 'Name';
    name.value = row.name || '';
    name.maxLength = 120;
    var company = document.createElement('input');
    company.placeholder = 'Company';
    company.value = row.company || '';
    company.maxLength = 120;
    var email = document.createElement('input');
    email.className = 'email';
    email.placeholder = 'Email';
    email.value = row.email || '';
    email.maxLength = 254;
    var drop = document.createElement('button');
    drop.type = 'button'; drop.className = 'btn quiet'; drop.textContent = '×';
    drop.setAttribute('aria-label', 'Remove');
    drop.addEventListener('click', function () { line.parentNode.removeChild(line); });
    line.appendChild(role); line.appendChild(name); line.appendChild(company); line.appendChild(drop);
    line.appendChild(email);
    line._fields = { role: role, name: name, company: company, email: email, partyId: row.partyId || '' };
    $('party-list').appendChild(line);
  }
  function saveCustomer(ev) {
    ev.preventDefault();
    var rows = $('party-list').children, stakeholders = [], i, f;
    for (i = 0; i < rows.length; i++) {
      f = rows[i]._fields;
      if (!f) continue;
      stakeholders.push({ role: f.role.value, name: f.name.value, company: f.company.value, email: f.email.value, partyId: f.partyId });
    }
    try {
      var assignment = A.normalize({
        customerId: $('cust-id').value,
        customerName: $('cust-name').value,
        stakeholders: stakeholders
      });
      D.setMeta(state, { assignment: assignment, clientDrift: false });
      $('cust-error').textContent = '';
      $('dlg-customer').close();
      afterChange();
      var s = A.summary(assignment);
      setStatus(s.customerName ? ('Customer set to ' + s.customerName + (s.linked ? '' : '. No CRM id yet.') ) : 'Customer cleared.');
    } catch (err) {
      $('cust-error').textContent = err.message || 'Check the customer and try again.';
    }
  }

  function setSection(name) {
    var allowed = { site: 1, design: 1, analyze: 1, outputs: 1, funding: 1 };
    if (!allowed[name]) return;
    section = name;
    $('app').setAttribute('data-section', name);
    var buttons = document.querySelectorAll('#stages button'), i;
    for (i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-stage') === name ? 'true' : 'false');
    }
    $('side-draw').hidden = name !== 'design';
    $('side-site').hidden = name !== 'site';
    $('side-analyze').hidden = name !== 'analyze';
    $('side-outputs').hidden = name !== 'outputs';
    $('side-funding').hidden = name !== 'funding';
    if (name !== 'design') {
      var narrow = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
      if (narrow) {
        $('side').classList.add('open');
        $('btn-side').setAttribute('aria-expanded', 'true');
      }
    }
    if (name === 'analyze' && root.OmegaEditorV2Analyze) root.OmegaEditorV2Analyze.show(state);
    pressed('outputs', name === 'outputs');
    if (root.OmegaEditorV2Outputs) {
      if (name === 'outputs') root.OmegaEditorV2Outputs.panel(outputsApi());
      else root.OmegaEditorV2Outputs.hidePanel();
    }
    if (name === 'funding' && root.OmegaEditorV2Analyze) root.OmegaEditorV2Analyze.showFunding(state);
    if (name === 'site') paintBuildable(true);
    paintNext();
    resize();
  }
  function drawnCount() {
    var s = D.summary(state.doc);
    return (s.bessCount || 0) + (s.arrayCount || 0) + (s.chargerCount || 0);
  }
  function nextStep() {
    var doc = state.doc;
    if (!doc.screen) return { id: 'site', label: 'Does this site work?', run: function () { setSection('site'); } };
    if (doc.screen.go === false) return { id: 'revise', label: 'Revise the site', run: function () { setSection('site'); } };
    if (!drawnCount()) return { id: 'build', label: 'Place a build', run: function () { openBuild(); } };
    if (runEdit !== editSeq) return { id: 'run', label: 'Run', run: runNumbers };
    return { id: 'quote', label: 'Quote', run: function () { setSection('funding'); } };
  }
  function paintNext() {
    var step = nextStep();
    var btn = $('next-action');
    if (!btn) return;
    btn.textContent = step.label;
    btn.setAttribute('data-next', step.id);
  }
  function siteYes() {
    D.setMeta(state, { screen: { go: true, at: new Date().toISOString() } });
    afterChange();
    setStatus('Recorded: the site works. Pick a guided build to start the design.');
    openBuild();
  }
  function siteNoSave() {
    var reason = $('site-reason').value.trim();
    if (reason.length < 3) { setStatus('Say what is in the way, in a few words.', true); return; }
    D.setMeta(state, { screen: { go: false, reason: reason, at: new Date().toISOString() } });
    afterChange();
    setStatus('Recorded. The site stays as it is.');
  }
  function canvasBlank() {
    var list = state.doc.entities || [], i, e;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.type === 'equip' || e.type === 'array' || e.type === 'conduit' || (e.type === 'rect' && e.key)) return false;
    }
    return true;
  }
  function paintBuildPrompt() {
    var el = $('build-prompt');
    /* never over a build in hand */
    if (el) el.hidden = !canvasBlank() || !!held;
  }
  function placedCtx() {
    return {
      pxPerFt: view.pxPerFt,
      /* a build starts on the clear ground nearest the middle of the view */
      prefer: function () { return { x: view.cx, y: view.cy }; },
      /* and is held there for the person to put down (holdBuild) */
      hold: holdBuild,
      onPlaced: function (res) {
        afterChange();
        var say = (res.summary && res.summary.line) || 'Build placed.';
        if (res.held) {
          /* put down by hand: the view stays where the person put it */
          if (res.clashes) say += ' ' + (res.clashes === 1 ? 'One unit stands' : res.clashes + ' units stand') + ' on something already drawn: drag it clear, or Undo and put it down again.';
          else if (res.onLot === false) say += ' Part of it is outside the lot line: drag it in, or Undo and put it down again.';
        } else {
          /* the view goes to the build, which is selected, and says where it is */
          fitTo(res.ids);
          if (res.onLot === false) say += ' The lot had no clear ground for it, so it is just beside the lot: drag it into place.';
        }
        setStatus(say + ' It is selected: drag to move it.');
        notifyDrawn();
      }
    };
  }

  /* ── a guided build in hand ──────────────────────────────────────────
     Tommy, 2026-10-21: "when i do the guided build it is just auto placing
     it, it should work almost identical to how the other function does".
     The server's plan comes back laid out as one piece (the boxes, their
     conduit and their names) and the editor HOLDS it: it starts on the
     clear spot found for it, follows the pointer on the grid, R or a
     right-click turns it a quarter, a click puts it down where it is,
     Enter puts it on the clear spot, Esc puts it away and nothing is
     drawn; a finger taps to move it and taps it to put it down. Red: a
     unit would stand on gear, a table or a building. */
  var HELD_SAY = 'Move it where you want it and click to put it down. R or right-click turns it, Enter puts it on the clear spot found for it, Esc puts it away.';
  function holdBuild(plan, where, commit, opts) {
    var Bld = root.OmegaEditorV2Build, c = Bld && Bld.centreOf(plan);
    if (!c) { commit(0, 0, 0); return; }
    draft = null; drag = null; box = null;
    if (tool !== 'select') { tool = 'select'; equipKey = null; paintTools(); }
    held = { plan: plan, commit: commit, opts: opts || {}, where: where || {}, state: state, c: c, dx: 0, dy: 0, turns: 0, key: null, said: '' };
    /* keys go to the drawing, not the button that opened the dialog */
    try { if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur(); } catch (err) { /* nothing focused */ }
    frameHeld();
    heldSay();
    paintBuildPrompt();
    requestDraw();
  }
  function heldPlan() {
    var Bld = root.OmegaEditorV2Build, k = held.dx + '|' + held.dy + '|' + held.turns, fresh = false;
    if (held.key !== k) { held.key = k; held.at = Bld.movePlan(held.plan, held.dx, held.dy, held.turns); fresh = true; }
    if (held.solidsOf !== state.doc) { held.solidsOf = state.doc; held.solids = Bld.solids(state.doc); fresh = true; }
    if (fresh) held.clash = Bld.clashes(state.doc, held.at, held.solids);
    return held.at;
  }
  /* the build's middle on the pointer, a whole grid step at a time */
  function heldFollow(p) {
    if (!held || !G.finitePoint(p)) return;
    var g = state.doc.gridFt || 5, dx = p.x - held.c.x, dy = p.y - held.c.y;
    if (snaps.grid) { dx = Math.round(dx / g) * g; dy = Math.round(dy / g) * g; }
    else { dx = Math.round(dx * 10) / 10; dy = Math.round(dy * 10) / 10; }
    if (dx === held.dx && dy === held.dy) return;
    held.dx = dx; held.dy = dy;
    heldSay();
  }
  function heldTurn() {
    if (!held) return;
    held.turns = (held.turns + 1) % 4;
    heldSay();
    requestDraw();
  }
  function heldDrop(suggested) {
    var h = held;
    if (!h) return;
    held = null;
    paintBuildPrompt();
    if (h.state !== state) { setStatus('The drawing changed, so the build was put away. Guided build makes it again.', true); requestDraw(); return; }
    var res = h.commit(suggested ? 0 : h.dx, suggested ? 0 : h.dy, h.turns);
    if (!res || !res.ok) setStatus((res && res.reason) || 'The build could not be put down.', true);
    requestDraw();
  }
  function heldAway(quiet) {
    held = null;
    paintBuildPrompt();
    if (!quiet) setStatus('Put away. Nothing was drawn; Guided build makes it again.');
    requestDraw();
  }
  function heldKey(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || view3dOpen()) return false;
    if (ev.key === 'Escape') { ev.preventDefault(); heldAway(); return true; }
    if (ev.key === 'Enter') { ev.preventDefault(); heldDrop(true); return true; }
    if ((ev.key === 'r' || ev.key === 'R') && !(ev.target && ev.target.id === 'cmd')) { ev.preventDefault(); heldTurn(); return true; }
    return false;
  }
  function heldSay() {
    heldPlan();
    var line = (held.plan.summary && held.plan.summary.line) || 'Guided build.', say;
    if (held.clash) say = 'Red: ' + (held.clash === 1 ? 'a unit' : held.clash + ' units') + ' would stand on something already drawn here. Move it clear, or click to put it down anyway. Esc puts it away.';
    else if (held.where.onLot === false && !held.dx && !held.dy) say = line + ' No clear ground on the lot fits it whole, so it waits just beside the lot. ' + HELD_SAY;
    else say = line + ' ' + HELD_SAY;
    if (say !== held.said) { held.said = say; setStatus(say); }
  }
  function planBox(plan) {
    var list = [].concat(plan.equipment || [], plan.conduits || []), i, b, out = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (i = 0; i < list.length; i++) {
      if (list[i].type === 'array') continue;
      b = G.boundsOf(list[i]);
      if (!isFinite(b.minX) || !isFinite(b.maxY)) continue;
      if (b.minX < out.minX) out.minX = b.minX; if (b.minY < out.minY) out.minY = b.minY;
      if (b.maxX > out.maxX) out.maxX = b.maxX; if (b.maxY > out.maxY) out.maxY = b.maxY;
    }
    return isFinite(out.minX) ? out : null;
  }
  /* the held build in view, big enough to see where it goes */
  function frameHeld() {
    var b = planBox(heldPlan());
    if (!b) return;
    var a = worldToScreen({ x: b.minX, y: b.maxY }), z = worldToScreen({ x: b.maxX, y: b.minY }), big = Math.max(z.x - a.x, z.y - a.y);
    var seen = a.x >= 20 && a.y >= 20 && z.x <= cssW - 20 && z.y <= cssH - 20;
    if (seen && big >= 60) return;
    view.cx = (b.minX + b.maxX) / 2;
    view.cy = (b.minY + b.maxY) / 2;
    if (big < 60 || big > Math.min(cssW, cssH) * 0.8) {
      var w = Math.max(b.maxX - b.minX, 10), h = Math.max(b.maxY - b.minY, 10);
      view.pxPerFt = Math.max(0.02, Math.min(80, Math.min(cssW / (w * 3), cssH / (h * 3))));
    }
    layoutMap();
  }
  /* a dashed box around a build, with a dark edge under it so it reads on
     bright concrete and dark asphalt alike */
  function outlineBox(ctx, b, color, dash) {
    var a = worldToScreen({ x: b.minX, y: b.maxY }), z = worldToScreen({ x: b.maxX, y: b.minY });
    ctx.save();
    ctx.strokeStyle = 'rgba(15,23,32,.55)';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(a.x - 6, a.y - 6, z.x - a.x + 12, z.y - a.y + 12);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.setLineDash(dash);
    ctx.strokeRect(a.x - 6, a.y - 6, z.x - a.x + 12, z.y - a.y + 12);
    ctx.restore();
  }
  /* the clear spot it was offered, as it was offered (not turned) */
  function heldHome() {
    if (held.homeBox === undefined) held.homeBox = planBox(root.OmegaEditorV2Build.movePlan(held.plan, 0, 0, 0));
    return held.homeBox;
  }
  function drawHeld(ctx) {
    if (!held) return;
    if (held.state !== state) { held = null; paintBuildPrompt(); return; }
    var plan = heldPlan(), list = [].concat(plan.conduits || [], plan.equipment || []), b = planBox(plan), i;
    /* the clear spot found for it, while the build is somewhere else */
    var home = b && (held.dx || held.dy || held.turns) ? heldHome() : null;
    if (home) outlineBox(ctx, home, '#FFFFFF', [3, 4]);
    ctx.save();
    ctx.globalAlpha = 0.8;
    names = { fixed: [], boxes: [] };
    try {
      for (i = 0; i < list.length; i++) if (list[i].type !== 'array') drawOne(ctx, list[i]);
      drawNames(ctx, names);
    } finally { names = null; }
    ctx.restore();
    if (b) outlineBox(ctx, b, held.clash ? '#B42318' : '#2B5FA8', [6, 4]);
  }
  /* the ribbon's unit under the pointer before it is placed, as it will be */
  function drawEquipGhost(ctx) {
    if (held || tool !== 'equip' || !equipKey || !cursor) return;
    var spec = D.EQUIP[equipKey], p = lastSnap ? lastSnap.point : cursor;
    if (!spec || !G.finitePoint(p)) return;
    var e = { type: 'equip', layer: 'equipment', key: equipKey, label: spec.label, x: p.x, y: p.y, w: spec.w, h: spec.h, rot: 0 };
    ctx.save();
    ctx.globalAlpha = 0.7;
    names = { fixed: [], boxes: [] };
    try { drawOne(ctx, e); drawNames(ctx, names); } finally { names = null; }
    ctx.restore();
    outlineBox(ctx, G.boundsOf(e), '#2B5FA8', [6, 4]);
  }

  function openBuild(preferred) {
    var Bld = root.OmegaEditorV2Build;
    if (!Bld) { setStatus('Guided build is not loaded.', true); return; }
    if (held) heldAway(true);
    setSection('design');
    var ctx = placedCtx();
    if (typeof preferred === 'string' && preferred) ctx.preferred = preferred;
    Bld.open(state, ctx);
  }
  function notifyDrawn() {
    var H = root.OmegaEditorV2Hooks;
    if (!H || !H.listeners) return;
    var names = ['view3d', 'permit', 'sld'], i;
    for (i = 0; i < names.length; i++) {
      if (H.listeners(names[i])) invokeHook(names[i], { reason: 'build' });
    }
  }
  function previewOutput(kind) {
    var An = root.OmegaEditorV2Analyze;
    var R = root.OmegaEditorV2Reports;
    var Design = root.OmegaEditorV2Design;
    var dlg = $('dlg-preview');
    var title = $('preview-title');
    var body = $('preview-body');
    var actions = $('preview-actions');
    if (!dlg || !An || !R) { setStatus('Outputs are not loaded.', true); return; }
    var facts = An.factsFrom(state.doc, D.summary(state.doc));
    var model = Design ? Design.fromDoc(state.doc) : null;
    actions.innerHTML = '';
    function addBtn(label, primary, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = primary ? 'btn primary' : 'btn';
      b.textContent = label;
      b.addEventListener('click', fn);
      actions.appendChild(b);
    }
    function linesOf(built) {
      if (!built) return '';
      return built.lines.map(function (l) { return l.text || ''; }).join('\n');
    }
    function saveReport(id) {
      return function () { An.download(state, id); };
    }
    addBtn('Close', false, function () { dlg.close(); });
    if (kind === 'permit' || kind === 'sld') {
      if (dlg.open) dlg.close();
      openOutputs(kind);
      return;
    } else if (kind === 'drawing') {
      title.textContent = 'PNG / PDF / DXF';
      body.textContent = 'The drawing as it is now, in feet.\n\nPNG is the canvas. PDF and DXF are the same entities.';
      addBtn('Download PNG', true, function () { exportPng(); });
      addBtn('Download PDF', false, function () { exportPdf(); });
      addBtn('Download DXF', false, function () { exportDxf(); });
    } else if (kind === 'funding') {
      var gate = root.OmegaProjectIntelligence.fundingReadiness(facts);
      title.textContent = 'Push to Funding Marketplace';
      body.textContent = gate.decision + '\n' + gate.score + ' / 100 from the drawing.\n\n' + (gate.ready ? 'The score clears the pursue line.' : 'The score is not at the pursue line yet.') + '\n\nPush hands this drawing to the marketplace submission. Nothing is priced here.';
      addBtn('Push to Funding Marketplace', true, function () {
        dlg.close();
        invokeHook('funding');
        setSection('funding');
      });
    } else if (kind === 'bom') {
      title.textContent = 'BOM & cost estimate';
      body.textContent = linesOf(R.build('bom', facts, state.doc)) + '\n\n' + linesOf(R.build('cost', facts, state.doc));
      addBtn('Download bill of materials', true, saveReport('bom'));
      addBtn('Download cost estimate', false, saveReport('cost'));
    } else {
      var built = R.build(kind, facts, state.doc);
      title.textContent = built ? built.title : 'Report';
      body.textContent = linesOf(built) || 'Nothing on the drawing fills this report.';
      if (built) addBtn('Download PDF', true, saveReport(kind));
    }
    if (typeof dlg.showModal === 'function') dlg.showModal();
  }
  function designPreview(model, kind) {
    if (!model) return 'The drawing is the source. The design model is not loaded.';
    var gear = model.equipment.length, wires = model.conduits.length;
    var gaps = (model.gaps || []).join(', ');
    var head = kind === 'permit'
      ? 'Permit set and plot plan, from the drawing.'
      : 'One-line, from the placed chain.';
    return head + '\n\n' + gear + ' pieces of equipment. ' + wires + ' conduits.\n' +
      (model.build && model.build.summary && model.build.summary.line ? (model.build.summary.line + '\n') : '') +
      '\nOn the drawing: footprints, the chain, and the raceway family.\n' +
      'Not on the drawing: ' + (gaps || 'nothing listed') + '.\n\n' +
      'Open builds the sheet from this reading. A missing detail stays blank.';
  }
  /* Run asks the server for the cost, the value stack and the solar year
     (omega-editor-v2-run.js) and keeps the answers on the drawing. */
  var running = false;
  function runNumbers() {
    var An = root.OmegaEditorV2Analyze, Run = root.OmegaEditorV2Run;
    if (!An) { setStatus('Analyze is not loaded.', true); return; }
    setSection('analyze');
    if (!Run) { setStatus('Run did not load. Refresh the page.', true); return; }
    if (running) return;
    running = true;
    var btn = $('btn-run');
    if (btn) { btn.disabled = true; btn.textContent = 'Running…'; }
    if (An.running) An.running(true);
    setStatus('Running the cost, the value stack and the solar year on the server…');
    function finish() {
      running = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Run'; }
      if (An.running) An.running(false);
    }
    Run.run(state.doc).then(function (out) {
      finish();
      var keys = Object.keys(out.fields || {}), k;
      /* The answers belong to this drawing: kept on it and saved with it
         (unsaved until then), never an undo step of their own. An edit
         after the run carries them in its snapshot; Analyze says when the
         drawing has moved on (OmegaEditorV2Run.isStale). */
      if (keys.length) {
        for (k = 0; k < keys.length; k++) state.doc[keys[k]] = out.fields[keys[k]];
        dirty = true;
        refresh();
        scheduleRecovery();
      }
      runEdit = editSeq;
      An.show(state);
      if (out.notes && out.notes.all) { setStatus(out.notes.all, !out.signedOut); return; }
      var pi = An.assess(state), vs = state.doc.valueStack, bits = [pi.decision + ' · ' + pi.score + ' / 100'];
      if (state.doc.costTotal > 0) bits.push('installed $' + Math.round(state.doc.costTotal).toLocaleString());
      if (vs && vs.irr != null) bits.push('IRR ' + (vs.irr * 100).toFixed(1) + '%');
      setStatus(bits.join(' · ') + '. Screening, not a quote.');
    }, function (err) {
      finish();
      setStatus((err && err.message) || 'Run did not finish. Try again.', true);
    });
  }
  function invokeHook(name, extra) {
    var H = root.OmegaEditorV2Hooks;
    var ctx = { doc: state.doc, summary: D.summary(state.doc), model: null };
    if (root.OmegaEditorV2Design) ctx.model = root.OmegaEditorV2Design.fromDoc(state.doc);
    if (extra && extra.reason) ctx.reason = extra.reason;
    if (H && H.invoke(name, ctx)) return;
    var note = {
      view3d: '3D site view is the next view of this drawing. Nothing is attached to this button yet.',
      permit: 'The permit plan set is built from this drawing. Nothing is attached to this button yet.',
      sld: 'The single-line is built from this drawing. Nothing is attached to this button yet.',
      funding: 'Funding uses the marketplace submission. Nothing is attached to this button yet.'
    };
    setStatus(note[name] || 'Nothing is attached to this yet.');
  }
  function onSideChange(ev) {
    var t = ev.target;
    if (!t || !t.id) return;
    if (t.id === 'bill-kwh') {
      D.setMeta(state, { billKwh: t.value === '' ? null : +t.value });
      afterChange();
    } else if (t.id === 'bill-file' && t.files && t.files[0]) {
      D.setMeta(state, { billName: t.files[0].name });
      afterChange();
    }
  }

  /* A guided build writes the design model. The permit set and the
     single-line are rebuilt from that document. */
  function applyGuidedBuild(build) {
    if (!root.OmegaEditorV2Guided) { setStatus('Guided build did not load.', true); return null; }
    var next = root.OmegaEditorV2Guided.apply(state.doc, build);
    D.commit(state, next, []);
    afterChange();
    setStatus('Drawings follow the guided build.');
    return next;
  }
  /* Client documents: the proposal and the site host agreement. Each is its
     own module (omega-editor-v2-proposal.js, omega-editor-v2-agreement.js)
     and its own door on the server; the editor hands over the drawing and
     the way to save it, and prices, words and sends nothing itself. */
  function clientDocCtx() {
    return {
      doc: state.doc,
      /* resolves true once the workspace copy is this drawing */
      save: saveWorkspace,
      saved: function () { return !!state.doc.remoteProjectId && !dirty; },
      token: function () { return root.OmegaEditorV2Auth.idToken(); },
      setStatus: setStatus,
      download: download,
      fileBase: fileBase
    };
  }
  function openClientDoc(which) {
    var M = which === 'agreement' ? root.OmegaEditorV2Agreement : root.OmegaEditorV2Proposal;
    if (!M || typeof M.open !== 'function') {
      setStatus((which === 'agreement' ? 'The site host agreement' : 'The client proposal') + ' did not load. Reload the page.', true);
      return;
    }
    M.open(clientDocCtx());
  }
  /* Outputs is the right-hand panel. Preview opens the sheet dialog. */
  function outputsApi() {
    return {
      doc: state.doc,
      download: download,
      updateMeta: function (patch) { D.setMeta(state, patch); afterChange(); },
      fileBase: fileBase,
      bom: function () { previewOutput('bom'); },
      quote: quoteDialog,
      proposal: function () { openClientDoc('proposal'); },
      agreement: function () { openClientDoc('agreement'); },
      handoff: handoff,
      funding: function () { setSection('funding'); },
      drawing: {
        png: exportPng,
        pdf: exportPdf,
        dxf: exportDxf,
        json: exportJson,
        importFile: function () { $('file-import').click(); }
      }
    };
  }
  /* openOutputs() is the panel; 'permit' or 'sld' also opens that preview. */
  function openOutputs(which) {
    if (!root.OmegaEditorV2Outputs) { setStatus('Outputs did not load.', true); return; }
    if (section !== 'outputs') setSection('outputs');
    if (which !== 'permit' && which !== 'sld') return;
    var api = outputsApi();
    api.which = which === 'sld' ? 'sld' : 'set';
    api.fromPanel = true;
    OmegaEditorV2Outputs.open(api);
  }

  /* the middle of what is selected and how its units are turned */
  function selectedGear() {
    var list = [], rot = [], i, e, b;
    for (i = 0; i < state.selection.length; i++) {
      e = D.find(state.doc, state.selection[i]);
      if (!e || e.type === 'array') continue;
      list.push(e);
      if (e.type === 'equip') rot.push(+e.rot || 0);
    }
    b = list.length ? planBox({ equipment: list }) : null;
    return b ? { cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, rot: rot } : null;
  }
  /* What the checks read: the view and the photo's tiles. Read-only. */
  function debug() {
    var a = state.doc.anchor || {}, sel = [], i, e;
    for (i = 0; i < state.selection.length; i++) { e = D.find(state.doc, state.selection[i]); if (e && e.label) sel.push(String(e.label).trim()); }
    return { view: { cx: view.cx, cy: view.cy, pxPerFt: view.pxPerFt, w: cssW, h: cssH }, anchor: { lat: +a.lat, lng: +a.lng }, selected: sel, icons: iconsOn,
      entities: state.doc.entities.length, selection: state.selection.length,
      held: held ? { turns: held.turns, dx: held.dx, dy: held.dy, clash: held.clash || 0, units: (held.plan.equipment || []).length,
        at: { x: held.c.x + held.dx, y: held.c.y + held.dy }, clear: { x: held.c.x, y: held.c.y } } : null,
      placed: selectedGear(),
      /* the units on the drawing and the protection they carry (the render check clicks one) */
      units: state.doc.entities.filter(function (x) { return x.type === 'equip'; }).map(function (x) { var p = D.padOf(x), f = D.guardOf(state.doc, x.id); return { id: x.id, key: x.key, x: x.x, y: x.y, w: x.w, h: x.h, pad: p ? { w: p.w, h: p.h, custom: p.custom } : null, fence: f ? { id: f.id, clearFt: guardClearOf(f), pts: f.pts, units: f.guard.ids.length } : null }; }),
      protection: D.protection(state.doc),
      /* the solar the drawing shows, and the year kept for it (the render check holds them equal) */
      solar: { shown: D.summary(state.doc).solarKwDc, arrays: D.summary(state.doc).arrayCount, design: state.doc.solarDesign || null },
      buildings: state.doc.entities.filter(function (x) { return x.type === 'obstruction' && x.building; }).map(function (x) { return { heightFt: x.building.heightFt, source: x.building.source, use: x.building.use }; }),
      map: mapAt ? { z: mapAt.z, tiles: mapAt.tiles, note: mapNote, source: mapAt.source || 'esri' } : null };
  }

  root.OmegaEditorV2App = { boot: boot, applyGuidedBuild: applyGuidedBuild, openOutputs: openOutputs, debug: debug, VERSION: 'editor-v2-app/5' };
})(typeof window !== 'undefined' ? window : global);
