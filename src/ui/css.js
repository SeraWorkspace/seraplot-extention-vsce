"use strict";

const colorsModule = require("../store/colors");

function spSharedCss() {
    const c = colorsModule.extColors();
    return [
        ":root,body{",
        `--sp-bg:${c.bg};--sp-surface:${c.surface};--sp-surface-2:${c.surface2};--sp-surface-hover:${c.surfaceHover};`,
        `--sp-border:${c.border};--sp-border-hi:${c.borderHi};--sp-text:${c.text};--sp-text-muted:${c.textMuted};`,
        `--sp-accent:${c.accent};--sp-accent-on:${c.accentOn};--sp-accent-2:${c.accent2};--sp-ok:#9cb36a;--sp-warn:#ff8e00;--sp-danger:#e5484d;--sp-important:${c.accent};`,
        "}",
        "@keyframes sp-spin{to{transform:rotate(360deg)}}",
        "@keyframes sp-pulse{0%,100%{opacity:1}50%{opacity:.45}}",
        "@keyframes sp-ripple{0%{box-shadow:0 0 0 0 rgba(16,185,129,.55)}100%{box-shadow:0 0 0 10px rgba(16,185,129,0)}}",
        ".sp-dot{width:7px;height:7px;border-radius:50%;background:var(--sp-text-muted);flex-shrink:0;transition:background .3s}",
        ".sp-dot-lg{width:10px;height:10px;background:linear-gradient(135deg,var(--sp-accent),var(--sp-important));box-shadow:0 0 7px rgba(129,140,248,.65)}",
        ".sp-dot-loading{background:var(--sp-warn)!important;animation:sp-pulse 1s infinite}",
        ".sp-dot-ready{background:var(--sp-ok)!important;animation:sp-ripple 2.2s infinite}",
        ".sp-dot-err{background:var(--sp-danger)!important;box-shadow:0 0 8px var(--sp-danger)}",
        ".sp-pill{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:3px 9px;border-radius:12px;background:var(--sp-surface);border:1px solid var(--sp-border);color:var(--sp-text-muted)}",
        ".sp-spinner{width:28px;height:28px;border:3px solid rgba(124,58,237,.15);border-top-color:#e6b088;border-right-color:#f0c178;border-radius:50%;animation:sp-spin .9s cubic-bezier(.5,.1,.5,.9) infinite;filter:drop-shadow(0 0 8px rgba(167,139,250,.5))}",
    ].join("\n");
}

Object.assign(module.exports, { spSharedCss });
