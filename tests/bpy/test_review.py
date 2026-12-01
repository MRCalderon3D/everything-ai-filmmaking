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


def test_isolated_hot_pixels_are_fireflies():
    spots = [(5 + 5 * i, 10 + (i % 3) * 10) for i in range(10)]
    stats = review.frame_stats(_png("hot", 0.1, spots))
    assert stats["firefly_count"] == 10, stats
