# [Major] Application Security Hardening & Production Readiness Plan

> **Status: Phases 1–3 Implemented (Phase 4 Pending Manual Pre-Launch Cloud Cutover)** — All code-level fixes (`SEC-01`–`SEC-05`), automated security regression tests, and security documentation updates are complete; only the manual Google Cloud Console / Firebase checklist (`SEC-06`) remains prior to public launch.

Phased tracking plan built from **`[Audit] [2026-12-31] Application Security Assessment`** (`audit_2026-12-31_application_security.md`). Tracks completed code fixes, remaining automated regression tests, security documentation updates, and manual pre-launch cloud configuration.

---

## 1. Objectives & Non-Goals

### Objectives
1. **Maintain Zero Private Secret Exposure**: Keep `GEMINI_API_KEY`, `BRAVE_SEARCH_API_KEY`, and dedicated `GOOGLE_MAPS_API_KEY` strictly server-side and verified absent from client bundles and caches.
2. **Lock Down All Code-Level Security Findings (`SEC-01` through `SEC-05`)**: Enforce safe link schemes, per-user Firestore isolation, bounded caches with rate limiting and same-origin checks, strict API input validation, and clean HTTP security headers.
3. **Prevent Security Regressions via Automated Tests & Living Docs**: Add automated tests covering the new protections and keep `security_spec.md` and `/wiki/Setup-and-Security.md` up to date.
4. **Provide a Clear Pre-Launch Cloud Checklist (`SEC-06`)**: Track every manual Google Cloud Console and Firebase setting needed before opening the app to public traffic.

### Non-Goals
- No changes to the 6-pillar Livability Index scoring formulas, weights, or UX layout.
- No `X-Frame-Options: DENY` / `SAMEORIGIN` header (omitted intentionally so embedded preview framing continues working cleanly).

---

## 2. Phased Tracking Plan

### Phase 1 — Core Code Hardening (`SEC-01` to `SEC-05`) — Completed
- [x] **`SEC-01` Unsafe External Link Schemes**: Enforced `isSafeHttpUrl` (`http:` / `https:` only) on server-extracted citations/Maps URIs (`server.ts`) and across every client `<a href>` and paste form submission (`src/App.tsx`, `src/components/PasteListingSheet.tsx`, `src/components/PillarDetailSheet.tsx`, `src/components/MapExplorer.tsx`, `src/components/DiscoverView.tsx`).
- [x] **`SEC-02` Cross-User Cloud Save Isolation**: Scoped new Firestore `/evaluations` document IDs per signed-in user (`u_<uidPrefix>_<rawId>`) in `src/lib/firebase.ts` and synced the returned scoped ID back into `src/App.tsx`, preserving backward compatibility for legacy documents owned by the same user.
- [x] **`SEC-03` Cache & Abuse Protection**: Added per-IP sliding-window rate limiters (`90 req/min` on `/api/*`, `30 req/min` on shared-cache writes), same-origin browser verification (`verifySameOriginIfBrowser`) on `POST /api/listings/sync-preview-cache` and `POST /api/listings/record-observation`, maximum entry caps on `priceObservations` (`2,000`) and in-memory hazard caches (`rssCache`, `txtfireCache`, `deepSpatialCache`), and safe own-property lookups (`getOwnRecord`).
- [x] **`SEC-04` Strict API Input & Payload Validation**: Lowered `express.json` payload cap from `1 MB` to `256 KB`, added plain-object JSON validation on `/api` POST routes, enforced finite `lat`/`lng` coordinate ranges and strict `placeId` characters in `/api/maps/evaluate-location`, and capped building/address/review input lengths before LLM prompt construction.
- [x] **`SEC-05` HTTP Security Headers & Safe Error Hygiene**: Disabled `X-Powered-By`, set `trust proxy: 1`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`, replaced raw internal exception strings in HTTP `500` responses with safe messages, and added token redaction on server warning logs.
- [x] **Baseline Verification**: Verified `npx eslint firestore.rules` (`0` warnings), `npm run lint`, `npm run build`, `npm test` (`67/67` passing), and live curl probes (`403` cross-origin cache write, `400` invalid coordinates / non-object JSON, headers present).

### Phase 2 — Automated Security Regression Tests — Completed
- [x] **HTTP Security Headers & Error Hygiene Tests** (`tests/api-and-hygiene.test.ts`): Assert `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and absence of `X-Powered-By` on `/api/health`.
- [x] **Input & Origin Rejection Tests** (`tests/api-and-hygiene.test.ts`): Assert `400` for non-object JSON bodies (`[]`), out-of-range coordinates (`lat: 999`), and invalid `placeId` strings, and `403` for cross-origin `Origin: https://evil.example` requests to `POST /api/listings/sync-preview-cache` and `POST /api/listings/record-observation`.
- [x] **URL Scheme Validation Tests** (`tests/api-and-hygiene.test.ts`): Verify `isSafeHttpUrl` blocks `javascript:`, `data:`, `vbscript:`, and `file:` URLs while accepting valid `http://` and `https://` portal/citation links.
- [x] **User-Scoped Cloud ID Unit Test** (`src/lib/firebaseDocId.ts`, `tests/api-and-hygiene.test.ts`): Verify user-scoped ID derivation produces distinct, idempotent document IDs for two different user UIDs saving the same `placeId` while staying within `firestore.rules` ID regex and length bounds (`<= 128` chars).

### Phase 3 — Documentation & Spec Sync — Completed
- [x] **Update `security_spec.md`**: Document the Express security controls (rate limiting, same-origin cache protection, payload caps, input bounds, HTTP headers, URL scheme enforcement) and user-scoped `/evaluations` ID pattern alongside existing Firestore rules.
- [x] **Update `/wiki/Setup-and-Security.md`**: Add a brief summary of the server hardening controls and ensure the POC-to-Production checklist reflects Firebase web API key restrictions and `firestore.rules` review.
- [x] **Update `/documents/test_proposal.md`** *(+ artifact mirror)*: Record the newly added Phase 2 security regression tests and updated total test count (`72/72`).

### Phase 4 — Production Cloud & Dependency Checklist (`SEC-06` — Manual Before Public Launch)
- [ ] **Separate & Restrict Google Maps Keys**:
  - Set a dedicated server-only `GOOGLE_MAPS_API_KEY` (restricted to **Places API (New)** and **Routes API** only) in production environment variables.
  - Restrict `VITE_GOOGLE_MAPS_API_KEY` in Google Cloud Console by **HTTP Referrer** to your production domain(s) and **Maps JavaScript API** only.
- [ ] **Restrict Firebase Web API Key & Review Rules**:
  - Restrict the Firebase browser API key in Google Cloud Console by HTTP Referrer and allowed Firebase APIs (Identity Toolkit / Firestore / Token Service).
  - Review `firestore.rules` before sharing the app broadly and re-deploy whenever rules change.
- [ ] **Configure Cloud Quotas & Billing Alerts**:
  - Set conservative daily request caps on Places API (New), Routes API, and Gemini API, with budget alerts at `50%`, `80%`, and `100%`.
- [ ] **Evaluate Optional Production Hardening**:
  - Enable **Firebase App Check** (reCAPTCHA Enterprise) if opening to high public traffic.
  - Consider a `Content-Security-Policy` header scoped to your production hosting setup (allowing Google Maps JS, Firebase Auth, and Fonts while preserving required frame behavior).
- [ ] **Track Dev-Tooling Dependency Updates**:
  - Monitor upstream updates for build/lint-only dev dependencies (`vite-plugin-pwa`, `eslint`, `@firebase/eslint-plugin-security-rules`) that currently pull `glob@11.1.0` / `minimatch` advisories (`0` runtime impact today).

---

## 3. Files Expected to Change (Phases 2–3)
- `tests/api-and-hygiene.test.ts` *(security regression tests)*
- `src/lib/firebase.ts` *(export pure user-scoped doc ID helper if needed for unit testing)*
- `security_spec.md`
- `wiki/Setup-and-Security.md`
- `documents/test_proposal.md` *(+ artifact mirror)*
- `documents/product_roadmap_proposals.md` *(+ artifact mirror)*
