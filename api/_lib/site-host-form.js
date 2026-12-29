/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * site-host-form.js — the standard Site Host Agreement, as DATA.
 *
 * The wording of every clause is the form's own, carried over by a script
 * from the agreement text and never retyped: the title, the cover table, the
 * recitals, Sections 1 to 24 with their clause letters, the notices and
 * signature blocks and Exhibits A to D. What a script changed, and only that:
 *
 *   {{dev.name}} {{dev.short}} ...   the developer, who is the WORKSPACE that
 *                                    sends the agreement. No company, person,
 *                                    address or figure of any workspace is in
 *                                    this file; {{DEV.NAME}} and {{DEV.SHORT}}
 *                                    are the same two in capitals.
 *   {{key}}                          a named blank: the form's [●].
 *   {{key|[prompt]}}                 a blank that prints the form's own
 *                                    bracketed prompt until it is filled.
 *   {{x:key}}                        a tick box.
 *   {{#benchmark}} ... {{/benchmark}} the developer's rent benchmark, printed
 *                                    only when the workspace states one.
 *   {{line}}                         a line left to be completed by hand
 *                                    (Exhibit C: bank details are never
 *                                    collected or stored here).
 *
 * api/_lib/site-host-agreement.js is the one reader. Change a clause for one
 * agreement there (an override on the record), never here.
 */
'use strict';

module.exports = {
 "version": "sha-form/1",
 "title": "SITE HOST AGREEMENT",
 "subtitle": "Modular Battery Energy Storage System (BESS) & Optional Modular Compute Deployment",
 "running": "SITE HOST AGREEMENT  |  MODULAR BESS & COMPUTE",
 "cover": [
  {
   "label": "Effective Date:",
   "text": "{{effectiveDate}}"
  },
  {
   "label": "Site Host (Legal Name & Entity):",
   "text": "{{host.name}}"
  },
  {
   "label": "Property Address & Parcel ID (APN):",
   "text": "{{property.address}}, {{property.cityStateZip}}  |  APN: {{property.apn}}"
  },
  {
   "label": "Deployment Configuration:",
   "text": "{{x:config.ftm}} Front-of-the-Meter (FTM/FOM)    {{x:config.btm}} Behind-the-Meter (BTM)    {{x:config.compute}} Optional Modular Compute Co-Location"
  },
  {
   "label": "Term Structure Election:",
   "text": "{{x:term.opt1}} Option 1: 15-Year Initial Term + 5-Year Extension    {{x:term.opt2}} Option 2: 20-Year Term (Yrs 1–10 Locked; Yrs 11–20 Performance-Linked)"
  },
  {
   "label": "Site Host Capital Contribution:",
   "text": "$0 Out-of-Pocket  ({{dev.short}} funds 100% of equipment, engineering, permitting, interconnection, O&M, and removal)"
  },
  {
   "label": "Independent Legal Review:",
   "text": "{{dev.short}} covers reasonable, documented independent legal review of this Agreement (up to ${{legal.cap}}, per Section 4(f))"
  },
  {
   "label": "Developer / Operator:",
   "text": "{{dev.name}} (\"{{dev.short}}\")  |  Attn: {{dev.attn}}  |  {{dev.email}}  |  {{dev.phone}}"
  }
 ],
 "opening": {
  "id": "open",
  "lead": "",
  "text": "This Site Host Agreement (this \"Agreement\") is entered into as of the Effective Date set forth above by and between {{dev.name}}, a {{dev.entityState|[State]}} {{dev.entityType|[limited liability company / corporation]}} (\"{{dev.short}}\"), and the Site Host identified above (\"Site Host\"). {{dev.short}} and Site Host may be referred to herein individually as a \"Party\" and collectively as the \"Parties.\""
 },
 "recitals": {
  "title": "RECITALS",
  "items": [
   {
    "id": "r1",
    "lead": "WHEREAS, ",
    "text": "{{dev.short}} develops, finances, installs, owns, and operates commercial and industrial modular Battery Energy Storage Systems (\"Modular BESS\") configured for Behind-the-Meter (\"BTM\") and/or Front-of-the-Meter (\"FTM\" or \"FOM\") grid interconnection, and, where applicable and mutually approved, co-located modular containerized compute infrastructure (\"Modular Compute\"); and"
   },
   {
    "id": "r2",
    "lead": "WHEREAS, ",
    "text": "{{dev.short}} has access to private project capital, utility programs, and energy-market revenues to fund 100% of the development, engineering, permitting, interconnection, installation, operation, maintenance, and decommissioning of the System at zero ($0) out-of-pocket capital cost to Site Host; and"
   },
   {
    "id": "r3",
    "lead": "WHEREAS, ",
    "text": "Site Host owns or controls certain real property located at the Property Address identified above (the \"Property\") and desires to grant {{dev.short}} the right to construct, interconnect, operate, maintain, and, as applicable, expand or repower the System on a designated portion of the Property (the \"Project Site\"); and"
   },
   {
    "id": "r4",
    "lead": "WHEREAS, ",
    "text": "the Parties recognize that the electrical capacity, utility infrastructure, fiber connectivity, physical footprint, and other attributes of the Property may support both Modular BESS and optional Modular Compute or other mutually agreed commercial energy infrastructure during the Term; and"
   },
   {
    "id": "r5",
    "lead": "WHEREAS, ",
    "text": "{{dev.short}} desires to compensate Site Host for use of the Project Site through an annual lump-sum ground lease payment (for FTM/FOM deployments) or BTM host compensation/energy-savings structure (for BTM deployments), together with incremental compensation for any approved Modular Compute deployment, and to cover reasonable independent legal review of this Agreement, as more fully set forth herein;"
   },
   {
    "id": "r6",
    "lead": "NOW, THEREFORE, ",
    "text": "in consideration of the mutual covenants and promises set forth herein, and for other good and valuable consideration, the receipt and adequacy of which are hereby acknowledged, {{dev.short}} and Site Host agree as follows:"
   }
  ]
 },
 "sections": [
  {
   "n": 1,
   "title": "RECITALS",
   "clauses": [
    {
     "id": "1",
     "lead": "",
     "text": "The Parties agree that the foregoing Recitals are true, correct, and accurate and are incorporated into and made a substantive part of this Agreement."
    }
   ]
  },
  {
   "n": 2,
   "title": "DEFINITIONS",
   "clauses": [
    {
     "id": "2",
     "lead": "",
     "text": "For purposes of this Agreement, the following capitalized terms shall have the meanings set forth below:"
    },
    {
     "id": "2d1",
     "lead": "\"Additional Infrastructure\" ",
     "text": "has the meaning set forth in Section 8(a) and includes any mutually approved Modular Compute, solar energy systems, utility upgrades, or Future Infrastructure installed at or serving the Project Site."
    },
    {
     "id": "2d2",
     "lead": "\"Behind-the-Meter\" or \"BTM\" ",
     "text": "means a Modular BESS configuration interconnected on Site Host's side of the utility revenue meter to provide peak shaving, demand-charge management, energy arbitrage, backup resilience, or behind-the-meter power optimization for the Property."
    },
    {
     "id": "2d3",
     "lead": "\"Commercial Operation Date\" or \"COD\" ",
     "text": "(also referred to as the \"Commencement Date\") means the date on which the initial Modular BESS installed at the Project Site has achieved mechanical completion, received Permission to Operate (\"PTO\") from the applicable electric utility, and commenced commercial operation."
    },
    {
     "id": "2d4",
     "lead": "\"Environmental Credits\" ",
     "text": "means any renewable energy credits, renewable energy certificates, capacity attributes, grid-services attributes, carbon credits, emissions reduction credits, federal or state investment or production tax credits (including under Internal Revenue Code Sections 48 and 48E), allowances, offsets, or similar environmental or tax benefits now existing or subsequently created by applicable law, tariff, or regulation."
    },
    {
     "id": "2d5",
     "lead": "\"Extraordinary Vandalism Incident\" ",
     "text": "means (i) three (3) or more intentional Vandalism Incidents occurring within any rolling twelve (12)-month period, or (ii) a Vandalism Incident resulting in damage that is commercially impracticable to repair or that permanently prevents safe operation of the affected System."
    },
    {
     "id": "2d6",
     "lead": "\"Front-of-the-Meter\" or \"FTM\" (also \"FOM\") ",
     "text": "means a Modular BESS configuration interconnected directly to the local electric utility's distribution or transmission network on the utility side of the meter to participate in wholesale energy, capacity, ancillary services, or utility distribution/virtual power plant programs."
    },
    {
     "id": "2d7",
     "lead": "\"Future Infrastructure\" ",
     "text": "means any energy, grid, utility, telecommunications, or other commercial infrastructure not specifically described as Modular BESS or Modular Compute that {{dev.short}} may propose for installation at the Project Site pursuant to a written agreement or amendment executed by both Parties."
    },
    {
     "id": "2d8",
     "lead": "\"Modular BESS\" ",
     "text": "means one or more modular, containerized, or skid-mounted battery energy storage systems and all related battery enclosures, inverters, power conversion systems, transformers, switchgear, thermal management and fire-suppression systems, metering, telemetry, control systems, communications equipment, concrete pads, security fencing, and associated electrical infrastructure installed at the Project Site in either a BTM or FTM/FOM configuration."
    },
    {
     "id": "2d9",
     "lead": "\"Modular Compute\" ",
     "text": "means any modular or containerized compute infrastructure, edge data center modules, high-density server enclosures, fiber optic facilities, telecommunications and networking equipment, power distribution units, cooling systems, and related support infrastructure installed at or serving the Project Site, whether paired with site power and/or Modular BESS or operated independently, when elected in Exhibit A/B or approved in writing pursuant to Section 8."
    },
    {
     "id": "2d10",
     "lead": "\"Project Site\" ",
     "text": "means the specific portion of the Property (identified by square footage and site plan in Exhibit B) designated for the installation, operation, maintenance, security, and access of the System."
    },
    {
     "id": "2d11",
     "lead": "\"System\" ",
     "text": "means, collectively, the Modular BESS and, to the extent elected in Exhibit A/B or subsequently approved in writing under Section 8, any Modular Compute and Additional Infrastructure installed, owned, or operated by {{dev.short}} at the Project Site."
    }
   ]
  },
  {
   "n": 3,
   "title": "PROJECT AND GRANT OF RIGHTS",
   "clauses": [
    {
     "id": "3a",
     "lead": "3(a) Grant of Site Rights. ",
     "text": "Site Host hereby grants to {{dev.short}}, during the Term, the exclusive right to occupy, improve, and operate the designated Project Site footprint, together with the non-exclusive right to access and use applicable roadways, driveways, utility corridors, and staging areas on the Property as reasonably necessary for the purposes described in this Agreement.",
     "ref": "3(a)"
    },
    {
     "id": "3b",
     "lead": "3(b) Installation and Operation Rights. ",
     "text": "{{dev.short}} shall have the right to evaluate, engineer, design, permit, interconnect, construct, retrofit, upgrade, install, own, operate, maintain, repair, replace, repower, expand (subject to Section 8(e)), modify, and remove Modular BESS (BTM or FTM/FOM), approved Modular Compute, and other approved Future Infrastructure at the Project Site.",
     "ref": "3(b)"
    },
    {
     "id": "3c",
     "lead": "3(c) Access Rights. ",
     "text": "Site Host grants {{dev.short}} and its employees, contractors, consultants, engineers, utility personnel, equipment suppliers, emergency responders, and authorized representatives twenty-four (24) hour, seven (7) day per week reasonable access to the Project Site as necessary to perform Installation Activities, conduct maintenance, respond to alarms or emergencies, and exercise its rights under this Agreement.",
     "ref": "3(c)"
    },
    {
     "id": "3d",
     "lead": "3(d) Utility and Telecommunications Rights. ",
     "text": "Site Host grants {{dev.short}} the right to install, operate, maintain, repair, replace, and remove utility lines, underground or overhead conduits, revenue and sub-meters, pad-mounted transformers, switchgear, fiber optic lines, telecommunications equipment, and related electrical and communications infrastructure across the Property as reasonably necessary to support the Modular BESS, Modular Compute, and any approved Future Infrastructure.",
     "ref": "3(d)"
    },
    {
     "id": "3e",
     "lead": "3(e) Easements and Cooperation. ",
     "text": "Site Host agrees to execute utility easements, access easements, licenses, permits, landlord consents, interconnection applications, or other documents reasonably requested by {{dev.short}} or any applicable electric utility, telecommunications carrier, or permitting authority to facilitate the interconnection, installation, operation, maintenance, financing, or removal of the System contemplated by this Agreement.",
     "ref": "3(e)"
    },
    {
     "id": "3f",
     "lead": "3(f) Site Security and Controlled Industrial Access. ",
     "text": "Site Host acknowledges that the Modular BESS and any Modular Compute are industrial energy and computing assets not open to the general public. {{dev.short}} shall have the right to install perimeter security fencing, lockable enclosures, bollards, access controls, and remote security monitoring around the Project Site at {{dev.short}}'s sole expense, and Site Host shall cooperate to maintain restricted access limited to authorized {{dev.short}} personnel, utility representatives, and emergency responders.",
     "ref": "3(f)"
    },
    {
     "id": "3g",
     "lead": "3(g) Reservation of Ownership. ",
     "text": "Nothing in this Agreement shall transfer title or ownership of any Modular BESS, Modular Compute, Additional Infrastructure, or related equipment installed by {{dev.short}}, all of which shall remain the sole personal property of {{dev.short}} (or its financing affiliates) at all times and shall not be deemed a fixture or part of Site Host's real estate unless otherwise expressly agreed in writing.",
     "ref": "3(g)"
    }
   ]
  },
  {
   "n": 4,
   "title": "{{DEV.SHORT}}'S GENERAL OBLIGATIONS FOR THE SYSTEM AND SERVICES",
   "clauses": [
    {
     "id": "4",
     "lead": "",
     "text": "{{dev.short}} shall provide the following equipment, services, and financial commitments at {{dev.short}}'s sole cost and expense, with zero ($0) out-of-pocket capital cost to Site Host:"
    },
    {
     "id": "4a",
     "lead": "4(a) System Procurement and Provision. ",
     "text": "Procurement and provision of the Modular BESS (configured as FTM/FOM or BTM as designated in Exhibit B) and, if elected in Exhibit A/B, Modular Compute units, together with all related inverters, transformers, switchgear, thermal/fire-safety systems, enclosures, software, telemetry, and balance-of-plant infrastructure necessary for safe installation, interconnection, operation, and maintenance. The System installed at the Project Site shall conform substantially to the specifications set forth in Exhibit A.",
     "ref": "4(a)"
    },
    {
     "id": "4b",
     "lead": "4(b) Site Preparation, Safety Compliance, and Installation. ",
     "text": "Preparation of the Project Site and installation of the System at the location(s) approved by Site Host in Exhibit B, performed by qualified and licensed contractors in full compliance with applicable local, state, and federal codes, utility interconnection tariffs, permitting and inspection requirements, and applicable energy storage safety standards (including NFPA 855, UL 9540, and UL 9540A, as applicable). To initiate utility interconnection studies, permitting, or program reservations, {{dev.short}} and Site Host may mutually agree to execute this Agreement with preliminary details in Exhibit B and finalize the exact Project Site footprint, civil layout, and commercial schedule by mutual written addendum to Exhibit B upon completion of {{dev.short}}'s engineering and utility feasibility review.",
     "ref": "4(b)"
    },
    {
     "id": "4c",
     "lead": "4(c) Full Cost Responsibility. ",
     "text": "Payment of one hundred percent (100%) of all costs of {{dev.short}}'s engineers, contractors, consultants, permitting authorities, and utility interconnection upgrades associated with the delivery, civil site preparation, installation, testing, and commissioning of the System at the Project Site.",
     "ref": "4(c)"
    },
    {
     "id": "4d",
     "lead": "4(d) Grid Integration, Metering, and Telemetry. ",
     "text": "Design, installation, wiring, interconnection, and integration of the Modular BESS (and, if applicable, Modular Compute), utility revenue meters and/or revenue-grade sub-meters, and supervisory control and telemetry systems into the local electric utility grid or Site Host electrical service (for BTM deployments) in accordance with utility requirements.",
     "ref": "4(d)"
    },
    {
     "id": "4e",
     "lead": "4(e) Ongoing Operations, Maintenance, and Insurance. ",
     "text": "Ongoing twenty-four (24) hour remote monitoring, preventive and corrective maintenance, repairs, commercial general liability and property insurance coverage for the System, and end-of-term decommissioning and removal of the System at {{dev.short}}'s sole expense.",
     "ref": "4(e)"
    },
    {
     "id": "4f",
     "lead": "4(f) Independent Legal Review Coverage. ",
     "text": "{{dev.short}} shall reimburse Site Host for reasonable, documented attorneys' fees incurred by Site Host for independent legal counsel review of this Agreement, up to the cap specified in Exhibit B (or ${{legal.cap}} if not otherwise specified), payable within thirty (30) days following mutual execution of this Agreement and {{dev.short}}'s receipt of a standard itemized legal invoice.",
     "ref": "4(f)"
    }
   ]
  },
  {
   "n": 5,
   "title": "SITE HOST GENERAL OBLIGATIONS",
   "clauses": [
    {
     "id": "5",
     "lead": "",
     "text": "Site Host shall undertake the following obligations at Site Host's sole expense (provided that nothing in this Section 5 shall require Site Host to make any capital expenditure toward the System):"
    },
    {
     "id": "5a",
     "lead": "5(a) Access Restriction and Non-Interference. ",
     "text": "Will not knowingly allow the System to be, and will take reasonable steps to prevent the System from being, opened, accessed, tampered with, modified, or repaired by anyone other than {{dev.short}}, its licensed contractors, utility personnel, or emergency responders.",
     "ref": "5(a)"
    },
    {
     "id": "5b",
     "lead": "5(b) No Encumbrance. ",
     "text": "Will not sell, alienate, hypothecate, transfer, assign, lien, encumber, or otherwise pledge the System or any component thereof, and shall reasonably cooperate with {{dev.short}} (at {{dev.short}}'s expense) in executing customary precautionary UCC-1 financing statements, landlord waivers, or lender non-disturbance acknowledgments confirming {{dev.short}}'s sole ownership of the System.",
     "ref": "5(b)"
    },
    {
     "id": "5c",
     "lead": "5(c) Protection Against Damage. ",
     "text": "Use commercially reasonable efforts to prevent damage, unauthorized entry, and vandalism to the System and notify {{dev.short}} promptly upon becoming aware of any security incident, hazard, or damage affecting the Project Site.",
     "ref": "5(c)"
    },
    {
     "id": "5d",
     "lead": "5(d) No Reverse Engineering or Relocation. ",
     "text": "Will not, and will not permit any third party to, open, move, relocate, modify, reverse engineer, or disassemble the whole or any part of the System without {{dev.short}}'s prior written consent.",
     "ref": "5(d)"
    },
    {
     "id": "5e",
     "lead": "5(e) No Uninstallation. ",
     "text": "Will not, and will not permit any third party to, disconnect, shut down (except in an immediate life-safety emergency via the designated emergency disconnect), or uninstall the System.",
     "ref": "5(e)"
    },
    {
     "id": "5f",
     "lead": "5(f) Property Maintenance and Clear Access. ",
     "text": "Cause the portions of the Property surrounding the Project Site and access routes leading thereto to be maintained in a clean, safe, unobstructed, and orderly condition, utilizing at least the same standard of care applied to other areas of the Property under Site Host's control.",
     "ref": "5(f)"
    },
    {
     "id": "5g",
     "lead": "5(g) Assignment of Incentives, Tax Credits, and Program Funding. ",
     "text": "Assign to {{dev.short}} all right, title, and interest in and to all rebates, grants, subsidies, tax credits, capacity payments, utility distribution incentives, or other funding or revenue streams attributable to the System or activities under this Agreement. This includes, without limitation: (i) rebates or payments based in whole or in part on the cost, power rating (MW), or energy capacity (MWh) of the Modular BESS or Modular Compute; (ii) performance-based incentives, grid-services payments, or virtual power plant revenues; (iii) federal, state, or local tax credits (including Investment Tax Credits), grants, or depreciation benefits; and (iv) any other attributes, commodities, revenue streams, or payments under any present or future law, tariff, or program, whether paid by a utility, independent system operator (ISO/RTO), private entity, or governmental authority.",
     "ref": "5(g)"
    },
    {
     "id": "5h",
     "lead": "5(h) Assignment of Environmental Credits. ",
     "text": "Assign to {{dev.short}} all right, title, and interest in and to all Environmental Credits relating to the System and/or this Agreement, including renewable energy credits, capacity certificates, carbon credits, emissions allowances, and associated reporting rights, in accordance with Section 10.",
     "ref": "5(h)"
    },
    {
     "id": "5i",
     "lead": "5(i) Demand Response and Grid Services Enrollment. ",
     "text": "Assign to {{dev.short}} all right, title, and interest in and to the enrollment of the System into any utility demand response, distributed energy resource (DER), capacity, or wholesale grid-services program and all economic benefits arising therefrom. If any such program credits Site Host's utility bill directly, such bill credits shall first offset any electricity costs reimbursable by {{dev.short}} under Section 7(e) or Section 12, and any excess credit attributable solely to {{dev.short}}'s System (excluding any BTM savings share expressly allocated to Site Host under Exhibit B) shall be remitted to {{dev.short}} within thirty (30) days of {{dev.short}}'s written accounting request.",
     "ref": "5(i)"
    },
    {
     "id": "5j",
     "lead": "5(j) Utility Easement Execution. ",
     "text": "If the electric utility or telecommunications provider requires Site Host to execute an easement to serve the Project Site, Site Host shall promptly execute the Easement Agreement, substantially in the form attached hereto as Exhibit D, upon request by {{dev.short}} or the applicable utility provider. If Site Host fails or refuses to promptly execute and return such Easement Agreement after reasonable review, and such failure or refusal blocks or precludes completion of the System installation after {{dev.short}} has expended development or construction funds, Site Host shall reimburse {{dev.short}} for {{dev.short}}'s reasonable, documented third-party engineering, permitting, and site-preparation costs incurred in connection with the Project Site.",
     "ref": "5(j)"
    },
    {
     "id": "5k",
     "lead": "5(k) Development and Interconnection Cooperation. ",
     "text": "Cooperate reasonably and communicate promptly with {{dev.short}} during site due diligence, engineering, permitting, utility interconnection, and construction. Site Host acknowledges that {{dev.short}} expends substantial resources to evaluate the Property, complete interconnection studies, and finance the System, and that completion timelines depend in part on third-party electric utilities, local permitting authorities, and equipment supply chains outside {{dev.short}}'s sole control.",
     "ref": "5(k)"
    },
    {
     "id": "5l",
     "lead": "5(l) Notice of Sale or Transfer of Property. ",
     "text": "Provide {{dev.short}} with prompt written notice (at least thirty (30) days prior to closing, where practicable) of any pending sale, conveyance, or transfer of the Property, including current contact information of the prospective buyer or transferee, and ensure that the transferee acknowledges that this Agreement remains binding upon successors in title pursuant to Section 23.",
     "ref": "5(l)"
    },
    {
     "id": "5m",
     "lead": "5(m) Cooperation on Modular Compute and Site Feasibility. ",
     "text": "Reasonably cooperate with {{dev.short}} in evaluating the feasibility of Modular BESS and optional Modular Compute at the Project Site, including providing reasonable access and available Property records regarding zoning, land-use restrictions, existing electrical service, transformer capacity, fiber optic availability, telecommunications conduits, and recorded easements.",
     "ref": "5(m)"
    }
   ]
  },
  {
   "n": 6,
   "title": "LIMITATIONS ON USE OF PROJECT SITE",
   "clauses": [
    {
     "id": "6",
     "lead": "",
     "text": "The Project Site shall be used solely for the installation, interconnection, operation, maintenance, monitoring, and, as applicable, expansion or repowering of the Modular BESS (in BTM or FTM/FOM configuration), approved Modular Compute, and approved Additional Infrastructure, together with necessary utility, fiber, and security improvements. Site Host shall not erect any structure, store materials, park vehicles, or conduct operations within or immediately adjacent to the Project Site that obstruct {{dev.short}}'s access, violate required electrical or fire-code clearances (including NFPA 855 setbacks), or interfere with System airflow, cooling, or utility service."
    }
   ]
  },
  {
   "n": 7,
   "title": "SITE HOST COMPENSATION, GROUND LEASE, AND ELECTRICITY COSTS",
   "clauses": [
    {
     "id": "7a",
     "lead": "7(a) Compensation Structure Overview. ",
     "text": "In consideration for the Site Host's grant of rights to the Project Site under this Agreement, {{dev.short}} shall compensate Site Host pursuant to the commercial structure elected in Exhibit B (FTM/FOM Annual Ground Lease under Section 7(b) and/or BTM Host Compensation under Section 7(c), plus any applicable Modular Compute co-location compensation under Section 7(d)), with zero ($0) out-of-pocket capital expenditure required from Site Host.",
     "ref": "7(a)"
    },
    {
     "id": "7b",
     "lead": "7(b) Option A — Front-of-the-Meter (FTM/FOM) Annual Ground Lease. ",
     "text": "For FTM/FOM Modular BESS deployments, {{dev.short}} shall pay Site Host an annual lump-sum ground lease payment calculated on the designated Project Site square footage ({{#benchmark}}{{dev.short}}'s standard market benchmark averages ${{benchmark.low}} to ${{benchmark.high}} per square foot per year, with {{/benchmark}}the exact negotiated rate of ${{rent.rate}} per square foot multiplied by {{site.sqft}} square feet, totaling ${{rent.annual}} per year, set forth in Exhibit B, the \"Base Annual Rent\"). If the Parties elect Option 1 (15 + 5 Year Term) under Section 14(a), the Base Annual Rent shall apply during the Initial Term subject to any annual escalation rate ({{rent.escalationPct}}%) specified in Exhibit B. If the Parties elect Option 2 (20-Year Split Term) under Section 14(a), the Base Annual Rent shall remain fixed and locked for Contract Years 1 through 10, and for Contract Years 11 through 20 the annual compensation shall adjust to the performance-linked revenue or market-adjusted structure set forth in Exhibit B.",
     "ref": "7(b)"
    },
    {
     "id": "7c",
     "lead": "7(c) Option B — Behind-the-Meter (BTM) Host Compensation and Energy Savings. ",
     "text": "For BTM Modular BESS deployments, Site Host shall receive the fixed annual host fee (${{btm.fee}} per year) and/or the shared percentage ({{btm.sharePct}}%) of verified net utility demand-charge reductions and energy-bill savings delivered by the Modular BESS, as expressly specified in Exhibit B. {{dev.short}} shall retain all wholesale, capacity, grid-services, tax-credit, and ancillary revenues unless otherwise specified in Exhibit B.",
     "ref": "7(c)"
    },
    {
     "id": "7d",
     "lead": "7(d) Optional Modular Compute Co-Location Compensation. ",
     "text": "Where Modular Compute is deployed at the Project Site (either as part of the initial System or added subsequently under Section 8), {{dev.short}} shall pay Site Host the incremental annual ground lease fee (${{compute.fee}} per year or ${{compute.rate}} per square foot) or power-hosting fee specified in Exhibit B or the applicable written amendment.",
     "ref": "7(d)"
    },
    {
     "id": "7e",
     "lead": "7(e) Utility Metering and Electricity Cost Reimbursement. ",
     "text": "{{dev.short}} shall have the right, at its sole option and expense, to install and own a dedicated utility revenue meter and utility service account serving the System (standard for FTM/FOM Modular BESS and Modular Compute). Where the System is interconnected on Site Host's existing electrical meter (such as a BTM installation or where a separate utility meter is impractical), Site Host shall provide {{dev.short}} with monthly electronic copies of (or read-only portal access to) the applicable utility bills. {{dev.short}} shall reimburse Site Host for one hundred percent (100%) of any net incremental electricity charges directly attributable to System operation (excluding Site Host's baseline facility load and net of BTM bill reductions), substantiated by utility bills and {{dev.short}}'s revenue-grade sub-meter data. If Site Host does not furnish utility bills within sixty (60) days of request, {{dev.short}} may provisionally calculate reimbursement from its revenue-grade sub-meter telemetry and applicable utility tariff rates, subject to a 12-month true-up upon receipt of actual utility bills.",
     "ref": "7(e)"
    },
    {
     "id": "7f",
     "lead": "7(f) Payment Timing, Annual Accounting, and ACH Direct Deposit. ",
     "text": "Annual lump-sum ground lease payments under Section 7(b) (and any fixed annual fees under Sections 7(c) or 7(d)) shall be remitted within thirty (30) days following the Commercial Operation Date and within thirty (30) days following each subsequent anniversary of the COD during the Term. Any periodic BTM savings distributions or electricity reimbursements shall be settled on the cadence specified in Exhibit B (quarterly or annually). {{dev.short}} shall provide Site Host an annual accounting statement within forty-five (45) days following the close of each Contract Year detailing lease payments, any performance-linked Year 11–20 adjustments, and any electricity reimbursements. All payments shall be remitted via ACH direct deposit using the banking details provided by Site Host in Exhibit C.",
     "ref": "7(f)"
    }
   ]
  },
  {
   "n": 8,
   "title": "MODULAR COMPUTE, SOLAR, AND ADDITIONAL INFRASTRUCTURE",
   "clauses": [
    {
     "id": "8a",
     "lead": "8(a) Additional Infrastructure Rights. ",
     "text": "In addition to the initial Modular BESS, {{dev.short}} may evaluate and propose the development of additional commercial energy and digital infrastructure at or serving the Project Site, including, without limitation, Modular Compute, expanded energy storage capacity, on-site solar generation, utility substation or feeder upgrades, telecommunications/fiber facilities, and associated support systems (collectively, \"Additional Infrastructure\"). {{dev.short}} may conduct surveys, engineering assessments, utility interconnection studies, fiber evaluations, and zoning reviews in connection with potential Additional Infrastructure.",
     "ref": "8(a)"
    },
    {
     "id": "8b",
     "lead": "8(b) Modular BESS Expansion and Repowering. ",
     "text": "Subject to Section 8(e), {{dev.short}} shall have the right, at its sole cost and expense, to expand, augment, or repower the Modular BESS at the Project Site to maintain or increase power (MW) or energy storage (MWh) capacity over the Term.",
     "ref": "8(b)"
    },
    {
     "id": "8c",
     "lead": "8(c) Modular Compute and Edge Data Infrastructure. ",
     "text": "Subject to Section 8(e), {{dev.short}} shall have the right, at its sole cost and expense, to evaluate, design, permit, install, own, operate, maintain, repair, replace, modify, expand, and remove Modular Compute at or serving the Project Site, including containerized compute modules, edge data center enclosures, fiber optic backhaul, networking, power distribution, and thermal/cooling equipment. Modular Compute may operate independently or in coordination with the Modular BESS, on-site power generation, or utility service.",
     "ref": "8(c)"
    },
    {
     "id": "8d",
     "lead": "8(d) Optional Solar Energy Systems. ",
     "text": "Subject to Section 8(e), {{dev.short}} shall have the right, at its sole cost and expense, to evaluate, design, install, own, operate, maintain, and remove solar photovoltaic energy systems (rooftop, ground-mounted, or canopy) at the Project Site to operate independently or in conjunction with the Modular BESS and/or Modular Compute.",
     "ref": "8(d)"
    },
    {
     "id": "8e",
     "lead": "8(e) Mutual Approval and Incremental Compensation. ",
     "text": "Prior to installing any Additional Infrastructure not already specified in the executed Exhibit A and Exhibit B, the Parties shall approve its final footprint, technical design, safety clearances, utility impacts, and any incremental Site Host compensation in a written amendment signed by both Parties. All installations shall comply with applicable laws, zoning, permitting, and utility requirements.",
     "ref": "8(e)"
    }
   ]
  },
  {
   "n": 9,
   "title": "OWNERSHIP OF SYSTEM AND DECOMMISSIONING",
   "clauses": [
    {
     "id": "9",
     "lead": "",
     "text": "{{dev.short}} (or its designated project affiliate or financing party) shall retain sole title to and ownership of the Modular BESS, Modular Compute, Additional Infrastructure, and all associated electrical, mechanical, telecommunications, networking, and software components installed at the Project Site. Within one hundred eighty (180) days following expiration or earlier termination of this Agreement (unless the Parties agree in writing to transfer or retain specific civil improvements), {{dev.short}} shall, at {{dev.short}}'s sole cost and expense ($0 cost to Site Host), decommission and remove all above-ground System equipment and restore the Project Site to substantially its pre-installation condition, reasonable wear and tear and utility-owned improvements excepted."
    }
   ]
  },
  {
   "n": 10,
   "title": "ALLOCATION OF ENVIRONMENTAL BENEFITS",
   "clauses": [
    {
     "id": "10",
     "lead": "",
     "text": "Site Host hereby assigns and transfers to {{dev.short}} all Environmental Credits, capacity attributes, tax credits, and environmental indicators attributable to the presence or operation of the System for the entirety of the Term (and for a minimum period of fifteen (15) years from the COD if the System remains installed). If this Agreement is extended or renewed under Section 14 or Section 15, this Section 10 shall continue in full force and effect through the updated expiration date. Site Host agrees to execute any customary attestations or registry forms reasonably requested by {{dev.short}} at {{dev.short}}'s expense to evidence such assignment."
    }
   ]
  },
  {
   "n": 11,
   "title": "INSTALLATION ACTIVITIES",
   "clauses": [
    {
     "id": "11",
     "lead": "",
     "text": "{{dev.short}} shall, at its sole cost and expense, be responsible for all installation and construction activities (\"Installation Activities\") required to deploy and interconnect the System, including hiring and supervising licensed contractors; engineering and permitting; civil site preparation, concrete pads, trenching, and security fencing; installation of Modular BESS, Modular Compute (if elected), transformers, switchgear, utility lines, fiber conduits, hardware, and software; and repaving or surface restoration of areas disturbed during construction. {{dev.short}} shall coordinate construction scheduling with Site Host to minimize disruption to Site Host's normal operations at the Property."
    }
   ]
  },
  {
   "n": 12,
   "title": "UTILITY CHARGES",
   "clauses": [
    {
     "id": "12",
     "lead": "",
     "text": "{{dev.short}} shall be responsible for all electricity and utility charges directly associated with the operation of the System (whether billed directly to {{dev.short}}'s dedicated utility account or reimbursed to Site Host pursuant to Section 7(e)). Site Host shall reasonably cooperate with {{dev.short}}'s utility interconnection and service applications. Neither Site Host nor {{dev.short}} shall have any liability to the other for any interruption, curtailment, voltage fluctuation, failure, or defect in the supply of electricity or telecommunications furnished by third-party utility providers."
    }
   ]
  },
  {
   "n": 13,
   "title": "SYSTEM VANDALISM AND SECURITY OBLIGATIONS",
   "clauses": [
    {
     "id": "13a",
     "lead": "13(a) General Intentions. ",
     "text": "{{dev.short}} and Site Host shall work in good faith partnership to prevent and respond promptly to vandalism, unauthorized intrusion, and physical damage to the System. Both Parties shall use commercially reasonable efforts to deter vandalism and notify each other promptly upon discovering any incident.",
     "ref": "13(a)"
    },
    {
     "id": "13b",
     "lead": "13(b) Periodic Vandalism Incidents. ",
     "text": "In the event of intentional third-party vandalism (such as cut cables, breached enclosures, graffiti, or damaged equipment), {{dev.short}} shall cover one hundred percent (100%) of the repair costs for up to one (1) incident every two (2) years of System operation (each, a \"Periodic Incident\"). {{dev.short}} may, in its sole discretion, elect to wholly cover additional vandalism repairs beyond Periodic Incidents.",
     "ref": "13(b)"
    },
    {
     "id": "13c",
     "lead": "13(c) Subsequent Vandalism Incidents. ",
     "text": "Beginning with the second intentional vandalism incident within any rolling twenty-four (24)-month period, {{dev.short}} and Site Host shall confer in good faith regarding enhanced site security measures and, to the extent not covered by {{dev.short}}'s property insurance, shall equally share the reasonable uninsured net cost of repairs (50% each), provided that no shared-cost repair work shall proceed without mutual written agreement on scope and cost.",
     "ref": "13(c)"
    },
    {
     "id": "13d",
     "lead": "13(d) Extraordinary Vandalism Incidents. ",
     "text": "Upon the occurrence of an Extraordinary Vandalism Incident, {{dev.short}} shall have no obligation to continue repairing or operating the affected System until the Parties implement mutually acceptable security enhancements to prevent recurrence, or {{dev.short}} may elect to terminate this Agreement upon thirty (30) days' written notice without penalty.",
     "ref": "13(d)"
    },
    {
     "id": "13e",
     "lead": "13(e) Police Report and Insurance Assistance. ",
     "text": "Site Host shall reasonably cooperate with {{dev.short}} in filing police reports, preserving available surveillance footage, and providing incident documentation necessary for {{dev.short}}'s insurance claims.",
     "ref": "13(e)"
    }
   ]
  },
  {
   "n": 14,
   "title": "TERM OF AGREEMENT AND EARLY TERMINATION",
   "clauses": [
    {
     "id": "14a",
     "lead": "14(a) Term Structure. ",
     "text": "This Agreement becomes effective on the Effective Date. The operating term shall commence on the Commercial Operation Date (\"COD\") and continue for the Term elected by the Parties on Page 1 and in Exhibit B (the \"Term\"), unless sooner terminated or extended in accordance with this Agreement:\n    •  Option 1 (15 + 5 Year Term): An initial operating term of fifteen (15) years from the COD, with one (1) optional five (5)-year extension term pursuant to Section 15(a) (total up to twenty (20) years).\n    •  Option 2 (20-Year Split Term): A twenty (20)-year operating term from the COD, comprising Contract Years 1–10 at the locked Base Annual Rent and Contract Years 11–20 on the performance-linked compensation structure specified in Section 7(b) and Exhibit B.",
     "ref": "14(a)"
    },
    {
     "id": "14b",
     "lead": "14(b) Early Termination Without Penalty. ",
     "text": "This Agreement may be terminated upon thirty (30) days' prior written notice without termination fee or penalty in the following instances:\n    (i) By {{dev.short}}: At any time and for any reason prior to submission of the building permit or final utility interconnection application for the Project Site, or thereafter at any time if {{dev.short}} reasonably determines that utility interconnection upgrades, permitting conditions, site constraints, or market conditions render construction or continued operation of the System commercially impracticable or uneconomical (in which case {{dev.short}} shall remove any installed equipment at {{dev.short}}'s sole cost per Section 9).\n    (ii) By Site Host: If the COD has not occurred within eighteen (18) months following receipt of the final approved utility interconnection agreement (or within eighteen (18) months of the Effective Date if no utility interconnection study is required), provided that such deadline shall be extended day-for-day for utility or permitting delays outside {{dev.short}}'s reasonable control and Site Host's termination right under this clause expires upon achievement of the COD.",
     "ref": "14(b)"
    }
   ]
  },
  {
   "n": 15,
   "title": "RENEWAL AND REPOWERING RIGHTS",
   "clauses": [
    {
     "id": "15a",
     "lead": "15(a) Five (5)-Year Extension and Repowering Option. ",
     "text": "Where Option 1 (15 + 5 Year Term) is elected — or upon expiration of Option 2 if mutually desired — {{dev.short}} shall have the option to extend the Term for an additional five (5)-year period by delivering written notice to Site Host at least ninety (90) days prior to expiration of the initial Term. In connection with such extension, {{dev.short}} reserves the right, at {{dev.short}}'s sole cost and expense, to repower, upgrade, or replace existing Modular BESS or Modular Compute equipment with comparable or next-generation equipment. Site Host shall reasonably cooperate to permit removal of legacy equipment (which remains {{dev.short}}'s exclusive property) and installation of replacement equipment, and all incentives and Environmental Credits associated with repowered equipment shall belong to {{dev.short}}. Site Host may elect not to grant the five (5)-year extension option by providing written notice to {{dev.short}} at least one hundred eighty (180) days prior to expiration of the initial Term.",
     "ref": "15(a)"
    },
    {
     "id": "15b",
     "lead": "15(b) Automatic One (1)-Year Renewal. ",
     "text": "Provided {{dev.short}} has not exercised an extension under Section 15(a), this Agreement shall automatically renew at the end of the then-current Term for successive one (1)-year periods unless either Party provides written notice of non-renewal to the other Party at least thirty (30) days, and no earlier than ninety (90) days, prior to the end of the relevant Term.",
     "ref": "15(b)"
    }
   ]
  },
  {
   "n": 16,
   "title": "BREACH AND OPPORTUNITY TO CURE",
   "clauses": [
    {
     "id": "16",
     "lead": "",
     "text": "If either Party materially breaches this Agreement and fails to cure such breach within thirty (30) days after receipt of written notice specifying the breach (or, if such breach cannot reasonably be cured within thirty (30) days, fails to commence cure within thirty (30) days and diligently pursue cure to completion within ninety (90) days), the non-breaching Party may terminate this Agreement effective upon expiration of the cure period. Either Party may also terminate this Agreement immediately upon written notice if the other Party (i) ceases to conduct business in the ordinary course, or (ii) voluntarily or involuntarily files a bankruptcy or insolvency petition that is not dismissed or vacated within thirty (30) days of filing. No termination shall waive any accrued claim for damages."
    },
    {
     "id": "16.2",
     "lead": "",
     "text": "If Site Host materially breaches or wrongfully terminates this Agreement prior to the scheduled expiration of the Term (and fails to cure within the applicable cure period), Site Host shall reimburse {{dev.short}} within thirty (30) days of invoice for {{dev.short}}'s unamortized, documented direct installation and interconnection costs incurred for the Project Site, together with any tax credits, grants, or utility incentives recaptured or forfeited solely as a result of Site Host's wrongful termination."
    }
   ]
  },
  {
   "n": 17,
   "title": "INDEMNIFICATION",
   "clauses": [
    {
     "id": "17",
     "lead": "",
     "text": "{{dev.short}} shall indemnify, defend, and hold harmless Site Host and its officers, directors, employees, tenants, and agents from and against any and all third-party liabilities, claims, damages, and expenses (including reasonable attorneys' fees) arising from bodily injury, death, or tangible property damage to the extent resulting from the negligence or willful misconduct of {{dev.short}}, its contractors, agents, or employees in connection with the System. {{dev.short}}'s indemnification obligations hereunder shall be capped at the applicable coverage limits of commercial general liability and umbrella insurance policies maintained by {{dev.short}}, and are conditioned upon prompt written notice from Site Host of any claim."
    },
    {
     "id": "17.2",
     "lead": "",
     "text": "Site Host shall indemnify, defend, and hold harmless {{dev.short}} and its officers, directors, members, employees, financing parties, and agents from and against any and all third-party liabilities, claims, damages, and expenses (including reasonable attorneys' fees) arising from bodily injury, death, or tangible property damage to the extent resulting from the negligence, willful misconduct, or breach of this Agreement by Site Host, its contractors, agents, or employees, conditioned upon prompt written notice from {{dev.short}} of any claim."
    }
   ]
  },
  {
   "n": 18,
   "title": "SAFETY AND SITE IDENTIFICATION SIGNAGE",
   "clauses": [
    {
     "id": "18",
     "lead": "",
     "text": "{{dev.short}} shall have the right and responsibility to install and maintain all signage required by applicable building, electrical, and fire codes (including NFPA 855, high-voltage warnings, emergency disconnect placards, and utility identification plaques), together with discrete {{dev.short}} site identification and 24/7 emergency contact signage on the Project Site perimeter or System enclosures. No consumer retail advertising signage shall be placed on the Property without Site Host's prior written consent."
    }
   ]
  },
  {
   "n": 19,
   "title": "PUBLICITY",
   "clauses": [
    {
     "id": "19",
     "lead": "",
     "text": "During the Term of this Agreement, neither Party shall use the other Party's name, logos, trademarks, or service marks in any press release, case study, or public marketing materials without the other Party's prior written approval, which shall not be unreasonably withheld or delayed."
    }
   ]
  },
  {
   "n": 20,
   "title": "LIMITATION OF LIABILITY",
   "clauses": [
    {
     "id": "20",
     "lead": "",
     "text": "NO WARRANTY, CONDITION, OR REPRESENTATION, EXPRESS, IMPLIED, ORAL, OR STATUTORY, IS PROVIDED BY {{DEV.SHORT}} TO SITE HOST OR ANY THIRD PARTY, INCLUDING, WITHOUT LIMITATION, ANY WARRANTY, CONDITION, OR REPRESENTATION: (A) OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, SATISFACTORY QUALITY, OR ARISING FROM A COURSE OF DEALING, USAGE, OR TRADE PRACTICE; (B) THAT THE SYSTEM WILL BE FREE FROM INFRINGEMENT OR VIOLATION OF THIRD-PARTY INTELLECTUAL PROPERTY RIGHTS; OR (C) THAT THE OPERATION OF ANY HARDWARE OR SOFTWARE SUPPLIED WILL BE UNINTERRUPTED OR ERROR-FREE. THIS DISCLAIMER AND EXCLUSION SHALL APPLY EVEN IF ANY EXPRESS REMEDY FAILS OF ITS ESSENTIAL PURPOSE."
    },
    {
     "id": "20.2",
     "lead": "",
     "text": "{{DEV.SHORT}} SHALL NOT BE LIABLE TO SITE HOST OR ANY THIRD PARTY FOR ANY SPECIAL, CONSEQUENTIAL, INCIDENTAL, EXEMPLARY, PUNITIVE, OR INDIRECT COSTS OR DAMAGES, INCLUDING WITHOUT LIMITATION LITIGATION COSTS, LOSS OF DATA, LOSS OF PRODUCTION, OR LOSS OF PROFIT ARISING FROM ANY CAUSE WHATSOEVER, REGARDLESS OF THE FORM OF ACTION, WHETHER IN CONTRACT, TORT (INCLUDING NEGLIGENCE), STRICT LIABILITY, OR OTHERWISE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. FOR PURPOSES OF THIS SECTION 20, \"{{DEV.SHORT}}\" INCLUDES {{DEV.SHORT}}'S DIRECTORS, OFFICERS, MEMBERS, EMPLOYEES, AGENTS, AFFILIATES, FINANCING PARTIES, CONTRACTORS, SUBCONTRACTORS, AND SUPPLIERS. NOTWITHSTANDING ANYTHING HEREIN TO THE CONTRARY, ANY CLAIMS FOR DAMAGES BY EITHER PARTY ARISING UNDER OR IN CONNECTION WITH THIS AGREEMENT (EXCLUDING UNPAID LEASE OR COMPENSATION AMOUNTS DUE UNDER SECTION 7) SHALL BE LIMITED TO ACTUAL RECOVERIES UNDER SUCH PARTY'S APPLICABLE INSURANCE POLICIES."
    }
   ]
  },
  {
   "n": 21,
   "title": "DISPUTES AND GOVERNING LAW",
   "clauses": [
    {
     "id": "21",
     "lead": "",
     "text": "This Agreement shall be governed by, and construed and enforced in accordance with, the laws of the State of {{law.state|[State of Property Location / Delaware]}}, excluding its conflict-of-laws principles. For every dispute arising under or relating to this Agreement: (i) the prevailing Party shall be entitled to recover its reasonable costs, expenses, and attorneys' fees (whether incurred at trial, on appeal, or in enforcement) in addition to any other relief awarded; (ii) each Party consents to the personal jurisdiction and exclusive venue of the state and federal courts located in {{law.venue|[County, State]}}; and (iii) prior to initiating formal litigation (except for urgent injunctive relief), the Parties shall submit the dispute to good-faith mediation administered in {{law.mediation|[City, State]}}, which mediation shall be completed within ninety (90) days of the initial written demand for mediation. If the dispute is not resolved through mediation within such ninety (90)-day period, either Party may pursue any available legal or equitable remedies. No waiver of any provision or breach shall constitute a waiver of any other provision or subsequent breach, and all rights and remedies are cumulative and non-exclusive."
    }
   ]
  },
  {
   "n": 22,
   "title": "NOTICES",
   "clauses": [
    {
     "id": "22",
     "lead": "",
     "text": "All notices and other communications required or permitted hereunder must be in writing and shall be deemed duly given: (i) on the date of personal hand-delivery; (ii) on the date sent by email with written or automated confirmation of receipt; (iii) one (1) business day after deposit with a nationally recognized overnight courier (with tracking confirmation); or (iv) three (3) business days after mailing by certified U.S. mail, return receipt requested. Notice addresses, unless updated in writing, shall be:"
    }
   ],
   "table": "notices"
  },
  {
   "n": 23,
   "title": "SUCCESSORS AND ASSIGNS",
   "clauses": [
    {
     "id": "23",
     "lead": "",
     "text": "The covenants, conditions, and agreements contained herein shall run with the Project Site and bind and inure to the benefit of {{dev.short}} and Site Host and their respective successors and permitted assigns. {{dev.short}} may freely and in its sole discretion assign or collaterally assign this Agreement (in whole or in part) to an affiliate, project special purpose vehicle (SPV), tax-equity investor, financing lender, or qualified third-party operator upon written notice to Site Host. Site Host may not assign this Agreement (other than in connection with a conveyance of the entire Property in compliance with Section 5(l)) without the prior written consent of {{dev.short}}, not to be unreasonably withheld."
    }
   ]
  },
  {
   "n": 24,
   "title": "ENTIRE AGREEMENT",
   "clauses": [
    {
     "id": "24",
     "lead": "",
     "text": "This Agreement, together with Exhibits A, B, C, and D attached hereto and incorporated herein by reference, constitutes the entire agreement between the Parties with respect to the subject matter hereof and supersedes all prior negotiations, proposals, and understandings. This Agreement may not be amended or modified except by a written instrument signed by authorized representatives of both Parties. This Agreement may be executed in counterparts and via electronic signature, each of which shall be deemed an original."
    }
   ]
  }
 ],
 "notices": {
  "heads": [
   "FOR {{DEV.NAME}} ({{DEV.SHORT}})",
   "FOR SITE HOST & EMERGENCY CONTACT"
  ],
  "cells": [
   "{{dev.name}}\nAttn: {{dev.attn}}\n{{dev.street|[Street Address]}}\n{{dev.cityStateZip|[City, State ZIP]}}\nEmail: {{dev.email}}\nPhone: {{dev.phone}}\nWeb: {{dev.website}}",
   "Company: {{host.name}}\nAttn: {{host.attn}}\nAddress: {{host.street}}\nCity, State ZIP: {{host.cityStateZip}}\nEmail: {{host.email}}\nPhone: {{host.phone}}\nSecondary / Emergency Contact: {{host.emergency|[Name / Phone / Email]}}"
  ]
 },
 "witness": {
  "id": "wit",
  "lead": "",
  "text": "IN WITNESS WHEREOF, the Parties have caused this Site Host Agreement to be executed by their duly authorized representatives as of the Effective Date."
 },
 "signatures": {
  "heads": [
   "{{DEV.NAME}} (\"{{DEV.SHORT}}\")",
   "SITE HOST"
  ],
  "lines": [
   "By:",
   "Printed Name:",
   "Title:",
   "Date:"
  ]
 },
 "exhibits": [
  {
   "key": "A",
   "title": "EXHIBIT A  —  MODULAR BESS & MODULAR COMPUTE SYSTEM SPECIFICATIONS",
   "paras": [
    {
     "id": "xa",
     "lead": "",
     "text": "To be completed upon execution or finalized by mutual written addendum following {{dev.short}} engineering and utility feasibility review per Section 4(b).",
     "note": true
    }
   ],
   "head": [
    "System Parameter",
    "Specification / Selection"
   ],
   "rows": [
    {
     "label": "Deployment Configuration:",
     "text": "{{x:config.ftm}} Front-of-the-Meter (FTM/FOM) Modular BESS\n{{x:config.btm}} Behind-the-Meter (BTM) Modular BESS\n{{x:config.compute}} Co-Located Modular Compute Infrastructure (Optional)"
    },
    {
     "label": "Modular BESS Power / Energy Capacity:",
     "text": "{{bess.mw}} MW  /  {{bess.mwh}} MWh  (Number of Modular Enclosures / Skids: {{bess.count}})"
    },
    {
     "label": "Equipment Manufacturer & Model:",
     "text": "{{bess.model}} (or comparable Tier-1 utility-grade modular BESS)"
    },
    {
     "label": "Safety & Code Certifications:",
     "text": "UL 9540, UL 9540A thermal-runaway tested, NFPA 855 compliant, IEEE 1547 interconnection certified"
    },
    {
     "label": "Electrical & Balance-of-Plant:",
     "text": "Pad-mounted transformer(s), medium/low-voltage switchgear, utility revenue meter / sub-meter, inverter(s), concrete pad, perimeter security fencing & bollards"
    },
    {
     "label": "Optional Modular Compute Specs:",
     "text": "{{x:compute.notIncluded}} Not Included at Initial Execution   {{x:compute.included}} Included:\nContainerized Modules: {{compute.modules}}  |  IT Load Capacity: {{compute.itLoad}} {{compute.itUnit|kW / MW}}  |  Cooling: {{compute.cooling|[Air / Liquid]}}  |  Fiber Backhaul: {{compute.fiber}}"
    },
    {
     "label": "Estimated Project Site Footprint:",
     "text": "{{site.sqft}} square feet (including required NFPA 855 clearances and access pad)"
    },
    {
     "label": "Additional Technical Notes / Drawings:",
     "text": "{{tech.notes|[Attach conceptual equipment datasheet and layout drawings as Schedule A-1, if applicable]}}"
    }
   ]
  },
  {
   "key": "B",
   "title": "EXHIBIT B  —  PROJECT SITE INFORMATION, UTILITY INTERCONNECTION & COMMERCIAL TERMS",
   "paras": [
    {
     "id": "xb",
     "lead": "",
     "text": "Defines the Project Site footprint, utility interconnection parameters, elected Term structure, and Site Host compensation schedule.",
     "note": true
    }
   ],
   "head": [
    "Commercial / Site Item",
    "Agreed Details"
   ],
   "rows": [
    {
     "label": "Property Address & Parcel ID (APN):",
     "text": "{{property.address}}, {{property.cityStateZip}}   |   APN: {{property.apn}}"
    },
    {
     "label": "Designated Project Site Footprint:",
     "text": "{{site.sqft}} square feet  (exact boundaries to be depicted on attached Site Plan, Schedule B-1)"
    },
    {
     "label": "Electric Utility Provider:",
     "text": "{{utility.provider|[e.g., ComEd, PG&E, ConEd, Oncor, FPL, etc.]}}"
    },
    {
     "label": "Existing Utility Account / Meter #:",
     "text": "Account #: {{utility.account}}   |   Meter #: {{utility.meter}}   (if applicable for BTM or site reference)"
    },
    {
     "label": "Interconnection Point & Voltage:",
     "text": "{{utility.poi|[e.g., Dedicated FTM Distribution Feeder 12.47kV / 34.5kV  OR  BTM 480V Service Switchgear]}}"
    },
    {
     "label": "Fiber / Telecom Provider (if Compute):",
     "text": "{{fiber.provider|[Provider Name / Nearest Fiber Splice Point / N/A]}}"
    },
    {
     "label": "Elected Term Structure (Section 14(a)):",
     "text": "{{x:term.opt1}} Option 1: 15-Year Initial Term + 5-Year Extension Option\n{{x:term.opt2}} Option 2: 20-Year Split Term (Years 1–10 Locked Base Rent; Years 11–20 Performance-Linked)"
    },
    {
     "label": "FTM/FOM Ground Lease Rate (Section 7(b)):",
     "text": "${{rent.rate}} per sq. ft. / year{{#benchmark}}  ({{dev.short}} benchmark average: ${{benchmark.low}}–${{benchmark.high}}/sq. ft.){{/benchmark}}\nBase Annual Rent (Lump Sum): ${{rent.annual}} / year   |   Annual Escalation (if Option 1): {{rent.escalationPct}}%"
    },
    {
     "label": "Years 11–20 Performance Terms (if Option 2):",
     "text": "{{perf.terms|[Specify performance-linked revenue share % or market-indexed adjustment formula, e.g., [●]% of net gross margin with $[●] floor]}}"
    },
    {
     "label": "BTM Compensation / Savings (Section 7(c)):",
     "text": "{{x:btm.na}} N/A (FTM Deployment)   {{x:btm.fixed}} Fixed Annual Host Fee: ${{btm.fee}} / yr   {{x:btm.share}} Net Demand/Energy Savings Share: {{btm.sharePct}}%"
    },
    {
     "label": "Modular Compute Compensation (Section 7(d)):",
     "text": "{{x:computePay.na}} N/A   {{x:computePay.fee}} Incremental Annual Lease / Hosting Fee: ${{compute.fee}} / year  (${{compute.rate}} / sq. ft.)"
    },
    {
     "label": "Independent Legal Review Cap (Section 4(f)):",
     "text": "{{dev.short}} reimburses documented independent legal counsel fees up to ${{legal.cap}} upon execution"
    },
    {
     "label": "Special Site Rules / Access Notes:",
     "text": "{{site.rules|[Gate hours, security check-in procedures, truck access route, or other Property-specific notes]}}"
    }
   ]
  },
  {
   "key": "C",
   "title": "EXHIBIT C  —  SITE HOST BANKING INFORMATION (FOR ACH PAYMENT PURPOSES)",
   "paras": [
    {
     "id": "xc",
     "lead": "",
     "text": "{{dev.short}} will remit all annual ground lease payments, host compensation, and approved reimbursements via ACH direct deposit to the account designated below.",
     "note": true
    }
   ],
   "head": [
    "ACH Payment Field",
    "Site Host Information"
   ],
   "rows": [
    {
     "label": "Legal Name on Bank Account:",
     "text": "{{line}}"
    },
    {
     "label": "Federal Tax ID / EIN (attach W-9):",
     "text": "{{line}}"
    },
    {
     "label": "Name of Financial Institution:",
     "text": "{{line}}"
    },
    {
     "label": "Account Type:",
     "text": "☐ Business Checking     ☐ Business Savings"
    },
    {
     "label": "ABA Bank Routing Number (9 digits):",
     "text": "{{line}}"
    },
    {
     "label": "Bank Account Number:",
     "text": "{{line}}"
    },
    {
     "label": "Remittance Advice Email:",
     "text": "{{line}}"
    },
    {
     "label": "Authorized Signatory Verification:",
     "text": "Name: {{line}}   |   Title: {{line}}   |   Date: {{line}}"
    }
   ]
  },
  {
   "key": "D",
   "title": "EXHIBIT D  —  FORM OF UTILITY & ACCESS EASEMENT AGREEMENT",
   "paras": [
    {
     "id": "xd",
     "lead": "",
     "text": "Placeholder schedule for the applicable local electric utility's standard distribution/interconnection easement form or {{dev.short}}'s recordable Project Site access and utility easement.",
     "note": true
    },
    {
     "id": "xd.2",
     "lead": "",
     "text": "Where required by the local electric utility, telecommunications carrier, or {{dev.short}}'s project financing parties, Site Host shall execute a recordable Utility and Access Easement Agreement granting non-exclusive ingress, egress, utility conduit, transformer pad, metering, and maintenance rights over the designated easement corridor serving the Project Site, substantially in the standard form required by the applicable electric utility or as attached hereto prior to construction commencement."
    }
   ],
   "head": [
    "Easement Element",
    "Standard Terms"
   ],
   "rows": [
    {
     "label": "Grantor (Site Host / Property Owner):",
     "text": "{{host.name}}"
    },
    {
     "label": "Grantee(s):",
     "text": "{{dev.name}} (\"{{dev.short}}\") and/or {{utility.provider|[Applicable Electric Utility Provider]}}"
    },
    {
     "label": "Burdened Property (Legal Description):",
     "text": "{{easement.legal|[Attach Legal Description / Parcel ID (APN) of Property]}}"
    },
    {
     "label": "Easement Area:",
     "text": "{{easement.area|[Attach Survey / Metes-and-Bounds Description of Project Site & Utility Corridor]}}"
    },
    {
     "label": "Permitted Purpose:",
     "text": "Installation, interconnection, operation, inspection, maintenance, repair, replacement, and removal of Modular BESS, utility lines, transformers, switchgear, metering, fiber conduits, and approved Modular Compute infrastructure."
    },
    {
     "label": "Term of Easement:",
     "text": "Coterminous with the Site Host Agreement (and any utility-required duration for utility-owned equipment)."
    }
   ]
  }
 ]
};
