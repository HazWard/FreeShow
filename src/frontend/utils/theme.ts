// ----- FreeShow -----
// The modern interface needs to know whether the active theme is light or dark.
// Some palettes name their surfaces by role (primary, primary-darker), and in a
// light theme "darker" is actually lighter. Resolving the scheme once here lets
// theme.css pick the right surface order instead of guessing with color-mix.

import type { Themes } from "../../types/Settings"

export type ColorScheme = "dark" | "light"

const ATTRIBUTE = "data-scheme"

export function getThemeScheme(theme: Themes | undefined | null): ColorScheme {
    if (!theme) return "dark"

    const rgb = parseColor(theme.colors?.primary || "")
    if (!rgb) return "dark"

    return relativeLuminance(rgb) > 0.5 ? "light" : "dark"
}

export function applyThemeScheme(theme: Themes | undefined | null) {
    document.documentElement.setAttribute(ATTRIBUTE, getThemeScheme(theme))
}

function parseColor(value: string): [number, number, number] | null {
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

function relativeLuminance([r, g, b]: [number, number, number]) {
    const channel = (value: number) => {
        const v = value / 255
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    }

    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
