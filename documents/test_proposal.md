# Test Proposal

Living test specification used to define automated unit/integration tests and manual verification criteria for every new feature moving forward.

## 1. Automated Test Suite (`npm test` — 82/82 Passing across 8 Suites)

### Suite 1: Backend API Integration & Security Hygiene (`tests/api-and-hygiene.test.ts` — 22 tests)
1. Live discovery feed endpoint availability & zero-quota default response contract (no Search warnings).
2. Listing search filtering and normalization.
3. Market median lookup and fallback behavior.
4. `POST /api/maps/resolve-listing` input validation & real Metro Manila building resolution.
5. `POST /api/maps/evaluate-location` rejects invalid coordinates cleanly (`400`).
6. `POST /api/intelligence/hazards-and-sentiment` validates required fields and responds cleanly.
7. `POST /api/listings/record-observation` rejects invalid `buildingName`, `monthlyRentPhp < 1000`, or `floorAreaSqm < 6` (`400`) and updates anonymized barangay medians on valid input.
8. Security hygiene: verifies `.gitignore`, `firestore.rules` ownership guards, share PII hygiene, and zero `GEMINI_API_KEY` leaks in `dist/`.
9. HTTP security headers: verifies `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and absence of `X-Powered-By` on `/api/health`.
10. Input validation: verifies `400` rejection of non-object JSON bodies (`[]`), out-of-range coordinates (`lat: 999`), and invalid `placeId` characters (`../bad/place`).
11. Cross-origin cache write protection: verifies `403` rejection of cross-origin `Origin: https://evil.example` requests to `POST /api/listings/sync-preview-cache` and `POST /api/listings/record-observation`.
12. External link scheme validation: verifies `isSafeHttpUrl` blocks `javascript:`, `data:`, `vbscript:`, and `file:` schemes while accepting `http://` and `https://`.
13. User-scoped Firestore document IDs: verifies `deriveScopedEvaluationDocId` generates distinct, idempotent, `firestore.rules`-compliant (`<= 128` chars, `^[a-zA-Z0-9_-]+$`) IDs for multiple users saving the same shared place.
14. Trust manifest URL safety: verifies all attributed `TRUST_DATA_SOURCES` links use `https://` and pass `isSafeHttpUrl`.
15. Trust manifest 6-pillar weight sync: verifies `TRUST_PILLAR_SUMMARIES` covers `S1`–`S6` in order with balanced weights summing to `100%`.
16. Trust sheet iframe & Tailwind hygiene: verifies `TrustMethodologySheet.tsx` contains zero `window.alert`, `window.confirm`, `window.open`, and zero inline `style=` attributes.
17. `GET /api/health` JSON readiness endpoint: verifies `200 application/json`, `Cache-Control: no-store`, `status === "ok"`, `distReady` boolean, and `capabilities` flags.
18. Unknown `/api/*` JSON 404 catch-all: verifies unknown `/api/` routes return `404 application/json` (`{ error }`) instead of SPA HTML.
19. Native Node 22 ESM import hygiene: verifies all 9 files in the `server.ts` import graph use explicit `.ts` extensions on relative imports so `NODE_ENV=production npm start` boots cleanly.
20. SEO & social head metadata: verifies `index.html` `<title>` (30–60 chars with `UN?T` + `Livable Index`), meta description (120–160 chars), canonical link, OpenGraph/Twitter tags, and valid parseable `WebApplication` JSON-LD.
21. Static social card & package metadata: verifies `public/og-preview.png` has valid PNG header and exact `1200×630` dimensions, `public/robots.txt` disallows `/api/`, and `package.json` replaces boilerplate `react-example` / `0.0.0`.
22. Living docs accuracy hygiene: verifies `README.md` retains `Proof of Concept` status and zero stale `67`/`72` test counts or legacy 5-pillar / 8-slide references remain in `README.md`, `implementation_plan.md`, and `/wiki/`.

### Suite 2: Listing Parser, PII Redaction & Deduplication (`tests/listings.test.ts` — 14 tests)
1. Strips PH mobile numbers, Metro Manila landlines, emails, and contact handles.
2. Parses messy Facebook Marketplace condo posts accurately without PII.
3. Parses shorthand `"k"` rent notation (e.g., `18.5k/mo`) and studio units.
4. Validates safe HTTP/HTTPS URLs and rejects `javascript:` / `data:` payloads.
5. Detects all supported Philippine rental portals (including Hoppler and FilipinoHomes) from URLs.
6. Computes instant zero-API-cost S1 Value Preview verdicts accurately.
7. Parses live Hoppler HTML cards cleanly with neighborhood extraction and metrics.
8. Parses live FilipinoHomes HTML cards cleanly and skips "Price on request" entries.
9. Consolidates cross-portal duplicates with developer-prefix variations within `±2 sqm` & `±8%` rent tolerance, retaining lowest observed rent.
10. Builds safe external Browse & Paste search URLs for WAF-blocked portals (Lamudi, Rentpad, Carousell, Facebook Marketplace).
11. Extracts actual NCR cities and cleans fused city/trailing-comma DotProperty titles on broad `"Metro Manila"` searches and cached records.
12. Strips embedded `"— 31 sqm"` / `"(31 sqm)"` artifacts from FilipinoHomes barangay/title strings and recovers `floorAreaSqm`.
13. Normalizes Makati and NCR barangay-only strings (`Bel-Air`, `San Antonio`, `San Lorenzo`, `Pioneer`, `Loyola Heights`) into canonical city building preview keys.
14. Rejects Google Places stub sublocality tokens (`Brgy`, `Brgy.`, `Barangay`, `District I`) and preserves clean barangay hints (`Bel-Air, Makati`).

### Suite 3: Split-TTL Market Store & Barangay Medians (`tests/marketStore.test.ts` — 3 tests)
1. Caches discovery feed with 48h TTL and detects price drops on matching `dedupeKey`.
2. Enforces sample-size guardrails (`baseline` <3, `preliminary` 3–7, `verified` >=8) and rejects outliers/bedspaces.
3. Caches non-Maps hazard profiles for 30 days and stores zero Google Maps Places/Routes data on disk.

### Suite 4: Six-Pillar Scoring Engine (`tests/scoring.test.ts` — 14 tests)
1. All persona presets sum cleanly to `1.00` across all six pillars (`w1`–`w6`).
2. Uneven custom weights normalize proportionally, legacy 5-weight payloads auto-migrate with a `~5%` `w6` share, and all-zero falls back safely.
3. S1 Value for Money asymptotic log-ratio curve anchored at `75` for exact median (`0.50x → 97`, `0.70x → 91`, `1.00x → 75`, `1.40x → 27`, invalid `<=0` → missing).
4. Sakay.ph route coverage (`computeSakayRouteCoverageScore`) ensures higher absolute route counts beat tiny-barangay 100% ratios and awards the `+5` multi-modal bonus.
5. S2 pure physical mobility (`0.30*tDist + 0.30*tRoutes + 0.40*tTraffic`) runs independently of Fiber ISP.
6. S3 flood (`-50`), fault (`-30`), and fire (`0/-10/-25`) penalties, capped ocular sprinkler mitigation (`min(5, firePenalty)`), narrow-alley `-10` deduction, and field overrides.
7. S4 7-anchor 100-pt rubric (Grocery `+18`, 24/7 Convenience `+14`, Pharmacy `+10`, Hospital `+10` / Urgent Clinic `+6` fallback, Water `+6`, Laundry `+5`, Gym `+5`, Affordability `14/9/4`, Delivery `10/5/0`, Park/Quiet `8/4/0`).
8. S5 Bayesian `<10` review safeguard and red-flag penalties.
9. S6 Digital Connectivity with fiber-only dynamic fallback, blended `70/30` indoor mobile signal, and unchecked missing state.
10. Dynamic weight re-normalization across 6 pillars and updated 6-pillar confidence tiers (`6/6` or `5/6 >= 82%` weight → High).
11. Maps score thresholds to unified 4-tier `ScoreTier` labels (`Strong` 80–100, `Good` 65–79, `Fair` 50–64, `Weak` 0–49).
12. Uses unified Traffic Tax dot thresholds (`getTrafficTaxDotClass`) and exposes `S4.details.hasWater` consistently.
13. Keeps sample benchmarks free of pre-filled personal notes (`notes === ''`) while retaining read-only `benchmarkSummary`.
14. Zero-quota `S4` fallback handling: verifies `mapsWalkabilityUnavailable: true` marks `S4` as `missing` (`score: null`) until the renter adds an ocular walkability override (`overridden`).

### Suite 5: One-Tap Shareable Scorecard Summary (`tests/shareScorecard.test.ts` — 6 tests)
1. Formats single-unit summary with 6 pillars, Sakay.ph routes, fire risk, `X/7` daily/health anchors, `₱` currency (zero `PHP`), and `[Field-verified]` overrides.
2. Evaluates Hospital/Urgent Clinic fallback properly in `countWalkAnchors`.
3. Includes PII-redacted personal notes when opted in, truncates overly long notes, and never leaks raw Google reviews.
4. Handles missing pillar data (including `S5` and `S6`) and missing commute Traffic Tax gracefully.
5. Ranks 3-unit comparisons highest score first, marks tied Top Picks, includes `S6` and fire risk, uses `₱` currency, and filters unsafe URLs.
6. Produces clean URL-safe PNG filenames for single and multi-unit shares.

### Suite 6: Direct PH Hazard & Deep Spatial Intelligence (`tests/hazardIntelligence.test.ts` — 11 tests)
1. Computes accurate PHIVOLCS West Valley Fault perpendicular distances and tiers across Metro Manila landmarks (`lt_200m`, `200m_to_1km`, `gt_1km`).
2. Classifies Metro Manila UP NOAH barangay flood susceptibility baselines cleanly (`low`, `medium`, `high`).
3. Parses Google News PH RSS XML and excludes stale (>36m), grass/rubbish, drill, and negative/false fire alarms.
4. Extracts Fiber ISPs and indoor mobile signal from Google Reviews merged with the Metro Manila Condo Fiber Registry.
5. Extracts clean barangay and city query terms from Metro Manila addresses.
6. Builds deterministic Direct PH hazard profiles with flood escalation, high-alarm fire classification, and zero Search grounding quota usage.
7. Classifies Open-Meteo 5-point elevation grids into elevated ridges vs. low-lying flood basins.
8. Parses OSM Overpass elements for nearest waterway, fire station, arterial road, and narrow service alleys.
9. Enriches Direct PH hazard profiles with Deep Spatial elevation, OSM proximity, and building-level RSS citations (`deep_spatial_verified`).
10. Rejects dining, lifestyle, PPP seminar, corporate-earnings, and halted-project false positives (`Philstar Life`, `Philippine Primer`, PPP Code sessions, `MAP: Makati Subway Project`) while accepting genuine Metro Manila fires, power/water outages, floods, and roadworks.
11. Enforces barangay/city geographic relevance (preventing cross-city leakage and bare `"Metro Manila"` false matches) and sanitizes citations with zero mid-word truncation and no duplicate publisher suffixes.

### Suite 7: Progressive Discover Livability Preview (`tests/discoverPreview.test.ts` — 9 tests)
1. Resolves per-listing local Metro Manila medians without falling back to an unrelated Target Work CBD (`BGC ₱1,200/sqm`) and verifies QC/Parañaque/Chino Roces accuracy.
2. Resolves deterministic Metro Manila area centroids for fallback geocoding.
3. Canonicalizes building preview keys across developer prefixes and tower labels.
4. Computes 4-of-6 weighted preview scores using dynamic weight re-normalization across Balanced, WFH, and Budget personas (and graceful handling when `S1` is missing).
5. Pins `Complete (6/6)` cards first under `highest_score` while honoring pure price/drop/value ordering on explicit rent/drop/value sorts.
6. Validates Metro Manila bounding boxes in Photon and Nominatim free geocoder parsers.
7. Computes deterministic `S3` hazard and `S6` connectivity preview scores accurately.
8. Persists Evaluate non-Google refreshes into the 30-day preview cache and attaches per-listing medians + cached previews to Discover listings.
9. Keeps `Complete (6/6)` cards strictly sorted descending even while `Estimated` cards are scroll-pinned, flags severe `<40` pillars accurately, and repairs cached generic `"Metro Manila"` records into real NCR cities.

### Suite 8: Map Explorer Coverage & Clustering Utilities (`tests/mapUtils.test.ts` — 3 tests)
1. Prevents dense close-in categories from starving out transit stations, outer-ring walkability anchors (`>=140m` spatial spread), and 2 km hospitals while deduplicating by place ID and coordinates.
2. Clusters overlapping markers dynamically by zoom level, preserves same-building clusters (`<=35m` spread) for multi-place sheet disambiguation, separates spread pairs when zoomed in, and clears the evaluated unit pin footprint.
3. Positions the inline 1 km walkability ring label accurately at the northern crown of the circle.

---

## 2. Manual UX & 3-Device Responsive Verification Checklist
- **3-Device Viewport Coverage**: Verified visually with zero horizontal overflow (`scrollWidth <= clientWidth`) and zero console errors across Mobile (`390×844`), Tablet Portrait (`768×1024`), Tablet Landscape (`1024×768`), and Desktop (`1280×800`).
- **Tablet & Desktop Navigation Parity**: 5-tab top navigation (`Discover`, `Evaluate`, `Map Explorer`, `Saved (n)`, `Compare (n)`) activates at `md:` (`>=768px`), hiding the mobile bottom navigation bar and mobile Back button cleanly; switching tabs auto-dismisses open sheets/modals.
- **Unified Design Language**: Single 4-tier score scale (`Strong` 80–100 Emerald, `Good` 65–79 Teal, `Fair` 50–64 Amber, `Weak` 0–49 Rose), unified 6-pillar weight palette (`PILLAR_PALETTE`), consistent `₱` currency (zero `PHP` or `$`), consistent `Saved` terminology (zero `Shortlist`), and `>=44px` touch targets across controls.
- **Screen-Specific Polish**: Evaluate auto-collapses unit parameters on mobile after loading a building/benchmark and uses a 2×2 input grid at `1024px` (`4-across` at `>=1280px`); S4 displays `✓ Water` accurately and dims `Urgent Clinic` as `Covered` when `Hospital` is active; Map Explorer reclaims `>=65%` mobile viewport height with floating `Drop Pin` / `Walk to Transit` chips; Saved separates `Your Saved Units` from `Metro Manila Reference Benchmarks`; Compare replaces the floating FAB with a header `Matrix | Story Mode` segmented switcher.
- **PWA Installability & Build Hygiene**: Valid manifest, crisp PNG icons, `npm test` (82/82), `npm run lint` (`tsc --noEmit`), and `npm run build` succeed with zero errors.

