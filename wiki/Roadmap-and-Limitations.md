# Roadmap & Limitations

**Livable Index** is currently an active **Proof of Concept (POC)**. This page outlines known boundaries today and the next prioritized product milestones.

---

## 1. Current POC Limitations

* **Metered Quota Sensitivity:** Discover previews (`4/6`) run at zero Google Maps cost, but each uncached full (`6/6`) evaluation issues live Google Places and Routes calls. Short-lived caching (`15m`) prevents repeat charges during a session, while high public traffic requires production billing and daily caps.
* **Ocular Realities Require Human Input:** Certain Metro Manila condo realities—such as unit water pressure, peak-hour elevator wait times, afternoon sun (*hapon araw*) orientation, hallway noise, and whether condo association dues are included—cannot be reliably inferred from public listings alone and rely on manual ocular overrides.
* **External Portal Markup Changes:** Direct rental feeds (Rent.ph, DotProperty, Hoppler, FilipinoHomes) depend on upstream listing markup and may require occasional adapter updates.
* **WAF-Protected Portals:** Lamudi, Rentpad, Carousell, and Facebook Marketplace block automated scraping; they are supported through opt-in search/browse links and the PII-redacting Paste Parser.

---

## 2. Completed Foundations

* Six-pillar Livability Index (`S1`–`S6`) with Sakay.ph GTFS route coverage, fire/flood/fault intelligence, and unified 4-tier scoring (`Strong`, `Good`, `Fair`, `Weak`).
* Zero-quota Discover feeds, cross-portal deduplication, paste parser with PII redaction, and progressive `4/6` → `6/6` livability previews.
* Overhauled `1 km` / `2 km` Map Explorer with 5 category-isolated Places queries, spatially balanced pins, zoom-aware clustering, and `Walk to Transit` routing.
* Responsive Mobile, Tablet, and Desktop layouts, installable PWA support, Matrix + 9-slide mobile Story Mode comparisons, and 2x-DPI shareable PNG/chat scorecards.

---

## 3. Prioritized Product Roadmap

### High Priority
* **Guided Ocular Visit Checklist & Photo Notes:** A structured 15-minute viewing mode launched from Evaluate (water pressure, indoor cell signal, elevator wait time, hallway noise, sub-metering) with compressed photo notes that map directly into `S3`/`S5`/`S6` overrides.
* **True Monthly Cost Calculator ("All-In Rent"):** Expands Evaluate and Compare with condo association dues, parking fees, fiber internet, utility estimates, and daily commute cost—plus an `S1` toggle between *Sticker Rent* and *True Monthly Cost*.

### Medium Priority
* **Lease Negotiation & Red-Flag Brief:** Automatically generates a tailored, shareable broker question and lease checklist (PDC rules, deposit return terms, aircon maintenance, pet/visitor policies) based on a unit's weakest pillars.
* **Saved Area Watchlist & Price-Drop Alerts:** Pin favorite barangays or buildings in Discover and highlight verified listing price drops using historical market observations.

### Next Scoring Batch (Realtor-Proposed Metrics)
* **Backup Power & Water Supply Resilience (`S3`):** Optional ocular/building tiers for 100% unit backup generator vs. common-area only and dual cistern/water tanks.
* **Elevator Congestion & Peak Wait Indicator (`S5` / Ocular):** Dedicated sentiment extraction for elevator breakdowns paired with ocular wait tags (`< 1 min`, `1–3 min`, `> 3 min`).
* **Developer & PMO Track Record (`S5`):** Dedicated PMO/Admin responsiveness signal (leaks, pests, parcel handling, security discipline).
* **Unit Orientation ("Afternoon Sun") & Acoustic Exposure (`S4` / Ocular):** Quick orientation and street-facing tags.
* **Opt-In Parking Availability & Rates (`S2`):** Shown only when a renter toggles car/motorcycle ownership so car-free renters are never penalized.
* **Lease Terms & Cash-Out Friction Badges (Non-Scoring):** Informational badges for `2+1` / `2+2` upfront cash-out, PDC requirements, pet-friendly status, and lease lock-in.

### Future Explorations
* **Partner Split Commute Mode:** Evaluate combined rush-hour Traffic Tax across two different Target Work CBDs for couples or roommates.

---

Previous: **[Setup & Security](./Setup-and-Security.md)** · Back to **[Wiki Home](./Home.md)**
