# 3D animation pipeline and the "Wick" A/B short: design

Date: 2026-12-01. Status: approved by the owner on 2026-12-01, including the ~9-image Codex concept budget.

## Intent

Until now the scaffold has been a generative 2D pipeline. It takes a script to bibles, shots, keyframes from image providers, clips from video providers and an edit plan. The owner wants it to make real 3D animation too, with a coding assistant driving Blender. Blender is reached through its MCP server or headless, or through any other tool that does the job better.

We prove the extension by making a short film. The brief, pasted by the owner, asks for a ~20-second animated short at feature-animation quality. Every asset is built from scratch: models, textures, rigs, lighting, animation, sound effects and an original orchestral score, delivered with a final mix. The final render gets 3 hours at most. Sampled instruments and synthesis tools are allowed. Pre-made models, textures, animations, sound effects and music are not. Visual references are allowed.

The owner also wants to know which of two ways of authoring 3D works better, so the short gets made twice:

- **Approach A:** every asset, rig, shot and render setting is a versioned bpy script in the workspace, run by headless Blender. The `.blend` files are build outputs.
- **Approach B:** the assistant works live in a running Blender through the MCP server (`execute_blender_code`, `look`). The saved `.blend` file is the source of truth.

Scaffold features get added as the films show they are needed. The assistant may add ideas of its own as well.

## Goals

1. Two finished films of about 20 seconds each, one per approach. Each has its own final render of 3 hours or less on this machine and the shared final mix.
2. Both films aim at the brief's quality standards (models, materials, rigging and animation, lighting and rendering, camera, sound). Each ends with a frame-by-frame review at full resolution, and the review report says honestly where a film falls short.
3. A comparison report of A vs B covering picture quality, authoring wall time, render time, how easy a late change is, and reproducibility. It ends with a recommendation for the scaffold's default 3D workflow.
4. 3D animation becomes a first-class path in the scaffold: a pipeline mode, rules, agents, commands, skills, schemas, render providers, audio synthesis, scripts, docs and tests. `npm run validate` and `npm test` stay green.

## Non-goals

- AI-generated 3D models, textures, animation, music or sound in the final picture or soundtrack.
- Paid APIs.
- Dialogue or voice acting. The story reads without words.
- A general replacement for an artist working in Blender's UI by hand.

## Anti-goals

These would count as failure even if everything technically renders:

- A film that looks like a programmer's demo: primitive shapes, plastic materials, robotic motion, a camera that just sits there.
- Scaffold additions that only work for this one film: hardcoded names, paths or shot counts in shared code.
- Breaking the existing generative pipeline or the authoring contract in `docs/conventions.md`.
- A final render over 3 hours, or spending Codex image quota without the owner's go-ahead.

## Constraints

**Machine.** NVIDIA RTX 4060 Laptop (8 GB VRAM), Ryzen 7 7735HS (8 cores, 16 threads), 16 GB RAM, 57 GB free on C: and 1.1 TB on D:. Blender 5.3.0 (Cycles with OptiX), ffmpeg 8.1, Node, uv, Codex CLI 0.167.1.

**Render budget.** 20 s at 24 fps is 480 frames, so 3 hours means about 22 seconds per frame on average, including volumetrics, subsurface scattering, depth of field and motion blur. That only works with a planned budget: a 2.39:1 frame (1920×804, about 25% fewer pixels than 16:9 1080p), adaptive sampling, the OptiX denoiser with albedo and normal passes, the light tree, persistent data, tuned volume step sizes, and a contained set. Every shot is benchmarked on sample frames and the total is extrapolated before the final render starts. If the estimate goes over, the settings change. The 3-hour cap stays.

**Brief rules.** Codex (gpt-image) images are used only as references: concept art, turnarounds, expression sheets, a color script. Nothing Codex draws appears on screen. Textures are procedural or baked in Blender. Orchestral samples from a free sample library (CC0 or similarly permissive) are allowed as instruments. Every sound effect is synthesized.

**Repo contract.** `docs/conventions.md` governs. Roster changes touch the file, its manifest and conventions.md together. Generated harness directories are regenerated with `npm run sync:harnesses`. JS in `scripts/` and `providers/` stays zero-dependency CommonJS. Docs ship in the same change as the feature, in English. New Python code runs inside Blender's bundled interpreter, which already ships numpy, so the scaffold needs no Python install of its own.

**Git.** Film workspaces never enter git history: no `.blend` files, renders or audio. `.gitignore` only lists specific workspace names, and it carries the owner's uncommitted edits. So the two new workspaces are excluded locally through `.git/info/exclude` and `.gitignore` is left untouched. Scaffold work goes on the `feat/3d-animation` branch, committed in phases, with plain conventional messages and no AI co-author trailer. The owner's uncommitted changes (`README.md`, `docs/getting-started.md`, `docs/comic-workflow.md`, `.gitignore`) are never staged together with this work. There is no push, PR or merge to `main` until the owner asks.

## Decisions

The owner decided these on 2026-12-01:

- **Checkpoints.** The only stop is a confirmation before any Codex image is generated. Everything else runs straight through to the two films and the report, multi-hour renders included. Progress gets reported along the way.
- **Who judges A vs B.** The assistant alone, using measurable checks (noise, flicker, render time, wall time, rebuild cost) plus its own visual review. The report states the bias: the judge built both films and knows which is which.
- **The machine.** It stays plugged in and free of other heavy work during benchmarks and renders, so timings are comparable.

The assistant made these calls, and the owner can override any of them:

- **When to stop fixing.** Each film gets a full-resolution review against the brief's checklist. Then come at most two fix-and-re-render passes, and any defect still left is listed in the report. Authoring wall time is measured. It is not capped or equalized between A and B, because it is one of the things being compared.
- **What B may take from A.** B may use the shared bpy library, which holds only generic, parameterized helpers with no film-specific values. The library is frozen with a git tag when A ends. B does not reuse A's asset scripts, asset parameters, rig setups or material values. B builds its characters, set, rigs and lighting by eye from the shared concept art, in the live session. Going second is an advantage that cannot be removed, so the report names it.
- **Storyboard and animatic.** These are a grey-box layout made in Blender: proxy shapes, final cameras and locked timing. It is built as shared preproduction, and its renders serve as the boards, so it costs no Codex images. Both films start from these cameras and this timing. Each film may refine camera details. The cut points stay fixed.
- **The 3-hour cap.** It counts the total final-render time for each film, re-renders of fixed shots included. Encoding and the conform are not counted. The first full pass aims at no more than 2 h 15 min, which leaves room for fixes.
- **Audio sync.** The animatic fixes the hard sync frames as constraints for both films: the gust, the lightning, the ignition, and Wick's footsteps on the walk. The score is identical in both films. Contact-driven effects may shift by a few frames per film in the final mix, and the report records the shifts.
- **The live Blender for B.** The assistant starts Blender 5.3 itself, with the owner's 5.1 settings migrated and the MCP addon enabled, and starts the MCP server by script if the addon allows it.

## Approaches

| | A: scripted headless | B: live MCP session |
|---|---|---|
| Source of truth | bpy scripts in the workspace | the `.blend` file |
| Feedback loop | render a still, read the PNG | `look` on the live viewport or render |
| Late changes | edit a parameter, rebuild downstream | edit the scene in place |
| Reproducible | yes, from scratch | only from the saved file |
| Validation and review | scripts and specs can be checked | only the scene state |
| Risk | slow first build, script bugs | state drift, lost undo history, dependence on one running Blender |

A third option, previs in Blender finished with AI video, was rejected for this brief because it breaks the "build everything yourself" rule. It is still worth adding to the scaffold later as a hybrid mode, where a Blender layout pass conditions image and video generation.

**Owner's decision:** build both, as two complete films, not a short sample of each.

**Fairness rules for the comparison.** Both films share all preproduction: story, bibles, Codex concept art, shot list with locked timing, and the animatic. Both also share the audio: score, sound effects and final mix, cut to the same locked timing. Both use the same render settings and the same render command. Only the 3D authoring differs: modeling, look development, rigging, layout, animation and lighting. B may call the scaffold's shared bpy helper library, since that library is part of the scaffold either way. The comparison measures the workflow, not access to helpers.

## The film (assistant's creative call, open to the owner's veto)

The brief leaves story, characters, design, camera, pacing and music to the assistant.

**Working title:** *Wick.*

**Characters.** WICK is a stub of an ivory candle about five centimeters tall in its world. It is made of soft, slightly translucent wax with drips that read as stubby arms, tiny feet, and big glossy eyes. Its flame works as an emotion meter: it shrinks and gutters when Wick is scared and flares when Wick is happy. MOTE is an even smaller birthday candle, pale blue with a white spiral stripe. Its wick has never been lit, and it is scared of the dark. Both designs suit construction in code: smooth subdivision forms with no hair, cloth or fingers. The wax shows off subsurface scattering and the flame is the light source.

**Setting.** An attic windowsill at night, during a rainstorm. Moonlight comes through a cracked round window in shafts, with dust motes and haze. Rain runs down the glass and lightning flashes now and then. The dressing is a couple of old books, a chipped teacup and a spent matchbox.

**Beats** (about 480 frames; final timing is locked in the animatic):

1. *Wide, 0 to 3.5 s.* The storm-dark attic. Blue moon shafts. The camera pushes in slowly toward one tiny warm flame on the sill.
2. *Medium, 3.5 to 6.5 s.* A cold draft through the cracked pane. Wick's flame gutters. Wick anticipates, squashes down and cups the flame with its arms, eyes squeezed shut.
3. *Over the shoulder, 6.5 to 9.5 s.* Lightning shows MOTE hiding behind the teacup, shivering and staring at Wick.
4. *Medium wide, 9.5 to 13 s.* Wick hesitates, flame small in the draft, then waddles over and puts its body between Mote and the draft.
5. *Close, 13 to 16.5 s.* Wick leans in, slowly. The wicks touch. Mote's wick catches with a pop, and Mote squashes and stretches in surprise, then delight. Warm light blooms.
6. *Wide pull-back, 16.5 to 20 s.* Two flames side by side, the sill now amber, the haze gold, the rain softer. They lean together. Hold, then fade to black.

The mood moves from tense to warm three ways at once. Lighting goes from a cold moon key with lightning to a warm candle key that grows. The grade moves from blue to amber. The music moves from low string tremolo with a hesitant celesta motif to a warm string and horn resolution. The score hits the cut points: the gust, the lightning, the ignition.

**Sound.** All effects are synthesized: rain on glass and wood, distant and near thunder, the wind gust, the flutter and gutter of a candle flame, soft wax footsteps, and the ignition pop and whoosh. The score is about 20 seconds of orchestral cue, composed in code as note data and rendered through the sample library with a sampler the scaffold provides. The stereo mix is 48 kHz with no clipping, true peak at or below -1 dBTP and integrated loudness around -16 LUFS.

**Codex image budget.** About 9 images: a Wick turnaround, a Wick expression sheet, a Mote turnaround with expressions, a size lineup of the two characters, a windowsill environment concept, and four color-script keys (establishing, gust, ignition, warm ending). The owner confirms the count before any image is generated.

## Order of work

1. Preproduction in `production-wick-a/`: project, story bible, character, location and prop bibles, music brief, Codex concept art (after confirmation), style bible and color script, shot list, and the grey-box layout animatic with locked timing and sync frames.
2. Audio on the locked timing: score, effects, a temp mix.
3. Film A: build by scripts, benchmark the render budget, final render, frame review, fixes.
4. Copy preproduction and audio into `production-wick-b/`. Film B: build live through MCP, then the same render, review and fixes.
5. Final mix and conform for both films (picture, mix, then a delivery file).
6. The A vs B comparison report.

Scaffold features are added along the way, in the phase that first needs them, and committed with their docs and tests.

## Scaffold extension (first sketch; the plan fixes the final roster as needs appear)

- **Pipeline mode.** `project.yaml` gets `pipeline: generative | 3d` (default `generative`) and a `render` block (engine, resolution, fps, budget in hours). Commands read it the way they read `production_type`. A 3D project skips keyframe and clip generation and runs the 3D commands instead.
- **Rules.** A new domain layer, `rules/3d/`, loaded when `pipeline: 3d`. Likely rules: modeling, look development, rigging, animation, lighting and rendering, render budget. The audio layer gains composition and mix rules if the existing music and sound-effects rules do not cover them.
- **Agents.** Likely new roles: a modeling and look-development artist, a rigging TD, an animator, a lighting and render TD, and a composer. The sound designer keeps effects and the mix.
- **Skills and commands.** Procedures and entry points for 3D modeling, look development, rigging, layout from shot files, character animation, lighting, rendering under a budget, music composition, sound synthesis, the final mix, and a full-resolution frame review.
- **Schemas.** Likely additions: a 3D asset build spec, a rig, a shot animation spec, a render job and a score. Every new artifact type gets a schema and a template.
- **Providers.** A new provider kind, `render`, with `blender-headless` and `blender-mcp`. Both follow the existing interface: `compile()` is pure, and `generate()` defaults to dry-run. A live headless run needs a Blender binary (`BLENDER_PATH` or auto-detection). The MCP provider, like `harness-native`, returns instructions for the harness to carry out. A local `synth` audio provider covers score and effects rendering.
- **Shared bpy library.** Python helpers that run inside Blender: modeling, materials, rig building, animation curves (easing, arcs, squash and stretch), camera, render presets, and frame-review checks (noise, fireflies, flicker between frames, contact sheets).
- **Scripts.** A headless Blender runner with a dependency-aware rebuild, a render-budget benchmark, the frame review, and the conform (frames plus mix into a delivery file through ffmpeg).
- **Install profile and docs.** An `animation-3d` profile. Updates to README, getting-started, the layer READMEs and conventions.md. A new `docs/3d-animation-workflow.md`.

## Left to the builder

Exact poly budgets, the rig design (custom or built on Blender's bundled Rigify), shot-by-shot camera and staging inside the beats above, material node setups, sampling numbers, the sample library choice within the license rule, file layout inside each workspace's `3d/` directory, the final roster names, and the order of scaffold commits.
