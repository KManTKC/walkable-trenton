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
