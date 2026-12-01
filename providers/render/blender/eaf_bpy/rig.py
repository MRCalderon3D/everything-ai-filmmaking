"""Rigging: armatures from bone lists, automatic-weight binding, constraints."""
import bpy

from . import scene as _scene


def _activate(obj):
    view_layer = bpy.context.view_layer
    for o in view_layer.objects:
        o.select_set(False)
    view_layer.objects.active = obj
    obj.select_set(True)


def armature(name, bones, coll=None):
    """Create an armature. bones: [{name, head, tail, parent?, deform?, roll?, connect?}]."""
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    _scene.link(obj, coll)
    _activate(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    made = {}
    for spec in bones:
        eb = data.edit_bones.new(spec["name"])
        eb.head = spec["head"]
        eb.tail = spec["tail"]
        eb.roll = spec.get("roll", 0.0)
        eb.use_deform = spec.get("deform", True)
        made[spec["name"]] = eb
    for spec in bones:
        if spec.get("parent"):
            made[spec["name"]].parent = made[spec["parent"]]
            made[spec["name"]].use_connect = spec.get("connect", False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def bind_auto(mesh_obj, arm_obj):
    """Parent mesh to armature with automatic (heat) weights."""
    view_layer = bpy.context.view_layer
    for o in view_layer.objects:
        o.select_set(False)
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    return mesh_obj


def add_stretch_to(arm_obj, bone_name, target_bone, volume="VOLUME_XZX", bulge=1.0):
    """Stretch bone_name toward target_bone, preserving volume (squash and stretch)."""
    pb = arm_obj.pose.bones[bone_name]
    con = pb.constraints.new("STRETCH_TO")
    con.target = arm_obj
    con.subtarget = target_bone
    con.volume = volume
    con.bulge = bulge
    return con


def add_damped_track(arm_obj, bone_name, target_obj, subtarget=""):
    """Aim a bone at a target (eyes, head look-at)."""
    con = arm_obj.pose.bones[bone_name].constraints.new("DAMPED_TRACK")
    con.target = target_obj
    if subtarget:
        con.subtarget = subtarget
    return con
