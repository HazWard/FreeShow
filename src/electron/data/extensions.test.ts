import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { normalizeManifest, readExtensionBundle, resolveExtensionPath, uninstallExtension } from "./extensions"

const state = vi.hoisted(() => ({ root: "" }))

vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("../utils/files", () => ({
    getDataFolderPath: vi.fn(() => state.root),
    createFolder: vi.fn((dir: string) => dir),
    getExtension: vi.fn((name: string) => path.extname(name).replace(".", ""))
}))
vi.mock("./zip", () => ({ decompressZipStream: vi.fn(), isZip: vi.fn() }))

describe("extension path validation", () => {
    const root = "/tmp/extensions/example"

    it("resolves files inside the extension root", () => {
        expect(resolveExtensionPath(root, "styles/main.css")).toBe(path.resolve(root, "styles/main.css"))
        expect(resolveExtensionPath(root, "scripts/main.js")).toBe(path.resolve(root, "scripts/main.js"))
    })

    it("rejects traversal and absolute paths", () => {
        expect(resolveExtensionPath(root, "../evil.css")).toBeNull()
        expect(resolveExtensionPath(root, "styles/../../evil.css")).toBeNull()
        expect(resolveExtensionPath(root, "/etc/passwd")).toBeNull()
        expect(resolveExtensionPath(root, "C:\\Windows\\system.ini")).toBeNull()
        expect(resolveExtensionPath(root, "")).toBeNull()
        expect(resolveExtensionPath(root, "..\\evil.css")).toBeNull()
    })
})

describe("extension manifest validation", () => {
    it("normalizes a valid feature manifest", () => {
        const manifest = normalizeManifest({
            id: "com.example.test",
            name: "Test Extension",
            version: "1.2.3",
            group: "feature",
            feature: { main: "scripts/main.js", styles: ["styles/main.css"] },
            permissions: ["settings", "commands"],
            settings: [{ key: "greeting", label: "Greeting", type: "text", default: "Hello" }]
        })

        expect(manifest.name).toBe("Test Extension")
        expect(manifest.group).toBe("feature")
        expect(manifest.permissions).toEqual(["settings", "commands"])
        expect(manifest.feature?.main).toBe("scripts/main.js")
        expect(manifest.settings?.[0]?.key).toBe("greeting")
    })

    it("normalizes a valid interface manifest", () => {
        const manifest = normalizeManifest({
            name: "Test Interface",
            group: "interface",
            interface: { layout: { navigation: "top" }, theme: "theme.json", styles: ["styles/main.css"] }
        })

        expect(manifest.group).toBe("interface")
        expect(manifest.interface?.layout?.navigation).toBe("top")
        expect(manifest.interface?.theme).toBe("theme.json")
    })

    it("rejects manifests without a name, group, or feature entry", () => {
        expect(() => normalizeManifest({ group: "feature", feature: { main: "main.js" } })).toThrow(/name/i)
        expect(() => normalizeManifest({ name: "Test" })).toThrow(/group/i)
        expect(() => normalizeManifest({ name: "Test", group: "feature" })).toThrow(/feature\.main/i)
    })

    it("rejects unknown permissions", () => {
        expect(() =>
            normalizeManifest({
                name: "Test",
                group: "feature",
                feature: { main: "scripts/main.js" },
                permissions: ["not-a-real-permission"]
            })
        ).toThrow(/permission/i)
    })
})

describe("extension bundles and uninstall", () => {
    beforeEach(() => {
        state.root = fs.mkdtempSync(path.join(os.tmpdir(), "freeshow-ext-test-"))
    })

    afterAll(() => {
        if (state.root) fs.rmSync(state.root, { recursive: true, force: true })
    })

    it("reads interface styles and theme from the extension folder", () => {
        const folder = path.join(state.root, "theme-ext")
        fs.mkdirSync(path.join(folder, "styles"), { recursive: true })
        fs.writeFileSync(path.join(folder, "styles/main.css"), ".ui-extension-root{}")
        fs.writeFileSync(path.join(folder, "theme.json"), JSON.stringify({ name: "Test Theme", colors: { primary: "#111111" } }))

        const manifest = normalizeManifest({
            name: "Theme Extension",
            group: "interface",
            interface: { theme: "theme.json", styles: ["styles/main.css"] }
        })

        const bundle = readExtensionBundle("theme-ext", manifest)
        expect(bundle.css).toContain(".ui-extension-root")
        expect(bundle.theme?.name).toBe("Test Theme")
    })

    it("reads interface modes and their themes", () => {
        const folder = path.join(state.root, "modes-ext")
        fs.mkdirSync(path.join(folder, "styles"), { recursive: true })
        fs.writeFileSync(path.join(folder, "theme-light.json"), JSON.stringify({ name: "Light Theme", colors: { primary: "#ffffff" } }))
        fs.writeFileSync(path.join(folder, "theme-dark.json"), JSON.stringify({ name: "Dark Theme", colors: { primary: "#000000" } }))
        fs.writeFileSync(path.join(folder, "styles/main.css"), ".ui-extension-root{}")

        const manifest = normalizeManifest({
            name: "Modes Extension",
            group: "interface",
            interface: {
                defaultMode: "light",
                modes: {
                    light: { name: "Light", theme: "theme-light.json" },
                    dark: { name: "Dark", theme: "theme-dark.json" }
                },
                styles: ["styles/main.css"]
            }
        })

        const bundle = readExtensionBundle("modes-ext", manifest)
        expect(bundle.modes?.light?.theme?.name).toBe("Light Theme")
        expect(bundle.modes?.dark?.theme?.name).toBe("Dark Theme")
        expect(bundle.theme?.name).toBe("Light Theme")
        expect(bundle.css).toContain(".ui-extension-root")
    })

    it("uninstalls an extension folder safely", () => {
        const folder = path.join(state.root, "safe-ext")
        fs.mkdirSync(folder, { recursive: true })
        fs.writeFileSync(path.join(folder, "manifest.json"), "{}")

        expect(uninstallExtension("safe-ext")).toBe(true)
        expect(fs.existsSync(folder)).toBe(false)
        expect(uninstallExtension("../safe-ext")).toBe(false)
        expect(uninstallExtension("")).toBe(false)
    })
})
