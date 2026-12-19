"use strict";
var __createBinding =
    (this && this.__createBinding) ||
    (Object.create
        ? function (o, m, k, k2) {
              if (k2 === undefined) k2 = k;
              var desc = Object.getOwnPropertyDescriptor(m, k);
              if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
                  desc = {
                      enumerable: true,
                      get: function () {
                          return m[k];
                      },
                  };
              }
              Object.defineProperty(o, k2, desc);
          }
        : function (o, m, k, k2) {
              if (k2 === undefined) k2 = k;
              o[k2] = m[k];
          });
var __setModuleDefault =
    (this && this.__setModuleDefault) ||
    (Object.create
        ? function (o, v) {
              Object.defineProperty(o, "default", { enumerable: true, value: v });
          }
        : function (o, v) {
              o["default"] = v;
          });
var __importStar =
    (this && this.__importStar) ||
    (function () {
        var ownKeys = function (o) {
            ownKeys =
                Object.getOwnPropertyNames ||
                function (o) {
                    var ar = [];
                    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
                    return ar;
                };
            return ownKeys(o);
        };
        return function (mod) {
            if (mod && mod.__esModule) return mod;
            var result = {};
            if (mod != null)
                for (var k = ownKeys(mod), i = 0; i < k.length; i++)
                    if (k[i] !== "default") __createBinding(result, mod, k[i]);
            __setModuleDefault(result, mod);
            return result;
        };
    })();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCachedCatalog = getCachedCatalog;
exports.loadCatalog = loadCatalog;
exports.invalidateCatalog = invalidateCatalog;
const vscode = __importStar(require("vscode"));
const cp = __importStar(require("child_process"));
const path = __importStar(require("path"));
const wheelLoader_1 = require("./wheelLoader");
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
    const script = path.join(ctx.extensionPath, "media", "introspect.py");
    const wheelPath = (0, wheelLoader_1.getActiveWheelPath)();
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
    return (0, wheelLoader_1.installWheel)(ctx, wheelPath)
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
