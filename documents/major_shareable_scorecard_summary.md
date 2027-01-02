# [Major] Shareable Scorecard Summary

> **Status: Implemented** — Branded 2x-DPI PNG export, structured chat summary, opt-in PII-redacted personal notes, and native Web Share are live in Evaluate and Compare (updated to cover all 6 pillars `S1`–`S6` and `₱` currency).

## 1. Objective
Enable renters to share a clear, visual or text-based evaluation summary of a single condo—or a ranked 2–3 unit comparison—directly to partners, roommates, or family on Messenger, Viber, WhatsApp, or SMS in one tap, without leaking sensitive PII or raw third-party reviews.

## 2. Core Capabilities
- **Entry Points**:
  - **Evaluate Scorecard Header**: `Share` button opens `ShareScorecardSheet` in `'single'` mode.
  - **Compare View Toolbar**: `Share Comparison` button opens `ShareScorecardSheet` in `'compare'` mode.
- **Two Output Formats (`src/lib/shareScorecard.ts`)**:
  1. **Branded 2x-DPI PNG Card (`renderSingleUnitPng`, `renderComparisonPng`)**:
     - Rendered entirely client-side via HTML5 Canvas 2D (zero extra bundle dependencies).
     - Features the cropped brand wordmark (`/assets/aistudio/LOGO_1b0e8e4c.webp`), composite score badge & tier color, monthly rent / PHP per sqm / floor area, all 5 pillar bars (`S1`–`S5`), key signals (rush-hour commute, flood/fault status), and clean URL-safe download filenames.
  2. **Structured Chat Summary (`formatSingleUnitShareText`, `formatComparisonShareText`)**:
     - Formatted for instant readability in messaging apps.
     - Surfaces `[Field-verified]` badges for ocular overrides, ranks multi-unit comparisons highest score first, handles tied Top Picks cleanly, and filters unsafe listing URLs.
- **Privacy & Compliance Guardrails**:
  - Personal notes are **opt-in** via a toggle in `ShareScorecardSheet.tsx`, automatically passed through PII redaction (`redactPii`), and length-truncated.
  - Raw Google Maps reviews are never embedded in exported text or PNGs.
- **Responsive Share Sheet (`src/components/ShareScorecardSheet.tsx`)**:
  - Bottom sheet on mobile (`min-h-[44px]` touch targets) / centered modal on desktop.
  - Supports **PNG Preview** & **Chat Text** tabs, **Copy Text**, **Download PNG**, and native **Web Share** (`navigator.canShare({ files })`) with graceful fallback when file sharing is unavailable.
