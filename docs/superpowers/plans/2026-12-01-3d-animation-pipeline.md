# 3D Animation Pipeline and the "Wick" A/B Films: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the scaffold a real 3D animation path (Blender, headless or through MCP) and use it to make the ~20 s short *Wick* twice: film A built by versioned bpy scripts, film B built live through the Blender MCP server. Finish with an A vs B report.

**Architecture:** Node stays the orchestrator: zero-dependency CommonJS, pure planning functions with unit tests, and thin CLIs. All 3D and audio work runs inside Blender 5.3's bundled Python (bpy and numpy), from a shared helper package under `providers/render/blender/eaf_bpy/` and `providers/audio/synth/`. Projects opt in with `pipeline: 3d` in `project.yaml`. Rendering goes through a new `render` provider kind, and ffmpeg conforms frames plus the mix into the delivery files.

**Tech Stack:** Node >= 18 (CommonJS, no npm deps), Blender 5.3.0 (Cycles with OptiX on an RTX 4060 Laptop, Python 3.13, numpy 2.3, Rigify, aud), ffmpeg 8.1, Codex CLI 0.167.1 (concept references only), and a CC0 orchestral sample library (VSCO 2 Community Edition).

**Spec:** `docs/superpowers/specs/2026-12-01-3d-animation-pipeline-design.md`

## Global Constraints

- English in every repo file. Human-facing prose follows the `text-humanization` skill.
- `scripts/` and `providers/` JS: zero runtime dependencies, CommonJS, Node >= 18. Child processes use `child_process` only.
- Python runs only inside Blender's interpreter (`blender -b --python ...`). No pip installs.
- Roster changes touch the file, its manifest and `docs/conventions.md` together. Then run `npm run sync:harnesses` and commit the generated wrappers.
- `npm test` and `npm run validate` pass at the end of every task.
- Providers: `compile()` is pure, and `generate()` defaults to dry-run.
- Nothing pre-made reaches the screen or the soundtrack. Codex images are references only, and every sound effect is synthesized. The samples used are instrument samples only.
- Frame: 1920×800 (`aspect_ratio: "12:5"`), 24 fps, 480 frames (frames 1 to 480).
- Render cap per film: 3 h total final-render time, re-renders included. The first full pass should take ≤ 2 h 15 min (≤ 16.9 s/frame average).
- Mix: 48 kHz stereo WAV, integrated loudness −16 LUFS ±1, true peak ≤ −1.0 dBTP.
- Git: branch `feat/3d-animation`. Plain conventional commit messages with **no** `Co-Authored-By` or other AI trailer. Stage explicit paths only; never `git add -A`. Never stage `README.md`, `docs/getting-started.md`, `docs/comic-workflow.md` or `.gitignore` unless the task changes them deliberately and their existing owner edits are preserved. No push, PR or merge.
- Workspaces `production-wick-a/` and `production-wick-b/` are excluded through `.git/info/exclude`.
- Heavy outputs (frames, stems, sample library, caches) go under `D:\eaf-wick\` (renders and caches) or inside the gitignored workspace. C: has only 57 GB free.

## Review Focus

1. **Blender missing or in an unusual location.** `blender-headless` live mode must fail with a clear message that names `BLENDER_PATH`. Dry-run must still write the record. (Test in Task 2.)
2. **A changed upstream script.** Editing an asset script must mark that step and every step depending on it as stale, and nothing else. (Test in Task 4.)
3. **A budget over the cap.** `render-budget` must exit non-zero, and the final render must refuse to start without `--force`. (Test in Task 5.)
4. **Intended flashes or cuts read as flicker.** The frame review must not report flicker across a cut or on frames declared as a lighting event (the lightning). It must still report flicker inside a continuous shot. (Test in Task 6.)
5. **Inter-sample peaks.** A mix whose samples stay under −1 dBFS can still exceed −1 dBTP. The true-peak meter (4× oversampling) must catch it, and the limiter must fix it. (Test in Task 7.)
6. **Old projects without `pipeline`.** They must validate unchanged and behave as `generative`. (Test in Task 1.)

## File Structure

```
schemas/asset-3d.schema.json        3D asset build spec (character/set/prop, script, outputs, rig, materials, status)
schemas/layout-3d.schema.json       shot frame ranges, cameras, sync points, lighting events (the locked timing)
schemas/render-job.schema.json      what to render: blend, frames, preset, samples, output
schemas/score.schema.json           score as data: tempo, instruments (SFZ), note events, sync points
templates/asset-3d/ templates/layout-3d/ templates/render-job/ templates/score/
manifests/render-providers.json     new provider kind
providers/render/blender-headless.js   compile render-job -> blender CLI spec; live spawn
providers/render/blender-mcp.js        compile render-job -> instructions for MCP execute_blender_code
providers/render/blender/eaf_bpy/      shared bpy helper package (generic, no film values)
    __init__.py scene.py geo.py materials.py rig.py anim.py camera.py lights.py render.py review.py
providers/audio/synth.js            local synthesis provider (runs Blender Python)
providers/audio/synth/              sampler.py sfz.py dsp.py score.py sfx.py mix.py loudness.py
scripts/lib/blender.js              findBlender, blenderArgs, runBlender
scripts/lib/build-graph.js          orderSteps, stepHash, staleSteps
scripts/lib/render-budget.js        estimateBudget
scripts/lib/frame-review.js         flagFrames
scripts/lib/conform.js              ffmpegConformArgs
scripts/blender-run.js              run 3d/build.yaml steps headless, with caching
scripts/render-budget.js            benchmark + estimate CLI
scripts/frame-review.js             run review.py on rendered frames, write report
scripts/conform-film.js             frames + mix -> master .mov + delivery .mp4
tests/bpy/*.py + tests/bpy.test.js  Python tests run in headless Blender (skip when Blender is absent)
rules/3d/*.md, agents/*.md, skills/*/SKILL.md, commands/*.md   roster additions (Task 13)
docs/3d-animation-workflow.md       user guide
docs/research/2026-12-wick-ab-report.md   final comparison report
```

A workspace's 3D tree (both films): `3d/build.yaml` (steps), `3d/scripts/` (A only: asset, rig, shot and light scripts), `3d/blend/` (outputs or B's source files), `3d/layout.yaml` (locked timing), `3d/render-jobs/`, `3d/reviews/`, `audio/` (score.yaml, stems, sfx, mix).

---

## Phase 0: Setup

### Task 0: Branch, workspace exclusion, Blender environment

**Files:** `.git/info/exclude` (local only). `%APPDATA%\Blender Foundation\Blender\5.3\` (machine config).

- [ ] Create the branch: `git switch -c feat/3d-animation`. Expected: `Switched to a new branch`.
- [ ] Append `production-wick-a/` and `production-wick-b/` to `.git/info/exclude`. Check: `git check-ignore production-wick-a/x` prints the path.
- [ ] Create `D:\eaf-wick\{renders,cache,samples}`.
- [ ] Close the idle Blender 5.3 window. First check that its title shows no unsaved file; if it does, leave it running and skip to the next step. Copy `5.1\{config,scripts}` into `5.3\` and keep `5.1\` until film B connects. Check: `5.3\scripts\addons\blender_mcp.py` exists.
- [ ] Find the MCP addon's start-server operator: `grep -n "bl_idname" 5.3/scripts/addons/blender_mcp.py`. Record it in the Task 11 notes. If no operator exists, B starts the server from the UI panel by script with `bpy.ops` on the sidebar button's operator.

---

## Phase 1: Scaffold foundation (code, TDD)

### Task 1: `pipeline` mode and render settings in project.yaml

**Files:**
- Modify: `schemas/project.schema.json`, `templates/project/project.yaml`, `scripts/create-project.js` (`--pipeline 3d` flag)
- Test: `tests/schema-validator.test.js`

**Interfaces:**
- Produces: `project.pipeline` ∈ `{"generative","3d"}`, default `generative` when omitted. `project.render`: `{ engine: "cycles"|"eevee", device: "optix"|"cuda"|"cpu", budget_hours: number>0, preview_samples: int, final_samples: int }`. `default_providers.render` ∈ `{"blender-headless","blender-mcp"}`. `default_providers.audio` also accepts `"synth"`.

- [ ] Write failing tests. (a) A project with `pipeline: "3d"` and `render: {engine:"cycles", device:"optix", budget_hours:3, preview_samples:32, final_samples:256}` validates. (b) `pipeline: "vr"` fails with a path containing `pipeline`. (c) The existing fixture project without `pipeline` still validates. (d) `default_providers: {render: "blender-headless", audio: "synth"}` validates.
- [ ] Run `node tests/schema-validator.test.js`. Expected: FAIL on (a) and (d).
- [ ] Add the properties to the schema. Add `--pipeline <generative|3d>` to `create-project.js`. With `3d`, it also creates `3d/{scripts,blend,render-jobs,reviews}` and `audio/{stems,sfx}`, writes a `render` block with the values above, and sets `default_providers.render: blender-headless`.
- [ ] Run `npm test && npm run validate`. Expected: PASS.
- [ ] Commit: `feat(schema): pipeline mode and render settings for 3D projects`.

### Task 2: `render` provider kind with blender-headless and blender-mcp

**Files:**
- Create: `manifests/render-providers.json`, `providers/render/blender-headless.js`, `providers/render/blender-mcp.js`, `scripts/lib/blender.js`, `schemas/render-job.schema.json`, `templates/render-job/render-job.yaml`
- Modify: `scripts/lib/providers.js` (`KIND_TO_MANIFEST.render`), `scripts/lib/manifest.js` (`MANIFEST_FILES`, providers parse adds `render`), `scripts/validate.js` (kind lists at lines ~104, ~140, ~345; `SCHEMA_NAMES`), `docs/conventions.md` (Providers line becomes `**Providers (17):** … · render: blender-headless, blender-mcp`, plus the provider interface and the manifests list), `tests/rosters-match-conventions.test.js` (providers count 17, render roster assertion)
- Test: `tests/provider-interface.test.js`, new `tests/blender-lib.test.js`

**Interfaces:**
- Produces `scripts/lib/blender.js`:
  - `findBlender({ env, platform, exists, listDir }) -> string|null`. Order: `env.BLENDER_PATH` if it exists. Then on win32, the highest `C:\Program Files\Blender Foundation\Blender X.Y\blender.exe` by numeric version. Then `null`.
  - `blenderArgs({ blend=null, script=null, scriptArgs=[], factoryStartup=false, background=true, pythonExitOnError=true }) -> string[]`. Order: `-b`, the blend path, `--factory-startup`, `--python-exit-code 1`, `--python <script>`, `--`, then scriptArgs.
  - `runBlender(args, { blenderPath, logFile, timeoutMs }) -> Promise<{ code, durationMs, logFile }>`.
- `render-job.schema.json`: required `id` (`^RJ_[A-Z0-9_]+$`), `blend`, `frame_start`, `frame_end`, `preset` (`preview`|`benchmark`|`final`), `output_dir`. Optional `frames` (int[] for benchmark), `samples`, `resolution` (`^\d+x\d+$`), `format` (`png16`|`exr`), `script`.
- Provider capabilities. `blender-headless`: `{ engines:["cycles","eevee"], devices:["optix","cuda","cpu"], live:true }`. `blender-mcp`: `{ engines:["cycles","eevee"], devices:["optix","cuda","cpu"], live:false }`. Both have `env: []`.
- `compile(renderJob, { blenderPath })` returns `{ provider, kind:"render", model:"blender", body:{ args, blend, frames, output_dir, preset }, meta:{ render_job_id, render_job_hash } }`. `generate(spec, { dryRun=true, outDir })` returns a generation record. Live: spawns Blender, writes the log, and returns `status: "completed"` with the frame paths.

- [ ] Write failing tests. `findBlender` picks `5.3` over `5.1` and `5.10` over `5.9`, and prefers `BLENDER_PATH`. `blenderArgs` returns the exact order above. Provider interface: both render providers export id, kind, label, env, capabilities and functions matching the manifest. `blender-headless.generate(spec)` with no option returns `status: "dry_run"` and spawns nothing. Live with `blenderPath: null` rejects with a message containing `BLENDER_PATH`. `blender-mcp.generate` always returns `dry_run` with notes naming `execute_blender_code`. The render-job template validates.
- [ ] Run `node tests/blender-lib.test.js && node tests/provider-interface.test.js`. Expected: FAIL.
- [ ] Implement it. Update manifests, conventions and validate. Run `npm run sync:harnesses`.
- [ ] Run `npm test && npm run validate`. Expected: PASS.
- [ ] Commit: `feat(providers): render provider kind with Blender headless and MCP adapters`.

### Task 3: Shared bpy helper package and the Blender test runner

**Files:**
- Create: `providers/render/blender/eaf_bpy/{__init__,scene,geo,materials,rig,anim,camera,lights,render,review}.py`, `tests/bpy/run_tests.py`, `tests/bpy/test_anim.py`, `tests/bpy/test_geo.py`, `tests/bpy/test_review.py`, `tests/bpy.test.js`
- Modify: `tests/run-all.js` (include `bpy.test.js`)

**Interfaces** (Python; every function is generic and takes no film-specific defaults):
- `scene.reset(fps=24, frame_start=1, frame_end=480, unit_scale=1.0) -> bpy.types.Scene`. `scene.collection(name) -> Collection`.
- `geo.subd_mesh(name, verts, faces, levels=2, render_levels=3, crease_edges=()) -> Object` (a Catmull-Clark cage). `geo.lathe(name, profile_xy, segments=48) -> Object`. `geo.shade_smooth(obj, auto_angle_deg=None)`. `geo.check_mesh(obj) -> {non_manifold:int, zero_area_faces:int, max_aspect:float}`.
- `materials.principled(name, **inputs) -> Material` (sets inputs by socket name on the node found by `type == "BSDF_PRINCIPLED"`). `materials.add_noise_variation(mat, input_name, scale, amount)`. `materials.wax(name, base_rgb, sss_radius_rgb, sss_scale, roughness)`. `materials.emissive(name, rgb, strength)`.
- `rig.armature(name, bones:[{name, head, tail, parent, deform}]) -> Object`. `rig.bind_auto(mesh, arm)`. `rig.add_stretch_to(arm, bone, target, ...)`.
- `anim.key(obj_or_bone, path, frame, value, interp="BEZIER", easing="AUTO", handle="AUTO_CLAMPED")`. `anim.ease(t, kind) -> float` for `linear|in|out|inout|back_out|elastic_out`. `anim.squash_stretch(obj, frame, factor, volume_preserve=True)`. `anim.arc_points(p0, p1, height, n) -> list`. `anim.check_jitter(fcurve, frame_range) -> max_second_difference`.
- `camera.make(name, lens_mm, sensor_mm=36, dof_target=None, fstop=2.8) -> Object`. `camera.key_move(cam, frames_to_matrices, interp="BEZIER")`.
- `lights.area(name, rgb, power, size, loc, rot)`. `lights.spot(...)`. `lights.volume_world(density, anisotropy, rgb)`.
- `render.apply_preset(scene, preset, samples=None, device="OPTIX", resolution=(1920,800))`. Preset `final` turns on adaptive sampling, denoise (OptiX, with albedo and normal), motion blur and the light tree. `preview` uses EEVEE or low samples. `render.time_frames(scene, frames) -> [{frame, seconds}]`.
- `review.frame_stats(png_path) -> {mean_luma, noise_sigma, firefly_count, clipped_frac, banding_score}` (numpy on the pixels from `bpy.data.images.load`).
- Test runner: `blender -b --factory-startup --python tests/bpy/run_tests.py -- <test files>` exits 0 when all pass. `tests/bpy.test.js` calls `findBlender()` and prints `bpy tests: SKIPPED (Blender not found)` with exit 0 when the result is null.

- [ ] Write failing Python tests. `ease(0,k)==0` and `ease(1,k)==1` for all kinds, and `ease(0.5,"inout")==0.5`. `arc_points(p0,p1,h,5)` has its middle point at height `h` above the midpoint. A keyed linear ramp gives `check_jitter == 0` within 1e-6, and a ramp with one frame offset by 0.1 gives `check_jitter >= 0.1`. A `subd_mesh` cube reports `check_mesh(...).non_manifold == 0`. `frame_stats` on a flat grey PNG gives `noise_sigma < 1e-3` and `firefly_count == 0`. The same PNG with 10 white pixels gives `firefly_count == 10`.
- [ ] Run `node tests/bpy.test.js`. Expected: FAIL (module missing).
- [ ] Implement the package. `review.frame_stats` estimates noise as σ = 1.4826·MAD of the Laplacian over pixels with low local gradient. A firefly is a pixel whose luminance is above 4× the 5×5 median and also above 0.9.
- [ ] Run `npm test`. Expected: PASS, with the bpy tests run, not skipped.
- [ ] Commit: `feat(render): shared bpy helper package with Blender-run tests`.

### Task 4: Build graph and `blender-run`

**Files:**
- Create: `scripts/lib/build-graph.js`, `scripts/blender-run.js`, `tests/build-graph.test.js`
- Modify: `package.json` (`"blender:run": "node scripts/blender-run.js"`)

**Interfaces:**
- `3d/build.yaml`: `{ steps: [{ name, script, blend_in?, outputs: [paths], deps: [names], args: {} }] }`.
- `orderSteps(steps) -> steps[]`: topological order, stable by declaration order. Throws `unknown dep "x" in step "y"` and `dependency cycle: a -> b -> a`.
- `stepHash(step, readFile, depHashes) -> sha256 hex` over the script content, the `blend_in` content hash, sorted JSON args and dep hashes.
- `staleSteps(ordered, state, hashes) -> names[]`: a step whose hash differs from `state[name]`, or whose outputs are missing, plus every downstream step.
- CLI: `node scripts/blender-run.js --workspace <dir> [--step <name>] [--force] [--dry-run]`. It runs the stale steps in order through `runBlender`, passes `--workspace <abs> --args <json>` after `--`, writes `3d/.build-state.json` after each success, and logs to `3d/logs/<step>.log`. On a failed step it stops with exit 1.

- [ ] Write failing tests. Ordering with a diamond graph. Cycle and unknown-dep errors. Changing the `char_wick` script makes `char_wick`, `rig_wick` and `shot_002` stale but not `set_attic`. A missing output makes only that step and its dependents stale. Dry-run prints the planned steps and spawns nothing (inject a fake runner).
- [ ] Run `node tests/build-graph.test.js`. Expected: FAIL.
- [ ] Implement it.
- [ ] Run `npm test && npm run validate`. Expected: PASS.
- [ ] Commit: `feat(scripts): dependency-aware headless Blender build runner`.

### Task 5: Render budget

**Files:** create `scripts/lib/render-budget.js`, `scripts/render-budget.js`, `tests/render-budget.test.js`. Modify `package.json` (`"render:budget"`).

**Interfaces:**
- `estimateBudget({ shots:[{ id, frames, benchmarkSeconds:number[] }], capHours, safety=1.10 }) -> { perShot:[{ id, secPerFrame, seconds }], totalSeconds, capSeconds, withinCap, headroomSeconds }`, where `secPerFrame = max(mean, median) × safety`.
- CLI: `--workspace <dir> [--benchmark] [--cap-hours N]`. `--benchmark` renders the benchmark render-jobs (3 frames per shot: first, middle, last) and reads `render.time_frames` output from `3d/reviews/benchmark.json`. It always prints the table. It exits 2 when `withinCap` is false.

- [ ] Write failing tests. Two shots with frames [84, 72], benchmarks [10, 12, 11] and [20, 20, 26], cap 3 h: per-shot secPerFrame 12.1 and 24.2, total 2759.2 s, `withinCap` true. The same input with cap 0.5 h gives `withinCap` false and negative headroom. An empty benchmark array throws `no benchmark for shot`.
- [ ] Run, then implement, then run `npm test`. Expected: PASS.
- [ ] Commit: `feat(scripts): render budget estimate with cap enforcement`.

### Task 6: Frame review

**Files:** create `scripts/lib/frame-review.js`, `scripts/frame-review.js`, `tests/frame-review.test.js`. Modify `package.json` (`"frames:review"`).

**Interfaces:**
- `flagFrames(stats:[{frame, mean_luma, noise_sigma, firefly_count, clipped_frac, banding_score}], { cuts:[frame], events:[{frame_start, frame_end, kind}], thresholds }) -> findings:[{frame, check, value, limit}]`.
- Default thresholds: `noise_sigma > 0.012`, `firefly_count > 0`, `clipped_frac > 0.002`, `banding_score > 0.35`. Flicker is `|Δmean_luma| > 0.04` between consecutive frames. It is skipped when a cut falls between the two frames or when either frame lies inside an event.
- CLI: `--workspace <dir> --frames <dir> [--every N]`. It runs `review.frame_stats` in Blender over all frames (or every Nth), reads cuts and events from `3d/layout.yaml`, writes `3d/reviews/<timestamp>-frames.yaml`, and also writes a contact sheet (one PNG per shot, 6×N thumbnails) made by a small bpy compositing script. It exits 1 when there are findings.

- [ ] Write failing tests. A luma jump of 0.10 at a cut gives no finding. The same jump inside a shot gives a `flicker` finding. A jump inside a `lightning` event gives no finding. `firefly_count: 3` gives a finding. Clean stats give `[]`.
- [ ] Run, then implement, then run `npm test`. Expected: PASS.
- [ ] Commit: `feat(scripts): automated frame review with cut- and event-aware flicker check`.

### Task 7: Synth audio provider (sampler, DSP, loudness, mix)

**Files:**
- Create: `providers/audio/synth.js`, `providers/audio/synth/{__init__,sfz,sampler,dsp,score,sfx,mix,loudness}.py`, `schemas/score.schema.json`, `templates/score/score.yaml`, `tests/bpy/test_audio.py`
- Modify: `manifests/audio-providers.json`, `docs/conventions.md` (audio roster adds `synth`, Providers count), `scripts/validate.js` (`SCHEMA_NAMES` adds `score`), the roster test

**Interfaces:**
- `score.schema.json`: `{ id: "^SCORE_[A-Z0-9_]+$", sample_rate: 48000, tempo_bpm, instruments:[{ name, sfz, gain_db, pan:-1..1, reverb_send:0..1 }], events:[{ instrument, start_s, duration_s, pitch (MIDI int), velocity 1..127, articulation? }], sync_points:[{ frame, label }] }`.
- Python: `sfz.parse(path) -> [Region{sample, lokey, hikey, lovel, hivel, pitch_keycenter, tune, volume, loop_start?, loop_end?, ampeg_release}]` (the subset needed for the chosen library). `sampler.render_note(regions, pitch, velocity, duration_s, sr) -> np.ndarray[2,n]` (resampled to pitch, release envelope). `score.render(score_yaml_path, out_dir) -> {stems:{name:path}}`. `dsp.biquad(kind, f, q, gain_db, sr)`, `dsp.convolve_reverb(x, ir)`, `dsp.synth_ir(rt60_s, sr, predelay_ms, damping)`, `dsp.adsr`, `dsp.noise(kind, n)`. `sfx.<recipe>(params, sr) -> np.ndarray[2,n]` for `rain, thunder, gust, flame_flutter, wax_step, ignition`. `loudness.integrated_lufs(x, sr) -> float` (BS.1770-4 K-weighting with gating). `loudness.true_peak_dbtp(x, sr) -> float` (4× oversampling). `mix.render(mix_yaml, out_wav) -> {lufs, dbtp}`, which applies gains and pans, then normalizes to the target, then a true-peak limiter at −1.0 dBTP.
- `synth.js` is an audio provider with `env: []` and capabilities `{ maxDurationSeconds: 600, voiceCloning: false, formats: ["wav"] }`. `compile(pkg)` → a Blender `--python` spec running `score.render` / `sfx` / `mix.render`. `generate` runs dry-run by default and live through `runBlender`.

- [ ] Write failing tests (`tests/bpy/test_audio.py`). EBU 3341 case: a 1 kHz stereo sine with peak −23 dBFS on both channels for 20 s measures −23.0 ± 0.1 LUFS. A sine at fs/4 (12 kHz at 48 kHz) with amplitude 0.95 and phase π/4 has samples at ±0.672 (sample peak −3.45 dBFS) but a true peak of 0.95, so `true_peak_dbtp` reads > −1.0 (about −0.45). After `mix` limiting, `true_peak_dbtp <= -1.0`. `sampler.render_note` at the key center returns the sample unchanged in pitch: the dominant FFT bin is within 1% of the source. A key one octave above doubles the frequency within 1%. The score template validates against the schema.
- [ ] Run `node tests/bpy.test.js`. Expected: FAIL.
- [ ] Implement it. Update the roster, manifests and conventions. Sync the harnesses.
- [ ] Run `npm test && npm run validate`. Expected: PASS.
- [ ] Commit: `feat(audio): local synth provider with SFZ sampler, BS.1770 loudness and true-peak limiting`.

### Task 8: Conform

**Files:** create `scripts/lib/conform.js`, `scripts/conform-film.js`, `tests/conform.test.js`. Modify `package.json` (`"conform"`).

**Interfaces:**
- `ffmpegConformArgs({ framesPattern, fps, audio, out, kind:"master"|"delivery", fadeOutFrames=0, totalFrames }) -> string[]`. Master: ProRes 422 HQ (`-c:v prores_ks -profile:v 3`), PCM s24le audio, `.mov`. Delivery: `-c:v libx264 -crf 14 -preset slow -pix_fmt yuv420p -c:a aac -b:a 320k -movflags +faststart`, `.mp4`. Both carry `-r fps`, `-shortest`, and when `fadeOutFrames > 0` a `fade=t=out:st=…:d=…` computed from `totalFrames`.
- CLI: `--workspace <dir> --frames <dir> --mix <wav>`. It writes `edit/final/<slug>_master.mov` and `<slug>_delivery.mp4`, then runs `ffprobe` to check duration within ±1 frame of 480/24 s.

- [ ] Write failing tests on the exact args for both kinds and on the fade start (`st=19.5` for 12 fade frames of 480 at 24 fps).
- [ ] Run, then implement, then run `npm test`. Expected: PASS.
- [ ] Commit: `feat(scripts): conform frames and mix into master and delivery files`.

### Task 9: 3D asset and layout schemas

**Files:** create `schemas/asset-3d.schema.json`, `schemas/layout-3d.schema.json`, `templates/asset-3d/asset-3d.yaml`, `templates/layout-3d/layout-3d.yaml`. Modify `scripts/validate.js` (`SCHEMA_NAMES`), `docs/conventions.md` (Schemas roster: count and names), `hooks/validate-after-write.js` mapping (`3d/assets/*.yaml` → asset-3d, `3d/layout.yaml` → layout-3d, `3d/render-jobs/*.yaml` → render-job, `audio/score.yaml` → score). Test: `tests/schema-validator.test.js`.

**Interfaces:**
- `asset-3d`: `{ id: "^(CHAR|LOC|PROP)_[A-Z0-9_]+$", kind: character|set|prop, source_bible (path), build: { method: scripted|live, script?, outputs:[blend paths] }, rig?: { type: none|custom|rigify, controls:[names] }, materials:[{ name, model: wax|wood|glass|paper|ceramic|metal|emissive|other, notes }], quality_checks:{ non_manifold:int, max_aspect:number, reviewed_angles:int }, status: draft|review|approved }`.
- `layout-3d`: `{ fps, frame_start, frame_end, resolution, shots:[{ id: SH_…, frame_start, frame_end, camera, lens_mm, dof_target?, notes }], cuts:[frames], sync_points:[{ frame, label, kind: picture|audio|both }], events:[{ frame_start, frame_end, kind: lightning|flash|fade, notes }] }`. The validator also checks that shots tile the range with no gaps or overlaps (custom check in `validate.js` for workspaces).

- [ ] Write failing tests. Both templates validate. A layout whose shots overlap (1–84, 80–156) fails the tiling check with a message naming both shots.
- [ ] Run, then implement, then run `npm test && npm run validate`. Expected: PASS.
- [ ] Commit: `feat(schema): 3D asset and locked-layout schemas with tiling check`.

---

## Phase 2: Shared preproduction (`production-wick-a/`)

These are creative tasks. Each one passes the scaffold's own gates: `npm run validate` over the workspace with the `self-evaluation` quality bar. "Done" means the listed artifacts exist and validate.

### Task 10: Bibles, concept art, locked layout

- [ ] `node scripts/create-project.js production-wick-a --pipeline 3d` with title *Wick*, format `short`, `aspect_ratio: "12:5"`, `resolution: 1920x800`, fps 24, `lens_kit` [24, 35, 50, 85] spherical, and `default_providers.audio: synth`.
- [ ] Write `story/story-bible.yaml`, `story/treatment.md` (the six beats from the spec), `characters/CHAR_WICK/character.yaml`, `characters/CHAR_MOTE/character.yaml`, `locations/LOC_ATTIC_SILL/{location,map}.yaml`, `props/{PROP_TEACUP,PROP_BOOKS,PROP_MATCHBOX}/prop.yaml`, `story/music-brief.yaml` (strategy: original orchestral score; cue map: tense through f312, turn at the ignition, warm resolution to f480), and `style-bible` look entries (`LOOK_TENSE_MOON`, `LOOK_WARM_EMBER`).
- [ ] Concept art with Codex. The owner approved about 9 images; stop and ask if more are needed. First run `codex exec --help` and confirm that the prompt goes through stdin and `-i` attaches refs (at most 5). Generate in this order, each one using earlier approved images as refs:
  1. Wick turnaround
  2. Wick expressions
  3. Mote turnaround with expressions
  4. Size lineup
  5. Windowsill environment
  6. Color key: establishing
  7. Color key: gust
  8. Color key: ignition
  9. Color key: warm ending

  Save under `references/concept/` as `CHAR_WICK_TURN_V01.png` and so on. Register each in `references/manifest.yaml` with `role: concept_reference` and `on_screen: false`, and write a generation record for each through the `harness-native` provider.
- [ ] Grey-box layout animatic. Write `3d/scripts/layout_greybox.py`, shared by both films: proxy shapes at real scale (Wick 5 cm), the six cameras, provisional cut frames 1, 85, 157, 229, 313, 397 to 480, sync points (gust ≈ f96, lightning ≈ f160–166, ignition ≈ f350, footsteps in SH_004), and a viewport-render playblast to `edit/animatic.mp4`. Watch it, adjust the timing, then write `3d/layout.yaml` (validates against `layout-3d`). From here on the timing is locked.
- [ ] Commit the scaffold fixes that this phase turned up, if any. Workspace files are not committed.

## Phase 3: Shared audio

### Task 11: Sample library, score, effects, temp mix

- [ ] Download VSCO 2 Community Edition (CC0; check the license file) to `D:\eaf-wick\samples\vsco2-ce`. Record its source URL and license in `references/manifest.yaml` under `role: instrument_samples`.
- [ ] Compose `audio/score.yaml` (`SCORE_WICK`), about 20 s, against the locked layout. Tense section: low string tremolo or sustain, pizzicato hits on the gust (f96) and the lightning (f160), and a hesitant celesta or glockenspiel motif (use whatever the library offers; otherwise a synthesized celesta built from a sine bell recipe in `dsp`). Turn at the ignition (f350): strings swell into a warm major resolution with horn and the melody on the bells, then a final hold and fade by f480.
- [ ] Render the stems with the synth provider. Synthesize each effect from the recipes against the sync points. Write `audio/mix.yaml` and render `audio/mix_temp.wav`. Check: `mix.render` reports −16 ± 1 LUFS and ≤ −1.0 dBTP. Listen by watching the animatic with the mix: `conform-film --frames` from animatic frames.
- [ ] Commit any synth or recipe fixes made in the scaffold.

## Phase 4: Film A, scripted headless

### Task 12: Build, animate, light, render and review film A

Every asset, rig, shot and light setup is a script in `production-wick-a/3d/scripts/`, wired through `3d/build.yaml` and run with `blender-run`. Assets record `build.method: scripted`. Use `eaf_bpy` for generic helpers. Film-specific values live only in the workspace scripts.

- [ ] **Characters.** `char_wick.py` and `char_mote.py`: subdivision cages with clean quad topology, eyes as separate spheres with cornea and iris layers, wax material (SSS, roughness variation, drip detail), and a flame as an emissive volume shape with noise displacement. Gate: `geo.check_mesh` shows non_manifold 0, and turnaround renders (8 angles) are reviewed against the concept refs.
- [ ] **Rigs.** `rig_wick.py` and `rig_mote.py`: a custom armature (root, body bend chain with stretch, head, arms, feet, eye aim, lids, mouth shapes as shape keys, a flame-scale control). Gate: a pose test sheet with extreme bends, checked for collapse, candy-wrapper twisting and intersections.
- [ ] **Set.** `set_attic.py`: sill, window with cracked pane and rain-streak glass shader, books, teacup, matchbox, wood with procedural grain, dust and haze volume, moon shafts. Gate: a clean-plate still for each camera.
- [ ] **Animation.** `shot_00N.py` per shot, keyed with `anim` helpers to the locked layout and sync frames. Apply the twelve principles explicitly (anticipation before the gust reaction and the waddle, squash and stretch on the hops and the ignition, follow-through on the flame and drips, arcs, slow in and out). Gate: `anim.check_jitter` under threshold on every curve, a foot-contact check (feet z = sill top ±0.5 mm during plants), and playblasts reviewed.
- [ ] **Lighting.** `light_shots.py`: moon key, fill and rim per shot, lightning event, candle flames as real lights growing warm after f350, and world volume. Gate: preview renders of the first, middle and last frame of each shot.
- [ ] **Budget.** `npm run render:budget -- --workspace production-wick-a --benchmark --cap-hours 2.25`. Tune samples and volume step until `withinCap`.
- [ ] **Final render** to `D:\eaf-wick\renders\a\`. Record the total render time.
- [ ] **Review.** `npm run frames:review` plus a manual look at every frame through the contact sheets and the full-res frames around the findings. At most two fix-and-re-render passes, and the cumulative render time stays ≤ 3 h. Log the remaining defects in `3d/reviews/final.md`.
- [ ] **Conform** with the mix: `npm run conform -- --workspace production-wick-a ...`. Re-sync contact effects (≤ 3 frames) if needed, and log the shifts.
- [ ] Commit every scaffold improvement found during this phase (helpers, checks, docs), each with its test.

## Phase 5: Roster and docs from what film A taught

### Task 13: Rules, agents, skills, commands, profile, docs

Fix the final roster from what Phases 1–4 actually used. Starting point:

- `rules/3d/`: `modeling.md`, `look-development.md`, `rigging.md`, `animation.md`, `lighting-rendering.md`, `render-budget.md`, loaded when `pipeline: 3d`.
- Agents: `modeling-artist`, `rigging-td`, `animator`, `lighting-td`, `composer`.
- Skills: `3d-modeling`, `look-development`, `rigging`, `layout-3d`, `character-animation`, `lighting-rendering`, `render-budgeting`, `music-composition`, `sound-synthesis`, `final-mix`, `frame-review`.
- Commands: `build-3d-assets`, `rig-characters`, `layout-3d`, `animate-shot`, `light-shots`, `render-shots`, `score`, `final-mix`, `frame-review`.
- Profile `animation-3d`. `validate.js`'s expected profile list gains it.

- [ ] Update the count assertions in `tests/manifests-parse.test.js` and `tests/rosters-match-conventions.test.js` to the new totals, and add the profile. Run them. Expected: FAIL.
- [ ] Write every file in the conventions format. Update the manifests, `docs/conventions.md` (rosters, the command→agents→skills map, categories, the layer table for `rules/3d/`, the workspace layout with `3d/` and `audio/`, and the pipeline policy line), `contexts/production.md` and `contexts/postproduction.md`. Run `npm run sync:harnesses`.
- [ ] Docs: `docs/3d-animation-workflow.md` (new), README section, layer READMEs (`commands/`, `skills/`, `rules/`, `schemas/`, `templates/`, `providers/`), and `docs/getting-started.md`. The owner's uncommitted edits to README and getting-started must survive: edit on top of them and stage only after checking with `git diff` that the owner's hunks are included as they are. If that cannot be done cleanly, put the 3D section in `docs/3d-animation-workflow.md` and add only a link line, then ask the owner at the end.
- [ ] `npm test && npm run validate`. Expected: PASS.
- [ ] Commit: `feat: 3D animation roster (rules, agents, skills, commands, profile) and docs`.
- [ ] Freeze the library: `git tag wick-lib-freeze`.

## Phase 6: Film B, live through MCP

### Task 14: Build, animate, light, render and review film B

- [ ] Copy into `production-wick-b/` from A: `project.yaml`, `story/`, `characters/`, `locations/`, `props/`, `references/`, `3d/layout.yaml`, `3d/scripts/layout_greybox.py` (shared preproduction), `audio/`, `edit/animatic.mp4`. Do **not** copy A's other `3d/scripts/` or `3d/blend/`.
- [ ] Start Blender 5.3 with the MCP addon and start the server (operator from Task 0). Call `get_addon_status` and `get_scene_info`.
- [ ] Build characters, rigs, set, animation and lighting interactively with `execute_blender_code` and `look`. `import eaf_bpy` (frozen tag) is allowed, and nothing else from A. Save to `3d/blend/wick_b_v###.blend` after each milestone. Keep a session log `3d/reviews/session-log.md` with the milestones, timestamps and reasons. Assets record `build.method: live`. Same gates as film A.
- [ ] The same budget, final render (to `D:\eaf-wick\renders\b\`), review rule and conform as film A.

## Phase 7: Comparison

### Task 15: A vs B report and branch review

- [ ] Gather the metrics: authoring wall time per phase (from commit and log timestamps and the session log), total render time, frame-review findings per film, a late-change test (move Mote 3 cm and change Wick's flame color in both films, and time each change through to a re-rendered frame), and reproducibility (can each film be rebuilt from a clean checkout plus the workspace?).
- [ ] Write `docs/research/2026-12-wick-ab-report.md`: metrics table, side-by-side stills, judge's notes with the stated bias, the remaining defects of each film, and the recommendation for the scaffold's default. Commit it.
- [ ] Dispatch one fresh reviewer on the whole branch diff (`git diff main...feat/3d-animation`). Fix the real findings, re-run `npm test && npm run validate`, and commit.
- [ ] Report to the owner, in Spanish: the paths of both films, the report, the open defects, and the reminder that nothing was pushed.
