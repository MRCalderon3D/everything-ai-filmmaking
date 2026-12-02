---
description: Rig each 3D character and prove the rig with a pose test sheet before animation starts.
---

# /rig-characters

## Purpose

Give every character the controls its shots need and prove them at the
extremes before an animator depends on them. The output is a rig, a pose
test sheet and the `rig` block of the asset spec.

## Use When

- A character's mesh passed its mesh check and turnaround review.
- An animator reports a missing or failing control.

## Inputs

- `character` (CHAR_ID, optional): default all characters with `rig.type` other than `none`.
- `workspace` (path, required).
- `controls` (list, optional): override the agreed control list.

## Invokes Agents

- rigging-td
- animator

## Required Skills

- rigging

## Process

1. Read the shot list and performance notes with the animator and agree the
   control list per character. Read `authoring_3d` in `project.yaml` (default `scripted`; an asset's `build.method` overrides it).
2. Build the armature, bind, and add IK, stretch, eye aim and shape keys with
   `eaf_bpy.rig`. Scripted: a step `rig_<char>` in `3d/build.yaml`. Live: build
   in the session, call `view_layer.update()` before parenting to anything new
   (fresh objects report a stale world matrix), then save and log a version.
3. Fix weights at every joint.
4. Pose each control at its extremes, alone and combined, and render a pose
   test sheet to `3d/reviews/`.
5. Review the sheet for collapse, twist and intersection. Fix and repeat.
6. Update the asset spec's `rig` block and `quality_checks.pose_tests`.

## Outputs

- `3d/scripts/rig_<char>.py` and its build step, or a rigged, logged session version.
- `3d/reviews/pose_<char>.png`.
- Updated `3d/assets/<CHAR_ID>.yaml`.

## Notes

- A remodel after binding means rebinding; freeze the mesh first.
- Related: `/build-3d-assets` (before), `/animate-shot` (after).
