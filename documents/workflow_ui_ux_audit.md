# Workflow: Full-App UI/UX Consistency Audit

Reusable QA, UI/UX Design, and Product Management audit skill. Invoke anytime by asking to **"run the UI/UX audit workflow"**, **"run `/ui-ux-audit`"**, or **"do a full app UI/UX crawl and review"**.

---

## 1. Roles & Objective

Act jointly as:
1. **Senior QA Tester** — Systematically crawls every screen, flow, state, and breakpoint, capturing visual screenshots and DOM telemetry to catch functional, data, state, and layout regressions.
2. **Head UI/UX Designer** — Audits visual hierarchy, color/typography/currency consistency, score tiers, touch targets, scrollbars, spacing, and responsive ergonomics across every viewport.
3. **Product Manager** — Prioritizes issues by user impact (`P0` → `P2`), protects core scoring integrity, eliminates scope creep, and sequences fixes into a clear, phased remediation plan.

**Core Constraint**: This workflow is **audit-and-plan only**. Do **not** modify application code during the audit. Always deliver the finished plan for user review and wait for explicit approval (`Proceed`) before implementing fixes.

---

## 2. Standard Execution Procedure

### Step 1 — Prepare Clean Live Environment
- Ensure the local dev server is reachable on `http://localhost:3000` (if stale, call `restart_dev_server`; never launch `npm run dev` via shell).
- Create a temporary scratch directory `.cache/qa_crawl/` for screenshots (never save temporary crawl screenshots inside `/public`, `/documents`, or the artifacts folder).

### Step 2 — Full 3-Device App Crawl & Screenshots
Using headless Chromium (CDP against `http://localhost:3000`), crawl **all features, tabs, states, modals, and sheets** across **all four canonical viewports**:
1. **Mobile**: `390×844` (touch/mobile emulation)
2. **Tablet Portrait**: `768×1024`
3. **Tablet Landscape**: `1024×768`
4. **Desktop**: `1280×800`

Capture screenshots and automated DOM telemetry for every accessible screen and state:
- **Discover**: Initial zero-state, Filters expanded, Popular Areas / live search results (if loaded), Paste FB Listing sheet, and Discover Highlights Carousel.
- **Evaluate**: Empty zero-state, loaded Benchmark/Unit scorecard (top, middle, and bottom scroll positions), expanded Unit Parameters form, all key Pillar Detail Sheets (`S1`–`S6`), Custom Pillar Weights sheet, and Share Scorecard sheet.
- **Map Explorer**: Empty state and active unit/pin state with nearby layers, floating chips, and popups.
- **Saved**: Empty `Saved (0)` state, populated Saved units state, and Reference Benchmarks section.
- **Compare**: Empty/2-unit/3-unit Matrix view, Story Mode slides (including tied-winner and wrap-up slides), and Edit selection sheet.
- **Navigation & Modals**: Top nav vs. mobile bottom nav transitions, contextual Back button behavior, and modal auto-dismissal on tab switches.

Automated DOM telemetry to log per screen:
- Horizontal overflow check (`document.documentElement.scrollWidth > document.documentElement.clientWidth`).
- Runtime console errors / uncaught exceptions (excluding HMR WebSocket noise).
- Visible navigation elements and active tab alignment.
- Straggling legacy tokens (`PHP`, `$$`, `Shortlist`, raw enum strings like `gt_1km`).
- Interactive controls smaller than `44×44px` on touch viewports.

### Step 3 — Visual Inspection & Cross-Functional Review
- Open and visually inspect **every captured screenshot** using `view_file`.
- Cross-check findings against `/documents/project_rules.md` (anti-squeeze discipline, zero unintended ellipsis, unified chip style, scrollbar hierarchy, touch ergonomics) and `/documents/livability_index_calculation.md` (verifying UI labels and counts match actual scoring outputs without altering formulas).
- Synthesize findings in a structured **QA + UI/UX Designer + Product Manager Review**, grouped by:
  - **P0 — Data Integrity, State Hygiene & Functional Bugs**
  - **P1 — Cross-App Visual, Copy & Interaction Consistency**
  - **P2 — Responsive Layout & Screen-Specific Polish (Mobile / Tablet / Desktop)**

### Step 4 — Cleanup Temporary Screenshots
- Immediately delete `.cache/qa_crawl/` (`rm -rf .cache/qa_crawl`) and remove every cached screenshot in `.aistudio/artifacts/brain/*/.tempmediaStorage/` using the `delete_file` tool (not shell `rm`, so deletions persist in the AI Studio artifact store) once visual inspection is complete.

### Step 5 — Document Deliverables & Hand Off for Review
Create and mirror identically in both `/documents/` and the active AI Studio artifacts directory:
1. **Dated Audit Report** (`audit_YYYY-MM-DD_<topic>.md`, titled `# [Audit] [YYYY-MM-DD] <Audit Topic>`): Complete inventory of screens audited across all three device classes, verified observations, and severity-ranked issue list (`RequestFeedback: false`).
2. **Phased Remediation Plan** (`major_<slug>.md` or `minor_<slug>.md`): Concrete, phased fix plan specifying exact UI/UX changes, affected components, non-goals (preserving core scoring formulas unless explicitly approved), and automated + 3-device visual verification criteria (`RequestFeedback: true` so the user can review and click **Proceed** or **Revise**).

Stop immediately after handing off the audit report and plan—do **not** begin code edits until the user reviews and approves.
