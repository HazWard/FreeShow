# Design direction: ProPresenter polish and a real theme engine

This note compares the current modern interface with ProPresenter's Mac window,
then proposes the token and theme changes needed to close the gap. It also
covers whether shadcn/ui is a realistic dependency for this codebase.

## Status

The token layer, the theme schema and the first visual passes are in.
Screenshots are in `docs/modern-ui/review`.

Landed:

- `public/theme.css` holds the token layer: spacing, fixed chrome type, radius,
  density, surfaces, text, lines, states, and a per-scheme switch pair.
- `utils/theme.ts` is the theme engine. `resolveThemeUI` turns a theme into a pure
  token set, `applyThemeUI` writes it, and `getThemeScheme` resolves `dark` or
  `light` by luminance. Light palettes needed this because `primary-darker` is
  lighter than `primary` in the shipped Light theme. See
  `docs/modern-ui/theming-engine.md`.
- Derived muted text is clamped to a 4.5:1 contrast floor on the theme canvas,
  so low-contrast custom palettes stay readable. `ui.tokens` writes any
  `--ui-*` or `--sh-*` property after the derived values, for per-theme tuning
  without schema changes.
- `src/frontend/utils/theme.test.ts` covers scheme, radius, density, status,
  token validation and the contrast floor.
- `Themes.ui` adds optional `scheme`, `density`, `radius`, `selection`, `live`,
  `standby` and `danger` fields. The theme editor has an Interface group for the
  first three and a Status colors group for the rest.
- `data-density="compact"` tightens rows, controls, the top bar and the chrome
  type scale. It is a live token change, no reload.
- The top bar is flat with hairline separators, 46px tall, and the active tab is
  a hairline underline instead of a filled pill.
- Chrome and canvas are separate values, so sidebars read as chrome and the
  workspace reads as canvas.
- Radius is down to 3, 5, 7 and 10px. Panel shadows and thumbnail hover lifts are
  gone.
- Selection uses a 24% accent tint, a 3px accent edge and a hairline ring, so an
  active row reads at a glance in both schemes. Live, standby, danger and
  success are fixed semantic tokens, or per-theme overrides.
- Settings labels are muted instead of accent, rows are 34px, and the interface
  style switch is a choice, not a filled primary button.
- Drawer navigation is flat: no card wrappers, uppercase section labels, one
  2px accent edge on the selected row.
- `scripts/modern-screenshots.mjs` captures settings, the theme editor, compact
  density, show, edit and live in both themes.

Theme files already work. `startExport` in `data/export.ts` maps `THEME` to
`.fstheme`, the context menu calls it, and the Import popup accepts `fstheme`,
`theme` and `json`. A dedicated import button in the theme settings is still
commented out in `ThemeButtons.svelte`.

Next:

1. Contrast clamp for derived muted text on light and custom themes, moved into
   `utils/theme.ts` so it can be tested.
2. Migrate the remaining component tokens out of `modern.css` into `theme.css`.
3. Optional macOS `hiddenInset` window chrome so the top bar is the title bar.

## What makes ProPresenter feel native

Reference: the ProPresenter 7 and 22 window, dark theme, in show view.

- The window uses two values. The toolbar and sidebars are lighter gray than the
  content area. In our modern layout chrome and canvas are both near
  `#242832`/`#191923`, so the panels and the workspace blend into one surface.
- Type is small and fixed. Toolbar labels sit at 10 to 11px, row text at 12 to
  13px, and only the preview is large. Our sizes are `em` values that scale with
  the theme font, so vertical rhythm changes per theme.
- Controls have almost no radius. Thumbnails are 3px, fields 5px, buttons 4px.
  Ours runs 7 to 15px plus full pills, which reads as a phone app.
- Accent colors have separate jobs. Blue marks selection, orange marks the
  current item and durations, red is the stop action. Our theme magenta is
  selection, active tab, focus ring and the present button at the same time.
- Sections carry tinted header bars. A playlist item header is a colored bar
  with its name, duration and its own icon tools, so grouping is visible without
  borders or shadows.
- Elevation is flat. Separators are 1px hairlines and only popovers lift. Our
  popups carry a 22px/50px shadow and our panels carry an inset highlight.
- Motion is minimal. Hover changes background, not position. We lift thumbnails
  by 1px on hover and pulse the live LED.

Two things in the current modern layout are better than ProPresenter for this
product and should stay. The channel-strip language (status LED, ON AIR pill,
short accent underline on the active tab) tells an operator what is live in one
glance. ProPresenter's equivalent is a colored dot in the toolbar. Keep ours,
then make it consistent instead of decorative.

## The gap that matters

Not the colors. Density and hierarchy. A Mac app feels polished because every row
is the same height, every label sits on the same baseline, and each nesting level
gets one visual cue. We currently add a border, a shadow, a radius and a striping
color at the same levels.

A first pass at the tokens:

1. Fixed type scale independent of `--font-size`: 10, 11, 12, 13, 15, 20px at
   weights 500 and 600. The theme font size drives content, not chrome.
2. Radius scale of 4, 6, 8px. Pills only for status badges.
3. Padding scale of 4, 8, 12, 16, 24.
4. Row height 28px compact, 32px comfortable, one setting.
5. Separate chrome and canvas values with a 1px seam between them.
6. Split accents into `--ui-selection`, `--ui-live`, `--ui-warning`,
   `--ui-danger`, and `--ui-accent` for brand actions and focus only.
7. Drop panel shadows and hover transforms.

## Theme engine

Current state. `Themes` stores nine colors plus a font family and size.
`updateThemeValues` writes each color key to `documentElement` as `--<key>`.
`public/modern.css` derives its `--ui-*` tokens from those keys with
`color-mix`. `Themes.border.radius` exists in the type but the code that would
apply it is commented out in `updateThemeValues`.

Limits of that:

- One surface per level. Panels, inputs, hover and selection all have to be
  squeezed out of `primary` and `primary-darker`.
- Light and dark themes share one derivation, so contrast depends on
  `color-mix` landing in a readable place.
- Adding a theme field means a change in the type, defaults, settings UI, save
  and load, and the CSS.
- A theme cannot be shipped as a file. The import stub in `ThemeButtons.svelte`
  is still commented out.

Proposal: three tiers.

Tier 1, raw. Keep the existing color keys so saved themes keep working. Add
optional fields for what the layout needs.

Tier 2, semantic. `--ui-*` tokens, computed in one place. Move the derivation
out of CSS into `src/frontend/theme/derive.ts` so the rules can be unit tested
and contrast can be clamped. Write the results to `documentElement`.

Tier 3, component. `--btn-*`, `--field-*`, `--row-*`, `--thumb-*` in
`public/ui/theme.css`, with defaults. A component pass changes these instead of
editing every Svelte file.

Schema extension, all fields optional:

```ts
interface Themes {
    name: string
    default?: boolean
    font: { family: string; size: string }
    colors: { [key: string]: string | null }
    border?: { radius?: string }

    scheme?: "dark" | "light"
    density?: "compact" | "comfortable"
    ui?: {
        radius?: number
        accent?: string // selection accent, defaults to colors.secondary
        live?: string
        warning?: string
        danger?: string
        sidebar?: string // explicit chrome color
        canvas?: string // explicit content color
    }
}
```

Apply pipeline:

1. `applyTheme(theme)` writes the raw color and font variables.
2. It sets `documentElement.dataset.scheme` from `scheme`.
3. It calls `deriveUiTokens(theme)` and writes the `--ui-*` results.
4. `public/ui/theme.css` holds component tokens and defaults, and is loaded
   before `modern.css`.

Wiring the theme editor. Add an Interface group to `Theme.svelte` for scheme,
density, radius and the three state colors. Each control writes through the
existing `updateTheme` history call, so undo keeps working.

`--ui-font` should not inherit the theme font family by default. A theme with a
display face currently makes the toolbar unreadable. Let the theme opt in through
a `ui.font` field.

Theme files. Serialize the same object as `.fstheme` JSON for import and export.
The existing commented import stub and `formats.theme` string are the starting
point.

## shadcn

Literal shadcn-svelte does not fit this stack. The current port requires Svelte 5,
Tailwind CSS v4 and bits-ui. This repo runs Svelte 3.59 and Vite 4 with plain CSS
across 479 components. Adding Tailwind for one subtree means two styling systems
and a build change.

What is worth copying is shadcn's contract, which `modern/components/ui` already
follows. A `variant` and `size` prop, a class passthrough, tokens named for their
role rather than their color, and component source in the repo that we can edit.

Options:

1. Hand-written primitives on semantic tokens. No build change. Keyboard and
   focus behavior for menus, popovers and selects has to be written by hand.
2. Tailwind v4 and shadcn-svelte inside `src/frontend/modern`, after a Svelte 5
   upgrade. Best ergonomics later, but Svelte 5 is its own project. Runed and
   runes are opt-in per component, so it can be incremental, but the custom
   build scripts and the size of the tree make it a multi-week change.
3. Migrate to Svelte 5 with no UI change, then adopt shadcn-svelte for new
   screens.

Recommendation: option 1 now, with token names taken from shadcn
(`background`, `foreground`, `muted`, `muted-foreground`, `border`, `ring`,
`primary`, `destructive`) so a later port is mechanical. Tailwind is not needed
to use those names.

If the reason to add a library is accessible behavior, note that bits-ui needs
Svelte 5 and melt-ui needs Svelte 4. Neither is a drop-in for Svelte 3. Hand
written `role`, `aria-*`, focus trap and Escape handling covers the few
components we actually need.

## Slices

Each slice should land separately so a screenshot review can reject one without
blocking the rest.

1. Tokens and type scale. Add `theme/derive.ts` and `public/ui/theme.css`, move
   the `modern.css` derivations across. (Partly done: tokens live in
   `public/theme.css` and `utils/themeScheme.ts`. Component tokens still live in
   `modern.css`.)
2. Top bar and panel headers. Flat toolbar with dividers, fixed label sizes,
   less radius. (Done.)
3. Lists and thumbnails. One row height, selection separate from live, no hover
   lift.
4. Inspector and settings rows. Label left, control right, grouped rounded
   fields, 28px rows.
5. Theme schema v2 and the Interface group in the theme editor.
6. `.fstheme` import and export.
7. Window chrome. Optional and platform-specific: `titleBarStyle:
"hiddenInset"` on macOS so the top bar is the title bar, as in ProPresenter.
   Leave the current bar on Windows and Linux.

## Risks

- Contrast. Deriving muted text with `color-mix` can drop below 4.5:1 on light
  and custom themes. That is the main argument for moving derivation into
  TypeScript.
- Legacy overrides. `modern.css` targets class names from old components, and
  19 Svelte files set background colors as hex instead of tokens. Every new
  token needs a check in light, dark and one custom theme.
- Scope. `modern.css` is 563 lines of overrides with `!important`. Each new
  slice should delete rules it replaces rather than add to the pile.
