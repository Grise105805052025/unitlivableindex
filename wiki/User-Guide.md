# User Guide

**UN?T** is organized around four core workflows so renters can go from browsing Metro Manila listings to scoring units with the **Livable Index**, comparing shortlisted condos, and sharing decisions with roommates or partners.

---

## 1. Discover — Area-First Metro Manila Search

![Discover Metro Manila Listings & 4/6 Previews (Desktop)](./assets/discover-flow-desktop.webp)

<details>
<summary><strong>View on Mobile (390×844)</strong></summary>
<br />
<p align="center">
  <img src="./assets/discover-flow-mobile.webp" alt="Discover Metro Manila Listings on Mobile" width="340" />
</p>
</details>

Start in **Discover** to browse live rental listings without spending Google Maps API quota up front.

* **Area Search & Popular Shortcuts:** Search any Metro Manila city, district, or barangay (e.g., *Salcedo Village*, *BGC*, *Ortigas*, *Katipunan*) or tap a popular area chip.
* **Direct Zero-Quota Feeds:** Aggregates live listings from **Rent.ph**, **DotProperty**, **Hoppler**, and **FilipinoHomes**, deduplicating cross-posted units (`±2 sqm` and `±8%` rent tolerance) while keeping the lowest observed rent and showing multi-portal badges.
* **Opt-In Portals & Paste Parser:** Open quick search links for WAF-protected portals (**Lamudi**, **Rentpad**, **Carousell**, **Facebook Marketplace**) or paste any messy Facebook/broker post to extract rent, floor area, and building name with **automatic PII redaction** (strips mobile numbers, landlines, emails, and handles).
* **Progressive Card States:**
  * **Estimating:** Background zero-quota lookup in progress.
  * **Estimated (`4/6`):** Instant preview combining `S1` Value + `S2` Sakay.ph GTFS transit + `S3` PH hazards + `S6` Fiber—using zero Google Maps calls.
  * **Complete (`6/6`):** Full live evaluation cached in your active session (`15m`) or saved to your account. Clicking **View Scorecard** on a Complete card reopens it instantly with zero repeat API calls (as long as your Target Work CBD hasn't changed).

---

## 2. Evaluate — Full 6-Pillar Scorecard & Interactive Map Explorer

Open any listing from Discover, search a condo/address directly, or drop a pin anywhere in Metro Manila.

### Scorecard & Persona Switching

![Evaluate 6-Pillar Scorecard, Persona Presets & Pillar Detail Sheet (Desktop)](./assets/evaluate-scorecard-desktop.webp)

<details>
<summary><strong>View on Mobile (390×844)</strong></summary>
<br />
<p align="center">
  <img src="./assets/evaluate-scorecard-mobile.webp" alt="Evaluate 6-Pillar Scorecard on Mobile" width="340" />
</p>
</details>

* **Target Work CBD:** Pick your primary workplace (*BGC*, *Ayala / Makati*, *Ortigas*, *Eastwood*, *QC Vertis*, *Alabang*, or *Bay Area*) to calculate live peak vs. off-peak **Traffic Tax**.
* **Persona Presets:** Switch between **Balanced**, **WFH**, **Commuter**, **Budget**, or **Custom** weights to re-rank the unit immediately without refetching data.
* **Pillar Detail Sheets (`S1`–`S6`):** Tap any pillar card to inspect the underlying metrics, citations, and score impact strip, toggle **"Include in overall score"** (dynamic weight re-normalization), or enter **ocular field overrides** during a physical condo viewing (marked `[Field-verified]`).
* **Deep Verify (`S3` / `S6`):** Trigger an on-demand deeper hazard and connectivity sweep combining Open-Meteo elevation micro-basins, OSM Overpass waterways/fire stations/alleys, building-level PH news checks, and opportunistic web verification.

### Interactive 1 km / 2 km Map Explorer

![Interactive 1 km / 2 km Map Explorer, Category Filters & Walk to Transit (Desktop)](./assets/map-explorer-desktop.webp)

<details>
<summary><strong>View on Mobile (390×844)</strong></summary>
<br />
<p align="center">
  <img src="./assets/map-explorer-mobile.webp" alt="Interactive Map Explorer on Mobile" width="340" />
</p>
</details>

* **Auto-Framed Walkshed:** Centers on your unit with a `1 km (~15m walk)` ring (and reveals a `2 km` Hospital ring when the **Hospital** filter is selected).
* **Category Filter Legend:** Filter by *All*, *Transit*, *Grocery*, *Pharmacy*, *Hospital*, *Convenience*, *Water*, *Laundry*, *Gym*, or *Park* with color-coded dots and live counts.
* **Zoom-Aware Clustering:** Dense Makati/BGC clusters expand cleanly on tap; tightly co-located tower/mall amenities open an accessible multi-place picker sheet.
* **Walk to Transit & Drop Pin:** Preview the walking route to the nearest rail/transit hub, recenter the camera anytime, or use **Drop Pin** to evaluate an unlisted street or apartment.

---

## 3. Saved & Metro Manila Benchmarks

* **Cloud-Synced Shortlist:** Sign in with Google (Firebase Auth) to save evaluated units, viewing notes, and custom ocular overrides across devices.
* **Quick-Start Benchmarks:** Test-drive the app or calibrate your shortlist against curated Metro Manila reference benchmarks (read-only benchmark summaries kept separate from your personal notes).

---

## 4. Compare & Share

![Side-by-Side Compare Matrix & 9-Slide Story Mode Deck (Desktop)](./assets/compare-story-mode-desktop.webp)

<details>
<summary><strong>View on Mobile (390×844)</strong></summary>
<br />
<p align="center">
  <img src="./assets/compare-story-mode-mobile.webp" alt="Compare & Story Mode on Mobile" width="340" />
</p>
</details>

### Matrix & Mobile Story Mode
* Select two or more saved units to compare side-by-side.
* Switch seamlessly between **Matrix View** (full multi-column breakdown) and **Story Mode** (a 9-slide swipeable category-by-category deck built for mobile portrait screens).

### One-Tap Shareable Scorecards
* **Branded PNG Card:** Export a crisp 2x-DPI visual scorecard (single unit or multi-unit comparison) ready for group chats.
* **Structured Chat Summary:** Copy a clean Viber/Messenger/WhatsApp-formatted text brief with `₱` currency, `X/7` walkability anchors, Traffic Tax, fire/flood status, and opt-in PII-redacted personal notes.

---

Next: **[Scoring Methodology](./Scoring-Methodology.md)**
