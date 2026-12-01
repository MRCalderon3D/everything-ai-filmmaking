"""Render presets, GPU setup, output formats, and timed frame rendering."""
import os
import time

import bpy

PRESETS = ("preview", "benchmark", "final")


def enable_gpu(device="OPTIX"):
    """Enable a Cycles compute device type; returns the device names in use ([] = CPU only)."""
    if device == "CPU":
        return []
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = device
    except TypeError:
        return []
    prefs.get_devices()
    used = []
    for d in prefs.devices:
        d.use = d.type == device
        if d.use:
            used.append(d.name)
    return used


def set_output(scene, fmt="png16"):
    s = scene.render.image_settings
    if fmt == "exr":
        s.file_format = "OPEN_EXR"
        s.color_depth = "32"
    else:
        s.file_format = "PNG"
        s.color_mode = "RGB"
        s.color_depth = "16" if fmt == "png16" else "8"


def apply_preset(scene, preset, samples=None, device="OPTIX", resolution=(1920, 800), percentage=100,
                 noise_threshold=None):
    """Configure Cycles for preview, benchmark or final frames."""
    if preset not in PRESETS:
        raise ValueError(f"preset must be one of {PRESETS}")
    scene.render.engine = "CYCLES"
    used = enable_gpu(device)
    scene.cycles.device = "GPU" if used else "CPU"
    scene.render.resolution_x, scene.render.resolution_y = int(resolution[0]), int(resolution[1])
    scene.render.resolution_percentage = int(percentage)
    scene.render.use_persistent_data = True
    c = scene.cycles
    c.use_adaptive_sampling = True
    c.use_denoising = True
    c.use_light_tree = True
    if preset == "preview":
        c.samples = min(int(samples or 32), 32)
        c.adaptive_threshold = 0.05
        c.denoiser = "OPENIMAGEDENOISE"
        scene.render.use_motion_blur = False
    else:
        c.samples = int(samples or 256)
        c.adaptive_threshold = float(noise_threshold) if noise_threshold else 0.01
        c.denoiser = "OPTIX" if used and device == "OPTIX" else "OPENIMAGEDENOISE"
        c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        scene.render.use_motion_blur = True
        scene.render.motion_blur_shutter = 0.5
    c.sample_clamp_indirect = 10.0  # firefly guard; direct light stays unclamped
    return scene


def add_glare(scene, strength=0.35, threshold=1.0, size=0.5, kind="Bloom"):
    """Compositor bloom over bright sources (flames, practicals). Blender 4.5+/5.x node-group compositor."""
    ng = bpy.data.node_groups.new("EAF_Compositor", "CompositorNodeTree")
    if not any(s.name == "Image" and s.in_out == "OUTPUT" for s in ng.interface.items_tree):
        ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = ng.nodes.new("CompositorNodeRLayers")
    glare = ng.nodes.new("CompositorNodeGlare")
    try:
        glare.inputs["Type"].default_value = kind
    except (TypeError, KeyError):
        pass
    glare.inputs["Strength"].default_value = float(strength)
    glare.inputs["Threshold"].default_value = float(threshold)
    glare.inputs["Size"].default_value = float(size)
    out = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], glare.inputs["Image"])
    ng.links.new(glare.outputs["Image"], out.inputs[0])
    scene.compositing_node_group = ng
    scene.render.use_compositing = True
    return glare


def render_frames(scene, frames, path_prefix):
    """Render each frame to <path_prefix>####.<ext>; returns [{frame, seconds, path}]."""
    out = []
    ext = ".exr" if scene.render.image_settings.file_format == "OPEN_EXR" else ".png"
    for f in frames:
        scene.frame_set(int(f))
        path = f"{path_prefix}{int(f):04d}{ext}"
        scene.render.filepath = path
        t0 = time.perf_counter()
        bpy.ops.render.render(write_still=True)
        out.append({"frame": int(f), "seconds": round(time.perf_counter() - t0, 3), "path": path})
    return out


def time_frames(scene, frames, path_prefix):
    """Alias kept for the render-budget benchmark: same as render_frames."""
    return render_frames(scene, frames, path_prefix)


def ensure_dir(path):
    os.makedirs(path, exist_ok=True)
    return path
