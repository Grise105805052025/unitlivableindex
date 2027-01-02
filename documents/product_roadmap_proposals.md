# Product Roadmap Proposals

This document serves as our living product backlog and release roadmap. Before implementing any item below, we create a dedicated feature plan artifact using `[Major] <Name of Feature>` or `[Minor] <Name of Feature>`.

*Last Cross-Functional Review: `2027-01-02` (Product Owner, Portfolio Manager, Engineering Lead, UI/UX Designer, QA & Security Lead — scoped for public launch readiness).*

---

## Completed Foundations
- [x] **[Minor] Brand, SEO, Social Share Metadata & Living Docs Alignment** — Unified **UN?T** (brand) and **Livable Index** (6-pillar scoring) across `index.html`, PWA manifest (`vite.config.ts`), OpenGraph/Twitter cards, dynamic canonical/`og:image` URLs (`server.ts` + `src/main.tsx`), `WebApplication` JSON-LD, crisp `1200×630` `/og-preview.png`, `/robots.txt`, `package.json` (`unit-livable-index` `0.1.0`), and all living docs (`README.md`, `wiki/*.md`, `implementation_plan.md`) while keeping `Proof of Concept (POC)` status and adding 3 automated SEO/hygiene tests (`82/82` total).
- [x] **[Minor] Graceful Quota Fallback & Production Server Readiness** — Added resilient zero-quota `4/6` Scorecard fallback (`POST /api/maps/evaluate-location` + `POST /api/maps/resolve-listing` free-geocoder fallback, `mapsWalkabilityUnavailable` `S4` handling, calm amber Evaluate retry banner, and inline `PlaceSearchInput` zero-quota search) alongside production server readiness (`GET /api/health` JSON readiness endpoint, JSON `404` catch-all for `/api/*`, explicit `.ts` relative server imports for native Node 22 `npm start`, `dist/` cache-control headers, and `SIGTERM`/`SIGINT` graceful shutdown) plus 4 automated regression tests (`79/79` total).
- [x] **[Minor] Public Launch Trust, Methodology & Privacy Sheet** — Shipped a responsive 3-tab `TrustMethodologySheet` (`Methodology`, `Data Sources`, `Privacy & Data`) backed by `src/lib/trustManifest.ts` with independent per-tab scroll state, wired the header `Info` trigger, tab-switch auto-dismissal, and hardware Back support in `src/App.tsx`, added inline two-step **Clear Local Device Data** and paginated Firestore `deleteAllUserCloudData` controls in `src/lib/firebase.ts`, and added 3 automated hygiene tests (`75/75` total).
- [x] **[Major] Application Security Hardening — Phases 1–3 (Core Fixes, Regression Tests & Docs Sync)** — Completed the `2026-12-31` security assessment (`audit_2026-12-31_application_security.md`), remediated all 5 code-level findings (`isSafeHttpUrl` across server/client, per-user scoped Firestore `/evaluations` IDs in `src/lib/firebaseDocId.ts`, per-IP API rate limiting + same-origin cache checks + bounded caches + own-property lookups, 256 KB JSON/coordinate/placeId/prompt bounds, HTTP security headers + safe 500 errors + log redaction), added 5 automated security regression tests (`72/72` total), and synced `security_spec.md`, `/wiki/Setup-and-Security.md`, and `test_proposal.md`.
- [x] **[Major] Map Explorer Coverage, Marker De-Cluttering & UX Overhaul** — Replaced the overloaded 13-type single `places:searchNearby` query with 5 category-isolated parallel queries (adding `train_station` for PNR stations and separating 2 km hospitals from restaurants) plus a spatially diverse per-category balancer (`selectBalancedNearbyPlaces`, up to 42 pins); overhauled `MapExplorer` with auto-fit 1 km camera bounds, symmetric `Recenter` button, zoom-aware clustering with unit-pin clearance and a multi-place picker sheet, universal Lucide marker icons inside `44×44px` tap targets, a built-in color-dot + live-count filter legend, inline `1 km · ~15m walk` ring label, optional 2 km hospital ring, and `clickableIcons={false}`.
- [x] **[Minor] Discover Complete-State Sync, Zero-Quota Reopen & Barangay Hygiene** — Added 15-minute TTL `sessionStorage` sync (`livable_session_complete_evals_v1`, max 25 entries) so recently evaluated unsaved units stay `Complete · 6/6` on Discover across page reloads; routed `View Scorecard` clicks on already-complete (`6/6`) Discover cards directly into Evaluate with zero API calls when Target Work CBD is unchanged; cached `POST /api/maps/resolve-listing`; rejected Google Places stub sublocality tokens (`Brgy`, `District I`, etc.); and expanded Makati/NCR canonical city-token matching.
- [x] **[Major] App-Wide UI/UX Consistency & Quality Overhaul** — Fixed `S4` Water display mismatch, FilipinoHomes embedded `sqm` extraction, Saved empty-state compare counts, benchmark save provenance & clean notes, modal auto-dismissal on tab switch, and Hospital/Clinic fallback counts; unified the 4-tier score scale (`Strong`/`Good`/`Fair`/`Weak`), 6-pillar weight palette, `₱` currency, `Saved` terminology, and `>=44px` touch targets; upgraded responsive layouts across Mobile (`390×844`), Tablet (`768×1024` / `1024×768`), and Desktop (`1280×800`).
- [x] **[Minor] Discover Ranking Stability, DotProperty Location Hygiene & Card Polish** — Kept `Complete (6/6)` cards always live-sorted, cleaned DotProperty NCR city/title parsing, unified `₱` currency across Discover, and surfaced quiet inline alerts for severe `<40` pillar red flags.
- [x] **[Minor] Hazard News Accuracy, Source Hygiene & S3 Sheet Polish** — Added 3-stage deterministic PH news verification gates (`HAZARD_FILTER_VERSION = 2`), eliminated mid-word citation truncation, and replaced misleading `"Using verified data"` copy with honest provenance labels.
- [x] **[Major] Progressive Discover Livability Preview** — Fixed per-listing Metro Manila barangay medians, recalibrated `S1` to an asymptotic log-ratio curve anchored at `75`, added zero-quota progressive 4-of-6 building previews with 30-day non-Google caching, split-flap score animations, and aligned 6-column `PillarCoverageStrip`.
- [x] **[Major] Zero-Search-Quota Portal & Combined Deep Verify Architecture** — Added Hoppler & FilipinoHomes alongside Rent.ph & DotProperty as 4 default zero-block feeds, upgraded cross-portal duplicate consolidation, moved WAF-blocked portals to opt-in Browse & Paste, and combined Open-Meteo Elevation, OSM Overpass, and PH News RSS in Deep Verify.
- [x] **[Minor] Pillar Detail Sheet UI/UX Refinement** — Above-the-fold controls across `S1`–`S6`, Score Impact Strip, stepped risk bar gauges, single-line inline-unit inputs, zero-state Evaluate launch, and conditional `"Reset my edits"` action.
- [x] **[Major] Direct Hazard & ISP Intelligence Pipeline** — Deterministic PHIVOLCS West Valley Fault distance, UP NOAH flood baselines, Google News PH RSS, `txtfire.net`, Condo Fiber Registry, and opt-in Deep Web Verify.
- [x] **[Major] Six-Pillar Livability Index, Sakay.ph GTFS Route Coverage & Fire Risk** — Separated `S6` Digital Connectivity, integrated Sakay.ph GTFS route coverage in `S2`, added fire risk + ocular sprinkler/alley adjustments in `S3`, and upgraded `S4` to a 7-anchor 100-pt rubric.
- [x] **[Major] Rental Listing Discovery** — Area-first Metro Manila search, multi-portal adapters, messy listing paste parser with automatic PII redaction, split-TTL market cache, and instant zero-API-cost `S1` previews.
- [x] **[Major] Shareable Scorecard Summary** — Branded 2x-DPI PNG cards and structured chat summaries for Viber/Messenger/WhatsApp with opt-in PII-redacted notes and native Web Share.
- [x] **[Major] Mobile Portrait Compare & Story Mode Deck** — Zero-horizontal-scroll portrait comparison and 9-slide swipeable Story Mode recap with persistent view switcher.
- [x] **[Minor] Installable PWA, Tab State Preservation & Nested Page Transitions** — Custom logo/icons, preserved tab state and scroll offsets, hardware Back support, and synchronized directional push/pop transitions.
- [x] **[Minor] Discovery Highlights Carousel** — Compact auto-advancing, swipeable zero-state carousel in Discover with pause-on-hover.

---

## Release 1.0 Launch Scope (Must-Have Before Public Launch)

Disciplined release cut designed to ship a rock-solid, trustworthy public launch without destabilizing the calibrated 6-pillar scoring engine.

### Track A — Launch-Blocking Engineering, Trust & Production Polish *(Code)*
- [x] **[Minor] Public Launch Trust, Methodology & Privacy Sheet** *(Completed `2027-01-02` — Plan: `minor_public_launch_trust_methodology_and_privacy_sheet.md`)*
  - Added an accessible in-app **Methodology, Data Sources & Privacy** sheet (reachable via the header `Info` button across all viewports) presenting:
    1. Plain-language 6-pillar (`S1`–`S6`) methodology summary and score-tier legend.
    2. Transparent attribution for all external datasets (PHIVOLCS, UP NOAH, Sakay.ph GTFS, Open-Meteo, OpenStreetMap, Google Maps Platform, and Philippine rental portals).
    3. Clear decision-support disclaimer (*"Estimates aid rental research — always verify lease terms and inspect units in person"*).
    4. Concise privacy summary (what stays on-device vs. synced to Firestore) plus inline two-step **Clear Local Device Data** and **Delete All My Cloud Data** controls.
- [x] **[Minor] Graceful Quota Fallback & Production Server Readiness** *(Completed `2027-01-02` — Plan: `minor_graceful_quota_fallback_and_production_readiness.md`)*
  - Degraded Google Maps Platform `429`/quota and outage failures cleanly into a live **Zero-Quota 4/6 Scorecard + Manual Ocular Audit** mode (`S1`, `S2` Sakay.ph routes, `S3` PHIVOLCS/NOAH/News, `S6` Condo Fiber) with a calm retry banner and inline zero-quota search fallback instead of dead-ending renters.
  - Added JSON `GET /api/health`, JSON `404` catch-all for `/api/*`, explicit `.ts` server imports for native `NODE_ENV=production npm start` (`node server.ts`), production `dist/` `Cache-Control` headers, and clean `SIGTERM`/`SIGINT` shutdown.
- [x] **[Minor] Brand, SEO, Social Share Metadata & Living Docs Alignment** *(Completed `2027-01-02` — Plan: `minor_brand_seo_social_share_and_living_docs.md`)*
  - Aligned `index.html`, PWA manifest, OpenGraph/Twitter tags, dynamic canonical URLs, `WebApplication` JSON-LD, `/robots.txt`, and `package.json` (`unit-livable-index` `0.1.0`) around **UN?T** (brand) + **Livable Index** (scoring) with a crisp `1200×630` `/og-preview.png` card.
  - Synced `README.md`, `implementation_plan.md`, and `/wiki/*.md` (fixing stale `67`/`72` counts and legacy 5-pillar / 8-slide references while retaining `Proof of Concept` status).

### Track B — Signature Launch Feature *(High-ROI Renter Value, Zero Scoring Risk)*
- [ ] **[Major] True Monthly Cost Calculator ("All-In Rent")** *(Kept & Expanded — Absorbs Opt-In Parking Cost)*
  - Expandable All-In Monthly Budget panel inside Evaluate and Compare capturing **Association Dues** (`Included` vs. `Monthly Dues ₱`) and optional **Parking Slot** (`No vehicle` vs. `Monthly Parking ₱`), with a clear toggle in `S1` between **Sticker Rent** and **All-In Rent** so renters see the true monthly outlay without penalizing car-free users.

### Track C — Release Gate & Manual Cloud Cutover *(Ops & QA)*
- [ ] **[Minor] Pre-Launch Final QA & 3-Device Smoke Verification** *(NEW — Release Gate)*
  - Execute a final pre-launch smoke crawl across Mobile (`390×844`), Tablet (`768×1024` / `1024×768`), and Desktop (`1280×800`) verifying Guest Mode, Google Sign-In + Cloud Sync + Delete, Discover → Evaluate → Map → Saved → Compare → Share, PWA installability, and clean `npm test` + `npm run lint` + `npm run build`.
- [ ] **[Major] Application Security Hardening — Phase 4 (Manual Pre-Launch Cloud Checklist)** *(Plan: `major_application_security_hardening.md`)*
  - Before opening to public traffic: provision separate restricted `VITE_GOOGLE_MAPS_API_KEY` (HTTP referrers, Maps JS only) and server-only `GOOGLE_MAPS_API_KEY` (Places New + Routes), restrict the Firebase web API key in Google Cloud Console, review `firestore.rules`, set daily API quotas & billing alerts (`50%`, `80%`, `100%`), and evaluate Firebase App Check.

---

## Fast-Follow Enhancements (Post-Launch Wave 1)

High-value renter features intentionally deferred past initial launch to protect release velocity and keep the first release lean.

- [ ] **[Minor] Lightweight Guided Ocular Visit Checklist (No Photos)** *(Re-scoped from Guided Ocular + Photo Notes)*
  - Focused 15-minute condo viewing mode launched from Evaluate (water pressure, indoor 5G signal, elevator peak wait, hallway noise, sub-metering, sprinkler/exit check) mapping taps directly into existing `S3`/`S5`/`S6` `[Field-verified]` overrides without introducing binary photo storage complexity.
- [ ] **[Minor] Lease Negotiation & Red-Flag Brief** *(Kept)*
  - Generates a tailored, shareable broker question & lease checklist (PDC rules, deposit return terms, aircon maintenance, pet/visitor policies) automatically derived from a unit's weakest pillars and ocular overrides.
- [ ] **[Minor] Lease Terms & Cash-Out Friction Badges (Non-Scoring)** *(Realtor Metric #8 — Promoted to Wave 1)*
  - Structured informational deal badges on Evaluate and Compare for upfront cash-out (`2+1` / `2+2`), PDC vs. bank transfer requirements, pet-friendly policy, and minimum lease lock-in (`6` vs. `12` months).
- [ ] **[Minor] Shareable Scorecard Deep Links & Local JSON Backup** *(NEW)*
  - Encode lightweight shareable comparison/evaluation links (or one-tap JSON shortlist export/import for guest users who prefer not to sign in).

---

## Scoring & Intelligence Expansion (Post-Launch Wave 2)

Requires deliberate scoring calibration, updated unit tests, and living spec updates (`livability_index_calculation.md`) — bundled together rather than shipped piecemeal.

- [ ] **[Major] Building Resilience & Ocular Scoring Batch** *(Consolidated from Realtor Metrics #2, #3, #4, #5 & #7)*
  - Single cohesive calibration update introducing:
    - **Backup Power & Water Supply Resilience (`S3`)**: Optional ocular/building tiers (`100% Unit Generator`, `Common-Area Only`, `None`) + dual cistern/overhead water tank check.
    - **Elevator Congestion & Peak Wait (`S5` / Ocular)**: Dedicated review sentiment extraction for elevator breakdowns paired with ocular wait tags (`< 1 min`, `1–3 min`, `> 3 min`).
    - **Developer & PMO Track Record (`S5`)**: PMO responsiveness red-flag tracking (leaks, pests, parcel receiving, security discipline).
    - **Unit Orientation ("Afternoon Sun / *Hapon Araw*") & Acoustic Exposure (`S4` / Ocular)**: Quick East/West/Interior/Highway tags.
    - **Security Posture & Street Lighting (`S3`)**: Ocular access-control tier (`24/7 Guard + RFID`, `Gated / Basic Guard`, `Open Walk-Up / Dim Street`).
- [ ] **[Major] Saved Area Watchlist, Price-Drop Alerts & Ocular Photo Notes** *(Deferred — Requires Cloud Storage / Background Jobs)*
  - Pin favorite barangays/buildings in Discover with verified recurring price-drop alerts (backed by persistent cloud storage/scheduled jobs) and optional compressed ocular viewing photos (backed by Firebase Storage with per-user security rules).

---

## Future Explorations

- [ ] **[Minor] Commute Multi-Stop & Partner Split Mode**
  - Select a secondary target CBD in Evaluate so `S2` computes combined/balanced rush-hour Traffic Tax for couples or roommates commuting to two different business districts.

---

## Roadmap Re-Evaluation Log (`2027-01-02`)

| Item | Previous Placement | New Placement | Team Rationale |
| :--- | :--- | :--- | :--- |
| **Trust, Methodology & Privacy Sheet** | *Missing* | **Release 1.0 (Must-Have)** | Public renters need transparent PH data attribution, disclaimers, and a "Delete My Cloud Data" control before launch. |
| **Graceful Quota Fallback & Prod Server Check** | *Missing* | **Release 1.0 (Must-Have)** | Prevents Google Maps `429` or portal hiccups from feeling like hard outages during public traffic. |
| **Brand, SEO, OG Image & Docs Alignment** | *Missing* | **Release 1.0 (Must-Have)** | Resolves `UN?T` vs. `Livable Index` metadata drift, adds social preview cards, and removes stale POC copy. |
| **Pre-Launch Final QA Smoke Gate** | *Missing* | **Release 1.0 (Release Gate)** | Structured final 3-device verification before tagging release. |
| **Security Hardening — Phase 4** | High Priority | **Release 1.0 (Release Gate)** | Non-negotiable cloud key restriction, quota, and billing safety gate before public launch. |
| **True Monthly Cost ("All-In Rent")** | High Priority | **Release 1.0 (Signature Feature)** | Highest practical value for Metro Manila renters; absorbs *Opt-In Parking (#6)* cleanly into one toggle. |
| **Guided Ocular Checklist & Photo Notes** | High Priority | **Split: Checklist → Wave 1; Photos → Wave 2** | Existing `PillarDetailSheet` already supports ocular overrides; removing photo storage eliminates Firebase Storage scope risk for launch. |
| **Realtor Metrics #2, #3, #4, #5, #7** | 5 separate tickets | **Consolidated → Wave 2 Batch** | Avoids destabilizing calibrated 6-pillar math right before launch; ships together as one tested calibration release. |
| **Realtor Metric #8 (Lease Terms Badges)** | Deferred Batch | **Promoted → Wave 1** | Zero scoring impact; high practical clarity for renters comparing deal terms. |
| **Saved Area Watchlist & Price-Drop Alerts** | Medium Priority | **Deferred → Wave 2** | Needs persistent cloud history + scheduled background jobs beyond current single-instance `.cache/` architecture. |
