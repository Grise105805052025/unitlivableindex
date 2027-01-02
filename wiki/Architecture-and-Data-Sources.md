# Architecture & Data Sources

**UN?T** (powered by the **Livable Index**) is built as a full-stack React + Express application designed to minimize metered API costs during discovery while delivering high-accuracy neighborhood intelligence when a renter evaluates a specific building.

---

## 1. High-Level System Architecture

```text
Browser (React 19 + Vite PWA + @vis.gl/react-google-maps)
  ├── Firebase Auth & Cloud Firestore (user-owned Saved units & preferences)
  └── Express API Proxy (server.ts, port 3000)
        ├── Zero-Quota PH Intelligence Pipelines
        │     ├── Direct PH Portal Adapters (Rent.ph, DotProperty, Hoppler, FilipinoHomes)
        │     ├── Sakay.ph GTFS Spatial Index (30-day cache)
        │     ├── PHIVOLCS Fault Polyline + UP NOAH Flood Index
        │     ├── Open-Meteo 5-Point Elevation + OSM Overpass Spatial Checks
        │     └── Filtered Google News PH RSS + txtfire.net Archive + Fiber Registry
        └── Metered APIs (Triggered on Full Evaluation / Opt-In Deep Verify)
              ├── Google Maps Platform (Places API New + Routes API)
              └── Gemini API (@google/genai — JSON synthesis & opt-in Deep Web Verify)
```

---

## 2. Zero-Quota vs. Metered Data Pipeline

### Always-Free / Zero-Quota Pipelines (Used in Discover & `4/6` Previews)
* **Rental Discovery Feeds:** Direct HTML/JSON adapters for Rent.ph, DotProperty, Hoppler, and FilipinoHomes with cross-portal deduplication and barangay median computation.
* **Transit Route Coverage (`S2`):** Open **Sakay.ph GTFS** dataset indexed spatially for `500m` walking coverage, barangay route totals, and transport mode diversity.
* **Deterministic PH Hazard Baseline (`S3`):**
  * Perpendicular distance to the **PHIVOLCS West Valley Fault** polyline.
  * Curated Metro Manila **UP NOAH** barangay flood susceptibility table.
  * **3-stage filtered PH News RSS** + historical **`txtfire.net`** fire archive logs (blocking lifestyle, dining, corporate, and drill false positives while enforcing barangay/city geographic relevance).
  * **Open-Meteo Elevation** 5-point micro-basin checks & **OSM Overpass** waterway, fire-station, highway, and narrow-alley geometry (triggered on Deep Verify).
* **Fiber ISP Registry (`S6`):** Curated Metro Manila condominium Fiber ISP registry enriched by resident review mentions.

### Metered APIs (Triggered Only on Full `6/6` Evaluation or Explicit User Action)
* **Google Maps Platform:**
  * **Maps JavaScript API:** Renders the interactive `1 km` / `2 km` Map Explorer with `AdvancedMarker`, clustering, and walking polyline previews.
  * **Places API (New):** Uses **5 category-isolated parallel `searchNearby` queries** (Transit, Essentials, Lifestyle, 2 km Hospitals/Clinics, and Food/Delivery) plus a dedicated Water Station query and spatially diverse balancing (`selectBalancedNearbyPlaces`, up to 42 pins) so dense Makati/BGC business hubs never starve out transit stations or 2 km hospitals.
  * **Routes API:** Computes live peak rush-hour vs. off-peak commute times to the Target Work CBD (`Traffic Tax`) plus on-demand walking routes to the nearest transit hub.
* **Gemini API (`@google/genai`):** Server-side structured JSON synthesis for hazard/building review signals and opt-in **Deep Web Verify**.

---

## 3. Caching & Google Maps Platform Compliance

| Data Category | Storage Layer | TTL / Policy |
| :--- | :--- | :--- |
| **PH Rental Portal Listings** | Local server market cache | `48h` TTL (tracks price drops per `dedupeKey`) |
| **Non-Google Hazard & Preview Signals** | Local server market cache | `30d` TTL (PHIVOLCS, UP NOAH, Sakay GTFS, RSS, Fiber) |
| **Google Maps Places & Routes Payloads** | Server in-memory `evalCache` + browser `sessionStorage` | **`15m` TTL only** — never permanently stored on disk or in Firestore |
| **User Saved Evaluations & Notes** | Cloud Firestore (`evaluations`, `userPreferences`) | User-owned scores, inputs, notes, and ocular overrides |

---

## 4. Tech Stack & Code Organization

* **Frontend (`/src`):** React 19, TypeScript, Tailwind CSS v4, Vite 8 (`vite-plugin-pwa`), `@vis.gl/react-google-maps`, Lucide Icons.
  * `src/lib/scoring.ts` — Authoritative 6-pillar scoring engine (`computeLivableScorecard`).
  * `src/lib/listings.ts` — Portal detection, messy paste parser, PII redaction, and canonical deduplication.
  * `src/lib/mapUtils.ts` — Spatially diverse pin balancing and zoom-aware Web Mercator clustering.
  * `src/components/MapExplorer.tsx` — Auto-framed `1 km` / `2 km` map, category legend, and cluster picker sheet.
* **Backend (`/server.ts` & `/server/`):** Express proxy, portal adapters, `marketStore.ts`, `transitStore.ts`, `previewEngine.ts`, and `hazardIntelligence.ts` (including JSON `/api/health`, `/api/*` 404 handling, and graceful `4/6` Maps quota fallback).
* **Automated Tests (`/tests`):** Built-in `tsx --test` runner (**82 tests across 8 suites**).

---

Previous: **[Scoring Methodology](./Scoring-Methodology.md)** · Next: **[Setup & Security](./Setup-and-Security.md)**
