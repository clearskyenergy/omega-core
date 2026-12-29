<!-- © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. -->
# Omega Maximus: the client proposal and the site host agreement

2026-12-29. Tommy: "we need to be able to use it just like we did with the
other editor to really get out good proposals to potential clients", and, of
a site host agreement he uploaded: "the deluxe editor would push out for the
site a SHA with this format so it can be executed and we can edit the terms
and the details of the parties signing kinda like in docusign".

Both start from a drawing saved in Omega Maximus (`/editor-v2`) and both are
on its **Outputs** panel: *Client proposal* and *Site host agreement*. Each
needs the drawing saved to the workspace and a real site address on it.

## 1. Client proposal

A priced proposal, a quote and a site map for the workspace's own customer,
from the drawing as it stands. It is the SAME record, door, renderer and
public page as Omega Prime's proposal (`customer_quotes/{qt-…}`,
`api/customer-quote.js`, `omega-quote-deck.js`, `quote.html`); a Maximus
proposal is a second **source** of that record, `source: 'design'`.

| Piece | File |
|---|---|
| The drawing read, the system, the plan, the price, the scope (pure) | `api/_lib/design-quote.js` |
| The shared quote rules, with the design branch | `api/_lib/customer-quote.js` |
| The door | `api/customer-quote.js` |
| The deck (Proposal · Quote · Site map) | `omega-quote-deck.js` |
| The dialog in the editor | `omega-editor-v2-proposal.js` |

- **Priced on the server, from the saved drawing.** The door reads
  `projects/{id}.editorV2`, counts it with the editor's own Run
  (`omega-editor-v2-run.js quantities`) and prices it with the one cost
  engine (`editor-cost.js rollup`). The rep sets a margin (default 20%) or a
  total; a body never names a total the server did not work out.
- **The customer never sees cost, margin or markup.** The customer view is
  built key by key; the rep's panel is marked "For you only".
- **The plan is the drawing**, sanitised and capped (`CAP` in
  `design-quote.js`), stored flat (Firestore refuses nested arrays), drawn in
  feet with a north arrow, a scale bar and a schedule of what is on it.
- **Names are written out for a customer.** A drawing labels gear the way a
  drafter does (PCS, POI, XFMR); the proposal reads "Power conversion system
  (inverter)", "Utility point of interconnection". Any other label is kept
  as drawn.
- **It must be a real site.** A drawing with no site point of its own, or
  the sample's placeholder address, is refused (409) with what to do.
- **A changed drawing makes the proposal stale** (a hash of the drawing):
  the dialog and the Quote Desk say so, and it is saved again before it goes.
- **An approval makes NO Omega Logic order.** A Prime proposal is one
  battery and becomes an order; a drawing is many kinds of equipment. The
  approval is recorded, the rep is told, and the office places the order.
  The door answers 409 to a hand-off for a design; nothing offers one.
- **Access**: Omega Maximus on the plan
  (`package-access.withModuleAnyPlan(caller, 'maximus')`), then the same
  send rules as Prime (own workspace, verified email or `clientAdmin`,
  `sendId` claimed in a transaction, 5 a quote and 50 a workspace a day).
- **Where it shows**: the Quote Desk (`rfq.html#customer`: *Open in
  Maximus*, no hand-off retry), the Projects list and the workspace's In
  flight cards (the server's mirror `projects/{id}.maximusQuote`; the chip
  opens the Quote Desk on that proposal).

## 2. Site host agreement

The agreement a developer signs with the owner of the ground, in the format
of the uploaded form: the cover table, the recitals, Sections 1 to 24, the
signature block and Exhibits A to D.

| Piece | File |
|---|---|
| The standard form, as data (24 sections, 78 clauses, 91 editable terms) | `api/_lib/site-host-form.js` |
| The one rule (pure): fields, prefill, document, fingerprint, status machine, views | `api/_lib/site-host-agreement.js` |
| The door | `api/site-host-agreement.js` |
| The renderer | `omega-sha-doc.js` |
| The dialog in the editor | `omega-editor-v2-agreement.js` |
| The public signing page | `agreement.html` (`/agreement?id=&key=`) |

- **No company is written into the form.** The developer's name, short
  name, contact, email, phone, website, tagline and every commercial figure
  are fields. They are filled from the workspace's own records (the company
  record, the workspace record, its last agreement) and each says where it
  came from; nothing is invented and a blank stays `[●]`.
  `scripts/tests/tsitehostagreement.js` scans every file of the feature for
  the uploaded form's own company details and fails on one.
- **Filled from the drawing**: the site address (and the governing-law
  state read off it), the parcel number where the parcel record carries
  one, the battery's power, energy, count and (when the drawing names one
  make) model, a compute co-location when racks are drawn, the project
  footprint from the fenced yards (else the pads), and Schedule B-1, the
  site plan in feet. The deployment configuration and the term option are a
  person's choice.
- **Everything is editable**: the parties and who signs for each, the
  effective date, the term option, the ground-lease rate and escalation, the
  fees, governing law and venue, the notice addresses; and the wording of
  any clause, each changed clause listed against the standard form and
  restorable.
- **Status**: draft → out for signature → executed, or declined, or voided.
  Sending is refused while a blank is left unless the sender says to send it
  as it is. Editing a sent agreement returns it to draft: the links stop
  opening it and any signature on it is gone.
- **Signing**: each signer gets their OWN link (a 48-hex key; only its
  sha256 is stored). They type their name, title and signature and tick a
  consent box. The developer's signatory may instead sign inside the editor,
  on their own verified account. When both have signed, each is mailed a
  link to the executed copy, which carries the signatures and a certificate.
- **The fingerprint**: a SHA-256 of exactly the document shown. A signature
  is refused if the document changed since the page was opened.
- **Exhibit C (bank details) is never collected.** It prints as lines to
  complete by hand, with a note that says so. No field can hold an account
  or routing number, and a body that names any other key is refused.
- **Access**: the project's own workspace; Omega Maximus on the plan to
  prepare or send; a verified email or an owner or administrator of an
  active client; never a viewer for a change. 5 sends an agreement and 50 a
  workspace a day. Records are `site_host_agreements/{sha-…}`, Admin SDK
  only (stated in `firestore.rules`; rules deploy by hand).

### What a signature here is, and is not

It is an electronic signature with a record: who signed, their title, what
they typed, their consent, when, by which emailed link or signed-in account,
and the fingerprint of the exact document they saw.

It is **not** an identity check beyond the link reaching that email address,
**not** a sealed, tamper-evident PDF of the kind a signing service issues,
and **not** a notarisation. Exhibit D, the recordable utility and access
easement, is signed and recorded separately where a utility requires it.
Whether this is enough for a given 15 or 20 year agreement over real
property is a question for counsel before it is relied on.

## 3. The battery a guided build draws

The BESS, topology, compute and engineering builds drew ONE 20 × 8 ft box for
any battery from 50 kW to 20 MW. `api/_lib/guided-build.js` now draws the
enclosures the energy needs:

- **The reference** is a 20 ft liquid-cooled LFP container: 20 × 8 ft, up to
  5,000 kWh (`BESS_REF`). A battery at or under that is the one box it
  always was.
- **Your own product**: *kWh per enclosure*, *Enclosure length* and
  *Enclosure width* (advanced fields on the BESS and topology builds) draw
  that product instead, and the build says "as entered".
- **The block** is a near-square grid, each enclosure named and carrying its
  share of the kW and kWh (the shares add up exactly), fed on a bus beside
  the block and never through an enclosure.
- **At most 48 enclosures a build**; past that the build is refused with
  what to change.

## 4. Checks

- `scripts/tests/tdesignquote.js`, `scripts/test-customer-quote.js` (the
  design cases), `scripts/tests/tquotedesk.js`, `scripts/tests/tprimelinks.js`
- `scripts/tests/tsitehostagreement.js`, `scripts/test-site-host-agreement.js`
- `scripts/tests/tguidedbuild.js`
- In Chromium, on the test doubles, desktop and a 390 px phone:
  `scripts/render-maximus-proposal.js`, `scripts/render-site-host-agreement.js`
  (both in `check:editor-v2` and `check:pages`)

## 5. Not built, and not verified

- **Nothing live was exercised**: real mail, Firestore, the deployed rules
  and a Vercel deploy were doubles or untouched. The proposal's site map was
  checked without live imagery.
- **No PDF file.** Print uses the browser; Download is a self-contained HTML
  document. Page numbers and the running header rely on CSS page boxes,
  which not every browser prints.
- **The agreement**: one signer a party; a typed signature only; clauses can
  be reworded or restored but not added, removed or reordered; voiding mails
  nobody; no reminders and no link expiry; after execution a change is a new
  agreement; its standing is shown only in the editor's dialog (not yet on
  the Projects list or the workspace home).
- **The proposal**: no Omega Logic order from an approval (above); browsers
  other than Chromium were not run.
- **Rate limits on the public signing page** (views, sign attempts) are per
  server instance; the daily send limits are counted in Firestore.
