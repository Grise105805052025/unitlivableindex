# Security Specification — Livable Index Firestore Rules

## 1. Data Invariants
1. Every document in `/userPreferences/{userId}` MUST have document ID equal to `request.auth.uid` and `ownerId == request.auth.uid`. No user may read, list, create, update, or delete another user's preferences.
2. Every document in `/evaluations/{evaluationId}` MUST have `ownerId == request.auth.uid` on create and retain an immutable `ownerId` and `createdAt` across all updates.
3. All `list` queries on `/evaluations` MUST enforce `resource.data.ownerId == request.auth.uid` in the rule itself (never delegated to the client). Listing `/userPreferences` is denied.
4. All writes require a verified Google account (`request.auth.token.email_verified == true`), server-enforced timestamps (`request.time`), strict key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string `.size()` bounds, numeric range checks, and regex-validated document IDs (`^[a-zA-Z0-9_\-]+$`).

## 2. The Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/evaluations/eval_1` -> DENIED (`request.auth == null`).
2. **Unverified email write** (`email_verified: false`) on `/evaluations/eval_1` -> DENIED.
3. **Cross-user preference read** (`uid: "userB"` reading `/userPreferences/userA`) -> DENIED.
4. **Owner spoofing on create** (`uid: "userA"` creating `/evaluations/eval_2` with `ownerId: "userB"`) -> DENIED.
5. **Shadow field injection on create** (extra key `isAdmin: true` or `verified: true`) -> DENIED (`hasOnly`).
6. **Shadow field injection on update** (updating `notes` plus ghost field `role: "admin"`) -> DENIED (`affectedKeys().hasOnly`).
7. **Immutable ownerId hijack on update** (changing `ownerId` from `userA` to `userB`) -> DENIED.
8. **Backdated createdAt forgery** (sending client timestamp instead of `request.time`) -> DENIED.
9. **ID poisoning** (document ID containing `../`, spaces, or >128 chars) -> DENIED (`isValidId`).
10. **Oversized string / DoW attack** (`notes` > 2000 chars or `buildingName` > 160 chars) -> DENIED.
11. **Invalid enum / out-of-range coordinates** (`targetCbdId: "mars"` or `lat: 999` or `monthlyRentPhp: -500`) -> DENIED.
12. **Blanket list scraping** (`uid: "userA"` listing `/evaluations` without filtering `ownerId == "userA"` or listing `/userPreferences`) -> DENIED.

## 3. Application & API Security Controls
1. **User-Scoped Evaluation Document IDs (`src/lib/firebaseDocId.ts`, `src/lib/firebase.ts`)**: New cloud saves derive per-user document IDs (`u_<uidPrefix>_<rawId>`, sanitized to `^[a-zA-Z0-9_-]+$` and `<= 120` chars) so multiple signed-in users saving the same Google Place ID never collide in `/evaluations`, while preserving in-place updates for legacy documents already owned by the same user.
2. **HTTP Security Headers & Error Hygiene (`server.ts`)**: Disables `X-Powered-By`, sets `trust proxy: 1`, sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)` (omitting `X-Frame-Options` intentionally for iframe preview compatibility), redacts secret-like tokens in server warning logs, and returns safe non-internal messages on HTTP 500 responses.
3. **API Rate Limiting, Same-Origin Cache Protection & Bounded Storage (`server.ts`, `server/marketStore.ts`, `server/hazardIntelligence.ts`)**: Enforces per-IP sliding-window rate limits (`90 req/min` on `/api/*`, `30 req/min` on shared-cache mutation routes), verifies `Origin` against `X-Forwarded-Host`/`Host` on `POST /api/listings/sync-preview-cache` and `POST /api/listings/record-observation` (`403` on cross-origin browser requests), caps disk `priceObservations` (`2,000`) and in-memory hazard caches (`rssCache <= 300`, `txtfireCache <= 200`, `deepSpatialCache <= 200`), and uses `Object.prototype.hasOwnProperty.call` (`getOwnRecord`) for dictionary lookups.
4. **Payload & Input Validation (`server.ts`)**: Limits JSON request bodies to `256 KB`, rejects non-object JSON bodies on `/api` POST routes (`400`), enforces finite latitude (`[-90, 90]`), longitude (`[-180, 180]`), and strict `placeId` characters (`^[A-Za-z0-9_-]{4,256}$`), and bounds building/address/barangay/review lengths prior to prompt construction.
5. **External Link Scheme Enforcement (`server.ts`, `src/lib/listings.ts`, React views)**: Enforces `isSafeHttpUrl` (`http:` / `https:` only) on server-extracted citation/Maps URLs and every client `<a href>` and paste form submission so `javascript:`, `data:`, `vbscript:`, and `file:` schemes are blocked.

