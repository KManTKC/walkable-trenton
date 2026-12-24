# Moving the prototype's data into the real Atlas

The prototype (`site/atlas/`) reads public JSON files refreshed weekly by `.github/workflows/refresh-data.yml`.
In the real Atlas the same scripts run on a schedule and write to Supabase tables instead. This folder is the handoff.

## What each job feeds

| Script | Prototype file | Atlas table |
|---|---|---|
| `tools/refresh_historic.py` | `historic.json` | `property_layers.historic` |
| `tools/check_tax_rate.py` | `taxrate.json` | settings (confirmed rate only) |
| `tools/refresh_modiv.py` | `modiv.json`, `taxlist.json` | `property_discovery` (building size from description, last sale) |
| `tools/refresh_sales.py` | `sales.json` | `property_sales` (+ `sale_parties`, restricted) |
| `tools/refresh_layers.py` | `layers.json` | `property_layers`, `tract_demographics` |
| `tools/collect_listings.py` | `listings.json` | listings staging → Review Inbox |

## Buyer and seller names (restricted)

- Finding (Dec 22, 2026): the State's public SR1A files leave the buyer and seller name columns blank, so party
  types come back empty and the prototype shows none. Names therefore have to come from another lawful source,
  most likely the Mercer County Clerk's recorded deeds (check its terms of use; it may need a paid or manual
  process, which needs Kwaku's approval first).
- The prototype never stores names. `refresh_sales.py` classifies any name it finds in memory only and keeps just
  the party type (business, government, individual, estate/trust/sheriff).
- In production, the deed-source loader writes names into `sale_parties` through a server-side writer (service
  role, never in the browser; `ATLAS_PARTIES_SINK` in the SR1A script is the hook if the State ever restores
  names). Never commit names to a repository or a public file.
- Access levels, row-level security, the view log and removal requests are in `001_sale_parties_and_layers.sql`.
- Members see business and agency names. Individuals' names are visible only to users with an unexpired
  `access_grants` row, and every view is logged in `restricted_view_log`.
- No mailing or home addresses are stored for parties.
- Daniel's Law: honor removal requests by setting `suppressed = true`; target 10 business days. Confirm with counsel
  before opening the restricted level to anyone outside Trenton Forward.

## Demographics key

- The Census API now answers only with a key. Get a free key at https://api.census.gov/data/key_signup.html and
  add it as the repository secret `CENSUS_API_KEY` (production: an Edge Function secret).

## Sources

- Sales: NJ Division of Taxation SR1A files, https://www.nj.gov/treasury/taxation/lpt/statdata.shtml
- Tax list: NJ Office of GIS Parcels and MOD-IV Composite (owner names redacted by the State)
- Zoning: Trenton 2023 Land Development Ordinance districts (ArcGIS layer "Trenton_Proposed_Zoning"); confirm against the City's official zoning map
- Redevelopment: "Trenton Redevelopment Areas (with Land Use Designations)" (last edited Nov 2020); confirm against the City's current list of 43 areas
- Opportunity Zones: HUD current QOZ tracts; NJ DCA "2026 Nominated Opportunity Zones" (pending federal designation)
- Demographics: U.S. Census Bureau ACS 5-year (api.census.gov), 2020 tracts from TIGERweb
- Contaminated sites: NJDEP Known Contaminated Sites List (daily). Site names kept only for businesses/agencies
- Permits: NJ DCA construction permit data, data.nj.gov dataset w9se-dmra (block and lot; no addresses)
- Code violations: not published by the City; request by OPRA or data-sharing agreement, then load into `code_violations`

## Tour sites as assemblages

- `site/tour.json` lists each catalytic site's parcels (`parcels: [{id, pin, addr}]`, plus `parcelNote` where the list
  needs confirming). In Lovable these map directly onto a saved assemblage: parcel IDs in, union geometry and total
  acreage computed from the State parcel shapes. Keep them Trenton Forward-curated (not member-editable).

## My organization (claims) and the 3D model

- `002_organization_claims.sql`: claim an organization already in Atlas (`organization_id` set) or add a new one;
  locations link to Atlas properties, or "no Trenton location" with where they're based. Pending until Trenton
  Forward verifies (work email domain, website or document). Adjust the `organizations` reference to the real table name.
- `tools/refresh_footprints.py` → `site/atlas/buildings.json`: OSM building footprints tied to parcels, heights from OSM or
  tax-list stories (source recorded per building). In Lovable, load into a `building_footprints` table and render with
  MapLibre fill-extrusion. Improving footprints/stories improves the model automatically.

## Capital and incentives catalog

- `tools/refresh_capital.py` → `site/atlas/capital.json`. Sources: the 102 approved programs exported from Atlas
  (`tools/data/capital_atlas_export.json`), Trenton Forward additions from official pages (`tools/data/capital_curated.json`),
  Business.NJ.gov funding library tags (MIT, NJ Innovation Authority; `tools/data/navigator_fundings_tags.json`), and live
  Grants.gov federal listings (Search2 API, no key) refreshed in the weekly job.
- `003_capital_catalog_partners.sql` extends Atlas's `capital_programs` with tags, live listings and partner submissions
  (pending until a Trenton Forward reviewer approves). The prototype keeps partner submissions on the device and offers a
  CSV template (name, type, summary, who_qualifies, used_for, amount_terms, deadline, rolling, where, link, contact_email).
- Most records still say "check status": availability needs a periodic review against each official page.

## Navigator tools (how Atlas answers, with or without AI)

Every answer gets its facts from a fixed set of named tools. A tool always reads the same records the same way and returns structured results with sources, so any answer can be checked. The tools are built and tested in the prototype (`site/atlas/tools.js`, run by the health check). Their definitions, ready to hand to a model as function or tool definitions, are in `navigator-tools.json`.

**How the AI step works.** The model only decides which tool to call with which inputs, then writes the reply using what the tools returned. It never states a fact that no tool returned. Questions the record-only engine already understands (addresses, streets, corridors, guided pathways) skip the model entirely, so they cost nothing.

**Naming.** Tool names are `verb_noun` in snake_case: `get_` for one record, `search_` and `find_` for lists, `count_` for totals, `compare_` for side by side, and plain verbs for actions. Inputs use plain field names with units in the name (`min_sqft`, `radius_ft`). Dates are ISO (`2026-12-23`). Unknown values come back as `null`, never 0.

| Tool | What it answers |
| --- | --- |
| `resolve_address` | Turns a typed address into property ids (no St/Ave, typos, "159 to 161", several records at one address). Call it before anything that needs an id. |
| `get_property` | One property in full, with sources. Never returns owner names. |
| `compare_properties` | 2 to 4 properties side by side, with differences and summary points stated from records. |
| `search_properties` / `count_properties` | Properties matching filters: use, size, value, year built, owner type, street, landmark, ZIP, zoning, districts, sale or lease, flood, contamination, recent sales or permits. |
| `nearby_properties` | Properties within a distance of one property. |
| `property_sales` | Recorded sales plus comparable nearby sales for context. Atlas does not estimate a price. |
| `corridor_scorecard` / `find_streets` | Any street's scorecard; street name lookup. |
| `find_capital` / `capital_for_property` / `get_program` | Funding programs by purpose, applicant, type, status; programs that may fit a property; one program with its next steps. |
| `capital_for_business` | Money and free help for a business, with or without a property: stage, kind of business, what the money is for, owner certifications. Money and free help come back separately, with next steps (free advice, registering on Business.NJ.gov, a location, an introduction). |
| `get_fact` | City-wide facts: tax rate, data dates, coverage. |
| `start_guide` | Opens a guided pathway when a request needs clarifying questions first. |
| `request_help` / `save_to_project` | Actions. They return `needs_confirmation` and only happen after the person confirms. `request_help` goes to Trenton Forward staff and never contacts anyone directly. |

**Rules the model is held to** (Blueprint 4.0, section 09):
1. Call `resolve_address` for any address, and say so when it returns several matches.
2. Answer only from tool results. If a tool returns `null` or nothing, say the information isn't on record.
3. Keep assessed value, sale price, asking price and estimates apart, and label estimated sizes.
4. When several tax records share an address, say so: how many records, which lots, what each is (`same_address_records.breakdown`). Never describe them as one property, and never add up sizes unless every unit has one on record.
5. A size on a record with no building described is land area, not floor area (`size_note`).
6. Streets keep their side: West State St and East State St are different streets. A street name without a side ("State St") means all sides together; say so and offer each side (`find_streets` returns the combined entry first, then each side).
7. Cite the sources and dates the tool returned.
8. Never promise eligibility, financing, zoning approval or project success.
9. Ask at most one or two clarifying questions, or use `start_guide`, when a requirement that changes the answer is missing.
10. Navigator stays restricted to the product owner until approved otherwise. Log each call (tools used, inputs, cost) for metering and audit.

**In Lovable:** each tool becomes a database function or edge function with the same name, inputs and outputs, reading the canonical tables instead of the prototype's JSON files. The 81 health checks (63 questions plus 18 tool checks) become the acceptance tests: the Lovable version should return the same answers.
