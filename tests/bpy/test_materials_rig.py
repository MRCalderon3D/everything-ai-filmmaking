import bpy
from eaf_bpy import anim, camera, lights, materials, rig


def _bsdf(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def test_principled_sets_inputs_by_loose_name():
    mat = materials.principled("m", base_color=(0.8, 0.2, 0.1, 1.0), roughness=0.35, ior=1.45)
    b = _bsdf(mat)
    assert abs(b.inputs["Roughness"].default_value - 0.35) < 1e-6
    assert abs(b.inputs["IOR"].default_value - 1.45) < 1e-6
    assert abs(b.inputs["Base Color"].default_value[0] - 0.8) < 1e-6


def test_wax_is_subsurface_with_variation():
    mat = materials.wax("wax", base_rgb=(0.9, 0.85, 0.75), sss_radius_rgb=(1.0, 0.6, 0.3),
                        sss_scale=0.004, roughness=0.4)
    b = _bsdf(mat)
    assert b.inputs["Subsurface Weight"].default_value > 0.5
    assert b.inputs["Roughness"].is_linked, "roughness must carry noise variation"
    assert any(n.type == "TEX_NOISE" for n in mat.node_tree.nodes)


def test_emissive_strength():
    mat = materials.emissive("flame", (1.0, 0.6, 0.2), 12.0)
    b = _bsdf(mat)
    assert abs(b.inputs["Emission Strength"].default_value - 12.0) < 1e-6


def test_armature_bind_and_pose_key():
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, depth=2.0, location=(0, 0, 1))
    body = bpy.context.active_object
    arm = rig.armature("rig", [
        {"name": "root", "head": (0, 0, 0), "tail": (0, 0, 1)},
        {"name": "top", "head": (0, 0, 1), "tail": (0, 0, 2), "parent": "root"},
    ])
    assert [b.name for b in arm.data.bones] == ["root", "top"]
    assert arm.data.bones["top"].parent.name == "root"
    rig.bind_auto(body, arm)
    assert {g.name for g in body.vertex_groups} >= {"root", "top"}
    pb = arm.pose.bones["top"]
    pb.rotation_mode = "XYZ"
    anim.key(pb, "rotation_euler", 1, (0.0, 0.0, 0.0))
    anim.key(pb, "rotation_euler", 10, (0.5, 0.0, 0.0))
    fc = anim.fcurve(pb, "rotation_euler", 0)
    assert fc is not None and len(fc.keyframe_points) == 2


def test_camera_and_volume_world():
    cam = camera.make("cam", lens_mm=50, fstop=2.0, loc=(0, -1, 0.1), rot_deg=(90, 0, 0))
    assert abs(cam.data.lens - 50) < 1e-6 and cam.data.dof.use_dof
    lights.volume_world(density=0.02, anisotropy=0.3, rgb=(0.6, 0.7, 1.0))
    world = bpy.context.scene.world
    out = next(n for n in world.node_tree.nodes if n.type == "OUTPUT_WORLD")
    assert out.inputs["Volume"].is_linked
