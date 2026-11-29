# How theming works today

This is the system the modern interface sits on top of. It exists in three parts:
stores, an apply step, and a lot of components that read raw custom properties.
The modern engine adds a semantic layer; it does not replace the old one yet.

## Stores

| Store     | Scope             | Holds                                                  |
| --------- | ----------------- | ------------------------------------------------------ |
| `themes`  | synced, portable  | `{ [id]: Themes }`                                     |
| `theme`   | local, per device | the active theme id                                    |
| `outputs` | synced            | each output has a `color` copied from the theme accent |

`Themes` is `name`, optional `default`, `font { family, size }`, `colors`, an
unused `border` field and an optional `ui` block. Eleven themes ship in
`defaultThemes.ts`. Built-in themes are immutable: editing one duplicates it
first, which is why a changed theme shows up as `default 2`.

`themes` syncs through the portable settings file and cloud sync. `theme` does
not, so two devices can run different themes against the same theme library.

## Apply step

`updateThemeValues(themeValues)` writes each entry of `colors` to `<html>` as
`--<key>` and each font field as `--font-<key>`. There is no CSS build step and no
reload. It runs from:

- startup, after settings load (`utils/updateSettings.ts`)
- the active theme subscription in the theme settings tab
- theme edits in `Theme.svelte`, `ThemeTabs.svelte` and the context menu
- undo and redo of theme changes (`historyHelpers.ts`)
- theme import (`IPC/responsesMain.ts`)

The modern engine hooks into the same function and adds:

- `data-scheme="dark|light"` on `<html>`, from `ui.scheme` or the luminance of
  `colors.primary`
- `data-density="comfortable|compact"`
- the radius scale from one number
- status color overrides
- `ui.tokens` custom properties
- `--ui-muted` and `--ui-subtle`, raised until they meet a contrast floor

Every path that changes a theme already calls `updateThemeValues`, so the engine
does not need its own listeners.

## What components read

The legacy interface reads raw theme colors directly. Counts across
`src/frontend`:

| Property              | Uses                                        |
| --------------------- | ------------------------------------------- |
| `--primary-lighter`   | 230                                         |
| `--secondary`         | 208                                         |
| `--text`              | 173                                         |
| `--primary-darker`    | 141                                         |
| `--primary-darkest`   | 121                                         |
| `--primary`           | 49                                          |
| `--accent`            | 42                                          |
| `--hover` / `--focus` | 30 / 16                                     |
| `--secondary-opacity` | 20                                          |
| `--ui-*` (modern)     | 13 `--ui-border`, 11 `--ui-text`, and so on |

There are also 152 hardcoded hex colors in background and color declarations and
375 `font-size: … em` declarations. Eleven Svelte files read `$theme` or `$themes`
directly, so a few components make decisions from theme data instead of CSS.

`--secondary` is overloaded. It is the brand color, the selection color, the
active tab, focus outlines on some components, and headings, because
`global.css` sets `h1` to `h6` to `color: var(--secondary)`. `--accent` is a
separate fixed blue used for other focus outlines. `--secondary-opacity`,
`--hover` and `--focus` are per-theme values that behave like derived states but
are stored as inputs.

`--font-size` is a single global multiplier and most sizes are `em`. A theme with
a larger font size scales the entire interface, including row heights that were
tuned for the default. The modern chrome uses a fixed pixel scale instead, which
is why `--ui-fs-*` exists.

## Behavior tied to the theme

- Changing `secondary` also rewrites the color of the single output, so a lone
  output keeps the brand color.
- `fullColors` toggles whether slide labels paint their own color as a fill or as
  a 2px underline.
- Import accepts `.fstheme`, `.theme` and `.json`, stores the object under a new
  id and applies it. There is no schema validation.
- `colors` allows `null`, and `updateThemeValues` writes entries without checking,
  so an imported theme with a null color can set the string `null`.
- Built-in themes can be reset from the theme settings header.

## What the modern engine does not solve yet

- **Legacy components.** They still read raw colors. Tokens can restyle a surface
  from `modern.css`, but the component itself does not know about roles.
- **Hardcoded colors.** A theme cannot reach the 152 hex declarations that ignore
  the variables.
- **Typography.** Legacy `em` sizes still scale with the theme font. Only the
  modern chrome is pinned to pixels.
- **Semantics.** `--primary` still means both chrome and content surfaces. The
  engine works around this with `--ui-chrome` and `--ui-canvas`, but the raw
  names remain ambiguous.
- **Validation.** Theme files are not checked. The engine ignores invalid
  `ui.tokens` keys, but raw colors are written as given.

## Migration path

1. New work reads `--ui-*` only.
2. Convert one feature at a time to semantic tokens, starting with the settings
   inspector and the drawer, which the modern layout already overrides.
3. Add component tokens where a component needs a local dial.
4. Guard `updateThemeValues` against null and non-string colors before widening
   theme import.
5. If a Svelte 5 migration happens later, add the shadcn `--primary`,
   `--secondary` and `--muted` names in a scoped layer and map them to `--ui-*`.
   Do not rename the raw tokens until the legacy components are converted.

## Review follow-ups

The first Beam review of the theme lab flagged four things that apply here:

- no `:focus-visible` treatment on rows, switches or segmented controls
- compact density shrank type to 9.5 and 10.5px
- toggles kept their comfortable size in compact density
- status colors were fixed and not contrast-checked on light themes

All four are fixed. The review series ended at polish 8, hierarchy 8, density 9,
consistency 9, accessibility 9, and the reviewer called the demo shippable. Along
the way the engine also got contrast-clamped soft status variants, density-driven
card padding and gaps, and a single `prefers-reduced-motion` switch. The lab added
a skip link, roving `tabindex`, arrow-key tablists and ARIA state.

The port has started in the app. Settings > General > Experimental primitives
switches the modern toolbar and inspector to the primitive layer: a roving
tablist in the top bar, `Segmented` in the show tools and `Card` plus `Button` in
the settings inspector. It only runs with the modern interface and is off by
default, so the classic layout and the old inspector stay untouched.
