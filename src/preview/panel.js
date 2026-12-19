"use strict";

const fs = require("fs");
const path = require("path");
const vscode = require("vscode");

const previewHtml = require("./html");
const mirror = require("./mirror");
const runners = require("./runners");
const previewSurface = require("./surface");
const state = require("../state");
const lang = require("../util/lang");

function openPreview(context) {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !lang.isSupportedLang(editor.document.languageId)) {
        vscode.window.showWarningMessage("SeraPlot: open a Python, C#, JavaScript or TypeScript file first.");
        return;
    }
    state.activeDocument = editor.document;
    state.activeFile = editor.document.fileName;
    state.activeLang = editor.document.languageId;
    if (state.recentProvider && !editor.document.isUntitled) state.recentProvider.add(state.activeFile);
    if (previewSurface.previewMode() === "panel") {
        if (state.previewPanel) {
            state.previewPanel.dispose();
            state.previewPanel = undefined;
        }
        Promise.resolve(vscode.commands.executeCommand("seraplotLivePreview.focus")).then(() => {
            renderPreview();
        });
        renderPreview();
        return;
    }
    const wantWindow = previewSurface.previewMode() === "window";
    if (!state.previewPanel) {
        state.previewPanel = vscode.window.createWebviewPanel(
            "seraplotPreview",
            "SeraPlot \u2014 " + path.basename(state.activeFile),
            previewSurface.previewColumn(),
            { enableScripts: true, retainContextWhenHidden: true },
        );
        try {
            state.previewPanel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
        } catch (_e) {}
        state.previewPanel.webview.onDidReceiveMessage(previewSurface.dispatchPreviewMessage);
        state.previewPanel.onDidDispose(() => {
            state.previewPanel = undefined;
        });
    } else {
        state.previewPanel.title = "SeraPlot \u2014 " + path.basename(state.activeFile);
        state.previewPanel.reveal(previewSurface.previewColumn(), true);
    }
    if (wantWindow) {
        setTimeout(() => {
            vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow").then(undefined, () => {});
        }, 250);
    }
    renderPreview();
}

function renderPreview() {
    if (!state.activeDocument || state.activeDocument.isClosed) {
        if (previewSurface.hasPreviewSurface())
            previewSurface.setPreviewHtml(
                previewHtml.errorHtml("The source editor was closed.", state.activeFile || "?"),
            );
        return;
    }
    if (state.statusItem) state.statusItem.text = "$(sync~spin) SeraPlot";
    const display = state.activeFile || "?";
    if (state.activeLang === "csharp") {
        if (state.activeDocument.isUntitled) {
            finishPreview(
                display,
                "C# preview needs a saved file inside a real project (it runs `dotnet run` against the nearest .csproj) \u2014 save this file first.",
                null,
            );
            return;
        }
        if (state.activeDocument.isDirty) {
            finishPreview(
                display,
                "This file has unsaved changes. C# preview compiles the project from disk (a preview copy can't safely sit next to it \u2014 `dotnet run` would try to compile both), so save first to update the preview.",
                null,
            );
            return;
        }
        runners.renderDotnetPreview(state.activeFile, display);
        return;
    }
    let mirrorFile;
    try {
        mirrorFile = mirror.writeMirror(state.activeDocument);
    } catch (e) {
        finishPreview(display, "Couldn't write a preview copy of this file: " + String((e && e.message) || e), null);
        return;
    }
    if (state.activeLang === "javascript" || state.activeLang === "typescript") {
        runners.renderNodePreview(mirrorFile, display);
    } else {
        runners.renderPythonPreview(mirrorFile, display);
    }
}

function finishPreview(file, err, charts) {
    if (state.statusItem) state.statusItem.text = "$(graph) SeraPlot";
    if (!previewSurface.hasPreviewSurface()) return;
    if (err) {
        previewSurface.setPreviewHtml(previewHtml.errorHtml(err, file));
        return;
    }
    const valid = (charts || []).filter((h) => h && h.length > 32);
    if (valid.length === 0) {
        previewSurface.setPreviewHtml(previewHtml.noChartHtml(file));
    } else {
        previewSurface.setPreviewHtml(previewHtml.wrapMultiHtml(valid, file));
    }
}

function cleanupMirror(file) {
    try {
        fs.unlinkSync(file);
    } catch (_e) {}
}

Object.assign(module.exports, { openPreview, renderPreview, finishPreview, cleanupMirror });
