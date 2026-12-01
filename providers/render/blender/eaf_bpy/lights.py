"""Lights and atmosphere: area, spot and point lights, world color and volume."""
import math

import bpy

from . import scene as _scene


def _light(kind, name, rgb, power, loc, rot_deg, coll):
    data = bpy.data.lights.new(name, kind)
    data.color = rgb
    data.energy = float(power)
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    obj.rotation_euler = [math.radians(a) for a in rot_deg]
    _scene.link(obj, coll)
    return obj


def area(name, rgb, power, size, loc, rot_deg=(0, 0, 0), size_y=None, spread_deg=180.0, coll=None):
    obj = _light("AREA", name, rgb, power, loc, rot_deg, coll)
    obj.data.shape = "RECTANGLE" if size_y else "SQUARE"
    obj.data.size = float(size)
    if size_y:
        obj.data.size_y = float(size_y)
    obj.data.spread = math.radians(spread_deg)
    return obj


def spot(name, rgb, power, loc, rot_deg=(0, 0, 0), spot_deg=45.0, blend=0.3, radius=0.05, coll=None):
    obj = _light("SPOT", name, rgb, power, loc, rot_deg, coll)
    obj.data.spot_size = math.radians(spot_deg)
    obj.data.spot_blend = float(blend)
    obj.data.shadow_soft_size = float(radius)
    return obj


def point(name, rgb, power, loc, radius=0.01, coll=None):
    obj = _light("POINT", name, rgb, power, loc, (0, 0, 0), coll)
    obj.data.shadow_soft_size = float(radius)
    return obj


def world_color(rgb, strength=1.0):
    world = bpy.context.scene.world or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    if hasattr(world, "use_nodes") and not world.node_tree:
        world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*rgb, 1.0)
    bg.inputs["Strength"].default_value = float(strength)
    return world


def volume_world(density, anisotropy=0.0, rgb=(1.0, 1.0, 1.0)):
    """Fill the world with a homogeneous scattering volume (haze, light shafts)."""
    world = world_color((0.0, 0.0, 0.0), 0.0) if bpy.context.scene.world is None else bpy.context.scene.world
    if hasattr(world, "use_nodes") and not world.node_tree:
        world.use_nodes = True
    nt = world.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_WORLD")
    vol = next((n for n in nt.nodes if n.type == "PRINCIPLED_VOLUME"), None) or nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Density"].default_value = float(density)
    vol.inputs["Anisotropy"].default_value = float(anisotropy)
    vol.inputs["Color"].default_value = (*rgb, 1.0)
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return vol
