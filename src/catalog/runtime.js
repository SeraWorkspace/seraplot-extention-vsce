"use strict";

const vscode = require("vscode");
const cp = require("child_process");
const path = require("path");
const wheelLoader = require("../wheel/loader");

const CACHE_KEY = "seraplot.frameworkCatalog";

let _cached;

let _loading;

function getCachedCatalog(ctx) {
    if (_cached) return _cached;

    const stored = ctx.globalState.get(CACHE_KEY);

    if (stored && stored.charts && stored.charts.length) {
        _cached = stored;
        return stored;
    }

    return undefined;
}

function loadCatalog(ctx, opts) {
    if (!opts?.force && _cached) return Promise.resolve(_cached);

    if (_loading) return _loading;

    _loading = runIntrospection(ctx)
        .then((cat) => {
            _cached = cat;

            if (!cat.error) ctx.globalState.update(CACHE_KEY, cat);
            _loading = undefined;

            return cat;
        })
        .catch((err) => {
            _loading = undefined;
            throw err;
        });
    return _loading;
}

function invalidateCatalog(ctx) {
    _cached = undefined;
    ctx.globalState.update(CACHE_KEY, undefined);
}

function runIntrospection(ctx) {
    const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
    const script = path.join(ctx.extensionPath, "src", "catalog", "introspect.py");
    const wheelPath = (0, wheelLoader.getActiveWheelPath)();
    const env = { ...process.env };
    const startSpawn = (extraEnv, source, meta) =>
        new Promise((resolve) => {
            cp.execFile(
                py,
                [script],
                { timeout: 30000, maxBuffer: 16 * 1024 * 1024, env: { ...env, ...extraEnv } },
                (err, stdout, stderr) => {
                    if (err) {
                        resolve(emptyCatalog("python failed: " + (stderr || err.message)));
                        return;
                    }
                    try {
                        const data = JSON.parse(String(stdout));
                        if (data && typeof data === "object" && Array.isArray(data.charts)) {
                            if (!Array.isArray(data.ml_transformers)) data.ml_transformers = [];
                            data.source = source;
                            if (meta.wheelPath) data.wheelPath = meta.wheelPath;
                            if (meta.wheelSha) data.wheelSha = meta.wheelSha;
                            resolve(data);
                        } else {
                            resolve(emptyCatalog("invalid json from introspect.py: " + String(stdout).slice(0, 200)));
                        }
                    } catch (e) {
                        resolve(
                            emptyCatalog("json parse failed: " + String(e) + " | out=" + String(stdout).slice(0, 200)),
                        );
                    }
                },
            );
        });
    if (!wheelPath) {
        return startSpawn({}, "system", {});
    }
    return (0, wheelLoader.installWheel)(ctx, wheelPath)
        .then((res) => {
            const sep = process.platform === "win32" ? ";" : ":";
            const existing = env["PYTHONPATH"] || "";
            const pythonPath = existing ? `${res.sitePath}${sep}${existing}` : res.sitePath;
            return startSpawn({ PYTHONPATH: pythonPath, SERAPLOT_FROM_WHEEL: "1" }, "wheel", {
                wheelPath,
                wheelSha: res.info.sha256,
            });
        })
        .catch((err) => {
            return emptyCatalog("wheel install failed: " + (err && err.message ? err.message : String(err)));
        });
}

function emptyCatalog(error) {
    return {
        version: "unknown",
        charts: [],
        ml_models: [],
        ml_functions: [],
        ml_transformers: [],
        utilities: [],
        ml_registry: {},
        common_kwargs: [],
        error,
    };
}

Object.assign(module.exports, { getCachedCatalog, loadCatalog, invalidateCatalog });
