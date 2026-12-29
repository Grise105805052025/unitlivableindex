# Livability Index Calculation — Draft Revisions

> **Status: Implemented & Merged** — Approved items (6 pillars `S1`–`S6`, asymptotic `S1` curve anchored at `75` for exact area median, zero-cost Sakay.ph GTFS route coverage in `S2`, `txtfire.net` + PH news fire risk and ocular sprinkler/alley adjustments in `S3`, and the 7-anchor 100-pt `S4` rubric) have been implemented in production and merged into `livability_index_calculation.md`. The 8 realtor-proposed metrics were deferred to `product_roadmap_proposals.md`.

---

## Summary of Proposed Changes

1. **Split Connectivity out of S2 into a dedicated minor pillar (`S6 — Digital Connectivity`)** so physical mobility and internet reliability no longer distort each other (especially for WFH renters).
2. **Add Sakay.ph / GTFS Transit Route Coverage to S2**, measuring routes passing within walking distance relative to total routes in the barangay *plus* absolute route volume so higher route counts always lift the score.
3. **Add Fire Risk Exposure to S3** using historical incident records from Philippine news archives and `txtfire.net`.
4. **Re-weight S4 Walkable Anchors** to separate Laundry and Water Refilling Stations, give Groceries top priority, elevate 24/7 Convenience Stores, and add Hospital/Urgent Care and Gym access.
5. **Realtor-Proposed Metrics**: Additional high-impact Metro Manila leasing criteria (all-in rent, backup power/water resilience, west-facing sun & noise, PMO/elevator health, parking, security, and lease friction) for consideration.

---

## Item 1: Separating Connectivity into a Minor Index (`S6`)

### Rationale
Currently, Fiber ISP Redundancy sits inside `S2` at `20%` sub-weight. For a **WFH / Remote** renter (`w2 = 0.15`), Fiber effectively represents only **`3%`** (`0.20 × 0.15`) of the overall Livability Index—far too small for remote work. Separating physical transit (`S2 — Accessibility & Mobility`) from digital infrastructure (`S6 — Digital Connectivity`) solves this cleanly while keeping `S6` a lightweight minor pillar (`5%`) for non-WFH personas.

### Proposed `S6 — Digital Connectivity` Formula (`0–100`)
- **Fiber ISP Redundancy (`0.70` sub-weight — primary)**:
  - Evaluates confirmed fiber providers serving the building (PLDT Home Fibr, Converge ICT, Globe GFiber, Sky/Red Fiber):
  - `>= 3` providers → `100` | `2` providers → `75` | `1` provider → `40` | `0` providers → `0`.
- **Indoor Mobile / 5G Backup Signal (`0.30` sub-weight — optional ocular override)**:
  - Strong indoor LTE/5G (Smart & Globe) → `100` | Moderate / single-network → `65` | Dead-zone / poor indoor reception → `20`.
  - *Dynamic sub-weighting*: When indoor signal has not been ocular-checked, `S6` dynamically re-weights to `100%` Fiber ISP Redundancy so units are never penalized for unverified mobile signal.

### Proposed Persona Weight Shifts (All Rows Sum to `1.00`)

| Persona | `w1` Value | `w2` Mobility | `w3` Hazards | `w4` Amenities | `w5` Sentiment | `w6` Connectivity *(Minor)* | Key Shift |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Balanced Default** | `0.25` *(0.25)* | `0.22` *(0.25)* | `0.20` *(0.20)* | `0.15` *(0.15)* | `0.13` *(0.15)* | **`0.05`** *(new)* | Carves `0.03` from S2 (fiber share) + `0.02` from S5 |
| **WFH / Remote** | `0.20` *(0.20)* | `0.10` *(0.15)* | `0.15` *(0.15)* | `0.20` *(0.25)* | `0.20` *(0.25)* | **`0.15`** *(new)* | Elevates internet reliability from 3% effective to 15% |
| **Daily Commuter** | `0.20` *(0.20)* | `0.38` *(0.40)* | `0.15` *(0.15)* | `0.14` *(0.15)* | `0.08` *(0.10)* | **`0.05`** *(new)* | Keeps Mobility dominant while keeping Fiber visible |
| **Budget / Value** | `0.40` *(0.40)* | `0.14` *(0.15)* | `0.15` *(0.15)* | `0.18` *(0.20)* | `0.08` *(0.10)* | **`0.05`** *(new)* | Preserves 40% Value anchor |
| **Custom** | User | User | User | User | User | User | Normalized proportionally (`w_i / sum(w)`) |

*(Parentheses show current 5-pillar weights for side-by-side comparison.)*

### Updated Confidence Thresholds (6 Pillars)
- **High**: All `6` pillars available, OR `5` pillars available covering `>= 82%` (`0.82`) of base weight.
- **Medium**: `3` to `5` pillars available (below `82%` base weight coverage).
- **Low**: Fewer than `3` pillars available.

---

## Item 2: S2 Transit Proximity & Sakay.ph Route Coverage

### Data Source & Feasibility
- **Sakay.ph Open GTFS (`github.com/sakayph/gtfs`)**: Publishes Metro Manila GTFS files (`routes.txt`, `stops.txt`, `trips.txt`, `shapes.txt`) covering rail (LRT/MRT), city buses, jeepneys, and UV Express.
- **Complementary Open Feeds**: Can be enriched with **OpenStreetMap (Overpass API)** and **SafeTravelPH** corridors for newer routes (e.g., EDSA Busway Carousel and modernized PUV routes).
- **Zero Per-Request Cost**: Pre-index GTFS/OSM route geometries by barangay/spatial grid on the server (`server/transitStore.ts`) and refresh periodically—no live scraping or per-query API billing.

### Proposed S2 Sub-Metric Structure (Pure Accessibility & Mobility)
With Fiber moved to `S6`, `S2` reallocates its `100%` weight cleanly across three physical mobility signals (dynamically re-weighted if any sub-metric is missing):

| Sub-Metric | Weight | What It Measures |
| --- | :---: | --- |
| **`tDist` — Rail / Major Hub Proximity** | `0.30` | Distance to nearest MRT/LRT/PNR/major busway station (`0 km → 100`, `2 km → 0`) |
| **`tRoutes` — Transit Route Coverage (Sakay.ph / GTFS)** | `0.30` | Routes serving the unit's walkable radius vs. barangay total + absolute route volume |
| **`tTraffic` — Rush-Hour Traffic Tax (`K`)** | `0.40` | `peakCommuteMinutes / offPeakCommuteMinutes` (`1.0x → 100`, `2.0x → 50`, `>= 3.0x → 0`) |

### `tRoutes` Calculation Formula (Avoiding the "Tiny Barangay Distortion")
Define:
- $R_{\text{walk}}$ = distinct transit routes with a stop or route path within `500m` of the unit (optionally weighted `1.0` for `<= 400m` and `0.5` for `400m–800m`).
- $R_{\text{brgy}}$ = total distinct transit routes passing through the unit's barangay.
- $M_{\text{walk}}$ = count of distinct transport modes within `800m` (e.g., Rail, Bus, Jeepney, UV Express).

**Why not a pure ratio alone?** If a quiet subdivision barangay has only `2` total routes and a unit sits on both (`2/2 = 100%`), a pure ratio would outscore a major corridor like Shaw Blvd or Taft Ave where `14` out of `18` barangay routes pass right outside (`78%`). Combining **Barangay Capture Ratio** with an **Absolute Route Volume Curve** guarantees that **more available routes always produce a higher score**:

1. **Barangay Capture Ratio (`captureScore`, `40%` of `tRoutes`)**:
   ```
   captureRatio = min(1.0, R_walk / max(1, R_brgy))
   captureScore = 100 * captureRatio
   ```
2. **Absolute Route Volume (`volumeScore`, `60%` of `tRoutes`)** — logarithmic diminishing-returns curve anchored at $R_{\text{ref}} = 15$ routes:
   ```
   volumeScore = clamp(100 * (ln(1 + R_walk) / ln(1 + 15)), 0, 100)
   ```
   *Reference curve*: `0 routes → 0` | `1 route → 25` | `3 routes → 50` | `6 routes → 70` | `10 routes → 86` | `15+ routes → 100`.
3. **Multi-Modal Redundancy Bonus (`modeBonus`)**:
   - `+5` pts if `M_walk >= 2` distinct transit modes (e.g., Rail + Jeepney/Bus), else `0`.
4. **Composite `tRoutes`**:
   ```
   tRoutes = clamp(0.40 * captureScore + 0.60 * volumeScore + modeBonus, 0, 100)
   ```

*Example Check*:
- **Quiet barangay (`2` of `2` routes, jeepney only)**: `0.40(100) + 0.60(39.6) + 0 = 64`
- **Major corridor (`14` of `18` routes, rail + bus + jeepney)**: `0.40(77.8) + 0.60(97.7) + 5 = 95`
- **Same major corridor, deeper side-street (`3` of `18` routes, jeepney only)**: `0.40(16.7) + 0.60(50.0) + 0 = 37`

---

## Item 3: Adding Fire Risk to S3 (`Hazards, Resilience & Safety`)

### Feasibility (`txtfire.net` + Philippine News Records)
**Yes — feasible today.**
- **`txtfire.net`** maintains public, chronological Metro Manila fire incident logs tagged by city, barangay, street, and alarm level (*1st Alarm* through *5th Alarm* / *Task Force Alpha+* / *Fire Out* vs. *Negative Alarm*).
- **Recommended Pipeline**:
  1. **Grounded Intelligence Query (Immediate, Cached 30 Days)**: Extend `/api/intelligence/hazards-and-sentiment` (Gemini Interactions API with Google Search grounding) to query `site:txtfire.net` alongside Philippine news outlets (GMA, ABS-CBN, Inquirer, Philstar, BFP advisories) for confirmed positive fire alarms within the unit's `barangay` and immediate street corridor over a **rolling 36-month window**.
  2. **Structured Archive Sync (Optional Phase 2)**: Periodically index `txtfire.net` monthly logs into a server-side barangay fire-frequency lookup in `server/marketStore.ts` to reduce LLM latency and verify exact alarm counts.
  3. **False-Alarm & Structural Filtering**: Explicitly exclude `Negative Alarm` / `False Alarm` entries, and distinguish **adjacent-block / building incidents** from distant incidents elsewhere in a large barangay (e.g., Batasan Hills or Commonwealth).

### Proposed Fire Risk Penalty (`firePenalty`)
| Fire Risk Tier | Criteria (Rolling 36-Month Window) | Penalty |
| --- | --- | :---: |
| **`low`** | `0–1` minor (1st alarm) incidents in barangay; none in building or adjacent block | `0` |
| **`moderate`** | `2–4` confirmed alarms in barangay, OR `1` 2nd-alarm incident nearby | `-10` |
| **`high`** | `>= 5` confirmed alarms in barangay, OR `1+` 3rd-alarm / Task Force fire nearby, OR confirmed fire in the building / immediate block | `-25` |
| **`unknown`** | No verifiable fire records found | `0` *(marked unverified)* |

### Re-Balanced S3 Formula (`0–100`)
To prevent overlapping hazard penalties from overly compressing scores while giving Fire Risk real weight:
- **Flood Risk Penalty**: `high` → `-50` *(was -55)* | `medium` → `-25` | `low`/`unknown` → `0`
- **West Valley Fault Proximity Penalty**: `lt_200m` → `-30` *(was -35)* | `200m_to_1km` → `-15` | `gt_1km`/`unknown` → `0`
- **Fire Risk Penalty *(New)***: `high` → `-25` | `moderate` → `-10` | `low`/`unknown` → `0`
- **Utility Outage Penalty**: `min(15, max(0, utilityOutageClusters) * 5)` *(capped at -15, was -20)*
- **24/7 Night Activity Bonus**: `+10` if `open247Within500m >= 3`, else `0`
- **Ocular Fire-Safety Override *(Optional)***: Allow renters during viewing to record *"BFP-compliant sprinklers & clear fire exits"* (`+5` mitigation against barangay-level fire risk, not direct building fire) or *"Narrow alley (<4m) restricting fire truck access"* (`-10`).

```
S3 = clamp(100 - floodPenalty - faultPenalty - firePenalty - outagePenalty + nightBonus + fireOcularAdj, 0, 100)
```

---

## Item 4: Revised S4 (`Amenities, Walkability & Daily Errands`)

### Key Revisions
- **Groceries** carry the single highest anchor weight (`18 pts`, plus up to `14 pts` for grocery affordability = up to `32 pts` total).
- **24/7 Convenience Stores** carry elevated importance (`14 pts`) within a tighter `500m` walk radius for late-night essentials.
- **Laundry** (`5 pts`) and **Water Refilling Stations** (`6 pts`) are split into distinct anchors.
- **Hospital / Emergency Medical Access** (`10 pts`) and **Gym / Fitness Access** (`5 pts`) are added.

### Proposed 100-Point Additive Rubric

#### 1. Walkable & Rapid-Access Anchors (`68 pts` max)
| Anchor | Radius / Condition | Points | Notes |
| --- | --- | :---: | --- |
| **Grocery / Supermarket** | `<= 1 km` (15-min walk) | **`+18`** | Highest anchor priority |
| **24/7 Convenience Store** | `<= 500m` (6–8 min walk) | **`+14`** | Elevated weight for 24/7 errands & quick meals |
| **Pharmacy / Drugstore** | `<= 1 km` | **`+10`** | Essential healthcare retail |
| **Hospital / Urgent Clinic** *(New)* | Hospital `<= 2 km` (`+10`) OR 24/7 Urgent Clinic `<= 1 km` (`+6`) | **`+10`** | Uses `2 km` radius since major hospitals are spaced farther apart |
| **Water Refilling Station** *(Split)* | `<= 600m` (or verified building delivery) | **`+6`** | Separated from laundry; everyday PH necessity |
| **Laundry Shop / Laundromat** *(Split)* | `<= 600m` | **`+5`** | Separated from water station |
| **Gym / Fitness Center** *(New)* | Commercial gym `<= 1 km` OR **verified in-building condo gym** | **`+5`** | Supports ocular toggle for resident-only condo gyms |

#### 2. Grocery Affordability Tier (`14 pts` max)
- **Tier 1** (Budget / Palengke / Puregold / Dali / O!Save / Savemore): **`+14`**
- **Tier 2** (Mid-market — SM Supermarket / Robinsons / Landmark): **`+9`**
- **Tier 3** (Upscale / Specialty — The Marketplace / S&R / Landers): **`+4`**
- **Unknown**: **`+9`** *(neutral mid-market default)*

#### 3. Food & Parcel Delivery Hub Density within `2 km` (`10 pts` max)
- `>= 10` hubs → **`+10`** | `5–9` hubs → **`+5`** | `< 5` hubs → **`0`**

#### 4. Green Space & Acoustic Buffer (`8 pts` max)
- Park within `1 km` **AND** `> 200m` from major highway/MRT: **`+8`**
- Park within `1 km` **OR** quiet street (`> 200m` from highway/MRT): **`+4`** *(partial credit)*
- Neither: **`0`**

```
S4 = clamp(anchorPts + affordPts + deliveryPts + greenNoisePts, 0, 100)
```
*(Maximum check: `68 + 14 + 10 + 8 = 100 pts`.)*

---

## Realtor's Proposal: Additional Metrics Worth Considering

From the perspective of a licensed Metro Manila leasing agent/realtor who walks tenants through real 1-year leases, the following **8 practical factors** frequently decide whether a tenant renews or regrets signing:

### A. High-Impact Quantitative Upgrades (Recommended Next)

1. **True "All-In" Monthly Cost vs. Sticker Rent *(Enhances `S1` Value)***
   - *Why it matters*: Many Metro Manila condo listings advertise base rent *exclusive* of condo association dues (`₱80–₱150/sqm`, often `₱2,000–₱4,500/mo`) and mandatory parking/utility surcharges. A `₱19,000` dues-exclusive unit can cost more per month than a `₱22,000` dues-inclusive unit.
   - *Proposed metric*: Add an optional toggle **`Dues Included?`** + **`Monthly Assoc Dues (PHP)`** so `S1` calculates `effectivePricePerSqm = (monthlyRentPhp + monthlyAssocDuesPhp) / floorAreaSqm`.

2. **Backup Power & Water Supply Resilience *(Enhances `S3` Hazards & Resilience)***
   - *Why it matters*: In Metro Manila, brownouts and Maynilad/Manila Water rotational interruptions are routine. Some mid-tier towers only power hallways and elevators during outages (leaving WFH units dead), while better towers offer **100% unit backup power** and dual cistern/overhead water tanks.
   - *Proposed metric*: Optional ocular/building signal (`Full 100% Backup Generator` `+5` / `Common-Area Only` `0` / `No Backup Power` `-10`, plus cistern water resilience flag).

3. **Elevator Congestion & Building Density Ratio *(Enhances `S5` Sentiment / Ocular Check)***
   - *Why it matters*: One of the most common tenant complaints in 35–50 storey Metro Manila condos is waiting `5–10 minutes` for an elevator every morning.
   - *Proposed metric*: Extract elevator wait/breakdown mentions specifically in Gemini review sentiment analysis and allow an ocular check (`< 1 min`, `1–3 min`, `> 3 min peak wait`).

4. **Developer & PMO (Property Management Office) Track Record *(Enhances `S5` Sentiment)***
   - *Why it matters*: Two condos on the same street can have vastly different livability depending on PMO responsiveness to leaks, pest control, parcel receiving, and security discipline.
   - *Proposed metric*: Track a dedicated **PMO / Admin Red-Flag Rate** alongside general Google rating inside `S5`.

### B. Lifestyle & Ocular Modifiers (Opt-In or Informational Badges)

5. **Unit Orientation ("Afternoon Sun / *Hapon Araw*") & Acoustic Exposure *(Enhances `S4` or Ocular Card)***
   - *Why it matters*: West-facing units trap intense afternoon heat, easily adding **`₱2,000–₱4,000/mo`** in Meralco aircon bills—and units facing EDSA, LRT/MRT tracks, or active construction sites severely impact sleep and WFH calls.
   - *Proposed metric*: Quick ocular tags (`Morning Sun / East`, `Afternoon Sun / West`, `Quiet Interior`, `Faces Highway / Active Construction`) that display an estimated utility/comfort warning badge.

6. **Opt-In Parking Availability & Cost *(Enhances `S2` Mobility for Car Owners)***
   - *Why it matters*: Parking in Makati/BGC/Ortigas runs `₱5,000–₱8,000/mo` and often has months-long waitlists. Car-free renters shouldn't be penalized, so this should only activate when a renter toggles **"I have a car / motorcycle"**.

7. **Security Posture & Street Lighting *(Enhances `S3` Safety)***
   - *Why it matters*: Distinguishes gated RFID/24-hour guarded lobbies from walk-up apartments accessed via dimly lit inner alleys.
   - *Proposed metric*: Replace or pair the 24/7 store proxy with an ocular security level (`24/7 Guard + RFID Lobby`, `Gated / Basic Guard`, `Open Walk-Up / Dim Street`).

8. **Lease Terms & Cash-Out Friction *(Informational Deal Badge — Non-Scoring)***
   - *Why it matters*: Upfront cash-out (`2 mos security deposit + 1–2 mos advance`), strict **PDC (Post-Dated Checks)** requirements vs. bank transfer, **pet-friendly policy**, and **minimum lease lock-in (6 vs. 12 months)** often act as hard dealbreakers even for a `90/100` unit. Surfacing these as structured badges on Evaluate and Compare helps renters shortlist realistically without distorting physical livability math.

---

## Open Decisions Before Implementation

1. **Pillar Count**: Confirm adopting **6 pillars (`S1`–`S6`)** across the Scorecard, Saved mini-bars, Compare table, Story Mode deck, and Shareable PNG/Text cards.
2. **S2 Route Source Rollout**: Confirm whether to launch `tRoutes` with a **pre-indexed Sakay.ph GTFS + OSM dataset** on the backend right away, or start with Gemini/Maps transit corridor enrichment while building the GTFS spatial index.
3. **Fire Risk Weighting**: Confirm the proposed `0 / -10 / -25` fire penalty scale and whether ocular sprinkler/alley access adjustments should be included.
4. **Realtor Metrics Selection**: Pick which realtor-proposed metrics (e.g., *All-In Rent / Assoc Dues*, *Backup Power/Water*, *Afternoon Sun & Noise*, *Opt-In Parking*, *Lease Badges*) to include in the next implementation batch vs. defer to the roadmap.

---

## Post-Merge Revision: S1 Asymptotic Value Curve (Median = 75)
- **Motivation**: The original linear `S1` scale (`0.70x → 100`, `1.00x → 50`, `1.30x → 0`) scored exact market-rate rentals at `50` (*Caution*) and even ~9% below-median units at `66` (*Fair* in amber), making fairly priced listings feel penalized while flat-capping all `≥30%` bargains at `100`.
- **Implemented Formula (`computeS1ValueScore`, shared by Evaluate & Discover)**:
  - Anchors exact area median (`r = 1.00`) at **`75`** (`S1_MEDIAN_ANCHOR = 75`, `k = 3`):
    - `0 < r <= 1.00`: `S1 = clamp(75 + 25 * (1 - r^3), 0, 100)` (smoothly approaches `100` without flat-capping bargains: `0.91x → 81`, `0.70x → 91`, `0.50x → 97`).
    - `r > 1.00`: `S1 = clamp(75 * r^(-3), 0, 100)` (smoothly decays toward `0` without premature clamping: `1.10x → 56`, `1.30x → 34`, `1.50x → 22`).
- **Visual Tier Alignment**: Shifted the `Fair (60–79)` UI and PNG share-card accent to calm brand teal (`#0F766E`) while keeping `Caution (40–59)` in amber (`#D97706`) and `High Risk (<40)` in red (`#DC2626`) so an exact-median `75 Fair` reads positively.

