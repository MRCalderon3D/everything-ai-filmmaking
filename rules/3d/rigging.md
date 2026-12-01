# Rigging

## Purpose

Give animators rigs that hold their shape at the extremes the shots need, and
prove it before animation starts.

## Scope

3D layer (`pipeline: 3d`). Applies to armatures, constraints, weights, shape
keys and the `rig` block of character asset specs.

## Core Principles

- A rig is built for its shots. Controls nobody animates are not built.
- A rig is accepted on evidence: a pose test sheet at the extremes.
- The control names in the rig match the names in the asset spec.

## Controls

- Limbs and spines that reach for a target use IK with a pole target and a
  `chain_count` limited to the joints that should bend.
- Squash and stretch uses a stretch constraint with volume preservation.
- Eyes aim at a target; lids and mouths are shape keys with names an animator can read.
- Effect controls the story needs (a flame scale, a wobble) are exposed as
  bones or custom properties, not left as hidden modifier values.

## Deformation

- Automatic weights are checked joint by joint; no part drags a neighbor that should move apart.
- Rotating joints are tested for candy-wrapper twist at full rotation.
- A mesh that changes after binding is rebound and pose-tested again.

## Validation

- Pose test sheet in `3d/reviews/` per character, reviewed by the animator.
- `quality_checks.pose_tests` in the asset spec counts the poses tested.
- Rig failures found during animation are logged against the rig and fixed there, not hidden in shot keys.
