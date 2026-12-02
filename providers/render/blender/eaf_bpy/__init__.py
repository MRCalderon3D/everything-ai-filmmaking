"""eaf_bpy: generic bpy helpers for the everything-ai-filmmaking 3D pipeline.

Runs inside Blender's bundled Python (bpy + numpy). Every function is
generic and parameterized: film-specific values (shapes, colors, timings)
belong in a workspace's 3d/scripts/, never here.

Modules: scene, geo, materials, rig, anim, camera, lights, render, review, checks, live.
"""

__version__ = "0.1.0"
