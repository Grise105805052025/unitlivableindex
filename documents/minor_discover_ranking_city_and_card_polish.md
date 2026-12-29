# [Minor] Discover Ranking Stability, DotProperty Location Hygiene & Card Polish

> **Status:** Implemented

Fix four QA and product-clarity issues observed on the Discover feed: eliminate stale out-of-order `Complete (6/6)` rankings caused by scroll pinning (`77` shown above `79`), extract actual Metro Manila city names and strip corrupted trailing commas/city duplicates on DotProperty broad searches (`"Barangay 2, Metro Manila"` → `"Barangay 2, Pasay"` and `"... BGC, Metro Manila Taguig,"` → clean title), unify mixed `PHP` / `₱` currency notation across Discover, and replace overly celebratory teal card borders on `Complete` cards with calmer framing plus a quiet inline alert whenever a critical pillar scores below `40`.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> Please review these four targeted fixes before clicking **Proceed**:
>
> 1. **Always-Accurate `Complete (6/6)` Sorting**: Never freeze `Complete · 6/6` cards inside the scroll anti-jump pin—keep audited units strictly sorted by score (highest first under `Highest Score`), restricting anti-jump pinning strictly to background-hydrating `Estimated` cards and surfacing the `"Scores updated · Re-sort"` cue as a visible sticky pill when scrolled.
> 2. **Per-Listing City Resolution on Broad Metro Manila Searches**: Infer each DotProperty card's actual NCR city (`Taguig`, `Pasay`, `Makati`, `Manila`, `Pasig`, `Mandaluyong`, `Quezon City`, etc.) from its scraped location text and landmarks rather than stamping `"Metro Manila"`, and strip trailing fused city suffixes and dangling commas from titles.
> 3. **Consistent `₱` Currency Across Discover**: Standardize Discover rents, per-sqm rates, price-drop savings, area medians, and sort dropdown labels to `₱` (matching Evaluate, Compare, Pillar Detail Sheet, and Saved).
> 4. **Calm `Complete` Card Framing + Red-Flag Pillar Alert**: Replace the loud mint/teal border around all `Complete` cards with a crisp neutral slate frame (reserving subtle teal accents only for `Strong 80+` units with no severe red flags), and surface a subtle inline warning line whenever any pillar on a `Complete` card drops below `40` (e.g., `S5 = 17` low resident sentiment).

---

## 1. Overview & Core Concept

When a renter browses the **Discover** feed and audits multiple condos, every signal on the card must reinforce trust at a single glance:
1. **The ranking must match the numbers**: If a `Complete · 6/6` unit scores **79**, it must never appear below a `77` under `Highest Score`.
2. **Locations must be unambiguous**: In Metro Manila, numbered barangays (`Barangay 2`, `Barangay 76`, `Barangay 183`) repeat across cities—displaying `"Barangay 2, Metro Manila"` without `"Pasay"` forces renters to guess where the condo actually is, while fused titles like `"BGC, Metro Manila Taguig,"` look broken.
3. **Formatting and visual tone must be consistent and honest**: Mixing `PHP 30,000/mo` with `(₱1,200/sqm)` one line beneath breaks polish, and wrapping a `77` card with a red `S5 = 17` sentiment score in a bright celebratory teal frame contradicts its own warning signal.

---

## 2. User Experience & Visual Design

### Before vs. After Mobile Discover Card (`390×844` Portrait)

```text
BEFORE (Current Screenshot)                     AFTER (Proposed Refinement)
+-----------------------------------+           +-----------------------------------+
| [Bright Teal Border + Mint Tint]  |           | [Crisp Slate Border · White Card] |
| The Trion Towers III          77  |           | The Radiance Manila Bay –     79  |
| BGC, Metro Manila · 1BR           |           | South Tower                       |
|                  ✓ Complete · 6/6 |           | Barangay 2, Pasay · 1BR           |
| [S1 95][S2 79]...[S5 17][S6 100]  |           |                  ✓ Complete · 6/6 |
|                                   |           | [S1 93][S2 69]...[S5 40][S6 100]  |
| 1 Bedroom Condo for Sale or Rent  |           |                                   |
| in The Trion Towers III, BGC,     |           | 1 Bedroom Condo for Rent in The   |
| Metro Manila Taguig,              |           | Radiance Manila Bay – South Tower |
| PHP 30,000/mo 43 sqm·PHP 698/sqm  |           | ₱30,000/mo  43 sqm · ₱698/sqm     |
| Great Value · 42% below BGC       |           | Great Value · 42% below Pasay     |
| (₱1,200/sqm)                      |           | median (₱950/sqm)                 |
+-----------------------------------+           +-----------------------------------+
| The Radiance Manila Bay       79  |           | The Trion Towers III          77  |
| Barangay 2, Metro Manila · 1BR    |           | BGC, Taguig · 1BR                 |
|  ^ Higher score trapped below 77  |           |                  ✓ Complete · 6/6 |
+-----------------------------------+           | [S1 95][S2 79]...[S5 17][S6 100]  |
                                                | ! Low resident sentiment (S5 17)  |
                                                |                                   |
                                                | 1 Bedroom Condo for Rent in The   |
                                                | Trion Towers III                  |
                                                | ₱30,000/mo  43 sqm · ₱698/sqm     |
                                                +-----------------------------------+
```

### Detailed Improvements

1. **Fix Stale Scroll-Pin Ordering (`Complete · 6/6` Always Sorted Live)**
   - Separate the scroll anti-jump pin so `Complete · 6/6` cards **always** reflect the live sorted order (e.g., `79` above `77` under `Highest Score`).
   - Apply scroll pinning strictly to background-hydrating `Estimated` / `Estimating` cards below the Complete divider so cards never jump under the user's thumb while previews stream in.
   - Automatically clear any active scroll pin whenever the user's audited evaluations set changes (such as returning from Evaluate after completing a new scorecard), when switching sort modes, or when starting a new search.
   - Render the `"Scores updated · Re-sort"` button as a sticky, unobtrusive top-of-list floating pill whenever `Estimated` cards have newer ranks while scrolled down, so it is never hidden off-screen.

2. **DotProperty Per-Listing NCR City Extraction & Title Hygiene**
   - When searching broadly across `"Metro Manila"` (or whenever a DotProperty card spans multiple NCR cities), parse the actual city directly from each scraped card's location text (`<City>, Metro Manila`), known NCR city list (`Makati`, `Taguig`, `Pasay`, `Pasig`, `Mandaluyong`, `Quezon City`, `Manila`, `Parañaque`, `Muntinlupa`, `San Juan`, `Las Piñas`, `Marikina`, `Caloocan`, `Valenzuela`, `Malabon`, `Navotas`, `Pateros`), and high-confidence district/landmark hints (`BGC` / `Bonifacio Global City` / `McKinley` → `Taguig`, `Manila Bay` / `Roxas Blvd` / `MOA` / `Bay City` → `Pasay`, `Salcedo` / `Legazpi` / `Poblacion` / `Rockwell` → `Makati`, `Ortigas` / `Kapitolyo` → `Pasig`, `Greenfield` / `Shaw` → `Mandaluyong`, `Eastwood` / `Cubao` / `Vertis` → `Quezon City`, `Alabang` → `Muntinlupa`).
   - Populate `city` with the resolved NCR city and keep `barangay` cleanly scoped (never appending `"Metro Manila"` when a real city is known), producing `"BGC, Taguig · 1BR"` and `"Barangay 2, Pasay · 1BR"`.
   - Clean scraped DotProperty titles by stripping redundant trailing `<City>, Metro Manila`, bare `Metro Manila`, duplicate city tokens (`Metro Manila Taguig`), and dangling punctuation (`,`, `-`, `|`, `/`), plus normalizing noisy `"for Sale or Rent"` phrasing cleanly without truncating building or tower names.
   - Normalize cached DotProperty records on read / bump discovery normalization so previously cached searches immediately show clean cities and titles.

3. **Unified `₱` Currency Notation**
   - Update Discover listing cards and controls to use `₱` consistently across monthly rent (`₱30,000/mo`), price-drop badges (`−₱2,000`), per-sqm rate (`₱698/sqm`), area median callout (`(₱1,200/sqm)`), and the sort dropdown (`Lowest ₱/sqm`).

4. **Calm Card Framing & Severe-Pillar Warning Signal**
   - Use a crisp neutral slate border (`border-slate-200 hover:border-slate-300`) and clean white header on `Complete · 6/6` cards by default, reserving a soft subtle teal tint only when the unit is `Strong (>= 80)` and has zero severe red-flag pillars (`>= 40` across all scored pillars).
   - Keep the `✓ Complete · 6/6` status badge and hairline section separation clearly visible so renters still distinguish full audits from `Est. · 4/6` previews immediately.
   - Whenever a `Complete` card has one or more scored pillars below `40` (such as `S5 = 17`), show a calm, single-line inline warning directly beneath the 6-pillar strip (e.g., `Watch out: Low resident sentiment (S5 17)` in muted rose text—zero thick left bars, zero heavy colored boxes) so major drawbacks stand out honestly at a glance.

---

## 3. Key Product Decisions & Trade-Offs

| Decision | Chosen Approach | Trade-Off Considered |
|---|---|---|
| **Should `Complete (6/6)` cards ever be scroll-pinned?** | Never—always sort `Complete` cards live, and restrict anti-jump pinning strictly to background-hydrating `Estimated` cards. | Pinning `Complete` cards prevented micro-shifts during background preview hydration, but caused a far worse trust bug (`77` sitting permanently above `79` with an invisible re-sort button). |
| **How to fix cached broken DotProperty titles/cities?** | Apply the cleaner during DotProperty scraping **and** normalize legacy cached DotProperty entries cleanly when served (or refresh cache key version). | Guarantees both fresh live scrapes and existing 48h cached results immediately display accurate cities (`Pasay`, `Taguig`) without dangling commas. |
| **How to style `Complete` cards with low-scoring pillars?** | Calm neutral slate border by default + subtle inline text alert for any pillar `< 40`; soft teal accent reserved for `Strong (80+)` cards without `< 40` flags. | Avoids "green-washing" a condo with a `17/100` resident sentiment score while keeping `Complete · 6/6` visually clear via its badge and dedicated top section. |

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                DOTPROPERTY LOCATION & TITLE HYGIENE PIPELINE                 │
│                                                                              │
│  Raw Scraped Card Text + Broad Area Query ("Metro Manila")                   │
│   ├─► 1. Extract real NCR City (Regex "<City>, Metro Manila" + NCR list +   │
│   │      district/landmark fallback: BGC→Taguig, Manila Bay→Pasay, etc.)     │
│   ├─► 2. Format Barangay cleanly (no redundant ", Metro Manila" suffix)      │
│   ├─► 3. Strip trailing "<City>, Metro Manila" / duplicate city / trailing   │
│   │      commas & punctuation from title (zero ellipsis truncation)          │
│   └─► 4. Recompute local area median using resolved city/barangay            │
└──────────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────────┐
│              DISCOVER RANKING & CARD PRESENTATION STATE FLOW                 │
│                                                                              │
│  freshSortedModels (Complete first under Highest Score, strictly descending) │
│   ├─► Complete (6/6) Section ──► ALWAYS live-sorted (never scroll-pinned)    │
│   └─► Estimated / Estimating ──► Scroll-pinned only while scrollY > 360 &    │
│                                  hydrating; auto-clears on new audit/sort;   │
│                                  sticky "Scores updated · Re-sort" cue       │
│                                                                              │
│  Card Frame & Signals:                                                       │
│   ├─► Border: Neutral slate default; subtle teal only if score >= 80 &       │
│   │           no pillar < 40                                                 │
│   ├─► Alert:  Quiet inline red-flag summary if any Complete pillar < 40      │
│   └─► Units:  Unified ₱ notation across rent, /sqm, savings, median & sort   │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Verification Plan (Upon Approval)
1. **Automated Regression Tests**:
   - Add unit tests verifying DotProperty city extraction & title cleanup on real Metro Manila broad-search cases (`The Trion Towers III, BGC, Metro Manila Taguig,` → `BGC`, `Taguig`, clean title with no trailing comma; `Barangay 2, Metro Manila` with `The Radiance Manila Bay` → `Pasay`).
   - Add unit tests verifying `Complete (6/6)` cards stay strictly descending (`79` above `77`) even while `Estimated` cards are scroll-pinned during background preview hydration, and verifying severe `<40` pillar warning extraction.
2. **Build, Lint & Visual Verification**:
   - Run `npm test`, `npm run lint`, and `npm run build` with zero errors.
   - Verify Discover feed rendering and delete the temporary reference screenshot once confirmed (per Project Rules).
