import { readFileSync, statSync } from "node:fs";

const checks = [
  ["media/seraplot-web.js", (text) => text.includes("window.SeraplotWASM")],
  ["media/seraplot_bg.wasm", (bytes) => bytes.subarray(0, 4).toString("hex") === "0061736d"],
];

for (const [file, valid] of checks) {
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  if (size === 0 || !valid(file.endsWith(".js") ? readFileSync(file, "utf8") : readFileSync(file))) {
    console.error(`${file} is missing or not a SeraPlot bundle, run npm run sync-wasm first`);
    process.exit(1);
  }
}
console.log("wasm bundle ready");
