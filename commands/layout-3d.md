---
description: Block cameras and timing in a grey-box Blender scene and lock them in 3d/layout.yaml.
---

# /layout-3d

## Purpose

Make the 3D film's animatic in Blender: proxies at real scale, final cameras
and lenses, rough action and the timing of every shot. The approved result
is `3d/layout.yaml` with `locked: true`, the timing contract that animation,
effects and the score all follow. Its renders stand in for storyboards.

## Use When

- After `/shot-list` and `/music-brief`, before any detailed modeling.
- A cut or sync point must change (re-open the layout and re-lock it).

## Inputs

- `workspace` (path, required).
- `scene` (SC_ID, optional): default all scenes in order.
- `temp_audio` (path, optional): a temp track to watch the playblast against.

## Invokes Agents

- cinematographer
- shot-planner
- animator

## Required Skills

- layout-3d
- cinematography
- shot-sequencing

## Process

1. Read the shot list, location maps, the lens kit in `project.yaml` and the
   music brief's sync points. Read `authoring_3d` in `project.yaml` (default `scripted`; an asset's `build.method` overrides it).
2. Build the grey box: proxies at real scale, one camera per shot,
   depth-of-field targets. Scripted: `3d/scripts/layout_greybox.py` as a build
   step. Live: build it in the session, save `3d/blend/layout.blend`, and log it
   with `npm run live -- log` (`rules/3d/live-sessions.md`). Either way the
   layout file is the starting point for both modes.
3. Rough the action so durations are honest.
4. Declare sync points and lighting events with frames.
5. Playblast to `edit/animatic.mp4`, watch, adjust the scene, repeat.
6. Write `3d/layout.yaml` from `templates/layout-3d/layout-3d.yaml`. The
   validate-after-write hook checks it against `layout-3d` and runs the
   tiling check (`scripts/lib/layout.js`), which names the shots that leave a
   gap or overlap.
7. Get sign-off, set `locked: true`, and tell the composer and the animator.

## Outputs

- `3d/layout.yaml` (`schemas/layout-3d.schema.json`).
- `3d/blend/layout.blend` and its script or session file.
- `edit/animatic.mp4`.

## Notes

- After locking, a change to a cut or a sync point re-opens this command;
  never patch timing inside a shot's animation.
- Related: `/shot-list` (coverage plan), `/animate-shot`, `/score`.
