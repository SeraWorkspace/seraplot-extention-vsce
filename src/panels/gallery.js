"use strict";

const path = require("path");
const runtimeCatalog = require("../catalog/runtime");
const vscode = require("vscode");

const insertCommands = require("../commands/insert");
const htmlUtil = require("../util/html");

async function openGallery(context) {
    const cat = await (0, runtimeCatalog.loadCatalog)(context);
    const panel = vscode.window.createWebviewPanel(
        "seraplotGallery",
        "SeraPlot Gallery",
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
        { enableScripts: true, retainContextWhenHidden: true },
    );
    try {
        panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
    } catch (_e) {}
    panel.webview.html = galleryHtml(cat);
    panel.webview.onDidReceiveMessage(async (msg) => {
        if (!msg) return;
        if (msg.type === "float") {
            panel.dispose();
            openGallery(context);
            setTimeout(() => {
                vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow").then(undefined, () => {});
            }, 250);
            return;
        }
        if (msg.type === "insert" && msg.id) {
            const entry = cat.charts.find((c) => c.id === msg.id);
            if (entry) {
                const e = msg.variant ? { ...entry, variant: msg.variant } : entry;
                await vscode.commands.executeCommand("seraplot.insertChart", e);
            }
        }
        if (msg.type === "studio") await vscode.commands.executeCommand("seraplot.chartStudio");
        if (msg.type === "insertMl" && msg.id) await insertCommands.insertMlEntry(msg.id, msg.kind, context);
    });
}

function galleryHtml(cat) {
    const groups = new Map();
    for (const c of cat.charts) {
        if (!groups.has(c.group)) groups.set(c.group, []);
        groups.get(c.group).push(c);
    }
    const sections = [];
    for (const [g, list] of groups) {
        const cards = list
            .map((c) => {
                const cv = cat.chart_variants && cat.chart_variants[c.id];
                const variantBtns =
                    cv && cv.variants.length > 0
                        ? `<div class="variants">${cv.variants.map((v) => `<button class="vbtn" onclick="insv('${c.id}','${v.key}')" title="${v.key}">${v.key[0].toUpperCase() + v.key.slice(1).replace(/_/g, " ")}</button>`).join("")}</div>`
                        : "";
                return `<div class="card"><div class="cn" onclick="ins('${c.id}')">${htmlUtil.htmlEscape(c.label)}</div><code onclick="ins('${c.id}')">sp.${c.id}(...)</code>${variantBtns}</div>`;
            })
            .join("");
        sections.push(
            `<h3>${htmlUtil.htmlEscape(g)}<span class="count">${list.length}</span></h3><div class="grid">${cards}</div>`,
        );
    }
    const mlByCat = new Map();
    for (const m of cat.ml_models) {
        if (!mlByCat.has(m.category)) mlByCat.set(m.category, []);
        mlByCat.get(m.category).push({ id: m.id, label: m.label, kind: "class" });
    }
    if (cat.ml_functions.length) {
        const arr = cat.ml_functions.map((m) => ({ id: m.id, label: m.label, kind: "function" }));
        mlByCat.set("ml_dict (one-shot)", arr);
    }
    if (cat.ml_transformers && cat.ml_transformers.length) {
        for (const t of cat.ml_transformers) {
            const key = "transformers \u00b7 " + t.category;
            if (!mlByCat.has(key)) mlByCat.set(key, []);
            mlByCat.get(key).push({ id: t.id, label: t.label, kind: "class" });
        }
    }
    for (const [c, list] of mlByCat) {
        const cards = list
            .map(
                (m) =>
                    `<div class="card ml" onclick="insml('${m.id}','${m.kind}')" title="Insert at cursor"><div class="cn">${htmlUtil.htmlEscape(m.label)}</div><code>sp.${m.id}</code></div>`,
            )
            .join("");
        sections.push(
            `<h3>ML \u00b7 ${htmlUtil.htmlEscape(c)}<span class="count">${list.length}</span></h3><div class="grid">${cards}</div>`,
        );
    }
    const total =
        cat.charts.length +
        cat.ml_models.length +
        cat.ml_functions.length +
        (cat.ml_transformers ? cat.ml_transformers.length : 0);
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{font-family:system-ui,sans-serif;background:#1d1511;color:#e6e6e6;padding:24px;margin:0}
h1{margin:0 0 4px;font-size:24px;background:linear-gradient(90deg,#d98a4a,#e6b088);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:#a89686;font-size:13px;margin-bottom:24px}
h3{margin-top:28px;margin-bottom:10px;color:#e6b088;font-weight:600;font-size:14px;letter-spacing:.5px;text-transform:uppercase;display:flex;align-items:center;gap:10px}
.count{color:#8a7a6d;font-size:11px;font-weight:400;background:#3d2f28;padding:2px 8px;border-radius:10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px}
.card{background:#2d231f;border:1px solid #45373a;border-radius:8px;padding:12px;transition:all .15s}
.card:hover{border-color:#d98a4a;background:#3a2d27}
.card.ml{border-left:3px solid #e6b088}
.cn{font-weight:600;font-size:13px;margin-bottom:4px;cursor:pointer}
.cn:hover{color:#e6b088}
code{font-family:Consolas,monospace;font-size:11px;color:#a89686;cursor:pointer;display:block;margin-bottom:6px}
.variants{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.vbtn{background:#3d2f28;border:1px solid #4a3a33;color:#a89686;border-radius:4px;padding:2px 7px;font-size:10px;cursor:pointer;font-family:inherit}
.vbtn:hover{background:#d98a4a;color:#fff;border-color:#d98a4a}
.act{display:flex;gap:8px;margin-bottom:18px}
.act button{background:linear-gradient(135deg,#d98a4a,#c97a3a);color:#fff;border:none;padding:10px 18px;border-radius:6px;cursor:pointer;font-weight:600;font-size:13px;font-family:inherit}
input{background:#2d231f;border:1px solid #45373a;color:#e6e6e6;padding:9px 14px;border-radius:6px;width:100%;box-sizing:border-box;margin-bottom:18px;font-size:13px}
</style></head><body>
<h1>SeraPlot Gallery</h1>
<div class="sub">${total} entries auto-discovered from seraplot ${htmlUtil.htmlEscape(cat.version)} \u00b7 click a chart to insert \u00b7 click variant badge to insert with variant</div>
<div class="act"><button onclick="stu()">Open Chart Studio</button><button onclick="flo()" style="background:#3d2f28">\u2b9d Float</button></div>
<input id="q" placeholder="Filter\u2026" oninput="flt()">
<div id="all">${sections.join("")}</div>
<script>
const v=acquireVsCodeApi();
function ins(id){v.postMessage({type:'insert',id})}
function insv(id,vk){v.postMessage({type:'insert',id,variant:vk})}
function flo(){v.postMessage({type:'float'})}
function stu(){v.postMessage({type:'studio'})}
function insml(id,kind){v.postMessage({type:'insertMl',id,kind})}
function flt(){
  const q=document.getElementById('q').value.toLowerCase();
  document.querySelectorAll('.card').forEach(c=>{c.style.display=c.textContent.toLowerCase().includes(q)?'':'none'});
  document.querySelectorAll('h3').forEach(h=>{const sib=h.nextElementSibling;const any=Array.from(sib.children).some(c=>c.style.display!=='none');h.style.display=any?'':'none';sib.style.display=any?'':'none'});
}
</script>
</body></html>`;
}

Object.assign(module.exports, { openGallery, galleryHtml });
