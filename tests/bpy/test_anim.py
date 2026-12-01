import math

import bpy
from eaf_bpy import anim

KINDS = ("linear", "in", "out", "inout", "back_out", "elastic_out")


def test_ease_endpoints():
    for k in KINDS:
        assert abs(anim.ease(0.0, k)) < 1e-9, k
        assert abs(anim.ease(1.0, k) - 1.0) < 1e-9, k
    assert abs(anim.ease(0.5, "inout") - 0.5) < 1e-9


def test_arc_points_middle_at_height():
    pts = anim.arc_points((0, 0, 0), (2, 0, 0), 1.0, 5)
    assert len(pts) == 5
    mid = pts[2]
    assert abs(mid[0] - 1.0) < 1e-9 and abs(mid[2] - 1.0) < 1e-9, mid
    assert tuple(pts[0]) == (0, 0, 0) and tuple(pts[-1]) == (2, 0, 0)


def _ramp(offset_frame=None, offset=0.0):
    bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.active_object
    for f in range(1, 11):
        v = float(f - 1) + (offset if f == offset_frame else 0.0)
        anim.key(obj, "location", f, (v, 0.0, 0.0), interp="LINEAR")
    return anim.fcurve(obj, "location", 0)


def test_check_jitter_linear_ramp_is_smooth():
    fc = _ramp()
    assert anim.check_jitter(fc, (1, 10)) < 1e-6


def test_check_jitter_catches_one_frame_pop():
    fc = _ramp(offset_frame=5, offset=0.1)
    assert anim.check_jitter(fc, (1, 10)) >= 0.1


def test_squash_stretch_preserves_volume():
    bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.active_object
    anim.squash_stretch(obj, 1, 0.5)
    sx, sy, sz = obj.scale
    assert abs(sz - 0.5) < 1e-6
    assert abs(sx * sy * sz - 1.0) < 1e-6
    assert abs(sx - 1.0 / math.sqrt(0.5)) < 1e-6
