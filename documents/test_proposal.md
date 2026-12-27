# Test Proposal

Living test specification used to define automated unit/integration tests and manual verification criteria for every new feature moving forward.

## 1. Automated Test Suite (`npm test` — 32/32 Passing across 5 Suites)

### Suite 1: Backend API Integration & Security Hygiene (`tests/api-and-hygiene.test.ts` — 8 tests)
1. Live discovery feed endpoint availability & response contract.
2. Listing search filtering and normalization.
3. Market median lookup and fallback behavior.
4. `POST /api/maps/resolve-listing` input validation & real Metro Manila building resolution.
5. `POST /api/maps/evaluate-location` rejects invalid coordinates cleanly (`400`).
6. `POST /api/intelligence/hazards-and-sentiment` validates required fields and responds cleanly.
7. `POST /api/listings/record-observation` rejects invalid `buildingName`, `monthlyRentPhp < 1000`, or `floorAreaSqm < 6` (`400`) and updates anonymized barangay medians on valid input.
8. Security hygiene: verifies `.gitignore`, `firestore.rules` ownership guards, share PII hygiene, and zero `GEMINI_API_KEY` leaks in `dist/`.

### Suite 2: Listing Parser, PII Redaction & Deduplication (`tests/listings.test.ts` — 7 tests)
1. Strips PH mobile numbers, Metro Manila landlines, emails, and contact handles.
2. Parses messy Facebook Marketplace condo posts accurately without PII.
3. Parses shorthand `"k"` rent notation (e.g., `18.5k/mo`) and studio units.
4. Validates safe HTTP/HTTPS URLs and rejects `javascript:` / `data:` payloads.
5. Detects all supported Philippine rental portals from URLs.
6. Computes instant zero-API-cost S1 Value Preview verdicts accurately.
7. Normalizes barangay keys and deduplicates cross-portal listings within 6% rent tolerance.

### Suite 3: Split-TTL Market Store & Barangay Medians (`tests/marketStore.test.ts` — 3 tests)
1. Caches discovery feed with 48h TTL and detects price drops on matching `dedupeKey`.
2. Enforces sample-size guardrails (`baseline` <3, `preliminary` 3–7, `verified` >=8) and rejects outliers/bedspaces.
3. Caches non-Maps hazard profiles for 30 days and stores zero Google Maps Places/Routes data on disk.

### Suite 4: Five-Pillar Scoring Engine (`tests/scoring.test.ts` — 9 tests)
1. All persona presets sum cleanly to `1.00`.
2. Uneven custom weights normalize proportionally and handle all-zero safely.
3. S1 Value for Money boundaries (`<=0.7` → 100, `1.0` → 50, `>=1.3` → 0).
4. S2 Traffic Tax multiplier and transit + fiber sub-scores.
5. S3 hazard penalties and ocular field overrides apply immediately.
6. S4 15-min walkability anchors, affordability, delivery, and park/noise scoring.
7. S5 Bayesian `<10` review safeguard and red-flag penalties.
8. Dynamic weight re-normalization when pillars are missing + confidence tiers.
9. Score thresholds map to exact `ScoreTier` labels.

### Suite 5: One-Tap Shareable Scorecard Summary (`tests/shareScorecard.test.ts` — 5 tests)
1. Formats single-unit summary with score, pricing, signals, pillars, and `[Field-verified]` overrides.
2. Includes PII-redacted personal notes when opted in, truncates overly long notes, and never leaks raw Google reviews.
3. Handles missing pillar data and missing commute Traffic Tax gracefully.
4. Ranks 3-unit comparisons highest score first, marks tied Top Picks, and filters unsafe URLs.
5. Produces clean URL-safe PNG filenames for single and multi-unit shares.

---

## 2. Manual UX & Mobile PWA Verification Checklist
- **Root vs. Nested Navigation**: Switching between bottom tabs (`Discover`, `Evaluate`, `Map`, `Saved`) uses a quick fade and never displays a Back button; drilling into nested views (`Saved → Compare`, `Compare → Evaluate`, `Discover → Score`) slides content in from the right and reveals the contextual Back button in sync.
- **Tab State & Scroll Preservation**: Filters, inputs, Map viewport, Compare Story Mode slide index, and per-tab scroll positions remain intact when switching tabs and returning.
- **Mobile Portrait Compare & Story Mode**: Zero horizontal overflow on 2-unit and 3-unit portrait layouts; portaled Story Mode FAB remains viewport-anchored during page transitions.
- **PWA Installability**: Valid manifest, crisp PNG icons (`192x192`, `512x512`, maskable, `apple-touch-icon`), and clean offline banner behavior.
- **Discovery Highlights Carousel**: Auto-advances every 4.5s across all 3 items, supports touch/mouse left-right swipes, step bars, and arrow controls, and highlights + pauses cleanly while hovered or focused.
- **Mobile Layout, Visual Hierarchy & Scrollbars (2026-12-27 Audit)**: Full-width Evaluate scorecard header above 2-button action bar, collapsible Unit Parameters bar when arriving from Discover/Saved/Compare, zero unintended `truncate`/`line-clamp` ellipsis or inline `style` props across UI components, category labels stacked cleanly above chip groups (`Popular Areas`, `Portals`, `Quick-Start Benchmarks`, `Nearby Layers`, `Presets`), visual micro-indicators (Fiber signal bars, hazard dots, SVG stacked weight bar, Saved pillar tier bars), and single distinct page vertical scrollbar with muted `.scrollbar-subtle` nested scrollbars and `.no-scrollbar` horizontal rails.
- **Build & Typecheck**: `npm run lint` (`tsc --noEmit`) and `npm run build` succeed with zero errors.
