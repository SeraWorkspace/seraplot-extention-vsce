<p align="center">
  <img src="https://raw.githubusercontent.com/SeraWorkspace/seraplot-extention-vsce/main/logo_banner.png" alt="SeraPlot for VS Code" width="640">
</p>

<p align="center">
  <a href="https://github.com/SeraWorkspace/seraplot-extention-vsce/releases/latest"><img src="https://img.shields.io/github/v/release/SeraWorkspace/seraplot-extention-vsce?label=vsix&color=6366f1" alt="Latest release"></a>
  <a href="https://github.com/SeraWorkspace/seraplot-extention-vsce/actions/workflows/ci.yml"><img src="https://github.com/SeraWorkspace/seraplot-extention-vsce/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/SeraWorkspace/Sera-workspace"><img src="https://img.shields.io/badge/engine-SeraPlot-0f172a" alt="SeraPlot engine"></a>
  <a href="https://github.com/SeraWorkspace/seraplot-extention-vsce/blob/main/LICENSE.txt"><img src="https://img.shields.io/badge/license-MIT-22c55e" alt="MIT"></a>
</p>

<p align="center">
  <a href="https://seraworkspace.github.io/Sera-workspace/tooling/vscode.html"><b>Extension guide</b></a> ·
  <a href="https://seraworkspace.github.io/Sera-workspace/">Official site</a> ·
  <a href="https://seraworkspace.github.io/Sera-workspace/getting-started/installation.html">Getting started</a> ·
  <a href="https://seraworkspace.github.io/Sera-workspace/showcase.html">Chart catalog</a> ·
  <a href="https://seraworkspace.github.io/Sera-workspace/getting-started/chart-methods.html">Chart methods</a> ·
  <a href="https://github.com/SeraWorkspace/Sera-workspace/discussions">Discussions</a>
</p>

<p align="center"><b>Write SeraPlot charts in VS Code and watch them render as you save.</b><br>
Live preview for Python files, a gallery of every chart, a visual theme studio, snippets and a WebAssembly playground that runs without Python.</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/feur25/seraplot-documentation/main/seraplot-demo.gif" alt="SeraPlot Live Preview rendering a chart beside the Python file in VS Code" width="820">
</p>

## Install

- **From a release**: download the latest `seraplot-vscode-*.vsix` from [Releases](https://github.com/SeraWorkspace/seraplot-extention-vsce/releases/latest), then run `code --install-extension seraplot-vscode-<version>.vsix` (or *Extensions → … → Install from VSIX*).
- **From the marketplace**: search for **SeraPlot** in the Extensions view.

Every release ships the SeraPlot WebAssembly engine that is current on [Sera-workspace](https://github.com/SeraWorkspace/Sera-workspace) at the time of the release, so the built-in playground always matches the latest charts.

## Build it yourself

```bash
git clone https://github.com/SeraWorkspace/seraplot-extention-vsce
git clone --depth 1 https://github.com/SeraWorkspace/Sera-workspace
cd seraplot-extention-vsce
npm ci
npm run sync-wasm -- ../Sera-workspace
npx vsce package --no-dependencies
```

Releasing is a tag away: bump `version` in `package.json`, add a `CHANGELOG.md` entry, open a pull request, and once merged push the matching `v<version>` tag. The release workflow packages the vsix, attaches it to a GitHub release and publishes to the VS Code Marketplace and Open VSX when the `VSCE_PAT` / `OVSX_PAT` secrets are set.

## About

Live preview, gallery, theme studio and snippets for **SeraPlot** — high-performance
Rust/Python charts.

## Why this extension

If you want to create charts live and get instant previews, this addon is made for you.
A bit of context: this tool is a companion to my original library called SeraPlot. I’ve been developing the framework for over a year now. It was created to address my own needs — a fully-featured, highly customizable data tool, a real all-in-one solution: data visualization, neural networks, machine learning, and more.

The goal is to avoid having a billion imports, be 2x to thousands of times faster and lighter, and remain portable across multiple languages. If you enjoy coding in C# (because honestly, it’s better), go for it — it’s available there as well. (It’s on [NuGet](https://www.nuget.org/packages/SeraPlot): `dotnet add package SeraPlot`.)

I work on this alone in my spare time, so progress can take a while. If you want more information, feel free to check out the documentation — it’s available in both English and French and goes into much more detail about the tool. I still try to update the extension once a week.

Documentation: <https://seraworkspace.github.io/Sera-workspace/tooling/vscode.html>

## Highlights

- **Activity bar panel** — a SeraPlot icon in the left rail with quick actions, the full chart gallery and your recent previews
- **Live Preview** — render any Python file in a side panel, auto-reload on save
- **Theme Studio** — visual editor for every `sp.config(...)` option (palette, fonts, sizes, animation, locale, gridlines, …) with one-click copy/insert
- **Gallery** — searchable cards for **50+** chart types (2D, 3D, statistical, maps, ML)
- **Snippets** — `sp…` prefixes for every chart, plus AutoML, drift, pipelines, GridSearchCV
- **Status bar** — one-click Live Preview from anywhere
- **Export** — save the current chart as a standalone HTML file

## Quick start

1. Install [`seraplot`](https://pypi.org/project/seraplot/) in your Python environment:
   ```
   pip install seraplot
   ```
2. Set `seraplot.pythonPath` in settings to the interpreter where SeraPlot is installed.
3. Click the **SeraPlot** icon in the activity bar → **Live Preview** (or use `Ctrl+Shift+P` → *SeraPlot: Live Preview*).

## Commands

| Command | Description |
|---|---|
| `SeraPlot: Live Preview` | Render the active Python file in a webview |
| `SeraPlot: Refresh Preview` | Force re-render |
| `SeraPlot: Open Theme Studio` | Visual `sp.config(...)` editor |
| `SeraPlot: Open Gallery` | Browse and insert any chart |
| `SeraPlot: Insert Chart…` | Quick-pick a chart and insert at cursor |
| `SeraPlot: Insert sp.config(…)` | Insert a fully expanded config block |
| `SeraPlot: New Demo File` | Create a starter scratch file |
| `SeraPlot: Export Preview as HTML` | Save the rendered chart |
| `SeraPlot: Check Installation` | Verify Python + SeraPlot are reachable |

## Settings

| Key | Default | Description |
|---|---|---|
| `seraplot.pythonPath` | `python` | Interpreter used for previews |
| `seraplot.autoReload` | `true` | Re-render on save |
| `seraplot.previewColumn` | `beside` | Where to open the preview panel |
| `seraplot.previewOnOpen` | `false` | Open preview when a `.py` file is opened |
| `seraplot.timeout` | `30000` | Preview script timeout (ms) |
| `seraplot.defaultPalette` | indigo / rose / emerald / amber / violet / cyan | Theme Studio default palette |
| `seraplot.defaultBackground` | `#0f172a` | Theme Studio default background |
| `seraplot.statusBar` | `true` | Show the SeraPlot status-bar item |

## Snippets (excerpt)

`spi`, `spdemo`, `spconfig`, `spbar`, `sphbar`, `spline`, `spscatter`, `sphist`, `sppie`, `spdonut`,
`spheatmap`, `spbox`, `spviolin`, `spkde`, `spradar`, `spfunnel`, `spwaterfall`, `spcandle`,
`spscatter3d`, `spbar3d`, `spglobe`, `spmap`, `spchoro`, `spkmeans`, `spdbscan`,
`spauto`, `spdrift`, `spfacet`, `spgrid`, `sppipe`, `sptts`, …

> Logo design by [SevenSoftware7](https://github.com/AxelSevenS).

> Extension make it by : [feur25](https://github.com/feur25)

> Documentation : <https://seraworkspace.github.io/Sera-workspace/>

<p align="center">
  <a href="https://seraworkspace.github.io/Sera-workspace/"><img src="https://i.ibb.co/WpF73657/logo-banner.png" alt="Seraplot Banner" border="0"></a>
</p>

## Links

| | |
|---|---|
| **Official site** | [seraworkspace.github.io/Sera-workspace](https://seraworkspace.github.io/Sera-workspace/) · [Extension guide](https://seraworkspace.github.io/Sera-workspace/tooling/vscode.html) |
| **Docs** | [Getting started](https://seraworkspace.github.io/Sera-workspace/getting-started/installation.html) · [Chart catalog](https://seraworkspace.github.io/Sera-workspace/showcase.html) · [Chart methods](https://seraworkspace.github.io/Sera-workspace/getting-started/chart-methods.html) |
| **Examples** | [Notebook examples](https://github.com/SeraWorkspace/notebook-sera) |
| **SeraPlot** | [Sera-workspace](https://github.com/SeraWorkspace/Sera-workspace) · [PyPI](https://pypi.org/project/seraplot/) · [npm](https://www.npmjs.com/package/seraplot) · [NuGet](https://www.nuget.org/packages/SeraPlot) · [Maven Central](https://central.sonatype.com/artifact/io.github.feur25/seraplot) |
| **Sera Desktop** | [Guide](https://seraworkspace.github.io/Sera-workspace/tooling/desktop.html) · [Repository](https://github.com/SeraWorkspace/sera-desktop) |
| **Community** | [Discussions](https://github.com/SeraWorkspace/Sera-workspace/discussions) · [Extension issues](https://github.com/SeraWorkspace/seraplot-extention-vsce/issues) · [Contributing](https://github.com/SeraWorkspace/seraplot-extention-vsce/blob/main/CONTRIBUTING.md) · [Changelog](https://github.com/SeraWorkspace/seraplot-extention-vsce/blob/main/CHANGELOG.md) · [Releases](https://github.com/SeraWorkspace/seraplot-extention-vsce/releases) |

## License

MIT

