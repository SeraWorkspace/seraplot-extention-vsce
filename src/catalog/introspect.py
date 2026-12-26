import ast
import inspect
import io
import json
import os
import shutil
import sys
import tempfile
import warnings
from contextlib import contextmanager

_real_stdout = sys.stdout
sys.stdout = io.StringIO()
sys.stderr = io.StringIO()
warnings.filterwarnings("ignore")

try:
    import seraplot as sp
except Exception as e:
    sys.stdout = _real_stdout
    sys.stdout.write(json.dumps({"error": "seraplot import failed: " + repr(e)}))
    sys.exit(0)

try:
    sp.set_auto_display(False)
except Exception:
    pass


def kind_from_value(v):
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, int):
        return "int"
    if isinstance(v, float):
        return "float"
    if isinstance(v, str):
        s = v.strip()
        if s.startswith("#") and len(s) in (4, 7, 9):
            return "color_str"
        return "string"
    if isinstance(v, (list, tuple, dict)):
        return "json"
    return "string"


def serialize_default(v):
    if v is inspect.Parameter.empty or v is None:
        return None
    if isinstance(v, (bool, int, float, str)):
        return v
    if isinstance(v, (list, tuple)):
        try:
            json.dumps(list(v))
            return list(v)
        except Exception:
            return None
    if isinstance(v, dict):
        try:
            json.dumps(v)
            return v
        except Exception:
            return None
    return None


def parse_signature(fn):
    try:
        sig = inspect.signature(fn)
    except (TypeError, ValueError):
        return None, [], [], "(...)", False
    params, kwargs_struct, has_var_kw = [], [], False
    for name, p in sig.parameters.items():
        if name in ("self", "cls"):
            continue
        if p.kind == inspect.Parameter.VAR_KEYWORD:
            has_var_kw = True
            continue
        if p.kind == inspect.Parameter.VAR_POSITIONAL:
            continue
        if p.default is inspect.Parameter.empty:
            params.append(name)
        else:
            d = p.default
            kwargs_struct.append({
                "key": name,
                "kind": kind_from_value(d) if d is not None else "string",
                "default": serialize_default(d),
            })
    sig_str = str(sig) + (" + **kwargs" if has_var_kw else "")
    return sig, params, kwargs_struct, sig_str, has_var_kw


def alias_index():
    by_id = {}
    canonical = {}
    for name in dir(sp):
        if name.startswith("_"):
            continue
        obj = getattr(sp, name, None)
        if not callable(obj):
            continue
        key = id(obj)
        by_id.setdefault(key, []).append(name)
    for key, names in by_id.items():
        names.sort(key=lambda n: (n.startswith("build_"), len(n), n))
        head = names[0]
        for n in names:
            canonical[n] = head
    return canonical


def chart_group(name):
    n = name.lower()
    if n.endswith("3d"):
        return "3D"
    if "map" in n or "globe" in n or "choropleth" in n:
        return "Geo"
    if any(k in n for k in ("kmeans", "dbscan", "isolation")):
        return "ML"
    if any(k in n for k in ("heat", "box", "violin", "kde", "ridge", "hist")):
        return "Statistical"
    return "2D"


canonical = alias_index()
_aliases_by_head = {}
for _alias_name, _alias_head in canonical.items():
    if _alias_name == _alias_head:
        continue
    _aliases_by_head.setdefault(_alias_head, []).append(_alias_name)
for _h in _aliases_by_head:
    _aliases_by_head[_h].sort()
ml_registry = {}
try:
    raw = sp.ml_registry()
    if isinstance(raw, dict):
        ml_registry = {str(k): list(v) for k, v in raw.items()}
except Exception:
    pass

ml_class_lookup = {n: cat for cat, names in ml_registry.items() for n in names}


def first_doc_line(obj):
    try:
        d = inspect.getdoc(obj)
        if d:
            return d.strip().splitlines()[0][:200]
    except Exception:
        pass
    return ""


ChartCls = getattr(sp, "Chart", None)
chain_method_specs = []
chain_method_names = set()
chain_terminals = set()


def dummy_for_kind(kind):
    if kind == "bool":
        return False
    if kind == "int":
        return 0
    if kind == "float":
        return 0.0
    if kind == "json":
        return []
    return ""


@contextmanager
def scratch_folder():
    origin = os.getcwd()
    folder = tempfile.mkdtemp(prefix="seraplot_probe_")
    os.chdir(folder)

    try:
        yield folder
    finally:
        os.chdir(origin)
        shutil.rmtree(folder, ignore_errors=True)


def try_probe(probe_obj, attr, sig_params, kwargs_struct):
    if probe_obj is None:
        return None
    try:
        m = getattr(probe_obj, attr)
    except Exception:
        return None
    kw_map = {kw["key"]: kw for kw in kwargs_struct}
    candidates = []
    base = []
    for p in sig_params:
        kind = kw_map.get(p, {}).get("kind")
        if kind:
            base.append(dummy_for_kind(kind))
        else:
            base.append(None)
    for fill in (0, 0.0, "", False, [], 1):
        args = [fill if v is None else v for v in base]
        candidates.append(args)
    if not sig_params:
        candidates = [[]]
    for args in candidates:
        try:
            return m(*args)
        except Exception:
            continue
    return None


if ChartCls is not None:
    probe = None
    try:
        probe = sp.bar("p", labels=["a", "b"], values=[1, 2])
    except Exception:
        probe = None
    chart_type_name = type(probe).__name__ if probe is not None else "Chart"
    candidates = sorted(set(dir(ChartCls)) | (set(dir(probe)) if probe is not None else set()))
    for attr in candidates:
        if attr.startswith("_"):
            continue
        try:
            m = getattr(ChartCls, attr, None) or getattr(probe, attr, None)
        except Exception:
            continue
        if not callable(m):
            continue
        sig, sig_params, kwargs_struct, sig_str, _ = parse_signature(m)

        with scratch_folder():
            ret = try_probe(probe, attr, sig_params, kwargs_struct)

        returns_chart = (ret is not None and type(ret).__name__ == chart_type_name)
        if not returns_chart:
            chain_terminals.add(attr)
            continue
        chain_method_names.add(attr)
        chain_method_specs.append({
            "name": attr,
            "signature": sig_str,
            "doc": first_doc_line(m),
            "params": sig_params,
            "kwargs": kwargs_struct,
            "no_args": (not sig_params and not kwargs_struct),
        })


STYLE_KEYS = {
    "width", "height", "palette", "color_hex", "gridlines", "show_text", "hover",
    "x_label", "y_label", "legend_position", "sort_order", "corner_radius",
    "bar_gap", "bargroup_gap", "stroke_width", "dash_pattern", "fill_opacity",
    "marker_size", "gap_threshold", "show_points", "icon_size", "max_icons_per_column",
    "unit_description", "units_per_icon", "symbol", "point_size",
}


def parse_demo_kwargs(demo_src):
    if not isinstance(demo_src, str) or not demo_src.strip():
        return {}
    try:
        call = ast.parse(f"f({demo_src})", mode="eval").body
    except Exception:
        return {}
    out = {}
    for kw in call.keywords:
        try:
            out[kw.arg] = ast.literal_eval(kw.value)
        except Exception:
            continue
    return out


def first_value(d):
    return next(iter(d.values())) if isinstance(d, dict) and d else None


_variant_registry = {}
try:
    raw = sp.chart_variants() if callable(getattr(sp, "chart_variants", None)) else None
    if isinstance(raw, dict):
        _variant_registry = raw
except Exception:
    pass

_required_registry = {}
try:
    raw = sp.required_params() if callable(getattr(sp, "required_params", None)) else None
    if isinstance(raw, dict):
        _required_registry = raw
except Exception:
    pass

_demo_registry = {}
try:
    raw = sp.params() if callable(getattr(sp, "params", None)) else None
    if isinstance(raw, dict):
        _demo_registry = raw
except Exception:
    pass


charts = []
for family, vdata in sorted(_variant_registry.items()):
    if not isinstance(vdata, dict) or family in ml_class_lookup:
        continue
    fn = getattr(sp, family, None)
    if not callable(fn) or inspect.isclass(fn):
        continue

    variant_keys = [v.get("key") for v in (vdata.get("variants") or []) if isinstance(v, dict) and v.get("key")]
    default_variant = vdata.get("default") or (variant_keys[0] if variant_keys else "basic")

    fields_by_variant = _required_registry.get(family) or {}
    fields = fields_by_variant.get(default_variant) or first_value(fields_by_variant) or []
    if not isinstance(fields, list):
        fields = []

    demo_by_variant = _demo_registry.get(family) or {}
    demo_src = demo_by_variant.get(default_variant) or first_value(demo_by_variant)
    demo_vals = parse_demo_kwargs(demo_src)

    data_params = [f for f in fields if f != "title" and f not in STYLE_KEYS]
    if not data_params:
        data_params = ["labels", "values"]

    kwargs_struct = []
    seen = set()
    for f in fields:
        if f == "title" or f in data_params:
            continue
        val = demo_vals.get(f)
        kwargs_struct.append({
            "key": f,
            "kind": kind_from_value(val) if val is not None else "string",
            "default": serialize_default(val) if val is not None else None,
        })
        seen.add(f)

    extra = [
        {"key": "orientation", "kind": "enum", "default": "vertical", "options": ["vertical", "horizontal"], "hint": "Native horizontal layout (bar/box/violin/hist/lollipop/waterfall)."},
        {"key": "orientation_option", "kind": "enum", "default": 1, "options": ["1", "2", "3", "4"], "hint": "Universal 4-way rotation: 1=0deg, 2=90deg, 3=180deg, 4=270deg."},
    ]
    for e in extra:
        if e["key"] not in seen:
            kwargs_struct.append(e)

    charts.append({
        "id": family,
        "label": family.replace("_", " ").title(),
        "group": chart_group(family),
        "params": data_params,
        "signature": "(...)",
        "kwargs": kwargs_struct,
    })

chart_ids = {c["id"] for c in charts}


ml_models = []
for cat, names in ml_registry.items():
    for n in names:
        cls = getattr(sp, n, None)
        if cls is None:
            continue
        _, _, kwargs_struct, sig_str, _ = parse_signature(cls)
        ml_models.append({
            "id": n,
            "label": n,
            "category": cat,
            "kind": "class" if inspect.isclass(cls) else "function",
            "signature": sig_str,
            "kwargs": kwargs_struct,
        })


ml_funcs = []
for name in sorted(dir(sp)):
    if not name.startswith("ml_"):
        continue
    if name == "ml_registry":
        continue
    if canonical.get(name) != name:
        continue
    fn = getattr(sp, name, None)
    if not callable(fn):
        continue
    _, _, kwargs_struct, sig_str, _ = parse_signature(fn)
    lower = name.lower()
    if "classif" in lower or "logistic" in lower:
        task = "classification"
    elif any(k in lower for k in ("kmeans", "dbscan", "cluster", "isolation")):
        task = "clustering"
    elif any(k in lower for k in ("split", "kfold", "metric", "score", "permut", "cv")):
        task = "utility"
    else:
        task = "regression"
    ml_funcs.append({
        "id": name,
        "label": name,
        "category": "ml_dict",
        "kind": "function",
        "task": task,
        "signature": sig_str,
        "kwargs": kwargs_struct,
    })


utilities = []
seen_util = set()
for name in sorted(dir(sp)):
    if name.startswith("_") or name in seen_util:
        continue
    if canonical.get(name) != name:
        continue
    if name in chart_ids or name in ml_class_lookup or name.startswith("ml_"):
        continue
    fn = getattr(sp, name, None)
    if not callable(fn):
        continue
    if inspect.isclass(fn):
        continue
    sig, _, _, sig_str, _ = parse_signature(fn)
    if sig is None:
        continue
    if "title" in sig.parameters and "labels" in sig.parameters and "values" in sig.parameters:
        continue
    seen_util.add(name)
    utilities.append({"id": name, "label": name, "signature": sig_str})


def derive_kwarg_from_method(spec):
    name = spec["name"]
    if spec["no_args"]:
        return {"key": name, "kind": "bool", "default": True, "hint": spec.get("doc", "")}
    if spec["params"]:
        first = spec["params"][0]
        for kw in spec["kwargs"]:
            if kw["key"] == first:
                return {"key": name, "kind": kw["kind"], "default": kw.get("default"), "hint": spec.get("doc", "")}
        return {"key": name, "kind": "string", "default": "", "hint": spec.get("doc", "")}
    if spec["kwargs"]:
        kw = spec["kwargs"][0]
        return {"key": name, "kind": kw["kind"], "default": kw.get("default"), "hint": spec.get("doc", "")}
    return {"key": name, "kind": "string", "default": "", "hint": spec.get("doc", "")}


common_kwargs = []
seen_keys = set()
for spec in chain_method_specs:
    entry = derive_kwarg_from_method(spec)
    if entry["key"] in seen_keys:
        continue
    seen_keys.add(entry["key"])
    common_kwargs.append(entry)
common_kwargs.sort(key=lambda e: e["key"])

for _e in [
    {"key": "orientation", "kind": "enum", "default": "vertical", "options": ["vertical", "horizontal"], "hint": "Native horizontal layout."},
    {"key": "orientation_option", "kind": "enum", "default": 1, "options": ["1", "2", "3", "4"], "hint": "Universal 4-way rotation: 1=0, 2=90, 3=180, 4=270."},
]:
    if _e["key"] not in seen_keys:
        common_kwargs.append(_e)
        seen_keys.add(_e["key"])


themes = []
try:
    raw = sp.themes() if callable(getattr(sp, "themes", None)) else None
    if isinstance(raw, (list, tuple)):
        themes = [str(t) for t in raw]
except Exception:
    pass


chart_variants = {}
for _k, _v in _variant_registry.items():
    if not isinstance(_v, dict):
        continue
    _vars = _v.get("variants") or []
    if not isinstance(_vars, list):
        continue
    _norm = []
    for _entry in _vars:
        if isinstance(_entry, dict) and isinstance(_entry.get("key"), str):
            _aliases = _entry.get("aliases") or []
            if not isinstance(_aliases, list):
                _aliases = []
            _norm.append({"key": _entry["key"], "aliases": [str(a) for a in _aliases]})
    if _norm:
        chart_variants[str(_k)] = {
            "default": str(_v.get("default") or _norm[0]["key"]),
            "variants": _norm,
        }
        for _alias_name in _aliases_by_head.get(str(_k), []):
            chart_variants.setdefault(_alias_name, chart_variants[str(_k)])


version = getattr(sp, "__version__", "unknown")

sys.stdout = _real_stdout
sys.stdout.write(json.dumps({
    "version": version,
    "themes": themes,
    "charts": charts,
    "ml_models": ml_models,
    "ml_functions": ml_funcs,
    "ml_transformers": [],
    "utilities": utilities,
    "ml_registry": ml_registry,
    "common_kwargs": common_kwargs,
    "chart_methods": chain_method_specs,
    "chain_terminals": sorted(chain_terminals),
    "aliases": _aliases_by_head,
    "chart_variants": chart_variants,
}))
