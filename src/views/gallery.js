"use strict";

const runtimeCatalog = require("../catalog/runtime");
const vscode = require("vscode");

const state = require("../state");
const library = require("../store/library");

function chartMatchesQuery(c, q) {
    if (!q) return true;
    const hay = (c.label + " " + c.id + " " + c.group).toLowerCase();
    return hay.includes(q.toLowerCase());
}

class GalleryItem extends vscode.TreeItem {
    constructor(payload) {
        super("", vscode.TreeItemCollapsibleState.None);
        this.payload = payload;
        if (payload.kind === "group") {
            this.label = `${payload.group}  \u00b7  ${payload.children.length}`;
            this.collapsibleState = vscode.TreeItemCollapsibleState.Collapsed;
            this.contextValue = "group";
            if (payload.icon) this.iconPath = new vscode.ThemeIcon(payload.icon);
        } else if (payload.kind === "folder") {
            this.label = `${payload.folder.name}  \u00b7  ${payload.folder.items.length}`;
            this.collapsibleState = vscode.TreeItemCollapsibleState.Collapsed;
            this.contextValue = "folder";
            this.iconPath = new vscode.ThemeIcon("folder");
        } else if (payload.kind === "newFolder") {
            this.label = "+ New Folder\u2026";
            this.contextValue = "newFolder";
            this.command = { command: "seraplot.createFolder", title: "New Folder" };
            this.iconPath = new vscode.ThemeIcon("add");
        } else if (payload.kind === "chart") {
            const c = payload.chart;
            const fav = library.isFavChart(c.id);
            this.label = c.label;
            this.description = `sp.${c.id}`;
            this.tooltip = `${c.label} (${c.group}) \u2014 click to insert`;
            this.contextValue = payload.inFolder ? "folderChart" : "chart";
            this.iconPath = new vscode.ThemeIcon(
                fav ? "star-full" : payload.hasVariants ? "symbol-class" : "symbol-misc",
            );
            if (payload.hasVariants) {
                this.collapsibleState = vscode.TreeItemCollapsibleState.Collapsed;
            }
            this.command = { command: "seraplot.insertChart", title: "Insert", arguments: [c] };
        } else {
            const vk = payload.variantKey;
            const fav = library.isFavChart(payload.chart.id, vk);
            this.label = vk[0].toUpperCase() + vk.slice(1).replace(/_/g, " ");
            this.description = `variant="${vk}"`;
            this.tooltip = `Insert ${payload.chart.id}(..., variant="${vk}")`;
            this.contextValue = payload.inFolder ? "folderVariant" : "variant";
            this.iconPath = new vscode.ThemeIcon(fav ? "star-full" : "symbol-misc");
            const entry = { ...payload.chart, variant: vk };
            this.command = { command: "seraplot.insertChart", title: "Insert", arguments: [entry] };
        }
    }
}

class GalleryProvider {
    constructor() {
        this._emitter = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._emitter.event;
    }
    refresh() {
        this._emitter.fire();
    }
    getTreeItem(el) {
        return el;
    }
    getChildren(el) {
        const cat = (0, runtimeCatalog.getCachedCatalog)(state.extCtx);
        if (!cat) return [new GalleryItem({ kind: "group", group: "Loading\u2026", children: [] })];
        const findChart = (id) => cat.charts.find((c) => c.id === id);
        if (!el) {
            const out = [];
            const favKeys = library.favCharts();
            if (favKeys.length > 0) {
                const favItems = [];
                for (const key of favKeys) {
                    const [id, vk] = key.split("::");
                    const c = findChart(id);
                    if (!c) continue;
                    if (vk) favItems.push(new GalleryItem({ kind: "variant", chart: c, variantKey: vk }));
                    else {
                        const hasVariants = !!(
                            cat.chart_variants &&
                            cat.chart_variants[c.id] &&
                            cat.chart_variants[c.id].variants.length > 0
                        );
                        favItems.push(new GalleryItem({ kind: "chart", chart: c, hasVariants }));
                    }
                }
                out.push(
                    new GalleryItem({
                        kind: "group",
                        group: "\u2605 Favorites",
                        children: favItems,
                        icon: "star-full",
                        prebuilt: true,
                    }),
                );
            }
            for (const f of library.folders()) out.push(new GalleryItem({ kind: "folder", folder: f }));
            out.push(new GalleryItem({ kind: "newFolder" }));
            const groups = new Map();
            for (const c of cat.charts) {
                if (!chartMatchesQuery(c, state.gallerySearchQuery)) continue;
                if (!groups.has(c.group)) groups.set(c.group, []);
                groups.get(c.group).push(c);
            }
            for (const [g, list] of groups) out.push(new GalleryItem({ kind: "group", group: g, children: list }));
            return out;
        }
        if (el.payload.kind === "group") {
            if (el.payload.prebuilt) return el.payload.children;
            return el.payload.children.map((c) => {
                const hasVariants = !!(
                    cat.chart_variants &&
                    cat.chart_variants[c.id] &&
                    cat.chart_variants[c.id].variants.length > 0
                );
                return new GalleryItem({ kind: "chart", chart: c, hasVariants });
            });
        }
        if (el.payload.kind === "folder") {
            const out = [];
            for (const key of el.payload.folder.items) {
                const [id, vk] = key.split("::");
                const c = findChart(id);
                if (!c) continue;
                if (vk)
                    out.push(
                        new GalleryItem({ kind: "variant", chart: c, variantKey: vk, inFolder: el.payload.folder.id }),
                    );
                else
                    out.push(
                        new GalleryItem({
                            kind: "chart",
                            chart: c,
                            hasVariants: false,
                            inFolder: el.payload.folder.id,
                        }),
                    );
            }
            return out;
        }
        if (el.payload.kind === "chart" && el.payload.hasVariants) {
            const p = el.payload;
            const cv = cat.chart_variants[p.chart.id];
            return cv.variants.map((v) => new GalleryItem({ kind: "variant", chart: p.chart, variantKey: v.key }));
        }
        return [];
    }
}

Object.assign(module.exports, { chartMatchesQuery, GalleryItem, GalleryProvider });
