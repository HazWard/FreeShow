import { get, writable } from "svelte/store"
import type { ExtensionBundle, ExtensionLayoutConfig, ExtensionManifest, ExtensionPermission, ExtensionSettingField, ExtensionVirtualDisplay, InstalledExtension } from "../../types/Extensions"
import type { Themes } from "../../types/Settings"
import { OUTPUT } from "../../types/Channels"
import { Main } from "../../types/IPC/Main"
import { requestMain } from "../IPC/main"
import { getAction, listActions, registerAction, unregisterAction } from "../components/actions/actionRegistry"
import { runActionId, runActionByName } from "../components/actions/actions"
import { toggleOutputs } from "../components/helpers/output"
import { newToast } from "./common"
import { send } from "./request"
import { onStreamFrame } from "./streamPort"
import { actions, activeDrawerTab, activeEdit, activePage, activeProfile, activeProject, activeShow, activeStage, activeTimers, categories, dictionary, focusMode, groups, loaded, os, outputCache, outputDisplay, outputSlideCache, outputState, outputs, playingAudio, playingVideos, profiles, projects, quickSearchActive, settingsTab, shows, showsCache, slideTimers, special, theme as themeStore, themes as themesStore, timers, version } from "../stores"

export interface Extension {
    id: string
    installId?: string
    name: string
    version?: string
    author?: string
    description?: string
    group: "interface" | "feature"
    layout?: ExtensionLayoutConfig
    theme?: Themes
    css?: string
    defaultMode?: string
    modes?: { [key: string]: { name: string; theme?: Themes; css?: string } }
    script?: string
    permissions?: ExtensionPermission[]
    settings?: ExtensionSettingField[]
    builtIn?: boolean
}

export interface ExtensionCommand {
    id: string
    title: string
    run: (...args: any[]) => any
}

export const defaultExtensionLayout: Required<ExtensionLayoutConfig> = {
    navigation: "left",
    header: true,
    library: true,
    inspector: true,
    drawer: true,
    libraryWidth: 280,
    inspectorWidth: 320,
    railWidth: 74,
    headerHeight: 64,
    panelRadius: 14,
    gap: 12,
    padding: 12,
    cardStyle: true
}

export const extensionBundles = writable<{ [key: string]: ExtensionBundle }>({})
export const extensionErrors = writable<{ [key: string]: string }>({})

const loadingBundles = new Set<string>()

export function toExtension(record: InstalledExtension, bundle?: ExtensionBundle): Extension {
    const manifest = record.manifest
    return {
        id: record.id,
        installId: record.installId,
        name: manifest.name,
        version: manifest.version,
        author: manifest.author,
        description: manifest.description,
        group: manifest.group,
        layout: manifest.interface?.layout,
        theme: bundle?.theme,
        css: bundle?.css,
        defaultMode: manifest.interface?.defaultMode,
        modes: bundle?.modes,
        script: bundle?.script,
        permissions: manifest.permissions || [],
        settings: manifest.settings
    }
}

export function getInstalledExtensions(specialValue: any = get(special)): { [key: string]: InstalledExtension } {
    return specialValue?.extensions || {}
}

export async function loadExtensionBundle(record: InstalledExtension) {
    if (!record?.installId || !record.manifest) return
    if (loadingBundles.has(record.id)) return
    loadingBundles.add(record.id)

    try {
        const bundle = await requestMain(Main.EXTENSION_READ, { installId: record.installId, manifest: record.manifest })
        if (!bundle) throw new Error("Files could not be loaded")

        extensionBundles.update((a) => ({ ...a, [record.id]: bundle }))
        extensionErrors.update((a) => {
            if (!(record.id in a)) return a
            const copy = { ...a }
            delete copy[record.id]
            return copy
        })
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(`Could not load extension ${record.manifest.name}:`, err)
        extensionErrors.update((a) => ({ ...a, [record.id]: message }))
    } finally {
        loadingBundles.delete(record.id)
    }
}

export function importExtensionBundles(bundles: ExtensionBundle[]) {
    const valid = bundles.filter((a) => !!a?.manifest)
    if (!valid.length) return

    const current = get(special)
    special.update((a) => {
        a.extensions = { ...(a.extensions || {}) }
        a.enabledExtensions = { ...(a.enabledExtensions || {}) }

        valid.forEach((bundle) => {
            const existing = current.extensions?.[bundle.id]
            const existingEnabled = current.enabledExtensions?.[bundle.id]
            const record: InstalledExtension = {
                id: bundle.id,
                installId: bundle.installId,
                manifest: bundle.manifest
            }
            a.extensions[bundle.id] = record
            a.enabledExtensions[bundle.id] = bundle.manifest.group === "feature" ? (existingEnabled !== undefined ? existingEnabled : false) : true
            if (!existing && bundle.manifest.group === "interface" && !a.uiExtension) a.uiExtension = bundle.id
        })
        return a
    })

    extensionBundles.update((a) => {
        const copy = { ...a }
        valid.forEach((bundle) => {
            copy[bundle.id] = bundle
        })
        return copy
    })
    extensionErrors.update((a) => {
        const copy = { ...a }
        valid.forEach((bundle) => delete copy[bundle.id])
        return copy
    })
    newToast("main.finished")
}

// --- runtime ---

const extensionDisplays: Map<string, Map<string, ExtensionVirtualDisplay & { id: string }>> = new Map()

function syncExtensionDisplays(extensionId: string) {
    const displays = [...(extensionDisplays.get(extensionId)?.values() || [])]
    requestMain(Main.EXTENSION_DISPLAYS, { extensionId, displays }).catch((err) => console.error(`Could not sync virtual displays for ${extensionId}:`, err))
}

function syncOutputBoundsForDisplay(displayId: string, display: ExtensionVirtualDisplay) {
    const changed: string[] = []
    outputs.update((all: any) => {
        Object.entries(all).forEach(([outputId, output]: [string, any]) => {
            if (output?.screen !== displayId) return
            output.bounds = { ...output.bounds, width: display.width, height: display.height }
            changed.push(outputId)
        })
        return all
    })
    for (const id of changed) {
        const output = get(outputs)[id]
        if (output) send(OUTPUT, ["UPDATE_BOUNDS"], { id, ...output })
    }
}

const watchableStores: { [key: string]: any } = {
    activePage,
    activeShow,
    activeProject,
    activeEdit,
    activeStage,
    activeTimers,
    activeDrawerTab,
    outputDisplay,
    outputState,
    outputCache,
    outputSlideCache,
    outputs,
    loaded,
    theme: themeStore,
    themes: themesStore,
    activeProfile,
    profiles,
    shows,
    showsCache,
    projects,
    special,
    actions,
    groups,
    categories,
    settingsTab,
    timers,
    slideTimers,
    playingAudio,
    playingVideos,
    dictionary,
    version,
    os,
    focusMode,
    quickSearchActive
}

const eventListeners = new Map<string, Set<(...args: any[]) => void>>()
const settingsListeners = new Map<string, Map<string, Set<(value: any) => void>>>()
const lastSettingsValues = new Map<string, { [key: string]: any }>()
let activeModules = new Map<string, { script: string; api: any; dispose: () => void }>()

function getExtensionSettings(ext: Extension): { [key: string]: any } {
    const defaults: { [key: string]: any } = {}
    ;(ext.settings || []).forEach((field) => {
        if (field.default !== undefined) defaults[field.key] = field.default
    })
    const values = get(special)?.extensionSettings?.[ext.id] || {}
    return { ...defaults, ...values }
}

export function notifyExtensionSettings(allSettings: any) {
    settingsListeners.forEach((keyListeners, extId) => {
        const values = allSettings?.[extId] || {}
        const previous = lastSettingsValues.get(extId) || {}

        keyListeners.forEach((handlers, key) => {
            if (previous[key] === values[key]) return
            handlers.forEach((handler) => {
                try {
                    handler(values[key])
                } catch (err) {
                    console.error(`Extension setting listener failed (${extId}.${key}):`, err)
                }
            })
        })
        lastSettingsValues.set(extId, { ...values })
    })
}

export function emitExtensionEvent(event: string, data?: any) {
    eventListeners.get(event)?.forEach((handler) => {
        try {
            handler(data)
        } catch (err) {
            console.error(`Extension event handler failed (${event}):`, err)
        }
    })
}

function extensionCommandActionId(id: string): string {
    return "extension_command_" + id.replace(/[^a-zA-Z0-9_-]/g, "_")
}

async function runRegisteredAction(id: string, data?: any) {
    const action = getAction(id)
    if (!action?.run) throw new Error(`Unknown action: ${id}`)
    return await action.run(data, { source: "extension" })
}

export async function uninstallExtension(id: string) {
    const record = get(special)?.extensions?.[id]
    if (!record) return false

    const removed = await requestMain(Main.EXTENSION_UNINSTALL, { installId: record.installId })
    if (!removed) return false

    special.update((a) => {
        if (a.extensions) delete a.extensions[id]
        if (a.enabledExtensions) delete a.enabledExtensions[id]
        if (a.extensionSettings) delete a.extensionSettings[id]
        if (a.uiExtension === id) delete a.uiExtension
        return a
    })
    extensionBundles.update((a) => {
        const copy = { ...a }
        delete copy[id]
        return copy
    })
    extensionErrors.update((a) => {
        const copy = { ...a }
        delete copy[id]
        return copy
    })

    return true
}

export function createExtensionApi(ext: Extension) {
    const disposers: (() => void)[] = []
    const permissions = new Set(ext.permissions || [])
    const gate = <T extends (...args: any[]) => any>(permission: ExtensionPermission, fn: T): T => {
        return ((...args: any[]) => {
            if (!permissions.has(permission)) throw new Error(`Extension permission missing: ${permission}`)
            return fn(...args)
        }) as T
    }
    const setError = (message: string | null) => {
        extensionErrors.update((a) => {
            if (!message) {
                if (!(ext.id in a)) return a
                const copy = { ...a }
                delete copy[ext.id]
                return copy
            }
            return { ...a, [ext.id]: message }
        })
    }

    const api = {
        apiVersion: 1,
        extension: { id: ext.id, name: ext.name, version: ext.version || "", author: ext.author || "" },

        log: (...args: any[]) => console.log(`[extension:${ext.name}]`, ...args),
        toast: (message: string) => newToast(message),

        on: (event: string, handler: (...args: any[]) => void) => {
            if (typeof handler !== "function") return () => {}
            if (!eventListeners.has(event)) eventListeners.set(event, new Set())
            eventListeners.get(event)!.add(handler)
            const off = () => eventListeners.get(event)?.delete(handler)
            disposers.push(off)
            return off
        },

        emit: (event: string, data?: any) => emitExtensionEvent(event, data),

        get: gate("state:read", (storeName: string) => {
            const store = watchableStores[storeName]
            return store ? get(store) : undefined
        }),

        watch: gate("state:read", (storeName: string, handler: (value: any) => void, immediate = true) => {
            const store = watchableStores[storeName]
            if (!store || typeof handler !== "function") return () => {}

            let first = true
            const unsubscribe = store.subscribe((value: any) => {
                if (first) {
                    first = false
                    if (!immediate) return
                }
                try {
                    handler(value)
                } catch (err) {
                    console.error(`Extension watcher failed (${storeName}):`, err)
                }
            })
            disposers.push(unsubscribe)
            return unsubscribe
        }),

        app: {
            setPage: gate("app:control", (page: string) => activePage.set(page as any)),
            openShow: gate("app:control", (showId: string) => activeShow.set({ id: showId, type: "show" })),
            openProject: gate("app:control", (projectId: string | null) => activeProject.set(projectId)),
            openSettings: gate("app:control", (tab?: string) => {
                if (tab) settingsTab.set(tab as any)
                activePage.set("settings")
            }),
            quickSearch: gate("app:control", () => quickSearchActive.set(true)),
            setTheme: gate("app:control", (themeId: string) => themeStore.set(themeId)),
            toggleOutput: gate("app:control", (outputId?: string) => toggleOutputs(outputId ? [outputId] : null)),
            setOutputScreen: gate("app:control", async (outputId: string, screenId: string | null) => {
                if (!get(outputs)[outputId]) throw new Error(`Unknown output: ${outputId}`)
                const displays: any[] = screenId ? (await requestMain(Main.GET_DISPLAYS)) || [] : []
                const display = displays.find((a) => String(a.id) === String(screenId))
                if (screenId && !display) throw new Error(`Unknown display: ${screenId}`)
                outputs.update((a: any) => {
                    const out = a[outputId]
                    if (!out) return a
                    if (display) {
                        out.screen = String(display.id)
                        if (display.bounds) out.bounds = { ...display.bounds }
                    } else {
                        out.screen = null
                    }
                    return a
                })
                const updated = get(outputs)[outputId]
                if (updated) send(OUTPUT, ["UPDATE_BOUNDS"], { id: outputId, ...updated })
            }),
            nextSlide: gate("app:control", () => runRegisteredAction("next_slide")),
            previousSlide: gate("app:control", () => runRegisteredAction("previous_slide")),
            startShow: gate("app:control", (showId: string) => runRegisteredAction("start_show", { id: showId })),
            clearSlide: gate("app:control", () => runRegisteredAction("clear_slide")),
            clearAll: gate("app:control", () => runRegisteredAction("clear_all"))
        },

        actions: {
            run: gate("actions:run", (actionId: string) => runActionId(actionId, "extension")),
            runByName: gate("actions:run", (name: string) => runActionByName(name, "extension")),
            trigger: gate("actions:run", (id: string, data?: any) => runRegisteredAction(id, data))
        },

        commands: {
            register: gate("commands", (id: string, command: { title?: string; run: (...args: any[]) => any }) => {
                if (!id || !command || typeof command.run !== "function") return
                const dispose = registerAction({
                    id: extensionCommandActionId(id),
                    name: command.title || id,
                    icon: "actions",
                    section: "settings.extensions",
                    owner: ext.id,
                    extensionId: ext.id,
                    commandId: id,
                    run: (...args: any[]) => command.run(...args)
                })
                disposers.push(dispose)
            }),
            unregister: gate("commands", (id: string) => unregisterAction(extensionCommandActionId(id), ext.id)),
            run: gate("commands", (id: string, ...args: any[]) => getAction(extensionCommandActionId(id))?.run?.(...args)),
            list: gate("commands", () =>
                listActions()
                    .filter((action) => action.extensionId && action.commandId)
                    .map((action) => ({
                        id: action.commandId!,
                        title: action.name || action.commandId!,
                        extensionId: action.extensionId!
                    }))
            )
        },

        settings: {
            get: gate("settings", (key: string, fallback?: any) => {
                const values = getExtensionSettings(ext)
                return values[key] !== undefined ? values[key] : fallback
            }),
            set: gate("settings", (key: string, value: any) => {
                special.update((a) => {
                    if (!a.extensionSettings) a.extensionSettings = {}
                    if (!a.extensionSettings[ext.id]) a.extensionSettings[ext.id] = {}
                    a.extensionSettings[ext.id][key] = value
                    return a
                })
            }),
            onChange: gate("settings", (key: string, handler: (value: any) => void) => {
                if (typeof handler !== "function") return () => {}
                if (!settingsListeners.has(ext.id)) settingsListeners.set(ext.id, new Map())
                const keyListeners = settingsListeners.get(ext.id)!
                if (!keyListeners.has(key)) keyListeners.set(key, new Set())
                keyListeners.get(key)!.add(handler)
                lastSettingsValues.set(ext.id, { ...(get(special)?.extensionSettings?.[ext.id] || {}) })

                const off = () => keyListeners.get(key)?.delete(handler)
                disposers.push(off)
                return off
            })
        },

        ui: {
            addStyle: gate("ui:style", (css: string) => {
                if (typeof document === "undefined" || !css) return () => {}
                const style = document.createElement("style")
                style.dataset.extension = ext.id
                style.textContent = css
                document.head.appendChild(style)
                const remove = () => style.remove()
                disposers.push(remove)
                return remove
            })
        },

        capture: {
            sources: gate("capture", (type: "screen" | "window" = "screen") => requestMain(type === "window" ? Main.GET_WINDOWS : Main.GET_SCREENS)),
            outputFrames: gate("capture", (outputId: string, width: number, handler: (frame: any) => void) => {
                if (!outputId || typeof handler !== "function") return () => {}
                const subscriber = "ext-" + Math.random().toString(36).slice(2, 10)
                send(OUTPUT, ["PREVIEW_SUBSCRIBE"], { id: outputId, subscriber, width: Math.max(2, Math.round(Number(width) || 0)) })
                const stopListener = onStreamFrame("PREVIEW", (data) => {
                    if (data.id !== outputId) return
                    try {
                        handler(data.frame)
                    } catch (err) {
                        console.error(`Extension frame handler failed (${outputId}):`, err)
                    }
                })
                const stop = () => {
                    stopListener()
                    send(OUTPUT, ["PREVIEW_UNSUBSCRIBE"], { id: outputId, subscriber })
                }
                disposers.push(stop)
                return stop
            })
        },

        displays: {
            register: gate("displays", (display: ExtensionVirtualDisplay) => {
                if (!display || !display.name || !(display.width > 0) || !(display.height > 0)) throw new Error("Invalid virtual display")
                const localId = display.id || "display-" + Math.random().toString(36).slice(2, 8)
                const id = `ext:${ext.id}:${localId}`
                const entry = { ...display, id }
                if (!extensionDisplays.has(ext.id)) extensionDisplays.set(ext.id, new Map())
                extensionDisplays.get(ext.id)!.set(id, entry)
                syncExtensionDisplays(ext.id)
                syncOutputBoundsForDisplay(id, entry)
                const remove = () => {
                    const displays = extensionDisplays.get(ext.id)
                    if (!displays?.has(id)) return
                    displays.delete(id)
                    syncExtensionDisplays(ext.id)
                }
                disposers.push(remove)
                return id
            }),
            update: gate("displays", (id: string, patch: Partial<ExtensionVirtualDisplay>) => {
                const entry = extensionDisplays.get(ext.id)?.get(id)
                if (!entry) return
                Object.assign(entry, patch, { id })
                syncExtensionDisplays(ext.id)
                syncOutputBoundsForDisplay(id, entry)
            }),
            unregister: gate("displays", (id: string) => {
                const displays = extensionDisplays.get(ext.id)
                if (!displays?.has(id)) return
                displays.delete(id)
                syncExtensionDisplays(ext.id)
            })
        },

        _setError: setError
    }

    return {
        api,
        dispose: () => {
            disposers
                .splice(0)
                .reverse()
                .forEach((dispose) => {
                    try {
                        dispose()
                    } catch (err) {
                        console.error(`Extension cleanup failed (${ext.name}):`, err)
                    }
                })
        }
    }
}

export function activateExtension(ext: Extension) {
    if (!ext.script || activeModules.has(ext.id)) return

    const { api, dispose } = createExtensionApi(ext)
    let scriptCleanup: null | (() => void) = null
    let deactivated = false

    let styleElement: HTMLStyleElement | null = null
    if (ext.css && typeof document !== "undefined") {
        styleElement = document.createElement("style")
        styleElement.dataset.extension = ext.id
        styleElement.textContent = ext.css
        document.head.appendChild(styleElement)
    }

    try {
        const fn = new Function("api", `return (async () => {\n${ext.script}\n})()`)
        const result = fn(api)

        Promise.resolve(result)
            .then((cleanup) => {
                if (typeof cleanup === "function") {
                    scriptCleanup = cleanup
                    if (deactivated) cleanup()
                }
            })
            .catch((err) => {
                console.error(`Extension failed (${ext.name}):`, err)
                api._setError(err instanceof Error ? err.message : String(err))
            })
    } catch (err) {
        console.error(`Extension failed to load (${ext.name}):`, err)
        api._setError(err instanceof Error ? err.message : String(err))
    }

    const moduleEntry = {
        script: ext.script,
        api,
        dispose: () => {
            deactivated = true
            try {
                scriptCleanup?.()
            } catch (err) {
                console.error(`Extension cleanup failed (${ext.name}):`, err)
            }
            styleElement?.remove()
            dispose()
        }
    }
    activeModules.set(ext.id, moduleEntry)
}

export function deactivateExtension(id: string) {
    const entry = activeModules.get(id)
    if (!entry) return
    entry.dispose()
    activeModules.delete(id)
}

export function syncExtensionRuntime(extensions: { [key: string]: Extension } = {}, enabled: { [key: string]: boolean } = {}) {
    const ids = Object.keys(extensions)

    for (const id of [...activeModules.keys()]) {
        const ext = extensions[id]
        if (!ext || enabled[id] !== true || !ext.script) deactivateExtension(id)
        else if (activeModules.get(id)?.script !== ext.script) deactivateExtension(id)
    }

    for (const id of ids) {
        const ext = extensions[id]
        if (ext.group !== "feature" || !ext.script || enabled[id] !== true) continue
        if (!activeModules.has(id)) activateExtension(ext)
    }
}

export function deactivateAllExtensions() {
    for (const id of [...activeModules.keys()]) deactivateExtension(id)
}

export function setupExtensionEvents() {
    let previousSlides: { [outputId: string]: string } = {}
    let slidesInitialized = false
    const stopSlides = outputs.subscribe((all: any) => {
        const next: { [outputId: string]: string } = {}
        const changed: { outputId: string; slide: any }[] = []
        Object.entries(all || {}).forEach(([outputId, output]: [string, any]) => {
            const slide = output?.out?.slide || null
            const key = JSON.stringify(slide)
            next[outputId] = key
            if (slidesInitialized && previousSlides[outputId] !== key) changed.push({ outputId, slide })
        })
        previousSlides = next
        if (!slidesInitialized) {
            slidesInitialized = true
            return
        }
        changed.forEach((data) => emitExtensionEvent("slide:changed", data))
    })

    const unsubscribers = [
        stopSlides,
        activePage.subscribe((value) => emitExtensionEvent("page:changed", value)),
        activeShow.subscribe((value) => emitExtensionEvent("show:changed", value)),
        activeProject.subscribe((value) => emitExtensionEvent("project:changed", value)),
        activeEdit.subscribe((value) => emitExtensionEvent("edit:changed", value)),
        outputDisplay.subscribe((value) => emitExtensionEvent("output:toggled", value)),
        themeStore.subscribe((value) => emitExtensionEvent("theme:changed", value)),
        activeTimers.subscribe((value) => emitExtensionEvent("timers:changed", value))
    ]

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe())
}
