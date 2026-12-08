# Authoring Conventions

This document is the single contract for everything in this scaffold. Every agent,
command, skill, rule, schema, manifest, script, and provider MUST follow it. The
validation gate (`npm run validate`) enforces the machine-checkable parts.

## What this repository is

A layered workflow scaffold for AI-assisted filmmaking: rules, agents, commands,
skills, and contexts that a coding assistant (Claude Code, Codex, Cursor, OpenCode)
loads to take a project from script to edit plan. It generates and maintains
structured files inside a `production/` workspace — it is not an app and has no UI.

Language: **English**, everywhere. Style: imperative, concise, no marketing prose.

## Layers

| Layer | Purpose | Format |
|---|---|---|
| `rules/` | Policy — what good looks like. `common/` first, then domain layers (`writing/`, `visual/`, `image/`, `video/`, `audio/`, and `3d/` when `pipeline: 3d`), then exactly ONE production-type layer (`cinema/` or `commercial/`) selected by `production_type` in `production/project.yaml`. | Markdown |
| `agents/` | Specialized roles — who owns the work. Flat list. | Markdown + frontmatter |
| `commands/` | Workflow entry points (`/command-name`). Flat list. | Markdown + frontmatter |
| `skills/` | Reusable procedures — how the work is done. One dir per skill with `SKILL.md`. | Markdown + frontmatter |
| `contexts/` | Production-phase framing loaded alongside commands. | Markdown |
| `schemas/` | JSON Schema (draft 2020-12) for every structured artifact in `production/`. | JSON |
| `manifests/` | Machine-readable index of the scaffold; source of truth for validation and installers. | JSON |
| `templates/` | Starter files that `create-project.js` copies into a new `production/` workspace. | YAML/Markdown |
| `scripts/` | Node.js >= 18, **zero runtime dependencies**, CommonJS. Validation, generation, sync. | JS |
| `providers/` | Thin adapters for image/video/audio generation backends. Common interface. | JS |
| `hooks/` | Harness hook handlers (validate on write, protect approved assets, etc.). | JS + `hooks.json` |
| `.claude/ .codex/ .cursor/ .opencode/ .agents/` | **Generated** harness wrappers. Never hand-edit; run `npm run sync:harnesses`. | generated |

## Rosters (exhaustive — do not add or rename without updating manifests)

**Agents (22):** showrunner, screenwriter, script-editor, visual-director,
character-designer, production-designer, storyboard-artist, cinematographer,
shot-planner, continuity-supervisor, prompt-director, image-generation-specialist,
video-generation-specialist, editor, sound-designer, colorist, production-qa,
modeling-artist, rigging-td, animator, lighting-td, composer.

**Commands (32):** project-init, script-analyze, story-bible, character-bible,
location-bible, prop-bible, style-bible, visual-development, scene-breakdown,
shot-list, smart-shot, storyboard, reference-plan, generate-keyframes,
generate-clips, continuity-review, edit-plan, full-production, humanize,
music-brief, self-review, ingest-references, build-3d-assets, rig-characters,
layout-3d, animate-shot, light-shots, render-shots, score, final-mix,
frame-review, export-live-session.

**Skills (35):** script-analysis, narrative-structure, character-consistency,
character-sheet-generation, location-design, location-mapping,
visual-style-development, scene-blocking, cinematography, shot-sequencing,
storyboard-generation, reference-selection, prompt-compilation, image-generation,
video-generation, continuity-checking, edit-planning, production-orchestration,
text-humanization, music-direction, self-evaluation, reference-ingestion,
performance-direction, 3d-modeling, look-development, rigging, layout-3d,
character-animation, lighting-rendering, render-budgeting, music-composition,
sound-synthesis, final-mix, frame-review, live-3d-session.

**Rules (33):**
`common/`: source-of-truth, project-structure, naming-conventions, asset-provenance, cost-control, approval-policy, self-review, ask-dont-assume.
`writing/`: screenplay-format, narrative-continuity, prose-style.
`visual/`: character-consistency, location-consistency, spatial-continuity, visual-language.
`image/`: image-generation.
`video/`: video-generation, motion-language, clip-boundaries.
`audio/`: dialogue, music, sound-effects.
`3d/` (domain layer, loaded when `pipeline: 3d`): modeling, look-development, rigging, animation, lighting-rendering, render-budget, live-sessions.
`cinema/` (production-type layer): long-form-grammar.
`commercial/` (production-type layer): platform-deliverables, message-discipline.

Production-type layers are mutually exclusive: a task loads `cinema/` OR
`commercial/` based on `production_type` in `production/project.yaml`
(default: cinema). The `3d/` layer is a domain layer. It loads alongside
`visual/` and `audio/` when `pipeline: 3d`, in either production type. Craft shared by both modes lives in the common and domain
layers — never duplicated into a production-type layer.

**Contexts (5):** development, preproduction, production, postproduction, review.

**Schemas (20):** project, story-bible, character, wardrobe, location,
location-map, prop, scene, beat, shot, reference-plan, prompt-package,
continuity-state, generation-record, music-brief, render-job, score,
asset-3d, layout-3d, checks-3d. Files are `schemas/<name>.schema.json`,
`$id` is `https://everything-ai-filmmaking.dev/schemas/<name>.schema.json`.

**Manifests (9):** profiles.json, agents.json, commands.json, skills.json,
image-providers.json, video-providers.json, audio-providers.json,
render-providers.json, harnesses.json.

**Providers (18):** image: fal, replicate, comfyui, harness-native, gemini ·
video: veo, kling, runway, seedance, fal, manual, comfyui · audio: elevenlabs, fal, local,
synth · render: blender-headless, blender-mcp.

**Scripts (18):** install.js, doctor.js, validate.js, sync-harnesses.js,
create-project.js, compile-prompts.js, build-reference-plan.js,
generate-assets.js, check-continuity.js, build-board.js, blender-run.js,
render-budget.js, render-shots.js, frame-review.js, synth-audio.js,
conform-film.js, check-3d.js, live-session.js. Shared helpers live in `scripts/lib/`. `blender-run.js` runs a 3D workspace's
`3d/build.yaml` steps in headless Blender and reruns only steps whose script,
input `.blend`, declared `inputs` (files the script reads, such as
`3d/layout.yaml`), args, or upstream steps changed (state in
`3d/.build-state.json`, logs in `3d/logs/`). Before each run it mirrors every
YAML file under `3d/` as JSON in `3d/.json/`, because Blender's Python has no
YAML parser. `render-budget.js` renders the
benchmark jobs (a few frames per shot at final settings), extrapolates the
film's final-render time, and writes `3d/reviews/budget.json`; it exits 2
when the estimate is over `render.budget_hours`. `render-shots.js` runs the
final jobs only when that estimate, plus the final-render time already logged
in `3d/reviews/render-log.json` (re-renders count), fits the cap; `--force`
overrides. `frame-review.js` measures every rendered frame in Blender (noise,
fireflies, clipping, banding, mean luminance), flags flicker between
consecutive frames except across cuts and inside the lighting events declared
in `3d/layout.yaml`, and writes a findings report plus one contact sheet per
shot under `3d/reviews/`. It narrows the human frame review; it does not
replace it. `synth-audio.js` renders `audio/score.yaml` to stems,
`audio/sfx.yaml` to effects, and `audio/mix.yaml` to a mix at the loudness
target through the `synth` audio provider (Blender Python, no API).
`conform-film.js` joins the rendered shot folders into one gap-free frame
sequence and writes `edit/final/<slug>_master.mov` (ProRes 422 HQ, PCM
24-bit) and `<slug>_delivery.mp4` (H.264 CRF 14, BT.709, AAC 320k), checking
each file's duration with ffprobe. `check-3d.js` runs the motion checks in
`3d/checks.yaml` (intersections outside intended contact frames, planted-foot
slide, limb stretch) on any animated `.blend` in headless Blender, writes
`3d/reviews/checks.json`, and exits 1 on a failure. `live-session.js` serves
`authoring_3d: live` projects: `log` appends a clock-stamped row to
`3d/reviews/session-log.md`, `next` prints the next free
`3d/blend/<name>_v###.blend`, and `export` writes a saved file's text blocks
and a `scene.json` inventory to `3d/scripts/live/<name>/` with candidate
build steps.

**Hooks (4):** validate-after-write.js, protect-approved-assets.js,
detect-continuity-drift.js, require-cost-confirmation.js, wired by `hooks/hooks.json`.

## File formats

### Agent (`agents/<name>.md`)

```markdown
---
name: cinematographer
description: One-line role summary ending with a period.
tools: ["Read", "Grep", "Glob"]
model: sonnet
---

# cinematographer

## Role
## Responsibilities        (bulleted, 5–8 items)
## Uses These Skills       (bulleted skill names from the roster)
## Collaborates With       (bulleted agent names from the roster)
## Deliverables            (bulleted concrete artifacts)
## Activation Guidance     (when to use, when to escalate)
```

Agents that write files (e.g. prompt-director, generation specialists) may use
`tools: ["Read", "Grep", "Glob", "Write", "Edit", "Bash"]`.

### Command (`commands/<name>.md`)

```markdown
---
description: One-line summary of what the command produces.
---

# /command-name

## Purpose
## Use When
## Inputs                  (required / optional, with types and defaults)
## Invokes Agents          (bulleted, from the roster)
## Required Skills         (bulleted, from the roster)
## Process                 (numbered steps)
## Outputs                 (file paths under production/, schema names)
## Notes                   (escalation, related commands, cost warnings)
```

### Skill (`skills/<name>/SKILL.md`)

```markdown
---
name: reference-selection
description: One-line capability summary.
origin: everything-ai-filmmaking
category: story | visual | production | generation | post
---

# Reference Selection

## Purpose
## Use When
## Inputs
## Process                 (numbered, decisive steps)
## Outputs
## Quality Bar
## Common Failure Modes
## Related Agents
## Related Commands
## Notes
```

Skill categories: story (script-analysis, narrative-structure,
text-humanization, music-direction, music-composition), visual
(character-consistency, character-sheet-generation, location-design,
location-mapping, visual-style-development, reference-ingestion, 3d-modeling,
look-development), production (scene-blocking, cinematography,
shot-sequencing, storyboard-generation, reference-selection,
production-orchestration, self-evaluation, performance-direction, rigging,
layout-3d, character-animation, lighting-rendering, render-budgeting,
live-3d-session),
generation (prompt-compilation, image-generation, video-generation), post
(continuity-checking, edit-planning, sound-synthesis, final-mix,
frame-review).

### Rule (`rules/<layer>/<name>.md`)

```markdown
# Title

## Purpose
## Scope
## Core Principles         (then domain-specific rule sections)
## Validation              (how compliance is checked)
```

## Command → agents → skills map (authoritative)

| Command | Agents | Skills |
|---|---|---|
| project-init | showrunner, production-qa | production-orchestration |
| script-analyze | screenwriter, script-editor | script-analysis, narrative-structure |
| story-bible | showrunner, screenwriter | narrative-structure, script-analysis |
| character-bible | character-designer, screenwriter | character-consistency, character-sheet-generation |
| location-bible | production-designer | location-design, location-mapping |
| prop-bible | production-designer, continuity-supervisor | visual-style-development, continuity-checking |
| style-bible | visual-director, colorist | visual-style-development |
| visual-development | visual-director, character-designer, production-designer | visual-style-development, character-sheet-generation, location-design |
| scene-breakdown | showrunner, shot-planner | scene-blocking, narrative-structure |
| shot-list | cinematographer, shot-planner | cinematography, shot-sequencing, performance-direction |
| smart-shot | visual-director, cinematographer, shot-planner, storyboard-artist, continuity-supervisor, prompt-director | scene-blocking, cinematography, shot-sequencing, performance-direction, reference-selection, storyboard-generation, prompt-compilation |
| storyboard | storyboard-artist, visual-director | storyboard-generation, cinematography |
| reference-plan | prompt-director, continuity-supervisor | reference-selection |
| generate-keyframes | image-generation-specialist, prompt-director | image-generation, prompt-compilation, reference-selection |
| generate-clips | video-generation-specialist, prompt-director | video-generation, prompt-compilation |
| continuity-review | continuity-supervisor, production-qa | continuity-checking |
| edit-plan | editor, sound-designer, colorist | edit-planning |
| full-production | showrunner, production-qa (orchestrates all others) | production-orchestration |
| humanize | script-editor, screenwriter | text-humanization |
| music-brief | showrunner, sound-designer | music-direction |
| self-review | production-qa, showrunner | self-evaluation |
| ingest-references | visual-director, character-designer, production-designer | reference-ingestion, visual-style-development |
| build-3d-assets | modeling-artist, character-designer, production-designer | 3d-modeling, look-development |
| rig-characters | rigging-td, animator | rigging |
| layout-3d | cinematographer, shot-planner, animator | layout-3d, cinematography, shot-sequencing |
| animate-shot | animator, continuity-supervisor | character-animation, performance-direction |
| light-shots | lighting-td, colorist, visual-director | lighting-rendering, look-development |
| render-shots | lighting-td, production-qa | render-budgeting, lighting-rendering |
| score | composer, sound-designer | music-composition, music-direction |
| final-mix | sound-designer, composer, editor | sound-synthesis, final-mix |
| frame-review | production-qa, lighting-td, animator | frame-review, self-evaluation |
| export-live-session | modeling-artist, animator | live-3d-session |

Commands may reference additional agents/skills in prose, but `Invokes Agents`
and `Required Skills` lists MUST contain only roster names and MUST include the
rows above. `validate.js` cross-checks every listed name against the manifests.

## Naming and IDs (project workspace)

- Scenes: `SC_###` (e.g. `SC_004`). Beats: `BT_<scene>_##`.
- Shots: `SH_<scene-number>_###` (e.g. `SH_004_002`), ordered by `order`.
- Assets: `CHAR_*`, `LOC_*`, `PROP_*`, `LOOK_*`, versioned `_V##`
  (e.g. `CHAR_MARA_FACE_MASTER_V03`). Approved masters carry `_MASTER`.
- Axes (180° line): `AXIS_<scene>_<letter>` (e.g. `AXIS_SC004_A`).
- Generation records: `GEN_<shot>_<attempt##>` (shot generations) or
  `GEN_<asset-id>_<attempt##>` (asset-scoped: masters, reference sheets).
- Files are lowercase-kebab or the ID itself; YAML for structured data, Markdown
  for human documents.

## `production/` workspace layout

`production/` is the default workspace name, not a requirement: a workspace
root is any directory containing `project.yaml`, and hooks/scripts resolve
roots by that marker. Parallel productions in one clone live side by side
(`production/`, `production-<slug>/`), each fully self-contained — assets,
references, and continuity NEVER cross workspace roots.

```
production/
├── project.yaml               # project.schema.json
├── story/                     # story-bible.yaml, script.fountain, treatment.md, music-brief.yaml
├── characters/                # <CHAR_ID>/character.yaml, wardrobe.yaml, refs/, voice/ (voice identity samples)
├── locations/                 # <LOC_ID>/location.yaml, map.yaml, refs/
├── props/                     # <PROP_ID>/prop.yaml, refs/
├── scenes/                    # <SC_ID>/scene.yaml, blocking.yaml, shots/, storyboard/, references/, prompts/, continuity/
├── shots/                     # flat index shots.yaml (generated)
├── references/                # approved masters + manifest.yaml (registry of ALL reference material, any kind)
│   ├── inbox/                 #   universal drop zone: user material of any kind awaiting /ingest-references
│   ├── audio/                 #   audio references: music ref tracks, sfx refs (music-brief cites these files)
│   ├── video/                 #   video references: style/motion clips
│   └── docs/                  #   text references: lore docs, mood writeups, articles
├── prompts/                   # compiled prompt packages per provider
├── generations/               # generation-record.yaml + media, by shot
├── continuity/                # continuity-state.yaml per scene + global
├── edit/                      # edit-plan.yaml, timeline.md (3d: animatic.mp4, final/)
├── 3d/                        # pipeline: 3d only
│   ├── build.yaml             #   build steps run by blender-run (script, blend_in, inputs, outputs, deps, args)
│   ├── layout.yaml            #   locked timing: shots, cameras, cuts, sync points, events (layout-3d.schema.json)
│   ├── checks.yaml            #   motion checks run by check-3d (checks-3d.schema.json)
│   ├── scripts/               #   bpy scripts: assets, rigs, layout, shots, lights (scripted authoring)
│   │   └── live/              #   text blocks + scene.json exported from a live session
│   ├── blend/                 #   .blend build outputs (scripted), or <name>_v###.blend session files (live)
│   ├── assets/                #   <ID>.yaml asset specs (asset-3d.schema.json)
│   ├── render-jobs/           #   RJ_*.yaml benchmark and final jobs (render-job.schema.json)
│   ├── reviews/               #   turnarounds, look stills, budget.json, render-log.json, checks.json, frame findings, session-log.md (live), final.md
│   └── logs/                  #   one log per build step and synth run
└── audio/                     # pipeline: 3d (or any project using the synth provider)
    ├── score.yaml             #   the score as data (score.schema.json)
    ├── sfx.yaml               #   synthesized effect cues
    ├── mix.yaml               #   mix tracks, loudness target, true-peak ceiling
    ├── stems/                 #   rendered score stems, one per instrument
    └── sfx/                   #   rendered effect stems
```

`blender-run` also writes `3d/.build-state.json` (step hashes) and `3d/.json/`
(JSON mirrors of the YAML under `3d/`). Both are generated; never edit them.

## Provider interface (JS, CommonJS)

Every file in `providers/<kind>/<id>.js` exports:

```js
module.exports = {
  id: 'veo',                    // matches manifests/<kind>-providers.json
  kind: 'video',                // 'image' | 'video' | 'audio' | 'render'
  label: 'Google Veo',
  env: ['GOOGLE_API_KEY'],      // required env vars; empty for local/harness-native
  capabilities: {               // hard limits validate.js checks prompts against
    maxDurationSeconds: 8,      // video only
    referenceImages: 3,         // max reference inputs, 0 if unsupported
    // referencesVia: 'keyframes', // optional, video only (see below)
    startEndFrames: true,       // supports first/last frame conditioning
    aspectRatios: ['16:9', '9:16', '1:1'],
    audio: false,
  },
  // prompt-package (schemas/prompt-package.schema.json) -> provider request spec
  compile(promptPackage, options = {}) { /* pure, no I/O */ },
  // request spec -> generation record (schemas/generation-record.schema.json)
  async generate(requestSpec, { dryRun = true, outDir } = {}) { /* fetch-based */ },
};
```

`generate` MUST default to dry-run (writes the request spec and a pending
generation record, calls no network) and MUST refuse to run live when a required
env var is missing. Never log API keys.

`referencesVia: 'keyframes'` marks a **keyframe-conditioned** video provider:
the model takes no separate reference images (`referenceImages: 0`), and
identity, wardrobe, set and look ride in the approved start/end keyframes that
`/generate-keyframes` produced from the shot's reference plan. For these
providers `referenceBudget()` (`providers/lib/common.js`) is unbounded:
`build-reference-plan.js` keeps every required reference (the image provider's
budget applies at the keyframe step), `compile-prompts.js` carries them in the
video package as provenance, and `compile()` records them in
`meta.references_used` without sending them. The video prompt is motion-first
(`keyframe_only` lens policy). `validate.js` accepts the flag only on video
providers with `startEndFrames: true`. Current user: `comfyui` (video, local
Wan 2.2 image-to-video), which requires a `start_frame` for live runs.

Render providers (`providers/render/`, kind `render`) take a render job
(`schemas/render-job.schema.json`) instead of a prompt package:
`compile(renderJob, { blenderPath, workspace })` returns a spec whose
`body.args` is the Blender command line (or, for `blender-mcp`, `body.code`
for the MCP `execute_blender_code` tool), and `meta` carries `render_job_id`,
`render_job_hash`, and the shot or asset scope. `generate` follows the same
dry-run default; live `blender-headless` refuses with a message naming
`BLENDER_PATH` when no Blender binary is found. Records use `kind: render`
and `render_job`.

## Manifest shapes

- `agents.json` / `commands.json` / `skills.json`:
  `{ "$schema": "...", "version": 1, "<plural>": [{ "name", "file", "description", ... }] }`
  — commands entries also carry `"agents": []` and `"skills": []` mirroring the
  map above; skills entries carry `"category"`.
- `image-providers.json` / `video-providers.json` / `audio-providers.json` / `render-providers.json`:
  `{ "version": 1, "providers": [{ "id", "file", "label", "env", "capabilities" }] }`.
- `profiles.json`: named install profiles (`full`, `writing-room`, `previs`,
  `generation`, `animation-3d`) listing included commands/agents/skills.
- `harnesses.json`: per-harness wrapper strategy (target dir, command format,
  frontmatter mapping) consumed by `sync-harnesses.js`.

## Environment variables

`FAL_KEY`, `REPLICATE_API_TOKEN`, `COMFYUI_HOST`, `GOOGLE_API_KEY` (Veo),
`KLING_ACCESS_KEY` + `KLING_SECRET_KEY`, `RUNWAY_API_KEY`, `ARK_API_KEY`
(Seedance via BytePlus Ark), `ELEVENLABS_API_KEY`. Document in README; never
commit values.

## Cross-cutting policies (mirrored in rules/)

- **Source of truth:** bibles and approved masters in `production/` outrank any
  prompt or generation. Regenerate outputs; never hand-edit generated wrappers.
- **Asset provenance:** every generated file gets a generation record (provider,
  model, prompt package hash, references used, cost, timestamp).
- **Approval gates:** assets move `draft → review → approved`. Approved assets
  are immutable; supersede with a new version.
- **Cost control:** batch generation requires an explicit cost estimate and
  confirmation; dry-run is always the default.
- **Continuity:** every shot declares its axis, screen direction, and
  enters-from/exits-to neighbors; continuity-state is updated after each scene.
- **Prose style:** all human-facing generated text follows the
  `text-humanization` skill by default (`rules/writing/prose-style.md`);
  model-facing prompt text is exempt and answers to `prompt-compilation`.
- **Production-type separation:** cinema and commercial modes share the
  common and domain rule layers but never each other's layer. Commercial
  projects declare `deliverables[]` (platform, aspect ratio, max duration)
  and design every variant at blocking time; cinema projects lock one master
  deliverable. Commands read `production_type` before applying pacing,
  coverage, or delivery defaults.
- **Music first:** music strategy is set in development via
  `production/story/music-brief.yaml` (`/music-brief`), not chosen in post;
  the edit plan honors the brief or escalates. Temp/unlicensed tracks are
  flagged from day one.
- **Self-review by default:** every generated artifact passes the
  `self-evaluation` gates (schema, rules, quality bar, improvement pass)
  before it is delivered or submitted for review
  (`rules/common/self-review.md`); `/self-review` retrofits existing
  artifacts. Self-review precedes human approval, never replaces it.
- **3D pipeline:** `pipeline: 3d` in `project.yaml` (default `generative`)
  swaps keyframe and clip generation for the 3D commands and loads
  `rules/3d/`. Everything on screen and in the soundtrack is built in
  Blender or synthesized; concept images are references only
  (`on_screen: false`). `3d/layout.yaml` locks timing before animation,
  every asset has an `asset-3d` spec, and final renders are gated by the
  `render.budget_hours` estimate and logged against it. `authoring_3d:
  scripted | live` picks how the Blender work is made (default scripted):
  build steps run headless, or a live MCP session saved as versioned files
  (`rules/3d/live-sessions.md`). Both modes share preproduction, layout,
  checks, render gate, review and audio, and final renders always run headless.
