"""ITU-R BS.1770-4 integrated loudness (LUFS) and 4x-oversampled true peak (dBTP)."""
import math

import numpy as np

from . import dsp


def k_weighting_coeffs(sr):
    """BS.1770 K-weighting biquads for any rate (De Man 2016); equals the published 48 kHz values."""
    f0, gain, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = math.tan(math.pi * f0 / sr)
    vh = 10 ** (gain / 20.0)
    vb = vh ** 0.4996667741545416
    a0 = 1.0 + k / q + k * k
    shelf = ([(vh + vb * k / q + k * k) / a0, 2.0 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
             [1.0, 2.0 * (k * k - 1.0) / a0, (1.0 - k / q + k * k) / a0])
    f0, q = 38.13547087602444, 0.5003270373238773
    k = math.tan(math.pi * f0 / sr)
    a0 = 1.0 + k / q + k * k
    highpass = ([1.0, -2.0, 1.0], [1.0, 2.0 * (k * k - 1.0) / a0, (1.0 - k / q + k * k) / a0])
    return shelf, highpass


def _k_weight(x, sr):
    (b1, a1), (b2, a2) = k_weighting_coeffs(sr)
    return dsp.lfilter(b2, a2, dsp.lfilter(b1, a1, x))


def integrated_lufs(x, sr):
    """Gated integrated loudness of a (channels, n) signal (L, R weighted 1.0)."""
    x = np.atleast_2d(np.asarray(x, dtype=np.float64))
    y = _k_weight(x, sr)
    block, step = int(0.4 * sr), int(0.1 * sr)
    if y.shape[1] < block:
        return -math.inf
    starts = range(0, y.shape[1] - block + 1, step)
    sq = y ** 2
    csum = np.concatenate([np.zeros((sq.shape[0], 1)), np.cumsum(sq, axis=1)], axis=1)
    z = np.array([(csum[:, s + block] - csum[:, s]) / block for s in starts])  # (blocks, ch)
    power = z.sum(axis=1)
    lk = -0.691 + 10 * np.log10(np.maximum(power, 1e-20))
    keep = lk > -70.0
    if not np.any(keep):
        return -math.inf
    rel = -0.691 + 10 * np.log10(power[keep].mean()) - 10.0
    keep = keep & (lk > rel)
    if not np.any(keep):
        return -math.inf
    return float(-0.691 + 10 * np.log10(power[keep].mean()))


def _interp_kernel(factor=4, taps_per_phase=32):
    # 32 taps per phase (longer than the 12-tap BS.1770 reference) so transient overshoot reads
    # the way ffmpeg's ebur128 meter reads it. Odd length: the center lands on an integer tap, so
    # the original samples pass through unchanged (sinc zeros at every multiple of `factor`).
    n = factor * taps_per_phase + 1
    k = np.arange(n) - (n - 1) / 2.0
    h = np.sinc(k / factor) * np.blackman(n)
    return h / h.sum() * factor


def oversample(x, factor=4):
    """Zero-stuff and low-pass interpolate each channel by `factor`."""
    x = np.atleast_2d(np.asarray(x, dtype=np.float64))
    h = _interp_kernel(factor)
    up = np.zeros((x.shape[0], x.shape[1] * factor))
    up[:, ::factor] = x
    delay = (len(h) - 1) // 2
    out = np.stack([np.convolve(row, h)[delay:delay + up.shape[1]] for row in up])
    return out


def true_peak_dbtp(x, sr=None, factor=4):
    peak = float(np.max(np.abs(oversample(x, factor)))) if np.size(x) else 0.0
    return 20.0 * math.log10(max(peak, 1e-12))
