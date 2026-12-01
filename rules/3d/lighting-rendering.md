# Lighting and Rendering

## Purpose

Light 3D shots from the style bible's logic and render frames that are clean
enough to survive a full-resolution review.

## Scope

3D layer (`pipeline: 3d`). Applies to lights, world and volume settings,
cameras' depth of field, render presets, render jobs and look stills.

## Core Principles

- Every light has a motivation in the location bible or the style bible, or it is invisible fill.
- Look stills are approved per shot before any final render.
- Render settings come from the presets in `eaf_bpy.render.apply_preset`;
  per-film overrides live in render jobs and workspace scripts.

## Lights

- Rig lights (any light that is not a visible practical) MUST have
  `visible_camera`, `visible_transmission` and `visible_glossy` turned off.
  Otherwise they show in frame, through window glass, or as bright shapes
  reflected in glass and eyes.
- Lighting events declared in `3d/layout.yaml` are keyed on exactly those frames.
- A visible flame or lamp has a real light that moves and changes with it.

## Camera

- Macro shots with depth of field put the focus target at the character's
  eyes. Start around f/4 and open up only if the frame still reads; at small
  scale wide apertures leave almost nothing sharp.
- Lenses come from the project's lens kit (`rules/visual/visual-language.md`).

## Render Settings

- Final frames use adaptive sampling, denoising with albedo and normal
  passes, the light tree and persistent data. An indirect clamp guards
  against fireflies; direct light stays unclamped.
- Noise is fixed at its cause (light size, clamp, sample count) before samples are raised across the board.
- Compositor glare (`render.add_glare`) is a look decision recorded in the style bible.

## Validation

- Look stills in `3d/reviews/` with visual-director approval.
- Render jobs validate against `schemas/render-job.schema.json`.
- `scripts/frame-review.js` measures noise, fireflies, clipping, banding and flicker on the finals.
