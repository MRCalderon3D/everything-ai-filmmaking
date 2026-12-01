# Animation

## Purpose

Keep 3D animation on the locked timing and physically honest at the level a
frame-by-frame review sees: contacts that touch, feet that stay planted,
curves without pops.

## Scope

3D layer (`pipeline: 3d`). Applies to `3d/layout.yaml`, character and camera
animation, shot scripts or keyed session files, and motion check reports.

## Core Principles

- `3d/layout.yaml` with `locked: true` is the timing contract. Cuts and sync
  points do not move during animation; changing one re-opens the layout and
  notifies the composer.
- Performance follows the `performance-direction` skill: behavior and intent, not posed emotion.
- Motion that matters is measured, not judged at playback speed only.

## Layout

- Shots tile the film's frame range with no gaps or overlaps; every cut is a
  shot's first frame.
- Every intended light change (lightning, flash, fade) is declared as an event
  with a frame range.
- The grey-box animatic is watched before the timing is locked.

## Contacts and Plants

- Contacts (a touch, a hand on a prop, a wick in a flame) are solved: iterate
  the IK target until the measured gap from `review.clearance` is inside the
  stated tolerance on every contact frame.
- Walks are baked per frame. Planted feet are locked in world space while the
  root moves; feet stay within ±0.5 mm of the floor while planted.
- Characters do not pass through props, the set or each other outside an
  intended contact.

## Curves

- `anim.check_jitter` runs on every animated channel per shot range. A spike
  in second difference is a pop and is fixed in the curve.
- Anticipation, follow-through, arcs and easing are present where the action
  calls for them; mechanical linear motion needs a stated reason.

## Validation

- The validate-after-write hook checks `3d/layout.yaml` against `layout-3d`
  and runs the tiling check (`scripts/lib/layout.js`).
- Motion and contact reports (`3d/reviews/`) accompany every shot submitted for review.
- Frame review and the continuity-supervisor check positions and screen direction across cuts.
