import { describe, expect, test } from "vitest"
import type { Themes } from "../../types/Settings"
import { defaultThemes } from "../components/settings/tabs/defaultThemes"
import { contrastRatio, getThemeScheme, parseColor, resolveReadableText, resolveThemeUI } from "./theme"

function themeWith(ui: Themes["ui"], colors: Partial<Themes["colors"]> = {}): Themes {
    return {
        ...structuredClone(defaultThemes.default),
        colors: { ...defaultThemes.default.colors, ...colors },
        ui
    }
}

describe("theme scheme", () => {
    test("reads the brightness of the primary surface", () => {
        expect(getThemeScheme(defaultThemes.default)).toBe("dark")
        expect(getThemeScheme(defaultThemes.light)).toBe("light")
        expect(getThemeScheme(defaultThemes.sea)).toBe("light")
    })

    test("lets a theme override the detected scheme", () => {
        expect(getThemeScheme(themeWith({ scheme: "light" }))).toBe("light")
        expect(getThemeScheme(themeWith({ scheme: "dark" }, { primary: "#e6e6e6" }))).toBe("dark")
    })

    test("falls back to dark for missing colors", () => {
        expect(getThemeScheme({ ...defaultThemes.default, colors: {} })).toBe("dark")
        expect(getThemeScheme(null)).toBe("dark")
    })
})

describe("resolveThemeUI", () => {
    test("derives the radius scale from one number", () => {
        const { tokens } = resolveThemeUI(themeWith({ radius: 10 }))
        expect(tokens["--ui-radius"]).toBe("10px")
        expect(tokens["--ui-radius-xs"]).toBe("5px")
        expect(tokens["--ui-radius-sm"]).toBe("7px")
        expect(tokens["--ui-radius-lg"]).toBe("14px")
    })

    test("leaves the radius alone when unset", () => {
        const { tokens } = resolveThemeUI(themeWith({}))
        expect(tokens["--ui-radius"]).toBeUndefined()
    })

    test("applies density and keeps status colors readable", () => {
        const { density, tokens } = resolveThemeUI(themeWith({ density: "compact", live: "#ff0000", standby: "#ffaa00", danger: "#aa0000" }))
        expect(density).toBe("compact")

        // a saturated red on a dark canvas is lifted until it passes the floor
        const live = parseColor(tokens["--ui-live"])
        const canvas = parseColor(defaultThemes.default.colors["primary-darker"] || "")
        expect(live).not.toBeNull()
        expect(canvas).not.toBeNull()
        expect(contrastRatio(live!, canvas!)).toBeGreaterThanOrEqual(4.5)
        expect(tokens["--ui-standby"]).toBeTruthy()
        expect(tokens["--ui-danger"]).toBeTruthy()
        expect(tokens["--ui-ok"]).toBeTruthy()
    })

    test("leaves a status color that already passes alone", () => {
        const { tokens } = resolveThemeUI(themeWith({ live: "#ffffff" }))
        expect(tokens["--ui-live"]).toBe("#ffffff")
    })

    test("only accepts ui and sh custom properties", () => {
        const { tokens } = resolveThemeUI(
            themeWith({
                tokens: {
                    "--ui-row": "36px",
                    "--sh-radius": "0.5rem",
                    "--primary": "#ff0000",
                    background: "#ff0000",
                    "--ui-bad": "  "
                }
            })
        )

        expect(tokens["--ui-row"]).toBe("36px")
        expect(tokens["--sh-radius"]).toBe("0.5rem")
        expect(tokens["--primary"]).toBeUndefined()
        expect(tokens["background"]).toBeUndefined()
        expect(tokens["--ui-bad"]).toBeUndefined()
    })

    test("lets explicit tokens override derived values", () => {
        const { tokens } = resolveThemeUI(themeWith({ live: "#ff0000", tokens: { "--ui-live": "#00ff00" } }))
        expect(tokens["--ui-live"]).toBe("#00ff00")
    })
})

describe("readable text", () => {
    test("keeps muted text at or above the contrast floor", () => {
        const result = resolveReadableText(defaultThemes.light, "light")
        expect(result.muted).toMatch(/^rgba?\(/)
        expect(result.subtle).toMatch(/^rgba?\(/)
    })

    test("goes opaque when the palette has almost no contrast", () => {
        const theme = themeWith({}, { text: "#5c5c5c", "primary-darker": "#585858", "primary-darkest": "#585858" })
        const { muted, subtle } = resolveReadableText(theme, "dark")
        expect(muted).toBe("rgb(92, 92, 92)")
        expect(subtle).toBe("rgb(92, 92, 92)")
    })

    test("status colors are readable in the light theme", () => {
        const { tokens } = resolveThemeUI(defaultThemes.light)
        const canvas = parseColor(defaultThemes.light.colors["primary-darkest"] || "")
        for (const key of ["--ui-live", "--ui-standby", "--ui-ok", "--ui-danger"]) {
            const color = parseColor(tokens[key])
            expect(color).not.toBeNull()
            expect(contrastRatio(color!, canvas!)).toBeGreaterThanOrEqual(4.5)
        }
    })

    test("status badges stay readable on their soft backgrounds", () => {
        for (const theme of [defaultThemes.default, defaultThemes.light]) {
            const { tokens } = resolveThemeUI(theme)
            for (const key of ["live", "standby", "ok", "danger"]) {
                const foreground = parseColor(tokens[`--ui-${key}`])
                const background = parseColor(tokens[`--ui-${key}-soft`])
                expect(foreground).not.toBeNull()
                expect(background).not.toBeNull()
                expect(contrastRatio(foreground!, background!)).toBeGreaterThanOrEqual(4.5)
            }
        }
    })

    test("parses the color formats themes use", () => {
        expect(parseColor("#fff")).toEqual([255, 255, 255])
        expect(parseColor("#242832")).toEqual([36, 40, 50])
        expect(parseColor("rgb(10, 20, 30)")).toEqual([10, 20, 30])
        expect(parseColor("rgba(10, 20, 30, 0.5)")).toEqual([10, 20, 30])
        expect(parseColor("nope")).toBeNull()
    })
})
