---
name: lighting-rendering
description: Light shots to the style bible and set Cycles presets, rig-light visibility, and compositing for clean frames.
origin: everything-ai-filmmaking
category: production
---

# Lighting and Rendering

## Purpose
Light each shot so the style bible's looks happen on screen, then configure
the renderer so the frames come out clean at a cost the budget allows. Look
stills are approved before any final frame is rendered.

## Use When
- `/light-shots`, once a shot's animation is approved.
- `/render-shots`, to write the render jobs and set presets.
- Frame review reports noise, fireflies, clipping or banding.

## Inputs
- Style bible looks, location lighting logic, `3d/layout.yaml` (lighting events, DOF targets).
- `project.yaml` `render` block (engine, device, preview and final samples).
- `rules/3d/lighting-rendering.md`; `eaf_bpy.lights`, `eaf_bpy.render`
  (`apply_preset`, `add_glare`), `eaf_bpy.camera`.

## Process
1. Name each light's motivation (moon through the window, a candle flame, a
   practical lamp). Unmotivated fill is allowed only when it is invisible.
2. Build lights with `lights.area`, `lights.spot`, `lights.point`, and the
   world with `lights.world_color` and `lights.volume_world` for haze.
3. On every rig light, turn off `visible_camera`, `visible_transmission` and
   `visible_glossy`. Otherwise area lights show through windows or reflect as
   bright rectangles in glass and glossy eyes.
4. Key the layout's lighting events on their exact frames.
5. For macro shots with depth of field, put the focus target at the
   character's eyes and start around f/4. Wider apertures at small scale
   leave almost nothing sharp.
6. Set render settings with `render.apply_preset(scene, "preview" | "benchmark"
   | "final")`: adaptive sampling, denoising with albedo and normal passes,
   light tree, persistent data, an indirect clamp against fireflies, motion
   blur on final. Add bloom with `render.add_glare` when the look calls for it.
7. Render look stills on the first, middle and last frame of each shot and
   get the visual-director's approval.
8. Write render jobs (`3d/render-jobs/RJ_<shot>_BENCH.yaml` and `_FINAL.yaml`)
   from `templates/render-job/render-job.yaml`.

## Outputs
- Lighting scripts or lit session files.
- Look stills in `3d/reviews/`.
- Render jobs in `3d/render-jobs/` (`schemas/render-job.schema.json`).

## Quality Bar
- No rig light is visible in frame, through glass, or in a reflection.
- Each shot's key, fill and rim are traceable to a motivation in the location bible.
- Look stills exist for every shot and were approved before the final render.
- Lighting events in the render match the layout's frames exactly.

## Common Failure Modes
- Area lights showing as white rectangles in window glass.
- Depth of field so shallow at macro scale that the eyes go soft.
- Fixing noise with samples when a light's size or a clamp is the real cause.
- Lighting tuned on one frame of a shot that changes a lot by its last frame.

## Related Agents
- lighting-td
- visual-director
- colorist
- production-qa

## Related Commands
- /light-shots
- /render-shots
- /frame-review

## Notes
Render presets live in `eaf_bpy.render`; per-film values (samples, volume
step, glare strength) live in the workspace scripts and render jobs.
