"use strict";

const vscode = require("vscode");

function findImportInsertLine(doc) {
    let line = 0;
    const total = Math.min(doc.lineCount, 30);
    for (let i = 0; i < total; i++) {
        const txt = doc.lineAt(i).text;
        if (i === 0 && /^#!/.test(txt)) {
            line = i + 1;
            continue;
        }
        if (/^#.*coding[:=]/.test(txt)) {
            line = i + 1;
            continue;
        }
        if (/^\s*from\s+__future__/.test(txt)) {
            line = i + 1;
            continue;
        }
        break;
    }
    return line;
}

function captureLiteralFrom(doc, startLine, openIdx) {
    const open = doc.lineAt(startLine).text[openIdx];
    const close = open === "[" ? "]" : open === "(" ? ")" : open === "{" ? "}" : null;
    if (!close) return null;
    let depth = 0;
    let buf = "";
    let inStr = null;
    let esc = false;
    const maxLines = Math.min(doc.lineCount, startLine + 60);
    for (let li = startLine; li < maxLines; li++) {
        const text = doc.lineAt(li).text;
        const start = li === startLine ? openIdx : 0;
        for (let i = start; i < text.length; i++) {
            const ch = text[i];
            buf += ch;
            if (inStr) {
                if (esc) {
                    esc = false;
                    continue;
                }
                if (ch === "\\") {
                    esc = true;
                    continue;
                }
                if (ch === inStr) inStr = null;
                continue;
            }
            if (ch === '"' || ch === "'") {
                inStr = ch;
                continue;
            }
            if (ch === "[" || ch === "(" || ch === "{") depth++;
            else if (ch === "]" || ch === ")" || ch === "}") {
                depth--;
                if (depth === 0) return buf;
            }
        }
        buf += " ";
        if (buf.length > 4000) return null;
    }
    return null;
}

function scanContext(doc) {
    const ctx = {
        importAlias: "sp",
        importLine: null,
        labelsVar: null,
        valuesVar: null,
        labelsLit: null,
        valuesLit: null,
    };
    for (let i = 0; i < doc.lineCount; i++) {
        const t = doc.lineAt(i).text;
        const im = t.match(/^\s*import\s+seraplot(?:\s+as\s+(\w+))?/);
        if (im) {
            ctx.importAlias = im[1] || "seraplot";
            ctx.importLine = i;
            continue;
        }
        const fim = t.match(/^\s*from\s+seraplot\s+import/);
        if (fim) {
            ctx.importAlias = "sp";
            ctx.importLine = i;
            continue;
        }
        const ass = t.match(/^\s*(\w+)\s*=\s*/);
        if (!ass) continue;
        const name = ass[1];
        const isLabels = /^labels?$/i.test(name);
        const isValues = /^values?$/i.test(name);
        if (!isLabels && !isValues) continue;
        if (isLabels && !ctx.labelsVar) ctx.labelsVar = name;
        if (isValues && !ctx.valuesVar) ctx.valuesVar = name;
        const rhsStart = ass[0].length;
        const rhs = t.slice(rhsStart);
        const trimmed = rhs.trim();
        if (trimmed.startsWith("[") || trimmed.startsWith("(")) {
            const openIdx = t.indexOf(trimmed[0], rhsStart);
            const lit = captureLiteralFrom(doc, i, openIdx);
            if (lit) {
                if (isLabels && !ctx.labelsLit) ctx.labelsLit = lit;
                if (isValues && !ctx.valuesLit) ctx.valuesLit = lit;
            }
        }
    }
    return ctx;
}

async function ensureImport(ed, ctx) {
    if (ctx.importLine !== null) return;
    const line = findImportInsertLine(ed.document);
    await ed.edit((b) => b.insert(new vscode.Position(line, 0), `import seraplot as sp\n`));
    ctx.importAlias = "sp";
}

Object.assign(module.exports, { findImportInsertLine, captureLiteralFrom, scanContext, ensureImport });
