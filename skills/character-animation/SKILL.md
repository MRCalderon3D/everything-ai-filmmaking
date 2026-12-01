---
name: character-animation
description: Animate to the locked layout with solved contacts, world-locked feet, and numeric motion checks.
origin: everything-ai-filmmaking
category: production
---

# Character Animation

## Purpose
Give the characters a performance that lands on the locked frames and holds
up frame by frame. Animation is keyed by script or in the live session, and
the parts eyes miss at playback speed (a sliding foot, a 2 mm gap in a touch,
a one-frame pop) are measured.

## Use When
- `/animate-shot`, once the rig passed its pose tests and `3d/layout.yaml` has `locked: true`.
- Frame review traces a defect to motion (a pop, a slide, an intersection).

## Inputs
- `3d/layout.yaml` (frame ranges, cuts, sync points), the shot files and performance notes.
- The rigged characters and the assembled scene.
- `rules/3d/animation.md`; `eaf_bpy.anim` (`key`, `ease`, `arc_points`,
  `squash_stretch`, `check_jitter`) and `eaf_bpy.review.clearance`.

## Process
1. Key the story poses on the sync frames and the cuts first. They are fixed.
2. Add anticipation before every big action, follow-through after it, and
   arcs for heads and hands (`anim.arc_points`). Ease in and out with
   `anim.ease` unless the action is a hit.
3. Use `anim.squash_stretch` with volume preservation on impacts, hops and
   surprises. Stretch along the motion, squash on contact.
4. Drive reaches and touches through IK targets. For a contact (a wick tip
   into a flame, a hand on a cup), solve the pose: move the IK target,
   evaluate the depsgraph, measure the gap, and iterate until it is inside
   tolerance (for example 1 mm).
5. Animate walks by baking every frame. Move the root on one smooth eased
   curve; lock each planted foot in world space by counter-animating its
   bone against the root; swing the free foot on a short arc between plants.
6. Run `anim.check_jitter` on every animated channel, one shot's frame range
   at a time so cuts do not count. It returns the largest second difference
   on whole frames; a pop shows up as a spike well above the channel's usual
   value. Intended flicker (a flame) is checked against its own threshold.
7. Run `review.clearance` per frame on every contact and near miss: feet to
   floor, characters to props, characters to each other.
8. Render sync-frame stills or a playblast and compare with the animatic.

## Outputs
- Shot animation scripts or keyed session files.
- Motion and contact reports in `3d/reviews/` (pops, slides, gaps per frame).
- Playblasts or sync-frame stills per shot.

## Quality Bar
- Planted feet stay within ±0.5 mm of the floor and do not slide while planted.
- Every scripted contact measures inside its tolerance on every contact frame.
- No channel trips the jitter check outside declared cuts and intended flicker.
- Story poses sit on the layout's sync frames exactly.

## Common Failure Modes
- Keying a walk on a few poses and letting interpolation slide the feet.
- Judging a touch by eye in one camera while it misses by millimeters in depth.
- Smooth curves on the root that still pop on a child bone.
- Holds that die: a held pose with no settle or breath reads as a freeze.

## Related Agents
- animator
- rigging-td
- continuity-supervisor
- cinematographer

## Related Commands
- /animate-shot
- /layout-3d
- /frame-review

## Notes
Performance choices (what the character wants, how little it needs to show)
come from the `performance-direction` skill. This skill makes sure they
survive the trip into curves.
