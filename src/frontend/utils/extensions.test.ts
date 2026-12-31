import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ExtensionBundle } from "../../types/Extensions"
import { special } from "../stores"
import { getAction, listActions } from "../components/actions/actionRegistry"
import { createExtensionApi, extensionBundles, importExtensionBundles, notifyExtensionSettings, syncExtensionRuntime, toExtension, uninstallExtension } from "./extensions"

vi.mock("../IPC/main", () => ({ requestMain: vi.fn(async () => true) }))
vi.mock("./common", () => ({ newToast: vi.fn() }))
vi.mock("../components/actions/actions", () => ({ runActionId: vi.fn(), runActionByName: vi.fn() }))
vi.mock("../components/helpers/output", () => ({ toggleOutputs: vi.fn() }))

function featureBundle(extra: Partial<ExtensionBundle> = {}): ExtensionBundle {
    return {
        id: "com.test.feature",
        installId: "com.test.feature",
        manifest: {
            id: "com.test.feature",
            name: "Test Feature",
            version: "1.0.0",
            group: "feature",
            feature: { main: "scripts/main.js" },
            permissions: ["settings", "commands"],
            settings: [{ key: "greeting", label: "Greeting", type: "text", default: "Hello" }]
        },
        script: "api.log('enabled')",
        ...extra
    }
}

function interfaceBundle(): ExtensionBundle {
    return {
        id: "com.test.interface",
        installId: "com.test.interface",
        manifest: {
            id: "com.test.interface",
            name: "Test Interface",
            group: "interface",
            interface: { layout: { navigation: "top" }, styles: ["styles/main.css"] }
        },
        css: ".ui-extension-root { --test: 1; }"
    }
}

describe("extension installation and lifecycle state", () => {
    beforeEach(() => {
        special.set({})
        extensionBundles.set({})
    })

    it("installs feature extensions disabled until explicitly enabled", () => {
        importExtensionBundles([featureBundle()])

        const state = get(special)
        expect(state.extensions["com.test.feature"]).toBeTruthy()
        expect(state.enabledExtensions["com.test.feature"]).toBe(false)
        expect(state.uiExtension).toBeUndefined()
        expect(get(extensionBundles)["com.test.feature"]).toBeTruthy()
    })

    it("preserves the enabled state when upgrading an extension", () => {
        importExtensionBundles([featureBundle()])
        special.update((a) => {
            a.enabledExtensions["com.test.feature"] = true
            return a
        })

        importExtensionBundles([
            featureBundle({
                manifest: { ...featureBundle().manifest, version: "1.1.0" },
                script: "api.log('v1.1')"
            })
        ])

        const state = get(special)
        expect(state.extensions["com.test.feature"].manifest.version).toBe("1.1.0")
        expect(state.enabledExtensions["com.test.feature"]).toBe(true)
    })

    it("auto-selects a newly installed interface extension only when no layout is active", () => {
        importExtensionBundles([interfaceBundle()])
        expect(get(special).uiExtension).toBe("com.test.interface")

        special.set({})
        importExtensionBundles([featureBundle()])
        importExtensionBundles([interfaceBundle()])
        expect(get(special).uiExtension).toBe("com.test.interface")
    })

    it("uninstalls an extension from state", async () => {
        importExtensionBundles([featureBundle()])
        special.update((a) => {
            a.enabledExtensions["com.test.feature"] = true
            a.extensionSettings = { "com.test.feature": { greeting: "Yo" } }
            return a
        })

        expect(await uninstallExtension("com.test.feature")).toBe(true)

        const state = get(special)
        expect(state.extensions["com.test.feature"]).toBeUndefined()
        expect(state.enabledExtensions["com.test.feature"]).toBeUndefined()
        expect(state.extensionSettings["com.test.feature"]).toBeUndefined()
        expect(get(extensionBundles)["com.test.feature"]).toBeUndefined()
    })
})

describe("extension runtime API and settings", () => {
    beforeEach(() => {
        special.set({})
        extensionBundles.set({})
    })

    it("persists settings and notifies onChange listeners", () => {
        const bundle = featureBundle()
        const extension = toExtension({ id: bundle.id, installId: bundle.installId, manifest: bundle.manifest }, bundle)
        const { api, dispose } = createExtensionApi(extension)

        api.settings.set("greeting", "Hi")
        expect(api.settings.get("greeting")).toBe("Hi")
        expect(get(special).extensionSettings["com.test.feature"].greeting).toBe("Hi")

        const handler = vi.fn()
        api.settings.onChange("greeting", handler)
        notifyExtensionSettings({ "com.test.feature": { greeting: "Howdy" } })
        expect(handler).toHaveBeenCalledWith("Howdy")

        dispose()
    })

    it("returns configured default values when no setting is stored", () => {
        const bundle = featureBundle()
        const extension = toExtension({ id: bundle.id, installId: bundle.installId, manifest: bundle.manifest }, bundle)
        const { api, dispose } = createExtensionApi(extension)

        expect(api.settings.get("greeting")).toBe("Hello")
        expect(api.settings.get("missing", "fallback")).toBe("fallback")
        dispose()
    })

    it("blocks API areas without declared permissions", () => {
        const manifest = { ...featureBundle().manifest, permissions: [] }
        const extension = toExtension({ id: "com.test.feature", installId: "com.test.feature", manifest }, featureBundle({ manifest }))
        const { api, dispose } = createExtensionApi(extension)

        expect(() => api.settings.get("greeting")).toThrow(/permission/i)
        expect(() => api.app.setPage("settings")).toThrow(/permission/i)
        expect(() => api.get("activePage")).toThrow(/permission/i)
        dispose()
    })

    it("exposes registered commands and removes them when disposed", () => {
        const bundle = featureBundle({ manifest: { ...featureBundle().manifest, permissions: ["commands"] } })
        const extension = toExtension({ id: bundle.id, installId: bundle.installId, manifest: bundle.manifest }, bundle)
        const { api, dispose } = createExtensionApi(extension)

        const run = vi.fn()
        api.commands.register("hello.greet", { title: "Say hello", run })

        const action = getAction("extension_command_hello_greet")
        expect(action?.name).toBe("Say hello")
        expect(action?.section).toBe("settings.extensions")
        expect(listActions().some((item) => item.id === action?.id)).toBe(true)
        expect(api.commands.list()).toContainEqual({ id: "hello.greet", title: "Say hello", extensionId: "com.test.feature" })

        api.commands.run("hello.greet", "payload")
        expect(run).toHaveBeenCalledWith("payload")

        dispose()
        expect(getAction("extension_command_hello_greet")).toBeUndefined()
        expect(listActions().some((item) => item.id === "extension_command_hello_greet")).toBe(false)
    })

    it("runs enabled scripts and stops them when disabled", async () => {
        const bundle = featureBundle({
            manifest: {
                ...featureBundle().manifest,
                settings: [{ key: "ran", label: "Ran", type: "toggle", default: false }]
            },
            script: "api.settings.set('ran', true)"
        })
        importExtensionBundles([bundle])
        const record = get(special).extensions[bundle.id]
        const runtime = { [bundle.id]: toExtension(record, bundle) }

        syncExtensionRuntime(runtime, {})
        expect(get(special).extensionSettings?.[bundle.id]?.ran).toBeUndefined()

        syncExtensionRuntime(runtime, { [bundle.id]: true })
        await Promise.resolve()
        expect(get(special).extensionSettings?.[bundle.id]?.ran).toBe(true)

        syncExtensionRuntime(runtime, { [bundle.id]: false })
        const { api, dispose } = createExtensionApi(runtime[bundle.id])
        expect(() => api.commands.list()).not.toThrow()
        dispose()
    })
})
