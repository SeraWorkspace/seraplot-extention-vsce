"use strict";

const runtimeCatalog = require("../catalog/runtime");
const vscode = require("vscode");

const homeLayoutModule = require("../store/homeLayout");
const cssModule = require("../ui/css");
const icons = require("../ui/icons");
const htmlUtil = require("../util/html");
const lang = require("../util/lang");

class HomeProvider {
    constructor(ctx) {
        this.ctx = ctx;
    }
    resolveWebviewView(view) {
        this._view = view;
        view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.file(this.ctx.extensionPath)] };
        view.webview.html = this.html(view.webview);
        view.webview.onDidReceiveMessage(async (msg) => {
            if (!msg) return;
            if (msg.cmd) {
                vscode.commands.executeCommand(msg.cmd);
                return;
            }
            if (msg.type === "saveLayout" && Array.isArray(msg.layout)) {
                homeLayoutModule.setHomeLayout(msg.layout);
                return;
            }
            if (msg.type === "deleteSection" && msg.id) {
                homeLayoutModule.deleteHomeSection(msg.id);
                return;
            }
            if (msg.type === "renameSection" && msg.id) {
                const layout = homeLayoutModule.homeLayout();
                const sec = layout.find((s) => s.id === msg.id);
                const name = await vscode.window.showInputBox({
                    prompt: "Rename section",
                    value: sec ? sec.label : "",
                });
                if (name && name.trim()) homeLayoutModule.renameHomeSection(msg.id, name.trim());
                return;
            }
            if (msg.type === "createSection") {
                const name = await vscode.window.showInputBox({
                    prompt: "New section name",
                    placeHolder: "My shortcuts",
                });
                if (name && name.trim()) homeLayoutModule.createHomeSection(name.trim());
                return;
            }
        });
        view.onDidDispose(() => {
            this._view = undefined;
        });
        const cat = (0, runtimeCatalog.getCachedCatalog)(this.ctx);
        if (cat) this.setVersion(cat.version, cat.charts.length);
    }
    setVersion(version, chartCount) {
        if (this._view) this._view.webview.postMessage({ type: "version", version, chartCount });
    }
    setLang(langId) {
        if (this._view)
            this._view.webview.postMessage({
                type: "lang",
                ok: lang.isSupportedLang(langId),
                label: lang.langLabel(langId),
            });
    }
    refreshColors() {
        if (this._view) this._view.webview.html = this.html(this._view.webview);
    }
    html(webview) {
        const nonce = htmlUtil.makeNonce();
        const csp = `default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data: https:;`;
        const ed = vscode.window.activeTextEditor;
        const curLang = ed ? ed.document.languageId : null;
        const langOk = lang.isSupportedLang(curLang);
        return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<style>
${cssModule.spSharedCss()}
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,"Segoe UI",sans-serif;font-size:12px;color:var(--sp-text);background:var(--sp-bg)}
.title{display:flex;align-items:center;gap:7px;margin:0 0 4px}
.title span.name{font-size:13px;font-weight:800;letter-spacing:.2px}
.ver{font-size:10px;font-weight:700;background:linear-gradient(90deg,var(--sp-accent-on),var(--sp-important));-webkit-background-clip:text;background-clip:text;color:transparent;display:none}
.tagline{font-size:10.5px;color:var(--sp-text-muted);margin:0 0 12px;letter-spacing:.02em}
.langcard{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;border:1px solid var(--sp-border);background:var(--sp-surface);margin-bottom:14px}
.langcard .ldot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.langcard .ldot.ok{background:var(--sp-ok);box-shadow:0 0 6px var(--sp-ok)}
.langcard .ldot.no{background:var(--sp-text-muted)}
.langcard .ltxt{font-size:11px;color:var(--sp-text-muted);line-height:1.4}
.langcard .ltxt b{color:var(--sp-text);font-weight:700}
.section{margin-bottom:2px}
.lbl{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:9.5px;text-transform:uppercase;letter-spacing:.14em;color:var(--sp-important);margin:14px 0 6px;font-weight:700}
.section:first-of-type .lbl{margin-top:0}
.lbl svg{opacity:.7}
.lbl .lbl-main{display:flex;align-items:center;gap:6px}
.lbl .lbl-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.lbl .secedit,.lbl .secdel{cursor:pointer;opacity:.4;text-transform:none;letter-spacing:0;font-weight:400;display:flex;align-items:center}
.lbl .secedit{opacity:.35}
.lbl .secedit:hover{opacity:1;color:var(--sp-accent)}
.lbl .secdel{font-size:13px;padding:0 1px}
.lbl .secdel:hover{opacity:1;color:var(--sp-danger)}
.btnlist{min-height:4px;border-radius:7px;transition:outline-color .15s}
.btnlist.dragover{outline:1px dashed var(--sp-accent);outline-offset:2px}
.btn{display:flex;align-items:center;gap:7px;width:100%;padding:7px 10px;margin-bottom:4px;background:var(--sp-surface-2);color:var(--sp-text);border:1px solid var(--sp-border);border-radius:7px;cursor:pointer;font-size:12px;text-align:left;font-family:inherit;transition:border-color .15s,background .15s,transform .1s,opacity .15s ease,box-shadow .15s ease}
.btn svg{flex-shrink:0;opacity:.75}
.btn:hover{background:var(--sp-surface-hover);border-color:var(--sp-accent)}
.btn:active{transform:scale(.98)}
.btn.dragging{opacity:.35;transform:scale(.97)}
.btn .drag-handle{cursor:grab;opacity:.3;flex-shrink:0;font-size:10px;letter-spacing:-1px;line-height:1}
.btn .drag-handle:hover{opacity:.7}
.btn .btn-label{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.btn.primary{background:linear-gradient(135deg,var(--sp-accent-on),var(--sp-accent-2));color:#fff;border:1px solid transparent;font-weight:600;box-shadow:0 2px 10px -2px rgba(99,102,241,.45)}
.btn.primary svg{opacity:1}
.btn.primary:hover{filter:brightness(1.1)}
.addsection{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:7px 10px;margin:12px 0 4px;background:transparent;color:var(--sp-text-muted);border:1px dashed var(--sp-border-hi);border-radius:7px;cursor:pointer;font-size:11px;text-align:center;font-family:inherit;transition:color .15s ease,border-color .15s ease,background .15s ease}
.addsection:hover{background:rgba(255,255,255,.03)}
.addsection:hover{color:var(--sp-text);border-color:var(--sp-accent)}
.hint{font-size:11px;color:var(--sp-text-muted);margin-top:12px;line-height:1.5;padding:8px 10px;border-radius:7px;background:rgba(99,102,241,.08);border-left:2px solid var(--sp-accent)}
</style></head><body>
<div class="title"><span class="sp-dot sp-dot-lg"></span><span class="name">SeraPlot</span><span class="ver" id="ver"></span></div>
<div class="tagline">Rust-native charts \u2014 Python, C#, JS/TS</div>
<div class="langcard" id="langcard">
  <span class="ldot ${langOk ? "ok" : "no"}"></span>
  <span class="ltxt" id="langtxt">${langOk ? `Detected <b>${htmlUtil.htmlEscape(lang.langLabel(curLang))}</b> \u2014 live preview ready` : "Open a Python, C#, JS or TS file to enable live preview"}</span>
</div>
${(() => {
    const layout = homeLayoutModule.homeLayout();
    return layout
        .map((sec) => {
            const btnsHtml = sec.items
                .map((bid) => {
                    const b = homeLayoutModule.HOME_BUTTONS[bid];
                    if (!b) return "";
                    const primaryCls = b.primary ? " primary" : "";
                    const iconSvg = icons.ICON_MAP[b.icon] || "";
                    return `<button class="btn${primaryCls}" draggable="true" data-btnid="${bid}" data-cmd="${b.cmd}"><span class="drag-handle">\u22ee\u22ee</span>${iconSvg}<span class="btn-label">${htmlUtil.htmlEscape(b.label)}</span></button>`;
                })
                .join("\n");
            const renameBtn = `<span class="secedit" data-renamesec="${sec.id}" title="Rename section">${icons.icon('<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>', 11)}</span>`;
            const delBtn =
                layout.length > 1
                    ? `<span class="secdel" data-delsec="${sec.id}" title="Delete section">\u00d7</span>`
                    : "";
            return `<div class="section" data-section-id="${sec.id}" data-label="${htmlUtil.htmlEscape(sec.label)}" data-icon="${sec.icon}" data-custom="${sec.custom ? "1" : "0"}">
<div class="lbl"><span class="lbl-main">${icons.ICON_MAP[sec.icon] || icons.ICON_GRID} ${htmlUtil.htmlEscape(sec.label)}</span><span class="lbl-actions">${renameBtn}${delBtn}</span></div>
<div class="btnlist" data-section-id="${sec.id}">${btnsHtml}</div>
</div>`;
        })
        .join("\n");
})()}
<button class="addsection" id="addSection">+ New section\u2026</button>
<script nonce="${nonce}">
(function(){
  const v = acquireVsCodeApi();
  document.querySelectorAll('button[data-cmd]').forEach(function(b){
    b.addEventListener('click', function(){ v.postMessage({cmd: b.getAttribute('data-cmd')}); });
  });
  let dragEl = null;
  function getDragAfterElement(container, y){
    const els = Array.prototype.slice.call(container.querySelectorAll('.btn:not(.dragging)'));
    let closest = null, closestOffset = -Infinity;
    els.forEach(function(child){
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height/2;
      if (offset < 0 && offset > closestOffset){ closestOffset = offset; closest = child; }
    });
    return closest;
  }
  function persistLayout(){
    const layout = [];
    document.querySelectorAll('.section').forEach(function(sec){
      const list = sec.querySelector('.btnlist');
      const items = Array.prototype.slice.call(list.querySelectorAll('.btn')).map(function(b){ return b.getAttribute('data-btnid'); });
      layout.push({ id: sec.getAttribute('data-section-id'), label: sec.getAttribute('data-label'), icon: sec.getAttribute('data-icon'), custom: sec.getAttribute('data-custom') === '1', items });
    });
    v.postMessage({ type: 'saveLayout', layout });
  }
  document.querySelectorAll('.btn[draggable="true"]').forEach(function(btn){
    btn.addEventListener('dragstart', function(e){
      dragEl = btn;
      btn.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', btn.getAttribute('data-btnid') || ''); } catch(err){}
    });
    btn.addEventListener('dragend', function(){
      btn.classList.remove('dragging');
      document.querySelectorAll('.btnlist').forEach(function(l){ l.classList.remove('dragover'); });
      if (dragEl) persistLayout();
      dragEl = null;
    });
  });
  document.querySelectorAll('.btnlist').forEach(function(list){
    list.addEventListener('dragover', function(e){
      if (!dragEl) return;
      e.preventDefault();
      list.classList.add('dragover');
      const after = getDragAfterElement(list, e.clientY);
      if (after == null) list.appendChild(dragEl);
      else list.insertBefore(dragEl, after);
    });
    list.addEventListener('dragleave', function(){ list.classList.remove('dragover'); });
    list.addEventListener('drop', function(e){ e.preventDefault(); list.classList.remove('dragover'); });
  });
  document.querySelectorAll('[data-delsec]').forEach(function(x){
    x.addEventListener('click', function(ev){ ev.stopPropagation(); v.postMessage({ type: 'deleteSection', id: x.getAttribute('data-delsec') }); });
  });
  document.querySelectorAll('[data-renamesec]').forEach(function(x){
    x.addEventListener('click', function(ev){ ev.stopPropagation(); v.postMessage({ type: 'renameSection', id: x.getAttribute('data-renamesec') }); });
  });
  const addSecBtn = document.getElementById('addSection');
  if (addSecBtn) addSecBtn.addEventListener('click', function(){ v.postMessage({ type: 'createSection' }); });
  window.addEventListener('message', function(e){
    const m = e.data;
    if(m && m.type === 'version'){
      const el = document.getElementById('ver');
      if(el){ el.textContent = 'v' + m.version; el.style.display = 'inline'; }
      const h = document.getElementById('hint');
      if(h) h.textContent = m.chartCount + ' charts \u00b7 seraplot v' + m.version + ' \u2014 auto-updated from PyPI.';
    }
    if(m && m.type === 'lang'){
      const dot = document.querySelector('#langcard .ldot');
      const txt = document.getElementById('langtxt');
      if (dot) dot.className = 'ldot ' + (m.ok ? 'ok' : 'no');
      if (txt) txt.innerHTML = m.ok ? ('Detected <b>' + m.label + '</b> \u2014 live preview ready') : 'Open a Python, C#, JS or TS file to enable live preview';
    }
  });
})();
</script>
</body></html>`;
    }
}

Object.assign(module.exports, { HomeProvider });
