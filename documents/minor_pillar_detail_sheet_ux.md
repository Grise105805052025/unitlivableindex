# [Minor] Pillar Detail Sheet UI/UX Refinement

> **Status: Implemented** — Above-the-fold factor controls, Score Impact Strip, background scroll lock, tactile switches, and conditional "Reset my edits" action are live across `S1`–`S6`.

## Summary

Redesign the mobile and desktop **Pillar Detail Sheet** across all six livability pillars (`S1`–`S6`) to resolve eight visual, ergonomic, and copy weaknesses observed on mobile viewports. By promoting primary pillar factors immediately above the fold, replacing the heavy raw-math card with a compact visual **Score Impact Strip**, locking background scroll to eliminate double scrollbars, translating internal developer jargon into renter-friendly language, flipping the double-negative exclusion control into a tactile switch, and conditionally showing a clearer **"Reset my edits"** action, renters can understand *why* a pillar scored as it did and adjust key factors within one second—without fighting nested gray boxes or scrolling past three administrative blocks first.

---

## User Review & Critical Decisions

> **Please review these design choices before clicking Proceed:**
>
> 1. **Score Breakdown Presentation**: Confirm replacing the top `Formula Breakdown` monospace card with a compact, color-coded **Score Impact Strip** directly beneath the pillar score header, paired with a collapsed **"How this score is calculated"** disclosure for renters who want the full arithmetic equation.
> 2. **Data Source & Deep Web Verify Placement**: Confirm moving the data provenance note and **Deep Web Verify** button (`S3` & `S6`) *below* the primary factor controls into a clean hairline-separated **Data Source & Verification** section—keeping Flood, Fault, Fire, and Fiber ISP controls immediately visible above the fold.
> 3. **Conditional Reset Button**: Confirm renaming **"Reset Verified Data"** to **"Reset my edits"** and showing it in the sticky footer only when the renter has actually customized a field or excluded the current pillar (letting **"Done"** act as the clean primary button when no edits exist).

---

## 1. Overview & Core Concept

When a renter taps a pillar row on the Scorecard—such as **Pillar S3 · Hazards, Resilience & Safety (`35 High Risk`)**—their immediate intent is to answer two questions:
1. **What specifically caused this score?** (e.g., *High Flood -25*, *High Fire -25*, *Near Fault -15*)
2. **Can I verify or update those factors based on my ocular visit or local knowledge?**

Currently, the first ~360px of the sheet are consumed by administrative meta-blocks (raw monospace math, weight re-normalization toggle, and backend data pipeline copy), burying the actual hazard/lifestyle/connectivity controls completely off-screen. This refinement realigns the sheet around **progressive disclosure and renter-first hierarchy**:

- **Instant Diagnosis in the Header**: The pillar title, score, tier badge, and a scannable horizontal strip of active score drivers appear at the very top without boxed chrome.
- **Actionable Controls First**: Immediately below the header sits the core pillar evidence and editable controls (e.g., Flood, Fault, Fire, Sprinklers in `S3`; Rent/Area in `S1`; Transit/Sakay/Commute in `S2`; Daily Anchors in `S4`; Reviews in `S5`; Fiber ISPs & 5G in `S6`).
- **Quiet Secondary Settings Below**: Verification sources, **Deep Web Verify**, **"How this score is calculated"** formula disclosure, and the **"Include in overall score"** switch live cleanly at the bottom of the scroll body, separated by light hairlines rather than nested boxes.

---

## 2. User Experience & Visual Design

### Before vs. After Mobile Sheet Layout (`390×844` Portrait)

```text
BEFORE (Current Screenshot)                     AFTER (Proposed Refinement)
+-----------------------------------+ ||        +-----------------------------------+
|               ---                 | ||        |               ---                 |
| Pillar S3 · Effective weight 23% X| ||        | Pillar S3 · 23% weight          X |
| Hazards,             35 High Risk | ||        | Hazards, Resilience  35 High Risk |
| Resilience & Safety               | ||        | & Safety                          |
+-----------------------------------+ ||        | [Flood -25] [Fire -25] [Fault -15]|
| +-------------------------------+ | ||        +-----------------------------------+
| | Formula Breakdown             | | ||        | Flood Susceptibility (UP NOAH)    |
| | 100 - Flood (25) - Fault (15) | | ||        | [ Low | Medium | High | Unknown ] |
| | - Fire (25) - Outages (0) ... | | ||        | Moderate-to-high flood history... |
| +-------------------------------+ | ||        |                                   |
|                                   | ||        | Active Fault Distance (PHIVOLCS)  |
| Exclude as Missing Data [Included]| ||        | 2.30 km from West Valley Fault    |
| Dynamically re-normalizes...      | ||        | [ >1km | 200m–1km | <200m | Unk ] |
|                                   | ||        |                                   |
| +-------------------------------+ | ||        | Fire Risk History (36 mo)         |
| | Direct PH Data (Zero Search..)| | ||        | [ Low | Moderate | High | Unk   ] |
| | Computed from PHIVOLCS...     | | ||        |                                   |
| | [     Deep Web Verify       ] | | ||        | --- (smooth fade cue below) ---   |
| +-------------------------------+ | ||        +-----------------------------------+
| UP / Project NOAH Flood Susc...   | ||        | [Reset my edits]*     [   Done  ] |
+-----------------------------------+ ||        +-----------------------------------+
| [ Reset Verified Data ]  [ Done ] | ||         *Shown only when edits exist;
+-----------------------------------+ ||          background scroll locked (no 2nd bar)
   ^ Double scrollbars + buried controls
```

### Detailed Design Improvements (All 6 Pillars)

1. **Compact Visual Score Impact Strip (Replacing Top Math Card)**
   - Directly under the pillar title and `35 High Risk` score inside the sticky header, render a clean, single-row or wrapping strip of **active impact drivers** (no heavy gray outer box, no zero-impact clutter):
     - **S3 (Hazards)**: Semantic inline tokens for active penalties/bonuses (e.g., `Flood -25` in rose, `Fault -15` in amber, `Fire -25` in rose, `Sprinklers +5` in emerald, `24/7 Area +10` in emerald; or `No hazard penalties detected` in emerald when clean).
     - **S1 (Value)**: Compact delta readout (e.g., `₱850/sqm vs ₱920 area median · 8% below market`).
     - **S2 (Access & Traffic)**: Compact tokens (e.g., `Walk 420m`, `12/24 local routes`, `Traffic Tax -18%`).
     - **S4 (Daily Life)**: Compact tokens (e.g., `5/7 anchors`, `Mid-range groceries`, `Delivery hub`).
     - **S5 (Reputation)**: Compact tokens (e.g., `4.3★ weighted`, `8% red flags`).
     - **S6 (Connectivity)**: Compact tokens (e.g., `2 Fiber ISPs`, `5G unchecked`).
   - Keep the exact `pillar.formulaNote` available inside a lightweight collapsible **"How this score is calculated"** disclosure at the bottom of the sheet for analytical renters without cluttering the opening screen.

2. **Eliminate Double Scrollbars & Browser Scrollbar Arrows**
   - Lock `document.body` overflow while the sheet is open (preserving scroll position cleanly upon close) and apply `overscroll-contain` on the modal body so only **one** clean internal scroll track exists and background touch-bleed is impossible.
   - Strip default Chromium/Windows scrollbar up/down arrow buttons (`::-webkit-scrollbar-button { display: none; }`) from `.scrollbar-subtle` so the inner scrollbar looks sleek and native on every OS.
   - Add a subtle bottom gradient scroll-fade cue (`pointer-events-none`) right above the sticky footer border whenever more content exists below, replacing abrupt content slicing.

3. **Plain-English Consumer Copy (Zero Internal Jargon)**
   - Replace engineering terms across the sheet:
     - `"Direct PH Data (Zero Search Quota)"` → `"Verified from Philippine public records"`
     - `"Computed from PHIVOLCS fault geometry, UP NOAH flood index, PH News RSS, and TXTFIRE logs."` → `"Uses PHIVOLCS fault maps, UP NOAH flood records, and local fire & utility reports."`
     - `"Direct PH Registry & Reviews"` (`S6`) → `"Detected from condo registry & resident reviews"`
     - `"Exclude as Missing Data"` + `"Dynamically re-normalizes remaining pillar weights instead of scoring 0."` → **"Include in overall score"** + *"Turn off to skip this category without lowering your score."*
     - `"Effective weight 23%"` → `"23% of total score"` (or `"Excluded from total score"` when switched off).

4. **Whitespace & Hairlines Over "Cards Within Cards"**
   - Remove the stacked gray bordered containers around the formula and verification metadata.
   - Separate sections with generous breathing room (`space-y-5`) and crisp `border-t border-slate-100` hairline dividers so the sheet reads as one cohesive, breathable editorial panel.
   - Upgrade **Deep Web Verify** from low-contrast gray-on-gray (`bg-slate-100` inside `bg-slate-50`) to a crisp, tactile surface button (`bg-white border border-slate-200 text-slate-800 shadow-2xs hover:border-slate-300 hover:bg-slate-50`) positioned neatly inside the lower **Data Source & Verification** hairline section (right above Verification Sources in `S3`, and below Indoor 5G Signal in `S6`).

5. **Unambiguous Positive Toggle Switch ("Include in overall score")**
   - Place **"Include in overall score"** in the bottom **Pillar Settings** section using a real sliding pill toggle switch (Teal `#0F766E` track with right-aligned white knob when ON; Slate `bg-slate-300` track with left-aligned knob when OFF) with an accessible `min-h-[44px]` touch row.
   - When turned OFF, subtly dim the editable controls section (`opacity-60`) and display a calm banner note at the top of the body (*"Skipped — remaining pillars now carry this weight"*), making the effect immediately obvious.

6. **Smarter, Calmer Sticky Footer & Mobile Ergonomics**
   - Rename **"Reset Verified Data"** → **"Reset my edits"**.
   - Compute `hasPillarOverrides` specifically for the active `pillarKey` (checking only overrides belonging to that pillar plus its `excludePillars` flag).
   - When `hasPillarOverrides === false`, hide the reset button (or render a quiet passive `"Using verified data"` label on the left) so **"Done"** (`min-h-[44px]`, teal primary CTA) is the single crisp focal action. When the user edits any control, **"Reset my edits"** smoothly appears on the left as a clean hairline-bordered secondary button.
   - Upgrade the header close (`X`) button to `min-h-[44px] min-w-[44px]` and ensure all segmented selector options meet `min-h-[42px]`–`44px` touch ergonomics.
   - Support pressing `Escape` on desktop to dismiss the sheet cleanly.

7. **Interactive Stepped Risk Bar (`Unknown` First) & Auto/Edited Provenance**
   - Replace boxy button grids on risk/tier controls with a sleek **4-step horizontal color-coded gauge** (`slate` → `emerald` → `amber` → `rose`) featuring a single crisp white circular marker ring with a matching colored border on the active tier and clean tappable labels underneath (`min-h-[48px]` touch column per step):
     - **S3 Hazards** (*Flood*, *Fault*, *Fire*): Always ordered left-to-right from **`Unknown`** (far left, neutral gray) → **Low / Safe** (emerald) → **Moderate / Caution** (amber) → **High Risk** (rose), separated by light hairline dividers.
     - **S6 Indoor Mobile / 5G Signal**: Matching 4-step gauge ordered **`Unchecked`** (gray) → **Weak** (rose) → **Moderate** (amber) → **Strong** (emerald).
     - **S4 Grocery & Errand Affordability**: Matching 3-step affordability gauge (**`$ Budget`** in emerald → **`$$ Mid`** in amber → **`$$$+ Boutique`** in rose/red, keeping gray strictly reserved for `Unknown` / `Unchecked`).
   - Display a subtle unboxed inline **`Auto`** vs. **`Edited`** indicator beside each S3 risk heading so renters immediately distinguish scraped public-record defaults from their own manual overrides.

8. **Strict Single-Line Labels, Inline Units & Horizontal Steppers**
   - Convert small-count S3 numeric metrics (**`Outage Clusters`** and **`24/7 Venues (500m)`**) from two-line wrapped half-width inputs into clean **single-line horizontal stepper rows** (`- [value] +`) with inline muted score hints and hairline separation.
   - Enforce strict single-line (`whitespace-nowrap`) form labels paired with inline unit prefixes/suffixes (`₱`, `sqm`, `/sqm`, `km`, `/3`, `min`, `m`, `/5`, `%`) across all numeric grids in **Pillar Detail Sheet (`S1`, `S2`, `S4`, `S5`)**, **Paste Listing Sheet**, **Discover Filters**, and **Evaluate Unit Inputs**, and simplify the `S4` **Park / Jogging Path (1 km)** toggle to a single-line left/right row.

9. **Evaluate Zero-Selection Quick-Start Benchmarks & Clean Empty State**
   - Initialize the **Evaluate** workspace with `activeEval = null` so all **Quick-Start Benchmark** chips start unselected (`neutral` state) rather than pre-loading a sample building by default.
   - Keep benchmark chips toggleable (tapping a selected benchmark chip again deselects it back to `null`) while preserving user-configured draft inputs (**Rent**, **Area**, **Area Median**, and **Target CBD**) prior to searching or dropping a pin.
   - Display a calm, focused zero-state card in **Evaluate** (*"Ready to score a Metro Manila rental"*) with quick shortcuts to **Browse Discover Feed** or **Explore on Map**, and show a Metro Manila overview with **Drop Pin** active in **Map Explorer** until a listing, search result, pin, or benchmark is chosen.

### Responsive Behavior Across Breakpoints
- **Mobile (`< 640px`)**: Full-width bottom sheet (`rounded-t-3xl max-h-[90dvh]`) with top drag affordance, sticky compact header + impact strip, single-column or crisp 2-column segmented controls, and safe-area sticky footer (`pb-safe`).
- **Tablet & Desktop (`>= 640px`)**: Centered modal (`sm:max-w-xl sm:rounded-2xl max-h-[86vh]`), balanced 2-column and 4-column segmented controls, keyboard `Escape` support, and clean single subtle scrollbar with zero background page scroll.

---

## 3. Key Product Decisions & Trade-Offs

| Decision | Chosen Approach | Trade-Off Considered |
|---|---|---|
| **Where should `Deep Web Verify` live?** | Below the primary controls in a hairline-separated **Data Source & Verification** footer section (`S3` & `S6`). | Placing it at the very top made it look like a required setup step and pushed all hazard controls off-screen. Putting it right above Verification Sources pairs the action directly with the citations it refreshes. |
| **Should the formula math disappear completely?** | Replace the tall top card with a visual **Score Impact Strip** in the header, and keep the exact arithmetic string inside an expandable **"How this score is calculated"** row at the bottom. | Preserves full scoring transparency for power users while delivering 1-second visual clarity and reclaiming ~110px above the fold. |
| **Always-visible vs. conditional Reset button** | Show **"Reset my edits"** only when the current pillar has manual overrides or is excluded. | Removes false destructive anxiety ("Reset Verified Data") and declutters the footer on read-only inspections. |
| **Positive vs. negative inclusion toggle** | Flip **"Exclude as Missing Data"** → **"Include in overall score"** (default ON) with a true visual toggle switch. | Eliminates double-negative confusion (*"Excluded / Included"* button) with zero change to the underlying `excludePillars` data schema. |

---

## 4. Technical Architecture & State Flow

No backend APIs, scoring formulas, or persisted data schemas need to change—this is a pure UI/UX and interaction refinement inside the sheet presentation layer and global scrollbar utility.

```text
+-------------------------------------------------------------------+
| PillarDetailSheet (Single Active Pillar: S1..S6)                  |
|                                                                   |
|  Lifecycle Effects:                                               |
|   - Lock document.body overflow while mounted (restore on close)  |
|   - Listen for Escape key -> onClose()                            |
|                                                                   |
|  Derived View Models (Zero schema changes):                       |
|   - impactTokens: semantic driver chips per pillar (S1..S6)       |
|   - hasPillarOverrides: boolean scoped strictly to active pillar  |
|   - isIncluded: !Boolean(ov.excludePillars?.[pillarKey])          |
|                                                                   |
|  Sheet Vertical Stack:                                            |
|   1. Sticky Header: Grab bar + Pillar meta + Title + Score/Tier   |
|                     + Compact Visual Score Impact Strip           |
|   2. Scrollable Body (overscroll-contain, single clean scrollbar):|
|      a) Optional "Skipped from score" notice (only if !isIncluded)|
|      b) Primary Pillar Controls & Evidence (IMMEDIATELY VISIBLE)  |
|      c) Hairline Section: Data Source & Deep Web Verify (S3/S6)   |
|         + Verification Citations                                  |
|      d) Hairline Section: Pillar Settings                         |
|         - "Include in overall score" tactile switch               |
|         - Expandable "How this score is calculated" disclosure    |
|   3. Subtle Bottom Scroll-Fade Mask + Sticky Footer:              |
|      - Left: Conditional "Reset my edits" (only if overridden)    |
|      - Right: Primary "Done" CTA                                  |
+-------------------------------------------------------------------+
```

### Verification Plan (Upon Approval)
- Verify all 6 pillars (`S1`–`S6`) visually on mobile portrait (`390×844`) and desktop (`1280×800`) to confirm:
  - Primary controls appear immediately above the fold on every pillar.
  - Only one clean scrollbar appears (no background scrollbar, no arrow buttons).
  - Turning **"Include in overall score"** off updates the overall score via existing weight re-normalization and reveals **"Reset my edits"**.
  - Clicking **"Reset my edits"** clears only the active pillar's overrides and restores the clean footer state.
  - Existing unit test suite (`40/40`), TypeScript build, and ESLint pass with zero regressions.
