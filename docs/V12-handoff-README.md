# Walkable Trenton — V12 source handoff
Source checkout commit: 7f94773f93f06ba80fc5e73a79023d1660f92e01
This is the actual V12 static application (not a screen-recording reconstruction).
All tracked dist files have been included unchanged. Hosting identity, .git and Git credentials are excluded.

## Run
From the extracted folder, run `python3 -m http.server 8080 --directory dist` and open http://localhost:8080/.
Live 3D requires a Google Maps demo key appropriate to the deployment origin. In-app panorama uses a separate Maps Embed API key; external Street View handoff does not require it. Keys must be provisioned by Trenton Forward, restricted to approved origins/APIs, and not committed to Git.
The Atlas profile links currently target a Lovable preview; confirm the correct environment and access controls before integration.

## Main files
- dist/index.html: primary live 3D UI
- dist/googlepilot.js: main 3D navigation/controller
- dist/panorama.js: V12 panorama handoff and optional embedded viewer
- dist/brief.js: Atlas property brief and links
- dist/points.json: 25,963 public-record property points from Nov 26, 2026 Atlas snapshot, not a live database
- dist/ui.css and remaining scripts/pages/assets: styling and earlier exploration modes
Preserve attribution and third-party licenses. Do not extract Google imagery or reuse Google tiles as offline assets. Review data and image rights before external distribution or public deployment.

## V13 recommended change
Retain the citywide rendering, free roam, guide, property IDs and original controls.
Replace iframe-based Street View with the official interactive StreetViewPanorama component where authorized; synchronize position and heading on panorama changes, and return to 3D at that location. Handle missing imagery explicitly. Keep navigation deterministic, avoid AI calls, and preserve existing modes. Test on physical iPhone/iPad and desktop. No new paid services, production changes, or public deployment without approval.
This package is an export, not a new build. It has not been re-tested on a device in this turn.
