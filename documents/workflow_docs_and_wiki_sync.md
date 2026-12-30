# Workflow: README, Wiki & Walkthrough Media Refresh

Reusable Product Manager & Technical Documentation skill. Invoke anytime by asking to **"run `/update-wiki-videos`"**, **"update the README and wiki"**, or **"refresh the docs and walkthroughs"**.

---

## 1. Roles & Objective

Act jointly as **Product Manager** and **Developer Experience Engineer** to keep all public-facing repository documentation (`/README.md` and `/wiki/`) 100% accurate, scannable, and aligned with the live codebase—while keeping internal build artifacts strictly separated in `/documents/`.

---

## 2. Standard Execution Procedure

### Step 1 — Audit Current Codebase & Living Specs (Source-of-Truth Check)
Inspect the current state of the repository before writing or editing any doc:
- `metadata.json` and `package.json` — current scripts, dependencies, and runtime stack.
- `.env.example` — required vs. optional environment variables and key scopes.
- `src/lib/scoring.ts` — verify exact 6-pillar formulas, persona preset weights, confidence thresholds, and unified 4-tier score scale (`Strong`, `Good`, `Fair`, `Weak`).
- `documents/product_roadmap_proposals.md` — verify recently completed features vs. active backlog items.
- `documents/test_proposal.md` — verify current automated test suite count and coverage summary.
- `security_spec.md` & `firestore.rules` — verify Firestore security invariants and production API key hardening checklist.

### Step 2 — Update Public-Facing `/wiki` Pages & `/README.md`
Keep `/wiki` strictly separate from `/documents` and update all affected pages:
1. **`/README.md`** — Crisp above-the-fold pitch, POC/release status, hero walkthrough animation (`./wiki/assets/readme-walkthrough-desktop.webp` + collapsible Mobile toggle), Wiki navigation links, at-a-glance capabilities, Quick Start commands, and Tech Stack.
2. **`/wiki/Home.md`** — Wiki landing hub & quick navigation table.
3. **`/wiki/_Sidebar.md`** — Reserved GitHub Wiki sidebar navigation menu (keep leading underscore).
4. **`/wiki/User-Guide.md`** — Walkthrough of all primary user journeys with embedded Desktop default + collapsible Mobile (`390×844`) walkthrough animations.
5. **`/wiki/Scoring-Methodology.md`** — Transparent 6-pillar formulas (`S1`–`S6`), persona weights, dynamic re-normalization, score tiers, and ocular overrides.
6. **`/wiki/Architecture-and-Data-Sources.md`** — Zero-quota vs. metered pipelines, caching TTLs, Google Maps Platform compliance, and code organization.
7. **`/wiki/Setup-and-Security.md`** — Prerequisites, local setup, env vars table, automated test overview, Firestore rules, and POC-to-Production security checklist.
8. **`/wiki/Roadmap-and-Limitations.md`** — Honest current limitations, completed foundations, and prioritized roadmap.

### Step 3 — Refresh Walkthrough Media (When UI or Flows Changed)
- If major UI layouts, tabs, or user flows changed since the last capture (and the user did not ask for *"text only / skip media"*), follow **`workflow_feature_demo_capture.md`** to refresh the affected Desktop + Mobile Animated WebP walkthroughs in `/wiki/assets/` and rebuild the captioned `readme-walkthrough-{desktop,mobile}.webp` hero loops.
- Preserve existing `"View on Mobile (390×844)"` / `"View Mobile Walkthrough (390×844)"` collapsible `<details>` toggles unless the user requests a different layout.

### Step 4 — Verify GitHub Wiki Auto-Sync Workflow
- Confirm `.github/workflows/sync-wiki.yml` is present and configured to:
  - Trigger on pushes to `main`/`master` touching `wiki/**` (plus `workflow_dispatch`).
  - Mirror both `wiki/*.md` and `wiki/assets/*` cleanly into `<repo>.wiki.git`.
  - Rewrite relative internal links (`./Page.md` → `Page`, `../README.md` → GitHub repo README URL) while preserving `./assets/*.webp` embeds.

### Step 5 — Final Hygiene Check
- Confirm zero temporary screenshots, `.gif` duplicates, or scratch scripts remain in `/wiki/assets/` or `/tmp/`.
- Never reference internal AI Studio URLs, personal emails, or internal build instructions inside `/README.md` or `/wiki/`.
