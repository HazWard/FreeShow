import fs from "fs"
import path from "path"
import { uid } from "uid"
import type { ExtensionBundle, ExtensionGroup, ExtensionManifest, ExtensionPermission, ExtensionSettingField } from "../../types/Extensions"
import { EXTENSION_PERMISSIONS } from "../../types/Extensions"
import type { Themes } from "../../types/Settings"
import { ToMain } from "../../types/IPC/ToMain"
import { sendToMain } from "../IPC/main"
import { getDataFolderPath } from "../utils/files"
import { decompressZipStream, isZip } from "./zip"

const SETTING_TYPES = ["text", "textarea", "number", "toggle", "dropdown", "color"]

/// PATH SAFETY ///

// Resolve a manifest-referenced file relative to the extracted extension folder.
// Rejects absolute paths and any relative segment that would escape the folder.
export function resolveExtensionPath(root: string, relativePath: unknown): string | null {
    if (typeof relativePath !== "string" || !relativePath.trim()) return null

    const normalized = relativePath.replace(/\\/g, "/").trim()
    if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) return null
    if (normalized.split("/").some((segment) => segment === "..")) return null

    const resolvedRoot = path.resolve(root)
    const resolved = path.resolve(resolvedRoot, normalized)
    if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) return null

    return resolved
}

/// MANIFEST ///

function isObject(value: any): value is { [key: string]: any } {
    return !!value && typeof value === "object" && !Array.isArray(value)
}

function normalizeSettings(raw: any): ExtensionSettingField[] | undefined {
    if (!Array.isArray(raw)) return undefined

    const fields: ExtensionSettingField[] = []
    const seen = new Set<string>()

    raw.forEach((field) => {
        if (!isObject(field)) return
        if (typeof field.key !== "string" || !field.key.trim()) return
        if (typeof field.label !== "string" || !field.label.trim()) return
        if (!SETTING_TYPES.includes(field.type)) return
        if (seen.has(field.key)) return
        seen.add(field.key)

        const normalized: ExtensionSettingField = {
            key: field.key.trim(),
            label: field.label.trim(),
            type: field.type
        }
        if (field.default !== undefined) normalized.default = field.default
        if (typeof field.placeholder === "string") normalized.placeholder = field.placeholder
        if (typeof field.description === "string") normalized.description = field.description
        if (typeof field.min === "number") normalized.min = field.min
        if (typeof field.max === "number") normalized.max = field.max
        if (typeof field.step === "number") normalized.step = field.step
        if (Array.isArray(field.options)) {
            normalized.options = field.options.filter((option: any) => isObject(option) && typeof option.value === "string" && typeof option.label === "string").map((option: any) => ({ value: option.value, label: option.label }))
        }
        fields.push(normalized)
    })

    return fields.length ? fields : undefined
}

export function normalizeManifest(raw: any): ExtensionManifest {
    if (!isObject(raw)) throw new Error("Extension manifest must be an object")

    const source = isObject(raw.manifest) ? { ...raw, ...raw.manifest } : raw

    let permissions: ExtensionPermission[] = []
    if (source.permissions !== undefined) {
        if (!Array.isArray(source.permissions)) throw new Error("permissions must be an array")
        source.permissions.forEach((permission: any) => {
            if (!EXTENSION_PERMISSIONS.includes(permission)) throw new Error(`Unknown extension permission: ${String(permission)}`)
            permissions.push(permission)
        })
        permissions = [...new Set(permissions)]
    }

    const group: ExtensionGroup | null = ["interface", "feature"].includes(source.group) ? source.group : isObject(source.interface) ? "interface" : isObject(source.feature) || typeof source.script === "string" ? "feature" : null

    if (!group) throw new Error("Extension manifest must have a group: interface or feature")
    if (typeof source.name !== "string" || !source.name.trim()) throw new Error("Extension manifest is missing a name")

    const manifest: ExtensionManifest = {
        id: typeof source.id === "string" ? source.id.trim() : undefined,
        name: source.name.trim(),
        version: typeof source.version === "string" ? source.version : undefined,
        author: typeof source.author === "string" ? source.author : undefined,
        description: typeof source.description === "string" ? source.description : undefined,
        apiVersion: typeof source.apiVersion === "number" ? source.apiVersion : 1,
        group,
        permissions,
        settings: normalizeSettings(source.settings)
    }

    if (group === "interface") {
        const iface = isObject(source.interface) ? source.interface : {}
        if (!isObject(source.interface)) {
            // legacy flat manifest fallback
            if (isObject(source.layout)) iface.layout = source.layout
            if (source.theme !== undefined) iface.theme = source.theme
            if (typeof source.css === "string") iface.styles = ["styles/main.css"]
        }
        if (iface.layout !== undefined && !isObject(iface.layout)) throw new Error("interface.layout must be an object")
        if (iface.theme !== undefined && typeof iface.theme !== "string" && !isObject(iface.theme)) throw new Error("interface.theme must be a path or object")
        if (iface.styles !== undefined && !Array.isArray(iface.styles)) throw new Error("interface.styles must be an array of file paths")
        manifest.interface = {
            layout: iface.layout,
            theme: iface.theme,
            styles: Array.isArray(iface.styles) ? iface.styles.filter((a: any) => typeof a === "string") : undefined
        }
    } else {
        const feature = isObject(source.feature) ? source.feature : {}
        if (!isObject(source.feature) && typeof source.script === "string") feature.main = "scripts/main.js"
        if (feature.main !== undefined && typeof feature.main !== "string") throw new Error("feature.main must be a file path")
        if (feature.styles !== undefined && !Array.isArray(feature.styles)) throw new Error("feature.styles must be an array of file paths")
        manifest.feature = {
            main: typeof feature.main === "string" ? feature.main : undefined,
            styles: Array.isArray(feature.styles) ? feature.styles.filter((a: any) => typeof a === "string") : undefined
        }
    }

    if (group === "feature" && !manifest.feature?.main) throw new Error("Feature extensions need feature.main")
    return manifest
}

function readManifestFile(folder: string): ExtensionManifest {
    const manifestPath = path.join(folder, "manifest.json")
    if (!fs.existsSync(manifestPath)) throw new Error("Missing manifest.json at archive root")
    let raw: any
    try {
        raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    } catch {
        throw new Error("manifest.json is not valid JSON")
    }
    return normalizeManifest(raw)
}

function assertReferencedFiles(manifest: ExtensionManifest, folder: string) {
    const check = (relativePath: string, label: string) => {
        const resolved = resolveExtensionPath(folder, relativePath)
        if (!resolved) throw new Error(`Unsafe path in ${label}: ${relativePath}`)
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error(`Missing file referenced by ${label}: ${relativePath}`)
        return resolved
    }

    if (manifest.group === "interface") {
        for (const style of manifest.interface?.styles || []) check(style, "interface.styles")
        if (typeof manifest.interface?.theme === "string") check(manifest.interface.theme, "interface.theme")
    } else {
        if (manifest.feature?.main) check(manifest.feature.main, "feature.main")
        for (const style of manifest.feature?.styles || []) check(style, "feature.styles")
    }
}

function getInstallId(manifest: ExtensionManifest): string {
    const raw = manifest.id || `${manifest.name}-${uid(6)}`
    const slug = raw
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
    return slug || `extension-${uid(6)}`
}

/// INSTALL ///

async function installZip(filePath: string): Promise<ExtensionBundle> {
    const extensionsRoot = getDataFolderPath("extensions")
    const tempFolder = path.join(extensionsRoot, `.tmp-${Date.now()}-${uid(6)}`)
    fs.mkdirSync(tempFolder, { recursive: true })

    try {
        await decompressZipStream(filePath, true, {
            getOutputPath: (fileName: string) => path.join(tempFolder, fileName)
        })

        const manifest = readManifestFile(tempFolder)
        assertReferencedFiles(manifest, tempFolder)

        const installId = getInstallId(manifest)
        const finalFolder = path.join(extensionsRoot, installId)
        fs.rmSync(finalFolder, { recursive: true, force: true })
        fs.renameSync(tempFolder, finalFolder)

        return readExtensionBundle(installId, manifest)
    } finally {
        if (fs.existsSync(tempFolder)) fs.rmSync(tempFolder, { recursive: true, force: true })
    }
}

async function installJson(filePath: string): Promise<ExtensionBundle> {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"))
    const manifest = normalizeManifest(raw)

    const extensionsRoot = getDataFolderPath("extensions")
    const tempFolder = path.join(extensionsRoot, `.tmp-${Date.now()}-${uid(6)}`)
    fs.mkdirSync(tempFolder, { recursive: true })

    try {
        // legacy inline script/css fallback
        if (manifest.group === "feature" && typeof raw.script === "string") {
            const scriptPath = resolveExtensionPath(tempFolder, "scripts/main.js")!
            fs.mkdirSync(path.dirname(scriptPath), { recursive: true })
            fs.writeFileSync(scriptPath, raw.script, "utf8")
            manifest.feature!.main = "scripts/main.js"
        }
        if (manifest.group === "interface" && typeof raw.css === "string") {
            const stylePath = resolveExtensionPath(tempFolder, "styles/main.css")!
            fs.mkdirSync(path.dirname(stylePath), { recursive: true })
            fs.writeFileSync(stylePath, raw.css, "utf8")
            manifest.interface!.styles = [...(manifest.interface?.styles || []), "styles/main.css"]
        }

        fs.writeFileSync(path.join(tempFolder, "manifest.json"), JSON.stringify(manifest, null, 4), "utf8")
        assertReferencedFiles(manifest, tempFolder)

        const installId = getInstallId(manifest)
        const finalFolder = path.join(extensionsRoot, installId)
        fs.rmSync(finalFolder, { recursive: true, force: true })
        fs.renameSync(tempFolder, finalFolder)

        return readExtensionBundle(installId, manifest)
    } finally {
        if (fs.existsSync(tempFolder)) fs.rmSync(tempFolder, { recursive: true, force: true })
    }
}

export async function importExtensionFiles(files: string[]) {
    sendToMain(ToMain.ALERT, "popup.importing")
    const bundles: ExtensionBundle[] = []

    for (const filePath of files) {
        try {
            const bundle = (await isZip(filePath)) ? await installZip(filePath) : await installJson(filePath)
            bundles.push(bundle)
        } catch (err) {
            console.error("Extension install failed:", filePath, err)
            sendToMain(ToMain.ALERT, `Extension install failed: ${(err as Error).message}`)
        }
    }

    if (bundles.length) sendToMain(ToMain.IMPORT2, { channel: "freeshow_extension", data: bundles as any })
}

/// READ ///

export function uninstallExtension(installId: string): boolean {
    if (typeof installId !== "string" || !installId.trim()) return false
    if (installId.includes("/") || installId.includes("\\") || installId === "." || installId === "..") return false

    const extensionsRoot = path.resolve(getDataFolderPath("extensions"))
    const folder = path.resolve(extensionsRoot, installId)
    if (!folder.startsWith(extensionsRoot + path.sep)) return false
    if (!fs.existsSync(folder)) return true

    fs.rmSync(folder, { recursive: true, force: true })
    return true
}

export function readExtensionBundle(installId: string, manifest: ExtensionManifest): ExtensionBundle {
    const folder = path.join(getDataFolderPath("extensions"), installId)
    assertReferencedFiles(manifest, folder)

    const bundle: ExtensionBundle = { id: installId, installId, manifest }

    if (manifest.group === "feature") {
        const mainPath = resolveExtensionPath(folder, manifest.feature?.main)
        if (mainPath) bundle.script = fs.readFileSync(mainPath, "utf8")

        bundle.css = (manifest.feature?.styles || [])
            .map((stylePath) => {
                const resolved = resolveExtensionPath(folder, stylePath)
                return resolved ? fs.readFileSync(resolved, "utf8") : ""
            })
            .filter(Boolean)
            .join("\n")
    } else {
        bundle.css = (manifest.interface?.styles || [])
            .map((stylePath) => {
                const resolved = resolveExtensionPath(folder, stylePath)
                return resolved ? fs.readFileSync(resolved, "utf8") : ""
            })
            .filter(Boolean)
            .join("\n")

        const theme = manifest.interface?.theme
        if (typeof theme === "string") {
            const themePath = resolveExtensionPath(folder, theme)
            if (themePath) {
                try {
                    bundle.theme = JSON.parse(fs.readFileSync(themePath, "utf8")) as Themes
                } catch {
                    throw new Error("Interface theme is not valid JSON")
                }
            }
        } else if (theme) {
            bundle.theme = theme as Themes
        }
    }

    return bundle
}
