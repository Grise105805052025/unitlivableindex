# [Minor] Graceful Quota Fallback & Production Server Readiness

> **Status: Implemented** — Zero-Quota `4/6` Scorecard fallback mode (including `mapsWalkabilityUnavailable` dynamic `S4` handling, `PlaceSearchInput` zero-quota search fallback, and calm Evaluate retry banner), real JSON `GET /api/health`, `/api/*` JSON `404` catch-all, production `Cache-Control` headers, graceful `SIGTERM`/`SIGINT` shutdown, and native `node server.ts` `.ts` import compatibility are live and verified (`79/79` tests passing).

Implementation plan for the second Release 1.0 Track A launch-readiness item in `product_roadmap_proposals.md`: ensuring temporary Google Maps quota limits (`429`) degrade smoothly into a useful **Zero-Quota `4/6` Scorecard + Manual Ocular Audit** mode instead of dead-ending renters, and hardening `server.ts` so `NODE_ENV=production npm start` (`node server.ts`) runs cleanly with real health checks, proper cache headers, and graceful shutdown.

---

## 1. Objectives & Non-Goals

### Objectives
1. **Zero Hard Dead-Ends on Google Maps Quota (`429`)**: When Google Places or Routes hits a quota limit (`RESOURCE_EXHAUSTED` / `OVER_QUERY_LIMIT`) or is temporarily unavailable, keep Discover-to-Evaluate handoffs and direct Evaluate audits working via our zero-quota stack (**Barangay Rent Medians `S1` + Sakay.ph GTFS `S2` routes + PHIVOLCS/UP NOAH/News RSS `S3` + Condo Fiber Registry `S6`**) so renters immediately receive a live, dynamically re-weighted `4/6` scorecard and can still record `S4`/`S5` ocular observations manually.
2. **Real `GET /api/health` & Clean API `404` Handling**: Implement a true JSON `/api/health` readiness endpoint (currently missing and silently served as `text/html` by the SPA fallback!) and guarantee unknown `/api/*` paths return JSON `404` instead of `index.html`.
3. **Production-Grade Static Serving & Cache-Control**: Serve Vite content-hashed `/assets/*` with long-term immutable caching while keeping `index.html`, `manifest.webmanifest`, and PWA service worker files strictly `no-cache` so deploys update immediately for returning users.
4. **Native `node server.ts` Boot Verification (`npm start`)**: Fix the 24 extensionless relative `.ts` imports across `server.ts`, `server/*.ts`, and shared `src/lib/*.ts` so `NODE_ENV=production npm start` (`node server.ts` on Node 22) starts cleanly without `ERR_MODULE_NOT_FOUND`, and add graceful `SIGTERM`/`SIGINT` shutdown handling.

### Non-Goals
- No changes to any 6-pillar scoring math, weights, penalty magnitudes, or confidence tiers (`src/lib/scoring.ts`).
- No fabricated or mock Google Maps walkability, commute time, or review data—Maps-only fields remain transparently `null`/empty in fallback mode and are dynamically re-weighted out until live Maps recovers or the renter records `[Field-verified]` ocular overrides.
- Keep the existing mandatory Case A Google Maps quota banner in `src/App.tsx` intact whenever `gmp-quota-exceeded` fires.

---

## 2. Part 1 — Graceful Zero-Quota `4/6` Fallback Mode

### A. Backend Fallback in `POST /api/maps/resolve-listing` (`server.ts`)
Currently, if Google Places Text Search returns `429` or `5xx` (or `apiKey` is missing), the route aborts with `429`/`502`/`503` and Discover's **Score Livability** button dead-ends on an error message.
- **Upgrade**: When `apiKey` is missing, `resp.status === 429` / `RESOURCE_EXHAUSTED` / `OVER_QUERY_LIMIT`, or Places Text Search fails transiently:
  1. Call our existing ODbL-compliant zero-quota `geocodeBuildingFree({ buildingKey, buildingName, barangay, city })` from `server/previewEngine.ts` (`Photon → Nominatim → curated Metro Manila area centroid`, 30-day cached).
  2. Return `200` with:
     ```ts
     {
       placeId: `pin_${geo.lat.toFixed(5)}_${geo.lng.toFixed(5)}`,
       buildingName: buildingName.trim(),
       address: geo.displayLabel || [barangay, city].filter(Boolean).join(', ') || 'Metro Manila',
       lat: geo.lat,
       lng: geo.lng,
       fallbackMode: 'zero_quota_geocode',
       mapsQuotaExceeded: isQuotaError,
       fallbackReason: isQuotaError ? 'maps_quota_exceeded' : 'maps_unavailable',
     }
     ```
  3. Keep `400` validation for empty inputs unchanged. Never store Google Maps coordinates on disk (`geocodeBuildingFree` only caches free OSM/centroid coordinates).

### B. Backend Fallback in `POST /api/maps/evaluate-location` (`server.ts`)
Currently, when `quotaExceeded` triggers on Place Details (line 496) or Nearby/Routes (lines 670–682), the endpoint returns `429` and throws away the already-computed zero-quota Sakay.ph transit coverage and barangay median.
- **Upgrade**: Extract a clean helper `buildZeroQuotaEvaluateFallback(...)`:
  1. Keep all `400` input validations (`lat`, `lng`, `placeId` format) strictly intact.
  2. When `apiKey` is missing or `quotaExceeded === true` (either at Place Details or during Nearby/Routes):
     - Resolve `sakayCoverage = await lookupSakayRouteCoverage(lat, lng).catch(() => null)` (zero quota, local GTFS index).
     - Resolve `barangayMedian = computeBarangayMedian(cleanBarangay || address || buildingName, targetCbdId)` (zero quota).
     - Return `200` with:
       - `fallbackMode: 'zero_quota_preview'`
       - `mapsQuotaExceeded: Boolean(quotaExceeded)`
       - `fallbackReason: quotaExceeded ? 'maps_quota_exceeded' : 'maps_unavailable'`
       - Clean `buildingName`, `address`, `barangay`, `barangayMedian`, `estimatedMedianPhpPerSqm`
       - `signals` containing Sakay.ph `S2` route fields (`sakayRoutesWithinWalk`, `sakayRoutesInBarangay`, `sakayModesWithinWalk`, `sakayRouteNames`) while Maps-dependent fields (`peakCommuteMinutes`, `offPeakCommuteMinutes`, `nearbyPlaces`, `googleRating`, `sampleReviews`, etc.) stay cleanly `null`/empty so `computeLivableScorecard` re-weights across the available pillars cleanly.
     - Do **not** cache fallback payloads into the 15-minute `evalCache`, so clicking **Retry Full 6/6 Check** immediately attempts a fresh live Maps query.

### C. Frontend Zero-Quota Handling (`src/App.tsx` + `src/components/PlaceSearchInput.tsx`)
1. **`src/App.tsx` (`runLiveEvaluation` & `handleScoreDiscoveredListing`)**:
   - Add `const [mapsFallbackInfo, setMapsFallbackInfo] = useState<{ reason: string; buildingName: string } | null>(null);` (cleared when starting a new evaluation or loading a benchmark).
   - If `resolve-listing` or `evaluate-location` returns `mapsQuotaExceeded: true`, still dispatch `window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'))` so the mandatory top quota banner renders—**without throwing**!
   - If `evaluate-location` returns `fallbackMode === 'zero_quota_preview'`, set `mapsFallbackInfo`, populate `activeEval` with the zero-quota `S1` + `S2` signals, and **proceed directly into Stage 2 (`runHazardIntelligence`)** so `S3` (PHIVOLCS/UP NOAH/News RSS) and `S6` (Condo Fiber Registry) complete automatically!
   - Render a calm, non-blocking amber **Zero-Quota Fallback Card** right above the Evaluate scorecard whenever `mapsFallbackInfo` is active:
     - Plain-language explanation: *"Live Google Maps walkability, rush-hour commute, and resident reviews are temporarily paused—showing your Zero-Quota 4/6 Scorecard (`S1`, `S2` routes, `S3`, `S6`). Tap Pillar `S4` or `S5` anytime to add ocular viewing notes."*
     - Two `min-h-[44px]` actions: **Retry Full 6/6 Check** (re-runs `runLiveEvaluation` on the active unit) and a subtle **Dismiss** (`X`) control.
2. **`src/components/PlaceSearchInput.tsx`**:
   - If Google Places Autocomplete fails with `OVER_QUERY_LIMIT` / `RESOURCE_EXHAUSTED` or `placesLib` is unavailable when the renter has typed `>= 3` characters, display a clean inline fallback button inside the dropdown: **`Use Zero-Quota Search for "<query>"`** (`min-h-[44px]`), calling `/api/maps/resolve-listing` (which transparently falls back to `geocodeBuildingFree`) so Evaluate search stays usable even without Google Places autocomplete.

---

## 3. Part 2 — Production Server Readiness (`server.ts` & Shared Imports)

### A. Explicit `GET /api/health` Readiness Endpoint (`server.ts`)
Mount `app.get('/api/health', ...)` before any Vite or static middleware (and exempt it from rate-limit fatigue or keep it lightweight) returning HTTP `200` JSON:
```json
{
  "status": "ok",
  "env": "production",
  "uptimeSeconds": 42,
  "distReady": true,
  "capabilities": {
    "mapsConfigured": true,
    "geminiConfigured": true
  }
}
```
- Never exposes API keys, project secrets, host internals, or stack traces.
- Also works cleanly in dev mode (`distReady` checks `fs.existsSync(path.join(distPath, 'index.html'))`).

### B. JSON `404` Guard for Unknown `/api/*` Routes (`server.ts`)
Right after all `/api/*` handlers (before Vite middleware / production static serving), mount:
```ts
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});
```
Guarantees typos, stale clients, and health/API probes never receive `200 text/html` SPA markup for missing API endpoints.

### C. Production Static Serving & Cache-Control Hygiene (`server.ts`)
Upgrade the `else` (`NODE_ENV === 'production'`) branch in `startServer()`:
1. Check `fs.existsSync(path.join(distPath, 'index.html'))` on startup; log a clear actionable warning if `npm run build` hasn't been run yet.
2. Serve `dist/assets` with `express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '1y' })`.
3. Serve `dist` root files with custom `setHeaders`:
   - `index.html`, `sw.js`, `registerSW.js`, `manifest.webmanifest`, and `workbox-*.js` → `Cache-Control: no-cache, no-store, must-revalidate`.
   - Other static files (icons, `.webp` assets) → `Cache-Control: public, max-age=86400`.
4. SPA catch-all `app.get('*', ...)` sends `dist/index.html` with `Cache-Control: no-cache, no-store, must-revalidate` (returning `503` plain text if `dist/index.html` is missing).

### D. Native `node server.ts` Compatibility & Graceful Shutdown
1. **Explicit `.ts` Extensions on Server Import Graph**:
   - Update the 24 relative imports in `server.ts`, `server/marketStore.ts`, `server/previewEngine.ts`, `server/listingAdapters.ts`, `server/hazardIntelligence.ts`, and the 3 server-imported `src/lib/{benchmarks,listings,mapUtils}.ts` files to include explicit `.ts` extensions (`'./src/lib/benchmarks.ts'`, `'./scoring.ts'`, etc.).
   - Fully supported by existing `tsconfig.json` (`"allowImportingTsExtensions": true`), Vite 8, `tsx`, and Node 22 native TypeScript execution (`npm start` = `node server.ts`).
2. **Graceful `SIGTERM` / `SIGINT` Shutdown (`server.ts`)**:
   - Register signal handlers in `startServer()` that call `httpServer.close(...)` with a 5-second fallback exit so container/Cloud Run rollouts drain in-flight requests cleanly.

---

## 4. Files to Update

1. **`server.ts`** — Add `GET /api/health`, `/api/*` JSON `404` catch-all, zero-quota fallback helpers in `/api/maps/resolve-listing` and `/api/maps/evaluate-location`, production static cache-control headers, graceful shutdown, and `.ts` relative import extensions.
2. **`server/marketStore.ts`, `server/previewEngine.ts`, `server/listingAdapters.ts`, `server/hazardIntelligence.ts`** — Add explicit `.ts` extensions on relative imports for native `node server.ts` execution.
3. **`src/lib/benchmarks.ts`, `src/lib/listings.ts`, `src/lib/mapUtils.ts`** — Add explicit `.ts` extensions on relative imports for native `node server.ts` execution.
4. **`src/App.tsx`** — Handle `fallbackMode === 'zero_quota_preview'` & `mapsQuotaExceeded` without aborting Stage 2 hazard/fiber scoring, render the calm Evaluate Zero-Quota Fallback banner with **Retry Full 6/6 Check**, and preserve the mandatory Case A Maps quota banner.
5. **`src/components/PlaceSearchInput.tsx`** — Add inline zero-quota search fallback option when Google Places Autocomplete is unavailable or quota-limited.
6. **`tests/api-and-hygiene.test.ts`** — Add automated tests verifying:
   - `GET /api/health` returns `200` `application/json` with `{ status: 'ok', capabilities }` and zero leaked keys.
   - `GET /api/nonexistent-endpoint` returns `404` `application/json` (never `200 text/html`).
   - `buildZeroQuotaEvaluateFallback` / zero-quota fallback contract returns `fallbackMode: 'zero_quota_preview'` with Sakay.ph & barangay median signals and zero fabricated Maps reviews.
7. **Post-Implementation Doc Sync** *(per `project_rules.md`)* — Mark this plan `> **Status: Implemented**`, update `documents/product_roadmap_proposals.md` and `documents/test_proposal.md`, and mirror all updates identically to the artifacts directory.

---

## 5. Verification Plan

1. **Automated Suite & Type Checks**:
   - `npm run lint` (`tsc --noEmit`), `npm run build`, and `npm test` (all 75 existing tests + new health/404/fallback tests passing).
2. **Real Production Server Smoke Test (`NODE_ENV=production node server.ts`)**:
   - Boot `NODE_ENV=production PORT=3099 node server.ts` cleanly against built `dist/` (proving native `npm start` works with zero `ERR_MODULE_NOT_FOUND`), verify:
     - `GET /api/health` → `200 application/json` (`env: "production"`, `distReady: true`)
     - `GET /api/does-not-exist` → `404 application/json`
     - `GET /` → `200 text/html` with `Cache-Control: no-cache, no-store, must-revalidate`
     - `GET /assets/<hashed>.js` → `200` with `Cache-Control: public, max-age=31536000, immutable`
     - Clean `SIGTERM` shutdown exit code `0`.
3. **Live UI Verification (Mobile `390×844` & Desktop `1280×800`)**:
   - Intercept `/api/maps/evaluate-location` in Playwright to return a simulated `fallbackMode: 'zero_quota_preview', mapsQuotaExceeded: true` payload and verify:
     - Evaluate renders the live `4/6` Scorecard (`S1`, `S2`, `S3`, `S6`) cleanly without dead-ending.
     - Both the mandatory top quota banner and the calm Evaluate **Zero-Quota Fallback** banner with **Retry Full 6/6 Check** render cleanly with `0px` horizontal overflow and `>=44px` touch targets.
