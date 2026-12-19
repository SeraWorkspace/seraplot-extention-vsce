"use strict";

const path = require("path");
const vscode = require("vscode");

const editorContext = require("../editor/context");
const colorsModule = require("../store/colors");

function openThemeStudio(context) {
    const panel = vscode.window.createWebviewPanel(
        "seraplotThemeStudio",
        "SeraPlot Theme Studio",
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
        { enableScripts: true, retainContextWhenHidden: true },
    );
    try {
        panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
    } catch (_e) {}
    const cfg = vscode.workspace.getConfiguration("seraplot");
    const palette = cfg.get("defaultPalette", ["#6366F1", "#F43F5E", "#10B981", "#F59E0B", "#8B5CF6", "#06B6D4"]);
    const bg = cfg.get("defaultBackground", "#1d1511");
    panel.webview.html = themeStudioHtml(palette, bg, colorsModule.extColors());
    panel.webview.onDidReceiveMessage(async (msg) => {
        if (msg.type === "float") {
            panel.dispose();
            openThemeStudio(context);
            setTimeout(() => {
                vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow").then(undefined, () => {});
            }, 250);
            return;
        }
        if (msg.type === "copy" && typeof msg.code === "string") {
            await vscode.env.clipboard.writeText(msg.code);
            vscode.window.showInformationMessage("SeraPlot config copied.");
        }
        if (msg.type === "insert" && typeof msg.code === "string") {
            const ed = vscode.window.activeTextEditor;
            if (!ed) {
                vscode.window.showWarningMessage("SeraPlot: open an editor.");
                return;
            }
            const ctx = editorContext.scanContext(ed.document);
            await editorContext.ensureImport(ed, ctx);
            const pos = ed.selection.active;
            await ed.edit((eb) =>
                eb.insert(
                    new vscode.Position(pos.line, ed.document.lineAt(pos.line).text.length),
                    "\n" + msg.code + "\n",
                ),
            );
        }
        if (msg.type === "saveDefaults" && msg.palette && msg.bg) {
            await vscode.workspace
                .getConfiguration("seraplot")
                .update("defaultPalette", msg.palette, vscode.ConfigurationTarget.Global);
            await vscode.workspace
                .getConfiguration("seraplot")
                .update("defaultBackground", msg.bg, vscode.ConfigurationTarget.Global);
            vscode.window.showInformationMessage("SeraPlot defaults saved.");
        }
        if (msg.type === "saveExtColors" && msg.colors) {
            colorsModule.setExtColors(msg.colors);
            vscode.window.showInformationMessage("SeraPlot: extension colors saved — persists across updates.");
        }
        if (msg.type === "resetExtColors") {
            colorsModule.resetExtColors();
            panel.webview.html = themeStudioHtml(palette, bg, colorsModule.extColors());
            vscode.window.showInformationMessage("SeraPlot: extension colors reset to default.");
        }
    });
}

function themeStudioHtml(initialPalette, initialBg, extColorsInit) {
    const palJson = JSON.stringify(initialPalette);
    const ext = extColorsInit || colorsModule.DEFAULT_EXT_COLORS;
    const extJson = JSON.stringify(ext);
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{font-family:system-ui,sans-serif;background:#1d1511;color:#e6e6e6;padding:24px;margin:0;max-width:1100px}
h1{margin:0 0 4px;font-size:24px;background:linear-gradient(90deg,#d98a4a,#e6b088);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:#a89686;font-size:13px;margin-bottom:24px}
.layout{display:grid;grid-template-columns:1fr 360px;gap:20px}
.panel{background:#2d231f;border:1px solid #45373a;border-radius:10px;padding:18px}
h2{margin:0 0 14px;font-size:13px;text-transform:uppercase;letter-spacing:.5px;color:#e6b088}
.row{display:flex;gap:10px;align-items:center;margin-bottom:10px}
.row label{flex:1;font-size:13px;color:#d4c7b8}
.row input[type=text],.row input[type=number]{background:#1d1511;border:1px solid #45373a;color:#e6e6e6;padding:6px 10px;border-radius:5px;font-family:Consolas,monospace;font-size:12px;width:120px}
.row input[type=color]{width:40px;height:32px;border:none;background:none;cursor:pointer;padding:0}
.palette{display:flex;gap:6px;margin:10px 0;flex-wrap:wrap}
.swatch{position:relative;width:42px;height:42px;border-radius:8px;border:2px solid #45373a;cursor:pointer}
.swatch input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.add,.del{width:42px;height:42px;border-radius:8px;border:1px dashed #45373a;background:transparent;color:#8a7a6d;cursor:pointer;font-size:18px}
.preview{display:flex;gap:4px;margin:14px 0;height:100px;border-radius:8px;padding:8px}
.preview .bar{flex:1;border-radius:4px}
button.primary{background:linear-gradient(135deg,#d98a4a,#c97a3a);color:#fff;border:none;padding:10px 18px;border-radius:6px;cursor:pointer;font-weight:600;margin-right:8px}
button.ghost{background:#352a24;color:#e6e6e6;border:1px solid #45373a;padding:9px 16px;border-radius:6px;cursor:pointer}
pre{background:#1a1310;border:1px solid #45373a;padding:14px;border-radius:8px;font-family:Consolas,monospace;font-size:12px;line-height:1.5;color:#a5d6a7;white-space:pre-wrap}
.hsub{font-size:10.5px;font-weight:400;text-transform:none;letter-spacing:0;color:#8a7a6d;display:block;margin-top:2px}
.extgrid{display:grid;grid-template-columns:1fr 240px;gap:24px;align-items:start}
.extgroup{margin-bottom:16px}
.extgroup:last-child{margin-bottom:0}
.extgroup-h{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#8a7a6d;margin-bottom:8px}
.extrow{display:flex;align-items:center;gap:10px;margin-bottom:7px}
.extrow label{flex:1;font-size:12.5px;color:#d4c7b8}
.extrow .exthint{display:block;font-size:10px;color:#6b5d50;margin-top:1px}
.extrow input[type=color]{width:34px;height:28px;border:none;background:none;cursor:pointer;padding:0;border-radius:4px}
.extmock{position:sticky;top:0;border-radius:10px;padding:14px;border:1px solid #45373a;transition:background .15s,border-color .15s}
.extmock-title{font-size:12px;font-weight:800;margin-bottom:3px;letter-spacing:.2px;transition:color .15s}
.extmock-sub{font-size:9.5px;margin-bottom:10px;transition:color .15s}
.extmock-card{display:flex;align-items:center;gap:7px;padding:7px 9px;border-radius:7px;margin-bottom:10px;transition:background .15s,border-color .15s;border:1px solid transparent}
.extmock-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;transition:background .15s}
.extmock-card span{font-size:10px;transition:color .15s}
.extmock-lbl{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;margin:10px 0 6px;transition:color .15s}
.extmock-lbl:first-of-type{margin-top:0}
.extmock-row{padding:7px 9px;border-radius:6px;font-size:10.5px;margin-bottom:5px;transition:background .15s,color .15s,border-color .15s;border:1px solid transparent}
.extmock-hint{font-size:9.5px;margin-top:8px;padding:6px 8px;border-radius:6px;line-height:1.4;transition:background .15s,color .15s,border-color .15s;border-left:2px solid transparent}
</style></head><body>
<h1 style="display:inline-block">SeraPlot Theme Studio</h1>
<button id="floatBtn" class="ghost" style="float:right;margin-top:4px">⮝ Float</button>
<div class="sub">Tune your palette and global config, copy or insert into your file.</div>
<div class="layout">
<div class="panel">
  <h2>Background</h2>
  <div class="row"><input type="color" id="bg" value="${initialBg}"><input type="text" id="bgHex" value="${initialBg}"></div>
  <h2>Palette</h2>
  <div class="palette" id="palette"></div>
  <div class="preview" id="preview"></div>
</div>
<div class="panel">
  <h2>Output</h2>
  <pre id="out"></pre>
  <div style="margin-top:14px"><button class="primary" id="copy">Copy</button><button class="ghost" id="insert">Insert at cursor</button><button class="ghost" id="save" style="float:right">Save defaults</button></div>
</div>
</div>
<div class="panel" style="margin-top:20px">
  <h2>Extension Appearance<span class="hsub">Every color used by the Home sidebar, Chart Studio's chart list and the Live Preview toolbar — saved forever, survives extension updates. The preview on the right updates live.</span></h2>
  <div class="extgrid">
    <div>
      <div class="extgroup">
        <div class="extgroup-h">Sidebar &amp; panels</div>
        <div class="extrow"><label>Background<span class="exthint">Behind everything in the Home sidebar</span></label><input type="color" id="ext_bg" value="${ext.bg}"></div>
        <div class="extrow"><label>Panel / card background<span class="exthint">The detected-language card, Chart Studio panels</span></label><input type="color" id="ext_surface" value="${ext.surface}"></div>
        <div class="extrow"><label>Panel / card border<span class="exthint">Outline around cards and buttons</span></label><input type="color" id="ext_border" value="${ext.border}"></div>
        <div class="extrow"><label>Dashed border<span class="exthint">"+ New section" / "+ New folder" outlines</span></label><input type="color" id="ext_borderHi" value="${ext.borderHi}"></div>
      </div>
      <div class="extgroup">
        <div class="extgroup-h">Buttons</div>
        <div class="extrow"><label>Button background<span class="exthint">Every regular (non-primary) button</span></label><input type="color" id="ext_surface2" value="${ext.surface2}"></div>
        <div class="extrow"><label>Button hover background<span class="exthint">While hovering a button</span></label><input type="color" id="ext_surfaceHover" value="${ext.surfaceHover}"></div>
        <div class="extrow"><label>Primary button — start<span class="exthint">"Open Live Preview" gradient start</span></label><input type="color" id="ext_accentOn" value="${ext.accentOn}"></div>
        <div class="extrow"><label>Primary button — end<span class="exthint">"Open Live Preview" gradient end</span></label><input type="color" id="ext_accent2" value="${ext.accent2}"></div>
      </div>
      <div class="extgroup">
        <div class="extgroup-h">Accent &amp; text</div>
        <div class="extrow"><label>Accent<span class="exthint">Section labels, hover borders, links, hints</span></label><input type="color" id="ext_accent" value="${ext.accent}"></div>
        <div class="extrow"><label>Text<span class="exthint">Titles and button labels</span></label><input type="color" id="ext_text" value="${ext.text}"></div>
        <div class="extrow"><label>Muted text<span class="exthint">Subtitles, hints, descriptions</span></label><input type="color" id="ext_textMuted" value="${ext.textMuted}"></div>
      </div>
    </div>
    <div class="extmock" id="extmock">
      <div class="extmock-title" id="extmockTitle">SeraPlot</div>
      <div class="extmock-sub" id="extmockSub">Rust-native charts</div>
      <div class="extmock-card" id="extmockCard"><span class="extmock-dot" id="extmockDot"></span><span id="extmockCardTxt">Detected <b>Python</b></span></div>
      <div class="extmock-lbl" id="extmockLbl1">Live preview</div>
      <div class="extmock-row" id="extmockPrimary">Open Live Preview</div>
      <div class="extmock-row" id="extmockPlain">Refresh Preview</div>
      <div class="extmock-row" id="extmockHoverRow">Chart Studio <span style="float:right;opacity:.6">hover →</span></div>
      <div class="extmock-hint" id="extmockHint">Drag buttons to reorder — saved forever.</div>
    </div>
  </div>
  <div style="margin-top:14px"><button class="primary" id="extSave">Save &amp; Apply</button><button class="ghost" id="extReset">Reset to default</button></div>
</div>
<script>
const vscode = acquireVsCodeApi();
const palette = ${palJson};
const palDiv = document.getElementById('palette');
const preview = document.getElementById('preview');
const out = document.getElementById('out');
const bg = document.getElementById('bg');
const bgHex = document.getElementById('bgHex');
function paletteUI(){
  palDiv.innerHTML='';
  palette.forEach((c,i)=>{
    const w = document.createElement('div'); w.className='swatch'; w.style.background = c;
    const inp = document.createElement('input'); inp.type='color'; inp.value=c;
    inp.oninput = ()=>{ palette[i]=inp.value; w.style.background=inp.value; render(); };
    w.appendChild(inp); palDiv.appendChild(w);
  });
  if (palette.length > 1) { const del = document.createElement('button'); del.className='del'; del.textContent='-';
    del.onclick = ()=>{ palette.pop(); paletteUI(); render(); }; palDiv.appendChild(del); }
  if (palette.length < 12) { const add = document.createElement('button'); add.className='add'; add.textContent='+';
    add.onclick = ()=>{ palette.push('#888888'); paletteUI(); render(); }; palDiv.appendChild(add); }
}
function render(){
  preview.innerHTML=''; preview.style.background = bg.value;
  palette.forEach(c => { const b = document.createElement('div'); b.className='bar'; b.style.background=c; preview.appendChild(b); });
  bgHex.value = bg.value;
  const hex = palette.map(c=>'0x'+c.replace(/^#/,'').toUpperCase()).join(', ');
  out.textContent = 'sp.config(\\n    background=' + JSON.stringify(bg.value) + ',\\n    palette=[' + hex + '],\\n)';
}
bg.oninput = render;
bgHex.oninput = ()=>{ if(/^#[0-9a-f]{6}$/i.test(bgHex.value)){ bg.value=bgHex.value; render(); } };
document.getElementById('copy').onclick = ()=> vscode.postMessage({type:'copy', code: out.textContent});
document.getElementById('insert').onclick = ()=> vscode.postMessage({type:'insert', code: out.textContent});
document.getElementById('save').onclick = ()=> vscode.postMessage({type:'saveDefaults', palette, bg: bg.value});
paletteUI(); render();

const extColors = ${extJson};
const extFields = ['bg','surface','surface2','surfaceHover','border','borderHi','accent','accentOn','accent2','text','textMuted'];
const extInputs = {};
extFields.forEach(k => { const el = document.getElementById('ext_'+k); if (el) extInputs[k] = el; });
const extmock = document.getElementById('extmock');
const extmockTitle = document.getElementById('extmockTitle');
const extmockSub = document.getElementById('extmockSub');
const extmockCard = document.getElementById('extmockCard');
const extmockDot = document.getElementById('extmockDot');
const extmockCardTxt = document.getElementById('extmockCardTxt');
const extmockLbl1 = document.getElementById('extmockLbl1');
const extmockPrimary = document.getElementById('extmockPrimary');
const extmockPlain = document.getElementById('extmockPlain');
const extmockHoverRow = document.getElementById('extmockHoverRow');
const extmockHint = document.getElementById('extmockHint');
function renderExtMock(){
  extmock.style.background = extColors.bg;
  extmock.style.borderColor = extColors.border;
  extmockTitle.style.color = extColors.text;
  extmockSub.style.color = extColors.textMuted;
  extmockCard.style.background = extColors.surface;
  extmockCard.style.borderColor = extColors.border;
  extmockDot.style.background = extColors.accent;
  extmockCardTxt.style.color = extColors.textMuted;
  extmockLbl1.style.color = extColors.accent;
  extmockPrimary.style.background = 'linear-gradient(135deg,' + extColors.accentOn + ',' + extColors.accent2 + ')';
  extmockPrimary.style.color = '#fff';
  extmockPlain.style.background = extColors.surface2;
  extmockPlain.style.color = extColors.text;
  extmockPlain.style.borderColor = extColors.border;
  extmockHoverRow.style.background = extColors.surfaceHover;
  extmockHoverRow.style.color = extColors.text;
  extmockHoverRow.style.borderColor = extColors.accent;
  extmockHint.style.background = extColors.surface;
  extmockHint.style.color = extColors.textMuted;
  extmockHint.style.borderLeftColor = extColors.accent;
}
Object.keys(extInputs).forEach(k => { extInputs[k].oninput = () => { extColors[k] = extInputs[k].value; renderExtMock(); }; });
document.getElementById('extSave').onclick = () => vscode.postMessage({type:'saveExtColors', colors: extColors});
document.getElementById('extReset').onclick = () => vscode.postMessage({type:'resetExtColors'});
const floatBtnTS = document.getElementById('floatBtn');
if (floatBtnTS) floatBtnTS.onclick = () => vscode.postMessage({type:'float'});
renderExtMock();
</script>
</body></html>`;
}

Object.assign(module.exports, { openThemeStudio, themeStudioHtml });
