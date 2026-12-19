"use strict";

const path = require("path");
const vscode = require("vscode");

const state = require("../state");

const METHOD_GROUPS = [
    {
        group: "Interactivity",
        methods: [
            { id: "zoom", label: "Zoom", code: ".zoom()" },
            { id: "crosshair", label: "Crosshair", code: ".crosshair()" },
            { id: "export_button", label: "Export Button", code: ".export_button()" },
        ],
    },
    {
        group: "Visual",
        methods: [
            { id: "animate", label: "Animate", code: ".animate()" },
            { id: "responsive", label: "Responsive", code: ".responsive()" },
            { id: "no_axes", label: "No Axes", code: ".no_axes()" },
            { id: "no_title", label: "No Title", code: ".no_title()" },
            { id: "no_legend", label: "No Legend", code: ".no_legend()" },
            { id: "show_grid", label: "Show Grid", code: ".show_grid()" },
            { id: "text_auto", label: "Text Auto", code: ".text_auto(True)" },
            { id: "csp_safe", label: "CSP Safe", code: ".csp_safe()" },
        ],
    },
    {
        group: "Layout",
        methods: [
            { id: "flip", label: "Flip / Horizontal", code: ".flip()" },
            { id: "rotate_90", label: "Rotate 90°", code: ".rotate(90)" },
            { id: "sort_desc", label: "Sort Desc", code: ".sort_by('desc')" },
            { id: "sort_asc", label: "Sort Asc", code: ".sort_by('asc')" },
            { id: "legend_right", label: "Legend Right", code: ".legend('right')" },
            { id: "legend_bottom", label: "Legend Bottom", code: ".legend('bottom')" },
            { id: "legend_none", label: "Legend None", code: ".legend('none')" },
        ],
    },
    {
        group: "Style",
        methods: [
            { id: "border_radius", label: "Border Radius", code: ".border_radius(12)" },
            { id: "corner_bars", label: "Corner Bars", code: ".corner_radius_bars(6)" },
            { id: "bar_gap", label: "Bar Gap 0.3", code: ".bar_gap(0.3)" },
            { id: "opacity_80", label: "Opacity 80%", code: ".set_opacity(0.8)" },
            { id: "downsample", label: "Downsample", code: ".downsample(2000)" },
        ],
    },
];

function methodToggleHtml() {
    const groupsJson = JSON.stringify(METHOD_GROUPS);
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#1a1310;color:#e8ded2;font-family:system-ui,Arial,sans-serif;height:100%;overflow:auto}
#header{padding:14px 16px 10px;border-bottom:1px solid #3d2f28}
#header h1{font-size:15px;font-weight:700;color:#faf7f2;margin-bottom:3px}
#header p{font-size:11px;color:#8a7a6d}
.group{padding:10px 14px 0}
.glabel{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#6b5d50;margin-bottom:8px}
.methods{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.toggle{display:flex;align-items:center;gap:7px;background:#1d1511;border:1px solid #3d2f28;border-radius:7px;padding:5px 10px;cursor:pointer;user-select:none;font-size:12px;color:#a89686;transition:all .15s}
.toggle:hover{border-color:#4a3a33;color:#e8ded2}
.toggle.on{background:#2d1f16;border-color:#d98a4a;color:#e6b088}
.toggle .dot{width:8px;height:8px;border-radius:50%;background:#3d2f28;transition:background .15s;flex-shrink:0}
.toggle.on .dot{background:#d98a4a}
#footer{position:sticky;bottom:0;background:#1d1511;border-top:1px solid #3d2f28;padding:10px 14px;display:flex;gap:8px;align-items:center}
#preview{flex:1;font-family:Consolas,monospace;font-size:11px;color:#a5d6a7;white-space:pre-wrap;word-break:break-all;min-height:32px;background:#1a1310;border:1px solid #3d2f28;border-radius:6px;padding:7px 10px;max-height:80px;overflow:auto}
button{background:#d98a4a;color:#fff;border:none;border-radius:6px;padding:7px 14px;font-size:12px;cursor:pointer;font-weight:600;flex-shrink:0}
button:hover{background:#d98a4a}
button.ghost{background:#3d2f28;color:#a89686;border:1px solid #4a3a33}
button.ghost:hover{background:#4a3a33;color:#e8ded2}
#varname{background:#1d1511;border:1px solid #4a3a33;color:#e8ded2;padding:5px 8px;border-radius:5px;font-size:12px;font-family:Consolas,monospace;width:100px}
</style>
</head><body>
<div id="header">
  <h1>&#x26A1; Method Toggle</h1>
  <p>Toggle methods ON/OFF then insert the chain at cursor</p>
</div>
<div id="groups"></div>
<div id="footer">
  <input id="varname" type="text" value="chart" placeholder="var name">
  <div id="preview"></div>
  <button class="ghost" onclick="clearAll()">Clear</button>
  <button onclick="insert()">Insert</button>
</div>
<script>
const vscode = acquireVsCodeApi();
const GROUPS = ${groupsJson};
const active = new Set();
function build() {
  const c = document.getElementById('groups');
  c.innerHTML = '';
  GROUPS.forEach(g => {
    const d = document.createElement('div'); d.className = 'group';
    const lbl = document.createElement('div'); lbl.className = 'glabel'; lbl.textContent = g.group; d.appendChild(lbl);
    const row = document.createElement('div'); row.className = 'methods';
    g.methods.forEach(m => {
      const el = document.createElement('div'); el.className = 'toggle' + (active.has(m.id) ? ' on' : '');
      el.innerHTML = '<span class="dot"></span>' + m.label;
      el.onclick = () => { if (active.has(m.id)) active.delete(m.id); else active.add(m.id); refresh(); };
      row.appendChild(el);
    });
    d.appendChild(row); c.appendChild(d);
  });
}
function getChain() {
  const v = document.getElementById('varname').value.trim() || 'chart';
  const all = GROUPS.flatMap(g => g.methods);
  const parts = all.filter(m => active.has(m.id)).map(m => m.code);
  if (!parts.length) return v;
  return v + parts.join('');
}
function refresh() { build(); document.getElementById('preview').textContent = getChain(); }
function clearAll() { active.clear(); refresh(); }
function insert() { vscode.postMessage({ type: 'insert', code: getChain() }); }
document.getElementById('varname').addEventListener('input', () => { document.getElementById('preview').textContent = getChain(); });
build();
</script>
</body></html>`;
}

function openMethodToggle(context) {
    const panel = vscode.window.createWebviewPanel("seraplotMethodToggle", "Method Toggle", vscode.ViewColumn.Beside, {
        enableScripts: true,
        retainContextWhenHidden: true,
    });
    try {
        panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
    } catch (_e) {}
    panel.webview.html = methodToggleHtml();
    panel.webview.onDidReceiveMessage(async (msg) => {
        if (msg?.type !== "insert" || typeof msg.code !== "string") return;
        const ed = state.lastPyEditor ?? vscode.window.activeTextEditor;
        if (!ed) {
            vscode.window.showWarningMessage("SeraPlot: open a Python file first.");
            return;
        }
        const pos = ed.selection.active;
        const line = ed.document.lineAt(pos.line).text;
        await ed.edit((eb) => eb.insert(new vscode.Position(pos.line, line.length), "\n" + msg.code));
        await vscode.window.showTextDocument(ed.document, { viewColumn: ed.viewColumn, preserveFocus: true });
        vscode.window.setStatusBarMessage("SeraPlot: inserted " + msg.code.split(".").length + " method(s)", 2500);
    });
}

Object.assign(module.exports, { METHOD_GROUPS, methodToggleHtml, openMethodToggle });
