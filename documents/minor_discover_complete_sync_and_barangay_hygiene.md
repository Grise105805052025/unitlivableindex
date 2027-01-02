# [Minor] Discover Complete-State Sync, Zero-Quota Reopen & Barangay Hygiene

> **Status: Implemented** — 15-minute `sessionStorage` Complete-state sync, zero-quota scorecard reopen, `resolve-listing` caching, and Makati/NCR barangay hygiene are live and verified.

**Triggered by:** Live forensic crawl of **Salcedo Village → The Lerato** (`2026-12-30`).  
**Scope:** Keep Discover's `Complete (6/6)` state aligned with recently evaluated units across page reloads, eliminate redundant Google Places calls when opening already-complete cards, and clean up `"Brgy, Makati"` / Makati barangay lookup mismatches—without changing any core Livability Index scoring math.

---

## 1. Problem Summary (Confirmed via Live Crawl)

1. **RAM-only Discover state vs. warm 15-minute server cache:**
   - Unsaved evaluations are currently stored only in React state (`sessionCompleteEvals`), which wipes on reload. Because the server's 30-day preview cache intentionally stores only the 4 non-Google pillars (`S1`, `S2`, `S3`, `S6`), reloading drops recently audited buildings like **The Lerato** back to `Est. · 4/6` on Discover—even though the server's 15-minute `evalCache` and 30-day hazard cache still return the full `6/6` scorecard in ~0.4s when tapped.
2. **Redundant Google Places API calls on `View Scorecard`:**
   - Even when a Discover card already matches a `Complete (6/6)` saved or in-session evaluation and displays **`View Scorecard`**, tapping it still executes `handleScoreDiscoveredListing`, firing a fresh uncached `POST /api/maps/resolve-listing` (billable Google Places Text Search) plus `evaluate-location` and `hazards-and-sentiment`.
3. **Broken `"Brgy, Makati"` sublocality & missing Makati barangay tokens:**
   - Google Places returns a stub sublocality `"Brgy"` for **The Lerato** (`"7232 Malugay, Brgy, Makati..."`), causing Evaluate to store `barangay: "Brgy, Makati"`.
   - `CANONICAL_CITY_TOKENS` is missing common Makati barangays (`bel-air`, `san antonio`, `san lorenzo`, `urdaneta`, `magallanes`, `guadalupe`), and `completeEvaluationsForDiscover` passes `unit.barangay || unit.address` instead of combining both—risking lookup mismatches for saved units whose `barangay` omits `"Makati"`.

---

## 2. Proposed Changes

### A. 15-Minute `sessionStorage` Sync for Recent Complete (`6/6`) Evaluations
- **File:** `src/App.tsx`
- Persist `sessionCompleteEvals` in browser `sessionStorage` (`livable_session_complete_evals_v1`) with an explicit `expiresAt` timestamp (**15-minute TTL**, matching `server.ts`'s `evalCache` window) and a cap of 25 recent entries.
- Prune expired entries automatically on initial load and on every update.
- **Compliance note:** Using transient `sessionStorage` with a 15-minute TTL preserves Discover consistency across refreshes while keeping Google Maps Places data strictly out of permanent disk/cloud storage unless the user explicitly clicks **Save Unit**.

### B. Zero-Quota Direct Open for Already-Complete (`6/6`) Discover Cards
- **Files:** `src/components/DiscoverView.tsx`, `src/App.tsx`, `server.ts`
- Add an `onOpenCompleteEvaluation(matchedEval, listingContext)` callback (or handle directly inside `DiscoverView` → `App.tsx`) whenever `model.completeness === 'complete'` and `matchedEval` exists:
  - Immediately hydrate `activeEval` with `matchedEval` overlaid with the clicked listing's `monthlyRentPhp`, `floorAreaSqm`, `areaMedianPricePerSqm`, `sourcePortal`, and `sourceListingUrl`, collapse mobile inputs, and navigate to `Evaluate` with **zero Google Places or hazard API calls** when `targetCbdId` matches.
  - If the user changed `Target Work CBD` since the original evaluation (`matchedEval.targetCbdId !== payload.targetCbdId`), open immediately and refresh only `/api/maps/evaluate-location` using the already-known `placeId`, `lat`, and `lng` (skipping `/api/maps/resolve-listing` completely).
- Add a **15-minute in-memory cache** (`resolve:<normalized query>`) to `POST /api/maps/resolve-listing` in `server.ts` so repeat clicks on the same listing never burn duplicate Google Places Text Search requests.

### C. Barangay Sanitization & City-Token Lookup Hardening
- **Files:** `src/lib/listings.ts`, `src/App.tsx`, `server.ts`
- Add a small helper `sanitizeResolvedSublocality(sublocality)` used by `server.ts` (`/api/maps/evaluate-location`) to reject stub/non-name sublocality tokens (`Brgy`, `Brgy.`, `Barangay`, `District`, `District I`, `District 1`, etc.), falling back cleanly to a clean barangay hint or the city name (so **The Lerato** resolves cleanly to `"Bel-Air, Makati"` or `"Makati"` instead of `"Brgy, Makati"`).
- Pass optional `barangayHint` from `runLiveEvaluation` to `/api/maps/evaluate-location` so when Google returns a stub `"Brgy"`, the listing's real neighborhood (e.g., `"Bel-Air"`) is preserved.
- Expand `CANONICAL_CITY_TOKENS` in `src/lib/listings.ts` with missing NCR barangays (`bel-air`, `bel air`, `san antonio`, `san lorenzo`, `urdaneta`, `magallanes`, `guadalupe`, `bangkal`, `pioneer`, `kapasigan`, `valle verde`, `loyola heights`, `newport`) and compute Saved-unit lookup keys in `src/App.tsx` using `${unit.barangay} ${unit.address}` so saved units always match Discover cards reliably.

---

## 3. Non-Goals
- No changes to the 6-pillar Livability Index mathematical formulas, weights, or score tiers.
- No permanent server-side disk storage of Google Maps Places/Routes data (`S4`/`S5`).

---

## 4. Verification Plan
1. **Automated Tests (`npm test`):**
   - Add tests verifying `computeBuildingPreviewKey` resolves Makati barangays (`Bel-Air`, `San Antonio`, `San Lorenzo`) to `bldg:<alias>:makati`.
   - Add tests verifying stub sublocality sanitization strips `"Brgy"` / `"Brgy."` / `"District I"` cleanly.
   - Confirm full suite (`npm test`), `npm run lint`, and `npm run build` pass with zero errors.
2. **Live Verification Crawl (`Salcedo Village → The Lerato`):**
   - Evaluate **The Lerato**, reload the page without saving, search **Salcedo Village**, and confirm **The Lerato** still renders as **`Complete · 6/6`** with **`View Scorecard`**.
   - Click **`View Scorecard`** and verify **0** network requests to `/api/maps/resolve-listing` or `/api/maps/evaluate-location`.
   - Confirm **The Lerato** displays a clean barangay (`Bel-Air, Makati` or `Makati`) rather than `"Brgy, Makati"`.
