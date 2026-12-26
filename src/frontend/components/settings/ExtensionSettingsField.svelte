<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { ExtensionSettingField } from "../../../types/Extensions"
    import MaterialColorInput from "../inputs/MaterialColorInput.svelte"
    import MaterialDropdown from "../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../inputs/MaterialNumberInput.svelte"
    import MaterialTextarea from "../inputs/MaterialTextarea.svelte"
    import MaterialTextInput from "../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"

    export let field: ExtensionSettingField
    export let value: any = field.default

    const dispatch = createEventDispatcher()

    function change(next: any) {
        value = next
        dispatch("change", next)
    }
</script>

{#if field.type === "text"}
    <MaterialTextInput label={field.label} value={value ?? ""} placeholder={field.placeholder || ""} on:change={(e) => change(e.detail)} />
{:else if field.type === "textarea"}
    <MaterialTextarea label={field.label} value={value ?? ""} placeholder={field.placeholder || ""} rows={4} on:change={(e) => change(e.detail)} />
{:else if field.type === "number"}
    <MaterialNumberInput label={field.label} value={Number(value ?? field.default ?? 0)} min={field.min ?? null} max={field.max ?? null} step={field.step ?? 1} on:change={(e) => change(e.detail)} />
{:else if field.type === "toggle"}
    <MaterialToggleSwitch label={field.label} checked={!!value} on:change={(e) => change(e.detail)} />
{:else if field.type === "dropdown"}
    <MaterialDropdown label={field.label} value={value ?? field.options?.[0]?.value ?? ""} options={field.options || []} on:change={(e) => change(e.detail)} />
{:else if field.type === "color"}
    <MaterialColorInput label={field.label} value={value ?? field.default ?? "#000000"} on:change={(e) => change(e.detail)} />
{/if}
