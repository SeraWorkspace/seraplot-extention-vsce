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
exports.parseWheelName = parseWheelName;
exports.hashFile = hashFile;
exports.probeWheel = probeWheel;
exports.installWheel = installWheel;
exports.getActiveWheelPath = getActiveWheelPath;
exports.pickWheel = pickWheel;
exports.listInstalledWheels = listInstalledWheels;
exports.clearWheelCache = clearWheelCache;
exports.watchWheel = watchWheel;
const vscode = __importStar(require("vscode"));
const cp = __importStar(require("child_process"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto = __importStar(require("crypto"));
const WHEEL_NAME_RE = /^([A-Za-z0-9_]+)-([0-9][^-]*?)(-[^-]+)?-([^-]+)-([^-]+)-([^.]+)\.whl$/i;
function parseWheelName(filename) {
    const base = path.basename(filename);
    const m = base.match(WHEEL_NAME_RE);
    if (!m) return undefined;
    return { name: m[1], version: m[2], pythonTag: m[4], abiTag: m[5], platformTag: m[6] };
}
function hashFile(filePath) {
    const buf = fs.readFileSync(filePath);
    return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
}
function probeWheel(wheelPath) {
    if (!fs.existsSync(wheelPath)) return undefined;
    const stat = fs.statSync(wheelPath);
    const parsed = parseWheelName(wheelPath);
    if (!parsed) return undefined;
    return {
        wheelPath,
        name: parsed.name,
        version: parsed.version,
        pythonTag: parsed.pythonTag,
        abiTag: parsed.abiTag,
        platformTag: parsed.platformTag,
        sha256: hashFile(wheelPath),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
    };
}
function cacheRoot(ctx) {
    const cfg = vscode.workspace.getConfiguration("seraplot").get("wheelCacheDir", "").trim();
    if (cfg) return cfg;
    const base = ctx.globalStorageUri.fsPath;
    if (!fs.existsSync(base)) fs.mkdirSync(base, { recursive: true });
    return path.join(base, "wheel-cache");
}
function installSlot(ctx, info) {
    return path.join(cacheRoot(ctx), `${info.name}-${info.version}-${info.sha256}`);
}
function isInstalled(slot, info) {
    if (!fs.existsSync(slot)) return false;
    const marker = path.join(slot, ".seraplot-wheel.json");
    if (!fs.existsSync(marker)) return false;
    try {
        const m = JSON.parse(fs.readFileSync(marker, "utf8"));
        return m.sha256 === info.sha256 && m.size === info.size;
    } catch {
        return false;
    }
}
function pythonExe() {
    return vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
}
function runPip(args, timeoutMs) {
    return new Promise((resolve) => {
        cp.execFile(pythonExe(), args, { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
            const out = String(stdout || "") + "\n" + String(stderr || "");
            if (err) resolve({ ok: false, output: out + "\n" + (err.message || "") });
            else resolve({ ok: true, output: out });
        });
    });
}
async function installWheel(ctx, wheelPath, opts) {
    const info = probeWheel(wheelPath);
    if (!info) throw new Error(`Not a valid wheel: ${wheelPath}`);
    const slot = installSlot(ctx, info);
    if (!opts?.force && isInstalled(slot, info)) {
        return { info, pythonPath: pythonExe(), sitePath: slot, cacheDir: cacheRoot(ctx), fresh: false };
    }
    if (fs.existsSync(slot)) fs.rmSync(slot, { recursive: true, force: true });
    fs.mkdirSync(slot, { recursive: true });
    opts?.progress?.report({ message: `Installing ${info.name} ${info.version} into isolated cache...` });
    const args = [
        "-m",
        "pip",
        "install",
        "--no-deps",
        "--no-warn-script-location",
        "--no-cache-dir",
        "--target",
        slot,
        wheelPath,
    ];
    const r = await runPip(args, 120000);
    if (!r.ok) {
        try {
            fs.rmSync(slot, { recursive: true, force: true });
        } catch {}
        throw new Error(`pip install failed:\n${r.output.slice(-2000)}`);
    }
    fs.writeFileSync(
        path.join(slot, ".seraplot-wheel.json"),
        JSON.stringify(
            {
                sha256: info.sha256,
                size: info.size,
                version: info.version,
                wheelPath,
                installedAt: Date.now(),
            },
            null,
            2,
        ),
    );
    return { info, pythonPath: pythonExe(), sitePath: slot, cacheDir: cacheRoot(ctx), fresh: true };
}
function getActiveWheelPath() {
    const cfg = vscode.workspace.getConfiguration("seraplot").get("wheelPath", "").trim();
    if (!cfg) return undefined;
    if (!fs.existsSync(cfg)) return undefined;
    return cfg;
}
async function pickWheel() {
    const picked = await vscode.window.showOpenDialog({
        canSelectFiles: true,
        canSelectMany: false,
        filters: { Wheel: ["whl"] },
        title: "Select a SeraPlot wheel",
        openLabel: "Use this wheel",
    });
    if (!picked || picked.length === 0) return undefined;
    return picked[0].fsPath;
}
function listInstalledWheels(ctx) {
    const root = cacheRoot(ctx);
    if (!fs.existsSync(root)) return [];
    const out = [];
    for (const e of fs.readdirSync(root)) {
        const slot = path.join(root, e);
        const marker = path.join(slot, ".seraplot-wheel.json");
        if (fs.existsSync(marker)) {
            try {
                out.push({ slot, info: JSON.parse(fs.readFileSync(marker, "utf8")) });
            } catch {}
        }
    }
    return out.sort((a, b) => (b.info.installedAt || 0) - (a.info.installedAt || 0));
}
function clearWheelCache(ctx) {
    const root = cacheRoot(ctx);
    if (!fs.existsSync(root)) return 0;
    let n = 0;
    for (const e of fs.readdirSync(root)) {
        const slot = path.join(root, e);
        try {
            fs.rmSync(slot, { recursive: true, force: true });
            n++;
        } catch {}
    }
    return n;
}
function watchWheel(wheelPath, onChange) {
    const w = vscode.workspace.createFileSystemWatcher(wheelPath, false, false, false);
    const fire = () => {
        try {
            onChange();
        } catch {}
    };
    w.onDidChange(fire);
    w.onDidCreate(fire);
    w.onDidDelete(fire);
    return w;
}
