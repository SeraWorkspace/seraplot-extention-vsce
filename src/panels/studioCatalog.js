"use strict";

function chartStem(id) {
    let s = id.toLowerCase();
    s = s.replace(/^build_/, "");
    s = s.replace(/_chart$/, "");
    s = s.replace(/_family$/, "");
    s = s.replace(/_unified$/, "");
    return s;
}

function dedupCharts(charts) {
    const byStem = new Map();
    for (const c of charts) {
        const k = chartStem(c.id);
        if (!byStem.has(k)) byStem.set(k, []);
        byStem.get(k).push(c);
    }
    for (const [k, group] of byStem) {
        if (group.length === 1) continue;
        const k2 = k.endsWith("s") ? k.slice(0, -1) : null;
        if (k2 && byStem.has(k2)) {
            byStem.get(k2).push(...group);
            byStem.delete(k);
        }
    }
    const canonical = [];
    const variants = {};
    for (const group of byStem.values()) {
        group.sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
        const head = group[0];
        canonical.push(head);
        const rest = group.slice(1).map((g) => g.id);
        if (rest.length) variants[head.id] = rest;
    }
    canonical.sort((a, b) => a.label.localeCompare(b.label));
    return { canonical, variants };
}

function buildStudioCatalog(cat) {
    const out = [];
    const { canonical, variants } = dedupCharts(cat.charts);
    const universal = [
        {
            key: "sort_order",
            kind: "enum",
            default: "none",
            options: ["none", "asc", "desc", "alpha", "alpha_desc"],
            hint: "Sort categories",
        },
        { key: "x_label", kind: "string", default: "", hint: "X axis label" },
        { key: "y_label", kind: "string", default: "", hint: "Y axis label" },
        { key: "gridlines", kind: "bool", default: false, hint: "Show gridlines" },
        {
            key: "legend_position",
            kind: "enum",
            default: "right",
            options: ["right", "left", "top", "bottom"],
            hint: "Legend placement",
        },
        { key: "background", kind: "color_str", default: "", hint: "Background color (hex/CSS)" },
        { key: "width", kind: "int", default: 900, hint: "Canvas width (px)" },
        { key: "height", kind: "int", default: 500, hint: "Canvas height (px)" },
        { key: "stroke_width", kind: "float", default: 1.4, hint: "Outline thickness" },
        { key: "fill_opacity", kind: "float", default: 0.55, hint: "Body fill opacity (0-1)" },
        { key: "show_points", kind: "bool", default: false, hint: "Overlay individual points" },
        { key: "show_values", kind: "bool", default: false, hint: "Show numeric value labels" },
        { key: "filled", kind: "bool", default: false, hint: "Fill area under curve" },
        {
            key: "orientation",
            kind: "enum",
            default: "vertical",
            options: ["vertical", "horizontal"],
            hint: "Plot orientation",
        },
    ];
    const merge = (base) => {
        const seen = new Set((base || []).map((k) => k.key));
        const extra = universal.filter((u) => !seen.has(u.key));
        return [...(base || []), ...extra];
    };
    for (const c of canonical)
        out.push({
            kind: "chart",
            id: c.id,
            label: c.label,
            group: c.group,
            signature: c.signature,
            params: c.params,
            kwargs: merge(c.kwargs),
        });
    return { entries: out, mergedVariants: variants };
}

Object.assign(module.exports, { chartStem, dedupCharts, buildStudioCatalog });
