# Livability Index Calculation

Authoritative mathematical specification implemented in `src/lib/scoring.ts` (`computeLivableScorecard`). Every unit receives a transparent **0–100** composite score derived from up to five pillars (`S1`–`S5`).

---

## 1. Persona Presets & Weight Normalization

Every persona defines five pillar weights (`w1`–`w5`) summing to `1.00`:

| Persona | `w1` Value | `w2` Mobility | `w3` Hazards | `w4` Amenities | `w5` Sentiment | Focus |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| **Balanced Default** | `0.25` | `0.25` | `0.20` | `0.15` | `0.15` | Even trade-off across all five pillars |
| **WFH / Remote** | `0.20` | `0.15` | `0.15` | `0.25` | `0.25` | Quiet building sentiment, fiber, 15-min walkability |
| **Daily Commuter** | `0.20` | `0.40` | `0.15` | `0.15` | `0.10` | Transit proximity, redundancy, rush-hour Traffic Tax |
| **Budget / Value** | `0.40` | `0.15` | `0.15` | `0.20` | `0.10` | PHP/sqm rent value and affordable groceries |
| **Custom** | User | User | User | User | User | Normalized proportionally (`w_i / sum(w)`); falls back to Balanced if all-zero |

---

## 2. Pillar Formulas (Each Clamped to `0–100`)

### S1 — Value for Money (`Value`)
Compares unit price per square meter against the barangay/area median:
- `pricePerSqm = monthlyRentPhp / floorAreaSqm`
- `priceRatio (r) = pricePerSqm / areaMedianPricePerSqm`
- **Scoring**:
  - If excluded or any input `<= 0` → `null` (`missing`)
  - If `r <= 0.70` → `100`
  - If `r >= 1.30` → `0`
  - Otherwise:
    ```
    S1 = clamp(100 - ((r - 0.70) / 0.60) * 100, 0, 100)
    ```
  - Reference midpoint: `r = 1.00` (exact area median) yields **`50`**.

---

### S2 — Accessibility, Traffic & Connectivity (`Mobility`)
Combines three weighted sub-scores (dynamically re-weighted among available sub-parts if any sub-metric is unavailable):

1. **Transit Proximity & Redundancy (`tDist`, weight `0.40`)**:
   - Available when `nearestTransitDistanceKm !== null && >= 0`:
   - `baseDist = clamp(100 - nearestTransitDistanceKm * 50, 0, 100)` (`0 km → 100`, `2 km → 0`)
   - Redundancy bonus: `+10` if `transitLinesWithin1km >= 2`, clamped to `0–100`.
2. **Rush-Hour Traffic Tax (`tTraffic`, weight `0.40`)**:
   - Available when `peakCommuteMinutes > 0` and `offPeakCommuteMinutes > 0`:
   - `trafficTaxMultiplier (K) = peakCommuteMinutes / offPeakCommuteMinutes`
   - `tTraffic = clamp(100 - ((K - 1.0) / 2.0) * 100, 0, 100)` (`1.0x → 100`, `2.0x → 50`, `>= 3.0x → 0`).
3. **Fiber ISP Redundancy (`tIsp`, weight `0.20`)**:
   - Available when `fiberChecked === true` or user supplies an override:
   - `>= 3` providers → `100` | `2` providers → `75` | `1` provider → `40` | `0` providers → `0`.

**Composite `S2`**:
```
S2 = clamp(sum((subWeight_i / totalAvailableSubWeight) * subScore_i), 0, 100)
```
If excluded or zero sub-parts are available → `null` (`missing`).

---

### S3 — Hazards, Resilience & Safety (`Hazards`)
Starts from a baseline of `100` and applies hazard penalties plus a night-activity safety bonus:
- **Flood Risk Penalty (`floodPenalty`)**:
  - `high` → `-55` | `medium` → `-25` | `low` / `unknown` → `0`
- **West Valley Fault Proximity Penalty (`faultPenalty`)**:
  - `lt_200m` → `-35` | `200m_to_1km` → `-15` | `gt_1km` / `unknown` → `0`
- **Utility Outage Penalty (`outagePenalty`)**:
  - `min(20, max(0, utilityOutageClusters) * 5)` (0 if `null`)
- **24/7 Night Activity Bonus (`nightBonus`)**:
  - `+10` if `open247Within500m >= 3`, else `0`

**Formula**:
```
S3 = clamp(100 - floodPenalty - faultPenalty - outagePenalty + nightBonus, 0, 100)
```
If excluded, or if `floodRisk === 'unknown' && faultTier === 'unknown' && outages === null` → `null` (`missing`).

---

### S4 — Amenities, Walkability & Daily Errands (`Amenities`)
Additive 100-point rubric across four categories:
1. **15-Minute Walkable Anchors (`0–60 pts`)**:
   - Grocery (`+15`), Pharmacy (`+15`), Convenience Store (`+15`), Laundry/Water Station (`+15`).
2. **Grocery Affordability Tier (`0–20 pts`)**:
   - Tier `1` (budget/palengke/value supermarket) → `+20`
   - Tier `2` (mid-market) → `+12`
   - Tier `3` (upscale/specialty) → `+5`
   - `null` / unknown → `+12` (neutral mid-market default)
3. **Food & Parcel Delivery Density within 2 km (`0–10 pts`)**:
   - `>= 10` hubs → `+10` | `5–9` hubs → `+5` | `< 5` hubs → `0`
4. **Green Space & Noise Buffer (`0–10 pts`)**:
   - `+10` if `hasParkWithin1km === true` AND (`distanceToHighwayOrMrtMeters === null` or `> 200m`), else `0`.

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
  (e.g., 15% of reviews mentioning elevator breakdowns, pests, or poor admin → `-30` pts; capped at `-40` pts)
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

## 3. Ocular Field Overrides
Any metric in `overrides` (`FieldOverrides`) takes precedence over `rawSignals` for its pillar, marks that pillar's status as `'overridden'` (rendered as `[Field-verified]` in scorecards and shares), and immediately recalculates both the pillar score and overall index. Setting `excludePillars[Sx] = true` removes that pillar from the composite and triggers dynamic weight redistribution.

---

## 4. Dynamic Weight Re-Normalization & Final Composite Score
When one or more pillars are `missing` (`null`), their base weights are redistributed proportionally across the remaining available pillars so no unit is unfairly penalized for missing data:
- `totalBaseWeightCovered = sum(baseWeight_i for available pillars)`
- `effectiveWeight_i = baseWeight_i / totalBaseWeightCovered` (0 for missing pillars)
- `weightedContribution_i = round(score_i) * effectiveWeight_i`
- **Final Livability Index**:
  ```
  livableIndex = available.length > 0 ? round(clamp(sum(weightedContribution_i), 0, 100)) : 0
  ```

---

## 5. Confidence Levels & Score Tiers

### Confidence Level
| Confidence | Condition |
| --- | --- |
| **High** | All `5` pillars available, OR `4` pillars available covering `>= 82%` (`0.82`) of base weight |
| **Medium** | `3` or `4` pillars available (below `82%` base weight coverage) |
| **Low** | Fewer than `3` pillars available |

### Score Tier Mapping (`getScoreTier`)
| Score Range | Tier |
| :---: | --- |
| `80 – 100` | **Strong** |
| `60 – 79` | **Fair** |
| `40 – 59` | **Caution** |
| `0 – 39` | **High Risk** |
| No available pillars | **No Data** |
