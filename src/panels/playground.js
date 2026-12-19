"use strict";

const path = require("path");
const vscode = require("vscode");

function openWasmPlayground(context) {
    const panel = vscode.window.createWebviewPanel(
        "seraplotWasmPlayground",
        "SeraPlot \u2014 WASM Playground",
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
        {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, "media"))],
        },
    );
    try {
        panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, "logo.png"));
    } catch (_e) {}
    const wasmJsUri = panel.webview.asWebviewUri(
        vscode.Uri.file(path.join(context.extensionPath, "media", "seraplot-web.js")),
    );
    const wasmBinUri = panel.webview.asWebviewUri(
        vscode.Uri.file(path.join(context.extensionPath, "media", "seraplot_bg.wasm")),
    );
    const monacoBase = "https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs";
    const ed = vscode.window.activeTextEditor;
    const initCode =
        ed && ed.document.languageId === "python"
            ? ed.document.getText()
            : 'import seraplot as sp\n\nsp.bar(\n    labels=["A","B","C","D"],\n    values=[10, 25, 18, 32],\n    title="Hello SeraPlot"\n)\n';
    panel.webview.html = wasmPlaygroundHtml(wasmJsUri.toString(), wasmBinUri.toString(), monacoBase, initCode);
    panel.webview.onDidReceiveMessage((msg) => {
        if (msg && msg.type === "insert" && msg.code) {
            const activeEd = vscode.window.activeTextEditor;
            if (activeEd && activeEd.document.languageId === "python") {
                activeEd.edit((eb) => {
                    eb.replace(activeEd.selection, msg.code);
                });
            }
        }
    });
}

function wasmPlaygroundHtml(wasmJsUri, wasmBinUri, monacoBase, initCode) {
    const escaped = initCode.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$/g, "\\$");
    return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net ${wasmJsUri.split("/").slice(0, -1).join("/")}/ vscode-webview-resource: https://file+.vscode-resource.vscode-cdn.net; style-src 'unsafe-inline'; img-src data: blob: https:; connect-src blob: data: vscode-webview-resource: https:; worker-src blob: data:;">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,sans-serif;background:#1d1511;color:#e6e6e6;height:100vh;overflow:hidden;display:flex;flex-direction:column}
.hdr{display:flex;align-items:center;gap:10px;padding:8px 14px;background:#2d231f;border-bottom:1px solid #45373a;flex-shrink:0}
.hdr-title{font-size:13px;font-weight:700;color:#e69f67;letter-spacing:.04em}
.hdr-sub{font-size:11px;color:#8a7a6d}
.conn{display:flex;align-items:center;gap:5px;margin-left:auto;font-size:11px;color:#a89686}
.dot{width:8px;height:8px;border-radius:50%;background:#f59e0b;flex-shrink:0}
.dot.ready{background:#9cb36a}
.dot.err{background:#ef4444}
.main{display:flex;flex:1;min-height:0;overflow:hidden}
.ecol{display:flex;flex-direction:column;width:50%;min-width:180px;border-right:1px solid #45373a;overflow:hidden}
.ehdr{background:#352a24;padding:4px 10px;font-size:11px;color:#e69f67;letter-spacing:.08em;font-weight:700;border-bottom:1px solid #45373a;flex-shrink:0}
.ebody{flex:1;position:relative;overflow:hidden}
.pcol{display:flex;flex-direction:column;flex:1;min-width:0;overflow:hidden;background:#1d1511}
.phdr{background:#352a24;padding:4px 10px;font-size:11px;color:#e69f67;letter-spacing:.08em;font-weight:700;border-bottom:1px solid #45373a;flex-shrink:0}
.pbody{flex:1;position:relative;overflow:hidden}
iframe{width:100%;height:100%;border:none;display:block}
.loader{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#1d1511;font-size:12px;color:#a89686;z-index:10}
.spinner{width:28px;height:28px;border:3px solid #4a3a33;border-top-color:#d98a4a;border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.err-bar{position:absolute;bottom:0;left:0;right:0;background:#450a0a;border-top:1px solid #ef4444;color:#fca5a5;padding:6px 12px;font-size:11px;font-family:'Cascadia Code','Consolas',monospace;white-space:pre-wrap;max-height:100px;overflow-y:auto;z-index:20;display:none}
.divider{width:5px;cursor:col-resize;background:#2d231f;flex-shrink:0;transition:background .15s}
.divider:hover{background:#d98a4a}
</style></head><body>
<div class="hdr">
  <div class="hdr-title">SeraPlot · WASM Playground</div>
  <div class="hdr-sub">in-browser · no Python needed</div>
  <div class="conn"><div class="dot" id="dot"></div><span id="dotTxt">Loading</span></div>
</div>
<div class="main">
  <div class="ecol" id="ecol">
    <div class="ehdr">playground.py</div>
    <div class="ebody"><div id="monacoHost" style="position:absolute;inset:0"></div></div>
  </div>
  <div class="divider" id="divider"></div>
  <div class="pcol">
    <div class="phdr">Live Preview</div>
    <div class="pbody">
      <iframe id="iframe" sandbox="allow-scripts allow-same-origin"></iframe>
      <div class="loader" id="loader"><div class="spinner"></div><div>Loading WASM…</div></div>
      <div class="err-bar" id="errBar"></div>
    </div>
  </div>
</div>
<script src="${wasmJsUri}"></script>
<script>
var WASM_BIN_URI = ${JSON.stringify(wasmBinUri)};
var MONACO_BASE = ${JSON.stringify(monacoBase)};
var INIT_CODE = \`${escaped}\`;
var editor, wasmReady = false, debTimer, lastSent, wasmAliases = null;

function buildDynamicAliases(sp) {
    if (typeof sp.chartAliases === 'function') {
        try { return JSON.parse(sp.chartAliases()); } catch(e) {}
    }
    var aliases = {};
    var keys = Object.keys(sp);
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (typeof sp[k] !== 'function') continue;
        var snake = k.replace(/[A-Z]/g, function(c) { return '_' + c.toLowerCase(); });
        var base = snake.indexOf('build_') === 0 ? snake.slice(6) : snake;
        var stripped = base.length > 6 && base.slice(-6) === '_chart' ? base.slice(0, -6) : base;
        aliases[base] = k;
        if (stripped !== base) aliases[stripped] = k;
        if (base.slice(-1) !== 's') aliases[base + 's'] = k;
        if (stripped !== base && stripped.slice(-1) !== 's') aliases[stripped + 's'] = k;
    }
    return aliases;
}

function fnCandidates(fn) {
    var camel = fn.split('_').map(function(s,i){ return i===0?s:s.charAt(0).toUpperCase()+s.slice(1); }).join('');
    var base = camel.charAt(0).toUpperCase()+camel.slice(1);
    var out = [];
    if (camel.indexOf('build')===0) out.push(camel);
    else { out.push('build'+base); out.push('build'+base+'Chart'); out.push(camel); }
    out.push('build'+base+'Chart');
    var seen={}, dedup=[];
    for (var i=0;i<out.length;i++) { if (!seen[out[i]]) { seen[out[i]]=1; dedup.push(out[i]); } }
    return dedup;
}

function resolveWasmFn(fn) {
    var sp = window.SeraplotWASM;
    if (!sp) return null;
    if (wasmAliases && wasmAliases[fn] && typeof sp[wasmAliases[fn]] === 'function') return { name: wasmAliases[fn], fn: sp[wasmAliases[fn]] };
    var cands = fnCandidates(fn);
    for (var i=0;i<cands.length;i++) { if (typeof sp[cands[i]]==='function') return { name:cands[i], fn:sp[cands[i]] }; }
    if (fn.slice(-1) === 's') {
        var singular = fn.slice(0, -1);
        var cands2 = fnCandidates(singular);
        for (var j=0;j<cands2.length;j++) { if (typeof sp[cands2[j]]==='function') return { name:cands2[j], fn:sp[cands2[j]] }; }
    }
    return null;
}

function parsePyVal(s) {
    s=s.trim(); if(!s.length) return null;
    if(s[0]==='"'||s[0]==="'"){var q=s[0],i=1,r='';while(i<s.length&&s[i]!==q){if(s[i]==='\\\\')i++;r+=s[i++];}return r;}
    if(s[0]==='['){var out=[],depth=0,buf='',inS=false,q2='',i2=1;while(i2<s.length){var c=s[i2];if(inS){if(c===q2)inS=false;buf+=c;}else{if(c==='"'||c==="'"){inS=true;q2=c;buf+=c;}else if(c==='['){{depth++;buf+=c;}}else if(c===']'){if(depth===0){if(buf.trim())out.push(parsePyVal(buf.trim()));break;}depth--;buf+=c;}else if(c===','&&depth===0){if(buf.trim())out.push(parsePyVal(buf.trim()));buf='';}else buf+=c;}i2++;}return out;}
    if(s==='True')return true; if(s==='False')return false; if(s==='None'||s==='null')return null;
    var n=Number(s); return isNaN(n)?s:n;
}

function parsePyArgs(body) {
    var args=[],kwargs={},i=0,depth=0,buf='',inStr=false,q='';
    while(i<body.length){var c=body[i];if(inStr){if(c==='\\\\'&&i+1<body.length){buf+=c+body[i+1];i+=2;continue;}if(c===q)inStr=false;buf+=c;}else{if(c==='"'||c==="'"){inStr=true;q=c;buf+=c;}else if(c==='('||c==='['||c==='{'){depth++;buf+=c;}else if(c===')'||c===']'||c==='}'){depth--;buf+=c;}else if(c===','&&depth===0){pushArg(buf,args,kwargs);buf='';}else buf+=c;}i++;}
    if(buf.trim().length) pushArg(buf,args,kwargs);
    return {args:args,kwargs:kwargs};
}

function pushArg(raw,args,kwargs){var s=raw.trim();if(!s.length)return;var eq=-1,depth=0,inStr=false,q='';for(var i=0;i<s.length;i++){var c=s[i];if(inStr){if(c===q)inStr=false;}else{if(c==='"'||c==="'"){inStr=true;q=c;}else if(c==='('||c==='['||c==='{')depth++;else if(c===')'||c===']'||c==='}')depth--;else if(c==='='&&depth===0){eq=i;break;}}}if(eq===-1)args.push(parsePyVal(s));else{var k=s.slice(0,eq).trim(),v=parsePyVal(s.slice(eq+1).trim());kwargs[k]=v;}}

function extractAllCalls(code) {
    var calls=[],i=0;
    while(i<code.length){var idx=code.indexOf('sp.',i);if(idx===-1)break;var rest=code.slice(idx);var m=rest.match(/^sp\.([a-zA-Z_][a-zA-Z0-9_]*)\\s*\\(/);if(!m){i=idx+3;continue;}var bodyStart=idx+m[0].length,depth=1,j=bodyStart,inStr=false,q='';while(j<code.length&&depth>0){var c=code[j];if(inStr){if(c==='\\\\')j++;if(code[j]===q)inStr=false;}else{if(c==='"'||c==="'"){inStr=true;q=c;}else if(c==='(')depth++;else if(c===')')depth--;}j++;}calls.push({fn:m[1],body:code.slice(bodyStart,j-1)});i=j;}
    return calls;
}

function renderHtml(html) {
    var ifr=document.getElementById('iframe');
    if(/<\\/head>/i.test(html)) html=html.replace(/<\\/head>/i,'<style>body{margin:0}</style></head>');
    else html='<style>body{margin:0}</style>'+html;
    var blob=new Blob([html],{type:'text/html'});
    var url=URL.createObjectURL(blob);
    var prev=ifr.dataset.blobUrl;
    ifr.src=url; ifr.dataset.blobUrl=url;
    if(prev) setTimeout(function(){URL.revokeObjectURL(prev);},2000);
}

function showErr(msg){var b=document.getElementById('errBar');b.style.display='block';b.textContent=msg;}
function hideErr(){document.getElementById('errBar').style.display='none';}

function runOnce(force) {
    if(!editor) return;
    var code=editor.getValue();
    if(!force&&code===lastSent) return;
    lastSent=code;
    var calls=extractAllCalls(code);
    if(!calls.length){showErr('No sp.<chart>(...) call detected');return;}
    var sp=window.SeraplotWASM;
    if(!sp||!sp.__ready){showErr('WASM not ready');return;}
    var lastHtml='';
    for(var ci=0;ci<calls.length;ci++){
        var call=calls[ci];
        try{
            var entry=resolveWasmFn(call.fn);
            if(!entry){showErr('No WASM entry for sp.'+call.fn+'()');continue;}
            var parsed=parsePyArgs(call.body);
            var kw=parsed.kwargs;
            var html=entry.fn(JSON.stringify(kw));
            if(html&&html.length>32) lastHtml=html;
        } catch(e){showErr('Error: '+e.message);}
    }
    if(lastHtml){hideErr();renderHtml(lastHtml);}
}

function debRun(){if(debTimer)clearTimeout(debTimer);debTimer=setTimeout(function(){runOnce(false);},400);}

function setStatus(kind,txt){var dot=document.getElementById('dot'),t=document.getElementById('dotTxt');dot.className='dot'+(kind==='ready'?' ready':kind==='err'?' err':'');t.textContent=txt;}

function initMonaco(){
    var loader=document.createElement('script');
    loader.src=MONACO_BASE+'/loader.js';
    loader.onload=function(){
        window.require.config({paths:{vs:MONACO_BASE}});
        window.MonacoEnvironment={getWorkerUrl:function(){return 'data:text/javascript;charset=utf-8,';} };
        window.require(['vs/editor/editor.main'],function(){
            editor=window.monaco.editor.create(document.getElementById('monacoHost'),{
                value:INIT_CODE,language:'python',theme:'vs-dark',automaticLayout:true,
                fontFamily:'"Cascadia Code","JetBrains Mono","Fira Code","Consolas",monospace',
                fontSize:13,lineHeight:21,minimap:{enabled:false},scrollBeyondLastLine:false,
                renderLineHighlight:'all',tabSize:4,insertSpaces:true,wordWrap:'on',
                padding:{top:10,bottom:10},smoothScrolling:true,cursorBlinking:'smooth',
            });
            editor.onDidChangeModelContent(debRun);
            setStatus('loading','Loading WASM');
            var sp=window.SeraplotWASM;
            if(!sp){setStatus('err','WASM script not loaded');return;}
            sp.__init(WASM_BIN_URI).then(function(){
                wasmAliases = buildDynamicAliases(window.SeraplotWASM);
                document.getElementById('loader').style.display='none';
                setStatus('ready','Live · WASM');
                wasmReady=true;
                runOnce(true);
            }).catch(function(e){setStatus('err','WASM failed');document.getElementById('loader').innerHTML='<div style="color:#fca5a5;font-size:12px">WASM load failed: '+(e&&e.message?e.message:e)+'</div>';});
        });
    };
    document.head.appendChild(loader);
}

(function attachDivider(){
    var divider=document.getElementById('divider'),ecol=document.getElementById('ecol');
    var dragging=false,startX=0,startW=0,parentW=0;
    function down(e){dragging=true;startX=e.clientX||(e.touches&&e.touches[0].clientX)||0;startW=ecol.getBoundingClientRect().width;parentW=ecol.parentElement.getBoundingClientRect().width;document.body.style.userSelect='none';e.preventDefault();}
    function move(e){if(!dragging)return;var x=e.clientX||(e.touches&&e.touches[0].clientX)||0;var w=startW+(x-startX);if(w<180)w=180;if(w>parentW-160)w=parentW-160;ecol.style.width=w+'px';if(editor&&editor.layout)editor.layout();}
    function up(){dragging=false;document.body.style.userSelect='';}
    divider.addEventListener('mousedown',down);
    document.addEventListener('mousemove',move);
    document.addEventListener('mouseup',up);
})();

initMonaco();
</script>
</body></html>`;
}

Object.assign(module.exports, { openWasmPlayground, wasmPlaygroundHtml });
