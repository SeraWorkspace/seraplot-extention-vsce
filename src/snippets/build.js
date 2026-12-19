"use strict";

function buildChartCallSnippet(id, label, ctx, kwargParts, dataKwargs, params, chainTail) {
    const sp = ctx.importAlias;
    const tail = kwargParts.length ? ", " + kwargParts.join(", ") : "";
    const sigParams = params && params.length ? params : ["labels", "values"];
    const dataParts = [];
    const lblSrc = (dataKwargs && dataKwargs.labels) || ctx.labelsVar || `["A","B","C","D","E"]`;
    const valSrc = (dataKwargs && dataKwargs.values) || ctx.valuesVar || `[10, 20, 15, 25, 18]`;
    const numList = `[10, 20, 15, 25, 18]`;
    const matList = `[[1,2,3],[4,5,6]]`;
    for (const p of sigParams) {
        if (dataKwargs && dataKwargs[p]) {
            dataParts.push(`${p}=${dataKwargs[p]}`);
            continue;
        }
        if (
            p === "labels" ||
            p === "x_labels" ||
            p === "category_labels" ||
            p === "categories" ||
            p === "axes" ||
            p === "words" ||
            p === "dates" ||
            p === "parents"
        ) {
            dataParts.push(`${p}=${lblSrc}`);
        } else if (p === "values" || p === "weights" || p === "frequencies") {
            dataParts.push(`${p}=${valSrc}`);
        } else if (
            p === "x" ||
            p === "y" ||
            p === "z" ||
            p === "x_values" ||
            p === "y_values" ||
            p === "z_values" ||
            p === "lats" ||
            p === "lons" ||
            p === "sizes" ||
            p === "opens" ||
            p === "highs" ||
            p === "lows" ||
            p === "closes" ||
            p === "values_start" ||
            p === "values_end" ||
            p === "values_left" ||
            p === "values_right" ||
            p === "overlay_values"
        ) {
            dataParts.push(`${p}=${numList}`);
        } else if (p === "value") {
            dataParts.push(`${p}=42`);
        } else if (p === "series" || p === "series_values" || p === "flat_matrix") {
            dataParts.push(`${p}=${matList}`);
        } else {
            dataParts.push(`${p}=${valSrc}`);
        }
    }
    return `chart = ${sp}.${id}("${label}", ${dataParts.join(", ")}${tail})${chainTail || ""}`;
}

function buildMlModelSnippet(model, ctx, kwargParts) {
    const sp = ctx.importAlias;
    const args = kwargParts.length ? kwargParts.join(", ") : "";
    return [`model = ${sp}.${model.id}(${args})`, `model.fit(X, y)`, `pred = model.predict(X)`].join("\n");
}

function buildMlFnSnippet(fn, ctx, kwargParts) {
    const sp = ctx.importAlias;
    const isCluster = fn.task === "clustering";
    const dictParts = isCluster ? [`    "x": xs`, `    "y": ys`] : [`    "x": X`, `    "y": y`];
    for (const k of kwargParts) {
        const m = k.match(/^(\w+)=(.*)$/);
        if (m) dictParts.push(`    ${JSON.stringify(m[1])}: ${m[2]}`);
    }
    const printer = isCluster ? `print("labels:", result.get("labels"))` : `print("score:", result.get("score"))`;
    return `result = ${sp}.${fn.id}({\n${dictParts.join(",\n")}\n})\n${printer}`;
}

Object.assign(module.exports, { buildChartCallSnippet, buildMlModelSnippet, buildMlFnSnippet });
