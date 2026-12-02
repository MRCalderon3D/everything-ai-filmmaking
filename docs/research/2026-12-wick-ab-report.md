# Wick A/B: scripted headless build vs live MCP session

December 2026. Two complete versions of the same 20-second short, "Wick",
made with the scaffold's 3D pipeline on one laptop (RTX 4060 Laptop 8 GB,
16 GB RAM, Blender 5.3, Cycles OptiX). Both films share the preproduction:
story, bibles, Codex concept references, the locked grey-box layout, the
animatic and the audio (score, effects and mix are identical).

- Film A was written as build scripts and run headless through
  `blender-run`. Every asset, rig, animation solve and check is a Python file
  in `production-wick-a/3d/scripts/`.
- Film B was built by eye in a live Blender session through the MCP server
  (`execute_blender_code` and `look`). Only the final render ran headless,
  through `render-shots`, as the `blender-mcp` provider advises for long
  passes.

B was allowed the shared `eaf_bpy` helpers frozen at the tag
`wick-lib-freeze`, and nothing else from A: no asset scripts, parameters,
rigs or material values.

## Who judged, and the bias

I (the assistant) built both films and judged them, with the owner's
agreement. I knew which film was which at every step. B also went second,
which no rule can cancel: by then the story, the layout, the library and the
lessons from A's review (the wood moire above all) were already in hand.
Treat the picture verdict below as one interested opinion. The measured
numbers carry more weight.

## Results

| | Film A (scripted) | Film B (live MCP) |
|---|---|---|
| Authoring, asset build to first benchmark | about 1h01m (20:02 to 21:03), with library work mixed in | about 26 min (00:27 to 00:53) |
| Authoring, to final render start | 1h25m | 38 min |
| Size of the work | 2457 lines in build scripts | 70 MCP code calls (1841 lines sent), 11 `look` renders |
| Benchmarks | 2 | 2 (first one 2h44m41s estimate, over target) |
| Final render | 1h39m07s | 1h40m49s |
| Fix-pass renders | 51m36s (wood grain) | none |
| Render total against the 3h cap | about 2h31m43s (includes 1 aborted minute) | 1h40m49s |
| Automated frame review | 0 findings | 41 firefly findings, all eye catchlights (false positives) |
| Found by eye at 100% | wood grain read as knitted cloth with moire | nothing that needed a re-render |
| Late change (move Mote 3 cm, green flame) | 6m26s: 364 s rebuild + 22 s frame render | 2m27s: 5 calls + 26 s frame render |
| Late change, small (Mote wax tone) | 366 s rebuild | about 30 s |
| Rebuild from a clean state | yes, 390 to 398 s, no intervention | no rebuild path; only the saved blends |
| Delivery | 20.000 s, 480 frames, -16.2 LUFS, -1.0 dBTP | same |

Times are local (UTC+1), taken from commit times, file save times,
`render-log.json` and the session transcript. A's authoring window includes
writing generic helpers (sweep tubes, studio turnarounds, mesh clearance,
bloom) that went into the library B then used for free. It does not include
preproduction or audio, which both films share.

![Film A on the left, film B on the right: SH_001_002, 004, 005 and 006](img/wick-ab-stills.jpg)

## The late-change test

The plan asked for the same change in both films, timed through to a
re-rendered frame: move Mote 3 cm and turn Wick's flame green. I ran it on
copies so the delivered films stay as they are, and rendered frame 347 (the
touch) at final settings.

In A the change was five values in two scripts: Mote's position and Wick's
meeting point in `animate.py`, two flame ramp colours and the flame light in
`char_wick.py`. `blender-run` then rebuilt everything downstream. The touch
solver found the contact again (Mote's wick tip 4.2 mm inside the flame),
the lean-together solve held 0.3 mm of clearance, and the SH5 camera
re-aimed itself because its aim is computed from the touch point. The
geometry checks found no violations and the motion scan found no new pops.
Nothing in that needed me.

In B the same change took less than half the time, but the time hides two
things. The walk bake and the touch solver were never saved anywhere except
in the session's call history. I had to pull them out of the conversation
transcript and send them again with the new end point. I also had to see
that moving both characters by the same amount keeps the touch valid (it
does: the walk rebaked with 0.038 mm of foot slide, no intersections, and the
tip stays 2.0 to 2.8 mm inside the flame). The motion scan did not run again,
and I did not re-check the framing of the other five cameras. A real artist
coming back to this file a week later would not have the transcript.

## Picture

My verdict is close, and it splits by department.

A has more character. The palette is more saturated (orange wax against a
blue Mote), the drips are sculpted further, and Wick's heavy lids and brows
carry more of the acting in the close shots. The weathered brown ring with
chipped paint gives the set a history. Its weak points are the pinkish
reflections on the cup in the close shots, the flat flames in the wide end
shot, and the old wood left in three out-of-focus backgrounds.

B has better light. The wax reads as wax: translucent, glowing from the
flame, with bloom and a slab of haze between the characters and the window.
The shots feel more like photographs of a real room at night. But the faces
are flatter and more generic, Wick's raised arms read as ears in SH_001_002,
and the pale palette costs the two characters some contrast against each
other.

If I have to pick one film to show as "close to the brief's Pixar bar",
it is A, by a small margin, because character appeal matters more than wax
in a 20-second story. Neither film reaches that bar. Both are clean renders
of simple characters with readable acting, and that is the honest level.

## Remaining defects

Film A (`production-wick-a/3d/reviews/final.md`):

- SH_001_002, 003 and 005 keep the old wood texture in the out-of-focus
  background. Re-rendering them would have broken the 3h cap.
- The flames in the wide end shot read as flat pale petals.
- Speckles near the window cross and around the moon are reflections in
  the rain drops on the glass. Kept on purpose.

Film B (`production-wick-b/3d/reviews/final.md`):

- Wick's raised drip-arms read as ears for a few frames in SH_001_002.
- Wick's face is clean and flat next to its lumpy body.
- The frame-review firefly check flags the eye catchlights. That is a
  limit of the check (a highlight on a dark iris looks like a hot pixel),
  not a defect of the film.

## What the comparison taught the scaffold

1. Metrics did not catch the worst visual defect in either film. A's moire
   showed up only at 100% by eye. That lesson is already in
   `rules/3d/look-development.md` and the `frame-review` and
   `look-development` skills (commit c2ab098).
2. The live session's log carried wrong clock times in its first draft.
   I wrote times from memory instead of reading the system clock, and the
   log claimed three hours for a 38-minute build. They were corrected from
   file save times and the transcript. A scripted build gets its timeline
   from commits and logs for free. A live session needs the times stamped
   by a tool, not typed.
3. An open GUI Blender on Windows can keep a temporary folder locked, which
   made the live-provider test fail on cleanup until the session closed.

## Recommendation

Keep the scripted headless build as the scaffold's default, and treat a live
MCP session as a sketchpad that must end in a script.

The live session was faster to author, by a lot, and it was easier to judge
light and materials while looking at them. Some of that speed came from
going second. The rest is real, and the scaffold should use it for look
development and blocking. But a film is only finished when it can be
rebuilt, changed late and checked again without the person who built it in
the room. A meets all three. B meets none of them on its own: no rebuild
path, late changes that depend on remembering what was done, and checks
that run only when someone thinks to run them.

The concrete rule: a live MCP session may explore, but before the final
render every accepted change goes into a build step (`3d/build.yaml` plus a
script), and the final render comes from a clean `blender-run`. The obvious
next tool is a session recorder in the `blender-mcp` provider that writes
each accepted call, with its time, into a replayable script.
