"use strict";

const runtimeCatalog = require("../runtimeCatalog");
const vscode = require("vscode");
const wheelLoader = require("../wheelLoader");

const state = require("../state");

function refreshWheelStatus() {
    if (!state.wheelStatusItem) return;
    const wp = (0, wheelLoader.getActiveWheelPath)();
    if (wp) {
        const info = (0, wheelLoader.probeWheel)(wp);
        if (info) {
            state.wheelStatusItem.text = `$(package) ${info.name} ${info.version}`;
            state.wheelStatusItem.tooltip = `Active SeraPlot wheel:\n${wp}\nClick to swap, right-click via Command Palette > SeraPlot.`;
            return;
        }
    }
    const cat = state.extCtx ? (0, runtimeCatalog.getCachedCatalog)(state.extCtx) : undefined;
    state.wheelStatusItem.text = `$(package) sp:system${cat ? " " + cat.version : ""}`;
    state.wheelStatusItem.tooltip = "SeraPlot resolved from system Python. Click to drop a wheel.";
}

function disposeWheelWatcher() {
    if (state.wheelWatcher) {
        try {
            state.wheelWatcher.dispose();
        } catch {}
        state.wheelWatcher = undefined;
    }
}

function attachWheelWatcher(context, galleryProvider) {
    disposeWheelWatcher();
    const wp = (0, wheelLoader.getActiveWheelPath)();
    if (!wp) return;
    let pending;
    state.wheelWatcher = (0, wheelLoader.watchWheel)(wp, () => {
        if (pending) clearTimeout(pending);
        pending = setTimeout(async () => {
            (0, runtimeCatalog.invalidateCatalog)(context);
            try {
                await (0, wheelLoader.installWheel)(context, wp, { force: true });
                const cat = await (0, runtimeCatalog.loadCatalog)(context, { force: true });
                galleryProvider.refresh();
                refreshWheelStatus();
                if (!cat.error)
                    vscode.window.setStatusBarMessage(`$(sync) SeraPlot wheel reloaded: ${cat.version}`, 4000);
            } catch (e) {
                vscode.window.showErrorMessage("Wheel auto-reload failed: " + e.message);
            }
        }, 400);
    });
    context.subscriptions.push(state.wheelWatcher);
}

Object.assign(module.exports, { refreshWheelStatus, disposeWheelWatcher, attachWheelWatcher });
