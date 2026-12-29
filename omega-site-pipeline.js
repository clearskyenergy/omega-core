/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * Site Finder pipeline: the ONE list of stages and steps a starred site moves
 * through, and the ONE rule that turns a change into what is written on the
 * site record and what is logged. ES5, pure, browser and node.
 *
 * (Tommy, 2026-12-10: "for the starred sites we need to create more of a CRM
 * function … track if we have reached out to an owner … put this all in the
 * right order … assign a site to a user so if I'm working on a site it's mine
 * but if someone else is they can help out but it logs what they did but that
 * is independent of the project owner or rep".)
 *
 * On the record (sites/{id}, written only through omega-site-saves.js track()):
 *   crm.stage, crm.stageAt, crm.stageBy   where the site is; set by a person
 *   crm.steps[key] = { at, by, name }     a step done, who marked it and when
 *   assignedTo = { email, name, at, by }  whose site it is NOW. Never repEmail:
 *                                         that is who found it and never moves.
 *   activity[] = { ts, by, name, kind, t } append-only; one row per change,
 *                                         written in the same transaction, so
 *                                         a change is never without its row.
 *
 * A step is a fact a person marks; nothing here marks one by itself, and a
 * stage never moves because a box was ticked. `stageFor` only SUGGESTS.
 */
(function (root) {
  "use strict";
  var P = { VERSION: "1.0.0" };

  /* The order a site is actually developed in. The utility's approval comes
     before notice to proceed, and construction follows NTP. */
  P.STAGES = [
    { key: "predev",          label: "Pre-development" },
    { key: "dev",             label: "Development" },
    { key: "interconnection", label: "Interconnection" },
    { key: "ntp",             label: "NTP" },
    { key: "construction",    label: "Construction" },
    { key: "energized",       label: "Energized" }
  ];

  P.STEPS = [
    { key: "ownerContacted", stage: "predev", label: "Owner contacted",
      help: "We have reached out to the owner." },
    { key: "loaSent", stage: "predev", label: "LOA sent to the utility",
      help: "The owner's letter of authorization is with the utility." },
    { key: "powerConfirmed", stage: "predev", label: "Power confirmed with the utility",
      help: "The utility has confirmed the capacity at this site." },
    { key: "esaReceived", stage: "predev", label: "ESA received",
      help: "The ESA has come back from the utility." },
    { key: "hostDraftSent", stage: "predev", label: "Draft site host agreement sent",
      help: "The owner has the draft site host agreement." },
    { key: "batterySized", stage: "predev", label: "Battery size set",
      help: "The kW and kWh this site will carry.", size: true },
    { key: "taxModel", stage: "predev", label: "Tax benefits model built",
      help: "The tax benefits model for this site is put together." },
    { key: "drawing10", stage: "dev", label: "10% drawing done",
      help: "The 10% design drawing is complete." },
    { key: "sentToEpc", stage: "dev", label: "Sent to our EPC",
      help: "The EPC has the drawing and the site." },
    { key: "ixApproved", stage: "interconnection", label: "Interconnection approved",
      help: "The utility has approved the interconnection." },
    { key: "ntpIssued", stage: "ntp", label: "NTP issued",
      help: "Notice to proceed has been given." },
    { key: "voltusEnrolled", stage: "construction", label: "Enrolled in the Voltus program",
      help: "The battery is enrolled with Voltus." },
    { key: "energized", stage: "energized", label: "Energized",
      help: "The system is on." }
  ];

  var LOG_MAX = 500, NOTE_MAX = 600;
  P.LOG_MAX = LOG_MAX;   /* the server writers of a log row (crm-link.js) keep the same cap */

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function str(v) { return v == null ? "" : String(v); }
  function lower(v) { return str(v).replace(/^\s+|\s+$/g, "").toLowerCase(); }
  function num(v) {
    if (v === null || v === undefined || str(v).replace(/\s/g, "") === "") return null;
    var n = Number(v); return isFinite(n) ? n : null;
  }
  function copy(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function fail(code, text) { var e = new Error(text); e.code = code; return e; }
  function find(list, key) {
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return null;
  }
  function fmt(n) { return str(Math.round(n * 10) / 10).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  P.stage = function (key) { return find(P.STAGES, key); };
  P.step = function (key) { return find(P.STEPS, key); };
  P.stageIndex = function (key) {
    for (var i = 0; i < P.STAGES.length; i++) if (P.STAGES[i].key === key) return i;
    return -1;
  };

  /* The battery on the record, in the saved site's own `size` shape. */
  P.sizeOf = function (rec) {
    var s = rec && (rec.size || rec.sizePick);
    if (!s) return null;
    var kw = num(s.kw), kwh = num(s.kwh), hours = num(s.hours);
    if (kwh === null && kw !== null && hours !== null) kwh = kw * hours;
    if (kw === null && kwh === null) return null;
    return { kw: kw, kwh: kwh };
  };

  /* Is a step done? "Battery size set" is the size on the record itself (the
     sizer's pick or the figure typed here), never a second copy of it. */
  P.done = function (rec, key) {
    var step = P.step(key);
    if (!step) return false;
    if (step.size) { var s = P.sizeOf(rec); return !!(s && s.kw > 0); }
    var steps = rec && rec.crm && rec.crm.steps;
    return !!(steps && steps[key] && steps[key].at);
  };

  P.stageOf = function (rec) {
    var k = rec && rec.crm && rec.crm.stage;
    return P.stage(k) ? k : "predev";
  };

  /* What a card needs: where it is, how far, what is next, whose it is. */
  P.view = function (rec) {
    var steps = [], doneN = 0, next = null, i, s, d, mark;
    for (i = 0; i < P.STEPS.length; i++) {
      s = P.STEPS[i]; d = P.done(rec, s.key);
      mark = (rec && rec.crm && rec.crm.steps && rec.crm.steps[s.key]) || null;
      if (d) doneN++; else if (!next) next = s;
      steps.push({ key: s.key, stage: s.stage, label: s.label, help: s.help, size: !!s.size,
        done: d, at: d && mark ? mark.at : null, by: d && mark ? (mark.name || mark.by) : "" });
    }
    var stage = P.stageOf(rec), a = rec && rec.assignedTo;
    return {
      stage: stage, stageLabel: P.stage(stage).label,
      steps: steps, done: doneN, total: P.STEPS.length, next: next,
      suggested: P.stageFor(rec),
      assignee: a && a.email ? { email: lower(a.email), name: str(a.name) || lower(a.email) } : null,
      size: P.sizeOf(rec)
    };
  };

  /* The furthest stage the ticked steps reach. A suggestion only. */
  P.stageFor = function (rec) {
    var at = 0, i, idx;
    for (i = 0; i < P.STEPS.length; i++) {
      if (!P.done(rec, P.STEPS[i].key)) continue;
      idx = P.stageIndex(P.STEPS[i].stage);
      /* A stage's last step done means the site is ready for the next one. */
      var last = true, j;
      for (j = 0; j < P.STEPS.length; j++)
        if (P.STEPS[j].stage === P.STEPS[i].stage && !P.done(rec, P.STEPS[j].key)) last = false;
      if (last && idx < P.STAGES.length - 1) idx++;
      if (idx > at) at = idx;
    }
    return P.STAGES[at].key;
  };

  /* Is this site the person's? */
  P.mine = function (rec, email) {
    var a = rec && rec.assignedTo;
    return !!(a && a.email && lower(a.email) === lower(email));
  };

  /* Notes (the call log lives there) and activity, newest first, one list. */
  P.timeline = function (rec) {
    var out = [];
    ((rec && rec.activity) || []).forEach(function (a) {
      if (a && a.t) out.push({ ts: a.ts || 0, who: a.name || a.by || "", kind: a.kind || "", t: a.t });
    });
    ((rec && rec.notes) || []).forEach(function (n) {
      if (n && n.t) out.push({ ts: typeof n.ts === "number" ? n.ts : (Date.parse(n.ts) || 0),
        who: n.rep || "", kind: "note", t: n.t });
    });
    out.sort(function (a, b) { return b.ts - a.ts; });
    return out;
  };

  /* ONE change → the fields to write and the row to log.
     change: { step, done } | { stage } | { assign: {email,name} | null }
           | { size: { kw, kwh } | null } | { note }
     me: { email, name }.  Returns { fields, entry }, or null when the record
     already says so (nothing is written and nothing is logged).            */
  P.apply = function (existing, change, me, at) {
    existing = existing || {}; change = change || {};
    var who = { email: lower(me && me.email), name: str(me && me.name) || lower(me && me.email) };
    if (!who.email) throw fail("NOT_SCOPED", "A signed-in person is required.");
    var ts = at || Date.now(), fields = {}, kind = "", text = "";
    var crm = copy(existing.crm || {}); crm.steps = crm.steps || {};

    if (own(change, "step")) {
      var step = P.step(change.step);
      if (!step) throw fail("BAD_STEP", "Unknown step: " + str(change.step));
      if (step.size) throw fail("BAD_STEP", "Set the battery size; that marks this step.");
      var on = change.done !== false, was = P.done(existing, step.key);
      if (on === was) return null;
      if (on) crm.steps[step.key] = { at: ts, by: who.email, name: who.name };
      else crm.steps[step.key] = null;
      fields.crm = crm; kind = "step";
      text = (on ? "Marked done: " : "Marked not done: ") + step.label;
    } else if (own(change, "stage")) {
      var stage = P.stage(change.stage);
      if (!stage) throw fail("BAD_STAGE", "Unknown stage: " + str(change.stage));
      var from = P.stageOf(existing);
      if (from === stage.key && existing.crm && existing.crm.stage) return null;
      crm.stage = stage.key; crm.stageAt = ts; crm.stageBy = who.email;
      fields.crm = crm; kind = "stage";
      text = "Moved from " + P.stage(from).label + " to " + stage.label;
    } else if (own(change, "assign")) {
      var to = change.assign, cur = existing.assignedTo;
      var email = lower(to && to.email);
      if (to && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw fail("BAD_ASSIGNEE", "Assign to a person's email address.");
      if (!to && !(cur && cur.email)) return null;
      if (to && cur && lower(cur.email) === email) return null;
      fields.assignedTo = to ? { email: email, name: str(to.name).slice(0, 120) || email, at: ts, by: who.email } : null;
      kind = "assign";
      text = !to ? "Unassigned (was " + (str(cur.name) || lower(cur.email)) + ")"
        : email === who.email ? "Took this site"
        : "Assigned to " + fields.assignedTo.name +
          (cur && cur.email ? " (was " + (str(cur.name) || lower(cur.email)) + ")" : "");
    } else if (own(change, "size") && change.size === null) {
      if (!P.sizeOf(existing)) return null;
      fields.size = null;
      if (existing.estimate) fields.estimate = null;
      kind = "size"; text = "Battery size cleared";
    } else if (own(change, "size")) {
      var kw = num(change.size && change.size.kw), kwh = num(change.size && change.size.kwh);
      if (kw === null || kw <= 0 || kwh === null || kwh <= 0)
        throw fail("BAD_SIZE", "Enter the battery's kW and kWh, both above zero.");
      var before = P.sizeOf(existing);
      if (before && before.kw === kw && before.kwh === kwh) return null;
      fields.size = { kw: kw, kwh: kwh, hours: Math.round(kwh / kw * 100) / 100,
        chosen: true, at: new Date(ts).toISOString() };
      /* A saved estimate was priced on the old size. */
      if (existing.estimate) fields.estimate = null;
      kind = "size";
      text = "Battery size set to " + fmt(kw) + " kW / " + fmt(kwh) + " kWh";
    } else if (own(change, "note")) {
      text = str(change.note).replace(/^\s+|\s+$/g, "").slice(0, NOTE_MAX);
      if (!text) throw fail("BAD_NOTE", "Write the note first.");
      kind = "note";
    } else {
      throw fail("BAD_CHANGE", "Nothing to change.");
    }

    var entry = { ts: ts, by: who.email, name: who.name, kind: kind, t: text };
    var log = Object.prototype.toString.call(existing.activity) === "[object Array]" ? existing.activity : [];
    fields.activity = log.concat([entry]).slice(-LOG_MAX);
    return { fields: fields, entry: entry };
  };

  /* Counts for the Starred tab's bar. */
  P.tally = function (rows, email) {
    var out = { all: 0, mine: 0, unassigned: 0, stages: {} }, i;
    for (i = 0; i < P.STAGES.length; i++) out.stages[P.STAGES[i].key] = 0;
    (rows || []).forEach(function (r) {
      out.all++; out.stages[P.stageOf(r)]++;
      if (P.mine(r, email)) out.mine++;
      if (!(r.assignedTo && r.assignedTo.email)) out.unassigned++;
    });
    return out;
  };

  /* who: 'all' | 'mine' | 'unassigned';  stage: '' | a stage key. */
  P.filter = function (rows, who, stage, email) {
    return (rows || []).filter(function (r) {
      if (stage && P.stageOf(r) !== stage) return false;
      if (who === "mine") return P.mine(r, email);
      if (who === "unassigned") return !(r.assignedTo && r.assignedTo.email);
      return true;
    });
  };

  if (typeof module !== "undefined" && module.exports) module.exports = P;
  root.OmegaSitePipeline = P;
})(typeof window !== "undefined" ? window : this);
