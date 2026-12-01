---
name: layout-3d
description: Turn the shot list into a grey-box Blender layout with real cameras, then lock timing, cuts, sync points, and light events.
origin: everything-ai-filmmaking
category: production
---

# Layout 3D

## Purpose
Make the animatic in Blender itself: proxy shapes at real scale, the final
cameras and lenses, and the timing of every shot. Its renders serve as the
storyboard. Once approved, `3d/layout.yaml` is locked, and animation, sound
and the score all build against the same frames.

## Use When
- `/layout-3d`, after the shot list and the music brief exist.
- Timing must be tested before anything is modeled in detail.
- A cut or a sync point is challenged (re-open the layout, never patch a shot).

## Inputs
- Shot list and scene breakdown (`scenes/<SC_ID>/shots/`), location map.
- `project.yaml` (fps, resolution, `lens_kit`), music brief sync points.
- `templates/layout-3d/layout-3d.yaml`, `schemas/layout-3d.schema.json`.

## Process
1. Build the grey box: proxy shapes at real scale for characters, props and
   the set, enough to judge framing and eyelines.
2. Place one camera per shot (`eaf_bpy.camera.make`) with the lens from the
   project's lens kit, and a depth-of-field target where the shot needs one.
3. Rough the action with simple keys on the proxies so durations are honest.
4. Mark sync points (picture hits the music and effects will land on) and
   lighting events (lightning, flashes, fades) with frame ranges.
5. Render a viewport playblast to `edit/animatic.mp4` and watch it with any
   temp audio. Adjust the timing in the scene, not in a note.
6. Write `3d/layout.yaml`: shots with frame ranges, camera, lens and f-stop,
   `cuts`, `sync_points`, `events`. Shots must tile `frame_start..frame_end`
   with no gap or overlap. The validate-after-write hook runs the tiling
   check (`scripts/lib/layout.js`) whenever the file is written.
7. After sign-off, set `locked: true`. From then on, a change to a cut or a
   sync point goes back through this skill and notifies the composer and the
   animator.

## Outputs
- `3d/scripts/layout_greybox.py` (or the layout session file) and `3d/blend/layout.blend`.
- `3d/layout.yaml` (`schemas/layout-3d.schema.json`).
- `edit/animatic.mp4`.

## Quality Bar
- Shots tile the film's frame range exactly; cuts equal each later shot's first frame.
- Every shot names a camera and a lens from the project's lens kit.
- Every sync point in the music brief has a frame in the layout.
- Every intended light change is declared as an event, so frame review does not flag it as flicker.

## Common Failure Modes
- Locking timing from a shot list estimate without watching the playblast.
- Proxies at the wrong scale, so lenses and depth of field change once the real assets arrive.
- Undeclared lightning frames that later read as flicker in review.
- Moving a cut during animation without telling the composer.

## Related Agents
- cinematographer
- shot-planner
- animator
- continuity-supervisor

## Related Commands
- /layout-3d
- /shot-list
- /animate-shot
- /score

## Notes
The grey-box layout costs no image generation and replaces painted boards
for a 3D film. Both the scripted and the live approach can share it.
