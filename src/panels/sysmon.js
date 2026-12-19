"use strict";

const cp = require("child_process");
const path = require("path");
const vscode = require("vscode");

const htmlUtil = require("../util/html");

function sysmonFetchHtml(python) {
    return new Promise((resolve) => {
        const script = "import seraplot as sp; chart = sp.sysmon(); print(chart.html)";
        cp.exec(`"${python}" -c "${script}"`, { timeout: 25000 }, (e, stdout, stderr) => {
            if (e || !stdout.trim()) {
                resolve({ html: "", err: (stderr || e?.message || "No output").slice(0, 900) });
            } else {
                resolve({ html: stdout.trim() });
            }
        });
    });
}

function sysmonShellHtml(inner) {
    const esc = inner.replace(/`/g, "\\`").replace(/\$/g, "\\$");
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>*{box-sizing:border-box;margin:0;padding:0}html,body{height:100%;background:#1a1310;font-family:system-ui,Arial,sans-serif}
#toolbar{display:flex;align-items:center;gap:10px;padding:8px 14px;background:#1d1511;border-bottom:1px solid #3d2f28}
#toolbar span{color:#a89686;font-size:12px;font-weight:600;letter-spacing:.04em;flex:1}
button{background:#3d2f28;color:#e8ded2;border:1px solid #4a3a33;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;display:flex;align-items:center;gap:5px}
button:hover{background:#4a3a33}
button.active{background:#d98a4a;border-color:#d98a4a;color:#fff}
#frame{width:100%;height:calc(100vh - 41px);border:none;display:block}
#loading{position:absolute;inset:0;top:41px;display:flex;align-items:center;justify-content:center;background:#1a1310;color:#6b5d50;font-size:14px;pointer-events:none;transition:opacity .3s}
</style></head>
<body>
<div id="toolbar">
  <span>&#x1F4BB; System Monitor</span>
  <button id="btnRefresh" onclick="refresh()">&#x21BB; Refresh</button>
</div>
<div id="loading">Loading system data...</div>
<iframe id="frame" srcdoc="" frameborder="0" sandbox="allow-scripts"></iframe>
<script>
const vscode = acquireVsCodeApi();
const frame = document.getElementById('frame');
const loading = document.getElementById('loading');
let html = \`${esc}\`;
function show(h) {
  frame.srcdoc = h;
  loading.style.opacity = '0';
  setTimeout(() => { loading.style.display = 'none'; }, 350);
}
function refresh() {
  loading.style.display = 'flex';
  loading.style.opacity = '1';
  loading.textContent = 'Refreshing...';
  vscode.postMessage({ type: 'refresh' });
}
show(html);
window.addEventListener('message', ev => {
  if (ev.data && ev.data.type === 'update') show(ev.data.html);
  if (ev.data && ev.data.type === 'error') {
    loading.style.display = 'flex';
    loading.style.opacity = '1';
    loading.textContent = 'Error: ' + ev.data.msg;
  }
});
</script>
</body></html>`;
}

function sysmonErrorHtml(msg) {
    return `<!DOCTYPE html><html><body style="background:#1d1511;color:#f87171;font-family:system-ui;padding:24px">
<h3 style="margin-bottom:10px">SeraPlot sysmon failed</h3>
<pre style="font-size:12px;color:#fca5a5;white-space:pre-wrap">${htmlUtil.htmlEscape(msg)}</pre>
<p style="color:#a89686;font-size:12px;margin-top:14px">Requires seraplot &ge; 2.4.48. Check your Python path in Settings.</p>
</body></html>`;
}

function openSysmon(context) {
    const panel = vscode.window.createWebviewPanel(
        "seraplotSysmon",
        "System Monitor",
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
        { enableScripts: true, retainContextWhenHidden: true },
    );
    try {
        panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
    } catch (_e) {}
    const python = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
    panel.webview.html = sysmonShellHtml("Loading...");
    sysmonFetchHtml(python).then((res) => {
        if (!res.err && res.html) {
            panel.webview.html = sysmonShellHtml(res.html);
        } else {
            panel.webview.html = sysmonErrorHtml(res.err ?? "unknown error");
        }
    });
    panel.webview.onDidReceiveMessage((msg) => {
        if (msg?.type === "refresh") {
            sysmonFetchHtml(python).then((res) => {
                if (!res.err && res.html) {
                    panel.webview.postMessage({ type: "update", html: res.html });
                } else {
                    panel.webview.postMessage({ type: "error", msg: res.err ?? "unknown error" });
                }
            });
        }
    });
}

Object.assign(module.exports, { sysmonFetchHtml, sysmonShellHtml, sysmonErrorHtml, openSysmon });
