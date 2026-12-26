import { writable } from "svelte/store"

export interface ExtensionCommand {
    id: string
    actionId: string
    title: string
    extensionId: string
    run: (...args: any[]) => any
}

const commandsById = new Map<string, ExtensionCommand>()
const commandsByActionId = new Map<string, ExtensionCommand>()

export const extensionCommandsStore = writable<ExtensionCommand[]>([])

function sync() {
    extensionCommandsStore.set([...commandsByActionId.values()])
}

export function extensionCommandActionId(id: string): string {
    return "extension_command_" + id.replace(/[^a-zA-Z0-9_-]/g, "_")
}

export function registerExtensionCommand(command: Omit<ExtensionCommand, "actionId">) {
    const actionId = extensionCommandActionId(command.id)
    const entry: ExtensionCommand = { ...command, actionId }
    commandsById.set(entry.id, entry)
    commandsByActionId.set(actionId, entry)
    sync()
}

export function unregisterExtensionCommand(id: string, extensionId?: string) {
    const existing = commandsById.get(id)
    if (!existing) return
    if (extensionId && existing.extensionId !== extensionId) return

    commandsById.delete(id)
    commandsByActionId.delete(existing.actionId)
    sync()
}

export function getExtensionCommand(id: string): ExtensionCommand | undefined {
    return commandsById.get(id)
}

export function getExtensionCommandByActionId(actionId: string): ExtensionCommand | undefined {
    return commandsByActionId.get(actionId)
}

export function listExtensionCommands(): ExtensionCommand[] {
    return [...commandsByActionId.values()]
}
