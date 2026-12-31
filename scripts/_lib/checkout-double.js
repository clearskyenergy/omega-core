/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * checkout-double.js — the three Stripe Checkout calls the client portal makes,
 * and no more. It behaves as the API does where the door depends on it: the
 * same idempotency key answers with the same session, and a session that is not
 * open cannot be expired. pay() and transfer() stand in for the person on
 * Stripe's own page. Nothing reaches the network.
 */
'use strict';
module.exports = function (live) {
  var all = {}, byKey = {}, n = 0, D = { calls: [], down: false, all: all };
  function up() { if (D.down) throw new Error('Stripe is not reachable'); }
  D.client = { checkout: { sessions: {
    create: async function (p, o) {
      up(); if (o && o.idempotencyKey && byKey[o.idempotencyKey]) return byKey[o.idempotencyKey];
      var s = { id: 'cs_' + (++n), livemode: live === true, status: 'open', payment_status: 'unpaid', currency: p.line_items[0].price_data.currency, metadata: Object.assign({}, p.metadata), payment_intent: null,
        amount_total: p.line_items.reduce(function (t, l) { return t + l.quantity * l.price_data.unit_amount; }, 0), url: 'https://checkout.stripe.com/c/pay/cs_' + n };
      D.calls.push({ params: p, key: o && o.idempotencyKey }); all[s.id] = s; if (o && o.idempotencyKey) byKey[o.idempotencyKey] = s; return s;
    },
    retrieve: async function (id) { up(); if (!all[id]) throw new Error('No such checkout.session: ' + id); return JSON.parse(JSON.stringify(all[id])); },
    expire: async function (id) { up(); if (all[id].status !== 'open') throw new Error('Only open sessions can be expired'); all[id].status = 'expired'; return all[id]; }
  } } };
  D.last = function () { return all['cs_' + n]; };
  D.pay = function (id) { var s = all[id || 'cs_' + n]; s.status = 'complete'; s.payment_status = 'paid'; s.payment_intent = { status: 'succeeded' }; return s; };
  D.transfer = function (id) { var s = all[id || 'cs_' + n]; s.status = 'complete'; s.payment_intent = { status: 'processing' }; return s; };
  return D;
};
