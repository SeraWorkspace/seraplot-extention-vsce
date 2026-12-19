"use strict";

const state = require("../state");

const EXT_COLORS_KEY = "seraplot.extColors";

const DEFAULT_EXT_COLORS = {
    bg: "#2b211d",
    surface: "#3b2e2a",
    surface2: "#45373a",
    surfaceHover: "#4e3f3a",
    border: "#45373a",
    borderHi: "#5a4842",
    text: "#e8ded2",
    textMuted: "#a89686",
    accent: "#e69f67",
    accentOn: "#d98a4a",
    accent2: "#c97a3a",
};

function extColors() {
    return Object.assign({}, DEFAULT_EXT_COLORS, state.extCtx ? state.extCtx.globalState.get(EXT_COLORS_KEY, {}) : {});
}

function setExtColors(colors) {
    if (!state.extCtx) return;
    state.extCtx.globalState.update(EXT_COLORS_KEY, Object.assign({}, extColors(), colors));
    if (state.homeProvider) state.homeProvider.refreshColors();
}

function resetExtColors() {
    if (!state.extCtx) return;
    state.extCtx.globalState.update(EXT_COLORS_KEY, {});
    if (state.homeProvider) state.homeProvider.refreshColors();
}

Object.assign(module.exports, { EXT_COLORS_KEY, DEFAULT_EXT_COLORS, extColors, setExtColors, resetExtColors });
