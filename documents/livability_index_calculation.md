# Livability Index Calculation

Authoritative mathematical specification implemented in `src/lib/scoring.ts` (`computeLivableScorecard`). Every unit receives a transparent **0–100** composite score derived from up to **six pillars** (`S1`–`S6`), separating physical mobility (`S2`) from digital infrastructure (`S6`).

---

## 1. Persona Presets & Weight Normalization

Every persona defines six pillar weights (`w1`–`w6`) summing to `1.00`:

| Persona | `w1` Value | `w2` Mobility | `w3` Hazards | `w4` Amenities | `w5` Sentiment | `w6` Connectivity *(Minor)* | Focus |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Balanced Default** | `0.25` | `0.22` | `0.20` | `0.15` | `0.13` | `0.05` | Even trade-off across all six pillars |
| **WFH / Remote** | `0.20` | `0.10` | `0.15` | `0.20` | `0.20` | `0.15` | Elevates fiber & indoor signal reliability, quiet building health, and 15-min walkability |
| **Daily Commuter** | `0.20` | `0.38` | `0.15` | `0.14` | `0.08` | `0.05` | Heavily weights rail proximity, Sakay.ph route coverage, and rush-hour Traffic Tax |
| **Budget / Value** | `0.40` | `0.14` | `0.15` | `0.18` | `0.08` | `0.05` | Maximizes PHP/sqm rent value and budget-friendly daily grocery access |
| **Custom** | User | User | User | User | User | User | Normalized proportionally (`w_i / sum(w)`); legacy 5-weight payloads automatically receive a `~5%` `w6` share; falls back to Balanced if all-zero |

---

## 2. Pillar Formulas (Each Clamped to `0–100`)

### S1 — Value for Money (`Value`)
Compares unit price per square meter against the barangay/area median using an asymptotic log-ratio curve anchored at **`75`** for exact market median (`r = 1.00`), so fairly priced units feel like a solid choice while discounts and overpricing remain cleanly differentiated without flat-capping at `100` or `0`:
- `pricePerSqm = monthlyRentPhp / floorAreaSqm`
- `priceRatio (r) = pricePerSqm / areaMedianPricePerSqm`
- **Scoring (`S1_MEDIAN_ANCHOR = 75`, `k = 3`)**:
  - If excluded or any input `<= 0` → `null` (`missing`)
  - If `0 < r <= 1.00` (at or below median — asymptotically approaches `100`):
    ```
    S1 = clamp(75 + 25 * (1 - r^3), 0, 100)
    ```
  - If `r > 1.00` (above median — asymptotically decays toward `0`):
    ```
    S1 = clamp(75 * r^(-3), 0, 100)
    ```
  - **Reference points**: `0.50x` (`-50%`) → **`97`** · `0.70x` (`-30%`) → **`91`** · `0.91x` (`-9%`) → **`81`** · `1.00x` (exact median) → **`75`** · `1.10x` (`+10%`) → **`56`** · `1.30x` (`+30%`) → **`34`**.

---

### S2 — Accessibility & Mobility (`Mobility`)
Pure physical transit & commute score combining three weighted sub-scores (dynamically re-weighted among available sub-parts if any sub-metric is unavailable):

1. **Rail / Major Hub Proximity (`tDist`, weight `0.30`)**:
   - Available when `nearestTransitDistanceKm !== null && >= 0`:
   - `baseDist = clamp(100 - nearestTransitDistanceKm * 50, 0, 100)` (`0 km → 100`, `2 km → 0`)
   - Redundancy bonus: `+10` if `transitLinesWithin1km >= 2`, clamped to `0–100`.
2. **Transit Route Coverage — Sakay.ph GTFS (`tRoutes`, weight `0.30`)**:
   - Sourced at zero per-request cost from the open **Sakay.ph GTFS feed** (`github.com/sakayph/gtfs`), spatially indexed on the backend (`server/transitStore.ts`) with a 30-day cache.
   - Measures:
     - `R_walk` (`sakayRoutesWithinWalk`): distinct transit routes serving stops within `500m` walking radius.
     - `R_brgy` (`sakayRoutesInBarangay`): distinct transit routes serving the unit's surrounding barangay footprint.
     - `M_walk` (`sakayModesWithinWalk`): distinct transport modes within walking radius (Rail, Bus, Jeepney, UV Express, Ferry).
   - **Hybrid Capture + Volume Formula** (prevents tiny 2-route barangays from outscoring major corridors while guaranteeing more routes always lift the score):
     ```
     captureRatio = min(1.0, R_walk / max(1, max(R_walk, R_brgy)))
     captureScore = 100 * captureRatio
     volumeScore  = clamp(100 * (ln(1 + R_walk) / ln(1 + 15)), 0, 100)
     modeBonus    = (R_walk > 0 && M_walk >= 2) ? 5 : 0
     tRoutes      = clamp(0.40 * captureScore + 0.60 * volumeScore + modeBonus, 0, 100)
     ```
3. **Rush-Hour Traffic Tax (`tTraffic`, weight `0.40`)**:
   - Available when `peakCommuteMinutes > 0` and `offPeakCommuteMinutes > 0`:
   - `trafficTaxMultiplier (K) = peakCommuteMinutes / offPeakCommuteMinutes`
   - `tTraffic = clamp(100 - ((K - 1.0) / 2.0) * 100, 0, 100)` (`1.0x → 100`, `2.0x → 50`, `>= 3.0x → 0`).

**Composite `S2`**:
```
S2 = clamp(sum((subWeight_i / totalAvailableSubWeight) * subScore_i), 0, 100)
```
If excluded or zero sub-parts are available → `null` (`missing`).

---

### S3 — Hazards, Resilience & Safety (`Hazards`)
Starts from a baseline of `100` and applies hazard penalties, ocular fire-safety adjustments, and a night-activity safety bonus:
- **Flood Risk Penalty (`floodPenalty`)**:
  - `high` → `-50` | `medium` → `-25` | `low` / `unknown` → `0`
- **West Valley Fault Proximity Penalty (`faultPenalty`)**:
  - `lt_200m` → `-30` | `200m_to_1km` → `-15` | `gt_1km` / `unknown` → `0`
- **Fire Risk Penalty (`firePenalty`)** *(sourced from `txtfire.net` + PH news over rolling 36 months, excluding negative/false alarms)*:
  - `high` (`>= 5` alarms, or `3rd alarm+` / Task Force nearby, or confirmed building/block fire) → `-25`
  - `moderate` (`2–4` alarms, or `1` 2nd-alarm nearby) → `-10`
  - `low` / `unknown` → `0`
- **Ocular Fire-Safety Adjustments**:
  - **Verified Sprinklers & Clear Fire Exits (`fireSprinklerVerified`)**: Mitigates up to `+5` pts of an incurred barangay fire penalty (`min(5, firePenalty)`). Never awards bonus points above `0` penalty when fire risk is already `low` or `unknown`.
  - **Narrow Alley `<4m` Restricting Fire Trucks (`narrowAlleyFireAccess`)**: Deducts `-10` pts.
- **Utility Outage Penalty (`outagePenalty`)**:
  - `min(15, max(0, utilityOutageClusters) * 5)` (`0` if `null`)
- **24/7 Night Activity Bonus (`nightBonus`)**:
  - `+10` if `open247Within500m >= 3`, else `0`

**Formula**:
```
S3 = clamp(100 - floodPenalty - faultPenalty - firePenalty + fireSprinklerMitigation - narrowAlleyPenalty - outagePenalty + nightBonus, 0, 100)
```
If excluded, or if `floodRisk === 'unknown' && faultTier === 'unknown' && fireRisk === 'unknown' && outages === null` → `null` (`missing`).

---

### S4 — Amenities, Walkability & Daily Errands (`Amenities`)
Additive **100-point** rubric across four categories (`68 + 14 + 10 + 8 = 100`):

1. **Walkable & Rapid-Access Anchors (`0–68 pts` across 7 distinct anchors)**:
   - **Grocery / Supermarket** (`<= 1 km`): **`+18`** *(highest anchor priority)*
   - **24/7 Convenience Store** (`<= 500m`): **`+14`** *(elevated weight for late-night errands)*
   - **Pharmacy / Drugstore** (`<= 1 km`): **`+10`**
   - **Hospital / Urgent Clinic**: Hospital `<= 2 km` (**`+10`**) OR 24/7 Urgent Clinic `<= 1 km` (**`+6`** fallback)
   - **Water Refilling Station** (`<= 600m`): **`+6`** *(separated from laundry)*
   - **Laundry Shop / Laundromat** (`<= 600m`): **`+5`** *(separated from water station)*
   - **Gym / Fitness Center** (`<= 1 km` or verified in-building condo gym): **`+5`**
   *(Legacy saved evaluations lacking separated water/laundry booleans gracefully inherit `hasLaundryWater15Min`.)*
2. **Grocery Affordability Tier (`0–14 pts`)**:
   - Tier `1` (budget / palengke / Puregold / Dali / Savemore) → **`+14`**
   - Tier `2` (mid-market — SM / Robinsons / Landmark) → **`+9`**
   - Tier `3` (upscale / specialty — Marketplace / S&R / Landers) → **`+4`**
   - `null` / unknown → **`+9`** *(neutral mid-market default)*
3. **Food & Parcel Delivery Density within `2 km` (`0–10 pts`)**:
   - `>= 10` hubs → **`+10`** | `5–9` hubs → **`+5`** | `< 5` hubs → **`0`**
4. **Green Space & Acoustic Buffer (`0–8 pts`)**:
   - Park within `1 km` **AND** (`distanceToHighwayOrMrtMeters === null` or `> 200m`) → **`+8`**
   - Park within `1 km` **OR** quiet buffer (`> 200m` from highway/MRT) → **`+4`** *(partial credit)*
   - Neither → **`0`**

**Formula**:
```
S4 = clamp(anchorPts + affordPts + deliveryPts + greenNoisePts, 0, 100)
```
If excluded → `null` (`missing`).

---

### S5 — Building Sentiment / Google Reviews (`Sentiment`)
Converts building review ratings and recurring resident red flags into a `0–100` health score, protected by a Bayesian small-sample safeguard:
- Uses `recencyWeightedRating ?? googleRating` (`weightedRating`) and `reviewCount`.
- If excluded, `weightedRating === null`, or `reviewCount <= 0` → `null` (`missing`).
- **Base Rating Score (`rBase`)**:
  ```
  rBase = clamp(((weightedRating - 1) / 4) * 100, 0, 100)
  ```
  (`5.0★ → 100`, `4.0★ → 75`, `3.0★ → 50`, `1.0★ → 0`)
- **Red-Flag Keyword Penalty (`kPenalty`)**:
  ```
  kPenalty = min(40, max(0, redFlagReviewPct) * 2)
  ```
  (capped at `-40` pts)
- **Raw Sentiment Score**:
  ```
  rawS5 = clamp(rBase - kPenalty, 0, 100)
  ```
- **Bayesian `< 10` Review Safeguard**:
  - When `reviewCount < 10`, pulls extreme scores toward a neutral prior of `60`:
    ```
    S5 = clamp((reviewCount * rawS5 + (10 - reviewCount) * 60) / 10, 0, 100)
    ```
  - When `reviewCount >= 10`: `S5 = rawS5`.

---

### S6 — Digital Connectivity (`Connectivity` — Minor Pillar)
Dedicated internet reliability pillar separated from physical transit:
1. **Fiber ISP Redundancy (`tIsp`, weight `0.70` — primary)**:
   - Available when `fiberChecked === true` or user supplies an override:
   - `>= 3` confirmed ISPs → `100` | `2` ISPs → `75` | `1` ISP → `40` | `0` ISPs → `0`.
2. **Indoor Mobile / 5G Signal (`tSignal`, weight `0.30` — optional ocular/research signal)**:
   - `strong` → `100` | `moderate` → `65` | `weak` → `20` | `unknown` → omitted (`null`).
   - *Dynamic sub-weighting*: When `indoorSignalTier === 'unknown'`, `S6` cleanly re-weights to `100%` Fiber ISP Redundancy so units are never penalized for unchecked indoor cell signal.

**Composite `S6`**:
```
S6 = clamp(sum((subWeight_i / totalAvailableSubWeight) * subScore_i), 0, 100)
```
If excluded or neither Fiber nor Indoor Signal is checked → `null` (`missing`).

---

## 3. Ocular Field Overrides
Any metric in `overrides` (`FieldOverrides`) takes precedence over `rawSignals` for its pillar, marks that pillar's status as `'overridden'` (rendered as `[Field-verified]` in scorecards and shares), and immediately recalculates both the pillar score and overall index. Setting `excludePillars[Sx] = true` removes that pillar from the composite and triggers dynamic weight redistribution.

---

## 4. Dynamic Weight Re-Normalization & Final Composite Score
When one or more pillars are `missing` (`null`), their base weights are redistributed proportionally across the remaining available pillars so no unit is unfairly penalized for missing data:
- `totalBaseWeightCovered = sum(baseWeight_i for available pillars)`
- `effectiveWeight_i = baseWeight_i / totalBaseWeightCovered` (`0` for missing pillars)
- `weightedContribution_i = round(score_i) * effectiveWeight_i`
- **Final Livability Index**:
  ```
  livableIndex = available.length > 0 ? round(clamp(sum(weightedContribution_i), 0, 100)) : 0
  ```

---

## 5. Confidence Levels & Score Tiers

### Confidence Level (6 Pillars)
| Confidence | Condition |
| --- | --- |
| **High** | All `6` pillars available, OR `5` pillars available covering `>= 82%` (`0.82`) of base weight |
| **Medium** | `3` to `5` pillars available (below `82%` base weight coverage) |
| **Low** | Fewer than `3` pillars available |

### Score Tier Mapping (`getScoreTier`)
| Score Range | Tier | Visual Accent |
| :---: | --- | --- |
| `80 – 100` | **Strong** | Emerald (`#059669`) |
| `60 – 79` | **Fair** | Brand Teal (`#0F766E`) — positive/solid baseline (exact market median `S1 = 75` sits here) |
| `40 – 59` | **Caution** | Amber (`#D97706`) |
| `0 – 39` | **High Risk** | Red (`#DC2626`) |
| No available pillars | **No Data** | Neutral Slate (`#94A3B8`) |
