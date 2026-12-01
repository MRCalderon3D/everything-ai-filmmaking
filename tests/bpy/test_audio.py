import os
import tempfile

import numpy as np
from synth import dsp, loudness, mix, sampler, score, wavio

SR = 48000


def _dominant_hz(x, sr):
    mono = x.mean(axis=0) if x.ndim == 2 else x
    n = len(mono)
    spec = np.abs(np.fft.rfft(mono * np.hanning(n)))
    return np.argmax(spec) * sr / n


def test_ebu3341_stereo_sine_reads_minus_23_lufs():
    t = np.arange(20 * SR) / SR
    amp = 10 ** (-23 / 20)
    s = amp * np.sin(2 * np.pi * 1000 * t)
    lufs = loudness.integrated_lufs(np.stack([s, s]), SR)
    assert abs(lufs - (-23.0)) <= 0.1, lufs


def test_true_peak_sees_inter_sample_peak():
    n = np.arange(SR)
    x = 0.95 * np.sin(2 * np.pi * (SR / 4) * n / SR + np.pi / 4)
    sample_peak_db = 20 * np.log10(np.max(np.abs(x)))
    assert sample_peak_db < -3.0, sample_peak_db
    tp = loudness.true_peak_dbtp(np.stack([x, x]), SR)
    assert tp > -1.0, tp


def test_limiter_brings_true_peak_under_ceiling():
    n = np.arange(SR)
    x = 0.95 * np.sin(2 * np.pi * (SR / 4) * n / SR + np.pi / 4)
    y = mix.limit_true_peak(np.stack([x, x]), SR, ceiling_db=-1.0)
    assert loudness.true_peak_dbtp(y, SR) <= -1.0


def _write_sine(path, hz, seconds=1.0):
    t = np.arange(int(seconds * SR)) / SR
    s = 0.5 * np.sin(2 * np.pi * hz * t)
    wavio.write(path, np.stack([s, s]), SR, bits=24)


def test_wav_roundtrip_24bit():
    path = os.path.join(tempfile.mkdtemp(), "x.wav")
    _write_sine(path, 440)
    x, sr = wavio.read(path)
    assert sr == SR and x.shape[0] == 2
    assert abs(np.max(np.abs(x)) - 0.5) < 1e-3


def test_note_names_and_filename_map():
    assert sampler.note_number("A4") == 69
    assert sampler.note_number("A#0") == 22
    assert sampler.note_number("Db4") == 61
    d = tempfile.mkdtemp()
    for name in ("Inst_A4_v1_rr1.wav", "Inst_A4_v2_rr1.wav", "Inst_C5_v1_rr1.wav"):
        _write_sine(os.path.join(d, name), 440)
    regions = sampler.build_map(d, r"_(?P<note>[A-G][#b]?-?\d)_v(?P<dyn>\d)")
    assert sorted({r["note"] for r in regions}) == [69, 72]
    chosen = sampler.choose(regions, pitch=70, velocity=100)
    assert chosen["note"] == 69 and chosen["dyn"] == 2


def test_sampler_pitch_follows_key():
    d = tempfile.mkdtemp()
    _write_sine(os.path.join(d, "Tone_A4_v1.wav"), 440, seconds=2.0)
    regions = sampler.build_map(d, r"_(?P<note>[A-G][#b]?-?\d)_v(?P<dyn>\d)")
    at_root = sampler.render_note(regions, 69, 100, 1.0, SR)
    up_octave = sampler.render_note(regions, 81, 100, 1.0, SR)
    assert abs(_dominant_hz(at_root, SR) - 440) / 440 < 0.01
    assert abs(_dominant_hz(up_octave, SR) - 880) / 880 < 0.01


def test_score_renders_stems_of_full_length():
    d = tempfile.mkdtemp()
    _write_sine(os.path.join(d, "Tone_A4_v1.wav"), 440, seconds=2.0)
    spec = {
        "id": "SCORE_TEST", "sample_rate": SR, "duration_s": 3.0, "tempo_bpm": 90,
        "instruments": [{"name": "tone", "samples": d, "pattern": r"_(?P<note>[A-G][#b]?-?\d)_v(?P<dyn>\d)",
                         "gain_db": -6, "pan": 0.2, "reverb_send": 0.3}],
        "events": [{"instrument": "tone", "start_s": 0.5, "duration_s": 1.0, "pitch": 69, "velocity": 90}],
    }
    out = tempfile.mkdtemp()
    stems = score.render(spec, out)
    x, sr = wavio.read(stems["tone"])
    assert sr == SR and abs(x.shape[1] - 3 * SR) <= 1
    assert np.max(np.abs(x[:, : int(0.45 * SR)])) < 1e-4, "silence before the note"
    assert np.max(np.abs(x)) > 0.05


def test_mix_hits_loudness_and_ceiling():
    d = tempfile.mkdtemp()
    a = os.path.join(d, "a.wav")
    t = np.arange(4 * SR) / SR
    wavio.write(a, np.stack([0.3 * np.sin(2 * np.pi * 220 * t)] * 2), SR)
    report = mix.render({"sample_rate": SR, "duration_s": 4.0, "target_lufs": -16.0, "ceiling_dbtp": -1.0,
                         "tracks": [{"path": a, "gain_db": 0.0, "pan": 0.0, "offset_s": 0.0}]},
                        os.path.join(d, "mix.wav"))
    assert abs(report["lufs"] - (-16.0)) <= 0.5, report
    assert report["dbtp"] <= -1.0, report


def test_dsp_envelope_and_reverb_shapes():
    env = dsp.adsr(SR, SR, attack=0.1, decay=0.1, sustain=0.5, release=0.2)
    assert env[0] == 0.0 and abs(env[int(0.1 * SR)] - 1.0) < 0.01 and env[-1] < 1e-3
    ir = dsp.synth_ir(1.0, SR, predelay_ms=10, damping=0.3)
    assert ir.shape[0] == 2 and np.max(np.abs(ir[:, : int(0.009 * SR)])) == 0.0
