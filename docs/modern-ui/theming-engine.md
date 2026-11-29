# Theming engine

The modern interface is themed by custom properties on `:root`. A theme is a
small JSON object, the engine turns it into a token set, and components read only
tokens. No component knows a color name or a pixel value that belongs to a theme.

## Where a theme lives

```json
{
    "name": "Midnight",
    "font": { "family": "Inter", "size": "1em" },
    "colors": {
        "primary": "#1c2029",
        "primary-lighter": "#2a3040",
        "primary-darker": "#141821",
        "primary-darkest": "#0d1017",
        "secondary": "#4c8dff",
        "secondary-text": "#ffffff",
        "text": "#eef1f8",
        "textInvert": "#10131a",
        "secondary-opacity": "rgba(76, 141, 255, 0.5)",
        "hover": "rgb(255 255 255 / 0.05)",
        "focus": "rgb(255 255 255 / 0.1)"
    },
    "ui": {
        "scheme": "dark",
        "density": "comfortable",
        "radius": 7,
        "live": "#e5484d",
        "standby": "#e5a13a",
        "danger": "#d92d4b",
        "tokens": {
            "--ui-row": "30px"
        }
    }
}
```

`colors` and `font` are the original theme schema. `ui` is optional and adds
layout and state. Existing themes keep working because every `ui` field is
optional.

## The pipeline

1. `utils/theme.ts` reads the theme.
2. `getThemeScheme` picks `dark` or `light`. An explicit `ui.scheme` wins;
   otherwise the luminance of `colors.primary` decides.
3. `resolveThemeUI` returns the attributes and the custom properties to write.
4. `applyThemeUI` writes them to `:root` and remembers what it wrote so switching
   themes removes stale overrides instead of layering them.
5. `public/theme.css` consumes the tokens and defines the static scales.

`resolveThemeUI` is pure, so it can be called without a DOM. That is what the
unit tests and a future theme preview use.

```ts
import { resolveThemeUI } from "./theme"

const { scheme, density, tokens } = resolveThemeUI(theme)
// scheme: "dark" | "light"
// density: "compact" | "comfortable"
// tokens: { "--ui-radius": "7px", "--ui-muted": "rgba(240, 240, 255, 0.68)", ... }
```

## Token tiers

**Raw theme colors.** `--primary`, `--primary-lighter`, `--primary-darker`,
`--primary-darkest`, `--secondary`, `--secondary-text`, `--text`, `--textInvert`,
`--hover`, `--focus`. Legacy components use these. Do not add new ones for new
work.

**Semantic tokens.** The interface reads these. They are the contract.

| Token                                                                       | Meaning                        |
| --------------------------------------------------------------------------- | ------------------------------ |
| `--ui-chrome`                                                               | toolbars and sidebars          |
| `--ui-canvas`                                                               | workspace behind the panels    |
| `--ui-panel`                                                                | cards, popovers, tool sections |
| `--ui-panel-deep`                                                           | inputs and sunken areas        |
| `--ui-panel-raised`                                                         | hovered cards and raised chips |
| `--ui-text`, `--ui-muted`, `--ui-subtle`                                    | text hierarchy                 |
| `--ui-border`, `--ui-border-strong`                                         | hairlines                      |
| `--ui-hover`, `--ui-active`                                                 | interaction fills              |
| `--ui-selection`, `--ui-selection-border`                                   | selected rows                  |
| `--ui-accent`, `--ui-accent-text`, `--ui-accent-soft`, `--ui-accent-border` | brand actions                  |
| `--ui-live`, `--ui-standby`, `--ui-ok`, `--ui-danger`                       | status                         |
| `--ui-row`, `--ui-control`, `--ui-control-sm`, `--ui-topbar`                | density                        |
| `--ui-radius`, `--ui-radius-sm`, `--ui-radius-xs`, `--ui-radius-lg`         | shape                          |
| `--ui-fs-xs` to `--ui-fs-xl`                                                | chrome type scale              |
| `--ui-font`                                                                 | interface font                 |

**Component tokens.** `--ui-*` names scoped to a component, added in
`public/modern.css` or the component's own style block. Use them when a component
needs its own dial, for example a thumbnail radius or a header height.

## What a theme can override

- `ui.scheme` forces dark or light surface order.
- `ui.density` sets `data-density="compact"`, which changes row heights, control
  heights, the top bar and the chrome type scale.
- `ui.radius` produces the whole radius scale from one number.
- `ui.live`, `ui.standby`, `ui.danger`, `ui.selection` replace the semantic state
  colors. `--ui-live-soft` and the other soft variants follow through
  `color-mix`.
- `ui.tokens` is the escape hatch. Any `--ui-*` or `--sh-*` property is written
  after the derived tokens, so it wins. Use it to tune one theme without adding a
  field to the schema.

## Motion

`--ui-transition` is the single transition duration for the modern layout. Under
`prefers-reduced-motion: reduce` it becomes `0ms`, and animations and
transitions inside the modern layout are reduced to near zero from one media
query instead of per component.

`ui.tokens` is validated. Keys must match `--ui-` or `--sh-`, values must be
non-empty strings. Anything else is ignored, so a bad theme cannot clobber the raw
color variables.

## Readability

Derived muted text is not left to chance. `resolveReadableText` blends the theme
text over the theme canvas and raises the alpha until it reaches 4.5:1 for
`--ui-muted` and 3:1 for `--ui-subtle`. A low-contrast custom palette gets opaque
text instead of unreadable labels. The result is written as `--ui-muted` and
`--ui-subtle`, which means the CSS defaults only apply before the first theme is
loaded.

## Extending the interface

1. Pick a token, not a color. If the value belongs to one component, add a
   component token next to that component.
2. Add a default in `public/theme.css` if the token is shared, or in the
   component's style block if it is local.
3. Read it with `var(--ui-…)` and keep a sensible fallback for the first paint:
   `var(--ui-control, 30px)`.
4. If a theme should be able to change it, add it to `ThemeUI` and to
   `resolveThemeUI`. Prefer `ui.tokens` for one-off tuning.

## Shipping a theme

The context menu exports the active theme as `.fstheme`. The Import popup accepts
`.fstheme`, `.theme` and `.json` and stores the object under a new theme id.
Because the schema is a plain object, a theme can be shared as a file or a gist.

## shadcn

shadcn-svelte is not a drop-in for this app. The current port requires Svelte 5,
Tailwind CSS v4 and bits-ui. This repository runs Svelte 3.59 and Vite 4 with
plain CSS across 479 components. Adding Tailwind for one subtree would mean two
styling systems and a build change.

What is worth taking from shadcn is the contract, which this engine already
follows:

- tokens named after their role, not their color
- a `variant` and `size` prop on primitives
- a class passthrough so callers can extend a component
- component source in the repository, not a black-box dependency
- one place that owns the theme

The blockers for a literal port:

- **Svelte version.** `bits-ui` needs Svelte 5. Svelte 5 can run Svelte 3/4 syntax
  in legacy mode, so a migration can be incremental, but it is a separate project
  with its own review.
- **Token names.** shadcn expects `--primary`, `--secondary`, `--accent`,
  `--muted` and `--border`. `--primary` and `--secondary` already mean raw theme
  surfaces here. A port needs either a scoped alias layer
  (`--sh-primary: var(--ui-accent)`) or a rename of the raw tokens, which touches
  hundreds of components.
- **Tailwind.** shadcn styles are Tailwind utilities. Without Tailwind the
  components must be written in plain CSS, which is what
  `modern/components/ui` does.

The practical path is to keep `--ui-*` as the stable contract and add a `--sh-*`
alias layer only if a Svelte 5 migration happens. The engine already accepts
`--sh-*` overrides, so that layer can be introduced without changing themes.

## Tests

`src/frontend/utils/theme.test.ts` covers scheme detection, the radius scale,
density, status colors, soft status backgrounds, custom token validation and the
contrast floor. Fourteen tests, all green.

```sh
npm run test:unit
```
