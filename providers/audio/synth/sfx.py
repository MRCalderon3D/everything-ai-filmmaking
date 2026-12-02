"""Synthesized sound-effect recipes. Nothing recorded: every sound is built from
noise, oscillators, envelopes and filters. Each recipe takes (params, sr) and
returns a stereo float array (2, n) peaking at or below 1.0.

render(spec, out_dir) places cues on a timeline and writes one stem per `stem`.
"""
import math
import os

import numpy as np

from . import dsp, wavio


def _rng(params, default):
    return np.random.default_rng(int(params.get("seed", default)))


def _norm(x, peak=0.9):
    m = float(np.max(np.abs(x))) if x.size else 0.0
    return x * (peak / m) if m > 0 else x


def _stereo(mono_l, mono_r=None):
    return np.stack([mono_l, mono_l if mono_r is None else mono_r])


def _tv_bandpass(x, centers, q, sr, block=256):
    """Band-pass whose center follows `centers` (one value per sample), coefficients per block."""
    out = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    xs = x.tolist()
    for start in range(0, len(xs), block):
        f = float(np.clip(centers[min(start, len(centers) - 1)], 20.0, sr * 0.45))
        b, a = dsp.biquad("bandpass", f, q, 0.0, sr)
        b0, b1, b2 = b
        _, a1, a2 = a
        for i in range(start, min(start + block, len(xs))):
            xi = xs[i]
            yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
            out[i] = yi
            x2, x1, y2, y1 = x1, xi, y1, yi
    return out


def rain(params, sr):
    """Rain on a window and roof: hiss bed, low roof rumble, and individual glass ticks."""
    dur = float(params.get("duration_s", 10.0))
    n = int(dur * sr)
    rng = _rng(params, 11)
    intensity = float(params.get("intensity", 1.0))
    chans = []
    for c in range(2):
        hiss = dsp.filt(dsp.filt(dsp.noise("pink", n, rng), "highpass", 900, sr), "lowpass", 9000, sr)
        mod = 1.0 + 0.25 * dsp.filt(rng.standard_normal(n) * 0.3, "lowpass", 3.0, sr)
        roof = dsp.filt(dsp.noise("brown", n, rng), "lowpass", 320, sr) * 0.6
        chans.append(hiss * mod * 0.5 + roof)
    bed = np.stack(chans)
    drops = np.zeros((2, n))
    count = int(dur * float(params.get("density", 45.0)) * intensity)
    for _ in range(count):
        t0 = int(rng.uniform(0, n - int(0.05 * sr)))
        f = rng.uniform(2200, 6500)
        d = rng.uniform(0.004, 0.018)
        m = int(0.05 * sr)
        tt = np.arange(m) / sr
        tick = np.sin(2 * np.pi * f * tt) * np.exp(-tt / d) * rng.uniform(0.15, 0.6)
        pan = rng.uniform(-0.9, 0.9)
        drops[:, t0:t0 + m] += dsp.pan_stereo(tick, pan)
    return _norm(bed * 0.8 + drops * 0.5, 0.8 * intensity if intensity < 1 else 0.8)


def thunder(params, sr):
    """Crack (near) plus a long rolling rumble; `distance` 0 (overhead) to 1 (far)."""
    dur = float(params.get("duration_s", 5.0))
    n = int(dur * sr)
    rng = _rng(params, 23)
    distance = float(params.get("distance", 0.5))
    t = np.arange(n) / sr
    env = np.zeros(n)
    for _ in range(int(rng.integers(4, 8))):
        c = rng.uniform(0.05, dur * 0.6)
        w = rng.uniform(0.15, 0.9)
        env += rng.uniform(0.4, 1.0) * np.exp(-((t - c) / w) ** 2) * (t >= 0)
    env *= np.exp(-t / (dur * 0.45))
    rumble = dsp.filt(dsp.noise("brown", n, rng), "lowpass", 160 - 60 * distance, sr)
    out = rumble * env
    if distance < 0.7:
        crack_n = int(0.25 * sr)
        tc = np.arange(crack_n) / sr
        near = (1 - distance) ** 2  # high-frequency crack fades fast with distance
        crack = dsp.filt(rng.standard_normal(crack_n), "lowpass", 300 + 2500 * near, sr) * np.exp(-tc / 0.06)
        out[:crack_n] += crack * 0.5 * near
    l, r = out, np.roll(out, int(0.012 * sr))
    return _norm(_stereo(l, r), 0.9)


def gust(params, sr):
    """A wind gust swelling to `peak_s`, plus a whistle through a crack at `whistle_hz`."""
    dur = float(params.get("duration_s", 3.0))
    n = int(dur * sr)
    rng = _rng(params, 31)
    peak = float(params.get("peak_s", dur * 0.4))
    t = np.arange(n) / sr
    env = np.where(t < peak, (t / peak) ** 2, np.exp(-(t - peak) / max(0.2, (dur - peak) * 0.45)))
    centers = 350 + 650 * env + 80 * np.sin(2 * np.pi * 0.7 * t)
    body = _tv_bandpass(dsp.noise("pink", n, rng), centers, 0.8, sr) * 3.0
    whistle_hz = float(params.get("whistle_hz", 1450))
    wcent = whistle_hz * (1 + 0.04 * np.sin(2 * np.pi * 1.3 * t) + 0.06 * env)
    whistle = _tv_bandpass(dsp.noise("white", n, rng), wcent, 35.0, sr) * 6.0 * env ** 1.5
    mono = (body + whistle * float(params.get("whistle", 0.6))) * env
    return _norm(_stereo(mono, np.roll(mono, int(0.004 * sr))), 0.85)


def flame_flutter(params, sr):
    """Soft candle-flame flutter: low rumble with 8-15 Hz flicker and rare crackles."""
    dur = float(params.get("duration_s", 2.0))
    n = int(dur * sr)
    rng = _rng(params, 41)
    t = np.arange(n) / sr
    flick = 0.6 + 0.4 * np.sin(2 * np.pi * rng.uniform(8, 15) * t + rng.uniform(0, 6)) * \
        (0.5 + 0.5 * dsp.filt(rng.standard_normal(n), "lowpass", 4, sr) * 3)
    base = dsp.filt(dsp.filt(dsp.noise("brown", n, rng), "lowpass", 260, sr), "highpass", 40, sr) * flick
    crackles = np.zeros(n)
    for _ in range(int(dur * float(params.get("crackles_per_s", 1.5)))):
        t0 = int(rng.uniform(0, n - 400))
        crackles[t0:t0 + 400] += rng.standard_normal(400) * np.exp(-np.arange(400) / 60.0) * 0.3
    crackles = dsp.filt(crackles, "highpass", 1500, sr)
    level = np.interp(t, *zip(*params["level"])) if params.get("level") else 1.0
    mono = (base + crackles) * level
    return _norm(_stereo(mono), 0.6)


def wax_step(params, sr):
    """A soft, slightly squishy wax footstep: low thump, damped tap, faint squeak."""
    rng = _rng(params, 51)
    n = int(0.3 * sr)
    t = np.arange(n) / sr
    f0 = rng.uniform(130, 190)
    thump = np.sin(2 * np.pi * f0 * t * (1 - 0.3 * t)) * np.exp(-t / 0.035)
    tap = dsp.filt(rng.standard_normal(n), "lowpass", 2200, sr) * np.exp(-t / 0.012) * 0.6
    sq_f = rng.uniform(1800, 2600) * (1 + 0.6 * t)
    squeak = np.sin(2 * np.pi * np.cumsum(sq_f) / sr) * np.exp(-t / 0.025) * 0.08
    return _norm(_stereo(thump + tap + squeak), 0.8)


def ignition(params, sr):
    """A wick catching: tiny crackle, a soft whoomp opening up, a bright pop."""
    rng = _rng(params, 61)
    n = int(0.9 * sr)
    t = np.arange(n) / sr
    crackle = np.zeros(n)
    for _ in range(12):
        t0 = int(rng.uniform(0, 0.06) * sr)
        crackle[t0:t0 + 200] += rng.standard_normal(200) * np.exp(-np.arange(200) / 40.0)
    crackle = dsp.filt(crackle, "highpass", 2000, sr) * 0.4
    sweep = np.clip(200 + 2800 * (t / 0.15), 200, 3000) * np.exp(-np.maximum(0, t - 0.15) / 0.3)
    whoomp = _tv_bandpass(dsp.noise("pink", n, rng), sweep, 0.9, sr) * 4.0 * np.minimum(1, t / 0.02) * np.exp(-t / 0.28)
    pop = np.sin(2 * np.pi * 880 * t) * np.exp(-t / 0.02) * 0.35
    return _norm(_stereo(crackle + whoomp + pop), 0.85)


RECIPES = {"rain": rain, "thunder": thunder, "gust": gust, "flame_flutter": flame_flutter,
           "wax_step": wax_step, "ignition": ignition}


def render(spec, out_dir):
    """spec: {sample_rate, duration_s, cues:[{stem, recipe, start_s, gain_db, pan, params}]}"""
    sr = int(spec.get("sample_rate", 48000))
    n = int(round(float(spec["duration_s"]) * sr))
    os.makedirs(out_dir, exist_ok=True)
    stems = {}
    for cue in spec["cues"]:
        recipe = RECIPES[cue["recipe"]]
        x = recipe(dict(cue.get("params", {})), sr)
        pan = float(cue.get("pan", 0.0))
        if pan:
            x = np.stack([x[0] * min(1.0, 1.0 - pan), x[1] * min(1.0, 1.0 + pan)])
        x = x * dsp.undb(float(cue.get("gain_db", 0.0)))
        if cue.get("fade_in_s") or cue.get("fade_out_s"):
            x = dsp.apply_fades(x, sr, float(cue.get("fade_in_s", 0)), float(cue.get("fade_out_s", 0)))
        start = int(round(float(cue.get("start_s", 0.0)) * sr))
        bus = stems.setdefault(cue["stem"], np.zeros((2, n)))
        end = min(n, start + x.shape[1])
        if end > start:
            bus[:, start:end] += x[:, : end - start]
    paths = {}
    for name, bus in stems.items():
        paths[name] = wavio.write(os.path.join(out_dir, f"{name}.wav"), bus, sr, bits=32)
    return paths
