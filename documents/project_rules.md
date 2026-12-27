# Project Rules

Standing workflow, documentation, and UX rules that apply across all future work on this project.

## 1. Persistent `/documents` & Artifacts Sync
- **`/documents` is the permanent source of truth**: All project artifacts must be mirrored in the project root `/documents` folder so they survive workspace resets and snapshots.
- **Auto-load on session resume**: Always load files from `/documents` into the AI Studio artifacts folder whenever any artifact is missing.
- **Sync on every plan or update**: Every time a new plan or artifact is created or updated, sync it immediately with `/documents` so both folders stay identical with zero missing files.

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

## 3. Navigation, Motion & State Standards
- **Peer Tabs vs. Nested Screens**: Switching between root bottom tabs never displays a Back button. Display the mobile contextual Back button only when navigating into a nested screen inside a tab.
- **Standardized Nested Page Transition**: All nested pages must use the directional push/pop slide transition synchronized with the staggered header logo ↔ Back button swap, while root tab switches use a subtle quick fade.
- **State & Scroll Preservation**: Keep visited tabs alive and preserve per-tab UI state, inputs, viewport state, and scroll positions across tab switches.
