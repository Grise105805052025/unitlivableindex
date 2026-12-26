# Livable Index: Framework, Metrics & Scoring Formula

The **Livable Index** is a transparent, 0–100 scoring system designed to evaluate rentable units beyond price alone—focusing on **friction, reliability, climate resilience, and day-to-day reality metrics** tailored to dense metro areas like Metro Manila.

---

## 1. Core Metrics by Pillar

### Pillar 1: Convenience, "True Cost" & Daily Errands
Rather than just counting nearby buildings, measure **access to essentials**, **affordability**, and **operational friction**:
* **15-Minute Walkability Score:** Check if a user can walk (under 15 minutes / ~1 km) via Google Maps Directions/Distance Matrix API to four core anchors: a grocery/supermarket, a pharmacy/clinic, a convenience store (e.g., 7-Eleven, Uncle John's), and a laundry/water-refilling station.
* **Daily Errand / Grocery Affordability Tier:** Classify nearby supermarkets and food spots by Google price level (`$` to `$$$$`). Being 100m from a high-end boutique grocer is very different from having a budget supermarket or wet market nearby.
* **24/7 Access Index:** Filter nearby Google Places by opening hours (`open_now` or `opening_hours` fields). Access to a 24-hour pharmacy, convenience store, or diner is a major quality-of-life factor for night-shift workers or late-night emergencies.
* **Delivery & Logistics Density:** Count how many food/grocery hubs, courier drop-off points (LBC, J&T), and hardware stores are within a 2 km radius to estimate Grab/Foodpanda/Lalamove delivery speed and cost.

### Pillar 2: Connectivity, Mobility & "Last-Mile" Friction
Measure how painful it is to commute, navigate side streets, and stay connected indoors:
* **Transit Hub Proximity & Redundancy:** Measure the distance to the nearest major transit line (MRT/LRT stations, EDSA Carousel, major UV Express/jeepney terminals), giving bonus points if **multiple** transit options exist within 1 km.
* **Peak vs. Off-Peak Commute Ratio ("Traffic Tax"):** Use Google Maps Directions to compare travel time from the unit to major hubs (e.g., BGC, Ayala, Ortigas, Eastwood) at rush hour (e.g., 8:00–8:30 AM Tuesday / 6:00 PM) versus off-peak (2:00 AM Sunday).
* **Chokepoint & One-Way Penalty:** Count how many major intersections, U-turn slots, or narrow side streets lie between the unit and the nearest main artery (e.g., EDSA, C5, Commonwealth).
* **ISP & Fiber Availability Score:** Check which fiber providers (Converge, PLDT, Globe, etc.) are available via public lookup checks or mentioned in building reviews/groups.

### Pillar 3: Environment, Climate Resilience & Hazard Profile
Pair Google data with local open hazard portals to catch dealbreakers:
* **Flood & Fault-Line Hazard Index:** Pull open hazard data directly from **UP / Project NOAH** (100-year rain return flood maps, landslide, and storm surge layers as shapefiles/PMTiles) and **PHIVOLCS FaultFinder** (distance to the West Valley Fault or nearest active fault).
* **Power & Water Outage Frequency:** Search local utility announcements or news snippets (`"[barangay/condo name]" + "Meralco" OR "Maynilad" OR "Manila Water" + "interruption"`) to flag chronically unreliable utility zones.
* **Walkability, Street Lighting & Nighttime Activity Proxy:** Combine Street View/Satellite cues with **Popular Times** and evening operating hours of nearby businesses. Active 24/7 establishments or commercial spaces past 9:00 PM act as a proxy for foot traffic and street lighting.
* **Green Space & Noise/Pollution Buffering:** Measure distance to the nearest public park, jogging path, or tree-lined courtyard, balanced against proximity to noise/emission generators (elevated highways/expressways, MRT tracks, industrial zones, bars/clubs, airports, fire stations).
* **Future Development / Construction Risk:** Run a Google News search for `"[street/area name]" + "condo" OR "construction" OR "mall" OR "subway"` to flag upcoming pile-driving sites or future transit stations.

### Pillar 4: Sentiment & Building Management Signals (Google Reviews)
Run Google Review text through keyword-frequency scraping or LLM summarization rather than relying solely on raw star ratings:
* **Elevator & Maintenance Wait Score:** Count mentions of `"elevator"`, `"broken"`, `"queue"`, `"slow"`, `"maintenance"`, `"admin"`, `"leak"`, `"water interruption"`, or `"brownout"`.
* **Noise & Pest Complaint Ratio:** Track red-flag keywords (`"cockroach"`, `"ipis"`, `"ants"`, `"thin walls"`, `"loud"`, `"construction"`, `"karaoke"`) vs. green flags (`"clean"`, `"quiet"`, `"accessible"`, `"good security"`).
* **Airbnb / Transient Density Warning:** High mentions of `"Airbnb"`, `"staycation"`, or `"tourists"` signal lobby congestion, heavy elevator traffic, and higher security turnover.
* **Delivery & Rider Friction:** Mentions of `"Grab"`, `"rider"`, `"lobby drop-off"`, or `"strict security"` indicate daily delivery inconvenience.
* **Recency-Weighted Rating:** Weight recent reviews more heavily so the score reflects current maintenance standards rather than outdated 5-star reviews.

---

## 2. The Master Scoring Formula

To keep the index transparent, debuggable, and customizable, use a **weighted sum of normalized sub-scores (0 to 100)**:

$$\text{Livable Index} = \sum_{i=1}^{5} (w_i \times S_i)$$

Where $S_i$ is the `0–100` score for each pillar, and $w_i$ is the pillar's weight (all weights sum to `1.00` or `100%`).

### Weighting Presets (Personas)

| Pillar ($S_i$) | Balanced Default | WFH / Remote Preset | Commuter Preset | Budget / Value Preset |
| :--- | :--- | :--- | :--- | :--- |
| **$S_1$: Value for Money** | 25% (`0.25`) | 20% (`0.20`) | 20% (`0.20`) | 40% (`0.40`) |
| **$S_2$: Accessibility & Traffic** | 25% (`0.25`) | 15% (`0.15`) | 40% (`0.40`) | 15% (`0.15`) |
| **$S_3$: Hazards & Safety** | 20% (`0.20`) | 15% (`0.15`) | 15% (`0.15`) | 15% (`0.15`) |
| **$S_4$: Amenities & Daily Life** | 15% (`0.15`) | 25% (`0.25`) | 15% (`0.15`) | 20% (`0.20`) |
| **$S_5$: Building Sentiment** | 15% (`0.15`) | 25% (`0.25`) | 10% (`0.10`) | 10% (`0.10`) |

---

## 3. Pillar Sub-Score Formulas (0–100 Scale)

Each raw metric is normalized to a `0–100` scale using **clamp functions** so outliers cannot break the score.

### $S_1$: Value for Money
Compare the unit's price per square meter ($P_{\text{unit}}$) against the median price per square meter in that barangay or 1 km radius ($P_{\text{area}}$):

$$r = \frac{P_{\text{unit}}}{P_{\text{area}}}$$

* If $r \le 0.70$ (30%+ cheaper than area average): `100`
* If $r \ge 1.30$ (30%+ more expensive than area average): `0`
* Otherwise:

$$S_1 = \text{clamp}\left(100 - \frac{r - 0.70}{0.60} \times 100,\ 0,\ 100\right)$$

### $S_2$: Accessibility, Traffic & Connectivity
Combine **Transit Distance** (40%), **Traffic Tax** (40%), and **ISP Redundancy** (20%):
* **Transit Score ($T_{\text{dist}}$):** Let $d$ be the walking distance in km to the nearest major transit hub. Add `+10` (capped at `100`) if 2+ distinct transit lines exist within 1 km.
  $$T_{\text{dist}} = \text{clamp}\left(100 - (d \times 50),\ 0,\ 100\right)$$
* **Traffic Tax Score ($T_{\text{traffic}}$):** Let $k = \frac{\text{Peak Travel Time}}{\text{Off-Peak Travel Time}}$ to the target/nearest major CBD.
  $$T_{\text{traffic}} = \text{clamp}\left(100 - \frac{k - 1.0}{2.0} \times 100,\ 0,\ 100\right)$$
* **ISP Score ($T_{\text{isp}}$):** `0` for none/unknown, `40` for 1 confirmed fiber provider, `75` for 2 providers, `100` for 3+ providers.

$$S_2 = (0.40 \times T_{\text{dist}}) + (0.40 \times T_{\text{traffic}}) + (0.20 \times T_{\text{isp}})$$

### $S_3$: Hazards, Resilience & Safety
Start at **`100`** and subtract risk penalties (clamped at `0`):
* **Flood Hazard (UP / Project NOAH):** Low = `-0`, Medium = `-25`, High = `-55`.
* **Active Fault Proximity (PHIVOLCS):** >1 km = `-0`, 200m–1 km = `-15`, <200m (or inside buffer zone) = `-35`.
* **Utility Interruption Mentions:** `-5` per confirmed recurring outage cluster in recent news/Meralco/Maynilad/Manila Water advisories (capped at `-20`).
* **Nighttime Activity / Safety Bonus:** `+10` if 3+ active 24/7 establishments exist within 500m (capped at `100`).

### $S_4$: Amenities, Walkability & Daily Errands
Assign points out of `100` based on what is reachable within a **15-minute walk (~1 km)** and affordability:
* **4 Core Anchors (60 pts total):** Grocery/supermarket (`15`), Pharmacy/clinic (`15`), Convenience store (`15`), Laundry/water station (`15`).
* **Affordability Tier (20 pts):** Average Google price level of nearest grocers/eateries is `$` (`20`), `$$` (`12`), `$$$`+ (`5`).
* **Delivery & Logistics Density (10 pts):** `10` if 10+ food/courier hubs exist within 2 km; `5` if 5–9; `0` if fewer.
* **Green Space & Noise Buffer (10 pts):** `+10` if near a park/jogging path and >200m from a major highway/MRT track; `0` otherwise.

### $S_5$: Building Sentiment (Google Reviews)
Use a **recency-weighted star rating** adjusted by **keyword penalties**:
* **Base Score ($R_{\text{base}}$):** Convert the 1–5 star Google rating to `0–100`:
  $$R_{\text{base}} = \frac{\text{Rating} - 1}{4} \times 100$$
  *(Give reviews from the last 12 months `2x` weight compared to older reviews.)*
* **Red-Flag Keyword Penalty ($K_{\text{penalty}}$):** Calculate the percentage of recent reviews mentioning red flags (`"elevator"`, `"ipis/cockroach"`, `"leak"`, `"admin"`, `"airbnb"`, `"brownout"`, `"noise"`, `"strict rider"`). Subtract `2` points for every 1% of reviews containing a red flag (capped at `-40`).
* **Low-Data Safeguard:** If a building has fewer than 10 reviews, pull the score toward a neutral `60` (Bayesian average) so low-volume listings do not skew the rankings.

$$S_5 = \text{clamp}(R_{\text{base}} - K_{\text{penalty}},\ 0,\ 100)$$

---

## 4. Handling Missing Data

When a listing is missing one or more metrics (e.g., no Google reviews for a small apartment, or no ISP data), **dynamically re-normalize the remaining weights** instead of defaulting missing values to `0`:

$$\text{Adjusted Score} = \frac{\sum (w_{\text{available}} \times S_{\text{available}})}{\sum w_{\text{available}}}$$

Pair this with a **Data Confidence** badge (*High / Medium / Low*) based on how many pillars had verified data.