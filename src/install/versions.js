"use strict";

function fetchJson(url) {
    return new Promise((resolve, reject) => {
        const https = require("https");
        const req = https.get(url, { headers: { "User-Agent": "seraplot-vscode" } }, (res) => {
            let raw = "";
            res.on("data", (d) => (raw += d));
            res.on("end", () => {
                try {
                    resolve(JSON.parse(raw));
                } catch (e) {
                    reject(e);
                }
            });
        });
        req.on("error", reject);
        req.end();
    });
}

function sortVersionsDesc(versions) {
    return versions.slice().sort((a, b) => {
        const pa = String(a)
            .split(/[.-]/)
            .map((n) => parseInt(n, 10));
        const pb = String(b)
            .split(/[.-]/)
            .map((n) => parseInt(n, 10));
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
            const na = Number.isFinite(pa[i]) ? pa[i] : -1;
            const nb = Number.isFinite(pb[i]) ? pb[i] : -1;
            if (na !== nb) return nb - na;
        }
        return 0;
    });
}

async function fetchPyPIVersions() {
    const data = await fetchJson("https://pypi.org/pypi/seraplot/json");
    return sortVersionsDesc(
        Object.keys(data.releases || {}).filter(
            (v) => (data.releases[v] || []).length > 0 && !(data.releases[v] || []).every((f) => f.yanked),
        ),
    );
}

async function fetchNpmVersions() {
    const data = await fetchJson("https://registry.npmjs.org/seraplot");
    return sortVersionsDesc(Object.keys(data.versions || {}));
}

async function fetchNuGetVersions() {
    const data = await fetchJson("https://api.nuget.org/v3-flatcontainer/seraplot/index.json");
    return sortVersionsDesc(data.versions || []);
}

Object.assign(module.exports, { fetchJson, sortVersionsDesc, fetchPyPIVersions, fetchNpmVersions, fetchNuGetVersions });
