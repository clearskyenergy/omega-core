# Site Finder — the phone app

© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

`/sitefinder-app` is the site finder's sales process on a phone, installable
from the home screen the way the SkyFund app is: manifest and service worker
beside the page, Vercel rewrites `/sitefinder-app` and `/sitefinder-app/(.*)`
onto this folder, `Service-Worker-Allowed: /sitefinder-app` on `sw.js`.

On an iPhone: open it in Safari, Share → Add to Home Screen. On Android or
desktop Chrome: the Install button on the Account page, or the browser's
install icon.

**Everything here is real.** It signs in with the same Firebase account, in
the same workspace (the email domain, `?org=` as a staff preview), and calls
the same endpoints as `clearsky-sitefinder.html`:

| Screen | What it does | Where it comes from |
|---|---|---|
| Find | Search the listing catalogue, or **Near me** / **Search this map**; listings sorted by available kW on the serving circuit, scored and sized | `/api/site-catalog`, `omega-comed-layers.js` (layer 75, 46 m rule), `omega-hosting-layers.js` + `/api/hosting-layer` (the other utilities' published maps, same Capacity switch), `/api/site-score` |
| Site | The property facts (asking, NOI, tenant, lease expiry, brokers; "pending API integration" where Crexi keeps the data), the battery fit (one unit of the closest product), the host lease offer with the printed proposal, the call sheet, star | `omega-bess-catalog.js`, `/api/site-lease`, `omega-site-lease.js`, `omega-site-saves.js` |
| Saved | The team's saved sites with the last call | `omega-site-saves.js` |
| Account | Workspace, install, the desktop tool, sign out | |

**Every listing set.** A workspace holds its listings as sets (a state of a
network each). The app reads all of them, as the desktop tool does: the map
draws every listing as a dot (`pins`), a search, Near me and Search this map
ask every set and read as one list, and a listing outside ComEd is read from
its own utility when it opens (`circuit`). It once asked only for the first
set, so it showed Cook County and nothing else.

**ComEd's battery map** (2026-12-31): the desktop's four views (townships,
sections, feeders over 1,000 kW, every feeder in view) as switches under the map,
off until asked for and remembered on the phone (`sfapp.battery`). A tapped shape
opens ComEd's record in a sheet; *Check this spot* reads the point as a looked-up
address is read. Capacity steps aside while a view is on (the two colour keys
disagree) and comes back after. A tap on a listing's dot is the listing's.

Nothing is copied from the desktop tool: every shared file loads from the
root by absolute path. Holds and the cost estimator stay on the desktop.

Test: `SITEFINDER_BROWSER=bundled node scripts/test-sitefinder-app.js` (or
with the Chrome channel and the optional Playwright install in
`scripts/site-agent`).

**An address anywhere** (2026-12-31): the search box reads ComEd's layer where it
reaches, and otherwise asks the utility that serves the point through the same
`/api/site-catalog` `circuit` door a listing uses, by `lat`/`lng`. Nothing is
kept for a bare point. With no figure, the card prints the door's own sentence
(whose wire it is and what that utility publishes).
