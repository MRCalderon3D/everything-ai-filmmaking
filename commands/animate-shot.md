---
description: Animate one shot to the locked layout and pass the contact, foot-slide, and jitter checks.
---

# /animate-shot

## Purpose

Animate the characters (and camera moves) of one shot inside the locked
timing, with performances that read as behavior and motion that passes
measured checks: contacts inside tolerance, planted feet that stay put, no
pops on any curve.

## Use When

- The rigs passed their pose tests and `3d/layout.yaml` has `locked: true`.
- Frame review traces a defect to motion.

## Inputs

- `shot` (SH_ID, required): one shot, or `all` for every shot in layout order.
- `workspace` (path, required).
- `notes` (string, optional): performance direction beyond the shot file.

## Invokes Agents

- animator
- continuity-supervisor

## Required Skills

- character-animation
- performance-direction

## Process

1. Read the shot's frame range, sync points and performance notes, plus the
   neighbors' last and first poses for continuity across the cuts.
   Read `authoring_3d` in `project.yaml` (default `scripted`; an asset's `build.method` overrides it). Scripted: animation lives in a shot or film script run by
   `blender-run`. Live: keep the bake in a named text block in the `.blend`,
   re-run it after each change, and read base values from stored properties.
2. Key story poses on sync frames, then breakdowns, then spline.
3. Solve contacts with IK targets and measure them with `review.clearance`.
4. Bake walks per frame with feet locked in world space.
5. Run the motion checks. Keep `3d/checks.yaml` (template:
   `templates/checks-3d/checks-3d.yaml`) listing every pair that could
   intersect, every foot and every leg, and run
   `npm run check:3d -- --workspace <ws> [--blend <file>]` until it passes.
   Add `anim.check_jitter` per channel over the shot range for pops.
6. Render sync-frame stills or a playblast; the continuity-supervisor checks
   screen direction, positions and prop state against neighboring shots.
7. Live: save and log a version. Keep `3d/reviews/checks.json` and update the
   continuity state.

## Outputs

- Shot animation script (scripted), or a logged session version with its bake text blocks (live).
- `3d/checks.yaml` and `3d/reviews/checks.json`.
- Updated `continuity/` state for the scene.

## Notes

- Never move a cut or sync point to fit the animation; escalate through `/layout-3d`.
- Related: `/rig-characters` (before), `/light-shots` (after), `/frame-review`.
