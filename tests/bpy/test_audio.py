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


def test_true_peak_is_accurate_and_never_below_sample_peak():
    n = np.arange(SR)
    x = dsp.apply_fades(0.95 * np.sin(2 * np.pi * (SR / 4) * n / SR + np.pi / 4), SR, 0.01, 0.01)
    tp = loudness.true_peak_dbtp(np.stack([x, x]), SR)
    assert abs(tp - 20 * np.log10(0.95)) < 0.1, tp
    # a slow sine peaks on (almost) a sample: true peak must equal the sample peak, never droop below it
    slow = 0.5 * np.sin(2 * np.pi * 100 * n / SR)
    sp = 20 * np.log10(np.max(np.abs(slow)))
    tp_slow = loudness.true_peak_dbtp(np.stack([slow, slow]), SR)
    assert sp - 0.01 <= tp_slow <= sp + 0.01, (sp, tp_slow)
    # high in the band the interpolator must neither droop nor ring: a 15 kHz sine reads its amplitude
    # 10 ms ramps: an abrupt start is a real transient whose reconstruction overshoots
    hi = dsp.apply_fades(0.9 * np.sin(2 * np.pi * 15000 * n / SR + 0.3), SR, 0.01, 0.01)
    tp_hi = loudness.true_peak_dbtp(np.stack([hi, hi]), SR)
    assert abs(tp_hi - 20 * np.log10(0.9)) < 0.1, tp_hi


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


def test_unpitched_samples_take_a_default_note():
    d = tempfile.mkdtemp()
    for name in ("Timp_Hit_v1_rr1.wav", "Timp_Hit_v3_rr1.wav"):
        _write_sine(os.path.join(d, name), 100)
    regions = sampler.build_map(d, r"_v(?P<dyn>\d)_rr(?P<rr>\d)", default_note=50)
    assert {r["note"] for r in regions} == {50}


def _centroid(x, sr):
    mono = x.mean(axis=0)
    spec = np.abs(np.fft.rfft(mono))
    f = np.fft.rfftfreq(len(mono), 1 / sr)
    return float((spec * f).sum() / (spec.sum() + 1e-12))


def test_sfx_recipes_are_sane():
    from synth import sfx
    for name, params in (("rain", {"duration_s": 2.0}), ("thunder", {"duration_s": 3.0}),
                         ("gust", {"duration_s": 2.0}), ("flame_flutter", {"duration_s": 1.5}),
                         ("wax_step", {}), ("ignition", {})):
        x = getattr(sfx, name)(params, SR)
        assert x.ndim == 2 and x.shape[0] == 2 and x.shape[1] > SR // 10, name
        assert np.all(np.isfinite(x)), name
        assert 0.01 < np.max(np.abs(x)) <= 1.0, (name, np.max(np.abs(x)))
    assert _centroid(sfx.thunder({"duration_s": 3.0}, SR), SR) < 400
    assert _centroid(sfx.rain({"duration_s": 2.0}, SR), SR) > 1500


def test_wax_step_is_short_and_gust_swells():
    from synth import sfx
    step = sfx.wax_step({}, SR)
    e = np.cumsum(step.mean(axis=0) ** 2)
    assert e[int(0.15 * SR)] / e[-1] > 0.95
    g = sfx.gust({"duration_s": 2.0, "peak_s": 1.0}, SR).mean(axis=0)
    rms = lambda a: float(np.sqrt(np.mean(a ** 2)))
    assert rms(g[int(0.8 * SR):int(1.2 * SR)]) > 2 * rms(g[: int(0.2 * SR)])


def test_sfx_render_places_cues_on_stems():
    from synth import sfx
    out = tempfile.mkdtemp()
    stems = sfx.render({"sample_rate": SR, "duration_s": 3.0, "cues": [
        {"stem": "foley", "recipe": "wax_step", "start_s": 1.0, "gain_db": -6, "pan": -0.3},
        {"stem": "foley", "recipe": "wax_step", "start_s": 2.0, "params": {"seed": 4}},
    ]}, out)
    x, sr = wavio.read(stems["foley"])
    assert abs(x.shape[1] - 3 * SR) <= 1
    assert np.max(np.abs(x[:, : int(0.95 * SR)])) < 1e-4
    assert np.max(np.abs(x[:, int(1.0 * SR): int(1.2 * SR)])) > 0.01


def test_event_fades_shape_notes_and_cues():
    from synth import sfx
    d = tempfile.mkdtemp()
    _write_sine(os.path.join(d, "Tone_A4_v1.wav"), 440, seconds=3.0)
    spec = {"id": "SCORE_FADE", "sample_rate": SR, "duration_s": 3.0,
            "instruments": [{"name": "tone", "samples": d, "pattern": r"_(?P<note>[A-G][#b]?-?\d)_v(?P<dyn>\d)"}],
            "events": [{"instrument": "tone", "start_s": 0.0, "duration_s": 2.0, "pitch": 69, "velocity": 100,
                        "fade_in_s": 1.0}]}
    x, _ = wavio.read(score.render(spec, tempfile.mkdtemp())["tone"])
    rms = lambda a: float(np.sqrt(np.mean(a ** 2)))
    assert rms(x[:, : int(0.2 * SR)]) < 0.3 * rms(x[:, int(1.2 * SR): int(1.4 * SR)])
    stems = sfx.render({"sample_rate": SR, "duration_s": 2.0, "cues": [
        {"stem": "bed", "recipe": "rain", "start_s": 0.0, "params": {"duration_s": 2.0}, "fade_out_s": 1.0}]},
        tempfile.mkdtemp())
    y, _ = wavio.read(stems["bed"])
    assert rms(y[:, int(1.85 * SR):]) < 0.3 * rms(y[:, : int(0.5 * SR)])


def test_dsp_envelope_and_reverb_shapes():
    env = dsp.adsr(SR, SR, attack=0.1, decay=0.1, sustain=0.5, release=0.2)
    assert env[0] == 0.0 and abs(env[int(0.1 * SR)] - 1.0) < 0.01 and env[-1] < 1e-3
    ir = dsp.synth_ir(1.0, SR, predelay_ms=10, damping=0.3)
    assert ir.shape[0] == 2 and np.max(np.abs(ir[:, : int(0.009 * SR)])) == 0.0


def test_wav_float32_keeps_overs():
    path = os.path.join(tempfile.mkdtemp(), "hot.wav")
    t = np.arange(SR // 10) / SR
    s = 1.5 * np.sin(2 * np.pi * 220 * t)
    wavio.write(path, np.stack([s, s]), SR, bits=32)
    x, sr = wavio.read(path)
    assert sr == SR and abs(np.max(np.abs(x)) - 1.5) < 1e-3


def test_overlapping_sfx_cues_are_not_clipped_in_the_stem():
    from synth import sfx
    out = tempfile.mkdtemp()
    cues = [{"stem": "weather", "recipe": "thunder", "start_s": 0.2, "gain_db": 6} for _ in range(3)]
    stems = sfx.render({"sample_rate": SR, "duration_s": 2.0, "cues": cues}, out)
    x, _ = wavio.read(stems["weather"])
    assert np.max(np.abs(x)) > 1.0, "summed cues above full scale must survive into the stem for the mix to handle"


OUTDOOR = (("quack", {}), ("quack", {"f0": 420, "duration_s": 0.6, "mew": 0.8, "rasp": 0.5}),
           ("birdsong", {"duration_s": 2.0}), ("water_lap", {"duration_s": 2.0}),
           ("dirt_step", {}), ("cloth_flap", {}), ("inhale", {"duration_s": 1.0}))


def test_outdoor_and_creature_recipes_are_sane():
    from synth import sfx
    for name, params in OUTDOOR:
        x = getattr(sfx, name)(params, SR)
        assert x.ndim == 2 and x.shape[0] == 2 and x.shape[1] > SR // 20, name
        assert np.all(np.isfinite(x)), name
        assert 0.01 < np.max(np.abs(x)) <= 1.0, (name, np.max(np.abs(x)))
    assert "quack" in sfx.RECIPES and "inhale" in sfx.RECIPES


def _fundamental(x, sr, lo=150, hi=1500):
    """Strongest autocorrelation lag in [1/hi, 1/lo] over the loudest 100 ms."""
    m = x.mean(axis=0)
    w = int(0.1 * sr)
    c = int(np.argmax(np.convolve(m * m, np.ones(w), "same")))
    seg = m[max(0, c - w // 2): c + w // 2]
    ac = np.correlate(seg, seg, "full")[len(seg) - 1:]
    a, b = int(sr / hi), int(sr / lo)
    return sr / (a + int(np.argmax(ac[a:b])))


def test_quack_pitch_and_length_follow_params():
    from synth import sfx
    duck = sfx.quack({"f0": 700, "duration_s": 0.25}, SR)
    kitten = sfx.quack({"f0": 400, "duration_s": 0.6}, SR)
    assert abs(duck.shape[1] - int(0.25 * SR)) < SR // 50
    assert abs(kitten.shape[1] - int(0.6 * SR)) < SR // 50
    assert 600 < _fundamental(duck, SR) < 800, _fundamental(duck, SR)
    assert 340 < _fundamental(kitten, SR) < 460, _fundamental(kitten, SR)
    assert 700 < _centroid(duck, SR) < 5000      # nasal, buzzy: energy in the formants


def test_inhale_swells_and_steps_are_short():
    rms = lambda a: float(np.sqrt(np.mean(a ** 2)))
    from synth import sfx
    b = sfx.inhale({"duration_s": 1.0}, SR).mean(axis=0)
    assert rms(b[int(0.7 * SR):int(0.95 * SR)]) > 3 * rms(b[:int(0.2 * SR)])
    step = sfx.dirt_step({}, SR).mean(axis=0)
    assert step.shape[0] < int(0.4 * SR)
    assert rms(step[: int(0.05 * SR)]) > 5 * rms(step[-int(0.05 * SR):])
    assert _centroid(sfx.birdsong({"duration_s": 2.0}, SR), SR) > 2000
    assert _centroid(sfx.water_lap({"duration_s": 2.0}, SR), SR) < 1500
