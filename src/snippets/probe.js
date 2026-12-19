"use strict";

const cp = require("child_process");

const demo = require("./demo");
const kwargs = require("./kwargs");

function probeDummyLiteral(kind) {
    switch (kind) {
        case "bool":
            return "True";
        case "int":
            return "97";
        case "float":
            return "97.5";
        case "color":
            return "0xFF00FF";
        case "color_str":
            return '"#ff00ff"';
        case "json":
            return "[97, 12]";
        default:
            return '"__sp_probe__"';
    }
}

function probeArgsFor(method) {
    const parts = [];
    for (const p of method.params || []) {
        const kwDef = (method.kwargs || []).find((k) => k.key === p);
        parts.push(probeDummyLiteral(kwDef ? kwDef.kind : "string"));
    }
    return parts.join(", ");
}

const applicableMethodsCache = new Map();

async function probeApplicableMethods(py, env, cat, chartId, variant) {
    const cacheKey = chartId + "::" + (variant || "");
    if (applicableMethodsCache.has(cacheKey)) return applicableMethodsCache.get(cacheKey);
    const methods = cat.chart_methods || [];
    if (!methods.length) return null;
    const variantsEntry = cat.chart_variants && cat.chart_variants[chartId];
    const demoSrc = await demo.fetchDemoSnippetResilient(py, env, chartId, variant, variantsEntry);
    const demoParts = demoSrc ? demo.demoArgsWithoutTitle(demoSrc, chartId) : null;
    const dataArgs =
        demoParts && demoParts.length
            ? demoParts.join(", ")
            : `labels=["A","B","C","D","E"], values=[10, 20, 15, 25, 18]`;
    const variantArg = variant ? `, variant=${JSON.stringify(String(variant))}` : "";
    const probeLines = methods.map((m) => `    ("${m.name}", "${probeArgsFor(m).replace(/"/g, '\\"')}"),`);
    const code = [
        "import sys, json, seraplot as sp",
        "sp.set_auto_display(False)",
        "_probes = [",
        ...probeLines,
        "]",
        "try:",
        `    chart = sp.${chartId}(${JSON.stringify(chartId)}, ${dataArgs}${variantArg})`,
        "except Exception as e:",
        "    sys.stdout.write(json.dumps([]))",
        "    sys.exit(0)",
        "baseline = getattr(chart, 'html', None)",
        "applicable = []",
        "for _name, _argstr in _probes:",
        "    try:",
        "        _r = eval('chart.' + _name + '(' + _argstr + ')')",
        "        if _r is not None and hasattr(_r, 'html') and _r.html != baseline:",
        "            applicable.append(_name)",
        "    except Exception:",
        "        pass",
        "sys.stdout.write(json.dumps(applicable))",
    ].join("\n");
    return new Promise((resolve) => {
        cp.execFile(py, ["-c", code], { timeout: 20000, maxBuffer: 16 * 1024 * 1024, env }, (err, stdout) => {
            let names = null;
            if (!err && stdout) {
                try {
                    const parsed = JSON.parse(stdout.trim());
                    if (Array.isArray(parsed) && parsed.length) names = parsed;
                } catch (_e) {}
            }
            applicableMethodsCache.set(cacheKey, names);
            resolve(names);
        });
    });
}

function renderChainSuffix(chain, methods) {
    if (!Array.isArray(chain) || chain.length === 0) return "";
    const methodMap = new Map();
    for (const m of methods) methodMap.set(m.name, m);
    const out = [];
    for (const item of chain) {
        if (!item || !item.name) continue;
        const def = methodMap.get(String(item.name));
        if (!def) continue;
        const args = [];
        const positional = item.positional && typeof item.positional === "object" ? item.positional : {};
        for (const p of def.params || []) {
            const v = positional[p];
            if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) continue;
            const f = (def.kwargs || []).find((k) => k.key === p) || { key: p, kind: "string", default: "" };
            args.push(kwargs.pyLit(f, v));
        }
        const kw = item.kwargs && typeof item.kwargs === "object" ? item.kwargs : {};
        for (const key of Object.keys(kw)) {
            const v = kw[key];
            if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) continue;
            const f = (def.kwargs || []).find((k) => k.key === key) || { key, kind: "string", default: "" };
            const lit = kwargs.pyLit(f, v);
            if (lit === "None") continue;
            args.push(`${key}=${lit}`);
        }
        out.push(`.${def.name}(${args.join(", ")})`);
    }
    return out.join("");
}

Object.assign(module.exports, {
    probeDummyLiteral,
    probeArgsFor,
    applicableMethodsCache,
    probeApplicableMethods,
    renderChainSuffix,
});
