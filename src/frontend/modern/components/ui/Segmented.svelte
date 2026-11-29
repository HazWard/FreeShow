<script lang="ts">
    import { createEventDispatcher, tick } from "svelte"
    import Icon from "../../../components/helpers/Icon.svelte"

    interface SegmentedOption {
        id: string
        label: string
        icon?: string
    }

    export let options: SegmentedOption[] = []
    export let value: string
    export let label = ""

    const dispatch = createEventDispatcher()
    let buttons: HTMLButtonElement[] = []

    function select(id: string, focus = false) {
        value = id
        dispatch("change", id)
        if (!focus) return

        const index = options.findIndex((option) => option.id === id)
        tick().then(() => buttons[index]?.focus())
    }

    function keydown(event: KeyboardEvent, index: number) {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
        event.preventDefault()

        let next = index
        if (event.key === "ArrowLeft") next = (index - 1 + options.length) % options.length
        if (event.key === "ArrowRight") next = (index + 1) % options.length
        if (event.key === "Home") next = 0
        if (event.key === "End") next = options.length - 1

        select(options[next].id, true)
    }
</script>

<div class="ui-segmented" role="tablist" aria-label={label || undefined}>
    {#each options as option, index}
        <button bind:this={buttons[index]} type="button" role="tab" aria-selected={value === option.id} tabindex={value === option.id ? 0 : -1} class:on={value === option.id} on:click={() => select(option.id)} on:keydown={(event) => keydown(event, index)}>
            {#if option.icon}<Icon id={option.icon} size={0.9} white />{/if}
            <span>{option.label}</span>
        </button>
    {/each}
</div>

<style>
    .ui-segmented {
        display: flex;
        background: var(--ui-panel-deep);
        border: 1px solid var(--ui-border);
        border-radius: var(--ui-radius-sm);
        overflow: hidden;
    }

    button {
        flex: 1;
        height: var(--ui-control);
        margin: 0;
        padding: 0 10px;
        border: 0;
        border-inline-start: 1px solid var(--ui-border);
        border-radius: 0;
        background: transparent;
        color: var(--ui-muted);
        font-family: var(--ui-font);
        font-size: var(--ui-fs-md);
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        cursor: pointer;
    }

    button:first-child {
        border-inline-start: 0;
    }

    button:hover {
        background: var(--ui-hover);
    }

    button.on {
        background: var(--ui-selection);
        color: var(--ui-text);
    }

    button :global(svg) {
        position: relative;
        top: -1px;
        fill: currentColor;
    }

    button:focus-visible {
        outline: 2px solid var(--ui-accent);
        outline-offset: -2px;
    }
</style>
