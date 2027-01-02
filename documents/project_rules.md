# Project Rules

Standing workflow, documentation, and UX rules that apply across all future work on this project.

## 1. Persistent `/documents` & Artifacts Sync
- **`/documents` is the permanent source of truth**: All project artifacts must be mirrored in the project root `/documents` folder so they survive workspace resets and snapshots.
- **Auto-load on session resume**: Always load files from `/documents` into the AI Studio artifacts folder whenever any artifact is missing.
- **Sync on every plan or update**: Every time a new plan or artifact is created or updated, sync it immediately with `/documents` so both folders stay identical with zero missing files.
- **Mandatory post-implementation plan & doc sync**: Every time a feature or phase based on a `[Major]` or `[Minor]` plan is implemented—or modified during follow-up review—immediately update the plan artifact itself before finishing the turn: add/update a top-level `> **Status: Implemented**` (or phased status) banner directly beneath the `#` title, check off completed items, note any scope or UX adjustments made during implementation, sync `product_roadmap_proposals.md` and `test_proposal.md`, and mirror all changes identically between `/documents/` and the artifacts directory.
- **Only track app-used images (never reference screenshots or mockups)**: Only track documented plans, specifications, rules, and audits in `/documents` and the artifacts section—never keep generated mockup image files or temporary visual mockup docs in artifacts. Only track image files that are actively used by the app (such as `LOGO_1b0e8e4c.webp` and PWA icons) unless the user explicitly instructs otherwise. All chat-attached reference images saved under `public/assets/aistudio/` are ignored in `.gitignore` by default (with explicit `!` allowlist entries only for images used in the app) and must be deleted once the referenced concern is addressed.

## 2. Artifact Naming & Structure
- Do **not** include the application name or version numbers in artifact titles.
- Every artifact follows one of these categories:
  - **Master Implementation Plan** (`implementation_plan.md`) — Core architecture, tech stack, and modules.
  - **Project Rules** (`project_rules.md`) — Standing workflow, sync, and UX conventions (this file).
  - **Livability Index Calculation** (`livability_index_calculation.md`) — Authoritative scoring math, weights, penalties, overrides, and tiers.
  - **Product Roadmap Proposals** (`product_roadmap_proposals.md`) — Living to-do list and prioritized backlog.
  - **`[Major] <Name of Feature>`** (`major_<feature_slug>.md`) — Plan created **before** implementing any major feature.
  - **`[Minor] <Name of Feature>`** (`minor_<feature_slug>.md`) — Plan created **before** implementing any minor feature.
  - **Test Proposal** (`test_proposal.md`) — Living specification used to define automated and manual tests moving forward.
  - **`[Audit] [YYYY-MM-DD] <Audit Topic>`** (`audit_YYYY-MM-DD_<topic>.md`) — Point-in-time UX, layout, or quality audit reports prefixed with `[Audit]` followed by `[YYYY-MM-DD]` so follow-up analyses sort chronologically.

## 3. Navigation, Motion & State Standards
- **Peer Tabs vs. Nested Screens** *(Mobile & Tablet)*: Switching between root bottom tabs never displays a Back button. Display the mobile contextual Back button only when navigating into a nested screen inside a tab.
- **Standardized Nested Page Transition** *(All Screens)*: All nested pages must use the directional push/pop slide transition synchronized with the staggered header logo ↔ Back button swap, while root tab switches use a subtle quick fade.
- **State & Scroll Preservation** *(All Screens)*: Keep visited tabs alive and preserve per-tab UI state, inputs, viewport state, and scroll positions across tab switches.

## 4. UI/UX & Responsive Layout Standards

Viewport tiers referenced below:
- **Mobile**: `<640px` / `<768px` (portrait smartphones)
- **Tablet**: `640px–1023px` (landscape phones & tablets)
- **Desktop / Large Screens**: `>=1024px` (laptops & wide displays)
- **All Screens**: Universal across Mobile, Tablet, and Desktop

### 4.1 Layout Space, Wrapping & Anti-Squeeze Discipline
- **No Squeezed Text or "Chimney" Layouts** *(Mobile & Tablet; adaptable inline rows on Desktop)*:
  - Never pin action buttons (`Share`, `Save`, `Remove`), scores, or close icons beside titles/addresses in ways that crush text into narrow vertical columns while leaving dead whitespace underneath.
  - On **Mobile**, separate card/sheet headers into clean full-width bands (e.g., 100%-width identity block above a `grid-cols-2` action row, or a slim top status + `X` utility strip above a 100%-width unit name).
  - On **Tablet & Desktop**, action rows may sit inline (`sm:flex`) only when remaining horizontal width keeps titles unobstructed.
- **Above-the-Fold Prioritization & Adaptive Density** *(Mobile vs. Desktop / Large Screens)*:
  - On **Mobile** (and narrow **Tablet** portrait), collapse secondary parameter/search inputs into a compact summary bar with an explicit `Edit / Search` toggle when opening a unit from Discover, Saved, or Compare so the primary Scorecard appears immediately above the fold; render comparisons as zero-horizontal-scroll portrait stacks.
  - On **Desktop / Large Screens**, keep inputs expanded alongside sticky multi-column views (e.g., Evaluate + sticky Map Explorer) and render full multi-column comparison matrices.

### 4.2 Typography, Copy & Truncation
- **Zero Unintended Ellipsis Truncation** *(All Screens)*:
  - Avoid `truncate` and `line-clamp-*` on property names, tower numbers, addresses, autocomplete options, comparison headers, headlines, and citations. Let text wrap naturally (`leading-snug`, `leading-relaxed`, `text-balance`).
  - *Allowed exception*: Long user-authored viewing notes may collapse behind an explicit, accessible `"Read full note"` / `"Show less"` toggle.
- **Title-First Hierarchy & Zero Redundant Copy** *(All Screens)*:
  - Lead cards and scorecards with the primary entity name (`buildingName`), followed by full `address` and secondary provenance metadata (`Sample Benchmark` / `Live Evaluation`).
  - Never bake status suffixes (e.g., `(Sample Benchmark)`) into entity titles when already shown as metadata, and never repeat `barangay` when already contained inside `address`.
- **Zero Orphaned Separators (`·`)** *(All Screens — critical on Mobile & Tablet)*:
  - Never render standalone `<span>·</span>` elements as flex children inside `flex-wrap` rows where narrow widths can strand the dot on its own line. Either join text inline (`items.join(' · ')`) or separate items cleanly with spacing (`gap-x-2.5`).

### 4.3 Visual-First Telemetry & Chip Hierarchy
- **Visual Indicators Over Dense Text** *(All Screens)*:
  - Replace text-heavy telemetry, multi-clause formula strings, and raw enum tokens (`gt_1km`, `200m_to_1km`) with semantic icons, color-coded severity dots, Fiber signal bars, proportional SVG stacked weight bars, SVG score bars, and tier-colored Saved pillar indicators.
  - Humanize all risk/proximity labels (`Low`, `Moderate`, `High`, `> 1 km`, `200m–1km`, `< 200m`).
  - Adapt circular gauge sizes across viewports (`104px` on **Mobile**, `132px` on **Tablet & Desktop**) so adjacent confidence readouts remain balanced.
- **Labels Above Chips & Unified Chip Design (Maps Standard)** *(All Screens)*:
  - Always place category labels (`Popular Areas`, `Portals`, `Quick-Start Benchmarks`, `Nearby Layers`, `Presets`) cleanly **above** their chip groups—never inline on the same baseline.
  - All interactive chips across the app follow the **Maps chip design**: borderless `rounded-xl`, `min-h-[40px] px-3 text-xs font-medium`, soft slate fill when unselected (`bg-slate-100 text-slate-600 hover:text-slate-900`), and solid brand teal when active (`bg-[#0F766E] text-white`).
  - Never pre-select quick-shortcut chips (like `Popular Areas`) on initial load before the user actively chooses one.
  - Separate utility action buttons (`Walk to Transit`, `Drop Pin`, `Refresh Live Commute`) onto their own row apart from filter chips.

### 4.4 Scrollbar Hierarchy
- **One Distinct Primary Scrollbar** *(All Screens)*:
  - Keep the document's main vertical scrollbar native and distinct so users always recognize page depth.
- **Muted Nested Scrollbars (`.scrollbar-subtle`)** *(All Screens for vertical sheets/menus; Tablet & Desktop for wide tables)*:
  - Apply `.scrollbar-subtle` (thin `5px` translucent thumb on transparent track) to all nested vertical scroll containers (bottom sheets, modals, autocomplete dropdowns) and to wide horizontal comparison tables on **Tablet & Desktop**.
- **Clean Horizontal Swipe Rails (`.no-scrollbar` + Edge Fade)** *(All Screens)*:
  - Hide scrollbars completely on horizontal chip rails and swipe carousels (`MapExplorer` layers, `CompareStoryDeck`, `DiscoveryHighlightsCarousel`) and add a subtle right-edge fade cue where items overflow horizontally.

### 4.5 Touch Ergonomics, Inputs & Styling Hygiene
- **Touch Targets & Tactile Navigation** *(Mobile & Tablet)*:
  - Maintain `min-h-[40px]`–`min-h-[44px]` touch targets on all interactive buttons, chips, and icon controls.
  - Render a crisp top accent indicator bar and subtle tactile press feedback (`active:scale-95`) on active **Mobile** bottom navigation tabs.
- **Mobile Keyboard & Numeric Input Ergonomics** *(Mobile & Tablet)*:
  - Pair numeric inputs with `inputMode="numeric"` (or `"decimal"`) and inline unit adornments (`₱`, `sqm`, `/sqm`).
- **Tailwind-Only Styling Discipline** *(All Screens)*:
  - Avoid inline `style` attributes; use Tailwind utilities and responsive SVG `viewBox` graphics for dynamic widths, bars, and markers.

## 5. Verification & Simulated App Crawl Standards
- **Mandatory Simulated App Crawl for Planned Features**: Every time a `[Major]` or `[Minor]` feature based on an approved plan is implemented, run a real headless-browser **simulated app crawl** (Playwright) *in addition to* `npm run build`, `tsc --noEmit`, and `npm test` before marking the feature complete. Automated unit/API tests validate isolated logic and contracts, whereas a simulated crawl catches real user-facing regressions (CSS stacking/portal clipping, hidden-tab DOM collisions, modal scroll bleed, horizontal overflow, broken multi-screen state transitions, and responsive layout defects).
  - **Viewport Coverage**: Crawl across **Mobile (`390×844`)**, **Tablet (`768×1024`)**, and **Desktop (`1280×800`)**.
  - **Happy Path + Simulated Failure/Edge States**: Exercise the feature's real end-to-end user journeys—including simulated external failures or edge cases relevant to the feature (e.g., `429` quota exhaustion, API errors, empty states, recovery retries, tab-switching state preservation, and modal/sheet interactions)—plus smoke navigation across neighboring tabs (`Discover`, `Evaluate`, `Map Explorer`, `Saved`, `Compare`).
  - **Required Runtime Assertions**: Verify zero uncaught page errors or unexpected console errors, `0px` horizontal overflow (`scrollWidth <= clientWidth`), `>=44px` tap targets on new/modified controls, unclipped modals/portals, and—whenever server or routing code changes—a real `NODE_ENV=production` boot & shutdown smoke check.
  - **Always Summarize Crawl Results for the User**: Always include a brief, plain-language summary of the crawl results in **paragraph form** in the final response (covering viewports passed, key flows/edge cases verified, and any issues caught or fixed—no tables, bullet lists, or raw telemetry dumps).
  - **Scope & Hygiene**: Required for all planned `[Major]` and `[Minor]` features (pure doc-only updates or trivial text tweaks may skip it unless layout/UI is affected). Keep crawl scripts ephemeral and never leave temporary screenshots or scratch files in `/documents`, `/public`, or the artifacts folder.

## 6. Reusable Project Workflows & Skills
- **Full-App UI/UX Consistency Audit (`workflow_ui_ux_audit.md`)**:
  - **Triggers**: *"run the UI/UX audit workflow"*, *"run `/ui-ux-audit`"*, or any request for a full QA + UI/UX Designer + Product Manager app crawl and review.
  - **Required Procedure**: Read `/documents/workflow_ui_ux_audit.md` first, crawl all features across Mobile (`390×844`), Tablet Portrait (`768×1024`), Tablet Landscape (`1024×768`), and Desktop (`1280×800`), visually inspect all screenshots, delete temporary scratch screenshots immediately afterward, and hand off a synced `[Audit] [YYYY-MM-DD]` report (`audit_YYYY-MM-DD_<topic>.md`) + reviewable remediation plan (`RequestFeedback: true`) before making any code edits.
- **README, Wiki & Walkthrough Media Refresh (`workflow_docs_and_wiki_sync.md`)**:
  - **Triggers**: *"run `/update-wiki-videos`"*, *"update the README and wiki"*, or *"refresh the docs and walkthroughs"*.
  - **Required Procedure**: Read `/documents/workflow_docs_and_wiki_sync.md` first, audit current codebase/scoring/roadmap/security specs, update `/README.md` and `/wiki/*.md` (keeping `/wiki` separate from `/documents`), refresh affected Desktop + Mobile Animated WebP walkthroughs via `workflow_feature_demo_capture.md` unless text-only is requested, and verify `.github/workflows/sync-wiki.yml`.
- **Smooth Feature Demo & Looping Walkthrough Capture (`workflow_feature_demo_capture.md`)**:
  - **Triggers**: *"run `/record-demo <feature>`"*, *"record a walkthrough of `<feature>`"*, or *"create a looping showcase for `<feature>`"*.
  - **Required Procedure**: Read `/documents/workflow_feature_demo_capture.md` first, record continuous `18 fps` CDP screencast clips with runtime-injected eased cursor/touch gliding, teal tap ripples, and smooth scrolling (pausing across loading spinners), encode to lightweight Animated WebP (`libwebp_anim`), visually verify via temporary contact sheet, delete all temp files immediately, and return/embed Desktop + collapsible Mobile Markdown.




