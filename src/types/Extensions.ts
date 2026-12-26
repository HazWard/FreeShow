import type { Themes } from "./Settings"

export type ExtensionGroup = "interface" | "feature"

export type ExtensionSettingFieldType = "text" | "textarea" | "number" | "toggle" | "dropdown" | "color"

export type ExtensionPermission = "state:read" | "app:control" | "actions:run" | "commands" | "settings" | "ui:style" | "capture" | "displays"

export const EXTENSION_PERMISSIONS: ExtensionPermission[] = ["state:read", "app:control", "actions:run", "commands", "settings", "ui:style", "capture", "displays"]

export interface ExtensionSettingOption {
    value: string
    label: string
}

export interface ExtensionSettingField {
    key: string
    label: string
    type: ExtensionSettingFieldType
    default?: any
    placeholder?: string
    description?: string
    min?: number
    max?: number
    step?: number
    options?: ExtensionSettingOption[]
}

export interface ExtensionLayoutConfig {
    navigation?: "left" | "top" | "none"
    header?: boolean
    library?: boolean
    inspector?: boolean
    drawer?: boolean
    libraryWidth?: number
    inspectorWidth?: number
    railWidth?: number
    headerHeight?: number
    panelRadius?: number
    gap?: number
    padding?: number
    cardStyle?: boolean
}

export interface ExtensionVirtualDisplay {
    id?: string
    name: string
    width: number
    height: number
    modes?: { width: number; height: number; refreshHz?: number; label?: string }[]
}

export interface ExtensionInterfaceMode {
    name?: string
    theme?: string | Themes
    styles?: string[]
}

export interface ExtensionManifest {
    id?: string
    name: string
    version?: string
    author?: string
    description?: string
    apiVersion?: number
    group: ExtensionGroup
    interface?: {
        layout?: ExtensionLayoutConfig
        theme?: string | Themes
        styles?: string[]
        defaultMode?: string
        modes?: { [key: string]: ExtensionInterfaceMode }
    }
    feature?: {
        main?: string
        styles?: string[]
    }
    permissions?: ExtensionPermission[]
    settings?: ExtensionSettingField[]
}

export interface InstalledExtension {
    id: string
    installId: string
    folder: string
    manifest: ExtensionManifest
}

export interface ExtensionBundle {
    id: string
    installId: string
    manifest: ExtensionManifest
    script?: string
    css?: string
    theme?: Themes
    modes?: { [key: string]: { name: string; theme?: Themes; css?: string } }
}
