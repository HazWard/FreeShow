# FreeShow Extensions

FreeShow extensions let you add functionality or replace the interface without modifying
FreeShow's core. A completed extension is a `.fsextension` file (a ZIP archive).

> **Trust:** feature extensions execute trusted JavaScript inside FreeShow. Only install
> extensions you trust. Interface extensions are declarative and run no code.

## Contents

- [Installing and managing](#installing-and-managing)
- [Package layout](#package-layout)
- [Manifest reference](#manifest-reference)
- [Interface extensions](#interface-extensions)
- [Feature extensions](#feature-extensions)
- [Settings schema](#settings-schema)
- [Permissions and trust](#permissions-and-trust)
- [Feature script API](#feature-script-api)
- [Package lifecycle](#package-lifecycle)
- [Examples](#examples)

## Installing and managing

1. Open **Settings → Extensions**.
2. Click **Install extension** (or use **Import → Extension**).
3. Interface extensions appear under the **Interface layout** selector. Feature
   extensions are installed disabled for safety; enable one with its toggle.

Selecting an interface extension applies its layout, theme, and CSS. Switching back to
**Default** removes its styles and restores the previous theme. Feature extensions run
only while enabled. Each extension's configuration fields and errors appear on the same
page.

## Package layout

```
my-extension.fsextension  (zip)
├── manifest.json          required, at archive root
├── scripts/               feature code
│   └── main.js
├── styles/                CSS
│   └── main.css
├── assets/                optional icons/images
├── theme-light.json       interface theme
└── theme-dark.json        interface theme
```

All paths in the manifest are relative to the extension folder. Absolute paths and `..`
traversal are rejected during install and read.

Files inside an installed extension, including `assets/`, are served to the renderer at
`freeshow-extension://<extension-id>/<path>`. For example an interface stylesheet can use
`background: url("freeshow-extension://com.example.studio/assets/logo.png")`.

## Manifest reference

```json
{
    "id": "com.example.livestream-helper",
    "name": "Livestream Helper",
    "version": "1.0.0",
    "author": "Example",
    "description": "Example feature extension.",
    "apiVersion": 1,
    "group": "feature",
    "feature": {
        "main": "scripts/main.js",
        "styles": ["styles/main.css"]
    },
    "permissions": ["settings", "commands"],
    "settings": [
        {
            "key": "greeting",
            "label": "Greeting",
            "type": "text",
            "default": "Hello",
            "placeholder": "Greeting"
        }
    ]
}
```

| Field | Required | Description |
| --- | --- | --- |
| `id` | recommended | Stable identifier used for the install folder and in-place upgrades |
| `name` | yes | Display name |
| `version` | no | Informational version string |
| `author` | no | Author or organization |
| `description` | no | Shown in the Extensions settings page |
| `apiVersion` | no | API version; currently `1` |
| `group` | yes | `"interface"` or `"feature"` |
| `interface` | interface group | Layout, theme, styles, and modes |
| `feature` | feature group | Script entry and styles |
| `permissions` | no | Capabilities requested by a feature script |
| `settings` | no | Schema for the extension's settings form |

## Interface extensions

Interface extensions are declarative. They describe the shell layout and optional visual
theme, so they do not need script permissions.

```json
{
    "id": "com.example.studio",
    "name": "Studio Interface",
    "version": "1.0.0",
    "apiVersion": 1,
    "group": "interface",
    "interface": {
        "defaultMode": "light",
        "layout": {
            "navigation": "top",
            "header": true,
            "library": true,
            "inspector": true,
            "drawer": true,
            "libraryWidth": 300,
            "inspectorWidth": 330,
            "railWidth": 74,
            "headerHeight": 56,
            "panelRadius": 6,
            "gap": 14,
            "padding": 14,
            "cardStyle": true
        },
        "modes": {
            "light": { "name": "Light", "theme": "theme-light.json" },
            "dark": { "name": "Dark", "theme": "theme-dark.json" }
        },
        "styles": ["styles/main.css"]
    }
}
```

### Layout keys

| Key | Values / default | Effect |
| --- | --- | --- |
| `navigation` | `"left"` (default), `"top"`, `"none"` | Left icon rail, centered top navigation, or no navigation chrome |
| `header` | `true` | Show the page header |
| `library` | `true` | Show the left library column |
| `inspector` | `true` | Show the preview and tools column |
| `drawer` | `true` | Show the bottom drawer on Show and Edit |
| `libraryWidth`, `inspectorWidth`, `railWidth`, `headerHeight` | px | Panel dimensions |
| `panelRadius`, `gap`, `padding` | px | Panel corners and spacing |
| `cardStyle` | `true` | Set `false` for an edge-to-edge shell without rounded panels |

### Themes, modes, and CSS

`interface.theme` is a path to a theme JSON file (same shape as a `.fstheme`) or an inline
theme object. `interface.styles` are CSS files injected while the extension is selected.

For light/dark support, define `interface.modes`. A mode can supply its own `theme` and
`styles`; common `interface.styles` apply to every mode. The active mode is selected in
**Settings → Extensions** and persisted as `extensionSettings[extId].mode`.

```json
"interface": {
    "defaultMode": "light",
    "modes": {
        "light": { "name": "Light", "theme": "theme-light.json" },
        "dark": { "name": "Dark", "theme": "theme-dark.json" }
    },
    "styles": ["styles/main.css"]
}
```

Scope custom CSS under `.ui-extension-root` or `[data-extension="<id>"]`. The selected
mode is also available as `[data-mode="light"]` / `[data-mode="dark"]` on the root.
The shell exposes these stable classes: `.ui-extension-root`, `.rail`, `.topbar`, `.top-nav`,
`.top-actions`, `.workspace`, `.library-panel`, `.stage-panel`, `.inspector-panel`,
`.drawer-dock`, `.nav-button`, `.icon-button`, and `.output-button`.

Interface extensions can also declare `settings`. Their current values are exposed as CSS
custom properties on `.ui-extension-root` using the `--ext-setting-<key>` name (for
example a setting with key `accent` is available as `var(--ext-setting-accent)`).

### Theme file shape

A theme file is the same shape used by `.fstheme` files:

```json
{
    "name": "Studio Light",
    "font": { "family": "CMGSans", "size": "1em" },
    "colors": {
        "primary": "#e9ebee",
        "primary-lighter": "#cfd3d8",
        "primary-darker": "#f5f6f8",
        "primary-darkest": "#ffffff",
        "text": "#25282c",
        "textInvert": "#ffffff",
        "secondary-text": "#ffffff",
        "secondary": "#4a92b8",
        "secondary-opacity": "rgba(74, 146, 184, 0.24)",
        "hover": "rgb(37 40 44 / 0.05)",
        "focus": "rgb(37 40 44 / 0.09)"
    }
}
```

The active extension theme also drives JavaScript-derived colors such as icon gradients.

## Feature extensions

A feature script runs inside an async function and receives the `api` object:

```json
{
    "name": "Hello Feature",
    "version": "1.0.0",
    "apiVersion": 1,
    "group": "feature",
    "feature": {
        "main": "scripts/main.js",
        "styles": ["styles/main.css"]
    },
    "permissions": ["settings", "commands"],
    "settings": [
        { "key": "greeting", "label": "Greeting", "type": "text", "default": "Hello" }
    ]
}
```

Example `scripts/main.js`:

```js
// scripts/main.js
const greeting = () => api.settings.get("greeting", "Hello")

api.settings.onChange("greeting", (value) => api.log("greeting changed:", value))
api.on("page:changed", (page) => api.log("page:", page))

api.commands.register("hello.greet", {
    title: "Say hello",
    run: () => api.toast(`${greeting()}!`)
})

return () => api.log("disabled")
```

Feature scripts can return a cleanup function, or a Promise resolving to one; it runs when
the extension is disabled, removed, or replaced. Script errors and load errors are shown
on the extension card in **Settings → Extensions**. `feature.styles` are injected while the
feature is enabled and removed when it is disabled.

## Settings schema

Extensions can declare a configuration form rendered in **Settings → Extensions**:

```json
"settings": [
    {
        "key": "greeting",
        "label": "Greeting",
        "type": "text",
        "default": "Hello",
        "placeholder": "Greeting"
    },
    {
        "key": "showToast",
        "label": "Show toast on start",
        "type": "toggle",
        "default": true
    },
    {
        "key": "repeat",
        "label": "Repeat count",
        "type": "number",
        "default": 1,
        "min": 1,
        "max": 5
    },
    {
        "key": "tone",
        "label": "Tone",
        "type": "dropdown",
        "default": "info",
        "options": [
            { "value": "info", "label": "Info" },
            { "value": "happy", "label": "Happy" }
        ]
    }
]
```

Supported types: `text`, `textarea`, `number`, `toggle`, `dropdown` (requires `options`),
and `color`. Optional fields: `default`, `placeholder`, `description`, `min`, `max`,
`step`. Values are stored as `extensionSettings[extId][key]`; extensions can read defaults
through `api.settings.get` and react to changes with `api.settings.onChange`.
Each extension with settings has a **Reset** button in the manager.

## Permissions and trust

Feature scripts only receive API areas they declare in `permissions`:

| Permission | Enables |
| --- | --- |
| `state:read` | `api.get` and `api.watch` |
| `app:control` | Page, show, project, settings, quick-search, theme, and output controls |
| `actions:run` | `api.actions.run`, `api.actions.runByName`, `api.actions.trigger` |
| `commands` | `api.commands` |
| `settings` | `api.settings` |
| `ui:style` | `api.ui.addStyle` |
| `capture` | `api.capture.sources(type)`, `api.capture.outputFrames(...)` |
| `displays` | `api.displays` virtual display registration |

Feature scripts run in the Electron renderer with WebUSB enabled, so an extension can
request and drive a compatible USB device directly through `navigator.usb`. The chooser
grants the first device matching the filters passed to `navigator.usb.requestDevice()` that
has not already been granted in this session, so repeated requests can pair multiple devices.

Extensions can also register virtual displays with `api.displays`. Registered displays are
appended to `GET_DISPLAYS`, so outputs can select them just like a physical screen. An
output whose `screen` is a virtual display renders offscreen at the display's resolution
and its rendered frames can be subscribed to with `api.capture.outputFrames`.

Unknown permissions are rejected during install. Base methods (`api.extension`,
`api.apiVersion`, `api.log`, `api.toast`, `api.on`, `api.emit`) are always available.
Calling a gated method without the permission throws an error, which is reported on the
extension card. New feature extensions are installed disabled; explicitly enable one in
**Settings → Extensions** to run it.

## Feature script API

### Identity and feedback

- `api.extension` — `{ id, name, version, author }`
- `api.apiVersion` — `1`
- `api.log(...args)`
- `api.toast(message)`

### Events

`api.on(event, handler)` returns an unsubscribe function. `api.emit(event, data)` emits a
custom extension event to all listeners.

| Event | Payload |
| --- | --- |
| `page:changed` | active page id |
| `show:changed` | active show ref or `null` |
| `project:changed` | active project id or `null` |
| `edit:changed` | active edit object |
| `slide:changed` | `{ outputId, slide }` when an output's slide changes |
| `output:toggled` | whether output display is active |
| `theme:changed` | active theme id |
| `timers:changed` | active timers array |

### State (requires `state:read`)

- `api.get(storeName)` — current value or `undefined` for an unknown store
- `api.watch(storeName, handler, immediate = true)` — calls `handler(value)` immediately
  by default and on every change; returns an unsubscribe function

Allowed stores: `activePage`, `activeShow`, `activeProject`, `activeEdit`, `activeStage`,
`activeTimers`, `activeDrawerTab`, `outputDisplay`, `outputState`, `outputCache`,
`outputSlideCache`, `outputs`, `loaded`, `theme`, `themes`, `activeProfile`, `profiles`,
`shows`, `showsCache`, `projects`, `special`, `actions`, `groups`, `categories`, `settingsTab`,
`timers`, `slideTimers`, `playingAudio`, `playingVideos`, `dictionary`, `version`, `os`,
`focusMode`, and `quickSearchActive`.

### App controls (requires `app:control`)

- `api.app.setPage(page)` — `"show" | "edit" | "stage" | "draw" | "settings"`
- `api.app.openShow(showId)`
- `api.app.openProject(projectId | null)`
- `api.app.openSettings(tab?)`
- `api.app.quickSearch()`
- `api.app.setTheme(themeId)`
- `api.app.toggleOutput(outputId?)` — toggles the active outputs, or one specific output
- `api.app.setOutputScreen(outputId, screenId | null)` — assigns an output to a display or
  clears the screen assignment
- `api.app.nextSlide()` / `api.app.previousSlide()` — advance or rewind the active output
- `api.app.startShow(showId)` — starts a show by id
- `api.app.clearSlide()` / `api.app.clearAll()` — clear the active output

### Actions (requires `actions:run`)

- `api.actions.run(actionId)` — run an existing FreeShow custom action by id
- `api.actions.runByName(name)` — run by closest matching name
- `api.actions.trigger(id, data?)` — run a built-in action by id (for example `next_slide`,
  `start_show`, `id_start_timer`, `clear_all`). Data shape depends on the action.

### Commands (requires `commands`)

- `api.commands.register(id, { title?, run })`
- `api.commands.unregister(id)`
- `api.commands.run(id, ...args)`
- `api.commands.list()` — `[{ id, title, extensionId }]`

Commands are registered in FreeShow's shared action registry, so they appear as regular
actions in the Actions picker and can be attached to keyboard shortcuts, slide actions,
MIDI, and other triggers. They are shared between enabled extensions and are removed
automatically when their owner is disabled or uninstalled.

### Settings (requires `settings`)

- `api.settings.get(key, fallback?)` — stored value, manifest default, or fallback
- `api.settings.set(key, value)` — persists and notifies listeners
- `api.settings.onChange(key, handler)` — called when the value changes; returns an
  unsubscribe function

### UI (requires `ui:style`)

- `api.ui.addStyle(css)` — injects a style element and returns a remover; styles are also
  removed automatically when the extension is disabled

### Capture (requires `capture`)

- `api.capture.sources(type)` — resolves to `{ name, id }[]` from Electron's
  `desktopCapturer`; `type` is `"screen"` or `"window"`. Pass the `id` to `getUserMedia`
  with `chromeMediaSource: "desktop"`
- `api.capture.outputFrames(outputId, width, handler)` — subscribes to rendered frames from
  an output and returns an unsubscribe function. `handler(frame)` receives
  `{ xres, yres, format, data }` where `format` is `"bgra"` or `"rgba"` and `data` is a
  `Uint8Array`. Copy the frame before returning if you need to keep it after the callback.

### Displays (requires `displays`)

- `api.displays.register({ id?, name, width, height, modes? })` — registers a virtual
  display and returns its full id (prefixed with the extension id). `modes` is an optional
  array of `{ width, height, refreshHz? }` describing selectable resolutions.
- `api.displays.update(id, patch)` — updates name, size, or modes; outputs targeting that
  display are resized automatically.
- `api.displays.unregister(id)` — removes the display. Registered displays are also removed
  automatically when the extension is disabled or uninstalled.

## Package lifecycle

- **Upgrade:** re-importing an extension with the same `id` replaces its files in place and
  preserves its enabled state and settings.
- **Uninstall:** remove from **Settings → Extensions** (two-step confirmation). The
  extension folder, metadata, and stored settings are removed.
- **Errors:** invalid manifests and unsafe file paths are rejected during install.
  Invalid extension archives are not extracted into the active Extensions directory.

## Examples

- `extensions/hello.fsextension` — feature extension with settings, a command, events, and
  a toast.
- `extensions/paper-studio.fsextension` — top-navigation interface with light and dark modes
  and a ProPresenter-inspired palette.
