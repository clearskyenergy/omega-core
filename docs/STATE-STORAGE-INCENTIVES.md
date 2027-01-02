# What a state pays a battery

2027-01-01, Thomas: "get it done, and you should be focused on the Garden State
... Energy Program and new jersey state incentives for their bess".

`api/_lib/state-storage.js` is the ONE record of New Jersey's storage money and
the ONE judge of whether a given battery gets it (pure, server only). Nothing
else carries one of its figures, and a state with no record there gets `null`.

## New Jersey, as read on 1 January 2027

| Programme | Where it stands | Who it is for | What it pays |
|---|---|---|---|
| Garden State Energy Storage Program, Block 1 (the Board calls it PowerUp NJ) | Approved 12 November 2026, **not open yet** | A battery behind the meter of a customer under 500 kW of peak load share, in PSE&G, JCP&L, Atlantic City Electric or Rockland territory | Up to $200 per kW a year for 10 years (new), $100 (existing), on performance |
| The same order's virtual power plant program (the VPP Interim Program) | Approved 12 November 2026, **not open yet**; each utility files its rate and its customers by 12 February 2027 | A whole site that drops load when called, 1 October 2027 to 30 September 2029. Larger businesses may take part. A battery joins only as part of a site an aggregator enrolls, and not while it is in Block 1 | The Board asked for pay in line with the storage payment, $100 to $200 per kW; no rate is filed |
| The same programme, Phase 1 | Awarded out: 1,165 MW against a 1,000 MW target | 5 MW or more on PJM's transmission system | Fixed yearly payments for 15 years, by bid |
| Assembly bill A1072 | **Not law.** Passed the Assembly 30 June 2026; in a Senate committee since 28 September 2026 | Would add front-of-the-meter and larger customers | Nothing today |
| Garden State C-PACE | Open | Commercial property in a municipality that opted in; the battery must store renewable energy or serve EV chargers | A loan repaid through an assessment |
| Property tax exemption | In law | Equipment that produces renewable energy on site; a battery alone is not clearly covered | The added value is exempt: ask the assessor |
| Competitive Solar Incentive, paired storage | By solicitation | Storage built with a grid-supply solar farm | A bid price |

Each row in the file carries its document and the date it was read. The 500 kW
line comes from the supply auction: Block 1 takes customers eligible for
BGS-RSCP, and customers at or over 500 kW are not.

**Why larger hosts are left out.** The limit is on the customer's load, not on
the battery. Board staff's reason is that large commercial and industrial
customers already pay peak-based charges on their bills, so a battery that runs
at the peak hours pays them without a program. The judge says that
(`overLine`, `ownBill`), sends the reader to the bills and interval data, and
prices nothing for it.

## The rules

- **Counted only when it is settled.** The battery's side of the meter, the
  host's peak load and the utility decide it. With all three on file and a fit,
  the payment is a stream in the value stack. With one missing it is said, with
  the amount and what is still needed, and added to nothing.
- **Never beside PJM.** The order bars a battery from being paid by PJM or a
  demand response programme for the same service, so PJM capacity leaves the
  stack when Block 1 is in it.
- **Scored on the lowest hour.** An event runs up to three hours, so a two-hour
  battery is paid on about 60% of its kW. 90% of nameplate kWh is taken as
  usable and 90% as planning performance, the simulator's own figures.
- **Capped at the host's peak.** A bigger battery exports the rest, which needs
  the utility's permission, so it is counted on the host's peak until then.
- **Ten years.** The payback stops counting the payment after its term.
- **Front of the meter gets nothing today**, and no demand charge is avoided
  there either.

## Where it shows

Site Finder's card asks the two questions (kept with the site as `hookup`), the
price answers (`financial.programs`), both studies carry a *New Jersey storage
incentives* page, the Feasibility 1 deck carries the slide with the published
rate and no figure for the site, the three gates carry the judgement and its
references, and `vpp-sim.js` has the programme as a row built from the record.

`apartment-bess.html`, `fleet-simulator-3d.html` and `valuestack.html` each
carried a one-time New Jersey rebate of $180 to $200 per kWh. No such rebate
exists; they now show the yearly payment. `scripts/tests/tstatestorage.js`
holds all of it.

## To watch

- The four utilities' filings, due 12 February 2027. Enrolment opens within 60
  days of the Board approving each one, first come, first served. A filing may
  set terms the order does not, such as a cap on size.
- A1072 in the Senate. If it is signed, its rates still come from a Board order.
- Not read: the list of municipalities that opted in to C-PACE (the Authority's
  page refuses automated reads), and how sales tax applies to storage.
