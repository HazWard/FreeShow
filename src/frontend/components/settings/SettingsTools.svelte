<script lang="ts">
    import { Main } from "../../../types/IPC/Main"
    import type { Popups } from "../../../types/Main"
    import { sendMain } from "../../IPC/main"
    import { activePopup, ai, dataPath, outputs, popupData, settingsTab, uiPrimitives, uiStyle } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Button from "../../modern/components/ui/Button.svelte"
    import Card from "../../modern/components/ui/Card.svelte"

    $: openedTab = $settingsTab

    type Tool = { label: string; icon: string; action: () => void }

    $: tools = getTools(openedTab)

    function getTools(tab: string): Tool[] {
        if (tab === "general") {
            return [
                { label: "popup.manage_metadata", icon: "info", action: () => open("manage_metadata") },
                { label: "popup.manage_dynamic_values", icon: "dynamic", action: () => open("manage_dynamic_values") },
                { label: "popup.manage_emitters", icon: "emitter", action: () => open("manage_emitters") },
                { label: "popup.manage_fonts", icon: "text", action: () => open("manage_fonts") },
                { label: "popup.manage_icons", icon: "star", action: () => open("manage_icons") },
                { label: "popup.manage_colors", icon: "color", action: () => open("manage_colors") }
            ]
        }

        if (tab === "display_settings") {
            if (Object.values($outputs).filter((output) => !output.invisible).length <= 1) return []
            return [{ label: "popup.output_selector", icon: "screen", action: () => open("output_selector") }]
        }

        if (tab === "ai") {
            if (!$ai.enabled) return []
            return [{ label: "popup.ai_model_manager", icon: "ai", action: () => open("ai_model_manager") }]
        }

        if (tab === "other") {
            return [
                { label: "actions.open_error_log", icon: "document", action: openLog },
                { label: "actions.open_app_data_folder", icon: "folder", action: openAppData },
                { label: "actions.open_user_data_folder", icon: "folder", action: openUserData }
            ]
        }

        return []
    }

    // OPEN

    function open(id: Popups) {
        popupData.set({})
        activePopup.set(id)
    }

    function openLog() {
        sendMain(Main.OPEN_LOG)
    }
    function openAppData() {
        sendMain(Main.OPEN_APPDATA)
    }
    function openUserData() {
        sendMain(Main.OPEN_FOLDER_PATH, $dataPath)
    }
</script>

{#if $uiPrimitives && $uiStyle === "modern"}
    {#if tools.length}
        <Card>
            <div class="primitiveList">
                {#each tools as tool}
                    <Button variant="ghost" size="md" full on:click={tool.action}>
                        <Icon id={tool.icon} size={1} white />
                        <T id={tool.label} />
                    </Button>
                {/each}
            </div>
        </Card>
    {/if}
{:else}
    <div class="bottom">
        {#each tools as tool}
            <MaterialButton variant="outlined" icon={tool.icon} on:click={tool.action} small>
                <T id={tool.label} />
            </MaterialButton>
        {/each}
    </div>
{/if}

<style>
    .bottom {
        display: flex;
        flex-direction: column;
        gap: 2px;

        padding: 5px;
        padding-bottom: 7px;

        overflow-y: auto;
    }

    .bottom :global(button) {
        justify-content: left;
        /* border-width: 0; */
        box-shadow: none;
    }

    .primitiveList {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .primitiveList :global(.ui-button) {
        justify-content: flex-start;
        padding-inline: 8px;
    }

    .primitiveList :global(.ui-button svg) {
        opacity: 0.85;
    }
</style>
