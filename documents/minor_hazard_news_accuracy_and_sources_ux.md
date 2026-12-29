# [Minor] Hazard News Accuracy, Source Hygiene & S3 Sheet Polish

> **Status: Implemented** — Verified with `56/56` automated tests passing across 7 suites (`compile_applet` + `lint_applet` clean).

Eliminate false-positive hazard penalties caused by food, lifestyle, and policy news articles (such as restaurant reviews triggering a `Fire -25` penalty and PPP seminars triggering `Outages -5`), clean up truncated and duplicated source citations, replace misleading `"Using verified data"` copy with transparent provenance labeling, and fix Windows scrollbar arrows and top scroll-edge clipping in the Pillar Detail Sheet.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> **Please review these decisions before proceeding:**
>
> 1. **Strict Multi-Signal News Screening (Recommended)**: Require every Fire, Outage, and Construction headline to pass a **three-part gate**—(a) an explicit incident/disruption term (never bare `"fire"`, `"Meralco"`, `"Manila Water"`, or `"subway"`), (b) a lifestyle/corporate/halted-project exclusion filter, and (c) geographic relevance to the property's barangay or city—before it can penalize S3 or appear under Sources.
> 2. **Shorter Recency Window for Utilities & Works (Recommended)**: Keep the **36-month** rolling window for structural fires and severe floods (matching our Livability Index spec), while tightening Utility Outages and Nearby Construction advisories from 18–36 months down to **12 months** so stale maintenance or halted mega-projects stop polluting active evaluations.
> 3. **Transparent Footer & Provenance Copy (Recommended)**: Replace the blanket `"Using verified data"` footer label in the Pillar Detail Sheet with honest, pillar-specific provenance copy—clearly distinguishing deterministic spatial records (PHIVOLCS, UP NOAH, elevation) from automated PH news screening that renters can inspect and override.

---

## 1. Overview & Core Concept

During QA review of **Pillar S3 · Hazards, Resilience & Safety**, live news screening produced severe false positives on a real property:
- Two dining/lifestyle features (*"Brasa Martinez plays with fire"* and *"Liyab in BGC: A Filipino-Forward Tasting Menu Shaped by Fire and Intention"*) triggered **`Fire -25`**.
- A government seminar (*"PPP Center conducts Knowledge Session on PPP Code and IRR for Manila..."*) triggered **`Outages -5`**.
- An older explainer (*"MAP: Makati Subway Project"*) surfaced under `[Works]` alongside cross-city results.
- Citation strings duplicated publisher names (`[Fire · Philstar Life] ... - Philstar Life`) and sliced headlines mid-word (`... - Philip`, `... for Mani`).
- The sheet footer displayed `"Using verified data"` directly beneath those false positives, while Windows Chromium displayed native scrollbar arrows and an abrupt top card clip.

This minor release hardens the **Zero-Quota PH Hazard News Pipeline**, upgrades **Citation & Evidence Presentation**, and polishes **Pillar Detail Sheet** trust copy and scrolling ergonomics—without changing the core Livability Index math or adding any paid API calls.

---

## 2. User Experience & Visual Design

### Before vs. After — Pillar S3 Sources & Footer

```text
BEFORE (Observed QA Defects)                     AFTER (Proposed Refinement)
+-------------------------------------+ ||       +-------------------------------------+
| Hazards, Resilience & Safety 70 Fair| ||       | Hazards, Resilience & Safety 95 Exc |
| [Fire -25]  [Outages -5]            | ||       | No hazard penalties detected        |
+-------------------------------------+ ||       +-------------------------------------+
| (abrupt clipped card border)        | [^]      | ~~~~~~~ (soft top scroll fade) ~~~~ |
|                                     | ||       |                                     |
| Sources                             | ||       | Fire Risk History (Past 36 Months)  |
| [Fire · Philstar Life] Brasa        | ||       | Low (-0) · Auto                     |
| Martinez plays with fire - Philstar | ||       | No confirmed structural fire        |
| [Fire · Philippine Primer] Liyab in | ||       | reports found in PH news (36m).     |
| BGC: ... Shaped by Fire - Philip    | ||       |                                     |
| [Utility · (PPP) Center...] PPP     | ||       | Sources (when verified matches exist)|
| Center conducts ... for Mani        | ||       | [Fire] 2nd alarm blaze hits Brgy... |
| [Works · Rappler] MAP: Makati Sub.. | [v]      |        GMA News · Feb 2026          |
+-------------------------------------+          +-------------------------------------+
| Using verified data        [ Done ] |          | Spatial records + news   [ Done ]   |
+-------------------------------------+          +-------------------------------------+
  ^ False penalties, mid-word cuts,                ^ Zero false positives, full titles,
    duplicate outlets, OS arrow bar                  clean outlet + date, sleek bar
```

### Detailed UX & Visual Improvements

1. **Clean, Unwrapped Source Citations (Zero Mid-Word Truncation)**
   - Strip Google News RSS trailing ` - Publisher` / ` | Publisher` suffixes before formatting so outlets are never printed twice.
   - Normalize noisy outlet labels (e.g., removing stray leading parentheticals like `(PPP) Center of the Philippines`).
   - Remove the hard 110-character truncation slice; let clean headlines wrap naturally across lines per our zero-truncation standard.
   - Render each source row with a scannable two-line layout:
     - **Line 1**: Compact category tag (`Fire`, `Flood`, `Utility`, `Works`, `Building`) + full unwrapped headline link.
     - **Line 2**: Muted metadata line showing normalized publisher name and publication month/year (e.g., `GMA News Online · Feb 2026`).

2. **Direct Evidence Attribution on Active Penalties**
   - Whenever automated news signals actively drive a **Fire** (`moderate`/`high`) or **Outages** (`>= 1`) penalty in S3, display a subtle inline indicator right beneath that section's summary (e.g., *"Based on 2 matched headlines below — tap any tier above if this doesn't apply to the building"*), connecting the top penalty chip directly to its supporting links and empowering renters to override false alarms in one tap.

3. **Honest Provenance Copy (No False `"Using verified data"` Claim)**
   - Update the quiet footer status label when no user edits exist:
     - `S1`: `"Updates live as you edit"`
     - `S3`: `"Spatial records + public news"` (or `"Deep spatial + live web"` after Deep Verify)
     - `S2`, `S4`, `S5`, `S6`: `"Using live map & area signals"` (or `"Sample benchmark data"` for preset benchmarks)
   - Refine the S3 **Data Source & Verification** description to explicitly distinguish deterministic spatial datasets (PHIVOLCS West Valley Fault geometry, UP NOAH flood baseline, Open-Meteo elevation) from automated Philippine news screening.

4. **Sleek Arrow-Free Scrollbar (Windows & macOS) + Top Scroll-Fade Cue**
   - Scope standard `scrollbar-width: thin` strictly to Firefox/non-WebKit browsers via `@supports not selector(::-webkit-scrollbar)` so Chromium 121+ on Windows honors our `5px` arrow-free translucent thumb instead of reverting to the native Windows scrollbar with `▲`/`▼` buttons.
   - Add a matching top scroll-fade gradient mask inside the Pillar Detail Sheet body whenever the user has scrolled down (`scrollTop > 4`), eliminating the harsh border clip beneath the sticky header.

---

## 3. Key Product Decisions & Trade-Offs

| Decision | Chosen Approach | Why & Trade-Off Considered |
|---|---|---|
| **Fire headline matching** | Require explicit structural/emergency fire cues (`BFP`, `alarm`, `sunog`, `razes`, `guts`, `engulfs`, `fire hits`, `fire breaks out`, `firefighters`, `residential/condo/building fire`, casualties/damage) + culinary/lifestyle/idiom exclusions + lifestyle outlet blocklist + barangay/city match. | Bare `"fire"` matches restaurants, tasting menus, music, and idioms. A stricter positive + negative gate trades a tiny chance of missing an ambiguously titled headline for eliminating trust-destroying `-25` false positives. |
| **Utility outage matching** | Require an explicit disruption keyword (`power interruption`, `outage`, `brownout`, `blackout`, `water interruption`, `rotational water`, `scheduled maintenance`, `no water`) + exclude corporate/PPP/earnings/rate-hike news + 12-month recency + barangay/city match. | Matching bare `"Meralco"` or `"Manila Water"` treats corporate seminars and stock news as outages. Requiring disruption terms ensures `Outages -5` reflects real utility interruptions. |
| **Construction advisory matching** | Require active disruption terms (`road closure`, `reblocking`, `rerouting`, `lane closure`, `traffic advisory`, `excavation`, `pile driving`, `pipe laying`) + exclude halted/cancelled/explainer pieces (`MAP:`, `halted`, `scrapped`, `arbitration`) + 12-month window + local match. | Prevents old explainers about halted projects (like the Makati Subway) from appearing as active construction nuisances. |
| **Citation schema compatibility** | Keep `{ title, url }` intact and add optional structured fields (`category`, `source`, `publishedDate`) on citations, with graceful UI rendering for older saved items that only have `title` and `url`. | Zero breaking migration for previously saved evaluations in Firestore or local storage; newly fetched evaluations get rich, clean two-line source rows. |

---

## 4. Technical Architecture & Data Flow

```text
+------------------------------------------------------------------------+
| Zero-Quota PH Hazard News Pipeline                                     |
|                                                                        |
|  1. Targeted Google News PH RSS Queries (Barangay + City scoped)       |
|     - Fire/Flood (36m): incident verbs (sunog, "fire hits", BFP, baha) |
|     - Utility/Works (12m): outage & closure terms (interruption,       |
|       brownout, reblocking, "road closure")                            |
|                                                                        |
|  2. 3-Stage Headline Verification Gate (Pure Deterministic Functions)  |
|     [Stage A] Exclusion & Lifestyle/Corporate Outlet Filter            |
|               (blocks dining, chef, tasting menu, PPP seminar, halted) |
|     [Stage B] Strict Positive Incident Signal                          |
|               (Fire: structural/BFP/alarm | Outage: disruption term    |
|                | Works: active closure/reblocking)                     |
|     [Stage C] Local Geographic Relevance Check                         |
|               (headline matches property barangay or city token)       |
|                                                                        |
|  3. Citation Sanitizer (Zero Mid-Word Slicing)                         |
|     - Strip duplicate trailing " - Publisher" / " | Publisher"         |
|     - Normalize outlet name & format month/year from pubDate           |
|     - Emit full unwrapped headline + optional structured metadata      |
+-----------------------------------+------------------------------------+
                                    |
                                    v
+------------------------------------------------------------------------+
| PillarDetailSheet (S3 Hazards & Global Subtle Scrollbar)               |
|  - Top & bottom scroll-fade cues + arrow-free WebKit/Firefox scrollbar |
|  - Inline news-match hint under Fire & Outages when penalties fire     |
|  - Clean unwrapped 2-line Sources list (tag + title / outlet · date)   |
|  - Honest pillar-specific footer provenance label                      |
+------------------------------------------------------------------------+
```

### Verification Plan (Upon Approval)
- **Automated Regression Tests**: Add targeted unit tests reproducing every screenshot defect (`"Brasa Martinez plays with fire"`, `"Liyab in BGC: A Filipino-Forward Tasting Menu Shaped by Fire and Intention"`, `"PPP Center conducts Knowledge Session on PPP Code and IRR for Manila Water"`, `"MAP: Makati Subway Project"`), confirming:
  - All four are rejected (zero Fire/Outage/Works penalties triggered).
  - Genuine Metro Manila incidents (BFP 2nd-alarm residential fires, Meralco scheduled power interruptions, MMDA road reblocking advisories) still pass cleanly.
  - Publisher suffix deduplication, outlet normalization, date formatting, and zero mid-word truncation pass.
- **Cache Freshness**: Bump the preview/hazard cache version so stale cached citations are automatically refreshed on next load.
- **Build & Visual Verification**: Run `compile_applet`, `lint_applet`, full `npm test`, and verify the S3 Pillar Detail Sheet cleanly on both mobile and desktop viewports.
- **Workspace Hygiene**: Delete the temporary chat screenshot (`public/assets/aistudio/image_b460b45e.png`) once verified, per Project Rule #1.
