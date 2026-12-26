# FreeShow Extensions

A FreeShow extension is a `.fsextension` file — a ZIP archive. Install it from
**Settings → Extensions → Install extension** (or **Import → Extension**). Extensions are
extracted to `Documents/FreeShow/Extensions/<id>/`.

## Package layout

```
my-extension.fsextension  (zip)
├── manifest.json          required, at archive root
├── scripts/               feature code
│   └── main.js
├── styles/                CSS
│   └── main.css
├── assets/                optional icons/images
└── theme.json             optional interface theme
```

## Manifest

Two extension groups are supported: `interface` and `feature`.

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

```json
{
    "id": "com.example.modern-interface",
    "name": "Modern Interface",
    "version": "1.0.0",
    "apiVersion": 1,
    "group": "interface",
    "interface": {
        "layout": {
            "navigation": "left",
            "header": true,
            "library": true,
            "inspector": true,
            "drawer": true,
            "libraryWidth": 280,
            "inspectorWidth": 320,
            "railWidth": 74,
            "headerHeight": 64,
            "panelRadius": 14,
            "gap": 12,
            "padding": 12,
            "cardStyle": true
        },
        "theme": "theme.json",
        "styles": ["styles/main.css"]
    }
}
```

### Interface layout keys

`navigation`: `"left"` / `"top"` / `"none"`. Booleans: `header`, `library`, `inspector`,
`drawer`. Numbers (px): `libraryWidth`, `inspectorWidth`, `railWidth`, `headerHeight`,
`panelRadius`, `gap`, `padding`. `cardStyle: false` removes rounded panels.

`interface.theme` can be a path to a theme JSON file (same shape as `.fstheme`) or an
inline theme object. `interface.styles` are CSS files injected while the interface
extension is active. Scope custom CSS under `.ui-extension-root` or
`[data-extension="<id>"]`.

### Interface modes

Interface extensions can declare multiple modes (for example light and dark) with their
own theme and optional styles:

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

When multiple modes are present, FreeShow shows a **Mode** selector for the extension in
**Settings → Extensions**. The active mode is stored in `extensionSettings[extId].mode`.
Common `interface.styles` are used for all modes; a mode may override them with its own
`styles` array.

### Settings schema

Extensions can declare a configuration form rendered in **Settings → Extensions**.
Supported field types: `text`, `textarea`, `number`, `toggle`, `dropdown`, `color`.
Each field has `key`, `label`, `type`, optional `default`, `placeholder`, `description`,
`min`, `max`, `step`, and `options` for dropdowns.

Values are stored per extension and available through `api.settings`.

## Permissions and trust

Feature scripts run trusted JS in the renderer, but only receive the API areas they
declare in `permissions`:

- `state:read` — `api.get` / `api.watch`
- `app:control` — `api.app` controls
- `actions:run` — `api.actions`
- `commands` — `api.commands`
- `settings` — `api.settings`
- `ui:style` — `api.ui.addStyle`

Unknown permissions are rejected during install. New feature extensions are installed
disabled; enable one explicitly in **Settings → Extensions** to run its script. Interface
extensions are declarative and need no script permissions.

## Package lifecycle

Re-importing an extension with the same manifest `id` upgrades it in place while preserving
its enabled state. Uninstall from **Settings → Extensions**; the extension folder is
removed and its metadata/settings are cleared.

## Feature script API

`feature.main` is the body of an async function receiving `api`. It may return a cleanup
function (or Promise resolving to one).

- `api.extension` — `{ id, name, version, author }`
- `api.apiVersion`
- `api.on(event, handler)` / `api.emit(event, data)` — events:
  `page:changed`, `show:changed`, `project:changed`, `edit:changed`,
  `output:toggled`, `theme:changed`, `timers:changed`
- `api.get(storeName)` / `api.watch(storeName, handler, immediate?)` — allowlisted
  public stores (`activePage`, `activeShow`, `activeProject`, `activeEdit`,
  `activeStage`, `activeTimers`, `outputDisplay`, `outputs`, `loaded`, `theme`,
  `themes`, `activeProfile`, `profiles`, `shows`, `showsCache`, `projects`, `special`,
  `actions`, `groups`, `categories`, `settingsTab`, `timers`, `quickSearchActive`)
- `api.app`: `setPage`, `openShow`, `openProject`, `openSettings`, `quickSearch`,
  `setTheme`, `toggleOutput`
- `api.actions`: `run(actionId)`, `runByName(name)`
- `api.commands`: `register(id, { title, run })`, `unregister(id)`,
  `run(id, ...args)`, `list()`
- `api.settings`: `get(key, fallback)`, `set(key, value)`,
  `onChange(key, handler)`
- `api.toast(message)`, `api.log(...args)`
- `api.ui.addStyle(css)` — injects CSS and returns a remover

Example `scripts/main.js`:

```js
const greeting = () => api.settings.get("greeting", "Hello")

api.settings.onChange("greeting", (value) => api.log("greeting changed:", value))
api.on("page:changed", (page) => api.log("page:", page))

api.commands.register("hello.greet", {
    title: "Say hello",
    run: () => api.toast(`${greeting()}!`)
})

return () => api.log("disabled")
```

Only install extensions you trust: feature scripts run trusted local code in the
FreeShow renderer against the API above.

## Examples

- `extensions/hello.fsextension` — feature extension with settings, a command, events,
  and a toast.
- `extensions/paper-studio.fsextension` — top-navigation interface with light and dark modes in a neutral, ProPresenter-inspired palette.
