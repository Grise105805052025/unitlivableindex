# [Minor] Brand, SEO, Social Share Metadata & Living Docs Alignment

> **Status: Implemented** (`2027-01-02`) — Track A public-launch blocker in `product_roadmap_proposals.md`. All brand/scoring alignment (`UN?T` brand + `Livable Index` scoring), `1200×630` `/og-preview.png` card, `robots.txt`, OpenGraph/Twitter/canonical/`WebApplication` JSON-LD metadata, `package.json` (`unit-livable-index` `0.1.0`), living docs sync (retaining POC status), 3 automated hygiene tests (`82/82` total), and 3-viewport simulated crawl verified.

Unify **UN?T** (product brand) and **Livable Index** (6-pillar 0–100 rental scoring) across browser metadata, OpenGraph/Twitter social share cards, Schema.org structured data, PWA manifest, and package metadata, while keeping the **Proof of Concept (POC)** status and correcting every stale count and outdated architecture reference in our living documentation.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All three product choices below were confirmed prior to drafting this plan. Review the summary and click **Proceed** to begin implementation, or request any adjustments first.

- **Confirmed Decision 1 — Brand vs. Scoring Framing**: **UN?T** is the product brand; **Livable Index** is the 6-pillar 0–100 scoring system. All HTML titles, OpenGraph/Twitter tags, JSON-LD, PWA manifest, README, and Wiki introductions will follow `"UN?T — Metro Manila Rental Livable Index"` (retaining the `UN?T` logo and short name everywhere).
- **Confirmed Decision 2 — Social Share Preview Card (`1200×630`)**: A clean brand-teal (`#0F766E`) scorecard preview featuring the official **UN?T** logo, a crisp 6-pillar Livable Index sample card, and clear Metro Manila rental tagline rendered at crisp `1200×630` resolution for Viber, Messenger, X/Twitter, LinkedIn, Slack, and Facebook link previews.
- **Confirmed Decision 3 — Release Status & Docs Scope**: Retain **Proof of Concept (POC)** across README, Wiki, and package versioning (`0.1.0`), focusing documentation edits strictly on brand-vs-scoring alignment and fixing stale numbers/outdated facts (`67`/`72` test counts, legacy 5-pillar / 8-slide architecture descriptions, and completed Release 1.0 foundations).
- **Platform Guardrail — Workspace Metadata**: AI Studio's internal workspace registration name remains unchanged to comply with runtime rules, while public-facing HTML, PWA, social cards, and documentation consistently present **UN?T** powered by the **Livable Index**.

---

## 1. Overview & Core Concept

- **What It Does**: Eliminates brand drift between **UN?T** and **Livable Index**, equips the web app with complete search engine optimization (SEO), rich social link preview cards (`og:image`, Twitter `summary_large_image`), dynamic canonical URL resolution, and `WebApplication` JSON-LD structured data, and brings all living documentation into numerical and architectural alignment with the current codebase.
- **Target Audience / Persona**: Metro Manila condo/apartment renters discovering links shared in Viber, Messenger, Reddit (`r/phinvest`, `r/RentPH`), Facebook groups, or Google Search, plus contributors and reviewers reading the repository README and Wiki.
- **Key Value**: Shared links display a trustworthy, unmistakable **UN?T** preview card instead of a blank text snippet; search engines index an accurate 6-pillar Metro Manila rental evaluator; and project documentation matches actual capabilities and test counts with zero contradictions.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Social Link Share Preview**: When a renter pastes the app URL into Viber, Messenger, Discord, Slack, X/Twitter, or Facebook, the platform unfurls a crisp `1200×630` brand-teal **UN?T** preview image, a concise 43-character title (`UN?T — Metro Manila Rental Livable Index`), and a 150-character 6-pillar summary.
  2. **Search Engine Snippet & Rich Metadata**: Search crawlers read the aligned `<title>`, 120–160 character meta description, dynamic canonical link, `robots.txt`, and `WebApplication` JSON-LD schema (highlighting Metro Manila rental evaluation, ₱0 free access, and all 6 pillars).
  3. **Browser Tab & Installed PWA**: Browser tabs, iOS Home Screen bookmarks (`apple-mobile-web-app-title`), and Android/Desktop installed PWAs consistently show **UN?T** (`UN?T — Metro Manila Rental Livable Index`) with updated 6-pillar manifest copy.
  4. **Documentation Reader**: Visitors opening the README, Wiki, or Master Implementation Plan see consistent **UN?T** / **Livable Index** framing, honest **Proof of Concept (POC)** status, accurate 6-pillar & 9-slide Story Mode descriptions, and up-to-date automated test counts.

- **Social Share Card (`1200×630`) Visual Identity**:
  - *Aesthetic Direction*: Crisp editorial utility matching the live app's calm, trustworthy analytical look.
  - *Color Palette & Mood*: Deep brand teal hero canvas (`#0F766E` → `#0D5C56` subtle gradient) paired with a crisp white (`#FFFFFF`) elevated Livable Index scorecard preview card, slate-900 typography, and unified 4-tier Emerald/Teal/Amber/Rose accents.
  - *Typography & Hierarchy*: Official **UN?T** logo lockup + `Plus Jakarta Sans` headline (*"Score any Metro Manila rental before you sign"*) on the left, balanced by a sharp 6-pillar Livable Index preview (`S1` Value · `S2` Mobility · `S3` Hazards · `S4` Walkability · `S5` Reviews · `S6` Fiber) on the right.
  - *Rendering Method*: Generated deterministically as a crisp PNG asset served statically by the app (zero blurry generative text artifacts, zero temporary mockup files left in artifacts).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Title & Description Length Discipline**
  - *Chosen Approach*: Set `<title>` / `og:title` / `twitter:title` to `"UN?T — Metro Manila Rental Livable Index"` (40 chars — within the optimal 30–60 char SEO window) and meta/OG/Twitter description to a crisp 150–158 character summary naming all six pillars (`rent value, rush-hour commute, flood/fault hazards, walkability, reviews, and fiber`).
  - *Why*: Prevents mid-sentence truncation on Google Search, Messenger, and X/Twitter while explicitly communicating both **UN?T** (brand) and **Livable Index** (scoring).
  - *Alternatives Considered*: Keeping the legacy 180-character 4-pillar description (truncated in SERPs and omits Sakay.ph transit and Fiber connectivity).

- **Decision 2 — Deterministic Crisp PNG for `og:image` (`1200×630`)**
  - *Chosen Approach*: Render the social preview card directly from our real brand logo, fonts, and teal design tokens into a dedicated static PNG (`1200×630`) exposed at `/og-preview.png` and referenced with explicit `og:image:width`, `og:image:height`, `og:image:type`, and `og:image:alt` tags.
  - *Why*: Guarantees pixel-sharp logo edges and legible numbers across Viber, Messenger, and X/Twitter, works identically in dev and production builds, and satisfies our rule of tracking only active app-used images.
  - *Alternatives Considered*: Dynamic per-request image generation on the server (unnecessary runtime overhead for a static landing card) or AI-generated mockup graphics (risks warped text/logo details).

- **Decision 3 — Canonical & OpenGraph URL Resolution**
  - *Chosen Approach*: Support server-side `APP_URL` injection when serving the HTML shell (so social crawlers that do not execute JavaScript receive exact absolute `og:url`, `og:image`, and `<link rel="canonical">` URLs when `APP_URL` is configured), plus lightweight client-side canonical sync (`window.location.origin + window.location.pathname`) as a fallback.
  - *Why*: Social unfurlers (Viber, Facebook, Slack, X) read raw HTML without running client JavaScript; absolute URLs when `APP_URL` is set ensure reliable image unfurling in production while remaining zero-config locally.
  - *Alternatives Considered*: Hardcoding a temporary preview URL (breaks when deployed to a custom domain) or relying only on client-side JS (invisible to non-JS social bots).

- **Decision 4 — Surgical Living Docs Alignment (Keep POC Status)**
  - *Chosen Approach*: Keep **Proof of Concept (POC)** labels intact, fix only stale numbers (`67`/`72` → live test count), fix outdated architecture facts (`5 pillars` → `6 pillars`, `8-slide` → `9-slide`, adding zero-quota PH hazard/Sakay.ph pipelines, Trust Sheet, and Graceful Quota Fallback), align **UN?T** vs. **Livable Index** wording, and update package metadata from `"react-example"` / `"0.0.0"` to `"unit-livable-index"` / `"0.1.0"`.
  - *Why*: Directly honors user preference to stay honest about POC status without inflating release labeling, while removing every inaccurate count or legacy reference.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Static & Server-Served SEO Shell                     │
│                                                                         │
│  HTML Head Entrypoint                                                   │
│   ├─ Title (40 chars) & Meta Description (150–158 chars)                │
│   ├─ OpenGraph (type, site_name, title, description, url, image 1200x630)│
│   ├─ Twitter / X Card (summary_large_image, title, description, image)  │
│   ├─ Schema.org JSON-LD (WebApplication, ₱0 Offer, Metro Manila scope)  │
│   └─ PWA Manifest Alignment (UN?T short_name + 6-pillar description)    │
│                                                                         │
│  Express HTML Serving (Dev & Production)                                │
│   ├─ Resolves absolute canonical / og:url / og:image from APP_URL       │
│   ├─ Serves /og-preview.png (1200×630) & /robots.txt statically         │
│   └─ Preserves no-cache HTML headers & immutable /assets/* caching      │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                Living Documentation & Metadata Alignment                │
│                                                                         │
│  Package Metadata ──▶ "unit-livable-index" v0.1.0 (POC semver)          │
│  README & Wiki    ──▶ UN?T brand + Livable Index scoring + live test #  │
│  Master Plan Doc  ──▶ 6 pillars (S1–S6), 9-slide Story Mode, fallback   │
│  Roadmap & Tests  ──▶ Check off Track A item + register SEO/hygiene     │
│                       tests + mirror identically to /documents/         │
└─────────────────────────────────────────────────────────────────────────┘
```

- **State & Runtime Impact**: Zero changes to the 6-pillar scoring math, Firestore schema, or interactive app workflows. All SEO metadata lives in the HTML shell, static public assets (`/og-preview.png`, `/robots.txt`), PWA manifest config, and a tiny non-blocking canonical URL sync helper on mount.
- **Crawler & Security Hygiene**: JSON-LD is authored statically as safe declarative JSON (no dynamic user input injected into script tags), `robots.txt` explicitly disallows `/api/` crawling while allowing the public web app, and `og:image` is verified under `dist/` after production build.

---

## 5. Verification & Simulated App Crawl Plan

1. **Automated Tests (`npm test`)**: Add 3 new automated checks to the backend/hygiene test suite verifying:
   - HTML head SEO & social tags (`<title>` 30–60 chars, meta description 120–160 chars, `og:title`, `og:description`, `og:image`, `twitter:card`, `twitter:image`, valid parseable `WebApplication` JSON-LD).
   - Static asset & package metadata presence (`/og-preview.png` exists with `1200×630` PNG dimensions, `/robots.txt` exists, `package.json` is no longer `react-example` / `0.0.0`).
   - Living docs count hygiene (no stale `67` or `72` test counts or `five transparent` / `8-slide` references remaining in README, Wiki, or Master Implementation Plan).
2. **Build, Typecheck & Native Production Boot**: Co-execute `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`), confirm `npm test` passes 100%, and verify `NODE_ENV=production` serving returns `/og-preview.png` (`200 image/png`), `/robots.txt` (`200 text/plain`), and properly populated HTML `<head>` tags.
3. **Mandatory Simulated App Crawl (3 Viewports)**: Per `project_rules.md` Section 5, run an ephemeral Playwright crawl across **Mobile (`390×844`)**, **Tablet (`768×1024`)**, and **Desktop (`1280×800`)** inspecting live rendered `document.title`, canonical link, JSON-LD parsing, `/og-preview.png` image load (`naturalWidth === 1200`, `naturalHeight === 630`), PWA manifest fetch, zero console/page errors, `0px` horizontal overflow, and smoke navigation across `Discover`, `Evaluate`, `Map Explorer`, `Saved`, `Compare`, and the `Trust & Methodology Sheet`.
4. **Post-Implementation Doc Sync**: Update this plan banner to `> **Status: Implemented**`, check off Track A in `product_roadmap_proposals.md`, update `test_proposal.md`, and mirror all updated docs identically between `/documents/` and the artifacts directory.
