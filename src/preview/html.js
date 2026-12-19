"use strict";

const path = require("path");

const state = require("../state");
const colorsModule = require("../store/colors");
const htmlUtil = require("../util/html");
const lang = require("../util/lang");

function makeChartResponsive(html) {
    const css = `<style id="__sp_responsive__">
html,body{margin:0;padding:0;width:100%;height:100%;background:transparent;overflow:auto}
body{display:flex;align-items:center;justify-content:center}
body>div{max-width:100%;max-height:100%;width:auto !important;height:auto !important;display:flex !important;align-items:center;justify-content:center}
body>div>svg,body>div svg:first-of-type{width:auto !important;height:auto !important;max-width:100% !important;max-height:100% !important;display:block}
canvas{max-width:100% !important;max-height:100% !important}
</style>`;
    const fitScript =
        `<script id="__sp_responsive_fit__">(function(){function fit(){var b=document.body;if(!b)return;var t=b.querySelector('svg,canvas')||b.firstElementChild;if(!t)return;t.style.transform="";var r=t.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight;if(r.width>vw||r.height>vh){var s=Math.min(vw/r.width,vh/r.height,1);if(s>0&&s<1){t.style.transformOrigin="center center";t.style.transform="scale("+s+")"}}}if(document.readyState==="complete")setTimeout(fit,60);else window.addEventListener("load",function(){setTimeout(fit,60)})})();</` +
        `script>`;
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, css + "</head>");
    else if (/<body[^>]*>/i.test(html)) html = html.replace(/<body([^>]*)>/i, `<head>${css}</head><body$1>`);
    else html = css + html;
    if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, fitScript + "</body>");
    else html = html + fitScript;
    return html;
}

function wrapMultiHtml(charts, file) {
    const ec = colorsModule.extColors();
    const name = htmlUtil.htmlEscape(path.basename(file));
    const total = charts.length;
    const responsive = charts.map(makeChartResponsive);
    const firstSrcdoc = responsive[0].replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    const safeJson = JSON.stringify(responsive).replace(/<\/script/gi, "<\\/script");
    const pagerHtml =
        total > 1
            ? `<div class="sp-pager">
        <button class="sp-pg-btn" id="prev" onclick="nav(-1)" title="Previous chart" disabled>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="10,3 5,8 10,13"/></svg>
        </button>
        <span class="sp-counter" id="ctr"><b>1</b> / ${total}</span>
        <button class="sp-pg-btn" id="next" onclick="nav(1)" title="Next chart">
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6,3 11,8 6,13"/></svg>
        </button>
      </div>`
            : "";
    const dotsHtml = total > 1 ? `<div class="sp-dots" id="dots"></div>` : "";
    const pagerScript =
        total > 1
            ? `
let idx=0;
let charts=${safeJson};
const frm=document.getElementById('frm');
const ctr=document.getElementById('ctr');
const prev=document.getElementById('prev');
const next=document.getElementById('next');
const dots=document.getElementById('dots');
let dragIdx=null;
function buildDots(){
  dots.innerHTML='';
  charts.forEach(function(_,i){
    const d=document.createElement('span');
    d.className='sp-dot-chip'+(i===idx?' active':'');
    d.draggable=true;
    d.textContent=(i+1);
    d.title='Chart '+(i+1)+' — drag to reorder';
    d.addEventListener('click',function(){idx=i;refresh();});
    d.addEventListener('dragstart',function(e){dragIdx=i;d.classList.add('dragging');e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',String(i));}catch(err){}});
    d.addEventListener('dragend',function(){d.classList.remove('dragging');dragIdx=null;});
    d.addEventListener('dragover',function(e){e.preventDefault();});
    d.addEventListener('drop',function(e){
      e.preventDefault();
      if(dragIdx===null||dragIdx===i)return;
      const current=charts[idx];
      const moved=charts.splice(dragIdx,1)[0];
      charts.splice(i,0,moved);
      idx=charts.indexOf(current);
      refresh();
    });
    dots.appendChild(d);
  });
}
function refresh(){frm.srcdoc=charts[idx];ctr.innerHTML='<b>'+(idx+1)+'</b> / '+charts.length;prev.disabled=idx===0;next.disabled=idx===charts.length-1;buildDots();}
function nav(d){idx=(idx+d+charts.length)%charts.length;refresh();}
document.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'&&!prev.disabled)nav(-1);else if(e.key==='ArrowRight'&&!next.disabled)nav(1);});
buildDots();
`
            : "";
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
:root{
  --bg:${ec.bg}; --bg-bar:linear-gradient(180deg,${ec.surface2} 0%,${ec.bg} 100%);
  --bd:${ec.border}; --bd-hi:${ec.borderHi}; --tx:${ec.text}; --tx-mu:${ec.textMuted};
  --ac:${ec.accent}; --ac-on:${ec.accentOn}; --ac-glow:rgba(230,159,103,.35);
  --live:#9cb36a; --live-glow:rgba(156,179,106,.45);
  --frame:${ec.surface};
}
html,body{margin:0;padding:0;height:100vh;background:var(--bg);color:var(--tx);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px}
.sp-wrap{display:flex;flex-direction:column;height:100vh}

/* ── Toolbar ─────────────────────────────────────────────────────────── */
.sp-bar{
  display:flex;align-items:center;gap:10px;
  padding:0 14px;height:42px;flex-shrink:0;
  background:var(--bg-bar);
  border-bottom:1px solid var(--bd);
  box-shadow:0 1px 0 rgba(255,255,255,.02) inset, 0 4px 12px -8px rgba(0,0,0,.6);
}
.sp-brand{
  display:flex;align-items:center;gap:7px;font-weight:700;font-size:12px;
  letter-spacing:.4px;color:var(--tx);flex-shrink:0;user-select:none;
}
.sp-logo{
  width:18px;height:18px;border-radius:5px;
  background:linear-gradient(135deg,#e69f67 0%,#d98a4a 50%,#a8632e 100%);
  box-shadow:0 0 0 1px rgba(255,255,255,.12) inset, 0 2px 8px var(--ac-glow);
  display:flex;align-items:center;justify-content:center;
  font-size:10px;font-weight:900;color:#fff;
}
.sp-live{
  display:inline-flex;align-items:center;gap:5px;
  font-size:9.5px;font-weight:700;letter-spacing:.7px;
  color:var(--live);text-transform:uppercase;
  padding:3px 8px;border-radius:10px;
  background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.18);
  flex-shrink:0;
}
.sp-live::before{
  content:'';width:6px;height:6px;border-radius:50%;background:var(--live);
  box-shadow:0 0 6px var(--live-glow);
  animation:sp-pulse 2s ease-in-out infinite;
}
@keyframes sp-pulse{0%,100%{opacity:1}50%{opacity:.4}}
.sp-lang{
  display:inline-flex;align-items:center;font-size:9.5px;font-weight:700;letter-spacing:.5px;
  color:var(--ac);text-transform:uppercase;padding:3px 8px;border-radius:10px;
  background:rgba(129,140,248,.10);border:1px solid rgba(129,140,248,.22);flex-shrink:0;
}
.sp-name{
  flex:1;min-width:0;font-size:11.5px;color:var(--tx-mu);font-weight:500;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-family:'SF Mono','Monaco','Consolas',monospace;
}
.sp-act{display:flex;gap:4px;flex-shrink:0}
.sp-btn{
  display:inline-flex;align-items:center;gap:5px;
  background:transparent;color:var(--tx-mu);
  border:1px solid var(--bd-hi);border-radius:6px;
  padding:5px 10px;font-size:11px;font-weight:600;
  cursor:pointer;transition:all .15s;line-height:1;
  font-family:inherit;
}
.sp-btn:hover{
  color:var(--tx);background:rgba(129,140,248,.08);
  border-color:var(--ac);box-shadow:0 0 0 3px rgba(129,140,248,.08);
}
.sp-btn:active{transform:translateY(1px)}
.sp-btn svg{flex-shrink:0}

/* ── Pager ────────────────────────────────────────────────────────────── */
.sp-pager{
  display:flex;align-items:center;gap:2px;flex-shrink:0;
  background:rgba(255,255,255,.025);border:1px solid var(--bd-hi);
  border-radius:7px;padding:2px;
}
.sp-pg-btn{
  display:inline-flex;align-items:center;justify-content:center;
  width:24px;height:24px;background:transparent;color:var(--tx-mu);
  border:none;border-radius:5px;cursor:pointer;transition:all .15s;
}
.sp-pg-btn:hover:not(:disabled){background:rgba(129,140,248,.15);color:var(--ac)}
.sp-pg-btn:disabled{opacity:.25;cursor:default}
.sp-counter{
  font-size:10.5px;color:var(--tx-mu);font-weight:600;
  padding:0 8px;min-width:42px;text-align:center;letter-spacing:.3px;
  font-variant-numeric:tabular-nums;
}
.sp-counter b{color:var(--tx);font-weight:700}

/* ── Chart dots (drag to reorder) ───────────────────────────────────────── */
.sp-dots{
  display:flex;align-items:center;gap:5px;flex-shrink:0;flex-wrap:wrap;
  padding:6px 14px;background:var(--bg-bar);border-bottom:1px solid var(--bd);
}
.sp-dot-chip{
  display:inline-flex;align-items:center;justify-content:center;
  min-width:20px;height:20px;padding:0 5px;border-radius:5px;
  background:rgba(255,255,255,.04);border:1px solid var(--bd-hi);color:var(--tx-mu);
  font-size:10px;font-weight:700;cursor:grab;user-select:none;
  font-variant-numeric:tabular-nums;transition:all .15s;
}
.sp-dot-chip:hover{border-color:var(--ac);color:var(--tx)}
.sp-dot-chip.active{background:linear-gradient(135deg,var(--ac-on),var(--ac));color:#fff;border-color:transparent}
.sp-dot-chip.dragging{opacity:.35}

/* ── Chart frame ─────────────────────────────────────────────────────── */
.sp-frame{
  flex:1;min-height:0;position:relative;
  background:var(--frame);
  background-image:
    linear-gradient(rgba(255,255,255,.015) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,.015) 1px, transparent 1px);
  background-size:24px 24px;
  overflow:hidden;
}
.sp-frame iframe{
  width:100%;height:100%;border:none;background:transparent;display:block;
}
</style></head><body>
<div class="sp-wrap">
  <div class="sp-bar">
    <div class="sp-brand"><span class="sp-logo">S</span><span>SeraPlot</span></div>
    <span class="sp-live">Live</span>
    <span class="sp-lang">${htmlUtil.htmlEscape(lang.langLabel(state.activeLang))}</span>
    <span class="sp-name">${name}</span>
    ${pagerHtml}
    <div class="sp-act">
      <button class="sp-btn" onclick="v.postMessage({type:'refresh'})" title="Re-run script (Ctrl+R)">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="13.5,2.5 13.5,6.5 9.5,6.5"/><path d="M13.5 6.5A6 6 0 1 0 14 11"/></svg>
        Refresh
      </button>
      <button class="sp-btn" onclick="v.postMessage({type:'open'})" title="Reveal source file">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 2.5h7l4 4v7a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"/><polyline points="9.5,2.5 9.5,6.5 13.5,6.5"/></svg>
        Source
      </button>
      <button class="sp-btn" onclick="v.postMessage({type:'switchMode'})" title="Cycle preview mode (panel \u2192 tab \u2192 window)">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="12" height="10" rx="1.5"/><line x1="2" y1="7" x2="14" y2="7"/></svg>
        Mode
      </button>
      <button class="sp-btn" onclick="v.postMessage({type:'float'})" title="Detach preview into a floating native window">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="2" width="9" height="7" rx="1"/><rect x="6" y="7" width="9" height="7" rx="1"/></svg>
        Float
      </button>
    </div>
  </div>
  ${dotsHtml}
  <div class="sp-frame"><iframe id="frm" srcdoc="${firstSrcdoc}" sandbox="allow-scripts"></iframe></div>
</div>
<script>const v=acquireVsCodeApi();
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='r'){e.preventDefault();v.postMessage({type:'refresh'});}});
${pagerScript}</script>
</body></html>`;
}

function noChartHint(langId) {
    if (langId === "javascript" || langId === "typescript")
        return 'Add <code>module.exports = chart</code> or call <code>chart.save("out.html")</code> to see it here.';
    if (langId === "csharp")
        return 'Call <code>chart.Save("out.html")</code> somewhere in this project to see it here.';
    return 'Add <code>chart = sp.bar(...)</code> or <code>chart.save("out.html")</code> to see it here.';
}

function noChartHtml(file) {
    const name = htmlUtil.htmlEscape(path.basename(file));
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100vh;background:#1a1310;color:#e8ded2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center}
.card{max-width:480px;padding:36px;text-align:center;background:linear-gradient(180deg,#161b26 0%,#11151e 100%);border:1px solid #3a2d27;border-radius:14px;box-shadow:0 20px 60px -20px rgba(0,0,0,.6)}
.icon{width:56px;height:56px;margin:0 auto 18px;border-radius:14px;background:linear-gradient(135deg,#6b5d50 0%,#4a3a33 100%);display:flex;align-items:center;justify-content:center;color:#a89686}
h2{margin:0 0 8px;font-size:17px;font-weight:700;color:#e8ded2;letter-spacing:-.2px}
p{margin:6px 0;font-size:13px;color:#a89686;line-height:1.55}
code{background:rgba(129,140,248,.10);color:#e6b088;padding:2px 7px;border-radius:4px;font-family:'SF Mono','Consolas',monospace;font-size:12px}
.fname{display:inline-block;margin-top:4px;padding:3px 9px;background:rgba(255,255,255,.03);border:1px solid #3a2d27;border-radius:5px;font-family:'SF Mono','Consolas',monospace;font-size:11px;color:#a89686}
button{margin-top:22px;background:linear-gradient(135deg,#d98a4a,#a8632e);color:#fff;border:none;padding:10px 22px;border-radius:8px;cursor:pointer;font-weight:600;font-size:12px;letter-spacing:.2px;box-shadow:0 4px 14px -2px rgba(99,102,241,.4);transition:all .15s;font-family:inherit}
button:hover{transform:translateY(-1px);box-shadow:0 6px 20px -2px rgba(99,102,241,.55)}
button:active{transform:translateY(0)}
</style></head><body>
<div class="card">
  <div class="icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 4 5-5"/></svg></div>
  <h2>No chart in this script</h2>
  <p>The file ran successfully, but didn't produce a chart.</p>
  <p>${noChartHint(state.activeLang)}</p>
  <p><span class="fname">${name}</span> <span class="fname">${htmlUtil.htmlEscape(lang.langLabel(state.activeLang))}</span></p>
  <button onclick="acquireVsCodeApi().postMessage({type:'refresh'})">Run again</button>
</div></body></html>`;
}

function errorHtml(msg, file) {
    const safe = htmlUtil.htmlEscape(msg);
    const name = htmlUtil.htmlEscape(path.basename(file));
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;min-height:100vh;background:#1a1310;color:#e8ded2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px}
.wrap{padding:24px;max-width:920px;margin:0 auto}
.head{display:flex;align-items:center;gap:10px;margin-bottom:18px}
.badge{display:inline-flex;align-items:center;gap:6px;background:rgba(244,63,94,.10);color:#fb7185;border:1px solid rgba(244,63,94,.25);padding:5px 11px;border-radius:7px;font-size:11px;font-weight:700;letter-spacing:.4px;text-transform:uppercase}
.fname{font-family:'SF Mono','Consolas',monospace;font-size:12px;color:#a89686;background:rgba(255,255,255,.03);padding:5px 10px;border-radius:6px;border:1px solid #3a2d27}
pre{background:#1d1511;border:1px solid #3a2d27;border-left:3px solid #f43f5e;padding:16px 18px;border-radius:8px;white-space:pre-wrap;line-height:1.6;color:#fda4af;font-family:'SF Mono','Monaco','Consolas',monospace;font-size:12px;overflow-x:auto;box-shadow:0 4px 12px -4px rgba(0,0,0,.4)}
button{margin-top:18px;background:linear-gradient(135deg,#d98a4a,#a8632e);color:#fff;border:none;padding:9px 20px;border-radius:7px;cursor:pointer;font-weight:600;font-size:12px;box-shadow:0 4px 14px -2px rgba(99,102,241,.35);transition:all .15s;font-family:inherit;display:inline-flex;align-items:center;gap:6px}
button:hover{transform:translateY(-1px);box-shadow:0 6px 18px -2px rgba(99,102,241,.5)}
button:active{transform:translateY(0)}
</style></head><body>
<div class="wrap">
  <div class="head">
    <span class="badge">\u26a0 Error</span>
    <span class="fname">${name}</span>
  </div>
  <pre>${safe}</pre>
  <button onclick="acquireVsCodeApi().postMessage({type:'refresh'})">
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="13.5,2.5 13.5,6.5 9.5,6.5"/><path d="M13.5 6.5A6 6 0 1 0 14 11"/></svg>
    Retry
  </button>
</div></body></html>`;
}

Object.assign(module.exports, { makeChartResponsive, wrapMultiHtml, noChartHint, noChartHtml, errorHtml });
