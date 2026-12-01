"""Animation: keys with explicit interpolation, easing curves, arcs,
squash and stretch, and jitter checks. Works with Blender's layered actions
(4.4+), where F-curves live in a slot's channelbag."""
import math

from bpy_extras import anim_utils


def _owner_and_path(target, data_path):
    """Return (ID that owns the animation, full data path) for an ID or a pose bone."""
    id_data = target.id_data
    if id_data is target:
        return id_data, data_path
    return id_data, target.path_from_id(data_path)


def fcurve(target, data_path, index=0):
    """Find the F-curve animating target.data_path[index], or None."""
    id_data, full = _owner_and_path(target, data_path)
    ad = id_data.animation_data
    if ad is None or ad.action is None:
        return None
    bag = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
    if bag is None:
        return None
    return bag.fcurves.find(full, index=index)


def key(target, path, frame, value, interp="BEZIER", easing="AUTO", handle="AUTO_CLAMPED"):
    """Set target.path to value and key it at frame with the given interpolation."""
    current = getattr(target, path)
    if hasattr(current, "__len__") and not isinstance(current, str):
        values = list(value) if hasattr(value, "__len__") else [value] * len(current)
        for i, v in enumerate(values):
            current[i] = v
        indices = range(len(values))
    else:
        setattr(target, path, value)
        indices = [0]
    target.keyframe_insert(data_path=path, frame=frame)
    for i in indices:
        fc = fcurve(target, path, i)
        if fc is None:
            continue
        for kp in fc.keyframe_points:
            if abs(kp.co[0] - frame) < 1e-4:
                kp.interpolation = interp
                kp.easing = easing
                kp.handle_left_type = handle
                kp.handle_right_type = handle
        fc.update()
    return target


def ease(t, kind="inout"):
    """Easing curve value for t in [0, 1]."""
    t = min(1.0, max(0.0, float(t)))
    if kind == "linear":
        return t
    if kind == "in":
        return t * t * t
    if kind == "out":
        return 1.0 - (1.0 - t) ** 3
    if kind == "inout":
        return 4.0 * t ** 3 if t < 0.5 else 1.0 - (-2.0 * t + 2.0) ** 3 / 2.0
    if kind == "back_out":
        c1 = 1.70158
        c3 = c1 + 1.0
        return 1.0 + c3 * (t - 1.0) ** 3 + c1 * (t - 1.0) ** 2
    if kind == "elastic_out":
        if t in (0.0, 1.0):
            return t
        c4 = (2.0 * math.pi) / 3.0
        return 2.0 ** (-10.0 * t) * math.sin((t * 10.0 - 0.75) * c4) + 1.0
    raise ValueError(f"unknown easing kind {kind!r}")


def arc_points(p0, p1, height, n):
    """n points on a parabolic arc from p0 to p1 peaking `height` above the chord (+Z)."""
    if n < 2:
        raise ValueError("arc_points needs n >= 2")
    out = []
    for i in range(n):
        t = i / (n - 1)
        lift = 4.0 * height * t * (1.0 - t)
        out.append(tuple(a + (b - a) * t + (lift if axis == 2 else 0.0)
                         for axis, (a, b) in enumerate(zip(p0, p1))))
    return out


def squash_stretch(obj, frame, factor, volume_preserve=True, axis=2, key_it=True, interp="BEZIER"):
    """Scale obj along axis by factor; the other two axes compensate to keep volume."""
    other = 1.0 / math.sqrt(factor) if volume_preserve else 1.0
    scale = [other, other, other]
    scale[axis] = factor
    obj.scale = scale
    if key_it:
        key(obj, "scale", frame, scale, interp=interp)
    return obj


def check_jitter(fc, frame_range):
    """Largest absolute second difference of fc sampled on whole frames (0 = perfectly smooth ramp)."""
    a, b = int(frame_range[0]), int(frame_range[1])
    vals = [fc.evaluate(f) for f in range(a, b + 1)]
    worst = 0.0
    for i in range(1, len(vals) - 1):
        worst = max(worst, abs(vals[i - 1] - 2.0 * vals[i] + vals[i + 1]))
    return worst
