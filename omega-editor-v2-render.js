/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * Omega Maximus — the presentation image (2026-12-29, Tommy: "make sure the
 * 3d imaging works perfectly when we render it … update both environments").
 *
 * The 3D view is the site model: terrain, the photo on it, every unit at its
 * footprint, its pad and its fence. This turns that view into a picture for
 * a proposal, two ways:
 *
 *   Make the image   the view goes to /api/render (the service Site Map's
 *                    AI Render uses; the key is the server's, the gate is
 *                    the server's) as the CONTROL image of an image EDIT.
 *                    The layout is held; materials, light and surroundings
 *                    are added. It costs a call, so it is asked for, never
 *                    automatic, and one runs at a time.
 *   Grade this view  colour, bloom and a vignette in the browser. Nothing is
 *                    sent and nothing is invented.
 *
 * What it says is read off the scene (facts), never typed: a battery with no
 * pad is not described on one, a fence is asked for only where one is drawn.
 * Every result carries ARTIST'S IMPRESSION in the image itself. The pictures
 * made this session stay in a strip (memory only, the eight most recent) so
 * daylight and dusk can be compared and either downloaded.
 *
 * facts() and prompt() are pure and run in Node (scripts/tests/teditorv2render.js).
 */
(function (root) {
  'use strict';

  var VERSION = 'editor-v2-render/1';
  var SERVICE = '/api/render';
  var CONTROL_MAX = 1536;          /* the service's output size: more is discarded */
  var TIMEOUT_MS = 90000;
  var KEEP = 8;
  var LOOKS = [
    { key: 'day', label: 'Daylight', hint: 'proposal cover' },
    { key: 'dusk', label: 'Dusk', hint: 'warm and dramatic' },
    { key: 'clean', label: 'Clean', hint: 'technical, minimal planting' }
  ];
  var SHAPES = [
    { key: '16:9', label: 'Wide', hint: 'slide or cover' },
    { key: '1:1', label: 'Square', hint: 'social' },
    { key: '9:16', label: 'Tall', hint: 'portrait' }
  ];
  var STAMP = 'ARTIST\u2019S IMPRESSION \u2014 not a construction document. Layout from the site model; materials, planting and surroundings are illustrative.';

  function lookOf(key) {
    var i;
    for (i = 0; i < LOOKS.length; i++) if (LOOKS[i].key === key) return LOOKS[i];
    return LOOKS[0];
  }

  /* ── What is in the view (pure) ──────────────────────────────────── */
  function facts(scene, opts) {
    scene = scene || {};
    opts = opts || {};
    var f = {
      name: scene.name || '', batteries: 0, batteryLenFt: 0, padded: 0, bare: 0,
      fenced: false, securityFence: false, bollards: (scene.posts || []).length,
      arrays: 0, kwdc: 0, mounts: [], buildings: 0, chargers: 0, transformers: 0,
      compute: 0, gensets: 0, otherGear: 0, imagery: !!opts.imagery, hour: null
    };
    var list = scene.objects || [], i, o, key;
    for (i = 0; i < list.length; i++) {
      o = list[i] || {};
      key = String(o.key || '').toLowerCase();
      if (o.kind === 'array') {
        f.arrays++; f.kwdc += +o.kw || 0;
        if (o.mount && f.mounts.indexOf(o.mount) < 0) f.mounts.push(o.mount);
      } else if (o.kind === 'equip') {
        if (key === 'bess') {
          f.batteries++;
          f.batteryLenFt = Math.max(f.batteryLenFt, +o.w || 0, +o.d || 0);
          if (o.pad) f.padded++; else f.bare++;
        } else if (key === 'xfmr' || key === 'transformer') f.transformers++;
        else if (key === 'dcfc' || key === 'l2' || key === 'charger' || key === 'dispenser') f.chargers++;
        else if (key === 'compute' || key === 'pod' || key === 'dc') f.compute++;
        else if (key === 'genset' || key === 'generator') f.gensets++;
        else if (key !== 'poi' && key !== 'bollard') f.otherGear++;
      } else if (o.kind === 'obstruction' || o.kind === 'building') {
        f.buildings++;
      } else if (o.kind === 'fence') {
        f.fenced = true;
        if (/security/i.test(o.label || '')) f.securityFence = true;
      }
    }
    list = scene.lines || [];
    for (i = 0; i < list.length; i++) if (list[i] && list[i].kind === 'fence') f.fenced = true;
    f.kwdc = Math.round(f.kwdc * 10) / 10;
    if (opts.when && typeof opts.when.getHours === 'function') f.hour = opts.when.getHours();
    return f;
  }

  function mountWords(f) {
    var out = [], i, m;
    for (i = 0; i < f.mounts.length; i++) {
      m = String(f.mounts[i]);
      if (/roof/.test(m)) out.push('Rooftop arrays lie flat on the roof surface in low tilted rows: no posts, no legs, no canopy.');
      else if (/canopy|carport/.test(m)) out.push('Canopy arrays are raised on steel columns over parking bays.');
      else if (/track/.test(m)) out.push('Tracker arrays are long single-axis rows on a torque tube.');
      else out.push('Ground arrays are tilted rows on low racking set on the ground.');
    }
    return out.join(' ');
  }

  /* The control image fixes the layout. The words supply material and light
     only, and name what must NOT be invented: every failure of an image edit
     is the model filling a gap it was left. */
  function prompt(f, look) {
    f = f || {};
    look = lookOf(look).key;
    var parts = [], hour = f.hour == null ? 13 : f.hour;
    var light = look === 'dusk' ? 'low warm evening light just after sunset, long soft shadows, a deep clear sky with a little colour on the horizon, site lighting just coming on'
      : hour < 9 ? 'early morning light with long soft shadows'
      : hour > 17 ? 'late afternoon golden light with long shadows'
      : 'high midday sun with short crisp shadows';
    parts.push('A photograph, not an illustration: an aerial drone photograph of a real energy site, from the same camera position, angle and framing as the provided view.');
    parts.push('The provided view is a 3D model of the site. Match it exactly for the position, orientation, size and spacing of every object. Do not add, move, resize, re-orient or remove anything, and do not invent buildings, roads or equipment that is not in the view.');
    if (f.imagery) parts.push('The ground in the view is a real aerial photograph of the place: keep every road, kerb, parking bay, roof, tree and open area exactly where it is. Do not turn pavement into lawn and do not add planting.');
    else parts.push('The ground in the view is plain: make it a compacted crushed-stone yard with mown grass beyond it, and nothing else.');
    if (f.batteries) {
      var L = +f.batteryLenFt || 0;
      var unit = (L && L <= 12) ? 'white outdoor battery cabinets with louvred doors and a cooling unit on the end'
        : 'white ' + ((L && L <= 30) ? '20 ft' : '40 ft') + ' ISO-format battery containers with ribbed corrugated sides, corner castings, door hardware on the end and roof-mounted HVAC units';
      var seat = (f.padded && !f.bare) ? 'each on a low concrete pad exactly the size the view shows'
        : (f.bare && !f.padded) ? 'standing directly on the ground, with no concrete pad under them'
        : 'on a low concrete pad only where the view shows a slab, the others directly on the ground';
      parts.push('Battery storage: ' + unit + ', ' + seat + '.');
    }
    if (f.transformers) parts.push('Transformers: green pad-mounted oil-filled transformers with cooling fins, each the size the view shows.');
    if (f.chargers) parts.push('EV chargers: slim white charging posts with a cable and a lit status band, at the head of the parking bays the view shows.');
    if (f.compute) parts.push('Compute: white container-format data-centre modules with roof cooling plant.');
    if (f.gensets) parts.push('Generation: grey enclosed generator packages with exhaust stacks.');
    if (f.otherGear) parts.push('The other boxes are grey outdoor electrical enclosures: switchgear, inverters and meters, each the size shown.');
    if (f.arrays) parts.push((mountWords(f) ? mountWords(f) + ' ' : '') + 'Solar: dark blue-black modules with thin silver framing in neat even rows, exactly the rows the view shows.');
    if (f.buildings) parts.push('The plain blocks are existing buildings: keep each one\u2019s footprint and height, with simple light-coloured walls and a flat roof. Do not restyle them.');
    if (f.fenced) parts.push('Security fencing: galvanised chain-link on steel posts with a top rail, exactly on the line the view shows and no larger.');
    else parts.push('There is no fence in the view: do not add one.');
    if (f.bollards) parts.push('Yellow steel safety bollards stand exactly where the view shows short posts, and nowhere else.');
    if (look === 'clean') parts.push('Keep it spare and technical: clean surfaces, no vehicles, no planting beyond what the ground already shows.');
    parts.push(light + ', natural colour, realistic materials and light weathering, sharp focus throughout.');
    parts.push('No people, no vehicles other than at most one service pickup, no text, no labels, no signage, no logos, no watermarks, no lens flare. Any lettering or name tags in the source are artefacts of the model: replace them with the surface underneath.');
    return parts.join(' ').slice(0, 3000);
  }

  function safeImage(u) {
    u = String(u || '');
    return /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+\/=]+$/.test(u) || /^https:\/\/[^\s"'<>]+$/.test(u);
  }
  function fileName(name, look, kind) {
    var base = String(name || 'site').replace(/[^\w\-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 50) || 'site';
    return base + (kind === 'graded' ? '-graded' : '-render' + (look && look !== 'day' ? '-' + look : '')) + '.png';
  }
  /* what the service said, in words a person can act on */
  function refusal(status, body) {
    var said = body && (body.error || body.detail) ? String(body.error || body.detail) : '';
    if (status === 401) return 'Sign in to make the image. The render service needs your account.';
    if (status === 403 && (!said || /not in your package/i.test(said))) return 'The presentation image comes with Omega Maximus or Omega Plans, and neither is in this workspace\u2019s package. Opt in on the Modules page.';
    if (status === 403) return said;
    if (status === 413) return 'The view was too large for the render service. Make the 3D window smaller and try again.';
    if (status === 404) return 'The render service is not on this host.';
    if (status === 429) return 'The render service is busy. Wait a minute and try again.';
    return said || ('The render service answered ' + status + '.');
  }

  /* ── Browser ─────────────────────────────────────────────────────── */
  var RESULTS = [], inFlight = false, dlg = null, ctx = null, lastFocus = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function css() {
    if (document.getElementById('v2r-css')) return;
    var s = document.createElement('style');
    s.id = 'v2r-css';
    s.textContent = [
      '.v2r{position:fixed;inset:0;z-index:60;background:rgba(15,23,32,.72);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit;color:#16202B;}',
      '.v2r-card{background:#fff;border-radius:10px;width:100%;max-width:940px;max-height:94vh;overflow:auto;box-shadow:0 24px 70px rgba(15,23,32,.45);}',
      '.v2r-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid #E2E8F0;}',
      '.v2r-head small{display:block;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#B45309;}',
      '.v2r-head b{font-size:16px;}',
      '.v2r-x{border:0;background:none;font-size:22px;line-height:1;color:#64748B;cursor:pointer;padding:4px 8px;border-radius:6px;}',
      '.v2r-body{padding:16px 18px;}',
      '.v2r-grid{display:grid;grid-template-columns:1.25fr 1fr;gap:16px;}',
      '.v2r-cap{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin:0 0 6px;}',
      '.v2r img{display:block;width:100%;border-radius:8px;border:1px solid #D5DDE6;}',
      '.v2r-note{font-size:12px;color:#64748B;line-height:1.5;margin:8px 0 0;}',
      '.v2r label{display:block;font-size:12px;font-weight:600;color:#334155;margin:0 0 10px;}',
      '.v2r select{display:block;width:100%;margin-top:4px;padding:8px;border:1px solid #D5DDE6;border-radius:6px;background:#fff;font:inherit;color:#16202B;}',
      '.v2r-facts{background:#F4F7FA;border:1px solid #E2E8F0;border-radius:8px;padding:10px;font-size:12px;color:#334155;line-height:1.5;margin:0 0 12px;}',
      '.v2r-go{display:block;width:100%;border:0;border-radius:7px;background:#B45309;color:#fff;font:inherit;font-weight:700;padding:11px;cursor:pointer;}',
      '.v2r-go[disabled],.v2r-alt[disabled]{opacity:.6;cursor:default;}',
      '.v2r-alt{display:block;width:100%;margin-top:8px;border:1px solid #D5DDE6;border-radius:7px;background:#fff;color:#16202B;font:inherit;font-weight:600;padding:9px;cursor:pointer;}',
      '.v2r-msg{font-size:12px;color:#64748B;line-height:1.5;margin:10px 0 0;min-height:18px;}',
      '.v2r-msg[data-bad="1"]{color:#B42318;}',
      '.v2r-out{margin-top:16px;}',
      '.v2r-dl{display:inline-block;margin-top:10px;background:#1F4E79;color:#fff;text-decoration:none;border-radius:6px;padding:8px 14px;font-size:13px;font-weight:700;}',
      '.v2r-strip{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;}',
      '.v2r-strip button{flex:0 0 auto;width:120px;padding:0;border:2px solid #D5DDE6;border-radius:7px;overflow:hidden;background:#fff;cursor:pointer;text-align:left;font:inherit;font-size:11px;color:#475569;}',
      '.v2r-strip button[aria-pressed="true"]{border-color:#B45309;}',
      '.v2r-strip img{height:66px;object-fit:cover;border:0;border-radius:0;}',
      '.v2r-strip span{display:block;padding:4px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.v2r-foot{margin:14px 0 0;padding-top:12px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;line-height:1.5;}',
      '.v2r button:focus-visible,.v2r select:focus-visible,.v2r a:focus-visible{outline:2px solid #2B5FA8;outline-offset:2px;}',
      '@media (max-width:720px){.v2r{padding:8px;align-items:flex-start;}.v2r-grid{grid-template-columns:1fr;}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* The view as a JPEG no wider than the service's output: a retina WebGL
     canvas is several megabytes as PNG and the function refuses the body. */
  function grab(canvas) {
    try {
      if (!canvas || !canvas.width || !canvas.height) return null;
      var w = canvas.width, h = canvas.height, s = Math.min(1, CONTROL_MAX / Math.max(w, h));
      var c = document.createElement('canvas');
      c.width = Math.round(w * s); c.height = Math.round(h * s);
      var g = c.getContext('2d');
      try { g.imageSmoothingQuality = 'high'; } catch (e) {}
      g.drawImage(canvas, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.92);
    } catch (e) { return null; }
  }
  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), done = false;
      var t = setTimeout(function () { if (!done) { done = true; reject(new Error('The picture did not load.')); } }, 15000);
      if (!/^data:/.test(url)) img.crossOrigin = 'anonymous';
      img.onload = function () { if (!done) { done = true; clearTimeout(t); resolve(img); } };
      img.onerror = function () { if (!done) { done = true; clearTimeout(t); reject(new Error('The picture did not load.')); } };
      img.src = url;
    });
  }
  /* ARTIST'S IMPRESSION goes INTO the picture, so it travels with the file. */
  function stamp(url) {
    return loadImage(url).then(function (img) {
      var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0, W, H);
      var fs = Math.max(11, Math.round(W / 92)), pad = Math.round(fs * 0.9), lines = [], words = STAMP.split(' '), line = '', i;
      g.font = '600 ' + fs + 'px system-ui, -apple-system, Segoe UI, sans-serif';
      for (i = 0; i < words.length; i++) {
        if (line && g.measureText(line + ' ' + words[i]).width > W - pad * 2) { lines.push(line); line = words[i]; }
        else line = line ? line + ' ' + words[i] : words[i];
      }
      if (line) lines.push(line);
      var bar = pad * 2 + lines.length * Math.round(fs * 1.35);
      g.fillStyle = 'rgba(15,23,32,.82)';
      g.fillRect(0, H - bar, W, bar);
      g.fillStyle = '#F8FAFC';
      g.textBaseline = 'top';
      for (i = 0; i < lines.length; i++) g.fillText(lines[i], pad, H - bar + pad + i * Math.round(fs * 1.35));
      return c.toDataURL('image/png');
    }).then(null, function () { return url; });   /* a picture that cannot be drawn on is shown as it came */
  }
  /* Colour, bloom and a vignette, here in the browser. Not photoreal: it
     cannot invent a tree. Every pixel is the model's. */
  function grade(url) {
    return loadImage(url).then(function (img) {
      var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0, W, H);
      var d = g.getImageData(0, 0, W, H), px = d.data, i, r, gr, b, lum, mean;
      for (i = 0; i < px.length; i += 4) {
        r = px[i] / 255; gr = px[i + 1] / 255; b = px[i + 2] / 255;
        lum = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
        r = (r - 0.5) * 1.16 + 0.5; gr = (gr - 0.5) * 1.16 + 0.5; b = (b - 0.5) * 1.16 + 0.5;
        r += 0.045 * lum - 0.020 * (1 - lum);
        gr += 0.018 * lum - 0.004 * (1 - lum);
        b += -0.030 * lum + 0.055 * (1 - lum);
        mean = (r + gr + b) / 3;
        r = mean + (r - mean) * 1.14; gr = mean + (gr - mean) * 1.14; b = mean + (b - mean) * 1.14;
        px[i] = r < 0 ? 0 : r > 1 ? 255 : r * 255;
        px[i + 1] = gr < 0 ? 0 : gr > 1 ? 255 : gr * 255;
        px[i + 2] = b < 0 ? 0 : b > 1 ? 255 : b * 255;
      }
      g.putImageData(d, 0, 0);
      try {
        var vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,0.30)');
        g.fillStyle = vg; g.fillRect(0, 0, W, H);
      } catch (e) {}
      return c.toDataURL('image/png');
    });
  }

  function clock() {
    var now = new Date(), hh = now.getHours(), mm = now.getMinutes();
    return (hh % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm + (hh < 12 ? ' am' : ' pm');
  }
  function keep(url, look, kind, name) {
    var rec = { url: url, look: look, kind: kind, name: name || '', at: clock() };
    RESULTS.unshift(rec);
    if (RESULTS.length > KEEP) RESULTS.length = KEEP;
    return rec;
  }
  function titleOf(rec) {
    return (rec.kind === 'graded' ? 'Graded' : lookOf(rec.look).label) + ' \u00b7 ' + rec.at;
  }
  function showResults(rec) {
    if (!dlg) return;
    var out = dlg.querySelector('.v2r-out');
    rec = rec || RESULTS[0];
    out.innerHTML = '';
    if (!rec) return;
    var cap = el('p', 'v2r-cap', rec.kind === 'graded' ? 'Graded \u00b7 every pixel is your model, nothing invented' : 'Result \u00b7 ' + titleOf(rec));
    cap.id = 'v2r-out-head';
    out.appendChild(cap);
    var im = el('img');
    im.id = 'v2r-out-img';
    im.alt = rec.kind === 'graded' ? 'The 3D view, colour graded' : 'Artist\u2019s impression of the site';
    im.src = rec.url;
    out.appendChild(im);
    var a = el('a', 'v2r-dl', '\u2193 Download');
    a.id = 'v2r-out-dl';
    a.href = rec.url;
    a.download = fileName(rec.name, rec.look, rec.kind);
    out.appendChild(a);
    if (RESULTS.length < 2) return;
    var cap2 = el('p', 'v2r-cap', 'This session \u00b7 ' + RESULTS.length + ' pictures');
    cap2.style.marginTop = '14px';
    out.appendChild(cap2);
    var strip = el('div', 'v2r-strip');
    strip.id = 'v2r-history';
    RESULTS.forEach(function (r) {
      var b = el('button'), t = el('img');
      b.type = 'button';
      b.setAttribute('aria-pressed', r === rec ? 'true' : 'false');
      b.title = titleOf(r);
      t.src = r.url; t.alt = '';
      b.appendChild(t);
      b.appendChild(el('span', '', titleOf(r)));
      b.addEventListener('click', function () { showResults(r); });
      strip.appendChild(b);
    });
    out.appendChild(strip);
  }
  function say(text, bad) {
    if (!dlg) return;
    var m = dlg.querySelector('.v2r-msg');
    m.textContent = text || '';
    if (bad) m.setAttribute('data-bad', '1'); else m.removeAttribute('data-bad');
  }
  function busy(on) {
    if (!dlg) return;
    var go = dlg.querySelector('.v2r-go'), alt = dlg.querySelector('.v2r-alt');
    /* a disabled button drops the focus to the page: hold it on Close while
       the call runs, and give it back after */
    var had = document.activeElement === go || document.activeElement === document.body;
    if (on && had) { var x = dlg.querySelector('.v2r-x'); if (x) x.focus(); }
    if (go) { go.disabled = !!on; go.textContent = on ? 'Making the image\u2026' : 'Make the image'; }
    if (alt) alt.disabled = !!on;
    if (!on && go && (document.activeElement === document.body || document.activeElement === dlg.querySelector('.v2r-x'))) go.focus();
  }

  function token() {
    var A = root.OmegaEditorV2Auth;
    if (ctx && typeof ctx.token === 'function') return Promise.resolve(ctx.token());
    if (A && typeof A.idToken === 'function') return A.idToken();
    return Promise.resolve('');
  }
  /* One call. A timeout or a dropped connection is NEVER retried: the first
     call may still be running and billing. */
  function request(view, look, shape, f) {
    var ctl = null, timer = null;
    try { if (typeof AbortController === 'function') ctl = new AbortController(); } catch (e) {}
    if (ctl) timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, TIMEOUT_MS);
    function done(v) { if (timer) clearTimeout(timer); return v; }
    return token().then(function (tok) {
      var headers = { 'Content-Type': 'application/json' };
      if (tok) headers.Authorization = 'Bearer ' + tok;
      return root.fetch(SERVICE, {
        method: 'POST', headers: headers, signal: ctl ? ctl.signal : undefined,
        body: JSON.stringify({
          image: view, prompt: prompt(f, look), style: look === 'clean' ? 'diagram' : look, aspectRatio: shape,
          source: 'maximus',
          site: { name: f.name, arrays: f.arrays, kwdc: Math.round(f.kwdc), storage: f.batteries }
        })
      });
    }).then(function (r) {
      return r.json().then(null, function () { return null; }).then(function (j) {
        if (!r.ok) throw new Error(refusal(r.status, j));
        var out = j && (j.image || j.dataUrl || j.url);
        if (!safeImage(out)) throw new Error('The render service returned no image.');
        return out;
      });
    }).then(done, function (e) {
      done();
      if (e && e.name === 'AbortError') throw new Error('The render service did not answer within ' + Math.round(TIMEOUT_MS / 1000) + ' seconds. Nothing is shown because nothing came back.');
      if (e && /Failed to fetch|NetworkError|Load failed/i.test(e.message || '')) throw new Error('The render service could not be reached. Check the connection and try again.');
      throw e;
    });
  }

  function make() {
    if (inFlight || !dlg || !ctx) return;
    var canvas = typeof ctx.canvas === 'function' ? ctx.canvas() : ctx.canvas;
    var view = grab(canvas);
    if (!view) { say('The 3D view is not ready. Let it draw, then try again.', true); return; }
    var look = dlg.querySelector('#v2r-look').value, shape = dlg.querySelector('#v2r-shape').value;
    var f = facts(ctx.scene, { imagery: ctx.imagery, when: ctx.when });
    inFlight = true; busy(true);
    say('This takes 20 to 60 seconds. The window can stay open or be closed; the picture is kept either way.');
    request(view, look, shape, f).then(stamp).then(function (url) {
      inFlight = false;
      keep(url, look, 'render', f.name);
      if (dlg) { busy(false); say('Done.'); showResults(); }
    }, function (e) {
      inFlight = false;
      if (dlg) { busy(false); say((e && e.message) || 'The image was not made.', true); }
    });
  }
  function gradeNow() {
    if (!dlg || !ctx || inFlight) return;
    var canvas = typeof ctx.canvas === 'function' ? ctx.canvas() : ctx.canvas;
    var view = grab(canvas);
    if (!view) { say('The 3D view is not ready. Let it draw, then try again.', true); return; }
    var alt = dlg.querySelector('.v2r-alt');
    alt.disabled = true; alt.textContent = 'Grading\u2026';
    grade(view).then(function (url) {
      keep(url, 'graded', 'graded', (ctx.scene && ctx.scene.name) || '');
      if (!dlg) return;
      alt.disabled = false; alt.textContent = 'Grade this view, no service needed';
      say(''); showResults();
    }, function () {
      if (!dlg) return;
      alt.disabled = false; alt.textContent = 'Grade this view, no service needed';
      say('This view could not be graded.', true);
    });
  }

  /* Escape closes this dialog and nothing under it, wherever the focus is */
  function onEscape(ev) {
    if (!dlg || ev.key !== 'Escape') return;
    ev.preventDefault(); ev.stopPropagation();
    close();
  }
  function close() {
    if (!dlg) return;
    root.removeEventListener('keydown', onEscape, true);
    if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    dlg = null;
    try { if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus(); } catch (e) {}
    lastFocus = null;
  }
  function isOpen() { return !!dlg; }

  function open(opts) {
    if (typeof document === 'undefined') return;
    if (dlg) close();
    ctx = opts || {};
    css();
    lastFocus = document.activeElement;
    var canvas = typeof ctx.canvas === 'function' ? ctx.canvas() : ctx.canvas;
    var view = grab(canvas);
    var f = facts(ctx.scene, { imagery: ctx.imagery, when: ctx.when });

    dlg = el('div', 'v2r');
    dlg.id = 'v2r';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', 'v2r-title');
    var card = el('div', 'v2r-card'), head = el('div', 'v2r-head'), ttl = el('div');
    ttl.appendChild(el('small', '', 'Presentation image'));
    var name = el('b', '', f.name || 'This site');
    name.id = 'v2r-title';
    ttl.appendChild(name);
    var x = el('button', 'v2r-x', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', close);
    head.appendChild(ttl); head.appendChild(x);
    card.appendChild(head);
    var body = el('div', 'v2r-body');
    if (!view) {
      body.appendChild(el('p', 'v2r-note', 'The 3D view is not ready. Let it draw, then open this again: the image is made from that view, so there is nothing to send without it.'));
    } else {
      var grid = el('div', 'v2r-grid'), left = el('div'), right = el('div');
      left.appendChild(el('p', 'v2r-cap', 'What gets sent'));
      var src = el('img');
      src.id = 'v2r-src'; src.alt = 'The 3D view as it will be sent'; src.src = view;
      left.appendChild(src);
      left.appendChild(el('p', 'v2r-note', 'The layout in this view is held. Materials, light and surroundings are added. A high view looking down on the site gives the best picture; close this, turn the view, and open it again to change it.'));
      function pick(id, label, list) {
        var lab = el('label', '', label), sel = el('select'), i, o;
        sel.id = id;
        for (i = 0; i < list.length; i++) {
          o = el('option', '', list[i].label + ' \u2014 ' + list[i].hint);
          o.value = list[i].key;
          sel.appendChild(o);
        }
        lab.appendChild(sel);
        return lab;
      }
      right.appendChild(pick('v2r-look', 'Look', LOOKS));
      right.appendChild(pick('v2r-shape', 'Shape', SHAPES));
      var says = [];
      if (f.batteries) says.push(f.batteries + (f.batteries === 1 ? ' battery' : ' batteries') + (f.padded && !f.bare ? ' on a pad' : f.bare && !f.padded ? ', no pad' : ''));
      if (f.arrays) says.push(f.arrays + (f.arrays === 1 ? ' array' : ' arrays') + (f.kwdc ? ', ' + Math.round(f.kwdc).toLocaleString() + ' kW-DC' : ''));
      if (f.chargers) says.push(f.chargers + (f.chargers === 1 ? ' charger' : ' chargers'));
      if (f.buildings) says.push(f.buildings + (f.buildings === 1 ? ' building' : ' buildings'));
      says.push(f.fenced ? 'fenced' : 'no fence');
      if (f.bollards) says.push(f.bollards + ' bollards');
      var fb = el('p', 'v2r-facts', says.join(' \u00b7 ') + '. Read from the drawing, so the picture is asked for what is drawn.');
      fb.id = 'v2r-facts';
      right.appendChild(fb);
      var go = el('button', 'v2r-go', 'Make the image');
      go.type = 'button';
      go.addEventListener('click', make);
      right.appendChild(go);
      var alt = el('button', 'v2r-alt', 'Grade this view, no service needed');
      alt.type = 'button';
      alt.title = 'Colour and a vignette applied here in the browser. Nothing is sent and nothing is invented.';
      alt.addEventListener('click', gradeNow);
      right.appendChild(alt);
      var msg = el('p', 'v2r-msg');
      msg.setAttribute('role', 'status');
      right.appendChild(msg);
      grid.appendChild(left); grid.appendChild(right);
      body.appendChild(grid);
      body.appendChild(el('div', 'v2r-out'));
    }
    body.appendChild(el('p', 'v2r-foot', 'Every image is marked ARTIST\u2019S IMPRESSION in the picture itself. It is a picture for a customer, not a drawing: planting, vehicles and materials are illustrative, and the layout is the model\u2019s.'));
    card.appendChild(body);
    dlg.appendChild(card);
    dlg.addEventListener('mousedown', function (ev) { if (ev.target === dlg) close(); });
    root.addEventListener('keydown', onEscape, true);
    dlg.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Tab') return;
      /* focus stays in the dialog */
      var items = dlg.querySelectorAll('button:not([disabled]), select, a[href]');
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    });
    document.body.appendChild(dlg);
    if (view) {
      if (inFlight) { busy(true); say('Still making the last image\u2026'); }
      if (RESULTS.length) showResults();
      (dlg.querySelector('.v2r-go:not([disabled])') || x).focus();
    } else x.focus();
  }

  var api = {
    VERSION: VERSION, LOOKS: LOOKS, SHAPES: SHAPES, STAMP: STAMP,
    facts: facts, prompt: prompt, safeImage: safeImage, fileName: fileName, refusal: refusal,
    open: open, close: close, isOpen: isOpen,
    results: function () { return RESULTS.map(function (r) { return { look: r.look, kind: r.kind, at: r.at }; }); }
  };
  root.OmegaEditorV2Render = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
