/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * omega-editor-v2-aerial.js — a free ortho photo under the plot plan.
 *
 * The image is the U.S. Geological Survey National Map, ImageryOnly.
 * It is public domain. The sheet names the Survey. Nothing here is a
 * survey of the parcel, and a failed fetch is said so rather than drawn.
 */
(function (root) {
  'use strict';

  var G = root.OmegaEditorV2Geom || (typeof require === 'function' ? require('./omega-editor-v2-geom.js') : null);

  var ATTRIBUTION = 'U.S. Geological Survey, The National Map';
  var SERVICE = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export';

  function anchorOf(doc) {
    var a = doc && doc.anchor;
    if (!a || !isFinite(+a.lat) || !isFinite(+a.lng)) return null;
    return { lat: +a.lat, lng: +a.lng };
  }

  function wanted(doc) {
    if (!anchorOf(doc)) return false;
    if (doc.drawing && doc.drawing.aerial === false) return false;
    return true;
  }

  function feetBox(doc) {
    var ents = (doc && doc.entities) || [];
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, i, e, pts, k, p;
    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      if (!e) continue;
      pts = e.pts || null;
      if (!pts && isFinite(+e.x) && isFinite(+e.y)) pts = [{ x: +e.x, y: +e.y }];
      if (!pts) continue;
      for (k = 0; k < pts.length; k++) {
        p = pts[k];
        if (!isFinite(+p.x) || !isFinite(+p.y)) continue;
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!isFinite(minX)) return { minX: -100, minY: -100, maxX: 100, maxY: 100 };
    return { minX: minX - 8, minY: minY - 8, maxX: maxX + 8, maxY: maxY + 8 };
  }

  function bbox(doc) {
    var anchor = anchorOf(doc);
    if (!anchor || !G || !G.ftToLatLng) return null;
    var box = feetBox(doc);
    var sw = G.ftToLatLng(box.minX, box.minY, anchor);
    var ne = G.ftToLatLng(box.maxX, box.maxY, anchor);
    return {
      west: Math.min(sw.lng, ne.lng),
      south: Math.min(sw.lat, ne.lat),
      east: Math.max(sw.lng, ne.lng),
      north: Math.max(sw.lat, ne.lat)
    };
  }

  /* The enlarged plans of a 10% design are drawn at a few feet to the inch,
     past what the national photo resolves. They ask this service first, as
     the proposal's site plan does, and fall back to the national photo. */
  var DETAIL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export';
  var DETAIL_ATTRIBUTION = 'Esri World Imagery';
  var CREDIT = ATTRIBUTION + '. Public domain.';
  var DETAIL_CREDIT = 'Esri World Imagery. (c) Esri and its data providers.';

  /* The box is asked for in Web Mercator metres, and the picture is asked for
     in the box's own proportions. Asked for in degrees, a box that is true in
     feet is not the picture's shape, and the service answers with MORE ground
     than was asked for: the photo is then squeezed onto the sheet, up to a
     third out north to south, under linework that is right. */
  var R = 6378137;
  function mx(lng) { return R * lng * Math.PI / 180; }
  function my(lat) { return R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function metres(box) { return { minX: mx(box.west), minY: my(box.south), maxX: mx(box.east), maxY: my(box.north) }; }
  function heightFor(box, width) {
    var m = metres(box), w = m.maxX - m.minX, h = m.maxY - m.minY;
    return w > 0 && h > 0 ? Math.max(1, Math.round(width * h / w)) : 0;
  }
  function urlFor(m, w, h, base) {
    return (base || SERVICE) + '?bbox=' + [m.minX, m.minY, m.maxX, m.maxY].map(function (v) { return v.toFixed(3); }).join(',') +
      '&bboxSR=3857&imageSR=3857&size=' + w + ',' + h + '&format=jpg&f=image';
  }
  function exportUrl(box, width, height, base) {
    var w = width || 800;
    return urlFor(metres(box), w, height || heightFor(box, w) || 600, base);
  }

  function bytesToB64(bytes) {
    var i, s = '';
    for (i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    if (typeof btoa === 'function') return btoa(s);
    return Buffer.from(s, 'latin1').toString('base64');
  }

  function jpegOf(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error('imagery ' + res.status);
      return res.arrayBuffer();
    }).then(function (buf) {
      var bytes = new Uint8Array(buf);
      if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('imagery was not a JPEG');
      return bytes;
    });
  }

  /* The sharper service answers no picture past 1,024 pixels a side, and none
     finer than its own imagery. So a wide photo is read in pieces of at most
     PIECE pixels, never finer than FINEST feet a pixel, and laid edge to edge
     on one canvas; an enlarged plan is smoothed up to MIN_W so it does not
     print as blocks. Without a canvas it is one picture of one piece. */
  var PIECE = 1000, FINEST_FT = 0.42, MIN_W = 1600;
  function canPaint() {
    return typeof document !== 'undefined' && document.createElement && typeof createImageBitmap === 'function' && typeof Blob === 'function';
  }
  function fitted(box, feet, width, finest) {
    var w = Math.max(16, Math.min(width, Math.floor((feet.maxX - feet.minX) / (finest || FINEST_FT))));
    if (!canPaint()) w = Math.min(w, PIECE);
    var h = heightFor(box, w) || w;
    if (!canPaint() && h > PIECE) { w = Math.max(16, Math.floor(w * PIECE / h)); h = Math.min(PIECE, heightFor(box, w) || PIECE); }
    return { w: w, h: h };
  }
  function pieces(box, w, h) {
    var m = metres(box), nx = Math.ceil(w / PIECE), ny = Math.ceil(h / PIECE), out = [], i, j, x0, x1, y0, y1;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      x0 = Math.round(w * i / nx); x1 = Math.round(w * (i + 1) / nx);
      y0 = Math.round(h * j / ny); y1 = Math.round(h * (j + 1) / ny);
      out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, m: {
        minX: m.minX + (m.maxX - m.minX) * x0 / w, maxX: m.minX + (m.maxX - m.minX) * x1 / w,
        maxY: m.maxY - (m.maxY - m.minY) * y0 / h, minY: m.maxY - (m.maxY - m.minY) * y1 / h } });
    }
    return out;
  }
  /* How fine the sharper imagery goes differs by place, and a request finer than
     it has there is refused outright (HTTP 500), not answered coarser. So a
     refusal is asked again at twice the feet a pixel, twice, before the
     national photo stands in. */
  function detailPhoto(box, feet, width) {
    var steps = [1, 2, 4].map(function (k) { return FINEST_FT * k; }).filter(function (ft, k, all) {
      return !k || fitted(box, feet, width, ft).w < fitted(box, feet, width, all[k - 1]).w;   // the same size again is the same refusal
    });
    return steps.slice(1).reduce(function (p, ft) { return p.catch(function () { return detailAt(box, feet, width, ft); }); }, detailAt(box, feet, width, steps[0]));
  }
  function detailAt(box, feet, width, finest) {
    var size = fitted(box, feet, width, finest);
    if (!canPaint()) {
      return jpegOf(exportUrl(box, size.w, size.h, DETAIL)).then(function (bytes) { return { jpeg: bytesToB64(bytes), width: size.w, height: size.h }; });
    }
    var up = Math.max(1, MIN_W / size.w), c = document.createElement('canvas'), ctx, raw = document.createElement('canvas'), rtx;
    raw.width = size.w; raw.height = size.h; rtx = raw.getContext('2d');
    c.width = Math.round(size.w * up); c.height = Math.round(size.h * up); ctx = c.getContext('2d');
    return Promise.all(pieces(box, size.w, size.h).map(function (p) {
      return jpegOf(urlFor(p.m, p.w, p.h, DETAIL)).then(function (bytes) {
        return createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      }).then(function (bm) { rtx.drawImage(bm, p.x, p.y, p.w, p.h); });
    })).then(function () {
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(raw, 0, 0, c.width, c.height);
      return { jpeg: c.toDataURL('image/jpeg', 0.88).split(',')[1], width: c.width, height: c.height };
    });
  }

  /* One photo for a box given in drawing feet. The caller draws it on
     exactly that box, so the photo and the linework share one registration. */
  function fetchBox(doc, feet, cb, width, height, detail) {
    var anchor = anchorOf(doc);
    if (!anchor || !G || !G.ftToLatLng || !feet) { cb(new Error('no site point')); return; }
    if (typeof fetch !== 'function') { cb(new Error('no fetch')); return; }
    var sw = G.ftToLatLng(feet.minX, feet.minY, anchor), ne = G.ftToLatLng(feet.maxX, feet.maxY, anchor);
    var box = { west: Math.min(sw.lng, ne.lng), south: Math.min(sw.lat, ne.lat), east: Math.max(sw.lng, ne.lng), north: Math.max(sw.lat, ne.lat) };
    var w = width || 800;
    function done(img, attribution, credit) {
      cb(null, { jpeg: img.jpeg, width: img.width, height: img.height, attribution: attribution, credit: credit, bbox: box, feet: feet });
    }
    function national() {
      var h = heightFor(box, w) || height || 600;
      return jpegOf(exportUrl(box, w, h, SERVICE)).then(function (bytes) { return { jpeg: bytesToB64(bytes), width: w, height: h }; });
    }
    if (!detail) { national().then(function (img) { done(img, ATTRIBUTION, CREDIT); }, function (err) { cb(err); }); return; }
    detailPhoto(box, feet, w).then(function (img) { done(img, DETAIL_ATTRIBUTION, DETAIL_CREDIT); }, function () {
      national().then(function (img) { done(img, ATTRIBUTION, CREDIT); }, function (err) { cb(err); });
    });
  }

  function fetchImage(doc, cb) {
    var box = bbox(doc);
    if (!box) { cb(new Error('no site point')); return; }
    if (typeof fetch !== 'function') { cb(new Error('no fetch')); return; }
    var w = 1200, h = heightFor(box, w) || 900;
    if (h > 2000) { w = Math.max(16, Math.round(w * 2000 / h)); h = heightFor(box, w) || 2000; }
    var url = exportUrl(box, w, h);
    fetch(url).then(function (res) {
      if (!res.ok) throw new Error('imagery ' + res.status);
      return res.arrayBuffer();
    }).then(function (buf) {
      var bytes = new Uint8Array(buf);
      if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('imagery was not a JPEG');
      cb(null, {
        jpeg: bytesToB64(bytes),
        width: w,
        height: h,
        attribution: ATTRIBUTION,
        bbox: box
      });
    }).catch(function (err) { cb(err); });
  }

  var api = {
    ATTRIBUTION: ATTRIBUTION,
    wanted: wanted,
    bbox: bbox,
    exportUrl: exportUrl,
    pieces: pieces,
    fetchImage: fetchImage,
    fetchBox: fetchBox,
    VERSION: 'editor-v2-aerial/2'
  };
  root.OmegaEditorV2Aerial = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : global);
