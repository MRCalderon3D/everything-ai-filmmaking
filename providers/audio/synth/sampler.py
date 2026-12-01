"""Sample maps built from filename patterns, and pitched note rendering.

Many free libraries name files systematically (Inst_A#3_v2_rr1.wav) instead
of shipping SFZ maps. build_map() reads note, dynamic layer and round robin
from a regex with named groups: note (required), dyn, rr (optional).
"""
import os
import re

import numpy as np

from . import dsp, wavio

NOTE_OFFSETS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
_cache = {}


def note_number(name):
    """MIDI note number from a name like A4, A#0, Db4, C-1 (C4 = 60)."""
    m = re.fullmatch(r"([A-Ga-g])([#b]?)(-?\d+)", name.strip())
    if not m:
        raise ValueError(f"not a note name: {name!r}")
    n = NOTE_OFFSETS[m.group(1).upper()] + {"#": 1, "b": -1, "": 0}[m.group(2)]
    return n + (int(m.group(3)) + 1) * 12


def build_map(directory, pattern, recursive=False, default_note=None):
    """Regions [{path, note, dyn, rr}] for every WAV whose name matches pattern.

    default_note: MIDI note for samples whose names carry no note (timpani hits,
    unpitched percussion); used when the pattern has no `note` group.
    """
    rx = re.compile(pattern)
    regions = []
    walker = os.walk(directory) if recursive else [(directory, [], os.listdir(directory))]
    for root, _dirs, files in walker:
        for name in sorted(files):
            if not name.lower().endswith(".wav"):
                continue
            m = rx.search(name)
            if not m:
                continue
            g = m.groupdict()
            if g.get("note"):
                note = note_number(g["note"])
            elif default_note is not None:
                note = int(default_note)
            else:
                raise ValueError(f"{name}: pattern has no note group and no default_note was given")
            regions.append({
                "path": os.path.join(root, name),
                "note": note,
                "dyn": int(g.get("dyn") or 1),
                "rr": int(g.get("rr") or 1),
            })
    if not regions:
        raise ValueError(f"no samples in {directory} match {pattern!r}")
    return regions


def choose(regions, pitch, velocity, rr_index=0):
    """Nearest sampled note; dynamic layer by velocity (1..127 spread over layers); round robin."""
    best = min(abs(r["note"] - pitch) for r in regions)
    near = [r for r in regions if abs(r["note"] - pitch) == best]
    root = min(r["note"] for r in near if r["note"] >= pitch) if any(r["note"] >= pitch for r in near) else near[0]["note"]
    near = [r for r in near if r["note"] == root]
    layers = sorted({r["dyn"] for r in near})
    layer = layers[min(len(layers) - 1, int((velocity - 1) / 128.0 * len(layers)))]
    pool = sorted((r for r in near if r["dyn"] == layer), key=lambda r: r["rr"])
    return pool[rr_index % len(pool)]


def load(path):
    if path not in _cache:
        _cache[path] = wavio.read(path)
    return _cache[path]


def render_note(regions, pitch, velocity, duration_s, sr, release_s=0.35, rr_index=0, attack_s=0.004):
    """Stereo note: chosen sample pitched to `pitch`, held duration_s, then a release fade."""
    region = choose(regions, pitch, velocity, rr_index)
    data, src_sr = load(region["path"])
    if data.shape[0] == 1:
        data = np.vstack([data, data])
    ratio = 2.0 ** ((pitch - region["note"]) / 12.0) * (src_sr / sr)
    total = int((duration_s + release_s) * sr)
    seg = data[:, : int(total * ratio) + 4]
    y = dsp.resample(seg, ratio)[:, :total]
    if y.shape[1] < total:
        y = np.pad(y, ((0, 0), (0, total - y.shape[1])))
    env = np.ones(total)
    na = int(attack_s * sr)
    if na:
        env[:na] = np.linspace(0.0, 1.0, na)
    hold = int(duration_s * sr)
    if total > hold:
        env[hold:] = np.linspace(1.0, 0.0, total - hold) ** 2
    gain = (velocity / 127.0) ** 1.5
    return y * env * gain
