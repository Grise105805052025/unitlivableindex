# Scoring Methodology

Every unit evaluated in **UN?T** receives a transparent **0–100 Livable Index** composite score computed deterministically in `src/lib/scoring.ts` from up to **six pillars (`S1`–`S6`)**.

---

## 1. Score Tiers & Confidence Levels

### Unified 4-Tier Score Scale
| Score Range | Tier | Meaning |
| :---: | :---: | :--- |
| **`80 – 100`** | **Strong** | High-performing across rent value, commute, resilience, and daily livability |
| **`65 – 79`** | **Good** | Solid everyday option with manageable trade-offs |
| **`50 – 64`** | **Fair** | Mixed profile—inspect individual pillar trade-offs closely |
| **`0 – 49`** | **Weak** | Significant value, commute, hazard, or building red flags |
| *No data* | **No Data** | No scored pillars available |

### Confidence Levels
* **High:** All `6/6` pillars available, **or** `5/6` pillars covering `>= 82%` of total base weight.
* **Medium:** `3` to `5` pillars available (below `82%` base weight coverage).
* **Low:** Fewer than `3` pillars available.

---

## 2. Persona Presets & Dynamic Weight Re-Normalization

Users can pick a preset or customize weights freely (all weights normalize proportionally to `1.00`):

| Persona | `S1` Value | `S2` Mobility | `S3` Hazards | `S4` Amenities | `S5` Sentiment | `S6` Connectivity |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Balanced** | `25%` | `22%` | `20%` | `15%` | `13%` | `5%` |
| **WFH** | `20%` | `10%` | `15%` | `20%` | `20%` | `15%` |
| **Commuter** | `20%` | `38%` | `15%` | `14%` | `8%` | `5%` |
| **Budget** | `40%` | `14%` | `15%` | `18%` | `8%` | `5%` |

**No Missing-Data Penalty:** If a pillar has no data—or if you turn off *"Include in overall score"*—its weight is redistributed proportionally across the remaining active pillars so units are never unfairly penalized for missing records.

---

## 3. Pillar-by-Pillar Formulas (Each Clamped `0–100`)

### S1 — Value for Money
Compares unit `₱/sqm` against the local Metro Manila barangay median (`priceRatio r = unitPricePerSqm / areaMedianPricePerSqm`) using a smooth asymptotic curve anchored at **`75`** for exact market median (`r = 1.00`):
* **At or below median (`0 < r <= 1.00`):** `75 + 25 × (1 - r³)`
* **Above median (`r > 1.00`):** `75 × r⁻³`
* **Reference points:** `0.50x → 97` · `0.70x → 91` · `1.00x (median) → 75` · `1.10x → 56` · `1.30x → 34`.

### S2 — Accessibility & Mobility
Pure physical transit & commute score combining three sub-scores (dynamically re-weighted if one sub-score is absent):
1. **Rail / Hub Proximity (`30%`):** `100 - nearestTransitDistanceKm × 50` (`0 km → 100`, `2 km → 0`), plus a **`+10`** redundancy bonus when `>= 2` transit lines sit within `1 km`.
2. **Transit Route Coverage — Sakay.ph GTFS (`30%`):** Hybrid `40%` barangay capture ratio + `60%` logarithmic route volume (`ln(1 + routesWithin500m) / ln(16)`), plus a **`+5`** multi-modal bonus when `>= 2` modes (Rail, Bus, Jeepney, UV Express, Ferry) serve stops within `500m`.
3. **Rush-Hour Traffic Tax (`40%`):** Compares live peak vs. off-peak commute minutes to your Target Work CBD (`K = peak / offPeak`): `100 - ((K - 1.0) / 2.0) × 100` (`1.0x → 100`, `2.0x → 50`, `>= 3.0x → 0`).

### S3 — Hazards, Resilience & Safety
Starts at **`100`** and applies verified hazard penalties, ocular safety adjustments, and a night-activity bonus:
* **Flood Risk (UP NOAH + Open-Meteo basin + PH news):** `High -50` · `Medium -25` · `Low / Unknown 0`
* **West Valley Fault Proximity (PHIVOLCS):** `< 200m -30` · `200m–1 km -15` · `> 1 km / Unknown 0`
* **Fire Risk (`txtfire.net` + 36-month filtered PH news):** `High -25` · `Moderate -10` · `Low / Unknown 0`
* **Ocular Fire-Safety Overrides:**
  * Verified sprinklers & clear fire exits mitigate up to **`+5`** of an incurred barangay fire penalty (`min(5, firePenalty)`).
  * Narrow alley (`< 4m`) restricting fire trucks deducts **`-10`**.
* **Utility Outage Clusters:** `-5` per cluster (capped at **`-15`**).
* **24/7 Night Activity Bonus:** **`+10`** when `>= 3` 24/7 spots exist within `500m`.

### S4 — Amenities, Walkability & Daily Errands
Additive **100-point** rubric across four bands:
1. **7 Walkable & Rapid-Access Anchors (`0–68 pts`):**
   * Grocery / Supermarket (`<= 1 km`): **`+18`**
   * 24/7 Convenience Store (`<= 500m`): **`+14`**
   * Pharmacy / Drugstore (`<= 1 km`): **`+10`**
   * Hospital (`<= 2 km`) **`+10`** *or* 24/7 Urgent Clinic (`<= 1 km`) **`+6`** fallback
   * Water Refilling Station (`<= 600m`): **`+6`**
   * Laundry Shop (`<= 600m`): **`+5`**
   * Gym / Fitness Center (`<= 1 km` or condo gym): **`+5`**
2. **Grocery Affordability Tier (`0–14 pts`):** Budget/Palengke/Puregold/Dali **`+14`** · Mid-market SM/Robinsons **`+9`** (also neutral default) · Upscale S&R/Landers/Marketplace **`+4`**.
3. **Food & Parcel Delivery Density within 2 km (`0–10 pts`):** `>= 10` hubs **`+10`** · `5–9` hubs **`+5`** · `< 5` hubs **`0`**.
4. **Green Space & Acoustic Buffer (`0–8 pts`):** Park `<= 1 km` **AND** `> 200m` from highway/MRT **`+8`** · Either one **`+4`** · Neither **`0`**.

### S5 — Building Sentiment (Google Reviews)
* **Base Rating:** `((weightedRating - 1) / 4) × 100` (`5.0★ → 100`, `4.0★ → 75`, `3.0★ → 50`).
* **Red-Flag Penalty:** `-2 × redFlagReviewPct` (capped at **`-40`**) for recurring resident complaints (leaks, pests, PMO issues, broken elevators, strict/unfair policies).
* **Bayesian `< 10` Review Safeguard:** When a building has fewer than 10 reviews, extreme scores are blended toward a neutral prior of `60` (`(n × raw + (10 - n) × 60) / 10`) so a single 1-star or 5-star review doesn't skew the ranking.

### S6 — Digital Connectivity *(Minor Pillar)*
* **Fiber ISP Redundancy (`70%`):** `>= 3` confirmed ISPs **`100`** · `2` ISPs **`75`** · `1` ISP **`40`** · `0` ISPs **`0`**.
* **Indoor Mobile / 5G Signal (`30%`, optional):** `Strong 100` · `Moderate 65` · `Weak 20`. When `Unknown`, `S6` cleanly re-weights to `100%` Fiber so unchecked signal never penalizes a unit.

---

## 4. Ocular Field Overrides

During or after an actual viewing, any override entered in a Pillar Detail Sheet replaces the automated signal for that metric, labels the pillar **`[Field-verified]`** across Scorecard and Share outputs, and recalculates the Livability Index immediately.

---

Previous: **[User Guide](./User-Guide.md)** · Next: **[Architecture & Data Sources](./Architecture-and-Data-Sources.md)**
