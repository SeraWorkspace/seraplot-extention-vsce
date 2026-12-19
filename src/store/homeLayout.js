"use strict";

const state = require("../state");

const HOME_BUTTONS = {
    preview: { icon: "ICON_EYE", label: "Open Live Preview", cmd: "seraplot.preview", primary: true },
    refreshPreview: { icon: "ICON_REFRESH", label: "Refresh Preview", cmd: "seraplot.refreshPreview" },
    chartStudio: { icon: "ICON_SETTINGS", label: "Chart Studio", cmd: "seraplot.chartStudio" },
    insertChart: { icon: "ICON_SNIPPET", label: "Insert Chart…", cmd: "seraplot.insertChart" },
    insertConfig: { icon: "ICON_GEAR", label: "Insert sp.config(…)", cmd: "seraplot.insertConfig" },
    newDemo: { icon: "ICON_FILE", label: "New Demo File", cmd: "seraplot.newDemo" },
    themeStudio: { icon: "ICON_PALETTE", label: "Theme Studio", cmd: "seraplot.themeStudio" },
    gallery: { icon: "ICON_GRID", label: "Open Gallery", cmd: "seraplot.gallery" },
    exportHtml: { icon: "ICON_EXPORT", label: "Export as HTML", cmd: "seraplot.exportHtml" },
    refreshCatalog: { icon: "ICON_SYNC", label: "Refresh Framework Catalog", cmd: "seraplot.refreshCatalog" },
    checkInstall: { icon: "ICON_CHECK", label: "Check Installation", cmd: "seraplot.checkInstall" },
    autoInstall: { icon: "ICON_DOWNLOAD", label: "Install / Update SeraPlot", cmd: "seraplot.autoInstall" },
    uninstall: { icon: "ICON_TRASH", label: "Uninstall SeraPlot", cmd: "seraplot.uninstall" },
    docs: { icon: "ICON_BOOK", label: "Documentation", cmd: "seraplot.openDocs" },
    keyboardShortcuts: { icon: "ICON_KEYBOARD", label: "Keyboard Shortcuts", cmd: "seraplot.keyboardShortcuts" },
};

const DEFAULT_HOME_LAYOUT = [
    {
        id: "livepreview",
        label: "Live preview",
        icon: "ICON_PLAY",
        custom: false,
        items: ["preview", "refreshPreview"],
    },
    {
        id: "build",
        label: "Build",
        icon: "ICON_BUILD",
        custom: false,
        items: ["chartStudio", "insertChart", "insertConfig", "newDemo"],
    },
    {
        id: "tools",
        label: "Tools",
        icon: "ICON_TOOLS",
        custom: false,
        items: ["themeStudio", "gallery", "exportHtml", "refreshCatalog", "keyboardShortcuts"],
    },
    {
        id: "manage",
        label: "Manage",
        icon: "ICON_PACKAGE",
        custom: false,
        items: ["checkInstall", "autoInstall", "uninstall"],
    },
    { id: "help", label: "Help", icon: "ICON_HELP", custom: false, items: ["docs"] },
];

const HOME_LAYOUT_KEY = "seraplot.homeLayout";

function homeLayout() {
    const stored = state.extCtx ? state.extCtx.globalState.get(HOME_LAYOUT_KEY, null) : null;
    if (!stored || !Array.isArray(stored)) return DEFAULT_HOME_LAYOUT.map((s) => ({ ...s, items: [...s.items] }));
    const seen = new Set();
    for (const s of stored) for (const b of s.items) seen.add(b);
    const missing = Object.keys(HOME_BUTTONS).filter((id) => !seen.has(id));
    const layout = stored.map((s) => ({ ...s, items: [...s.items] }));
    if (missing.length) {
        const fallback = layout.find((s) => !s.custom) || layout[0];
        if (fallback) fallback.items.push(...missing);
    }
    return layout;
}

function setHomeLayout(layout) {
    if (!state.extCtx) return;
    state.extCtx.globalState.update(HOME_LAYOUT_KEY, layout);
    if (state.homeProvider) state.homeProvider.refreshColors();
}

function resetHomeLayout() {
    if (!state.extCtx) return;
    state.extCtx.globalState.update(HOME_LAYOUT_KEY, null);
    if (state.homeProvider) state.homeProvider.refreshColors();
}

function createHomeSection(name) {
    const layout = homeLayout();
    const id = "custom" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    layout.push({ id, label: name, icon: "ICON_GRID", custom: true, items: [] });
    setHomeLayout(layout);
}

function deleteHomeSection(id) {
    const layout = homeLayout();
    if (layout.length <= 1) return;
    const idx = layout.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const [removed] = layout.splice(idx, 1);
    const fallback = layout.find((s) => !s.custom) || layout[0];
    if (fallback && removed.items.length) fallback.items.push(...removed.items);
    setHomeLayout(layout);
}

function renameHomeSection(id, label) {
    const layout = homeLayout();
    const sec = layout.find((s) => s.id === id);
    if (!sec) return;
    sec.label = label;
    setHomeLayout(layout);
}

Object.assign(module.exports, {
    HOME_BUTTONS,
    DEFAULT_HOME_LAYOUT,
    HOME_LAYOUT_KEY,
    homeLayout,
    setHomeLayout,
    resetHomeLayout,
    createHomeSection,
    deleteHomeSection,
    renameHomeSection,
});
