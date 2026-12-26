<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import type { InstalledExtension } from "../types/Extensions"
    import { special } from "./stores"
    import type { Extension } from "./utils/extensions"
    import { deactivateAllExtensions, extensionBundles, extensionErrors, loadExtensionBundle, notifyExtensionSettings, setupExtensionEvents, syncExtensionRuntime, toExtension } from "./utils/extensions"

    let lastSettings = ""
    const stopEvents = setupExtensionEvents()

    onMount(() => {
        // one-time cleanup of draft extension fields
        special.update((a) => {
            if (a.uiExtensions) delete a.uiExtensions
            if (a.uiMode !== undefined) delete a.uiMode
            return a
        })
    })

    $: records = ($special.extensions || {}) as { [key: string]: InstalledExtension }
    $: ensureBundles(records)

    function ensureBundles(records: { [key: string]: InstalledExtension }) {
        Object.values(records).forEach((record) => {
            if (!$extensionBundles[record.id] && !$extensionErrors[record.id]) loadExtensionBundle(record)
        })
    }

    $: runtimeExtensions = buildRuntimeExtensions(records, $extensionBundles)
    function buildRuntimeExtensions(records: { [key: string]: InstalledExtension }, bundles: typeof $extensionBundles): { [key: string]: Extension } {
        const result: { [key: string]: Extension } = {}
        Object.values(records).forEach((record) => {
            const bundle = bundles[record.id]
            if (bundle) result[record.id] = toExtension(record, bundle)
        })
        return result
    }

    $: syncExtensionRuntime(runtimeExtensions, $special.enabledExtensions || {})

    $: {
        const settings = $special.extensionSettings || {}
        const serialized = JSON.stringify(settings)
        if (serialized !== lastSettings) {
            lastSettings = serialized
            notifyExtensionSettings(settings)
        }
    }

    onDestroy(() => {
        stopEvents()
        deactivateAllExtensions()
    })
</script>
