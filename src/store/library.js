"use strict";

const state = require("../state");

const RECENT_KEY = "seraplot.recentFiles";

const FAV_CHARTS_KEY = "seraplot.favoriteCharts";

const FAV_METHODS_KEY = "seraplot.favoriteMethods";

const FOLDERS_KEY = "seraplot.folders";

function favCharts() {
    return state.extCtx ? state.extCtx.globalState.get(FAV_CHARTS_KEY, []) : [];
}

function setFavCharts(list) {
    if (state.extCtx) state.extCtx.globalState.update(FAV_CHARTS_KEY, list);
}

function chartKey(chartId, variantKey) {
    return variantKey ? `${chartId}::${variantKey}` : chartId;
}

function isFavChart(chartId, variantKey) {
    return favCharts().includes(chartKey(chartId, variantKey));
}

function toggleFavChart(chartId, variantKey) {
    const key = chartKey(chartId, variantKey);
    const list = favCharts();
    const i = list.indexOf(key);
    if (i >= 0) list.splice(i, 1);
    else list.push(key);
    setFavCharts(list);
    if (state.galleryProvider) state.galleryProvider.refresh();
}

function favMethods() {
    return state.extCtx ? state.extCtx.globalState.get(FAV_METHODS_KEY, []) : [];
}

function setFavMethods(list) {
    if (state.extCtx) state.extCtx.globalState.update(FAV_METHODS_KEY, list);
}

function toggleFavMethod(name) {
    const list = favMethods();
    const i = list.indexOf(name);
    if (i >= 0) list.splice(i, 1);
    else list.push(name);
    setFavMethods(list);
}

const RECENT_CHARTS_KEY = "seraplot.recentCharts";

function recentCharts() {
    return state.extCtx ? state.extCtx.globalState.get(RECENT_CHARTS_KEY, []) : [];
}

function pushRecentChart(chartId) {
    if (!state.extCtx || !chartId) return;
    const list = recentCharts().filter((id) => id !== chartId);
    list.unshift(chartId);
    state.extCtx.globalState.update(RECENT_CHARTS_KEY, list.slice(0, 8));
}

function folders() {
    return state.extCtx ? state.extCtx.globalState.get(FOLDERS_KEY, []) : [];
}

function setFolders(list) {
    if (state.extCtx) state.extCtx.globalState.update(FOLDERS_KEY, list);
}

function createFolder(name) {
    const list = folders();
    const id = "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    list.push({ id, name, items: [] });
    setFolders(list);
    if (state.galleryProvider) state.galleryProvider.refresh();
    return id;
}

function deleteFolder(id) {
    setFolders(folders().filter((f) => f.id !== id));
    if (state.galleryProvider) state.galleryProvider.refresh();
}

function addToFolder(folderId, chartId, variantKey) {
    const list = folders();
    const f = list.find((x) => x.id === folderId);
    if (!f) return;
    const key = chartKey(chartId, variantKey);
    if (!f.items.includes(key)) f.items.push(key);
    setFolders(list);
    if (state.galleryProvider) state.galleryProvider.refresh();
}

function removeFromFolder(folderId, key) {
    const list = folders();
    const f = list.find((x) => x.id === folderId);
    if (!f) return;
    f.items = f.items.filter((k) => k !== key);
    setFolders(list);
    if (state.galleryProvider) state.galleryProvider.refresh();
}

Object.assign(module.exports, {
    RECENT_KEY,
    FAV_CHARTS_KEY,
    FAV_METHODS_KEY,
    FOLDERS_KEY,
    favCharts,
    setFavCharts,
    chartKey,
    isFavChart,
    toggleFavChart,
    favMethods,
    setFavMethods,
    toggleFavMethod,
    RECENT_CHARTS_KEY,
    recentCharts,
    pushRecentChart,
    folders,
    setFolders,
    createFolder,
    deleteFolder,
    addToFolder,
    removeFromFolder,
});
