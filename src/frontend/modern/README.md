# Modern interface

FreeShow ships two layouts. The classic one lives in `MainLayout.svelte` and its
original components. The modern one is a new top bar and panel frame around the
same pages, so shows, slides, the drawer, outputs and settings all keep working.

This branch is the first milestone: the layout and its visual language. The
theming engine that lets users edit density, radius, status colors and custom
tokens lives on `HazWard/theming-engine`, not here.

## Switching

Open Settings, then General, then Interface style. Choose Classic or Modern.

The choice is a local setting (`uiStyle`) and is not synced. `App.svelte` renders
`ModernLayout` when the setting is `modern` and `MainLayout` otherwise. The setting
defaults to classic, so existing installs keep their current layout until someone
switches.

## Personality

The layout uses live production language rather than a generic dashboard:

- the top bar carries the wordmark, page tabs and a broadcast ON AIR pill while
  presenting
- the preview has a LIVE or STANDBY strip with a status LED
- active tabs and rows use channel-strip details: a short accent underline, a
  small LED, and inset highlights on panels
- chrome and canvas are separate surfaces, with a hairline seam

## Files

- `public/theme.css`: the design tokens. Surfaces, text, borders, state colors,
  radius, spacing and the chrome type scale.
- `public/modern.css`: the overrides that restyle legacy components such as
  inputs, popups, drawer tabs and slide thumbnails.
- `utils/theme.ts`: resolves a theme to `dark` or `light` by luminance and sets
  `data-scheme` on `<html>`. The Light theme needs this because `primary-darker`
  is lighter than `primary` in that palette.
- `modern/ModernLayout.svelte`: the panel frame. It reuses `Projects`,
  `Navigation`, `Show`, the editor, the stage, the drawer and the preview.
- `modern/components/ModernSplash.svelte`: the start screen shown when no show is
  open.
- `modern/components/ModernTopBar.svelte`: navigation tabs, page context, quick
  search, the present button and the profile menu.
- `modern/components/ui/`: the shared primitives (`Button`, `Badge`, `Switch`,
  `Kbd`). They follow shadcn conventions: a `variant` and `size` prop plus a class
  passthrough.

## Design tokens

Tokens are derived from the active theme with `color-mix`, so custom themes work.
Chrome type is a fixed pixel scale (`--ui-fs-*`), so a theme font size cannot
break the toolbar. Live, standby, success and danger are semantic and do not
follow the theme.

The main groups are surfaces (`--ui-chrome`, `--ui-canvas`, `--ui-panel`), text
(`--ui-text`, `--ui-muted`, `--ui-subtle`), lines and states (`--ui-border`,
`--ui-hover`, `--ui-selection`), the accent (`--ui-accent`), status
(`--ui-live`, `--ui-standby`, `--ui-ok`, `--ui-danger`) and shape (`--ui-radius-*`,
`--ui-shadow-*`).

The accent is the theme's `--secondary`, used for primary actions and the active
indicator. Selection uses a muted accent mix so a page is not covered in brand
color.

## Adding a component

Use the primitives in `modern/components/ui` and the tokens above instead of
hardcoded colors. Legacy selectors are restyled from `modern.css` under
`html[data-ui="modern"]`, which keeps the classic layout untouched.
