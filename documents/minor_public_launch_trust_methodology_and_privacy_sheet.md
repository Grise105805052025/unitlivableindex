# [Minor] Public Launch Trust, Methodology & Privacy Sheet

> **Status: Implemented** — Responsive 3-tab `TrustMethodologySheet` (`Methodology`, `Data Sources`, `Privacy & Data`) with independent per-tab scroll memory, persistent header `Info` trigger, two-step local/cloud data deletion (`deleteAllUserCloudData`), and automated hygiene tests (`75/75` total) are live and verified.

Implementation plan for the first Release 1.0 launch-readiness item from `product_roadmap_proposals.md`: giving Metro Manila renters an accessible, transparent in-app **Methodology, Data Sources & Privacy** experience with self-service local and cloud data deletion.

---

## 1. Objectives & Non-Goals

### Objectives
1. **Scoring Transparency**: Explain the 6-pillar (`S1`–`S6`) methodology, persona weights, dynamic re-normalization for missing pillars, unified 4-tier score scale (`Strong`, `Good`, `Fair`, `Weak`), `[Field-verified]` ocular overrides, and the difference between Discover's zero-quota `4/6` previews and Evaluate's full `6/6` audits in plain consumer language.
2. **Dataset Attribution & Decision-Support Disclaimer**: Clearly credit every underlying data source (Google Maps Platform, PHIVOLCS, UP NOAH, Sakay.ph GTFS, Open-Meteo, OpenStreetMap, Google News PH RSS, TXTFIRE archives, and Philippine rental portals) and state clearly that scores are research estimates rather than legal, structural, or brokerage advice.
3. **Plain-Language Privacy & Self-Service Data Control**: Show exactly what stays on-device vs. what syncs to Firebase when signed in, highlight automatic PII redaction on pasted listings and shared cards, and provide safe two-step inline actions to **Clear Local Device Data** or **Delete All My Cloud Data**.
4. **Zero-Friction Access Across All 3 Viewports**: Make the sheet effortlessly reachable on Mobile (`390×844`), Tablet (`768×1024` / `1024×768`), and Desktop (`1280×800`) without cluttering the header, stealing Map viewport space, or colliding with the mobile bottom navigation bar.

### Non-Goals
- No changes to any 6-pillar scoring math, weights, or penalty formulas.
- No changes to `firestore.rules` (existing rules already permit verified owners to `list` and `delete` their own `/evaluations` and `delete` their own `/userPreferences/{uid}`).
- No native browser `window.alert`, `window.confirm`, or `window.open` dialogs (blocked/unreliable in embedded previews).

---

## 2. Entry Points & Navigation Choreography

### A. Header Utility Trigger (`src/App.tsx` — Zone 3)
- Add a clean, low-noise `Info` icon button (`min-h-[44px] min-w-[44px]`, `aria-label="Methodology, data sources & privacy"`, `title="Methodology, data sources & privacy"`) beside the `PWAInstallButton` and `Sync` / User button in the sticky top header.
- Keeps Zone 3 uncluttered on `390px` mobile (icon-only, matching existing `44×44` icon controls) while making trust disclosures 1 tap away from every tab (`Discover`, `Evaluate`, `Map`, `Saved`, `Compare`).

### B. Footer Strip Decision *(Removed Post-Review)*
- A separate bottom footer strip was initially prototyped and then intentionally removed during review as redundant—the persistent top-header `Info` button keeps all three tabs (`Methodology`, `Data Sources`, `Privacy & Data`) one tap away on every screen without adding extra page chrome.

### C. Modal Lifecycle & Accessibility
- State in `src/App.tsx`: `trustSheetTab: TrustSheetSection | null` (`'methodology' | 'sources' | 'privacy' | null`).
- **Auto-Dismiss on Tab Switch**: Clear `setTrustSheetTab(null)` inside `navigateToTab` so the modal can never leak across tabs.
- **Keyboard & Scroll Lock**: Lock background `document.body.style.overflow` while open, close on `Escape` key or backdrop click, and trap focus cleanly on the close button (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`).

---

## 3. Sheet Component Architecture (`src/components/TrustMethodologySheet.tsx`)

Follows the exact bottom-sheet / centered-modal design language of `PillarDetailSheet` and `CustomWeightsSheet`:
- **Container**: Bottom sheet on `<sm` (`rounded-t-3xl max-h-[90vh]` with top grab handle) and centered dialog on `sm+` (`sm:max-w-xl sm:rounded-2xl`), scrollable body using `.scrollbar-subtle` with **independent per-tab scroll position memory** (`scrollPositionsRef` restored via `useLayoutEffect`), and sticky bottom bar with safe-area padding (`px-5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5`) so the **Done** button never crowds mobile browser chrome.
- **Header + Section Switcher**:
  - Clean title (`About, Methodology & Privacy`) + `44×44` close (`X`) button on row 1.
  - Unified Maps-style 3-tab chip rail below (`Methodology`, `Sources`, `Privacy & Data`), `min-h-[44px] rounded-xl`, active `bg-[#0F766E] text-white`, inactive `bg-slate-100 text-slate-600`.
- **Styling Hygiene**: Tailwind utilities only (zero inline `style` attributes), zero unintended `truncate` / `line-clamp-*`, humanized labels, and `₱` currency everywhere.

### Tab 1: Methodology (`methodology`)
1. **How the 0–100 Score Works**:
   - Concise 2-sentence explanation of weighted 6-pillar scoring, automatic weight re-normalization when a pillar is unavailable or excluded, and `[Field-verified]` ocular overrides taking precedence over automated signals.
2. **Six-Pillar Breakdown** *(driven from shared `PILLAR_PALETTE` & `PERSONA_PRESETS.balanced.weights` so colors and default weights never drift)*:
   - `S1 · Value for Money (25%)` — Unit `₱/sqm` vs. local barangay median (anchored at `75` for exact market median).
   - `S2 · Accessibility & Mobility (22%)` — Nearest transit hub, Sakay.ph route coverage, and peak vs. off-peak Traffic Tax.
   - `S3 · Hazards, Resilience & Safety (20%)` — Flood susceptibility, West Valley Fault proximity, 36-month fire & outage signals, and 24/7 street activity.
   - `S4 · Amenities & Walkability (15%)` — 7 walkable daily/health anchors (grocery, 24/7 store, pharmacy, hospital/clinic, water, laundry, gym), grocery affordability tier, delivery density, and park/noise buffer.
   - `S5 · Building Sentiment (13%)` — Recency-weighted resident reviews with small-sample protection (`<10` reviews) and red-flag penalties.
   - `S6 · Digital Connectivity (5%)` — Confirmed Fiber ISP redundancy (`70%`) and optional ocular indoor 5G/mobile signal (`30%`).
3. **Score Tiers Legend** *(using live `getTierColorClasses`)*:
   - **Strong** (`80–100` Emerald) · **Good** (`65–79` Teal) · **Fair** (`50–64` Amber) · **Weak** (`0–49` Rose) · **No Data** (Slate).
4. **Estimated (`4/6`) vs. Complete (`6/6`)**:
   - Clear visual comparison explaining that Discover cards compute fast, zero-quota `4/6` previews (`S1`, `S2` routes, `S3`, `S6`), while Evaluate adds live Google Maps walkability, rush-hour traffic tax, and resident reviews (`S4`, `S5`) for a full `6/6` scorecard.

### Tab 2: Data Sources & Disclaimer (`sources`)
1. **Decision-Support Disclaimer Banner** *(amber/slate subtle callout at top)*:
   - Scores, rent medians, and hazard indicators are automated research estimates intended to help narrow down options—not a certified engineering inspection, legal review, or brokerage guarantee. Always verify actual monthly dues, lease terms, and building conditions in person before paying a reservation or security deposit.
2. **Attributed External Data Sources** *(defined in a pure data manifest `src/lib/trustManifest.ts`, with every URL validated via `isSafeHttpUrl`)*:
   - **Google Maps Platform** (Places API New & Routes API) — Live rush-hour commute ratios, nearby 1 km / 2 km amenities, and building ratings *(session-cached for 15 minutes only; never permanently scraped to server disk)*.
   - **PHIVOLCS** — West Valley Fault System geometry for deterministic fault proximity tiers.
   - **UP NOAH** — Metro Manila barangay flood susceptibility baselines.
   - **Sakay.ph Open GTFS** — Public transit stops, routes, and multi-modal coverage.
   - **Open-Meteo Elevation & OpenStreetMap (Overpass)** — Terrain micro-basin, waterway, road, and fire-station context during Deep Verify.
   - **Google News PH RSS & TXTFIRE Archives** — Rolling 36-month local fire, flood, and utility outage incident screening.
   - **Philippine Rental Portals** (Rent.ph, DotProperty, Hoppler, FilipinoHomes) — Public listing discovery with direct attribution links back to the original portal page.

### Tab 3: Privacy & Data Controls (`privacy`)
1. **Where Your Data Lives (Clear 2-Column / Stacked Comparison)**:
   - **On This Device (Guest Mode)**: Saved units, custom persona weights, and 15-minute Discover preview continuity stay in your browser (`localStorage` / `sessionStorage`) and never leave your device unless you sign in.
   - **Optional Cloud Sync (Google Sign-In)**: Signing in syncs only your saved evaluations and persona preferences to private, account-isolated Cloud Firestore documents (`ownerId == your Google UID`). No other user can read, list, or modify your saved units.
2. **Built-In Privacy Protections**:
   - **Automatic PII Redaction**: Pasting a listing or sharing a scorecard automatically strips mobile numbers, landlines, email addresses, and broker handles.
   - **No Raw Review Exports**: Shared PNG cards and chat summaries include only aggregate scores and your optional redacted notes—never raw Google reviewer names or quotes.
3. **Self-Service Data Controls (Inline Two-Step Confirmation — Zero `window.confirm`)**:
   - **Clear Local Device Data**:
     - Button triggers an inline confirmation panel (*"Remove X saved units and preferences stored in this browser? Your cloud backup (if signed in) will not be affected."* + **Cancel** / **Confirm Clear Local**).
     - Clears `livable_index_saved_v1`, `livable_index_prefs_v1`, and `livable_session_complete_evals_v1`, resets guest local state cleanly, and shows a confirmation toast.
   - **Delete All My Cloud Data** *(enabled when signed in via Google; shows helpful signed-out note when in Guest Mode)*:
     - Shows signed-in account email and count of synced units (`X saved evaluations + preferences`).
     - Button triggers an inline red-bordered confirmation panel requiring an explicit second tap (**Cancel** / **Permanently Delete Cloud Data**) with loading spinner state.
     - Calls `deleteAllUserCloudData(user.uid)`, clears matching local saved/compare/session state so deleted records are not silently re-uploaded, resets persona preferences to Balanced default, shows a confirmation toast (*"Deleted X cloud evaluations and preferences"*), and offers a one-tap **Sign Out** button right in the success state.

---

## 4. Backend / Firebase Data Layer (`src/lib/firebase.ts`)

Add one cleanly typed, quota-safe helper using existing `firestore.rules` delete permissions:

```ts
export async function deleteAllUserCloudData(uid: string): Promise<{
  deletedEvaluations: number;
  deletedPreferences: boolean;
}>
```

- **Paginated Batch Deletion**: Queries `collection(db, 'evaluations')` with `where('ownerId', '==', uid)` and `limit(50)` in a bounded loop (max 20 iterations = 1,000 docs), deleting each page atomically with `writeBatch(db)` until empty.
- **Preferences Cleanup**: Reads `doc(db, 'userPreferences', sanitizeDocId(uid))` and deletes it via `deleteDoc` if it exists.
- **Structured Error Handling**: Wraps operations with `handleFirestoreError(error, OperationType.DELETE, path)` so any permission or offline issue surfaces cleanly to the UI with a friendly inline error message.
- **No Rule Changes Needed**: Confirmed `/firestore.rules` already enforces `allow list` (`resource.data.ownerId == request.auth.uid`) and `allow delete` (`isVerifiedUser() && isValidId(...) && existing().ownerId == request.auth.uid`) on both `/evaluations/{evaluationId}` and `/userPreferences/{userId}`.

---

## 5. Files Expected to Create / Change

1. **`src/lib/trustManifest.ts`** *(new)* — Pure data module containing the attributed external data sources (all `https://` URLs), 6-pillar consumer summaries synced to `PILLAR_PALETTE`, and privacy guarantees (making them directly unit-testable).
2. **`src/components/TrustMethodologySheet.tsx`** *(new)* — Responsive 3-tab bottom sheet / modal (`Methodology`, `Sources`, `Privacy & Data`) with inline two-step local & cloud deletion confirmations.
3. **`src/lib/firebase.ts`** — Export `deleteAllUserCloudData(uid)` using paginated `writeBatch` + `deleteDoc` and `handleFirestoreError`.
4. **`src/App.tsx`** — Wire `trustSheetTab` state, header `Info` trigger button, compact footer links, `navigateToTab` auto-dismissal, and `handleClearLocalData` / `handleDeleteAllCloudData` handlers.
5. **`tests/api-and-hygiene.test.ts`** — Add automated tests verifying:
   - All `TRUST_DATA_SOURCES` URLs pass `isSafeHttpUrl` (zero unsafe schemes).
   - `TRUST_PILLAR_SUMMARIES` covers all 6 pillars (`S1`–`S6`) with balanced weights summing to `100%`.
   - `TrustMethodologySheet.tsx` contains zero `window.alert`, `window.confirm`, `window.open`, and zero inline `style=` attributes.
6. **`documents/test_proposal.md` & `documents/product_roadmap_proposals.md`** *(+ artifact mirrors)* — Update test count and mark the item complete upon verification.

---

## 6. Verification Plan

1. **Automated Checks**:
   - `npm run lint` (`tsc --noEmit`), `npm run build`, and `npm test` (all existing 72 tests + new trust/hygiene tests passing).
2. **Live 3-Device Visual & Functional Verification** (Headless Chromium across `390×844` Mobile, `768×1024` Tablet, and `1280×800` Desktop):
   - Verify header `Info` button alignment and touch target (`>=44×44px`) without crowding Zone 3 on `390px` mobile.
   - Verify footer links sit cleanly above the mobile bottom nav with zero overlap and jump directly to each of the 3 tabs.
   - Inspect all 3 tabs (`Methodology`, `Sources`, `Privacy & Data`), verifying zero horizontal overflow, clean wrapping (zero unintended ellipsis), readable safe-area **Done** button clearance, and inline two-step confirmation for **Clear Local Device Data**.
   - Verify switching tabs auto-dismisses the sheet cleanly.
