# Product Roadmap Proposals

This document serves as our living to-do list moving forward. Before implementing any item below, we create a dedicated feature plan artifact using `[Major] <Name of Feature>` or `[Minor] <Name of Feature>`.

## Completed
- [x] **[Major] Rental Listing Discovery** — Area-first Metro Manila search, multi-portal adapters, messy listing paste parser with automatic PII redaction, split-TTL market cache, and instant zero-API-cost S1 Value Previews.
- [x] **[Major] Shareable Scorecard Summary** — Branded 2x-DPI PNG cards and structured chat summaries for Viber/Messenger/WhatsApp with opt-in PII-redacted notes and native Web Share.
- [x] **[Major] Mobile Portrait Compare & Story Mode Deck** — Zero-horizontal-scroll portrait comparison and an 8-slide swipeable category-by-category Story Mode recap with persistent view toggle.
- [x] **[Minor] Installable PWA, Tab State Preservation & Nested Page Transitions** — Custom logo/icons, preserved tab state and scroll offsets, hardware Back support, and synchronized directional push/pop transitions.
- [x] **[Minor] Discovery Highlights Carousel** — Compact auto-advancing, swipeable zero-state carousel in Discover with hover highlight and pause-on-hover.

---

## To-Do List (Prioritized Backlog)

### High Priority
- [ ] **[Major] Guided Ocular Visit Checklist & Photo Notes**
  - Nested ocular mode launched from Evaluate to guide 15-minute condo viewings (water pressure, indoor cell signal, elevator wait time, hallway noise, sub-metering), store compressed photo reminders, and map findings directly into S3/S5 field overrides.
- [ ] **[Major] True Monthly Cost Calculator ("All-In Rent")**
  - Expandable All-In Monthly Budget breakdown inside Evaluate and Compare incorporating association dues, parking slot fees, fiber internet, utility estimates, and daily commute cost, with an S1 toggle between *Sticker Rent* and *True Monthly Cost*.

### Medium Priority
- [ ] **[Minor] Lease Negotiation & Red-Flag Brief**
  - Generate a tailored, shareable broker question & lease checklist (PDC rules, deposit return terms, aircon maintenance, pet/visitor policies) automatically derived from the unit's weakest pillars and ocular overrides.
- [ ] **[Major] Saved Area Watchlist & Price-Drop Alerts**
  - Pin favorite barangays/buildings in Discover and surface price-drop badges powered by `marketStore.ts` `dedupeKey` price history.

### Differentiators & Future Explorations
- [ ] **[Minor] Commute Multi-Stop & Partner Split Mode**
  - Select a secondary target CBD in Evaluate so S2 computes combined/balanced rush-hour Traffic Tax for couples or roommates commuting to two different business districts.
