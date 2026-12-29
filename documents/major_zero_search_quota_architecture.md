# [Major] Zero-Search-Quota Portal & Combined Deep Verify Architecture

> **Status:** Implemented

Eliminate every remaining default dependency on quota-limited Gemini Google Search grounding across the application by adding two empirically verified zero-block Philippine rental portals (**Hoppler** and **FilipinoHomes**) with cross-portal duplicate consolidation, addressing CloudFront/Cloudflare `403` blocks cleanly and legitimately, and upgrading **Deep Verify** to combine free spatial/terrain intelligence (**Open-Meteo Elevation**, **OpenStreetMap Overpass**, and building-level **PH News RSS**) with optional Gemini Search grounding.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All three architectural directions confirmed during clarification are locked into this plan, along with the empirical `403` Cloudflare/CloudFront root-cause investigation you requested. Review the strategy and trade-offs below before approving execution.

- **Confirmed Decision 1 — Expand Direct Portals (`Hoppler` + `FilipinoHomes`) & Consolidate Cross-Portal Duplicates**: Add **Hoppler** and **FilipinoHomes** alongside **Rent.ph** and **DotProperty** as the 4 default zero-quota live feeds, strengthen fuzzy cross-portal deduplication so identical listings posted across multiple sites merge into one card (showing all source badges and lowest rent), and decouple WAF-blocked portals (**Lamudi**, **Rentpad**, **Carousell**) from firing Gemini Search grounding by default.
- **Confirmed Decision 2 — Combined Deep Verify (Free Spatial/RSS + Optional Gemini Search)**: Instead of removing Gemini Search grounding from **Deep Verify**, combine a new **always-free Deep Spatial & Building Check** (Open-Meteo 5-point elevation basin check + OSM Overpass river/estero, fire-station, narrow-alley, and highway check + building-specific PH News RSS) with optional live Gemini Search grounding—so tapping **Deep Verify** always upgrades Pillar `S3` & `S6` cleanly even on free-tier API keys, and layers in live web citations whenever Search quota is available.
- **Confirmed Decision 3 — Retain Plain-Text Gemini JSON Synthesis**: Keep standard plain-text `gemini-helium` JSON synthesis (zero Search grounding quota) in default hazard and review checks, backed by the deterministic local baseline fallback.
- **Investigation Finding — CloudFront & Cloudflare `403` Root Cause**: Direct server probes confirmed `lamudi.com.ph` returns AWS CloudFront WAF `403` (`x-cache: Error from cloudfront`) and both `rentpad.com.ph` and `carousell.ph` return Cloudflare Managed Challenge `403` (`cf-mitigated: challenge`) at the edge on GCP/Cloud Run datacenter IPs—even on `/robots.txt` and `/sitemap.xml`. The plan documents legitimate, ToS-safe architectural paths (Client-Browser Open & Paste Bridge, optional env-gated free-tier Search Index API, and future affiliate feeds) while rejecting fragile proxy/CAPTCHA evasion anti-patterns.

---

## 1. Audit Findings & Core Concept

### Complete Codebase Audit of `google_search` Dependencies
An exhaustive audit of all 7 backend routes confirmed **exactly two** remaining call sites that invoke `tools: [{ type: 'google_search' }]`:

| Call Site | Trigger Behavior Today | Quota & UX Impact | Planned Resolution |
| --- | --- | --- | --- |
| **Discover Portal Search** (`SearchGroundedPortalAdapter`) | **Runs automatically** on every default Discover search (because `Lamudi`, `Rentpad`, and `Carousell` are checked by default) | Triggers an 8-second timeout stall on free keys, trips the global 10-minute Search cooldown, and displays a recurring amber quota warning banner | Default Discover to **4 zero-block direct portals** (`Rent.ph`, `DotProperty`, `Hoppler`, `FilipinoHomes`) with cross-portal consolidation; move WAF-blocked portals to opt-in + zero-block **Open & Paste** shortcuts |
| **Deep Web Verify** (`deepVerify: true` on Hazard Intelligence) | **Opt-in only** when user clicks **Deep Web Verify** in Evaluate or Pillar `S3`/`S6` | Standard evaluations already consume **zero** Search quota, but clicking **Deep Web Verify** stalls up to 20s and fails on free-tier keys | Upgrade into **Combined Deep Verify**: always runs free Open-Meteo Elevation + OSM Overpass + Building RSS first, then opportunistically layers Gemini Search grounding if available |
| **Default Hazard Synthesis & All Other Routes** | Plain `gemini-helium` JSON synthesis (no `google_search` tool), Google Maps Places/Routes, Sakay.ph GTFS, local market medians | **Zero** Search grounding quota consumed | Keep as-is with deterministic local fallback |

### Empirically Verified Free Data Sources (Live Server Probes)
All candidate sources were probed directly from this server runtime before planning:
- **Verified `200 OK` Direct PH Rental Portals**: `rent.ph` (JSON-LD + SSR), `dotproperty.com.ph` (SSR HTML), `hoppler.com.ph` (`/condominiums-for-rent/<city>` + neighborhood slugs like `/makati/legaspi-village` and `/taguig/bgc-bonifacio-global-city`), and `filipinohomes.com` (`/for-rent/condominium/in-<city>-philippines`, rich mid-market `₱15k–₱35k` inventory).
- **Verified `200 OK` Free Spatial & Hazard APIs**:
  - **Open-Meteo Elevation API** (`api.open-meteo.com/v1/elevation`): Zero-key 5-point terrain elevation & micro-basin dip profile (`<300ms`).
  - **OpenStreetMap Overpass API** (`overpass-api.de/api/interpreter` with proper `User-Agent` & `Accept: application/json`): Zero-key live distance to rivers/esteros/canals (`<= 800m`), fire stations (`<= 2 km`), narrow/service access lanes, and major arterial highways (`<= 250m`).
  - **Google News PH RSS** (`news.google.com/rss/search`): Zero-key live Philippine news XML for building-specific fire, flood, outage, construction, and ISP/PMO coverage.
- **Explicitly Rejected After Live Probe**: Bing Search RSS (`format=rss`) returned anti-bot decoy results and carries non-commercial ToS restrictions; `reddit.com` JSON/RSS returned `403` from datacenter IP; `onepropertee.com`, `ohmyhome.com`, `fazwaz.ph`, and `housinginteractive.com.ph` returned `403`/`405`.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Zero-Stall, Zero-Warning Discover Search**:
   - User searches any Metro Manila neighborhood (e.g., *Salcedo Village, Makati* or *Greenfield, Mandaluyong*).
   - Discover queries all **4 direct zero-block portals** (**Rent.ph**, **DotProperty**, **Hoppler**, **FilipinoHomes**) in parallel with zero Gemini Search quota usage and returns merged results in ~1.5–2.5 seconds.
   - **Cross-Portal Consolidation**: When the same unit (same normalized condo/tower, unit type, similar floor area `±2 sqm`, and rent within `±8%`) appears across multiple portals, Discover consolidates them into **one clean listing card** displaying multiple clickable source pills (e.g., `Hoppler` + `FilipinoHomes` + `DotProperty`), keeping the lowest observed rent and best furnishing/sqm metadata.
   - **WAF-Protected Portals (`Lamudi`, `Rentpad`, `Carousell`, `Facebook Marketplace`)**:
     - Separated cleanly inside Filters under **"External & Opt-In Sources"** (unchecked by default so normal searches never stall or throw quota warnings).
     - Includes clean **Open & Paste** quick-launch links pre-filtered to the user's searched area and budget (opening cleanly in the user's real browser with zero `403` block) right next to **"Paste Listing"**.
     - Users with a billing-enabled Gemini key (or an optional configured Search API key) can still toggle `Lamudi`, `Rentpad`, or `Carousell` on to include web-indexed snippets on demand.

2. **Combined Deep Verify in Evaluate & Pillar `S3`/`S6`**:
   - Tapping **Deep Verify** (renamed cleanly from *Deep Web Verify* to **Deep Verify**) immediately runs **Layer 1 (Free Live Spatial & Building Check)**:
     - Queries **Open-Meteo** for exact site elevation and surrounding 300m basin gradient (flagging low-lying flood basins `<= 5m` or depression bowls to cross-check UP NOAH).
     - Queries **OSM Overpass** for nearest river/estero distance, nearest BFP/volunteer fire station distance, and narrow alley/arterial exposure.
     - Runs targeted **building-name PH News RSS** queries for hyper-local outages, construction, or building news.
   - In parallel (when not in cooldown), it opportunistically runs **Layer 2 (Gemini Search Grounding)** to cross-check street-level NOAH nuances and niche building fiber ISPs.
   - **Result**:
     - If **both layers** succeed: Provenance shows **"Deep Verified (Spatial + Live Web)"** with combined OSM/Elevation telemetry and web citations.
     - If **Layer 2 hits 429 quota** (free-tier key): Provenance cleanly upgrades to **"Deep Verified (Terrain, OSM & PH Records)"** with all new elevation, waterway, fire-station, and building-RSS evidence persisted—showing a calm informational note rather than a failed error banner!

### Visual Identity & Responsive Compliance
- Follows existing warm editorial light theme (`bg-[#FAFAF9]`, crisp `bg-white border-slate-200` surfaces, `#0F766E` active teal) and all rules in **Project Rules**:
  - Portal filter groups keep category labels stacked **above** borderless `rounded-xl min-h-[40px]` Maps-standard chips.
  - Multi-source consolidated listing cards wrap portal links naturally with zero ellipsis truncation and zero squeezed headers.
  - New spatial evidence inside Pillar `S3` (Site Elevation, Nearest Waterway/Estero, Nearest Fire Station) renders as clean, concise hairline-separated single-line readouts inside the existing lower evidence/verification section—never crowding the primary stepped hazard gauges above the fold.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Four Direct PH Portals + Fuzzy Cross-Portal Consolidation**
  - *Chosen Approach*: Add **Hoppler** and **FilipinoHomes** adapters alongside **Rent.ph** and **DotProperty**, and upgrade `deduplicateListings` to normalize developer/tower aliases (e.g., `"SMDC Jazz Residences"` ↔ `"Jazz Residences"`, `"Avida Towers Centera"` ↔ `"Centera"`) with `±2 sqm` and `±8%` rent matching, preserving all distinct source URLs on one card.
  - *Why*: Doubles direct inventory breadth (Hoppler covers Makati/BGC/Ortigas/Alabang towers strongly; FilipinoHomes covers affordable `₱15k–₱35k` units strongly) while eliminating duplicate broker spam across portals.
  - *Alternatives Considered*: Keeping only 2 portals (narrower inventory in Mandaluyong/QC/Pasig) or keeping `SearchGroundedPortalAdapter` on by default (breaks on free keys and adds 8s latency).

- **Decision 2 — How to Handle `403` Cloudflare & CloudFront Blocks Legitimately**
  - *Root Cause Found*: `lamudi.com.ph` uses AWS CloudFront WAF edge IP/ASN blocking; `rentpad.com.ph` and `carousell.ph` enforce Cloudflare `cf-mitigated: challenge` (TLS JA3/JA4 + interactive Turnstile JS challenge). Tweaking HTTP headers (`User-Agent`, `Referer`, cookies) **cannot** bypass edge ASN/Turnstile enforcement.
  - *Chosen Legitimate 3-Tier Strategy*:
    1. **Immediate (Zero Cost, Always Works) — Client-Browser Open & Paste Bridge**: Generate pre-filtered area/budget deep links for Lamudi, Rentpad, Carousell, and Facebook Marketplace so the user's residential browser loads them with zero `403`, paired with one-tap paste into our zero-cost **Paste Listing Sheet** (auto-stripping PII and updating barangay medians).
    2. **Optional Env-Gated Upgrade (Zero Gemini Quota) — Free-Tier Search Index Adapter**: Design the search-portal interface to accept an optional official search index key (e.g., Brave Search API free tier at 2,000 req/mo or Google Programmable Search at 100 req/day) cached 48 hours, with opt-in Gemini Search grounding as fallback when explicitly enabled.
    3. **Long-Term Production Path — Official Partner/Syndication Feeds**: Apply for publisher/affiliate XML feeds if commercializing.
  - *Explicitly Rejected*: Residential proxy networks, third-party CAPTCHA-solving APIs, and stealth headless browser evasion (violate portal ToS, add recurring proxy bills, brittle in Cloud Run containers).

- **Decision 3 — Combined Deep Verify (Additive, Never Destructive)**
  - *Chosen Approach*: Always execute free **Open-Meteo Elevation + OSM Overpass + Building RSS** on Deep Verify, and merge live Gemini Search grounding results on top when quota permits.
  - *Why*: Guarantees every user (free or paid key) gets genuine, measurable new evidence when tapping **Deep Verify**, eliminates dead-end 429 failures, and rewards billing-enabled keys with full live web synthesis.
  - *Alternatives Considered*: Removing Deep Verify completely (loses valuable on-demand verification) or keeping Search-only Deep Verify (stays broken on free-tier keys).

- **Decision 4 — Preserve Plain-Text Gemini JSON Synthesis with Local Fallback**
  - *Chosen Approach*: Keep `ai.interactions.create` on `gemini-helium` without `tools` for summarizing pre-fetched RSS + OSM + Elevation + Google Reviews evidence, falling back cleanly to deterministic summaries whenever plain LLM is unavailable.
  - *Why*: Standard text generation uses separate, generous free-tier quota (not Search grounding quota) and produces far cleaner resident review & chokepoint summaries than regex alone.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture & Data Flow

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 DISCOVER: ZERO-QUOTA 4-PORTAL CONSOLIDATION                  │
│                                                                              │
│  Default Direct Feeds (Parallel, 0 Gemini Quota, 48h Market Cache):          │
│   ├─► Rent.ph Adapter        (JSON-LD + SSR HTML)                            │
│   ├─► DotProperty Adapter    (SSR HTML)                                      │
│   ├─► Hoppler Adapter        (City + Neighborhood SSR HTML)      [NEW]       │
│   └─► FilipinoHomes Adapter  (City Condo SSR HTML)               [NEW]       │
│                                                                              │
│  Cross-Portal Consolidator:                                                  │
│   └─► Alias normalization + ±2 sqm + ±8% rent merge ──► Multi-source card   │
│                                                         (lowest rent + links)│
│                                                                              │
│  WAF-Blocked Portals (Lamudi / Rentpad / Carousell / FB — NEVER Auto-Fired): │
│   ├─► Client-Browser Pre-Filtered Deep Links ──► One-Tap Paste Parser (Free) │
│   └─► Opt-In Only: Optional Free Search API / Opt-In Gemini Search Grounding │
└──────────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────────┐
│            HAZARD & ISP: COMBINED DEEP VERIFY PIPELINE (30-Day Cache)        │
│                                                                              │
│  Automatic Evaluate (0 Search Quota):                                        │
│   └─► Phase A (West Valley Fault + UP NOAH + PH News RSS + TXTFIRE + Fiber)  │
│       ──► Phase B (Plain gemini-helium JSON Synthesis / Local Fallback)      │
│                                                                              │
│  On-Demand "Deep Verify" Tap (Combined Free Spatial + Optional Live Web):    │
│   ├─► Layer 1 (ALWAYS FREE, Parallel, 6h Spatial Cache):                     │
│   │    • Open-Meteo Elevation API  ──► Site meters + 300m basin dip check    │
│   │    • OSM Overpass API          ──► Nearest river/estero, fire station,   │
│   │                                    narrow alley & highway distances      │
│   │    • Building-Name PH News RSS ──► Targeted tower/street incidents       │
│   │                                                                          │
│   └─► Layer 2 (OPPORTUNISTIC, Cooldown-Guarded):                             │
│        • Gemini Search Grounding   ──► Street-level NOAH + niche ISPs + URLs │
│        • On 429/timeout: gracefully returns Layer 1 + Plain Synthesis        │
│          marked "deep_spatial_verified" (zero destructive failure)           │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & Caching Strategy
- **Extended Portal Union**: Expand `ListingPortal` to include `'hoppler'` and `'filipinohomes'` alongside `'rent_ph'`, `'dotproperty'`, `'lamudi'`, `'rentpad'`, `'carousell'`, and `'facebook_paste'`, keeping 48-hour query caching and `dedupeKey` price-drop tracking intact.
- **Fuzzy Building Alias Key**: Strip common developer prefixes (`SMDC`, `Avida`, `Alveo`, `DMCI`, `Megaworld`, `Robinsons`), `"Tower N"` / `"Residences"` variations, and match listings across portals within `±2 sqm` and `±8%` rent so duplicate postings consolidate cleanly.
- **Extended Hazard Telemetry Fields**:
  - `dataSourceMode`: `'direct_ph' | 'deep_spatial_verified' | 'deep_web_verified'`
  - `elevationMeters`: exact site elevation from Open-Meteo + `basinDipMeters` (difference vs. 300m neighbors)
  - `nearestWaterway`: `{ name: string; distanceMeters: number } | null` from OSM Overpass
  - `nearestFireStation`: `{ name: string; distanceMeters: number } | null` from OSM Overpass
  - **Spatial Cache (6-Hour In-Memory TTL, keyed by `lat.toFixed(3),lng.toFixed(3)`)**: Prevents redundant Open-Meteo / Overpass calls when re-evaluating nearby towers in the same block; zero Google Maps payloads persisted.
- **Strict Input & URL Hygiene**: Validate all parsed portal URLs with `isSafeHttpUrl` (HTTPS/HTTP only), strip PII (`stripPii`) from every Hoppler/FilipinoHomes listing snippet, enforce strict timeouts (`6s–8s`) on every outbound adapter so one slow portal never blocks Discover or Deep Verify.

### Verification Plan (Upon Approval)
1. **Unit & Parser Tests**: Add automated test coverage for `HopplerAdapter`, `FilipinoHomesAdapter`, fuzzy cross-portal deduplication (merging duplicate units across 2+ portals into multi-source cards), Open-Meteo elevation basin risk classification, and OSM Overpass waterway/fire-station distance parsing.
2. **Zero-Search-Quota Verification**: Confirm default `POST /api/listings/discover` and default `POST /api/intelligence/hazards-and-sentiment` make **zero** `google_search` calls and return `200 OK` cleanly with zero quota warnings.
3. **Combined Deep Verify Verification**: Confirm tapping **Deep Verify** enriches Pillar `S3` with real site elevation, nearest river/estero, and nearest fire station even when Gemini Search grounding returns `429` or is in cooldown, and upgrades smoothly when Search quota is available.
4. **Build, Lint & Regression Check**: Run full test suite (`npm test`), TypeScript check (`npm run lint`), and production build (`npm run build`) with zero regressions.
