# Theme lab

A static prototype of the token layer and the primitives built on it. It loads
the real `theme.css` and `modern.css`, so what you see is the engine, not a mock.
The theme bar at the bottom switches presets, density, radius and the live color.

Open `index.html` in a browser. No build step.

## What it shows

- the four token tiers applied to buttons, fields, toggles, a segmented control,
  list rows, a dialog and an inspector
- Default, Light, Blue and Midnight, the last one with a 9px radius
- compact density on a 24px row rhythm
- the live-color override feeding `--ui-live` and its soft variant
- a readout of the resolved theme state

The screenshots in `shots/` were captured at 1440x900. `default`, `light` and
`blue` are comfortable density. `midnight-compact` and `light-compact` use compact
density. Compact keeps the comfortable type scale and only shrinks metrics, so
labels stay legible.

## Why a static lab

It lets us review the token layer and the component language before wiring more
Svelte components to it. The tokens are the same ones `utils/theme.ts` writes, and
the lab reads `public/theme.css` directly, so a token change shows up here.

## Limits

The lab is not the app. It does not exercise legacy components, real slide
content, drag and drop, or the Electron chrome. Use it to judge hierarchy,
density, contrast and component consistency, then check the app screenshots in
`docs/modern-ui/review` for the real thing.
