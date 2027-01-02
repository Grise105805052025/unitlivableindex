# [Minor] Discovery Highlights Carousel

> **Status: Implemented** — Compact auto-advancing, swipeable `DiscoveryHighlightsCarousel` with hover/focus pause and reduced-motion support is live in the Discover zero-state.

## 1. Problem
Before the user runs their first search in the `Discover` tab, three stacked guidance cards (*Multi-Portal Public Discovery*, *Facebook Marketplace Bridge*, and *On-Demand 5-Pillar Audit*) occupy too much vertical space and visually clutter the launchpad—especially on mobile screens.

## 2. Proposed Solution
Replace the 3-card static grid with a compact, single-card interactive carousel (`src/components/DiscoveryHighlightsCarousel.tsx`) that keeps all three tips scannable without overwhelming the viewport:

- **Auto-Advance**: Smoothly rotates through the 3 highlights every `4.5s` (`1 → 2 → 3 → 1`), automatically pausing when the Discover tab is inactive, the browser tab is backgrounded, or `prefers-reduced-motion: reduce` is enabled.
- **Manual Navigation (Swipe + Controls)**:
  - Native horizontal touch swipe (`overflow-x-auto snap-x snap-mandatory`) for fluid finger-tracking on mobile and trackpads.
  - Desktop mouse drag-to-swipe support (`pointerType === 'mouse'`) plus compact Prev/Next buttons, clickable step indicator bars, and Left/Right arrow key support.
- **Hover Highlight & Auto-Pause**:
  - Hovering over the carousel card (or focusing/touching inside it) immediately pauses auto-advance and freezes the active progress bar.
  - While hovered, the card shifts into a clear highlighted state (teal accent border, soft teal tint, subtle focus ring, and elevated shadow) so the user can read comfortably without the slide moving underneath them.
- **Zero Inline Styles**: Implemented strictly with Tailwind CSS v4 utilities and CSS keyframes in `src/index.css`.

## 3. Files Affected
- `src/components/DiscoveryHighlightsCarousel.tsx` (new reusable carousel component)
- `src/components/DiscoverView.tsx` (swap 3-card grid for `DiscoveryHighlightsCarousel`; pass `isActive`)
- `src/App.tsx` (pass `isActive={activeTab === 'discover'}` to `DiscoverView`)
- `src/index.css` (add `.no-scrollbar` and `@keyframes carousel-progress`)
- `documents/product_roadmap_proposals.md` & `documents/test_proposal.md` (mirrored with Artifacts folder)
