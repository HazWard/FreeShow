import { get } from "svelte/store"
import { afterEach, describe, expect, it, vi } from "vitest"
import { actionRegistry, getAction, getActionMetadata, hasAction, listActions, registerAction, unregisterAction } from "./actionRegistry"

const registeredIds: string[] = []

afterEach(() => {
    registeredIds.splice(0).forEach((id) => unregisterAction(id))
})

describe("action registry", () => {
    it("exposes built-in action metadata", () => {
        expect(getAction("next_slide")?.name).toBe("preview._next_slide")
        expect(getActionMetadata("next_slide").icon).toBe("slide")
        expect(getActionMetadata("missing_action")).toEqual({})
    })

    it("registers runtime actions alongside built-in actions", () => {
        const run = vi.fn()
        const id = "runtime_test_action"
        registeredIds.push(id)

        registerAction({
            id,
            name: "Runtime action",
            icon: "star",
            section: "settings.extensions",
            owner: "com.test.extension",
            extensionId: "com.test.extension",
            commandId: "runtime.test",
            run
        })

        expect(hasAction(id)).toBe(true)
        expect(get(actionRegistry).some((action) => action.id === id)).toBe(true)
        expect(listActions().some((action) => action.id === id)).toBe(true)
        expect(getAction(`${id}:variant`)).toMatchObject({ id, name: "Runtime action", icon: "star" })

        getAction(id)?.run?.("payload", { source: "test" })
        expect(run).toHaveBeenCalledWith("payload", { source: "test" })
    })

    it("only removes a runtime action for its owner", () => {
        const id = "owner_test_action"
        registeredIds.push(id)

        registerAction({ id, name: "Owned action", owner: "owner-a", run: vi.fn() })

        expect(unregisterAction(id, "owner-b")).toBe(false)
        expect(hasAction(id)).toBe(true)

        expect(unregisterAction(id, "owner-a")).toBe(true)
        expect(hasAction(id)).toBe(false)
        expect(get(actionRegistry).some((action) => action.id === id)).toBe(false)
    })

    it("does not allow runtime actions to shadow built-ins", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {})
        const dispose = registerAction({ id: "next_slide", name: "Shadow", run: vi.fn() })

        expect(getAction("next_slide")?.name).toBe("preview._next_slide")
        expect(error).toHaveBeenCalled()

        dispose()
        error.mockRestore()
    })
})
