"use strict";

const cp = require("child_process");

function extractDemoCallArgs(source, chartId) {
    if (!source) return null;
    const re = new RegExp("sp\\." + chartId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\(");
    const m = re.exec(source);
    if (!m) return null;
    let i = m.index + m[0].length;
    const start = i;
    let depth = 1;
    let inStr = null;
    for (; i < source.length; i++) {
        const c = source[i];
        if (inStr) {
            if (c === "\\") {
                i++;
                continue;
            }
            if (c === inStr) inStr = null;
            continue;
        }
        if (c === '"' || c === "'") {
            inStr = c;
            continue;
        }
        if (c === "(" || c === "[" || c === "{") depth++;
        else if (c === ")" || c === "]" || c === "}") {
            depth--;
            if (depth === 0) break;
        }
    }
    if (depth !== 0 || i >= source.length) return null;
    return source.slice(start, i);
}

function splitTopLevelArgs(argsStr) {
    const out = [];
    let depth = 0;
    let inStr = null;
    let cur = "";
    for (let i = 0; i < argsStr.length; i++) {
        const c = argsStr[i];
        if (inStr) {
            cur += c;
            if (c === "\\" && i + 1 < argsStr.length) {
                cur += argsStr[++i];
                continue;
            }
            if (c === inStr) inStr = null;
            continue;
        }
        if (c === '"' || c === "'") {
            inStr = c;
            cur += c;
            continue;
        }
        if (c === "(" || c === "[" || c === "{") depth++;
        else if (c === ")" || c === "]" || c === "}") depth--;
        if (c === "," && depth === 0) {
            out.push(cur.trim());
            cur = "";
            continue;
        }
        cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

function demoArgsWithoutTitle(source, chartId) {
    const args = extractDemoCallArgs(source, chartId);
    if (args === null) return null;
    const parts = splitTopLevelArgs(args);
    if (!parts.length) return null;
    parts.shift();
    return parts;
}

const demoSnippetCache = new Map();

function fetchDemoSnippet(py, env, chartId, variant) {
    const cacheKey = chartId + "::" + (variant || "");
    if (demoSnippetCache.has(cacheKey)) return Promise.resolve(demoSnippetCache.get(cacheKey));
    return new Promise((resolve) => {
        const variantArg = variant ? `, variant=${JSON.stringify(String(variant))}` : "";
        const code = `import sys, seraplot as sp\ntry:\n    s = sp.demo(${JSON.stringify(chartId)}${variantArg})\n    sys.stdout.write(s or '')\nexcept Exception:\n    pass\n`;
        cp.execFile(py, ["-c", code], { timeout: 10000, maxBuffer: 8 * 1024 * 1024, env }, (err, stdout) => {
            const result = !err && stdout && stdout.trim() ? stdout : null;
            demoSnippetCache.set(cacheKey, result);
            resolve(result);
        });
    });
}

async function fetchDemoSnippetResilient(py, env, chartId, selectedVariant, variantsEntry) {
    const candidates = [];
    if (selectedVariant) candidates.push(selectedVariant);
    if (variantsEntry && variantsEntry.default && !candidates.includes(variantsEntry.default))
        candidates.push(variantsEntry.default);
    if (!candidates.includes(undefined)) candidates.push(undefined);
    if (variantsEntry && Array.isArray(variantsEntry.variants)) {
        for (const v of variantsEntry.variants) {
            if (v && v.key && !candidates.includes(v.key)) candidates.push(v.key);
        }
    }
    for (const v of candidates) {
        const result = await fetchDemoSnippet(py, env, chartId, v);
        if (result) return result;
    }
    return null;
}

Object.assign(module.exports, {
    extractDemoCallArgs,
    splitTopLevelArgs,
    demoArgsWithoutTitle,
    demoSnippetCache,
    fetchDemoSnippet,
    fetchDemoSnippetResilient,
});
