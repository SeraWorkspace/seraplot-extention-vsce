"use strict";

const fs = require("fs");
const path = require("path");
const wheelLoader = require("../wheel/loader");

const state = require("../state");

function buildSpawnEnv(cat) {
    const env = { ...process.env };
    if (cat.source === "wheel" && cat.wheelPath) {
        try {
            const probed = (0, wheelLoader.probeWheel)(cat.wheelPath);
            if (probed && state.extCtx) {
                const slot = path.join(
                    state.extCtx.globalStorageUri.fsPath,
                    "wheel-cache",
                    `${probed.name}-${probed.version}-${probed.sha256}`,
                );
                if (fs.existsSync(slot)) {
                    const sep = process.platform === "win32" ? ";" : ":";
                    env.PYTHONPATH = env.PYTHONPATH ? `${slot}${sep}${env.PYTHONPATH}` : slot;
                }
            }
        } catch {}
    }
    return env;
}

Object.assign(module.exports, { buildSpawnEnv });
