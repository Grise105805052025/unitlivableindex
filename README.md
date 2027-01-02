# UN?T — Metro Manila Rental Livable Index

**Transparent 0–100 rental evaluation and discovery app for Metro Manila, powered by the 6-pillar Livable Index.**

> **Status:** Proof of Concept (POC) / Active Prototype

Choosing a condo or apartment in Metro Manila usually means juggling half a dozen tabs—rental portals, rush-hour commute estimates, flood and fault maps, building reviews, and fiber availability—while hidden trade-offs like peak-hour "Traffic Tax" or flood-prone streets stay buried.

**UN?T** turns any Metro Manila rental listing, building, or dropped pin into an objective, apples-to-apples **6-pillar Livable Index Scorecard** so renters can discover, inspect, compare, and share real neighborhood trade-offs in one place.

![UN?T Desktop Walkthrough](./wiki/assets/readme-walkthrough-desktop.webp)

<details>
<summary><strong>View Mobile Walkthrough (390×844)</strong></summary>
<br />
<p align="center">
  <img src="./wiki/assets/readme-walkthrough-mobile.webp" alt="UN?T Mobile Walkthrough" width="340" />
</p>
</details>

---

## Documentation Wiki

Dive deeper into any area of the project via the **[Project Wiki](./wiki/Home.md)** *(automatically synced to the GitHub **Wiki** tab on push)*:

* **[User Guide](./wiki/User-Guide.md)** — Discover, Evaluate, Interactive `1 km` / `2 km` Map Explorer, Saved & Benchmarks, Compare (Matrix + Mobile Story Mode), and Shareable Scorecards.
* **[Scoring Methodology](./wiki/Scoring-Methodology.md)** — Complete breakdown of all 6 pillars (`S1`–`S6`), formulas, persona weights, score tiers, and ocular field overrides.
* **[Architecture & Data Sources](./wiki/Architecture-and-Data-Sources.md)** — Zero-quota PH intelligence pipelines vs. metered APIs, caching TTLs, and Google Maps Platform compliance.
* **[Setup & Security](./wiki/Setup-and-Security.md)** — Local setup, environment variables, automated tests, Firestore security model, and POC-to-Production API key checklist.
* **[Roadmap & Limitations](./wiki/Roadmap-and-Limitations.md)** — Current POC boundaries and prioritized upcoming milestones.

---

## What It Does at a Glance

* **Discover (Zero-Quota First):** Searches direct Metro Manila feeds (**Rent.ph**, **DotProperty**, **Hoppler**, **FilipinoHomes**), deduplicates cross-posted units, parses pasted listings with automatic PII redaction, and computes instant **4/6 livability previews** without spending Google Maps quota.
* **Evaluate (6-Pillar Livable Index + Map Explorer):** Scores any condo or dropped pin across **Value (`S1`)**, **Mobility & Traffic Tax (`S2`)**, **Hazards & Safety (`S3`)**, **15-Min Walkability (`S4`)**, **Building Sentiment (`S5`)**, and **Digital Connectivity (`S6`)**, paired with a clustered `1 km` / `2 km` neighborhood map, `Walk to Transit` routing, and automatic **Zero-Quota 4/6 Fallback** if Google Maps hits temporary quota limits.
* **Personalize, Field-Verify & Audit:** Switch between **Balanced**, **WFH**, **Commuter**, **Budget**, or **Custom** weights, apply `[Field-verified]` ocular overrides during actual condo viewings, and inspect sources or clear local/cloud data anytime via the in-app **Methodology, Data Sources & Privacy** sheet.
* **Save, Compare & Share:** Sync shortlisted units via Firebase Auth + Cloud Firestore, compare side-by-side in **Matrix** or mobile **9-slide Story Mode**, and share branded 2x-DPI PNG cards or Viber-ready summaries.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Run the development server (http://localhost:3000)
npm run dev
```

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Express + Vite dev server on port `3000` |
| `npm run build` | Build production frontend bundle (`dist/`) |
| `npm start` | Start production Node server (`server.ts`) |
| `npm run lint` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm test` | Run all 82 automated tests across 8 suites |

See **[Setup & Security](./wiki/Setup-and-Security.md)** for environment variable details and the production API key checklist.

---

## Tech Stack

* **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite 8 (Installable PWA), `@vis.gl/react-google-maps`, Lucide Icons
* **Backend:** Node.js + Express (`server.ts`) API proxy for Google Maps Platform, Gemini API, rental portal adapters, and PH hazard/transit pipelines
* **Auth & Database:** Firebase Authentication & Cloud Firestore (`firestore.rules`)
* **Testing:** Built-in `tsx --test` suite (`82` tests across `8` suites)
