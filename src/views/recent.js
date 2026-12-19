"use strict";

const path = require("path");
const vscode = require("vscode");

const library = require("../store/library");

class RecentProvider {
    constructor(ctx) {
        this.ctx = ctx;
        this._emitter = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._emitter.event;
    }
    add(file) {
        const list = this.ctx.globalState.get(library.RECENT_KEY, []);
        const next = [file, ...list.filter((f) => f !== file)].slice(0, 12);
        this.ctx.globalState.update(library.RECENT_KEY, next);
        this._emitter.fire();
    }
    getTreeItem(el) {
        return el;
    }
    getChildren() {
        const list = this.ctx.globalState.get(library.RECENT_KEY, []);
        if (list.length === 0) return [new vscode.TreeItem("No recent previews")];
        return list.map((f) => {
            const it = new vscode.TreeItem(path.basename(f));
            it.description = path.dirname(f);
            it.tooltip = f;
            it.command = { command: "vscode.open", title: "Open", arguments: [vscode.Uri.file(f)] };
            return it;
        });
    }
}

Object.assign(module.exports, { RecentProvider });
