# [Major] Direct Hazard & ISP Intelligence Pipeline

> **Status: Implemented** — Zero-Search-quota Direct PH Data pipeline (PHIVOLCS West Valley Fault geometry, Metro Manila UP NOAH barangay flood index, Google News PH RSS, historical `txtfire.net` WP JSON, Metro Manila Condo Fiber Registry + Google Reviews extraction, plain `gemini-helium` JSON synthesis) and opt-in **Deep Web Verify** are live in production.

Replace quota-dependent Gemini web search on every hazard check with a fast, deterministic, zero-Search-quota backend pipeline powered by direct Philippine data sources—while preserving an opt-in **Deep Web Verify** action for users who want live web grounding on demand.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All three core architectural choices from clarification are locked in below. Review the pipeline behavior, scoring safeguards, and UI placement before approving execution.

- **Confirmed Decision 1 — Direct-First Execution + Optional Deep Web Verify**: Every automatic hazard check runs 100% on free direct sources (zero Gemini Search grounding quota consumed). Gemini Search grounding only executes when the user explicitly taps **Deep Web Verify** inside Evaluate or Pillar `S3` / `S6`.
- **Confirmed Decision 2 — Hybrid Local + Live Free Hazard Data**: Fault distance uses a server-side PHIVOLCS West Valley Fault polyline (exact distance in meters); flood risk combines a curated Metro Manila UP NOAH barangay/corridor susceptibility index with live Google News PH RSS flood reports; fire risk, utility outages, and construction use live Google News PH RSS plus historical `txtfire.net` WordPress fire alert logs.
- **Confirmed Decision 3 — Zero-Search Fiber ISP Detection (`S6`)**: Fiber ISP availability and indoor mobile signal are populated from Google Reviews keyword extraction + a curated Metro Manila condo/CBD fiber registry + manual ocular toggles, without requiring paid web search.
- **Default Safeguard — Graceful RSS & Plain-LLM Failure Handling**: If Google News PH RSS or plain Gemini synthesis is slow or unreachable, deterministic fault geometry, barangay flood baselines, condo fiber matches, and keyword-extracted review insights still return immediately—never leaving Pillar `S3` or `S6` blank.

---

## 1. Overview & Core Concept

- **What It Does**: Eliminates `429 RESOURCE_EXHAUSTED` hazard check failures on free-tier Gemini API keys by pulling real Philippine hazard, fire, utility, and connectivity signals directly on the server instead of routing every evaluation through Google Search grounding.
- **Target Audience / Persona**: Metro Manila renters evaluating multiple condos across Discover, Evaluate, and Compare who expect instant, reliable `S3` (Hazards, Resilience & Safety) and `S6` (Digital Connectivity) scores without hitting API billing walls.
- **Key Value**:
  - **Zero Search Quota Failures**: Standard evaluations never consume Gemini Search grounding quota, preserving it exclusively for explicit **Deep Web Verify** clicks or Discover portal search.
  - **Faster & More Repeatable Results**: Deterministic perpendicular distance to the West Valley Fault and cached direct RSS/TXTFIRE lookups return in ~2–4 seconds instead of timing out on 429 retry loops.
  - **Real Source Citations**: Every fire, flood, or outage signal pulled from Google News PH RSS or `txtfire.net` attaches clickable article links directly inside Pillar `S3`.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Automatic Hazard Check (Zero-Search Default)**:
   - User evaluates any building from Discover, Search, or Map Pin.
   - Stage 1 runs Google Maps Places/Routes + Sakay.ph GTFS route coverage as today.
   - Stage 2 automatically runs the **Direct Hazard & ISP Pipeline**: computes exact distance to the West Valley Fault, looks up the barangay's UP NOAH flood baseline, fetches live Google News PH RSS + historical TXTFIRE logs, checks the Metro Manila condo/CBD fiber registry + Google Reviews, and uses plain `gemini-helium` JSON synthesis (no Search tool) to produce clean summaries.
   - **Result**: No scary amber 429 quota banner on normal evaluations; `S3` (Flood, Fault, Fire, Outages) and `S6` (Fiber ISPs & Indoor Signal) populate cleanly with clickable PH news / TXTFIRE citations.
2. **Optional Deep Web Verify (User-Initiated)**:
   - Inside Pillar `S3` and Pillar `S6` detail sheets (and in a subtle inline provenance row on Evaluate), users see a quiet source indicator (`Direct PH Data` vs. `Deep Web Verified`) alongside a standard **Deep Web Verify** action button.
   - Tapping **Deep Web Verify** explicitly invokes Gemini Search grounding (`forceDeepVerify: true`) to cross-check street-level UP NOAH nuances, hyper-local street outages, or niche building fiber providers, updating the 30-day hazard cache on success.
   - If the attached API key has exhausted Search grounding quota, **Deep Web Verify** shows a clean, non-destructive inline notice while keeping all Direct PH Data scores intact.
3. **Ocular Field Verification**:
   - Users can still override any `S3` or `S6` field (Flood, Fault, Fire Risk, Sprinklers, Narrow Alley, Fiber ISPs, Indoor 5G) during viewing; ocular overrides continue to take top precedence and display `[Field-verified]`.

### Visual Identity & Responsive Compliance
- **Theme & Tokens**: Continues the warm editorial light palette (`bg-[#FAFAF9]`, crisp `bg-white border-slate-200` surfaces, brand teal `#0F766E` active actions, semantic amber/red/emerald hazard severity dots).
- **Zero Squeezed Layouts & Zero Ellipsis**: Source provenance indicators and the **Deep Web Verify** action button sit on their own clean horizontal band (never crammed beside building titles or scores), using `min-h-[40px]` touch targets and natural text wrapping across Mobile, Tablet, and Desktop.
- **Unified Chip Discipline**: Provenance badges and interactive controls strictly follow the borderless `rounded-xl` Maps chip standard where applicable, with utility action buttons (`Deep Web Verify`, `Enter S3 Manually`) placed on their own dedicated action row.
- **Interactive Feedback**: Stage-specific progress copy (`Checking West Valley Fault, UP NOAH flood index, PH News fire alerts & fiber registry...`), smooth button spinner while Deep Web Verify runs, and concise completion toasts.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Direct PH Pipeline as Primary Engine, Gemini Search as Opt-In Deep Verify**
  - *Chosen Approach*: Default every evaluation to direct free fetches + plain `gemini-helium` synthesis; invoke `google_search` only on explicit **Deep Web Verify**.
  - *Why*: Eliminates the #1 cause of hazard check failures (free-tier Search grounding 429 limits) and speeds up evaluations by 3–5x while keeping Search grounding available for billing-enabled keys.
  - *Alternatives Considered*: Keeping Search-first with fallback (still wastes quota and adds latency on every check before falling back) or removing Search completely (loses optional street-level web verification for users who do have paid keys).

- **Decision 2 — Deterministic PHIVOLCS West Valley Fault Polyline Geometry**
  - *Chosen Approach*: Embed a high-resolution coordinate trace of the Metro Manila West Valley Fault (from Rodriguez/San Mateo through Quezon City, Marikina, Pasig, Taguig/BGC East, Muntinlupa, and San Pedro) and compute exact point-to-segment Haversine distance in meters (`< 200m`, `200m–1km`, `> 1km`).
  - *Why*: The fault trace is geologically static; computing perpendicular distance mathematically is instantaneous, 100% consistent across runs, and eliminates LLM geographic hallucinations.
  - *Alternatives Considered*: Relying on LLM memory (can misestimate 200m vs. 1km boundaries near Pasig/Taguig/Marikina).

- **Decision 3 — Multi-Signal Flood & Fire Fusion (Local Index + Live PH News RSS + TXTFIRE Archive)**
  - *Chosen Approach*:
    - **Flood**: Match barangay/city against a curated Metro Manila UP NOAH susceptibility table (covering all 16 NCR cities + Pateros and major flood-prone/elevated barangays), then corroborate or escalate if recent Google News PH RSS reports recurring severe barangay flooding.
    - **Fire**: Query Google News PH RSS for rolling 36-month confirmed structural fire alarms (`1st alarm` through `Task Force Alpha+`, filtering out grass/rubbish fires and negative alarms) plus `txtfire.net`'s free WordPress JSON API (`categories=3`) for historical corridor context.
  - *Why*: Google News PH RSS delivers live GMA, ABS-CBN, Inquirer, Philstar, and BFP headlines at zero cost, while `txtfire.net`'s archive (through July 2022) adds historical fire-corridor memory without scraping paywalled sites.
  - *Alternatives Considered*: Downloading multi-hundred-MB UP NOAH shapefiles at runtime (slow cold starts, heavy memory footprint) or using news RSS alone (misses well-known low-lying UP NOAH flood zones during dry months).

- **Decision 4 — Three-Layer Fiber ISP Detection (`S6`)**
  - *Chosen Approach*: Merge (1) confirmed fiber provider mentions extracted from Google Reviews, (2) a curated Metro Manila condo/developer/CBD fiber availability registry (covering major Ayala/Avida/Alveo, DMCI, SMDC, Megaworld, Robinsons, Rockwell, Federal Land, and key CBD corridors), and (3) user ocular overrides. Clearly label registry matches as *"Area / Building Fiber Registry (verify slot availability with PMO)"*.
  - *Why*: Telecom availability checkers are behind captchas with no public API; combining review evidence with a transparent Metro Manila condo registry gives WFH renters accurate starting data without fabricating unverified claims.
  - *Alternatives Considered*: Leaving `S6` completely blank until manual ocular entry (reduces usefulness when screening listings online before visiting).

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture & Data Flow

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                          EVALUATE / PILLAR UI                             │
│  [Auto Evaluate] ──► Direct PH Pipeline    [Deep Web Verify] ──► Opt-In   │
│  Provenance Chip: "Direct PH Data" / "Deep Web Verified"                  │
└───────────────────────────────┬──────────────────────────┬────────────────┘
                                │                          │
                                ▼                          ▼
┌───────────────────────────────────────────────────────────────────────────┐
│              EXPRESS HAZARD INTELLIGENCE ENDPOINT (30-Day Cache)          │
│                                                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │            PHASE A: ZERO-QUOTA DIRECT PH FETCHERS (Parallel)        │  │
│  │                                                                     │  │
│  │  1. West Valley Fault Geometry  ──► Exact meters to nearest segment │  │
│  │     (PHIVOLCS NCR polyline)         (<200m / 200m-1km / >1km)       │  │
│  │                                                                     │  │
│  │  2. UP NOAH Barangay Flood Index ─► Curated NCR barangay/corridor   │  │
│  │     (16 NCR cities + key brgys)     baseline (low / medium / high)  │  │
│  │                                                                     │  │
│  │  3. Google News PH RSS Fetcher ───► Live 36m PH news XML queries:   │  │
│  │     (news.google.com/rss/search)    • Barangay structural fire logs │  │
│  │                                     • Flood & Meralco/water outages │  │
│  │                                     • Nearby major construction     │  │
│  │                                                                     │  │
│  │  4. TXTFIRE Historical API ───────► txtfire.net WP JSON (cat=3)     │  │
│  │     (timeout-guarded 3.5s)          historical corridor context     │  │
│  │                                                                     │  │
│  │  5. Condo Fiber & Review Extractor► Google Reviews ISP/5G regex +   │  │
│  │                                     Metro Manila condo fiber table  │  │
│  └──────────────────────────────────┬──────────────────────────────────┘  │
│                                     ▼                                     │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │        PHASE B: PLAIN GEMINI JSON SYNTHESIS (Zero Search Quota)     │  │
│  │  • Model: gemini-helium (response_format: application/json)         │  │
│  │  • Input: Fetched RSS headlines + TXTFIRE hits + Google Reviews +   │  │
│  │    deterministic fault meters + flood baseline                      │  │
│  │  • Output: Strict structured fire tier/count (filtering false/grass │  │
│  │    alarms), outage clusters, concise summaries, sentiment summary   │  │
│  │  • Fallback: Deterministic rule engine if plain LLM is unavailable  │  │
│  └──────────────────────────────────┬──────────────────────────────────┘  │
│                                     │                                     │
│  ┌──────────────────────────────────┴──────────────────────────────────┐  │
│  │      OPTIONAL PHASE C: DEEP WEB VERIFY (Only on user button click)  │  │
│  │  • Model: gemini-helium + tools: [{ type: 'google_search' }]        │  │
│  │  • Refines street-level NOAH, ISP & citations; preserves Direct     │  │
│  │    PH Data cleanly if Search quota returns 429                      │  │
│  └─────────────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────────┘
```

### Data Model & Caching Strategy
- **Hazard Profile Cache (30-Day TTL)**: Extends cached hazard records with a `dataSourceMode` field (`'direct_ph' | 'deep_web_verified'`), `faultDistanceMeters`, and clickable `hazardCitations` sourced from real RSS/TXTFIRE links. Zero Google Maps Places or Routes payloads are stored on disk.
- **RSS & TXTFIRE Short-Term Request Cache (6-Hour In-Memory TTL)**: Deduplicates repeated barangay queries across units in the same neighborhood so comparing 3 condos in the same barangay makes only one outbound RSS fetch.
- **Deterministic Guardrails**:
  - West Valley Fault tier is anchored by computed segment distance (`< 200m` → `lt_200m`, `200m–1000m` → `200m_to_1km`, `> 1000m` → `gt_1km`) and never downgraded by LLM guesswork.
  - Fire risk explicitly excludes negative alarms, false alarms, and grass/rubbish fires before computing `fireIncidentCount36m` and `fireRiskTier` (`low` / `moderate` / `high`).

### Interactive Component & State Mapping
- **Evaluate Scorecard & Status Strip**:
  - Automatically runs Direct PH Data on location evaluation with no false quota warning.
  - Displays clean provenance metadata (`Direct PH Data` or `Deep Web Verified`) and a **Deep Web Verify** action button when the user wants to upgrade an evaluation with live Gemini Search grounding.
- **Pillar Detail Sheet (`S3` Hazards & `S6` Digital Connectivity)**:
  - Displays computed West Valley Fault distance (e.g., `~1.8 km from West Valley Fault trace`), UP NOAH barangay baseline + RSS flood citations, rolling 36-month PH News + TXTFIRE fire citations, and Condo Fiber Registry + Review ISP source transparency.
  - Includes a dedicated **Deep Web Verify** button alongside existing manual ocular overrides (`Field-verified`).
- **Verification & Automated Testing**:
  - Unit tests for West Valley Fault perpendicular point-to-segment distance across known NCR landmarks (e.g., Eastwood/Libis `< 1km`, Highway Hills Mandaluyong `> 1km`, Marikina/C5 boundary `< 200m`).
  - Unit tests for UP NOAH barangay flood matcher, Google News PH RSS XML parser (including false-alarm/grass-fire filtering), TXTFIRE historical matcher, and Condo Fiber Registry + Google Reviews ISP/signal extractor.
  - Integration test confirming `/api/intelligence/hazards-and-sentiment` returns `200 OK` with populated `S3` + `S6` fields and zero Gemini Search quota usage by default.
