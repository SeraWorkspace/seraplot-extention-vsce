"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vscode = require("vscode");

const lang = require("../util/lang");

function mirrorPathFor(document) {
    const ext = lang.LANG_EXT[document.languageId] || ".txt";
    if (!document.isUntitled) {
        const dir = path.dirname(document.fileName);
        const base = path.basename(document.fileName, path.extname(document.fileName));
        return path.join(dir, `.${base}.sppreview${ext}`);
    }
    const folders = vscode.workspace.workspaceFolders;
    const safeName = document.fileName.replace(/[^a-zA-Z0-9_-]/g, "_") || "untitled";
    if (folders && folders.length > 0) {
        return path.join(folders[0].uri.fsPath, ".seraplot", `${safeName}${ext}`);
    }
    return path.join(os.tmpdir(), `seraplot_${safeName}${ext}`);
}

function writeMirror(document) {
    const dest = mirrorPathFor(document);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, document.getText(), "utf-8");
    return dest;
}

Object.assign(module.exports, { mirrorPathFor, writeMirror });
