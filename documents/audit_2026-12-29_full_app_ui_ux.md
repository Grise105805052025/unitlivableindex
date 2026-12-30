# [Audit] [2026-12-29] Full-App QA, UI/UX & Product Consistency Audit

**Review Panel:** Senior QA Tester · Head UI/UX Designer · Product Manager  
**Crawl Coverage (All 3 Screen Types):** **46 full-viewport screenshots** across:
- **Mobile (`390×844`)** — 22 screens (all 5 tabs, 6 Pillar Detail Sheets, Custom Weights, Paste Sheet, Share Sheet, Sync/Auth, Compare Portrait & Story Mode)
- **Tablet Portrait (`768×1024`) & Landscape (`1024×768`)** — 18 screens (`md:` and `lg:` breakpoint audit across Discover, Filters, Paste Sheet, Evaluate, S4 Sheet, Share Sheet, Map, Saved, Compare Matrix & Story Mode)
- **Desktop (`1280×800`)** — 6 screens (Discover Results, Evaluate Split-Pane, Map Explorer, Shortlist, Compare Matrix & Story Mode)

**Runtime Health:** `0` console/runtime errors, `0px` horizontal overflow across all three screen types. However, **38 distinct UI/UX, breakpoint, data-consistency, copy, and ergonomics defects** were confirmed visually and via automated DOM telemetry.

---

## Executive Summary

| Severity | Count | Core Theme |
| :--- | :---: | :--- |
| **P0 — Critical Trust / Functional Break** | **6** | Conflicting data between views (`S4` Water struck out vs `7/7`, Share PNG `7/7` mismatch, modal state leaking across tabs, saving a Sample Benchmark re-labeling it as `"Live Evaluation"` and duplicating it, contradictory `Saved (0)` vs `Compare Selected (2)` state, FilipinoHomes `— 31 sqm` missing `S1`). |
| **P1 — High UI/UX, Tablet & System Inconsistency** | **19** | Three competing `0–100` score color scales, mismatched pillar legend colors (`Persona Bar` vs `Custom Weights`), **Tablet `768px` hybrid mobile/desktop navigation shell** (blank top header + `"Android Install"` + stretched 4-tab bottom bar missing Compare), **Tablet `1024px` cramped 4-column Evaluate inputs**, **USD `$` signs & raw `+8/+4` formula inside `S4` sheet**, floating Compare `Story Mode` pill covering content across all 3 screen types, uncollapsed Mobile Evaluate form, outdated Highlights Carousel copy (`5-Pillar`, old portals, `PHP/sqm`), inconsistent navigation naming (`Shortlist` vs `Saved`), and mixed `PHP` vs `₱` currency formatting. |
| **P2 — Medium Polish & Ergonomics** | **13** | Sub-44px touch targets, clipped search placeholders (on both Mobile `390px` and Tablet `768px`), conflicting disabled button styles inside Paste Listing Sheet, unhighlighted active preset pills in Custom Weights, awkward brand-mark split (`UN?` / `T`), redundant map header chrome reducing mobile map canvas to ~42%, and internal jargon (`RA 10173`, `Sakay.ph Traffic Tax`, `0 nearby places shown`). |

---

## 1. Cross-App System Defects (Mobile, Tablet & Desktop)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **SYS-01** | **P0** | QA | **Active modals/sheets leak across tab navigation.** Opening `S1 Value for Money` (or `Custom Pillar Weights`) on `Evaluate` and switching to `Discover` leaves the Evaluate modal open directly on top of the Discover feed. |
| **SYS-02** | **P1** | UI/UX | **Three competing `0–100` score & rush-hour color scales.** The exact same scores (`76`, `75`, `79`, `64`) render **teal** on Evaluate & Saved, **amber/orange** on Compare, and **teal/amber/red** on Discover. Even `2.00x rush` renders an **amber dot** on Evaluate and a **red dot** on Compare. |
| **SYS-03** | **P1** | UI/UX + PM | **Navigation nomenclature & platform label mismatch.** Desktop & `1024px` Tablet top nav uses `Map Explorer`, `Shortlist (n)`, `Compare (n)`, and **`Android Install`** (shown on Tablet `768px` AND `1280px` Desktop!); Mobile & `768px` Tablet bottom nav uses `Map` and `Saved (n)`. Meanwhile the screen heading reads `Saved Rentals & Benchmarks` and toast reads `"Saved to device shortlist"`. |
| **SYS-04** | **P1** | UI/UX | **Mixed `PHP`, `₱`, and USD `$` currency symbols & missing thousands separators.** Discover & Evaluate use `₱`, but Highlights Carousel, Paste Listing Value Check (`PHP  714/sqm` with a double space!), Custom Weights desktop hints (`PHP/sqm`), and Share Scorecard PNG (`PHP 21,000/mo`) output `PHP`—while `S4` Grocery Tier still uses **USD `$` / `$$` / `$$$+`**! Saved cards format `₱33,000/mo` with commas but `₱1031/sqm` without commas; numeric inputs show unformatted `22000` / `30000`. |
| **SYS-05** | **P1** | PM | **Inconsistent Persona & CBD names across screens.** Personas appear as `Balanced` / `Commuter` on Evaluate & Custom Weights, `Balanced Default` on Compare, and `Daily Commuter` on Share Sheet. CBDs appear as `"Bonifacio Global City (High Street)"` in Discover Filters vs `"BGC"` in Evaluate. |
| **SYS-06** | **P2** | UI/UX + QA | **Widespread sub-44px touch targets & toast collisions.** Measured DOM targets below 44px include top-left brand button (`68×28`), Discover `Refresh` (`59×16`), portal source links (`16px` tall), carousel indicators (`56×20`), range sliders (`8px` tall), Compare story jump bars (`34×22`), and top nav links (`30px`). Bottom toasts (`"Saved to device shortlist"`, auth error toast) overlap primary action buttons and Compare's floating `Standard` pill. |

---

## 2. Tablet Breakpoint Findings (`768×1024` Portrait & `1024×768` Landscape)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **TBL-01** | **P1** | UI/UX + PM | **Hybrid "Frankenstein" navigation chrome on Tablet Portrait (`768×1024`).** Because top navigation switches at `lg:` (`1024px`) while `"Android Install"` expands at `sm:` (`640px`), iPad/Tablet Portrait gets an empty center header + desktop `"Android Install"` label on top AND a stretched mobile 4-tab bottom bar (`192px` per tab, with NO direct `Compare` tab!) wasting 64px along the bottom. |
| **TBL-02** | **P1** | UI/UX | **Cramped 4-column input row & clipped Map layers on Tablet Landscape (`1024×768`).** In the `lg:` Evaluate split-pane, all 4 form inputs (`Monthly Rent`, `Floor Area`, `Area Median`, `Target Work CBD`) squeeze into 4 narrow ~115px columns, crowding `₱ 780 /sqm` and the CBD dropdown. In the adjacent Map panel, `NEARBY LAYERS` clips off at `Ho…` without an obvious scroll cue. |
| **TBL-03** | **P1** | UI/UX + PM | **USD `$` signs & raw formula `+8/+4` exposed in `S4` Pillar Detail Sheet.** Full-height Tablet view of `S4` clearly revealed `Grocery & Errand Affordability Tier` labeled **`$ Budget` / `$$ Mid` / `$$$+ Boutique`** (US dollars in a Metro Manila app!) and `Park / Jogging Path (1 km)` showing raw **`Yes · +8/+4`**. |
| **TBL-04** | **P2** | UI/UX | **Tablet Paste Sheet disabled-button mismatch & Filter truncation.** Inside `Paste Listing Sheet` (`768×1024`), disabled `Extract Details` is solid dark gray (`slate-500`) while disabled `Score Livability` is translucent pale teal (`teal-700/50`). On `768px` Discover, the search placeholder still clips (`"Salcedo Villa"`), `Target Work CBD` clips into its dropdown arrow (`"Bonifacio Global City (High St"`), and the duplicate Saved/Benchmark `Greenfield District` cards sit literally side-by-side in the 2-column grid. |

---

## 3. Screen-by-Screen Findings (All Viewports)

### A. Discover (`Discover Zero-State`, `Filters`, `Paste Listing Sheet`, `Results`)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **DSC-01** | **P0** | QA | **FilipinoHomes sqm/location parser leak (`Lush Residences`).** Card displays `San Antonio, Makati City — 31 sqm · 1BR · Fully Furnished` with `— 31 sqm` embedded inside `barangay` while `floorAreaSqm` stays `null`, causing `S1` to show `-` (`Est. · 3/6`) even though `"31 sqm"` is visibly present. |
| **DSC-02** | **P1** | PM | **Outdated & contradictory Highlights Carousel copy.** Slide 1 lists legacy portals (`Lamudi, Rentpad, Carousell`) instead of the current default set (`Rent.ph, DotProperty, Hoppler, FilipinoHomes`) and still says `PHP/sqm`. Slide 3 still says **`On-Demand 5-Pillar Audit`** instead of **6-Pillar Audit**. |
| **DSC-03** | **P1** | PM | **Misleading initial `"Metro Manila"` hero median.** Before searching, the hero displays `30d Median · Metro Manila ₱1,200/sqm · Baseline` — silently pulling BGC's `₱1,200/sqm` rate and presenting it as a Metro Manila-wide median. After searching `Kapitolyo, Pasig`, the hero shows `Kapitolyo ₱820/sqm` while cards beneath benchmark against `Pasig median (₱790/sqm)` without clarifying why they differ. |
| **DSC-04** | **P1** | UI/UX | **Paste Listing Sheet lacks sticky footer CTA & has copy/math polish issues.** On `390×844` mobile, the primary button (`Locate & Score Livability`) scrolls below the fold while `Instant Value Check` is sliced in half at the bottom edge. Value Check assumes `₱1,200/sqm` BGC median even when no location is typed, has a double space (`PHP  714/sqm`), and exposes statute jargon (`RA 10173`). |
| **DSC-05** | **P2** | UI/UX | **Mobile & Tablet Discover layout ergonomics.** Search placeholder truncates mid-word on both `390px` and `768px`. Secondary CTAs stack asymmetrically on mobile. `Max Monthly Rent (₱)` omits the inline `₱` adornment used on Evaluate. Expanded Filter chips press against the mobile bottom nav without clearance. Mobile results toolbar wraps `Refresh` onto an orphan line. |

---

### B. Evaluate (`Zero-State`, `Active Scorecard`, `Custom Pillar Weights`, `Pillar Detail Sheets S1–S6`, `Share Scorecard Sheet`)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **EVL-01** | **P0** | QA | **`S4` Water anchor contradiction (`Struck-out` on Scorecard vs `Checked / 7/7` in Sheet).** For `Greenfield District`, the Evaluate Scorecard `S4` row renders `Water` with a **strikethrough**, yet opening the `S4` Pillar Detail Sheet shows `Water Refilling Station (+6)` **enabled** and the header badge says `7/7 daily anchors`. |
| **EVL-02** | **P0** | QA + PM | **Share Scorecard PNG displays wrong anchor count & mixed currency.** Even when a unit has missing walkability anchors, the generated PNG summary card prints `7/7 walk · 3 ISP` and formats prices as `PHP 21,000/mo · PHP 700/sqm`. |
| **EVL-03** | **P0** | QA + PM | **Saving a Sample Benchmark corrupts provenance & pollutes personal notes.** Tapping `Save Unit` on a benchmark flips its Evaluate badge from `"Sample Benchmark"` to **`"Live Evaluation"`**. Meanwhile, benchmark disclaimer text (*"Reference benchmark — run a live search above…"*) is pre-populated inside editable `Property Viewing Notes` and persisted onto Saved cards where there is no search bar above. |
| **EVL-04** | **P1** | UI/UX | **Evaluate search form never auto-collapses after selecting a unit on mobile.** Picking a Quick-Start Benchmark leaves the ~540px input card fully expanded above the scorecard, slicing the `UN?T Score` ring right at the bottom navigation bar. The tiny `^` collapse chevron has no label and is easy to miss. |
| **EVL-05** | **P1** | UI/UX | **Pillar color mismatch between Persona Bar and Custom Weights Sheet.** On Evaluate's Persona Bar, `S4 Walk` is **purple** and `S5 Reviews` is **rose/red**; inside `Custom Pillar Weights`, `S4 Amenities` is **emerald green** and `S5 Building Sentiment` is **purple**. Additionally, the `Presets` row inside `Custom Pillar Weights` shows zero active highlight for the currently selected preset. |
| **EVL-06** | **P1** | UI/UX | **`S4` Pillar Detail Sheet visual wall & mutually-exclusive fallback confusion.** All 8 amenity toggles render as solid dark-teal slabs (`bg-teal-700`) with no checkmarks, looking like CTA buttons. Both `Hospital (<= 2 km)` and `Urgent Clinic (<= 1 km, fallback)` can be toggled on simultaneously despite the footnote stating Urgent Clinic is only a fallback when Hospital is absent. |
| **EVL-07** | **P1** | UI/UX + QA | **Evaluate KPI grid & `S3`/`S5` micro-discrepancies.** (1) Top KPI grid uses a **cellular signal-bar icon** for `Fiber ISPs`, whereas `S6` below uses **Wi-Fi** for Fiber ISPs and signal bars for `5G/Cell`. (2) `S3` card summary omits `Outages -5` shown inside `S3` sheet. (3) Active persona name is invisible near the `UN?T Score` gauge. (4) Evaluate's embedded map tooltip erroneously says *"Search a condo in **Evaluate**"* while already inside Evaluate, and shows raw `"0 nearby places shown"`. |
| **EVL-08** | **P2** | UI/UX | **Evaluate mobile zero-state polish.** Placeholder truncates mid-word (`"or street in M"`). Zero-state buttons (`Browse Discover Feed` bordered vs `Explore on Map` filled slate) have mismatched visual hierarchy and sit tightly against the bottom nav bar. |

---

### C. Map Explorer (`Empty State` & `Active Unit State`)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **MAP-01** | **P1** | UI/UX | **Excessive vertical header chrome shrinks mobile map canvas to ~42%.** Stacked page header + full-width `"Back to Scorecard"` / `"Go to Evaluate"` row + `"NEARBY LAYERS"` chips + secondary row (`Walk to Transit`, `Drop Pin`) consume ~280–300px before the map starts. In empty state, `"Drop Pin"` sits alone inside an empty white card bar. |
| **MAP-02** | **P2** | UI/UX | **Brand mark splits mid-word on Mobile Map header.** On `390px` mobile, the active unit subtitle wraps awkwardly as `… Mandaluyong · UN?` / `T Score 83/100`. |

---

### D. Saved / Shortlist (`Empty` & `Populated`, Mobile, Tablet & Desktop)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **SAV-01** | **P0** | PM + UX | **Contradictory empty/populated Compare selection state.** With `0` saved units (`Saved (0)` / `Shortlist (0)` + `"No saved units yet"`), the primary CTA reads **`Compare Selected (2)`** because 2 Sample Benchmarks are silently pre-selected. Even after saving real units, saved cards show unselected `Compare` buttons while the pre-selected benchmarks sit beside or below them. |
| **SAV-02** | **P1** | QA + PM | **Duplicate cards & missing section hierarchy.** Saving a Sample Benchmark creates a second identical card (`Saved Unit: Greenfield District`) right beside/above `Sample Benchmark: Greenfield District` with no visual divider separating personal saved units from reference benchmarks. |
| **SAV-03** | **P1** | UI/UX | **Fragmented Pillar Strip visual language.** Saved cards render **6 nested bordered mini-cards** (`S1`–`S6` boxes inside a card), whereas Discover uses the cleaner borderless 6-column `PillarCoverageStrip`. |
| **SAV-04** | **P2** | QA | **Sticky height cap breach (`169px` = 20.0% of 844px mobile viewport)** when sticky compare bar is shown alongside header + bottom navigation (exceeding the 15% mobile chrome budget). |

---

### E. Side-by-Side Compare (`Portrait Stack`, `Story Mode`, `Tablet & Desktop Matrix`)

| ID | Sev | Owner | Confirmed Observation |
| :--- | :---: | :---: | :--- |
| **CMP-01** | **P1** | UI/UX | **Floating `Story Mode` / `Standard` pill obstructs content across ALL 3 screen types.** On Mobile (`390px`), Tablet (`768px` & `1024px`), and Desktop (`1280px`), the fixed dark bottom-right pill sits directly over right-column scores (`Legazpi Village 79/100`, `Fault: > 1 km`, `S5`/`S6 Leader`) and overlaps toast messages. |
| **CMP-02** | **P1** | QA + PM | **Story Mode tied-winner card displays wrong single-unit neighborhood.** When `Greenfield District & Legazpi Village` tie at `85`, the hero subtitle prints only `"Highway Hills, Mandaluyong · Confidence: High"`, dropping Legazpi Village's location entirely. |
| **CMP-03** | **P2** | UI/UX | **Desktop/Tablet Story Mode persistence & redundant Slide 9 CTA.** Switching to Tablet/Desktop while Story Mode is active leaves a narrow Story card floating in whitespace with no top toggle back to Matrix. Slide 9 (`Wrap-Up`) repeats a full-width `"Share This Comparison"` button directly beneath the top-bar `"Share"` button. Minor copy drift between mobile (`Best`, `25% wt`, `Edit (2/3)`) and tablet/desktop (`Best rate`, `wt 25%`, `Edit Selection (2/3)`). |

---

## Cross-Functional Sign-Off Summary

- **Senior QA Tester:** Priority 1 is closing the 6 data/state integrity bugs (`SYS-01`, `DSC-01`, `EVL-01`, `EVL-02`, `EVL-03`, `SAV-01`) across all three screen types so users never see contradictory numbers, stale modals, or corrupted benchmark provenance.
- **Head UI/UX Designer:** Priority 1 is unifying the visual & responsive system—one score color scale, one pillar palette, one `PillarCoverageStrip`, clean Tablet `md:` (`768px+`) top navigation and `lg:` (`1024px`) `2×2` Evaluate form ergonomics, `₱` instead of `$` in `S4`, a non-overlapping Compare header switcher, and reclaiming mobile viewport height on Evaluate & Map.
- **Product Manager:** Priority 1 is eliminating mental-model friction—consistent tab/persona/CBD/currency naming across Mobile, Tablet, and Desktop, honest baseline median labeling, updated Highlights Carousel claims (`6-Pillar`, active PH portals), and a clear separation between personal saved units and sample benchmarks.

> **Companion Action Plan:** See `major_app_wide_ui_ux_consistency_overhaul.md` for the complete phased remediation blueprint across Mobile, Tablet, and Desktop.
