# Setup & Security

This guide covers running **UN?T** (Livable Index) locally, configuring environment variables, running the automated test suite, and hardening API keys before moving from POC to production.

---

## 1. Prerequisites

* **Node.js** `20+` and **npm**
* A **Google Maps Platform** API key with **Maps JavaScript API**, **Places API (New)**, and **Routes API** enabled
* A **Gemini API** key (server-side)
* A **Firebase** project configured in `firebase-applet-config.json` (for Google Sign-In and Cloud Firestore persistence)

---

## 2. Local Installation

```bash
# 1. Install dependencies
npm install

# 2. Create your local environment file
cp .env.example .env

# 3. Start the Express + Vite development server (http://localhost:3000)
npm run dev
```

### Environment Variables

| Variable | Required | Scope | Purpose |
| :--- | :---: | :--- | :--- |
| `VITE_GOOGLE_MAPS_API_KEY` | Yes | Browser (fallback for server in POC) | Loads Maps JS API in the client; restrict by HTTP Referrer in production |
| `GOOGLE_MAPS_API_KEY` | Recommended for Prod | Server-only | Dedicated backend key for Places API (New) & Routes API (`server.ts` automatically prioritizes this over `VITE_GOOGLE_MAPS_API_KEY` whenever set) |
| `GEMINI_API_KEY` | Yes | Server-only | Server-side hazard & building review JSON synthesis and opt-in Deep Web Verify |
| `BRAVE_SEARCH_API_KEY` | Optional | Server-only | Free-tier web search fallback for opt-in WAF-blocked portal queries |
| `APP_URL` | Optional | Server | Public URL where the app is hosted (hydrates absolute canonical & OpenGraph URLs in production) |

---

## 3. Available Scripts & Automated Testing

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Express + Vite middleware on `http://localhost:3000` |
| `npm run build` | Builds the production frontend bundle (`dist/`) |
| `npm start` | Runs the production Node server (`server.ts`) |
| `npm run lint` | Runs strict TypeScript validation (`tsc --noEmit`) |
| `npm test` | Runs all **8 test suites (82 tests)** via `tsx --test tests/*.test.ts` |

### What `npm test` Covers
1. Backend API integration, SEO/social metadata & security hygiene (HTTP security headers, JSON `/api/health` & `/api/*` 404, native Node 22 ESM imports, invalid coordinate/JSON rejection, cross-origin cache write blocking, safe URL scheme enforcement, user-scoped Firestore IDs, trust manifest URL/weight checks, SEO/OpenGraph/JSON-LD hygiene, zero `GEMINI_API_KEY` leaks in `dist/`, and Firestore rule ownership guards)
2. Listing parser, PII redaction, portal HTML adapters, and deduplication
3. Split-TTL market store & barangay median sample guardrails
4. Six-pillar scoring engine, asymptotic `S1` curve, Sakay.ph coverage, and unified 4-tier mapping
5. Shareable PNG/text scorecard formatting & PII-safe notes
6. Direct PH hazard intelligence (PHIVOLCS, UP NOAH, Open-Meteo, OSM Overpass, 3-stage news filtering)
7. Progressive Discover `4/6` previews & per-listing local medians
8. Map Explorer spatial pin balancing & Web Mercator clustering

---

## 4. Application, API & Firestore Security Model

All cloud persistence is guarded by `firestore.rules` (documented in `security_spec.md`):
* **Strict Ownership & User-Scoped IDs:** Every document in `/evaluations/{id}` and `/userPreferences/{uid}` enforces `ownerId == request.auth.uid` on read, list, create, update, and delete. New `/evaluations` documents use per-user scoped IDs (`u_<uidPrefix>_...`) so different users saving the same building never collide.
* **Verified Accounts Only:** Writes require `request.auth.token.email_verified == true`.
* **Schema Hardening:** Immutable `ownerId` and `createdAt`, server-enforced timestamps (`request.time`), strict key allowlists (`hasOnly` / `affectedKeys().hasOnly`), regex-validated document IDs, and numeric/string bounds to prevent injection and abuse.
* **Express API & Client Hardening:** Disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`, caps JSON bodies at `256 KB` with plain-object/coordinate/placeId validation, enforces per-IP sliding-window rate limiting and same-origin browser verification on shared-cache writes, bounds disk/in-memory caches, redacts token-like strings in logs, and validates all external URLs with `isSafeHttpUrl` (`http:` / `https:` only).

---

## 5. Moving from POC to Production (API Key & Billing Checklist)

During early POC testing, `server.ts` can fall back to `VITE_GOOGLE_MAPS_API_KEY`. Before opening the app to public traffic or linking a billed Google Cloud project, complete these steps:

1. **Create Two Separate Google Maps Keys:**
   * **Browser Key (`VITE_GOOGLE_MAPS_API_KEY`):** Restrict by **Websites (HTTP referrers)** to your exact production domain(s) + `http://localhost:3000/*`, and restrict APIs to **Maps JavaScript API** only.
   * **Server Key (`GOOGLE_MAPS_API_KEY`):** Never expose with a `VITE_` prefix; restrict APIs to **Places API (New)** and **Routes API** (and IP-restrict if deployed on a static egress IP).
2. **Restrict the Firebase Web API Key:** In Google Cloud Console, restrict the public browser API key from `firebase-applet-config.json` by **HTTP referrers** and allowed Firebase APIs (Identity Toolkit, Cloud Firestore, Token Service), and consider enabling **Firebase App Check** for high public traffic.
3. **Set Daily Quotas & Billing Alerts:** In Google Cloud Console, set conservative daily caps on Places, Routes, and Gemini APIs and configure email budget alerts (`50%`, `80%`, `100%`).
4. **Never Commit Secrets:** Keep `.env` untracked (already listed in `.gitignore`) and manage production secrets through your hosting provider's environment vault.
5. **Review & Deploy Firestore Rules:** Review `firestore.rules` before sharing the app broadly and deploy rules whenever schema or access rules change.

---

Previous: **[Architecture & Data Sources](./Architecture-and-Data-Sources.md)** · Next: **[Roadmap & Limitations](./Roadmap-and-Limitations.md)**
