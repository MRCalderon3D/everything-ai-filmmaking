import os
import tempfile

import bpy
from eaf_bpy import review


def _png(name, value, white_pixels=()):
    w, h = 64, 48
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False)
    px = [value, value, value, 1.0] * (w * h)
    for (x, y) in white_pixels:
        i = (y * w + x) * 4
        px[i:i + 3] = [1.0, 1.0, 1.0]
    img.pixels = px
    path = os.path.join(tempfile.mkdtemp(), f"{name}.png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    return path


def test_flat_frame_is_clean():
    stats = review.frame_stats(_png("flat", 0.5))
    assert stats["noise_sigma"] < 1e-3, stats
    assert stats["firefly_count"] == 0, stats
    assert abs(stats["mean_luma"] - 0.5) < 0.02, stats
    assert stats["clipped_frac"] == 0.0, stats


def test_contact_sheet_grid_size():
    paths = [_png(f"f{i}", 0.1 * i) for i in range(1, 8)]
    out = os.path.join(tempfile.mkdtemp(), "sheet.png")
    w, h = review.contact_sheet(paths, out, cols=3, thumb_width=32)
    assert (w, h) == (3 * 32, 3 * 24), (w, h)  # 7 thumbs -> 3 rows of 64x48 scaled to 32x24
    assert os.path.exists(out)


def test_clearance_between_meshes():
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.01, location=(0, 0, 0))
    a = bpy.context.active_object
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.01, location=(0.03, 0, 0))
    b = bpy.context.active_object
    gap = review.clearance(a, b)
    assert not gap["intersecting"]
    assert abs(gap["distance"] - 0.01) < 0.0006, gap
    b.location = (0.015, 0, 0)
    bpy.context.view_layer.update()
    assert review.clearance(a, b)["intersecting"]


def test_isolated_hot_pixels_are_fireflies():
    spots = [(5 + 5 * i, 10 + (i % 3) * 10) for i in range(10)]
    stats = review.frame_stats(_png("hot", 0.1, spots))
    assert stats["firefly_count"] == 10, stats


def _png16(name, encoded):
    """A 16-bit PNG whose stored (sRGB-encoded) value is `encoded`, like the renders the pipeline writes."""
    w, h = 64, 48
    lin = ((encoded + 0.055) / 1.055) ** 2.4 if encoded > 0.04045 else encoded / 12.92
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    img.pixels = [lin, lin, lin, 1.0] * (w * h)
    sc = bpy.context.scene
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "16"
    path = os.path.join(tempfile.mkdtemp(), f"{name}.png")
    img.save_render(path, scene=sc)
    bpy.data.images.remove(img)
    return path


def test_16bit_frames_read_as_stored_values_and_sheets_keep_brightness():
    p16 = _png16("mid16", 0.5)
    stats = review.frame_stats(p16)
    assert abs(stats["mean_luma"] - 0.5) < 0.02, stats      # same scale as an 8-bit frame of the same picture
    out = os.path.join(tempfile.mkdtemp(), "sheet16.png")
    review.contact_sheet([p16], out, cols=1, thumb_width=32)
    sheet = review.load_pixels(out)
    assert abs(float(sheet[..., 0].mean()) - 0.5) < 0.02, float(sheet[..., 0].mean())
