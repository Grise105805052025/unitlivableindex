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
