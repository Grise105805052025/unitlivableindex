# [Major] Map Explorer Coverage, Marker De-Cluttering & UX Overhaul

> **Status: Implemented** — Category-isolated 5-query nearby search, balanced pin selection (`selectBalancedNearbyPlaces`), zoom-aware clustering, Lucide markers, live filter legend, and 1 km/2 km walkability rings are live and verified.

Phased remediation plan addressing every P0–P2 finding from `[Audit] [2026-12-30] Map Explorer UX & Nearby Place Coverage Analysis`.

---

## 1. Objectives & Non-Goals

### Objectives
1. **Eliminate Nearby-Place Category Starvation (`S2` & `S4` Accuracy)**: Ensure dense NCR districts (Makati, BGC, Ortigas, Mandaluyong) return balanced, representative anchors across the full 1 km walking ring—and never starve out transit stations, supermarkets, pharmacies, laundries, parks, or 2 km hospitals.
2. **Eliminate "Pin Soup" & Poor Framing**: Automatically frame the 1 km walking ring on load, dynamically cluster colliding markers at low/mid zoom, and provide a smooth zoom-expand or multi-place picker when anchors share the same city block or building footprint.
3. **Make Every Marker Self-Explanatory & Effortless to Tap**: Replace cryptic letters (`F`, `W`, `L`) with universal icons, turn the layer filter bar into a color-coded legend with live counts, clearly distinguish 1 km walk anchors from 2 km hospitals, clean up control geometry, and restore reliable **Walk to Transit** access.

### Non-Goals
- **Zero scoring math changes**: All 6-pillar formulas, weights, penalty magnitudes, and tier thresholds remain untouched. Only the *completeness and accuracy of the raw nearby signals* fed into `S2`/`S4` improves.
- **No permanent Google Maps disk caching**: All Google Places responses continue to live strictly in the 15-minute in-memory `evalCache` (and 15-minute `sessionStorage` sync).

---

## 2. Phased Implementation Plan

### Phase 1 — Backend Category-Balanced Places Coverage (`server.ts` + helper module)
1. **Split the Overloaded 1 km & 2 km `places:searchNearby` Queries**:
   Replace the 2 contending queries with 5 focused, non-competing parallel queries (still cached together for 15 minutes in `evalCache`, and 0 calls when reopening a Complete card):
   - **`nearbyTransit1km`** (`radius: 1000m`, `rankPreference: 'DISTANCE'`, `maxResultCount: 10`):
     `['subway_station', 'light_rail_station', 'train_station', 'transit_station', 'bus_station']`
     *(Adds `train_station` so PNR Buendia / Pasay Road / España stations are reliably captured and **Walk to Transit** surfaces consistently.)*
   - **`nearbyEssentials1km`** (`radius: 1000m`, `rankPreference: 'DISTANCE'`, `maxResultCount: 16`):
     `['supermarket', 'grocery_store', 'pharmacy', 'laundry']`
   - **`nearbyConvenienceLifestyle1km`** (`radius: 1000m`, `rankPreference: 'DISTANCE'`, `maxResultCount: 16`):
     `['convenience_store', 'gym', 'fitness_center', 'park']`
   - **`nearbyHealthcare2km`** (`radius: 2000m`, `rankPreference: 'DISTANCE'`, `maxResultCount: 12`):
     `['hospital', 'medical_clinic', 'doctor']`
     *(Computes `hasHospital2km` for hospitals `<= 2000m` and `hasUrgentClinic1km` for clinics/doctors `<= 1000m`, without competing against restaurants.)*
   - **`nearbyFoodDelivery2km`** (`radius: 2000m`, `rankPreference: 'POPULARITY'`, `maxResultCount: 20`, minimal field mask `places.id,places.location,places.priceLevel,places.regularOpeningHours`):
     `['restaurant', 'fast_food_restaurant', 'hardware_store', 'courier_service', 'post_office']`
     *(Preserves `deliveryHubsWithin2km`, `open247Within500m`, and `groceryAffordabilityTier` price samples cleanly.)*
   - Keep `waterStationPromise` (`places:searchText`, `"water refilling station"`, `maxResultCount: 4`, `radius: 750m`) and `sakayPromise` (zero-cost local GTFS).
2. **Balanced Per-Category Map Selection Helper (`selectBalancedNearbyPlaces`)**:
   - Deduplicate all returned places by `place.id` (falling back to normalized name + rounded coordinates).
   - Replace the naive `mappedPlaces.slice(0, 24)` with a deterministic **per-category balanced selector** (up to ~42 total pins, e.g., up to 6 transit, 6 grocery, 5 pharmacy, 5 convenience, 4 water, 4 laundry, 4 gym, 4 park, 4 hospital/clinic) sorted by distance within each category—guaranteeing both nearest anchors *and* outer-ring coverage across the 1 km circle.
   - Keep all boolean `S4` anchor flags (`hasGrocery15Min`, `hasPharmacy15Min`, `hasConvenience15Min`, `hasWaterStation15Min`, `hasLaundry15Min`, `hasHospital2km`, `hasUrgentClinic1km`, `hasGym1km`, `hasParkWithin1km`) computed from the full deduplicated set before capping map pins.

### Phase 2 — Map Camera Framing, Clustering & Multi-Place Disambiguation (`src/components/MapExplorer.tsx`)
1. **Auto-Fit Camera to 1 km Walkability Ring**:
   - When `evaluation` changes (or mounts with a unit), fit the map viewport cleanly to the 1 km circle's bounding box (`map.fitBounds(circle.getBounds(), padding)`) and clamp zoom so the full 1 km ring sits centered with breathing room—never stuck at the empty-state overview zoom (`12`).
   - Add a **Recenter** floating icon button (`LocateFixed`) alongside the top-left controls so users can snap back to the unit & 1 km ring anytime.
2. **Zoom-Aware Dynamic Pin Clustering & Multi-Place Picker**:
   - Track current map `zoom` cleanly (`onZoomChanged`) and run a lightweight pure-TypeScript spatial clustering helper (`clusterNearbyPlaces`) that groups pins falling within a zoom-adaptive distance threshold (~36px screen separation) and clears the immediate condo pin footprint cleanly.
   - Render clusters as crisp dark-slate circular badges (`bg-slate-900/95 text-white border-2 border-white shadow-md`) showing the member count (`+4`, `6`) with a subtle tooltip of categories inside.
   - Clicking a **cluster**:
     - If members are spread out (`> 35m` apart) and zoom `< 17`: smoothly zoom/pan into the cluster bounds so individual pins separate naturally.
     - If members share the same building/block (`<= 35m` apart) or zoom `>= 17`: open a clean **bottom multi-place picker sheet** listing every anchor at that spot (icon, category, name, distance, walk minutes, Google Maps link) so **zero pins are ever unreachable**.
3. **1 km vs. 2 km Spatial Clarity**:
   - Render a subtle inline pill marker at the top edge of the teal ring: **`1 km · ~15m walk`**.
   - Visually differentiate 2 km hospitals located beyond 1 km (`distanceMeters > 1000`) with a subtle dashed outer ring on the marker and a clear `"1.4 km (2 km radius)"` badge inside the preview sheet; optionally show a faint dashed `2 km` reference circle when the user filters specifically to **Hospital**.

### Phase 3 — Visual Language, Icons, Built-In Filter Legend & Control Polish (`src/components/MapExplorer.tsx`)
1. **Universal Icons Instead of Cryptic Letters**:
   - Replace bare letters (`W`, `H`, `G`, `P`, `F`, `L`, `T`) inside markers with crisp `lucide-react` icons (`TrainFront`, `ShoppingCart`, `Clock`, `Pill`, `Cross`, `Droplets`, `Shirt`, `Dumbbell`, `Trees`) inside high-contrast white-ringed circles (`w-8 h-8` visible disc inside an accessible `44×44px` hit target wrapper).
   - Keep `aria-label` and `title` on every marker and cluster for accessibility.
2. **Color-Coded Category Filter Rail (Built-In Legend)**:
   - Enhance each category chip in the top horizontal filter bar with a matching colored dot/icon and live count badge (e.g., `Transit 4`, `Grocery 6`, `Pharmacy 5`, `Parks 3`), eliminating the need for a separate legend panel while keeping the unified Maps chip styling (`rounded-xl`, `min-h-[44px]`).
   - Dim or show `0` gently for categories with no anchors found so users have immediate transparency.
3. **Clean Base Map & Symmetric Floating Controls**:
   - Set `clickableIcons={false}` on `<GoogleMap>` so Google's default POI popups never intercept taps intended for Livable Index markers or Drop Pin mode.
   - Disable Google's mismatched square default fullscreen control (`fullscreenControl={false}`) and align all floating actions (`Walk to Transit`, `Drop Pin`, `Recenter`) with consistent `rounded-xl`, `min-h-[44px]`, crisp border/shadow styling.
   - Add a compact, subtle unit name label pill beneath the center teal pin (e.g., `The Lerato`) so users immediately recognize the anchored building.

### Phase 4 — Tests, Live Verification & Cleanup
1. **Automated Unit Tests**:
   - Add unit tests covering `selectBalancedNearbyPlaces` (verifying category fairness, deduplication, transit preservation, and `>1 km` hospital retention) and `clusterNearbyPlaces` (verifying zoom-dependent grouping, same-building cluster retention, and single-pin passthrough when zoomed in).
2. **Live Verification (Makati / Salcedo Village → The Lerato)**:
   - Verify via live server & headless Chromium across Mobile (`390×844`) and Desktop (`1280×800`) that:
     - All 1 km categories (including **Transit** / PNR Buendia, groceries, pharmacies, parks, laundries, gyms, water) populate across the full 1 km ring rather than collapsing into a 200m center blob.
     - **Walk to Transit** appears reliably and draws a walking route cleanly.
     - Auto-fit frames the 1 km ring properly on load with zero overlapping unclickable markers.
     - All unit tests, `npm run lint`, and `npm run build` pass.
3. **Cleanup & Docs Sync**:
   - Delete the temporary chat-attached screenshot `/public/assets/aistudio/image_a4f813f8.png` once verified (per `project_rules.md` Section 1).
   - Update `/documents/test_proposal.md` and `/documents/product_roadmap_proposals.md` (mirrored to artifacts).

---

## 3. Files Expected to Change
- `src/lib/mapUtils.ts` *(new lightweight pure helper module for `selectBalancedNearbyPlaces` and `clusterNearbyPlaces`)*
- `server.ts` *(split 1 km / 2 km Places queries + `train_station` + balanced place selection)*
- `src/components/MapExplorer.tsx` *(auto-fit 1 km bounds, zoom-aware clustering, multi-place cluster sheet, Lucide marker icons, built-in color/count filter legend, 1 km ring label, `clickableIcons={false}`, Recenter button, `44px` hit targets)*
- `tests/mapUtils.test.ts` *(new unit test suite)*
- `/documents/test_proposal.md` & `/documents/product_roadmap_proposals.md` *(+ artifact mirrors)*
