# Walkable Trenton

Photorealistic, walkable 3D Trenton connected to Trenton Forward Atlas property intelligence.
Prototype only: independent of production Atlas until integration is approved.

## Run locally
    python3 -m http.server 8080 --directory site
Open http://localhost:8080/ and paste a Google Maps key that allows this origin.
Keys are never committed. Live Street View inside the app needs a Maps Embed (later: Maps JavaScript Street View) key with billing.

## Layout
- `site/` — the app that is served. `index.html` + `googlepilot.js` (3D navigation), `panorama.js` (Street View), `brief.js` (Atlas brief), `motion.js` (building collision), `points.json` (Atlas snapshot, 25,963 parcels, Nov 26 2026, no owner names), `city.json` (downtown OpenStreetMap footprints, ODbL), `parcels.js` (parcel outlines from NJ's public NJGIN service, loaded in tiles, matched to Atlas by parcel number), `owners.json` (Atlas City-ownership flags, ids only), `config.js` (Google key).
- `site/footprints.js` — OpenStreetMap building footprints (ODbL) from the public Overpass API, tiled near the walker, for citywide walking collision.
- `functions/api/parcels.js` — Cloudflare Pages Function: same-origin fallback to NJGIN if the browser can't call it directly.
- `site/legacy/` — earlier artificial-city experiments, kept for reference, not loaded by the app.
- `docs/` — V12 handoff notes, baseline checklist, V13 plan.

## Rules
No AI calls in navigation. No stored copies of Google imagery. Keep Google and OpenStreetMap attribution. No owner names. Nothing public, no paid services and no production Atlas changes without owner approval. Building heights/LiDAR belong to Aarav's workstream.

## Atlas front door prototype (`site/atlas/`)
A Claude-style Atlas home: one Ask box answered from Atlas records without AI (`ask.js`), a Map tab (Leaflet + CARTO basemap), and Walk Trenton (the 3D viewer embedded with `?embed=1`). Tapping a property anywhere opens the same full profile. Data: `props.json`, a read-only Atlas export (25,983 properties, Dec 22 2026, no owner names); `programs.json`, funding programs.

### Reliability (site/atlas)
- **Was this right?** on every answer. A thumbs-down asks what was wrong and goes to review as a pending suggestion.
- **Source dates on every fact.** `SOURCES` in app.js gives each source a date and a maximum age. Facts past it show "May be out of date"; unknown dates say "Date not recorded". Programs carry `checked` in programs.json (null until Trenton Forward verifies them).
- **Golden questions** in `golden.json`, run from the account menu (Atlas health check) or `AtlasHealth()` in the console. Same code path as the Ask box. Add a test whenever a bug is fixed.

### Public data refresh (weekly, `.github/workflows/refresh-data.yml`)
- `tools/refresh_historic.py`: NJ HPO historic districts and properties → `site/atlas/historic.json`
- `tools/check_tax_rate.py`: Trenton general tax rate from NJ Division of Taxation abstracts (OCR) → `site/atlas/taxrate.json`; a new rate is shown as "awaiting confirmation" until a person confirms it
- `tools/refresh_modiv.py`: tax-list fields for every Trenton parcel from NJ OGIS (owner names redacted by the State) → `site/atlas/modiv.json`, compact `taxlist.json` (size from building description, last recorded sale)
- `tools/refresh_sales.py`: every recorded Trenton sale since 2020 from NJ Division of Taxation SR1A files → `site/atlas/sales.json` (property fields only; buyer and seller names are never read)
- `tools/collect_listings.py`: broker listings (Segal LaBate, Fennelly, Pott) → `site/atlas/listings.json`. Facts and links only; listings that disappear are kept as "no longer listed"
- Every run writes `data/refresh-log.txt`
