---
name: rigging
description: Build armatures with IK, stretch, aim, and shape-key controls, and prove them with a pose test sheet.
origin: everything-ai-filmmaking
category: production
---

# Rigging

## Purpose
Give each character a rig with exactly the controls its shots need, built so
extreme poses keep volume and stay on model. A rig is accepted on evidence: a
pose test sheet rendered at the extremes.

## Use When
- `/rig-characters`, after the character's mesh is approved.
- An animator reports a control that collapses, twists or is missing.

## Inputs
- The character mesh `.blend` and its asset spec.
- The control list agreed with the animator, from the shot list and performance notes.
- `rules/3d/rigging.md`; `eaf_bpy.rig` (`armature`, `bind_auto`,
  `add_stretch_to`, `add_damped_track`).

## Process
1. Write the control list per shot need: root, body bend chain, head, arms,
   feet, eye aim, lids, mouth shapes, and any effect control (a flame scale).
   Drop controls no shot uses.
2. Build the armature with `rig.armature` from a bone table (name, head,
   tail, parent, deform flag). Keep deform and control bones distinct.
3. Bind with `rig.bind_auto`, then inspect weights at every joint. Fix
   bleeding between parts that should move apart (arm into body, lid into eye).
4. Add IK with a pole target on limbs that reach (arms, a spine that leans to
   a target). Set `chain_count` to the joints that should bend, no more.
5. Add `rig.add_stretch_to` with volume preservation on bodies that squash and
   stretch, and `rig.add_damped_track` on eyes toward an aim target.
6. Model lid closes and mouth shapes as shape keys with readable names.
7. Pose-test each control at its extremes, one at a time and combined. Render
   a sheet and check for volume loss, candy-wrapper twist at rotating joints,
   and parts passing through each other.
8. Fill the asset spec's `rig` block and the `pose_tests` count.

## Outputs
- Rig build script (`3d/scripts/rig_<char>.py`) and its build step, or a rigged session file.
- Pose test sheet in `3d/reviews/`.
- `rig` block and `quality_checks.pose_tests` in `3d/assets/<CHAR_ID>.yaml`.

## Quality Bar
- Every control in the spec exists in the rig with the same name.
- The pose sheet shows each control at both extremes without collapse or intersection.
- IK chains reach their targets without flipping when the target crosses the pole plane.
- Shape keys combine (blink plus smile) without breaking the surface.

## Common Failure Modes
- Automatic weights that let an arm drag a patch of body with it.
- IK chains longer than the joints that should bend, so the whole spine swings.
- A rig built before the mesh was final, then silently mismatched after a remodel.
- Controls named for the rigger instead of the animator.

## Related Agents
- rigging-td
- animator
- modeling-artist

## Related Commands
- /rig-characters
- /animate-shot

## Notes
Blender's bundled Rigify is an option for humanoids. Small stylized
characters usually animate better with a short custom armature.
