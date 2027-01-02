# [Major] Rental Listing Discovery

> **Status: Implemented** — Area-first Discover launchpad, multi-portal adapters, messy listing paste parser with automatic PII redaction, split-TTL market store, and instant zero-API-cost `S1` previews are live in production (expanded to 6-pillar scoring and 4 zero-quota PH portals).

## 1. Objective
Give Metro Manila renters a fast, low-cost discovery launchpad (`Discover` tab) where they can browse curated/aggregated rental listings by area and budget, paste messy listings from Facebook Marketplace or Viber groups, preview immediate **S1 Value for Money** verdicts at zero Maps/LLM API cost, and promote any candidate into a full 5-pillar livability audit.

## 2. Architecture & Data Flow
1. **Discovery Feed (`src/components/DiscoverView.tsx` + `server/listingAdapters.ts`)**:
   - Supports area autocomplete (`AreaAutocompleteInput.tsx`), target CBD selection, rent ceiling, and bedroom/unit type filtering.
   - Aggregates normalized rental listings across supported Philippine portals (Lamudi, RentPad, DotProperty, Carousell, Facebook Marketplace paste imports).
   - Cross-portal deduplication matches normalized building/barangay keys within a 6% rent tolerance (`src/lib/listings.ts`).
2. **Messy Listing Paste Parser (`src/components/PasteListingSheet.tsx` + `src/lib/listings.ts`)**:
   - Extracts building name, barangay, monthly rent (including shorthand `"18.5k/mo"` notation), floor area (sqm), bedrooms/studio type, and safe `http://`/`https://` URLs (rejecting `javascript:` / `data:` payloads).
   - **Automatic PII Redaction**: Strips Philippine mobile numbers (`09xx`, `+639xx`), Metro Manila landlines, email addresses, and broker handles before storing or sharing.
3. **Instant Zero-API-Cost S1 Value Preview**:
   - Computes instant PHP/sqm against the barangay median (`computeValuePreview`) so renters can filter out overpriced listings before spending live Google Maps or Gemini quota.
4. **Split-TTL Market Store (`server/marketStore.ts`)**:
   - **Discovery Feed Cache (48h TTL)**: Tracks `dedupeKey` across refreshes to detect price drops.
   - **Barangay Rent Medians**: Guarded by sample-size tiers (`baseline` <3, `preliminary` 3–7, `verified` >=8), rejecting statistical outliers and non-unit bedspaces. Updated via validated `POST /api/listings/record-observation`.
   - **Non-Maps Hazard Cache (30d TTL)**: Caches flood/fault/ISP profiles without ever storing restricted Google Maps Places or Routes payloads on disk.
5. **One-Tap Promotion to Evaluate**:
   - Tapping **Score Livability** on any listing resolves its verified Metro Manila building coordinates via `POST /api/maps/resolve-listing`, pushes `Evaluate` onto `tabHistory` (revealing the mobile `← Discover` Back button with directional slide-in transition), and runs live commute, walkability, and hazard scoring.
