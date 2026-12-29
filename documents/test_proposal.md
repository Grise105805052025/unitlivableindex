# Test Proposal

Living test specification used to define automated unit/integration tests and manual verification criteria for every new feature moving forward.

## 1. Automated Test Suite (`npm test` — 58/58 Passing across 7 Suites)

### Suite 1: Backend API Integration & Security Hygiene (`tests/api-and-hygiene.test.ts` — 8 tests)
1. Live discovery feed endpoint availability & zero-quota default response contract (no Search warnings).
2. Listing search filtering and normalization.
3. Market median lookup and fallback behavior.
4. `POST /api/maps/resolve-listing` input validation & real Metro Manila building resolution.
5. `POST /api/maps/evaluate-location` rejects invalid coordinates cleanly (`400`).
6. `POST /api/intelligence/hazards-and-sentiment` validates required fields and responds cleanly.
7. `POST /api/listings/record-observation` rejects invalid `buildingName`, `monthlyRentPhp < 1000`, or `floorAreaSqm < 6` (`400`) and updates anonymized barangay medians on valid input.
8. Security hygiene: verifies `.gitignore`, `firestore.rules` ownership guards, share PII hygiene, and zero `GEMINI_API_KEY` leaks in `dist/`.

### Suite 2: Listing Parser, PII Redaction & Deduplication (`tests/listings.test.ts` — 11 tests)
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

### Suite 3: Split-TTL Market Store & Barangay Medians (`tests/marketStore.test.ts` — 3 tests)
1. Caches discovery feed with 48h TTL and detects price drops on matching `dedupeKey`.
2. Enforces sample-size guardrails (`baseline` <3, `preliminary` 3–7, `verified` >=8) and rejects outliers/bedspaces.
3. Caches non-Maps hazard profiles for 30 days and stores zero Google Maps Places/Routes data on disk.

### Suite 4: Six-Pillar Scoring Engine (`tests/scoring.test.ts` — 11 tests)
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
11. Score thresholds map to exact `ScoreTier` labels.

### Suite 5: One-Tap Shareable Scorecard Summary (`tests/shareScorecard.test.ts` — 5 tests)
1. Formats single-unit summary with 6 pillars, Sakay.ph routes, fire risk, `X/7` daily/health anchors, and `[Field-verified]` overrides.
2. Includes PII-redacted personal notes when opted in, truncates overly long notes, and never leaks raw Google reviews.
3. Handles missing pillar data (including `S5` and `S6`) and missing commute Traffic Tax gracefully.
4. Ranks 3-unit comparisons highest score first, marks tied Top Picks, includes `S6` and fire risk, and filters unsafe URLs.
5. Produces clean URL-safe PNG filenames for single and multi-unit shares.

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

---

## 2. Manual UX & Mobile PWA Verification Checklist
- **Root vs. Nested Navigation**: Switching between bottom tabs (`Discover`, `Evaluate`, `Map`, `Saved`) uses a quick fade and never displays a Back button; drilling into nested views (`Saved → Compare`, `Compare → Evaluate`, `Discover → Score`) slides content in from the right and reveals the contextual Back button in sync.
- **Tab State & Scroll Preservation**: Filters, inputs, Map viewport, Compare Story Mode slide index, and per-tab scroll positions remain intact when switching tabs and returning.
- **Progressive Discover Preview & 3-State Cards**: Visible Discover cards animate digits while computing `Est. · 4/6` previews, display the aligned 6-column stacked `S1`–`S6` bar/score strip cleanly with zero wrapping, separate `Complete · 6/6` cards first on top under `Highest Score`, and reflect the asymptotic `S1` curve (`75 Fair` in teal at exact median).
- **Mobile Portrait Compare & Story Mode**: Zero horizontal overflow on 2-unit and 3-unit portrait layouts across all 6 pillars; portaled 9-slide Story Mode FAB remains viewport-anchored during page transitions.
- **PWA Installability**: Valid manifest, crisp PNG icons (`192x192`, `512x512`, maskable, `apple-touch-icon`), and clean offline banner behavior.
- **Discovery Highlights Carousel**: Auto-advances every 4.5s across all 3 items, supports touch/mouse left-right swipes, step bars, and arrow controls, and highlights + pauses cleanly while hovered or focused.
- **Mobile Layout, Visual Hierarchy & Scrollbars (2026-12-27 Audit)**: Full-width Evaluate scorecard header above 2-button action bar, collapsible Unit Parameters bar when arriving from Discover/Saved/Compare, zero unintended `truncate`/`line-clamp` ellipsis or inline `style` props across UI components, category labels stacked cleanly above chip groups (`Popular Areas`, `Portals`, `Quick-Start Benchmarks`, `Nearby Layers`, `Presets`), visual micro-indicators (Fiber signal bars, Flood/Fault/Fire hazard dots, 6-segment SVG stacked weight bar, Saved 6-pillar tier bars), and single distinct page vertical scrollbar with muted `.scrollbar-subtle` nested scrollbars and `.no-scrollbar` horizontal rails.
- **Build & Typecheck**: `npm run lint` (`tsc --noEmit`) and `npm run build` succeed with zero errors.
