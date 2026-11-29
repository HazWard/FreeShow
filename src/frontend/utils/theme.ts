// ----- FreeShow -----
// The theme pipeline. A theme is a small JSON object: raw colors, a font and an
// optional `ui` block. This file resolves that object into the semantic custom
// properties the interface reads, so one theme file is enough to restyle the
// modern layout.
//
// Two rules keep the engine predictable:
// 1. Colors are derived, never hardcoded per component.
// 2. Anything a theme can override is a custom property on :root.

import type { ThemeDensity, ThemeScheme, Themes } from "../../types/Settings"

export type ColorScheme = ThemeScheme

export interface ResolvedThemeUI {
    scheme: ColorScheme
    density: ThemeDensity
    /** custom properties to write to :root */
    tokens: Record<string, string>
}

const SCHEME_ATTRIBUTE = "data-scheme"
const DENSITY_ATTRIBUTE = "data-density"

const RADIUS_SCALE = { xs: 0.45, sm: 0.7, lg: 1.4 }

const STATUS_DEFAULTS = {
    live: "#e5484d",
    standby: "#e5a13a",
    ok: "#3db47a",
    danger: "#d92d4b"
}
type StatusKey = keyof typeof STATUS_DEFAULTS
const STATUS_TOKENS: [string, StatusKey][] = [
    ["--ui-live", "live"],
    ["--ui-standby", "standby"],
    ["--ui-ok", "ok"],
    ["--ui-danger", "danger"]
]
const STATUS_CONTRAST = 4.5

const MUTED_STEPS = [0.68, 0.78, 0.88, 1]
const SUBTLE_STEPS = [0.45, 0.55, 0.68, 0.8]
const MIN_MUTED_CONTRAST = 4.5
const MIN_SUBTLE_CONTRAST = 3

const CUSTOM_TOKEN = /^--(ui|sh)-[a-z0-9-]+$/i

type RGB = [number, number, number]

/**
 * Resolve a theme to attributes and custom properties without touching the DOM.
 * Kept pure so the engine can be tested and so a theme can be previewed or
 * exported without applying it.
 */
export function resolveThemeUI(theme: Themes | undefined | null): ResolvedThemeUI {
    const ui = theme?.ui
    const scheme = getThemeScheme(theme)
    const density: ThemeDensity = ui?.density === "compact" ? "compact" : "comfortable"
    const tokens: Record<string, string> = {}

    const radius = Number(ui?.radius)
    if (Number.isFinite(radius) && radius > 0) {
        tokens["--ui-radius"] = `${radius}px`
        tokens["--ui-radius-xs"] = `${Math.max(0, Math.round(radius * RADIUS_SCALE.xs))}px`
        tokens["--ui-radius-sm"] = `${Math.max(0, Math.round(radius * RADIUS_SCALE.sm))}px`
        tokens["--ui-radius-lg"] = `${Math.max(0, Math.round(radius * RADIUS_SCALE.lg))}px`
    }

    const selection = ui?.selection
    if (typeof selection === "string" && selection.trim()) tokens["--ui-selection"] = selection.trim()

    const canvas = canvasColor(theme, scheme)
    STATUS_TOKENS.forEach(([property, key]) => {
        const value = ui?.[key]
        const base = typeof value === "string" && value.trim() ? value.trim() : STATUS_DEFAULTS[key]
        const color = canvas ? adjustForContrast(base, canvas, STATUS_CONTRAST) : base
        tokens[property] = color

        // the soft variant is a background for the status color, so it needs its
        // own contrast floor: keep the tint as strong as the text allows
        const soft = canvas ? resolveStatusSoft(color, canvas) : ""
        if (soft) tokens[property + "-soft"] = soft
    })

    const readability = resolveReadableText(theme, scheme)
    if (readability.muted) tokens["--ui-muted"] = readability.muted
    if (readability.subtle) tokens["--ui-subtle"] = readability.subtle

    Object.entries(ui?.tokens || {}).forEach(([property, value]) => {
        if (!CUSTOM_TOKEN.test(property)) return
        if (typeof value !== "string") return

        const trimmed = value.trim()
        if (!trimmed) return

        tokens[property] = trimmed
    })

    return { scheme, density, tokens }
}

/**
 * Pick alpha values for muted and subtle text that stay readable on the theme's
 * canvas. A custom theme with a low-contrast palette gets darker text instead of
 * unreadable labels.
 */
export function resolveReadableText(theme: Themes | undefined | null, scheme: ColorScheme) {
    const colors = theme?.colors || {}
    const text = parseColor(colors.text || "")
    const canvas = canvasColor(theme, scheme)
    if (!text || !canvas) return { muted: "", subtle: "" }

    return {
        muted: formatAlphaColor(text, pickAlpha(text, canvas, MIN_MUTED_CONTRAST, MUTED_STEPS)),
        subtle: formatAlphaColor(text, pickAlpha(text, canvas, MIN_SUBTLE_CONTRAST, SUBTLE_STEPS))
    }
}

function canvasColor(theme: Themes | undefined | null, scheme: ColorScheme): RGB | null {
    const colors = theme?.colors || {}
    return parseColor((scheme === "dark" ? colors["primary-darker"] : colors["primary-darkest"]) || colors.primary || "")
}

/**
 * Nudge a status color until it reads on the theme canvas. Dark themes get a
 * lighter tone, light themes a darker one, and the hue is preserved so live is
 * still red and standby still amber.
 */
export function adjustForContrast(value: string, background: RGB, minimum: number): string {
    const rgb = parseColor(value)
    if (!rgb) return value
    if (contrastRatio(rgb, background) >= minimum) return value

    const [h, s, l] = rgbToHsl(rgb)
    const lightBackground = relativeLuminance(background) > 0.5

    for (let step = 1; step <= 30; step++) {
        const next = lightBackground ? l - step * 0.03 : l + step * 0.03
        if (next < 0 || next > 1) break

        const candidate = hslToRgb([h, s, next])
        if (contrastRatio(candidate, background) >= minimum) return rgbToHex(candidate)
    }

    return lightBackground ? "#000000" : "#ffffff"
}

/**
 * Pick the strongest tint of a status color over the canvas that still lets the
 * status color itself stay readable on top of it.
 */
export function resolveStatusSoft(value: string, background: RGB): string {
    const rgb = parseColor(value)
    if (!rgb) return ""

    for (const alpha of [0.18, 0.14, 0.1, 0.07, 0.05]) {
        const blended = blend(rgb, background, alpha)
        if (contrastRatio(rgb, blended) >= STATUS_CONTRAST) return `rgb(${blended.join(", ")})`
    }

    return `rgb(${background.join(", ")})`
}

export function getThemeScheme(theme: Themes | undefined | null): ColorScheme {
    if (!theme) return "dark"

    const explicit = theme.ui?.scheme
    if (explicit === "light" || explicit === "dark") return explicit

    const rgb = parseColor(theme.colors?.primary || "")
    if (!rgb) return "dark"

    return relativeLuminance(rgb) > 0.5 ? "light" : "dark"
}

export function applyThemeScheme(theme: Themes | undefined | null) {
    document.documentElement.setAttribute(SCHEME_ATTRIBUTE, getThemeScheme(theme))
}

// properties written by the last theme, so switching themes cannot leave stale
// overrides behind
let appliedTokens = new Set<string>()

export function applyThemeUI(theme: Themes | undefined | null) {
    const root = document.documentElement
    const { scheme, density, tokens } = resolveThemeUI(theme)

    root.setAttribute(SCHEME_ATTRIBUTE, scheme)
    root.setAttribute(DENSITY_ATTRIBUTE, density)

    appliedTokens.forEach((property) => {
        if (!(property in tokens)) root.style.removeProperty(property)
    })
    Object.entries(tokens).forEach(([property, value]) => root.style.setProperty(property, value))

    appliedTokens = new Set(Object.keys(tokens))
}

function pickAlpha(text: RGB, background: RGB, minimum: number, steps: number[]) {
    const passing = steps.find((alpha) => contrastRatio(blend(text, background, alpha), background) >= minimum)
    return passing ?? 1
}

function formatAlphaColor([r, g, b]: RGB, alpha: number) {
    if (alpha >= 1) return `rgb(${r}, ${g}, ${b})`
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function blend(foreground: RGB, background: RGB, alpha: number): RGB {
    return [Math.round(foreground[0] * alpha + background[0] * (1 - alpha)), Math.round(foreground[1] * alpha + background[1] * (1 - alpha)), Math.round(foreground[2] * alpha + background[2] * (1 - alpha))]
}

export function contrastRatio(a: RGB, b: RGB) {
    const lightest = Math.max(relativeLuminance(a), relativeLuminance(b))
    const darkest = Math.min(relativeLuminance(a), relativeLuminance(b))
    return (lightest + 0.05) / (darkest + 0.05)
}

export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
    const red = r / 255
    const green = g / 255
    const blue = b / 255
    const max = Math.max(red, green, blue)
    const min = Math.min(red, green, blue)
    const delta = max - min
    const l = (max + min) / 2
    if (delta === 0) return [0, 0, l]

    const s = delta / (1 - Math.abs(2 * l - 1))
    let h = 0
    if (max === red) h = ((green - blue) / delta) % 6
    else if (max === green) h = (blue - red) / delta + 2
    else h = (red - green) / delta + 4

    h *= 60
    if (h < 0) h += 360
    return [h, s, l]
}

export function hslToRgb([h, s, l]: [number, number, number]): RGB {
    const c = (1 - Math.abs(2 * l - 1)) * s
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
    const m = l - c / 2
    const sector = Math.floor(h / 60) % 6
    const table: [number, number, number][] = [
        [c, x, 0],
        [x, c, 0],
        [0, c, x],
        [0, x, c],
        [x, 0, c],
        [c, 0, x]
    ]
    const [r, g, b] = table[sector]
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

export function rgbToHex([r, g, b]: RGB): string {
    return "#" + [r, g, b].map((value) => Math.max(0, Math.min(255, value)).toString(16).padStart(2, "0")).join("")
}

export function parseColor(value: string): RGB | null {
    const hex = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
    if (hex) {
        const digits = hex[1]
        if (digits.length === 3) {
            return [parseInt(digits[0] + digits[0], 16), parseInt(digits[1] + digits[1], 16), parseInt(digits[2] + digits[2], 16)]
        }
        return [parseInt(digits.slice(0, 2), 16), parseInt(digits.slice(2, 4), 16), parseInt(digits.slice(4, 6), 16)]
    }

    const rgb = value.trim().match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i)
    if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]

    return null
}

export function relativeLuminance([r, g, b]: RGB) {
    const channel = (value: number) => {
        const v = value / 255
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    }

    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
