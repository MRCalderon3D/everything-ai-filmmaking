# Quack: second A/B test of the 3D pipeline (live MCP first, scripted second)

Date: 2026-12-02. Same brief and rules as the Wick test
([2026-12-wick-ab-report.md](2026-12-wick-ab-report.md)): a ~20 s short built from scratch,
sampled instruments allowed, full-resolution frame review, a final mix, and a final render of
3 hours or less per film. One difference, asked for by the owner: this time film B (built live
through the MCP server) went first and film A (scripted headless build) second.

The story comes from the owner's concept image, a kitten in a duck onesie shouting "QUACK".
Pip trails three ducklings along a pond path. They stop, bump and stare. Its striped tail slips
out of the onesie and Pip tucks it back. Then Pip flings its wings out and shouts. The ducklings
quack back and fall in behind as Pip leads them off, tail out. Six shots, 480 frames, 1920x800.

![The same six frames: film B (left) and film A (right)](img/quack-ab-stills.jpg)

## How to read this

The same assistant built and judged both films and knows which is which. Going second is an
advantage that cannot be removed. Film A was written after B was finished, by the same author,
so every lesson B paid for went into A from its first line:
- parent matrices read before the depsgraph updated;
- feet hovering through pauses;
- ducklings packed too tight;
- eyes closing a little more on every re-bake;
- the shout's wing angle;
- the low-angle framing;
- the march legs.

In Wick that advantage sat with B. Here it sits with A. Weigh the measured numbers above the
picture verdict, and read A's authoring time as the cost of a second pass, not a first one.

Shared by both films: story, bibles, six Codex reference images, the grey-box layout with locked
timing, the score, the sound effects and the mix, the render settings (128 samples, noise
threshold 0.025, 1920x800, Cycles OptiX) and the render command (`render-shots`, headless). The
helper library `eaf_bpy` was frozen at tag `quack-lib-freeze` before B started.

## Numbers

| | B: live MCP (first) | A: scripted headless (second) |
|---|---|---|
| Authoring to final-render start | 34 min (10:06-10:40), benchmark included | 7 min writing during B's render, then 23 min of builds, review and fixes (11:59-12:22) |
| Authoring artefact | 57 `execute_blender_code` calls (1,706 lines) and 23 `look` calls | 1,575 lines of film-specific scripts in 7 files |
| First full build | n/a | 82.2 s, all 8 steps green on the first run |
| Benchmark estimate | 1h28m36s | 1h06m46s |
| First final render | 58m12s | 55m05s |
| Fix passes after the final render | 2 (SH4 framing and wings; SH6 march legs): 5m01s + 8m39s | 0 |
| **Total final-render time** | **1h11m51s** | **55m05s** |
| Frame-review findings | 194, all sun catchlights on glossy eyes | 248, all sun catchlights on glossy eyes |
| Late change (mint onesie, lead duckling stops 3 cm later), to a rendered still | 39 s, 2 calls; no collision check, 2 preview stills | 73 s: 11 s of edits, 61 s rebuild with the collision scan and 6 stills at 48 samples |
| Rebuild from nothing | not possible; the .blend is the only source | about 82 s |

Both deliveries: 20.000 s, -16.2 LUFS integrated, -1.0 dBTP, with the same mix.

What the numbers say:
- Live was faster to a first finished film, as in Wick.
- Scripted was faster once the decisions were known, and needed no fix pass after rendering.
- That second point is mostly the advantage of going second.
- The late-change test repeats Wick's result. Live is quicker for one small edit. Scripted is
  slower but re-checks everything and can be rebuilt from nothing.

## Defects found on the way

1. **Stale parent matrices (B).** Parts parented to freshly created empties took an identity
   parent matrix, because the depsgraph had not run yet. The torso floated 4.5 cm and the head
   pivot sat at the floor. A had no such bug: it parents to bones after a view-layer update.
2. **Eyes closing on every re-bake (B).** Each bake read the eye's current, already squinted
   scale as its base. It now reads a stored base scale.
3. **March legs (both).** Pip covered 0.8 m in 80 frames at one step per 10 frames, so the legs
   stretched to almost twice their length. A's leg-length scan found it. The march now steps
   every 5 frames; the 10-frame sound cues fall on every other contact. B needed its second
   fix pass for this; A fixed it before rendering.
4. **SH4 framing (both).** The visor touched the top edge and the wings hid. B fixed it in a
   re-render; A before its final render.
5. **Scaffold: dark contact sheets.** `eaf_bpy.review` read 16-bit PNGs as scene-linear but
   8-bit ones as stored. So 16-bit frames measured darker than the same picture in 8 bits, and
   every contact sheet came out dark, Wick's included. Fixed with a test in 2a1e59d; reviews now
   read the stored values at any bit depth.

Scaffold additions in this run:
- Six synth recipes: a voiced `quack` with an optional mew, `birdsong`, `water_lap`, `dirt_step`,
  `cloth_flap` and `inhale` (bd53e13).
- The review fix above.

## Picture

Side by side, the two films are close: same designs, same blocking, same cameras within a few
centimetres. Where they differ:

- **Light.** A's cloud shadow is a real shadow. A soft-edged blocker slides under the sun, so
  Pip stands in shade while the bushes behind stay sunlit, and the light snaps back across him
  on the QUACK. B dims the sun, so the whole frame darkens at once. A's version tells the beat
  better. It was a choice made while writing A, not something only scripts can do.
- **Eyes.** A's iris reads amber-green and cat-like. B's darker iris reads as a doll's eye in SH3.
- **Everything else** (the down, the felt, the shout, the march) is a draw.

Judgement: A is the better film by a small margin, on light and eyes. Given who went second,
that margin says little about the workflows. Neither film reaches feature-animation quality. The
kitten's fur is a shader, not hair. The mouth is a cavity object, not a deforming face. The
wings read short on the shout. From below, the visor reads a little like a cap.

## What this second test adds to Wick's recommendation

Wick recommended the scripted build as the default and live MCP as a sketchpad that must end in
a script. Quack keeps that and sharpens it:

1. **Live sessions drift into scripts anyway.** B ended with its animation in two text blocks
   inside the .blend (`b_perform_pip`, `b_perform_ducks`), re-run after each change. That is a
   script without version control, tests or a rebuild path. The scaffold should make the
   hand-over explicit: a command that exports a live session's text blocks and object
   parameters into `3d/scripts/`, and a session recorder.
2. **The second pass is cheap when it is a script.** A went from writing to a green eight-step
   build in one run and rebuilt in about a minute after every fix. A live file cannot be re-made,
   only patched.
3. **Checks belong in the build.** A's collision scan and leg-length scan ran on every build. B
   ran them by hand and only when it remembered to. B's leg defect was found by A's scan.

Recommendation: keep scripted headless as the default. Use live MCP to find the look and the
blocking fast. Then move what the session decided into build scripts before the final render,
because B needed two re-renders after its final and A none.

## Files

- Films:
  - `production-quack-b/edit/final/quack_delivery.mp4` (B) and
    `production-quack-a/edit/final/quack_delivery.mp4` (A), plus the `.mov` masters.
  - The workspaces are local and excluded from git.
- B's session log and review: `production-quack-b/3d/reviews/session-log.md`, `final.md`.
- A's build log: `production-quack-a/3d/reviews/build-log.md`; checks in `checks.json`.
