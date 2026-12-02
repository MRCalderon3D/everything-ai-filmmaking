import json
import os
import tempfile

import bpy
from eaf_bpy import live


def _scene():
    t = bpy.data.texts.new("perform_hero")
    t.write("import bpy\nprint('bake')\n")
    bpy.data.texts.new("empty block")
    bpy.data.texts.new("notes.txt").write("keys at 100 and 140\n")
    root = bpy.data.objects.new("HERO_ROOT", None)
    bpy.context.scene.collection.objects.link(root)
    bpy.ops.mesh.primitive_cube_add(size=0.1)
    body = bpy.context.active_object
    body.name = "heroBody"
    body.parent = root
    body.modifiers.new("smooth", "SUBSURF")
    mat = bpy.data.materials.new("felt")
    mat.use_nodes = True
    body.data.materials.append(mat)
    body["base_scale"] = 1.25
    for f, x in ((1, 0.0), (24, 0.5)):
        root.location.x = x
        root.keyframe_insert("location", index=0, frame=f)
    bpy.context.scene.timeline_markers.new("SH_001_001", frame=1)
    return body


def test_export_texts_writes_one_py_per_non_empty_block():
    _scene()
    out = tempfile.mkdtemp()
    written = live.export_texts(out, source="hero_v003.blend")
    names = sorted(os.path.basename(p) for p in written)
    assert names == ["notes.txt.py", "perform_hero.py"], names
    body = open(os.path.join(out, "perform_hero.py"), encoding="utf-8").read()
    assert body.startswith("# Exported from hero_v003.blend, text block \"perform_hero\""), body
    assert "print('bake')" in body


def test_inventory_lists_parents_modifiers_materials_props_and_animation():
    _scene()
    inv = live.inventory()
    objs = {o["name"]: o for o in inv["objects"]}
    body = objs["heroBody"]
    assert body["parent"] == "HERO_ROOT", body
    assert body["modifiers"] == [{"name": "smooth", "type": "SUBSURF"}], body
    assert body["materials"] == ["felt"], body
    assert body["custom"] == {"base_scale": 1.25}, body
    anim = objs["HERO_ROOT"]["animation"]
    assert anim["keys"] == 2 and anim["frame_range"] == [1, 24], anim
    assert inv["markers"] == [{"name": "SH_001_001", "frame": 1, "camera": None}], inv["markers"]
    assert "felt" in {m["name"] for m in inv["materials"]}
    assert sorted(inv["texts"]) == ["empty block", "notes.txt", "perform_hero"]
    json.dumps(inv)                                   # everything is JSON-safe


def test_export_with_no_text_blocks_still_writes_the_inventory():
    out = tempfile.mkdtemp()
    res = live.export(out, source="bare.blend")
    assert res["texts"] == [], res
    assert os.path.exists(os.path.join(out, "scene.json"))


def test_text_names_that_collide_after_sanitizing_get_distinct_files():
    for name in ("a b", "a_b", "A_B", "???", "é", "x/y.py"):
        bpy.data.texts.new(name).write(f"# {name}\n")
    out = tempfile.mkdtemp()
    written = live.export_texts(out)
    assert len(written) == 6 and len({p.lower() for p in written}) == 6, written
    bodies = sorted(open(p, encoding="utf-8").read().splitlines()[1] for p in written)
    assert bodies == sorted(f"# {n}" for n in ("a b", "a_b", "A_B", "???", "é", "x/y.py")), bodies


def test_inventory_is_strict_json_with_id_pointers_by_name():
    o = bpy.data.objects.new("HOLDER", None)
    bpy.context.scene.collection.objects.link(o)
    o["target"] = o
    o["bad"] = float("nan")
    custom = {x["name"]: x for x in live.inventory()["objects"]}["HOLDER"]["custom"]
    assert custom == {"target": "HOLDER", "bad": None}, custom
    json.dumps(custom, allow_nan=False)
