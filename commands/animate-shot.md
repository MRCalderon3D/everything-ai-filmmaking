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
2. Key story poses on sync frames, then breakdowns, then spline.
3. Solve contacts with IK targets and measure them with `review.clearance`.
4. Bake walks per frame with feet locked in world space.
5. Run the motion checks: `anim.check_jitter` per channel over the shot range,
   clearance on contacts and near misses, feet to floor during plants.
6. Render sync-frame stills or a playblast; the continuity-supervisor checks
   screen direction, positions and prop state against neighboring shots.
7. Write the check results to `3d/reviews/` and update the continuity state.

## Outputs

- Shot animation script or keyed session file.
- Motion and contact reports in `3d/reviews/`.
- Updated `continuity/` state for the scene.

## Notes

- Never move a cut or sync point to fit the animation; escalate through `/layout-3d`.
- Related: `/rig-characters` (before), `/light-shots` (after), `/frame-review`.
