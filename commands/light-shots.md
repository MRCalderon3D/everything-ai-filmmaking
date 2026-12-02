---
description: Light every 3D shot to the style bible and approve look stills before any final render.
---

# /light-shots

## Purpose

Light each shot so the style bible's looks show up on screen, with motivated
sources, declared lighting events on their frames, and materials that hold
up under that light. The gate is a set of approved look stills per shot.

## Use When

- A shot's animation is approved.
- The style bible or a material changes after lighting started.

## Inputs

- `shot` (SH_ID, optional): default every shot.
- `workspace` (path, required).
- `preset` (string, optional): `preview` (default) for look stills.

## Invokes Agents

- lighting-td
- colorist
- visual-director

## Required Skills

- lighting-rendering
- look-development

## Process

1. Read the style bible looks, the location's lighting logic and the layout's events.
   Read `authoring_3d` in `project.yaml` (default `scripted`; an asset's `build.method` overrides it). Scripted: lights and render look in a build step. Live:
   in the session, with light keys in a text block when they will be re-run.
2. Build the shot's lights and world (`eaf_bpy.lights`), with
   `visible_camera`, `visible_transmission` and `visible_glossy` off on rig lights.
3. Key lighting events on their exact frames.
4. Set depth of field from the layout's `dof_target` and `fstop`.
5. Render look stills (preview preset) on the first, middle and last frame:
   a build step, or `blender-mcp` in a live session.
6. The visual-director and colorist review them against the style bible;
   fix light or material and repeat.
7. Write benchmark and final render jobs for the shot in `3d/render-jobs/`.
   Live: point `blend` at the latest logged version.

## Outputs

- Lighting script per shot (scripted), or a lit, logged session version (live).
- Look stills in `3d/reviews/`.
- `3d/render-jobs/RJ_<shot>_BENCH.yaml` and `RJ_<shot>_FINAL.yaml`.

## Notes

- Look stills are preview quality and do not count against the render budget.
- Related: `/animate-shot` (before), `/render-shots` (after).
