"""Mixdown: place tracks, normalize to a loudness target, limit true peak."""
import numpy as np

from . import dsp, loudness, wavio


def limit_true_peak(x, sr, ceiling_db=-1.0, release_s=0.08, lookahead_s=0.002, factor=4):
    """Look-ahead gain limiter driven by the oversampled (true) peak envelope."""
    x = np.atleast_2d(np.asarray(x, dtype=np.float64))
    ceiling = dsp.undb(ceiling_db - 0.05)
    y = x
    for _ in range(4):
        over = loudness.oversample(y, factor)
        env = np.abs(over).max(axis=0).reshape(-1, factor).max(axis=1)
        need = np.minimum(1.0, ceiling / np.maximum(env, 1e-12))
        look = max(1, int(lookahead_s * sr))
        # look-ahead: each sample takes the minimum gain of the next `look` samples
        pad = np.concatenate([need, np.ones(look)])
        win = np.lib.stride_tricks.sliding_window_view(pad, look + 1).min(axis=1)[: len(need)]
        # release: gain recovers smoothly; attack is immediate
        rel = np.exp(-1.0 / (release_s * sr))
        g = win.tolist()
        cur = 1.0
        for i, target in enumerate(g):
            cur = target if target < cur else target + (cur - target) * rel
            g[i] = cur
        y = y * np.asarray(g)
        if loudness.true_peak_dbtp(y, sr, factor) <= ceiling_db:
            return y
    return y * dsp.undb(ceiling_db - loudness.true_peak_dbtp(y, sr, factor) - 0.05)


def render(spec, out_path):
    """spec: {sample_rate, duration_s, target_lufs, ceiling_dbtp, tracks:[{path, gain_db, pan, offset_s}]}"""
    sr = int(spec.get("sample_rate", 48000))
    n = int(round(float(spec["duration_s"]) * sr))
    bus = np.zeros((2, n))
    for tr in spec["tracks"]:
        x, tsr = wavio.read(tr["path"])
        if tsr != sr:
            x = dsp.resample(x, tsr / sr)
        if x.shape[0] == 1:
            x = np.vstack([x, x])
        pan = float(tr.get("pan", 0.0))
        if pan:
            x = np.stack([x[0] * min(1.0, 1.0 - pan), x[1] * min(1.0, 1.0 + pan)])
        start = int(round(float(tr.get("offset_s", 0.0)) * sr))
        end = min(n, start + x.shape[1])
        if end > start:
            bus[:, start:end] += x[:, : end - start] * dsp.undb(float(tr.get("gain_db", 0.0)))
    target = float(spec.get("target_lufs", -16.0))
    ceiling = float(spec.get("ceiling_dbtp", -1.0))
    for _ in range(3):
        lufs = loudness.integrated_lufs(bus, sr)
        if not np.isfinite(lufs):
            break
        bus = bus * dsp.undb(target - lufs)
        bus = limit_true_peak(bus, sr, ceiling)
        if abs(loudness.integrated_lufs(bus, sr) - target) <= 0.3:
            break
    report = {"lufs": loudness.integrated_lufs(bus, sr), "dbtp": loudness.true_peak_dbtp(bus, sr)}
    if spec.get("fade_out_s"):
        nf = int(float(spec["fade_out_s"]) * sr)
        bus[:, n - nf:] *= np.linspace(1.0, 0.0, nf) ** 2
        report = {"lufs": loudness.integrated_lufs(bus, sr), "dbtp": loudness.true_peak_dbtp(bus, sr)}
    wavio.write(out_path, bus, sr, bits=24)
    return report
