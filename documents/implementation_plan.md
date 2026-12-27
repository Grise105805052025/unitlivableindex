# Master Implementation Plan

## 1. Product Overview
A mobile-first Metro Manila rental discovery, livability evaluation, and side-by-side comparison Progressive Web App (PWA) that scores condos, apartments, and residences across five transparent, weighted pillars (0–100 scale) tailored to each renter's lifestyle persona.

## 2. Core Architecture
- **Frontend**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`src/`).
- **Backend Proxy**: Express (`server.ts`) running alongside Vite dev middlewares, protecting server-side `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` credentials and handling caching/normalization (`server/listingAdapters.ts`, `server/marketStore.ts`).
- **Maps & Routing**: `@vis.gl/react-google-maps` + Google Maps Places & Routes APIs (live rush-hour vs. off-peak commute Traffic Tax and 15-minute walkable POI anchors).
- **Hazard & Building Intelligence**: Gemini Interactions API (`@google/genai`) grounded with Google Search for flood exposure, West Valley Fault proximity, fiber ISP availability, and building review sentiment.
- **Persistence & Sync**: Firebase Authentication (Google Sign-In) + Cloud Firestore (`src/lib/firebase.ts`, `firestore.rules`) with seamless `localStorage` fallback for offline/guest sessions.
- **Installable PWA**: `vite-plugin-pwa` with custom branding (`public/assets/aistudio/LOGO_1b0e8e4c.webp`), generated PNG icons (`192x192`, `512x512`, maskable, `apple-touch-icon`), and offline indicator.

## 3. Navigation, State Preservation & Motion Standard
- **Root Tabs**: `Discover`, `Evaluate`, `Map`, and `Saved` (mobile fixed bottom nav; desktop top text nav also includes direct `Compare`).
- **Kept-Alive Tab State**: Visited tabs remain mounted via lazy activation (`visitedTabs`) and preserve per-tab scroll offsets (`tabScrollRef` + synchronous `useLayoutEffect` restoration) and Map/StoryDeck viewport positions.
- **Contextual Back Navigation**: Root peer switches never show a Back button. Nested drill-downs (`Saved → Compare`, `Compare → Evaluate`, `Saved → Evaluate`, `Discover → Score`, `Map → Pin Evaluate`) push onto `tabHistory` and reveal the mobile contextual Back button (`← Saved`, `← Compare`, etc.) plus browser/hardware `popstate` support.
- **Standardized Nested Page Transitions**:
  - **Push (entering a nested screen)**: Incoming page glides right-to-left (`28px → 0`, `280ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) in lockstep with a staggered header swap (logo exits left `150ms`, Back enters from right `280ms`).
  - **Pop (returning from a nested screen)**: Previous screen glides left-to-right (`-24px → 0`, `260ms`) while Back exits right and the header logo returns from the left.
  - **Root Tab Switch**: Crisp `160ms` subtle vertical fade (`4px → 0`) to distinguish peer switches from nested navigation.
  - **Portal Safety**: Floating viewport controls (such as the Compare Story Mode FAB) portal to `document.body` so page transforms never disrupt `position: fixed`.

## 4. Key UI Modules
- `DiscoverView.tsx` & `PasteListingSheet.tsx` — Area discovery feed, portal search, and messy listing paste parser with PII redaction.
- `ScoreGauge.tsx`, `PlaceSearchInput.tsx`, `PillarDetailSheet.tsx`, `CustomWeightsSheet.tsx` — Live evaluation workspace and audit controls.
- `MapExplorer.tsx` — Interactive Metro Manila map with tap-to-pin evaluation and commute visualization.
- `CompareView.tsx` & `CompareStoryDeck.tsx` — Zero-horizontal-scroll mobile portrait comparison, desktop table, and 8-slide swipeable Story Mode recap deck.
- `ShareScorecardSheet.tsx` & `src/lib/shareScorecard.ts` — One-tap PNG scorecard & formatted chat text sharing.

## 5. Artifact & Documentation Conventions
- **Master Implementation Plan**: Core architecture, system standards, and UI modules.
- **Livability Index Calculation**: Authoritative mathematical specification of all five pillars, persona weights, overrides, and composite scoring.
- **Product Roadmap Proposals**: Living to-do list and feature backlog.
- **`[Major] <Name of Feature>`**: Required feature plan created prior to building any major feature.
- **`[Minor] <Name of Feature>`**: Required feature plan created prior to building any minor feature.
- **Test Proposal**: Living test plan covering automated suites and manual verification.
- **Persistent `/documents` Sync Rule**:
  - `/documents` in the project root is the permanent, snapshot-safe source of truth for all project artifacts.
  - Always load `/documents` into the AI Studio artifacts folder if any artifact is missing after a session reset.
  - Whenever creating or updating any plan/artifact file, sync it to `/documents` so `/documents` and the AI Studio artifacts folder stay in lockstep with zero missing files.
