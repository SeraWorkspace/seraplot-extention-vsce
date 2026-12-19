"use strict";

const test = require("node:test");
const assert = require("node:assert");
const Module = require("module");
const path = require("path");

const pkg = require("../package.json");

function recorder(calls, prefix) {
    return new Proxy(function () {}, {
        get(_, key) {
            if (key === "then" || typeof key === "symbol") return undefined;
            return recorder(calls, `${prefix}.${String(key)}`);
        },
        set() {
            return true;
        },
        apply(_, __, args) {
            calls.push([prefix, args]);
            return recorder(calls, `${prefix}()`);
        },
        construct() {
            return recorder(calls, `new ${prefix}`);
        },
    });
}

async function activateOnce() {
    const calls = [];
    const load = Module._load;
    const stubs = {
        vscode: recorder(calls, "vscode"),
        child_process: recorder(calls, "child_process"),
        https: recorder(calls, "https"),
        http: recorder(calls, "http"),
    };
    Module._load = function (request, parent, isMain) {
        return stubs[request] || load.call(this, request, parent, isMain);
    };
    try {
        const store = new Map();
        const memento = { get: (k, d) => (store.has(k) ? store.get(k) : d), update: async (k, v) => store.set(k, v) };
        const root = path.resolve(__dirname, "..");
        const extension = require(path.join(root, pkg.main));
        await Promise.race([
            extension.activate({
                subscriptions: [],
                globalState: memento,
                workspaceState: memento,
                extensionPath: root,
                globalStorageUri: { fsPath: root },
                asAbsolutePath: (p) => path.join(root, p),
            }),
            new Promise((resolve) => setTimeout(resolve, 500)),
        ]);
        return { calls, extension };
    } finally {
        Module._load = load;
    }
}

let activation;

const activate = () => (activation ??= activateOnce());

const registered = (calls, api) => calls.filter(([name]) => name.endsWith(api)).map(([, args]) => args[0]);

test("every declared command is registered on activation, and nothing else", async () => {
    const { calls } = await activate();
    const declared = pkg.contributes.commands.map((c) => c.command).sort();
    assert.deepStrictEqual(registered(calls, "registerCommand").sort(), declared);
});

test("every declared view gets a provider", async () => {
    const { calls } = await activate();
    const views = Object.values(pkg.contributes.views)
        .flat()
        .map((v) => v.id)
        .sort();
    const provided = [
        ...registered(calls, "registerWebviewViewProvider"),
        ...registered(calls, "registerTreeDataProvider"),
        ...registered(calls, "createTreeView"),
    ];
    assert.deepStrictEqual([...new Set(provided)].sort(), views);
});

test("the extension exposes activate and deactivate", async () => {
    const { extension } = await activate();
    assert.strictEqual(typeof extension.activate, "function");
    assert.strictEqual(typeof extension.deactivate, "function");
});
