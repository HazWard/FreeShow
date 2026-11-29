<script lang="ts">
    export let title = ""
</script>

<section class="ui-card">
    {#if title}<h3>{title}</h3>{/if}
    <slot />
</section>

<style>
    .ui-card {
        background: var(--ui-panel);
        border: 1px solid var(--ui-border);
        border-radius: var(--ui-radius);
        padding: var(--ui-pad, 14px);
        box-shadow:
            inset 0 1px 0 color-mix(in srgb, var(--ui-text) 5%, transparent),
            0 1px 3px rgb(0 0 0 / 0.14);
    }

    h3 {
        margin: 0 0 10px;
        font-family: var(--ui-font);
        font-size: var(--ui-fs-sm);
        font-weight: var(--ui-weight);
        letter-spacing: 0;
        color: var(--ui-muted);
    }
</style>
