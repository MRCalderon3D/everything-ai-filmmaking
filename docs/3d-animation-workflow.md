# Making a 3D short with the scaffold

This guide walks through a `pipeline: 3d` project from an empty folder to a
delivery file. Everything on screen is modeled, rigged, animated and lit in
Blender, and everything in the soundtrack is composed as data or
synthesized. Generated images are allowed only as concept references; they
never reach the frame.

The tooling assumes Blender 5.x (Cycles, with its bundled Python and numpy),
ffmpeg and ffprobe on the PATH, and Node 18 or newer. Set `BLENDER_PATH` if
Blender is not in a standard install location. A `BLENDER_PATH` that points
nowhere is an error, never a silent fall back to another install.
`npm run doctor` reports which Blender the scripts will use and whether
ffmpeg and ffprobe are found.

## Two ways to author the 3D work

Approach A is scripted and headless. Every asset, rig, shot and light setup
is a bpy script in the workspace's `3d/scripts/`, wired as a step in
`3d/build.yaml` and run by `blender-run`. The `.blend` files are build
outputs, so a clean checkout plus the workspace rebuilds the film.

Approach B is a live session. The assistant drives a running Blender through
the MCP for Blender server (`execute_blender_code` to change the scene,
`look` to see it), and the saved `.blend` is the source of truth. Save a
versioned file after each milestone and keep a session log, because undo
history does not survive a crash. The `blender-mcp` render provider turns a
render job into the Python the harness sends through that tool.

Both approaches share preproduction, the locked layout, the render settings
and the audio. Both can import the `eaf_bpy` helper package. A comparison of
the two, measured on the same short film, will live in `docs/research/`.

## 1. Create the workspace

```bash
node scripts/create-project.js --title "Wick" --workspace production-wick --pipeline 3d
```

`--pipeline 3d` adds `pipeline: 3d` and a `render` block to `project.yaml`
(engine, device, `budget_hours`, preview and final samples), sets
`default_providers.render: blender-headless`, and creates the `3d/` and
`audio/` trees. Fill in `aspect_ratio`, `resolution`, `fps` and the
`lens_kit` now; the layout and every render job read them. If the soundtrack
will be synthesized, set `default_providers.audio: synth`.

`budget_hours` is the cap on total final-render time for the film,
re-renders included. Pick it from your machine and your deadline before you
model anything.

## 2. Preproduction with the existing commands

A 3D film uses the same development and preproduction steps as a generative
one: `/story-bible`, `/music-brief`, `/character-bible`, `/location-bible`,
`/prop-bible`, `/style-bible`, `/scene-breakdown` and `/shot-list`. The
`animation-3d` install profile includes them.

Write the bibles with 3D in mind. Give characters real dimensions in
centimeters and describe materials by what they are (soft ivory wax, chipped
glazed ceramic). Locations need a map with the camera positions that the
layout will use.

## 3. Concept references

Concept art (turnarounds, expression sheets, a size lineup, an environment
sketch, color keys) can come from any image provider, including
`harness-native`. Register each image in `references/manifest.yaml` with
`role: concept_reference` and `on_screen: false`, with a generation record.
Generate in dependency order so later images can use earlier approved ones
as references. Ask before spending image quota.

These images are what the models and look stills get compared against.
They are never textures, backgrounds or plates.

## 4. Grey-box layout and the locked timing

Run `/layout-3d`. Build a grey-box scene with proxy shapes at real scale,
one camera per shot with a lens from the kit, and rough action on the
proxies. Mark sync points (the frames the score and effects must hit) and
lighting events (lightning, flashes, fades). Playblast it to
`edit/animatic.mp4` and watch it with any temp sound.

When the timing works, write `3d/layout.yaml` from
`templates/layout-3d/layout-3d.yaml`. Shots must tile the film's frame range
with no gaps or overlaps; the validate-after-write hook checks the schema
and the tiling and names any shots that collide. Set `locked: true` after
sign-off. From here on the composer, the animator and the sound designer
all work to these frames, and a cut that moves goes back through
`/layout-3d`.

The grey-box renders double as the storyboard, so a 3D film usually skips
`/storyboard` image generation.

## 5. The build graph and `blender-run`

In approach A every Blender job is a step in `3d/build.yaml`:

```yaml
steps:
  - name: char_hero
    script: 3d/scripts/char_hero.py
    outputs: [3d/blend/char_hero.blend]
  - name: turn_hero
    script: 3d/scripts/turnaround.py
    blend_in: 3d/blend/char_hero.blend
    deps: [char_hero]
    args: { collection: CHAR_HERO, out: 3d/reviews/turn_hero.png }
    outputs: [3d/reviews/turn_hero.png]
  - name: animate
    script: 3d/scripts/animate.py
    blend_in: 3d/blend/scene.blend
    inputs: [3d/layout.yaml]
    deps: [assemble]
    outputs: [3d/blend/film.blend]
```

```bash
npm run blender:run -- --workspace production-wick            # every stale step
npm run blender:run -- --workspace production-wick --step animate
npm run blender:run -- --workspace production-wick --dry-run  # show the plan
```

A step reruns when its script, its `blend_in`, a declared `inputs` file, its
`args` or an upstream step changes, or when an output is missing. Hashes
live in `3d/.build-state.json` and logs in `3d/logs/<step>.log`. Each script
runs as `blender -b [blend_in] --factory-startup --python <script> --
--workspace <ws> --step <name> --args '<json>'`, with `eaf_bpy` on its path.

Before each run, `blender-run` mirrors every YAML file under `3d/` (except
`build.yaml`) as JSON in `3d/.json/`. Scripts read `3d/.json/layout.json`,
never the YAML.

## 6. Assets and turnarounds

Run `/build-3d-assets`. Build each asset at real scale with `eaf_bpy.geo`
(`lathe` for turned forms, `sweep` for tubes such as drips and wicks,
`subd_mesh` for subdivision cages) and shade it with `eaf_bpy.materials`
(`wax`, `emissive`, `principled`, `add_noise_variation`). Run
`geo.check_mesh` and record the numbers in `3d/assets/<ID>.yaml`
(asset-3d schema). Render a turnaround with `review.turnaround` as its own
build step and put it next to the concept turnaround. Fix proportions first.

## 7. Rigging

Run `/rig-characters`. Agree the control list with the animator, build it
with `eaf_bpy.rig` (`armature`, `bind_auto`, `add_stretch_to`,
`add_damped_track`), add IK with pole targets where limbs reach for things,
and put lids and mouths on shape keys. A rig is done when a pose test sheet
at the extremes shows no collapse, twist or intersection.

## 8. Animation and its checks

Run `/animate-shot` per shot. Key story poses on the sync frames first, then
breakdowns, then spline, with `eaf_bpy.anim` (`key`, `ease`, `arc_points`,
`squash_stretch`). Reaches and touches go through IK targets.

Check motion with numbers. `anim.check_jitter` returns the largest second
difference of a curve over a frame range, so a pop shows up as a spike; run
it per shot so cuts do not count. `review.clearance` measures the gap
between two evaluated surfaces, or reports an intersection; run it on every
contact and near miss. Write the results to `3d/reviews/` with the shot.

## 9. Lighting and look stills

Run `/light-shots`. Build lights with `eaf_bpy.lights`, add haze with
`lights.volume_world`, and key the layout's lighting events on their frames.
Set render settings with `render.apply_preset(scene, "preview" |
"benchmark" | "final")`, which turns on adaptive sampling, denoising with
albedo and normal passes, the light tree, persistent data, an indirect
clamp, and motion blur for finals. `render.add_glare` adds bloom when the
look wants it.

Render preview stills on the first, middle and last frame of every shot and
get them approved against the style bible before any final frame is spent.
Then write a benchmark job and a final job per shot in `3d/render-jobs/`
from `templates/render-job/render-job.yaml`.

## 10. Render budget and the gated final render

```bash
npm run render:budget -- --workspace production-wick --benchmark
npm run render:shots -- --workspace production-wick --dry-run
npm run render:shots -- --workspace production-wick
```

The benchmark renders the jobs with `preset: benchmark` (a few frames per
shot at final settings), takes the larger of mean and median seconds per
frame, multiplies by a safety factor of 1.10, and extrapolates to the whole
film in `3d/reviews/budget.json`. Every shot with a final job needs a
benchmark job; the frame count comes from the final job. It exits 2 when the
estimate is over the cap. Aim the first full pass at about three quarters of the cap so fixes
still fit.

`render:shots` refuses to start unless the estimate plus the final-render
time already logged in `3d/reviews/render-log.json` fits the cap, and it
blocks any shot the estimate does not cover. Re-render single shots with
`--shot SH_001_004`. Jobs take their samples (by preset), resolution and
Cycles device from `project.yaml` unless the job sets them. `--force` skips the gate; use it only
when the owner has decided to go over.

## 11. Frame review

```bash
npm run frames:review -- --workspace production-wick --frames <render dir>
```

The script measures noise, fireflies, clipped pixels, banding and mean
luminance on every frame, flags flicker between consecutive frames except
across cuts and inside declared lighting events, and writes
`3d/reviews/<stamp>-frames.yaml` plus a contact sheet per shot. It exits 1
when it has findings, and stops with an error when the folder holds no
frames or two files share a frame number (a preview next to a final).
Folders starting with a dot are skipped. Every measurement reads the values stored in
the file, so an 8-bit and a 16-bit PNG of the same picture give the same numbers and the
contact sheets match the frames' brightness.

That narrows the search. Then look at every contact sheet and at the
full-resolution frames around each finding and each cut, because the
numbers do not see a wrong pose or a prop clipping through a hand. Fix the
cause, re-render only what changed, and log what is left in
`3d/reviews/final.md`.

## 12. Score, effects and mix

Run `/score`. The score is `audio/score.yaml`: tempo, key, instruments and
note events in seconds. Instruments map sample files by name with a regex
`pattern` (for example `_(?P<note>[A-G][#b]?-?\d)_v(?P<dyn>\d)`), and colors
the library lacks use a built-in synth voice (`bell`, `pad`, `sine`). A
CC0 orchestral library works well; record its source and license in
`license_notes` and in the reference manifest. Convert sync frames to
seconds with `(frame - frame_start) / fps`.

Run `/final-mix`. Effects are cues in `audio/sfx.yaml`, each a recipe
(`rain`, `thunder`, `gust`, `flame_flutter`, `wax_step`, `ignition`, `quack`,
`birdsong`, `water_lap`, `dirt_step`, `cloth_flap`, `inhale`) with parameters, a start time and a stem name. The mix is `audio/mix.yaml`:
tracks with gains, a loudness target and a true-peak ceiling. Score and
effect stems are written as 32-bit float WAV, so cues that pile up above
full scale reach the mix intact and the limiter deals with them there.

```bash
npm run synth -- score --workspace production-wick --samples <sample root>
npm run synth -- sfx --workspace production-wick
npm run synth -- mix --workspace production-wick
```

The mixer measures integrated loudness per ITU-R BS.1770, normalizes to the
target (−16 LUFS by default) and limits the 4x oversampled true peak to the
ceiling (−1.0 dBTP by default). It prints both numbers and writes them to
`audio/mix.wav.json`.

## 13. Conform

```bash
npm run conform -- --workspace production-wick --frames <render dir> --mix production-wick/audio/mix.wav
```

`--frames` takes shot folders, or one folder whose subfolders hold the
shots. The script joins them into one gap-free sequence and writes
`edit/final/<slug>_master.mov` (ProRes 422 HQ, PCM 24-bit) and
`<slug>_delivery.mp4` (H.264 CRF 14, BT.709, AAC 320k), then checks each
file's duration with ffprobe.

## Practical rules

These came out of making a short with this pipeline. Each one cost a
re-render or a day.

- Turn off `visible_camera`, `visible_transmission` and `visible_glossy` on
  every rig light. Otherwise area lights show through window glass or
  reflect in it as bright rectangles.
- Give thin wax shells (lids, drip-arms) a low-subsurface material. With the
  body's full subsurface they scatter light out the back and render grey.
- Check contacts numerically with `review.clearance`. A touch that looks
  right in one camera can miss by millimeters in depth.
- Solve contact poses instead of keying them by eye: move the IK target,
  measure, repeat until the wick tip lands inside the flame.
- Bake walks per frame. Move the root on one smooth curve and lock each
  planted foot in world space; anything else slides.
- Voxel-remesh parts that should read as one body. Separate pieces that
  merely touch leave a seam in close-ups.
- Run every build step with `--factory-startup` (the build graph does this).
  A user add-on such as the MCP server would otherwise load and start in
  the middle of a headless build.
- For macro shots with depth of field, put the focus target at the eyes and
  start around f/4. Wider apertures at candle scale leave almost nothing sharp.
- Scripts read `3d/.json/` because Blender's Python has no YAML parser. Edit
  the YAML; the mirror is regenerated on every `blender-run`.
- True-peak readings follow ffmpeg's `ebur128` meter, so a mix the synth
  provider passes should also pass `ffmpeg -af ebur128=peak=true`.
- Declare every intended flash in `3d/layout.yaml`. An undeclared lightning
  strike fills the frame review with flicker findings.

## Where things live

| Piece | Location |
|---|---|
| bpy helpers (`scene`, `geo`, `materials`, `rig`, `anim`, `camera`, `lights`, `render`, `review`) | `providers/render/blender/eaf_bpy/` |
| Render providers | `providers/render/blender-headless.js`, `blender-mcp.js`, `blender/render_job.py` |
| Audio synthesis (sampler, score, sfx, loudness, mix) | `providers/audio/synth.js`, `providers/audio/synth/` |
| Schemas | `asset-3d`, `layout-3d`, `render-job`, `score` in `schemas/` |
| Rules | `rules/3d/` |
| Commands | `/layout-3d`, `/build-3d-assets`, `/rig-characters`, `/animate-shot`, `/light-shots`, `/render-shots`, `/frame-review`, `/score`, `/final-mix` |
| Python tests (run in headless Blender, skipped when Blender is absent) | `tests/bpy/` |
