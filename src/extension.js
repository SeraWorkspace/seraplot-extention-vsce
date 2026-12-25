"use strict";

const fs = require("fs");
const path = require("path");
const runtimeCatalog = require("./catalog/runtime");
const vscode = require("vscode");
const wheelLoader = require("./wheel/loader");

const insertCommands = require("./commands/insert");
const installer = require("./install/installer");
const chartStudioPanel = require("./panels/chartStudio");
const galleryPanel = require("./panels/gallery");
const methodTogglePanel = require("./panels/methodToggle");
const playgroundPanel = require("./panels/playground");
const sysmonPanel = require("./panels/sysmon");
const themeStudioPanel = require("./panels/themeStudio");
const preview = require("./preview/panel");
const previewSurface = require("./preview/surface");
const state = require("./state");
const library = require("./store/library");
const lang = require("./util/lang");
const galleryView = require("./views/gallery");
const homeView = require("./views/home");
const recentView = require("./views/recent");
const wheelStatus = require("./wheel/status");

function activate(context) {
    state.extCtx = context;
    if (vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.languageId === "python") {
        state.lastPyEditor = vscode.window.activeTextEditor;
    }
    installer.autoInstallSeraplotSilent();
    installer.checkPyPIUpdate();
    state.statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    state.statusItem.text = "$(graph) SeraPlot";
    state.statusItem.command = "seraplot.preview";
    state.statusItem.tooltip = "Open SeraPlot live preview";
    if (vscode.workspace.getConfiguration("seraplot").get("statusBar", true)) state.statusItem.show();
    state.wheelStatusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
    state.wheelStatusItem.command = "seraplot.useWheel";
    state.wheelStatusItem.tooltip = "Click to drop a SeraPlot wheel";
    wheelStatus.refreshWheelStatus();
    if (vscode.workspace.getConfiguration("seraplot").get("statusBar", true)) state.wheelStatusItem.show();
    state.homeProvider = new homeView.HomeProvider(context);
    state.galleryProvider = new galleryView.GalleryProvider();
    state.recentProvider = new recentView.RecentProvider(context);
    const livePreviewProvider = new previewSurface.LivePreviewProvider(context);
    context.subscriptions.push(
        state.statusItem,
        vscode.window.registerWebviewViewProvider("seraplotHome", state.homeProvider, {
            webviewOptions: { retainContextWhenHidden: true },
        }),
        vscode.window.registerWebviewViewProvider("seraplotLivePreview", livePreviewProvider, {
            webviewOptions: { retainContextWhenHidden: true },
        }),
        vscode.window.registerTreeDataProvider("seraplotGallery", state.galleryProvider),
        vscode.window.registerTreeDataProvider("seraplotPreviews", state.recentProvider),
        vscode.commands.registerCommand("seraplot.preview", () => preview.openPreview(context)),
        vscode.commands.registerCommand("seraplot.refreshPreview", () => {
            if (state.activeFile) preview.renderPreview();
        }),
        vscode.commands.registerCommand("seraplot.themeStudio", () => themeStudioPanel.openThemeStudio(context)),
        vscode.commands.registerCommand("seraplot.chartStudio", () => chartStudioPanel.openChartStudio(context)),
        vscode.commands.registerCommand("seraplot.gallery", () => galleryPanel.openGallery(context)),
        vscode.commands.registerCommand("seraplot.insertChart", (entry) => insertCommands.insertChart(entry, context)),
        vscode.commands.registerCommand("seraplot.insertConfig", () => insertCommands.insertConfig()),
        vscode.commands.registerCommand("seraplot.newDemo", () => insertCommands.newDemo()),
        vscode.commands.registerCommand("seraplot.exportHtml", () => insertCommands.exportHtml()),
        vscode.commands.registerCommand("seraplot.openDocs", () =>
            vscode.env.openExternal(
                vscode.Uri.parse("https://seraworkspace.github.io/Sera-workspace/introduction.html"),
            ),
        ),
        vscode.commands.registerCommand("seraplot.keyboardShortcuts", () =>
            vscode.commands.executeCommand("workbench.action.openGlobalKeybindings", "@ext:feur25.seraplot-vscode"),
        ),
        vscode.commands.registerCommand("seraplot.sysmon", () => sysmonPanel.openSysmon(context)),
        vscode.commands.registerCommand("seraplot.methodToggle", () => methodTogglePanel.openMethodToggle(context)),
        vscode.commands.registerCommand("seraplot.wasmPlayground", () => playgroundPanel.openWasmPlayground(context)),
        vscode.commands.registerCommand("seraplot.autoInstall", () => installer.autoInstallSeraplot()),
        vscode.commands.registerCommand("seraplot.uninstall", () => installer.uninstallSeraplot()),
        vscode.commands.registerCommand("seraplot.checkInstall", () => installer.checkInstallation()),
        vscode.commands.registerCommand("seraplot.toggleFavoriteChart", (item) => {
            if (!item || !item.payload || !item.payload.chart) return;
            library.toggleFavChart(item.payload.chart.id, item.payload.variantKey);
        }),
        vscode.commands.registerCommand("seraplot.createFolder", async () => {
            const name = await vscode.window.showInputBox({ prompt: "Folder name", placeHolder: "My dashboards" });
            if (name && name.trim()) library.createFolder(name.trim());
        }),
        vscode.commands.registerCommand("seraplot.deleteFolder", async (item) => {
            if (!item || !item.payload || !item.payload.folder) return;
            const choice = await vscode.window.showQuickPick(["Yes", "No"], {
                placeHolder: `Delete folder "${item.payload.folder.name}"?`,
            });
            if (choice === "Yes") library.deleteFolder(item.payload.folder.id);
        }),
        vscode.commands.registerCommand("seraplot.renameFolder", async (item) => {
            if (!item || !item.payload || !item.payload.folder) return;
            const name = await vscode.window.showInputBox({ prompt: "Rename folder", value: item.payload.folder.name });
            if (name && name.trim()) {
                const list = library.folders();
                const f = list.find((x) => x.id === item.payload.folder.id);
                if (f) {
                    f.name = name.trim();
                    library.setFolders(list);
                    state.galleryProvider.refresh();
                }
            }
        }),
        vscode.commands.registerCommand("seraplot.addToFolder", async (item) => {
            if (!item || !item.payload || !item.payload.chart) return;
            const list = library.folders();
            const picks = list.map((f) => ({ label: f.name, id: f.id })).concat([{ label: "+ New Folder…", id: "" }]);
            const picked = await vscode.window.showQuickPick(picks, { placeHolder: "Add to folder" });
            if (!picked) return;
            let targetId = picked.id;
            if (!targetId) {
                const name = await vscode.window.showInputBox({ prompt: "Folder name" });
                if (!name || !name.trim()) return;
                targetId = library.createFolder(name.trim());
            }
            library.addToFolder(targetId, item.payload.chart.id, item.payload.variantKey);
        }),
        vscode.commands.registerCommand("seraplot.removeFromFolder", (item) => {
            if (!item || !item.payload || !item.payload.inFolder) return;
            library.removeFromFolder(
                item.payload.inFolder,
                library.chartKey(item.payload.chart.id, item.payload.variantKey),
            );
        }),
        vscode.commands.registerCommand("seraplot.gallerySearch", async () => {
            const q = await vscode.window.showInputBox({
                prompt: "Search charts",
                value: state.gallerySearchQuery,
                placeHolder: "bar, heatmap, 3d…",
            });
            if (q === undefined) return;
            state.gallerySearchQuery = q.trim();
            state.galleryProvider.refresh();
        }),
        vscode.commands.registerCommand("seraplot.clearGallerySearch", () => {
            state.gallerySearchQuery = "";
            state.galleryProvider.refresh();
        }),
        vscode.commands.registerCommand("seraplot.refreshCatalog", async () => {
            const cat = await (0, runtimeCatalog.loadCatalog)(context, { force: true });
            state.galleryProvider.refresh();
            if (cat.error) vscode.window.showErrorMessage("SeraPlot introspection failed: " + cat.error);
            else
                vscode.window.showInformationMessage(
                    `SeraPlot ${cat.version}: ${cat.charts.length} charts, ${cat.ml_models.length} ML models, ${cat.ml_functions.length} ml_* dict APIs, ${cat.ml_transformers.length} transformers, ${cat.utilities.length} utilities.`,
                );
        }),
        vscode.commands.registerCommand("seraplot.useWheel", async () => {
            const picked = await (0, wheelLoader.pickWheel)();
            if (!picked) return;
            const info = (0, wheelLoader.probeWheel)(picked);
            if (!info) {
                vscode.window.showErrorMessage("Not a valid wheel filename: " + path.basename(picked));
                return;
            }
            await vscode.workspace
                .getConfiguration("seraplot")
                .update("wheelPath", picked, vscode.ConfigurationTarget.Global);
            (0, runtimeCatalog.invalidateCatalog)(context);
            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: `SeraPlot: loading wheel ${info.name} ${info.version}`,
                },
                async (progress) => {
                    try {
                        await (0, wheelLoader.installWheel)(context, picked, { force: true, progress });
                    } catch (e) {
                        vscode.window.showErrorMessage("Wheel install failed: " + e.message);
                        return;
                    }
                    progress.report({ message: "Introspecting framework..." });
                    const cat = await (0, runtimeCatalog.loadCatalog)(context, { force: true });
                    state.galleryProvider.refresh();
                    wheelStatus.refreshWheelStatus();
                    wheelStatus.attachWheelWatcher(context, state.galleryProvider);
                    if (cat.error)
                        vscode.window.showErrorMessage("Wheel loaded but introspection failed: " + cat.error);
                    else
                        vscode.window.showInformationMessage(
                            `SeraPlot ${cat.version} loaded from wheel \u2014 ${cat.charts.length} charts, ${cat.ml_models.length} ML models${cat.chart_methods ? `, ${cat.chart_methods.length} chart methods` : ""}.`,
                        );
                },
            );
        }),
        vscode.commands.registerCommand("seraplot.useSystem", async () => {
            await vscode.workspace
                .getConfiguration("seraplot")
                .update("wheelPath", "", vscode.ConfigurationTarget.Global);
            (0, runtimeCatalog.invalidateCatalog)(context);
            wheelStatus.disposeWheelWatcher();
            const cat = await (0, runtimeCatalog.loadCatalog)(context, { force: true });
            state.galleryProvider.refresh();
            wheelStatus.refreshWheelStatus();
            if (cat.error) vscode.window.showErrorMessage("System SeraPlot introspection failed: " + cat.error);
            else
                vscode.window.showInformationMessage(
                    `Using system SeraPlot ${cat.version} \u2014 ${cat.charts.length} charts.`,
                );
        }),
        vscode.commands.registerCommand("seraplot.openCatalogJson", async () => {
            const cat = (0, runtimeCatalog.getCachedCatalog)(context);
            if (!cat) {
                vscode.window.showWarningMessage("No catalog loaded yet.");
                return;
            }
            const doc = await vscode.workspace.openTextDocument({
                content: JSON.stringify(cat, null, 2),
                language: "json",
            });
            await vscode.window.showTextDocument(doc, { preview: false });
        }),
        vscode.commands.registerCommand("seraplot.clearWheelCache", async () => {
            const n = (0, wheelLoader.clearWheelCache)(context);
            (0, runtimeCatalog.invalidateCatalog)(context);
            wheelStatus.refreshWheelStatus();
            vscode.window.showInformationMessage(`Cleared ${n} wheel cache slot(s).`);
        }),
        vscode.commands.registerCommand("seraplot.togglePreview", () => {
            if (
                previewSurface.hasPreviewSurface() &&
                (state.previewPanel || (state.previewView && state.previewView.visible))
            ) {
                if (state.previewPanel) {
                    state.previewPanel.dispose();
                    state.previewPanel = undefined;
                }
                state.lastPreviewHtml = "";
                if (state.previewView) state.previewView.webview.html = previewSurface.idleHtml();
                vscode.window.setStatusBarMessage("SeraPlot preview hidden", 2000);
            } else {
                preview.openPreview(state.extCtx);
            }
        }),
        vscode.commands.registerCommand("seraplot.previewFloat", async () => {
            const cfg = vscode.workspace.getConfiguration("seraplot");
            await cfg.update("previewMode", "window", vscode.ConfigurationTarget.Global);
            if (state.previewPanel) {
                state.previewPanel.dispose();
                state.previewPanel = undefined;
            }
            preview.openPreview(state.extCtx);
        }),
        vscode.commands.registerCommand("seraplot.previewMode", async () => {
            const cfg = vscode.workspace.getConfiguration("seraplot");
            const cur = cfg.get("previewMode", "panel");
            const order = ["panel", "tab", "window"];
            const next = order[(order.indexOf(cur) + 1) % order.length];
            await cfg.update("previewMode", next, vscode.ConfigurationTarget.Global);
            if (state.previewPanel) {
                state.previewPanel.dispose();
                state.previewPanel = undefined;
            }
            if (next === "panel") {
                await vscode.commands.executeCommand("seraplotLivePreview.focus");
                if (state.activeFile) preview.renderPreview();
                else if (state.lastPreviewHtml && state.previewView)
                    state.previewView.webview.html = state.lastPreviewHtml;
            } else {
                if (state.previewView) state.previewView.show?.(true);
                preview.openPreview(state.extCtx);
            }
            vscode.window.setStatusBarMessage(`SeraPlot preview mode: ${next}`, 2500);
        }),
        vscode.commands.registerCommand("seraplot.listWheels", async () => {
            const items = (0, wheelLoader.listInstalledWheels)(context);
            if (items.length === 0) {
                vscode.window.showInformationMessage("No wheels installed in cache.");
                return;
            }
            const picked = await vscode.window.showQuickPick(
                items.map((w) => ({
                    label: `$(package) ${path.basename(w.info.wheelPath)}`,
                    description: `v${w.info.version}`,
                    detail: w.slot,
                    data: w,
                })),
                { placeHolder: "Installed wheels (cache)" },
            );
            if (picked && picked.data) {
                const w = picked.data;
                if (fs.existsSync(w.info.wheelPath)) {
                    await vscode.workspace
                        .getConfiguration("seraplot")
                        .update("wheelPath", w.info.wheelPath, vscode.ConfigurationTarget.Global);
                    (0, runtimeCatalog.invalidateCatalog)(context);
                    await (0, runtimeCatalog.loadCatalog)(context, { force: true });
                    state.galleryProvider.refresh();
                    wheelStatus.refreshWheelStatus();
                    wheelStatus.attachWheelWatcher(context, state.galleryProvider);
                    vscode.window.showInformationMessage(`Activated cached wheel ${path.basename(w.info.wheelPath)}.`);
                }
            }
        }),
        vscode.workspace.onDidChangeConfiguration((ev) => {
            if (ev.affectsConfiguration("seraplot.wheelPath")) {
                (0, runtimeCatalog.invalidateCatalog)(context);
                wheelStatus.refreshWheelStatus();
                wheelStatus.attachWheelWatcher(context, state.galleryProvider);
                (0, runtimeCatalog.loadCatalog)(context, { force: true }).then(() => state.galleryProvider.refresh());
            }
        }),
        vscode.workspace.onDidSaveTextDocument((doc) => {
            const cfg = vscode.workspace.getConfiguration("seraplot");
            if (!cfg.get("autoReload", true)) return;
            if (previewSurface.hasPreviewSurface() && state.activeFile && doc.fileName === state.activeFile)
                preview.renderPreview();
        }),
        vscode.workspace.onDidChangeTextDocument((ev) => {
            const cfg = vscode.workspace.getConfiguration("seraplot");
            if (!cfg.get("liveType", true)) return;
            if (!previewSurface.hasPreviewSurface() || !state.activeFile) return;
            if (ev.document.fileName !== state.activeFile) return;
            if (state.liveTypeTimer) clearTimeout(state.liveTypeTimer);
            state.liveTypeTimer = setTimeout(() => {
                if (state.activeFile) preview.renderPreview();
            }, 800);
        }),
        vscode.window.onDidChangeActiveTextEditor((ed) => {
            if (ed && ed.document.languageId === "python") state.lastPyEditor = ed;
            if (state.homeProvider) state.homeProvider.setLang(ed ? ed.document.languageId : null);
            const cfg = vscode.workspace.getConfiguration("seraplot");
            if (!cfg.get("previewOnOpen", false)) return;
            if (ed && lang.isSupportedLang(ed.document.languageId) && !previewSurface.hasPreviewSurface())
                preview.openPreview(context);
        }),
    );
    (0, runtimeCatalog.loadCatalog)(context).then((cat) => {
        if (cat.error) {
            vscode.window.showWarningMessage(
                'SeraPlot: framework introspection failed. The Studio uses cached/empty data. Run "SeraPlot: Refresh Framework Catalog" after fixing the python path. (' +
                    cat.error.slice(0, 160) +
                    ")",
            );
        }
        state.galleryProvider.refresh();
        state.homeProvider.setVersion(cat.version, cat.charts.length);
        wheelStatus.refreshWheelStatus();
        wheelStatus.attachWheelWatcher(context, state.galleryProvider);
    });
}

function deactivate() {
    if (state.previewPanel) state.previewPanel.dispose();
    if (state.statusItem) state.statusItem.dispose();
    if (state.wheelStatusItem) state.wheelStatusItem.dispose();
    wheelStatus.disposeWheelWatcher();
}

Object.assign(module.exports, { activate, deactivate });
