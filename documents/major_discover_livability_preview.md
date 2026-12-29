# [Major] Progressive Discover Livability Preview

> **Status:** Implemented

Eliminate the confusing score drop between Discover cards (`S1 100`) and full evaluations (`65/100`) by fixing per-listing neighborhood medians and progressively pre-calculating a **4-of-6 free-tier Estimated UN?T Score** (`S1` Value + `S2` Sakay Transit + `S3` Hazards + `S6` Fiber) directly during Discover—with unmistakably distinct visual card states for **Estimating**, **Estimated (`4/6`)**, and **Complete (`6/6`)** units, **Complete cards pinned first on top**, visible-card split-flap number animations, 30-day/48-hour caching, and automatic recalculation on click or staleness.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> This revision incorporates your UX feedback on explicit **Estimated vs. Complete** card states and **Complete-first ranking**, while clarifying an important boundary between a **cached 4/6 preview** and a **complete 6/6 evaluation** to protect user trust and Google Maps ToS compliance.

- **Confirmed Decision 1 — 4-of-6 Fast Free Pillars (`S1`, `S2` Transit, `S3`, `S6`)**: Discover pre-calculates the 4 fast, zero-quota, legally cacheable pillars covering **72% of Balanced weights** (dynamically re-normalized using the user's active persona/custom weights), leaving Google-exclusive pillars (`S4` Walkability Places, `S5` Google Reviews, and peak Rush-Hour Traffic Tax) for full **Evaluate** on click.
- **Confirmed Decision 2 — Three Explicit Card States (Zero Ambiguity)**:
  - **Calculating (`Estimating…`)**: Visible card currently computing free-tier signals with animated rolling digits.
  - **Estimated (`~74 · Est. 4/6`)**: Free-tier preview ready (whether freshly computed or loaded instantly from the 30-day server cache). Clearly marked with a `~` prefix, `Est. · 4/6` text label, and a **6-segment pillar coverage bar** showing 4 filled pillars (`S1, S2, S3, S6`) and 2 unfilled pending pillars (`S4, S5`).
  - **Complete (`78 · Complete 6/6`)**: Fully evaluated across all 6 pillars (either clicked/audited in the current session or matched to a user's already-Saved full evaluation). Elevated with a crisp teal hairline frame, exact integer score (no `~`), solid checkmark + `Complete · 6/6` label, all 6 segments filled in the pillar bar, and a **`View Scorecard`** CTA.
- **Confirmed Decision 3 — Complete Cards First on Top (Default Sort)**:
  - Under the default **`Highest Score`** sort, Discover ranks cards in a clear completeness hierarchy: **Complete (`6/6`) cards first** (sorted highest Verified Score → lowest), followed by **Estimated (`4/6`) cards** (sorted highest Est. Score → lowest), followed by **Incomplete / Missing sqm** listings.
  - When both Complete and Estimated listings exist in a result set, a clean quiet section divider separates **Complete Evaluations** on top from **Estimated Previews** below so users never compare apples (`6/6`) with oranges (`4/6`).
  - If the user explicitly switches sort to **`Lowest Monthly Rent`**, **`Lowest PHP/sqm`**, or **`Price Drops First`**, pure price/drop ordering applies so an expensive Complete card never hides a cheaper unit the user explicitly asked for.
- **Confirmed Decision 4 — Visible-Card Number-Flip Animation**: Always trigger the split-flap / rolling-digit animation on **visible cards** (tracked via viewport intersection) as scores compute or reveal, with `prefers-reduced-motion` fallback.
- **Confirmed Decision 5 — Cache vs. Complete Boundary & Two Recalculation Triggers**:
  - **Important Distinction**: A 30-day cached Discover preview is *instant*, but still only covers `4/6` free pillars (Google Maps ToS prohibits caching Google Places/Reviews/Routes on our server). Therefore, cached server previews always display as **`Estimated · 4/6`**, while **`Complete · 6/6`** is reserved exclusively for listings with all 6 pillars verified (current-session Evaluate audits or the user's Saved evaluations).
  - **Recalculate Trigger #1 (On Click)**: Clicking **Score Livability** (or **View Scorecard** → live refresh) runs the full live 6-pillar audit, writes refreshed non-Google signals back to the server's 30-day building preview cache, and promotes the card to **Complete (`6/6`)** at the top of Discover.
  - **Recalculate Trigger #2 (On Staleness)**: Cached feeds expire at **48h** (soft-stale at **24h**) and building geocodes/hazards/medians/previews expire at **30d**, recalculating automatically once expired.

---

## 1. Overview & Core Concept

### Problem Solved
Previously, Discover cards displayed only a single **Pillar `S1`** badge calculated against **one shared search-query median**. When a user searched a specific condo or street without a city name (for example, *"The Oriental Place, Chino Roces Avenue"*), the median fell back to the Target Work CBD (**BGC = ₱1,200/sqm**) while cross-city portal results spanned Quezon City, Pasig, Manila, and Parañaque (`₱538–₱750/sqm`). That made dozens of listings appear as **`S1 100`**, only to drop sharply to **`65/100`** upon clicking **Score Livability**, where the real local barangay median and the other 5 livability pillars took effect.

### What This Delivers
- **Honest Per-Listing `S1` Medians**: Every card compares its `PHP/sqm` against *that listing's own* barangay or city median—never the user's Target Work CBD fallback from another city.
- **Immediate 4-of-6 Free-Tier Preview (`Est. · 4/6`)**: Every Discover card progressively reveals a weighted 0–100 **Estimated UN?T Score** from 100% free, zero-quota signals (`S1` local value, `S2` Sakay.ph GTFS transit coverage, `S3` PHIVOLCS fault + UP NOAH flood + Open-Meteo elevation + PH News/TXTFIRE hazards, and `S6` Metro Manila Fiber Registry).
- **Unmistakable Visual Hierarchy (`Complete 6/6` on Top vs. `Est. 4/6` Below)**: Users see at a single glance which units have already been completely audited across all 6 pillars (pinned first at the top) versus which units are fast free-tier estimates waiting for full click-through verification.

---

## 2. User Experience & Visual Design

### Three-State Discover Card Design Matrix

| Visual Element | State A: Calculating (Live Hydrating) | State B: Estimated Preview (`4/6` Free — Fresh or Cached) | State C: Complete Evaluation (`6/6` Verified) |
| --- | --- | --- | --- |
| **Card Surface & Border** | `bg-white border-slate-200` | `bg-white border-slate-200` (neutral preview frame) | `bg-white border-teal-300/90` with subtle top header tint `bg-teal-50/35` (zero thick left accent bar) |
| **Score Numeral** | Animated vertical split-flap rolling digits (`--`) | Tilde-prefixed tabular numeral **`~74`** in tier color | Exact integer tabular numeral **`78`** in tier color (no tilde) |
| **Provenance Caption** | `Estimating 4/6…` (muted slate) | `Est. · 4/6` (muted slate; never boxed in a pill) | Checkmark icon + **`Complete · 6/6`** (brand teal `#0F766E`, unboxed text) |
| **6-Segment Pillar Strip** | 4 segments softly pulsing, 2 unfilled | **4 filled** (`S1, S2, S3, S6`) + **2 hollow/unfilled** (`S4, S5`), with concise helper note `S4 Amenities & S5 Reviews on tap` | **All 6 filled** (`S1`–`S6`) in tier-matched colors with concise breakdown `S1–S6 verified` |
| **Primary CTA Button** | `Score Livability →` (always clickable immediately) | `Score Livability →` (brand teal fill `#0F766E`) | `View Scorecard →` (deep teal/slate verified button; re-runs & updates cache on open) |

### Key User Flows
1. **Instant Feed Arrival + Progressive Visible Hydration**:
   - The user searches any Metro Manila neighborhood or building on Discover.
   - The listing feed renders right away (~1.5–2.5s) with accurate per-listing `S1` rent verdicts already computed.
   - Any listing already evaluated in the current session (or matched to a Saved 6/6 evaluation) immediately renders in **State C (`Complete · 6/6`)** pinned at the top of the feed.
   - Remaining listings render in **State B (`Est. · 4/6`)** if warm in the 30-day server cache, or **State A (`Calculating`)** as they enter the viewport.
2. **Visible-Card Split-Flap Number Animation**:
   - Every visible card observed via `IntersectionObserver` runs a crisp **split-flap / odometer digit roll** inside its top-right score slot:
     - *While background APIs are running*: Smooth tumbling digits cycle softly while titles, rent, and **Score Livability** remain 100% interactive with zero blocking.
     - *When the score resolves (or when a visible cached card first reveals on a new search)*: Digits perform a smooth deceleration flip onto the settled score (`~74` or `78`).
     - *Reduced-motion accessibility*: Users with OS `prefers-reduced-motion` get a calm opacity crossfade instead of vertical flips.
3. **Complete-First Ranking + Anti-Jump Scroll Protection**:
   - Default sort is **`Highest Score`** (Complete `6/6` first, then Estimated `4/6`, then Incomplete).
   - When both groups exist, Discover displays a clean, quiet hairline section header (`Complete Evaluations (N)` above `Estimated Previews (M)`) with zero boxed pills.
   - While uncached Estimated cards finish hydrating, if the user is still near the top of the list, Estimated cards settle cleanly into `Highest Score` order; if the user has already scrolled down reading cards, a calm inline **"Scores updated · Re-sort"** button appears in the toolbar so cards never jump unexpectedly under the user's thumb.
4. **Click to Evaluate → Recalculate, Cache Sync & Promote to Top**:
   - Clicking **Score Livability** opens **Evaluate**, runs the full live 6-pillar audit (Google Places `S4`, Google Reviews `S5`, live Rush-Hour Traffic Tax in `S2`, plus fresh `S1`/`S2 Sakay`/`S3`/`S6`), writes the refreshed **non-Google** signals back to the server's 30-day building cache, and upgrades that listing in-session to **State C (`Complete · 6/6`)**.
   - Returning to Discover immediately shows that card promoted cleanly into the top **Complete Evaluations** section with its exact `6/6` score.

### Visual Identity & Responsive Hygiene
- **Aesthetic Direction**: Warm editorial light theme (`bg-[#FAFAF9]`, crisp `bg-white` cards, `#0F766E` teal accent, `font-mono tabular-nums` numerals).
- **Zero-Pill & Anti-Squeeze Compliance**:
  - Provenance labels (`Complete · 6/6`, `Est. · 4/6`, `Estimating 4/6…`) render as crisp unboxed typography—no rounded pill capsules or thick left borders (`border-l-4`).
  - On narrow **Mobile (`375px`)**, card headers keep the full wrapping building name clear of the fixed-width right score column, with zero ellipsis truncation and zero orphaned `·` separators.
  - All interactive controls maintain `>=44px` touch targets; motion uses strictly GPU-composited `transform` and `opacity` via Tailwind + CSS `@keyframes` (zero inline `style` attributes).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Separate "Cached 4/6 Preview" from "Complete 6/6 Evaluation"**
  - *Chosen Approach*: Label 30-day cached server previews as **`Est. · 4/6`** (with 4 of 6 segments filled) and reserve **`Complete · 6/6`** strictly for listings that have all 6 pillars evaluated (in-session audits or matched Saved evaluations).
  - *Why*: Protects both **user honesty** (never calling a 4-pillar estimate "Complete") and **Google Maps Platform ToS Section 3.2.3** (never persisting Google Places, Reviews, or Routes on our server).
  - *Alternatives Considered*: Treating cached 4/6 previews as "Complete" (misleads users when `S4`/`S5` later change the score) or caching Google Maps data on the server (violates ToS and burns ~125+ Maps requests per search).

- **Decision 2 — Pin Complete (`6/6`) Cards First Only Under Default Score Sort**
  - *Chosen Approach*: Under the default **`Highest Score`** sort, Complete (`6/6`) cards always sit first on top (above a clean hairline divider separating Estimated `4/6` previews below). When the user explicitly selects **`Lowest Monthly Rent`**, **`Lowest PHP/sqm`**, or **`Price Drops First`**, pure price/drop sorting takes precedence while retaining each card's visual Complete vs. Estimated state.
  - *Why*: Turns Discover into a trustworthy comparison funnel where already-vetted units stay front-and-center without breaking explicit budget filters.
  - *Alternatives Considered*: Mixing `~82 Est. (4/6)` cards above `78 Complete (6/6)` cards (encourages false comparisons against unverified estimates) or forcing Complete-first even during Lowest Rent sort (frustrates strict budget hunting).

- **Decision 3 — Canonical Building-Level Caching + Free OSM Geocoding**
  - *Chosen Approach*: Resolve each unique condo/building's approximate coordinates once via free OpenStreetMap geocoding (**Photon** bounded to Metro Manila, with **Nominatim** and curated barangay centroid fallback) and cache under `normalized building alias + city` for **30 days**. Multiple listings in the same tower share one building geocode and `S2`/`S3`/`S6` preview profile while computing listing-specific `S1` from each unit's rent and sqm.
  - *Why*: Cuts cold outbound requests roughly in half (~10–14 unique buildings per 25 listings) and drops warm repeat searches to zero external calls.

- **Decision 4 — Per-Listing Barangay Medians & Expanded Metro Manila Baselines**
  - *Chosen Approach*: Compute each listing's local median from its own `barangay`/`city` via the 30-day rolling market ledger, backed by an expanded Metro Manila district baseline (covering Quezon City, Parañaque, Las Piñas, San Juan, Taguig, Caloocan, Pasay, and Makati sub-districts like Chino Roces / Pio del Pilar—never falling back to an unrelated Target Work CBD).
  - *Why*: Eliminates false `S1 100` inflation at the source and guarantees `S1` parity between Discover and Evaluate.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture & Progressive Hydration Flow

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     DISCOVER PROGRESSIVE PREVIEW PIPELINE                    │
│                                                                              │
│  1. Fast Feed Fetch (POST /api/listings/discover)                            │
│     ├─► 4 Direct PH Portals + Cross-Portal Consolidator (48h Feed Cache)     │
│     ├─► Per-Listing Local Median Lookup (listing barangay/city — NOT CBD!)   │
│     └─► Instant Cache Attach: warm 30d building preview attaches as Est. 4/6 │
│                                                                              │
│  2. Completeness State Resolution (Client)                                   │
│     ├─► Match against In-Session Verified Map + User Saved 6/6 Evaluations   │
│     │     ──► State C: COMPLETE (6/6)  [Pinned First on Top]                 │
│     ├─► Warm 30d Building Preview attached                                   │
│     │     ──► State B: ESTIMATED (4/6) [Visible Flip Reveal]                 │
│     └─► Uncached Building                                                    │
│           ──► State A: CALCULATING     [Visible Rolling Digits -> Batch API] │
│                                                                              │
│  3. Viewport-First Free Preview Engine (POST /api/listings/previews)         │
│     ├─► IntersectionObserver batches 4–6 visible unique buildings first      │
│     ├─► Free OSM Geocode (Photon Metro Manila bbox -> Nominatim -> Centroid) │
│     │     └─► Cached 30d in buildingGeoCache (ODbL-compliant, non-Google)    │
│     ├─► Parallel Free Pillar Evaluators (Zero Google Maps / Zero Quota):     │
│     │     • S1: Listing PHP/sqm vs. listing's own 30d barangay/city median   │
│     │     • S2: Local Sakay.ph GTFS index lookup (0ms Haversine routes)      │
│     │     • S3: PHIVOLCS Fault + UP NOAH + Open-Meteo Elevation + PH RSS     │
│     │     • S6: Local Metro Manila Condo Fiber Registry (0ms lookup)         │
│     └─► Saved to buildingPreviewCache (30d TTL) ──► Returned to Client       │
│                                                                              │
│  4. Live Client Re-Weighting, Grouping & Visible Flip Reveal                 │
│     ├─► Applies active Persona / Custom PillarWeights (dynamic renorm)       │
│     ├─► Default Sort: Complete (6/6) group first -> Estimated (4/6) below    │
│     └─► Anti-jump toolbar cue if user scrolled down while batches settle     │
└──────────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────────┐
│                 RECALCULATION & CACHE INVALIDATION LIFECYCLE                 │
│                                                                              │
│  Trigger A — User Clicks "Score Livability" / "View Scorecard" (Evaluate):   │
│   ├─► Runs full live 6/6 audit (adds Google Places S4, Reviews S5, Routes)   │
│   ├─► Writes refreshed non-Google signals (S1 obs, S2 Sakay, S3, S6) back    │
│   │   to server 30d buildingPreviewCache & hazardProfiles                    │
│   └─► Promotes listing in-session to State C (Complete 6/6, RAM-only, ToS)   │
│                                                                              │
│  Trigger B — Automatic Staleness Expiry (Existing TTL Rules):                │
│   ├─► Active listing feed & prices: Soft-stale at 24h, hard-expire at 48h    │
│   ├─► Building geo, Sakay GTFS, medians, hazard/preview cache: 30-day TTL    │
│   └─► Manual "Refresh" button bypasses feed & preview caches on demand       │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & Cache Boundaries
- **Per-Listing Median Snapshot** (attached to each `DiscoveredListing`):
  - `localMedianPhpPerSqm`, `localMedianArea`, `localMedianSampleSize`, `localMedianConfidence` (`verified | preliminary | baseline`).
- **Building Geocode Cache (`buildingGeoCache`, 30-day TTL)**:
  - Keyed by `geo:<normalizedBuildingAlias>:<normalizedCity>`.
  - Stores `{ lat, lng, source: 'osm_photon' | 'osm_nominatim' | 'barangay_centroid', updatedAt, expiresAt }`.
- **Building Preview Cache (`buildingPreviewCache`, 30-day TTL)**:
  - Keyed by `prev:<normalizedBuildingAlias>:<normalizedCity>`.
  - Stores strictly non-Google pillar telemetry & scores (`s2Transit`, `s3Hazards`, `s6Connectivity`, `updatedAt`, `expiresAt`, `source: 'discover_preview' | 'evaluate_refresh'`).
- **Complete Evaluation Resolution (Client Memory + User Saved Shortlist — Zero Server Google Cache)**:
  - Matches a Discover listing by `listingId` or canonical building alias (plus same rent/sqm or current-session evaluation) against:
    1. Current-session evaluated units map (in React memory), and
    2. User's already-Saved full `6/6` evaluations (computed live against active `PillarWeights`),
  - Immediately rendering those cards in **State C (`Complete · 6/6`)** at the top of Discover.

### Interactive Component & State Mapping
- **Discover Card Score Block (`FlipScoreBadge` + `PillarCoverageBar`)**:
  - Uses `IntersectionObserver` per card to fire the split-flap rolling-digit animation on visible cards during `calculating` and on reveal into `estimated` or `complete`.
  - Renders the 6-segment inline pillar coverage strip (`S1`–`S6`) clearly distinguishing 4-of-6 estimated coverage from 6-of-6 complete coverage.
- **Discover Feed Orchestrator**:
  - Partitions cards cleanly under default **`Highest Score`** sort into **Complete Evaluations (`6/6`)** on top and **Estimated Previews (`4/6` / pending)** below, with an anti-jump `"Scores updated · Re-sort"` trigger when scrolled.
  - Dynamically re-weights both Complete and Estimated scores instantaneously whenever the user switches Persona weights (`Balanced`, `WFH`, `Commuter`, `Budget`, `Custom`).
- **Evaluate → Discover Sync Hook**:
  - After Evaluate finishes a live 6-pillar audit, it posts non-Google refreshed signals (`S2` Sakay, `S3` hazards/elevation, `S6` fiber) to refresh the 30-day server building cache and updates the root verified-score map so Discover promotes the card to **Complete (`6/6`)** on top.

### Verification Plan (Upon Approval)
1. **Unit Tests**: Cover per-listing local median resolution, 4-of-6 dynamic weight re-normalization across all 4 personas, OSM geocode parsing & centroid fallback, 30-day cache expiry & Evaluate write-back, and Complete-first sorting (verifying `Complete 6/6` ranks above `Estimated 4/6` under default sort, while `Lowest Rent` / `Price Drops` preserve pure price sorting).
2. **Live Integration Check**: Verify searching `"The Oriental Place, Chino Roces Avenue"` and `"Kapitolyo, Pasig"` returns accurate per-listing medians, zero false `S1 100` clusters, progressive `Est. 4/6` scores via batch preview endpoint, zero Google Maps calls during Discover, and instant cache hits on repeat search.
3. **3-State UX, Animation & Mobile Check**: Confirm `Calculating`, `Estimated 4/6`, and `Complete 6/6` states are immediately distinguishable at `375px` mobile and `1440px` desktop widths with zero layout shift, visible cards fire the flip animation cleanly, and clicking **Score Livability** promotes the card into the top **Complete Evaluations** section upon returning to Discover.
4. **Build & Lint Verification**: Run `npm test`, `compile_applet`, and `lint_applet` with zero errors or regressions.

---

## Added Extra Revisions

### Revision 1 — Aligned 6-Column Stacked Pillar Strip (`S1`–`S6`)
- **Problem Observed**: On narrow cards, rendering all six pillar scores on a single inline `·`-separated text row (`S1 100 · S2 87 · ... · S6 75`) caused awkward wrapping (splitting `S6` and `75` onto separate lines) and decoupled the scores from the 6 colored segments above them.
- **Change Applied**: Refactored `PillarCoverageStrip` in `src/components/FlipScoreBadge.tsx` into a unified 6-column micro-grid (`grid-cols-6 gap-1.5`) where each pillar column stacks its colored horizontal bar segment, muted `S1`–`S6` label (`10px`), and tabular monospace score (`11px`, or `—` when pending/unscored) vertically—eliminating middot wrapping, preserving legible score typography, and directly aligning every score beneath its color-coded bar.

### Revision 2 — Asymptotic `S1` Value Curve (`Median = 75`) & Positive Teal `Fair` Tier
- **Problem Observed**: Even with accurate per-listing barangay medians, the legacy linear `S1` formula (`1.00x → 50`) caused a unit priced ~9% below median (`0.91x`) to score `66 Fair` in warning-amber, while capping all `≥30%` discounts flat at `100`.
- **Change Applied**: Introduced a shared asymptotic log-ratio `computeS1ValueScore(r)` anchored at **`75`** for exact area median (`75 + 25 × (1 − r³)` below median toward `100`; `75 × r⁻³` above median toward `0`) across both Discover (`computeS1Preview`) and Evaluate (`computeLivableScorecard`), updated the `S1` detail-sheet copy, and shifted the `Fair (60–79)` tier color to brand teal (`#0F766E`) across Scorecard, Compare, and Share PNG cards.

### Revision 3 — Non-Clamping Numeric Inputs (Arrow-Key Decrement & Backspace-to-`0`)
- **Problem Observed**: In the **Confirm Missing Unit Details** modal (and matching numeric inputs in Paste Listing, Evaluate Unit Parameters, and the `S1` Detail Sheet), enforcing `min={6}` / `min={1000}` / `min={100}` inside `onChange` prevented decreasing values with `ArrowDown` below the floor and snapped the field right back to the minimum when backspacing the last digit.
- **Change Applied**: Set `min={0}` on all rent, floor area, and area median `<input type="number">` fields across `DiscoverView.tsx`, `PasteListingSheet.tsx`, `PillarDetailSheet.tsx`, and `App.tsx`, normalizing empty/backspaced last-digit input cleanly to `0` (and automatically stripping the leading `0` when a new digit is typed). Moved positive-value validation (`> 0`) to submit time (disabling **Locate & Score Livability** with a quiet inline cue when rent or floor area is `0`).
