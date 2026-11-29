# Theming engine direction

This branch is the theming engine, kept separate from the first modern interface
milestone. Milestone 1 is the layout and visual language. This branch adds the
user-facing theming model, the primitive layer, the review lab and the contrast
work. It builds on milestone 1 but is not required to ship it.

## Branch map

| Branch                     | Contains                                                      |
| -------------------------- | ------------------------------------------------------------- |
| `HazWard/UI-improvements`  | milestone 1: modern layout, top bar, workspace, visual polish |
| `HazWard/theming-engine`   | this branch: engine, primitives, flag, lab, docs              |
| `HazWard/modern-ui-polish` | local working alias for the engine                            |

When milestone 1 lands, rebase this branch onto `main` and open the engine PR.
Do not merge this branch into milestone 1.

## Why separate

- The milestone needs only two things from this work: the token stylesheet and
  light/dark detection. Everything else is optional.
- The engine changes the theme schema, the theme editor and a production
  component path. That deserves its own review and its own rollout.
- The lab and the review loop are development tools. They should not be part of
  the first ship.

## What is done

### Engine

- `public/theme.css` holds the token layer: surfaces, text, borders, hover,
  selection, status, accent, spacing, radius, density and a reduced-motion
  switch.
- `Themes.ui` adds optional `scheme`, `density`, `radius`, `selection`, `live`,
  `standby`, `ok`, `danger` and `tokens`.
- `utils/theme.ts` is the resolver. `resolveThemeUI` is pure; `applyThemeUI`
  writes the result and removes stale overrides. It resolves the scheme by
  luminance, derives the radius scale from one number, applies density and
  custom tokens, and raises muted text to 4.5:1 and subtle text to 3:1.
- Status colors are clamped to 4.5:1 against the canvas, and the soft badge
  backgrounds choose the strongest tint that keeps the status text readable.
- The theme editor has an Interface group (scheme, density, radius) and a Status
  colors group.
- `.fstheme` import and export already existed in the export handler and the
  Import popup. The new fields serialize with the rest of the theme.
- `prefers-reduced-motion` is handled from one media query.

### Primitives and the production port

- `modern/components/ui` has `Button`, `Badge`, `Kbd`, `Switch`, `Card` and
  `Segmented`. They read only `--ui-*` tokens.
- Settings > General > Experimental primitives switches the modern toolbar and
  inspector to the primitive layer:
    - top bar: `role="tablist"`, roving `tabindex`, arrow, Home and End keys
    - show tools: `Segmented` instead of the legacy tab strip
    - settings inspector: `Card` and `Button` instead of the outlined list
- The flag is local, off by default, and only applies with the modern interface.

### Review loop

`docs/modern-ui/lab/` is a static theme lab that loads the real token and modern
stylesheets. It covers four themes, two densities, radius and live color
overrides. `docs/modern-ui/lab/shots/matrix/` has the 4 x 2 screenshot matrix.

Four independent Beam-model reviews ran against that matrix. All four sessions
are settled (`done`). The Orca CLI has no command to close a structured chat, so
they stay in the agent list until closed from the sidebar.

| Round | Session    | Polish | Hierarchy | Density | Consistency | Accessibility | Outcome                  |
| ----- | ---------- | ------ | --------- | ------- | ----------- | ------------- | ------------------------ |
| 1     | `de8f1588` | 5      | 4         | 6       | 7           | 3             | open problems            |
| 2     | `e0c2a73d` | 6      | 5         | 7       | 8           | 6             | previous issues resolved |
| 3     | `071042df` | 7      | 7         | 8       | 9           | 8             | shippable                |
| 4     | `b1d60771` | 8      | 8         | 9       | 9           | 9             | ship                     |

The scores moved for concrete reasons, not polish for its own sake:

- Round 1 flagged the missing focus ring, compact type at 9.5px, switches that
  ignored density, and status colors without a contrast floor.
- Round 2 asked for roving keyboard navigation and a skip link, compact density
  that also shrinks padding and gaps, and contrast-checked soft status variants.
  It also suggested a reduced-motion switch.
- Round 3 confirmed all three were resolved and called the lab shippable, then
  asked for a runtime token validator as the next non-visual addition.
- Round 4 confirmed all five dimensions at 8 or above and named the production
  port as the next step. The flag and the first toolbar and inspector ports are
  the result.

### Follow-ups from reviews

| Follow-up                                        | From   | Status                                         |
| ------------------------------------------------ | ------ | ---------------------------------------------- |
| Visible `:focus-visible` ring on controls        | R1     | done                                           |
| Compact type floor raised to 10px                | R1     | done                                           |
| Switches follow density tokens                   | R1     | done                                           |
| Status colors and soft variants contrast-clamped | R1, R2 | done                                           |
| One active row per group in the lab              | R1     | done                                           |
| Roving `tabindex` and arrow keys on tablists     | R2     | lab done; top bar behind the flag; editor open |
| Skip link                                        | R2     | lab done; app open                             |
| Compact density drives padding and gaps          | R2     | done                                           |
| `prefers-reduced-motion` switch                  | R2     | done                                           |
| Runtime theme validator and WCAG audit           | R3     | open                                           |
| Focus order and live regions in the real app     | R3, R4 | lab partly; app open                           |
| Generic shell, not distinctive enough            | R1     | open design question                           |
| Production toolbar and inspector port            | R4     | started behind `uiPrimitives`                  |
| Elevation and spacing pass                       | R1, R3 | lab done; app partial                          |

`docs/modern-ui/theming-engine.md` documents the contract and the token
catalog. `docs/modern-ui/current-theming.md` documents the legacy system the
engine sits on.

### Tests

- `src/frontend/utils/theme.test.ts`: 14 tests for scheme, radius, density,
  status and soft status contrast, custom token validation, muted text contrast
  and color parsing.

## What is left

1. **Editor inspector port.** The flag covers the toolbar and the settings
   inspector lists. The editor tools still use `Material*` inputs. Add `Field`,
   `Input` and `Select` primitives and port those rows next.
2. **Decide the flag's fate.** Either remove `uiPrimitives` after the editor port
   stabilises, or keep it as a user setting. It should not live forever as an
   experimental switch.
3. **Theme validation and versioning.** Import accepts any JSON. Add a
   `schemaVersion`, reject unknown or unsafe values and migrate old files. Raw
   colors are currently written without validation.
4. **Export from the theme editor.** Export exists in the context menu. Add a
   visible button in the theme settings so authors find it.
5. **Theme author documentation.** The token catalog is in `theming-engine.md`.
   Add a short "write your first theme" walkthrough and one example `.fstheme`.
6. **Contrast audit beyond the tested surfaces.** Focus rings, overlays, output
   colors and the classic layout still need the same treatment.
7. **Visual regression in CI.** The screenshot script runs locally. Add a
   Playwright job that renders the matrix and compares it, so a token change
   cannot silently break a theme.
8. **Real-app accessibility pass.** The lab has a skip link, roving tabs and ARIA
   state. The production app still needs focus order, skip navigation, live
   regions and reduced-motion verification.
9. **shadcn compatibility layer.** The component API already follows shadcn
   (`variant`, `size`, class passthrough, role-named tokens). If a Svelte 5
   migration happens, add the `--sh-*` alias layer and map shadcn's expected
   names. Do not rename the raw `--primary` and `--secondary` tokens before the
   legacy components are converted.
10. **Performance.** Measure how often `resolveThemeUI` runs and keep the write
    step to one pass per theme change. The current apply step is cheap but
    unmeasured.

## Direction

The engine treats custom properties as the public API. Components read `--ui-*`
and never decide a color. A theme is a portable JSON object. Semantic roles
replace raw color names. Light and dark are resolved, not guessed. Contrast
floors are enforced by the engine, not by each component. Primitives follow
shadcn's conventions without taking shadcn's dependencies.

The long-term shape is: milestone 1 ships the modern interface, milestone 2 ships
the engine and the primitives, and a later Svelte 5 migration can adopt
shadcn-svelte components against the same token contract.

## Try it

```sh
# engine branch, app
npx cross-env NODE_ENV=production vite build
electron .
# then Settings > General > Experimental primitives

# theme lab
open docs/modern-ui/lab/index.html
```

## Branch hygiene

The engine branch sits on top of the milestone commit. It does not contain the
milestone's review screenshots that were generated by the engine. Those live
here, not on the milestone branch.

No pushes were made as part of the split. `HazWard/UI-improvements` was reset
locally to the milestone commit; if the remote should drop the engine, it needs a
force-push after review.
