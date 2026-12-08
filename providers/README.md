# providers/

Thin adapters for generation backends. One file per backend, one common
interface, zero runtime dependencies (Node 18 global `fetch` for the live
HTTP call). The rosters live in `manifests/{image,video,audio,render}-providers.json`
and must deep-match what each module exports.

```
providers/
├── image/   fal.js  replicate.js  comfyui.js  harness-native.js
├── video/   veo.js  kling.js  runway.js  seedance.js  fal.js  manual.js  comfyui.js
├── audio/   elevenlabs.js  fal.js  local.js  synth.js (+ synth/ Python package)
├── render/  blender-headless.js  blender-mcp.js   (pipeline: 3d projects)
└── lib/     common.js   (shared helpers: env checks, records, polling)
             render-job.js (render-job checks shared by render providers)
```

## The interface (from docs/conventions.md)

Every `providers/<kind>/<id>.js` exports exactly:

```js
module.exports = {
  id: 'veo',                    // matches the manifest entry
  kind: 'video',                // 'image' | 'video' | 'audio'
  label: 'Google Veo',
  env: ['GOOGLE_API_KEY'],      // required env vars; [] for local/harness-native
  capabilities: { ... },        // hard limits; deep-equal to the manifest
  compile(promptPackage, options = {}) { ... },   // PURE: no I/O, no env reads
  async generate(requestSpec, { dryRun = true, outDir } = {}) { ... },
};
```

### `compile(promptPackage, options)`

- Input: a prompt package (see `schemas/prompt-package.schema.json`).
- Output: a provider-dialect **request spec**:
  `{ provider, kind, model, endpoint, method, body, meta }`.
- Must be pure: no filesystem, no network, no `process.env`. Credentials are
  attached only inside `generate()` at call time, so request specs are safe
  to write to disk.
- Must throw with a clear message when the package violates `capabilities`
  (duration, reference count, aspect ratio, frame conditioning) — use
  `checkCapabilities()` from `lib/common.js`.
- Default model ids are **configuration** (realistic as of 2025), overridable
  via `options.model` or the package's own `model` field (the `'pending'`
  placeholder written by draft packages is ignored). Never hardcode them
  anywhere else.
- Typed generation parameters live in `promptPackage.parameters`
  (`aspect_ratio`, `duration_seconds`, `seed`, `resolution`); references are
  `{asset_id, role, image_path, weight?}` entries from the reference plan.

### `generate(requestSpec, { dryRun = true, outDir })`

- **Dry-run is the default.** It makes no network call and returns a
  generation record (see `schemas/generation-record.schema.json`) with
  `status: 'dry_run'`.
- Live mode must call `assertEnv(provider.env)` first and refuse to run when
  a var is missing. Never log keys or auth headers.
- Providers return the record **object**; writing records/media to disk is
  `scripts/generate-assets.js`'s job. The only I/O a provider does is the
  HTTP call itself (plus polling for async APIs). APIs that return raw bytes
  (e.g. ElevenLabs) attach them as base64 on the record's non-persisted
  `_media` field — generate-assets.js writes the files, fills `media_files`,
  and strips `_media` before the record hits disk.
- `harness-native` (image) and `local` (audio) have no API: `generate()`
  always returns a `dry_run` record whose notes instruct the harness/user to
  produce the asset.

## Keyframe-conditioned video (`comfyui`)

`video/comfyui.js` runs Wan 2.2 image-to-video 14B on a self-hosted ComfyUI.
Its capabilities declare `referenceImages: 0` and `referencesVia: 'keyframes'`:
the model takes no reference images, so the shot's references condition the
keyframes instead, and `referenceBudget()` in `lib/common.js` leaves the video
package unbudgeted (references ride along as provenance in
`meta.references_used`; nothing but the keyframes is sent).

- `compile()` builds the API-format graph of ComfyUI's "Wan 2.2 14B Image to
  Video" template: high- and low-noise experts in two `KSamplerAdvanced`
  passes, `WanImageToVideo` for a start frame or `WanFirstLastFrameToVideo`
  when the package has an `end_frame`. 16 fps, frame count `4n+1` from
  `duration_seconds` (5 s = 81 frames), and a size from Wan's trained tiers
  only: `480p` (default) or `720p` per aspect ratio. A `WIDTHxHEIGHT`
  resolution is the project's delivery size and maps to a tier (short side
  >= 600 px -> 720p, else 480p); upscale to delivery in post. The seed is
  `parameters.seed` or derived from the package hash, so reruns are
  reproducible. Options: `resolution` forces a tier (e.g. `'480p'` for
  drafts); `fast: false` drops the
  LightX2V 4-step LoRAs for the full 20-step schedule; `files` overrides any
  model file name; `workflow` replaces the graph (it must load the start
  frame in node `"1"` and the end frame in node `"18"`).
- Live `generate()` uploads the keyframes (`POST /upload/image`, resolved
  from the working directory or the production root), queues the graph,
  polls `/history`, downloads the clip from `/view` and returns it on
  `_media`. Without a `start_frame` it fails before any network call and
  points to `/generate-keyframes`. Cost is 0 (your GPU).

## Render providers (pipeline: 3d)

Render providers take a render job (`schemas/render-job.schema.json`), not a
prompt package. `blender-headless` compiles it into a Blender command line
(`blender -b <blend> --python render/blender/render_job.py -- --job <json>`)
and, when run live, spawns Blender and records the frames it wrote. It needs
no API key, only a Blender binary: `BLENDER_PATH` (an error when set but
missing), or the newest `Blender X.Y` under `C:\Program Files\Blender Foundation`
on Windows. Both providers render with Cycles only.
`blender-mcp` is for a harness connected to a live Blender through the MCP
for Blender server: it compiles the same job into Python for the
`execute_blender_code` tool and always returns a `dry_run` record for the
harness to complete. Both default to dry-run, like every provider.

`providers/render/blender/` holds the Python side, which runs inside
Blender's bundled interpreter (bpy + numpy, nothing to install):
`render_job.py` (the render driver both providers call), `run_checks.py`
(the motion checks behind `npm run check:3d`), `export_live.py` (the live
session export behind `npm run live -- export`) and the `eaf_bpy` helper
package (`scene`, `geo`, `materials`, `rig`, `anim`, `camera`, `lights`,
`render`, `review`, `checks`, `live`). The helpers are generic and parameterized;
film-specific values live in a workspace's `3d/scripts/`. Their tests live in
`tests/bpy/` and run through `node tests/bpy.test.js`, which skips cleanly
when no Blender is installed.

## Local audio synthesis (`synth`)

`synth` renders a score, sound effects, and the final mix on your machine,
in Blender's bundled Python, with no API. `providers/audio/synth/` holds the
Python: `wavio` (WAV read/write), `dsp` (filters, envelopes, noise,
resampling, convolution reverb), `sampler` (sample maps built from file-name
patterns such as `Inst_A#3_v2_rr1.wav`, since many free libraries ship no SFZ
map), `score` (score-as-data to per-instrument stems, with built-in bell, pad
and sine voices for colors a library lacks; per-note `fade_in_s`/`fade_out_s`
for swells), `sfx` (synthesized effect recipes: rain, thunder, gust with a
crack whistle, flame flutter, wax footsteps, ignition, a voiced quack with an
optional mew, birdsong, pond water, dirt footsteps, cloth flaps, a breath in;
nothing recorded),
`loudness` (BS.1770-4 integrated loudness and 4x-oversampled true peak read
the way ffmpeg's ebur128 meter reads it), and `mix` (summing, loudness
normalization, true-peak limiting). Run it through `npm run synth -- <score|sfx|mix>
--workspace <dir> --samples <library root>`.

## Env vars

`FAL_KEY`, `REPLICATE_API_TOKEN`, `COMFYUI_HOST`, `GOOGLE_API_KEY`,
`KLING_ACCESS_KEY` + `KLING_SECRET_KEY`, `RUNWAY_API_KEY`, `ARK_API_KEY`,
`ELEVENLABS_API_KEY`. Optional: `BLENDER_PATH` (render and synth providers), `SYNTH_SAMPLE_ROOT`
(default sample-library root for `synth`). `npm run doctor` reports which are set (names only,
never values).

## Adding a provider

1. Create `providers/<kind>/<id>.js` exporting the interface above. Start
   from an existing adapter of the same kind.
2. Add the matching entry (id, file, label, env, capabilities) to
   `manifests/<kind>-providers.json` — `capabilities` must deep-equal the
   module's export.
3. Add the id to the Providers roster in `docs/conventions.md`.
4. Document any new env var in `docs/conventions.md` and the root README.
5. Run `npm test` (`tests/provider-interface.test.js` picks it up from the
   manifest) and `npm run validate`.

Keep `capabilities` honest — `compile()`, `scripts/validate.js`, and
`scripts/build-reference-plan.js` all treat them as hard limits.
