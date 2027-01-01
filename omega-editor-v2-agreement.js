/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * omega-editor-v2-agreement.js — the Site Host Agreement, from Omega Maximus.
 *
 * Outputs › Site host agreement opens this: a two-pane editor over the site
 * that was drawn. On the left, the blanks in groups (the parties and who
 * signs, the site and system of Exhibits A and B, the term and the money,
 * the legal blanks) and Terms, where any clause can be opened, changed for
 * this one deal, and put back to standard. On the right, the agreement as it
 * reads now. Then: Save draft, Send for signature (it lists what is still
 * blank first), Sign as developer, Print, Void, and who has viewed and signed.
 *
 * This file words nothing, prices nothing and validates nothing of its own:
 * POST /api/site-host-agreement composes every preview, and omega-sha-doc.js
 * draws it. A field the drawing or the workspace already knew says where it
 * came from. Bank details are never asked for (Exhibit C is completed by
 * hand, off the platform). No browser popup is ever used to confirm.
 *
 *   OmegaEditorV2Agreement.open(ctx)
 *   ctx = { doc, save() -> Promise<boolean>, saved() -> boolean,
 *           token() -> Promise<string>, setStatus(text, isError),
 *           download(name, mime, data), fileBase() }
 */
(function (root) {
  'use strict';
  var DOOR = '/api/site-host-agreement', DLG = 'sha-ed', STYLE = 'sha-ed-style', VERSION = 'editor-v2-agreement/1';
  var TABS = [
    { key: 'parties', label: 'Parties', groups: ['developer', 'host'] },
    { key: 'site', label: 'Site & system', groups: ['site', 'utility', 'compute'] },
    { key: 'money', label: 'Term & compensation', groups: ['term', 'money'] },
    { key: 'legal', label: 'Legal', groups: ['legal'] },
    { key: 'terms', label: 'Terms', groups: [] },
    { key: 'send', label: 'Send & sign', groups: [] }
  ];
  var STATUS_WORD = { draft: 'Draft', out: 'Out for signature', executed: 'Signed by both parties', declined: 'Declined', voided: 'Voided' };
  var st = null, seq = 0, timer = null;

  function doc() { return root.document; }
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
  function when(ms) { return root.OmegaShaDoc ? root.OmegaShaDoc.stamp(ms) : ''; }
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }

  function css() {
    return [
      '#' + DLG + '{width:min(1320px,calc(100vw - 20px));max-width:none;height:min(900px,calc(100vh - 20px));max-height:none;padding:0;border:1px solid #D5DDE6;border-radius:12px;color:#16202B;background:#F6F5F2;overflow:hidden}',
      '#' + DLG + '[open]{display:flex;flex-direction:column}',
      '#' + DLG + ' *{box-sizing:border-box}',
      '#' + DLG + ' .she-top{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#16202B;color:#fff;flex:0 0 auto}',
      '#' + DLG + ' .she-top h2{margin:0;font-size:16px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fff}',
      '#' + DLG + ' .she-chip{font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;background:#3A4756;white-space:nowrap}',
      '#' + DLG + ' .she-chip[data-s=executed]{background:#1F6B45}#' + DLG + ' .she-chip[data-s=out]{background:#8A5A00}#' + DLG + ' .she-chip[data-s=declined],#' + DLG + ' .she-chip[data-s=voided]{background:#9F2D2D}',
      '#' + DLG + ' button{font:inherit;font-size:13px;font-weight:600;cursor:pointer;border:1px solid #C3CCD6;background:#fff;color:#16202B;border-radius:8px;padding:7px 12px}',
      '#' + DLG + ' button.she-pri{background:#1F4E79;border-color:#1F4E79;color:#fff}',
      '#' + DLG + ' button.she-warn{background:#fff;border-color:#9F2D2D;color:#9F2D2D}',
      '#' + DLG + ' button.she-link{border:0;background:none;color:#1F4E79;text-decoration:underline;padding:2px 4px;font-weight:600}',
      '#' + DLG + ' button[disabled]{opacity:.5;cursor:default}',
      '#' + DLG + ' .she-top button{background:transparent;color:#fff;border-color:#5C6B7B}',
      '#' + DLG + ' .she-seg{display:none;gap:0;padding:8px 12px 0;flex:0 0 auto}',
      '#' + DLG + ' .she-seg button{flex:1 1 0;border-radius:0}#' + DLG + ' .she-seg button:first-child{border-radius:8px 0 0 8px}#' + DLG + ' .she-seg button:last-child{border-radius:0 8px 8px 0}',
      '#' + DLG + ' .she-seg button[aria-pressed=true]{background:#1F4E79;color:#fff;border-color:#1F4E79}',
      '#' + DLG + ' .she-body{flex:1 1 auto;min-height:0;display:flex}',
      '#' + DLG + ' .she-left{flex:0 0 430px;max-width:44%;display:flex;flex-direction:column;border-right:1px solid #D5DDE6;background:#fff;min-height:0}',
      '#' + DLG + ' .she-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:8px 10px;border-bottom:1px solid #E6ECF2;flex:0 0 auto}',
      '#' + DLG + ' .she-tabs button{padding:5px 9px;font-size:12.5px;border-color:transparent;background:#EEF2F6}',
      '#' + DLG + ' .she-tabs button[aria-selected=true]{background:#1F4E79;color:#fff}',
      '#' + DLG + ' .she-tabs .she-count{display:inline-block;margin-left:5px;padding:0 6px;border-radius:999px;background:#8A5A00;color:#fff;font-size:11px}',
      '#' + DLG + ' .she-form{flex:1 1 auto;overflow:auto;padding:12px 14px 18px;min-height:0}',
      '#' + DLG + ' .she-right{flex:1 1 auto;min-width:0;overflow:auto;background:#E4E1D8;padding:14px}',
      '#' + DLG + ' .she-right .sha-doc{box-shadow:0 2px 12px rgba(22,32,43,.14);padding:34px 40px;font-size:9.6pt}',
      '#' + DLG + ' .she-form h3{margin:14px 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#526273}',
      '#' + DLG + ' .she-form h3:first-child{margin-top:0}',
      '#' + DLG + ' .she-f{margin:0 0 10px}',
      '#' + DLG + ' .she-f label{display:block;font-size:12.5px;font-weight:700;margin:0 0 3px;color:#16202B}',
      '#' + DLG + ' .she-f input[type=text],#' + DLG + ' .she-f input[type=date],#' + DLG + ' .she-f input[type=email],#' + DLG + ' .she-f select,#' + DLG + ' textarea{width:100%;font:inherit;font-size:13.5px;padding:7px 9px;border:1px solid #B9C4D0;border-radius:7px;background:#fff;color:#16202B}',
      '#' + DLG + ' textarea{min-height:70px;resize:vertical;line-height:1.4}',
      '#' + DLG + ' .she-check{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;font-weight:600;margin:0 0 8px}',
      '#' + DLG + ' .she-check input{width:17px;height:17px;margin:2px 0 0;flex:0 0 auto}',
      '#' + DLG + ' .she-src{font-size:11.5px;color:#1F6B45;margin:2px 0 0}',
      '#' + DLG + ' .she-src.she-diff{color:#8A5A00}',
      '#' + DLG + ' .she-hint{font-size:11.5px;color:#526273;margin:2px 0 0}',
      '#' + DLG + ' .she-note{font-size:12.5px;color:#526273;margin:0 0 10px;line-height:1.45}',
      '#' + DLG + ' .she-banner{font-size:12.5px;background:#FFF6DD;border:1px solid #E7CF8A;color:#5E4300;border-radius:8px;padding:8px 10px;margin:0 0 10px;line-height:1.45}',
      '#' + DLG + ' .she-banner.she-ok{background:#E7F4EC;border-color:#A9D3BA;color:#17512F}',
      '#' + DLG + ' .she-banner.she-bad{background:#FBE9E9;border-color:#E3B1B1;color:#7A1F1F}',
      '#' + DLG + ' .she-two{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}',
      '#' + DLG + ' details.she-g{border:1px solid #E1E7EE;border-radius:8px;margin:0 0 8px;background:#FBFCFD}',
      '#' + DLG + ' details.she-g>summary{cursor:pointer;padding:8px 10px;font-size:13px;font-weight:700}',
      '#' + DLG + ' .she-cl{border-top:1px solid #E6ECF2;padding:6px 10px}',
      '#' + DLG + ' .she-cl>button{display:block;width:100%;text-align:left;border:0;background:none;padding:4px 0;font-weight:600}',
      '#' + DLG + ' .she-cl .she-ref{display:inline-block;min-width:44px;color:#1F4E79}',
      '#' + DLG + ' .she-badge{display:inline-block;margin-left:6px;padding:0 6px;border-radius:999px;background:#8A5A00;color:#fff;font-size:11px;font-weight:700}',
      '#' + DLG + ' .she-cl textarea{min-height:170px;font-size:13px;margin-top:6px}',
      '#' + DLG + ' .she-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 0}',
      '#' + DLG + ' .she-list{margin:0 0 8px;padding-left:18px;font-size:12.5px}',
      '#' + DLG + ' .she-link-row{display:flex;gap:6px;margin:0 0 6px}',
      '#' + DLG + ' .she-link-row input{flex:1 1 auto;min-width:0;font:12px Consolas,monospace;padding:6px;border:1px solid #B9C4D0;border-radius:6px}',
      '#' + DLG + ' .she-who{border:1px solid #E1E7EE;border-radius:8px;padding:8px 10px;margin:0 0 8px;font-size:12.5px;line-height:1.5}',
      '#' + DLG + ' .she-who b{font-size:13px}',
      '#' + DLG + ' .she-sig{font-family:"Segoe Script","Brush Script MT","Lucida Handwriting",cursive;font-size:22px;min-height:34px;border-bottom:1.5px solid #16202B;margin:0 0 6px;padding:2px 4px;color:#10224A}',
      '#' + DLG + ' .she-bar{flex:0 0 auto;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:9px 12px;border-top:1px solid #D5DDE6;background:#fff}',
      '#' + DLG + ' .she-msg{flex:1 1 200px;min-width:0;font-size:12.5px;color:#526273}',
      '#' + DLG + ' .she-msg.she-err{color:#9F2D2D;font-weight:600}',
      '#' + DLG + ' .she-empty{padding:28px 22px;font-size:14px;line-height:1.55;max-width:640px}',
      '#' + DLG + ' .she-empty p{margin:0 0 12px;color:#16202B;font-size:14px}',
      '#' + DLG + ' .she-form p{color:#526273}',
      '@media (max-width:860px){#' + DLG + '{width:100vw;height:100vh;border-radius:0;border:0}#' + DLG + ' .she-seg{display:flex}#' + DLG + ' .she-left{flex:1 1 auto;max-width:none;border-right:0}#' + DLG + '[data-pane=form] .she-right{display:none}#' + DLG + '[data-pane=doc] .she-left{display:none}#' + DLG + ' .she-right{padding:6px}#' + DLG + ' .she-right .sha-doc{padding:16px 12px}#' + DLG + ' .she-two{grid-template-columns:1fr}#' + DLG + ' .she-top h2{font-size:14px}}'
    ].join('\n');
  }
  function ensure() {
    var d = doc(), dlg = d.getElementById(DLG), s;
    if (!d.getElementById(STYLE)) {
      s = d.createElement('style'); s.id = STYLE;
      s.textContent = css() + '\n' + (root.OmegaShaDoc ? root.OmegaShaDoc.css() : '');
      d.head.appendChild(s);
    }
    if (dlg) return dlg;
    dlg = el('dialog', { id: DLG, 'aria-labelledby': 'sha-ed-title', 'data-pane': 'form' });
    dlg.addEventListener('cancel', function (e) { if (st && st.dirty && !st.closing) { e.preventDefault(); askClose(); } });
    d.body.appendChild(dlg);
    return dlg;
  }
  function show(dlg) { if (dlg.open) return; if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
  function close() {
    var dlg = doc().getElementById(DLG);
    if (timer) { clearTimeout(timer); timer = null; }
    seq++;
    if (dlg) { if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open'); }
    st = null;
  }
  function askClose() {
    if (!st || !st.dirty) { close(); return; }
    st.closing = true;
    say('You have changes that are not saved.', true);
    var bar = q('.she-bar'), row;
    if (!bar || q('.she-closeask')) return;
    row = el('span', { 'class': 'she-closeask she-row' }, [
      el('button', { type: 'button', 'class': 'she-pri', text: 'Save draft and close', on: { click: function () { save().then(function (ok) { if (ok) close(); }); } } }),
      el('button', { type: 'button', 'class': 'she-warn', text: 'Close without saving', on: { click: close } }),
      el('button', { type: 'button', text: 'Keep editing', on: { click: function () { st.closing = false; row.parentNode.removeChild(row); say(''); } } })
    ]);
    bar.insertBefore(row, bar.firstChild);
  }

  /* ── the door ───────────────────────────────────────────────────── */
  function api(method, payload) {
    var ctx = st && st.ctx;
    if (!ctx) return Promise.resolve({ status: 0, body: {} });
    return ctx.token().then(function (tok) {
      if (!tok) return { status: 401, body: { error: 'Sign in to your workspace to prepare a site host agreement.' } };
      var opts = { method: method, cache: 'no-store', headers: { Authorization: 'Bearer ' + tok } }, url = DOOR;
      if (method === 'GET') url += payload; else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(payload); }
      return root.fetch(url, opts).then(function (r) {
        return r.json().then(function (j) { return { status: r.status, body: j || {} }; }, function () { return { status: r.status, body: {} }; });
      });
    }).then(null, function () { return { status: 0, body: { error: 'The server did not answer. Check the connection and try again.' } }; });
  }
  function say(text, isError) {
    var m = q('.she-msg');
    if (m) { m.textContent = text || ''; m.className = 'she-msg' + (isError ? ' she-err' : ''); }
  }
  function content() {
    var f = {}, i, d;
    for (i = 0; i < st.schema.fields.length; i++) { d = st.schema.fields[i]; f[d.key] = d.type === 'bool' ? st.fields[d.key] === true : (st.fields[d.key] == null ? '' : st.fields[d.key]); }
    return { fields: f, clauses: st.clauses, signers: st.signers, includePlan: st.includePlan };
  }

  /* ── first screens: signed out, not saved, not on the plan ──────── */
  function shell(title) {
    var dlg = ensure();
    clear(dlg);
    dlg.appendChild(el('div', { 'class': 'she-top' }, [
      el('h2', { id: 'sha-ed-title', text: title || 'Site host agreement' }),
      el('span', { 'class': 'she-chip', hidden: true }),
      el('button', { type: 'button', 'class': 'she-x', 'aria-label': 'Close', text: 'Close', on: { click: askClose } })
    ]));
    show(dlg);
    return dlg;
  }
  function plain(paragraphs, action) {
    var dlg = shell('Site host agreement'), box = el('div', { 'class': 'she-empty' }), i;
    for (i = 0; i < paragraphs.length; i++) box.appendChild(typeof paragraphs[i] === 'string' ? el('p', { text: paragraphs[i] }) : paragraphs[i]);
    if (action) box.appendChild(action);
    dlg.appendChild(box);
  }
  function start() {
    var ctx = st.ctx;
    plain(['Opening the site host agreement\u2026']);
    ctx.token().then(function (tok) {
      if (!st) return;
      if (!tok) { plain(['Sign in to your workspace to prepare a site host agreement. It is made from the drawing saved to your workspace, in your company\u2019s name.']); return; }
      if (!ctx.doc || !ctx.doc.remoteProjectId || !ctx.saved()) {
        plain(['The agreement is prepared from the drawing saved to your workspace: the address, the parcel, the battery and the fenced yard are read from it.',
          ctx.doc && ctx.doc.remoteProjectId ? 'This drawing has changes that are not saved yet.' : 'This drawing has not been saved to your workspace yet.'],
          el('button', { type: 'button', 'class': 'she-pri', text: 'Save the drawing and continue', on: { click: function () {
            plain(['Saving the drawing\u2026']);
            Promise.resolve(ctx.save()).then(function (ok) {
              if (!st) return;
              if (ok && ctx.doc.remoteProjectId) load();
              else plain(['The drawing was not saved, so the agreement cannot be prepared yet. Save it to your workspace (File, Save to workspace) and open this again.']);
            }, function () { if (st) plain(['The drawing was not saved, so the agreement cannot be prepared yet. Try again.']); });
          } } }));
        return;
      }
      load();
    }, function () { if (st) plain(['Sign in to your workspace to prepare a site host agreement.']); });
  }
  function load() {
    plain(['Reading the drawing and your company record\u2026']);
    api('GET', '?projectId=' + encodeURIComponent(st.ctx.doc.remoteProjectId)).then(function (r) {
      if (!st) return;
      if (r.status === 200 && r.body && r.body.schema) { adopt(r.body); build(); return; }
      if (r.status === 401) { plain(['Sign in to your workspace to prepare a site host agreement.']); return; }
      if (r.status === 403 && /plan|package/i.test(r.body.error || '')) {
        plain([r.body.error, 'The site host agreement is part of Omega Maximus.'], el('a', { href: '/workspace#module-maximus', text: 'See Omega Maximus on the Modules page' }));
        return;
      }
      plain([(r.body && r.body.error) || 'The site host agreement could not be opened. Try again in a minute.']);
    });
  }
  function adopt(b) {
    var a = b.agreement, i, d;
    st.schema = b.schema; st.terms = b.terms || []; st.prefill = b.prefill || { fields: {}, sources: {}, signers: {}, signerSources: {} };
    st.seller = b.seller || {}; st.you = b.you || {}; st.project = b.project || {};
    st.termById = {};
    for (i = 0; i < st.terms.length; i++) st.termById[st.terms[i].id] = st.terms[i];
    st.fieldByKey = {};
    for (i = 0; i < st.schema.fields.length; i++) st.fieldByKey[st.schema.fields[i].key] = st.schema.fields[i];
    if (a) take(a);
    else {
      st.agreement = null; st.id = null; st.updatedAt = null; st.fields = {}; st.clauses = {}; st.includePlan = true;
      for (i = 0; i < st.schema.fields.length; i++) { d = st.schema.fields[i]; st.fields[d.key] = Object.prototype.hasOwnProperty.call(st.prefill.fields, d.key) ? st.prefill.fields[d.key] : (d.type === 'bool' ? false : ''); }
      st.signers = { developer: copySigner(st.prefill.signers && st.prefill.signers.developer), host: copySigner(st.prefill.signers && st.prefill.signers.host) };
      st.view = null; st.dirty = true;
    }
    st.tab = 'parties'; st.openClause = null; st.links = null;
  }
  function copySigner(s) { s = s || {}; return { name: s.name || '', title: s.title || '', email: s.email || '' }; }
  /* an agreement from the server becomes what the form shows */
  function take(a) {
    var k;
    st.agreement = a; st.id = a.id; st.updatedAt = a.updatedAt; st.fields = {}; st.clauses = {};
    for (k in a.fields) if (Object.prototype.hasOwnProperty.call(a.fields, k)) st.fields[k] = a.fields[k] == null ? '' : a.fields[k];
    for (k in a.clauses) if (Object.prototype.hasOwnProperty.call(a.clauses, k)) st.clauses[k] = a.clauses[k];
    st.signers = { developer: copySigner(a.signers && a.signers.developer), host: copySigner(a.signers && a.signers.host) };
    st.includePlan = a.includePlan !== false;
    st.view = a; st.dirty = false; st.closing = false;
  }
  function locked() { return !!(st.agreement && (st.agreement.status === 'executed' || st.agreement.status === 'voided')) || st.you.canWrite === false; }

  /* ── the editor ─────────────────────────────────────────────────── */
  function build() {
    var dlg = shell('Site host agreement' + (st.project.name ? ' \u2014 ' + st.project.name : '')), i, tabs = el('div', { 'class': 'she-tabs', role: 'tablist' });
    for (i = 0; i < TABS.length; i++) (function (t) {
      tabs.appendChild(el('button', { type: 'button', role: 'tab', 'data-tab': t.key, 'aria-selected': 'false', text: t.label, on: { click: function () { st.tab = t.key; paintTab(); } } }));
    })(TABS[i]);
    dlg.appendChild(el('div', { 'class': 'she-seg' }, [
      el('button', { type: 'button', 'data-pane-btn': 'form', 'aria-pressed': 'true', text: 'Form', on: { click: function () { pane('form'); } } }),
      el('button', { type: 'button', 'data-pane-btn': 'doc', 'aria-pressed': 'false', text: 'Document', on: { click: function () { pane('doc'); } } })
    ]));
    dlg.appendChild(el('div', { 'class': 'she-body' }, [
      el('div', { 'class': 'she-left' }, [tabs, el('div', { 'class': 'she-form', role: 'tabpanel' })]),
      el('div', { 'class': 'she-right', 'aria-label': 'The agreement as it reads now' })
    ]));
    dlg.appendChild(el('div', { 'class': 'she-bar' }, [
      el('span', { 'class': 'she-msg', role: 'status', 'aria-live': 'polite' }),
      el('button', { type: 'button', 'data-act': 'save', 'class': 'she-pri', text: 'Save draft', on: { click: function () { save(); } } }),
      el('button', { type: 'button', 'data-act': 'send', text: 'Send for signature', on: { click: function () { st.tab = 'send'; pane('form'); paintTab(); } } }),
      el('button', { type: 'button', 'data-act': 'sign', text: 'Sign as developer', on: { click: function () { st.tab = 'send'; pane('form'); paintTab(); var n = q('[data-sign-box]'); if (n && n.scrollIntoView) n.scrollIntoView(); } } }),
      el('button', { type: 'button', 'data-act': 'print', text: 'Print', on: { click: function () { if (st.view && root.OmegaShaDoc) root.OmegaShaDoc.print(st.view); } } }),
      el('button', { type: 'button', 'data-act': 'word', text: 'Word', title: 'The agreement as a Word file, to edit and to send for legal review', on: { click: word } }),
      el('button', { type: 'button', 'data-act': 'download', text: 'Download', on: { click: download } })
    ]));
    pane('form');
    paintAll();
    if (!st.view) preview(0);
  }
  function pane(which) {
    var dlg = doc().getElementById(DLG), b = dlg.querySelectorAll('[data-pane-btn]'), i;
    dlg.setAttribute('data-pane', which);
    for (i = 0; i < b.length; i++) b[i].setAttribute('aria-pressed', b[i].getAttribute('data-pane-btn') === which ? 'true' : 'false');
  }
  function paintAll() { paintTop(); paintTab(); paintDoc(); paintBar(); }
  function paintTop() {
    var chip = q('.she-chip'), s = st.agreement ? st.agreement.status : 'draft';
    chip.removeAttribute('hidden'); chip.setAttribute('data-s', s);
    chip.textContent = (STATUS_WORD[s] || s) + (st.dirty && st.agreement ? ' \u00b7 unsaved changes' : (!st.agreement ? ' \u00b7 not saved yet' : ''));
  }
  function paintBar() {
    var s = st.agreement ? st.agreement.status : 'draft', lock = locked(), b;
    b = q('[data-act=save]'); b.disabled = lock || !!st.busy; b.textContent = s === 'out' || s === 'declined' ? 'Save changes (back to draft)' : 'Save draft';
    b = q('[data-act=send]'); b.disabled = lock || !!st.busy; b.textContent = s === 'out' ? 'Send again' : 'Send for signature';
    b = q('[data-act=sign]'); b.disabled = !!st.busy || !(s === 'out' && !st.dirty && st.agreement && !(st.agreement.signatures && st.agreement.signatures.developer));
    b = q('[data-act=print]'); b.disabled = !st.view;
    b = q('[data-act=word]'); b.disabled = !st.view || !!st.busy;
    b = q('[data-act=download]'); b.disabled = !st.view;
  }
  function paintDoc() {
    var box = q('.she-right');
    if (!box) return;
    if (!st.view || !root.OmegaShaDoc) { clear(box); box.appendChild(el('p', { 'class': 'she-note', text: root.OmegaShaDoc ? 'Composing the agreement\u2026' : 'The document renderer did not load. Reload the page.' })); return; }
    var top = box.scrollTop;
    box.innerHTML = root.OmegaShaDoc.body(st.view);          /* every string in it is escaped by the renderer */
    box.scrollTop = top;
    var tab = q('[data-tab=send]'), n = (st.view.blanks || []).length, old;
    if (tab) { old = tab.querySelector('.she-count'); if (old) tab.removeChild(old); if (n && !locked()) tab.appendChild(el('span', { 'class': 'she-count', title: n + ' still blank', text: String(n) })); }
  }
  function download() {
    if (!st.view || !root.OmegaShaDoc) return;
    st.ctx.download((st.ctx.fileBase ? st.ctx.fileBase() : 'site') + '-site-host-agreement.html', 'text/html;charset=utf-8', root.OmegaShaDoc.document(st.view));
  }

  /* the same agreement as a Word file, written by the server from what is on screen */
  function word() {
    var body = content();
    body.action = 'word'; body.projectId = st.ctx.doc.remoteProjectId;
    if (st.id) body.id = st.id;
    return work('Writing the Word file\u2026', body, function (b) {
      var bin = atob(b.docx), bytes = new Uint8Array(bin.length), i, a = doc().createElement('a'), url;
      for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      a.href = url; a.download = b.name; doc().body.appendChild(a); a.click(); doc().body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      say('Word file saved to your downloads. Changes made in Word do not come back here.');
    });
  }

  /* the preview: the server composes it; a late answer never replaces a newer one */
  function touched() { st.dirty = true; st.closing = false; paintTop(); paintBar(); preview(500); }
  function preview(delay) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () {
      timer = null;
      if (!st) return;
      var mine = ++seq, body = content();
      body.action = 'preview'; body.projectId = st.ctx.doc.remoteProjectId;
      if (st.id) body.id = st.id;
      api('POST', body).then(function (r) {
        if (!st || mine !== seq) return;
        if (r.status === 200 && r.body.preview) {
          st.view = r.body.preview; say('');
          paintDoc(); paintBar(); hints();
          if (st.tab === 'send') paintTab();
        } else say((r.body && r.body.error) || 'The preview could not be composed.', true);
      });
    }, delay || 0);
  }

  /* ── fields ─────────────────────────────────────────────────────── */
  function shownValue(d, v) { return v == null ? '' : String(v); }
  function sourceLine(key) {
    var p = st.prefill, has = Object.prototype.hasOwnProperty.call(p.fields || {}, key), cur = st.fields[key], d = st.fieldByKey[key];
    if (!has || !p.sources || !p.sources[key]) return null;
    if (String(cur) === String(p.fields[key])) return { text: p.sources[key], same: true };
    if (d.type === 'bool') return null;
    return { text: p.sources[key] + ': ' + String(p.fields[key]), same: false };
  }
  function field(d) {
    var id = 'she-' + d.key.replace(/\./g, '-'), wrap = el('div', { 'class': 'she-f', 'data-field': d.key }), input, i, lock = locked(), v = st.fields[d.key];
    function changed() {
      st.fields[d.key] = d.type === 'bool' ? !!input.checked : input.value;
      paintSource(wrap, d.key); touched();
    }
    if (d.type === 'bool') {
      input = el('input', { type: 'checkbox', id: id, disabled: lock });
      input.checked = v === true;
      input.addEventListener('change', changed);
      wrap.className = 'she-f'; wrap.appendChild(el('label', { 'class': 'she-check', 'for': id }, [input, el('span', { text: d.label })]));
    } else {
      wrap.appendChild(el('label', { 'for': id, text: d.label }));
      if (d.type === 'choice') {
        input = el('select', { id: id, disabled: lock }, [el('option', { value: '', text: 'Choose\u2026' })]);
        for (i = 0; i < d.options.length; i++) input.appendChild(el('option', { value: d.options[i].value, text: d.options[i].label }));
        input.value = shownValue(d, v);
        input.addEventListener('change', changed);
      } else if (d.type === 'para') {
        input = el('textarea', { id: id, maxlength: d.max || 600, disabled: lock });
        input.value = shownValue(d, v);
        input.addEventListener('input', changed);
      } else {
        input = el('input', { type: d.type === 'date' ? 'date' : d.type === 'email' ? 'email' : 'text', id: id, disabled: lock, autocomplete: 'off',
          inputmode: (d.type === 'money' || d.type === 'num' || d.type === 'pct') ? 'decimal' : d.type === 'int' ? 'numeric' : null, maxlength: d.type === 'text' ? (d.max || 200) : null });
        input.value = shownValue(d, v);
        input.addEventListener('input', changed);
      }
      wrap.appendChild(input);
    }
    if (d.hint) wrap.appendChild(el('div', { 'class': 'she-hint', text: d.hint }));
    wrap.appendChild(el('div', { 'class': 'she-src', hidden: true }));
    paintSource(wrap, d.key);
    return wrap;
  }
  function paintSource(wrap, key) {
    var line = wrap.querySelector('.she-src'), s = sourceLine(key), input;
    if (!line) return;
    clear(line);
    /* a closed agreement's fields are its own: where a draft's came from is not said on it */
    if (!s || locked()) { line.setAttribute('hidden', ''); return; }
    line.removeAttribute('hidden');
    line.className = 'she-src' + (s.same ? '' : ' she-diff');
    line.appendChild(doc().createTextNode(s.same ? 'Filled ' + s.text : 'Read ' + s.text + ' '));
    if (!s.same && !locked()) line.appendChild(el('button', { type: 'button', 'class': 'she-link', text: 'Use it', on: { click: function () {
      st.fields[key] = st.prefill.fields[key];
      input = wrap.querySelector('input,select,textarea');
      if (input) input.value = String(st.prefill.fields[key]);
      paintSource(wrap, key); touched();
    } } }));
  }
  /* what the server worked out, shown where it would be typed */
  function hints() {
    var d = st.view && st.view.derived, n = q('#she-rent-annual');
    if (n) n.setAttribute('placeholder', d && d['rent.annual'] != null ? String(d['rent.annual']) + ' (rate \u00d7 square feet)' : '');
  }
  function signerBox(role, label) {
    var s = st.signers[role], lock = locked(), src = st.prefill.signerSources && st.prefill.signerSources[role];
    function inp(key, lab, type) {
      var id = 'she-signer-' + role + '-' + key, i = el('input', { type: type || 'text', id: id, maxlength: key === 'email' ? 254 : 120, disabled: lock, autocomplete: 'off' });
      i.value = s[key] || '';
      i.addEventListener('input', function () { s[key] = i.value; touched(); });
      return el('div', { 'class': 'she-f' }, [el('label', { 'for': id, text: lab }), i]);
    }
    return el('div', { 'data-signer-form': role }, [
      el('h3', { text: label }),
      el('div', { 'class': 'she-two' }, [inp('name', 'Name'), inp('title', 'Title')]),
      inp('email', 'Email the link goes to', 'email'),
      src && !st.agreement ? el('div', { 'class': 'she-src', text: 'Filled ' + src }) : null
    ]);
  }
  function groupLabel(key) { var g = st.schema.groups, i; for (i = 0; i < g.length; i++) if (g[i].key === key) return g[i].label; return key; }
  function paintFields(box, tab) {
    var i, k, d, any;
    for (i = 0; i < tab.groups.length; i++) {
      box.appendChild(el('h3', { text: groupLabel(tab.groups[i]) }));
      any = false;
      for (k = 0; k < st.schema.fields.length; k++) { d = st.schema.fields[k]; if (d.group === tab.groups[i]) { box.appendChild(field(d)); any = true; } }
      if (tab.groups[i] === 'site') {
        box.appendChild(el('label', { 'class': 'she-check' }, [(function () {
          var c = el('input', { type: 'checkbox', id: 'she-include-plan', disabled: locked() });
          c.checked = st.includePlan !== false;
          c.addEventListener('change', function () { st.includePlan = !!c.checked; touched(); });
          return c;
        })(), el('span', { text: 'Attach the site plan from the drawing as Schedule B-1' })]));
        if (!st.prefill.hasPlan) box.appendChild(el('div', { 'class': 'she-hint', text: 'The saved drawing has no lot line or equipment yet, so there is no plan to attach.' }));
      }
    }
    if (tab.key === 'parties') {
      box.appendChild(signerBox('developer', 'Who signs for the developer'));
      box.appendChild(signerBox('host', 'Who signs for the Site Host'));
      box.appendChild(el('p', { 'class': 'she-note', text: 'Each signer is mailed their own link. The two need different email addresses.' }));
    }
    if (tab.key === 'legal') box.appendChild(el('p', { 'class': 'she-note', text: 'Exhibit C (the Site Host\u2019s bank details) is never filled in here: it prints as lines the Site Host completes by hand on the signed copy and gives to you directly.' }));
    hints();
  }

  /* ── Terms: any clause, changed for this deal or put back ───────── */
  /* a section's title can name the developer: shown as the form now has it */
  function heading(label) {
    var short = trim(st.fields['dev.short']) || 'Developer', name = trim(st.fields['dev.name']) || short;
    return String(label).replace(/\{\{DEV\.SHORT\}\}/g, short.toUpperCase()).replace(/\{\{DEV\.NAME\}\}/g, name.toUpperCase())
      .replace(/\{\{dev\.short\}\}/g, short).replace(/\{\{dev\.name\}\}/g, name);
  }
  function paintTerms(box) {
    var groups = [], seen = {}, i, t, g, changed = [], lock = locked();
    for (i = 0; i < st.terms.length; i++) {
      t = st.terms[i];
      if (!seen[t.group]) { seen[t.group] = { label: t.group, list: [] }; groups.push(seen[t.group]); }
      seen[t.group].list.push(t);
      if (st.clauses[t.id]) changed.push(t.ref);
    }
    box.appendChild(el('p', { 'class': 'she-note', text: 'Every clause starts as the standard form. Open one to change its wording for this agreement only. Words in double braces, like {{dev.short}} or {{rent.rate}}, are filled from the form; keep them where you want the value to appear.' }));
    box.appendChild(el('div', { 'class': 'she-banner' + (changed.length ? '' : ' she-ok'), 'data-changed-summary': '1', text: changed.length ? changed.length + (changed.length === 1 ? ' clause differs' : ' clauses differ') + ' from the standard form: ' + changed.join(', ') + '.' : 'Every clause is the standard form.' }));
    for (i = 0; i < groups.length; i++) (function (grp) {
      var n = 0, k, det = el('details', { 'class': 'she-g' }), sum;
      for (k = 0; k < grp.list.length; k++) if (st.clauses[grp.list[k].id]) n++;
      sum = el('summary', {}, [heading(grp.label)]);
      if (n) sum.appendChild(el('span', { 'class': 'she-badge', text: n + ' changed' }));
      det.appendChild(sum);
      if (st.openClause && st.termById[st.openClause] && st.termById[st.openClause].group === grp.label) det.setAttribute('open', '');
      for (k = 0; k < grp.list.length; k++) det.appendChild(clauseRow(grp.list[k], lock));
      box.appendChild(det);
    })(groups[i]);
  }
  function clauseRow(t, lock) {
    var row = el('div', { 'class': 'she-cl', 'data-clause-row': t.id }), isOpen = st.openClause === t.id, head, ta, back;
    head = el('button', { type: 'button', 'aria-expanded': isOpen ? 'true' : 'false', on: { click: function () { st.openClause = isOpen ? null : t.id; paintTab(); } } }, [
      el('span', { 'class': 'she-ref', text: t.ref }), el('span', { text: ' ' + t.title })
    ]);
    if (st.clauses[t.id]) head.appendChild(el('span', { 'class': 'she-badge', text: 'changed' }));
    row.appendChild(head);
    if (!isOpen) return row;
    ta = el('textarea', { 'aria-label': 'Clause ' + t.ref + ' wording', maxlength: 12000, disabled: lock });
    ta.value = st.clauses[t.id] || t.standard;
    back = el('button', { type: 'button', text: 'Put back to standard', disabled: lock || !st.clauses[t.id], on: { click: function () { delete st.clauses[t.id]; touched(); paintTab(); } } });
    ta.addEventListener('input', function () {
      var v = ta.value.replace(/\r\n?/g, '\n'), same = trim(v) === trim(t.standard) || !trim(v);
      if (same) delete st.clauses[t.id]; else st.clauses[t.id] = v;
      back.disabled = same;
      var b = head.querySelector('.she-badge');
      if (same && b) head.removeChild(b);
      if (!same && !b) head.appendChild(el('span', { 'class': 'she-badge', text: 'changed' }));
      touched();
    });
    row.appendChild(ta);
    row.appendChild(el('div', { 'class': 'she-row' }, [back, el('span', { 'class': 'she-hint', text: 'An empty box is the standard wording.' })]));
    return row;
  }

  /* ── Send & sign ────────────────────────────────────────────────── */
  function paintSend(box) {
    var a = st.agreement, s = a ? a.status : 'draft', blanks = (st.view && st.view.blanks) || [], i, l, ul, lock = locked(), mine;
    if (st.you.canWrite === false) box.appendChild(el('div', { 'class': 'she-banner', text: 'You are a viewer of this workspace: you can read this agreement, and an owner, administrator or member changes, sends or signs it.' }));
    if (s === 'executed') {
      box.appendChild(el('div', { 'class': 'she-banner she-ok', text: 'Signed by both parties on ' + when(a.executedAt) + '. The executed copy, with its signature certificate, is on the right: print or download it. Each party was mailed a link to it.' }));
    } else if (s === 'voided') {
      box.appendChild(el('div', { 'class': 'she-banner she-bad', text: 'This agreement was voided' + (a.voided && a.voided.at ? ' on ' + when(a.voided.at) : '') + '. Its links no longer open.' }));
    } else if (s === 'declined') {
      box.appendChild(el('div', { 'class': 'she-banner she-bad', text: 'Declined' + (a.declined && a.declined.roleLabel ? ' by the ' + a.declined.roleLabel : '') + (a.declined && a.declined.reason ? ': \u201c' + a.declined.reason + '\u201d' : '.') + ' Change what needs changing, save it, and send it again.' }));
    } else if (s === 'out') {
      box.appendChild(el('div', { 'class': 'she-banner', text: st.dirty ? 'You have changed an agreement that is out for signature. Saving returns it to draft: the links already mailed stop opening it and any signature on it is cleared.' : 'Out for signature since ' + when(a.sentAt) + '. A change to it returns it to draft and the links stop working.' }));
    }
    if (a && a.links && (s === 'out' || s === 'executed' || s === 'declined')) {
      box.appendChild(el('h3', { text: 'Where it stands' }));
      for (i = 0; i < a.links.length; i++) {
        l = a.links[i];
        box.appendChild(el('div', { 'class': 'she-who', 'data-link-role': l.role }, [
          el('b', { text: l.roleLabel + ' signatory' }), el('br'), l.email || 'no email', el('br'),
          l.sentAt ? 'Sent ' + when(l.sentAt) : 'Not sent', el('br'),
          l.viewedAt ? 'Opened ' + when(l.viewedAt) : 'Not opened yet', el('br'),
          l.signedAt ? 'Signed ' + when(l.signedAt) : 'Not signed yet'
        ]));
      }
    }
    if (st.links && st.links.length) {
      box.appendChild(el('h3', { text: 'The links, to share by hand' }));
      box.appendChild(el('p', { 'class': 'she-note', text: 'Shown once. Each link is one signer\u2019s alone: send each to that person only.' }));
      for (i = 0; i < st.links.length; i++) (function (u) {
        var inp = el('input', { type: 'text', readonly: true, 'aria-label': u.roleLabel + ' link' });
        inp.value = u.url;
        box.appendChild(el('div', { 'class': 'she-hint', text: u.roleLabel + ': ' + u.email }));
        box.appendChild(el('div', { 'class': 'she-link-row' }, [inp, el('button', { type: 'button', text: 'Copy', on: { click: function () {
          inp.select();
          if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(u.url).then(function () { say('Link copied.'); }, function () { say('Select the link and copy it.'); });
          else say('Select the link and copy it.');
        } } })]));
      })(st.links[i]);
    }
    if (!lock && (s === 'draft' || s === 'out' || s === 'declined')) {
      box.appendChild(el('h3', { text: s === 'out' && !st.dirty ? 'Send again' : 'Send for signature' }));
      if (blanks.length) {
        box.appendChild(el('div', { 'class': 'she-banner', 'data-blanks': String(blanks.length), text: blanks.length + (blanks.length === 1 ? ' blank is' : ' blanks are') + ' still open:' }));
        ul = el('ul', { 'class': 'she-list' });
        for (i = 0; i < blanks.length; i++) ul.appendChild(el('li', { text: blanks[i].label }));
        box.appendChild(ul);
        box.appendChild(el('label', { 'class': 'she-check' }, [el('input', { type: 'checkbox', id: 'she-allow-blanks', on: { change: function () { say(''); } } }), el('span', { text: 'Send it with these blanks left open, to be completed by hand' })]));
      } else box.appendChild(el('div', { 'class': 'she-banner she-ok', 'data-blanks': '0', text: 'Every blank is filled.' }));
      box.appendChild(el('div', { 'class': 'she-f' }, [el('label', { 'for': 'she-message', text: 'A note in the email (optional)' }), el('textarea', { id: 'she-message', maxlength: 2000 })]));
      if (st.seller && st.seller.canEmail === false) box.appendChild(el('p', { 'class': 'she-note', text: st.seller.emailNote || 'The links are given to you to share by hand.' }));
      box.appendChild(el('p', { 'class': 'she-note', text: s === 'out' && !st.dirty ? 'Sending again makes new links; the links mailed before stop working. Signatures already on it stay.' : 'Sending fixes the wording: each signer gets their own link, and what they sign is recorded with the document\u2019s fingerprint.' }));
      box.appendChild(el('div', { 'class': 'she-row' }, [el('button', { type: 'button', 'class': 'she-pri', 'data-do': 'send', disabled: !!st.busy, text: s === 'out' && !st.dirty ? 'Send again' : (st.dirty || !a ? 'Save and send for signature' : 'Send for signature'), on: { click: send } })]));
    }
    if (a && s === 'out' && !st.dirty) {
      mine = String(st.you.email || '').toLowerCase() === String(a.signers.developer.email || '').toLowerCase();
      box.appendChild(el('h3', { text: 'Sign as developer' }));
      if (a.signatures && a.signatures.developer) box.appendChild(el('div', { 'class': 'she-banner she-ok', text: 'Signed for the developer by ' + a.signatures.developer.name + ' on ' + when(a.signatures.developer.at) + '.' }));
      else if (!mine) box.appendChild(el('p', { 'class': 'she-note', 'data-sign-box': 'other', text: 'The developer\u2019s signatory is ' + (a.signers.developer.email || 'not named') + '. They sign from their own emailed link, or here when signed in as that person.' }));
      else if (!st.you.verified) box.appendChild(el('p', { 'class': 'she-note', 'data-sign-box': 'unverified', text: 'Verify your email address before signing here: a signature is recorded against your account.' }));
      else box.appendChild(signBox(a));
    }
    if (a && !lock && (s === 'draft' || s === 'out' || s === 'declined')) {
      box.appendChild(el('details', { 'class': 'she-g' }, [
        el('summary', { text: 'Void this agreement' }),
        el('div', { 'class': 'she-cl' }, [
          el('p', { 'class': 'she-note', text: 'Voiding ends it: the links stop opening and it cannot be sent again. A new agreement can be started from the same drawing.' }),
          el('div', { 'class': 'she-f' }, [el('label', { 'for': 'she-void-reason', text: 'Why (kept on the record)' }), el('input', { type: 'text', id: 'she-void-reason', maxlength: 300 })]),
          el('button', { type: 'button', 'class': 'she-warn', 'data-do': 'void', text: 'Void this agreement', on: { click: voidIt } })
        ])
      ]));
    }
    if (a && (s === 'executed' || s === 'voided') && st.you.canWrite !== false) {
      box.appendChild(el('div', { 'class': 'she-row' }, [el('button', { type: 'button', 'data-do': 'again', text: 'Start a new agreement for this site', on: { click: function () {
        st.agreement = null; st.id = null; st.updatedAt = null; st.links = null; st.dirty = true; st.tab = 'parties';
        paintAll(); preview(0);
      } } })]));
    }
    if (a && a.events && a.events.length) {
      box.appendChild(el('details', { 'class': 'she-g' }, [el('summary', { text: 'History' }), (function () {
        var u = el('ul', { 'class': 'she-list', style: 'padding:8px 10px 8px 28px;margin:0' }), k, e;
        for (k = 0; k < a.events.length; k++) { e = a.events[k]; u.appendChild(el('li', { text: when(e.at) + ' \u2014 ' + e.what + (e.role ? ' (' + (e.role === 'host' ? 'Site Host' : 'Developer') + ')' : '') + (e.by ? ' \u00b7 ' + e.by : '') + (e.note ? ' \u00b7 ' + e.note : '') })); }
        return u;
      })()]));
    }
  }
  function signBox(a) {
    var name = el('input', { type: 'text', id: 'she-sign-name', maxlength: 120 }), title = el('input', { type: 'text', id: 'she-sign-title', maxlength: 120 });
    var sig = el('input', { type: 'text', id: 'she-sign-sig', maxlength: 120, autocomplete: 'off', placeholder: 'Type your name as you sign it' }), prev = el('div', { 'class': 'she-sig', 'aria-hidden': 'true' });
    var ok = el('input', { type: 'checkbox', id: 'she-sign-consent' });
    name.value = a.signers.developer.name || ''; title.value = a.signers.developer.title || '';
    sig.addEventListener('input', function () { prev.textContent = sig.value; });
    return el('div', { 'data-sign-box': 'mine' }, [
      el('div', { 'class': 'she-two' }, [el('div', { 'class': 'she-f' }, [el('label', { 'for': 'she-sign-name', text: 'Your full name' }), name]), el('div', { 'class': 'she-f' }, [el('label', { 'for': 'she-sign-title', text: 'Your title' }), title])]),
      el('div', { 'class': 'she-f' }, [el('label', { 'for': 'she-sign-sig', text: 'Type your signature' }), sig]), prev,
      el('label', { 'class': 'she-check', 'for': 'she-sign-consent' }, [ok, el('span', { text: 'I agree to sign this agreement electronically, and I have read it.' })]),
      el('p', { 'class': 'she-note', text: 'Your name, title and signature are recorded with the time, your account and the document\u2019s fingerprint. It is not a notarisation.' }),
      el('button', { type: 'button', 'class': 'she-pri', 'data-do': 'sign', text: 'Sign for the developer', on: { click: function () {
        if (!trim(name.value) || !trim(title.value) || !trim(sig.value)) { say('Type your name, title and signature.', true); return; }
        if (!ok.checked) { say('Tick the box to agree to sign electronically.', true); return; }
        work('Signing\u2026', { action: 'sign-developer', id: st.id, name: trim(name.value), title: trim(title.value), signature: trim(sig.value), consent: true, contentHash: a.fingerprint }, function (b) {
          take(b.agreement); paintAll();
          say(b.agreement.status === 'executed' ? 'Signed by both parties.' : 'Signed for the developer. Waiting for the Site Host.' + (b.warning ? ' ' + b.warning : ''));
        });
      } } })
    ]);
  }
  function paintTab() {
    var box = q('.she-form'), tabs = doc().getElementById(DLG).querySelectorAll('[data-tab]'), i, tab = TABS[0], top;
    if (!box) return;
    for (i = 0; i < TABS.length; i++) if (TABS[i].key === st.tab) tab = TABS[i];
    for (i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-tab') === tab.key ? 'true' : 'false');
    top = box.getAttribute('data-for') === tab.key ? box.scrollTop : 0;
    clear(box); box.setAttribute('data-for', tab.key);
    if (tab.key === 'terms') paintTerms(box);
    else if (tab.key === 'send') paintSend(box);
    else {
      if (st.agreement && st.agreement.status === 'out') box.appendChild(el('div', { 'class': 'she-banner', text: 'This agreement is out for signature. Saving a change returns it to draft and the links already mailed stop opening it.' }));
      paintFields(box, tab);
    }
    box.scrollTop = top;
  }

  /* ── save, send, void ───────────────────────────────────────────── */
  function work(label, body, done) {
    if (st.busy) return Promise.resolve(false);
    st.busy = true; paintBar(); say(label);
    return api('POST', body).then(function (r) {
      if (!st) return false;
      st.busy = false;
      if (r.status === 200 && r.body && r.body.ok) { done(r.body); paintBar(); return true; }
      paintBar(); say((r.body && r.body.error) || 'That did not work. Try again.', true);
      return false;
    });
  }
  function save() {
    var body = content();
    body.action = 'save'; body.projectId = st.ctx.doc.remoteProjectId;
    if (st.id) { body.id = st.id; body.updatedAt = st.updatedAt; }
    if (timer) { clearTimeout(timer); timer = null; }
    seq++;
    return work('Saving\u2026', body, function (b) {
      take(b.agreement); st.links = null; paintAll();
      say(b.returnedToDraft ? 'Saved as a draft. The links sent earlier no longer open it.' : 'Draft saved.');
      if (st.ctx.setStatus) st.ctx.setStatus('Site host agreement saved.');
    });
  }
  function send() {
    var allow = q('#she-allow-blanks'), msg = q('#she-message'), allowBlanks = !!(allow && allow.checked), message = msg ? msg.value : '';
    var blanks = (st.view && st.view.blanks) || [];
    if (blanks.length && !allowBlanks) { say('Fill the blanks listed here, or tick the box to send it with them left open.', true); return; }
    function go() {
      var body = { action: 'send', id: st.id, sendId: 'snd-' + new Date().getTime().toString(36) + '-' + Math.random().toString(16).slice(2, 12), updatedAt: st.updatedAt, deliver: st.seller && st.seller.canEmail === false ? 'link' : 'email' };
      if (allowBlanks) body.allowBlanks = true;
      if (trim(message)) body.message = message;
      return work('Sending\u2026', body, function (b) {
        take(b.agreement); st.links = b.links || null; st.tab = 'send'; paintAll();
        say(b.links ? 'Out for signature. Share each link with its signer.' : 'Sent. Each signer has been emailed their own link.' + (b.warning ? ' ' + b.warning : ''));
        if (st.ctx.setStatus) st.ctx.setStatus('Site host agreement sent for signature.');
      });
    }
    if (st.dirty || !st.id) save().then(function (ok) { if (ok && st) go(); });
    else go();
  }
  function voidIt() {
    var r = q('#she-void-reason');
    work('Voiding\u2026', { action: 'void', id: st.id, reason: r ? r.value : '' }, function (b) { take(b.agreement); st.links = null; paintAll(); say('Voided. Its links no longer open.'); });
  }

  function open(ctx) {
    if (!ctx || typeof ctx.token !== 'function' || !root.document) return false;
    if (timer) { clearTimeout(timer); timer = null; }
    seq++;
    st = { ctx: ctx, dirty: false, busy: false, closing: false, tab: 'parties' };
    ensure();
    start();
    return true;
  }

  root.OmegaEditorV2Agreement = { open: open, close: close, VERSION: VERSION };
})(typeof window !== 'undefined' ? window : global);
