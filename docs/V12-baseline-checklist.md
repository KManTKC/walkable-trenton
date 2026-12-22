# V12 behaviour that every change must keep

Run on iPad Safari and desktop Chrome before each release.

1. Setup screen shows; a valid demo key opens Live 3D; a bad key shows a clear error.
2. Overview: whole-city view, State House visible; selecting a start flies there.
3. Flyover: drag and pinch; tapping a street drops into walking at that point.
4. Guided tour: six stops in order (MCCC/North Broad, Warren & State, Lafayette, State House, 226 West State, Former Trenton Club); ‹ and › move between stops; Atlas card shows the stop's record.
5. Free roam: joystick moves (push farther = faster), drag looks around, WASD/arrows on desktop, Rise/Lower, Street level/Above, compass heading updates, "Near <address>" label updates.
6. Downtown building collision: walking slides along building outlines instead of passing through.
7. Street View: opens the nearest panorama for the current spot (Google Maps link without an Embed key; in-app frame with one); "Back to 3D" returns.
8. Atlas brief opens from the card and from "Near".
9. Deep links: #fly, #walk, #tour and #NJP-<id> open in the right mode/place; roam.html and walk.html redirect.
10. Expand/Exit focus mode; Escape exits.
11. Google attribution, OpenStreetMap credit and State House photo credit visible.

# V13 additions to check
12. Fly/Overview: tapping a building outlines its parcel in gold and shows "Selected <address>"; the Atlas brief opens inside the app with "Walk here"; tapping a street still starts walking.
13. Walk/free roam: the card and "Facing" label follow the building straight ahead (outline highlighted) and change as you turn; falls back to "Near" if parcel shapes can't load.
14. City-owned parcels read "City-owned property"; the brief has no link into the signed-in Atlas app.
15. Wording: modes read Overview, Fly, Tour, Walk; no key screen, Disconnect or developer fine print when a key is configured; credits line kept.
16. Presenter: Present (or opening #present) hides everything but the 3D view, the stop name with large ‹ ›, and the property card; arrow keys/space move between stops; Exit presenter restores the full view.
17. Layers: City-owned (blue) and Vacant (coral) outline matching parcels within ~450 m from above, ~250 m while walking; the status line says how many.
18. Share: shares or copies a link that reopens on the selected property (#NJP-… from above, #walk/NJP-… while walking).
19. Street View: with streetView:false it opens Google Maps (unchanged); with streetView:true and a billing key it opens inside the app, and Back to 3D lands where the photo walk ended; no photos within 60 m says so.
20. Tour/presenter stops are framed from the air with the stop's lot outlined; presenter orbits slowly.
21. Walking starts at about 6 m eye height (Street level button drops to 1.8 m); walking into built lots is blocked citywide (slides along the lot edge); vacant lots, streets and parking stay open.
22. Walking collision uses OpenStreetMap building footprints citywide (Overpass), so parking lots, yards and sidewalks inside a lot stay walkable while buildings block; falls back to built-lot parcels if footprints can't load.
