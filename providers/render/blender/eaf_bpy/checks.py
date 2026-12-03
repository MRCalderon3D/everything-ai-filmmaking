"""Motion checks that run on any animated .blend, scripted or live.

A spec (the JSON form of a workspace's 3d/checks.yaml) names what to check:

- contacts: pairs of mesh objects that must not intersect, except in `allow` frame ranges,
  and optionally must keep `min_gap_mm` between them;
- feet: points (an object, or a pose bone's head) that must not drift from where they landed;
- limbs: point pairs whose distance must stay under `max_length_m` (legs that stretch).

A point is {"object": name} or {"object": armature, "bone": pose bone}.
"""
import bpy
from mathutils import Vector

from . import review

DEFAULT_PLANT_HEIGHT = 0.002   # m: a foot within 2 mm of the ground counts as planted
DEFAULT_MAX_SLIDE_MM = 0.5


def _fcurves(action):
    """F-curves of an action, for both the legacy and the layered (Blender 4.4+) layouts."""
    if action is None:
        return []
    if getattr(action, "layers", None):
        out = []
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    out.extend(bag.fcurves)
        return out
    return list(getattr(action, "fcurves", []))


def set_linear(obj):
    """Make every key on the object's action linear."""
    ad = obj.animation_data
    for fc in _fcurves(ad.action if ad else None):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"


def point_name(ref):
    return f"{ref['object']}:{ref['bone']}" if ref.get("bone") else ref["object"]


def world_point(ref):
    """World position of an object's origin or of a pose bone's head, at the current frame."""
    obj = bpy.data.objects.get(ref["object"])
    if obj is None:
        raise KeyError(f"object {ref['object']!r} not found")
    if ref.get("bone"):
        pb = obj.pose.bones.get(ref["bone"]) if obj.pose else None
        if pb is None:
            raise KeyError(f"bone {ref['bone']!r} not found on {ref['object']!r}")
        return obj.matrix_world @ pb.head
    return obj.matrix_world.translation.copy()


def planted_slide(track, plant_height=DEFAULT_PLANT_HEIGHT, ground_z=None):
    """Furthest a planted point drifts, horizontally, from where it landed.

    track: [(frame, (x, y, z)), ...] in frame order. Planted means z <= ground + plant_height,
    where the ground is `ground_z` or, when None, the lowest z the point reaches. A plant is a
    run of consecutive planted frames; each is measured from its first frame, so a slow creep
    adds up instead of hiding under a per-frame limit. A gap in the frame numbers ends the run,
    so a step taken between two samples never counts.
    Returns {"max_slide": meters, "frame": frame of the furthest drift or None,
    "planted": number of planted frames}.
    """
    if not track:
        return {"max_slide": 0.0, "frame": None, "planted": 0}
    ground = min(p[2] for _f, p in track) if ground_z is None else ground_z
    limit = ground + plant_height
    best, at = 0.0, None
    planted = 0
    anchor, prev = None, None
    for f, p in track:
        if p[2] > limit:
            anchor, prev = None, f
            continue
        planted += 1
        if anchor is None or prev is None or f - prev != 1:
            anchor = p
        else:
            d = ((p[0] - anchor[0]) ** 2 + (p[1] - anchor[1]) ** 2) ** 0.5
            if d > best:
                best, at = d, f
        prev = f
    return {"max_slide": best, "frame": at, "planted": planted}


def _allowed(frame, ranges):
    return any(lo <= frame <= hi for lo, hi in ranges or [])


def scan(spec, frames):
    """Run every check in the spec. Returns a JSON-safe report.

    Contacts (the costly check) run on `frames`; feet and limbs run on every frame from the
    first to the last of `frames`, so skipping frames never hides or invents a slide.
    """
    sc = bpy.context.scene
    objs = bpy.data.objects
    frames = list(frames)
    contacts = spec.get("contacts", [])
    feet = spec.get("feet", [])
    limbs = spec.get("limbs", [])
    for c in contacts:
        for key in ("a", "b"):
            if c[key] not in objs:
                raise KeyError(f"contact object {c[key]!r} not found")
    c_state = [{"a": c["a"], "b": c["b"], "closest_mm": None, "closest_frame": None, "hits": [], "low_gap": []}
               for c in contacts]
    tracks = [[] for _ in feet]
    l_state = [{"max_length_m": 0.0, "frame": None} for _ in limbs]
    sampled = set(frames)
    every_frame = range(frames[0], frames[-1] + 1) if frames else []
    for f in every_frame:
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        for spec_c, st in zip(contacts, c_state if f in sampled else []):
            r = review.clearance(objs[spec_c["a"]], objs[spec_c["b"]], dg, sample=spec_c.get("sample", 4))
            mm = r["distance"] * 1000.0
            if st["closest_mm"] is None or mm < st["closest_mm"]:
                st["closest_mm"], st["closest_frame"] = mm, f
            if _allowed(f, spec_c.get("allow")):
                continue
            if r["intersecting"]:
                st["hits"].append(f)
            elif mm < spec_c.get("min_gap_mm", 0.0):
                st["low_gap"].append(f)
        for spec_f, tr in zip(feet, tracks):
            tr.append((f, tuple(world_point(spec_f["point"]))))
        for spec_l, st in zip(limbs, l_state):
            d = (world_point(spec_l["to"]) - world_point(spec_l["from"])).length
            if d > st["max_length_m"]:
                st["max_length_m"], st["frame"] = d, f

    failures = []
    for spec_c, st in zip(contacts, c_state):
        if st["hits"]:
            failures.append({"check": "contact", "what": f"{st['a']} / {st['b']}",
                             "detail": f"intersect on {len(st['hits'])} frame(s), first {st['hits'][0]}"})
        if st["low_gap"]:
            failures.append({"check": "contact_gap", "what": f"{st['a']} / {st['b']}",
                             "detail": f"closer than {spec_c['min_gap_mm']} mm on {len(st['low_gap'])} frame(s), first {st['low_gap'][0]}"})
    feet_out = []
    for spec_f, tr in zip(feet, tracks):
        r = planted_slide(tr, spec_f.get("plant_height_mm", DEFAULT_PLANT_HEIGHT * 1000.0) / 1000.0,
                          spec_f.get("ground_m"))
        limit = spec_f.get("max_slide_mm", DEFAULT_MAX_SLIDE_MM)
        name = point_name(spec_f["point"])
        feet_out.append({"point": name, "max_slide_mm": round(r["max_slide"] * 1000.0, 4),
                         "frame": r["frame"], "limit_mm": limit, "planted_frames": r["planted"]})
        if r["planted"] == 0:
            failures.append({"check": "foot_never_planted", "what": name,
                             "detail": "never within plant_height_mm of the ground: check ground_m and plant_height_mm "
                                       "(a foot bone's head is usually the ankle, not the sole)"})
        elif r["max_slide"] * 1000.0 > limit:
            failures.append({"check": "foot_slide", "what": name,
                             "detail": f"{r['max_slide'] * 1000.0:.2f} mm at frame {r['frame']} (limit {limit} mm)"})
    limbs_out = []
    for spec_l, st in zip(limbs, l_state):
        name = f"{point_name(spec_l['from'])} -> {point_name(spec_l['to'])}"
        limbs_out.append({"limb": name, "max_length_m": st["max_length_m"], "frame": st["frame"],
                          "limit_m": spec_l["max_length_m"]})
        if st["max_length_m"] > spec_l["max_length_m"]:
            failures.append({"check": "limb_stretch", "what": name,
                             "detail": f"{st['max_length_m']:.4f} m at frame {st['frame']} (limit {spec_l['max_length_m']} m)"})
    for st in c_state:
        st["closest_mm"] = None if st["closest_mm"] is None else round(st["closest_mm"], 3)
        del st["low_gap"]
    return {"frames": [frames[0], frames[-1]] if frames else [], "contacts": c_state,
            "feet": feet_out, "limbs": limbs_out, "failures": failures}


__all__ = ["Vector", "set_linear", "world_point", "planted_slide", "scan", "point_name"]
