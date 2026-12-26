<script lang="ts">
    import { onDestroy } from "svelte"
    import AiFloating from "./ai/components/floating/AiFloating.svelte"
    import { customActionActivation } from "./components/actions/actions"
    import ChatWidget from "./components/chat/ChatWidget.svelte"
    import DrawTabs from "./components/draw/DrawTabs.svelte"
    import Navigation from "./components/edit/Navigation.svelte"
    import Icon from "./components/helpers/Icon.svelte"
    import LazyLoad from "./components/helpers/LazyLoad.svelte"
    import T from "./components/helpers/T.svelte"
    import { toggleOutputs } from "./components/helpers/output"
    import ProfileChangerMenu from "./components/main/ProfileChangerMenu.svelte"
    import Tipbar from "./components/main/Tipbar.svelte"
    import Preview from "./components/output/preview/Preview.svelte"
    import SettingsTabs from "./components/settings/SettingsTabs.svelte"
    import Projects from "./components/show/Projects.svelte"
    import Show from "./components/show/Show.svelte"
    import ShowTools from "./components/show/ShowTools.svelte"
    import StageLayouts from "./components/stage/StageLayouts.svelte"
    import Timeline from "./components/timeline/Timeline.svelte"
    import { activeEdit, activePage, activeProfile, activeProject, activeShow, activeStage, ai, dictionary, editMode, focusMode, loaded, outputDisplay, outputs, projects, projectView, quickSearchActive, showChangeProfileMenu, showsCache, special } from "./stores"
    import type { Extension } from "./utils/extensions"
    import { defaultExtensionLayout } from "./utils/extensions"
    import { extensionThemeColors } from "./utils/extensionTheme"
    import { translateText } from "./utils/language"

    export let extension: Extension

    $: l = { ...defaultExtensionLayout, ...(extension.layout || {}) }
    $: nav = l.navigation
    $: modeId = $special.extensionSettings?.[extension.id]?.mode || extension.defaultMode || (extension.modes ? Object.keys(extension.modes)[0] : "")
    $: selectedMode = modeId ? extension.modes?.[modeId] : undefined
    $: activeTheme = selectedMode?.theme || extension.theme
    $: activeCss = selectedMode?.css || extension.css || ""
    $: styleVars = `--ext-rail-width: ${l.railWidth}px; --ext-library-width: ${l.libraryWidth}px; --ext-inspector-width: ${l.inspectorWidth}px; --ext-header-height: ${l.headerHeight}px; --ext-panel-radius: ${l.panelRadius}px; --ext-gap: ${l.gap}px; --ext-padding: ${l.padding}px;`

    function getSettingCssVars(values: { [key: string]: any }, fields: Extension["settings"]) {
        return (fields || [])
            .map((field) => {
                const value = values[field.key] !== undefined ? values[field.key] : field.default
                if (value === undefined || value === null) return ""
                const key = String(field.key).replace(/[^a-zA-Z0-9_-]/g, "-")
                return `--ext-setting-${key}: ${value};`
            })
            .filter(Boolean)
            .join(" ")
    }
    $: settingVars = getSettingCssVars($special.extensionSettings?.[extension.id] || {}, extension.settings)

    $: page = $activePage
    $: pageTitle = translateText(`menu.${page}`, $dictionary)
    $: currentShow = $activeShow?.id ? $showsCache[$activeShow.id] : null
    $: project = $activeProject ? $projects[$activeProject] : null
    $: contextName = page === "show" || page === "edit" ? currentShow?.name || project?.name || "" : ""
    $: physicalOutputWindows = Object.values($outputs).filter((a) => a.enabled && !a.invisible)
    $: outputAvailable = $outputDisplay || physicalOutputWindows.length > 0

    let previousId = ""
    $: if ($activeShow?.id !== previousId) showOpened()
    function showOpened() {
        if (!$activeShow?.id || $activeShow?.type !== "show") return
        setTimeout(() => customActionActivation("show_opened"), 50)
        previousId = $activeShow?.id
    }

    const primaryNavItems = [
        { id: "show", icon: "show" },
        { id: "edit", icon: "edit" },
        { id: "stage", icon: "stage" }
    ] as const
    const utilityNavItems = [
        { id: "draw", icon: "draw" },
        { id: "settings", icon: "settings" }
    ] as const
    const navItems = [...primaryNavItems, ...utilityNavItems] as const

    $: editDisabled = !$activeShow?.id || $activeShow?.type === "pdf"

    function openPage(id: string) {
        activePage.set(id as any)
        if (id === "edit") openActiveShow()
    }

    function openActiveShow() {
        const showIsActive = $activeShow && ($activeShow.type || "show") === "show"
        if (!showIsActive || $activeEdit.id) return

        const noEditSlide = $activeEdit.slide === null || $activeEdit.slide === undefined
        if (noEditSlide || ($activeEdit.showId && $activeEdit.showId !== $activeShow?.id)) {
            activeEdit.set({ slide: $activeEdit.slide || 0, items: [], showId: $activeShow?.id })
        }
    }

    function toggleOutput() {
        if (!outputAvailable) return
        toggleOutputs(null)
    }

    // --- extension CSS ---
    const STYLE_ID = "freeshow-ui-extension-style"
    function updateCss(css: string) {
        if (typeof document === "undefined") return
        let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null
        if (!style) {
            style = document.createElement("style")
            style.id = STYLE_ID
            document.head.appendChild(style)
        }
        style.textContent = css || ""
    }
    $: updateCss(activeCss)

    // --- extension theme ---
    let previousTheme: { [key: string]: string } = {}
    function restoreTheme() {
        if (typeof document === "undefined") return
        Object.entries(previousTheme).forEach(([key, value]) => {
            if (value) document.documentElement.style.setProperty(key, value)
            else document.documentElement.style.removeProperty(key)
        })
        previousTheme = {}
        extensionThemeColors.set(null)
    }

    function applyTheme(theme: Extension["theme"]) {
        if (typeof document === "undefined") return
        restoreTheme()
        if (!theme) return

        Object.entries(theme.colors || {}).forEach(([key, value]) => {
            if (typeof value !== "string") return
            const prop = `--${key}`
            previousTheme[prop] = document.documentElement.style.getPropertyValue(prop)
            document.documentElement.style.setProperty(prop, value)
        })
        extensionThemeColors.set(theme.colors || null)

        Object.entries(theme.font || {}).forEach(([key, value]) => {
            if (!value) return
            if (key === "family" && value === "sans-serif") value = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif'
            const prop = `--font-${key}`
            previousTheme[prop] = document.documentElement.style.getPropertyValue(prop)
            document.documentElement.style.setProperty(prop, value)
        })
    }
    $: applyTheme(activeTheme)

    onDestroy(() => {
        restoreTheme()
        if (typeof document !== "undefined") document.getElementById(STYLE_ID)?.remove()
    })
</script>

<div class="ui-extension-root" class:nav-left={nav === "left"} class:nav-top={nav === "top"} class:no-nav={nav === "none"} class:flat={!l.cardStyle} class:focus={$focusMode} style="{styleVars} {settingVars}" data-extension={extension.id} data-mode={modeId || ""}>
    {#if nav === "left" && !$focusMode}
        <aside class="rail">
            <div class="brand">F</div>

            <nav class="rail-nav">
                {#each navItems as item}
                    <button class="nav-button" class:active={$activePage === item.id} title={translateText(`menu._title_${item.id}`, $dictionary)} aria-label={translateText(`menu.${item.id}`, $dictionary)} disabled={item.id === "edit" && editDisabled} on:click={() => openPage(item.id)}>
                        <Icon id={item.icon} size={1.35} white />
                        <span><T id={`menu.${item.id}`} /></span>
                    </button>
                {/each}
            </nav>

            <div class="rail-spacer" />
        </aside>
    {/if}

    <div class="app-area">
        {#if !$focusMode && l.header !== false}
            <header class="topbar" class:with-nav={nav === "top"}>
                {#if nav === "top"}
                    <div class="top-brand">
                        <span class="brand">F</span>
                    </div>
                {/if}

                <div class="page-heading">
                    <h1>{pageTitle}</h1>
                    {#if contextName}<span class="context-name">{contextName}</span>{/if}
                </div>

                {#if nav === "top"}
                    <nav class="top-nav">
                        {#each primaryNavItems as item}
                            <button class="nav-button" class:active={$activePage === item.id} title={translateText(`menu._title_${item.id}`, $dictionary)} aria-label={translateText(`menu.${item.id}`, $dictionary)} disabled={item.id === "edit" && editDisabled} on:click={() => openPage(item.id)}>
                                <Icon id={item.icon} size={1.15} white />
                                <span><T id={`menu.${item.id}`} /></span>
                            </button>
                        {/each}
                    </nav>
                {/if}

                <div class="top-actions">
                    {#if nav === "top"}
                        {#each utilityNavItems as item}
                            <button class="icon-button utility-button" class:active={$activePage === item.id} title={translateText(`menu._title_${item.id}`, $dictionary)} aria-label={translateText(`menu.${item.id}`, $dictionary)} on:click={() => openPage(item.id)}>
                                <Icon id={item.icon} size={1.15} white />
                            </button>
                        {/each}
                    {/if}

                    <button class="icon-button" title={translateText("main.quick_search", $dictionary)} aria-label={translateText("main.quick_search", $dictionary)} on:click={() => quickSearchActive.set(true)}>
                        <Icon id="search" size={1.15} white />
                    </button>

                    <button class="output-button" class:live={$outputDisplay} disabled={!outputAvailable} title={translateText(`menu.${$outputDisplay ? "_title_display_stop" : "_title_display"} [Ctrl+O]`, $dictionary)} on:click={toggleOutput}>
                        <Icon id={$outputDisplay ? "cancelDisplay" : "outputs"} size={1.15} white />
                        <span>{$outputDisplay ? "Live" : "Output"}</span>
                    </button>
                </div>
            </header>
        {/if}

        <div class="workspace">
            {#if !$focusMode && l.library !== false}
                <section class="library-panel" aria-label="Library">
                    {#if page === "show"}
                        {#key $activeProfile}
                            <Projects />
                        {/key}
                    {:else if page === "edit"}
                        <Navigation />
                    {:else if page === "stage"}
                        <StageLayouts />
                    {:else if page === "draw"}
                        <DrawTabs />
                    {:else if page === "settings"}
                        <SettingsTabs />
                    {/if}
                </section>
            {/if}

            <main class="stage-panel">
                {#if page === "show"}
                    {#if $focusMode}
                        <LazyLoad component={() => import("./components/show/focus/FocusMode.svelte")} show={$focusMode} />
                    {:else}
                        <Show />
                    {/if}
                {:else if page === "edit"}
                    <LazyLoad component={() => import("./components/edit/Editor.svelte")} show={page === "edit"} />
                {:else if page === "draw"}
                    <LazyLoad component={() => import("./components/draw/Slide.svelte")} show={page === "draw"} />
                {:else if page === "settings"}
                    <LazyLoad component={() => import("./components/settings/Settings.svelte")} show={page === "settings"} />
                {:else if page === "stage"}
                    <LazyLoad component={() => import("./components/stage/StageLayout.svelte")} show={page === "stage"} />
                {/if}
            </main>

            {#if l.inspector !== false}
                <aside class="inspector-panel" aria-label="Preview and tools">
                    <Preview />
                    {#if page === "show"}
                        {#if $activeShow && ($activeShow.type === "show" || $activeShow.type === undefined) && !$focusMode}
                            <ShowTools />
                        {/if}
                    {:else if page === "edit"}
                        {#if $activeEdit.type === "media" || $activeEdit.type === "camera"}
                            <LazyLoad component={() => import("./components/edit/MediaTools.svelte")} show={$activeEdit.type === "media" || $activeEdit.type === "camera"} />
                        {:else if $activeEdit.type === "audio"}
                            <LazyLoad component={() => import("./components/edit/AudioTools.svelte")} show={$activeEdit.type === "audio"} />
                        {:else if $activeEdit.type === "effect"}
                            <LazyLoad component={() => import("./components/edit/EffectTools.svelte")} show={$activeEdit.type === "effect"} />
                        {:else if $activeEdit.type === "scene"}
                            <LazyLoad component={() => import("./components/edit/SceneTools.svelte")} show={$activeEdit.type === "scene"} />
                        {:else if $activeEdit.type === "overlay" || $activeEdit.type === "template" || $showsCache[$activeShow?.id || ""]}
                            {#if !($focusMode || (($activeEdit.type || "show") === "show" && $editMode !== "default"))}
                                <LazyLoad component={() => import("./components/edit/EditTools.svelte")} show={!$focusMode} />
                            {/if}
                        {/if}
                    {:else if page === "draw"}
                        <LazyLoad component={() => import("./components/draw/DrawSettings.svelte")} show={page === "draw"} />
                    {:else if page === "stage" && $activeStage.id}
                        <LazyLoad component={() => import("./components/stage/StageTools.svelte")} show={page === "stage" && !!$activeStage.id} />
                    {:else if page === "settings"}
                        <LazyLoad component={() => import("./components/settings/SettingsTools.svelte")} show={page === "settings"} />
                    {/if}
                </aside>
            {/if}
        </div>

        {#if page === "show" && $special.projectTimelineActive && $activeProject && !$projectView}
            <div class="timeline-dock">
                {#key $activeProject}
                    <Timeline type="project" isClosed={false} />
                {/key}
            </div>
        {/if}

        {#if $loaded && (page === "show" || page === "edit") && !$focusMode && l.drawer !== false}
            <div class="drawer-dock">
                <LazyLoad component={() => import("./components/drawer/Drawer.svelte")} show={$loaded && (page === "show" || page === "edit")} />
            </div>
        {/if}
    </div>

    {#if $showChangeProfileMenu && $activeProfile !== null}
        <ProfileChangerMenu />
    {/if}

    <ChatWidget />
    {#if $ai.enabled}
        <AiFloating />
    {/if}
    <Tipbar />
</div>

<style>
    .ui-extension-root {
        display: flex;
        width: 100%;
        height: 100%;
        min-height: 0;
        color: var(--text);
        background: var(--primary-darker);
    }

    .rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        width: var(--ext-rail-width);
        flex-shrink: 0;
        padding: 14px 8px 12px;
        background: color-mix(in srgb, var(--primary-darker) 88%, #000000);
        border-inline-end: 1px solid var(--border-subtle);
    }
    .brand {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 38px;
        height: 38px;
        margin-bottom: 14px;
        border-radius: 12px;
        background: linear-gradient(135deg, var(--secondary), #8b5cf6);
        color: #ffffff;
        font-size: 20px;
        font-weight: 700;
        line-height: 1;
        letter-spacing: -0.04em;
    }
    .rail-nav {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        width: 100%;
    }
    .rail-spacer {
        flex: 1;
    }
    .nav-button {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 5px;
        width: 100%;
        min-height: 52px;
        padding: 6px 4px;
        border: 1px solid transparent;
        border-radius: 12px;
        background: transparent;
        color: color-mix(in srgb, var(--text) 58%, transparent);
        font-family: inherit;
        font-size: 0.58em;
        font-weight: 600;
        letter-spacing: 0.01em;
        cursor: pointer;
        transition:
            background-color 0.16s var(--ease-out),
            color 0.16s var(--ease-out),
            border-color 0.16s var(--ease-out);
    }
    .nav-button:hover:not(:disabled) {
        background: var(--hover);
        color: var(--text);
    }
    .nav-button.active {
        background: color-mix(in srgb, var(--secondary) 16%, var(--primary));
        border-color: color-mix(in srgb, var(--secondary) 38%, transparent);
        color: var(--text);
    }
    .nav-button.active :global(svg) {
        fill: var(--secondary);
    }
    .nav-button:disabled {
        opacity: 0.35;
        cursor: default;
    }

    .app-area {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        min-height: 0;
    }

    .topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        height: var(--ext-header-height);
        flex-shrink: 0;
        padding: 0 22px;
        border-bottom: 1px solid var(--border-subtle);
        background: color-mix(in srgb, var(--primary) 55%, var(--primary-darker));
    }
    .topbar.with-nav {
        gap: 14px;
    }
    .top-brand {
        display: flex;
        align-items: center;
        flex-shrink: 0;
    }
    .top-brand .brand {
        margin-bottom: 0;
        width: 32px;
        height: 32px;
        border-radius: 10px;
        font-size: 17px;
    }
    .page-heading {
        display: flex;
        align-items: baseline;
        gap: 10px;
        min-width: 0;
    }
    .page-heading h1 {
        margin: 0;
        color: var(--text);
        font-size: 1.2em;
        font-weight: 600;
        letter-spacing: -0.02em;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .context-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: color-mix(in srgb, var(--text) 48%, transparent);
        font-size: 0.85em;
    }
    .top-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        margin-inline-start: auto;
    }
    .topbar.with-nav {
        position: relative;
    }
    .topbar.with-nav .top-nav {
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
    }
    .top-nav {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
    }
    .icon-button.active {
        background: color-mix(in srgb, var(--secondary) 16%, var(--primary));
        border-color: color-mix(in srgb, var(--secondary) 38%, transparent);
        color: var(--secondary);
    }
    .top-nav .nav-button {
        flex-direction: row;
        width: auto;
        min-height: 32px;
        padding: 0 12px;
        gap: 6px;
        font-size: 0.75em;
    }

    .icon-button,
    .output-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 34px;
        border: 1px solid var(--border-subtle);
        border-radius: 10px;
        background: var(--primary);
        color: color-mix(in srgb, var(--text) 76%, transparent);
        font-family: inherit;
        font-size: 0.8em;
        font-weight: 600;
        cursor: pointer;
        transition:
            background-color 0.16s var(--ease-out),
            border-color 0.16s var(--ease-out),
            color 0.16s var(--ease-out);
    }
    .icon-button {
        width: 34px;
        padding: 0;
    }
    .output-button {
        gap: 7px;
        padding: 0 12px;
    }
    .icon-button:hover:not(:disabled),
    .output-button:hover:not(:disabled) {
        background: var(--primary-lighter);
        border-color: var(--border-default);
        color: var(--text);
    }
    .output-button.live {
        background: var(--secondary);
        border-color: transparent;
        color: #ffffff;
    }
    .output-button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .workspace {
        display: flex;
        flex: 1;
        gap: var(--ext-gap);
        min-height: 0;
        padding: var(--ext-padding);
        overflow: hidden;
    }
    .library-panel,
    .stage-panel,
    .inspector-panel {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow: hidden;
        border: 1px solid var(--border-subtle);
        border-radius: var(--ext-panel-radius);
        background: var(--primary);
    }
    .library-panel {
        width: var(--ext-library-width);
        flex-shrink: 0;
    }
    .stage-panel {
        flex: 1;
        min-width: 0;
        background: var(--primary-darker);
    }
    .stage-panel > :global(*) {
        flex: 1;
        min-height: 0;
    }
    .inspector-panel {
        width: var(--ext-inspector-width);
        flex-shrink: 0;
        justify-content: space-between;
    }
    .flat .library-panel,
    .flat .stage-panel,
    .flat .inspector-panel {
        border: none;
        border-radius: 0;
        background: transparent;
    }
    .flat .workspace {
        gap: 0;
        padding: 0;
    }

    .drawer-dock {
        padding: 0 var(--ext-padding) var(--ext-padding);
        flex-shrink: 0;
    }
    .drawer-dock :global(section) {
        border: 1px solid var(--border-subtle);
        border-radius: var(--ext-panel-radius);
        overflow: hidden;
        box-shadow: var(--shadow-md);
    }
    .flat .drawer-dock {
        padding: 0;
    }
    .flat .drawer-dock :global(section) {
        border-radius: 0;
        border-left: none;
        border-right: none;
        border-bottom: none;
        box-shadow: none;
    }
    .timeline-dock {
        height: 180px;
        margin: 0 var(--ext-padding) var(--ext-padding);
        border: 1px solid var(--border-subtle);
        border-radius: var(--ext-panel-radius);
        overflow: hidden;
    }

    .ui-extension-root.focus .workspace {
        padding: 0;
    }
    .ui-extension-root.focus .stage-panel {
        border: none;
        border-radius: 0;
    }

    @media (max-width: 1100px) {
        .library-panel {
            width: min(var(--ext-library-width), 228px);
        }
        .inspector-panel {
            width: min(var(--ext-inspector-width), 280px);
        }
        .rail {
            width: min(var(--ext-rail-width), 64px);
        }
        .topbar {
            padding: 0 14px;
        }
    }
    @media (max-width: 820px) {
        .library-panel {
            display: none;
        }
        .inspector-panel {
            width: min(var(--ext-inspector-width), 240px);
        }
    }
</style>
