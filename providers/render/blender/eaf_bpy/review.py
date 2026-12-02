"""Frame review statistics on rendered images (numpy, inside Blender).

frame_stats(path) -> {mean_luma, noise_sigma, firefly_count, clipped_frac, banding_score}

- noise_sigma: robust estimate (1.4826 * MAD) of the Laplacian residual over
  the flatter half of the image, scaled to per-pixel sigma.
- firefly_count: pixels brighter than 4x their 5x5 median and above 0.9.
- clipped_frac: share of pixels with any channel >= 0.999.
- banding_score: on gentle ramps, the share of neighbor pairs with identical
  values (smooth ramps in a clean 16-bit render almost never repeat values;
  8-bit banding repeats them in long runs).
"""
import os

import bpy
import numpy as np


def load_pixels(path):
    """Pixels as stored in the file (display-encoded), whatever the bit depth.

    Blender keeps 8-bit images as stored but converts 16-bit and float files to scene-linear,
    which made 16-bit renders read darker than the same picture in 8 bits (and the contact
    sheets built from them came out dark). Non-Color keeps the stored values for both.
    """
    img = bpy.data.images.load(path, check_existing=False)
    try:
        img.colorspace_settings.name = "Non-Color"
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        return px.reshape(h, w, 4)
    finally:
        bpy.data.images.remove(img)


def luminance(rgb):
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def _median5(luma, chunk=128):
    pad = np.pad(luma, 2, mode="edge")
    out = np.empty_like(luma)
    win = np.lib.stride_tricks.sliding_window_view
    for y in range(0, luma.shape[0], chunk):
        block = pad[y:y + chunk + 4]
        out[y:y + chunk] = np.median(win(block, (5, 5)), axis=(-2, -1))
    return out


def frame_stats(path):
    return stats_from_pixels(load_pixels(path))


def thumbnail(px, thumb_width):
    """Box-downsample an (h, w, 4) array to thumb_width wide (integer factor)."""
    h, w = px.shape[:2]
    f = max(1, w // int(thumb_width))
    hh, ww = (h // f) * f, (w // f) * f
    return px[:hh, :ww].reshape(hh // f, f, ww // f, f, 4).mean(axis=(1, 3))


def contact_sheet(paths, out_path, cols=6, thumb_width=320, pixels=None):
    """Tile thumbnails of frames (row-major, top-left first) into one PNG. Returns (w, h)."""
    thumbs = [thumbnail(pixels[i] if pixels else load_pixels(p), thumb_width) for i, p in enumerate(paths)]
    th, tw = thumbs[0].shape[:2]
    rows = (len(thumbs) + cols - 1) // cols
    sheet = np.zeros((rows * th, cols * tw, 4), dtype=np.float32)
    sheet[..., 3] = 1.0
    for i, t in enumerate(thumbs):
        r, c = divmod(i, cols)
        # Blender pixel rows run bottom-up: place row 0 at the top of the image.
        y0 = (rows - 1 - r) * th
        sheet[y0:y0 + th, c * tw:(c + 1) * tw] = t[:th, :tw]
    img = bpy.data.images.new("contact_sheet", cols * tw, rows * th, alpha=False, float_buffer=False)
    try:
        img.pixels.foreach_set(sheet.ravel())
        img.filepath_raw = out_path
        img.file_format = "PNG"
        img.save()
    finally:
        bpy.data.images.remove(img)
    return cols * tw, rows * th


def turnaround(objects, out_path, views=(0, 45, 90, 180), lens_mm=85, samples=48,
               resolution=(1600, 640), background=(0.32, 0.32, 0.34), pose=None):
    """Render a studio turnaround of `objects` (a list) side by side into one PNG.

    Frames every view on the objects' combined bounding box; a three-point studio
    light rig and a neutral backdrop are added to a temporary collection and removed
    afterwards. `pose(i)` can set a pose before view i renders. Returns out_path.
    """
    import math
    from mathutils import Vector
    from . import camera as _camera, lights as _lights, render as _render

    sc = bpy.context.scene
    pts = []
    deps = bpy.context.evaluated_depsgraph_get()
    for o in objects:
        ev = o.evaluated_get(deps)
        pts += [ev.matrix_world @ Vector(c) for c in ev.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center = (lo + hi) / 2
    size = max((hi - lo).length, 1e-4)
    tmp = bpy.data.collections.new("_turnaround")
    sc.collection.children.link(tmp)
    made = [
        # power scales with distance squared (lights sit ~3 object-sizes away)
        _lights.area("_key", (1.0, 0.97, 0.92), 900 * size * size, size, center + Vector((-1.5, -2.0, 1.6)) * size, coll=tmp),
        _lights.area("_fill", (0.85, 0.9, 1.0), 260 * size * size, size * 1.5, center + Vector((2.0, -1.5, 0.6)) * size, coll=tmp),
        _lights.area("_rim", (1.0, 1.0, 1.0), 650 * size * size, size, center + Vector((0.5, 2.2, 1.4)) * size, coll=tmp),
    ]
    for l in made:
        _camera.look_at(l, center)
    old_world = sc.world
    sc.world = bpy.data.worlds.new("_turnaround_world")
    _lights.world_color(background, 1.0)
    cam = _camera.make("_turn_cam", lens_mm, coll=tmp)
    cam.data.dof.use_dof = False
    cam.data.clip_start = size * 0.01
    old_cam = sc.camera
    sc.camera = cam
    dist = size * lens_mm / 36.0 * 1.1
    _render.apply_preset(sc, "preview", samples=samples, resolution=(resolution[0] // len(views), resolution[1]))
    sc.render.film_transparent = False
    tiles = []
    folder = os.path.dirname(out_path)
    for i, ang in enumerate(views):
        if pose:
            pose(i)
        a = math.radians(ang)
        cam.location = center + Vector((math.sin(a) * dist, -math.cos(a) * dist, size * 0.12))
        _camera.look_at(cam, center)
        tile = os.path.join(folder, f"_turn_{i}.png")
        sc.render.filepath = tile
        bpy.ops.render.render(write_still=True)
        tiles.append(tile)
    contact_sheet(tiles, out_path, cols=len(views), thumb_width=resolution[0] // len(views))
    for t in tiles:
        os.remove(t)
    for o in list(tmp.objects):
        bpy.data.objects.remove(o)
    bpy.data.collections.remove(tmp)
    sc.camera = old_cam
    sc.world = old_world
    return out_path


def _bvh(obj, depsgraph):
    from mathutils.bvhtree import BVHTree
    ev = obj.evaluated_get(depsgraph)
    me = ev.to_mesh()
    mw = ev.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys), verts


def clearance(obj_a, obj_b, depsgraph=None, sample=4):
    """Evaluated (deformed) surfaces: {'intersecting': bool, 'distance': min gap in meters (0 when touching)}.

    The distance is measured from every `sample`-th vertex of each surface to the other surface.
    """
    deps = depsgraph or bpy.context.evaluated_depsgraph_get()
    ta, va = _bvh(obj_a, deps)
    tb, vb = _bvh(obj_b, deps)
    if ta.overlap(tb):
        return {"intersecting": True, "distance": 0.0}
    best = float("inf")
    for tree, pts in ((tb, va), (ta, vb)):
        for p in pts[::max(1, sample)]:
            hit = tree.find_nearest(p)
            if hit[0] is not None:
                best = min(best, hit[3])
    return {"intersecting": False, "distance": best}


def stats_from_pixels(px):
    rgb = px[..., :3]
    luma = luminance(rgb)
    stats = {"mean_luma": float(luma.mean())}

    lap = (4.0 * luma[1:-1, 1:-1] - luma[:-2, 1:-1] - luma[2:, 1:-1]
           - luma[1:-1, :-2] - luma[1:-1, 2:])
    grad = (np.abs(luma[1:-1, 2:] - luma[1:-1, :-2]) + np.abs(luma[2:, 1:-1] - luma[:-2, 1:-1]))
    flat = grad <= np.percentile(grad, 50) if grad.size else grad.astype(bool)
    sel = lap[flat]
    if sel.size:
        mad = np.median(np.abs(sel - np.median(sel)))
        stats["noise_sigma"] = float(1.4826 * mad / np.sqrt(20.0))
    else:
        stats["noise_sigma"] = 0.0

    med = _median5(luma)
    stats["firefly_count"] = int(np.count_nonzero((luma > 4.0 * med) & (luma > 0.9)))
    stats["clipped_frac"] = float(np.mean(np.any(rgb >= 0.999, axis=-1)))

    d = np.diff(luma, axis=1)
    if luma.shape[1] > 17:
        ramp = np.abs(luma[:, 16:] - luma[:, :-16])
        gentle = (ramp > 1.0 / 255.0) & (ramp < 8.0 / 255.0)
        pairs = d[:, 8:8 + gentle.shape[1]]
        n = np.count_nonzero(gentle)
        stats["banding_score"] = float(np.count_nonzero((pairs == 0) & gentle) / n) if n else 0.0
    else:
        stats["banding_score"] = 0.0
    return stats
