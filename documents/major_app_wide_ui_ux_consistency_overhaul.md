# [Major] App-Wide UI/UX Consistency & Quality Overhaul

> **Status: Implemented** — All visual, responsive-breakpoint, interaction, data-integrity, and terminology fixes across Mobile (`390×844`), Tablet (`768×1024` / `1024×768`), and Desktop (`1280×800`) are live and verified.

**Prepared by:** Senior QA Tester · Head UI/UX Designer · Product Manager  
**Evidence Basis:** Full-App 3-Device Crawl Audit (`audit_2026-12-29_full_app_ui_ux.md` — **46 screenshots** across **Mobile `390×844`**, **Tablet Portrait `768×1024` & Landscape `1024×768`**, and **Desktop `1280×800`**; **38 confirmed issues**)  
**Scope:** End-to-end visual, responsive-breakpoint, interaction, data-integrity, and terminology unification across all 5 app surfaces without altering core Livability Index math.

---

## 1. Strategic Objective

Bring every screen, sheet, card, and export across **Mobile, Tablet, and Desktop** into **one coherent product language** so that:
1. **Every number and label tells the exact same truth** across Discover, Evaluate, Saved, Compare, and Share PNG exports.
2. **Every score, pillar, and currency follows one single visual token system**—eliminating competing color scales, nested card-in-card clutter, `PHP` vs `₱` drift, and stray USD `$` signs.
3. **Every screen size feels intentionally designed**—Phones get above-the-fold scorecards and spacious maps, Tablets (`768px–1024px`) shed the awkward hybrid mobile/desktop chrome and cramped inputs, and Desktops get clean full-width matrices without floating pills covering data.

---

## 2. Unified Design System & Responsive Rules (Applied Globally)

### A. Single Canonical `0–100` Score & Risk Color Scale
Enforce **one shared score scale** across Discover, Evaluate, Saved, Compare, and Share PNGs:

| Score Band | Label | Color Token | Meaning |
| :---: | :---: | :--- | :--- |
| **80 – 100** | **Strong** | Emerald (`#059669`) | Standout strength |
| **65 – 79** | **Good** | Teal (`#0F766E`) | Solid / above-average |
| **50 – 64** | **Fair** | Amber (`#D97706`) | Trade-off worth checking |
| **0 – 49** | **Weak** | Rose / Red (`#E11D48`) | Material risk or penalty |

- Rush-hour Traffic Tax indicator dots share one threshold across Evaluate & Compare: `< 1.4x` Emerald · `1.4x – 1.89x` Amber · `>= 1.9x` Red.

### B. Single Pillar Identity Palette (`Persona Bar` = `Custom Pillar Weights`)
Both the Evaluate Persona Bar and Custom Pillar Weights Sheet share identical pillar colors:
- `S1 Value`: Deep Teal · `S2 Mobility`: Blue · `S3 Hazards`: Amber · `S4 Amenities`: Emerald · `S5 Reviews`: Violet · `S6 Connectivity`: Cyan.

### C. Single Currency, Number & Nomenclature Standard
- **Currency (`₱` Only):** Always `₱` with thousands commas everywhere (`₱21,000/mo`, `₱1,031/sqm`)—including Highlights Carousel, Paste Listing Value Check, Custom Weights hints, Saved cards, Share Scorecard PNG, and **`S4` Grocery Tier (`₱ Budget` / `₱₱ Mid` / `₱₱₱ Boutique` instead of USD `$`)**.
- **Navigation Names & Responsive Breakpoints (All 3 Screen Types):**
  - **Mobile (`< 768px`):** Bottom 4-tab bar (`Discover` · `Evaluate` · `Map` · `Saved (n)`), reaching `Compare` seamlessly from `Saved`.
  - **Tablet (`768px – 1023px`) & Desktop (`>= 1024px`):** Promote the clean 5-tab top navigation bar down to **`md:` (`768px+`)** (`Discover` · `Evaluate` · `Map` · `Saved (n)` · `Compare (n)`), removing the stretched mobile bottom bar on iPad/Tablet Portrait and reclaiming 64px of vertical viewport space!
  - Replace `"Android Install"` on Tablet/Desktop with context-aware **`Install App`** (or hide when unsupported/already installed).
- **Persona Names (Unified Everywhere):** `Balanced`, `WFH`, `Commuter`, `Budget` (drop `"Balanced Default"` and `"Daily Commuter"` drift).
- **CBD Names (Unified Everywhere):** Short, unmistakable names (`BGC`, `Makati CBD`, `Ortigas`, `Alabang`, `QC / Cubao`, `Bay Area / MOA`) across both Discover Filters and Evaluate—preventing dropdown clipping on Tablet `768px` and `1024px`.
- **Brand Mark Protection:** Wrap `UN?T` in `whitespace-nowrap` so it never breaks across lines as `UN?` / `T`.

---

## 3. Phased Remediation Roadmap

### Phase 1 — Data Integrity, State Hygiene & Trust Fixes (P0 Blockers)

1. **Auto-Dismiss Modals & Sheets on Navigation (`SYS-01`)**
   - Switching tabs (`Discover`, `Evaluate`, `Map`, `Saved`, `Compare`) immediately closes any open Pillar Detail Sheet, Custom Weights Sheet, Paste Listing Sheet, or Share Sheet.
2. **Fix `S4` Water Anchor & Share PNG Accuracy (`EVL-01`, `EVL-02`)**
   - Align the Evaluate `S4` card row check with the exact same `waterStation` / `7/7` anchor computation used inside `S4` Pillar Detail Sheet and Compare.
   - Compute Share Scorecard PNG's `X/7 walk` dynamically from the unit's actual checked anchors instead of showing `7/7` unconditionally; switch Share PNG labels to `₱`.
3. **Preserve Benchmark Provenance & Clean Personal Notes (`EVL-03`, `SAV-02`)**
   - Keep `"Sample Benchmark"` provenance distinct from `"Live Evaluation"` even after saving a benchmark.
   - Move benchmark explanatory copy out of the editable `Property Viewing Notes` textarea into a subtle read-only helper banner on Evaluate only—keeping personal notes genuinely blank until the user writes their own.
   - Prevent saving a benchmark from creating an untitled duplicate right beside/above the same benchmark card.
4. **Fix FilipinoHomes `— 31 sqm` Location/Area Extraction (`DSC-01`)**
   - Strip embedded `"— <N> sqm"` segments from FilipinoHomes location subtitles and feed `<N>` cleanly into `floorAreaSqm` so `S1` scores immediately instead of showing `-` (`3/6`).
5. **Fix Discover Baseline Median Honesty (`DSC-03`)**
   - Before any area is searched, show **`Metro Manila Typical · ₱850–₱1,200/sqm · Select area for local median`** instead of attributing BGC's `₱1,200/sqm` to all of Metro Manila.
   - Keep hero median labels explicitly scoped to the searched area while cards clearly state their matched barangay/city median.
6. **Fix Compare Story Mode Tied-Winner Subtitle (`CMP-02`)**
   - When two or more units tie for Top Pick, display **`2 tied winners · Confidence: High`** (or list both cities cleanly: `Mandaluyong & Makati`) instead of displaying only the first unit's barangay.

---

### Phase 2 — Unified Component Language, Sheets & Touch Ergonomics

1. **Standardize Saved Cards on the Shared `PillarCoverageStrip` (`SAV-03`)**
   - Replace the 6 nested bordered mini-boxes on Saved cards with the exact same sleek, borderless 6-column `PillarCoverageStrip` used on Discover across Mobile, Tablet, and Desktop.

```text
BEFORE (Saved Card — 6 nested boxes)          AFTER (Unified PillarCoverageStrip)
+----+ +----+ +----+ +----+ +----+ +----+     ====  ====  ====  ====  ====  ====
| S1 | | S2 | | S3 | | S4 | | S5 | | S6 |      S1    S2    S3    S4    S5    S6
| 76 | | 79 | |100 | | 90 | | 75 | |100 |      76    79    100   90    75    100
+----+ +----+ +----+ +----+ +----+ +----+
```

2. **Standardize Bottom-Sheet & Modal Architecture (`DSC-04`, `EVL-05`, `EVL-06`, `TBL-03`, `TBL-04`)**
   - **Paste Listing Sheet:** Add a sticky footer containing the live `Instant Value Check` summary (only shown when rent + sqm are entered, formatted cleanly in `₱` with no double space) and the primary **`Locate & Score Livability`** CTA so it stays reachable on Mobile `390px`. Unify disabled button styling (`Extract Details` & `Score Livability`) and replace `"RA 10173"` legal jargon with plain copy.
   - **Custom Pillar Weights Sheet:** Highlight the active preset pill (`Balanced` / `WFH` / `Commuter` / `Budget`), unify pillar colors with the Persona Bar, use `₱/sqm` in S1 desktop hint, and enlarge slider touch hit-areas (`min-h-[44px]`).
   - **`S4` Pillar Detail Sheet:** Replace the wall of 8 solid dark-teal blocks with crisp bordered checklist rows featuring clear check icons + point badges (`+18`, `+14`), visually dim `Urgent Clinic (fallback)` with `"Covered by nearby Hospital"` whenever `Hospital (<= 2 km)` is active, switch Grocery Tier from USD **`$`/`$$`/`$$$+`** to **`₱`/`₱₱`/`₱₱₱`**, and replace raw **`Yes · +8/+4`** on Park/Jogging Path with clear earned points (e.g., **`Yes · +8 pts`**).
3. **Touch Target & Toast Layering Discipline (`SYS-06`)**
   - Enforce `min-h-[44px]` interactive hit areas for top brand logo, Discover `Refresh`, portal source chips, carousel indicators, Compare story jump indicators, and top nav links.
   - Position global toast notifications cleanly so they never obscure card action buttons or sheet footers on any viewport.

---

### Phase 3 — Responsive & Screen-Specific Layout Upgrades (Mobile, Tablet & Desktop)

#### A. Tablet Responsive Architecture (`TBL-01`, `TBL-02`)
- **Tablet Portrait (`768×1024`) Top Navigation Promotion:** Move the 5-tab top nav bar from `lg:` (`1024px`) down to `md:` (`768px`) so Tablet Portrait gets direct access to `Compare`, removes the redundant stretched bottom tab bar, and eliminates the empty center header.
- **Tablet Landscape (`1024×768`) Evaluate Form & Map Polish:** Switch the Evaluate 4-input grid (`Monthly Rent`, `Floor Area`, `Area Median`, `Target Work CBD`) to a roomy **`2×2` grid at `lg:` (`1024px`)** and only expand to 4 columns at `xl:` (`1280px+`), eliminating cramped fields; add subtle horizontal scroll cues on the Map's `NEARBY LAYERS` bar.

```text
BEFORE (Tablet Portrait 768px)                AFTER (Unified Tablet 768px+)
+---------------------------------------+     +---------------------------------------+
| UN?T            [Android Install][Sync]|     | UN?T  Discover Eval Map Saved Compare |
| (empty top header middle!)            |     +---------------------------------------+
|                                       |     | Full-height content with direct       |
|  Content...                           |     | Compare access & +64px more room!     |
|                                       |     |                                       |
+---------------------------------------+     |                                       |
| Discover | Evaluate | Map | Saved (0) |     +---------------------------------------+
+---------------------------------------+
```

#### B. Discover (`DSC-02`, `DSC-05`)
- **Update Highlights Carousel Copy:** Refresh Slide 1 to list the active PH portals (`Rent.ph, DotProperty, Hoppler, FilipinoHomes`) and `₱/sqm`; update Slide 3 to **`On-Demand 6-Pillar Audit`**; remove raw monospace `01` prefix.
- **Polish Mobile & Tablet Controls:** Shorten search placeholder to `"Search condo or area (e.g., BGC, Makati)"` (fits `390px` AND `768px` cleanly without truncation); pair `Paste FB Listing` and `Score a Building` evenly on mobile; add inline `₱` prefix inside `Max Monthly Rent`; add bottom clearance when Filters are open; keep `Refresh` cleanly aligned beside the results count.

#### C. Evaluate (`EVL-04`, `EVL-07`, `EVL-08`)
- **Auto-Collapse Input Card After Selection on Mobile:** Once a user loads a condo or taps a Quick-Start Benchmark on mobile (`< 768px`), automatically collapse the `Evaluate a Metro Manila Rental` form into a compact summary bar (`Greenfield District · ₱21,000 · 30 sqm · Ortigas` + **`Edit`** button) so the **`UN?T Score` ring and 4 KPI metrics sit immediately above the fold.**
- **KPI & Persona Clarity:** Show the active persona badge (`Balanced`) directly beside `UN?T Score`; swap the `Fiber ISPs` KPI icon from cellular signal bars to the Wi-Fi/Fiber icon (matching `S6`); mirror `S3` penalty chips (`Outages -5`) cleanly on the pillar summary row; fix the Evaluate-embedded map prompt to `"Search a condo above or tap Drop Pin"` and hide `"0 nearby places shown"` when no unit is selected.
- **Zero-State Polish:** Shorten Evaluate placeholder to `"Search condo, building, or street..."` and style `"Browse Discover"` and `"Explore Map"` as a matched secondary button pair with comfortable bottom clearance.

#### D. Map Explorer (`MAP-01`, `MAP-02`)
- **Reclaim Mobile Map Canvas (`>= 65%` viewport height):** Merge the unit title, score badge (`whitespace-nowrap`), and compact `Scorecard` back link into one tight header bar; fold `"Walk to Transit"` and `"Drop Pin"` into compact map controls (eliminating the empty white bar in empty state).

#### E. Saved & Compare (`SAV-01`, `SAV-04`, `CMP-01`, `CMP-03`)
- **Fix Empty vs. Populated Saved Mental Model:**
  - Visually divide Saved into two labeled sections: **`Your Saved Units (n)`** and **`Metro Manila Reference Benchmarks`**.
  - When `Your Saved Units` is empty, stop silently pre-selecting 2 benchmarks behind a confusing `Compare Selected (2)` button; provide an explicit **`Compare Sample Benchmarks`** action inside the Reference Benchmarks header instead.
  - Keep mobile sticky chrome strictly `<= 15%` (`<= 126px` on `844px` height).
- **Eliminate Compare's Obstructive Floating `Story Mode` Pill Across All 3 Screen Types:**
  - Move **`Matrix` | `Story Mode`** into a clean segmented switcher directly in the Compare header toolbar (Mobile, Tablet, and Desktop)—zero floating pills covering scores, zero toast collisions, and instant 1-tap switching between Matrix and Story Mode.
  - Remove the redundant `Share This Comparison` button on Story Slide 9 (keep `Share` cleanly in the header). Unify Compare micro-copy (`Best Rate`, `25% wt`, `Edit (2/3)`) across all viewports.

---

## 4. Verification & QA Acceptance Criteria (All 3 Screen Types)

Once approved and implemented, we will verify every phase with:
1. **Automated Unit & Logic Tests:**
   - `S4` Water anchor parity (Evaluate card = Detail Sheet = Compare = Share PNG) + `₱` grocery tier labels.
   - Share Scorecard PNG dynamic anchor count & `₱` formatting.
   - Sample Benchmark provenance preservation & clean personal notes on Save.
   - FilipinoHomes `"— <N> sqm"` location cleanup + `floorAreaSqm` recovery.
   - Unified `0–100` score color token helper & tied-winner Compare Story subtitle.
2. **Full 3-Device Visual Re-Crawl (`Mobile 390×844` + `Tablet 768×1024 & 1024×768` + `Desktop 1280×800`):**
   - `0` console errors, `0px` horizontal overflow on all 3 screen types.
   - Mobile sticky chrome `<= 15%` across all screens.
   - Tablet `768px` cleanly displays unified 5-tab top nav (zero bottom-bar hybrid); Tablet `1024px` Evaluate inputs sit cleanly in `2×2`.
   - Zero sub-44px primary/secondary touch targets, zero modal leaks across tabs, zero floating-pill or toast collisions, and `UN?T Score` ring cleanly visible above the fold on mobile Evaluate.

---

## 5. Review Checkpoints for Your Approval

Please confirm if you'd like to proceed with **all phases**, or adjust any of these product/design calls first:
1. **Navigation & Tablet Breakpoint:** Standardize on **`Saved (n)`** everywhere (replacing Desktop `"Shortlist (n)"`), promote the 5-tab top nav bar down to **Tablet Portrait (`768px+`)** so iPads get direct `Compare` access without a stretched bottom bar, and change `"Android Install"` to **`Install App`**.
2. **Saved Empty State Compare Behavior:** Stop auto-pre-selecting 2 benchmarks into `Compare Selected (2)` when a user has 0 saved units; show a dedicated **`Compare Sample Benchmarks`** button instead.
3. **Evaluate Mobile Auto-Collapse:** Automatically collapse the Evaluate search/input form into a 1-line summary bar (`Edit`) after loading a condo or benchmark on mobile so the scorecard renders immediately above the fold.
4. **Unified 4-Tier Score Palette & `₱` Everywhere:** Adopt **Strong (80–100 Emerald) · Good (65–79 Teal) · Fair (50–64 Amber) · Weak (0–49 Red)** everywhere and replace every remaining `PHP` and USD `$` symbol with `₱`.
