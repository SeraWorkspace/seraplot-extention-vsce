"use strict";

const cp = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const runtimeCatalog = require("../catalog/runtime");
const vscode = require("vscode");

const editorContext = require("../editor/context");
const studioCatalog = require("../catalog/studio");
const preview = require("../preview/panel");
const snippetBuild = require("../snippets/build");
const demo = require("../snippets/demo");
const kwargs = require("../snippets/kwargs");
const probe = require("../snippets/probe");
const state = require("../state");
const library = require("../store/library");
const envModule = require("../util/env");

async function openChartStudio(context, restoreState) {
    const cat = await (0, runtimeCatalog.loadCatalog)(context);
    const panel = vscode.window.createWebviewPanel(
        "seraplotChartStudio",
        "SeraPlot Chart Studio",
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
        { enableScripts: true, retainContextWhenHidden: true },
    );
    try {
        panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
    } catch (_e) {}
    const studioCat = studioCatalog.buildStudioCatalog(cat);
    const mergedAliases = { ...(cat.aliases || {}) };
    for (const head of Object.keys(studioCat.mergedVariants)) {
        const extra = studioCat.mergedVariants[head];
        const existing = mergedAliases[head] || [];
        const all = Array.from(new Set([...existing, ...extra])).sort();
        mergedAliases[head] = all;
    }
    const ed = vscode.window.activeTextEditor;
    const ctx = ed && ed.document.languageId === "python" ? editorContext.scanContext(ed.document) : null;
    const payload = {
        version: cat.version,
        catalog: studioCat.entries,
        common_kwargs: cat.common_kwargs,
        chart_methods: cat.chart_methods || [],
        fav_methods: library.favMethods(),
        fav_charts: library.favCharts(),
        studio_folders: library.folders(),
        recent_charts: library.recentCharts(),
        restore_state: restoreState || null,
        themes: cat.themes || [],
        aliases: mergedAliases,
        variants: cat.chart_variants || {},
        catalog_error: cat.error || null,
        detected_labels: ctx?.labelsVar || null,
        detected_values: ctx?.valuesVar || null,
        detected_labels_lit: ctx?.labelsLit || null,
        detected_values_lit: ctx?.valuesLit || null,
        wheel_path: cat.wheelPath || null,
        source: cat.source || "system",
    };
    panel.webview.html = chartStudioHtml(JSON.stringify(payload));
    panel.webview.onDidReceiveMessage(async (msg) => {
        if (!msg) return;
        if (msg.type === "float") {
            panel.dispose();
            openChartStudio(context, msg.state || null);
            setTimeout(() => {
                vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow").then(undefined, () => {});
            }, 250);
            return;
        }
        if (msg.type === "openInBrowser" && typeof msg.html === "string") {
            const tmpFile = path.join(os.tmpdir(), `seraplot_browser_${Date.now()}.html`);
            fs.writeFileSync(tmpFile, msg.html, "utf-8");
            vscode.env.openExternal(vscode.Uri.file(tmpFile));
            return;
        }
        if (msg.type === "pushRecent" && msg.id) {
            library.pushRecentChart(msg.id);
            return;
        }
        if (msg.type === "copySnippet" && typeof msg.code === "string") {
            await vscode.env.clipboard.writeText(msg.code);
            vscode.window.setStatusBarMessage("SeraPlot: snippet copied to clipboard", 2500);
            return;
        }
        if (msg.type === "toggleFavMethod" && msg.name) {
            library.toggleFavMethod(msg.name);
            panel.webview.postMessage({ type: "favMethods", names: library.favMethods() });
            return;
        }
        if (msg.type === "toggleFavChart" && msg.id) {
            library.toggleFavChart(msg.id);
            panel.webview.postMessage({
                type: "favSnapshot",
                fav_charts: library.favCharts(),
                folders: library.folders(),
            });
            return;
        }
        if (msg.type === "probeMethods" && msg.id) {
            const probePy = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
            const probeEnv = envModule.buildSpawnEnv(cat);
            const names = await probe.probeApplicableMethods(probePy, probeEnv, cat, msg.id, msg.variant);
            panel.webview.postMessage({ type: "applicableMethods", id: msg.id, names });
            return;
        }
        if (msg.type === "addToStudioFolder" && msg.id) {
            const list = library.folders();
            const picks = list.map((f) => ({ label: f.name, id: f.id })).concat([{ label: "+ New Folder…", id: "" }]);
            const picked = await vscode.window.showQuickPick(picks, { placeHolder: "Add to folder" });
            if (picked) {
                let targetId = picked.id;
                if (!targetId) {
                    const name = await vscode.window.showInputBox({ prompt: "Folder name" });
                    if (name && name.trim()) targetId = library.createFolder(name.trim());
                }
                if (targetId) library.addToFolder(targetId, msg.id);
            }
            panel.webview.postMessage({
                type: "favSnapshot",
                fav_charts: library.favCharts(),
                folders: library.folders(),
            });
            return;
        }
        if (msg.type === "createStudioFolder") {
            const name = await vscode.window.showInputBox({ prompt: "Folder name", placeHolder: "My dashboards" });
            if (name && name.trim()) library.createFolder(name.trim());
            panel.webview.postMessage({
                type: "favSnapshot",
                fav_charts: library.favCharts(),
                folders: library.folders(),
            });
            return;
        }
        if (msg.type === "render" && msg.id && msg.kind === "chart") {
            const rawLabels = String(msg.labels || "").trim();
            const rawValues = String(msg.values || "").trim();
            const labelsLit = `["A","B","C","D","E"]`;
            const valuesLit = `[10, 20, 15, 25, 18]`;
            const isLiteral = (s) =>
                !!s && (s.startsWith("[") || s.startsWith("(") || s.startsWith('"') || s.startsWith("'"));
            const hasUserData = !msg.forceDemo && isLiteral(rawLabels) && isLiteral(rawValues);
            const labels = isLiteral(rawLabels) ? rawLabels : labelsLit;
            const values = isLiteral(rawValues) ? rawValues : valuesLit;
            const title = String(msg.title || msg.id);
            const chartEntry = cat.charts.find((c) => c.id === msg.id);
            const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
            const env = envModule.buildSpawnEnv(cat);
            let dataArgs = `labels=${labels}, values=${values}`;
            let usedDemo = false;
            if (!hasUserData) {
                const demoSrc = await demo.fetchDemoSnippetResilient(
                    py,
                    env,
                    msg.id,
                    msg.kwargs && msg.kwargs.variant,
                    cat.chart_variants && cat.chart_variants[msg.id],
                );
                const demoParts = demoSrc ? demo.demoArgsWithoutTitle(demoSrc, msg.id) : null;
                if (demoParts && demoParts.length) {
                    dataArgs = demoParts.join(", ");
                    usedDemo = true;
                }
            }
            const demoKeys = new Set();
            if (usedDemo) {
                for (const part of demo.splitTopLevelArgs(dataArgs)) {
                    const m = /^(\w+)\s*=/.exec(part);
                    if (m) demoKeys.add(m[1]);
                }
            }
            const kwargParts = kwargs
                .renderTypedKwargParts(msg.kwargs || {}, chartEntry?.kwargs, cat.common_kwargs)
                .filter((p) => {
                    const m = /^(\w+)=/.exec(p);
                    return !m || !demoKeys.has(m[1]);
                });
            const tail = kwargParts.length ? ", " + kwargParts.join(", ") : "";
            const chainTail = probe.renderChainSuffix(msg.chain || [], cat.chart_methods || []);
            const themeLine = msg.theme ? `    sp.theme(${JSON.stringify(String(msg.theme))})` : "";
            const tmpHtml = path.join(
                os.tmpdir(),
                `seraplot_studio_${Date.now()}_${Math.floor(Math.random() * 1e6)}.html`,
            );
            const escOut = tmpHtml.replace(/\\/g, "\\\\");
            const codeLines = [
                "import sys, os, json, traceback",
                "try:",
                "    import seraplot as sp",
                "    sp.set_auto_display(False)",
            ];
            if (themeLine) codeLines.push(themeLine);
            codeLines.push(
                `    chart = sp.${msg.id}(${JSON.stringify(title)}, ${dataArgs}${tail})${chainTail}`,
                "    info = json.loads(sp.chart_info(chart))",
                `    chart.save(r'${escOut}')`,
                `    sz = os.path.getsize(r'${escOut}') if os.path.exists(r'${escOut}') else 0`,
                "    sys.stderr.write('META ' + json.dumps({'info': info, 'file_size': sz}))",
                "except Exception as e:",
                "    sys.stderr.write('ERR ' + repr(e) + '\\n' + traceback.format_exc())",
            );
            const code = codeLines.join("\n");
            cp.execFile(
                py,
                ["-c", code],
                { timeout: 25000, maxBuffer: 32 * 1024 * 1024, env },
                (err, _stdout, stderr) => {
                    const errMsg = String(stderr || "");
                    let html = "";
                    try {
                        html = fs.readFileSync(tmpHtml, "utf-8");
                    } catch (_e) {}
                    try {
                        fs.unlinkSync(tmpHtml);
                    } catch (_e) {}
                    if (errMsg.startsWith("ERR")) {
                        panel.webview.postMessage({
                            type: "rendered",
                            id: msg.id,
                            error: "Python exception:\n" + errMsg.slice(4),
                        });
                        return;
                    }
                    let meta = {};
                    if (errMsg.startsWith("META ")) {
                        try {
                            meta = JSON.parse(errMsg.slice(5));
                        } catch (_e) {}
                    }
                    const isEmpty = !html || html.length < 32 || (meta && meta.info && meta.info.size === 0);
                    if (isEmpty) {
                        const callDesc = usedDemo
                            ? `sp.${msg.id}(title, ${dataArgs}, ...)`
                            : `sp.${msg.id}(title, labels=..., values=..., ...)`;
                        const dataHint = usedDemo
                            ? "This used the chart's own documentation demo data, so the empty result is likely an unimplemented chart variant rather than a data-shape mismatch."
                            : "This chart didn't have its own demo data to fall back on and used generic labels/values, which don't fit every chart family's required shape. Try typing real data in the Chart data panel above, or pick a different chart.";
                        const explain =
                            meta && meta.info
                                ? `chart_info reports size=${meta.info.size}, has_svg=${meta.info.has_svg}, paths=${meta.info.paths}, rects=${meta.info.rects}, circles=${meta.info.circles}.\n\n` +
                                  `The framework call \`${callDesc}\` returned an empty chart. ${dataHint}`
                                : "The framework returned no usable HTML and chart_info was unavailable.";
                        panel.webview.postMessage({ type: "rendered", id: msg.id, error: explain, meta });
                        return;
                    }
                    panel.webview.postMessage({ type: "rendered", id: msg.id, html, bytes: html.length, meta });
                },
            );
            return;
        }
        if (msg.type === "insert" && msg.id && msg.kind) {
            let target = vscode.window.activeTextEditor;
            if (!target || target.document.languageId !== "python") {
                if (state.lastPyEditor && !state.lastPyEditor.document.isClosed) {
                    target = await vscode.window.showTextDocument(
                        state.lastPyEditor.document,
                        state.lastPyEditor.viewColumn || vscode.ViewColumn.One,
                        false,
                    );
                } else {
                    const visiblePy = vscode.window.visibleTextEditors.find((e) => e.document.languageId === "python");
                    if (visiblePy) {
                        target = await vscode.window.showTextDocument(
                            visiblePy.document,
                            visiblePy.viewColumn || vscode.ViewColumn.One,
                            false,
                        );
                    } else {
                        const doc = await vscode.workspace.openTextDocument({
                            language: "python",
                            content: "import seraplot as sp\nsp.set_auto_display(False)\n\n",
                        });
                        target = await vscode.window.showTextDocument(doc, {
                            viewColumn: vscode.ViewColumn.One,
                            preserveFocus: false,
                        });
                    }
                }
            }
            const ed2 = target;
            if (!ed2) return;
            const ctx = editorContext.scanContext(ed2.document);
            await editorContext.ensureImport(ed2, ctx);
            const chartEntryIns = cat.charts.find((c) => c.id === msg.id);
            const kwargParts =
                msg.kind === "chart"
                    ? kwargs.renderTypedKwargParts(msg.kwargs || {}, chartEntryIns?.kwargs, cat.common_kwargs)
                    : kwargs.renderKwargParts(msg.kwargs || {}, cat.common_kwargs);
            let block = "";
            if (msg.kind === "chart") {
                const rawLabelsIn = String(msg.labels || "").trim();
                const rawValuesIn = String(msg.values || "").trim();
                const isLiteral = (s) =>
                    !!s &&
                    (s.startsWith("[") ||
                        s.startsWith("(") ||
                        s.startsWith('"') ||
                        s.startsWith("'") ||
                        s.startsWith("{"));
                const isIdentifier = (s) =>
                    /^[A-Za-z_][A-Za-z0-9_]*(?:\s*\.\s*[A-Za-z_][A-Za-z0-9_]*)*(?:\s*\(.*\))?$/.test(s) ||
                    /^[A-Za-z_][A-Za-z0-9_]*\s*\[.*\]$/.test(s);
                const isExpr = (s) => isLiteral(s) || isIdentifier(s);
                const labelsExpr = isExpr(rawLabelsIn) ? rawLabelsIn : ctx.labelsVar || `["A","B","C","D","E"]`;
                const valuesExpr = isExpr(rawValuesIn) ? rawValuesIn : ctx.valuesVar || `[10, 20, 15, 25, 18]`;
                const labelsIsBoundIdent = isIdentifier(labelsExpr) && !!ctx.labelsVar && labelsExpr === ctx.labelsVar;
                const valuesIsBoundIdent = isIdentifier(valuesExpr) && !!ctx.valuesVar && valuesExpr === ctx.valuesVar;
                const needsLabelsPrelude = !labelsIsBoundIdent && !ctx.labelsVar;
                const needsValuesPrelude = !valuesIsBoundIdent && !ctx.valuesVar;
                const labelsPreludeVal = isLiteral(labelsExpr) ? labelsExpr : `["A","B","C","D","E"]`;
                const valuesPreludeVal = isLiteral(valuesExpr) ? valuesExpr : `[10, 20, 15, 25, 18]`;
                const dataKwargs = { labels: labelsExpr, values: valuesExpr };
                const themeLine = msg.theme ? `sp.theme(${JSON.stringify(String(msg.theme))})\n` : "";
                const chainTail = probe.renderChainSuffix(msg.chain || [], cat.chart_methods || []);
                const body = snippetBuild.buildChartCallSnippet(
                    msg.id,
                    String(msg.title || msg.id),
                    ctx,
                    kwargParts,
                    dataKwargs,
                    chartEntryIns?.params,
                    chainTail,
                );
                let dataPrelude = "";
                if (needsLabelsPrelude) dataPrelude += `labels = ${labelsPreludeVal}\n`;
                if (needsValuesPrelude) dataPrelude += `values = ${valuesPreludeVal}\n`;
                block = `\n${dataPrelude}${themeLine}${body}\nchart.save("${msg.id}.html")\n`;
            } else if (msg.kind === "ml_class") {
                const m = cat.ml_models.find((x) => x.id === msg.id);
                if (!m) return;
                block = `\n${snippetBuild.buildMlModelSnippet(m, ctx, kwargParts)}\n`;
            } else if (msg.kind === "ml_fn") {
                const m = cat.ml_functions.find((x) => x.id === msg.id);
                if (!m) return;
                block = `\n${snippetBuild.buildMlFnSnippet(m, ctx, kwargParts)}\n`;
            }
            const pos = ed2.selection.active;
            const startCol = ed2.document.lineAt(pos.line).text.length;
            await ed2.edit((eb) => eb.insert(new vscode.Position(pos.line, startCol), block));
            if (
                msg.kind === "chart" &&
                vscode.workspace.getConfiguration("seraplot").get("autoOpenPreview", true) &&
                !state.previewPanel
            ) {
                preview.openPreview(context);
            }
        }
    });
}

function chartStudioHtml(payloadJson) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,sans-serif;background:#1d1511;color:#e6e6e6;height:100vh;overflow:hidden}
body.theme-light{background:#faf7f2;color:#1d1511}
body.theme-light .left,body.theme-light .mid{background:#ffffff;border-color:#e8ded2}
body.theme-light .search{border-color:#e8ded2}
body.theme-light .search input,body.theme-light .f input,body.theme-light .f select,body.theme-light .f textarea,body.theme-light .add-kw select,body.theme-light .add-kw input,body.theme-light .chain-grid,body.theme-light .chain-grid button,body.theme-light .chain-item,body.theme-light .chain-item input,body.theme-light .chain-item select,body.theme-light .snippet,body.theme-light .preview-bar,body.theme-light .foot,body.theme-light .aliases,body.theme-light .aliases select,body.theme-light .qchip,body.theme-light .theme-pick button,body.theme-light .btn{background:#faf7f2;border-color:#d4c7b8;color:#1d1511}
body.theme-light .grp,body.theme-light .head h1{color:#6b5d50}
body.theme-light .head h1{background:linear-gradient(90deg,#d98a4a,#a8632e);-webkit-background-clip:text;background-clip:text;color:transparent}
body.theme-light .item{color:#1d1511}
body.theme-light .item:hover{background:#e8ded2}
body.theme-light .item code,body.theme-light .f .hint,body.theme-light .preview-bar,body.theme-light .alias-hint,body.theme-light .alias-lbl{color:#8a7a6d}
body.theme-light .preview-msg{background:#ffffff;color:#6b5d50}
body.theme-light .f{background:#ffffff;border-color:#e8ded2}
body.theme-light .resizer-v,body.theme-light .resizer-h{background:#e8ded2}
body.theme-light .resizer-v:hover,body.theme-light .resizer-h:hover{background:#e6b088}
body.theme-light .panel-bar{background:#faf7f2;border-color:#e8ded2;color:#6b5d50}
.app{display:flex;flex-direction:row;height:100vh;width:100vw}
.left,.mid{background:#1a1310;display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden}
.left{width:260px;flex-shrink:0;border-right:1px solid #45373a;transition:width .22s cubic-bezier(.4,0,.2,1)}
.left.resizing{transition:none}
.mid{flex:1}
.left.collapsed{width:34px!important}
.left.collapsed .search,.left.collapsed .list{opacity:0;pointer-events:none}
.left.collapsed .panel-bar{padding:4px 0;justify-content:center}
.left.collapsed .panel-bar .pb-title,.left.collapsed .panel-bar #newFolderBtn{display:none}
.search,.list{transition:opacity .15s ease}
.resizer-v{width:5px;cursor:col-resize;background:#2d231f;flex-shrink:0;transition:background .15s}
.resizer-v:hover{background:#d98a4a}
.resizer-h{height:5px;cursor:row-resize;background:#2d231f;flex-shrink:0;transition:background .15s}
.resizer-h:hover{background:#d98a4a}
.panel-bar{display:flex;align-items:center;gap:6px;padding:4px 8px;background:#1a1310;border-bottom:1px solid #3a2d27;font-size:10px;color:#a89686;text-transform:uppercase;letter-spacing:.5px;font-weight:700;user-select:none}
.panel-bar .pb-title{flex:1}
.panel-bar button{background:transparent;border:1px solid #45373a;color:#a89686;cursor:pointer;font-size:11px;padding:2px 7px;border-radius:4px;font-family:inherit;line-height:1}
.panel-bar button:hover{border-color:#d98a4a;color:#e8ded2}
.search{padding:10px;border-bottom:1px solid #45373a}
.search input{width:100%;background:#2d231f;border:1px solid #45373a;color:#e6e6e6;padding:7px 10px;border-radius:6px;font-size:12px;font-family:inherit}
.search input:focus{outline:none;border-color:#d98a4a}
.list{flex:1;overflow-y:auto;padding:6px 4px}
.grp{font-size:10px;text-transform:uppercase;letter-spacing:.6px;color:#a89686;padding:10px 10px 4px;font-weight:700}
.item{padding:6px 12px;font-size:12px;cursor:pointer;border-radius:5px;margin:1px 4px;display:flex;justify-content:space-between;align-items:center;gap:6px;transition:background .15s ease,padding-left .15s ease,border-color .15s ease}
.item:hover{background:#3a2d27}
.item.sel{background:linear-gradient(135deg,rgba(99,102,241,.18),rgba(139,92,246,.12));border-left:2px solid #d98a4a;padding-left:10px}
.item code{color:#a89686;font-size:10.5px;font-family:Consolas,monospace}
.item-main{display:flex;align-items:center;gap:6px;overflow:hidden;flex:1;min-width:0}
.item-main span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.item-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.istar,.ifold{opacity:.3;font-size:11px;cursor:pointer;transition:opacity .15s ease,transform .15s ease}
.istar:active,.ifold:active{transform:scale(1.25)}
.istar:hover,.ifold:hover{opacity:1}
.istar.on{opacity:1;color:#e69f67}
.item-empty{padding:4px 16px;font-size:10.5px;color:#6b5d50;font-style:italic}
.head{padding:14px 18px;border-bottom:1px solid #45373a;display:flex;align-items:center;gap:10px}
.head h1{margin:0;font-size:15px;background:linear-gradient(90deg,#d98a4a,#e6b088);-webkit-background-clip:text;background-clip:text;color:transparent}
.head .tag{font-size:10px;padding:3px 8px;border-radius:10px;background:#3d2f28;color:#a89686;text-transform:uppercase;font-weight:600}
.head .head-spacer{flex:1}
.head .theme-toggle{background:#2d231f;border:1px solid #45373a;color:#d4c7b8;padding:5px 10px;border-radius:6px;cursor:pointer;font-size:11px;font-family:inherit}
.head .theme-toggle:hover{border-color:#d98a4a}
.body{flex:1;overflow-y:auto;padding:14px}
.empty{color:#8a7a6d;text-align:center;margin-top:60px;font-size:13px;padding:0 20px;line-height:1.5}
.section{margin-bottom:14px}
.section h2{margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#e6b088;font-weight:600;cursor:pointer;user-select:none;display:flex;align-items:center;gap:6px}
.section h2::before{content:'\u25BE';font-size:9px;color:#8a7a6d;transition:transform .2s cubic-bezier(.4,0,.2,1)}
.section.collapsed h2::before{transform:rotate(-90deg)}
.section-body{display:grid;grid-template-rows:1fr;transition:grid-template-rows .22s cubic-bezier(.4,0,.2,1),opacity .18s ease}
.section-body>.section-body-inner{overflow:hidden;min-height:0}
.section.collapsed .section-body{grid-template-rows:0fr;opacity:0}
.f{background:#2d231f;border:1px solid #45373a;border-radius:8px;padding:10px 12px;margin-bottom:6px}
.f label{display:block;font-size:11px;color:#d4c7b8;margin-bottom:6px;font-weight:500;font-family:Consolas,monospace}
.f .hint{font-size:10px;color:#8a7a6d;margin-top:4px}
.f input[type=text],.f input[type=number],.f select,.f textarea{width:100%;background:#1a1310;border:1px solid #45373a;color:#e6e6e6;padding:6px 9px;border-radius:5px;font-size:12px;font-family:Consolas,monospace}
.f textarea{resize:vertical;min-height:50px}
.f input:focus,.f select:focus,.f textarea:focus{outline:none;border-color:#d98a4a}
.f input[type=color]{width:38px;height:30px;border:none;background:none;cursor:pointer;padding:0}
.f .row{display:flex;align-items:center;gap:8px}
.f .switch{position:relative;width:36px;height:20px;background:#45373a;border-radius:10px;cursor:pointer;flex-shrink:0;transition:background .15s}
.f .switch.on{background:#d98a4a}
.f .switch::after{content:'';position:absolute;width:14px;height:14px;background:#fff;border-radius:50%;top:3px;left:3px;transition:left .15s}
.f .switch.on::after{left:19px}
.f .x{cursor:pointer;color:#8a7a6d;background:none;border:none;font-size:14px;font-family:inherit;padding:0 6px}
.f .x:hover{color:#f43f5e}
.add-kw{display:flex;gap:6px}
.add-kw select{flex:1;background:#1a1310;border:1px solid #45373a;color:#e6e6e6;padding:6px;border-radius:5px;font-size:12px;font-family:inherit}
.add-kw button{background:linear-gradient(135deg,#d98a4a,#c97a3a);color:#fff;border:none;padding:6px 14px;border-radius:5px;cursor:pointer;font-size:12px;font-weight:600;font-family:inherit}
.qchip{background:#3d2f28;color:#a89686;border:1px solid #45373a;padding:3px 9px;border-radius:12px;cursor:pointer;font-size:11px;font-family:inherit}
.qchip:hover{border-color:#d98a4a;color:#e8ded2}
.right{display:none}
.mini-preview{flex-shrink:0;background:#fff;border-bottom:1px solid #45373a;height:280px;overflow:hidden;position:relative;display:flex;flex-direction:column;min-height:60px;transition:height .22s cubic-bezier(.4,0,.2,1)}
.mini-preview.resizing{transition:none}
.mini-preview.collapsed{height:30px!important}
.mini-preview.collapsed .preview-wrap{opacity:0;pointer-events:none}
.mini-preview .preview-wrap{flex:1;overflow:hidden;background:#fff;position:relative;transition:opacity .15s ease}
.mini-preview iframe{border:none;background:#fff;transform-origin:top left;display:block;position:absolute;left:0;top:0}
.preview-wrap{flex:1;overflow:hidden;min-height:0;background:#fff;position:relative}
.preview-wrap iframe{display:block;border:none;background:#fff}
.preview-msg{padding:24px;color:#a89686;font-size:13px;line-height:1.6;background:#1d1511;height:100%;box-sizing:border-box;overflow:auto}
.preview-msg pre{background:#2d231f;border:1px solid #45373a;padding:10px;border-radius:6px;color:#f48771;font-size:11px;font-family:Consolas,monospace;white-space:pre-wrap;max-height:340px;overflow:auto}
.preview-msg b{color:#f43f5e}
.preview-bar{padding:8px 14px;border-bottom:1px solid #45373a;background:#1a1310;display:flex;align-items:center;gap:8px;font-size:11px;color:#a89686}
.preview-bar .dot{width:8px;height:8px;border-radius:50%;background:#9cb36a;box-shadow:0 0 8px rgba(16,185,129,.6)}
.preview-bar.busy .dot{background:#f59e0b;animation:pulse .9s infinite}
.preview-bar.err .dot{background:#f43f5e}
.preview-bar .seg{display:inline-flex;border:1px solid #45373a;border-radius:5px;overflow:hidden}
.preview-bar .seg button{background:transparent;color:#a89686;border:none;padding:3px 9px;font-size:10px;cursor:pointer;font-family:inherit}
.preview-bar .seg button.on{background:#d98a4a;color:#fff}
.preview-bar .bytes{color:#8a7a6d;font-size:10px}
@keyframes pulse{50%{opacity:.4}}
.foot{padding:12px 18px;border-top:1px solid #45373a;display:flex;gap:8px;align-items:center;background:#1a1310}
.btn{background:#352a24;color:#e6e6e6;border:1px solid #45373a;padding:8px 14px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:500;font-family:inherit}
.btn:hover{border-color:#d98a4a}
.btn.primary{background:linear-gradient(135deg,#d98a4a,#c97a3a);color:#fff;border:none;font-weight:600;padding:9px 20px}
.btn:disabled{opacity:.35;cursor:not-allowed}
.btn.primary:disabled{opacity:.4;cursor:not-allowed}
.snippet{font-family:Consolas,monospace;font-size:11px;color:#a5d6a7;background:#1a1310;border:1px solid #45373a;padding:10px;border-radius:6px;white-space:pre-wrap;max-height:160px;overflow:auto;margin-top:10px}
.warn{margin:8px 12px;padding:8px 12px;background:rgba(244,63,94,.1);border:1px solid rgba(244,63,94,.3);border-radius:5px;color:#fca5a5;font-size:11px}
.chain-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(115px,1fr));gap:5px;margin-bottom:8px;max-height:180px;overflow-y:auto;padding:4px;background:#1a1310;border:1px solid #45373a;border-radius:6px}
.chain-grid button{background:#2d231f;border:1px solid #45373a;color:#d4c7b8;padding:5px 7px;border-radius:5px;font-size:11px;font-family:Consolas,monospace;cursor:pointer;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease}
.chain-grid button:hover{border-color:#d98a4a;color:#f5ddc4}
.chain-grid button.on{background:linear-gradient(135deg,rgba(99,102,241,.2),rgba(139,92,246,.15));border-color:#d98a4a;color:#f5ddc4}
.chain-grid .mchip{position:relative}
.chain-grid .mchip button{width:100%;padding-right:16px}
.chain-grid .mfav{position:absolute;top:3px;right:4px;font-size:9px;line-height:1;cursor:pointer;color:#5a4842;user-select:none;transition:color .15s ease,transform .15s ease}
.chain-grid .mfav:active{transform:scale(1.3)}
.chain-grid .mfav:hover{color:#e6b088}
.chain-grid .mfav.on{color:#e69f67}
.probe-note{color:#6b5d50;font-size:10px;font-weight:400;text-transform:none;letter-spacing:0;margin-left:6px}
.probe-note a{color:#d98a4a;text-decoration:none;cursor:pointer}
.probe-note a:hover{text-decoration:underline}
.chain-item{background:#1a1310;border:1px solid #45373a;border-left:2px solid #e6b088;border-radius:6px;padding:8px 10px;margin-bottom:5px}
.chain-item .chain-hd{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.chain-item .chain-hd code{flex:1;font-size:11px;color:#e6b088;font-family:Consolas,monospace}
.chain-item .chain-args{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;font-size:11px}
.chain-item .chain-args label{color:#a89686;font-family:Consolas,monospace;align-self:center}
.chain-item .chain-args input,.chain-item .chain-args select{background:#2d231f;border:1px solid #45373a;color:#e6e6e6;padding:3px 6px;border-radius:4px;font-size:11px;font-family:Consolas,monospace}
.chain-item .chain-doc{font-size:10px;color:#8a7a6d;margin-top:4px;font-style:italic}
.theme-pick{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}
.theme-pick button{background:#2d231f;border:1px solid #45373a;color:#d4c7b8;padding:5px 11px;border-radius:14px;font-size:11px;cursor:pointer;font-family:inherit}
.theme-pick button.on{background:linear-gradient(135deg,#d98a4a,#c97a3a);color:#fff;border-color:transparent;font-weight:600}
.src-tag{font-size:9.5px;padding:2px 7px;border-radius:8px;background:rgba(99,102,241,.15);color:#e6b088;border:1px solid rgba(99,102,241,.3);text-transform:uppercase;letter-spacing:.5px;font-weight:700;margin-left:6px}
.aliases{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 14px;background:#1a1310;border-bottom:1px solid #3a2d27}
.aliases .alias-lbl{font-size:9.5px;text-transform:uppercase;letter-spacing:.6px;color:#8a7a6d;font-weight:700}
.aliases select{background:#2d231f;border:1px solid #45373a;color:#e6b088;padding:3px 8px;border-radius:5px;font-size:11px;font-family:Consolas,monospace;cursor:pointer}
.aliases select:focus{outline:none;border-color:#e6b088}
.aliases .alias-hint{font-size:9.5px;color:#8a7a6d;font-style:italic}
</style></head><body>
<div class="app">
<div class="left" id="leftPanel">
<div class="panel-bar"><span class="pb-title">Charts</span><button id="newFolderBtn" title="New folder">+ Folder</button><button id="leftCollapse" title="Collapse / expand">\u25C0</button></div>
<div class="search"><input id="q" type="text" placeholder="Filter\u2026" autofocus></div>
<div class="list" id="list"></div>
</div>
<div class="resizer-v" id="resizeLeft"></div>
<div class="mid">
<div class="mini-preview" id="miniPrev">
  <div class="preview-bar" id="pbar"><span class="dot"></span><span id="pstatus">Idle</span><span class="bytes" id="pbytes"></span><span style="flex:1"></span><button class="btn" id="tryDemo" style="padding:3px 9px;font-size:10px" title="Render with this chart's real documentation demo data">\u{1F3B2} Demo data</button><button class="btn" id="openBrowser" style="padding:3px 9px;font-size:10px" disabled title="Open the rendered chart in your browser \u2014 full hover/zoom/crosshair interaction">\u2197 Browser</button><button class="btn" id="rerender" style="padding:3px 9px;font-size:10px">Re-render</button><button class="btn" id="miniCollapse" style="padding:3px 9px;font-size:10px" title="Collapse / expand preview">\u25B2</button></div>
  <div class="preview-wrap" id="pwrap"><div class="preview-msg" id="pmsg" style="padding:14px;font-size:11px;color:#a89686;text-align:center">Pick a chart on the left.</div></div>
</div>
<div class="resizer-h" id="resizeMini"></div>
<div class="head"><h1 id="title">Configuration</h1><span class="tag" id="tag">pick a chart</span><span class="src-tag" id="srcTag"></span><span class="head-spacer"></span><button class="theme-toggle" id="floatBtn" title="Detach into a floating window">\u2B9D Float</button><button class="theme-toggle" id="themeToggle" title="Toggle dark / light theme">\u263E Dark</button></div>
<div id="variants" class="aliases" style="display:none"></div>
<div id="aliases" class="aliases" style="display:none"></div>
<div id="catalogWarn"></div>
<div class="body" id="body"><div class="empty">Pick a chart on the left.<br><br>Every chart you select unlocks <b>all its kwargs</b> + <b>every chainable method</b> (<code>.set_bg</code>, <code>.text_auto</code>, <code>.crosshair</code>, …) discovered from the active wheel.</div></div>
<div class="foot"><button class="btn" id="reset">Reset</button><button class="btn" id="copySnip" disabled title="Copy generated code">Copy</button><button class="btn primary" id="insert" disabled title="Insert at cursor (Ctrl+Enter)">Insert at cursor</button></div>
</div>
</div>
<script>
const v = acquireVsCodeApi();
const PAYLOAD = ${payloadJson};
const CATALOG = PAYLOAD.catalog;
const COMMON = PAYLOAD.common_kwargs || [];
const CHART_METHODS = PAYLOAD.chart_methods || [];
const THEMES = PAYLOAD.themes || [];
const CHART_METHOD_MAP = {}; for (const m of CHART_METHODS) CHART_METHOD_MAP[m.name] = m;
let FAV_METHODS = new Set(PAYLOAD.fav_methods || []);
function toggleFavMethod(name){ v.postMessage({type:'toggleFavMethod', name}); if (FAV_METHODS.has(name)) FAV_METHODS.delete(name); else FAV_METHODS.add(name); }
let FAV_CHART_KEYS = new Set(PAYLOAD.fav_charts || []);
let STUDIO_FOLDERS = PAYLOAD.studio_folders || [];
let RECENT_CHART_IDS = PAYLOAD.recent_charts || [];
let APPLICABLE_METHODS = null;
let probingMethodsForId = null;
let showAllMethods = false;
function isFavChartId(id){ if (FAV_CHART_KEYS.has(id)) return true; let found = false; FAV_CHART_KEYS.forEach(function(k){ if (k.indexOf(id + '::') === 0) found = true; }); return found; }

const UI_STATE_DEFAULTS = { leftWidth:260, miniHeight:280, leftCollapsed:false, miniCollapsed:false, themeMode:'dark', sectionCollapsed:{}, lastChart:null, lastKwargs:{}, lastChain:[], lastTheme:'', lastTitle:'', lastLabels:'', lastValues:'' };
let UI_STATE = Object.assign({}, UI_STATE_DEFAULTS, PAYLOAD.restore_state || (v.getState && v.getState()) || {});
function saveUI(){ try{ v.setState(UI_STATE); }catch(e){} }
function applyUIState(){
  const lp = document.getElementById('leftPanel');
  const mp = document.getElementById('miniPrev');
  if (lp){ lp.style.width = (UI_STATE.leftWidth||260)+'px'; lp.classList.toggle('collapsed', !!UI_STATE.leftCollapsed); }
  if (mp){ mp.style.height = (UI_STATE.miniHeight||280)+'px'; mp.classList.toggle('collapsed', !!UI_STATE.miniCollapsed); }
  const lc = document.getElementById('leftCollapse');
  if (lc){ lc.textContent = UI_STATE.leftCollapsed ? '\u25B6' : '\u25C0'; lc.title = UI_STATE.leftCollapsed ? 'Expand chart list' : 'Collapse chart list'; }
  const mc = document.getElementById('miniCollapse');
  if (mc){ mc.textContent = UI_STATE.miniCollapsed ? '\u25BC' : '\u25B2'; mc.title = UI_STATE.miniCollapsed ? 'Expand preview' : 'Collapse preview'; }
  document.body.classList.toggle('theme-light', UI_STATE.themeMode === 'light');
  const tt = document.getElementById('themeToggle');
  if (tt) tt.textContent = UI_STATE.themeMode === 'light' ? '\u2600 Light' : '\u263E Dark';
}
function setupResizer(handleId, target, axis, key, minSz){
  const handle = document.getElementById(handleId);
  if (!handle) return;
  let dragging=false, startPos=0, startSize=0;
  handle.addEventListener('mousedown', function(e){ dragging=true; target.classList.add('resizing'); startPos = axis==='x'?e.clientX:e.clientY; startSize = axis==='x'?target.getBoundingClientRect().width:target.getBoundingClientRect().height; document.body.style.cursor = axis==='x'?'col-resize':'row-resize'; document.body.style.userSelect='none'; e.preventDefault(); });
  window.addEventListener('mousemove', function(e){ if (!dragging) return; const delta = (axis==='x'?e.clientX:e.clientY) - startPos; const next = Math.max(minSz, startSize + delta); if (axis==='x') target.style.width = next+'px'; else target.style.height = next+'px'; UI_STATE[key] = next; });
  window.addEventListener('mouseup', function(){ if (!dragging) return; dragging=false; target.classList.remove('resizing'); document.body.style.cursor=''; document.body.style.userSelect=''; saveUI(); if (typeof scaleMini==='function') scaleMini(); });
}
function wrapSectionBodies(){
  document.querySelectorAll('.section').forEach(function(sec){
    if (sec.querySelector(':scope > .section-body')) return;
    const h2 = sec.querySelector(':scope > h2');
    const rest = Array.prototype.filter.call(sec.children, function(c){ return c !== h2; });
    if (!rest.length) return;
    const wrap = document.createElement('div'); wrap.className = 'section-body';
    const inner = document.createElement('div'); inner.className = 'section-body-inner';
    rest.forEach(function(c){ inner.appendChild(c); });
    wrap.appendChild(inner);
    sec.appendChild(wrap);
  });
}
function initStudioUI(){
  applyUIState();
  setupResizer('resizeLeft', document.getElementById('leftPanel'), 'x', 'leftWidth', 60);
  setupResizer('resizeMini', document.getElementById('miniPrev'), 'y', 'miniHeight', 60);
  const lc = document.getElementById('leftCollapse');
  if (lc) lc.addEventListener('click', function(){ UI_STATE.leftCollapsed = !UI_STATE.leftCollapsed; applyUIState(); saveUI(); });
  const mc = document.getElementById('miniCollapse');
  if (mc) mc.addEventListener('click', function(){ UI_STATE.miniCollapsed = !UI_STATE.miniCollapsed; applyUIState(); saveUI(); if (typeof scaleMini==='function') scaleMini(); });
  const tt = document.getElementById('themeToggle');
  if (tt) tt.addEventListener('click', function(){ UI_STATE.themeMode = UI_STATE.themeMode === 'light' ? 'dark' : 'light'; applyUIState(); saveUI(); });
  const fb = document.getElementById('floatBtn');
  if (fb) fb.addEventListener('click', function(){ saveUI(); v.postMessage({ type: 'float', state: UI_STATE }); });
  document.addEventListener('click', function(e){
    const t = e.target;
    if (t && t.tagName === 'H2' && t.parentElement && t.parentElement.classList && t.parentElement.classList.contains('section')){
      const sec = t.parentElement;
      const key = (t.textContent||'').trim().split(/\\s+/)[0];
      sec.classList.toggle('collapsed');
      UI_STATE.sectionCollapsed[key] = sec.classList.contains('collapsed');
      saveUI();
    }
  });
}
let current = null;
let title = '';
let labels = PAYLOAD.detected_labels_lit ? PAYLOAD.detected_labels_lit : (PAYLOAD.detected_labels ? PAYLOAD.detected_labels : '["A","B","C","D","E"]');
let values = PAYLOAD.detected_values_lit ? PAYLOAD.detected_values_lit : (PAYLOAD.detected_values ? PAYLOAD.detected_values : '[10, 20, 15, 25, 18]');
let kwargs = {};
let chain = [];
let theme = '';
let renderTimer = null;

const list = document.getElementById('list');
const q = document.getElementById('q');
const body = document.getElementById('body');
const titleEl = document.getElementById('title');
const tag = document.getElementById('tag');
const insertBtn = document.getElementById('insert');
const copySnipBtn = document.getElementById('copySnip');
const resetBtn = document.getElementById('reset');
const rerenderBtn = document.getElementById('rerender');
const openBrowserBtn = document.getElementById('openBrowser');
const tryDemoBtn = document.getElementById('tryDemo');
let lastRenderedHtml = '';
const pbar = document.getElementById('pbar');
const pstatus = document.getElementById('pstatus');
const pbytes = document.getElementById('pbytes');
const pwrap = document.getElementById('pwrap');
const catalogWarn = document.getElementById('catalogWarn');

if (PAYLOAD.catalog_error) {
  catalogWarn.innerHTML = '<div class="warn">Framework introspection error: ' + (PAYLOAD.catalog_error+'').replace(/</g,'&lt;') + '</div>';
}
const srcTag = document.getElementById('srcTag');
if (srcTag) srcTag.textContent = (PAYLOAD.source === 'wheel' ? 'wheel · v' : 'system · v') + (PAYLOAD.version || '');

function commonKw(key) { return COMMON.find(k => k.key === key); }
function chartKw(key) { if (!current || !current.kwargs) return null; return current.kwargs.find(k => k.key === key) || null; }
function lookupKw(key) { return chartKw(key) || commonKw(key); }

let lastListFilter = '';
function makeItem(e){
  const it = document.createElement('div'); it.className='item';
  if (current && current.id === e.id && current.kind === e.kind) it.classList.add('sel');
  const main = document.createElement('span'); main.className = 'item-main';
  const label = document.createElement('span'); label.textContent = e.label;
  const code = document.createElement('code'); code.textContent = e.id;
  main.appendChild(label); main.appendChild(code);
  it.appendChild(main);
  if (e.kind === 'chart') {
    const actions = document.createElement('span'); actions.className = 'item-actions';
    const star = document.createElement('span');
    star.className = 'istar' + (isFavChartId(e.id) ? ' on' : '');
    star.title = 'Favorite this chart';
    star.textContent = '★';
    star.addEventListener('click', function(ev){ ev.stopPropagation(); v.postMessage({ type:'toggleFavChart', id: e.id }); });
    actions.appendChild(star);
    const fold = document.createElement('span');
    fold.className = 'ifold';
    fold.title = 'Add to folder';
    fold.textContent = '⊞';
    fold.addEventListener('click', function(ev){ ev.stopPropagation(); v.postMessage({ type:'addToStudioFolder', id: e.id }); });
    actions.appendChild(fold);
    it.appendChild(actions);
  }
  it.addEventListener('click', () => select(e));
  return it;
}
function renderList(filter){
  lastListFilter = filter || '';
  const f = lastListFilter.toLowerCase();
  const groups = {};
  for (const e of CATALOG) {
    const hay = (e.label + ' ' + e.id + ' ' + e.group).toLowerCase();
    if (f && hay.indexOf(f) === -1) continue;
    if (!groups[e.group]) groups[e.group] = [];
    groups[e.group].push(e);
  }
  list.innerHTML = '';
  if (!f && RECENT_CHART_IDS.length) {
    const recentEntries = RECENT_CHART_IDS.map(id => CATALOG.find(c => c.id === id && c.kind === 'chart')).filter(Boolean);
    if (recentEntries.length) {
      const h = document.createElement('div'); h.className='grp'; h.textContent = '⏱ Recently used'; list.appendChild(h);
      recentEntries.forEach(e => list.appendChild(makeItem(e)));
    }
  }
  if (!f && FAV_CHART_KEYS.size) {
    const favEntries = [];
    FAV_CHART_KEYS.forEach(function(key){
      const id = key.split('::')[0];
      const e = CATALOG.find(c => c.id === id && c.kind === 'chart');
      if (e && !favEntries.includes(e)) favEntries.push(e);
    });
    if (favEntries.length) {
      const h = document.createElement('div'); h.className='grp'; h.textContent = '★ Favorites'; list.appendChild(h);
      favEntries.forEach(e => list.appendChild(makeItem(e)));
    }
  }
  if (!f && STUDIO_FOLDERS.length) {
    STUDIO_FOLDERS.forEach(function(folder){
      const entries = folder.items.map(function(key){ return CATALOG.find(c => c.id === key.split('::')[0] && c.kind === 'chart'); }).filter(Boolean);
      const h = document.createElement('div'); h.className='grp'; h.textContent = '⊞ ' + folder.name; list.appendChild(h);
      if (!entries.length) { const empty = document.createElement('div'); empty.className='item-empty'; empty.textContent = 'Empty — use ' + String.fromCharCode(0x229e) + ' on a chart to add it here'; list.appendChild(empty); }
      entries.forEach(e => list.appendChild(makeItem(e)));
    });
  }
  for (const g of Object.keys(groups)) {
    const h = document.createElement('div'); h.className='grp'; h.textContent = g; list.appendChild(h);
    for (const e of groups[g]) list.appendChild(makeItem(e));
  }
}

function select(e) {
  current = e;
  title = e.label;
  if (e.kind === 'chart') {
    labels = PAYLOAD.detected_labels_lit ? PAYLOAD.detected_labels_lit : (PAYLOAD.detected_labels ? PAYLOAD.detected_labels : '["A","B","C","D","E"]');
    values = PAYLOAD.detected_values_lit ? PAYLOAD.detected_values_lit : (PAYLOAD.detected_values ? PAYLOAD.detected_values : '[10, 20, 15, 25, 18]');
    RECENT_CHART_IDS = [e.id].concat(RECENT_CHART_IDS.filter(id => id !== e.id)).slice(0, 8);
    v.postMessage({ type: 'pushRecent', id: e.id });
    APPLICABLE_METHODS = null;
    showAllMethods = false;
    probingMethodsForId = e.id;
    v.postMessage({ type: 'probeMethods', id: e.id, variant: e.variantKey });
  }
  kwargs = {};
  chain = [];
  theme = '';
  titleEl.textContent = e.label;
  tag.textContent = e.kind === 'chart' ? 'sp.' + e.id : (e.kind === 'ml_class' ? 'class \u00b7 ' + e.id : 'dict-API \u00b7 ' + e.id);
  const aliasList = (PAYLOAD.aliases && PAYLOAD.aliases[e.id]) || [];
  const aliasEl = document.getElementById('aliases');
  if (aliasEl) {
    if (aliasList.length === 0) { aliasEl.innerHTML = ''; aliasEl.style.display = 'none'; }
    else {
      aliasEl.style.display = 'flex';
      const opts = [e.id].concat(aliasList).map(n => '<option value="' + n + '"' + (n === (current.callId || e.id) ? ' selected' : '') + '>sp.' + n + '</option>').join('');
      aliasEl.innerHTML = '<span class="alias-lbl">alias</span><select id="aliasSel">' + opts + '</select><span class="alias-hint">' + aliasList.length + ' alias' + (aliasList.length>1?'es':'') + ' \u2014 same callable, alternative spelling</span>';
      const sel = document.getElementById('aliasSel');
      sel.addEventListener('change', () => { current.callId = sel.value; updateSnippet(); scheduleRender(); });
    }
  }
  const variantsEl = document.getElementById('variants');
  const stem = e.id.toLowerCase().replace(/^build_/,'').replace(/_chart$/,'').replace(/_family$/,'').replace(/_unified$/,'').replace(/s$/,'');
  const variantSpec = (PAYLOAD.variants && (PAYLOAD.variants[e.id] || PAYLOAD.variants[stem])) || null;
  if (variantsEl) {
    if (!variantSpec || e.kind !== 'chart') {
      variantsEl.innerHTML = '';
      variantsEl.style.display = 'none';
      current.variantKey = null;
    } else {
      variantsEl.style.display = 'flex';
      if (!current.variantKey) current.variantKey = variantSpec.default;
      var vopts = variantSpec.variants.map(function(vv){
        var lbl = vv.aliases && vv.aliases.length ? (vv.key + '  \u2014  ' + vv.aliases.join(', ')) : vv.key;
        return '<option value="' + vv.key + '"' + (vv.key === current.variantKey ? ' selected' : '') + '>' + lbl + '</option>';
      }).join('');
      variantsEl.innerHTML = '<span class="alias-lbl" style="color:#e6b088">variant</span><select id="variantSel">' + vopts + '</select><span class="alias-hint">' + variantSpec.variants.length + ' sub-types \u2014 different rendering, same family</span>';
      var vs = document.getElementById('variantSel');
      vs.addEventListener('change', function(){ current.variantKey = vs.value; updateSnippet(); scheduleRender(); });
    }
  }
  insertBtn.disabled = false;
  copySnipBtn.disabled = false;
  renderList(q.value);
  renderForm();
  scheduleRender();
}

function pyLitJS(field, val) {
  if (val === null || val === undefined) return 'None';
  const s = String(val).trim();
  if (s === '') return 'None';
  if (field.kind === 'bool') return (val === true || s === 'true' || s === 'True') ? 'True' : 'False';
  if (field.kind === 'int') return String(parseInt(s,10));
  if (field.kind === 'float') return String(parseFloat(s));
  if (field.kind === 'color') {
    const hex = s.replace(/^#/,'').toUpperCase();
    return /^[0-9A-F]{6}$/.test(hex) ? '0x'+hex : JSON.stringify(s);
  }
  if (field.kind === 'color_str') {
    const hex = s.replace(/^#/,'').toUpperCase();
    return /^[0-9A-F]{6}$/.test(hex) ? JSON.stringify('#'+hex) : JSON.stringify(s);
  }
  if (field.kind === 'json') return s;
  return JSON.stringify(s);
}

function buildSnippetText() {
  if (!current) return '';
  const parts = [];
  if (current.kind === 'chart' && current.variantKey) parts.push('variant=' + JSON.stringify(current.variantKey));
  for (const k of Object.keys(kwargs)) {
    const v = kwargs[k];
    if (v === '' || v === null || v === undefined) continue;
    const f = lookupKw(k) || { key:k, kind:'string' };
    const lit = pyLitJS(f, v);
    if (lit === 'None') continue;
    parts.push(k + '=' + lit);
  }
  if (current.kind === 'chart') {
    const tail = parts.length ? ', ' + parts.join(', ') : '';
    const chainStr = renderChainJS();
    const themeLine = theme ? 'sp.theme(' + JSON.stringify(theme) + ')\\n' : '';
    return themeLine + 'chart = sp.' + current.id + '(' + JSON.stringify(title) + ', labels=' + labels + ', values=' + values + tail + ')' + chainStr + '\\nchart.save(' + JSON.stringify(current.id+'.html') + ')';
  }
  if (current.kind === 'ml_class') {
    return 'model = sp.' + current.id + '(' + parts.join(', ') + ')\\nmodel.fit(X, y)\\npred = model.predict(X)';
  }
  const isCluster = current.task === 'clustering';
  const dictParts = isCluster ? ['    "x": xs', '    "y": ys'] : ['    "x": X', '    "y": y'];
  for (const p of parts) { const m = p.match(/^(\\w+)=(.*)$/); if (m) dictParts.push('    ' + JSON.stringify(m[1]) + ': ' + m[2]); }
  const printer = isCluster ? 'print("labels:", result.get("labels"))' : 'print("score:", result.get("score"))';
  return 'result = sp.' + current.id + '({\\n' + dictParts.join(',\\n') + '\\n})\\n' + printer;
}

function renderChainJS() {
  if (!chain.length) return '';
  const out = [];
  for (const item of chain) {
    const def = CHART_METHOD_MAP[item.name];
    if (!def) continue;
    const args = [];
    const positional = item.positional || {};
    for (const p of (def.params || [])) {
      const val = positional[p];
      if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) continue;
      const f = (def.kwargs || []).find(k => k.key === p) || { key:p, kind:'string' };
      args.push(pyLitJS(f, val));
    }
    const kw = item.kwargs || {};
    for (const key of Object.keys(kw)) {
      const val = kw[key];
      if (val === null || val === undefined || (typeof val === 'string' && val.trim() === '')) continue;
      const f = (def.kwargs || []).find(k => k.key === key) || { key, kind:'string' };
      const lit = pyLitJS(f, val);
      if (lit === 'None') continue;
      args.push(key + '=' + lit);
    }
    out.push('.' + def.name + '(' + args.join(', ') + ')');
  }
  return out.join('');
}

function fieldInputHtml(f, value) {
  const id = 'fld_' + f.key;
  if (f.kind === 'bool') {
    return '<div class="row"><div class="switch ' + (value ? 'on':'') + '" data-k="'+f.key+'" data-toggle="1"></div><span style="font-size:11px;color:#a89686">'+(value?'on':'off')+'</span></div>';
  }
  if (f.kind === 'enum') {
    const opts = (f.options||['']).map(o => '<option ' + (String(o) === String(value||'') ? 'selected':'') + '>'+o+'</option>').join('');
    return '<select id="'+id+'" data-k="'+f.key+'">'+opts+'</select>';
  }
  if (f.kind === 'color' || f.kind === 'color_str') {
    const safe = /^#[0-9A-Fa-f]{6}$/.test(String(value||'')) ? String(value) : '#888888';
    return '<div class="row"><input type="color" id="'+id+'_c" value="'+safe+'" data-k="'+f.key+'"><input type="text" id="'+id+'" data-k="'+f.key+'" value="'+(value||'')+'" placeholder="empty = none" style="flex:1"></div>';
  }
  if (f.kind === 'int' || f.kind === 'float') {
    return '<input type="number" id="'+id+'" data-k="'+f.key+'" value="'+(value!==undefined?value:'')+'" step="'+(f.kind==='float'?'0.01':'1')+'">';
  }
  return '<input type="text" id="'+id+'" data-k="'+f.key+'" value="'+(value||'')+'">';
}

function renderForm() {
  if (!current) return;
  let html = '';
  if (current.kind === 'chart') {
    html += '<div class="section"><h2>Chart data</h2>';
    if (PAYLOAD.detected_labels || PAYLOAD.detected_values || PAYLOAD.detected_labels_lit || PAYLOAD.detected_values_lit) {
      const lblName = PAYLOAD.detected_labels_lit ? 'literal' : (PAYLOAD.detected_labels || '\u2014');
      const valName = PAYLOAD.detected_values_lit ? 'literal' : (PAYLOAD.detected_values || '\u2014');
      const lbl = lblName !== '\u2014' ? '<code>'+lblName+'</code>' : '\u2014';
      const val = valName !== '\u2014' ? '<code>'+valName+'</code>' : '\u2014';
      html += '<div class="hint" style="margin-bottom:10px;background:rgba(99,102,241,.08);border-left:2px solid #d98a4a;padding:6px 10px;border-radius:4px;font-size:11px;color:#a89686">Detected from your file \u2014 labels: '+lbl+', values: '+val+'</div>';
    }
    html += '<div class="f"><label>title</label><input type="text" id="dataTitle" value="' + (title||'').replace(/"/g,'&quot;') + '"></div>';
    html += '<div class="f"><label>labels</label><textarea id="dataLabels">' + labels + '</textarea></div>';
    html += '<div class="f"><label>values</label><textarea id="dataValues">' + values + '</textarea></div>';
    html += '</div>';
    if (THEMES.length) {
      const tBtns = THEMES.map(t => '<button class="' + (theme === t ? 'on':'') + '" data-theme="'+t+'">'+t+'</button>').join('');
      html += '<div class="section"><h2>Theme</h2><div class="theme-pick"><button class="' + (!theme ? 'on':'') + '" data-theme="">none</button>' + tBtns + '</div></div>';
    }
    if (CHART_METHODS.length) {
      const chainedNames = new Set(chain.map(c => c.name));
      const filterActive = APPLICABLE_METHODS && !showAllMethods;
      const visibleMethods = filterActive
        ? CHART_METHODS.filter(m => APPLICABLE_METHODS.has(m.name) || chainedNames.has(m.name))
        : CHART_METHODS;
      const hiddenCount = CHART_METHODS.length - visibleMethods.length;
      const sortedMethods = visibleMethods.slice().sort((a,b) => {
        const fa = FAV_METHODS.has(a.name) ? 0 : 1, fb = FAV_METHODS.has(b.name) ? 0 : 1;
        return fa - fb;
      });
      let note;
      if (!APPLICABLE_METHODS) note = '<span class="probe-note">checking what applies to this chart…</span>';
      else if (hiddenCount > 0) note = '<span class="probe-note">' + hiddenCount + ' hidden (no effect on this chart) — <a href="#" data-showall>show all ' + CHART_METHODS.length + '</a></span>';
      else if (showAllMethods && APPLICABLE_METHODS) note = '<span class="probe-note">showing all — <a href="#" data-hidenonapplicable>only applicable</a></span>';
      else note = '';
      html += '<div class="section"><h2>Chain methods <span style="color:#8a7a6d;font-size:10px;font-weight:400;text-transform:none;letter-spacing:0">click to add · ★ to favorite</span>' + note + '</h2><div class="chain-grid">';
      for (const m of sortedMethods) {
        const on = chain.find(c => c.name === m.name) ? ' on' : '';
        const fav = FAV_METHODS.has(m.name) ? ' on' : '';
        html += '<div class="mchip"><button class="' + on.trim() + '" data-method="'+m.name+'" title="'+(m.doc||m.name).replace(/"/g,'&quot;').slice(0,140)+'">.'+m.name+'</button><span class="mfav'+fav+'" data-favmethod="'+m.name+'" title="Favorite this method">★</span></div>';
      }
      html += '</div><div id="chainList"></div></div>';
    }
    if (current.kwargs && current.kwargs.length) {
      const inUse = current.kwargs.filter(k => !(k.key in kwargs));
      if (inUse.length) {
        const opts = inUse.map(c => '<option value="'+c.key+'">'+c.key+' \u00b7 '+c.kind+'</option>').join('');
        html += '<div class="section"><h2>Per-chart kwargs <span style="color:#8a7a6d;font-size:10px;font-weight:400;text-transform:none;letter-spacing:0">from sp.'+current.id+' signature</span></h2><div class="add-kw"><select id="chartKwPicker">'+opts+'</select><button id="chartKwAdd">Add</button></div></div>';
      }
    }
  } else if (current.kind === 'ml_fn') {
    html += '<div class="section"><h2>Signature</h2><div class="f"><label>' + current.id + current.signature + '</label><div class="hint">Inputs (x/y) come from your code variables. Optional kwargs go into the dict.</div></div></div>';
  } else {
    html += '<div class="section"><h2>Constructor kwargs</h2><div class="f"><label>(any keyword goes to ' + current.id + '(...))</label><div class="hint">Add kwargs below; they are passed to the constructor.</div></div></div>';
  }

  html += '<div class="section"><h2>Common kwargs</h2><div id="kwList"></div>';
  const remaining = COMMON.filter(c => !(c.key in kwargs));
  const quickKeys = ['background','font_size','border_radius','animation','tooltip','crosshair','legend','grid'];
  const quickAvail = quickKeys.filter(k => remaining.find(c => c.key === k));
  if (quickAvail.length) {
    const chips = quickAvail.map(k => '<button class="qchip" onclick="quickAdd(\\''+k+'\\')">+ '+k+'</button>').join('');
    html += '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px">'+chips+'</div>';
  }
  if (remaining.length) {
    const opts = remaining.map(c => '<option value="'+c.key+'">'+c.key+' \u00b7 '+c.kind+'</option>').join('');
    html += '<div class="add-kw"><select id="kwPicker">'+opts+'</select><input id="kwCustom" type="text" placeholder="or type name\u2026" style="flex:1;background:#1a1310;border:1px solid #45373a;color:#e6e6e6;padding:6px;border-radius:5px;font-family:Consolas,monospace;font-size:12px"><button id="kwAdd">Add</button></div>';
  } else {
    html += '<div class="add-kw"><input id="kwCustom" type="text" placeholder="custom kwarg name\u2026" style="flex:1;background:#1a1310;border:1px solid #45373a;color:#e6e6e6;padding:6px;border-radius:5px;font-family:Consolas,monospace;font-size:12px"><button id="kwAdd">Add</button></div>';
  }
  html += '</div><pre class="snippet" id="snip"></pre>';

  body.innerHTML = html;
  wrapSectionBodies();
  attachHandlers();
  renderKwList();
  renderChainList();
  updateSnippet();
  if (UI_STATE && UI_STATE.sectionCollapsed){
    const secs = body.querySelectorAll('.section');
    secs.forEach(function(sec){
      const h = sec.querySelector('h2'); if (!h) return;
      const key = (h.textContent||'').trim().split(/\\s+/)[0];
      if (UI_STATE.sectionCollapsed[key]) sec.classList.add('collapsed');
    });
  }
}

function renderChainList() {
  const div = document.getElementById('chainList');
  if (!div) return;
  if (!chain.length) { div.innerHTML = ''; return; }
  let html = '<div style="margin-top:8px">';
  chain.forEach((item, idx) => {
    const def = CHART_METHOD_MAP[item.name];
    if (!def) return;
    html += '<div class="chain-item"><div class="chain-hd"><code>.' + item.name + '(\u2026)</code><button class="x" data-chainup="'+idx+'" title="up">\u2191</button><button class="x" data-chaindn="'+idx+'" title="down">\u2193</button><button class="x" data-chainrm="'+idx+'">\u00d7</button></div>';
    if (def.doc) html += '<div class="chain-doc">' + def.doc.replace(/</g,'&lt;').slice(0,160) + '</div>';
    if (!def.no_args && (def.params && def.params.length || def.kwargs && def.kwargs.length)) {
      html += '<div class="chain-args">';
      for (const p of (def.params || [])) {
        const f = (def.kwargs || []).find(k => k.key === p) || { key:p, kind:'string' };
        const cur = (item.positional && item.positional[p] !== undefined) ? item.positional[p] : (f.default !== undefined ? f.default : '');
        html += '<label>'+p+'</label>' + chainFieldHtml(f, cur, idx, p, true);
      }
      for (const f of (def.kwargs || [])) {
        if ((def.params || []).indexOf(f.key) !== -1) continue;
        const cur = (item.kwargs && item.kwargs[f.key] !== undefined) ? item.kwargs[f.key] : (f.default !== undefined ? f.default : '');
        html += '<label>'+f.key+'</label>' + chainFieldHtml(f, cur, idx, f.key, false);
      }
      html += '</div>';
    }
    html += '</div>';
  });
  html += '</div>';
  div.innerHTML = html;
  div.querySelectorAll('[data-chainrm]').forEach(b => b.addEventListener('click', () => { chain.splice(parseInt(b.getAttribute('data-chainrm')),1); renderForm(); scheduleRender(); }));
  div.querySelectorAll('[data-chainup]').forEach(b => b.addEventListener('click', () => { const i = parseInt(b.getAttribute('data-chainup')); if (i>0) { const t = chain[i-1]; chain[i-1] = chain[i]; chain[i] = t; renderForm(); scheduleRender(); } }));
  div.querySelectorAll('[data-chaindn]').forEach(b => b.addEventListener('click', () => { const i = parseInt(b.getAttribute('data-chaindn')); if (i<chain.length-1) { const t = chain[i+1]; chain[i+1] = chain[i]; chain[i] = t; renderForm(); scheduleRender(); } }));
  div.querySelectorAll('[data-chainfld]').forEach(el => {
    el.addEventListener('input', () => {
      const idx = parseInt(el.getAttribute('data-chainidx'));
      const key = el.getAttribute('data-chainfld');
      const isPos = el.getAttribute('data-chainpos') === '1';
      const target = isPos ? (chain[idx].positional = chain[idx].positional || {}) : (chain[idx].kwargs = chain[idx].kwargs || {});
      let val = el.value;
      if (el.type === 'checkbox') val = el.checked;
      else if (el.type === 'number') val = el.value === '' ? '' : Number(el.value);
      target[key] = val;
      updateSnippet(); scheduleRender();
    });
  });
}

function chainFieldHtml(f, value, idx, key, isPos) {
  const attrs = 'data-chainfld="'+key+'" data-chainidx="'+idx+'" data-chainpos="'+(isPos?'1':'0')+'"';
  if (f.kind === 'bool') return '<input type="checkbox" '+attrs+(value===true||value==='true'?' checked':'')+'>';
  if (f.kind === 'enum') {
    const opts = (f.options||['']).map(o => '<option ' + (String(o) === String(value||'') ? 'selected':'') + '>'+o+'</option>').join('');
    return '<select '+attrs+'>'+opts+'</select>';
  }
  if (f.kind === 'color' || f.kind === 'color_str') return '<input type="text" '+attrs+' value="'+(value||'')+'" placeholder="#RRGGBB">';
  if (f.kind === 'int' || f.kind === 'float') return '<input type="number" '+attrs+' value="'+(value!==undefined&&value!==null?value:'')+'" step="'+(f.kind==='float'?'0.01':'1')+'">';
  return '<input type="text" '+attrs+' value="'+(value!==undefined&&value!==null?String(value).replace(/"/g,'&quot;'):'')+'">';
}

function attachHandlers() {
  const dt = document.getElementById('dataTitle'); if (dt) dt.addEventListener('input', e => { title = e.target.value; updateSnippet(); scheduleRender(); });
  const dl = document.getElementById('dataLabels'); if (dl) dl.addEventListener('input', e => { labels = e.target.value; updateSnippet(); scheduleRender(); });
  const dv = document.getElementById('dataValues'); if (dv) dv.addEventListener('input', e => { values = e.target.value; updateSnippet(); scheduleRender(); });
  const add = document.getElementById('kwAdd');
  if (add) add.addEventListener('click', () => {
    const cust = document.getElementById('kwCustom').value.trim();
    const sel = document.getElementById('kwPicker');
    const key = cust || (sel && sel.value);
    if (!key) return;
    if (!(key in kwargs)) {
      const f = lookupKw(key);
      kwargs[key] = f ? (f.default !== undefined ? f.default : '') : '';
    }
    renderForm(); scheduleRender();
  });
  const cAdd = document.getElementById('chartKwAdd');
  if (cAdd) cAdd.addEventListener('click', () => {
    const sel = document.getElementById('chartKwPicker');
    const key = sel && sel.value; if (!key) return;
    const f = chartKw(key);
    kwargs[key] = f ? (f.default !== undefined ? f.default : '') : '';
    renderForm(); scheduleRender();
  });
  document.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => {
    theme = b.getAttribute('data-theme') || '';
    renderForm(); scheduleRender();
  }));
  document.querySelectorAll('[data-method]').forEach(b => b.addEventListener('click', () => {
    const name = b.getAttribute('data-method');
    const def = CHART_METHOD_MAP[name]; if (!def) return;
    const positional = {};
    const kw = {};
    for (const f of (def.kwargs || [])) {
      if (f.default !== undefined && f.default !== null && f.default !== '') {
        if ((def.params || []).indexOf(f.key) !== -1) positional[f.key] = f.default;
        else kw[f.key] = f.default;
      }
    }
    chain.push({ name, positional, kwargs: kw });
    renderForm(); scheduleRender();
  }));
  document.querySelectorAll('[data-favmethod]').forEach(s => s.addEventListener('click', ev => {
    ev.stopPropagation();
    toggleFavMethod(s.getAttribute('data-favmethod'));
    renderForm();
  }));
  document.querySelectorAll('[data-showall]').forEach(s => s.addEventListener('click', ev => {
    ev.preventDefault(); ev.stopPropagation();
    showAllMethods = true;
    renderForm();
  }));
  document.querySelectorAll('[data-hidenonapplicable]').forEach(s => s.addEventListener('click', ev => {
    ev.preventDefault(); ev.stopPropagation();
    showAllMethods = false;
    renderForm();
  }));
}

function quickAdd(key) {
  if (!(key in kwargs)) {
    const f = lookupKw(key);
    kwargs[key] = f ? (f.default !== undefined ? f.default : '') : '';
  }
  renderForm(); scheduleRender();
}

function renderKwList() {
  const div = document.getElementById('kwList');
  if (!div) return;
  if (Object.keys(kwargs).length === 0) {
    div.innerHTML = '<div class="hint" style="font-size:11px;color:#8a7a6d;padding:6px">No kwargs yet. Pick one above.</div>';
    return;
  }
  let html = '';
  for (const key of Object.keys(kwargs)) {
    const f = lookupKw(key) || { key, kind: 'string' };
    html += '<div class="f"><label>' + key + ' <button class="x" data-rm="'+key+'">\u00d7</button></label>' + fieldInputHtml(f, kwargs[key]) + (f.hint ? '<div class="hint">'+f.hint+'</div>' : '') + '</div>';
  }
  div.innerHTML = html;
  div.querySelectorAll('input,select').forEach(el => {
    el.addEventListener('input', () => {
      const k = el.getAttribute('data-k'); if (!k) return;
      if (el.type === 'number') kwargs[k] = el.value === '' ? '' : Number(el.value);
      else kwargs[k] = el.value;
      if (el.type === 'color') {
        const txt = document.getElementById(el.id.replace('_c','')); if (txt) { txt.value = el.value; kwargs[k] = el.value; }
      } else if (!el.id.endsWith('_c')) {
        const c = document.getElementById(el.id + '_c'); if (c && /^#[0-9A-Fa-f]{6}$/.test(el.value)) c.value = el.value;
      }
      updateSnippet(); scheduleRender();
    });
  });
  div.querySelectorAll('.switch').forEach(s => {
    s.addEventListener('click', () => {
      const k = s.getAttribute('data-k'); if (!k) return;
      kwargs[k] = !kwargs[k]; s.classList.toggle('on', kwargs[k]);
      const span = s.parentElement.querySelector('span'); if (span) span.textContent = kwargs[k] ? 'on':'off';
      updateSnippet(); scheduleRender();
    });
  });
  div.querySelectorAll('button[data-rm]').forEach(b => {
    b.addEventListener('click', () => { delete kwargs[b.getAttribute('data-rm')]; renderForm(); scheduleRender(); });
  });
}

function updateSnippet() { const s = document.getElementById('snip'); if (s) s.textContent = buildSnippetText(); if (typeof persistChart === 'function') persistChart(); }

function scheduleRender(forceDemo) {
  if (!current) return;
  if (current.kind !== 'chart') {
    pwrap.innerHTML = '<div class="preview-msg" style="padding:14px;font-size:11px;color:#a89686;text-align:center">No preview for ML entries.</div>';
    pbytes.textContent = ''; pstatus.textContent = 'ML \u2014 no preview'; pbar.classList.remove('busy','err');
    return;
  }
  if (renderTimer) clearTimeout(renderTimer);
  pbar.classList.remove('err'); pbar.classList.add('busy');
  pstatus.textContent = 'Rendering sp.' + current.id + '\u2026';
  renderTimer = setTimeout(() => {
    const sendKwargs = Object.assign({}, kwargs);
    if (current.kind === 'chart' && current.variantKey) sendKwargs.variant = current.variantKey;
    v.postMessage({ type:'render', id: current.callId || current.id, kind: current.kind, title, labels, values, kwargs: sendKwargs, chain, theme, forceDemo: !!forceDemo });
  }, forceDemo ? 0 : 350);
}

window.addEventListener('message', ev => {
  const m = ev.data;
  if (!m) return;
  if (m.type === 'favMethods') { FAV_METHODS = new Set(m.names || []); if (current && current.kind === 'chart') renderForm(); return; }
  if (m.type === 'favSnapshot') { FAV_CHART_KEYS = new Set(m.fav_charts || []); STUDIO_FOLDERS = m.folders || []; renderList(lastListFilter); return; }
  if (m.type === 'applicableMethods') {
    if (m.id !== probingMethodsForId) return;
    APPLICABLE_METHODS = Array.isArray(m.names) ? new Set(m.names) : null;
    if (current && current.kind === 'chart' && current.id === m.id) renderForm();
    return;
  }
  if (m.type !== 'rendered') return;
  pbar.classList.remove('busy');
  if (m.error) {
    pbar.classList.add('err'); pstatus.textContent = 'Render failed'; pbytes.textContent = '';
    pwrap.innerHTML = '<div class="preview-msg" style="padding:10px;font-size:10.5px;color:#fca5a5;text-align:left;overflow:auto;height:100%"><b>No usable HTML.</b><br>' + (m.error||'').replace(/</g,'&lt;').replace(/\\n/g,'<br>') + '</div>';
    if (openBrowserBtn) openBrowserBtn.disabled = true;
    return;
  }
  pbar.classList.remove('err');
  lastRenderedHtml = m.html;
  if (openBrowserBtn) openBrowserBtn.disabled = false;
  const kb = m.bytes ? (m.bytes >= 1024 ? (m.bytes/1024).toFixed(1)+' KB' : m.bytes+' B') : '';
  pstatus.textContent = 'Live \u00b7 sp.' + (current ? (current.callId || current.id) : '');
  pbytes.textContent = kb + (m.meta && m.meta.info ? ' \u00b7 svg=' + (m.meta.info.has_svg?'y':'n') + ' rects=' + m.meta.info.rects + ' paths=' + m.meta.info.paths : '');
  const iframe = document.createElement('iframe');
  iframe.srcdoc = m.html;
  iframe.style.width = '900px';
  iframe.style.height = '600px';
  const fit = () => {
    try {
      const cw = pwrap.clientWidth || 1;
      const ch = pwrap.clientHeight || 1;
      const doc = iframe.contentDocument;
      let nw = 900, nh = 600;
      if (doc) {
        const svg = doc.querySelector('svg');
        if (svg) {
          const vb = svg.getAttribute('viewBox');
          if (vb) {
            const p = vb.split(/\s+/).map(parseFloat);
            if (p.length === 4) { nw = p[2]; nh = p[3]; }
          } else {
            nw = svg.clientWidth || svg.getBoundingClientRect().width || 900;
            nh = svg.clientHeight || svg.getBoundingClientRect().height || 600;
          }
        } else if (doc.documentElement) {
          nw = doc.documentElement.scrollWidth || 900;
          nh = doc.documentElement.scrollHeight || 600;
        }
      }
      const sx = cw / nw, sy = ch / nh;
      const s = Math.min(sx, sy, 1);
      iframe.style.width = nw + 'px';
      iframe.style.height = nh + 'px';
      iframe.style.transform = 'scale(' + s + ')';
      iframe.style.transformOrigin = '0 0';
      iframe.style.position = 'absolute';
      iframe.style.left = Math.max(0, (cw - nw * s) / 2) + 'px';
      iframe.style.top = Math.max(0, (ch - nh * s) / 2) + 'px';
    } catch (_e) { }
  };
  iframe.addEventListener('load', () => { requestAnimationFrame(() => { fit(); setTimeout(fit, 80); setTimeout(fit, 240); }); });
  if (window._spFitObs) { try { window._spFitObs.disconnect(); } catch(_e){} }
  try { const ro = new ResizeObserver(() => fit()); ro.observe(pwrap); window._spFitObs = ro; } catch (_e) { }
  pwrap.innerHTML = '';
  pwrap.appendChild(iframe);
});

resetBtn.addEventListener('click', () => { if (current) { kwargs = {}; chain = []; theme = ''; if (current.kind === 'chart') { labels = '["A","B","C","D","E"]'; values = '[10, 20, 15, 25, 18]'; } renderForm(); scheduleRender(); persistChart(); } });
function doInsert(){ if (current) { const sendKwargs = Object.assign({}, kwargs); if (current.kind === 'chart' && current.variantKey) sendKwargs.variant = current.variantKey; v.postMessage({ type:'insert', id: current.callId || current.id, kind: current.kind, title, labels, values, kwargs: sendKwargs, chain, theme }); } }
insertBtn.addEventListener('click', doInsert);
copySnipBtn.addEventListener('click', () => { if (!current) return; v.postMessage({ type:'copySnippet', code: buildSnippetText() }); copySnipBtn.textContent = 'Copied!'; setTimeout(() => { copySnipBtn.textContent = 'Copy'; }, 1200); });
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !insertBtn.disabled) { e.preventDefault(); doInsert(); } });
rerenderBtn.addEventListener('click', () => scheduleRender());
if (tryDemoBtn) tryDemoBtn.addEventListener('click', () => scheduleRender(true));
if (openBrowserBtn) openBrowserBtn.addEventListener('click', () => { if (lastRenderedHtml) v.postMessage({ type: 'openInBrowser', html: lastRenderedHtml }); });
q.addEventListener('input', () => renderList(q.value));
const newFolderBtn = document.getElementById('newFolderBtn');
if (newFolderBtn) newFolderBtn.addEventListener('click', () => v.postMessage({ type: 'createStudioFolder' }));

function persistChart(){ if (!current) return; UI_STATE.lastChart = { id: current.id, kind: current.kind, callId: current.callId||null, variantKey: current.variantKey||null }; UI_STATE.lastKwargs = kwargs; UI_STATE.lastChain = chain; UI_STATE.lastTheme = theme; UI_STATE.lastTitle = title; UI_STATE.lastLabels = labels; UI_STATE.lastValues = values; saveUI(); }

initStudioUI();
renderList('');
(function restoreLast(){
  const lc = UI_STATE.lastChart; if (!lc) return;
  const ent = CATALOG.find(e => e.id === lc.id && e.kind === lc.kind); if (!ent) return;
  select(ent);
  if (lc.callId) current.callId = lc.callId;
  if (lc.variantKey) current.variantKey = lc.variantKey;
  if (UI_STATE.lastKwargs) kwargs = Object.assign({}, UI_STATE.lastKwargs);
  if (UI_STATE.lastChain) chain = UI_STATE.lastChain.slice();
  theme = UI_STATE.lastTheme || '';
  if (UI_STATE.lastTitle) title = UI_STATE.lastTitle;
  if (UI_STATE.lastLabels) labels = UI_STATE.lastLabels;
  if (UI_STATE.lastValues) values = UI_STATE.lastValues;
  renderForm(); scheduleRender();
})();
</script>
</body></html>`;
}

Object.assign(module.exports, { openChartStudio, chartStudioHtml });
