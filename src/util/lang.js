"use strict";

const SUPPORTED_LANGS = { python: "Python", csharp: "C#", javascript: "JavaScript", typescript: "TypeScript" };

function isSupportedLang(id) {
    return !!id && Object.prototype.hasOwnProperty.call(SUPPORTED_LANGS, id);
}

function langLabel(id) {
    return SUPPORTED_LANGS[id] || id;
}

function langWhenClause() {
    return Object.keys(SUPPORTED_LANGS)
        .map((id) => `resourceLangId == ${id}`)
        .join(" || ");
}

const LANG_EXT = { python: ".py", csharp: ".cs", javascript: ".js", typescript: ".ts" };

Object.assign(module.exports, { SUPPORTED_LANGS, isSupportedLang, langLabel, langWhenClause, LANG_EXT });
