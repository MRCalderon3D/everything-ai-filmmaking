"""Render a score (schemas/score.schema.json) to one stem per instrument.

Instruments either play samples (samples + pattern) or a built-in synth voice
(synth: bell | pad | sine) for colors a library lacks. Each stem carries its
own reverb send through a shared synthesized room.
"""
import os

import numpy as np

from . import dsp, sampler, wavio


def _load_spec(spec):
    if isinstance(spec, str):
        import json
        if spec.endswith((".yaml", ".yml")):
            raise ValueError("pass a parsed dict for YAML scores (the Node side parses YAML)")
        with open(spec, encoding="utf-8") as fh:
            return json.load(fh)
    return spec


def synth_voice(kind, pitch, velocity, duration_s, sr, release_s=1.2):
    """Simple tuned voices: bell (inharmonic partials), pad (detuned saws, filtered), sine."""
    f = 440.0 * 2 ** ((pitch - 69) / 12.0)
    n = int((duration_s + release_s) * sr)
    t = np.arange(n) / sr
    if kind == "bell":
        partials = [(1.0, 1.0, 1.6), (2.76, 0.45, 1.0), (5.40, 0.25, 0.6), (8.93, 0.12, 0.35)]
        y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in partials)
    elif kind == "pad":
        y = sum(((t * f * (1 + det) + ph) % 1.0) * 2 - 1 for det, ph in ((-0.004, 0.0), (0.0, 0.33), (0.005, 0.66)))
        y = dsp.filt(y / 3.0, "lowpass", min(4 * f, 6000), sr)
        y = y * dsp.adsr(n, sr, 0.6, 0.4, 0.8, release_s)
    else:
        y = np.sin(2 * np.pi * f * t) * dsp.adsr(n, sr, 0.02, 0.1, 0.8, release_s)
    y = y / (np.max(np.abs(y)) + 1e-12)
    return np.stack([y, y]) * (velocity / 127.0) ** 1.5


def render(spec, out_dir, reverb_rt60=2.2):
    """Write <out_dir>/<instrument>.wav (24-bit) for every instrument; return {name: path}."""
    spec = _load_spec(spec)
    sr = int(spec.get("sample_rate", 48000))
    n = int(round(float(spec["duration_s"]) * sr))
    os.makedirs(out_dir, exist_ok=True)
    ir = dsp.synth_ir(reverb_rt60, sr, predelay_ms=18.0, damping=0.4)
    stems = {}
    for inst in spec["instruments"]:
        name = inst["name"]
        regions = sampler.build_map(inst["samples"], inst["pattern"], inst.get("recursive", False),
                                    default_note=inst.get("default_note")) if inst.get("samples") else None
        dry = np.zeros((2, n))
        rr = 0
        for ev in (e for e in spec["events"] if e["instrument"] == name):
            start = int(round(float(ev["start_s"]) * sr))
            if regions:
                note = sampler.render_note(regions, int(ev["pitch"]), int(ev.get("velocity", 90)),
                                           float(ev["duration_s"]), sr, release_s=float(inst.get("release_s", 0.35)),
                                           rr_index=rr)
                rr += 1
            else:
                note = synth_voice(inst.get("synth", "sine"), int(ev["pitch"]), int(ev.get("velocity", 90)),
                                   float(ev["duration_s"]), sr, release_s=float(inst.get("release_s", 1.2)))
            if ev.get("fade_in_s") or ev.get("fade_out_s"):
                note = dsp.apply_fades(note, sr, float(ev.get("fade_in_s", 0)), float(ev.get("fade_out_s", 0)),
                                       hold_s=float(ev["duration_s"]) if ev.get("fade_out_s") else None)
            end = min(n, start + note.shape[1])
            if end > start:
                dry[:, start:end] += note[:, : end - start]
        mono = dry.mean(axis=0)
        placed = dsp.pan_stereo(mono, float(inst.get("pan", 0.0))) * np.sqrt(2.0)
        send = float(inst.get("reverb_send", 0.0))
        wet = dsp.fft_convolve(placed, ir)[:, :n] * send if send > 0 else 0.0
        stem = (placed * (1.0 - 0.5 * send) + wet) * dsp.undb(float(inst.get("gain_db", 0.0)))
        path = os.path.join(out_dir, f"{name}.wav")
        wavio.write(path, stem, sr, bits=32)  # float: overs survive to the mix
        stems[name] = path
    return stems
