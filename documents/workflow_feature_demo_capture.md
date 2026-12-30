# Workflow: Smooth Feature Demo & Looping Walkthrough Capture

Generic, reusable product-demo recording skill for capturing silky-smooth, looping Animated WebP walkthroughs of **any feature, screen, or interaction**. Invoke anytime by asking to **"run `/record-demo <feature>`"**, **"record a walkthrough of `<feature>`"**, or **"create a looping showcase for `<feature>`"**.

---

## 1. Inputs & Defaults

When invoked, determine (or use defaults for):
- **Target Feature / Action Script:** The exact user journey to showcase (e.g., *"Paste FB Listing parser"*, *"Ocular Visit Checklist"*, *"Custom Persona Sliders"*, *"Map Explorer Drop Pin"*).
- **Viewports (Default: Desktop + Mobile):**
  - **Desktop**: `1200×760` viewport (`deviceScaleFactor: 1.5`), scaled cleanly to `900×570`.
  - **Mobile**: `390×844` touch viewport (`deviceScaleFactor: 1.5`), scaled cleanly to `390×844`.
  - *Optional on request*: **Tablet Portrait** (`768×1024`) or **Tablet Landscape** (`1024×768`).
- **Output Destination (Default: `/wiki/assets/<feature-slug>-{desktop,mobile}.webp`):** Full-color Animated WebP (`libwebp_anim`, `-loop 0`).
- **Caption Bar (Optional):** Off for individual feature clips; enabled (`#0F172A` bottom ribbon + `3px` `#14B8A6` accent divider + crisp bold sans-serif text) for multi-part hero highlight reels.

---

## 2. Recording Quality Standards (Anti-Clunk Rules)

Never capture jerky slideshow stills. Every showcase clip must follow these standards:

1. **True Continuous High-FPS Capture (`18 fps`):**
   - Connect via raw CDP WebSocket to `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell` against the live app on `http://localhost:3000`.
   - Use **`Page.startScreencast`** (`format: 'jpeg'`, `quality: 92`, `everyNthFrame: 1`, GPU-scaled `maxWidth`/`maxHeight`) and record each frame alongside its exact `metadata.timestamp`.
   - **Zero Dead Loading Spinners:** Pause frame recording during slow network fetches or map tile loads, and resume right before the next user action. During concat generation, clamp paused network timestamp gaps (`> 1.4s`) down to `0.35s` and normal holds to `<= 0.72s`.
2. **Non-Invasive Runtime Pointer / Touch Overlay:**
   - Inject a temporary `pointer-events: none; z-index: 2147483647` overlay at runtime via `Runtime.evaluate` (never modify application code for demo cursors):
     - **Desktop:** Crisp SVG arrow pointer (`#0F172A` fill, `2.2px` `#FFFFFF` stroke, subtle drop shadow).
     - **Mobile:** Translucent circular touch dot (`30px` teal/white halo with `#14B8A6` core) that fades to subtle idle opacity (`0.32`) between taps.
   - **Eased Cursor Gliding:** Move the pointer smoothly to every target element's center using cubic ease-in-out (`requestAnimationFrame`, `340–460ms`).
   - **Tactile Click / Tap Ripple:** Scale the pointer slightly (`0.84`) on press and expand a `#14B8A6` translucent ripple ring (`46px` Desktop / `54px` Mobile, `380ms` ease-out) right on the target before invoking `.click()`.
   - **Smooth Eased Scrolling:** Animate `window.scrollTo` and scrollable sheets via `requestAnimationFrame` cubic easing (`520–720ms`) instead of instant jumps.
3. **Keep-Alive Tab Safety:**
   - Because visited tabs stay mounted in the DOM (`hidden`), **always** filter interactive targets by `rect.width > 0 && rect.height > 0` and computed visibility (`display !== 'none' && visibility !== 'hidden'`).
   - On Mobile, locate the bottom navigation explicitly (`nav` with `rect.height > 0 && rect.top > 400`) rather than `document.querySelector('nav')`.
   - Match specific `aria-label` attributes cleanly (e.g., `Next category` in Story Mode) rather than broad substring matches.
4. **Quota Hygiene:**
   - Reuse cached/benchmark units whenever the requested showcase does not require a fresh Google Maps API fetch.

---

## 3. Encoding Specification (`ffmpeg` + `libwebp_anim`)

Encode each recorded clip from its timestamped concat manifest into an optimized Animated WebP:
- **Codec & Quality:** `-vf fps=18,scale=<W>:<H>:flags=lanczos -c:v libwebp_anim -lossless 0 -compression_level 5 -q:v 76 -loop 0`
- **Target File Size:** `~400 KB – 2.0 MB` per clip (well within GitHub's instant-load threshold while staying razor-sharp in full 24-bit color).
- **Multi-Segment Hero Reels (Optional):** Encode captioned intermediate segments (`pad` + `drawbox` + `drawtext`) via lossless/high-CRF MP4 (`-crf 16`), concatenate seamlessly, then encode once to `libwebp_anim` (`-q:v 74`).

---

## 4. Mandatory Visual QA & Cleanup Gate

1. Extract 3–4 representative frames from each newly recorded clip into a single temporary contact sheet (e.g., `/wiki/assets/_qa_<slug>.png`).
2. Open and visually inspect the contact sheet using `view_file` to verify:
   - The target feature and key UI states are framed cleanly (not scrolled off-screen).
   - The cursor/touch dot and teal tap ripple land accurately on the intended buttons.
   - Zero broken map tiles, blank spinners, clipped captions, or accidental wrong-tab captures.
3. If any clip has a framing or click miss, fix and re-capture only that clip.
4. **Cleanup Immediately:** Delete the temporary QA contact sheet via `delete_file` and remove all scratch scripts/frames in `/tmp/`.

---

## 5. Embedding & Handoff

- Embed or provide ready-to-paste Markdown using Desktop visible by default with a collapsible Mobile toggle (compatible with both GitHub README and auto-synced GitHub Wiki):

```markdown
![<Feature Title> (Desktop)](./assets/<slug>-desktop.webp)

<details>
<summary><strong>View on Mobile (390×844)</strong></summary>
<br />
<p align="center">
  <img src="./assets/<slug>-mobile.webp" alt="<Feature Title> on Mobile" width="340" />
</p>
</details>
```
