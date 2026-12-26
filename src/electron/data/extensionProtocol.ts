import fs from "fs"
import path from "path"
import { protocol } from "electron"
import { getDataFolderPath } from "../utils/files"
import { resolveExtensionPath } from "./extensions"

export const EXTENSION_PROTOCOL_SCHEME = "freeshow-extension"

const MIME_TYPES: { [key: string]: string } = {
    ".css": "text/css",
    ".gif": "image/gif",
    ".html": "text/html",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".js": "text/javascript",
    ".json": "application/json",
    ".mp3": "audio/mpeg",
    ".mp4": "video/mp4",
    ".otf": "font/otf",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ttf": "font/ttf",
    ".wav": "audio/wav",
    ".webm": "video/webm",
    ".webp": "image/webp",
    ".woff": "font/woff",
    ".woff2": "font/woff2"
}

function notFound() {
    return new Response(null, { status: 404 })
}

export function registerExtensionProtocol() {
    protocol.handle(EXTENSION_PROTOCOL_SCHEME, async (request) => {
        try {
            const parsed = new URL(request.url)
            const installId = decodeURIComponent(parsed.hostname)
            if (!installId || installId.includes("/") || installId.includes("\\") || installId === "." || installId === "..") return notFound()

            const extensionsRoot = path.resolve(getDataFolderPath("extensions"))
            const folder = path.resolve(extensionsRoot, installId)
            if (!folder.startsWith(extensionsRoot + path.sep)) return notFound()

            const relativePath = decodeURIComponent(parsed.pathname).replace(/^\/+/, "")
            const filePath = resolveExtensionPath(folder, relativePath)
            if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return notFound()

            const mimeType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream"
            const headers = new Headers({
                "Content-Type": mimeType,
                "Cache-Control": "no-cache"
            })
            if (request.method === "HEAD") return new Response(null, { status: 200, headers })

            const data = fs.readFileSync(filePath)
            headers.set("Content-Length", String(data.length))
            return new Response(new Uint8Array(data), { status: 200, headers })
        } catch (err) {
            console.error("[ExtensionProtocol] Failed to serve extension asset:", err)
            return new Response(null, { status: 500 })
        }
    })
}
