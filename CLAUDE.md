# ClearSky-OMEGA — omega-core

Multi-tenant SaaS for BESS, EV charging, solar, microgrid and data-center
project development. ONE codebase serves every tenant. Read this file before
touching anything.

## Non-negotiable constraints

- **No build step, no bundler, no transpiler.** Tool files and the shared
  `omega-*.js` runtime are ES5 (`var`, `function`, callbacks/promises) so
  they run in every embedded/kiosk browser a field rep might have. Some
  core pages (projects.html, marketplace.html) and `omega-sso.js` already
  use ES2015 (`const`/`let`/arrows/async); match the file you are in and
  never introduce syntax that needs compiling (JSX, TypeScript, ESM
  imports that require bundling).
- **Single-file HTML tools.** Each tool is one `.html` with inline CSS/JS,
  optionally one companion `-logic.js`. No build step. No bundler.
- **Hosting:** GitHub → Vercel. Static files + `api/` serverless functions.
  One Vercel project, wildcard domain `*.clearskyomega.com` plus attached
  customer domains. Tenant is resolved from `location.hostname`.
- **Backend:** Firebase project `clearsky-portal`. Firebase Auth (Google +
  email) and Firestore. This is the ONLY database.
- **Tenant key:** `orgId` = the user's email domain, lowercased
  (`concordenergyusa.com`). This never changes. All data is scoped by it.
- **Firestore rules are the security boundary**, not the client. Anything
  the client hides must also be denied by rules.

## Clean core / extension model

```
/                       core pages (index, editor, projects, marketplace,
                        account-settings) + ALL tool pages at the root, because
                        omega-tools.js registers them by root path
/omega-*.js             shared runtime: sso, brand, TENANT (new), WHITELABEL
                        (new), tools, terms, assets, delivery, legal,
                        capacity-ledger…
/embed/                 the PUBLIC, unauthenticated storefront: one iframe-able
                        page + the loader a tenant pastes on their own site.
                        No Firebase SDK, no sign-in, no platform name.
/api/                   Vercel serverless; api/_lib/admin.js is the shared auth
/admin/                 master index (tools.csebuilders.com) — admin-console.js
/console/               ops console (alpha.clearskyomega.com)
/portals/finance/       financing marketplace (own product surface)
/shells/<vertical>/     dashboard shells per vertical (thin wrappers)
/tenants/<slug>/        tenant-specific extensions ONLY: custom index.html
                        shell (osa, solela), <tool>-ext.js, logos, tenant.json
                        seed, legacy config.js (fallback only)
/scripts/               audit + seed + backfill (never deployed)
/docs/                  design notes from the legacy repos
/workers/               Cloudflare worker (ComEd proxy)
```

Rules:
- Core files are never edited for one tenant. If a tenant needs different
  behaviour, add an extension point to core and put the behaviour in
  `/tenants/<slug>/`.
- A tenant folder may contain: a custom `index.html` shell, tool files,
  logos. It may NOT contain copies of core files.
- Extension points are registered in Firestore, not hardcoded.

## Firestore data model (control plane)

The live rules are in `firestore.rules` and `storage.rules` at the repo
root. They are ~1,000 lines with reasoning in the comments. READ THEM
before proposing any collection; most of what a feature needs already
exists. Never paste a second copy of a helper — every helper name is
unique and several (isAdmin, myRole, isPartner, pRole, tRole) look alike
and mean different things.

Control plane is built ON existing collections, not beside them:

```
omega_orgs/{orgId}                    # THE tenant record (existed; extended)
  name, slug, domains[], logoUrl, colors{}, exportBrand{}
  vertical: 'oem' | 'developer' | 'epc' | 'installer'
  shell:    'default' | '<vertical>' | '<tenantSlug>'
  status:   'pending' | 'active' | 'suspended' | 'cancelled'
  receivesFullBom: bool
  defaultLayout, createdAt, approvedAt, approvedBy
omega_orgs/{orgId}/billing/current    # ClearSky writes, tenant reads
  tier, addons[], toolOverrides{}, trialEndsAt, subscriptionDue,
  amountDue, lastPaidAt, paymentProvider, stripeCustomerId,
  paymentLink, autopay
omega_orgs/{orgId}/members/{uid}      # in-org roles
  email, name, role: owner|admin|member|viewer, status, toolAccess[]
omega_orgs/{orgId}/layouts/default    # org-level starter dashboard

tools/{toolId}        (existed)  + minTier, addon, category, verticals[]
widgets/{widgetId}    name, description, minTier, verticals[], enabled
verticals/{v}         label, defaultWidgets[], defaultTools[]
equipment/{sku}       (existed)  + vendorOrgId, category

opportunities/{id}                    # editor-generated, anonymous parent
opportunities/{id}/private/contact    # identity; vendor reads after reveal
rfqs/{id}                             # customer's full BOM
rfqs/{id}/recipients/{vendorOrgId}    # each vendor's slice + quote

omega_orgs/{orgId}.whiteLabel         # what the PLATFORM is called here
omega_orgs/{orgId}/storefront/config  # published products + copy + cost basis
omega_orgs/{orgId}/storefront/counters# the durable daily order limit
intake_links/{il_…}                   # a shareable OSA site-intake link (Admin SDK only; docs/AGENT-CONNECTOR.md §4)
client_portals/{cp-…}                 # one ClearSky client's onboarding (Admin SDK only; docs/CLIENT-PORTAL.md)
embed_keys/{omega_pk_…}               # a publishable key = ONE installation
embed_configs/{id}                    # a designer's published quote, snapshot
orders/{id}                           # tenant sells, ClearSky fulfils
customer_quotes/{qt-…}                # a seller's proposal to its own customer (Admin SDK only)
site_host_agreements/{sha-…}          # a site host agreement out for signature (Admin SDK only)
hosting_cache/{id}                    # published hosting capacity per point (Admin SDK only)
```

Already-existing role/identity collections — use, don't duplicate:
- `omega_staff/{uid}` — ClearSky roles (admin | rep). isOmegaStaff().
- `org_members/{emailLower}` — cross-org grant for an OUTSIDE person to
  act in one tenant. canActInOrg(). Not the same as omega_orgs/members.
- `referrals` — human-initiated quote request (FENECON inbox). Stays.
- `omega_users`, `omega_partner_orgs`, `deals`, `verifications` — the
  PARTNER PORTAL. Separate product surface; `p`-prefixed helpers.
- `fin_*`, `mkt_*`, `vdc_*` — financing, distribution, VDC marketplaces.

Rules for new collections: `firestore.rules.control-plane.addendum`
(three paste-in blocks: helpers, omega_orgs replacement, new
collections). Apply, deploy, then grep the LIVE rules for
`isTenantAdmin` and `opportunities`.

Existing data collections (do NOT rename or restructure): `projects`,
`team_members` (id `<orgId>__<email>`), `dashboard_layouts`
(id `<orgId>__<uid>`), `fin_projects`, `intake_projects`, `equipment`,
`toolData`, `termsAcceptances`, `legal_acceptances`, `prefs`,
`project_tasks`, `sites`, `capacityAllocations`, `circuitCapacity`.

Org aliasing: `orgAlias()` in BOTH rules files folds fenecon.de/.us →
fenecon.com. Clients that filter on orgId (omega-capacity-ledger.js,
clearsky-sitefinder.html, omega-referrals.js) mirror it. Adding a tenant
alias means editing all of them; core must expose ONE alias map that
those clients import.

**An individual on a personal address** (2026-10-14, Tommy: "it needs to be
able to link tenants to a domain but if there is an individual that is just
them they need to be able to do that"): a company stays keyed by its domain;
a workspace for a person on a public provider (gmail.com…,
`api/_lib/public-domains.js`) is keyed by its host SLUG (`personal: true`,
`ownerEmail` on the record) because one keyed gmail.com would hold every
Gmail user. The person is HOMED to it by the `orgId` custom claim that
`api/set-role.js` mints through `logic-members.change()` (set for the
tenant's own domain or a personal address, `A.isPersonalEmail`, never a
staff or partner address). ONE order everywhere, the claim then the email
domain: `userOrg()` in BOTH rules files, `admin.js authenticate()`,
`verify-token.js`, `omega-tenant.js` `homeOrg` (read off the token before
entitlements), the editor's `_projOrgId`, the editor gate, projects.html
and `omega-tools.orgFromUrl`. The console's New tenant takes an ADDRESS in
the domain field: `GET /api/set-role?email=` (staff) says whether it is
personal, the three documents are written, then set-role makes the person
the owner (the account is made if there is none). A workspace owner or
admin may add a personal address on Team and set-role the same way.
`scripts/tests/thomeclaim.js` holds all of it.

## Access rules (summary)

| Doc                              | tenant owner | tenant admin | member | ClearSky staff  |
|----------------------------------|--------------|--------------|--------|-----------------|
| omega_orgs/{org} branding fields | write        | write        | read   | write           |
| omega_orgs/{org} status/vertical | read         | read         | read   | write           |
| billing/current                  | read         | read         | read   | write           |
| members/*                        | write (any)  | write (≤admin, not owner) | read | write |
| layouts/default                  | write        | write        | read   | write           |
| tools, widgets, verticals        | read         | read         | read   | write           |
| opportunities (as vendor)        | quote        | quote        | read   | all             |
| opportunities/*/private          | after reveal | after reveal | —      | all             |
| rfqs/*/recipients (as vendor)    | quote        | quote        | read   | all             |

Roles: Firestore `members` doc today; Firebase custom claims (`role`,
`orgId`) via `api/set-role.js` once it lands, so Storage rules and
`api/` functions can check them too. Tenant `status` gates sign-in in
`omega-sso.js` first; wiring `tenantActive()` into `/projects` read is a
SEPARATE deploy after `omega_orgs` is seeded for every live tenant.

## Tool gating

Effective tools for a user =
  tools where `billing.tier >= tool.minTier`
  ∪ tools where `tool.addon ∈ billing.addons`
  ∪ `toolOverrides[toolId] === true`
  − `toolOverrides[toolId] === false`
  ∩ `member.toolAccess` if set
`omega-tools.js` computes this on boot. Rules enforce the same on each
tool's data collections.

The editor's internal fallback requires a literal `emailVerified === true`
from its Firebase user and the `clearsky-usa.com` domain. An existing billing
record still wins. Packaging has one server catalog (`api/_lib/modules.js`) and proposed,
disabled price book (`api/_lib/pricebook.js`). `api/package-catalog` returns
authorized projections and server quotes. Packaged records use the server access projection introduced in Phase 2;
unpackaged records keep legacy gates. Do not enable packaged billing before
full editor, server-engine, write-rule and billing lifecycle validation. See `docs/PACKAGING-ROADMAP.md`.

Phase 4 adds private signup billing profiles, reviewed staff package activation,
server-priced sandbox invoices and paid reconciliation. New trials start at
approval, once per organization and at most 14 days. Annual prepay uses the
10-month price (two months free) without transformation credit. Packaged billing/profile writes
are Admin SDK only. API and rules enforce the recorded access deadline;
legacy tier edits cannot modify a packaged subscription. An owner or
administrator of an ACTIVE client manages its own plan and billing without
the email link (`admin.clientAdmin`, 2026-09-27, Tommy: "this verified email
thing makes no sense"): plan-change, billing-profile, the Stripe card door,
package-catalog (the priced menu), tenant-package and a proposal's accept.
Everything else still asks for the link: creating a workspace (it claims a
domain), a member, the packaged tools (`package-access`), Omega Logic,
`tenantReader()`, a buyer's portal, staff. Staff authentication
requires a literal verified ClearSky domain even with an old role claim.
Flags remain off by default; see docs/PACKAGING-PHASE-4-VALIDATION.md before
any sandbox enablement or release.

Phase 5 separates what a tenant BOUGHT (`billing/current.subscription`) from
what is switched on (`billing/current.modules`); `POST /api/plan-change` is
the one door for a tenant's own additions (pay first, prorated; a $0 addition
inside a paid tier switches on at once). Phase 6: the Subscription Proposal
(`subscription-proposal.html`, `proposal.html`, `api/subscription-proposal.js`
on `api/_lib/subscription-proposal.js`) and the signup discovery in
`start.html` share ONE set of questions, ONE recommendation and the price
book; `subscription_proposals` is Admin SDK only; accepting a proposal never
prices anything — signup, plan-change or activation do. `api/_lib/deck-brand.js`
is the one brand-of-a-deck rule (Pro Forma and proposal). Phase 7:
`api/_lib/usage.js` is the ONE usage counter (`omega_orgs/{org}/usage/{cycle}`,
Admin SDK only, idempotent by client id): a metered deliverable is counted
where it is produced (`POST /api/usage` from the browser tools, server-side
in `rfq.js`), the allowance is included + packs, overage is billed on the
recurring invoice, and packs and auto top-up go through `plan-change`. It is
an honest billing counter, not a security boundary. Phase 8: **Omega Logic
follows the package.** A packaged tenant (`billing.packaged`) is judged by
`modules[]` alone — Office is `logic-office`, the parts are `logic-plant`,
`logic-materials`, `logic-logistics`, `logic-customer` — and the grant must be
live (`package-access.live`, the editor's own rule). `logic-access.authorize(c,
org, write, part)` refuses a part not bought; `parts(ctx)` is what the office
endpoint (`access.parts`), the front door and the customer-portal gate
(`buyer-accounts.context`) report, and what the chrome, the hex hub, the
dashboard and the Omega Logic app draw. A legacy tenant (addon `omega-logic`)
is unchanged and holds every part; one without it holds the parts it bought
by card as add-ons while they are paid (`addons.live`, below); absent means
"everything", a present list is the package. Showing a link is never access. Phase 9: a door that is not
a member's (the bench and rig tokens, a tenant admin's hold/release) runs
`requirePartIfPackaged(org, 'plant')` — a packaged workspace must hold the
part, a legacy or unrecorded one keeps its own rule — and `firestore.rules`
compares a sign-in email lower-cased in the team blocks, `termsAcceptances`
and `isAdmin()` (`scripts/tests/tsigninemail.js`), as `admin.js` does.
Phase 10A: **one system, QuickBooks.** A company signs up, pays its first
invoice by card on QuickBooks' page and is in; `GET /api/offerings` is the
public price list; signup's pay-now runs the engine's own `activate` with the
caller marked `selfServe` (recorded in history and audit); "I've paid" is
`plan-change.reconcileNow` (one look per eight seconds), from the signup
page (`check-payment`) and the billing bar (`reconcile-now`) alike. The
flow as sold is a GUIDED RUN on a stepper (2026-09-27, Tommy: "less
questions … a guided system or that they can skip … flawless … fun"):
account (login.html) → *What does your team do?* (the twelve questions as
one screen of tiles, `short`/`hint` on each question in
`api/_lib/subscription-proposal.js`; a tapped tile is "this quarter"; a
dock shows the server's own recommendation, priced, as they tap; or Skip,
which sends no answers) → *Your system* (the one menu, priced live by the
server; Monthly, or Yearly at ten months of twelve; the first-year service
fee named as the server priced it) → *Confirm email*, only while the
address is unconfirmed → *Billing & pay* (the short form,
`OmegaBillingProfile.render(…, { compact: true })`: the optional fields
folded under More billing options) → pay. A package named by the offerings
page (`?modules=`, `?plan=`) or a proposal skips the question screen. There
is no company screen (2026-09-28, Tommy: "i want whats in the slide show"):
a signed-in visit goes straight into the run, and the workspace is named
after the billing form's Legal company name; only a proposal link and a
server without packaging keep that form. **Create an account IS the signup
page** (2026-09-28, Tommy: "when we click create new account it should go
to the page that is the start and helps them purchase and buy an account
and pay for it and create their account"): login.html has no account form
and makes no account; its button goes to `/start.html`, whose FIRST step
makes the account (work email and password, or Google; a personal address
is refused before one is made; an address that already has an account
signs in from the same button, so the verification link and a proposal
link open the page in any browser), and the address typed on the sign-in
page is carried in this browser only (`omega:signup-draft`), never in a
link. Making the account signs it in and the hub routing on the page takes
it from there (a colleague of an existing workspace goes in). The options
and quotes open before the email link is clicked, and only creating the
workspace (Subscribe, the trial, or the reviewed request when packaged
signup is off) needs the verified address: its step moves on by itself,
and the draft keeps the taps, the system and the step, so the link
reopening the page resumes there. A signed-in person with no `omega_orgs` record,
grant or access request, not a named tenant, and without both accepted
terms and a project under the company, is sent there too instead of a
derived workspace; `scripts/render-signup.js` (in `check:pages`) holds it.
Annual prepay is `annualPaidMonths` = 10 in the book.
`api/_lib/packaging-mode.js` is the ONE rule for where packaging bills:
SANDBOX (`QBO_ENV=sandbox`) or LIVE (`PACKAGING_LIVE=true` AND
`QBO_ENV=production`, both literal), and neither is refused everywhere; the
engine guard, `qbo-items.guard` (every QuickBooks write), the price book,
signup, the runner and both scripts read it — never a second copy. A book
whose version ends in `-proposed` is never production; sign-off is renaming
`VERSION`. Signup and every activation mark the organization `packaged: true`
(the live runner's query). The card button on a QuickBooks invoice is
QuickBooks Payments, not Stripe: `docs/PAYMENTS-BROWSER-SETUP.md`.

Phase 10C (2026-09-27): **Stripe is the rail Tommy chose** ("a customer
creates an account, they add billing and that's all done through Stripe, and
once they do that it needs to allow them to use what they paid for"),
switched on by `PACKAGING_PROVIDER=stripe` (literal; unset keeps QuickBooks,
because production was already taking pay-now signups through QuickBooks and
a merge must never move a live money path). `packaging-mode.js` now answers
per provider: Stripe is SANDBOX on a test key and LIVE only under
`PACKAGING_LIVE=true` with a live key; QuickBooks keeps its `QBO_ENV` rule
above. `api/_lib/billing-driver.js` is the ONE place that
says which rail a workspace bills through (its customer record decides, so a
QuickBooks-billed workspace stays there) and what its records are called;
the engine, plan-change and the billing profile never name a provider.
`api/_lib/stripe-billing.js` answers the same `customer`/`invoice`/
`reconcile` as `qbo-billing.js` with server-priced invoice items on a
`send_invoice` Stripe invoice (Stripe's hosted page is the card page), and
`api/stripe-webhook.js` answers an OMEGA package invoice FIRST by running the
engine's own reconcile, so paid means open within seconds; the runner and
"I've paid" are the same reconcile. A legacy Stripe tier's
`stripeCustomerId` never binds a package. QuickBooks-rail tests set
`PACKAGING_PROVIDER=quickbooks`; the Stripe rail is
`scripts/test-stripe-billing.js` on `scripts/_lib/stripe-double.js`.
Runbook and what is not built (autopay, instant refund events, tax):
`docs/PAYMENTS-STRIPE.md`. Where a deployment stands is read from OUTSIDE,
with no credentials: `npm run check:production` (`scripts/check-production.js`,
`scripts/tests/tcheckproduction.js`) reads the rail off `/api/offerings`
(`signup.payWith`), the seeded book against the code's `VERSION`, that the
billing routes are deployed and guarded, and that the billing pages served
hash to the tree; `--expect-stripe` is the go-live check (2026-09-28).

Billing review rules (2026-09-27, adversarial review of both rails; each is
pinned by a test that fails without it): a reversed cycle is superseded by
a LATER cycle paid in full, and any paid invoice (cycle or add-on) that is
reversed tells a person once; reconcile READS an invoice issued under an
earlier price book (only issuing needs the current `VERSION`), pages the
runner by document id, and keeps a newer verdict over a stale read; the
runner (`scope()`) bills when either provider is open and live when either
is live, and `packagedLive` follows the workspace's own provider; under
`PACKAGING_LIVE=true` a test key is closed, never a sandbox, and a Stripe
test-mode grant is never honoured. A cancel never leaves a second payable
invoice beside the first: on Stripe it voids the invoice; on QuickBooks the
same request the same day revives the cancelled change or add-on on its
invoice and another id is refused while that invoice is open. A paid
change or add-on on the billing day waits for the renewal. A package binds
only its OWN Stripe customer (`legacyStripeCustomerId` keeps the tier's),
the webhook's tier path never writes to a packaged workspace (it flags an
old subscription still charging), and a paid package invoice with no OMEGA
record is answered 500 and flagged, never absorbed. A partial refund stays
paid with a review; a dispute is decided by its outcome (lost reverses).

Plan & billing's Payment method is **linked to Stripe** (2026-09-27, Tommy:
"This payment method should be linked to the stripe payment system we built
with quickbooks. Stripe collects and takes the payment"): `POST
/api/stripe-customer` on `api/_lib/stripe-customer.js` is the ONE door for
a workspace's card and, for a plan billed outside the engine (not
`paymentProvider: 'quickbooks'`), the amount ClearSky set as due. Add a card
links the legacy tier's own `stripeCustomerId` once (a Stripe TEST key
only for a `packagingSandbox` workspace, because the one database is
production's; a binding made in the other mode is never overwritten) and
opens the portal's add-a-payment-method flow, back to `/workspace#billing`;
the card is read back from Stripe, never stored. What you owe on a legacy
plan is the TIER (ClearSky's `amountDue`, or the invoice Stripe already
holds open for it: hand-made, or the one Pay with Stripe made) beside the
MODULES bought by card (the engine's unpaid add-on records); an invoice the
engine made on Stripe (`/api/stripe-invoices` `omega`) is judged by its own
record, never by Stripe's status, never listed twice, and never stands in
for the tier, and `pay` never mistakes it for the plan's invoice (Concord,
2026-09-28: a withdrawn $500 opt-in read as what was owed and the $1,299
plan vanished; a purchase withdrawn before anything was paid is not
history). Pay $X with Stripe is one
`send_invoice` invoice per due date and amount (`metadata.omegaDue`),
recorded once by the webhook (answered before the tier path) or I've paid;
`subscriptionDue` stays ClearSky's. A package keeps the engine's rules.
An owner or admin of an ACTIVE client needs no verified email here either
(`admin.clientAdmin`, as on `plan-change`). Stripe → QuickBooks is the Connect to Stripe app, never OMEGA (that would
book it twice). `scripts/test-stripe-customer.js`.

**A negotiated tier price** (2026-09-28, Tommy: "the cost of the account
should then reflect in the page in my admin console but i can override it
if they are on a tier otherwise they pay for what they add"): staff may set a
plan tier's (Field, Pro) monthly price by hand, with a reason, on the Package
panel — `priceOverride: { plan, amountCents, listCents, reason, by, at }` on
`billing/current`, written only by approve/activate (`tenant-package`,
`tenant-approve`, staff) and cleared by an activation without one. In
`subscription-pricing.js quote()` it replaces THAT tier's list price and
nothing else: Omega Logic, extra logins, the credit and the floor stay as the
book has them (they pay for what they add); Lite + modules is never
overridden; on any other plan it does not apply; under `plan: 'auto'` the
tier competes at its negotiated price. Every re-quote reads it off the RECORD
(`Policy.invoice` for the first invoice and each renewal, `displayAfter`,
`plan-change` quote/apply/summary, a customer's own `package-catalog` quote);
a customer body never names one (`package-catalog` accepts it from staff
only; `plan-change` refuses the field). The plan line reads "Field
(negotiated)" and keeps `listCents`; the account page's Payment card and the
panel's standing strip say who set it and when. A legacy plan's terms
(Amount due, Next payment…) already are its override. Held by
`scripts/test-subscription-pricing.js`, `test-package-activation.js`,
`test-plan-change.js`, `test-package-catalog-api.js`.

Module display names are Omega-branded (2026-09-27): `lite` reads Omega
Design, the Logic parts Logic Office/Plant/Purchasing/Logistics/Customer App;
`name`, `shelfLabel` (Core · Add-on · Plus · Advanced · By the piece · Omega
Logic) and `mark` (the card letter) live ONLY in `api/_lib/modules.js`, and
every page reads them off the record — never a page's own shelf map. Keys and
plan names (Lite + modules, Field, Pro) are unchanged; the table is in
`docs/VALUE-LADDER-PACKAGING.md`.

Packaged editor presentation uses the server catalog through OmegaCaps.
**Bought = visible** (2026-09-27): under a package the package is the only
thing that hides a tool. The project type (OmegaWorkspaces) puts its tools
and guided build first and hides nothing; "All tools" and the per-user
toggle are retired; Designer/Pro and the retired Compute mode do not apply
(the editor is always the full owned ribbon, a saved Designer choice is not
applied, and the legacy choice comes back if the package goes). The plan is
re-read in place (`OmegaCaps.refresh`) when the window regains focus, every
ten minutes and at `accessUntil`, so what is paid for opens and what lapses
closes without a reload; The Ladder has "I've paid" (reconcile-now) and
Show me, and the editor shows the server's billing notice. A LEGACY
workspace's modules tell the truth: `OmegaWorkspaceHub.moduleState` measures
a module by its standalone tools AND what the editor opens of it
(`api/_lib/modules.js` `legacyGates`, read off the real editor by
`scripts/render-legacy-gates.js`, asked of the editor's own ladder through
`OmegaWorkspaceHub.legacyCtx` on `OmegaCaps.canWith` / `capsFor`: the ONE
legacy rule, below); no legacy access changes. One legacy
narrowing, the owner's call (2026-09-27): Search tools (Ctrl+K) and Ask
Jarvis run only what `OmegaCaps.allowedElement` allows, which on a legacy
plan is every `data-cap` from the tab in to the command (a tier gates whole
tabs), and Jarvis names and opens only `OmegaCaps.tabOpen` tabs
(`render-legacy-gates.js`). So nothing is stranded behind a hidden tab,
Omega Design's drawing tool Move System lives on Draw on every plan, where
a package puts it: `LITE` in the Compute tab's mover, held to the catalog by
`scripts/tests/tlegacygates.js`. **Trace Boundary and Fence & Tie are Omega
Compute's** (2026-10-13, Tommy: "trace boundary and fence & tie is in the
draw panel but is made for the compute that should be moved"): `IDS.compute`
in `api/_lib/modules.js`, on the Compute tab's Site and Design groups on
every plan, behind the tab's `compute` gate on a legacy tier, and the
"Draw Site Area" and second Fence & Tie twins the tab once carried are gone
(`render-legacy-gates.js`, `tlegacygates.js`).
Omega Storefront (`whitelabel`, no tools, no editor commands) is held where
the public storefront's own gate opens it, never on the tier:
`api/_lib/storefront.js` `storefrontEntitled`, which `api/_lib/embed.js`
asks (a `toolOverrides` switch either
way, else the `whitelabel` add-on or the staff-written `whiteLabel.enabled`
on the tenant record); `OmegaWorkspaceHub.storefront` is its twin, run case
for case against it by `scripts/tests/tworkspacehub.js`.
**Opt in where the plan stops** (Tommy, 2026-09-27: "if there is something
that they don't have, it shouldn't be blank on the panel. It should say opt
in and then allow them to add that as a purchase ... linked to the module
... linked to the payment ... updates their bill"). A ribbon tab the plan
opens nothing on, where a module for sale has commands, is never removed
and never an empty ribbon: `OmegaCaps` marks it `data-optin="<modules>"`
in the strip AND the phone's tab menu (the page's own module first, by the
same `owners()` rule that hides; `markTabs` legacy, `layout()` packaged),
and `OmegaPackageMenu.optIn()` shows those modules, the server's price and
**Opt in** in its place. Opt in is the one purchase each plan already has:
a package opens The Ladder on the module (plan-change quote/apply, on when
paid); a legacy plan buys it as an add-on (`addOnDialog` →
`addOnControl`: addon-quote, addon-buy, QuickBooks' card page, I've paid;
monthly on its own invoice beside the plan). Paid, the plan is re-read
(`OmegaCaps.refresh`) and the tab fills; a member is told who to ask
(`GET /api/plan-change` `canManage`). The mark is an offer, never access:
the tab's commands stay shut and `tabOpen` still refuses it. A shut tab
with nothing for sale leaves the phone menu too (`data-tab-shut`); a
product mode (bess-lite) or Designer still hides a tab. Held by
`render-legacy-gates.js` (every tier, a bought add-on, a 390px phone) and
the packaged render checks.
The shared omega-package-menu.js renders catalog features and server-formatted
prices. Staff package previews are read-only server projections, never tenant
impersonation or billing edits. Legacy layout modes apply to unpackaged records.

## Self-serve signup (policy decided 2026-09-06)

Hub host `app.clearskyomega.com` serves `/start.html`. Sign in → if
`omega_orgs/{emailDomain}` exists, route to its hostname (colleagues
auto-join as `member`); else the form → `POST /api/tenant-signup` creates
the tenant `status: 'pending'` with a signup trial capped in code at 14 days.
The Phase 0 cap applies only to new signups; existing trial dates are preserved.
Packaging Phase 4 moves the one organization trial to approval, with first
billing at trial end (see `docs/PACKAGING-ROADMAP.md` §10). Work email only —
public providers in `api/_lib/public-domains.js` are refused. ClearSky
approves via `POST /api/tenant-approve` (master console button). A pending
tenant's users see a "being set up" screen from `omega-tenant.js`. Never
let a browser create `omega_orgs` directly.

Launch hardening (2026-09-26): **where a person is sent is ONE rule**,
`api/_lib/kit.js` `home(org, { wildcard })`: an attached hostname, else the
open host `silmarillion.clearskyomega.com`, and a `<slug>.clearskyomega.com`
host only under `TENANT_WILDCARD_LIVE=true`, because no wildcard record
exists; the slug host is only reserved on the record. `/start` runs the
hub routing on every host and never leaves the origin outside a hub. The
billing engine's own bookkeeping never cuts access: a reconcile error only
flags `reconciliationRequired` (401/403/429 and the guard are retried), the
live runner finds tenants by `packagedLive` and runs hourly, a paid
invoice mails the tenant (`paid`) and ClearSky (`paidAlert`), the driver
refuses to invoice while QuickBooks' custom transaction numbers are off.
`SUPPORT_EMAIL` (mail.js) and its literal twin in `omega-tenant.js` are the
only support address; csebuilders.com is never written again. See
`docs/PACKAGING-PHASE-10A-VALIDATION.md` (Launch hardening).

## Tenant resolution order (omega-brand.js)

1. Firestore `tenants/{orgId}` matched by hostname → `domains[]`
2. `window.CLEARSKY_CONFIG.tenant` from `/config.js` (legacy fallback)
3. Email-domain derivation on sign-in (zero-config)
Legacy `config.js` fallback stays until every tenant is migrated.

## Verticals

| key         | label                          | examples          |
|-------------|--------------------------------|-------------------|
| oem         | OEM & technology channel       | Fenecon, Joules   |
| developer   | Developers, owners & capital   | Walters, NextNRG  |
| epc         | EPC & engineering services     | CIR               |
| installer   | Installers & sales channel     | SunESol, Concord  |

New accounts boot with `verticals/{v}.defaultWidgets` (4–6 max). Users add
more from the palette; tenant admin can set an org-level default layout.

## Partner routing

- Placing a SKU with `vendorOrgId` in a project writes an `opportunity`
  with anonymised `public{}` only.
- "Request for Quote" in the BOM tool writes one `rfq`; recipients =
  every vendor with a SKU in the BOM (their lines only) + tenants with
  `receivesFullBom` (whole BOM).
- Identity is revealed only when the customer accepts a quote.
- Notifications via `api/notify.js` on write.

## White label

`omega-whitelabel.js` owns ONE question: what is the platform called here, and
what carries its mark? It wraps `OmegaBrand.platformName` and loads directly
after `omega-tenant.js`. A `whiteLabel` block on `omega_orgs/{orgId}` drives
it; `api/_lib/whitelabel.js` is the ONE allowlist of keys that may cross into
world-readable `tenant_public` (the login page has to paint before there is a
user). Do not add a second copy of that list — see what three copies of
`orgAlias()` already cost.

- `whiteLabel` is **staff-written**. It decides whether our name appears on a
  product we operate, which is a contract line item, not a tenant preference.
  `attribution` defaults to `'powered-by'` so removing our name is always a
  decision somebody made.
- `/embed/` is served to the PUBLIC with no token. Its gate is a publishable
  key plus an origin allowlist — **accounting and hygiene, not a security
  boundary.** What holds instead: nothing confidential is reachable, pricing
  and sizing are server-side and return results never inputs, an order is a
  request with `status` pinned to `new` that a human confirms, and there are
  rate limits. Read the header of `api/_lib/embed.js` before changing any of
  it.
- The site study (`api/embed-layout.js` + `_lib/site-fit.js`) is the one
  public call that COSTS MONEY — `api/parcel.js` reaches metered Regrid. It is
  gated on a named lead (an enquiry receipt), capped per org per day in a
  transaction, and a cache hit never spends the allowance. It is NOT
  `api/site-plan.js` and must not become it: that one demands a surveyed
  parcel and a confirmed service wall and would return `needs_input` to every
  visitor. A parcel record's owner name and APN are never echoed to the
  public page.
- A tenant's cost basis (`storefront.capexPerKwh`/`capexPerKw`) must NEVER be
  in the repo. `scripts/seed-omega-orgs.js` throws if a `tenant.json` carries
  either.
- A tenant's product list is imported with `scripts/import-products.js` from a
  CSV (`docs/product-list-template.csv` is the sheet to send them). It refuses
  a cost-basis column outright, converts `dimUnits` (datasheets print mm) and
  refuses an implausible footprint rather than drawing it, and REPORTS blank
  integration flags instead of taking them as "external".
- **ONE product list per tenant**: `omega_orgs/{org}/storefront/config.products`
  feeds the public storefront, the site study's footprints AND the editor's
  BESS Guided Build (`omega-bess-products.js` merges it into `BESS_CATALOG`).
  Its ENGINEERING fields — `inverter`, `transformer`, `disconnect`,
  `usableKwh`, `integrates{}` — are read only by the signed-in product;
  `api/embed-config.js` builds the public response key by key, which is the
  only thing keeping them private. Never replace that with a spread.
  The merge is ADDITIVE and namespaced by org: a saved project references a
  catalogue key, so a shipped entry is never removed or overwritten.
  - A row may be `kind: 'component'` — what a product is MADE OF, with a
    `bom[]` on any product or component (`api/_lib/materials.js`). It is
    never published, drawn, picked or ordered; every one of those surfaces
    drops the kind by name. The materials plan (`api/logic-materials.js`)
    explodes open demand through the bills and nets it against stock counts
    held under `fulfillment/`, which is closed to browsers; purchase orders
    (`purchase_orders/`, equally closed) move quantity on-order → on-hand
    through the same audited endpoint. A buy price lives ONLY in
    `fulfillment/suppliers` (supplier records + per-part prices, entered by
    the tenant's office through that endpoint): never in the catalog, never
    in a CSV — `import-products.js` refuses the column in both sheets — and
    never in a public projection.
- `orders` is read from Firestore and written ONLY through `api/orders.js`:
  "only ClearSky may price, but the tenant may always cancel their own" is a
  commercial arrangement and does not belong in a rules file.

- **The storefront is the taste; the designer is the next sale.** Size, site
  study and product order are open to anybody. The EDITOR is not:
  `omega-editor-gate.js` requires a signed-in user of an ACTIVE tenant, and
  the storefront only PITCHES the designer (a lead in the same `orders` queue,
  marked `interest:'platform'`). Do not add a public link into `/editor`.
- That gate **fails OPEN on a missing `omega_orgs` record**, exactly as
  `tenantActive()` does in the rules and for the same reason — every legacy
  tenant has no record until the seed runs. Only an explicit
  pending/suspended/cancelled, or `toolOverrides.editor === false`, refuses.
  Getting this backwards locks out every paying customer.
- The gate is a COMMERCIAL control, not the security boundary;
  `firestore.rules` already scopes every project read and write by orgId.
- `omega-storefront-handoff.js` still pre-configures the designer from
  `/editor?k=&sku=&qty=&addr=` for somebody who HAS an account. The gate
  decides, not the link.
- `editor.html` gets its white label from `OmegaWhiteLabel.hydrate()`, which
  reads `omega_orgs/{org}` directly. It deliberately does NOT load
  `omega-tenant.js`: that would bring the hostname lock to a page that
  currently boots anywhere. The lock is a real control and a SEPARATE,
  separately-tested change. hydrate() adds branding and removes nothing.

- `?wlpreview=<orgId>` paints a signed-in page as one tenant, for staff only.
  It exists because `orgId` IS the email domain, so nobody here has an account
  that resolves to a customer's workspace and a white label was otherwise
  unviewable by the people who sold it. **It changes the paint and never the
  scope** — `hydrate()` pins `CLEARSKY_CONFIG.tenant.orgId` to the signed-in
  org and copies only presentation keys off the previewed record. The gate is
  Firestore (`isAdmin()` on `omega_orgs/{other}`), not the JavaScript. Not
  sticky: URL only, with a banner. `scripts/test-wl-preview.js` mutation-tests
  the one line that would turn it into impersonation.
- `whitelabel-setup.html` is the staff last mile: it turns `tenants/<slug>/`
  into a live storefront from the browser, using only writes the rules already
  grant a verified `@clearsky-usa.com` token. It does NOT write `tenant_public` — that
  needs the one allowlist in `api/_lib/whitelabel.js` and stays with
  `scripts/seed-omega-orgs.js`, which remains canonical for a bulk seed and
  for rotating, re-scoping or disabling an embed key.
- **The second sale is a TWO-TOOL PRODUCT, not the whole editor.** What Clean
  Cell resells is Site Map (`editor`) + Grid Atlas (`gridatlas`), white-labelled
  and reached from their own site. That is `billing/current.toolAccess =
  ['editor','gridatlas']` — an allowlist that wins over the tier, the addons,
  `toolOverrides`, `requiredTools` and `unlockedTools`. No new gating code: the
  master console has written this field for a while.
  - `omega-tenant.js` read only `members/{uid}.toolAccess`, so the org-level
    allowlist held on `index.html` (which carries its own copy of the merge)
    and nowhere else — a colleague who auto-joined got all 41 tools. It now
    reads both and **intersects**: a member list may narrow the product, never
    widen past what the org bought (`members/*` is tenant-admin-writable).
  - **Absent ≠ empty.** `null` means "whatever the plan includes"; a present
    array is authoritative at any length, including `[]` = nothing. That is
    what `api/fiber-screen.js`, `api/compute-lease.js` and `effectiveTools()`
    already did; `omega-tools.js` was the outlier and showed a tile that the
    endpoint then refused with a 403.
  - `scripts/tests/ttoolaccess.js` asserts the product against the REAL
    `OMEGATools.catalog()`, so tool 43 cannot quietly join it.
- One product list, one mapping. `scripts/import-products.js` converts a
  manufacturer's CSV and is the ONLY place the column names, the unit
  conversion (datasheets print mm) and the footprint sanity check live. Its
  `--out` artifact, `tenants/<slug>/products.json`, is what the setup page and
  the local preview read — so no second parser exists in a browser.

Design and the honest list of what is NOT built: `docs/WHITE-LABEL.md`.
Demo runbook for the Clean Cell account: `docs/DEMO-CLEANCELL.md`.

## Omega Logic — the office and the plant

The manual for the people who use it: `docs/OMEGA-LOGIC-MANUAL.md`. Keep it
current when a screen changes; its last section is the honest list of what
is not built.

- **One front door, no company in the address.** You sign in to Omega Logic
  (like QuickBooks), then open your company: `/office/app` on a phone (short
  address `/logic`) and `/omega-logic` on a computer both open on
  `omega-logic-signin.js` (Google or email + password, as on the dashboard;
  the phone app passes `linkUrl` and offers a sign-in link by email first, as
  the app guide shows), and `api/logic-workspaces.js` lists where this person
  may go — judged by
  the SAME `logic-access.authorize` every office endpoint runs (their email
  domain's workspace, an `org_members` grant; the ClearSky owner sees all).
  One company: straight in; several: pick; none: said plainly. A person
  whose own workspace is open but holds no Omega Logic is told it is not on
  the plan (`reason: 'notOnPlan'`). An owner or administrator gets *Add Omega
  Logic to your plan*, which opens the Modules card `/workspace#module-logic-office`
  (the one Opt-in). Anyone else is told to ask them. A closed or lapsed
  workspace still says to contact ClearSky (2026-10-17). The phone
  remembers the choice and forgets it on sign-out; `?org=` in an old link
  only preselects. `/office/app.webmanifest` is the one office manifest.
  An app installed on an iPhone home screen signs in THROUGH ITS OWN HOST
  (the `/__/auth` proxy in vercel.json), and on silmarillion — whose
  handler IS registered with Google — so does every Omega Logic sign-in,
  installed or not: `config.js` decides that, because
  `omega-tenant.js` starts Firebase the moment it loads and the first start
  fixes the auth domain. Google needs `https://<host>/__/auth/handler` on
  the OAuth client's redirect URIs; `api/auth-check.js` asks Google whether
  it has it, and until it does the installed app offers email and password
  (no emailed link: that opens Safari) instead of Google's error page.
  The phone header is the guide's: Omega Logic over "Company · email"
  (the email ellipsizes), Switch as a small link on that line for someone
  with more than one company, a round ↻ and a Sign out pill — it fits a
  360px phone (`check:pages` office-app-header).
- **One chrome.** `OmegaLogicTheme.chrome()` in `omega-logic-theme.js` paints
  the header (name · who · Sign out) and the left menu on EVERY office page.
  The menu is the hub: eight places named as the hex hub names them (Today,
  Sales, Customers, Plant, Deliver, Stock, Money, Setup). The place you are
  in shows its pages, and a caret opens any other. A page never builds its own menu; it calls
  `chrome({org, current, owner, brand, who, local})` after its API response.
  Website, installation and the URL generator are ClearSky's and show only
  for a ClearSky owner (`ownerFlag` remembers the answer for pages whose
  endpoint does not say; showing a link is never access).
- **One path for every order** (2026-10-17, Tommy: "really clean up omega
  logic and make it less complicated all streamlined just like we did with"
  Omega Prime). Price → Deposit → Build → Final payment → Ship → Deliver →
  On site → Complete is `api/_lib/office-stage.js path()`, the ONE rule. It
  gives the step, the verdict and the one next action with whose it is,
  built on `stageOf`/`actions` (D1 unchanged), the invoices, the delivery
  legs and the units' custody (On site = every shipping unit bound to a
  site). `api/logic-office.js` sends it on every order with `path` and
  `pipeline`. The desktop home (`omega-logic.html`) is three views under the
  bar: Today (`What needs you`, Start here first), Orders (`#orders`, the
  guided order: bar, verdict, the one control, More about this order) and
  Numbers (`#cash`); ClearSky's forms are `#clearsky`. The office app draws
  the same bar and an inline guide, and opens `?org=&order=` links (Omega
  Prime's Omega Logic button). The guide (`OmegaLogicTheme.guide`) never
  offers a button the server refuses: someone else's step says whose.
  Price, accept and ship stay on the desktop. `scripts/test-office-stage.js`
  holds the rule.
- **Stations do the work.** A BOM line may carry `station` (routing key) and
  `step`; the routing may carry `checks[]` per operation. `api/_lib/plant-work.js`
  (pure) turns those into the steps a bench shows for a unit, `judgeScan`
  refuses the NEXT bench while any step is open, and `api/mes-scan.js`
  `issue` / `step-done` take the part off `fulfillment/materials`, onto the
  unit (`work{}`) and the works order (`issued{}`), idempotent by scanId. The
  materials plan nets `issued` and `readyCounts`. A station record with
  `station:'*'` is a ROAMING phone: the operator names the bench per scan
  and every scan records both.
- **The map is derived.** `api/_lib/plant-stats.js` reads `startedAt`,
  `done{}` and `arrivedAt` off unit records. No second log, no invented
  numbers: a station with under three timed units has no time.
- **A customer writes exactly one thing onto an order:** `requests[]`, via
  `api/my-orders.js` POST. The office answers with `logic-office`
  `request-resolve`. The change itself goes through the control that owns
  it. Warranty on the portal is DERIVED (product `warrantyYears` × ship
  date), not stored.
- **Many POs at once** go through `api/po-intake.js` `submit-many`, the same
  order shape the one-at-a-time convert writes; an existing PO number is
  skipped and named, never overwritten.
- **Assigning a finished unit** to an order is `api/logic-plant.js`
  `allocate`: the whole assembly moves, the works order builds one fewer.
- **Three phone apps, one pattern, one manifest endpoint.** `plant/app`
  (the builders), `office/app` (the office) and `portals/customer/app` (the
  buyer, Editor Lite first) are each one installable page with a bottom tab
  bar, a shell service worker scoped to its own path (network first; `/api/`
  never cached), and a manifest from `api/app-manifest.js?org=&app=` built
  per app. **Omega Logic is ClearSky's product and a tenant is a workspace
  in it** (QuickBooks is the app; the company is what you sign into): the
  office app (the Omega Logic app) and the plant app always wear ClearSky's
  name, colours and icon (`icons/omega-logic.svg` →
  `scripts/make-omega-logic-icons.js`), with the workspace name shown
  inside, and so does the desktop office header (`chrome()`; the brand
  helper's `workspace`). Only the CUSTOMER app wears the tenant's name, ink
  and `appIcon.customer` (validated paths under `/tenants/<slug>/icons/`;
  OMEGA icons as the fallback): it is what the tenant's own customers use,
  one install per supplier (manifest id carries the org), and it prints the
  contract's "Powered by …" line (`api/_lib/whitelabel.js` `attributionLine`,
  the server twin of `omega-whitelabel.js` `attribution()`). Office pages mark
  their header `data-product-name`, which `OmegaLogicTheme.apply()` never
  touches; only customer pages use `data-brand-name`. The office does not
  wear the tenant's colours; those are for its customers' surfaces. A
  tenant's icon set lives in its folder and its `tenant.json`
  (`scripts/make-tenant-icons.js <slug>` renders every `<app>-icon.svg`);
  the seed copies `appIcon` onto the record. Never a script URL in a
  manifest. The customer app loads NO `omega-tenant.js`, like the portal
  and for the same reason. The apps add no endpoint of their own: pricing,
  acceptance, shipment and wires stay on the desktop.
- **The sandboxes are a build output.** `app-sandbox/` is the four pages
  (three apps and the bench) with `sandbox.js` in place of Firebase and
  `/api/`: `scripts/_lib/logic-fixtures.js` (ONE sample tenant; also what
  `check:pages` renders against) and `scripts/_lib/app-sandbox-shim.js`,
  bundled with the pure libraries by `scripts/build-app-sandbox.js`, which
  asserts every rewrite. Never edit the folder; `npm run build:sandbox`
  and `scripts/tests/tappsandbox.js` fails `npm test` when it is stale.
  Nothing in it is real and nothing in it reaches the network.
- **PO loads, one sheet, one parser.** `omega-po-bulk.js` is the ONLY
  parser of the pasted PO sheet (PO inbox, office app, customer app);
  `api/po-intake.js` `submit-many` takes what it returns from the office
  (any company, a named billing contact, 200/day) and from a customer login
  (its own company, the caller as billing contact, 50/day,
  `poIntake.source: 'customer-bulk'`). Both doors create the same order
  awaiting pricing; neither accepts or charges.
- **Custody is built ON the unit record, not beside it.** Where a shipped
  unit is, which end site it is bound to and what warranty or SLA that binds
  is `plant_units/{org__serial}.custody{}` plus an append-only
  `custody_events/` subcollection; sites are `omega_orgs/{org}/sites/`;
  coverage templates are `coverage[]` on the catalog product (with
  `warrantyYears` as the default) and a unit's coverage is DERIVED at read
  time, never stored — `pending` until the unit is bound to a site.
  `api/_lib/custody.js` is the ONE status machine, coverage engine, CSV
  mapper and receiving reconciliation; `api/logic-custody.js` (office) and
  `api/my-sites.js` (customer, verified email) only read and write through
  it, and the logistics ledger and the workflow's ship step record ship,
  deliver and receive through the same `apply`. Every custody path is
  Admin-SDK-only in the rules. `ship` is never recorded from the custody
  page: the load is the record of what left. The customer DECLARES where a
  unit went (`declaredBy: 'customer'`, or a `destination` named before it
  arrives) and the office CONFIRMS (`confirm`); coverage binds on the
  declaration, confirmation is the office's check and never a gate on the
  warranty. `logic-register.html` is the spreadsheet view of all of it
  (`registerRow()` / `REGISTER_COLUMNS` in the library, `?view=register`):
  a cell edit is either a `detail` (reseller, end customer, installer,
  notes — links, never moves) or a move through the same `judge`/`apply`.
  A PO's list of sites (pasted or uploaded, on the customer portal and app
  and the office's *Many sites at once*) is read, matched by address and
  spread by the pure `parseSiteList` / `matchSites` / `spread` in the
  library, and written only as sites plus one `destination()` per unit by
  the four list actions on `api/my-sites.js` and `api/logic-custody.js` —
  the server recomputes the plan, the preview is the confirmation.
  **A bought-in unit's warranty is the maker's, recorded on the unit**
  (2026-10-17, Tommy approved the design: owners and administrators only,
  the maker's word required): a battery the workspace buys in and has not
  published (Omega Prime's `procure`; `custody.boughtIn(order, sku)` is the
  ONE test, prime-order's own, so a `{reference:true}` line alone is a
  maker's own unpublished unit, never bought in; `boughtInUnit` lets an RMA
  replacement off another order through the unit it replaced) has no
  catalog template, and publishing it would put it on the public
  storefront. The office's
  owner or administrator records `custody.makerWarranty` (terms, the
  maker's HTTPS document or confirmation, who and when; never a status) on
  the passport through `api/logic-custody.js` `maker-warranty`
  (`custody.makerWarranty`, one unit or `scope: 'order'`, a custody event
  each, one audit row); `templatesOf(product, unit)` reads it as one more
  template (id `maker`) after the catalog's, so every coverage reader, Omega
  Teleios included, sees it with no reader of its own; `replace` carries it
  to the replacement. The customer sees the warranty and its document,
  never the maker's confirmation.
  Design and what is not built: `docs/LOGISTICS-CUSTODY.md`.
- **An order's freight plan is DERIVED, and Accept plans through the
  ledger's own planner.** `api/_lib/freight.js` (pure, ES5, bundled) reads
  the units' sites (`custody.siteId`, else `plannedSiteId`), groups them into
  lanes by ONE fixed state→region map (lane keys are words, never a state
  code: they are in the load ids a carrier reads), orders stops nearest-first
  from the ship-from (`fulfillment/config.freight.origin`, straight-line
  miles) and
  builds the master list and the carrier's quote request — the ONLY place
  their columns live; the carrier's sheet carries no customer, PO or price.
  Quotes are `omega_orgs/{org}/freight_quotes/` (closed in the rules, never
  on the order a member may read), append-only: amounts never change, only
  status; a lane's key covers each site's ADDRESS, so a corrected address
  makes a price stale and Accept refuses it. "Ready" is the pickup gate's
  (`logic-policy.ready`, components included), and a blank load id is
  `F.nextLoadId` — the one rule the Accept step previews. `freight-accept`
  calls `L.planLeg` (`api/_lib/order-lifecycle.js`)
  once per stop in one transaction — the SAME function the `plan` action
  calls — so a lane is one leg per stop; a leg carries the quote id, never
  the amount. Catalog shipping fields (`weightLb`, `heightFt`,
  `freightClass`, `stackable`, `handlingNote`) have ONE validator,
  `api/_lib/shipping-fields.js`; a missing one reads "not on file", never a
  guess, and none is ever public. Office admins only (the ledger's gate).
  Design and what is not built: `docs/LOGISTICS-CUSTODY.md` (*Freight plan*).
- **A customer is an ACCOUNT with people on it**, not an email. Each
  workspace's customers are `omega_orgs/{org}/customers/{id}` with
  `users/{email}` and the `customer_index` pointer; `api/_lib/buyer-accounts.js`
  is the ONE reader of an account's orders (`accountOrders`: its customerId,
  or billed to one of the people it ADMITTED (`B.admitted`) — never an order stamped for another
  account) and the ONE writer of people (`addUser`, `setUser`, `joinRequest`).
  Every active person on an account sees the account's orders, POs, sites and
  units. `customers.domain` is only what the office typed; a first sign-in
  from it joins as `pending` until the owner or the office approves or
  declines; only an owner of an office-verified company adds colleagues, at
  that domain; a new order is stamped only for an admitted person
  (`B.stampableAccount`); nobody is deleted and nobody removes an account's
  last active owner. The office's Customer hub
  (`api/buyers.js ?customerId=`, the Omega Logic app's Customers tab,
  `portals/customer/admin.html`) opens the ACCOUNT. Custody and QuickBooks
  follow the account too. Design and what is not built:
  `docs/CUSTOMER-PORTAL.md` §2.
- **Two ways an order is billed.** `fulfillment/config.accounting` is
  `'quickbooks'` (ClearSky invoices from its QuickBooks, fee added, payments
  reconciled there) or `'tenant'` (the OEM invoices on its own paper: the
  office records `invoice-issued` and `payment-received` on the order via
  `logic-workflow.issueInvoice/recordPayment`, no fee on the customer total,
  no QuickBooks; release, ready and ship follow from the recorded payment).
  `scripts/intake-order.js` runs one order from the paperwork through the
  real endpoint code (dry run on the double, `--apply` live); the order file
  is never committed (`docs/order-intake-template.json` is the shape).
- **Where everything lives is ONE list**: `api/_lib/kit.js` (apps, pages,
  sandboxes, PDF guides, per audience, with the address for a workspace).
  `logic-kit.html` + `api/logic-kit.js` (owner-only) show it per subscriber
  with a ready message and log each send under `omega_orgs/{org}/kit_sends`
  (Admin-SDK-only). Jarvis reads `/api/logic-kit?org=`. The guides are
  built by `scripts/guides/build.js` into `/guides/*.pdf` (served; `docs/`
  is not) from screenshots `scripts/guides/shots.js` takes of the sandboxes
  (tenant names neutralised: a public PDF names no tenant); the office's is
  `guides/Omega-Logic-App.pdf`. Add an app there, not in a page.
- **A release that changes a screen retakes the guides.** `shots.js`
  records, per screenshot, the sha256 of every page file the shot loaded
  (`shots/manifest.json` `sources`; a sandbox page counts as its source
  page, and the sandbox runtime as `app-sandbox/sandbox.js`, so a change
  in a library that works out what a screen shows counts too); `build.js`
  records which screenshots, guide words and builder each PDF was made
  from (`scripts/guides/built.json`) and leaves a PDF whose inputs did not
  change as it is (`--force` rebuilds). `scripts/tests/tguides.js` (in `npm test`)
  fails when a photographed page changed since its shot, or a PDF was not
  rebuilt from the current shots. The fix is `npm run guides` (shots, then
  build) and committing `scripts/guides/`, `guides/`; never an edit to the
  manifest or `built.json`. A new screen gets a shot and a line in the guide
  that teaches it.
- **ClearSky commissions and controls Logic subscribers from
  `/logic-admin.html`** (`api/logic-admin.js`, owner-only through
  `logic-access.requireOwner`). It owns only what no other endpoint did —
  the structural tenant fields, storefront copy and cost basis,
  commissioning, members, the hand-over export — and the page posts billing,
  status and white label to `tenant-billing`, `tenant-approve` and
  `tenant-branding` so each allowlist stays in its one file.
  `api/_lib/whitelabel.js` now also holds `publicRecord()`, the ONE builder
  of a `tenant_public` document; every mirror uses it. Every admin write
  lands in `omega_orgs/{org}/admin_audit` with what changed and what it was.
  Tests: `scripts/test-logic-admin.js` on the shared
  `scripts/_lib/firestore-double.js`.
- **Price and accept follow who bills (D1).** A workspace's owner or an
  administrator (an active `omega_orgs/{org}/members` owner|admin) approves
  the price of, and accepts, an order the workspace bills itself
  (`fulfillment/config.accounting === 'tenant'`, or the order's own billing
  once priced: `office-stage.billingOf`); ClearSky, the logic-access owner,
  prices whatever goes through its QuickBooks and may act on any order.
  `logic-access.requirePricer` is the gate inside the workflow's `price`
  and `accept`; `office-stage.actions()` gives each order `can{price,accept}`
  and `waitingOn`, which the desktop pane, the app, Today and the Sales hub
  follow (an order waiting on someone else is listed and named, never
  counted). Each price and acceptance keeps who and when
  (`logic.pricedBy` / `acceptedBy`, the event history). Shipment and wires
  stay ClearSky's.
- **A workspace runs its own Team (D2).** `api/_lib/logic-members.js`
  `change()` is the ONE writer of `omega_orgs/{org}/members`:
  `logic-team.html` → `api/logic-team.js` (the tenant's owner or admin),
  `api/logic-admin.js` (ClearSky) and `api/set-role.js` all go through it.
  An admin never makes or touches an owner; the last active owner is never
  disabled or demoted (re-read inside the transaction); nobody is deleted;
  every change is an `admin_audit` row with who, was and now. A person
  outside the workspace's domain needs an existing `org_members` grant —
  Team never writes one. The rules let a browser write a member record only
  to join as a member or change its own name (ClearSky staff aside), and `tenantReader()` keeps a disabled
  member (or an unverified email) out of orders and plant records.
- **A test result by hand goes through the rig's gate (D3).** When the EOL
  rig cannot post, an owner or administrator records Pass or Fail with a
  note (5+ characters) on the Plant app's unit or the serial record:
  `api/mes-test-result.js` `manual: true` runs the same `record()` and
  `plant.judgeMachineResult` as the rig, which now takes the open steps, so
  no pass, machine or manual, skips a step still open (PLANT-03). It is
  stored on `unit.test` and in `plant_scans` with `source: 'manual'`, by,
  at and the note, audited as `plant-manual-test`; a fail holds the unit.
  The rig stays the normal way, and a rig token may not use a `manual_`
  scan id.
- **The ecosystem is one map**: `docs/OMEGA-LOGIC-ECOSYSTEM.md` (who uses
  which app, the hubs, the API contracts, what is not built). Both apps and
  both desktops open on the HEX HUB (`omega-hexhub.js`, `OmegaHexHub.render`;
  items[0] is the centre): the office's Today ringed by Sales · Customers ·
  Plant · Deliver · Stock · Money, the customer's Fleet ringed by Size ·
  Design · POs · Pay · Shipping · Warranty. The supplier's CRM is
  `api/crm.js` on the ACCOUNT (contacts, activity and follow-ups on Today,
  documents, a timeline DERIVED from the records by `api/_lib/crm.js`,
  never stored); the customer's side of the same documents is
  `api/my-files.js`; the customer's design subscription is
  `api/customer-subscribe.js` (metadata `org`, never `orgId`, so it cannot
  reach the tenant's billing), or the supplier INCLUDES Editor Lite for
  every customer at no charge (`billing/current.editorLite.customersIncluded`,
  ClearSky's owner only through `logic-onboard` `customer-editor-included`;
  `buyer-design.entitlement` reads it as `included`, no expiry, checkout
  refused; 2026-10-16, Tommy, of FENECON; `docs/CUSTOMER-PORTAL.md`); a tenant-billed invoice's pay link has ONE
  check, `api/_lib/portal.js tenantPayLink`. All Admin SDK; the rules deny
  browsers. The sample tenant in `scripts/_lib/logic-fixtures.js` answers
  every one of these routes, so `check:pages` and the sandboxes exercise
  them.
- **Scanning is `omega-scan.js`.** The office app, the bench and the
  desktop Sites page read labels (QR, Data Matrix, Code 128) through it:
  the browser's own BarcodeDetector where it reads all three, else ZXing
  (barcode-detector + zxing-wasm, MIT/Apache) self-hosted under
  `/vendor/zxing/<version>/` — Safari has no BarcodeDetector, so every
  iPhone takes that road. No CDN at scan time. `check:pages` feeds a fake
  camera a printed label and requires the passport and the bench to open.
- Chromium render checks for all of it: `npm run check:pages`.

## Omega Workspace — the home (2026-09-26)

`workspace.html` is the hub-first home of a signed-in workspace: index.html
sends a signed-in visit on once the entitlements say where home is. A
tenant keeps the classic dashboard with `omega_orgs/{org}.shell = 'classic'`
(a partner-type workspace keeps it too), a browser with `?home=classic`
(`?stay=classic` for one visit), and `OmegaWorkspaceShell.homeOf()` is the
ONE rule index.html, the workspace and the legacy pages read. The dashboard
fixtures say `shell: 'classic'` for that reason. `omega-workspace-shell.js` is the one
chrome (rail, topbar, switcher, the website's blueprint grid, side panel,
toast, phone tab bar); a page never builds its own rail. The hub is
`omega-hexhub.js` drawn from `omega-workspace-hub.js`, which composes the
six cells from `OMEGATools.isUnlocked()` — showing a cell is never access —
and `scripts/tests/tworkspacehub.js` asserts every key it names against the
real catalogs. Every tool tile is Live, Locked or Soon by that same rule;
a locked tile explains, never hides. **A hex's side panel lists its core
tools; an area's `extras` wait in Settings** (2026-10-20, Tommy, of
Design's optimizer, power flow, discovery and conductor sizing: "hide
these … in settings a panel that allows us to hide or show the extra
tools in the hex"): `OmegaWorkspaceHub.items` / `hidden` / `choices` read
the person's own `dashboard_layouts/{org}__{uid}.workspace.hubTools`
over the area's default, the panel ends with "N more tools hidden" →
Hub settings (`#hub-tools`). **The hexes are the person's to choose too**
(2026-10-21, Tommy: "do this for all of them … put a settings tab for the
hex right in this bottom area"): Hub settings is the last chip under the
hub (and a row in Settings) and lists EVERY cell the plan holds, in the
ring or not, each a switch with its tools' switches under it;
`workspace.hubCells` (`compose`'s `ctx.hubCells`) takes a cell out or puts
one in, never past six, never a cell the plan does not earn, a cell left
unchosen keeping the plan's place. Presentation only: All tools still
lists everything and every tool checks the plan. A side panel's
page row wears the rail's own icon (`OmegaWorkspaceShell.iconFor`). Today is `omega-workspace-today.js`
(pure, ranked, `scripts/tests/tworkspacetoday.js`): the account, to-dos,
both ends of the Quote Desk, the referral inbox, projects ready, stalled or
unsized. Never a second copy of those rules in a page. A legacy plan more
than fifteen days past its due date with the figure still owed (Tommy,
2026-09-28: "over 15 days past due it says that on the dashboard to pay
their account") is `OmegaTenant.pastDue`, the ONE rule (`omega-tenant.js`,
cut out of the source by `scripts/tests/tpastdue.js`): the runtime's bar
says it on every signed-in page, the home carries the notice and Today
lists it first after read-only, paying on the invoice Stripe holds open for
it, else ClearSky's link, else Plan & billing; a packaged workspace is the
engine's own notice (grace, then past_due_lite or read-only). A legacy
tier wears the PRICE BOOK's plan word (Tommy, 2026-09-28: "the tier needs
to match"): `omega-tenant.js` `TIER_LABEL` (`OmegaTenant.tierLabels`) reads
standard as Field and deluxe/pro as Pro, the keys unchanged; the editor's
`omega-editor-plan.js` carries the same map (`teditorplan.js` holds them
together). The plan's own Stripe invoice is dated the day it was DUE
(`/api/stripe-invoices` `dueOn`, the card door's `omegaDueDate`), never the
day Stripe made it, and while that payment is owed the NEXT invoice on a
legacy plan is the following month's (`nextInvoice`, `monthAfter`), never
the same date again. The home is the BOARD: the hub and Today, then In flight and Around you
(feed, People, the Omega pulse, Partners, what Customize keeps on); All
tools, Modules, Team (People and Partners) and Feed (the feed and the
pulse) are their own pages (`data-view`; Tommy, 2026-09-27: "feed and team
do nothing" when both opened the same Around you), each page showing its
panels whatever the board keeps. The Omega pulse is `GET /api/pulse`
(`api/_lib/pulse.js`, pure, `tpulse.js`): platform-wide COUNTS ONLY from
the most recent rows, never a name. **Modules are paid services of the editor** (Tommy, 2026-09-27). The
Modules page (`#modules`; `#module-<key>` lands on one card, `#plans` on the
plans shelf) lists every module for every workspace, and the module cards
live there, never on the home (Tommy, 2026-09-27: "i dont want them to be
taking up so much dashboard space"; `check:workspace` fails on a module
card drawn on the home). Every card — the Modules page and Plan & billing's
*Changes in progress* — reads ONE rule,
`OmegaWorkspaceHub.moduleCard(m, ctx, billing, summary, opts)` on top of
`moduleState`: one status (Live · Live, always included · Opting out ·
Waiting for payment · Bought, not on yet · Opt-in requested · Partly
included · Not on your plan) and at most one action. The words are **Opt
in** (confirmed as **Opt in and pay**, or **Turn it on** for a $0
addition), **Opt out** and **Cancel request** (never Subscribe, Ask, Add to
plan or Keep module); each opens the ONE menu (`omega-package-menu.js`,
"The Ladder") with `{ single, intent }`, which states the money before
anything is written. A packaged Opt in is `plan-change` quote → apply (paid
on the invoice's own page, Stripe or QuickBooks as the summary's `payWith`
says); a packaged Opt out queues for the quarterly review with the fee
before → after and the review date; Cancel request withdraws any of it.
Activation resolves a legacy plan's recorded requests (activated /
declined / done).

A LEGACY plan (billed outside the engine) opts in BY CARD where its plan
can switch the module on exactly, and BY RECORDED REQUEST everywhere else
(Tommy, 2026-09-27: "buy them immediately and not email clearsky … add to
plan and then charge their credit card or saved payment method"). The card
says Opt in either way; the menu asks `plan-change` `addon-quote` first.
By card is an ADD-ON beside the legacy plan, whose own tier, price and
billing are never touched: `api/_lib/addons.js` through `plan-change`
`addon-quote` / `addon-buy` / `addon-cancel` / `withdraw-addon-cancel`
(owner, admin or verified staff; an owner or admin of an ACTIVE client
needs no verified email, `admin.clientAdmin`: the role a person granted
vouches, and a Team invitation makes its account unverified), the book's
list price (the five Logic parts as the bundle), its own QuickBooks invoice
paid by card on QuickBooks' page (or the card saved there) — **Opt in and pay**, the billing contact
asked once first if there is none — then *Waiting for payment* with Pay,
*I've paid* (reconcile-now) and Cancel request (`addon-cancel {addOnId}`,
only while unpaid); Live when `package-billing.reconcile` sees it paid; the
hourly runner renews it monthly on the add-on billing day (a renewal due
reads Waiting for payment with Pay); off after an unpaid renewal's grace.
**Opt out** of a card add-on is `addon-cancel {remove}` (dry run first): it
stays on to the end of the month paid for and is not renewed
(`addOns.ending`; the billing day drops it from the renewal and takes its
grants back), no refund, and the price of what stays is stated; Cancel
request is `withdraw-addon-cancel`. The recorded opt-out refuses a card
add-on. Bought is `billing/current.addOns.modules`, on is `addOns.live`; on
means what the legacy readers already honour — a Logic part through
`logic-access`, a module's tools as `toolOverrides` (and the `toolAccess`
allowlist), editor capabilities as the legacy add-on keys `omega-caps`
reads — and `addOns.granted` makes switching off take back exactly that. It
is sold only where it switches on EXACTLY (`addons.exact`, Tommy's decision
2026-09-27): a legacy editor opens Site Map a whole tab at a time, so a
module that would come on only in part, or switch on part of another, is
not sold by card; the quote says why (`request: true`) and the menu offers
**Request opt-in**, the RECORDED request (`plan-change` `opt-in` /
`opt-out`, dry run first, on `billing/current.optIns` / `optOuts`, history,
audit, ClearSky mailed; the tier is never touched; Cancel request is
`withdraw-opt-in` / `withdraw-opt-out`; an opt-out's dry run carries a
`previewId` the apply must match). Card payments not yet open (the
engine guard; flags are off by default) answer `request: true` too, so a
legacy Opt in never dead-ends. A REQUEST (`plan-change` `opt-in` /
`withdraw-opt-in` / `opt-out` / `withdraw-opt-out` / `request-removal` /
`withdraw-removal`) grants and charges nothing, so an owner or
administrator files one on the ROLE alone (a missing org status reads
active; pending, suspended or cancelled refuse); the record, the audit
row and ClearSky's mail say whether the email was verified
(`emailVerified`); pricing, paying, switching on, add-on stops and the
summary need a verified email or `admin.clientAdmin`. A legacy tier opens Site Map a whole tab at a
time (`data-cap`), so the editor opens a live add-on's OWN commands instead,
wherever they sit, and nothing else on their tab (`omega-caps`
`addOnOpens`/`addOnLayout`, from `GET /api/package-access`'s legacy answer),
and `exact()` simulates exactly that (`moduleEditor` `editorModules`): every
editor module is exact on every legacy plan, and a tab the plan stops at says
Opt in and buys the module there. Every Omega Logic department is exact on
every plan. Add-ons bill on the WORKSPACE'S rail (`addons.rail()`, 2026-09-28,
Tommy: "integrated with stripe so people can buy and opt into new
products"): QuickBooks where its add-ons already have a QuickBooks customer
or ClearSky invoices the plan there, else the deployment's rail, so under
`PACKAGING_PROVIDER=stripe` a legacy plan buys on its OWN Stripe customer —
the one Plan & billing's card door links (`stripe-customer.link`, the one
writer of it), never a second customer — on a `send_invoice` invoice beside
the plan, reconciled by the same `package-billing.reconcile` the webhook and
the runner run; the renewal is issued there too; a cancel voids the Stripe
invoice (QuickBooks' stays open for staff); `package-billing.guard(c,
rail)` is the gate; an add-on's Pay reads the add-on's own `payWith`, never
the package's. Stripe's hosted page needs no billing form (the customer
carries the payer's email and the workspace's name), so Opt in on Stripe
never asks for one first; QuickBooks still does, prefilled from what is
known (the workspace, the person, the company type on record).
`scripts/test-addons.js` §6d holds it on the Stripe double. **With a card
on file it is charged** (2026-09-28; Tommy: "charge their credit card or
saved payment method"): the customer's default payment method for invoices,
the one *Add a card with Stripe* saves, pays an opt-in the moment *Opt in
and pay* is pressed and each renewal on its date —
`stripe-billing.invoice(…, { charge })`, asked for ONLY by `addons.js` (a
package never asks while the book's `policy.savedCardEnabled` is off); the
purchase runs the same reconcile at once and answers on, a refusal leaves
the invoice on Stripe's page with Stripe's own words for the cardholder,
and a paid invoice is never mailed as unpaid. §6e holds it, each piece
failing its test when removed.
`OmegaPackageMenu.addOnControl` is the same legacy path for a page's own
control; `scripts/test-addons.js` and `check:workspace` (legacy-add) hold
it. A workspace with no `omega_orgs` or billing record cannot be billed and
is told so.

**The ONE legacy rule** (the Modules page, Plan & billing, the
marketplace's locks, the editor's plan chip, the admin Package tab and the
server's add-on check all ask it): `moduleState` holds a module when
everything it carries is open — its standalone tools AND its commands in
Site Map, the catalog's `legacyGates` (read off the real editor by
`scripts/render-legacy-gates.js`) asked of `canCap` from
`OmegaWorkspaceHub.editorCtx(caps, billing, who)`, the ONE mirror of the
tier Site Map runs (the record wins, a missing tier is trial, `capTier`
caps, the JV by org, add-ons widen, a verified ClearSky address with no
record is internal). It is pure over `OmegaCaps.canWith` and never sets
the library's state; `legacyCtx` builds a whole legacy ctx once and
`capsFor` is its no-person form. Omega Design (`lite`) is always held and a
card-bought add-on counts as held. **The editor shows how the workspace
pays**: `omega-editor-plan.js` puts a plan chip in `#portal-nav` (plan,
modules in Site Map and elsewhere, the monthly figure and next invoice from
`GET /api/plan-change`, read-only notice with the pay link and *I've paid*;
links to `/workspace#billing` and `#modules`); a failed billing read keeps
navigation and hides producing controls ("unchecked", `OmegaCaps.retry()`,
and the editor strip's Try again), and the gate honours a legacy
`billing.toolAccess` without `editor`. In flight is
`OmegaWorkspaceToday.board` (what needs something, then what was touched
last, never online, a finance-marketplace deal riding on its project) and
Assign merges only the owner fields onto `projects/{id}`. **Pipeline capex
is what Site Map's Run costed** (2026-09-29, Tommy: "project capex should
reflect the costs that are calculated by the run function in the project
site map editor"): `omegaRunRollup()` in `editor.html` captures the run's
own totals (Total install `_COST_TOTAL`, `_INC_TOTAL`, `_YR1_REV`, the
placed fleet) and `saveProject()` carries them through its allowlist as the
record's `capex`, `incentive`, `annualRevenue`, `bessKwh`, `bessKw`,
`capexAt`, `capexSource: 'site-map'` — the ONE set the workspace
(`omega-workspace-today.js`), the dashboard rollup (`index.html`) and the
asset book (`omega-assets.js`) read; a priced run saves at once
(`omegaRunSave`, read-only and unchecked plans wait); a run that priced
nothing writes nothing and erases nothing, and a field the run did not
produce (revenue with no streams, a battery not placed) is left out, never
zeroed. `scripts/tests/tcostrollup.js` holds it end to end. **In flight
reads the work done on the design** (2026-09-29, Tommy, over eight Level 2
jobs reading "No battery size yet · 0%": "these are all l2's … if they
have been designed and run then they are 100%"): `OmegaWorkspaceToday.progress`
(designed = equipment or conduit on the site map, run = Site Map's Run
costed it, else a figure reads priced; 50 and 100; a project past
candidate reads the further of that and its stage) is the card's bar and
its why, and `kinds` / `kindLabels` / `wantsBattery` read the record's
type, scopes and the EV wizard's mark through `omega-workspaces.js`, the
ONE type table (workspace.html loads it; its ribbon hooks are no-ops
there): a battery belongs only on a kind whose focus carries storage or on
a record with no kind, so a Level 2, compute or building job is never
asked for a battery size, it is asked for a design (ONE Today row,
`design`, opening the oldest). `tworkspacetoday.js` §10 holds it.
**A capital partner's home is the finance marketplace** (2026-09-29, Tommy,
of Helios: "in the good morning and in the omega pulse information about
the financing opportunities and they can then click on them and it takes
them into the opportunities and deal room"): a person whose own
`fin_profiles/{uid}` is an approved `partner` has the workspace read
`fin_projects` the four ways the rules grant a partner (open, firstLookUids,
awardedTo, `room.forOrgId` = the profile's `orgId`) plus their own
`offers/{uid}`; `OmegaWorkspaceToday` `capital` ranks it (a first look ending
in two days, a room deal with no offer, an award, what opened this week as
ONE row), puts the room on In flight and the fourth number, and
`/api/pulse` `finance` adds the platform's open deals and megawatts (counts
only). Every row, card and pulse link is `OmegaWorkspaceToday.dealHref`
(`/finance#deal=<id>&tab=room|market`, `#room`, `#market`) — the ONE
address, which the portal's `readLink()` reads once, clears and opens in the
drawer when the listeners return the deal (a deal the account cannot read is
said once, never guessed). The sponsor's rows use it too. Held by
`tworkspacetoday.js` §11, `tfinancelink.js` (the portal's reader cut from the
page, against the producer), `tpulse.js` and `check:workspace` `capital`. Plan & billing is
a page (`#billing`), phone first: the subscription, what is owed and when
with the invoice's own Pay, the payment method as a card (linked to Stripe
for a plan billed outside the engine: the card read back, Add a card with
Stripe, Invoices and receipts, Pay $X with Stripe, all `POST
/api/stripe-customer` on Stripe's own pages in this tab; QuickBooks' page
where ClearSky invoices through QuickBooks; a card is never entered on our
pages), changes in progress and the history. A workspace with a billing
record never reads "No billing account yet". `GET /api/plan-change` is
readable by any verified member and by an active client's owner or admin
(invoices shown read-only), changes stay with an owner or admin. The shell's button reset
is `:where()` (zero specificity) so a styled button keeps its face, and
`omega-splash.js` hears link clicks last, so a link the page handles itself
never raises the mark. Opt-in panels live on
`dashboard_layouts/{org}__{uid}.workspace`. `npm run check:workspace`
renders it as four tenants on the Firebase double; run it and
`check:dashboard` after any change to the page, the shell or the runtime.
It CLICKS EVERY CONTROL on every view (`scripts/_lib/click-sweep.js`, one
level into each drawer), and on Projects and the store, and fails on an
error, a dialog put into the page flow instead of over it, a reload in
disguise, an overlay Escape leaves open, a link, new tab or held page the
site does not serve, or a control something covers (`--only sweep` runs
just those; `check:dashboard` sweeps index.html the same way). A rail or
tab link to the page you are on scrolls to its top (the shell's
`stayHere`, for pages that do not route their own links), and the store
judges modules against the BOUND workspace, never `resolveWorkspace()`'s
email stand-in, whichever answer lands first. `omega-newproject.js` owns its overlay (it once borrowed
`.modal-bg` from index.html and landed at the foot of the workspace), and
a `/workspace#view` link is a view change, never a reload.
**`marketplace.html` is the TOOLS catalogue again** for every workspace
(kept for now; it may be phased out): every tool, categories, search and
pinning, wearing the workspace chrome where the workspace is home
(`OmegaWorkspaceShell.wear()`). It sells nothing: a locked tool names the
module that carries it (the package's catalog, else `GET /api/offerings`)
and links to `/workspace#module-<key>`; on the classic home it opens the one
menu on that module in place. `/marketplace.html#<module>` and `#plans`
forward to the Modules page. Enterprise is "Contact for pricing":
`/api/offerings`, the price page and the Modules page's plans shelf publish
no Enterprise figure (the book keeps it for the contract). Design, launch
order and the honest list of what is not built: `docs/OMEGA-WORKSPACE.md`.

## Portfolio & Assets (2026-10-11)

`portfolio.html` is the register of a workspace's energy SITES
(`omega_orgs/{org}/sites`, Admin SDK only; `api/site-crm.js` is the ONE
door, `site-crm.html` the one record). Both pages wear
`omega-workspace-shell.js` (Portfolio is on the rail; `currentKey()` marks
them) and boot the marketplace's way: sign-in, then
`OmegaTenant.onEntitlements`, the address as the fallback. Never start
Firebase a second time on a page that loads `omega-tenant.js`: that throw
is what left the register on "Loading…". A site's figures are its STORED
scenario, `latestProforma`, written only by `proforma-run` /
`proforma-bulk` (`latestOf`): the register, the side panel, the CSV and
the finance hand-off read it and never recompute. The selection's actions
are the endpoint's, per site, idempotent on the hand-offs: `send-to-editor`
makes ONE project per site (`siteId` ↔ `projectId`, the shape
`omega-newproject.js` writes, `siteScopes` from the tags and the sizing);
`send-to-finance` makes ONE `fin_projects` deal per site in the portal's
own shape, `open` with the investor capital as the ask only when a scenario
is on file, else `draft`. **The compute IRR and its presentation are the IRR
tool's** (2026-10-11, Tommy: "this is the most important … print out an IRR and
give us a similar presentation like we get from the IRR tool … it needs to
match the style"): `site-model` maps the record to the Compute Site Pro
Forma by ONE rule (`api/_lib/site-model.js inputFor`: the service on record,
the chargers from the nameplate, the usage, the power price as a flat rate,
the pods from the pod pro forma or the screening; a ZIP, a service figure or
a pod count that is missing is NAMED, never defaulted), runs
`compute-site.js model` behind the compute pro forma's own gate (Omega
Compute / the tier, `computeAccess`), stores the engine's whole answer under
`sites/{id}/models/{id}` and its figures as `latestModel` (`summaryOf`:
after-tax IRR, total project cost = sources and uses, equity, debt, the
three structures, the verdict). The site record's *Investor deck & capital*
tab draws the SAME deck with `proforma-logic.js` (`OmegaProformaReport`)
from `GET …&model=1` and prints it; the register's IRR column is that IRR
once it has run (the pod case until then). **The capital request is the
total project cost** (`askOf`): `send-to-finance` sends it as the deal's
`ask` with `capitalRequest{}` on the deal, and the register reads the deal
LIVE (`capitalJoin` → `site.capital`): open with offers, or FUNDED once a
partner's offer is accepted (`awarded`). **The compute model runs by itself on the Site Map design**
(2026-10-13, Tommy: "all the data based on the site zipcode, the map that we
made, those details should auto input into the compute site pro forma … I
don't want to have to open up the site and input the details … it's the
Omega Core skid … as much as possible is done for the user from the drawing
and our tools"): `api/site-crm.js designModel()` runs `site-model` whenever
the design is read onto the site (a GET, the register's Sync Site Map, the
editor's own save through `omegaSiteDesignPush` → `design-sync`) and the
design or the facts changed, under the compute pro forma's gate (no Omega
Compute: not modelled, no error), marked `auto` on `latestModel`, with what
stopped it kept as `designModel`. The ZIP is read off the address
(`site-bridge.zipFromAddress`, the ONE reader). A design whose compute is
Omega-Core skids and nothing else is the SKID'S own case (`site-model
.skidInput`): its own meter (`service.own`, `load.none` in
`compute-site.js`), its R60 inside its price, 48 H100 at the public spot
reference and the skid's operating figures off `omega-compute-model.js`,
the skid as recorded ($639,000 + the $125,000 controller), rent from the
record else the market reference; a mixed design runs the host's case.
**The capital request is the WHOLE project** (2026-10-14, Tommy: "the
compute IRR reflects the total ask of the project … the cost of that system
now with the cost of the compute system and the payback on that"): the
host's own solar and storage beside the skid are in the case as MONEY,
never dispatch (`site-model.hostOf` → `compute-site input.host`: the Run's
lines on their asset classes, unscaled; the solar sold under the PPA on the
site record — `ppaRatePerKwh`, `ppaEscalatorPct`, `ppaTermYears`, Topanga's
executed PPA $0.2250/kWh, 2.5%, 28 years; since 2026-10-15 the contract AS
WRITTEN wins: `ppaPriceSchedule[]`, the executed PPA's price per contract
year (NextNRG's tables compound 2.0% a year, not the one-pagers' 2.5%), and
`ppaYear1Kwh`, its expected first-year production, read by the ONE reader
`proforma-engine.js ppaPrice()`; `itcEnergyCommunity` / `itcDomesticContent`
build the §48E rate in the engine, never a typed percentage; an assumed
escalator, a missing table or a yield in place of the contract's
production is a named warning — else the Run's revenue, else a named
warning with the cost still in the ask), so `totalProjectCost`,
`computeCapex` and `host.capex` are read by the register, the panel and
the hand-off. **The host's battery earns** (2026-10-15, Tommy, over a 12%
whole project whose $1.5M battery had no revenue: "give the host's battery
its revenue in the whole-project compute case through the platform's own
dispatch (demand charges, VPP, grid services)"): `compute-site.js
hostStorage()` runs the ONE dispatch (`vpp-sim.js`) on the host's meter —
the usage on record (`annualUsageKwh`, else the typical load for the host
type, said so as `HOST_LOAD_ASSUMED`), the host's solar, the tariff book
for the ZIP, the grid programmes open there — and the project is paid
`HOST_STORAGE.sharePct` (80%) of the bill savings as a storage service fee
plus the published owner share of the grid earnings, one revenue line
(`hoststorage`) rising with inflation and fading with the battery;
`host.storage` on the result and the summary carries the figure, its
parts, the streams with their tiers and the load it ran on; the panel, the
record's headline and the deck's assumptions print it; `input.host
.storage.dispatch: false` switches it off. A screening dispatch, never an
operator's quote; the site's own bills make it the site's own figure. **The
term is ten years and its own figure rides beside the headline**
(2026-10-15, Tommy: "over a ten year span … verified by the bank"): a host
PPA past year 10 is a terminal value in year 10, and `irrExTerminal` (the
ten years alone, no terminal value) is on the deal, `latestModel`
(`terminalValue` beside it), the site page, the register's drawer and CSV;
a changed fact under the same design runs the automatic model again
(`latestModel.inputHash`, carrying a chosen chipset, pods and structure). **The deal follows the model** (2026-10-15, Tommy: "push it to the
finance portal and get someone to purchase and fund it"): `send-to-finance`
sends `askOf()` whole — the ten years alone, the terminal value, the cost
split, the contract the PPA is priced on, the lease, the compute price
basis — as `capitalRequest`, and `runModel` refreshes an OPEN portfolio
deal with no offer and no award (ask, cost basis, `proformaSummary`,
`sourceModelId`; `dealRefreshed` on the answer); a deal with an offer, an
award or a sponsor-set status is left alone. **The utilisation typed is
the utilisation sold** (`compute-site.js shapeScale`): the diurnal shape is
scaled so its clipped mean is the figure typed; 85% sold is 85% of
GPU-hours, so gross compute is GPUs × price × 8,760 × sold × availability. The pod pro forma runs by itself on the design too
(`designProforma`, once per design) on the skid's recorded price, and each
engine states its convention (the pod case 60 months pre-tax unlevered
alone; the compute model after tax, the whole); the assumption set IS the
iQGen / CoreWeave baseline. The pod pro forma prices a skid as recorded. **The Run
total carries the skid** (2026-10-14, Tommy: "the compute pod is like 639k
plus the nextnrg microcontroller is another 125k"): `editor-cost.js` lines
`omegaCore` at `PRODUCT.systemCostUsd` a skid (no contingency, never ITC
energy property), the record's `capexLines.omegaCore` names it and
`site-model.hostOf` takes it back out of the host's case, so the whole
project counts it once. **Solar is priced at the DOE/NREL Q1 2025 book**
(`BENCH.pv*`, modeled market price: residential under 25 kW $2.95/Wdc,
commercial to 20 MW $1.98, utility $1.12; a canopy $2.75), and a rectangle
array is stamped with its module like a traced one, so an array built with
NextNRG's EAGLE G7B (the default) is NextNRG's and priced at its $1.98/W
solar rate (`omegaSolarIsNextnrg`: the stamp, else the project's module);
the generic 550 W module in Solar Assumptions is the benchmark road. A
traced area lays out with the preset of its MOUNT (a select on the modal,
starting from the ribbon's Solar choice) so a traced roof and the roof
rectangle agree; a roof's rows are 2-up landscape at 10° on a 12.5 ft pitch
(`GM_TABLE.rooftop` 7.5 ft deep, the rooftop preset GCR 0.60; Tommy,
2026-10-14: "it should be at 12.5 for roof mount"), and an array's kW-DC can be SET BY HAND on Array — Edit
Size / Capacity (`kwOverride`, `kwAuto` kept beside it, Clear restores;
`_derApplyKwOverride` runs at every recompute). Nothing a tenant reads names the source
workbook; it is the Omega-Core skid. `docs/OMEGA-CORE.md`. Grid Atlas opens at the site's
address (`/grid-atlas.html?q=`). The Site SPV term sheet is
`api/_lib/site-agreement.js` (`compose` reads, never invents; `render`
is pdf-lib, DRAFT on every page) behind `GET …&agreement=1`; it is never
stored as a fact. **The register** (`api/_lib/portfolio/register.js` +
`register-ext.js`, folded in from the asset-manager draft PR #286 on
2026-10-11, mounted on the same door by `REG.owns(req)`): imports with a
field-level diff, conflicts on reviewed facts and undo (the EVCS intake by
its header signature, the EVCS model package that enriches and never
creates, the generic list), facts with cell provenance and review, saved
views, portfolios, CSV export, agreements / equipment / tasks, power
evidence (headroom contract, PUE once, shared envelopes in a transaction,
interval coverage, BESS energy budget), bills and their review queue,
versioned results with stale propagation, scenarios on the one engine
(`economics.legacyPod` runs `proforma.js monthlyFlows`; XIRR discloses
no-root and multi-root; IQGEN is a separate set), finance packages with
server-side gates and ONE private submission, the CRM pipeline and the
widget. ONE collection set: the register's facts, flags, revision and
lifecycle live on the CRM's `sites/{id}` record beside the flat fields
(`site-bridge.js` normalize / flatten is the one bridge; `address` is one
object, `addressLine()` reads either shape; since 2026-10-25 an edit of a
mapped field on the site record writes its fact too, `factEdits` →
`assets.enterFacts`, kind manual and entered unreviewed, so a later import
that disagrees is a conflict and a register write never puts the old value
back; `lifecycleOf` is both doors' one reading of an archive, and every
archive and restore writes `archived` and `lifecycleStatus` together and
moves the revision; `siteView` names each register field it carries),
its own records beside it as
`site_*` (all stated in the rules), every write in `omega_audit`. ONE EVCS
importer: the intake profile through import-preview / import-commit and
`scripts/seed-evcs-portfolio.js` (dry run offline; `--apply` refuses
without the org and `--confirm-org`); the data.json script is gone. The
site record's *Power & bills* tab and the package on the capital tab are
its UI; `portfolio.html` sends a workbook through the previewed import and
ranks POSITIVE IRRs first (Tommy, 2026-10-11: "the point is to get positive
IRRs"). **Terra Energy is the solar partner** (`api/_lib/partners.js`,
`send-to-partner`): the site's facts, the compute case and the links mailed
to the address in `TERRA_ENERGY_EMAIL` or `fin_settings/dealroom.orgs.terra`
(never a constant; none → refused, nothing mailed), the sender in copy,
recorded on the site (`partners.terra`) and in `partner_requests`, 25 a
workspace a day; Terra funds its own package and is a partner, not the
capital request. **The pages no longer offer it** (2026-11-09, Tommy:
"remove all send to terra"): the Terra card on the site record and the
register's Terra marks are gone; the door's `send-to-partner` and its test
remain, uncalled by any page. Held by `scripts/test-site-crm.js`, `npm run
test:portfolio` (the draft's T01–T35 re-homed; T26 pinned offline) and the
workspace render check's portfolio flow. `docs/PORTFOLIO-ASSET-MANAGER-PLAN.md`
carries the fold-in status and the go-live steps (deploy the rules by hand
first; verify the EVCS org exists before seeding; no accounts are made).

**Compute-site diligence is switched on for ONE workspace** (2026-10-25,
Solela Capital, `solelacapital.com`; Thomas: "this is only for Solela, so
you can market that it's Solela Capital"). The switch is
`billing/current.toolOverrides['portfolio-diligence'] === true`, literally,
staff-written by `scripts/enable-portfolio-diligence.js` (a dry run unless
`--apply --confirm-org`; it also stages the staff-written `whiteLabel`
through `whitelabel.js publicRecord()`). The workspace's own lists (intake
types, host deals, exclusions, the offtake partner, term and fee, the
target deal, the removal window) are `billing/current.portfolioDiligence`,
never core. `api/_lib/portfolio/diligence.js` is the ONE rule (pure):
stages brought in → screened → Earmarked → LOI sent → offtake → MSA →
confirmed, or passed with a reason; seven gates, where screened is public
data only and confirmed needs a document on the site's Files; four control
routes and the term check; free power is the service less the MEASURED
peak, never the nameplate. It lives on `sites/{id}.diligence`, written only
through `api/site-crm.js` (`portfolio/diligence-door.js`, each change
audited `sitecrm-diligence-*`): any editor acts, a member included; a
viewer reads. Economics is never typed: the door runs `compute-contract.js
contractCase` on the offtake's own terms, the card's price slider is its
ladder, and until a contract price is set the register's IRR is the case's
figure at the chip's public reference, marked "at spot" (`irrAt`). The
deal's own hardware is `portfolioDiligence.unit` (Lightsmith's 1 MW
container, 7 GPU racks at $5M: the compute-lease notes), which the engine
takes as `input.unit` — sizing and capital on the unit's own figures, the
skid untouched without one. With the switch on the pipeline IS the one
register list (`body.dg-one`: the classic stats, filters, bulk bar and
table stand down; search, archived and load-more fold into the pipeline). `grid-screen.js` screens sites through grid-atlas,
network-proximity and hosting-capacity (gates move to screened, never
confirmed; carrier names come from `FCC_BB_KEY`'s business-service road,
else the keyless FCC BDC fallback — `fccViaBdc` in
`api/network-proximity.js` on the confirm ladder's own `lookup`, the ONE
reader — which names carriers as mass-market availability, reads no
advertised speeds, and so leaves 1 Gbps symmetric UNREAD, never a false
"no"; 2026-11-11, Williams Food read "Not read" while the pin named the
carriers). `loi-package.js` sends ONE
package to the offtake partner (Lightsmith in `partners.js`,
`LIGHTSMITH_ENERGY_EMAIL`; 409 without it), never IRR, capex or price. Off,
the answers carry no `diligence` and the pages draw nothing new; on, the
pages print the workspace's own name (`D.brandOf`, never a literal).
**A CLIENT is who a batch of sites comes from** (2026-10-26, Thomas: "i
want to know that we have an nda with then an msa an loi terms sent
contracts etc so we can aquire the sites"): a register portfolio
(`site_portfolios`, membership `portfolioIds[]` on the site — ONE grouping,
never a second) carrying the acquisition ladder NDA → MSA → LOI → Term
sheet → Contract, each step recorded (state, date, link, note; signed needs
its date), written only by `diligence-client` and assigned by
`diligence-assign` (one client a site; other portfolio uses untouched); the
register joins each client with its own strip and tally, a site from a
client without a signed NDA is flagged, and the pages scope to a client's
batch. `omega-portfolio-diligence.js` draws it on `portfolio.html` and
`site-crm.html`. `docs/PORTFOLIO-DILIGENCE.md`; held by `tdiligence.js`,
`tgridscreen.js`, `tloipackage.js`, `tdiligencedoor.js`, `test-site-crm.js`
and `check:workspace`.

## Site assessment (2026-11-09)

**Run a portfolio and see what each site carries** (Tommy: "when i upload a
portfolio it then would run all these numbers … i should be able to select
run … the goal is to get sites shovel ready … lock up land that is
energized and has capacity"). `api/_lib/portfolio/assess.js` is the ONE
rule, pure: **power** (the lower of the service and `transformerKva` × 0.8
continuous, less a peak on file: `measured`; a figure entered: `entered`;
no peak on file: a `ceiling`, said everywhere and never called free
capacity; an unresolved reported peak is never subtracted and no peak is
never a zero peak), the **compute shelf** (75 kW, 350 kW, 1 MW and 1.77 MW
of IT at IT × PUE at the meter, the largest that fits, its return from the
ONE contract engine `compute-contract.js` at the chip's public reference,
marked), a **battery** (`assess-bess.js`: the grid value stack, ten years,
taxes and the incentive-swept loan; its set is a PJM ComEd reference and
`market.fit` says zone | market | reference, the rebate Illinois only; no
net investment is a null IRR with the reason, never a number), **fast
charging** (`assess-supercharger.js`: the largest set of 4, 8 or 12 dispensers the
free capacity carries at 150 kW each, `SIZING.sets`, since 2026-11-10 —
Tommy: "tesla only sells things in 4,8, and 12 stalls", "they are called
dispensers not posts"; the keys stay `posts` — never under
four, the state's indicative price and electricity cost, XIRR at year
ends), the **readiness checklist** (49 items, eight sections: Open,
Screened from public data or an imported fact, Evidence on file by a
person's mark; the shovel-ready score counts evidence alone) and the
verifications that move the answer most. The three uses are ALTERNATIVES on
the whole free capacity, never a stack. Both engines are pinned to the cent
against the models they carry (`scripts/tests/tassess.js` E01, E03);
nothing a tenant reads names a source workbook, and a workspace's own
figures are `billing/current.portfolioAssessment`, never constants in core.
`assess-door.js` is mounted on `api/site-crm.js`: `assess-run` (50 a call,
the numbers from what is on file), `assess-screen-start` / `-step` (a job on
`site_jobs`: the Grid Atlas screen's two phases by `grid-screen.js`, then
`api/parcel.js` under the point, every handler in-process with the caller's
headers so each keeps its own plan gate (each named in a LITERAL `require`
and its data files on `api/site-crm.js` in `vercel.json`, or the deploy
leaves it out: `scripts/tests/tscreenbundle.js`; a screen that located
nothing is never kept as fresh); the assessment again on what was
found; where the diligence is on, the same screen lands on
`diligence.screen` by its own rule), `assess-check` (a readiness mark),
`assess-approve` (APPROVE FOR PRE-DEVELOPMENT, one use or a hybrid: the
decision, status Pre-development, the project kinds onto `siteScopes`;
`[]` withdraws) and `GET ?site=&assessment=1`. It writes
`sites/{id}.assessment` only (and status and scopes on an approval), never
the facts, revision or `updatedAt`; a row is `stale` when a fact it rests on
changed (`inputHash`). `portfolioPartner` is who a site comes from (Francis
Energy, EVCS): the import dialog, a column, `site-set-partner` in bulk, the
site record; the register filters by partner, state and free capacity.
`site-import` UPDATES a site a row names by its External ID
(`externalSiteIds.import`; the non-blank cells only, never the tags, a
site kept as facts refused), so a corrected sheet never duplicates.
`portfolio.html` Runs on a selection, on every site shown and after every
import by itself (numbers first, then four screening jobs at a time, Stop
pauses), turns its table to Site · Status · Power · Compute · Battery ·
Charging · Ready · Capital once any site is assessed, and the side panel
carries the card (`omega-portfolio-assess.js`, which computes nothing).
**A funding approval made in a connected app counts** (2026-11-10, Tommy:
"the committe can use the asana app to preview and review and approve and it
gets then show on the platform"), where the settings name one
(`funding.attest { source, keyHash }`, staff-written): `assess-fund-link`
ties a submitted request to the ONE record the app's server made for it, by
id, and `assess-fund-attest` records the approval when that record was marked
done, after the link, by a person whose address there is a committee
member's (`fundingChange` `link` / `attest`; the decision keeps `via`). Both
are the app server's, never a person's: refused without its key in
`x-register-attest`, of which the settings hold only the sha256. A decline is
made here. Send to Terra is off the bar (the door's action stays). Held by
`tassess.js`, `scripts/test-site-crm.js` and `check:workspace`'s
`flow /portfolio.html (assessment)` on the real library.
`docs/PORTFOLIO-ASSESSMENT.md` carries the design and the honest list.

**The site assessment** (2026-11-09, `docs/PORTFOLIO-ASSESSMENT.md`;
`api/_lib/portfolio/assess.js` and its door `assess-door.js` on
`api/site-crm.js`, drawn by `omega-portfolio-assess.js`) sizes compute, a
battery and fast charging on each site's free power. Rules that came later
the same day, each in Tommy's words in the doc:
- **One right-sized pod a site**: 75, 150, 350, 500, 750 kW (Nano pods,
  under 1 MW of IT) and 1 MW (the Micro pod), the largest single unit the
  power carries, never a row of 75s; only the Micro pod repeats. The
  chiller's power is inside the PUE and said (`compute.cooling`); the pad is
  not modelled and says so. Beside the pod the answer carries `pairing`: a
  battery on the kW the pod leaves, the one hybrid that is modelled.
- **Electricity is the site's**: its own price, else the rate book for its
  ZIP (`rateOf`), never one flat default for every site.
- **Compute on the offtake partner's figures** only where the workspace asks
  (`portfolioAssessment.compute.basis: 'partner'`): Lightsmith's stated
  $35M / $26M a year / $4M utility for 1 MW is ONE record,
  `compute-contract.js PARTNER.reference`, unverified, run through the one
  contract engine twice (this site's electricity, and their utility figure)
  and both shown. The revenue is a figure, never a contract.
- **Compute by chip, on the pod maker's own sheet** (2026-11-11, Tommy:
  "Let's base it off the chips this is the first real spec sheet we have
  received"): `api/_lib/pod-spec.js` is the ONE record of the maker's 1 MW
  pod (1 MW of COOLING, design pPUE 1.091, one to four stand-alone pods a
  site) and what it carries by chip: 432 RTX PRO 6000 (430 kW of IT), 288
  GB300 (600 kW, 680 at peak), 288 Vera Rubin (748 or 908 kW). Read only
  where the workspace asks (`portfolioAssessment.compute.basis: 'chips'`;
  the sheet is the maker's confidential document, never a default): every
  configuration that fits is priced by the one contract engine on its own
  GPUs, at the chip's public reference or the workspace's own price
  (`compute.pod.prices`); a chip with neither shows no return, a chip the
  library does not carry is sized only; capital is the engine's estimate
  until the maker quotes (`compute.pod.costUsd`). The heat is the sheet's
  table, never interpolated; the checklist reads no water, two routes, the
  pad and the feed off it. **The maker's site and power requirements**
  (2026-11-21, Tommy: "Here are site screening requirements for compute";
  `POD.siting`, `QUESTIONS`): a pod is SCREENED on a connection carrying
  1,000 kW continuous whatever chip is racked (the chip's own draw prices
  the electricity, never the fit), the transformer on file is judged
  against 1.25 MVA a pod (`compute.transformer`), the supply is 415Y/240 V
  at the pod (the overview's 480Y/277 V kept and the difference said), and
  the maker's twelve questions are answered off the record as On file,
  Screened or Missing (`compute.asks`), never invented. **It is the BASELINE** (Tommy: "We need to note
  that our baseline data comes from here"): `POD.baseline` names what it
  covers (the physical figures) and what it does not (the pod's price, the
  GPU-hour price, the offtake), and is the first note under every answer
  sized on it. `tassess.js` C01 to C06.
- **The solutions, and the one picked for a site** (2026-11-21, Tommy: "show
  a runware system set up and a lightsmith energy and an armada … select
  that based on the site"): `assess.js SOLUTIONS` (runware: the pod by chip;
  lightsmith: the partner's container on the partner's figures; armada: the
  ONE published unit on file, the 1.77 MW Leviathan on 119 × 45 ft, its
  chips and price NOT on file so it is priced as generic compute of that
  size; omega: the skid and pods by size). Every answer carries
  `solutions` (each sized by its own rule, with its return and space score,
  said not to be like for like), and `assess-solution { site | ids[],
  solution, chip? }` stores `assessment.solution`, which makes that system
  the site's compute answer (`solutionCfg`: the workspace's settings with
  that basis; `default` withdraws). The workspace's basis stays the default.
  `tassess.js` V01 to V03.
- **Space on the lot** (2026-11-21, Tommy: "We need to have a space analysis
  on the sites as well based on the parcel"): `assess-space.js` is the ONE
  rule. `measure` runs while the parcel's outline is in hand (the screen's
  parcel step, and `assess-space` for a site already screened: the parcel
  and FEMA's USA Structures through `structures.js`, never the grid screen)
  and keeps only a summary on `assessment.parcel.space` (the lot, the
  buildings, what is clear of the lot line and of them by a stated 10 ft
  each, the largest clear rectangle, the clear runs by width); the outline
  is never stored. `spaceOf` (pure) judges each use's pad at every
  assessment: the pod maker's 21 × 9 ft, the partner brief's 50 × 60 ft for
  a container and its coolers, the skid; a unit with no footprint is judged
  against the container's as an upper bound, a battery and the dispensers
  are NOT judged and say so. Clear ground is the public record's: parking,
  paving, easements and the zoning setback are not read, so a fit is never
  "the pad goes there" and the checklist item is Screened, never Done.
  `tassess.js` S01 to S05.
- **The lot is the editor's parcel API, and a miss says why** (2026-11-23, Tommy, of a Space column reading
  "–" on every site: "on the site map editor we have that parcel feature and api … this needs to be
  accurate"): the lot is `api/parcel.js`, Site Map's and Maximus's own door, the buildings FEMA's, never a
  second reader. Oklahoma and most of Arizona publish no parcel layer, so a lot there needs the licensed
  source (`REGRID_TOKEN` and a plan that carries it); a miss carries `licensed` (asked | not-on-plan |
  not-configured, never the key) and `assess-door.js missWords` keeps the sentence. The Space cell is never a
  bare dash (score and "1.2 ac · 18% built", **No parcel**, **Not read**); a run reads the lots of sites it
  kept as fresh (`assess-space`, five a call), never a site with no parcel record. The parcel cache stores
  the ring FLAT (`ringFlat`): Firestore refuses nested arrays, so it had never held a hit. `tassess.js` S06,
  `tparcel.js`.
  **The lot is read off the parcel TILES when the point lookup gives nothing** (same day, Tommy: "in our
  editor tool we have it pulling all the parcel data … so this should do the same"): the editor's lines are
  the licensed source's map tiles, a different subscription from its point lookup, so `api/parcel.js` reads
  the vector tile the point is in (`api/_lib/mvt.js`; zoom 16, 15, 14 while the lot is cut by the tile's
  edge; `source: 'regrid-tiles'`, `partial` when still cut), a refused key is said as refused, a run re-asks
  a miss recorded before the sources were named, and **Read lots** re-reads every unmeasured lot shown.
  **The lot comes from public data wherever a state publishes it** (same evening, Tommy: "we have it in the
  site map editor … this needs to work perfectly all over the country"): the 24 state and county layers that
  drew LINES in the editor and were never asked for a point now carry a `lookup` (each verified live), and
  Oklahoma, which publishes no ArcGIS layer, is read through OKMaps' own WMS GetFeatureInfo
  (`WMS_LOOKUPS`, one lot a call, never cached: the service is view-only). `skip` / `requireId` drop a
  layer's road and water polygons. `near: true` (the portfolio screen only, never the editor) takes the
  nearest lot within 100 ft when the point is on a road and says so (`nearest`, `nearestFt`). Texas,
  California statewide and Oregon publish pictures only: there the licensed key is the only outline.
  `node scripts/check-parcel-lookups.js` is the live check.
- **The space score** (Tommy: "something we can look at and score in the
  portfolio"): `assess-space.js scoreOf`, 0 to 100 for the compute pad on
  the clear ground (60 and up fits, 85 ample, under 40 no room, an upper
  bound held at 70, not judged is no score), its own sortable *Space*
  column on the register, printed with its rule on the card and report. The register cell LEADS WITH THE
  ACRES (2026-11-23, Tommy: "should it just say how much space like acres"), then the share that is building,
  then the fit and its score; the column sorts by acres.
- **The offtake partner's figures AS WRITTEN** (2026-11-21, Tommy: "use
  these numbers to update the logic and engine for IRR calculation on
  compute"): the brief is the partner's confidential document, so its
  figures are the workspace's settings (`compute.reference.unit` and
  `.pricePerGpuHour`, staged with `set-portfolio-assessment.js
  --reference-json`), NEVER the repository's (`PARTNER.brief` keeps the
  footprint alone; tests use stand-ins). With them on file the partner basis
  runs `writtenCase`: the unit as sold on the site power it asks for, a
  price moving each contract year (the engine's escalator reaches −30%),
  the fee off gross, insurance as a share of capital and a fixed sum a year
  (`leanOperating`: nothing else), and BOTH conventions on the same cash
  (`irrPct` monthly, `irrYearEndPct` the brief's). Incomplete settings are
  no settings: the megawatt reference stands. `tassess.js` W01 to W03.
- **A utility-side upgrade request is a mark** (`assess-upgrade`): it sizes
  nothing today; what it would carry rides beside the answer. Every sized
  site under 1 MW carries the upgrade TO ASK FOR (`upgradeAdvice`, derived:
  what 1,200 kW free is short by, and the next size up), never a mark until
  a person makes it.
- **The funding list** (`portfolioAssessment.funding`, a committee named by
  staff through `scripts/set-portfolio-assessment.js`): there the finance
  marketplace stands down (`send-to-finance` is 409), a site is screened,
  submitted (`assess-fund-submit`) and decided by a committee member on a
  VERIFIED address alone (`assess-fund-decide`; staff are refused too). Core
  names nobody.
- **The gates and the review** are a workspace's own operating rules,
  never core's (`portfolioAssessment.gates` and `.review`): G0 to G6 are
  DERIVED from the record (`gatesOf`), OPEN is never failed, and the
  review's decision (own and operate, or portfolio / flip) stands only
  when every member has voted the same way (`assess-review-vote`, a member
  on a verified address; staff are refused too).
- **Closing a site** (`portfolioAssessment.closing`, `assess-closing`):
  purchased from the partner, the host agreement assigned to the workspace,
  a lease of the years it needs, each recorded by a person; site control
  (G0) passes when all three stand and the lease gate reads the new lease.
  The screen's lease years and the closing lease are two questions, never
  one number.
- **A withdrawn approval puts the site's status back** (`statusBefore`).
- **The diligence report** is the page's print of `GET ?assessment=1`
  (`OmegaPortfolioAssess.report`), from a hidden frame.
- The battery and fast-charging engines were checked against their source
  models and against an independent evaluation of those models' formulas
  (`tassess.js` E05, E06): a change in either engine's arithmetic fails
  there. The three returns are on three bases, each said.
Held by `scripts/tests/tassess.js`, `scripts/test-site-crm.js` and the
`flow /portfolio.html (funding list)` pass of `check:workspace`.

## Helios Intake (2026-09-30)

**Helios Energy Advisors' first-pass checklist, filled from the project and
sent from the editor** (Tommy: "help the client fill this out and autofill
as much as possible and then send to the email address for helios"). The
Output tab's *Helios Intake* (`omega-helios-intake.js`, ES5, on the `export`
cap beside Apply for Financing) gathers what the session knows — the
drawing, the parcel lookup, Grid Atlas, the substation lookup, the terrain
sample, the project mode and drawn POI, the imported bill, the Viability
Workflow's answers read off `localStorage` — and `POST /api/helios-intake`
is the ONE door: `draft` composes the answers with a source under each
(`api/_lib/helios-intake.js compose()`: read, never invent; a question the
platform cannot answer stays BLANK, never "Unknown"; a screening figure says
so in the sentence), `preview` fills Helios's OWN PDF by field name
(`forms/helios-first-pass.pdf`, pdf-lib server side from `vendor/pdf-lib/`,
as the EV workbook
fills United Illuminating's form) and hands it back, `send` stores it under
`projects/{id}/` in Storage, mails it to Helios with the sender and ClearSky
in copy (`mail.send` now carries `cc`/`attachments`), attaches a site-map
JPEG when asked, and records `projects/{id}.heliosIntake` plus
`intakes/{sendId}`. Text is transliterated to what the form's Helvetica
prints (`toWinAnsi`), measured as drawn, wrapped, shrunk and, only then,
cut, and `issues` says what was cut or changed before anything is sent.
Drafting follows the projects READ rule (never an `org_members` grant) and
the caller's plan (Omega Capital in a package; the editor's `export` or
the finance add-on on a legacy plan, `addons.judge`); sending is the
project's own workspace only, a record not pending/suspended/cancelled, no
personal domain, not a viewer, a verified email or `admin.clientAdmin` or
staff, five a project and twenty-five a workspace a day on counters no rule
opens, and a `sendId` claimed in a transaction so a retry never mails twice.
The editor's default BTM is not a choice and is never reported. Helios's
address is `HELIOS_INTAKE_EMAIL`, else
`fin_settings/dealroom.orgs.helios`, never a constant; unset means the
dialog says so and nothing is mailed. `scripts/tests/thelios.js` pins the
form's field names and the door. Design and the not-built list:
`docs/HELIOS-INTAKE.md`.

## Grid panel — Grid Atlas inside Site Map (2026-10-16)

**The FENECON demo flow is how the product works** (Tommy: "that's how the
Grid Atlas should work, and we should have the Grid Atlas built into the
editor"; `docs/GUIDED-SITE-FLOW.md`). Analyze › Grid Check
(`rb-grid-panel`, Omega Grid's, beside Grid Atlas) is `omega-grid-panel.js`:
the project's site point and the BESS Guided Build's unit (never typed),
the nearest substation from the Grid Atlas service the pre-screen already
calls (`OmegaGridPrescreen`, `/api/grid-atlas`), then the serving utility
and the circuit at the parcel from the national door Omega Prime asks
(2026-10-17: `GV.hosting` → `POST /api/hosting-capacity` with the point,
the unit and that substation; National hosting capacity, below), NET of the
queue where the utility publishes one beside a gross figure, and the
verdict — Fits / Fits only smaller / Needs a study, and the substation's
chip — in the same answer from `api/_lib/grid-verdict.js` (a battery is
judged on the LOAD side where its utility publishes one, 2026-12-29: the
room is that side's, the generation side is listed after it, and a fit it
does not carry is amber; gated as
`/api/grid-atlas` is; every threshold is server-side). Every coverage case
is drawn as Prime draws it (the utility's name, who may serve the point
wherever no figure is read or more than one utility is mapped, where the
power comes from, the provenance and the door's request log, the utility's
own map), the queue and side words
follow the answer (`queueNetted`, `basis`, a null `queuedKw` is "not
published", never 0), the panel names no utility of its own, and the
editor no longer loads `omega-comed-layers.js` (the Site Finder's). A door
that does not answer is said and records nothing. `S.grid` carries the
service's measurement plus `substation`, `circuit` and `verdict`
(`GV.fromHosting`, the record Prime writes), rides `saveProject()`'s
allowlist (with `savedBy`), is restored on load, and the pre-screen keeps
the panel's answer when it re-measures the same point.
`scripts/tests/tgridverdict.js` (the real door on a fake network: ComEd's
sentence byte for byte, Mesa AZ). **Site Plan's Grid Atlas layer**
(`omega-editor-v2-grid.js` in `editor-v2.html`) asks the same door the same
way: no routing by state in the browser (Illinois outside ComEd is asked
too, where it once was not), its card's lines drawn from the answer (the
same who-serves list, a line each, what cannot be the point's in a fold)
with the utility's own map as an https link, and `editor-v2.html` no longer loads
the ComEd module; `scripts/tests/tgridlayer.js` runs it on the real door.
`scripts/render-grid-panel.js` (in `check:pages`) holds both in Chromium:
Site Map's Grid Check at ComEd, Mesa (and with the city's map down) and on
a 390 px phone, and Site Plan's layer at its Phoenix sample and at Mesa, on
a desktop and a 390 px phone. The standalone Grid Atlas and Site Finder stay for
prospecting many sites. Both the panel and Omega Prime ask through ONE
client, `omega-grid-verdict.js` (the national door, `/api/grid-verdict`,
the coverage words `COVERAGE`, the `grid.*` record shape, and who may serve
the point, `whoServes`: each utility with what it publishes, the route it
offers instead and its own pages, the ones that cannot be the point's
folded with their reason; 2026-10-20, held word for word to Prime's own
`candidatesBlock` by `tgridverdict.js`, `tgridlayer.js` and the render check). **Omega
Prime sets up the real project** (2026-10-16,
Tommy: "it does the set up and system like the artifact sandbox"), and
**carries it all the way to Omega Teleios** (2026-10-17, Tommy: "print a
quote … cleancell's bess specs … remove fenecon … when we open in site map
editor it needs to transfer over what we drew … save this process … send a
simple proposal out that matches the tenant's details … track them … if it
gets approved then it goes to omega logic to be fulfilled and when it is
fulfilled … Omega Teleios (which means complete)"). `omega-prime.html` runs
Site → Grid Atlas → Circuit → Load → Design → Proposal → Track. **Prime's
own drawing (Design) is what the proposal is priced from**; Site Map is the
detailed engineering editor a design is sent to, never its design of record
(2026-10-20, Tommy: "this should come from the prime editor we used … the
site map editor is for our detailed engineering drawings"). A site with no
proposal out and no order can be deleted from *Continue a site*; the guide
panel moves (kept per browser, docked on a phone):
- **Units.** `omega-prime-project.js units()`: the workspace's own products
  (a `PLACEHOLDER SPEC` row dropped), then Clean Cell's Rev H reference units
  biggest first (LG JP-2, Smart Module, CC290/125, through
  `omega-cleancell-catalog.js entries()`), then the CleanCell R60 (`PP.R60`,
  pinned figure by figure to editor.html and `api/_lib/omega-core.js`).
  FENECON's Industrial XXL only in FENECON's own workspace, first. EV
  charging, Solar, Compute and Microgrid (main #348) list the editor's own
  catalogs through `PP.forType`; a unit that is not a battery
  (`PP.screenable`) is quote required, sized in Site Map: named utility,
  nothing judged, priced or built as a battery. A unit whose maker has
  not released its footprint is drawn at its REFERENCE size (2026-10-20,
  Tommy: "it does it for fenecon unit but not on cleancell get that
  fixed"): the CC290/125's reference cabinet, a 20 × 8 ft container where
  the brochure names one (LG JP-2, Smart Module), `footprint: 'reference'`,
  said to be confirmed on the submittal everywhere it shows; the rep's
  typed submittal size replaces it; a unit with no figure at all stays a
  marked point. **A proposal quotes only a unit the list offers**
  (2026-10-20, from the ClearSky workspace: Preview on a site set up on the
  XXL before 2026-10-17 answered "not in your workspace’s list any more;
  choose it again in Omega Prime", and a started site has no picker): a
  site keeps the unit it was drawn with (`PP.unitFor`), but
  `PP.offered(list, unit)` (the list's entry by key, else the same SKU, its
  own figures) is the ONE rule the quote door's preview, save and send and
  the order hand-off (`prime-order`) resolve it by. `GET
  /api/customer-quote?projectId=` returns `unit {offered, choices}` and
  Prime's Proposal step then asks for the unit to quote from that list,
  Preview, Save and Send held, the drawing kept (area, unit point, service
  point, conduit; the gear placed for the new unit, the circuit asked again
  for it), patched with `unitChanged`; a proposal saved on the old unit then
  reads as changed and is saved again before it goes out.
- **The record.** The project is CREATED at Start (`projectDoc`) and the
  address becomes `/omega-prime?id=`; every change after is one debounced
  dotted `patch()` (`prime.*`, `grid.<part>`, `load`; never a drawing key;
  `updatedAt`/`bessList` only until Site Map has saved), flushed before Site
  Map, the Run or the proposal door read it. `restore()` resumes the whole
  session; Site Map's Push to Prime / Push to Logic
  (`?addr=&project=&step=logic`) resumes a project Prime made as itself
  (`step=logic` is Track) and otherwise starts Prime on its address, never
  attaching to a drawing it did not make. A footprint the maker has not
  RELEASED (`dimensionsStatus`) is unknown until the rep types it.
  `prime.layout` is v2 (`arrange()`: the unit long axis east–west,
  its transformer then disconnect in a row east of it, 5 ft clear, a gear the
  unit integrates not drawn; `conduitPath()`/`pathFt()` = editor.html
  `_groundPolyFt`; FNV-1a `hash`), `prime.run` keeps the Run's input
  (`runInput()`, the ONE price-site input browser and server compute).
- **Circuit.** `GV.hosting` → `POST /api/hosting-capacity` (national hosting
  capacity, below); the page names no utility of its own. The Load step asks
  `/api/utility-rates` with the territory's `eia` and `name`.
- **Open in Site Map** builds Prime's drawing in the EDITOR, exactly as drawn
  (`omega-prime-handoff.js` on `omega:project-rendered`, which `doRender`
  dispatches last): a `zonebox` for the BESS area, `_evAdd` evgear
  bess/xfmr/disco/service at Prime's centres and true footprints,
  `autoWireConduit` pad legs and the service run PVC-UG trenched on Prime's
  L, one `omegaHistBatch`, then `saveProject()` (so `savedBy` rides); the
  save adds only `prime.builtAt`/`prime.builtHash`. Never twice, never over a
  drawing, never without a live map; the Guided Build is only the fallback
  (`from=prime`, nothing placed). `_ppCollectFleet` carries `catalogKey`, so
  the Run prices the R60 by its key. `scripts/tests/tprimetransfer.js`.
- **Proposal.** `customer_quotes/{qt-…}` (Admin SDK only) through
  `api/customer-quote.js` on `api/_lib/customer-quote.js`: the price is re-run
  on the server from the project's own `prime.layout` and unit through
  price-site `_helpers`; the rep sets a margin % (default 20) or a total, never
  a body total; the customer view is an allowlist (never cost, margin or
  markup). The seller's letterhead is `deck-brand.brandOf` plus
  `omega_orgs/{org}.company` (written through `/api/tenant-branding`,
  `deck-brand.cleanCompany`; never in `tenant_public`; `billing/profile`
  when absent). `omega-quote-deck.js` is the ONE renderer (Prime's Proposal,
  the Quote Desk's Print, the public `quote.html`): no money arithmetic, the
  site plan in Web Mercator on Esri World Imagery export layers with the
  drawing on top ("Imagery © Esri"), proved aligned by `tquotedeck.js`.
  THREE PARTS of one record (Tommy: "send a site map and a proposal"):
  `opts.part` 'proposal' (all of it), 'quote' (the priced summary, no plan)
  or 'sitemap' (the drawn plan on its own page with what is on it, no
  money); Prime and the Desk print each, the customer's one link opens on a
  Proposal · Quote · Site map bar (`#sitemap` from the email's second link),
  `scripts/tests/tquotedeckparts.js`.
  Send follows the Helios door (own workspace, verified or `clientAdmin`,
  `sendId` claimed in a transaction, 5 a quote and 50 a workspace a day,
  each send a new 48-hex key, only its sha256 stored); a white label without
  a verified `mailFrom` sends a link only. `quote.html` is public like
  `proposal.html` (no tenant runtime, no Firebase, no-referrer): view (counted
  in the door, sent → viewed), approve (the snapshot the customer saw),
  decline, ask. Editing a sent quote returns it to draft and kills the link.
- **Approved → Omega Logic.** `api/_lib/prime-order.js` makes ONE order in the
  SELLER's own workspace (the quote's orgId; Tommy: "take us to the logic
  function of the tenant I'm in"): `prime_<key>`, status `new`, awaiting the
  office's price — never priced or accepted automatically. The line is
  checked by `order-lifecycle.po` against the seller's published products;
  a battery the seller has not published rides as `{reference:true, mfr}`
  with `procure {mfr, sku, model}` (bought in). A seller not on Omega Logic
  gets `handoff.error` in plain words; POST `handoff` retries.
- **Track.** `api/_lib/teleios.js ladder()` (derived at read time from
  `office-stage`, `portal.milestoneOf`, custody/coverage; no price): Proposal
  (saved, sent, viewed, approved) → Omega Logic → Delivery → **Omega
  Teleios** (on site, every warranty live: at least one on file for every
  unit). A bought-in battery with none is held and named in `need {serial,
  sku, mfr}`; Track's Omega Teleios card opens that unit's passport
  (`/logic-custody.html?org=&serial=#passport`), where the office records
  the maker's warranty (custody, above). Its Omega Logic link is
  `/omega-logic?org=<the workspace you are in>&order=<id>#orders`. The Quote
  Desk's third tab, Customer quotes (`rfq.html#customer`,
  `#customer-<id>`), lists them on `GET /api/customer-quote?list=1`; Today
  ranks them (79 approved waiting, 71 viewed no decision, 48 expiring, 41
  never opened; fourth KPI "Quotes out").
- **Connected everywhere it is listed** (Tommy: "when I open a project and it
  was made in Prime, I should be able to access what I had made in Prime, and
  the quotes I had sent out … this is so vital"): a project with `prime`
  carries an Omega Prime chip (`/omega-prime?id=`), its proposal's standing
  from the server's mirror `prime.quote` (linking to
  `/omega-prime?id=&step=track&quote=`) and its order in this workspace's
  Omega Logic, on the Projects list (`projects.html primeCell`, with a "Made
  in Omega Prime" filter) and the In flight cards (`workspace.html
  primeRow`); Site Map shows the way back for a Prime-made project.
  `scripts/tests/tprimelinks.js` and the Projects sweep.
Held by `scripts/tests/tomegaprime.js`, `tprimetransfer.js`, `tquotedeck.js`,
`tquotedesk.js`, `tteleios.js`, `scripts/test-customer-quote.js`,
`test-prime-order.js` and `scripts/render-omega-prime.js` (in `check:pages`:
the real doors on the doubles, resume, a 390 px phone, and Mesa AZ).

**National hosting capacity** (2026-10-17, Tommy: "it should not just run
comed information if its outside of comed it needs to look via api for the
utility details"; IL FL GA NJ AZ CA CT MA RI; TX 2026-10-28; DE DC MD PA 2026-12-09,
`docs/HOSTING-PJM.md`). `api/_lib/hosting-sources.js`
is the ONE registry (server-only; the browser gets the answer and
`GET /api/hosting-capacity?coverage=1`, never a URL or field name): every IOU
and large public system in the nine states, `verified` (ComEd, Ameren IL,
PSE&G, JCP&L, ACE, Rockland, PG&E, SCE, SDG&E, LADWP, Eversource CT and MA
through Envelio's JSON with the legacy maps as fallback, UI, National Grid
MA, RI Energy), `account` (Georgia Power, Unitil) or `none` with the
utility's own process named. ComEd is read only through `comed-service.js`.
`api/_lib/utility-territory.js` names the candidates (state layers, the
EIA-861 national layer, Census places); the wire is the candidate whose
published map answers at the point; overlaps are never answered with
confidence (`ISLANDS`: SRP's boundary encloses APS and City of Mesa islands;
a city's own utility stays a candidate when the point is inside the city)
unless the utility's OWN service-area map settles the point
(`SERVICE_AREAS`, 2026-10-20, Tommy's 29 W Main St: the City of Mesa's
electric service area off the city's GIS, asked with its polygon; 40 m or
more inside names the City of Mesa with confidence, nearer the edge it is a
candidate, outside its stand-in is weak and SRP's caution names APS's
islands alone). SRP's and APS's own boundary layers are licensed to their
own apps and are never asked; a person gets each utility's own lookup.
Arizona is checked utility by utility in `docs/HOSTING-ARIZONA.md`: no
Arizona utility publishes distribution hosting capacity; the ACC-regulated
ones answer a Pre-Application Report (A.A.C. R14-2-2616), SRP screens
inside its own review. Every candidate in the door's answer carries what its
utility publishes (`HS.publication`: the words, the `route` it offers
instead of a map, its own page and `check` lookup), and Prime's Circuit step,
Site Map's Grid panel and Site Plan's layer list them wherever no figure is
read or more than one utility is mapped (`GV.whoServes`, the one list).
`POST /api/hosting-capacity` judges with `grid-verdict` in-process (a null
queue is "not published", a netted queue is not subtracted twice, a
generation-only figure for a battery says so; a side that did not answer is
said not to have answered, never "not published"). Only strong candidates
are probed, and the answer is confident only when every other strong
candidate's own map was asked and came back empty (a co-op or city with no
map beside an IOU is never ruled out). Queue rules per source: `subtract`
(ComEd, ACE — after which ACE's restriction cap applies), `netted` (PSE&G),
`context` (a section figure beside a feeder queue: PG&E, SCE, SDG&E, National
Grid, Eversource, RI, UI, JCP&L, Ameren, Rockland). `hosting_cache/` is Admin
SDK only and keeps only WHOLE answers: 7 days a hit, 24 h an empty, 1 h a
stand-in copy read after the primary failed; never an error, a timeout or a
partial reading (a layer, join or season that did not answer); SDG&E is
never cached.
`scripts/tests/thostingsources.js`; `npm run check:hosting` is the live check.
**The study is judged on the card's circuit** (2026-12-29, Tommy, of a study at
6100 S King Dr on another circuit than the card's: "this is a big no no").
ComEd publishes twelve circuits there; a caller that stands on one names it
(`circuit` on `POST /api/hosting-capacity`) and the door judges that one,
`asked` saying whether it is still published; with none named its ranking
stands. The study says how many there are (`feasibility.js circuitsWords`).
**The figure reaches the screen, the assessment and Grid Atlas** (2026-12-10, Tommy:
"make sure this data all gets reflected into the IRR tool for solela when we
run reports and screening and also when we use the grid atlas"): the door
answers `best` as an INDEX into `circuits[]`, and `grid-screen.js fromHosting`
reads that shape (it once read `best` as the circuit, so no screened site ever
kept a figure; `tgridscreen.js` G04 runs the real `compose` into it). A screen
keeps every side the utility publishes, its range, queue and restrictions,
`direct` and `verify`; with no figure from the utility's own feed it says
"Verify with <utility>", never a number (`assess.js` `power.hosting` /
`power.hostingVerify`, the card and the report's `hostingWords`). Grid Atlas
asks the door once a pin (`hcEnsure`, `hcBlock`; `grid-atlas-dd.js ckHosting`
is conditional on a published figure, never a pass; `tgridatlashosting.js`).
The Site Finder is internal to Solela and, since 2026-12-29, Wolf Industrial
Partners, never a paid product; a listing with no
utility feed shows the nearest substation from federal data, said to be so.
**A Site Finder listing carries its own utility's answer** (2026-12-09, Tommy:
"the software needs to take the information and merge it together like it did
for the other sites"): `api/site-catalog.js` `action: 'circuit'` asks this door
in-process for ONE listing when its card opens, and `readListings` (the
scheduled worker) asks the same question for every listing in states whose
wired utilities are all on `listing-circuit.js BULK`. Readings live beside the
catalogue (`sitefinderReads…`) and are laid over its rows at read time, in the
shape ComEd's pass writes; never a map that did not answer, a guessed utility,
a half read or SDG&E. A utility joins `BULK` only after its `termsNote` is
read (Ameren is never on it). `tests/listing-circuit.test.js`.
**The maps are drawn outside ComEd too** (2026-12-10, Tommy: "the hosting
capacity maps for the other states and utilities that are not ComEd are not
showing up"): `GET /api/hosting-layer` (`api/_lib/hosting-layer.js`, the
national door's gate) answers a map view with the shapes each `BULK` utility
publishes and the kW the registry's own reader takes from each, and
`omega-hosting-layers.js` draws them under the Site Finder's pins from the
same checkbox as ComEd's layer (the phone app `portals/sitefinder-app` from
its Capacity switch). The generation side as published, joins not
applied: the picture is context, the card is the answer. Never a service or a
field in the browser. `tests/hosting-layer.test.js`; `docs/HOSTING-PJM.md`
says which utilities are in PJM.
**A battery is sized on the load side, both sides are said, and a published
figure is never a No-Go** (2026-12-23, Tommy, with ComEd's own map beside the
card for H321 in Albany: "make sure in the site finder that the information
here is correct, we need to properly reflect the net load capcity for bess";
2026-12-29, asked which figure a battery there should be sized on: "Use net
load"; asked whether to ship ComEd alone or put the other utilities on the
same rule first: "Extend to others first"; and, with ComEd's map for 480-484 W
16th St, Chicago Heights beside a card that read 0 kW and "No capacity": "we
are not giving accurate deatils and this is a huge issue … we need to make
sure we are putting in the score card the right data to select if we can put
a battery on that site and what size"). **ComEd's fields are confirmed from
ComEd's own map configuration, never from their names**
(`docs/HOSTING-CAPACITY.md`, *ComEd's fields, confirmed*): `EV_HC_kW` is
Estimated Net Load Capacity, `PV_HC_kW` Estimated Net Generation Capacity,
`FDR_Q` Feeder DER in Queue (generation waiting to connect), `FDR_BP` Battery
Profile exists?, `SS` the Substation and `SS_N` its ALIAS, `FDR_N` the Feeder
Alias; `BESS_HC` is in no popup: it is the COLOUR of ComEd's map, the smaller
of the two sides. The Site Finder sized a battery on `BESS_HC` less the queue,
headed it "Estimated Net Load Capacity" and printed the alias as
"Substation": F575 (790 kW of net load capacity, no generation capacity) read
0 kW, "No capacity", energy score 3, and the site was called a no-go.
`comed-service.js` asks for all ten fields the popup prints; the dataset and
its `DEC2026` layer are unchanged, and neither proxy strips a field.
**The rule, in the Site Finder**: the battery's figure (the size, the circuit
the score card is fed, the ledger, a hold, the filters, the pin, the shaded
layer in storage mode) is the LOAD side as its utility publishes it, on every
utility the registry reads a load side from (`listing-circuit.js LOAD_SIZED`,
25 of them, held to the registry's verified `publishes.load` entries by
`tests/listing-circuit.test.js`). The queue published with a hosting figure
is generation and is never taken off the load side (a queue of LOAD comes off
where that utility's own rule subtracts one, and rides beside where the rule
shows one: `circuit.loadQueuedKw`); a range is its low end with the range
kept (`circuit.band`); a utility whose load side is a range or has its own
queue (`LOAD_WHOLE`) is sized on it only from a reading that carries the side
whole and says "Load side not read yet" until it is read again
(`circuit.loadPending`); FirstEnergy Ohio publishes it on a map of its own
(`LOAD_APART`: the pass asks the door its load question too); a restriction
on new DER is said on the generation side, never as the size; with no load
side published the figure is the both-ways one less the queue, and a blank is
never a zero. A utility that publishes generation only (Potomac Edison,
SMECO, Dominion, Consumers, Duke in the Carolinas, National Grid MA, Rhode
Island Energy) keeps its figure and says "Generation side only". ONE rule in
three readers on ComEd's wire, held together by `tcomedsides.js`:
`omega-comed-layers.js sizeOf` (`FIELD.bess` is `EV_HC_kW`),
`circuit-attribution.js sizeOf`, `listing-circuit.js applyTo`. The ledger
keeps which figure an entry is (`basis`, with `basisAt` equal to `readAt` on
the shared `circuitCapacity` record or it is not trusted); a row sized before
the rule is sized again from the record it carries (`resizeRow`). "Net" is
ComEd's word and no other utility's.
**Nothing a published figure says is a stop** (2026-12-29, the task's rule:
"the tool must never auto-declare a site No-Go from hosting capacity alone";
hosting capacity is verified manually first). `capStop(r)` (the page and the
phone) is the ONE answer for a circuit with nothing left, and it is always a
review, in amber: "Under review — ComEd publishes 0 kW of net load capacity
on W109", with what was read (a queue as the utility publishes it, never the
part the ledger took off), what to ask, and `verifyMapLink`, **Verify on
ComEd map** (ComEd's own app, which takes no centre in its address, so it
opens the map and not the site). The pill is never `blocked`, a pin is never
struck out (Verify · Gen N kW · Load N kW · Claimed · Over), `decision(r)` has
no blocker to give, and the ledger's `closed` says why (`why`: none · queue ·
claims; "0 kW published" · "Taken by the queue" · "Circuit taken"). Only a
circuit our OWN claims hold is said as a fact, with nothing to verify. The
studies follow: `feasibility.js` (`VERSION` 4) answers `verify`, "Under
review: verify with the utility", where a capacity that was read is under the
floor, and the three gates (`bess-qualification.js` `VERSION` 2) a
Conditional capacity check and `Active / Screening`; this replaces the
2026-12-27 gate rule that a READ capacity under the floor was a No-Go. A
No-Go is the lot's alone: a parcel read whole that fits no enclosure.
**The storage verdict** (`storageVerdict`: the card, the phone, the Capacity
Finder's point panel; only where the card's figure is the load side; it
computes no size) says which battery the two sides describe: load and
generation above zero, export-capable up to the smaller, and non-export or
limited-export up to the load side; load above zero and no generation left,
a non-export or limited-export battery behind the meter up to the load side,
export needing the utility's study (amber); nothing on the load side, the
utility's pre-application report and manual verification (amber). The sizer's
figure is net load ("Use net load"); the smaller side is said in that line
and is never what the card sizes on.
**The names are the utility's**: a row's `sub` is ComEd's alias, and the
card, the panel, the phone, the study and the exports say Substation TDC457 ·
alias S0589, Circuit F575 · alias F3563 and Battery profile exists?
(`comedNames`, `circuit-attribution.js publishedOf`, the door's `alias` /
`substationName` / `batteryProfile`); the published record is in ComEd's own
labels and order (`COMED_LABELS` / `COMED_ORDER`: net load is `EV_HC_kW`, and
`BESS_HC` reads "Estimated Hosting Capacity, both ways (map colour)"); every
circuit ComEd draws over a point is named with its own figures (`othersOf`);
a card a live check confirmed keeps that standing through a redraw
(`keptCheck`).
**A saved site and an export keep both sides and which one was used**:
`loadCapacityKw`, `generationCapacityKw`, `hostingCapacityKw` and
`capacityBasis` (`load` · `generation` · `both`) on the starred site
(`omega-site-saves.js capacityOf`, `capacityFields` on the page); the CSVs'
`load_capacity_kw`, `generation_capacity_kw`, `both_ways_kw`,
`published_queue_kw`, `capacity_basis`, `feeder_alias`, `substation_name`,
`substation_alias`, `battery_profile`. The older `Substation` column still
holds the alias, so a sheet joined on it keeps working.
**The national door judges a battery on the load side too** (2026-12-29,
Tommy, asked whether Omega Prime, Grid Check and the portfolio screen should
judge a battery on net load as the Site Finder does: "Yes, use net load").
`api/hosting-capacity.js compose` asks `listing-circuit.js loadSized(key)`,
the ONE list (`LOAD_SIZED`, the Site Finder's own; never a second copy), and
for a storage question at a circuit that carries a load side
`hosting-sources.js body(…, { sizeOnLoad })` hands the engine both sides
whole (`sized: 'load'`, `load`, `gen`, as `sidesOf` gives them).
`grid-verdict.js` (`VERSION` `grid-verdict-v2`) judges the LOAD side: its
figure, its own range at the low end and its own queue by its own rule
(`loadSide`; the DER queue is generation and is never taken off it), on the
states and thresholds it always had. The generation side is said AFTER the
judgement, as what sending power back has (`genSide`: its queue by its rule,
a restriction on new DER, what is left; `export` none · limited · full ·
open · unknown, `exportKw`), and a fit the generation side does not carry in
full is a fit WITH A CONDITION (`verdict.caution`): amber in Prime (`verdict
warn`), Grid Check (`data-state="ok"`) and Grid Atlas, never green and never
a stop. F575 with a 250 kW unit reads "Fits", amber: "Circuit F575 has about
790 kW of room on the load side, which a battery is sized on: 790 kW
published. … The generation side has no room (0 kW published, none queued):
a battery here does not export, or limits its export, and sending power back
to the grid needs the utility's study." A restriction on new DER that binds
(ACE, Pepco, Delmarva) no longer caps the battery's figure: it is the
condition on export, with "ask it whether it also holds a battery that does
not export" (the owner may overrule this). Between circuits the same
distance from the point the one with the most room on the load side is the
one judged, as `circuit-attribution.js pick` does. The both-ways figure is
kept (`circuit.both`; `bothKw` on the record), a generation side whose map
did not answer is said so and never "not published" (`genUnanswered`), and a
load or an export question, a circuit with no load side, a utility that
publishes none, and FirstEnergy Ohio (`LOAD_APART`: its load side is a map
of its own, which the door's battery answer does not read) are judged as
they always were. The answer also carries `battery { sizedOn, kw,
publishedKw, queuedKw, queue, exportKw, genKw, genQueuedKw, genQueue, capKw
}` for a reader that asked ANOTHER question (the portfolio screen and the
feasibility study ask about a LOAD), **by what that question read**
(`listing-circuit.js questionReads` on `hosting-sources.js batteryReads`,
by the map that answered): a question reads only the layers marked for it,
so the block is given only where the load figure in the answer is the one a
battery is sized on (never Rockland's EV headroom or United Illuminating's
EV map, which a battery question does not read; FirstEnergy Ohio's load map
is, as on the Site Finder), and a generation side the question does not
read is `genNotAsked`: never "not published", never "did not answer". A
load question reads both sides at ComEd, PECO, PG&E, SCE, SDG&E, LADWP and
Eversource's navigator; the load side alone at the fifteen whose generation
side is on layers of its own (`thostingsources.js` holds the three lists,
so a layer that moves is seen). `grid-screen.js batteryOf` keeps the block
on the screen (that library still requires only the rate book and the
market resolver), `assess.js batteryOf` reads it (a screen taken before has
both sides and no block: the load side is the size and the generation side
AS PUBLISHED is what may be sent back, `queueRead: false`, only where the
record's `utility.key` is a utility whose load answer is the battery's; a
record that names none is not guessed at), `feasibility.js powerOf` takes
the generation side from it (what is left after ITS queue: a load answer's
`queuedKw` is a queue of load), the card says "the generation side is not
read at the screen, so what it can send back is the utility's map to say"
for `genNotAsked`, the flag reads "A battery here is sized on the load side.
The circuit's generation side has no room (F575), below the 600 kW sized
here: a battery that size does not export, or limits its export, unless the
utility's study allows more.", and only an answer the reading changes is run
again (`'battery-on-load'` in the input hash; the assessment's `VERSION` did
not move and no site is screened again for it). Three more readers follow it:
the battery study's first gate says the DER queue the block carries ("DER
queue 11,610 kW" at F573, once "queue not published"; a queue not read is
said so: `bess-qualification.js queueWords`), the diligence keeps the
circuit's names and the block with its screen and its line says both
(`portfolio/diligence.js`, D26 holds it to `names()`), and the land desk
writes the load-side room on a parcel (below). Grid Atlas's pin and
checklist read the room off the door's own verdict (`hcSized`, `ckHosting`;
it asks a battery question). `circuits[]`, the cache and the
registry's `VERSION` are unchanged, and "Needs a study" keeps its colour: it
is the load side that is short there. ONE rule, now in four readers:
`tcomedsides.js` holds the door to the Site Finder's three record by record,
and the engine's `loadSide` / `genSide` to the listing reader's; a project
judged under `grid-verdict-v1` keeps its verdict until it is checked again.
The door's readers NAME the circuit by ONE rule,
`omega-grid-verdict.js names(c, utilityKey)`: Omega Prime's Circuit step, Site
Map's Grid Check, Site Plan's layer and the proposal's site line
(`api/customer-quote.js` requires the client) print "F575 (alias F3563)" and
"substation TDC457 (alias S0589)"; ComEd's alias is never printed as the
substation, a project whose circuit was read before the names were carried
says "substation alias S0711" (and its "queue report F1978" reads as the
alias it is), every other utility prints as it did, and the project's
`grid.circuit` / `prime.hosting.circuit` keep `alias`, `substationName` and
`batteryProfile` only where the door gives them (`tgridverdict.js`,
`tgridlayer.js`, `scripts/test-customer-quote.js`). The pages still name no
utility of their own. Grid Atlas reads the same door at a pin: its words name
each side, the load side first (`hcSummary`; a storage figure only where it
is not the smaller of the two, `hcBothWays`), and its battery checklist's
hosting row is a risk only when NOTHING is published on either side
(`grid-atlas-dd.js ckHosting`; capacity on one side is conditional and says
which; `tgridatlashosting.js` 5c). Also unchanged: the Capacity Finder's scans, reports
and CSVs (a scan ranks on the field its Battery option names, `BESS_HC`, and
its "Substation" column is the alias; its point panel and deal header were
fixed), `BULK`, SDG&E never stored, the registry's and the readings'
versions. `docs/HOSTING-CAPACITY.md` (the mapping, its sources and the live
records it was checked against), `docs/HOSTING-PJM.md` seventh to ninth
passes, `docs/BESS-QUALIFICATION.md`; `scripts/tests/tcomedsides.js`,
`tsitefinderside.js` (every row swept for the old words), `tstar.js`,
`thostingsources.js`, `tfeasibility.js`, `tbessqualification.js`, the tests
under `tests/` for the three readers, and the F575 walk in
`scripts/test-sitefinder-ui.js` and `scripts/test-sitefinder-app.js`.
The **hosting scout** (`.claude/agents/hosting-scout.md`, Tommy: "if you need
to you can build a bot to do this") re-verifies the registry and the
territory layers against each utility's live maps, finds a moved or newly
published map, and opens a DRAFT PR with dated corrections; it never touches
the verdict engine and never merges.
Terms: the reads are public services; legal sign-off on each `termsNote`
before relying on them commercially.

## Omega Maximus — the editor maximum (2026-10-20)

**Omega Maximus** (Tommy, 2026-10-20: "we will call this tool Omega Maximus
for editor maximum") is the CAD editor at `/editor-v2` (`editor-v2.html`,
`omega-editor-v2-*.js`), beside Site Map, which it does not change. It was
built as "Site Plan" (handoff `OMEGA-EDITOR-V2-HANDOFF.md`); the keys stay
(`siteplantrial`, the `editor-v2` files and route, the `omega.design/1`
document, `editor: 'v2'` on a project), so saved projects and links keep
working; only what a person reads says Omega Maximus.

- **A module at $1,299/month** (Tommy: "maximus is a module that is $1299 a
  month"): `maximus` in `api/_lib/modules.js` (Advanced shelf, tool
  `siteplantrial`), no longer part of Omega Design. Price book **2026-11**
  sells it (`EXPLICIT.maximus = 129900`); 2026-10 is used and never
  repriced, so a module carries `since` and a book covers at least the
  modules sold as of its version (`pricebook.soldIn`, `sells`); every
  price read skips or refuses a module its book does not sell.
  **Existing subscriptions keep their book** (Tommy, 2026-10-20): the
  billing guard issues under the current book or the workspace's own pinned
  book when that is enabled and a release version (`package-billing
  issuable`, `scripts/tests/tbookpin.js`), so a workspace on 2026-10 renews
  at its prices; staff move it onto 2026-11 by activating it there (until
  then Maximus is not on its book). **Release it from `/admin/pricebook.html`**
  after the deploy: Seed (the code's book, switched off, on the company of
  the newest enabled release book, only with the dry run's hash, never over a
  stored book: `pricebook-enable.seed`) then Enable; no admin key on a
  laptop (`scripts/seed-pricebook.js` still works with one). Between deploy
  and Enable a legacy add-on and a pay-now signup wait; on QuickBooks,
  `module:maximus` via Bind.
  On a legacy plan the tool
  is Enterprise-level (a trial tries it, Standard and Deluxe buy the add-on,
  which switches `toolOverrides.siteplantrial` on).
- **One access rule** for its doors: `package-access.withModuleAnyPlan(caller,
  'maximus')`, a package by `modules[]`, a legacy plan by `addons.held`
  (the Modules page's rule), staff pass. Guided builds, 3D config and
  tiles, the component cost and the solar design ask it first;
  `GET /api/maximus-access` gives the page the same answer, and a signed-in
  workspace without it sees the price and Opt in (`/workspace#module-maximus`).
- **Run** (`omega-editor-v2-run.js`) prices the drawing on `/api/cost-rollup`,
  runs `/api/value-stack` on that cost and the solar year when an array is
  drawn; answers are kept on the drawing with the drawing they answered
  (stale is said), saved with it, never an undo step, and carried onto the
  project as `capex`, `capexAt`, `capexSource: 'site-plan'`, `incentive`,
  `annualRevenue`, `bessKw`, `bessKwh`. Every figure says screening.
- **Parcel lines** (`omega-editor-v2-parcels.js`): the ONE parcel list or
  Regrid's tiles through `/api/parcel-tiles`, the parcel at the site point
  through `/api/parcel` (once a point, twelve a page), Use as site boundary
  for the lot line; reference only, the owner never shown.
- Outputs is the right-hand panel; the canvas resizes only when its size
  changes (a tab change once blanked the drawing); panels rebuild only when
  what they show changed (a rebuild between press and release drops a click).
- **A site starts at its address** (2026-10-20, Tommy: "where do i put the
  site address?"): New opens the Site tab with the cursor in Site address;
  Find on the map opens an empty drawing on the block around the point
  (`SITE_VIEW_FT`, 700 ft; it opened on one roof) and a drawing that moved
  with it whole; the Site tab's own **Show parcel lines** is the same layer
  as Layers' switch; Use as site boundary zooms to the lot.
- **The photo is Google's satellite** (Tommy, 2026-10-20: "switch to google
  satellite"): `omega-editor-v2-satellite.js` puts a Maps JavaScript API
  satellite map (the browser key, `config.js googleMapsKey`, the same key
  as Site Map's built-in default, with the Settings › API Keys override
  `omegaMapsKey` first; one map load a page, moving it free) under the
  drawing and moves it to the editor's own view (centre and scale,
  `camera()`); it takes no input. Past the deepest imagery at the site
  (`MaxZoomService`, 21 here) it is magnified by CSS one level, then hands
  over. Esri's tiles stay under it (hidden) for the PNG export and show
  whenever Google cannot (no key, a refused key, offline): `layoutMap` picks
  them at the screen's own pixels and steps coarser down to county scale
  (`PHOTO_MIN_Z` 12) instead of going blank (it hid the photo past 24
  tiles: "i cant see the map if im zoomed out"); Esri has nothing past
  level 19 here (`PHOTO_MAX_Z`). The scale bar sits above Google's logo;
  nothing copies or exports Google's imagery. `teditorv2satellite.js`,
  and `check:editor-v2` holds the offline fallback.
- **View › Icons** (Tommy, 2026-10-21: "a function that puts the icons or
  images of the units like we had in the first editor"): each unit keeps its
  box, its true footprint, and gets Site Map's own icon on the middle of it
  (the BESS's battery cabinets, the transformer, the charger, the utility
  pole), the box's size on screen from 22 to 72 px, upright, with the name
  under it as on Site Map. The pictures are `omega-equipment-icons.js`,
  WRITTEN from editor.html's `const ICONS` by
  `scripts/build-equipment-icons.js` (editor.html is not edited from here);
  never edit it by hand: `teditorv2icons.js` runs the builder's `--check`
  and fails when Site Map's icons move on. `omega-editor-v2-icons.js`
  `iconOf` is the ONE map from a Maximus equipment key to a Site Map icon.
  Off by default, remembered by this browser (`omegaMaximusIcons`).
- **The buildings on the lot come with it** (Tommy, 2026-10-21: "generate
  on the parcel for the address the building … useful especially for the
  3d"): `omega-editor-v2-buildings.js` reads FEMA's USA Structures (every US
  structure over about 450 sq ft, its use and its height) for the lot's box,
  else OpenStreetMap's buildings, keeps those whose middle is on the lot and
  adds each as an Obstruction with `building{ heightFt, use, areaSqFt,
  source, year, id }`, in one step (Undo takes them back), never twice and
  never over one already drawn. It runs by itself after Use as site
  boundary (said after the lot line) and from the Site tab's Find
  buildings. Guided builds keep off them; 3D stands each at its source's
  height (the 51st Avenue warehouse: 8.85 m, 29 ft), a hand-drawn
  obstruction at the default it always had. Read, never invented: no
  height says so. The FEMA query carries NO paging parameter: since 2026-11
  its service never answers one that does (`resultRecordCount`; the same box
  without it answers in a third of a second), so every lookup waited out its
  limit and found nothing. Each service gets 12 s, and a lookup that fails
  says who did not answer, never that neither has a building.
  `teditorv2buildings.js`; `check:editor-v2` runs it on a stand-in FEMA
  answer.
- **Names never on one another** (Tommy: "clean up how you show the guided
  build"): `drawNames` paints every name after the shapes: text, callouts,
  dimensions and array notes where they belong; a box's name inside it when
  it fits, else just above, below or beside it, in full or short (XFMR,
  SWGR, POI, `SHORT_NAMES`), clear of the other names and gear, else left
  off at that zoom; selected and biggest first. Gear is drawn firmer
  (fill .32, line 1.8) so it reads on the photo.
- **A build lands where you are looking**: `spotFor` takes the clear window
  nearest the middle of the view (`ctx.prefer` → `site.prefer`), else the
  first from the lot's south-west corner; inside the lot line, clear of the
  obstructions (by their extent) and of what is placed, beside the lot when
  there is no room (`scripts/tests/teditorv2place.js` §6).
- **And you put it down** (Tommy, 2026-10-21: "it is just auto placing it,
  it should work almost identical to how the other function does"): the
  plan comes back IN HAND (`ctx.hold` → the editor's `holdBuild`), laid out
  as the server laid it, on that clear spot; it follows the pointer a grid
  step at a time, R or a right-click turns it a quarter about its middle,
  a click puts it down under the pointer, Enter on the clear spot, Esc puts
  it away and nothing is drawn; a finger (no pointer to follow) taps to move
  it and taps it to put it down. Once moved or turned, the clear spot it was
  offered stays drawn (white dashes on a dark edge, read on any photo), and
  "Start with a guided build" is never painted over it. Moving and turning are the build module's
  `movePlan` (a copy, through the geometry's own `rotateEntity`); red means
  a unit would stand on gear, an array table or a building, judged by their
  real outlines (`solids`, `clashes`: an L-shaped building does not claim
  its yard; touching is not standing on); put down, it is one group,
  selected, and the status says if it stands on something or crosses the
  lot line. An array bound to its lot (Auto layout) goes straight down. The
  ribbon's single unit shows the same box and icon under the pointer before
  its click. `teditorv2place.js` §7; `check:editor-v2` holds, moves, turns,
  drops and puts one away.
- **The stage never scrolls** (2026-11-09, found walking a real site): the
  photo's and the county's tiles reach past `#stage`, so under
  `overflow: hidden` anything that scrolled a piece of it into view (a
  keyboard focus, text selected and dragged past the edge, a tool that
  centres a button before it clicks) slid the drawing, the photo and the
  cards out of place until a reload. `#stage` is `overflow: clip` (no scroll
  container at all), and the editor puts a scroll back where a browser has
  no clip; `check:editor-v2` holds both.
- **The ribbon and what it says**: the ribbon is one strip, longer than a
  laptop is wide, and a mouse wheel rolls along it (View and its Icons
  switch are at the far end). Edit (Undo, Redo, Delete, Copy, Paste) is on
  every tab and each says what it did, so the status bar never keeps
  "Erased." over what Undo brought back. A run's time is shown on the
  viewer's own clock (`OmegaEditorV2Analyze.when`; the record keeps UTC, and
  an evening run read as tomorrow at 3 am). 3D reads HIFLD's unknown voltage
  (-999999) as a line with no figure, never "-999999 kV".
- **Never a browser popup to confirm**: the Claude app's browser pane (and a
  kiosk) answers `window.confirm` "no" without showing it, so a button that
  asked that way did nothing (2026-10-20, the price book's Seed). Send to
  funding asks in `#dlg-market`; `admin/pricebook.html` asks on the page
  (`scripts/render-pricebook.js` fails on any dialog).
- **The guide** is `guides/editor/Omega-Maximus.pdf` (served), built by
  `scripts/guides/omega-maximus.js` from one real run of the editor (the
  photo, the address search, the county parcel and the 3D ground are the
  public services the page calls; the parcel, planner, cost, value-stack and
  solar answers are the real server code; its figures come from the run).
  The photo is Google's, as the page shows it, waited on through
  `OmegaEditorV2Satellite.tilesLoaded()` and credited on the page with the
  map's own "Imagery ©" line; Icons is on; the BESS build is put down on
  the spot it was offered (Enter) and the DCFC build moved by hand to the
  frontage, turned with R and clicked down, each asserted clear of the
  building and inside the lot line.
  Since 2026-12-29 the building is the one FEMA brings with the lot line (a
  planted strip is what is marked by hand), a DCFC build must come out at the
  kW its form shows (a drawn battery's kW once filled the charger's box:
  `omega-editor-v2-build.js carried`), 3D is reopened until the USGS ground is
  in, and a page that runs over fails the build.
  It needs the network, so it is retaken by running it after an editor
  change, like the Site Map guide; the cover mark is
  `scripts/guides/assets/omega-glow.jpg`.
- **Site protection is the unit's** (2026-12-29, Tommy: "we need to be able
  to edit the concrete pad area under the BESS as we may not need it or it
  may not need to be that big"; "modify the size of the security perimeter"):
  a unit's Properties carry a concrete pad (on or off, a margin, or a size by
  hand), a security fence at a typed clearance and bollards
  (`omega-editor-v2-doc.js` `PROTECT`, `padOf`, `guard`, `syncGuards`; the ONE
  count is `protection(doc)`). They follow the unit when it moves, is copied
  or pasted, are drawn in plan and on the DXF, PDF and sheets, stand in 3D,
  and are counted on the Run (`counts.pad`, `counts.bollard`, which
  `/api/cost-rollup` prices). Never a pad or a fence nobody switched on.
- **Buildable area** (`omega-editor-v2-buildable.js`, the Site tab): the lot
  less the setback (typed, kept on the document), the obstructions, what is
  placed (a fenced unit's yard, else its footprint) and ground steeper than a
  typed limit (USGS 3DEP, read when asked), each its own line, the net in
  acres and square feet, shaded on the plan while the Site tab shows. Read
  off the drawing, never estimated; no lot line, no figure.
- **Presentation image** (`omega-editor-v2-render.js`, the 3D view's top
  bar): the 3D view as framed becomes a photo-real image through
  `/api/render`, the prompt built from the scene (`facts`, `prompt`: never a
  pad, fence or building the drawing does not have), stamped ARTIST'S
  IMPRESSION, the session's last eight results kept. One call at a time,
  never retried on a timeout; no key in the browser. `/api/render` passes a
  package holding Omega Plans OR Omega Maximus (it was Plans alone; Tommy,
  2026-12-29: "Keep the AI render in Maximus"); a legacy plan is unchanged.
- **The 10% design set** (2026-12-29, Tommy: "when i do the output and
  permit plot plan, there is an option in the editor deluxe to do a 10% and
  it needs to generate exactly what you just made for that specific location
  … it needs to be 100% accurate"): Outputs carries a **10% design** row
  (Preview, PDF, DXF) under the permit set. `omega-editor-v2-tenpct.js`
  builds seven sheets in the order an engineering firm issues the package
  (CO 0.0 cover, GN 0.1 general notes, EE 1.0 site layout, EE 1.1 BESS
  layout, EE 1.2 single-line, EE 1.3 three-line, DS 1.0 specifications) with
  a drawing title block down the right edge, on the sheet engine's own
  `Paper` (`Sheets.kit`; text can be turned a quarter turn, `rot`). Its ONE
  rule: a value is read from the drawing or the project record, or it is
  printed as "Not on the project"; the file supplies no utility, code
  edition, make, model, weather or trip setting of its own, and an assumed
  voltage, phase or power factor says so on the cover and in the basis of
  design. The megawatts are the sum of the placed units, the ratings are
  `OmegaEditorV2Electrical.analyze` and the single-line is
  `OmegaEditorV2Sld` (the permit set's, never a second calculation), the
  three-line is the permit set's `drawThree` with its own sheet names. What
  only a person knows (developer, prepared by, EPC, approved by, parcel
  owner, meter numbers, adopted IBC / IFC / NFPA 855, ASHRAE station and
  extremes, risk category, wind, snow) is typed under **10% design details**
  and kept on `doc.drawing.tenPct` (`TenPct.FIELDS`). Each photo (vicinity,
  site, BESS) is read for the exact box its sheet draws
  (`OmegaEditorV2Aerial.fetchBox`, USGS, public domain) and is used only on
  that box (`photoFor`): a photo read for a drawing that has since changed is
  left off and the sheet says there is none. It exports whenever something
  is drawn (it is a preliminary, so an open check is named on the sheets,
  never a hold) and prints no product or tenant name of its own.
  `scripts/tests/teditorv2tenpct.js` (in `test:editor-v2-outputs`) fails on
  any supplied value; `check:editor-v2` types a developer and reads it back
  out of the PDF. **The same day** (Tommy: "get it all done"): the row has a
  **PowerPoint** button (`Sheets.toPptx`: the sheet ops as editable lines,
  boxes, text and photos, a slide a sheet at the sheet's own size, written
  as a stored ZIP with no library); **a system a meter** on EE 1.2 when a
  person types how many battery units are on each meter (`Ten.systems`:
  units in tag order, each system rated by `E.analyze` on its own units,
  keeping the plan's tags; counts that do not add up to the drawing draw
  one system and the sheet says why; a meter number is never supplied); and
  **protection settings** printed only as typed, a line each, with the
  source typed (`Ten.tripRows`; nothing typed, no table). **The photo is
  the ground the sheet draws** (2026-12-29, found making three real sets):
  `omega-editor-v2-aerial.js` asks for a box in Web Mercator metres at the
  box's own proportions. Asked for in degrees, the service answered with more
  ground than the box and the photo was squeezed under right linework, up to
  a third out north to south (the plot plan's too). The sharper service
  answers nothing past 1,024 px, so it is read in `pieces()` of 1,000 and
  laid on one canvas, never finer than its imagery. Equipment in two to four
  groups more than 40 ft apart gets an enlarged plan a group on EE 1.1
  (`boxes()` `bess1`…, one scale); a group is lettered once where its units
  are too small, and dimensioned on its own, never across groups. Lot lines
  are red; several county parcels are all numbered and their areas added.
  Not built: the
  manufacturer's datasheet page (DS 1.0 lists what is on file and asks for
  the selected hardware's), and a per-unit choice of meter (the split is by
  tag order).
- **A guided build draws the enclosures the energy needs** (2026-12-29: the
  BESS, topology, compute and engineering builds drew ONE 20 × 8 ft box for
  any battery from 50 kW to 20 MW). `api/_lib/guided-build.js` `BESS_REF` is
  the reference 20 ft container (20 × 8 ft, up to 5,000 kWh); `bessUnits`
  reads the form's own *kWh per enclosure* and *Enclosure length / width*
  (blank is the reference, and the build says which); `block` lays a
  near-square grid, each enclosure named and carrying its share (the shares
  add up exactly), fed on a bus beside the block, never through one. A
  battery within one enclosure is the one box it was; past 48 a build is
  refused with what to change. `scripts/tests/tguidedbuild.js`.
- **Client proposal** (2026-12-29, Tommy: "we need to be able to use it just
  like we did with the other editor to really get out good proposals to
  potential clients"). Outputs › Client proposal
  (`omega-editor-v2-proposal.js`) is Omega Prime's proposal with a second
  SOURCE: a `customer_quotes` record with `source: 'design'`, through the
  same door (`api/customer-quote.js`), deck (`omega-quote-deck.js`) and
  public page (`quote.html`). `api/_lib/design-quote.js` (pure) reads the
  SAVED drawing (`projects/{id}.editorV2`), counts it with the editor's own
  Run and prices it with the one cost engine, on the server; the plan is
  sanitised, capped and stored flat; a drafter's short names (PCS, POI,
  XFMR) are written out for the customer; a drawing with no site point of
  its own, or the sample's address, is refused. The customer view is built
  key by key (never cost, margin or markup). Gate:
  `withModuleAnyPlan(caller, 'maximus')`, then Prime's send rules. **An
  approval makes NO Omega Logic order** (a drawing is many kinds of
  equipment): it is recorded, the rep is told, `handoff` answers 409 and no
  page offers one. The server's mirror is `projects/{id}.maximusQuote`
  (never `prime.quote`), which the Projects list and the In flight cards
  read (`maximusCell`, `maximusRow`, linking the Quote Desk on that
  proposal); the Quote Desk's card reads `q.source` (*Open in Maximus*, no
  retry). `scripts/tests/tdesignquote.js`, `scripts/test-customer-quote.js`,
  `tquotedesk.js`, `tprimelinks.js`, `scripts/render-maximus-proposal.js`.
- **Site host agreement** (2026-12-29, Tommy, of a form he uploaded: "the
  deluxe editor would push out for the site a SHA with this format so it can
  be executed and we can edit the terms and the details of the parties
  signing kinda like in docusign"). Outputs › Site host agreement
  (`omega-editor-v2-agreement.js`). `api/_lib/site-host-form.js` is the
  standard form AS DATA (cover table, recitals, Sections 1 to 24, signature
  block, Exhibits A to D; tokens for every blank) and
  `api/_lib/site-host-agreement.js` the ONE rule (pure): fields, `prefill`
  (the workspace's own records and the drawing, each with its source; read,
  never invented, a blank stays `[●]`), `documentOf`, the SHA-256
  fingerprint, the status machine (draft → out → executed, or declined,
  voided; editing a sent one returns it to draft and its links and
  signatures are gone) and the two views built key by key.
  `api/site-host-agreement.js` is the one door
  (`site_host_agreements/{sha-…}`, Admin SDK only; Maximus on the plan to
  prepare or send; each signer their OWN 48-hex link, only its sha256
  stored; the developer's signatory may sign in the editor on their own
  verified account; 5 sends an agreement and 50 a workspace a day);
  `omega-sha-doc.js` the one renderer (every style scoped under `.sha-doc`);
  `agreement.html` the public signing page. **The form names no company**:
  the developer's name, contact, tagline and every commercial figure are
  workspace-supplied fields, and `tsitehostagreement.js` scans the feature's
  files for the uploaded form's own details. **Never a bank detail**:
  Exhibit C prints as lines to complete by hand and no field can hold one.
  A signature here is a typed name with consent, the time, the link or
  account, and the fingerprint of what was shown; it is not an identity
  check beyond the emailed link, not a sealed PDF and not a notarisation,
  and the page and the certificate say so. Exhibit D (the recordable
  easement) is signed separately. `scripts/test-site-host-agreement.js`,
  `scripts/render-site-host-agreement.js`. Design and the not-built list for
  both documents: `docs/MAXIMUS-CLIENT-DOCUMENTS.md`.
- **The solar year is for the array as drawn** (2026-12-29, Tommy: "fix the
  solar production figure so it matches what's drawn"; it was for a second,
  denser layout of the first array's outline, 998 kW-DC on the sample where
  603 are drawn). ONE layout rule, `omega-editor-v2-geom.js layoutArray`:
  the editor draws with it (`D.arrayLayout`) and `api/_lib/solar-design.js`
  reads it by a literal `require`. The browser sends EVERY array as drawn
  (`omega-editor-v2-solar.js payload`: outline, mount, setback, coverage,
  table size, kW target, a kW typed by hand; each solar block with its kW;
  the obstructions on a layer switched on) and the engine runs the year on
  the kW-DC the drawing shows, at the 3D view's tilt (`G.arrayTilt`), rows
  due south, never re-packed or re-aimed. The answer carries `drawnKwDc`
  and `asDrawn`; another module on the same tables, or an array too small
  to string (`left[]`), is said in words on the report and on Analyze,
  never shown as the drawing's year. With nothing drawn the outline's
  potential is answered and stored nowhere. The outline road (`boundary`
  with no `arrays`) is unchanged for `solar-site-main.js`. A year kept from
  before this reads in red on Analyze until it is run again.
  `scripts/tests/tsolardrawn.js`; `docs/MAXIMUS-CLIENT-DOCUMENTS.md` §5.
- **A download is text unless it is a PDF** (2026-12-29, the quality pass:
  `docs/MAXIMUS-CLIENT-DOCUMENTS.md` §4 lists what was fixed and what was
  found and left): `download()` once sent any string with a high character
  through a byte path, so a project file with a dash in its name could not
  be opened again; only a string that starts `%PDF-` is bytes. DXF text
  beyond ASCII is `\U+XXXX`. Delete leaves a locked layer alone; a copied or
  duplicated unit keeps its guards (`withGuards`, `duplicate` in the doc
  module); the module lock makes the editor behind it inert (`lockEditor`);
  Feedback is the `#dlg-feedback` dialog, never `window.prompt`; at 900 px
  and under the header is two rows; 3D leaves off a name with no clear
  place (`markerOrder`, `tagHalf`) and stands back to the whole site on an
  upright phone (`standBack`).
- Tests: `npm run test:editor-v2` (incl. `teditorv2run`, `teditorv2parcels`,
  `teditorv2place`, `teditorv2protect`, `teditorv2render`),
  `scripts/tests/tmaximusaccess.js`, `npm run
  check:editor-v2` (the drawing through every tab, Outputs, Run on the real
  engines, Find address, parcels, the lock, the framing after Find and Use as
  site boundary, the photo past the old tile cap, Send to funding's own
  dialog), `scripts/render-pricebook.js` (in `check:pages`). The launch
  branch was `siteplan/launch` (PR #366, merged 2026-10-20).

## Site Finder pipeline — the CRM on a starred site (2026-12-10)

**A starred site is tracked from the first call to energizing** (Tommy: "for
the starred sites we need to create more of a CRM function … put this all in
the right order … assign a site to a user so if I'm working on a site it's
mine but if someone else is they can help out but it logs what they did but
that is independent of the project owner or rep"). `omega-site-pipeline.js`
(ES5, pure) is the ONE list: stages Pre-development → Development →
Interconnection → NTP → Construction → Energized, and thirteen steps in
order (owner contacted, LOA sent to the utility, power confirmed, ESA
received, draft site host agreement sent, battery size set, tax benefits
model, 10% drawing, sent to our EPC, interconnection approved, NTP issued,
enrolled in the Voltus program, energized). It lives on the saved site
(`sites/{id}`): `crm.stage` (a person's move; the ticked steps only SUGGEST
one), `crm.steps[key] {at, by, name}`, `assignedTo {email, name, at, by}`
(whose site it is now — never `repEmail`, which is who found it and never
moves) and `activity[]`. `OmegaSiteSaves.track()` is the ONE writer: one
change and its log row in one transaction, under the name of whoever made
it, assignee or not; a plain `patch` refuses those fields. "Battery size
set" is the record's own `size` (the sizer's pick counts), never a second
copy. The page (`clearsky-sitefinder.html`) draws the Pipeline section in
the site panel, the stage / owner / next step on each starred card and the
All · Mine · Unassigned and stage filter on the CRM tab (the starred
sites' tab, renamed 2026-12-10; a site is still starred to enter it); it
carries no list of its own. **The CRM tab has three views of the same
sites** (Tommy: "look at these sites in a kanban or excel format view"):
Cards, Board (a column a stage; dragging a card, or its select, moves the
stage) and Table (a row a site, a column a step; stage, owner and each step
edited in the cell), the choice kept per browser (`cs.crmView`). Every edit
from either is the same `track()` write and log row; the battery size is
set in the site's panel. A size picked in the sizer on a starred site is logged the
same way (and clearing it). The export carries the pipeline last (stage,
assignee, steps done, next step, battery, last activity, a dated column a
step). **The person a site is assigned to is mailed** by `POST
/api/site-assign { siteId }`: the assignment is read off the record, never
the body; only the assigner may ask; a site taken by yourself mails nobody;
nobody outside the workspace (its domain, or a `team_members` row) is ever
mailed; once per assignment, claimed in a transaction (`assignNotice`), five
a site a day. **The log is append-only in the rules** (`pipelineOk()` on
`sites` update): a write leaves `activity[]` as it was or adds ONE row at
the end under the writer's own address, and `crm` / `assignedTo` never
change without that row; a write that touches none of them needs nothing.
**A portfolio site is sent to the CRM** (2026-12-10, Tommy: "send sites from
the irr and screeing area i.e the portfolio tool to the CRM and that it all
gets tracked in the crm on sites we approve"): `api/_lib/portfolio/crm-link.js`
makes ONE CRM record for a portfolio site, `sites/{org}__pf-{id}` in the
saves module's shape, at Pre-development with a first log row, and leaves
`crmLink` on the portfolio site; a second send or a later approval adds a
row, never a second record, and never moves a stage a person set. `POST
/api/site-crm` `send-to-crm` (an editor's; the register's Send to CRM) and
the assessment's approval (`assess-approve`, after it commits; a withdrawal
adds a row; a CRM failure never fails the approval) both go through it. The
register links each such site to `/clearsky-sitefinder.html#crm=<siteId>`,
which opens the CRM tab on it (`#crm` alone opens the tab).
`scripts/tests/tcrmlink.js`. The map layers panel is dragged by its bar,
folded, closed and reopened (kept per browser) and is never drawn over the
CRM.
**The Site Finder is the workspace the others open in** (2026-12-10, Tommy:
"this site finder tool is the master workspace"): its tab bar carries
Portfolio & IRR and Grid Atlas, each the tool's own page in a same-origin
frame under the tabs (`openTool`; loaded when first asked for; Grid Atlas at
the site that is open), never a second copy of either. A card with no
photograph shows the place from the air (`aerialHtml`: the satellite
map's own World Imagery tiles, never the export, credited, drawn over the words or the illustration, which
show again if it does not load; an approximate position says so and carries
no pin). `dealOf(r)` is the ONE reading of For sale / For lease / Sale or
lease and its price, on the card's third tile and the list's Table view
(`listTableHtml`, the List tab's Cards / Table switch, `cs.listView`).
**The Feasibility 0 study and the Feasibility 1 deck** (2026-12-10, Tommy: "a
button i press on the property card that then prints out a pdf with the solela
capital header on the top and a prepared for date … a section for bess and a
section for compute"; split 2026-12-14, of a developer's Feasibility 0 deck: "I
want it to look like this, I want the feasibility 0 study to be a go no go for
battery or compute or battery and compute together but primarily is battery for
the voltus contract … a second button to be the feasibility 1 study … very
specific to this scope of work … produce a ppt file"). Both buttons post what
the card holds to `/api/site-catalog` `feasibility` (`level` 0 or 1), which
reads the engines at the site's point at once and in-process, each under its
own gate (Grid Atlas with its lines and gas pipelines, the national hosting
door, fiber and water through `readContext`, the parcel and, while its outline
is in hand, the lot's clear ground by `assess-space.js`; a part that fails is
said and never fails the study; nothing is stored, the outline included).
`api/_lib/feasibility.js` (pure) judges THREE cases on the one circuit: the
battery (the PRIMARY case, for the Voltus program, whose terms are the
contract's and are never restated), compute, and the two together, the battery
first (the sizer's battery, then the largest unit on the load it leaves; no
battery sized, the largest unit that leaves the battery its floor), and ONE
recommendation (`recommend`). Never a plain Go: a Feasibility 0 goes to
Feasibility 1, a Feasibility 1 to Feasibility 2, with conditions. **Never a
no-go from hosting capacity either** (2026-12-29; until then a capacity read
under `FLOOR` was a no-go): it is `verify`, "Under review: verify with the
utility", with what the map shows and what clears it, and the deck draws it
in amber. Where the Site Finder sizes a battery on the load side
(`listing-circuit.js LOAD_SIZED`) the battery is judged on that side too
(`powerOf` `sizedOn`; the card's own word, `circuit.sizedOn`, stands only
when the utility did not answer), and a generation side at zero or taken by
the queue is a condition with whom to ask. It also answers the deck's
words (`summary`, `review`, `infra`, `testfit`, `regional`, `gaps`, the two
aerials `maps`, each laid from the satellite map's own World Imagery tiles
(never the service's one-picture export: 2026-12-29, Tommy: "the aerial photo
isn't showing"), with the lot line and marks placed by `mapFrame`); the page reads each tile itself
and writes its bytes into the study before the window is drawn (`feasPhotos`; a tile the browser could not read is
asked of the door's `aerial` action, which fetches only those tile addresses), so the study's own window fetches no
photograph, and a piece neither could read says why on the study's own page (`maps.photo`) (same day: "the aerial photo still isn't showing"); what a first study does not read (wetlands, topography, access,
the National Risk Index) says Not read. **Feasibility 0** is drawn by the page
as 16:9 pages in a window opened on the click (cover on contour lines, notice,
executive summary, go / no-go, site review, utilities, test fit, regional
view, data gaps, the two `grid-atlas-dd.js` checklists), under the workspace's
own name (`brandName()`, never a literal, never another firm's mark) with an
editable Prepared for; the browser's print makes the PDF. **Feasibility 1** is
a PowerPoint file: `api/_lib/feasibility-deck.js` (pure) lays the same
readings on the scope of work's slides (site evaluation and test fit with
to-scale blocks to move, use case and typology, risks and data gaps, strategy,
buyers, monetisation and off-ramps, the power story with natural gas and the
load ramp, permitting and the path to power, tranches, the data room) and
`api/_lib/pptx.js` writes it with the vendored JSZip (tables, shapes and
pictures stay editable). The deck's rule: a figure is the study's or is said
not read; what only people produce is marked "To develop in Feasibility 1";
every duration is a planning assumption in ONE table (`PLAN`), every typology
threshold this study's screening rule (`TYPOLOGY`); no revenue figure is
stated. `scripts/tests/tfeasibility.js`.
The rules engine refuses an empty slice, so a site's first row is its own
case: `scripts/test-sites-rules.js` runs the client's own writes against
the rule in the emulator (run it after any change to either; rules deploy
by hand). Held by
`scripts/tests/tsitepipeline.js`, `scripts/tests/tsiteassign.js` and the
pipeline pass of `scripts/test-sitefinder-ui.js` (in `test:sitefinder-ui`).

**The battery study and the three gates** (2026-12-27, Tommy, of a
developer's lead-qualification template: "I need the battery feasibility 0
study to do this … go through all this qualifications … use all the APIs and
data we have from grid atlas and from site finder and the parcel information
… if there is missing data go find it"; "if we approve a site send it to
Monday and track it and it would input all this data"). The card's *Battery
Feasibility 0 (the three gates)* posts `feasibility` with `scope: 'bess'`:
ONE case, the battery, and `qualification` from the ONE judge
`api/_lib/bess-qualification.js` (pure): Gate 1's fifteen checks, Gate 2's
two, the Final Gate's five, each Pass · Conditional · Fail · Evidence needed ·
Not read by the honesty rule, a verdict that is never a plain Go
(Conditional Go; No-Go only on a lot read whole that fits no enclosure, and
since 2026-12-29 NEVER on the utility's published capacity: a capacity read
under the floor is a Conditional check and `Active / Screening`, to verify
with the utility, `VERSION` 2; a lot that fits none but is not settled, the nearest lot or an outline cut
short, stays a Conditional Go whose `headline`, first reason and first step say
so, `noFit`, 2026-12-30, and the battery and compute study at both levels takes it as `hold`, `feasibility.js lotFirst()`; On Hold only on a moratorium reported in the
lot's OWN jurisdiction, matched by name AND kind of government), and the row
for the board. The figures a check is judged against are the model fire code
and the state's siting statute as published, in ONE table with source and
read date (`CODE`, `STATUTES`: Illinois's 55 ILCS 5/5-12024 today,
`REFERENCE`). **A developer's commercial terms are never core's**: no check
restates a rent, a lease option, the programme's price or a per-site maximum,
and the board's columns that carry one are a person's. What the gates needed
and the study did not have is `api/_lib/site-vicinity.js`, one read of seven
public sources at the lot (Census: who zones it; OpenStreetMap, else `osm-backup.js`'s named public records: hydrants,
roads, corridors, streams, community places; FEMA's buildings; the wetlands
inventory; the soil survey; USGS elevation; EPA's register), all national,
each "not read" on its own, an empty map never believed.
**OpenStreetMap's credit is ONE record**, `api/_lib/osm.js` (the copyright
page as read 2026-12-27: credit OpenStreetMap, say the Open Database License,
write the address out in print): it rides with the facts and only with them
(the reading, the study's `credits`, under Gate 1 and on the closing page,
the Feasibility 1 deck, the board's thread); a browser names it by key and
the server prints its own words. **Approved, the site goes to the
workspace's own Monday board**: `api/site-tracker.js` on
`api/_lib/monday.js`, the workspace's own token pasted once by an owner or
administrator (Settings › Monday board; `integrations/site_tracker/orgs/{org}`,
closed to browsers, never returned), `BOARD` in the judge the ONE list of
groups and columns, matched on the live board by TITLE; the browser's row is
held to that list (`clean()`), ONE item a site, a later send never overwrites
what a person changed and posts the reading on the item's thread; never a
`window.confirm`, the dialog is the page's. The zoning tracker now names
which subjects a state is on file for (`coverage`: ten PJM states, battery
storage only). `scripts/tests/tbessqualification.js`, `tsitevicinity.js`
(every parser on the services' REAL answers, `scripts/_lib/vicinity-samples.js`),
`tsitetracker.js` (on `scripts/_lib/monday-double.js`) and the battery pass
of `scripts/test-sitefinder-ui.js`. `docs/BESS-QUALIFICATION.md` carries the
design and the honest list (Monday and the Overpass request were not run
live from the build machine).

**The ComEd Capacity Finder keeps its own sign-in gate** (2026-12-23, from
the Support desk: a new colleague at an allowed domain who opened the page
first had no way in). `comed-capacity.html` never sends a person to
`/login`, so the gate carries both ways in itself: a password, and Continue
with Google as a POP-UP (never a redirect: its auth helper is on
clearsky-portal.firebaseapp.com and the result would be lost). Who may come
in is unchanged and judged in one place (`ALLOWED_DOMAINS`, in
`onAuthStateChanged`): an account outside it is named, refused and signed
out, whichever way it signed in. The page makes NO password account (an
address nobody proved would be inside a workspace whose rules go by the
email domain), and *Forgot password?* never says a mail was sent: the
sign-in service answers "sent" for an address with no account too.
Solela's portal (`portal.solelacapital.com`, the `solela-workspace`
repository) serves THIS page through its middleware, repainted, so a change
here is what Solela's people see once it is deployed.
`scripts/tests/tcomedgate.js` (in `npm test`) runs the page's own block on
the Firebase double; `scripts/render-comed-gate.js` (in
`test:sitefinder-ui`) measures the gate in Chromium on four screens.

**New Jersey reads as completely as ComEd** (2027-01-01, Thomas: "make sure
that the sitefinder tool works as good in the state of new jersey as it does
for ComEd ... for feasibility etc"). A study asks the door about a load, and
where that question cannot answer for a battery (`listing-circuit.js
asksBattery`: every New Jersey utility) it asks about the battery too
(`withBattery`; ComEd and PECO are asked once). `api/_lib/lot-capacity.js`
(pure) says what the utility publishes across the whole lot and within 500 ft,
beside the one figure and never summed into it, because PSE&G and JCP&L publish
unnamed service points. A point with no circuit name is never printed as a
circuit. `/api/hosting-layer?side=load` shades the side a battery is sized on.
Outside Illinois a card reads its lot through `/api/parcel`
(`OmegaListings.parcelDoor`, `publicOnly`: never the metered source).
`/api/price-site` takes the site's state and utility: never Illinois's rebate
or ComEd's VPP rate on another state's site. What differs by state in the three
gates is ONE table, `bess-qualification.js STATE_RULES` (IL, NJ), and a study
prints its own state's law alone. `docs/HOSTING-PJM.md` eleventh pass.

**An address in New Jersey goes through the whole report run** (2027-01-02,
Thomas: "a full audit and sweep on New Jersey ... take an address from Jersey
and do the entire report run"). `feasibility-run.js` asks the size first in
every state: Illinois by `site-size-check.js`, everywhere else by the Utilities
desk's own reader (`utility-scrub.js asCheck`). A `--kw` over what is published
AT THE LOT writes nothing, and the study is judged at the point the size stands
on. `lotNames` reads a parcel as a New Jersey county writes it ("Block 12, Lot
3"). **The map servers are ONE list**, `api/_lib/osm.js SERVERS`, whole planet
only (one on the old list held Switzerland, so every American address came back
"none mapped"); a 200 that says it gave up, or an empty map, is a failure and
never "none", and a gas line OpenStreetMap does not show is asked of the
federal record. **A side read at another place says so**: a generation figure
beside a blank load is `generation`, with its distance; a card stood on a
generation point alone asks the load question beside it (`listing-circuit.js
genAlone`, `circuit.loadAtM`) and never offers a battery the generation figure;
a stand-in map read because the current one failed is called an OLDER copy.
The lot's own lower figure replaces a nearer point's off the lot
(`feasibility.js onLot`); where the lot itself is only the nearest one,
nothing is replaced and the check is a condition (`lotUnsure`).
`docs/HOSTING-PJM.md` twelfth pass.

**What New Jersey pays a battery is judged site by site** (2027-01-01, Thomas:
"focused on the Garden State ... Energy Program and new jersey state
incentives for their bess"). `api/_lib/state-storage.js` (pure) is the ONE
record and the ONE judge: the Garden State Energy Storage Program's Block 1 is
up to $200 per kW a YEAR for ten years, never a rebate per kWh, and only behind
the meter of a customer under 500 kW in an investor-owned territory. It is
COUNTED only when the meter side, the host's peak and the utility are all on
file (the card's `hookup`), on no more than the host's peak, and never beside
PJM capacity; otherwise it is said with what is still needed. Front of the
meter gets nothing today; A1072 is not law and is never priced; enrolment is
not open yet and every surface says so. The price, the studies, the deck (rate
only, no site revenue), the gates and `vpp-sim.js` read it; no second copy of a
figure. `docs/STATE-STORAGE-INCENTIVES.md`, `scripts/tests/tstatestorage.js`.

**The size comes first** (2026-12-30, Tommy, of a site sized on its own
small line with one five times bigger a short way off its lot: "make sure these mistakes never happen
again"). `scripts/site-size-check.js` on `scripts/_lib/size-check.js` (pure)
reads ComEd live at the county's LOT LINES, never at a pin, and says CLEAR or
STOP (exit 2) before any study, drawing, underwriting or deck. The size is the
LARGEST net load of any line on the lot, cut only by the cabinets that fit
(`fit`, measured, or the package does not pass), x 4 h (Tommy, 2026-12-30:
"raise them to max what bess we can put"); export is said and never picks a
smaller line; a FRONT-OF-METER site is sized on the line that carries the most BOTH
ways (net load, and net generation less the queue), and stops where the lot has
no export (2026-12-30, "finding the best feeder ... for the FOM"); an address's nearest lot is refused; a line near the lot that takes a cabinet more is a BIGGER OPTION,
said first, never the size until a person's recorded decision `{line, by, date,
note}`; sites on one line share it once; `--files` holds every document to the
checked size; `--tracker` reads the intake sheet's CSV. `feasibility-run.js`
runs it for Illinois and writes nothing on a stopped size. Site Finder says
when the circuit it names does not reach the lot (`omega-lot-gap.js`, the ONE
distance measure). `docs/SITE-INTAKE-WORKFLOW.md`; `tsizecheck.js`.

## VPP Earnings Simulator (2026-09-29)

`vpp-earnings.html` (`vppsim`, Finance cell) is INCLUDED WITH EVERY ACCOUNT
(Omega Design, every tier from trial; Tommy: "base function … we can upsell
this"; its Take it further card sells Omega Storage). It simulates what a
managed VPP (the DividendVPP model) could stack at a site from a ZIP and an
8760, 12–24 months of bills, or nothing. The math is `api/_lib/vpp-sim.js`
behind `POST /api/vpp-estimate`; `api/_lib/vpp-provider.js` is the ONE seam
for a live operator quote (`DIVIDENDVPP_API_URL`/`_KEY`, Vercel only), which
rides BESIDE the simulation, never blended. Bills go through `bess-tariff.js`
and PJM capacity through `value-stack.js` — never a second copy. Every stream
is computed, published or planning. `docs/VPP-SIMULATOR.md`,
`scripts/tests/tvppsim.js`.

## Compute Site Pro Forma and the Edge Site Screen (2026-09-30)

`compute-proforma.html` (`computeproforma`, Omega Compute; Finance hexagon
right after the VPP simulator, and the Compute hexagon) answers "can this
building's existing service carry GPU pods beside its EV chargers, a battery
and its own load, and what does it return?" — the metro-edge model Laitent
publishes (pods on power built for EV charging). The math is
`api/_lib/compute-site.js` behind `POST /api/compute-proforma` (options,
context, screen, model, optimize): 8,760 hours on one service limit, placed
in contract priority (building, firm compute, charging, then the battery and
on-demand GPUs by a monthly demand-target search, the battery reserving for
firm overloads); loads, tariffs and bills through `vpp-sim.js` `site.*` and
`bess-tariff.js`, and the returns, IRR build, sensitivities and deck through
the ONE finance engine (`proforma-engine.js`: yearly `schedule` lines, the
`refresh` block, `bess.mode: 'site'`) and `proforma-logic.js` (`opts.title`,
`flow`, `terms`) — never a second copy. Own / infra / lease are priced side
by side; Laitent's published figures are cited, never its data. The editor's
Compute › Size › Site Screen (`rb-site-screen`, `OmegaSiteScreen`) posts
`screen` from the drawing and links to the page. *Run the example* (and
`?example=1`) loads an illustrative tight 400 A site that shows every part of
the balance. `docs/COMPUTE-PROFORMA.md`, `scripts/tests/tcomputesite.js`,
`npm run check:compute`.

## Omega-Core (2026-10-02)

**ClearSky's edge-compute skid on a charging site, on its own meter, paying
the host** (Tommy: "use the land lease offering from this unit to provide
payment on charging sites to help increase the profitability of the site").
One 336 × 87 in skid: Solela Edge Compute (75 kW) + CleanCell R60 (61.44 kWh,
60 kW Sol-Ark 60K, Clean Cell's datasheet Rev A), $639,000 (2026-10-13; $450,000
before; the R60 alone is $24,000, in the server price book), 5-year minimum,
then removed with the meter turned off or bought by the host at fair market
value. Draw › Data Ctr › Omega-Core Skid is `DC_CATALOG.dc_omegacore`; the
placed `derdc` carries `omegaCore: true`, and EVERY reader of host load, host
cost, host battery and site type skips it (one 75 kW skid otherwise read as
~$8M of data centre and a "compute campus") while the legend, the Results
rail, the BOM and the spec sheet count it as itself. `BESS_CATALOG['CC-R60']`
is the R60 as a battery (integrated PCS: the catalog's own `_inc*` word wins
over the size rule; `evSkid` keeps it out of the auto-sizer). Output ›
Omega-Core (`openOmegaCore`, `data-cap="compute"`, owned by Omega Compute as
`derSetDc` is) is `omega-core-qualify.js`: it reads the Run, the drawing, the
service/transformer and the site point, fans out through
`OmegaComputeLease.evidence`, and posts to `POST /api/omega-core` on
`api/_lib/omega-core.js` — three gates (power for a new 480 V service; a
charging site, zoned, located; fiber = compute-lease's `gateFiber`, the hard
gate), skids priced on what the power carries, the lease, the host's payback
before/after off the Run, and the FMV band — never in the browser. **The
rent is per kW of compute per month** (2026-10-15, Tommy: "we pay $225/kW
… 75 × 12 × $125"; "the lease is paying $150–450 per kW"): annual rent =
kW × $/kW-month × 12; `RATE_CARD.perKwMonth` is $150 / $150 / $450 and
`monthlyPerSkid` is DERIVED at `computeKwPerSkid` (75), read off the
colocation wholesale band (CBRE ~$196/kW-month) over the cell-tower floor
(`RATE_CARD.sources`, shown with it); the card opens at the floor and is
never an offer until a rent is typed for the site (`rep.leaseMonthly`,
`rep.leaseEscalatorPct`; out of range is set aside and said). A portfolio
site prices `commercial.rentMonthly` (wins), else `commercial.rentPerKwMonth`
× 75 kW × skids × 12, else the floor, escalated by `commercial.rentEscalatorPct`,
plus `commercial.revenueShare` of gross compute (`site-model.js skidInput`;
the site record's Facts tab). The lease and the compute price are one
decision: above the floor the site wants a contracted GPU-hour rate, not
spot. When ClearSky changes the band, the card and its version move. **The skid's own economics** (Tommy, 2026-10-05,
the iQGen 75 kW cash-flow workbook, "white labeling it Omega Core Skid …
customer facing version … show bankability"): `api/_lib/omega-compute-model.js`
is that workbook, pure and server-side — chipset library with CoreWeave's
public $/GPU-hr, the CMDC 75 kW CAPEX range, the 60-month levered cash flow,
every chipset side by side, the sensitivity grid — returned as `compute` on
the same answer, priced on the skids proposed, with the host's rent as a cost
of the skid, bankability (min DSCR vs target, debt capacity at the target,
IRR) and a customer view; the build-up is staff-only; its figures are pinned
by `tomegacore.js`. The default CAPEX is the recorded skid price, $639,000
(Tommy, 2026-10-13; the default was set to the recorded price 2026-10-06); the
workbook's container range stays a choice. Compute is
priced at CoreWeave's public SPOT rate by default (Tommy, 2026-10-06: "use spot
as the default"); on-demand, inference and a typed $/GPU-hour stay choices. A legacy plan must open
the compute cap (`addons.judge`), as the button does. `S.omegaCore` rides on
the project. **No false results** (Tommy, 2026-10-02): a firm answer either way
only on a confirmed fact — Qualified / Qualified with conditions / **Needs
further qualification** (anything resting on the drawing, the public record or
a missing answer; its lease is marked indicative, not an offer, or withheld
while fiber or zoning only looks unlikely) / Does not qualify (a declined
will-serve, the utility's own kW under one skid, zoning the rep entered).
`docs/OMEGA-CORE.md`, `scripts/tests/tomegacore.js`.

## NextNRG Microgrids (2026-10-13)

**NextNRG's module, storage and controller are sold through the platform**
(Tommy: "use their specs … label them as nextnrg product … the cost is
125k/unit … auto built into the omega core skid … utility equipment for the
draw function … increase the efficiency of energy on a site by 7%").
`api/_lib/nextnrg.js` is the ONE record: the brochure's figures, the
controller's price ($125,000 a unit, ClearSky's) and the dispatch uplift
(the brochure's 6–8% modelled ROI uplift, carried as 7%). A battery wears the
NextNRG name ONLY off that spec sheet (the four Saft blocks it names, no kW
it does not publish) or from NextNRG's own product list; nothing is invented.
*NextNRG Solar — Custom* (Draw › Power Gen) traces with their module and the
array carries `product`/`mfr`/`sku`, named everywhere. The controller is
first under Controls in the Draw › Utility list. The page's catalogs
(`DER_PV_MODULES`, the NextNRG group in `BESS_CATALOG`, `UTILITY_CATALOG.mgc`,
`DC_CATALOG.dc_omegacore.controller`) carry the SPECS only and
`scripts/tests/tnextnrg.js` holds them to the record; never a price in a
browser. Draw › Power Gen › Solar draws with the EAGLE G7B by default (the
module decides W/ft², the string sizer's watts and the 3D pattern; the
Module choice is in Solar Assumptions). The NextNRG Microgrid Controller is
Draw › Utility, priced on the Run by `editor-cost.js` (`counts.mgc`: utility
shapes placed for the host, never the skid's), a Controls line on the BOM,
and built into every Omega-Core skid: the skid's system cost is $639,000 +
$125,000 = $764,000 (`PRODUCT.systemCostBreakdown`; the outlay, the FMV band
and the compute cash flow follow it). The uplift is applied once, by the ONE
dispatch (`vpp-sim.js`, `input.controller`), to the dispatch-decided bill
streams only, each stream saying so, with the brochure's caveat on the
`controller` summary; `/api/value-stack` passes the flag in and the summary
out; the editor sends it when a controller is on the host's drawing. The RFQ
routes a NextNRG line by brand: `tenants/nextnrg/tenant.json brands`, copied
by the seed. **NextNRG's solar is $1.98 per W-DC installed and NextNRG's storage is
$6.00 per W of rated power installed, EACH ITS OWN LINE wherever it stands**
(settled 2026-10-14 after four tries; `nextnrg.js SYSTEM_RATE`. Tommy:
"make sure for solar that the pricing per kW dc is industry standard", so
the solar is the DOE/NREL Q1 2025 commercial rate; "the battery at 1.5m
which is probably accurate", so the storage is $6.00 a rated watt; a system
rate per watt of solar with the battery inside charged 350 kW of solar
alone $1.98M: "its showing 1.9m for 350kW of solar"). No contingency,
energy property; NextNRG's Topanga one-pager ($1,780,063 for 315 kW DC +
300 kW / 1.8 MWh + controller) stays on the record as what they quoted a
whole system at, never as the rate. An array stamped NextNRG's, a battery of the catalog's
NextNRG group, and in NextNRG's own workspace every array and battery
(`vendorOrg`, stamped by `cost-rollup.js` off the caller). The Run's lines
ride the record (`capexLines`). `docs/NEXTNRG-MICROGRID.md`.

## Grid Atlas — due diligence and fiber confirmation (2026-11-09)

**A project profile is a checklist, not only a layer set** (Tommy: "upgrade
the gridatlas to make it better for doing due dillegence on a tesla
supercahrger site, a bess site, and a compute site use the site readiness
checklist"). `grid-atlas-dd.js` (ES5, pure; `scripts/tests/tgridatlasdd.js`)
holds three: Tesla Supercharger, BESS, and Data Center / Compute — the last
IS the Solela / Francis Energy *Site Readiness Checklist, 1 MW Modular AI
Compute*, its eight sections in its order and its own evidence wording. A
preset carries `dd`; `analyze()` hands the pin's measurements over as one
evidence object and draws the answer; a profile survives a manual layer
toggle. The honesty rule is the page's own: **unknown** is a layer never
consulted (never a zero, never averaged), **open** is evidence a person must
produce, and pass / conditional / risk are given only on a measured reading
— every capacity pass still says NOT confirmed. **The answer comes first**
(Tommy: "it needs to be easy to use"): an *At a glance* card (power, fiber,
zoning, flood, checklist, next steps) leads the pin analysis and makes no
judgement of its own; every detail section is closed until asked for
(`collapseSections`, `secOpen` remembered across re-renders, print opens
all); the pin fetches grid infrastructure around ITSELF (`pinGridEnsure`)
so the answer never depends on the zoom; `?profile=` opens on a checklist.
`docs/GRID-ATLAS-DD.md`.

**Fiber is confirmed on a ladder, never merged** (Tommy: "ways we can go and
confirm the fiber … know on an address the fiber provider and the telecom
details and all things needed to get fiber verification"):
`omega-fiber-confirm.js` (ES5; `scripts/tests/tfiberconfirm.js`) — Mapped
(route geometry), Reported (the FCC Broadband Data Collection names a
provider with fiber in the site's census block, hex, or ~1.5 km ring),
Quoted, Confirmed. Public data reaches Reported and no further; nothing in
the platform marks a carrier document in hand. The same lookup reads the
incumbent telephone company of record (FCC study areas). The panel's
*◈ Confirm fiber* shows the telecom facts, the ordered carriers to ask with
why, the nine-item verification package, and copies an RFI and a
verification brief that wear no platform or tenant name.
`scripts/fiber-confirm-portfolio.js` runs a portfolio sheet (deal data:
output to `work/`, never committed; a town-centre geocode is marked
APPROXIMATE). `docs/FIBER-CONFIRMATION.md`.

**The market a site is in is ONE record** (2026-11-11, Tommy: "we need to
be very accurate and the grid atlas should know what iso market we are in
and what the rules are in those markets and this should all be given in
the due diligence reports"): `omega-iso-market.js` (root, ES5, dual-env
like omega-fiber-confirm.js) resolves state + serving utility → ISO/RTO —
membership first (ComEd is PJM wherever the parcel sits), state default
second, a split state SAID, never guessed over — and carries each
market's REPORTED structure (capacity market or none, ancillary products,
storage participation, 841/2222 standing, ERCOT's non-FERC jurisdiction),
sourced and dated, never a revenue rate. The screen (`grid-screen.js
finish`) and the assessment (`assess.js`, `ISO.VERSION` in the input
hash) store the RESOLUTION; the rules are derived at read time so they
never age in a record. The battery case names the site's ACTUAL market
in its reference words (`assess-bess.js marketFit` takes `input.market`
— the engine stays dependency-free because Solela's repo carries a
byte-copy); the DD report prints a Wholesale-market section; the Grid
Atlas pin reads the drawn ISO polygon first, the membership second, and
an ISO row or market score whose LAYER did not answer says "not read",
never "outside ISO" (the NASA polygon host down once scored Chicago
bilateral). `scripts/tests/tisomarket.js` (in `test:portfolio`) holds it.

**Carrier hotels are a committed snapshot, and licensed telecom has one
ingest** (2026-11-11). `data/peeringdb-facilities.geojson`
(`scripts/build-peeringdb-facilities.js`, PeeringDB US facilities with
`networks` on-net — the number that separates a carrier hotel from a
closet) fills the `carrierhotels` layer that pointed at a file never
built; the pin analysis names the nearest facility (licensed →
snapshot → registry → live OSM, display only, scores nothing, a miss
is "not evidence none exists"). A licensed Rextag delivery is ONE
converter run: `scripts/ingest-rextag.js` on
`scripts/_lib/rextag-map.js` (Type→class table; unknown never
promoted; Operator and Owner kept apart) writes to gitignored
`private-fiber/rextag/` — licensed geometry never in git, never under
world-readable `/data/`, never through `import-published-fiber.js`
(licensed is the opposite of published) — and is served only through
the authenticated proxy slot (`fiber_licensed`, `dc_licensed`,
`CLEARSKY_CONFIG.fiberProxyUrl`; the proxy function itself is not
built). `fiberKeys` already ranks licensed first, so it becomes the
source of record with no code change. Runbook and the discovered-
conventions record: `docs/REXTAG-INGEST.md`; held by
`scripts/tests/trextagmap.js` and `tcarrierhotels.js` (in
`test:fiber`).

**The route inventory grows through a vetted registry**
(`scripts/import-state-fiber.js`, then ALWAYS
`scripts/import-published-fiber.js`): a layer is bundled only if a public
agency published it or it is a carrier's own published network map —
never a contractor upload, a locate export, a design export or internal
plant left shared ("reachable without a token is not published"), and
never customer drops. High-volume sources are tiled per carrier, status and
0.1° cell; geometry is the publisher's at six decimals; a line whose
medium the provider did not state is labelled so. `docs/FIBER-STATE-EXPANSION.md`.

**Zoning & legislation is REPORTED, never a legal status** (Tommy, of a
competitor's tracker: "take this site and find out what we can use" — the
idea was used; no compiled commercial tracker is ever a source).
`omega-zoning-watch.js` (ES5, pure; `scripts/tests/tzoningwatch.js`) reads
`data/zoning/measures.json` — hand-curated, a source link, publisher and
read date on every record — for the pin's COUNTY (the FCC census block's
first five digits) and state, by project type. The judge has **no pass**:
rows are risk, conditional or unknown; "none on file" is conditional and
says the coverage is incomplete; an in-force measure past its reported
expiry reads "expiry date passed — confirm"; chamber passage is `pending`.
The pin gives the county, never the municipality, so a city's measure is
said to apply inside that city, and the searched address only ORDERS the
list. Records are edited by hand with the source open;
`scripts/check-zoning-measures.js` asks whether the links still answer.
`docs/ZONING-LEGISLATION.md`.

## Event Layer — usage telemetry (step one, 2026-09-23)

Runbook and catalogue: `docs/EVENT-LAYER.md`. `omega-events.js` (injected by
`omega-brand.js`, tagged on the finance portal) → `api/events.js` → Pub/Sub
`omega-events` → the twin's `eventsIngest` → `twin_events`.

- **Identity is stamped server-side.** The browser names the event; the
  endpoint takes uid, orgId and host from the verified token and the request.
  Never add a body field that says who or which tenant.
- **Three gates, all fail closed:** the user's `termsAcceptances` version must
  equal `TERMS_VERSION` (kept equal in `api/_lib/events.js`; `tevents.js`
  asserts it), `event_config/current.enabled`, and no `event_exclusions` doc
  for the org or `host:<hostname>`. Signed-agreement tenants (Fenecon, the
  OSA JV) sit in exclusions until counsel clears them — a clickwrap bump does
  not amend a signed MSA.
- **The catalogue is an allowlist** (`api/_lib/events.js`). A new event is a
  line there plus a reason it serves Site Map math, financing throughput or
  gamification; anything else does not belong.
- **It must never break a page.** Instrument with
  `window.OmegaEvents ? OmegaEvents.run(tool, calc, inputs, work) : work()` —
  `run()` returns the work's own result or rethrows its own error.
- Bumping `TERMS_VERSION` again means bumping it in `api/_lib/events.js` too,
  or every event is refused.

## Sales agent and the sales database (2026-09-27)

Design, setup and the not-built list: `docs/SALES-AGENT.md` (§11).
ClearSky's own book is `sales_*` in Firestore (prospects by work domain,
harvested candidates, one activity log, suppressions, config, counters),
Admin SDK only, closed explicitly in `firestore.rules`. `api/_lib/sales.js`
is the ONE rule (pure, `scripts/tests/tsales.js`); `api/sales.js` the one
door (a verified ClearSky person, or ClearSky's ADMIN machine key with
`sales:*` through `agent-auth.staffOrAgent`, which `api/growth.js` shares
for `growth:read`); `api/_lib/growth-board.js` the one join both boards
read. `POST /api/demo-request` is the website's public form (honeypot, rate
limits, stored before "Received", mailed to dev@clearsky-usa.com). The
server, not the agent, refuses: a stage moved backwards or to won/lost by
the key, a draft to the off-limits floor or a suppressed address, a cold
draft before `sales_config` has a clearsky-usa.com sender and a postal
address (warmth is READ from the records), a price in a LinkedIn post
(`lintPost`: the website may show the price list; LinkedIn may not). The
agent is `.claude/agents/sales-agent.md` + `/sales`; it drafts in Gmail and
never sends, posts or approves. JARVIS runs the same agent and draws the
same data (mission.html › Sales, `npm run check:sales`).

## The Land desk, Dev Co, the board and JARVIS's task queue (2026-12-22)

**A landman for the battery capacity contract** (Tommy: "a landman
department ... identify all large parcels of land in the pjm territory that
i can put bess on for this voltus contract and to find the owners and
secure a lease agreement with them it needs to ahve land in areas by
substations"). The desk is Cole Hartley, `land`, one of fourteen pods on
Mission Control's Office floor (`mission.html` `OFFICE_DESKS`); its job note
is the jarvis repo's `agents/office/land.md`. ONE row a parcel moves through
four scripts, each offline or read-only, none deployed (`scripts/` never
ships) and none of them calling an owner or a utility:
- **Intake**, `scripts/land-intake.js` (the mapper is `land-screen.js`
  `fromExport` / `merge`): a county's or a property-data export's CSV onto
  the candidate sheet. Blanks are filled and a cell a person wrote stands;
  the owner of record and a mailing address are carried, never a phone or an
  email. A licensed source (Reonomy, not subscribed yet) comes in as the
  export a PERSON makes there or its API under its own keys: its terms bar a
  robot in the web app, and no desk ever signs in anywhere.
- **Power**, `scripts/land-power.js` on `scripts/_lib/land-power.js` (Tommy:
  "have power nearby so it needs to also then look at the utility and maps
  or nearby substations"): where the parcel is, the nearest substation on
  the federal record, the serving utility only where the territory layers
  name one with confidence, and what that utility's own hosting map
  publishes. The figure on the row is the BATTERY's (2026-12-29): the room
  on the load side where the door sizes a battery there (`hostingKw`,
  `hostingSide: 'load'`, "published 790 kW on the load side covers 500 kW"),
  the generation side said beside it; a parcel checked before keeps its
  figure until it is checked again (`--recheck`). Every lookup is the
  platform's own engine through
  `scripts/_lib/site-engines.js`, the ONE place a local script reaches Grid
  Atlas (`api/grid-atlas.js` hands out `_lookups`), the national hosting
  door, the parcel, fiber and water readers, in this process and never a
  second copy. `scripts/_lib/local-caller.js` answers the sign-in for that
  one caller on ClearSky's own machine: it is no key, refuses a serverless
  runtime, and opens no metered source (the licensed parcel data needs
  `--licensed` AND the key in the person's own environment).
  `scripts/tests/tlandpower.js`.
- **Screen**, `scripts/land-screen.js` on `scripts/_lib/land-screen.js`
  (pure, `scripts/tests/tlandscreen.js`): three verdict words
  (`screen-pass`, `needs-facts`, `out`), a blank never defaulted, never
  "qualified", interconnection never judged. It stamps when it ran (`at`).
- **Usable ground** (2026-12-29, Tommy: "... looks for FOM projects and finds
  parcles that has at least .25 acre of usable land in the comed territory"):
  the power check's `--space` reads the lot under a row's point and measures
  it with `assess-space.js measure` through `site-engines.js` `space` (the
  outline is never kept), writing `usableAcres` (clear square feet in acres),
  `usableNote` and `usableAt`, blanks only. Only a whole reading of the row's
  own lot is written; anything less stays blank with the reason in
  `power.json`, never a zero. The screen asks only when the terms carry
  `screen.minUsableAcres`: blank is `needs-facts`, under is `out`, total
  acreage never stands in, and `screen.minAcres` stays its own rule. Clear
  ground is the public record's (the lot line and the buildings, a stated
  clearance from each): parking, paving and easements are not read. A lot
  is read only where a public parcel layer answers a point (in ComEd's
  territory today: Cook, DuPage, Lake, Kane, Grundy, LaSalle, Lee, Boone and
  Winnebago); elsewhere the cell stays blank unless the licensed source is
  asked for.
- **The land book**, `scripts/land-book.js` on `scripts/_lib/land-book.js`
  (pure, `scripts/tests/tlandbook.js`): ONE ladder and ONE status a parcel.
  Identified and Screened are read off the screen, never set by hand; Letter
  approved, LOI out and Signed are Thomas's alone; Contacted, Talking,
  Diligence and Lease drafted are the desk's; Owner declined and Dropped
  close a parcel with a reason. The log is append-only, a line a change. The
  book refuses, in words the page shows: a contact before the first letter
  is approved, diligence before an LOI, and Signed while the lease has a gap
  (its kind, a document on file, a term through the date the contract needs
  in that zone, every site-control right ticked against the document).
  Thomas's stages live in an approvals file OUTSIDE the desk's folder and
  are written only under `LAND_BOOK_BY=thomas` (Mission Control's brain);
  the same stage in the desk's own log is ignored and counted (`claimed`).

**The contract's terms are a FILE, never the repository**:
`~/jarvis/.jarvis/office/inputs/land/terms.json` (the zones, the per-site
maximum, the lease-through dates, the site-control rights, the screen's own
thresholds, the caps when Voltus fills them). The tests use stand-ins and
fail on a price or a cap in the source. ONE home on the Mac, under
`.jarvis/office/`: `inputs/land/` (the terms, the approvals), `data/land/`
(the sheet, the screen, the book), `data/devco/<day>-<site>/` (a study).
First contact with an owner, any number and any utility request are
APPROVALs; a lease is Legal's to read and Thomas's to sign.

**Dev Co** (Tommy: "a dev co desk that can take and address and run it in
site finder and do a feasibility study report so we can have that ppt on
the site and what we can do on the site basically go no go"): Rhea Donovan,
`devco`. `scripts/feasibility-run.js` is Site Finder's own study run from
this machine: `api/site-catalog.js` `readFeasibility`, the judge
`api/_lib/feasibility.js` and the deck writer, on the same site engines,
nothing re-derived. An address that resolves only to a town or a ZIP is
refused (a study there would be of another property); the cover's brand has
no default. `scripts/tests/tfeasibilityrun.js`.

**Underwriting** (2026-12-29, Tommy: "we need an agent that is our
underwriting office ... for every run and in ever folder it needs to take The
information and do an underwriting document for thet site"): Naomi Brandt,
`underwriting`, under the CFO's seat, no mailbox; Billing and it are
the front row beside Thomas's own office. The master
template, the rates and the model writer are FILES on the Mac
(`~/jarvis/.jarvis/office/inputs/underwriting/`) and in the workspace's own
Drive, never this repository, which is public. The desk checks each filed
model against the site tracker; the daily site run files them.

**The board** (Tommy: "a c suite staff, meaning an exec board that is my
COO, CFO, CSO and CGO, and that i can have either agents or eventually
asign real people to these roles and connect them via their gmail
account"): four seats in the jarvis runner (`jarvis_office.py`
`EXEC_SEATS`; CSO is read as Chief Strategy Officer), every desk under
exactly ONE, and Ada the CEO's own office. A seat is held by its AI officer
or by a person named with an address (`exec.json`, its history beside it).
The address is where the seat's brief goes and whose replies set its desks'
priorities: it is never a sign-in, and a seat approves nothing.

**Mission Control** (`mission.html`) reads all of it from the brain on the
Mac (`/office/exec`, `/office/exec/assign`, `/land/book`, `/land/update`,
`/land/screen`, `/land/packages`, `/land/package`, `/land/reveal`,
`/devco/studies`, `/devco/study`, `/devco/reveal`, and since 2026-12-29
`/roadmap`, `/workspaces` and `/money/*`, below), never a
second copy of a rule. A Mac that does not answer, or a brain older than a
route, is said; no empty pipeline is drawn in its place.
- **One grid, nothing on anything** (Tommy, over a floor whose name tags ran
  across each other: "make sure as well this is very organized and not
  overlaping"): `OFFICE_POD`, `OFFICE_COLS` and `officeCell`, a pod a desk
  (`cell: [col, row]`, `seat`), a row a lane lettered with its seat, the
  name tags drawn last in one layer (`OFFICE_TAG`). A phone keeps the
  floor's size and pans it inside its panel. The board is one slim strip
  above the floor; a seat's desks are listed ONCE, in the dock under the
  floor, in the floor's own order. `officeSeatOf` reads the runner's lists,
  and a desk the runner files under another seat than the floor draws is
  said on the board. The side panel has a title row, as every panel does,
  so nothing it scrolls passes under the panel's two corner controls.
- **Home is the front screen** (`data-view="home"`, 2026-12-31, Tommy, of a
  consulting firm's own system on video: "can you make Jarvis functions like
  this?"): first on the rail and the phone's first tab, where the page opens
  when nothing is remembered; the Command Center stays as it was. A greeting
  and what the desks logged since midnight, "N things only you can do", a
  card for each part of the business that opens its own screen, and the
  desks as a map of what comes in and what went out. **It holds no rule and
  no figure of its own**: `needsList()` is the ONE needs list (the Command
  Center's panel draws the same rows; a row's sixth slot is how Home says
  it, with ONE button), beside the office's approvals and plans, the
  runner's `health` and the money book's `watch`. The video's "hours saved"
  and "autonomy %" are measured by nothing here and are not shown; a source
  that did not answer is named on its card, never a zero. The log is read
  again every five minutes while Home is on screen (400 records a read), and
  a new approval, request, reply, meeting or run is said once in the corner;
  the money book is read once there, because a second read would redraw the
  Money screen under typed words. `--only home` is its pass.
- **"Not switched on" is the runner's word, never a guess**: the board's
  answer carries `jobsOn` (the config's own list), `officeJobOn(key)` reads
  it (null when the runner has not said), and only then does the dock, a
  desk's task field, the Landman note and Cole's task dialog say a desk is
  off. The dock gives each desk ONE short word that never wraps (On time,
  Overdue, No run yet, Off) with the sentence as its tooltip; a desk that
  is on and has not run yet is never called off. A control is never locked
  on it: the runner is what refuses.
- **A stopped office says so**: the board's answer carries `health`, read
  off the runner's own ledger (`office_health`: the last run an AI provider
  answered, how many have stopped on an error since, the last one's words),
  and three stops in a row put ONE line on the board with those words. A
  dead sign-in must never read as desks that are merely late (no run was
  answered from 2026-10-26 to 2026-12-23 and the page showed "Overdue").
  `officeRunName` names a run from its job key (a desk, a seat's brief, a
  routine, Ada's end-of-day run or weekly plan).
- **A redraw nobody asked for never takes typed words away**: the floor
  redraws itself once a minute, so `renderOffice(passive)` leaves the drawer
  alone while a field in it holds unsent words or the cursor
  (`officeSideBusy`); a redraw that follows something the person did
  rebuilds it. The board is read again each time (`officeExecRefresh`) and
  the floor redrawn only when the runner's answer changed.
- **Landman is its own tab** (Tommy: "a landman tab as well specific to
  getting land leases and contracts for site host leases for bess"): the
  ladder with its counts, Pipeline · Leases & contracts · Site studies, the
  zones, and the parcel open beside the table with the book's own refusals.
  A narrow panel turns a row into a card (a container query, so a squeezed
  window gets it too). Site studies is the ONE Dev Co panel, also in the Dev
  Co desk's drawer.
- **A desk takes a task now**: the drawer's *Do this now* (and a seat's
  dialog) posts to the brain (`POST /office/assign`, `GET /office/queue`;
  jarvis `jarvis_office.assign` / `queue`: a trigger file with words,
  claimed once, run under the desk's own policy, kept on the ledger). The
  page reads the queue and never invents a status; with the Mac not
  answering the control is off and says so. **⌘K** (Ctrl+K, or "/" outside
  a field) is the command palette: the rail's screens, every desk, *Hand
  <who> a task now*, the quick commands, and anything else asked of Jarvis
  through `submit()`; it holds no list of its own.
- The desk-name readers on the page (`OFFICE_KEYS`) are built from the
  roster, so a desk added to `OFFICE_DESKS` is known to the plan, note,
  approval and handoff lines at once (the approval and handoff readers once
  carried a shorter list and never counted Offtake's or Project Dev's).
- **A Command Center column scrolls inside itself** (2026-12-23, Tommy's
  installed app at a laptop window, 1440 x 830: the timeline, Connections
  and Messages ran on under the Ask bar and their words through each
  other). The left column is five panels, about 1,300 px, in 620: from
  1101 px wide each column is its own scroller (Silver Orbit's own rule is
  left as it is), a panel keeps the height of what it holds, and the two
  that give way (the timeline, the conversation) keep a floor. A
  Connections NAME keeps its width and the reading wraps; it was the other
  way round. The core's name stays where its mode puts it while that is
  inside the hole the centre column leaves open, else moves the least
  distance that brings it wholly inside, else is not drawn
  (`seatCoreName`, every layout); the layer's middle and foot are behind
  panels on a laptop. A figure's credit line is a licence's attribution: it
  takes the foot of the hole and the name sits above it (it was under the
  Ask bar, drawn through the name). `tcMoney` writes its own dollar sign.

- **One width decides the page: 1101 px** (2027-01-01, Thomas, of the
  installed app reopened in a window about 1,220 px wide with the menu down
  the whole of it). From there up the rail stands beside the screen and the
  window holds the page; under it the rail is a strip and the page scrolls.
  1101 to 1280 is the same page with narrower columns, never a layout of its
  own; the check opens it at 1220 and 1101.
- **The rail is five groups and the Command Center's left column is a deck**
  (2026-12-29, Tommy: "a nicer cleaner format easier to read ... a format on
  how we access the tools ... and doesnt overlap on another"). From 1101 px
  wide the screens sit under Today, Business, Agents, Products and System
  (`.navGroup`, a wrapper only: every reader still asks for `.navItem`). A
  group folds to its heading, which carries the sum of its screens' counts;
  the screen you are on shows even in a folded group; opening a group that
  would run past the foot of the rail folds another instead of scrolling
  (`jarvisNavShut`). Overview stays, and Sales, Today, Status and Messages
  take turns under it from one strip (`.deckTabs`, `data-deck`, `jarvisDeck`),
  placed by `order`, never by where a saved arrangement left the panels.
  Narrower, the wrappers are `display:contents`, the strip is not drawn and
  everything shows as before. `#app`'s first row takes the spare height (two
  auto rows shared it, so a short rail left every screen ending above the
  window's foot), and Trading City's frame fills its panel instead of being
  560 px in a panel that clips. The Platform list is
  `scripts/build-platform-manifest.js`'s output: run it when a tool page is
  added (it had not been since September, so Omega Maximus and Omega Prime
  were missing); its area table has no "Other" left. A tool whose `<title>`
  is a browser tab's and not its name (a sample address, the page it sits
  inside, the same words as its neighbour) is named in the builder's `NAMES`,
  and the Index draws each tool as ONE link whose words stay in its card
  (2026-12-29, Tommy, of cards whose text ran out of their boxes: "this is a
  little sloppy still").

**Landman works a tenant's own sites, and writes its site host agreement**
(2026-12-29, Tommy: "select a tenant i.e solela or WIP and then pull the data
from the individual site trackers ... filter them BTM or FOM etc and allow me
to run studies and export leases and contracts ... input the terms on the
agreement and payments etc. also when i am in the solela tenant or wip it
should automatically put that as the details for the contract"). The picker
above the Landman note is Battery programme (the land book, as it was) or a
tenant. A tenant's tracker is the starred sites of its own Site Finder:
`GET /api/land-sites?org=` (ClearSky staff only by `caller.staff`, read-only,
built key by key; where a site stands is `omega-site-pipeline.js view`, and
the row carries the form's starting values). Who the tenants are, each one's
details and the agreement are FILES on the Mac
(`inputs/land/agreement.json`, the .docx beside it), never the repository's:
the source names no party and `thostagreement.js` fails if it does.
`scripts/_lib/host-agreement.js` (pure) is the ONE list of the form's fields
and the fill: a blank nobody typed stays as printed and is reported, no
wording changes, the host's banking exhibit has no field, the one sum worked
out (rent = rate × footprint) is said, and on another tenant's paper every
detail of the party the document was written for is replaced, a detail not on
file becoming a blank, with the first party's mark dropped from the header.
`scripts/host-agreement.js` writes a NEW `DRAFT …docx`; the brain's
`/land/tenants`, `/land/site` (the BTM / FOM / compute mark and the terms, a
tenant in `data/land/agreements/<tenant>/sites.json`) and `/land/agreement`
are its only callers, and nothing is mailed or signed. **One study an
address** on Site studies (`devco_studies`: the newest run, `earlier`
counted, a folder marked SUPERSEDED never listed), and a card says a verdict
once. **A script's answer never goes through `process.exit()`**: a piped
answer is cut at 131,072 bytes (the land book of 113 parcels read as "could
not be read"); `land-book.js` sets `process.exitCode`, and the brain reads the
book through a file. `scripts/tests/thostagreement.js`, `tlandsites.js`,
jarvis `tests/test_office.py`, and the tenant pass of `check:sales`.

**The runner is live from the jarvis folder**: launchd runs `bin/office
tick` there every minute, so a change to the runner or a job note is in
force on the next tick, committed or not; only the brain needs a restart.
`api/_lib/brain-evidence.js forDesk` has a feed for ten desks and the runner
asks it for those alone: any other desk (Land, Dev Co, the seats, Project
Dev, the Chief of Staff) runs without the evidence block. It once failed on
that step, every run (jarvis `tests/test_knowledge.py`).

`npm run check:sales` (`scripts/render-mission-sales.js`) holds the page on
a desktop and a 390 px phone. The land book behind it is the REAL CLI on a
temp folder the real screen made, with stand-in terms. The floor's name tags
are MEASURED, in floor units, clear of every other tag, pod, colleague and
lane letter, and every pod is one size. `TEXT_COLLISIONS` (no two pieces of
drawn text share space; it carries its own proof that it catches one) runs
over the Office and Landman views, a drawer, a dialog and each Landman tab,
and over the book as it stands on a first run (terms on file, no parcel).
Its last pass is the Command Center at 1440 x 830 and 1366 x 700 in the
gold, default, silver and a figure mode (`COMMAND_FIT`): the page no taller
than its window, every column above the Ask bar, no panel drawn under it,
each Connections name with the room its text needs, no text on text down
the left column, the core's name (and a figure's credit line) inside the
hole, and a panel expanded out of a scrolling column still filling the
window. It fails 37 times on the page as it was.
Since 2026-12-29 every screen on the rail is opened at both sizes and held
by `SPILLS` too (no text running out of the box it is drawn in; like
`TEXT_COLLISIONS` it proves on a planted case that it catches one), the rail
is held to its window (a group folds from the foot before a heading is cut
off, and never on the click that opened one), and a ROAD pass runs the road
map, the Workspace, the money book, Cole's work and the signed mark on
`scripts/_lib/mission-road-double.js` (invented companies and sums; it
answers as the brain's modules do, refusals in their words) with a second
real land book behind the ComEd desk. `--only screens|road|older|command|home`
runs one pass while a screen is being worked on and says so on its last
line (it is not the check); `--mode <display mode>` narrows the Command
Center pass.
A table cell must lay out as a cell: `.num` is the quick-pick badge
elsewhere on the page and once boxed the tables' numbers, which are
`landNum`. The same trap twice more: `.note` is the dialog's note (a plain
line is `.lineNote`) and `.n` / `.v` are the stat tiles' (a Workspace
place's name is `.wsPlace .n`, which resets the font). A panel's bar keeps
room for the panel's two corner controls (`.panel > .boardBar`). **Nothing here is switched on by a merge**: a desk or a seat
runs only when it is named in `.jarvis/office/config.json` `jobs`, the
brain serves a new route only after a restart, and a desk's checkout
tracks `origin/main`, so a script reaches a desk only once it is merged.

## The road map, the Workspace, the money book and the ComEd desk (2026-12-29)

**Mission Control is built around what earns** (Tommy asked for
it to show only the open work and sales that pertain to his partners). Four things, each
a FILE on the Mac that the brain serves and only Thomas changes, from
Mission Control on his own Mac. **The page and this repository name no
partner, no link and no figure**: omega-core is public, so every name, sum
and address is read from the Mac, and the tests' are invented
(`scripts/_lib/mission-road-double.js`).

- **The road map** (`inputs/roadmap.json`; jarvis `jarvis_roadmap.py`; `GET`
  and `POST /roadmap`, one change a call: `set`, `partner.set`,
  `partner.remove`, `off.set`, `goal.set`, `since.set`): the partners, each
  ACTIVE, PROJECTED (not funded) or a PROSPECT, with its other names, its
  people and its email domains; what is OFF it; the day it counts from; and
  ONE goal (how many, of what, by when, for which partner). The goal's count
  is never typed: it is the sites marked signed under the Landman tenant
  whose key is the partner's (`data/land/agreements/<tenant>/sites.json`, the
  mark made on a tenant site's panel, `#tenSigned`, two presses, `POST
  /land/site {signed}`), and what he said on a date (`stated.leads`) is kept
  as he said it. WHAT PERTAINS is judged from what a piece of work itself
  carries: an address at a partner's own domain, or a partner's name, short
  name, other name or person as a whole word; a partner wins over the off
  list. With the focus on (`mc.focus`, on by default) Tasks, the Outbox and
  Sales show what pertains, and what is off the road map is ONE chip away,
  counted; nothing is deleted or changed by the focus. Clearing what is off
  it is `rmSweep`, only when he presses it: the twin's own verbs, twenty-five
  a call, a status and never a delete. Open work is the vault's Active
  Priorities note, read live. The goal is said on the Workspace, in
  Landman's note and on the overview (`rmGoalWords`). The road map is
  CHANGED at the foot of the Workspace home (`wsRoadDraw`: a company's
  standing, its people and domain, a new company, the goal, the off list),
  each a two-step press that sends one change and shows the Mac's own
  sentence, a refusal included; nothing is offered while the Mac is not
  answering or is older than the screen. A projected company's money is NOT
  counted by its standing: the tag on its line in the money book does that.
- **The Workspace** (Tommy: "everything works in the jarvis app/
  command center so i dont have to have multiple tabs on chrome ... a tab that
  is its own computer"): the rail's second screen. Its switcher is the road map's
  partners, the companies in `inputs/workspaces.json` (`GET` / `POST
  /workspaces`: `company.set`, `link.set`, `link.remove`; a link is https,
  never carries an `@`, and belongs to a company on file, so the page sends
  `company.set` first for one the file does not hold) and the Landman
  tenants, merged by key; a company's standing is the road map's word. A
  place opens in a TAB INSIDE THE APP (`wsPlan`): a platform tool in a
  same-origin frame (a phone opens a heavy tool the browser's way), a Drive
  folder through Drive's own embeddable folder view, a Drive file's preview,
  a Sheet or a Doc in a frame, and anything else in ONE window the app owns
  and reuses by name (`wsWindow`), never a new browser tab each time. A site
  that refuses framing opens in that window until ITS OWN header names
  Mission Control; that is a change to that site and its deploy, never made
  from here. A Google account is chosen by the `/u/N` path, never by an
  address in a link: `wsClean` takes `authuser`, `email`, `login_hint`,
  `ouid` and `usp` off whatever is pasted. With a brain older than the
  screen a link is kept in this browser only, and said.
- **The money book** (Tommy: a business and a personal profit and loss
  with a working budget, watched by Ada): the Money screen on `inputs/money/book.json`
  (its log beside it, reports in `data/money/reports/`; jarvis
  `jarvis_money.py`; `GET /money/book`, `POST /money/update`, `POST
  /money/report`, which refuse a caller with no Origin). Two books, business
  and personal; unless he sets a fixed owner's pay the business's whole net
  is his income. An income line is ACTUAL, PROJECTED or a PROSPECT: only
  actual is counted, projected shows in its own column and in the "if
  funded" figure, a prospect has no amount and is in no total, and a line's
  standing changes ONLY by the tag (`income.tag`, his alone), never by an
  edit. Expenses are the budget; a bill has a due date and a paid mark (one
  whose amount varies takes what was paid); a balance and a credit score are
  points he enters, and every trend is worked out from them (one month
  entered says so; nothing is invented). **Every line has Edit** (Tommy, 2026-12-31:
  "i need to be able to edit the numbers on here"): `mEdit` opens the line's
  form under it, filled in, without drawing the screen again; a refusal stays
  beside what was typed. An income amount changes for the whole line
  (`income.set`) or from a later month (`income.change`, which ends the line
  the month before and carries it on at the new amount); `mLive` keeps the
  half still to come out of the Clients and Sales monthly sums. **Income
  received** (`moneyReceived`, under the income lines) records what each
  funded line paid in a month up to this one (`actual.set`), sending only
  the boxes he changed. *What Ada is watching* is derived.
  The report is the module's own HTML in a frame that runs no script, and
  the page prints it. **Ada reads the book, reports what is due and what
  moved, and never pays a bill or moves money**: that is Thomas's. With a
  road map on file the Clients book counts the road map's income lines and
  nothing from platform clients; no organisation's billing record is
  changed by it.
- **The ComEd site-sales desk** (Tommy: "a sales agent that works with cole
  and looks for FOM projects and finds parcles that has at least .25 acre of
  usable land in the comed territory ... email building owners asking for
  their bill to see if they qualify"): Dana Whitlock, `hostsales`, on the
  CSO's lane beside Cole, one run a weekday. It keeps its OWN book: the same
  three scripts on its own folder (`data/land/comed/`), its own terms
  (`inputs/land/comed-fom.json`, which name the zone, the usable ground a
  lot must have and whose paper a letter is on) and its own approvals
  (`comed-approvals.jsonl`), served under `GET /land/book?book=comed` and
  `book: 'comed'` on `/land/update` and `/land/screen`. It has no mailbox
  and nothing leaves it: a first letter to an owner is a drafted packet in
  its folder and an APPROVAL; the letter's words are in its job note, ask
  for the owner's electric bill, say the two programmes plainly (behind the
  meter may lower the bill, front of the meter is a lease payment, and the
  space is leased either way) and carry no figure. Landman's picker is
  the clients, then the two land books: Battery programme · ComEd site sales (`LAND_DESKS`,
  `landBooks`): the screen draws the book that is on screen, a task handed
  over from it goes to that desk's queue, and an answer that does not say it
  is the ComEd book (a brain from before it) is never drawn as one.
- **The Utilities desk** (2027-01-01, Tommy: "create a utilities desk in
  jarvis command center for the system and the team that runs these details
  and is always looking for hosting end export data on the sites our customers
  have in their spreadsheet"): Reese Calder, `utilities`, last in the CSO's
  lane, no mailbox, one run a day about 4 AM Eastern in the cloud (the Mac
  never runs it twice). The read is `scripts/utility-scrub.js` on
  `scripts/_lib/utility-scrub.js` (pure, `scripts/tests/tutilityscrub.js`):
  every intake site outside ComEd with no size, at the sheet's OWN parcel
  numbers (`site-engines.js lotsAround`, `clearOn`), each side as its utility
  publishes it. It PROPOSES a size only on a settled utility, a confirmed lot
  and a line's own figure; a map square is a ceiling, a rival map over the
  lot unsettles the utility, not published is blank. It writes one Google
  Sheet, its own; Cole types the intake tracker; it contacts nobody. A
  utility that closed its map is said so by `access` on its registry entry
  (AEP Ohio, I&M), never worked around. `docs/SITE-INTAKE-WORKFLOW.md`.
- **Landman is every client on the road map** (2027-01-01, Tommy, of a picker
  that named two of his four clients: "this space for the landman should
  acutally reflect all the cleints i ahve as this is now my businesss plan
  and offering"). `landClients()` is the ONE list: the road map's partners in
  its order with their standing, joined to the tenants file by key, else by
  name or workspace domain, then any tenant not on the road map. Landman
  opens on *All clients* (`mc.landOn`); the land books come after them, and
  Cole's desk opens his. A client the tenants file does not hold
  (`onMac: false`) still lists its own Site Finder's sites, read at its road
  map domain, and its study can be run; its terms, agreement, signed mark and
  owner deck are not offered, because the Mac refuses a tenant it does not
  know, and the screen says to add it to `agreement.json`. No workspace, or
  no domain, is said in words, never a zero. With the Mac away the clients
  are the road map as last read and their sites still show.
- **Cole's work on a site** (Tommy: "cole should be able to develop for the
  site a 10% drawing like we put into the system already for these projects
  as well as a sales ppt pitch deck to the site owner"; of the parcel's
  panel: "should allow me to assign cole that here"; "cole also needs to be
  able to run feaasbility reports frommthe landman tab"): a land-book
  parcel's panel and a tenant site's panel on Landman carry *Cole's work on
  this site* (`coleWork`): three ticks (the feasibility report, the 10%
  drawing, the owner pitch deck), the arrangement (not decided, front of the
  meter, behind the meter) and, for a parcel, whose paper the deck is on (a
  tenant's site is on that tenant's). *Hand it to Cole* asks for the report
  at `/devco/study` with `desk: 'land'` (Site Finder's own study, by Dev
  Co's rule and no second copy) and for the drawing and the deck at
  `/land/package` as ONE package; `coleFiles` lists what was made under the
  ticks (the verdict, the files by kind, what was left blank, *Show the
  folder in Finder*), and a job in flight is found by the site's id. A
  parcel sends what the book knows of it and never the contract's per-site
  maximum as its battery. Everything made is a DRAFT on the Mac: nothing is
  sent to an owner from the page, and a first letter stays an approval.
  **The drawing is made without the editor page** (2027-01-01, Tommy: "the
  dominoes can't make it … get this built and done"): `scripts/site-package.js`
  puts the site on the editor's own document and runs the editor's own sheet
  modules (`site-package-drawing.js`), so no sheet is laid out twice. The lots
  are the ones the parcel numbers on file name (a neighbour's nearest lot is
  refused without `--near`); the battery is the size on file in whole cabinets,
  held by its controls to that size and tagged PROPOSED SIZE until
  `confirmed`; **a site with no size is drawn as it stands, tagged NO BATTERY
  SIZED, never at a default**. `cabinet-fit.js` (pure) counts what fits at 10,
  5 and 3 ft clear and lays it out; `--only fit` gives that count to the size
  check and writes nothing. `lot-hazards.js` keeps it off mapped roads, water,
  pipelines and overhead lines (OpenStreetMap, credited); when that map does
  not answer no spot is chosen by rule (the government's records alone once
  put a battery in a pond): run it again, or give the spot (`at`) after
  looking. Parking, trees, slopes and easements are not read, so a person
  looks at sheets EE 1.0 and 1.1 before the set is used. The sharper photo
  service refuses a request finer than its imagery at that place, so it is
  asked again coarser before the national photo stands in (the editor's
  sheets too). A point of
  interconnection is printed only where one is placed.
  `scripts/tests/tcabinetfit.js`, `tsitepackage.js`.
- **A company's intake form in Landman** (Tommy: filter Landman
  between what is on one company's intake form and another company's sites): a company may keep the sites it takes in on a
  Google Sheet. Which sheet is a file on the Mac (`inputs/land/intake.json`,
  by tenant key), never here; jarvis `jarvis_intake.py` reads it as the
  read-only service account and has no way to write to it (`GET
  /land/intake?tenant=[&fresh=1]`, a caller with no Origin refused: the rows
  carry owners' phones and emails). Columns are found by heading; words
  ("TBD", a range) stay words; the last good read stands in, marked, when
  Google does not answer. On the page (`tenFormLoad`, `tenRows`) the form's
  sites and the starred ones are ONE list with a filter for where each came
  from (`#landSrc`: All sources · Intake form · Site Finder), and `landWho`
  `every` is all the clients at once, each row naming its own. One
  property on both, told by street and ZIP, is one row, the tracker's, its
  blanks filled from the form; two companies' rows are never joined. The
  form's meter column is the BTM / FOM mark until one is saved here, its
  status words join the ladder, and terms, studies and agreements work on a
  form's site as on a starred one (id `intake-<site ID>`).

## Client portal (2026-12-31)

**One private page a ClearSky client**: Welcome → Agreement → Payment →
Details → Files → progress (`client.html`, `/client?id=&key=`; staff side is
*Client onboarding* on Mission Control's Clients screen, never a 26th rail
item). `api/_lib/client-portal.js` is the ONE rule (pure), `api/client-portal.js`
the one door, `client_portals/{cp-…}` Admin SDK only. ClearSky staff only
(`caller.staff`): the money goes to ClearSky's own Stripe, so no tenant has a
door. The link key is the credential (sha256 stored, never given to Stripe);
the agreement's words, client and invoice are sealed under one fingerprint and
never change once the client signs; paid is only what Stripe says read back
(`judgeSession`), or a payment recorded by hand with a note; the webhook knows
a portal by metadata `omegaClient`, never `orgId`. No card, bank or social
security number is taken; files are judged by their bytes and never deleted;
progress is counted stages, never a percentage. Whose move it is is
`standing()`, which Home's needs list reads. The agreement outline is headings
and blanks: core supplies no legal wording. `scripts/test-client-portal.js`,
`scripts/render-client-portal.js`; `docs/CLIENT-PORTAL.md`.

## Silmarillion 2.0 — joint development

The OMEGA operating system is named **Silmarillion 2.0**. Today it is an
internal codename: it appears in rules comments, this file, and the admin
console, and it is deliberately NOT on a tenant-facing page or a public
domain yet. (Single words and titles are not copyrightable and trademarks are
class-scoped — the Palantir/Anduril precedent — but publishing is a nearer
class to a book title than defense is, so keep the decision explicit rather
than accidental.)

What it names: co-development across orgs, on ONE project.

```
projects/{id}.orgId              the OWNER. never moves.
projects/{id}.orgsInvolved[]     the JDA roster. additive. owner+staff write it.
project_tasks/{ownerOrg__id}     ONE board per project, keyed by the OWNER's org
  flow[].tasks[].assigneeOrg     which org owns the task
  flow[].tasks[].assignee        a person, own-org only (see below)
Storage projects/{id}/{file}     document exchange, gated on the same roster
```

Rules that matter:
- `orgsInvolved[]` is array-contains, matching `deals.orgsInvolved` — one
  clause, one index, and it survives the seventh partner. Every read uses
  `.get('orgsInvolved', [])`; a bare reference fails the WHOLE evaluation on
  documents written before the field existed.
- A collaborator may READ and UPDATE the project but must hand back `orgId`
  and `orgsInvolved` unchanged. Otherwise a partner adds themselves to any
  project they can see. Same trap `deals` guards with `touchesAttribution()`.
- DELETE is not extended to collaborators. A partner leaving a JDA must not
  take the project with them.
- Storage `projects/**` is the first cross-service rule in that file — it
  reads the roster out of Firestore. Read is NOT `signedIn()` the way
  `fin_projects` is: a financing marketplace wants browsers, a JDA does not.

Assignment is to an ORG, not a person, across a JDA. `team_members` is
readable only for your own org, so this page cannot enumerate a partner's
staff; an org-level assignee needs no extra read because the roster is already
on the project. Person-level cross-org assignment needs a `team_members` read
widening that has not been designed yet — do not fake it with an empty
dropdown.

## Migration safety

- Data does NOT move. All repos already write to `clearsky-portal`.
- Before any cutover: run `scripts/audit-counts.js` and save the per-orgId
  counts. Re-run after. Counts must match.
- Run `backfill-orgid.html` first; older `projects` may lack `orgId`.
- Cut over one tenant at a time by repointing DNS. Old repos stay deployed
  until every tenant is on core.

## IP protection — where logic lives

Browser code is public. Anything shipped as HTML/JS can be read by any
tenant. Treat it that way.

- **Pricing, scoring, dispatch, eligibility, and financial modeling logic
  runs in `/api/`**, never in the browser. Tool HTML collects inputs,
  calls the function, renders results. Examples that must be server-side:
  unit-rate bands and eligibility rules (EV workbook), value-stack dispatch
  and revenue math, site viability scoring, pro forma / investment analysis
  math, BOM → partner routing rules.
- Every `/api/` function verifies the Firebase ID token, resolves `orgId`,
  and checks `billing/current` before doing work. A hidden link is not a
  gate; a function that refuses is.
- **ClearSky staff is a VERIFIED `@clearsky-usa.com` address.** csebuilders.com
  was retired as a staff domain on 2026-09-24 (the legacy repo's domain; no
  accounts): never add it back, and never add a domain nobody uses — if it
  lapsed, whoever registered it could verify an address and be staff.
- **Staff by email domain needs a VERIFIED email** (`email_verified`
  is the literal `true`; absent is not verified). A Firebase password account
  can be opened on any address without proving it. One rule in four places:
  `verify-token.js` `verifyIdToken()`, `admin.js` `authenticate()` (an old
  `role: 'staff'` claim cannot bypass verified-domain identity), `isAdmin()` in
  `firestore.rules`, `isAdminDomain()` in `storage.rules`. Never decide staff
  with `isStaffEmail()` on a caller; read `caller.staff`.
  `scripts/tests/tstaffverified.js` holds it.
- When reconciling or touching any tool, identify logic that belongs in
  `/api/` and move it. Record the move in `MERGE.md`.
- `omega-sso.js` refuses to boot unless `location.hostname` matches a
  domain on a `tenants/{orgId}` doc (or the staging/preview allowlist).
- Shipped JS is NOT minified: there is no build step (see the first
  constraint), so every page ships as readable source with its comments.
  Obfuscation would be a speed bump, not a control — never rely on it.
  What protects the IP is (1) the math living in `/api/`, (2) the Terms
  (`omega-legal-docs.js` §5: no retention, reverse engineering or derivative
  development; transmission to a browser is not publication) and (3) the
  notice on every shipped file, held by `scripts/tests/tcopyright.js`. The
  owner named in a notice is the LLC, literally — never `brandName()`, which
  is the tenant's white label. `docs/EDITOR-IP-AUDIT-2026-10-12.md` is the
  inventory of what still runs in the editor's browser code and the order
  to move it.
- Every source file carries the header:
  `© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.`
- Never commit secrets. Firebase Admin credentials, Stripe keys, and API
  keys live in Vercel environment variables only. The Firebase web config
  (apiKey etc.) is public by design and may be committed.
- `/tenants/osa/` is JV-partner territory governed by the JV agreement.
  Partner contributors have write access to that folder only (CODEOWNERS).

## Working conventions

- Never delete a Firestore document in a migration script. Flag, don't drop.
- Before editing `editor.html`, read `MERGE.md` — it records which build is
  canonical, what still has to be ported, and the decisions pending.
- `omega-tenant.js` MUST load directly after `omega-brand.js` on every page
  that signs users in. It wraps OmegaBrand.resolve.
- `omega-terms.js` opens ONE blocking modal per page (a second request
  waits on it), and a refused Accept reads `termsAcceptances/{uid}` back
  before it says so: the version already recorded (a second tab, a modal
  left open) IS the acceptance; a refusal that stands is tried once on a
  fresh token and then named plainly, never as a missing rule
  (`scripts/tests/tterms.js`).
- `omega-splash.js` loads FIRST in `<head>` on every page that signs users
  in (`scripts/tests/tsplash.js`): the OMEGA mark until the page is known
  (`omega:auth` signed out, `omega:entitlements`, `OmegaSplash.done()`, or
  the 4 s cap) and again the moment a link is followed or the page is left.
  A page that shows its own thing before auth answers holds (`data-hold`)
  and calls `done()`; the dashboard keeps its boot splash (`data-boot="no"`).
  Never a flash of another page or the sign-in card. `docs/LOADING-SCREEN.md`.
- Test as a tenant using `adminDomains` preview, not by editing their data.
- **A drawing is written only by an editor that says who saved it**
  (2026-10-15, the third "it reverted to an old map"): the editor's own
  transaction and live watch (2026-10-14) hold a tab running THAT code; a
  tab left open from before it shipped has neither and autosaves the old
  map while reading "Saved". So `firestore.rules` `drawingWriteAllowed()`
  refuses a `projects` update that touches the drawing keys without a fresh
  `savedBy { tab, at }`, which every drawing write in `editor.html` carries;
  a patch that leaves the drawing alone (Assign, a validation record, a
  rollup) needs nothing. A refused save loses nothing: the drawing is still
  in that tab, and the person reloads. Rules deploy by hand
  (`firebase deploy --only firestore:rules`). `scripts/tests/tsaveguard.js`.
- **Equipment is drawn from its footprint in feet, by ONE pass** (2026-10-17,
  found by the Prime transfer: the rescale had never run). The anchor
  engine's `run()` (UNIFIED ANCHORING) calls `omegaRescaleElementsOnce` once
  per frame, about each centre, on the floor the unit was placed with
  (`minW/minH`, else Insert's `OmegaInsert.floorPx`); OmegaGeo leaves
  anything `omegaElementFootprint` claims. Code that sets a unit's size by
  hand records it in feet (`lf/wf`) or the next pass undoes it. What has no
  footprint stays OmegaGeo's, stamped at the scale it was DRAWN at (on
  `zoom_changed`, before anything resizes; 2026-10-20), and the anchor engine
  centres on `_elRenderSize`, as every stamper does.
  `standDown()` replaces `window._geoReprojectAll` at boot and every wrapper
  hung on it before then goes with it (that is how the rescale, and the
  orphan sweep, were lost): a pass that must follow the map belongs in
  `run()`. `npm run
  check:element-zoom` zooms the real editor on `scripts/_lib/gmaps-double.js`;
  `scripts/tests/telementzoom.js`.
- **A battery's pad, fence and yard are the person's, in Site Map**
  (2026-12-29, Tommy: "when I place a battery down it needs to allow me to
  modify the size of the security perimeter like it used to … we need to be
  able to edit the concrete pad area under the BESS as we may not need it").
  The assembly panel (`#asm-panel`) sizes the fence clearance, the bollards
  and the concrete pad (`_asmPadSection`: off is `sh.noPad`, a size typed is
  `sh.padCustom`, which `_asmReflowPad` then leaves alone); the place dialog
  asks the same before placing. The panel is placed by measuring CHROME over
  the canvas, never a layer (`_asmPlacePanel`: the live map measured as a
  toolbar put it off-screen), and is refilled after every undo and redo
  (`_asmPanelSync`, from the redo module's `paint()`). With no pad the
  battery is the handle that moves the whole assembly. A grid of units is
  spaced by the yard that is DRAWN, measured on a throwaway unit
  (`_doPlaceBesPadGrid`), never an estimate. Nothing downstream invents a
  slab: the structural pad detail (`_sPadDims`), the BOM's pad line and the
  render prompt (`siteFacts().bess`) read the drawn pads. Buildable Area's
  setback is typed and kept on the traced boundary (`buildSetbackFt`), a
  battery's yard is spent ground, and View › Parcel Lines' record can BE the
  boundary (`OmegaParcels.useAsBoundary()`: one polyline through the live
  map's projection, never the owner, never twice, "not a survey").
  `scripts/tests/tsitemapsiting.js`.
- Parcel layers: `omega-parcel-sources.js` is the ONE list of public county
  and state parcel services. The editor's View › Parcel Lines draws them on
  the map and `api/parcel.js` asks the same counties for a point; a county
  that moves its layer is fixed there, never pasted into a page
  (`scripts/tests/tparcellines.js`). Every other county comes from Regrid's
  tiles through `api/parcel-tiles.js` (REGRID_TOKEN with a Tileserver
  subscription; the token never reaches a browser, a monthly HMAC ticket
  does, so Vercel's edge caches one copy of a tile for everyone;
  `scripts/tests/tparceltiles.js`). Google's Maps API has no parcel layer.
- `npm run check:dashboard` renders the tenant dashboard (`index.html`) in
  Chromium, signed in, with the Firebase compat SDK replaced by
  `scripts/_lib/firebase-double.js` and four tenants from
  `scripts/_lib/dashboard-fixtures.js` (a new trial behind the terms modal, a
  paying legacy Standard tenant with a locked tile, a workspace awaiting
  approval, and a PACKAGED tenant on Lite alone whose `/api/package-access`
  answer is the real projection: Lite's tools open, every other tile
  locked, the starter set drawn from Lite), on a desktop and a 390px phone.
  `applyToolLocks` reads a present `toolAccess` array as the allowlist at
  any length (absent ≠ empty), which is how a package reaches the tiles.
  Phase 10B: the Account panel's Billing & plan has a packaged section
  (`renderPackagedBilling`: facts from `billing/current`, the priced figure
  and `invoices[]` from `GET /api/plan-change`, *I've paid* = reconcile-now)
  and **The Ladder** ("build your own experience and pay for what you need";
  each Omega Logic department its own opt-in): `OmegaPackageMenu.open(key,
  { view, onChanged })` is the ONE menu, handed the page's own package view
  where `OmegaCaps` is absent, and `OmegaTenant.refreshPackage()` re-asks
  the server after a change. A locked tile on a packaged workspace offers
  its module by name and price and opens the Ladder on it; a legacy tenant
  (no packaged record: NextNRG, prepaid) keeps the old request and sees no
  Ladder. **Your modules** (`renderModuleCards`, above My Applications) is
  one card per module: held ones Live in shelf order, bought-not-on ones
  named, up to three unheld rungs dashed with + Add opening the Ladder on
  them; the catalog and prices are the server's, never a second list.
  Scenarios lite-ladder, awaiting and legacy-enterprise hold it; their five
  screenshots are committed evidence, rewritten only by `--evidence` (a plain
  run writes nothing into the repo; `--shots DIR` puts every shot in DIR).
  The master console (`admin/admin-console.js`) reads a packaged tenant
  by its state machine: `_standing` has a key per state, plan and module
  keys become the price book's words from `GET /api/offerings`
  (`STATE.priceBook`, fetched at boot, never a copy), and Client Inventory
  carries the book above the legacy roster tiers
  (`scripts/tests/tadminstanding.js`). **ONE PAGE PER ACCOUNT**
  (2026-09-28, Tommy: "i should click an account and it opens a page for
  them so i can manage them and edit them and see if they paid and etc. and
  edit their account or remove it etc. other wise its so disorganized"):
  `/admin/account.html?org=` (`admin/account.js`) is where an account is
  managed, and every row on the console (Tenants, Pending signups, Access
  requests) links there; the console's inline Manage drawer
  (`openTenantDetail`) is gone. Its header answers what the account is,
  whether it is on and whether it has paid (standing); the Account card
  holds Approve / Suspend / Reactivate / Cancel (tenant-approve `reject`:
  status cancelled, hostname released, nothing deleted — `omega_orgs` is
  never deleted) and Message; the Payment card holds the packaged facts
  with *Look at the payment now* (`plan-change` reconcile-now, staff) or
  the legacy terms; the Package panel (`admin/package-panel.js`) is mounted
  on the page; the controls the drawer had (commercial terms, identity and
  branding, the relationship and shared projects, the dashboard profile,
  the people and their accounts, the Omega Logic bundle) moved there
  UNCHANGED, posting where they always did. What both pages read is
  `admin/admin-shared.js`, loaded before each (`ADMIN_EMAILS`/`accessFor`,
  `_standing`, `_tnStatusChip`, the book's words, `tenantAction`,
  `openBroadcast`, `_accountHref`, the signup in progress) — never a copy in
  a page. A domain with no record shows the SIGNUP IN PROGRESS: `POST
  /api/tenant-signup {action:'progress'}` keeps one `access_requests/{uid}`
  row per account from the moment it is made on `/start.html` (source
  `signup`, the stage, the system chosen so far PRICED BY THE SERVER, the
  email's verified state; identity from the token; an unverified address
  may report; a declined or approved row is never revived; a domain with a
  workspace records nothing) and marks it `converted` when the workspace is
  made, by Subscribe, the trial or the reviewed request. The console's
  Access requests card reads it as "in signup" with the stage and the
  system (`_reqSignupLine`), the account page opens it by domain with Set
  up (`/admin/?setup=<id>` fills the New tenant form) and Decline; login
  sends an unfinished signup back to `/start.html` (`inSignup`), and the
  dashboard's pending strip says *Finish your signup* with the way back
  instead of "with the ClearSky team" (`tpending.js`). Held by
  `scripts/render-admin-account.js` (in `check:pages`: the real page and the
  real console on the Firebase double, the real endpoints on the Firestore
  double) and `tadminstanding.js`. It fails on an error, an unanswered
  `/api/` call, a stray write, sideways scroll, or a lock overlay outside its
  tile. `check:pages` does not cover the dashboard; run this after any
  change to `index.html` or the runtime it loads. The double's own test is
  `scripts/tests/tfirebasedouble.js`; like the real SDK it hands back the
  existing app for a second `initializeApp` with the same options (it used
  to throw, which killed projects.html in every render check). The
  dashboard's click sweep clicks every control as four tenants, and
  `starter-remove` holds that Remove on a starter tile keeps the rest (the
  first pin change starts from the starter set, `_STARTER`).
- The sales agent's board is `GET /api/growth` (staff only, read-only;
  `api/_lib/growth.js` is the pure judgement, `scripts/tests/tgrowth.js`
  pins it). It knows stages and next actions, never prices or modules: the
  catalog and the price book are the packaging build's, in one place each.
  Design and rungs: `docs/SALES-AGENT.md`.
- Branding assets: OMEGA mark is white-on-transparent; verify on the navy
  topbar, never by opening the PNG directly.
- Staging: Vercel's own `*.vercel.app` preview URLs. They are on the
  `PREVIEW_SUFFIXES` allowlist in `omega-tenant.js` and they resolve.
  `staging.clearskyomega.com` and `next.clearskyomega.com` are on that
  same allowlist but have never had DNS records — they are reservations,
  not hosts, so do not send a tool or a teammate at either one. The public
  front door is `silmarillion.clearskyomega.com`. Tenant docs may carry
  `preview: true` to canary a build.
