"use strict";

const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const runtimeCatalog = require("../catalog/runtime");
const vscode = require("vscode");

const versionsModule = require("./versions");
const state = require("../state");
const wheelStatus = require("../wheel/status");

async function pickNpmTargetDir() {
    const folders = vscode.workspace.workspaceFolders || [];
    if (!folders.length) return null;
    const withPkg = folders.filter((f) => fs.existsSync(path.join(f.uri.fsPath, "package.json")));
    const candidates = withPkg.length ? withPkg : folders;
    if (candidates.length === 1) return candidates[0].uri.fsPath;
    const pick = await vscode.window.showQuickPick(
        candidates.map((f) => ({ label: f.name, description: f.uri.fsPath, dir: f.uri.fsPath })),
        { placeHolder: "Install into which workspace folder?" },
    );
    return pick ? pick.dir : null;
}

async function pickCsprojTarget() {
    const found = await vscode.workspace.findFiles("**/*.csproj", "**/node_modules/**", 25);
    if (!found.length) return null;
    if (found.length === 1) return found[0].fsPath;
    const pick = await vscode.window.showQuickPick(
        found.map((u) => ({ label: path.basename(u.fsPath), description: u.fsPath, file: u.fsPath })),
        { placeHolder: "Add the package to which .csproj?" },
    );
    return pick ? pick.file : null;
}

function autoInstallSeraplotSilent() {
    const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
    cp.execFile(py, ["-m", "pip", "install", "-q", "seraplot"], (err) => {
        if (!err) return;
        vscode.window.showErrorMessage("Failed to auto-install seraplot: " + err.message);
    });
}

async function autoInstallSeraplot() {
    const source = await vscode.window.showQuickPick(
        [
            { label: "Python (PyPI)", description: "pip install seraplot", id: "pypi" },
            { label: "Node.js / JS / TS (npm)", description: "npm install seraplot", id: "npm" },
            { label: "C# (NuGet)", description: "dotnet add package SeraPlot", id: "nuget" },
        ],
        { placeHolder: "Install / update SeraPlot for which language?" },
    );
    if (!source) return;
    let versions = [];
    try {
        versions = await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: "SeraPlot: fetching available versions…" },
            () => {
                if (source.id === "pypi") return versionsModule.fetchPyPIVersions();
                if (source.id === "npm") return versionsModule.fetchNpmVersions();
                return versionsModule.fetchNuGetVersions();
            },
        );
    } catch (e) {
        vscode.window.showErrorMessage("SeraPlot: couldn't fetch available versions — " + e.message);
        return;
    }
    if (!versions.length) {
        vscode.window.showErrorMessage("SeraPlot: no versions found on the registry.");
        return;
    }
    const picks = [
        { label: "Latest", description: versions[0], version: "" },
        ...versions.map((v) => ({ label: v, version: v })),
    ];
    const versionPick = await vscode.window.showQuickPick(picks, {
        placeHolder: `Which version? (latest is ${versions[0]})`,
    });
    if (!versionPick) return;
    const version = versionPick.version;
    if (source.id === "pypi") {
        const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
        const spec = version ? `seraplot==${version}` : "seraplot";
        await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: `SeraPlot: installing ${spec} via pip…` },
            () =>
                new Promise((resolve) => {
                    cp.execFile(
                        py,
                        ["-m", "pip", "install", "-q", "--upgrade", spec],
                        { timeout: 180000 },
                        (err, _stdout, stderr) => {
                            if (err) {
                                vscode.window.showErrorMessage(
                                    "SeraPlot: pip install failed — " +
                                        (stderr || err.message).toString().slice(0, 400),
                                );
                                resolve();
                                return;
                            }
                            (0, runtimeCatalog.invalidateCatalog)(state.extCtx);
                            (0, runtimeCatalog.loadCatalog)(state.extCtx, { force: true }).then((cat) => {
                                if (state.galleryProvider) state.galleryProvider.refresh();
                                if (state.homeProvider) state.homeProvider.setVersion(cat.version, cat.charts.length);
                                wheelStatus.refreshWheelStatus();
                                vscode.window.showInformationMessage(`SeraPlot: ${spec} installed.`);
                                resolve();
                            });
                        },
                    );
                }),
        );
        return;
    }
    if (source.id === "npm") {
        const dir = await pickNpmTargetDir();
        if (!dir) {
            vscode.window.showWarningMessage("SeraPlot: open a workspace folder first.");
            return;
        }
        const spec = version ? `seraplot@${version}` : "seraplot";
        await vscode.window.withProgress(
            {
                location: vscode.ProgressLocation.Notification,
                title: `SeraPlot: npm install ${spec} in ${path.basename(dir)}…`,
            },
            () =>
                new Promise((resolve) => {
                    cp.execFile(
                        process.platform === "win32" ? "npm.cmd" : "npm",
                        ["install", spec],
                        { cwd: dir, timeout: 180000 },
                        (err, _stdout, stderr) => {
                            if (err)
                                vscode.window.showErrorMessage(
                                    "SeraPlot: npm install failed — " +
                                        (stderr || err.message).toString().slice(0, 400),
                                );
                            else vscode.window.showInformationMessage(`SeraPlot: ${spec} installed in ${dir}.`);
                            resolve();
                        },
                    );
                }),
        );
        return;
    }
    const csproj = await pickCsprojTarget();
    if (!csproj) {
        vscode.window.showWarningMessage("SeraPlot: no .csproj found in this workspace.");
        return;
    }
    const dotnet = vscode.workspace.getConfiguration("seraplot").get("dotnetPath", "dotnet");
    const args = ["add", csproj, "package", "SeraPlot"];
    if (version) args.push("--version", version);
    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: `SeraPlot: dotnet add package SeraPlot in ${path.basename(csproj)}…`,
        },
        () =>
            new Promise((resolve) => {
                cp.execFile(dotnet, args, { timeout: 180000 }, (err, _stdout, stderr) => {
                    if (err)
                        vscode.window.showErrorMessage(
                            "SeraPlot: dotnet add package failed — " + (stderr || err.message).toString().slice(0, 400),
                        );
                    else vscode.window.showInformationMessage(`SeraPlot: added to ${path.basename(csproj)}.`);
                    resolve();
                });
            }),
    );
}

function checkPyPIUpdate() {
    const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
    cp.execFile(py, ["-c", "import seraplot; print(seraplot.__version__)"], { timeout: 5000 }, (err, stdout) => {
        const current = err ? null : String(stdout).trim();
        const https = require("https");
        const req = https.get(
            "https://pypi.org/pypi/seraplot/json",
            { headers: { "User-Agent": "seraplot-vscode" } },
            (res) => {
                let raw = "";
                res.on("data", (d) => {
                    raw += d;
                });
                res.on("end", () => {
                    try {
                        const latest = JSON.parse(raw)?.info?.version;
                        if (!latest || latest === current) return;
                        cp.execFile(
                            py,
                            ["-m", "pip", "install", "-q", "--upgrade", "seraplot"],
                            { timeout: 120000 },
                            (e2) => {
                                if (e2) return;
                                (0, runtimeCatalog.invalidateCatalog)(state.extCtx);
                                (0, runtimeCatalog.loadCatalog)(state.extCtx, { force: true }).then((cat) => {
                                    if (state.galleryProvider) state.galleryProvider.refresh();
                                    if (state.homeProvider)
                                        state.homeProvider.setVersion(cat.version, cat.charts.length);
                                    wheelStatus.refreshWheelStatus();
                                });
                            },
                        );
                    } catch {}
                });
            },
        );
        req.on("error", () => {});
        req.end();
    });
}

function checkInstallation() {
    const cfg = vscode.workspace.getConfiguration("seraplot");
    const py = cfg.get("pythonPath", "python");
    const node = cfg.get("nodePath", "node");
    const dotnet = cfg.get("dotnetPath", "dotnet");
    const lines = [];
    let pending = 3;
    function done() {
        pending -= 1;
        if (pending > 0) return;
        vscode.window.showInformationMessage("SeraPlot installation check", { modal: true, detail: lines.join("\n") });
    }
    cp.execFile(py, ["-c", "import seraplot; print(seraplot.__version__)"], { timeout: 8000 }, (err, stdout) => {
        lines.push(
            err
                ? `✗ Python (${py}): seraplot not found — run "Install / Update SeraPlot"`
                : `✓ Python (${py}): seraplot ${String(stdout).trim()}`,
        );
        done();
    });
    cp.execFile(
        node,
        [
            "-e",
            "try{require('seraplot');console.log(require('seraplot/package.json').version);}catch(e){process.exit(1);}",
        ],
        { timeout: 8000 },
        (err, stdout) => {
            lines.push(
                err
                    ? `✗ Node (${node}): 'seraplot' not resolvable from the current workspace — run npm install seraplot there`
                    : `✓ Node (${node}): seraplot ${String(stdout).trim()} resolvable`,
            );
            done();
        },
    );
    cp.execFile(dotnet, ["--version"], { timeout: 8000 }, (err, stdout) => {
        lines.push(
            err ? `✗ .NET (${dotnet}): dotnet CLI not found` : `✓ .NET (${dotnet}): SDK ${String(stdout).trim()}`,
        );
        done();
    });
}

function uninstallSeraplot() {
    const py = vscode.workspace.getConfiguration("seraplot").get("pythonPath", "python");
    vscode.window.showQuickPick(["Yes", "No"], { placeHolder: "Uninstall seraplot?" }).then((choice) => {
        if (choice !== "Yes") return;
        cp.execFile(py, ["-m", "pip", "uninstall", "-y", "-q", "seraplot"], (err) => {
            if (err) vscode.window.showErrorMessage("Failed to uninstall seraplot: " + err.message);
            else vscode.window.showInformationMessage("SeraPlot uninstalled.");
        });
    });
}

Object.assign(module.exports, {
    pickNpmTargetDir,
    pickCsprojTarget,
    autoInstallSeraplotSilent,
    autoInstallSeraplot,
    checkPyPIUpdate,
    checkInstallation,
    uninstallSeraplot,
});
