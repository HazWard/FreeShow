import { writable } from "svelte/store"

// Active interface-extension theme override. Used by components that derive
// colors in JS (for example Icon gradients) rather than reading CSS variables.
export const extensionThemeColors = writable<{ [key: string]: string | null } | null>(null)
