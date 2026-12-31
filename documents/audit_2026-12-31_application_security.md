# [Audit] [2026-12-31] Application Security Assessment

Point-in-time security assessment covering secrets & API key handling, Express API endpoints, client-side rendering, Firebase Authentication & Firestore rules, external network fetches, and npm dependencies.

---

## 1. Executive Summary

- **Files Reviewed:** 26 across server, client, Firebase configuration, and build output
- **Private Secrets / Key Leaks Found:** `0` — No private API keys (`GEMINI_API_KEY`, `BRAVE_SEARCH_API_KEY`, `GOOGLE_MAPS_API_KEY`) are hardcoded in source, bundled into `dist/`, or written to `.cache/`.
- **Actionable Findings:** **6 total** — **5 fixed immediately in code** and verified live; **1 remaining production follow-up** (Google Cloud Console restrictions on public browser keys before public launch).

---

## 2. Findings Inventory

| ID | Severity | Area | Status | Summary & Resolution |
| :--- | :---: | :--- | :---: | :--- |
| **SEC-01** | **High** | Unsafe External Link Schemes | **Fixed** | External URLs from web citations, pasted listing forms, and saved evaluations were accepted or rendered in `<a href>` without enforcing `http://` or `https://`. Fixed by enforcing `isSafeHttpUrl` on server citation/Maps URL extraction (`server.ts`) and all client-side external links and form submissions (`App.tsx`, `PasteListingSheet.tsx`, `PillarDetailSheet.tsx`, `MapExplorer.tsx`, `DiscoverView.tsx`). |
| **SEC-02** | **High** | Cross-User Cloud Save ID Collision | **Fixed** | Saved evaluations used a shared Place-based document ID (`eval_<placeId>`) in top-level `/evaluations`, causing a second user saving the same building to hit permission errors. Fixed in `src/lib/firebase.ts` and `src/App.tsx` by deriving user-scoped document IDs (`u_<uidPrefix>_<rawId>`) while keeping backward compatibility for legacy documents owned by the same user. |
| **SEC-03** | **Medium** | Cross-Origin Cache Mutation & Unbounded Caches | **Fixed** | Shared disk (`priceObservations`) and memory (`rssCache`, `txtfireCache`, `deepSpatialCache`) caches lacked size caps, rate limiting, and origin checks on cache write endpoints. Fixed by adding per-IP sliding-window rate limiters across `/api/*`, same-origin browser verification on shared-cache write routes, strict entry caps, and safe own-property dictionary lookups (`server.ts`, `server/marketStore.ts`, `server/hazardIntelligence.ts`). |
| **SEC-04** | **Medium** | Unbounded API Inputs & Coordinate Range Gaps | **Fixed** | Location evaluation accepted out-of-range/non-finite coordinates and arbitrary `placeId` strings, and hazard synthesis accepted oversized strings/review arrays up to 1 MB. Fixed in `server.ts` by lowering the JSON body cap to `256 KB`, enforcing plain-object JSON checks on `/api` POST routes, validating finite `lat`/`lng` bounds and strict `placeId` format, and capping prompt string/review lengths. |
| **SEC-05** | **Low** | Missing HTTP Security Headers & Raw 500 Details | **Fixed** | Express exposed `X-Powered-By`, omitted baseline browser hardening headers, and returned raw error messages on HTTP 500 responses. Fixed in `server.ts` by disabling `X-Powered-By`, adding `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` (preserving iframe compatibility), redacting token-like patterns in server warning logs, and returning safe user-facing 500 messages. |
| **SEC-06** | **Low** | Public Browser API Key Restrictions (Production) | **Needs Follow-Up** | `VITE_GOOGLE_MAPS_API_KEY` and `firebase-applet-config.json` are intentionally public client identifiers, while `GOOGLE_MAPS_API_KEY` is optional in local dev. Requires manual Google Cloud Console referrer/API restrictions, key separation, quotas, and billing alerts prior to public launch. |

---

## 3. Safeguards Verified

| Area | Files | Verification Result |
| :--- | :--- | :--- |
| **Private API Keys & Secrets** | `server.ts`, `.env.example`, `.gitignore` | Server keys are read exclusively from `process.env`, excluded from Vite client builds (`dist/`), and ignored by Git. |
| **Firestore Rules & Schema** | `firestore.rules`, `firebase-blueprint.json` | Default-deny catch-all, verified-email requirement on writes, strict `ownerId == request.auth.uid` on all operations, immutable `ownerId`/`createdAt`, server timestamps, allowlisted keys, and `0` warnings from `npx eslint firestore.rules`. |
| **Personal Data Privacy** | `src/lib/listings.ts`, `src/lib/shareScorecard.ts` | Strips phone numbers, emails, and broker contact lines from pasted listings and shared notes; omits raw reviewer quotes in shared scorecards. |
| **Outbound Server Fetches** | `server/listingAdapters.ts`, `server/hazardIntelligence.ts`, `server/previewEngine.ts` | All server fetches target fixed, hardcoded third-party hosts; no user-supplied URLs are ever fetched server-side. |
| **Dependencies** | `package.json`, `bun.lock` | `bun audit` reported `0` runtime vulnerabilities; 5 moderate/low advisories (`glob`, `minimatch`) exist only in build/lint-time dev dependencies (`vite-plugin-pwa`, `eslint`, `@firebase/eslint-plugin-security-rules`). |

---

## 4. Companion Plan

See **`[Major] Application Security Hardening & Production Readiness Plan`** (`major_application_security_hardening.md`) to track completed remediations, remaining automated test & documentation tasks, and the manual pre-launch cloud checklist.
