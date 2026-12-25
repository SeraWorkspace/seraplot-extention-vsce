"use strict";

const cp = require("child_process");
const path = require("path");
const runtimeCatalog = require("../catalog/runtime");
const vscode = require("vscode");

const editorContext = require("../editor/context");
const preview = require("../preview/panel");
const snippetBuild = require("../snippets/build");
const state = require("../state");

async function insertChart(entry, context) {
    const cat = await (0, runtimeCatalog.loadCatalog)(context);
    let chosen = entry;
    if (!chosen) {
        const items = cat.charts.map((c) => ({ label: c.label, description: `sp.${c.id}`, detail: c.group, _e: c }));
        const pick = await vscode.window.showQuickPick(items, { placeHolder: "Choose a chart to insert" });
        if (!pick) return;
        chosen = pick._e;
    }
    let ed = vscode.window.activeTextEditor;
    if (!ed || ed.document.languageId !== "python") {
        if (state.lastPyEditor && !state.lastPyEditor.document.isClosed) {
            ed = await vscode.window.showTextDocument(
                state.lastPyEditor.document,
                state.lastPyEditor.viewColumn || vscode.ViewColumn.One,
                false,
            );
        } else {
            const visiblePy = vscode.window.visibleTextEditors.find((e) => e.document.languageId === "python");
            if (visiblePy) {
                ed = await vscode.window.showTextDocument(
                    visiblePy.document,
                    visiblePy.viewColumn || vscode.ViewColumn.One,
                    false,
                );
            } else {
                vscode.window.showWarningMessage("SeraPlot: open a Python file first.");
                return;
            }
        }
    }
    const ctx = editorContext.scanContext(ed.document);
    await editorContext.ensureImport(ed, ctx);
    const variantParts = chosen.variant ? [`variant="${chosen.variant}"`] : [];
    const body = snippetBuild.buildChartCallSnippet(
        chosen.id,
        chosen.label,
        ctx,
        variantParts,
        undefined,
        chosen.params,
    );
    const block = `\n${body}\nchart.save("${chosen.id}.html")\n`;
    const pos = ed.selection.active;
    const startCol = ed.document.lineAt(pos.line).text.length;
    await ed.edit((eb) => eb.insert(new vscode.Position(pos.line, startCol), block));
    if (vscode.workspace.getConfiguration("seraplot").get("autoOpenPreview", true) && !state.previewPanel) {
        preview.openPreview(context);
    }
}

async function insertMlEntry(id, kind, context) {
    const cat = await (0, runtimeCatalog.loadCatalog)(context);
    const entry =
        kind === "function"
            ? cat.ml_functions.find((m) => m.id === id)
            : cat.ml_models.find((m) => m.id === id) ||
              (cat.ml_transformers && cat.ml_transformers.find((m) => m.id === id));
    if (!entry) return;
    let ed = vscode.window.activeTextEditor;
    if (!ed || ed.document.languageId !== "python") {
        if (state.lastPyEditor && !state.lastPyEditor.document.isClosed) {
            ed = await vscode.window.showTextDocument(
                state.lastPyEditor.document,
                state.lastPyEditor.viewColumn || vscode.ViewColumn.One,
                false,
            );
        } else {
            const visiblePy = vscode.window.visibleTextEditors.find((e) => e.document.languageId === "python");
            if (visiblePy) {
                ed = await vscode.window.showTextDocument(
                    visiblePy.document,
                    visiblePy.viewColumn || vscode.ViewColumn.One,
                    false,
                );
            } else {
                vscode.window.showWarningMessage("SeraPlot: open a Python file first.");
                return;
            }
        }
    }
    const ctx = editorContext.scanContext(ed.document);
    await editorContext.ensureImport(ed, ctx);
    const body =
        kind === "function"
            ? snippetBuild.buildMlFnSnippet(entry, ctx, [])
            : snippetBuild.buildMlModelSnippet(entry, ctx, []);
    const block = `\n${body}\n`;
    const pos = ed.selection.active;
    const startCol = ed.document.lineAt(pos.line).text.length;
    await ed.edit((eb) => eb.insert(new vscode.Position(pos.line, startCol), block));
}

async function insertConfig() {
    const ed = vscode.window.activeTextEditor;
    if (!ed) {
        vscode.window.showWarningMessage("SeraPlot: open an editor first.");
        return;
    }
    const cfg = vscode.workspace.getConfiguration("seraplot");
    const palette = cfg.get("defaultPalette", ["#6366F1", "#F43F5E", "#10B981", "#F59E0B", "#8B5CF6", "#06B6D4"]);
    const bg = cfg.get("defaultBackground", "#1d1511");
    const palHex = palette.map((c) => "0x" + c.replace(/^#/, "").toUpperCase()).join(", ");
    const ctx = editorContext.scanContext(ed.document);
    await editorContext.ensureImport(ed, ctx);
    const body = `\n${ctx.importAlias}.config(\n    background=${JSON.stringify(bg)},\n    palette=[${palHex}],\n    animation=True,\n    crosshair=True,\n    tooltip=True\n)\n`;
    const pos = ed.selection.active;
    const startCol = ed.document.lineAt(pos.line).text.length;
    await ed.edit((eb) => eb.insert(new vscode.Position(pos.line, startCol), body));
}

async function newDemo() {
    const content = `import seraplot as sp\n\nsp.set_auto_display(False)\n\nchart = sp.bar("Demo", labels=["A","B","C","D"], values=[10, 20, 15, 25], background="#1d1511")\nchart.save("demo.html")\n`;
    const doc = await vscode.workspace.openTextDocument({ language: "python", content });
    await vscode.window.showTextDocument(doc);
}

async function exportHtml() {
    const ed = vscode.window.activeTextEditor;
    if (!ed) {
        vscode.window.showWarningMessage("SeraPlot: open a Python file first.");
        return;
    }
    const file = ed.document.fileName;
    const out = await vscode.window.showSaveDialog({
        filters: { HTML: ["html"] },
        defaultUri: vscode.Uri.file(path.join(path.dirname(file), path.basename(file, path.extname(file)) + ".html")),
    });
    if (!out) return;
    const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
    const escFile = file.replace(/\\/g, "\\\\");
    const escOut = out.fsPath.replace(/\\/g, "\\\\");
    const code = [
        "import runpy, seraplot as sp",
        "_captured = []",
        "_orig = sp.Chart.save",
        "def _spy(self, p, *a, **k):",
        "    _captured.append(self.html); return _orig(self, p, *a, **k)",
        "sp.Chart.save = _spy",
        "sp.set_auto_display(False)",
        "_g = runpy.run_path(r'" + escFile + "', run_name='__main__')",
        "for _v in _g.values():",
        "    if isinstance(_v, sp.Chart): _captured.append(_v.html)",
        "if _captured: open(r'" + escOut + "', 'w', encoding='utf-8').write(_captured[-1])",
    ].join("\n");
    cp.execFile(py, ["-c", code], { timeout: 30000 }, (err) => {
        if (err) {
            vscode.window.showErrorMessage("Export failed: " + err.message);
            return;
        }
        vscode.window.showInformationMessage("SeraPlot: exported to " + out.fsPath);
    });
}

Object.assign(module.exports, { insertChart, insertMlEntry, insertConfig, newDemo, exportHtml });
