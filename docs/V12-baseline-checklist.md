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
