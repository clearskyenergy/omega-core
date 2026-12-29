/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * omega-editor-v2-proposal.js — the client proposal, from Omega Maximus.
 *
 * Outputs › Client proposal opens this: on the left, who the proposal is for,
 * how it is priced (a markup on the cost, or a total typed by hand) and its
 * terms; on the right, the proposal exactly as the customer will get it, in
 * its three parts (Proposal · Quote · Site map), with the seller's own
 * figures beside it. Then: Preview, Save, Send (an emailed link, or a link to
 * share), Print and Download for each part, and where the proposal stands.
 *
 * This file prices nothing and draws nothing of its own. The price is the
 * SERVER's: POST /api/customer-quote restores the drawing as it was SAVED to
 * the workspace, takes off its quantities and costs them
 * (api/_lib/design-quote.js); the body carries the customer, the markup or
 * the total, and the terms, never a drawing, a quantity or a price. So the
 * drawing is saved first (ctx.save()). omega-quote-deck.js draws the answer:
 * the one renderer the Quote Desk and the customer's page use.
 *
 * The cost and the margin are shown to the seller only; the customer's
 * document never carries them. No browser popup is ever used to confirm.
 *
 *   OmegaEditorV2Proposal.open(ctx)
 *   ctx = { doc, save() -> Promise<boolean>, saved() -> boolean,
 *           token() -> Promise<string>, setStatus(text, isError),
 *           download(name, mime, data), fileBase() }
 */
(function (root) {
  'use strict';
  var DOOR = '/api/customer-quote', ACCESS = '/api/maximus-access', DLG = 'mxp', STYLE = 'mxp-style', FRAME = 'mxp-frame', VERSION = 'editor-v2-proposal/1';
  var STATUS_WORD = { draft: 'Draft · not sent', sent: 'Sent · not opened yet', viewed: 'Viewed by the customer', approved: 'Approved', declined: 'Declined', expired: 'Expired', withdrawn: 'Withdrawn' };
  var PARTS = [{ key: 'proposal', label: 'Proposal' }, { key: 'quote', label: 'Quote' }, { key: 'sitemap', label: 'Site map' }];
  var st = null;

  function doc() { return root.document; }
  function deck() { return root.OmegaQuoteDeck || null; }
  function el(tag, attrs, kids) {
    var n = doc().createElement(tag), k, i;
    attrs = attrs || {};
    for (k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'on') { for (i in attrs.on) if (Object.prototype.hasOwnProperty.call(attrs.on, i)) n.addEventListener(i, attrs.on[i]); }
      else if (attrs[k] === true) n.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    kids = kids || [];
    for (i = 0; i < kids.length; i++) if (kids[i]) n.appendChild(typeof kids[i] === 'string' ? doc().createTextNode(kids[i]) : kids[i]);
    return n;
  }
  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function q(sel) { var d = doc().getElementById(DLG); return d ? d.querySelector(sel) : null; }
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function numOf(s) { var t = trim(s).replace(/[$,\s]/g, ''); if (!t) return null; var n = Number(t); return isFinite(n) ? n : null; }
  function day(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return '';
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  }

  function css() {
    return [
      '#' + DLG + '{width:min(1240px,calc(100vw - 16px));max-width:none;height:min(900px,calc(100vh - 16px));max-height:none;padding:0;border:1px solid #D5DDE6;border-radius:12px;color:#16202B;background:#fff;overflow:hidden;font:14px/1.45 "Segoe UI","Helvetica Neue",Arial,sans-serif}',
      '#' + DLG + '[open]{display:flex;flex-direction:column}',
      /* a notice in place of the form is a small card, not an empty sheet */
      '#' + DLG + '[data-gate]{width:min(560px,calc(100vw - 16px));height:-webkit-fit-content;height:fit-content;max-height:calc(100vh - 16px)}',
      '#' + DLG + ' *{box-sizing:border-box}',
      '#' + DLG + ' [hidden]{display:none !important}',
      '#' + DLG + ' .mxp-head,#' + DLG + ' .mxp-state,#' + DLG + ' .mxp-tabs,#' + DLG + ' .mxp-foot{flex:0 0 auto}',
      '#' + DLG + ' .mxp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 16px 10px;border-bottom:1px solid #E6ECF2}',
      '#' + DLG + ' .mxp-head h2{margin:0;font-size:18px;line-height:1.2}',
      '#' + DLG + ' .mxp-head p{margin:2px 0 0;color:#526273;font-size:12.5px}',
      '#' + DLG + ' .mxp-x{flex:0 0 auto;width:34px;height:34px;border:1px solid #D5DDE6;border-radius:8px;background:#fff;font-size:20px;line-height:1;cursor:pointer}',
      '#' + DLG + ' .mxp-state{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 16px;background:#F6F5F2;border-bottom:1px solid #E6ECF2;font-size:13px;min-height:38px}',
      '#' + DLG + ' .mxp-chip{display:inline-block;padding:2px 9px;border-radius:999px;background:#E6EEF7;color:#1F4E79;font-weight:600;font-size:12px;white-space:nowrap}',
      '#' + DLG + ' .mxp-chip.ok{background:#E8F6EE;color:#1F6B45}',
      '#' + DLG + ' .mxp-chip.bad{background:#FDECEC;color:#9F2D2D}',
      '#' + DLG + ' .mxp-warn{flex:1 1 100%;margin:0;padding:7px 10px;border-radius:7px;background:#FFF4E5;border:1px solid #F3D9B1;color:#8A5300;font-size:13px}',
      '#' + DLG + ' .mxp-state a{color:#1F4E79;font-weight:600}',
      '#' + DLG + ' .mxp-tabs{display:none;gap:6px;padding:8px 16px 0}',
      '#' + DLG + ' .mxp-tabs button{flex:1;padding:8px;border:1px solid #D5DDE6;border-radius:8px;background:#fff;font-weight:600}',
      '#' + DLG + ' .mxp-tabs button[aria-selected="true"]{background:#1F4E79;border-color:#1F4E79;color:#fff}',
      '#' + DLG + ' .mxp-main{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr)}',
      '#' + DLG + ' .mxp-form{overflow:auto;padding:12px 16px 16px;border-right:1px solid #E6ECF2;margin:0}',
      '#' + DLG + ' .mxp-view{overflow:auto;padding:12px 16px 16px;background:#EEF1F4;min-width:0}',
      '#' + DLG + ' fieldset{border:0;margin:0 0 14px;padding:0;min-width:0}',
      '#' + DLG + ' legend{padding:0;margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#1F4E79}',
      '#' + DLG + ' .mxp-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      '#' + DLG + ' .mxp-grid .wide{grid-column:1 / -1}',
      '#' + DLG + ' label.f{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:#526273;min-width:0}',
      '#' + DLG + ' label.f input,#' + DLG + ' label.f textarea,#' + DLG + ' label.f select{width:100%;min-width:0;padding:8px;border:1px solid #D5DDE6;border-radius:6px;font:inherit;font-size:14px;color:#16202B;background:#fff}',
      '#' + DLG + ' label.f textarea{resize:vertical;min-height:58px}',
      '#' + DLG + ' .mxp-radio{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:13.5px}',
      '#' + DLG + ' .mxp-radio input[type="text"]{width:110px;padding:7px 8px;border:1px solid #D5DDE6;border-radius:6px;font:inherit}',
      '#' + DLG + ' .mxp-check{display:flex;align-items:flex-start;gap:8px;font-size:13.5px}',
      '#' + DLG + ' .mxp-hint{margin:6px 0 0;color:#526273;font-size:12px}',
      '#' + DLG + ' .mxp-btn{padding:8px 14px;border:1px solid #D5DDE6;border-radius:8px;background:#fff;font:inherit;font-weight:600;color:#16202B;cursor:pointer;white-space:nowrap}',
      '#' + DLG + ' .mxp-btn.primary{background:#1F4E79;border-color:#1F4E79;color:#fff}',
      '#' + DLG + ' .mxp-btn:disabled{opacity:.45;cursor:not-allowed}',
      '#' + DLG + ' .mxp-btn.small{padding:5px 10px;font-size:12.5px}',
      '#' + DLG + ' .mxp-send{margin:0 0 14px;padding:12px;border:1px solid #D5DDE6;border-radius:10px;background:#F6F5F2}',
      '#' + DLG + ' .mxp-send h3{margin:0 0 8px;font-size:14px}',
      '#' + DLG + ' .mxp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '#' + DLG + ' .mxp-link{display:flex;gap:6px;margin-top:8px}',
      '#' + DLG + ' .mxp-link input{flex:1;min-width:0;padding:7px 8px;border:1px solid #D5DDE6;border-radius:6px;font:12px ui-monospace,Menlo,Consolas,monospace}',
      '#' + DLG + ' .mxp-rep{margin:0 0 12px;padding:12px 14px;border:1px solid #D5DDE6;border-radius:10px;background:#fff}',
      '#' + DLG + ' .mxp-rep h3{margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#8A5300}',
      '#' + DLG + ' .mxp-figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px 16px}',
      '#' + DLG + ' .mxp-fig span{display:block;color:#526273;font-size:12px}',
      '#' + DLG + ' .mxp-fig b{font-size:17px;font-variant-numeric:tabular-nums}',
      '#' + DLG + ' .mxp-cost{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}',
      '#' + DLG + ' .mxp-cost td{padding:3px 0;border-top:1px solid #E6ECF2}',
      '#' + DLG + ' .mxp-cost td:last-child{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;padding-left:12px}',
      '#' + DLG + ' .mxp-rep p{margin:8px 0 0;color:#526273;font-size:12.5px}',
      '#' + DLG + ' details.mxp-more summary{cursor:pointer;color:#1F4E79;font-weight:600;font-size:13px;margin-top:8px}',
      '#' + DLG + ' .mxp-parts{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:0 0 10px}',
      '#' + DLG + ' .mxp-parts .seg{display:inline-flex;border:1px solid #D5DDE6;border-radius:8px;overflow:hidden;background:#fff}',
      '#' + DLG + ' .mxp-parts .seg button{padding:7px 12px;border:0;border-right:1px solid #D5DDE6;background:#fff;font:inherit;font-weight:600;cursor:pointer}',
      '#' + DLG + ' .mxp-parts .seg button:last-child{border-right:0}',
      '#' + DLG + ' .mxp-parts .seg button[aria-pressed="true"]{background:#1F4E79;color:#fff}',
      '#' + DLG + ' .mxp-parts .sp{flex:1 1 auto}',
      '#' + DLG + ' .mxp-parts .acts{display:inline-flex;gap:8px}',
      '#' + DLG + ' .mxp-deck{max-width:8.6in;margin:0 auto}',
      '#' + DLG + ' .mxp-deck iframe{display:block;width:100%;height:640px;border:0;background:transparent}',
      '#' + DLG + ' .mxp-empty{padding:40px 20px;text-align:center;color:#526273;background:#fff;border:1px dashed #C5CED9;border-radius:10px}',
      '#' + DLG + ' .mxp-empty b{display:block;color:#16202B;font-size:15px;margin-bottom:4px}',
      '#' + DLG + ' .mxp-gate{flex:1 1 auto;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:28px 20px;overflow:auto}',
      '#' + DLG + ' .mxp-gate h3{margin:0;font-size:17px}',
      '#' + DLG + ' .mxp-gate p{margin:0;color:#526273;max-width:60ch}',
      '#' + DLG + ' .mxp-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 16px;border-top:1px solid #E6ECF2;background:#fff}',
      '#' + DLG + ' .mxp-msg{flex:1 1 220px;min-width:0;font-size:13px;color:#526273}',
      '#' + DLG + ' .mxp-msg.err{color:#9F2D2D;font-weight:600}',
      '#' + DLG + '::backdrop{background:rgba(22,32,43,.45)}',
      '@media (max-width:860px){',
      '#' + DLG + '{width:calc(100vw - 8px);height:calc(100vh - 8px);border-radius:10px}',
      '#' + DLG + ' .mxp-tabs{display:flex}',
      '#' + DLG + ' .mxp-main{grid-template-columns:minmax(0,1fr)}',
      '#' + DLG + ' .mxp-form{border-right:0}',
      '#' + DLG + '[data-tab="form"] .mxp-view{display:none}',
      '#' + DLG + '[data-tab="view"] .mxp-form{display:none}',
      '#' + DLG + ' .mxp-view{padding:10px 8px 14px}',
      '#' + DLG + ' .mxp-head{padding:10px 12px 8px}',
      '#' + DLG + ' .mxp-head p{display:none}',
      '#' + DLG + ' .mxp-state{padding:6px 12px;font-size:12.5px}',
      '#' + DLG + ' .mxp-tabs{padding:8px 12px 0}',
      '#' + DLG + ' .mxp-form{padding:10px 12px 14px}',
      '#' + DLG + ' .mxp-foot{padding:8px 12px}',
      '#' + DLG + ' .mxp-foot .mxp-btn{flex:1 1 auto}',
      '#' + DLG + ' .mxp-msg{flex-basis:100%}',
      '}'
    ].join('\n');
  }
  function ensureStyle() {
    var d = doc(), s;
    if (!d.getElementById(STYLE)) { s = d.createElement('style'); s.id = STYLE; s.textContent = css(); d.head.appendChild(s); }
  }

  /* ── the dialog, built once ─────────────────────────────────────────── */
  function field(id, labelText, attrs, wide) {
    var a = { id: 'mxp-' + id, type: 'text', autocomplete: 'off' }, k;
    for (k in (attrs || {})) if (Object.prototype.hasOwnProperty.call(attrs, k)) a[k] = attrs[k];
    var input = a.rows ? el('textarea', a) : el('input', a);
    input.addEventListener('input', changed);
    return el('label', { 'class': 'f' + (wide ? ' wide' : '') }, [labelText, input]);
  }
  function build() {
    var d = doc(), dlg = d.getElementById(DLG);
    if (dlg) return dlg;
    ensureStyle();
    var form = el('form', { 'class': 'mxp-form', id: 'mxp-form', novalidate: true, on: { submit: function (e) { e.preventDefault(); preview(); } } }, [
      el('fieldset', {}, [el('legend', { text: 'Prepared for' }),
        el('div', { 'class': 'mxp-grid' }, [
          field('name', 'Contact name', { maxlength: 120 }, true),
          field('company', 'Company', { maxlength: 160 }, true),
          field('email', 'Email', { type: 'email', maxlength: 254, inputmode: 'email' }),
          field('phone', 'Phone', { maxlength: 40, inputmode: 'tel' }),
          field('line1', 'Address', { maxlength: 200 }, true),
          field('city', 'City', { maxlength: 100 }),
          el('div', { 'class': 'mxp-grid' }, [field('state', 'State', { maxlength: 40 }), field('zip', 'ZIP', { maxlength: 20, inputmode: 'numeric' })])
        ])]),
      el('fieldset', {}, [el('legend', { text: 'Price' }),
        el('label', { 'class': 'mxp-radio' }, [el('input', { type: 'radio', name: 'mxp-mode', id: 'mxp-mode-markup', checked: true, on: { change: changed } }), 'Markup on cost',
          el('input', { type: 'text', id: 'mxp-markup', value: '20', inputmode: 'decimal', 'aria-label': 'Markup percent', on: { input: function () { q('#mxp-mode-markup').checked = true; changed(); } } }), '%']),
        el('label', { 'class': 'mxp-radio' }, [el('input', { type: 'radio', name: 'mxp-mode', id: 'mxp-mode-total', on: { change: changed } }), 'A total I type  $',
          el('input', { type: 'text', id: 'mxp-total', inputmode: 'decimal', 'aria-label': 'Total price in dollars', on: { input: function () { q('#mxp-mode-total').checked = true; changed(); } } })]),
        el('label', { 'class': 'mxp-check' }, [el('input', { type: 'checkbox', id: 'mxp-show', checked: true, on: { change: changed } }), 'Show a price on each line of the scope']),
        el('p', { 'class': 'mxp-hint', text: 'The cost is worked out on the server from the saved drawing. Your cost and margin are never on the proposal.' })]),
      el('fieldset', {}, [el('legend', { text: 'Terms' }),
        el('div', { 'class': 'mxp-grid' }, [
          field('days', 'Valid for (days)', { value: '30', inputmode: 'numeric', maxlength: 3 }),
          field('pay', 'Payment terms', { maxlength: 400, placeholder: '30% on order, balance on energisation' }),
          field('notes', 'Notes to the customer', { rows: 3, maxlength: 2000 }, true),
          field('ex', 'Not included (one a line, up to 10)', { rows: 3, maxlength: 2200, placeholder: 'Left blank, the standard exclusions are listed.' }, true)
        ])]),
      el('div', { id: 'mxp-sendbox' })
    ]);
    dlg = el('dialog', { id: DLG, 'aria-labelledby': 'mxp-title', 'data-tab': 'form', 'data-version': VERSION }, [
      el('div', { 'class': 'mxp-head' }, [
        el('div', {}, [el('h2', { id: 'mxp-title', text: 'Client proposal' }), el('p', { id: 'mxp-sub', text: 'A priced proposal, a quote and a site map from this drawing, sent as one link the customer can approve.' })]),
        el('button', { type: 'button', 'class': 'mxp-x', 'aria-label': 'Close', text: '×', on: { click: function () { dlg.close(); } } })
      ]),
      el('div', { 'class': 'mxp-state', id: 'mxp-bar', role: 'status' }),
      el('div', { 'class': 'mxp-tabs', role: 'tablist', id: 'mxp-tabs' }, [
        el('button', { type: 'button', role: 'tab', id: 'mxp-tab-form', 'aria-selected': 'true', text: 'Details', on: { click: function () { tab('form'); } } }),
        el('button', { type: 'button', role: 'tab', id: 'mxp-tab-view', 'aria-selected': 'false', text: 'Proposal', on: { click: function () { tab('view'); } } })
      ]),
      el('div', { 'class': 'mxp-main', id: 'mxp-main' }, [form, el('div', { 'class': 'mxp-view', id: 'mxp-view', role: 'region', 'aria-label': 'The proposal' })]),
      el('div', { 'class': 'mxp-gate', id: 'mxp-gate', hidden: true }),
      el('div', { 'class': 'mxp-foot', id: 'mxp-foot' }, [
        el('span', { 'class': 'mxp-msg', id: 'mxp-msg', role: 'alert' }),
        el('button', { type: 'button', 'class': 'mxp-btn', id: 'mxp-preview', text: 'Preview', on: { click: function () { preview(); } } }),
        el('button', { type: 'button', 'class': 'mxp-btn', id: 'mxp-save', text: 'Save', on: { click: function () { save(); } } }),
        el('button', { type: 'button', 'class': 'mxp-btn primary', id: 'mxp-send', text: 'Send…', on: { click: function () { sendOpen(); } } })
      ])
    ]);
    d.body.appendChild(dlg);
    root.addEventListener('resize', function () { if (st && st.fit) st.fit(); });
    return dlg;
  }
  function tab(which) {
    var dlg = doc().getElementById(DLG);
    if (!dlg) return;
    dlg.setAttribute('data-tab', which);
    q('#mxp-tab-form').setAttribute('aria-selected', which === 'form' ? 'true' : 'false');
    q('#mxp-tab-view').setAttribute('aria-selected', which === 'view' ? 'true' : 'false');
    if (st && st.fit) { st.fit(); root.setTimeout(st.fit, 60); }
  }

  /* ── what is said ───────────────────────────────────────────────────── */
  function msg(text, isError) {
    var m = q('#mxp-msg');
    if (m) { m.textContent = text || ''; m.className = 'mxp-msg' + (isError ? ' err' : ''); }
    if (text && st && st.ctx && st.ctx.setStatus) st.ctx.setStatus(text, !!isError);
  }
  function busy(on) {
    if (!st) return;
    st.busy = !!on;
    ['#mxp-preview', '#mxp-save', '#mxp-send'].forEach(function (s) { var b = q(s); if (b) b.disabled = !!on; });
  }
  /* a screen in place of the form: signed out, no module, nothing to price */
  function gate(title, words, actions) {
    var g = q('#mxp-gate');
    doc().getElementById(DLG).setAttribute('data-gate', '1');
    q('#mxp-main').hidden = true; q('#mxp-foot').hidden = true; q('#mxp-tabs').hidden = true; q('#mxp-bar').hidden = true;
    clear(g); g.hidden = false;
    g.appendChild(el('h3', { text: title }));
    (words || []).forEach(function (w) { g.appendChild(el('p', { text: w })); });
    g.appendChild(el('div', { 'class': 'mxp-row' }, (actions || []).concat([el('button', { type: 'button', 'class': 'mxp-btn', text: 'Close', on: { click: function () { doc().getElementById(DLG).close(); } } })])));
  }
  function ungate() {
    doc().getElementById(DLG).removeAttribute('data-gate');
    q('#mxp-gate').hidden = true; q('#mxp-main').hidden = false; q('#mxp-foot').hidden = false; q('#mxp-tabs').hidden = false; q('#mxp-bar').hidden = false;
  }

  /* ── the door ───────────────────────────────────────────────────────── */
  function call(method, url, body) {
    return Promise.resolve(st.ctx.token()).then(function (t) {
      if (!t) { var e0 = new Error('Sign in to write a proposal.'); e0.status = 401; throw e0; }
      var o = { method: method, headers: { Authorization: 'Bearer ' + t } };
      if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
      return root.fetch(url, o);
    }).then(function (r) {
      return r.json()['catch'](function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error((j && j.error) || ('The proposal service answered ' + r.status + '.')); e.status = r.status; throw e; }
        return j || {};
      });
    });
  }
  function door(method, body, query) { return call(method, DOOR + (query ? '?' + query : ''), body); }
  /* the server prices the SAVED drawing: save it when it is not the copy in the workspace */
  function ensureSaved() {
    var ctx = st.ctx;
    if (ctx.saved() && ctx.doc && ctx.doc.remoteProjectId) return Promise.resolve(ctx.doc.remoteProjectId);
    msg('Saving the drawing to your workspace…');
    return Promise.resolve(ctx.save()).then(function (ok) {
      if (!ok || !ctx.doc || !ctx.doc.remoteProjectId) {
        var e = new Error('The drawing could not be saved to your workspace, so there is nothing for the server to price. Check the message in the editor’s status bar, then try again.');
        e.unsaved = true; throw e;
      }
      return ctx.doc.remoteProjectId;
    });
  }

  /* ── the form ───────────────────────────────────────────────────────── */
  function val(id) { var n = q('#mxp-' + id); return n ? trim(n.value) : ''; }
  function setVal(id, v) { var n = q('#mxp-' + id); if (n) n.value = v == null ? '' : String(v); }
  function exclusions() { return val('ex').split(/\r?\n/).map(trim).filter(Boolean); }
  function formBody(action, projectId) {
    var total = q('#mxp-mode-total').checked, show = q('#mxp-show').checked, days = numOf(val('days'));
    var b = { action: action, projectId: projectId, source: 'design',
      customer: { name: val('name'), company: val('company'), email: val('email'), phone: val('phone'), address: { line1: val('line1'), city: val('city'), state: val('state'), zip: val('zip') } },
      pricing: total ? { mode: 'total', totalUsd: numOf(val('total')), showGroupPrices: show } : { mode: 'markup', markupPct: numOf(val('markup')) == null ? 0 : numOf(val('markup')), showGroupPrices: show },
      terms: { validDays: days == null ? 30 : days, paymentTerms: val('pay'), notes: q('#mxp-notes').value } };
    /* the exclusions are the server's standard list until this form has shown or changed them */
    if (st.exShown) b.terms.exclusions = exclusions();
    if (st.quote && st.quote.id && st.quote.status !== 'approved') b.id = st.quote.id;
    return b;
  }
  function formKey() { var b = formBody('x', ''); delete b.id; return JSON.stringify(b); }
  function fillForm(v) {
    var c = v.customer || {}, a = c.address || {}, i = v.internal || {}, t = v.terms || {};
    setVal('name', c.name); setVal('company', c.company); setVal('email', c.email); setVal('phone', c.phone);
    setVal('line1', a.line1); setVal('city', a.city); setVal('state', a.state); setVal('zip', a.zip);
    var total = i.mode === 'total';
    q('#mxp-mode-total').checked = total; q('#mxp-mode-markup').checked = !total;
    if (total) setVal('total', i.totalUsd != null ? String(i.totalUsd) : ''); else setVal('markup', i.markupPct != null ? String(i.markupPct) : '20');
    q('#mxp-show').checked = !!i.showGroupPrices;
    setVal('days', t.validDays || 30); setVal('pay', t.paymentTerms); setVal('notes', t.notes);
    showExclusions(t);
  }
  function showExclusions(t) {
    if (!t || !Array.isArray(t.exclusions)) return;
    setVal('ex', t.exclusions.join('\n')); st.exShown = true;
  }
  /* who the drawing was made for, and where it is: a start, the rep's to change */
  function prefill() {
    var d = st.ctx.doc || {}, as = d.assignment || {}, people = Array.isArray(as.stakeholders) ? as.stakeholders : [], contact = null, i;
    for (i = 0; i < people.length && !contact; i++) if (people[i] && people[i].role === 'contact') contact = people[i];
    if (contact) { if (!val('name')) setVal('name', contact.name || ''); if (!val('email')) setVal('email', contact.email || ''); }
    if (!val('company')) setVal('company', as.customerName || (contact && contact.company) || '');
    var m = /^\s*(.+?),\s*([^,]+?),\s*([A-Za-z]{2})\s*,?\s*(\d{5})/.exec(String(d.address || ''));
    if (m && !val('line1')) { setVal('line1', m[1]); setVal('city', m[2]); setVal('state', m[3].toUpperCase()); setVal('zip', m[4]); }
  }
  function changed() {
    if (!st) return;
    if (q('#mxp-ex') && doc().activeElement === q('#mxp-ex')) st.exShown = true;
    draw();
  }
  function formChanged() { return !!st.savedKey && st.savedKey !== formKey(); }

  /* ── drawing the dialog ─────────────────────────────────────────────── */
  function drawState() {
    var box = q('#mxp-bar'), v = st.quote, ctx = st.ctx;
    clear(box);
    if (!v || !v.id) {
      box.appendChild(el('span', { 'class': 'mxp-chip', text: st.view ? 'Preview · not saved' : 'Not started' }));
      box.appendChild(el('span', { text: st.view ? 'Save it to send it, and to find it again in the Quote Desk.' : 'Name the customer, set the price, then press Preview.' }));
    } else {
      var acc = v.acceptance || {}, cls = v.status === 'approved' ? ' ok' : (v.status === 'declined' || v.status === 'expired' || v.status === 'withdrawn') ? ' bad' : '';
      box.appendChild(el('span', { 'class': 'mxp-chip' + cls, id: 'mxp-status', text: STATUS_WORD[v.status] || v.status }));
      box.appendChild(el('span', {}, [el('b', { text: v.quoteNo || '' }), ' · revision ' + (v.rev == null ? '' : v.rev)]));
      if (acc.sentAt) box.appendChild(el('span', { text: 'Sent ' + day(acc.sentAt) + (acc.sentTo ? ' to ' + acc.sentTo : ' as a link') + (acc.viewCount ? ' · opened ' + acc.viewCount + (acc.viewCount === 1 ? ' time' : ' times') : '') }));
      box.appendChild(el('a', { href: '/rfq.html#customer-' + encodeURIComponent(v.id), target: '_blank', rel: 'noopener', id: 'mxp-desk', text: 'Open in the Quote Desk' }));
      if (v.status === 'approved') {
        var by = (v.decision && v.decision.approvedBy) || {};
        box.appendChild(el('p', { 'class': 'mxp-warn', id: 'mxp-approved', text: 'Approved' + (by.name ? ' by ' + by.name : '') + (v.decision && v.decision.approvedAt ? ' on ' + day(v.decision.approvedAt) : '') + '. '
          + 'No Omega Logic order is made automatically; your office places it. An approved proposal is final: Save starts a new one.' }));
      } else if (v.stale) {
        box.appendChild(el('p', { 'class': 'mxp-warn', id: 'mxp-stale', text: 'The drawing changed since this was priced; save it again to re-price it before it is sent.' }));
      }
    }
    if (ctx && !ctx.saved() && (!v || v.status !== 'approved')) box.appendChild(el('p', { 'class': 'mxp-warn', id: 'mxp-unsaved', text: 'The drawing has changes that are not saved to your workspace yet. Preview and Save save the drawing first, so the price is for the drawing as it is now.' }));
  }
  function fig(label, value, id) { return el('div', { 'class': 'mxp-fig' }, [el('span', { text: label }), el('b', { id: id || null, text: value == null || value === '' ? '—' : String(value) })]); }
  function drawRep(box) {
    var v = st.view;
    if (!v || !v.internal) return;
    var i = v.internal, c = i.cost || {}, rows = (c.divisions || []).map(function (d) { return el('tr', {}, [el('td', { text: d.name }), el('td', { text: d.amount })]); });
    var rep = el('div', { 'class': 'mxp-rep', id: 'mxp-rep', role: 'region', 'aria-label': 'Your figures' }, [
      el('h3', { text: 'For you only · never on the proposal' }),
      el('div', { 'class': 'mxp-figs' }, [
        fig('Price to the customer', i.sell || (v.price && v.price.total), 'mxp-sell'),
        fig('Cost', c.total, 'mxp-cost'),
        fig('Margin', (i.margin || '—') + (i.marginPct != null ? ' · ' + i.marginPct + '%' : ''), 'mxp-margin'),
        fig('Markup on cost', i.markupPct != null ? i.markupPct + '%' : '—', 'mxp-markup-shown')
      ]),
      el('details', { 'class': 'mxp-more' }, [el('summary', { text: 'What the cost is made of' }),
        el('table', { 'class': 'mxp-cost' }, [el('tbody', {}, rows.concat(c.lo && c.hi && c.lo !== c.hi ? [el('tr', {}, [el('td', { text: 'Range' }), el('td', { text: c.lo + ' – ' + c.hi })])] : []))]),
        c.estimateClassPlain ? el('p', { text: c.estimateClassPlain }) : null,
        c.supplierNote ? el('p', { text: c.supplierNote }) : null]),
      v.fulfilment && v.fulfilment.note ? el('p', { id: 'mxp-fulfil', text: v.fulfilment.note }) : null
    ]);
    box.appendChild(rep);
  }
  function drawView() {
    var box = q('#mxp-view'), D = deck(), v = st.view;
    clear(box);
    if (!D) { box.appendChild(el('div', { 'class': 'mxp-empty' }, [el('b', { text: 'The proposal cannot be drawn here.' }), 'Reload the page and open the proposal again.'])); return; }
    if (!v) {
      box.appendChild(el('div', { 'class': 'mxp-empty', id: 'mxp-empty' }, [el('b', { text: st.loading ? 'Looking for this drawing’s proposal…' : 'No proposal yet' }),
        st.loading ? '' : 'Name the customer and press Preview. The drawing is saved to your workspace and priced there; nothing is sent until you send it.']));
      return;
    }
    drawRep(box);
    var seg = el('div', { 'class': 'seg', role: 'group', 'aria-label': 'Part' }, PARTS.map(function (p) {
      return el('button', { type: 'button', 'data-part': p.key, 'aria-pressed': st.part === p.key ? 'true' : 'false', text: p.label, on: { click: function () { st.part = p.key; drawView(); } } });
    }));
    box.appendChild(el('div', { 'class': 'mxp-parts' }, [seg, el('span', { 'class': 'sp' }), el('span', { 'class': 'acts' }, [
      el('button', { type: 'button', 'class': 'mxp-btn small', id: 'mxp-print', text: 'Print', on: { click: function () { printPart(); } } }),
      el('button', { type: 'button', 'class': 'mxp-btn small', id: 'mxp-download', text: 'Download', on: { click: function () { downloadPart(); } } })])]));
    var holder = el('div', { 'class': 'mxp-deck', id: 'mxp-deck' });
    box.appendChild(holder);
    frameDeck(holder, D.documentHtml(v, { part: st.part }));
  }
  /* The proposal is drawn in a frame of its own, from the same document the
     deck prints: this page styles its own headers, footers and paragraphs,
     and none of that may reach the customer's document. The frame runs no
     script (sandbox), and is as tall as what it holds, so the pane scrolls,
     not the frame. A narrow pane gets the deck's own narrow layout. */
  function frameDeck(holder, html) {
    var f = el('iframe', { id: FRAME, title: 'The proposal as the customer will see it', sandbox: 'allow-same-origin', scrolling: 'no' });
    var extra = '<style>html,body{background:transparent !important}body{padding:0 0 4px !important}.oqd-doc{border-radius:4px}</style>';
    holder.appendChild(f);
    try {
      var d = f.contentWindow.document;
      d.open(); d.write(html.replace('</head>', extra + '</head>')); d.close();
    } catch (e) { holder.removeChild(f); holder.appendChild(el('div', { 'class': 'mxp-empty' }, [el('b', { text: 'The proposal could not be drawn here.' }), 'Use Print or Download to see it.'])); return; }
    function fit() {
      try {
        var b = f.contentWindow && f.contentWindow.document && f.contentWindow.document.body;
        if (!b || !f.parentNode) return;
        var h = Math.ceil(b.getBoundingClientRect().height);
        if (h > 0) f.style.height = h + 'px';
      } catch (e2) { /* the frame went away under a redraw */ }
    }
    st.fit = fit;
    fit(); f.addEventListener('load', fit);
    root.setTimeout(fit, 60); root.setTimeout(fit, 400); root.setTimeout(fit, 1500);
  }
  function draw() {
    if (!st) return;
    drawState();
    var v = st.quote, save = q('#mxp-save'), send = q('#mxp-send');
    if (save) save.textContent = v && v.id && v.status !== 'approved' ? 'Save changes' : 'Save';
    if (send) send.textContent = v && v.id && (v.status === 'sent' || v.status === 'viewed') ? 'Send again…' : 'Send…';
  }

  /* ── preview, save ──────────────────────────────────────────────────── */
  function fail(e) {
    busy(false);
    if (e && e.status === 401) { gate('Sign in to send a proposal', ['A proposal is saved to your workspace and sent in its name, so it needs you signed in. Sign in from the editor, then open the proposal again.']); return; }
    msg((e && e.message) || 'That did not work. Try again.', true);
    draw();
  }
  function preview() {
    if (!st || st.busy) return Promise.resolve(false);
    busy(true);
    return ensureSaved().then(function (pid) {
      msg('Pricing the drawing…');
      return door('POST', formBody('preview', pid));
    }).then(function (j) {
      busy(false);
      st.view = j.quote; st.viewKind = 'preview';
      showExclusions(j.quote && j.quote.terms);
      msg('Preview: ' + ((j.quote.price && j.quote.price.total) || '') + '. Not saved yet.');
      draw(); drawView(); tab('view');
      return true;
    }, function (e) { fail(e); return false; });
  }
  function save() {
    if (!st || st.busy) return Promise.resolve(false);
    busy(true);
    return ensureSaved().then(function (pid) {
      msg('Saving the proposal…');
      return door('POST', formBody('save', pid));
    }).then(function (j) {
      busy(false);
      st.quote = j.quote; st.view = j.quote; st.viewKind = 'saved'; st.link = ''; st.sendId = null;
      showExclusions(j.quote && j.quote.terms);
      st.savedKey = formKey();
      msg('Saved as ' + j.quote.quoteNo + ' (revision ' + j.quote.rev + ').');
      draw(); drawView(); drawSend();
      return true;
    }, function (e) { fail(e); return false; });
  }

  /* ── send ───────────────────────────────────────────────────────────── */
  function needsSave() { var v = st.quote; return !v || !v.id || v.status === 'approved' || v.stale === true || formChanged() || !st.ctx.saved(); }
  function sendOpen() {
    if (!st || st.busy) return;
    var go = function () { st.sending = true; st.link = ''; drawSend(); tab('form'); var b = q('#mxp-sendbox'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); };
    if (needsSave()) save().then(function (ok) { if (ok) go(); });
    else go();
  }
  function drawSend() {
    var box = q('#mxp-sendbox');
    if (!box) return;
    clear(box);
    if (!st.sending && !st.link) return;
    var v = st.quote || {}, to = (v.customer && v.customer.email) || '';
    var kids = [el('h3', { text: 'Send ' + (v.quoteNo || 'the proposal') })];
    if (st.sending) {
      kids.push(el('label', { 'class': 'mxp-radio' }, [el('input', { type: 'radio', name: 'mxp-deliver', id: 'mxp-deliver-email', checked: !!to, disabled: !to }), to ? 'Email the link to ' + to : 'Email the link (add the customer’s email above first)']));
      kids.push(el('label', { 'class': 'mxp-radio' }, [el('input', { type: 'radio', name: 'mxp-deliver', id: 'mxp-deliver-link', checked: !to }), 'Make a link I will share myself']));
      kids.push(el('label', { 'class': 'f' }, ['A line to the customer (optional)', el('textarea', { id: 'mxp-message', rows: 2, maxlength: 1000 })]));
      kids.push(el('p', { 'class': 'mxp-hint', text: 'The customer opens one link: the proposal, the quote and the site map, with Approve, Decline and a question box. Each send makes a new link; the one before stops working.' }));
      kids.push(el('div', { 'class': 'mxp-row' }, [
        el('button', { type: 'button', 'class': 'mxp-btn primary', id: 'mxp-send-now', text: 'Send now', on: { click: function () { sendNow(); } } }),
        el('button', { type: 'button', 'class': 'mxp-btn', id: 'mxp-send-cancel', text: 'Not now', on: { click: function () { st.sending = false; drawSend(); } } })]));
    }
    if (st.link) {
      var input = el('input', { type: 'text', readonly: true, id: 'mxp-link', value: st.link, 'aria-label': 'The customer’s link', on: { focus: function () { this.select(); } } });
      kids.push(el('p', { 'class': 'mxp-hint', text: 'The customer’s link. It is shown once: copy it now if you will share it yourself.' }));
      kids.push(el('div', { 'class': 'mxp-link' }, [input, el('button', { type: 'button', 'class': 'mxp-btn small', id: 'mxp-copy', text: 'Copy', on: { click: function () { copy(input); } } })]));
    }
    box.appendChild(el('div', { 'class': 'mxp-send', id: 'mxp-sendpanel', role: 'region', 'aria-label': 'Send' }, kids));
  }
  function copy(input) {
    var done = function () { msg('Link copied.'); };
    try {
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) { root.navigator.clipboard.writeText(input.value).then(done, function () { input.focus(); input.select(); msg('Select the link and copy it.'); }); return; }
      input.focus(); input.select();
      if (doc().execCommand && doc().execCommand('copy')) done(); else msg('Select the link and copy it.');
    } catch (e) { msg('Select the link and copy it.'); }
  }
  function newSendId() { return 'snd_' + new Date().getTime().toString(36) + Math.random().toString(36).slice(2, 10); }
  function sendNow() {
    var v = st.quote;
    if (!v || !v.id || st.busy) return;
    var deliver = q('#mxp-deliver-email') && q('#mxp-deliver-email').checked ? 'email' : 'link', message = q('#mxp-message') ? trim(q('#mxp-message').value) : '';
    /* one send id a press, kept only while that press has no answer and
       only for this revision: a retry after a dropped connection is the
       same send (the server answers it once) */
    var key = v.id + ':' + v.rev;
    if (st.sendKey !== key) { st.sendKey = key; st.sendId = null; }
    st.sendId = st.sendId || newSendId();
    var body = { action: 'send', id: v.id, sendId: st.sendId, deliver: deliver };
    if (message) body.message = message;
    busy(true); msg(deliver === 'email' ? 'Emailing it…' : 'Making the link…');
    door('POST', body).then(function (j) {
      busy(false); st.sendId = null; st.sending = false;
      if (j.quote) { st.quote = j.quote; st.view = j.quote; st.viewKind = 'saved'; }
      st.link = j.url || '';
      var words = j.repeat || (!j.url && j.mailState !== 'sent') ? (j.note || 'That send already went, and its link is shown only once. Send again for a new link.')
        : j.mailState === 'sent' ? 'Emailed to ' + ((j.quote && j.quote.acceptance && j.quote.acceptance.sentTo) || 'the customer') + '.'
        : 'Link made: copy it and share it with the customer.';
      msg(words + (j.warning ? ' ' + j.warning : ''));
      draw(); drawView(); drawSend();
    }, function (e) {
      if (e && e.status && e.status !== 409) st.sendId = null;
      fail(e);
      /* the drawing or the form moved on under it: the record says so */
      if (e && e.status === 409) reload();
    });
  }

  /* ── print, download ────────────────────────────────────────────────── */
  function printPart() {
    var D = deck();
    if (!D || !st.view) return;
    if (!D.print(st.view, { part: st.part })) msg('The print window could not be opened. Allow pop-ups for this page, or use Download.', true);
  }
  function downloadPart() {
    var D = deck(), ctx = st.ctx;
    if (!D || !st.view || !ctx.download) return;
    var base = (ctx.fileBase ? ctx.fileBase() : 'proposal') || 'proposal';
    ctx.download(base + '-' + st.part + '.html', 'text/html', D.documentHtml(st.view, { part: st.part }));
    msg('Downloaded the ' + st.part + ' as a page you can open, print or attach.');
  }

  /* ── opening ────────────────────────────────────────────────────────── */
  function newest(rows) {
    var list = (rows || []).filter(function (r) { return r && r.id && r.source === 'design'; });
    return list.length ? list[0] : null;
  }
  /* the proposal already saved for this drawing, if there is one */
  function reload() {
    var pid = st.ctx.doc && st.ctx.doc.remoteProjectId, mine = st;
    if (!pid) { prefill(); st.loading = false; draw(); drawView(); return Promise.resolve(null); }
    st.loading = true; drawView();
    return door('GET', null, 'projectId=' + encodeURIComponent(pid)).then(function (j) {
      var row = newest(j.quotes);
      if (!row) return null;
      return door('GET', null, 'id=' + encodeURIComponent(row.id));
    }).then(function (k) {
      if (st !== mine) return null;
      st.loading = false;
      if (k && k.quote) {
        st.quote = k.quote; st.view = k.quote; st.viewKind = 'saved'; st.ladder = k.ladder || null;
        fillForm(k.quote); st.savedKey = formKey();
        msg('Proposal ' + k.quote.quoteNo + ' (revision ' + k.quote.rev + ') is loaded: what was saved for this drawing.');
      } else prefill();
      draw(); drawView(); drawSend();
      return k;
    }, function (e) {
      if (st !== mine) return null;
      st.loading = false;
      /* a drawing this workspace never saved, or one it cannot read: start clean */
      if (e && (e.status === 404 || e.status === 403)) { prefill(); draw(); drawView(); if (e.status === 403) msg(e.message, true); return null; }
      fail(e); drawView();
      return null;
    });
  }
  function boot() {
    var mine = st;
    Promise.resolve(st.ctx.token()).then(function (t) {
      if (st !== mine) return null;
      if (!t) { gate('Sign in to send a proposal', ['A proposal is priced on the server from the drawing saved to your workspace, and is sent in your workspace’s name. Sign in from the editor, then open the proposal again.']); return null; }
      /* the module's own answer, so the dialog says what the door would */
      return call('GET', ACCESS).then(function (a) { return a; }, function () { return { held: true }; }).then(function (a) {
        if (st !== mine) return null;
        if (a && a.held === false) {
          gate('Omega Maximus is not on this workspace’s plan', [a.reason || 'A proposal from a drawing is part of Omega Maximus.', a.price ? 'Omega Maximus is ' + a.price + '.' : '',
            'An owner or administrator of the workspace can opt in on the Modules page; the proposal opens here once it is on.'].filter(Boolean),
            [el('a', { 'class': 'mxp-btn primary', href: a.optIn || '/workspace#module-maximus', target: '_blank', rel: 'noopener', text: 'Open the Modules page' })]);
          return null;
        }
        return reload();
      });
    })['catch'](function (e) { if (st === mine) fail(e); });
  }
  function open(ctx) {
    if (!ctx || !ctx.doc || !doc() || !doc().body) return false;
    var dlg = build();
    ensureStyle();
    st = { ctx: ctx, quote: null, view: null, viewKind: '', part: 'proposal', busy: false, loading: true, sending: false, link: '', sendId: null, sendKey: '', savedKey: '', exShown: false, ladder: null, fit: null };
    /* a fresh form each time it opens: the drawing may be another one */
    q('#mxp-form').reset(); setVal('markup', '20'); setVal('days', '30'); q('#mxp-mode-markup').checked = true; q('#mxp-show').checked = true;
    ungate(); tab('form'); msg(''); busy(false); drawSend(); draw(); drawView();
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }
    boot();
    return true;
  }

  root.OmegaEditorV2Proposal = { open: open, VERSION: VERSION,
    /* for the render check: where the dialog stands */
    _state: function () { return st; } };
})(typeof window !== 'undefined' ? window : global);
