"""Cameras: creation with depth of field, and keyed moves."""
import math

import bpy

from . import anim
from . import scene as _scene


def make(name, lens_mm, sensor_mm=36.0, dof_target=None, fstop=2.8, loc=(0, 0, 0), rot_deg=(90, 0, 0), coll=None):
    """Camera object with DOF on. dof_target: an object to keep in focus (or None for focus distance)."""
    data = bpy.data.cameras.new(name)
    data.lens = float(lens_mm)
    data.sensor_width = float(sensor_mm)
    data.dof.use_dof = True
    data.dof.aperture_fstop = float(fstop)
    if dof_target is not None:
        data.dof.focus_object = dof_target
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    obj.rotation_euler = [math.radians(a) for a in rot_deg]
    _scene.link(obj, coll)
    return obj


def key_move(cam, keys, interp="BEZIER"):
    """keys: {frame: (location, rotation_deg)}. Keys location and rotation with one interpolation."""
    for frame, (loc, rot_deg) in sorted(keys.items()):
        anim.key(cam, "location", frame, loc, interp=interp)
        anim.key(cam, "rotation_euler", frame, [math.radians(a) for a in rot_deg], interp=interp)
    return cam


def look_at(obj, target, roll_deg=0.0):
    """Point obj's -Z at target (a location tuple)."""
    from mathutils import Vector
    direction = Vector(target) - obj.location
    quat = direction.to_track_quat("-Z", "Y")
    obj.rotation_euler = quat.to_euler()
    obj.rotation_euler.rotate_axis("Z", math.radians(roll_deg))
    return obj
