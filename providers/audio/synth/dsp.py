"""DSP building blocks (numpy). Signals are float arrays, stereo as (2, n)."""
import math

import numpy as np


def biquad(kind, f, q, gain_db, sr):
    """RBJ cookbook biquad coefficients (b, a) normalized so a[0] == 1."""
    A = 10 ** (gain_db / 40.0)
    w0 = 2 * math.pi * f / sr
    cw, sw = math.cos(w0), math.sin(w0)
    alpha = sw / (2 * q)
    if kind == "lowpass":
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "highpass":
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "bandpass":
        b = [alpha, 0.0, -alpha]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "peak":
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]
        a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    elif kind == "highshelf":
        sq = 2 * math.sqrt(A) * alpha
        b = [A * ((A + 1) + (A - 1) * cw + sq), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sq)]
        a = [(A + 1) - (A - 1) * cw + sq, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sq]
    elif kind == "lowshelf":
        sq = 2 * math.sqrt(A) * alpha
        b = [A * ((A + 1) - (A - 1) * cw + sq), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sq)]
        a = [(A + 1) + (A - 1) * cw + sq, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sq]
    else:
        raise ValueError(f"unknown biquad kind {kind!r}")
    return [v / a[0] for v in b], [1.0, a[1] / a[0], a[2] / a[0]]


def lfilter(b, a, x):
    """Direct-form-I biquad over a 1-D or (ch, n) signal. Exact IIR, Python loop per sample."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 2:
        return np.stack([lfilter(b, a, row) for row in x])
    b0, b1, b2 = b
    _, a1, a2 = a
    out = [0.0] * len(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, xi in enumerate(x.tolist()):
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = yi
        x2, x1, y2, y1 = x1, xi, y1, yi
    return np.asarray(out)


def filt(x, kind, f, sr, q=0.7071, gain_db=0.0):
    b, a = biquad(kind, f, q, gain_db, sr)
    return lfilter(b, a, x)


def one_pole_lowpass(x, coeff):
    """y[n] = (1-c) x[n] + c y[n-1]; vectorized per call via Python loop (cheap, short use)."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 2:
        return np.stack([one_pole_lowpass(r, coeff) for r in x])
    out = [0.0] * len(x)
    y = 0.0
    g = 1.0 - coeff
    for i, xi in enumerate(x.tolist()):
        y = g * xi + coeff * y
        out[i] = y
    return np.asarray(out)


def adsr(n, sr, attack, decay, sustain, release):
    """Envelope of n samples: attack, decay to sustain, hold, release to 0 at the end."""
    env = np.full(n, float(sustain))
    na, nd, nr = int(attack * sr), int(decay * sr), int(release * sr)
    na = min(na, n)
    env[:na] = np.linspace(0.0, 1.0, na, endpoint=False) if na else env[:0]
    if na < n:
        env[na] = 1.0
    d_end = min(n, na + nd)
    if d_end > na:
        env[na:d_end] = np.linspace(1.0, sustain, d_end - na)
    if nr:
        start = max(0, n - nr)
        env[start:] = env[start] * np.linspace(1.0, 0.0, n - start)
    return env


def noise(kind, n, rng=None):
    rng = rng or np.random.default_rng(0)
    w = rng.standard_normal(n)
    if kind == "white":
        return w / 3.0
    spec = np.fft.rfft(w)
    f = np.arange(len(spec), dtype=np.float64)
    f[0] = 1.0
    spec = spec / (np.sqrt(f) if kind == "pink" else f)
    out = np.fft.irfft(spec, n)
    return out / (np.max(np.abs(out)) + 1e-12) * 0.5


def resample(x, ratio):
    """Read x at `ratio` speed (2.0 = up an octave) with cubic Hermite interpolation."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 2:
        return np.stack([resample(r, ratio) for r in x])
    n_out = int(math.floor((len(x) - 3) / ratio))
    if n_out <= 0:
        return np.zeros(0)
    pos = np.arange(n_out) * ratio + 1.0
    i = pos.astype(np.int64)
    t = pos - i
    xm1, x0, x1, x2 = x[i - 1], x[i], x[i + 1], x[i + 2]
    c0 = x0
    c1 = 0.5 * (x1 - xm1)
    c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2
    c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1)
    return ((c3 * t + c2) * t + c1) * t + c0


def fft_convolve(x, ir):
    """Linear convolution of each channel of x with the matching channel of ir."""
    x = np.atleast_2d(x)
    ir = np.atleast_2d(ir)
    n = x.shape[1] + ir.shape[1] - 1
    size = 1 << (n - 1).bit_length()
    out = []
    for c in range(x.shape[0]):
        h = ir[c % ir.shape[0]]
        y = np.fft.irfft(np.fft.rfft(x[c], size) * np.fft.rfft(h, size), size)[:n]
        out.append(y)
    return np.stack(out)


def synth_ir(rt60_s, sr, predelay_ms=12.0, damping=0.35, seed=7):
    """Stereo room impulse: decorrelated noise, exponential decay, brightness falling with time."""
    rng = np.random.default_rng(seed)
    n = int(rt60_s * sr * 1.2)
    pre = int(predelay_ms * sr / 1000.0)
    t = np.arange(n) / sr
    env = np.exp(-6.907755 * t / rt60_s)
    chans = []
    for _ in range(2):
        nz = rng.standard_normal(n) * env
        # time-varying damping: blend toward a lowpassed copy as the tail ages
        dark = one_pole_lowpass(nz, 0.6 + 0.35 * damping)
        mixw = np.clip(t / rt60_s * (1.0 + 2.0 * damping), 0.0, 1.0)
        chans.append(np.concatenate([np.zeros(pre), (1 - mixw) * nz + mixw * dark]))
    ir = np.stack(chans)
    return ir / (np.sqrt(np.sum(ir ** 2) / 2.0) + 1e-12)


def apply_fades(x, sr, fade_in_s=0.0, fade_out_s=0.0, hold_s=None):
    """Linear-in-dB-ish (squared) fade in from the start and fade out ending at hold_s (default: the end)."""
    x = np.array(x, dtype=np.float64, copy=True)
    n = x.shape[-1]
    if fade_in_s and fade_in_s > 0:
        k = min(n, int(fade_in_s * sr))
        x[..., :k] *= np.linspace(0.0, 1.0, k) ** 2
    if fade_out_s and fade_out_s > 0:
        end = n if hold_s is None else min(n, int(hold_s * sr))
        k = min(end, int(fade_out_s * sr))
        x[..., end - k:end] *= np.linspace(1.0, 0.0, k) ** 2
        x[..., end:] = 0.0
    return x


def pan_stereo(mono, pan):
    """Constant-power pan, pan in [-1, 1]."""
    a = (pan + 1.0) * math.pi / 4.0
    return np.stack([mono * math.cos(a), mono * math.sin(a)])


def db(x):
    return 20.0 * math.log10(max(float(x), 1e-12))


def undb(d):
    return 10.0 ** (d / 20.0)
