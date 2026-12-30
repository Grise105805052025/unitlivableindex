# [Audit] [2026-12-30] Map Explorer UX & Nearby Place Coverage Analysis

Focused Lead UI/UX Designer and Product Manager audit of the Map Explorer viewport and its underlying nearby-place data pipeline, triggered by visual inspection of a dense Makati evaluation (**Salcedo / Bel-Air / San Isidro corridor**).

---

## 1. Executive Summary

What initially appeared to be a map marker crowding bug turned out to be **two compounding failures**:

1. **Backend Data & Scoring Starvation (`P0`)**: A single Google Places `searchNearby` call mixes **13 unrelated amenity categories** under a hard `maxResultCount: 20` cap sorted strictly by **nearest distance**. In dense NCR districts like Makati or BGC, clinics, condo gyms, and convenience stores within 100–250m consume all 20 slots immediately—cutting off the remaining ~80% of the 1 km walking ring, starving out transit stations (`PNR Buendia`, bus hubs), hiding real walkability anchors (`S4`), and suppressing the **Walk to Transit** action.
2. **Map Framing, Marker Overlap & Legibility Gaps (`P1`–`P2`)**: Because the map relies on uncontrolled `defaultZoom` without fitting the active 1 km ring, the camera remains zoomed out across multiple districts while all 20 nearby pins pile up directly behind the center unit marker. Cryptic single-letter badges (`W`, `H`, `G`, `P`, `F`) lack a legend, markers fall below touch-target standards, and custom pins collide visually with Google's default base-map labels and icons.

---

## 2. Severity-Ranked Findings

### P0 — Data Integrity, Scoring Accuracy & Coverage Starvation

| # | Finding | Root Cause | User & Scoring Impact |
|---|---------|-----------|----------------------|
| **P0-1** | **Single-query "Top 20 Closest" starvation inside 1 km** | `POST /api/maps/evaluate-location` requests 13 types (`supermarket`, `grocery_store`, `pharmacy`, `convenience_store`, `laundry`, `gym`, `fitness_center`, `doctor`, `transit_station`, `subway_station`, `light_rail_station`, `bus_station`, `park`) in one `places:searchNearby` request with `maxResultCount: 20` and `rankPreference: 'DISTANCE'`. | All 20 slots fill within ~150–250m of a dense condo tower, leaving ~80% of the 1 km circle empty except for separate Water (`W`) and 2 km Hospital (`H`) queries. Real pharmacies, supermarkets, laundries, and parks 300–900m away can falsely score as **missing** in `S4`. |
| **P0-2** | **Transit stations starved out & `train_station` omitted** | Transit types share the same 20-item distance cap as ground-floor clinics/gyms/stores, and `train_station` (used by Google Places for PNR stations like PNR Buendia / Pasay Road) is omitted from `includedTypes`. | Nearest transit stops 400–800m away disappear from `nearbyPlaces`, silently hiding the **Walk to Transit** button even when PNR stations and bus hubs are visibly inside the 1 km ring, and risking degraded `S2` transit distance/count metrics. |
| **P0-3** | **2 km Hospital & Restaurant query contention** | `nearby2kmPromise` mixes `hospital` with `restaurant`, `fast_food_restaurant`, `hardware_store`, `courier_service`, and `post_office` under `maxResultCount: 20` (popularity-ranked). | Popular Makati/BGC restaurants consume most of the 20 slots, starving out hospitals and clinics inside 2 km. |
| **P0-4** | **Unbalanced `nearbyPlaces.slice(0, 24)` truncation** | The backend appends results in fetch order and slices blindly at 24 items. | Whichever categories dominate the first 20 slots crowd out other anchor types from ever rendering on the map. |

### P1 — Visual Hierarchy, Readability & Interaction Failures

| # | Finding | Observation | Impact |
|---|---------|-------------|--------|
| **P1-1** | **Severe center marker pile-up ("Pin Soup")** | 6+ circular markers stack directly behind the teal unit pin (`zIndex: 20`) with no clustering, offset, or multi-place disambiguation. | Users cannot read occluded categories or accurately tap individual pins on mobile or desktop. |
| **P1-2** | **Map stays stuck zoomed out on unit load** | `<GoogleMap>` uses uncontrolled `defaultZoom` and only calls `map.panTo(...)` when `evaluation` loads after initial empty-state mount (`zoom: 12`). | Viewport spans DLSU Manila to Bangkal and Greenbelt; the active neighborhood collapses into a tiny cluster at the center. |
| **P1-3** | **Cryptic single-letter badges with no visual legend** | Markers display bare letters (`W`, `H`, `G`, `P`, `F`, `24`, `L`, `+`, `T`) with no legend mapping symbols/colors to categories (`F` for Gym is especially non-obvious). | First-time renters must tap markers blindly to decode what each colored dot means. |
| **P1-4** | **Unexplained markers outside the 1 km circle** | Red `H` (Hospital) markers appear outside the 1 km teal ring (because hospitals are evaluated up to 2 km), with no visual distinction or boundary cue. | Looks like a rendering or radius calculation bug rather than intentional 2 km hospital coverage. |

### P2 — Base-Map Clutter, Touch Ergonomics & Control Polish

| # | Finding | Observation | Impact |
|---|---------|-------------|--------|
| **P2-1** | **Base-map label & icon collision** | Custom markers cover base-map text (`W` over `"Buendia"`, teal pin over `"Salcedo"`, `H` over `"Weekend Market"`), and Google's clickable default POI/bus icons compete visually with scored markers. | Visual noise and accidental Google POI popups instead of Livable Index anchor sheets. |
| **P2-2** | **Undersized marker touch targets & missing unit context** | Amenity markers are `28×28px` (`w-7 h-7`), below the `44×44px` touch target standard; the center teal pin shows no building label. | Difficult to tap accurately on phones; no quick visual confirmation of which tower is centered. |
| **P2-3** | **Unlabeled walkability ring & asymmetric top controls** | The 1 km ring lacks an inline label (`1 km · ~15m walk`), and the rounded `Drop Pin` button (`44px`, `rounded-xl`) clashes visually with Google's default sharp square fullscreen button (`40px`) on the top-right. | Minor polish inconsistency and missing at-a-glance spatial scale inside the map frame. |

---

## 3. Recommended Remediation

Proceed with the paired phased plan **`[Major] Map Explorer Coverage, Marker De-Cluttering & UX Overhaul`** (`major_map_explorer_coverage_and_ux_overhaul.md`), which fixes the backend category-balanced Places queries first and upgrades Map Explorer framing, clustering, icon-based markers, built-in filter legend, and 1 km/2 km clarity while keeping all 6-pillar scoring formulas completely unchanged.
