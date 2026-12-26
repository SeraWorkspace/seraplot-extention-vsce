"use strict";

const test = require("node:test");
const assert = require("node:assert");
const cp = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PROBE = path.resolve(__dirname, "..", "src", "catalog", "introspect.py");

const LIBRARY = `
class Chart:
    def title(self, text: str = ""):
        return Chart()

    def save(self, path: str = ""):
        with open(path + ".html", "w") as page:
            page.write("chart")


def bar(*args, **kwargs):
    return Chart()
`;

const PYTHONS = ["python3", "python"];

const findPython = () => PYTHONS.find((name) => cp.spawnSync(name, ["-c", ""]).status === 0);

function temporaryFolder(context, name) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), `seraplot_test_${name}_`));

    context.after(() => fs.rmSync(folder, { recursive: true, force: true }));

    return folder;
}

test("reading the catalog leaves the current folder untouched", (context) => {
    const python = findPython();
    const library = temporaryFolder(context, "library");
    const workspace = temporaryFolder(context, "workspace");

    assert.ok(python, "python is required to test the catalog probe");
    fs.writeFileSync(path.join(library, "seraplot.py"), LIBRARY);

    const run = cp.spawnSync(python, [PROBE], {
        cwd: workspace,
        encoding: "utf8",
        env: { ...process.env, PYTHONPATH: library },
    });
    const catalog = JSON.parse(run.stdout);

    assert.deepStrictEqual(
        catalog.chart_methods.map((method) => method.name),
        ["title"],
    );
    assert.deepStrictEqual(catalog.chain_terminals, ["save"]);
    assert.deepStrictEqual(fs.readdirSync(workspace), []);
});
