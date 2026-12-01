import json
import os
import tempfile

import bpy
from eaf_bpy import camera, render

import render_job


def _tiny_scene():
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_cube_add(location=(0, 0, 0))
    cam = camera.make("cam", lens_mm=35, loc=(0, -6, 0), rot_deg=(90, 0, 0))
    scene.camera = cam
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 5))
    return scene


def test_presets_differ_in_motion_blur_and_samples():
    scene = _tiny_scene()
    render.apply_preset(scene, "final", samples=64, resolution=(320, 128))
    assert scene.render.engine == "CYCLES"
    assert scene.cycles.samples == 64
    assert scene.render.use_motion_blur
    assert scene.cycles.use_adaptive_sampling and scene.cycles.use_denoising
    assert (scene.render.resolution_x, scene.render.resolution_y) == (320, 128)
    render.apply_preset(scene, "preview")
    assert not scene.render.use_motion_blur
    assert scene.cycles.samples <= 32


def test_noise_threshold_override():
    scene = _tiny_scene()
    render.apply_preset(scene, "final", samples=96, noise_threshold=0.02)
    assert abs(scene.cycles.adaptive_threshold - 0.02) < 1e-6
    render.apply_preset(scene, "final", samples=96)
    assert abs(scene.cycles.adaptive_threshold - 0.01) < 1e-6


def test_add_glare_builds_compositor_bloom():
    scene = _tiny_scene()
    render.add_glare(scene, strength=0.4, threshold=1.0, size=0.6)
    ng = scene.compositing_node_group
    assert ng is not None
    glare = next(n for n in ng.nodes if n.bl_idname == "CompositorNodeGlare")
    assert abs(glare.inputs["Strength"].default_value - 0.4) < 1e-6
    out = next(n for n in ng.nodes if n.bl_idname == "NodeGroupOutput")
    assert out.inputs[0].is_linked


def test_render_job_writes_frames_and_timings():
    scene = _tiny_scene()
    ws = tempfile.mkdtemp()
    blend = os.path.join(ws, "t.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    job = {"id": "RJ_TEST", "blend": "t.blend", "frame_start": 1, "frame_end": 3,
           "frames": [1, 3], "preset": "benchmark", "samples": 4, "resolution": "64x32",
           "format": "png8", "output_dir": "out"}
    result = render_job.run(job, workspace=ws, device="CPU")
    names = sorted(os.listdir(os.path.join(ws, "out")))
    assert "RJ_TEST_0001.png" in names and "RJ_TEST_0003.png" in names, names
    timings = json.load(open(os.path.join(ws, "out", "RJ_TEST_timings.json")))
    assert [t["frame"] for t in timings["frames"]] == [1, 3]
    assert all(t["seconds"] > 0 for t in timings["frames"])
    assert result["frames_written"] == 2
