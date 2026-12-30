# [Audit] [2026-12-27] Mobile UI/UX Audit Report

**Audit Scope:** Full mobile portrait viewport review (`360px–430px` width) across all root tabs (`Discover`, `Evaluate`, `Map`, `Saved`), nested flows (`Compare`, `Story Mode`), and overlays (`Pillar Detail`, `Share Scorecard`, `Paste Listing`, `Custom Weights`, `Autocomplete`).

---

## Executive Summary
The core product functionality and navigation choreography are solid, but the mobile layout currently suffers from **horizontal contention** (buttons and scores stealing width from titles), **chimney wrapping** (narrow text stacked beside empty whitespace), **27 ellipsis truncations** hiding critical decision data (addresses, tower numbers, formula details), **text-heavy telemetry** where visual indicators would scan 3x faster, **inline chip labels** breaking visual hierarchy, and **competing native scrollbars** inside nested containers.

---

## 1. Text Squeezed Into Small Containers by Competing Components

| Screen / Component | Location | What Happens on Mobile (`375px`) | Recommended Fix |
| --- | --- | --- | --- |
| **Evaluate — Scorecard Header** | `src/App.tsx:1232–1297` | `flex items-start justify-between` puts the building metadata, title, and address beside two `shrink-0` buttons (`Share` + `Save Unit` ≈ `210px`). Inside a `303px` card, the text column is crushed to **~85px–110px**. | Stack identity full-width above actions (see Section 2), giving title, metadata, and address `100%` horizontal room. |
| **Evaluate — 5-Pillar Rows** | `src/App.tsx:1346–1381` | Long titles (`S2. Accessibility, Traffic & Connectivity`, `S4. Amenities, Walkability & Daily Errands`) plus weight metadata and verbose formula notes share a row with the right-side score + tier + chevron (`~76px`), cramping the left side. | Place the pillar title + right score on a clean top line, full-width progress bar underneath, and compact visual sub-metrics below (no cramped single-column squeeze). |
| **Discover — Listing Card Header** | `src/components/DiscoverView.tsx:587–623` | `barangay · city · unitType · furnishing`, `buildingName`, and `title` compete with the right-aligned `Est. S1` score block, forcing tight wrapping on multi-word condo names. | Keep `buildingName` + compact score badge on row 1, and move metadata (`barangay · unitType · furnishing`) cleanly below at full width. |
| **Saved — Shortlist Card Header** | `src/App.tsx:1515–1535` | `buildingName` sits beside a large `text-2xl` composite score + tier readout, wrapping longer condo tower names into 3 skinny lines. | Reserve the top utility strip for `barangay · Saved/Benchmark` + compact score indicator, then give `buildingName` full width below. |
| **Pillar Detail Sheet — Header** | `src/components/PillarDetailSheet.tsx:108–134` | Pillar title competes horizontally with BOTH the numeric score/tier AND the `44×44` close button (`~105px` combined). | Keep `Pillar Sx · Effective weight` + close button on row 1, and render the full pillar title + score readout cleanly on row 2. |

---

## 2. Text Squeezed Despite Abundant Free Whitespace

| Screen / Component | Location | Why Whitespace Is Wasted | Recommended Fix |
| --- | --- | --- | --- |
| **Evaluate — Scorecard Header ("Chimney Effect")** | `src/App.tsx:1232–1297` | Because `Share` and `Save Unit` are pinned to the top-right (`items-start`), the entire left text column is locked to ~35–40% width for its full vertical height. Directly beneath the `44px` buttons, **~60% of the card width sits completely blank** while the unit name and metadata stack into 5–6 narrow lines on the left. | Break the single flex row into two clean bands: **(1) Full-width identity block** (metadata → full building name → full address) followed by **(2) Full-width 2-button action row** (`Share` + `Save Unit` in `grid-cols-2`), eliminating the dead right-hand void completely. |
| **Evaluate — Score Gauge Block** | `src/components/ScoreGauge.tsx:68–115` | The `136px` SVG ring locks the adjacent text column to `~150px`, wrapping `Data Confidence: High · 5/5 pillars verified` awkwardly while empty space sits beneath the ring. | Scale the ring to `104px` on mobile (`sm:136px`) and format confidence cleanly on two crisp lines (`Confidence: High` / `5 of 5 pillars verified`) with a small visual confidence meter. |
| **Compare — 2-Unit Portrait Headers** | `src/components/CompareView.tsx:150–200` | Each half-width column (`~155px`) places a `32×32` remove (`X`) button directly beside the condo name, squeezing the title to `~110px` while whitespace sits beneath the `X` button. | Place a tiny top bar inside each unit header (unit rank/slot on left, `X` remove button on right), then give the condo name **100% of the column width** below. |
| **Discover — Hero Area Median Row** | `src/components/DiscoverView.tsx:247–271` | On mobile, a 4-line descriptive paragraph sits above the `30-Day Area Median` readout and pushes the search box far down the viewport. | Tighten the subtitle to 1 concise line and surface the 30-Day Area Median as a compact horizontal stat strip directly anchored to the search bar. |

---

## 3. Text Shortened With Ellipsis (`truncate` / `line-clamp-*`)

A codebase audit revealed **27 UI truncation sites**. Truncating location names, tower identifiers, addresses, and scoring formulas undermines trust and forces guesswork.

### Priority Ellipsis Removals
1. **Evaluate — Property Address** (`src/App.tsx:1263`, `truncate`): Cuts off street/barangay right when verifying the exact building. → **Allow full-width natural wrap (`leading-relaxed`).**
2. **Evaluate — Pillar Formula Notes** (`src/App.tsx:1369`, `truncate`): Cuts off the last 1–2 sub-metrics (`...Traffic Tax 58 (40%) · Fib...`). → **Replace with full-width micro-visual stats (Section 4) or natural wrap.**
3. **Place & Area Autocomplete Dropdowns** (`src/components/PlaceSearchInput.tsx:235,239`, `src/components/AreaAutocompleteInput.tsx:272,276`, `truncate`): In Metro Manila, condo towers share long prefixes (*"Avida Towers Centera Tower 1 / 2 / 3"*); truncating hides the tower number! → **Allow natural 2-line wrap on primary text and full secondary address wrap.**
4. **Discover — Listing Metadata & Title** (`src/components/DiscoverView.tsx:592,604`, `truncate`, `line-clamp-1`): Clips furnishing status and unit highlights. → **Split metadata onto its own wrapping flex row and omit redundant titles.**
5. **Compare View — Unit Names, Barangays & Metric Labels** (`src/components/CompareView.tsx` — 13 instances across lines `172–608`): Clips condo names and sub-labels on narrow mobile screens. → **Give unit names full column width with natural wrap; shorten metric row labels to crisp 1–2 word headings (`Rent`, `Rate / sqm`, `Rush Tax`, `Flood`).**
6. **Compare Story Deck — Winner Headlines & Cards** (`src/components/CompareStoryDeck.tsx` — 10 instances across lines `131–620`): Even the hero Winner title (`line 203`) truncates with `...`! → **Use `text-balance` with natural wrapping so winners are never cut off.**
7. **Map Selected Anchor Card** (`src/components/MapExplorer.tsx:350`, `truncate`): Clips POI names inside the bottom sheet preview. → **Allow natural wrap (`leading-snug`).**
8. **Sheets & Saved Notes** (`PillarDetailSheet.tsx:434,437`, `ShareScorecardSheet.tsx:176`, `App.tsx:1557`): Wrap citation titles and share subtitles naturally; for long Saved viewing notes, use a clean `"Show more"` toggle instead of silent `line-clamp-2`.

---

## 4. Replacing Text-Heavy Blocks With Visual Indicators

| Area | Current Text-Heavy Presentation | Visual Replacement |
| --- | --- | --- |
| **Evaluate — 4-Metric Telemetry Grid** (`src/App.tsx:1308–1336`) | Plain text strings including raw enum formatting (`medium · 200m to 1km`, `3 confirmed`). | Add semantic icons (`Tag`, `Car`, `ShieldAlert`, `Wifi`) + **visual status cues**: a 3-bar signal strength icon for Fiber ISPs, color-coded flood/fault status dots with human labels (`Low Flood · >1 km Fault`), and a mini Traffic Tax severity bar (`1.0x–3.0x`). |
| **Evaluate — Pillar Sub-Metrics** (`src/App.tsx:1369`) | Dense text sentence (`Anchors 60/60 · Affordability 12/20 · Delivery 10/10 · Park/Noise 10/10`). | **Pillar-specific micro-visuals**:<br>• **S1**: Mini horizontal ruler marking unit rate vs. area median.<br>• **S2**: 3 icon+score tokens (`Transit`, `Rush`, `Fiber`).<br>• **S3**: 3 color-coded status icons (Flood, Fault, 24/7 Night Safety).<br>• **S4**: 4 mini walkable amenity icons (Grocery, Pharmacy, 24/7, Laundry) lit in teal when present.<br>• **S5**: Star rating graphic + review count + red-flag alert indicator. |
| **Evaluate — Persona Weight Summary** (`src/App.tsx:1222–1226`) | Long sentence or `"Value 25% · Mobility 25% · Hazards 20%..."` text string. | Render a sleek **5-segment proportional stacked bar** with compact percentage markers underneath so users immediately *see* how their chosen persona shifts weight priorities. |
| **Saved — Mini S1–S5 Score Grid** (`src/App.tsx:1545–1554`) | 5 identical neutral gray boxes with monochrome numbers. | Add a thin **tier-colored indicator strip** (`emerald`, `amber`, `orange`, `red`) along the bottom of each S1–S5 box so strengths and weak spots stand out instantly while scanning. |
| **Compare — Walkability & Hazard Rows** (`src/components/CompareView.tsx`) | Multi-word text lists inside narrow cells. | Use compact 4-icon amenity strips and color-coded hazard dots so comparing 2–3 units takes a single glance. |

---

## 5. Chip Categorization & Label Hierarchy

Chips should **always** render cleanly **below** the label that describes their category—never inline on the same baseline where wrapping creates ragged alignment.

| Screen / Component | Location | Current Issue | Fix |
| --- | --- | --- | --- |
| **Discover — Popular Areas** | `src/components/DiscoverView.tsx:392–409` | `Popular areas:` sits inline beside the first 1–2 chips inside `flex flex-wrap items-center`, causing awkward line-2 indentation. | Render `Popular areas` as a standalone block label (`text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2`), with area chips cleanly grouped underneath. |
| **Discover — Portals Filter** | `src/components/DiscoverView.tsx:367–386` | `Portals:` sits inline with portal toggle chips. | Stack `Portals` label directly above the portal chip group (`space-y-1.5`). |
| **Evaluate — Quick-Start Benchmarks** | `src/App.tsx:1094–1114` | `Benchmarks:` sits inline with benchmark chips and shares the same flex row as `Refresh Live Commute`. | Render `Quick-Start Benchmarks` as a block label above the benchmark chips, and place `Refresh Live Commute` on its own clear action row. |
| **Map Explorer — Layer Filter Chips** | `src/components/MapExplorer.tsx:212–237` | Layer chips sit unlabeled next to `Walk to Transit` and `Drop Pin` action buttons in a single crowded toolbar. | Group `Nearby Layers` label above a dedicated clean horizontal chip strip, and separate map actions (`Walk to Transit`, `Drop Pin`) into a tidy secondary action row. |

---

## 6. Scrollbar Hierarchy (One Primary Scrollbar + Muted Nested Scrollbars)

Currently, `src/index.css` defines no custom styling for nested scrollbars, so nested containers display full-size OS scrollbars that compete visually with the page's primary vertical scrollbar.

### Findings
1. **Map Explorer Layer Rail** (`src/components/MapExplorer.tsx:212`): Bare `overflow-x-auto` displays an intrusive thick horizontal scrollbar directly beneath the filter buttons.
2. **Autocomplete Dropdowns** (`PlaceSearchInput.tsx:221`, `AreaAutocompleteInput.tsx:250`): `max-h-72 overflow-y-auto` renders a heavy native vertical scrollbar inside floating menus.
3. **Bottom Sheets & Modals** (`PillarDetailSheet.tsx:137`, `ShareScorecardSheet.tsx:235`, `PasteListingSheet.tsx:211`, `CustomWeightsSheet.tsx`): Full-thickness OS scrollbars appear inside modal content containers.
4. **Desktop Compare Table** (`CompareView.tsx:498`): Unstyled `overflow-x-auto`.
5. **Story Deck** (`CompareStoryDeck.tsx:659`): Uses duplicated inline arbitrary scrollbar classes instead of the shared `.no-scrollbar` utility.

### Standard Scrollbar System to Implement
- **Primary Page Vertical Scroll**: Keep the document's main vertical scrollbar distinct and native so users always know their page depth.
- **Nested Vertical Containers (`.scrollbar-subtle`)**: Define a reusable muted scrollbar utility in `src/index.css` (`4px` width, transparent track, subtle translucent slate thumb `rgba(148, 163, 184, 0.35)` darkening gently on hover/scroll, `scrollbar-width: thin`). Apply to all bottom sheets, autocomplete lists, and desktop table overflow.
- **Horizontal Chip Rails & Carousels (`.no-scrollbar` + Edge Fade)**: Hide scrollbars completely on horizontal swipe tracks (`MapExplorer` layers, `CompareStoryDeck`, `DiscoveryHighlightsCarousel`) and add a subtle right-edge white gradient fade cue to signal horizontal scrollability cleanly.

---

## 7. Additional Mobile UX Nitpicks & Opportunities

1. **Above-the-Fold Score Visibility in Evaluate Tab**:
   - When opening a unit from **Discover** or **Saved**, the top ~480px of the mobile Evaluate screen is occupied by the search box, 4 numeric inputs, benchmarks, and persona picker—pushing the actual **Scorecard** below the fold!
   - **Suggestion**: Add a compact **collapsed Unit Parameters summary bar** (`PHP 22,000/mo · 24 sqm · BGC · [Edit Inputs]`) whenever a user arrives from Discover/Saved, placing the composite score gauge and 5 pillars immediately above the fold on mobile.
2. **Sub-44px Touch Targets on Mobile**:
   - Several buttons/chips dip below Apple HIG / Material 3's `44px` minimum tap target: Benchmark chips (`34px`), Portal chips (`34px`), Popular area chips (`34px`), `Custom Sliders` (`34px`), Map layer chips (`36px`), `Sort` dropdown (`36px`), and Carousel prev/next arrows (`32px`).
   - **Suggestion**: Standardize mobile interactive targets to `min-h-[40px]`–`min-h-[44px]` (with generous invisible tap padding where visual height should stay compact).
3. **Mobile Numeric Keyboard Ergonomics**:
   - Inputs for Rent, Floor Area, Area Median, and Max Budget use `type="number"` without `inputMode="numeric"` (or `decimal` for km) and lack inline `₱` / `sqm` unit adornments. Adding proper `inputMode` + inline units speeds up one-handed editing.
4. **Raw Token Formatting Cleanup**:
   - `Flood / Fault` in Evaluate (`src/App.tsx:1326–1327`) displays raw underscore-replaced tokens (`gt 1km`, `lt 200m`). Map all enum tiers to polished labels (`> 1 km from fault`, `200m–1 km from fault`, `< 200m from fault`).
5. **Bottom Navigation Active Affordance**:
   - Currently active mobile tabs only change tint color. Adding a crisp top accent bar (`w-8 h-0.5 rounded-full bg-[#0F766E]`) and subtle `active:scale-95` feedback strengthens tactile clarity.
6. **Eliminate Remaining Inline `style` Props**:
   - `src/App.tsx:1366` (pillar progress bars), `src/components/ScoreGauge.tsx:69`, and `src/components/MapExplorer.tsx:322` still contain legacy inline `style` attributes—converting them to Tailwind / SVG `viewBox` patterns keeps styling 100% uniform.
7. **Redundant Header Copy, Inverted Hierarchy & Orphaned Separators (`·`)**:
   - Benchmark titles baked `(Sample Benchmark)` into `buildingName` while the metadata row also rendered `Sample Benchmark`; `barangay` appeared above the title and was repeated verbatim at the end of `address`; and standalone `<span>·</span>` flex children wrapped onto their own line on narrow viewports.
   - **Fix**: Strip `(Sample Benchmark)` from benchmark `buildingName` values, use a clean title-first hierarchy (`buildingName` → full `address` → provenance/median/source line without duplicating `barangay`), and remove standalone flex-child middots (`·`) so separators never orphan onto their own line.

---

## 8. Prioritized Remediation Plan (Completed)

### Phase 1 — High-Impact Layout & Readability Fixes (Quick Wins)
- [x] Refactor **Evaluate Scorecard Header** into a full-width identity block + full-width 2-button action row (fixes both text squeeze and wasted whitespace).
- [x] Remove all `truncate` / `line-clamp` ellipsis across **Evaluate**, **Autocomplete**, **Discover**, **Map Preview**, **Compare**, and **Story Deck** (27 sites).
- [x] Move **Popular areas**, **Portals**, **Benchmarks**, and **Map Layers** labels cleanly above their chip groups.
- [x] Add `.scrollbar-subtle` and apply `.no-scrollbar` + edge fade to horizontal rails (`MapExplorer`, sheets, dropdowns).

### Phase 2 — Visual Upgrade Pass (Replace Text Walls With Micro-Visuals)
- [x] Upgrade **Evaluate Telemetry Grid** & **Pillar Sub-Metrics** to icon-led visual indicators (Fiber signal bars, amenity check icons, flood/fault indicators, S1 median ruler, raw enum humanization).
- [x] Add **5-segment stacked weight bar** to Persona Selector and **tier-colored micro-bars** to Saved shortlist pillar tiles.
- [x] Refine **ScoreGauge** mobile sizing (`104px` on `<sm`) and **Compare** 2-unit column header layout.

### Phase 3 — Mobile Ergonomics & Above-the-Fold Polish
- [x] Add collapsible **Unit Summary Bar** on Evaluate when opened from Discover/Saved so the Scorecard appears immediately above the fold.
- [x] Raise sub-44px mobile touch targets, add `inputMode="numeric"` / inline unit labels, polish bottom-nav active indicator, and clear remaining legacy inline `style` props.
- [x] Deduplicate benchmark titles & repeated `barangay`/`address` copy, enforce title-first scorecard & Saved card header hierarchy, and eliminate orphaned middot (`·`) flex separators.
