# Contributing

Thanks for helping SeraPlot for VS Code.

1. Fork or branch from `main` — `main` is protected, every change lands through a pull request.
2. `npm ci`, then `npm run sync-wasm -- <path to a Sera-workspace checkout>` to pull the current engine.
3. Press `F5` in VS Code to launch an Extension Development Host and try your change.
4. Keep commits small and focused, use [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `ci:`…).
5. Open a pull request; CI must package the extension successfully before merge.

## Layout

```
src/
├── extension.js        activate / deactivate, command and view registration
├── state.js            the few values shared across modules (active preview, providers, status items)
├── catalog/            introspected SeraPlot catalog, its Python probe and the Chart Studio view of it
├── commands/           editor commands (insert chart, config, demo, export)
├── editor/             reading the active document (imports, literals, context)
├── install/            SeraPlot install, update and version lookup on PyPI, npm and NuGet
├── panels/             webview panels: Chart Studio, gallery, theme studio, WASM playground, system monitor
├── preview/            live preview surface, language runners (Python, Node, .NET) and HTML wrappers
├── snippets/           code generation for charts, kwargs and chainable methods
├── store/              persisted favorites, folders, colors and home layout
├── ui/                 icons and shared CSS
├── util/               language helpers, HTML escaping, spawn environment
├── views/              sidebar tree and webview views
└── wheel/              local wheel install, switching and status
```

Before pushing: `npm run lint`, `npm run format:check` and `npm test` — the test activates the extension against a stubbed VS Code API and checks that every command and view declared in `package.json` is registered.

Bugs and ideas go to [Issues](https://github.com/SeraWorkspace/seraplot-extention-vsce/issues). Questions and show-and-tell go to [Sera-workspace discussions](https://github.com/SeraWorkspace/Sera-workspace/discussions).
