"""Hand-over from a live session: export a .blend's text blocks and a scene inventory.

A live MCP session tends to keep its performance code in text blocks inside the
.blend and re-run them after each change. export() writes those blocks as .py
files and a scene.json inventory (objects, parents, modifiers, materials, custom
properties, animation ranges, markers) next to them, so the work can be versioned,
reviewed and turned into build steps.
"""
import json
import math
import os
import re

import bpy

from .checks import _fcurves


def _safe_name(name):
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("_") or "text"
    return base if base.endswith(".py") else f"{base}.py"


def export_texts(out_dir, source=None):
    """Write every non-empty text block as <name>.py. Returns the written paths.

    Names that collide after sanitizing (or differ only in case, which Windows folds)
    get a numeric suffix, so no block overwrites another.
    """
    os.makedirs(out_dir, exist_ok=True)
    written, taken = [], set()
    for t in bpy.data.texts:
        body = t.as_string()
        if not body.strip():
            continue
        fname, n = _safe_name(t.name), 2
        stem = fname[:-3]
        while fname.lower() in taken:
            fname, n = f"{stem}_{n}.py", n + 1
        taken.add(fname.lower())
        path = os.path.join(out_dir, fname)
        head = f"# Exported from {source or bpy.data.filepath or 'an unsaved file'}, text block \"{t.name}\".\n"
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(head + body + ("" if body.endswith("\n") else "\n"))
        written.append(path)
    return written


def _jsonable(v):
    if isinstance(v, float):
        return v if math.isfinite(v) else None       # strict JSON has no NaN or Infinity
    if isinstance(v, (bool, int, str)) or v is None:
        return v
    if isinstance(v, bpy.types.ID):
        return v.name                                # never the repr: it carries a memory address
    if hasattr(v, "to_dict"):
        return _jsonable(v.to_dict())
    if isinstance(v, dict):
        return {str(k): _jsonable(x) for k, x in v.items()}
    try:
        return [_jsonable(x) for x in v]
    except TypeError:
        return str(v)


def _vec(v, nd=5):
    return [round(float(x), nd) for x in v]


def _animation(idb):
    ad = getattr(idb, "animation_data", None)
    if not ad or not ad.action:
        return None
    fcs = _fcurves(ad.action)
    frames = [k.co[0] for fc in fcs for k in fc.keyframe_points]
    return {"action": ad.action.name, "channels": len(fcs), "keys": len(frames),
            "frame_range": [int(min(frames)), int(max(frames))] if frames else None}


def _material(mat):
    out = {"name": mat.name, "inputs": {}}
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            for s in bsdf.inputs:
                if not s.is_linked and hasattr(s, "default_value"):
                    out["inputs"][s.name] = _jsonable(s.default_value)
        out["nodes"] = len(mat.node_tree.nodes)
    return out


def inventory():
    """A JSON-safe description of the open scene, for rewriting a live session as scripts."""
    sc = bpy.context.scene
    objects = []
    for o in bpy.data.objects:
        objects.append({
            "name": o.name, "type": o.type, "data": o.data.name if o.data else None,
            "parent": o.parent.name if o.parent else None,
            "parent_type": o.parent_type if o.parent else None,
            "parent_bone": o.parent_bone or None,
            "collections": [c.name for c in o.users_collection],
            "location": _vec(o.location), "rotation_euler": _vec(o.rotation_euler), "scale": _vec(o.scale),
            "hide_render": o.hide_render,
            "modifiers": [{"name": m.name, "type": m.type} for m in o.modifiers],
            "constraints": [{"name": c.name, "type": c.type} for c in o.constraints],
            "materials": [s.material.name for s in o.material_slots if s.material],
            "particle_systems": [{"name": p.name, "settings": p.settings.name, "count": p.settings.count}
                                 for p in getattr(o, "particle_systems", [])],
            "custom": {k: _jsonable(o[k]) for k in o.keys() if not k.startswith("_")},
            "animation": _animation(o),
        })
    return {
        "file": bpy.data.filepath or None,
        "blender": bpy.app.version_string,
        "scene": {"name": sc.name, "fps": sc.render.fps, "frame_start": sc.frame_start, "frame_end": sc.frame_end,
                  "camera": sc.camera.name if sc.camera else None, "engine": sc.render.engine,
                  "resolution": [sc.render.resolution_x, sc.render.resolution_y],
                  "world": sc.world.name if sc.world else None},
        "markers": [{"name": m.name, "frame": m.frame, "camera": m.camera.name if m.camera else None}
                    for m in sorted(sc.timeline_markers, key=lambda m: m.frame)],
        "collections": [{"name": c.name, "objects": [o.name for o in c.objects], "children": [x.name for x in c.children]}
                        for c in bpy.data.collections],
        "objects": objects,
        "materials": [_material(m) for m in bpy.data.materials],
        "texts": [t.name for t in bpy.data.texts],
    }


def export(out_dir, source=None):
    """Write the text blocks and scene.json into out_dir. Returns {"texts": [...], "inventory": path}."""
    texts = export_texts(out_dir, source=source)
    path = os.path.join(out_dir, "scene.json")
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(inventory(), fh, indent=1, allow_nan=False)
    return {"texts": texts, "inventory": path}
