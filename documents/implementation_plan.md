# Master Implementation Plan

## 1. Product Overview
**UN?T** is a mobile-first Metro Manila rental discovery, livability evaluation, and side-by-side comparison Progressive Web App (PWA) powered by the **Livable Index** — scoring condos, apartments, and residences across **six transparent, weighted pillars (`S1`–`S6`, 0–100 scale)** tailored to each renter's lifestyle persona.

## 2. Core Architecture
- **Frontend**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`src/`).
- **Backend Proxy & Production Server**: Express (`server.ts`, native Node 22 ESM compatible) running alongside Vite dev middlewares or serving `dist/` with strict static `Cache-Control` headers, `GET /api/health` readiness checks, JSON `404` handling for `/api/*`, per-IP rate limiting, baseline HTTP security headers, and graceful `SIGTERM`/`SIGINT` shutdown (`server/listingAdapters.ts`, `server/marketStore.ts`, `server/previewEngine.ts`, `server/transitStore.ts`, `server/hazardIntelligence.ts`).
- **Maps, Routing & Graceful Quota Fallback**: `@vis.gl/react-google-maps` + Google Maps Places (5 category-isolated parallel queries + `selectBalancedNearbyPlaces`) & Routes APIs (live rush-hour vs. off-peak commute Traffic Tax and `Walk to Transit` polylines), degrading gracefully into a live **Zero-Quota 4/6 Scorecard + Manual Ocular Audit** mode with free-geocoder search whenever Google Maps hits temporary quota limits (`429`).
- **Direct PH Hazard, Transit & Fiber Intelligence**: Deterministic PHIVOLCS West Valley Fault proximity, UP NOAH flood susceptibility baselines, Sakay.ph GTFS spatial transit route coverage, 3-stage filtered PH News RSS + `txtfire.net` fire archive, Metro Manila Condo Fiber Registry, plus opt-in Deep Spatial Verify (Open-Meteo Elevation, OSM Overpass) and Gemini API (`@google/genai`) structured synthesis.
- **Persistence & Sync**: Firebase Authentication (Google Sign-In) + Cloud Firestore (`src/lib/firebase.ts`, user-scoped `src/lib/firebaseDocId.ts`, `firestore.rules`) with seamless `localStorage` fallback for guest sessions and self-service **Clear Local Device Data** / **Delete All My Cloud Data** controls.
- **Installable PWA & SEO**: `vite-plugin-pwa` with custom **UN?T** branding (`public/assets/aistudio/LOGO_1b0e8e4c.webp`), PNG icons (`192x192`, `512x512`, maskable, `apple-touch-icon`), `1200×630` OpenGraph/Twitter social card (`/og-preview.png`), `WebApplication` JSON-LD structured data, dynamic canonical URLs, and offline indicator.

## 3. Navigation, State Preservation & Motion Standard
- **Root Tabs**: `Discover`, `Evaluate`, `Map`, and `Saved` (mobile fixed bottom nav; Tablet & Desktop top text nav at `>=768px` also includes direct `Compare`).
- **Kept-Alive Tab State**: Visited tabs remain mounted via lazy activation (`visitedTabs`) and preserve per-tab scroll offsets (`tabScrollRef` + synchronous `useLayoutEffect` restoration) and Map/StoryDeck viewport positions.
- **Contextual Back Navigation**: Root peer switches never show a Back button. Nested drill-downs (`Saved → Compare`, `Compare → Evaluate`, `Saved → Evaluate`, `Discover → Score`, `Map → Pin Evaluate`) push onto `tabHistory` and reveal the mobile contextual Back button (`← Saved`, `← Compare`, etc.) plus browser/hardware `popstate` support.
- **Standardized Nested Page Transitions**:
  - **Push (entering a nested screen)**: Incoming page glides right-to-left (`28px → 0`, `280ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) in lockstep with a staggered header swap (logo exits left `150ms`, Back enters from right `280ms`).
  - **Pop (returning from a nested screen)**: Previous screen glides left-to-right (`-24px → 0`, `260ms`) while Back exits right and the header logo returns from the left.
  - **Root Tab Switch**: Crisp `160ms` subtle vertical fade (`4px → 0`) to distinguish peer switches from nested navigation.
  - **Portal Safety**: Floating modals and install prompts (`PWAInstallButton`) portal to `document.body` so sticky header `backdrop-blur` or page transforms never clip fixed overlays.

## 4. Key UI Modules
- `DiscoverView.tsx`, `DiscoveryHighlightsCarousel.tsx` & `PasteListingSheet.tsx` — Zero-quota area discovery feed, progressive `4/6` → `6/6` previews, and messy listing paste parser with PII redaction.
- `ScoreGauge.tsx`, `PlaceSearchInput.tsx`, `PillarDetailSheet.tsx`, `CustomWeightsSheet.tsx` — 6-pillar Livable Index workspace, inline zero-quota search fallback, and `[Field-verified]` ocular audit controls.
- `MapExplorer.tsx` — Interactive Metro Manila `1 km` / `2 km` map with balanced pins, zoom-aware clustering, category legend, tap-to-pin evaluation, and `Walk to Transit` routing.
- `CompareView.tsx` & `CompareStoryDeck.tsx` — Zero-horizontal-scroll mobile portrait comparison, desktop matrix, and **9-slide** swipeable Story Mode recap deck with header `Matrix | Story Mode` switcher.
- `ShareScorecardSheet.tsx` & `src/lib/shareScorecard.ts` — One-tap 2x-DPI PNG scorecard & formatted chat text sharing.
- `TrustMethodologySheet.tsx` & `src/lib/trustManifest.ts` — Accessible 3-tab Methodology, Data Sources & Disclaimer, and Privacy & My Data sheet with independent per-tab scroll state.

## 5. Project Rules & Documentation
All standing workflow rules, artifact naming standards, mandatory post-feature simulated app crawls, and `/documents` sync rules are maintained in **Project Rules** (`documents/project_rules.md`).
