<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import type { ExtensionSettingField, InstalledExtension } from "../../../../types/Extensions"
    import { sendMain } from "../../../IPC/main"
    import { dictionary, special } from "../../../stores"
    import { extensionErrors, uninstallExtension } from "../../../utils/extensions"
    import { translateText } from "../../../utils/language"
    import T from "../../helpers/T.svelte"
    import Title from "../../input/Title.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import ExtensionSettingsField from "../ExtensionSettingsField.svelte"

    $: installed = Object.values($special.extensions || {}) as InstalledExtension[]
    $: interfaceExtensions = installed.filter((a) => a.manifest.group === "interface")
    $: featureExtensions = installed.filter((a) => a.manifest.group === "feature")
    $: activeLayout = $special.uiExtension || ""

    $: layoutOptions = [{ value: "", label: translateText("settings.default_interface", $dictionary) }, ...interfaceExtensions.map((a) => ({ value: a.id, label: a.manifest.name }))]

    function setLayout(id: string) {
        special.update((a) => {
            a.uiExtension = id
            if (id) delete a.uiMode
            return a
        })
    }

    function getModeValue(ext: InstalledExtension) {
        const modes = ext.manifest.interface?.modes || {}
        return $special.extensionSettings?.[ext.id]?.mode || ext.manifest.interface?.defaultMode || Object.keys(modes)[0] || ""
    }

    function getModeOptions(ext: InstalledExtension) {
        return Object.entries(ext.manifest.interface?.modes || {}).map(([id, mode]) => ({ value: id, label: mode.name || id }))
    }

    function setMode(id: string, mode: string) {
        special.update((a) => {
            if (!a.extensionSettings) a.extensionSettings = {}
            if (!a.extensionSettings[id]) a.extensionSettings[id] = {}
            a.extensionSettings[id].mode = mode
            return a
        })
    }

    function setEnabled(id: string, enabled: boolean) {
        special.update((a) => {
            a.enabledExtensions = { ...(a.enabledExtensions || {}), [id]: enabled }
            return a
        })
    }

    function getSettingValue(id: string, field: ExtensionSettingField) {
        const value = $special.extensionSettings?.[id]?.[field.key]
        return value !== undefined ? value : field.default
    }

    function setSetting(id: string, key: string, value: any) {
        special.update((a) => {
            if (!a.extensionSettings) a.extensionSettings = {}
            if (!a.extensionSettings[id]) a.extensionSettings[id] = {}
            a.extensionSettings[id][key] = value
            return a
        })
    }

    function resetSettings(id: string) {
        special.update((a) => {
            if (a.extensionSettings) delete a.extensionSettings[id]
            return a
        })
    }

    function installExtension() {
        sendMain(Main.IMPORT, {
            channel: "freeshow_extension",
            format: { name: "FreeShow Extension", extensions: ["fsextension"] }
        })
    }

    let confirmRemove = ""
    let confirmTimeout: NodeJS.Timeout | null = null
    async function removeExtension(id: string) {
        if (confirmRemove !== id) {
            confirmRemove = id
            if (confirmTimeout) clearTimeout(confirmTimeout)
            confirmTimeout = setTimeout(() => (confirmRemove = ""), 3000)
            return
        }
        confirmRemove = ""
        if (confirmTimeout) clearTimeout(confirmTimeout)
        await uninstallExtension(id)
    }
</script>

<div class="extensions-page">
    <section>
        <Title label="settings.interface" icon="theme" />
        <MaterialDropdown label="settings.interface_layout" value={activeLayout} options={layoutOptions} on:change={(e) => setLayout(e.detail)} />
        <MaterialButton style="margin-top: 10px;margin-bottom: 10px;" variant="outlined" icon="import" on:click={installExtension}>
            <T id="settings.install_extension" />
        </MaterialButton>
    </section>

    {#if interfaceExtensions.length}
        <section>
            <h3><T id="settings.interface_extensions" /></h3>
            {#each interfaceExtensions as ext}
                <div class="extension-card">
                    <div class="extension-head">
                        <div class="extension-meta">
                            <strong>{ext.manifest.name}</strong>
                            {#if ext.manifest.version}<span>v{ext.manifest.version}</span>{/if}
                            {#if ext.manifest.author}<span>{ext.manifest.author}</span>{/if}
                        </div>
                        <MaterialButton small variant="outlined" red={confirmRemove === ext.id} icon="delete" on:click={() => removeExtension(ext.id)}>
                            <T id={confirmRemove === ext.id ? "actions.confirm_uninstall" : "actions.uninstall"} />
                        </MaterialButton>
                    </div>
                    {#if ext.manifest.description}<p class="description">{ext.manifest.description}</p>{/if}
                    {#if Object.keys(ext.manifest.interface?.modes || {}).length > 1}
                        <MaterialDropdown label="settings.mode" value={getModeValue(ext)} options={getModeOptions(ext)} on:change={(e) => setMode(ext.id, e.detail)} />
                    {/if}
                    {#if ext.manifest.permissions?.length}<p class="permissions"><T id="settings.permissions" />: {ext.manifest.permissions.join(", ")}</p>{/if}
                    {#if $extensionErrors[ext.id]}<p class="error">{$extensionErrors[ext.id]}</p>{/if}
                    {#if ext.manifest.settings?.length}
                        <div class="extension-settings">
                            {#each ext.manifest.settings as field}
                                <ExtensionSettingsField {field} value={getSettingValue(ext.id, field)} on:change={(e) => setSetting(ext.id, field.key, e.detail)} />
                            {/each}
                            <MaterialButton small variant="outlined" icon="reset" on:click={() => resetSettings(ext.id)}>
                                <T id="actions.reset" />
                            </MaterialButton>
                        </div>
                    {/if}
                </div>
            {/each}
        </section>
    {/if}

    <section>
        <h3><T id="settings.feature_extensions" /></h3>
        {#if featureExtensions.length}
            {#each featureExtensions as ext}
                <div class="extension-card">
                    <div class="extension-head">
                        <div class="extension-meta">
                            <strong>{ext.manifest.name}</strong>
                            {#if ext.manifest.version}<span>v{ext.manifest.version}</span>{/if}
                            {#if ext.manifest.author}<span>{ext.manifest.author}</span>{/if}
                        </div>
                        <div class="extension-actions">
                            <MaterialToggleSwitch small label="" checked={$special.enabledExtensions?.[ext.id] === true} on:change={(e) => setEnabled(ext.id, e.detail)} />
                            <MaterialButton small variant="outlined" red={confirmRemove === ext.id} icon="delete" on:click={() => removeExtension(ext.id)}>
                                <T id={confirmRemove === ext.id ? "actions.confirm_uninstall" : "actions.uninstall"} />
                            </MaterialButton>
                        </div>
                    </div>
                    {#if ext.manifest.description}<p class="description">{ext.manifest.description}</p>{/if}
                    {#if ext.manifest.permissions?.length}<p class="permissions"><T id="settings.permissions" />: {ext.manifest.permissions.join(", ")}</p>{/if}
                    {#if $extensionErrors[ext.id]}<p class="error">{$extensionErrors[ext.id]}</p>{/if}
                    {#if ext.manifest.settings?.length}
                        <div class="extension-settings">
                            {#each ext.manifest.settings as field}
                                <ExtensionSettingsField {field} value={getSettingValue(ext.id, field)} on:change={(e) => setSetting(ext.id, field.key, e.detail)} />
                            {/each}
                            <MaterialButton small variant="outlined" icon="reset" on:click={() => resetSettings(ext.id)}>
                                <T id="actions.reset" />
                            </MaterialButton>
                        </div>
                    {/if}
                </div>
            {/each}
        {:else}
            <p class="empty"><T id="settings.no_extensions" /></p>
        {/if}
    </section>
</div>

<style>
    .extensions-page {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    section {
        display: flex;
        flex-direction: column;
    }

    h3 {
        color: var(--text);
        font-size: 0.85em;
        font-weight: 600;
        opacity: 0.85;
        margin: 10px 0 8px;
    }

    .extension-card {
        padding: 12px;
        margin-bottom: 8px;
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        background-color: var(--primary-darker);
    }

    .extension-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
    }

    .extension-meta {
        display: flex;
        align-items: baseline;
        gap: 8px;
        min-width: 0;
    }

    .extension-meta strong {
        font-size: 0.95em;
    }

    .extension-meta span {
        font-size: 0.75em;
        opacity: 0.55;
    }

    .description {
        margin-top: 6px;
        color: var(--text);
        opacity: 0.7;
        font-size: 0.82em;
        white-space: normal;
        overflow: visible;
    }

    .extension-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
    }

    .permissions {
        margin-top: 6px;
        color: var(--text);
        opacity: 0.55;
        font-size: 0.72em;
        white-space: normal;
    }

    .error {
        margin-top: 8px;
        padding: 6px 8px;
        border-radius: 5px;
        background-color: var(--red);
        font-size: 0.8em;
        white-space: normal;
        overflow: visible;
    }

    .extension-settings {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid var(--primary-lighter);
    }

    .empty {
        padding: 10px 0;
        opacity: 0.6;
        font-size: 0.85em;
    }
</style>
