import { screen } from "electron"

export interface VirtualDisplayMode {
    width: number
    height: number
    refreshHz?: number
    label?: string
}

export interface VirtualDisplayInput {
    id: string
    name: string
    width: number
    height: number
    modes?: VirtualDisplayMode[]
    extensionId?: string
}

// Virtual displays are provided by extensions (for example USB display adapters).
// They are appended to the real Electron displays in GET_DISPLAYS and outputs can
// target them by id. The extension receives the output's rendered frames.
class VirtualDisplays {
    private displays = new Map<string, VirtualDisplayInput>()

    setForExtension(extensionId: string, inputs: VirtualDisplayInput[] = []) {
        for (const [id, display] of [...this.displays]) {
            if (display.extensionId === extensionId) this.displays.delete(id)
        }
        for (const input of inputs) {
            if (!input?.id || !input.width || !input.height) continue
            this.displays.set(input.id, { ...input, extensionId })
        }
    }

    get(id: string | null | undefined): VirtualDisplayInput | undefined {
        return id ? this.displays.get(id) : undefined
    }

    isVirtual(id: string | null | undefined): boolean {
        return !!this.get(id)
    }

    /** Electron Display-shaped entries for the display pickers and output sizing. */
    getAll(): any[] {
        const physical = screen.getAllDisplays()
        let nextX = physical.reduce((right, display) => Math.max(right, display.bounds.x + display.bounds.width), 0)
        return [...this.displays.values()].map((display) => {
            const bounds = { x: nextX, y: 0, width: display.width, height: display.height }
            nextX += display.width
            return {
                id: display.id,
                label: display.name,
                name: display.name,
                bounds,
                workArea: { ...bounds },
                size: { width: display.width, height: display.height },
                workAreaSize: { width: display.width, height: display.height },
                scaleFactor: 1,
                rotation: 0,
                internal: false,
                virtual: true,
                extensionId: display.extensionId,
                modes: display.modes || []
            }
        })
    }
}

export const virtualDisplays = new VirtualDisplays()
