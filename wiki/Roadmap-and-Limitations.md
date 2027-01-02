# Roadmap & Limitations

**UN?T** (powered by the **Livable Index**) is currently an active **Proof of Concept (POC)**. This page outlines known boundaries today and the next prioritized product milestones.

---

## 1. Current POC Limitations

* **Metered Quota Sensitivity:** Discover previews (`4/6`) run at zero Google Maps cost, and Evaluate gracefully degrades to a live **Zero-Quota 4/6 Scorecard + Manual Ocular Audit** mode whenever Google Maps hits a temporary quota limit (`429`). Uncached full (`6/6`) evaluations still issue live Google Places and Routes calls, so high public traffic requires production billing and daily caps.
* **Ocular Realities Require Human Input:** Certain Metro Manila condo realities—such as unit water pressure, peak-hour elevator wait times, afternoon sun (*hapon araw*) orientation, hallway noise, and whether condo association dues are included—cannot be reliably inferred from public listings alone and rely on manual ocular overrides.
* **External Portal Markup Changes:** Direct rental feeds (Rent.ph, DotProperty, Hoppler, FilipinoHomes) depend on upstream listing markup and may require occasional adapter updates.
* **WAF-Protected Portals:** Lamudi, Rentpad, Carousell, and Facebook Marketplace block automated scraping; they are supported through opt-in search/browse links and the PII-redacting Paste Parser.

---

## 2. Completed Foundations

* Six-pillar **Livable Index** (`S1`–`S6`) with Sakay.ph GTFS route coverage, fire/flood/fault intelligence, and unified 4-tier scoring (`Strong`, `Good`, `Fair`, `Weak`).
* Zero-quota Discover feeds, cross-portal deduplication, paste parser with PII redaction, and progressive `4/6` → `6/6` livability previews.
* Overhauled `1 km` / `2 km` Map Explorer with 5 category-isolated Places queries, spatially balanced pins, zoom-aware clustering, and `Walk to Transit` routing.
* Application Security Hardening (Phases 1–3): safe URL enforcement, per-user scoped Firestore IDs, per-IP API rate limiting, same-origin cache mutation guards, and baseline HTTP security headers.
* Public Launch Trust, Methodology & Privacy Sheet (with independent per-tab scroll state and self-service **Clear Local Device Data** / **Delete All My Cloud Data** controls).
* Graceful Google Maps Quota Fallback (`4/6` Evaluate + inline zero-quota search) & Production Server Readiness (JSON `/api/health`, JSON `/api/*` 404, static asset caching, native Node 22 `npm start`, graceful shutdown).
* Unified **UN?T** / **Livable Index** SEO, OpenGraph/Twitter `1200×630` social share card, `WebApplication` JSON-LD, and living docs alignment.
* Responsive Mobile, Tablet, and Desktop layouts, installable PWA support, Matrix + 9-slide mobile Story Mode comparisons, and 2x-DPI shareable PNG/chat scorecards.

---

## 3. Prioritized Product Roadmap

### Release 1.0 Remaining Scope
* **True Monthly Cost Calculator ("All-In Rent"):** Expands Evaluate and Compare with condo association dues (`Included` vs. `Monthly Dues ₱`) and optional parking slot fees (`No vehicle` vs. `Monthly Parking ₱`), with a clear `S1` toggle between *Sticker Rent* and *All-In Rent*.
* **Pre-Launch Final QA & 3-Device Smoke Gate:** Structured end-to-end verification across Mobile (`390×844`), Tablet (`768×1024` / `1024×768`), and Desktop (`1280×800`).
* **Security Hardening — Phase 4 (Manual Cloud Cutover):** Separate restricted browser vs. server Google Maps keys, Firebase web API key restrictions, daily quota caps, billing alerts, and App Check evaluation.

### Post-Launch Wave 1 (Fast-Follow)
* **Lightweight Guided Ocular Visit Checklist (No Photos):** Focused 15-minute viewing mode mapping quick taps directly into `S3`/`S5`/`S6` `[Field-verified]` overrides.
* **Lease Negotiation & Red-Flag Brief:** Shareable broker question and lease checklist derived from a unit's weakest pillars and ocular notes.
* **Lease Terms & Cash-Out Friction Badges (Non-Scoring):** Informational badges for `2+1` / `2+2` upfront cash-out, PDC requirements, pet-friendly status, and lease lock-in.
* **Shareable Scorecard Deep Links & Local JSON Backup:** Portable shortlist links and one-tap JSON backup/import for guest users.

### Post-Launch Wave 2 (Scoring & Intelligence Expansion)
* **Building Resilience & Ocular Scoring Batch:** Consolidated calibration adding backup generator/water-tank resilience (`S3`), elevator wait indicators & PMO track record (`S5`), unit sun/acoustic orientation (`S4`), and security access-control tiers (`S3`).
* **Saved Area Watchlist, Price-Drop Alerts & Ocular Photo Notes:** Recurring cloud-backed price-drop tracking and optional compressed ocular photos via Firebase Storage.

### Future Explorations
* **Commute Multi-Stop & Partner Split Mode:** Evaluate combined rush-hour Traffic Tax across two different Target Work CBDs for couples or roommates.

---

Previous: **[Setup & Security](./Setup-and-Security.md)** · Back to **[Wiki Home](./Home.md)**
