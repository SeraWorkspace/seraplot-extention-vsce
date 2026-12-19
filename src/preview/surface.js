"use strict";

const vscode = require("vscode");

const preview = require("./panel");
const state = require("../state");

const PREVIEW_COLUMNS = {
    active: () => vscode.ViewColumn.Active,
    one: () => vscode.ViewColumn.One,
    two: () => vscode.ViewColumn.Two,
    three: () => vscode.ViewColumn.Three,
};

function previewColumn() {
    const v = vscode.workspace.getConfiguration("seraplot").get("previewColumn", "beside");
    return (PREVIEW_COLUMNS[v] || (() => vscode.ViewColumn.Beside))();
}

function previewMode() {
    const v = vscode.workspace.getConfiguration("seraplot").get("previewMode", "panel");
    if (v === "tab") return "tab";
    if (v === "window") return "window";
    return "panel";
}

const PREVIEW_MESSAGE_HANDLERS = {
    refresh: () => {
        if (state.activeFile) preview.renderPreview();
    },
    open: () => {
        if (state.activeFile) vscode.window.showTextDocument(vscode.Uri.file(state.activeFile));
    },
    switchMode: () => vscode.commands.executeCommand("seraplot.previewMode"),
    float: () => vscode.commands.executeCommand("seraplot.previewFloat"),
};

function dispatchPreviewMessage(msg) {
    const handler = msg && PREVIEW_MESSAGE_HANDLERS[msg.type];
    if (handler) handler();
}

function hasPreviewSurface() {
    return !!state.previewPanel || !!state.previewView;
}

function previewWebview() {
    if (previewMode() === "tab") return state.previewPanel?.webview;
    return state.previewView?.webview || state.previewPanel?.webview;
}

function setPreviewHtml(html) {
    state.lastPreviewHtml = html;
    if (state.previewPanel) state.previewPanel.webview.html = html;
    if (state.previewView) state.previewView.webview.html = html;
}

class LivePreviewProvider {
    constructor(ctx) {
        this.ctx = ctx;
    }
    resolveWebviewView(view) {
        state.previewView = view;
        view.webview.options = { enableScripts: true };
        view.webview.html = state.lastPreviewHtml || idleHtml();
        view.webview.onDidReceiveMessage(dispatchPreviewMessage);
        view.onDidDispose(() => {
            state.previewView = undefined;
        });
        view.onDidChangeVisibility(() => {
            if (view.visible && state.lastPreviewHtml) view.webview.html = state.lastPreviewHtml;
        });
    }
}

function idleHtml() {
    return `<!DOCTYPE html><html><body style="margin:0;font-family:system-ui;background:#1d1511;color:#a89686;padding:20px;line-height:1.6">
<h3 style="margin:0 0 8px;color:#e6e6e6;font-size:14px">SeraPlot \u2014 Live Preview</h3>
<p style="font-size:12px">Open a Python file and run <b>SeraPlot: Live Preview</b> to render charts here.</p>
<p style="font-size:11px;color:#8a7a6d">Drag this panel anywhere (bottom \u2194 side), or switch to an editor tab via <b>SeraPlot: Switch Preview Mode</b>.</p>
</body></html>`;
}

Object.assign(module.exports, {
    PREVIEW_COLUMNS,
    previewColumn,
    previewMode,
    PREVIEW_MESSAGE_HANDLERS,
    dispatchPreviewMessage,
    hasPreviewSurface,
    previewWebview,
    setPreviewHtml,
    LivePreviewProvider,
    idleHtml,
});
