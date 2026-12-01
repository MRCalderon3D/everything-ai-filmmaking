"""Scene setup: reset to an empty scene, frame range, collections."""
import bpy


def reset(fps=24, frame_start=1, frame_end=480, unit_scale=1.0):
    """Empty the file and set timing and units. Returns the scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = int(fps)
    scene.render.fps_base = 1.0
    scene.frame_start = int(frame_start)
    scene.frame_end = int(frame_end)
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = float(unit_scale)
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    return scene


def collection(name, parent=None):
    """Get or create a collection linked under parent (default: scene root)."""
    coll = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    parent = parent or bpy.context.scene.collection
    if coll.name not in [c.name for c in parent.children]:
        parent.children.link(coll)
    return coll


def link(obj, coll=None):
    """Move obj into coll (default: scene root collection)."""
    coll = coll or bpy.context.scene.collection
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    coll.objects.link(obj)
    return obj
