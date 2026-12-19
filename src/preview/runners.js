"use strict";

const cp = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vscode = require("vscode");

const previewHtml = require("./html");
const preview = require("./panel");
const previewSurface = require("./surface");
const state = require("../state");

function renderNodePreview(file, display) {
    const cfg = vscode.workspace.getConfiguration("seraplot");
    const node = cfg.get("nodePath", "node");
    const timeout = cfg.get("timeout", 30000);
    const tmpJson = path.join(os.tmpdir(), `seraplot_preview_${Date.now()}.json`);
    const escFile = JSON.stringify(file);
    const escOut = JSON.stringify(tmpJson);
    const code = [
        "const fs = require('fs');",
        "const seen = new Set();",
        "const captured = [];",
        "function record(h) {",
        "  if (!h || h.length <= 32) return;",
        "  const key = h.length + ':' + h.slice(0, 80);",
        "  if (seen.has(key)) return;",
        "  seen.add(key); captured.push(h);",
        "}",
        "try {",
        "  const sp = require('seraplot');",
        "  const origSave = sp.Chart && sp.Chart.prototype && sp.Chart.prototype.save;",
        "  if (origSave) {",
        "    sp.Chart.prototype.save = function(p) { try { origSave.call(this, p); } catch (e) {} record(this.html); return this; };",
        "  }",
        "  delete require.cache[require.resolve(" + escFile + ")];",
        "  const mod = require(" + escFile + ");",
        "  if (mod && typeof mod.html === 'string') record(mod.html);",
        "  if (mod && typeof mod === 'object') {",
        "    for (const k of Object.keys(mod)) { const v = mod[k]; if (v && typeof v.html === 'string') record(v.html); }",
        "  }",
        "  fs.writeFileSync(" + escOut + ", JSON.stringify({ charts: captured }));",
        "} catch (e) {",
        "  fs.writeFileSync(" + escOut + ", JSON.stringify({ error: String((e && e.stack) || e) }));",
        "}",
    ].join("\n");
    cp.execFile(node, ["-e", code], { timeout, cwd: path.dirname(file) }, (err, _stdout, stderr) => {
        preview.cleanupMirror(file);
        if (err) {
            preview.finishPreview(display, stderr || err.message, null);
            return;
        }
        try {
            const raw = fs.readFileSync(tmpJson, "utf-8");
            try {
                fs.unlinkSync(tmpJson);
            } catch (_e) {}
            const parsed = JSON.parse(raw);
            if (parsed.error) {
                preview.finishPreview(
                    display,
                    parsed.error +
                        "\n\nJavaScript preview expects the file to export a Chart (module.exports = chart) or call chart.save(path).",
                    null,
                );
            } else {
                preview.finishPreview(display, null, parsed.charts);
            }
        } catch (e) {
            preview.finishPreview(display, String(e), null);
        }
    });
}

function findNearestCsproj(file) {
    let dir = path.dirname(file);
    for (let i = 0; i < 12; i++) {
        const entries = fs
            .readdirSync(dir, { withFileTypes: true })
            .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".csproj"));
        if (entries.length > 0) return { csproj: path.join(dir, entries[0].name), root: dir };
        const parent = path.dirname(dir);
        if (parent === dir) break;
        dir = parent;
    }
    return null;
}

function renderDotnetPreview(file, display) {
    const cfg = vscode.workspace.getConfiguration("seraplot");
    const dotnet = cfg.get("dotnetPath", "dotnet");
    const timeout = cfg.get("timeout", 30000);
    const proj = findNearestCsproj(file);
    if (!proj) {
        preview.finishPreview(
            display,
            "No .csproj found above this file — C# preview runs `dotnet run` against the nearest project, so this file needs to live inside one (e.g. the SeraPlot.Interop sample project).",
            null,
        );
        return;
    }
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "seraplot_cs_"));
    const before = new Date();
    cp.execFile(dotnet, ["run", "--project", proj.csproj], { timeout, cwd: outDir }, (err, _stdout, stderr) => {
        let htmls = [];
        try {
            htmls = fs.readdirSync(outDir).filter((f) => f.toLowerCase().endsWith(".html"));
        } catch (_e) {}
        if (htmls.length === 0) {
            try {
                htmls = fs
                    .readdirSync(proj.root)
                    .filter(
                        (f) =>
                            f.toLowerCase().endsWith(".html") && fs.statSync(path.join(proj.root, f)).mtime >= before,
                    )
                    .map((f) => {
                        const dest = path.join(outDir, f);
                        fs.copyFileSync(path.join(proj.root, f), dest);
                        return f;
                    });
            } catch (_e) {}
        }
        const charts = htmls
            .map((f) => {
                try {
                    return fs.readFileSync(path.join(outDir, f), "utf-8");
                } catch (_e) {
                    return null;
                }
            })
            .filter(Boolean);
        try {
            fs.rmSync(outDir, { recursive: true, force: true });
        } catch (_e) {}
        if (err && charts.length === 0) {
            preview.finishPreview(
                display,
                (stderr || err.message) +
                    "\n\nC# preview runs `dotnet run --project " +
                    path.basename(proj.csproj) +
                    '` and looks for any chart.Save("*.html") written during the run.',
                null,
            );
            return;
        }
        preview.finishPreview(display, null, charts);
    });
}

function renderPythonPreview(file, display) {
    const cfg = vscode.workspace.getConfiguration("seraplot");
    const py = cfg.get("pythonPath", "python");
    const timeout = cfg.get("timeout", 30000);
    const tmpJson = path.join(os.tmpdir(), `seraplot_preview_${Date.now()}.json`);
    const escFile = file.replace(/\\/g, "\\\\");
    const escOut = tmpJson.replace(/\\/g, "\\\\");
    const code = [
        "import runpy, json, seraplot as sp",
        "_seen_hashes = set()",
        "_captured = []",
        "_orig_save = sp.Chart.save",
        "def _spy(self, path, *a, **kw):",
        "    result = _orig_save(self, path, *a, **kw)",
        "    h = self.html",
        "    if (not h or len(h) <= 32):",
        "        try:",
        "            with open(path, 'r', encoding='utf-8') as _fp: h = _fp.read()",
        "        except Exception: pass",
        "    if h and len(h) > 32:",
        "        hh = hash(h)",
        "        if hh not in _seen_hashes:",
        "            _seen_hashes.add(hh); _captured.append(h)",
        "    return result",
        "sp.Chart.save = _spy",
        "sp.set_auto_display(False)",
        "_globals = runpy.run_path(r'" + escFile + "', run_name='__main__')",
        "for _v in _globals.values():",
        "    if isinstance(_v, sp.Chart) and _v.html and len(_v.html) > 32:",
        "        hh = hash(_v.html)",
        "        if hh not in _seen_hashes:",
        "            _seen_hashes.add(hh); _captured.append(_v.html)",
        "with open(r'" + escOut + "', 'w', encoding='utf-8') as _f:",
        "    json.dump(_captured, _f)",
    ].join("\n");
    cp.execFile(py, ["-c", code], { timeout }, (err, _stdout, stderr) => {
        preview.cleanupMirror(file);
        if (state.statusItem) state.statusItem.text = "$(graph) SeraPlot";
        if (!previewSurface.hasPreviewSurface()) return;
        if (err) {
            previewSurface.setPreviewHtml(previewHtml.errorHtml(stderr || err.message, display));
            return;
        }
        try {
            const raw = fs.readFileSync(tmpJson, "utf-8");
            try {
                fs.unlinkSync(tmpJson);
            } catch (_e) {}
            const charts = JSON.parse(raw);
            if (!charts || charts.length === 0) {
                previewSurface.setPreviewHtml(previewHtml.noChartHtml(display));
            } else {
                const valid = charts.filter((h) => h && h.length > 32);
                if (valid.length === 0) {
                    previewSurface.setPreviewHtml(
                        previewHtml.errorHtml(
                            "The framework produced " +
                                charts.length +
                                " chart(s) but all were empty (0 bytes).\nThis usually means a parameter type is wrong (e.g. `x_values=` instead of `labels=`).",
                            display,
                        ),
                    );
                } else {
                    previewSurface.setPreviewHtml(previewHtml.wrapMultiHtml(valid, display));
                }
            }
        } catch (e) {
            previewSurface.setPreviewHtml(previewHtml.errorHtml(String(e), display));
        }
    });
}

Object.assign(module.exports, { renderNodePreview, findNearestCsproj, renderDotnetPreview, renderPythonPreview });
