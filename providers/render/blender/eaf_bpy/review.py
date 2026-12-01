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
import bpy
import numpy as np


def load_pixels(path):
    img = bpy.data.images.load(path, check_existing=False)
    try:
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
