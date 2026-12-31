import { writable } from "svelte/store"
import { actionData } from "./actionData"

export interface ActionMetadata {
    SECTION?: string
    name?: string
    icon?: string
    input?: string
    common?: boolean
    canAddMultiple?: boolean
    incompatible?: string[]
    replace?: string[]
    red?: boolean
    slideId?: string
    section?: string
    [key: string]: any
}

export interface ActionRunContext {
    source?: string
}

export type ActionRunner = (data?: any, context?: ActionRunContext) => any

export interface ActionDefinition extends ActionMetadata {
    id: string
    icon: string
    run?: ActionRunner
    listed: boolean
    builtIn: boolean
    owner?: string
    extensionId?: string
    commandId?: string
}

export interface RegisterActionOptions extends ActionMetadata {
    id: string
    run: ActionRunner
    listed?: boolean
    owner?: string
    extensionId?: string
    commandId?: string
}

const builtinActions = new Map<string, ActionDefinition>()
const runtimeActions = new Map<string, ActionDefinition>()

export const actionRegistry = writable<ActionDefinition[]>([])

function actionBaseId(id: string): string {
    const value = id || ""
    const index = value.indexOf(":")
    return index >= 0 ? value.slice(0, index) : value
}

function syncRegistry() {
    actionRegistry.set([...builtinActions.values(), ...runtimeActions.values()])
}

let previousSection = ""
Object.entries(actionData as { [key: string]: ActionMetadata }).forEach(([id, raw]) => {
    const { SECTION, ...data } = raw
    if (SECTION) previousSection = SECTION
    builtinActions.set(id, {
        ...data,
        SECTION,
        id,
        icon: data.icon || "actions",
        section: data.section ?? SECTION ?? previousSection,
        listed: true,
        builtIn: true
    })
})
syncRegistry()

export function registerBuiltinActions(implementations: { [key: string]: (...args: any[]) => any }) {
    Object.keys(implementations).forEach((id) => {
        const existing = builtinActions.get(id)
        const run: ActionRunner = (data?: any, context?: ActionRunContext) => implementations[id](data, context)

        if (existing) {
            builtinActions.set(id, { ...existing, run })
        } else {
            builtinActions.set(id, {
                id,
                icon: "actions",
                listed: false,
                builtIn: true,
                run
            })
        }
    })
    syncRegistry()
}

export function registerAction(options: RegisterActionOptions): () => void {
    if (!options?.id || typeof options.run !== "function") return () => {}

    if (builtinActions.has(actionBaseId(options.id))) {
        console.error(`Cannot register action with reserved id: ${options.id}`)
        return () => {}
    }

    const action: ActionDefinition = {
        ...options,
        id: options.id,
        icon: options.icon || "actions",
        listed: options.listed ?? true,
        builtIn: false
    }
    runtimeActions.set(options.id, action)
    syncRegistry()

    return () => unregisterAction(options.id, action.owner)
}

export function unregisterAction(id: string, owner?: string): boolean {
    const existing = runtimeActions.get(id) || runtimeActions.get(actionBaseId(id))
    if (!existing) return false
    if (owner && existing.owner !== owner) return false

    runtimeActions.delete(existing.id)
    syncRegistry()
    return true
}

export function getAction(id: string): ActionDefinition | undefined {
    const value = id || ""
    const runtime = runtimeActions.get(value) || runtimeActions.get(actionBaseId(value))
    if (runtime) return runtime
    return builtinActions.get(actionBaseId(value))
}

export function getActionMetadata(id: string): ActionMetadata {
    return getAction(id) || {}
}

export function listActions(): ActionDefinition[] {
    return [...builtinActions.values(), ...runtimeActions.values()]
}

export function hasAction(id: string): boolean {
    return !!getAction(id)
}
