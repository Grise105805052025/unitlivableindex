# Product Roadmap Proposals

This document serves as our living to-do list moving forward. Before implementing any item below, we create a dedicated feature plan artifact using `[Major] <Name of Feature>` or `[Minor] <Name of Feature>`.

## Completed
- [x] **[Major] App-Wide UI/UX Consistency & Quality Overhaul** — Fixed `S4` Water display mismatch, FilipinoHomes embedded `sqm` extraction, Saved empty-state compare counts, benchmark save provenance & clean notes, modal auto-dismissal on tab switch, and Hospital/Clinic fallback counts; unified the 4-tier score scale (`Strong`/`Good`/`Fair`/`Weak`), 6-pillar weight palette, `₱` currency, `Saved` terminology, and `>=44px` touch targets; upgraded responsive layouts across Mobile (`390×844`), Tablet (`768×1024` / `1024×768` 5-tab top nav & 2×2 Evaluate form), and Desktop (`1280×800`), including expanded mobile map height, auto-collapsing Evaluate inputs, separated Saved & Benchmarks sections, and the Compare header `Matrix | Story Mode` switcher.
- [x] **[Minor] Discover Ranking Stability, DotProperty Location Hygiene & Card Polish** — Kept `Complete (6/6)` cards always live-sorted (restricting anti-jump scroll pins strictly to background-hydrating `Estimated` cards with a visible sticky re-sort pill), extracted actual NCR cities (`Taguig`, `Pasay`, etc.) and stripped fused city suffixes / dangling commas / `"for Sale or Rent"` noise on DotProperty broad searches and cached records, unified `₱` currency across Discover, and calmed `Complete` card borders while surfacing quiet inline alerts for severe `<40` pillar red flags.
- [x] **[Minor] Hazard News Accuracy, Source Hygiene & S3 Sheet Polish** — Added 3-stage deterministic PH news verification gates (lifestyle/corporate blocklist, strict incident regexes, barangay/city geographic checks) with cache version `HAZARD_FILTER_VERSION = 2`, eliminated mid-word citation truncation and Chromium native scrollbar arrows, added top scroll-fade cues and inline penalty attribution notes, and replaced misleading `"Using verified data"` copy with honest provenance labels.
- [x] **[Major] Progressive Discover Livability Preview** — Fixed per-listing Metro Manila barangay medians so outer-area listings never compare against an unrelated Target Work CBD, recalibrated `S1` across Evaluate & Discover to an asymptotic log-ratio curve anchored at **`75`** for exact area median (with calm teal `Fair` tier accents), added zero-quota progressive 4-of-6 building previews (`S1` Value + `S2` Sakay GTFS + `S3` PHIVOLCS/UP NOAH/Open-Meteo Elevation/PH RSS + `S6` Fiber) via `POST /api/listings/previews` with 30-day non-Google caching, added Evaluate cache write-back (`POST /api/listings/sync-preview-cache`), implemented visible-card split-flap digit animations (`FlipScoreBadge`) with an aligned 6-column stacked `S1`–`S6` bar/score strip (`PillarCoverageStrip`), distinct **Estimating**, **Estimated (`4/6`)**, and **Complete (`6/6`)** card states, and **Complete-first** default sorting (`Highest Score`) with hairline section separation and scroll anti-jump safeguard.
- [x] **[Major] Zero-Search-Quota Portal & Combined Deep Verify Architecture** — Eliminated all default Gemini Search grounding quota usage by adding **Hoppler** and **FilipinoHomes** alongside **Rent.ph** and **DotProperty** as the 4 default zero-block direct feeds, upgrading cross-portal duplicate consolidation (developer-prefix normalization, `±2 sqm` & `±8%` rent matching, lowest-rent retention, and multi-portal badges), moving WAF-blocked portals (**Lamudi**, **Rentpad**, **Carousell**) to opt-in with optional free-tier `BRAVE_SEARCH_API_KEY` support and client-browser **Browse & Paste** links, and upgrading **Deep Verify** (`S3`/`S6`) to combine always-free **Open-Meteo Elevation** micro-basin analysis, **OSM Overpass** waterway/fire-station/road checks, and building-level **PH News RSS** with opportunistic Gemini Search grounding.
- [x] **[Minor] Pillar Detail Sheet UI/UX Refinement** — Reordered all six pillar detail sheets (`S1`–`S6`) so primary controls appear immediately above the fold, replaced the top raw-math card with a compact visual Score Impact Strip and expandable formula disclosure, upgraded risk & tier pickers (`S3`/`S4`/`S6`) to sleek Interactive Stepped Risk Bar gauges with `Unknown` first and inline `Auto`/`Edited` provenance cues, enforced single-line form labels with inline units and horizontal steppers, updated Evaluate so Quick-Start Benchmarks start with no selection and a clean zero-state prompt, locked background scroll and hid scrollbar arrows to eliminate double scrollbars, replaced developer jargon with plain consumer copy, flipped the exclusion toggle into an *"Include in overall score"* switch, and replaced *"Reset Verified Data"* with a conditional *"Reset my edits"* footer action.
- [x] **[Major] Direct Hazard & ISP Intelligence Pipeline** — Zero-Search-quota backend hazard & fiber engine combining deterministic PHIVOLCS West Valley Fault polyline distance, curated Metro Manila UP NOAH barangay flood index, live Google News PH RSS (fire, flood, outages, construction), historical `txtfire.net` archive logs, Google Reviews + Condo Fiber Registry (`S6`), plain Gemini JSON synthesis, and an opt-in **Deep Web Verify** button.
- [x] **[Major] Six-Pillar Livability Index, Sakay.ph GTFS Route Coverage & Fire Risk** — Separated Digital Connectivity (`S6`) into a dedicated minor pillar with shifted persona weights, integrated zero-cost Sakay.ph GTFS spatial route coverage (`tRoutes`) in `S2`, added `txtfire.net` + PH news fire risk and ocular sprinkler/alley adjustments in `S3`, and upgraded `S4` to a 7-anchor 100-pt rubric (Grocery, 24/7 Convenience, Pharmacy, Hospital/Clinic, Water Station, Laundry, Gym) across Scorecard, Map, Compare, 9-slide Story Mode, and Shareable PNG/Text cards.
- [x] **[Major] Rental Listing Discovery** — Area-first Metro Manila search, multi-portal adapters, messy listing paste parser with automatic PII redaction, split-TTL market cache, and instant zero-API-cost S1 Value Previews.
- [x] **[Major] Shareable Scorecard Summary** — Branded 2x-DPI PNG cards and structured chat summaries for Viber/Messenger/WhatsApp with opt-in PII-redacted notes and native Web Share.
- [x] **[Major] Mobile Portrait Compare & Story Mode Deck** — Zero-horizontal-scroll portrait comparison and a 9-slide swipeable category-by-category Story Mode recap with persistent view toggle.
- [x] **[Minor] Installable PWA, Tab State Preservation & Nested Page Transitions** — Custom logo/icons, preserved tab state and scroll offsets, hardware Back support, and synchronized directional push/pop transitions.
- [x] **[Minor] Discovery Highlights Carousel** — Compact auto-advancing, swipeable zero-state carousel in Discover with hover highlight and pause-on-hover.

---

## To-Do List (Prioritized Backlog)

### High Priority
- [ ] **[Major] Guided Ocular Visit Checklist & Photo Notes**
  - Nested ocular mode launched from Evaluate to guide 15-minute condo viewings (water pressure, indoor cell signal, elevator wait time, hallway noise, sub-metering), store compressed photo reminders, and map findings directly into S3/S5/S6 field overrides.
- [ ] **[Major] True Monthly Cost Calculator ("All-In Rent")** *(Realtor Metric #1)*
  - Expandable All-In Monthly Budget breakdown inside Evaluate and Compare incorporating condo association dues (`Dues Included?` + `Monthly Assoc Dues PHP`), parking slot fees, fiber internet, utility estimates, and daily commute cost, with an S1 toggle between *Sticker Rent* and *True Monthly Cost*.

### Medium Priority
- [ ] **[Minor] Lease Negotiation & Red-Flag Brief**
  - Generate a tailored, shareable broker question & lease checklist (PDC rules, deposit return terms, aircon maintenance, pet/visitor policies) automatically derived from the unit's weakest pillars and ocular overrides.
- [ ] **[Major] Saved Area Watchlist & Price-Drop Alerts**
  - Pin favorite barangays/buildings in Discover and surface price-drop badges powered by `marketStore.ts` `dedupeKey` price history.

### Deferred Realtor-Proposed Livability Metrics (Next Scoring Batch)
- [ ] **[Minor] Backup Power & Water Supply Resilience (`S3`)** *(Realtor Metric #2)*
  - Optional ocular/building resilience tiers (`Full 100% Unit Backup Generator` `+5`, `Common-Area Only` `0`, `No Backup Power` `-10`) plus dual cistern/overhead water tank check for Metro Manila brownouts and Maynilad/Manila Water rotational interruptions.
- [ ] **[Minor] Elevator Congestion & Peak Wait Indicator (`S5` / Ocular)** *(Realtor Metric #3)*
  - Dedicated Gemini sentiment extraction for elevator wait/breakdown complaints paired with an ocular peak-wait tag (`< 1 min`, `1–3 min`, `> 3 min`).
- [ ] **[Minor] Developer & PMO Track Record (`S5`)** *(Realtor Metric #4)*
  - Surface a dedicated PMO/Admin responsiveness red-flag rate (leaks, pest control, parcel receiving, security discipline) alongside general Google review ratings.
- [ ] **[Minor] Unit Orientation ("Afternoon Sun / *Hapon Araw*") & Acoustic Exposure (`S4` / Ocular)** *(Realtor Metric #5)*
  - Quick ocular tags (`Morning Sun / East`, `Afternoon Sun / West`, `Quiet Interior`, `Faces Highway / Active Construction`) with an estimated cooling/comfort warning badge.
- [ ] **[Minor] Opt-In Parking Availability & Rates (`S2`)** *(Realtor Metric #6)*
  - Activated only when a renter toggles *"I have a car / motorcycle"* so car-free renters are never penalized while car owners can factor slot availability and `₱5,000–₱8,000/mo` parking costs.
- [ ] **[Minor] Security Posture & Street Lighting (`S3`)** *(Realtor Metric #7)*
  - Pair the 24/7 store proxy with an ocular access-control tier (`24/7 Guard + RFID Lobby`, `Gated / Basic Guard`, `Open Walk-Up / Dim Street`).
- [ ] **[Minor] Lease Terms & Cash-Out Friction Badges (Non-Scoring)** *(Realtor Metric #8)*
  - Structured informational deal badges on Evaluate and Compare for upfront cash-out (`2+1` / `2+2`), PDC vs. bank transfer requirements, pet-friendly policy, and minimum lease lock-in (`6` vs. `12` months).

### Differentiators & Future Explorations
- [ ] **[Minor] Commute Multi-Stop & Partner Split Mode**
  - Select a secondary target CBD in Evaluate so S2 computes combined/balanced rush-hour Traffic Tax for couples or roommates commuting to two different business districts.
