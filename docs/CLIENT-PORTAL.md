# Client portal (Mission Control → Clients → Client onboarding)

Tommy, 2026-12-31, of a consulting firm's own system on video: "can you make Jarvis functions like this?", then
"merge it and build the client portal next". One private page a client: **Welcome → Agreement → Payment → Details →
Files → the project's progress**.

| Piece | File |
|---|---|
| The ONE rule (pure): fields, seal, signatures, steps, whose move it is, the views | `api/_lib/client-portal.js` |
| The ONE door: staff and client, mail, files, Stripe | `api/client-portal.js` |
| What the client sees (no sign-in, no Firebase, no third-party request) | `client.html` (`/client?id=&key=`) |
| Staff side | `mission.html`, *Client onboarding* on the Clients screen, Home's needs list and Clients card |
| Payment wake-up | `api/stripe-webhook.js` (metadata `omegaClient`) |
| Record | `client_portals/{cp-…}`, Storage `client-portals/{id}/`, both Admin SDK only |

**ClearSky only.** Staff is `caller.staff` (a verified ClearSky address). The money goes to ClearSky's own Stripe, so no
tenant has a door here. Opening it to tenants needs their own Stripe account behind it, which is not built.
A tenant's customer portal (`docs/CUSTOMER-PORTAL.md`) is a different thing.

## Rules
- **A link is the credential.** 48 hex characters; only its sha256 is kept. Up to 12 live a portal, so an update email
  can carry a fresh one while the first still works; 10 new ones a client a day. Editing before signing, or closing,
  ends every link.
- **What is signed is sealed**: the words, key terms, client and invoice lines, with a SHA-256 fingerprint on both
  signatures. We sign when we send. A blank (`[●]`) left in the agreement refuses the send. Once the client signs,
  the agreement, the client and the invoice never change; progress, more files, replies and a payment by hand do.
- **A signature is a typed name with consent**, the time and the link or account used. Not an identity check, not a
  notarisation; the page says so. The agreement's wording is the writer's: the outline is headings and blanks only.
- **Paid is what Stripe says when read back**, for our checkout, our sum, US dollars and the live key: on the client's
  return, when staff open the record, and on the webhook. One checkout at a time; an expired one is replaced; one
  still open is ended before a payment is recorded by hand. Stripe is never given the link key.
- **Never a card, bank or social security number**: the page asks people to leave them out, and an answer or message
  that looks like a card or social security number is refused.
- **Files** are judged by their bytes (PDF, PNG, JPEG, XLSX, DOCX, CSV, TXT), 3 MB for a PDF or a photo (one request's limit; a
  larger photo is made smaller in the browser) and 2 MB for the rest, 40 a client, served to staff only as attachments. *Remove* takes a file off
  the client's page; the stored copy stays.
- **Progress is counted** ("2 of 5 stages done"), never an invented percentage. Onboarding is the first stage and is
  done when the client finishes.
- **Whose move it is** is `standing()`: a question asked, a link not opened in 3 days, a step stopped for 4, or ready
  to start. Those rows are on Home and in the Command Center's needs list.

## Setting it up
- Nothing is required to use it. Without `STRIPE_SECRET_KEY` the client is told payment details will come by email and
  staff record the payment; with a test key the page says Test mode. Without mail, links are copied.
- **Payments need no Stripe setup.** The staff list asks Stripe about payment pages still open (ten at a time, each at most
  once a minute, four seconds at most), so a payment shows when Mission Control loads its clients, when the client
  returns, or when the record is opened. The webhook only makes it quicker: its endpoint may also send
  `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`.
- **Mail needs no setup either.** With no mailbox on the server (`MAIL_USER`, `MAIL_PASS`), the same words come back as
  a `letter` and *Open the email* puts them in the person's own mail, ready to send. Notices to us are then on Home only.
- The rules' `client_portals` block deploys by hand (deployed 2026-12-31); the default deny covers the collection either way.

## Not built
Refunds (in Stripe; the portal still reads paid), recurring invoices, a countersigned PDF (print the page), a drawn
signature, reopening a closed portal, a portal for a tenant's own clients.

Checks: `scripts/test-client-portal.js` (`npm test`), `scripts/render-client-portal.js` (`npm run check:pages`).
