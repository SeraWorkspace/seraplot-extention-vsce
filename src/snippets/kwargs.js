"use strict";

const PY_LIT_KINDS = {
    bool: (s, v) => (v === true || s === "true" || s === "True" ? "True" : "False"),
    int: (s) => String(parseInt(s, 10)),
    float: (s) => String(parseFloat(s)),
    color: (s) => {
        const hex = s.replace(/^#/, "").toUpperCase();
        return /^[0-9A-F]{6}$/.test(hex) ? `0x${hex}` : JSON.stringify(s);
    },
    color_str: (s) => {
        const hex = s.replace(/^#/, "").toUpperCase();
        return JSON.stringify(/^[0-9A-F]{6}$/.test(hex) ? "#" + hex : s);
    },
    json: (s) => s,
};

function pyLit(f, v) {
    if (v === null || v === undefined) return "None";
    const s = String(v).trim();
    if (s === "") return "None";
    const fn = PY_LIT_KINDS[f.kind];
    return fn ? fn(s, v) : JSON.stringify(s);
}

const KWARG_KIND_RULES = [
    [/_hex$|color$/, "background", true, "color", ""],
    [/^background|^bg$|_color$/, null, false, "color_str", ""],
    [/^show_|^enable_|^is_|^has_|^use_/, null, false, "bool", false],
    [/_size$|_width$|_height$|_margin$|_radius$|count$|^k$|^min_|^max_|^n_/, null, false, "int", 0],
    [/_alpha$|_eps$|_threshold$|_ratio$|_rate$|opacity$/, null, false, "float", 0],
];

function inferKwargField(key, common) {
    const known = common.find((k) => k.key === key);
    if (known) return known;
    const lower = key.toLowerCase();
    for (const [re, excludeIfIncludes, exclude, kind, def] of KWARG_KIND_RULES) {
        if (re.test(lower) && (!exclude || !lower.includes(excludeIfIncludes))) return { key, kind, default: def };
    }
    return { key, kind: "string", default: "" };
}

function renderKwargParts(values, common) {
    const parts = [];
    for (const key of Object.keys(values)) {
        const v = values[key];
        if (v === null || v === undefined) continue;
        if (typeof v === "string" && v.trim() === "") continue;
        const f = inferKwargField(key, common);
        const lit = pyLit(f, v);
        if (lit === "None") continue;
        parts.push(`${key}=${lit}`);
    }
    return parts;
}

function renderTypedKwargParts(values, typed, common) {
    const parts = [];
    const typedMap = new Map();
    for (const f of typed || []) typedMap.set(f.key, f);
    for (const key of Object.keys(values)) {
        const v = values[key];
        if (v === null || v === undefined) continue;
        if (typeof v === "string" && v.trim() === "") continue;
        const f = typedMap.get(key) || inferKwargField(key, common);
        const lit = pyLit(f, v);
        if (lit === "None") continue;
        parts.push(`${key}=${lit}`);
    }
    return parts;
}

Object.assign(module.exports, {
    PY_LIT_KINDS,
    pyLit,
    KWARG_KIND_RULES,
    inferKwargField,
    renderKwargParts,
    renderTypedKwargParts,
});
